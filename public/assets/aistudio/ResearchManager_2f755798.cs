using System;
using System.Collections.Generic;
using UnityEngine;

public enum TechBranch { Infantry, Armor, Motorized, Air, Artillery, Industry }

[Serializable]
public class TechDef
{
    public string id, name, description;
    public TechBranch branch;
    public int tier;                 // 0..3 = generation column in the tree
    public int year;                 // 1960 / 1990 / 2020 / 2034
    public string imageTitle;        // Wikipedia article for the picture (null = placeholder / Resources/TechIcons/<id>)
    public float cost;               // research points
    public string[] prereqs = new string[0];
    public float costMult = 1f;      // multiplies division equipment cost   (0.90 = 10% cheaper)
    public float combatMult = 1f;    // multiplies combat strength            (1.10 = +10%)
    public float productionMult = 1f;// multiplies stockpile regeneration (all countries' pools)
}

/// <summary>
/// HOI4-style research: a tech tree per branch, N parallel slots (= number of Research Labs),
/// speed boosted by Experimental/Research Facilities and the assigned scientist (extra if the
/// scientist's specialty mentions the branch). AI countries research automatically.
/// Drop on any scene object (next to EquipmentManager is fine).
/// </summary>
public class ResearchManager : MonoBehaviour
{
    public static ResearchManager Instance { get; private set; }
    public static event Action<int, TechDef> OnTechCompleted;

    [Header("Tuning")]
    [Tooltip("How long ONE technology takes with no bonuses (real minutes at normal speed).")]
    public float researchMinutes = 5f;
    [Tooltip("Extra tier scaling: tier 0 = x1, +this per tier (0 = every tech takes exactly researchMinutes).")]
    public float extraTimePerTier = 0f;
    [Tooltip("Global research speed. 2 = everything twice as fast.")]
    public float speedMultiplier = 1f;
    public float aiSpeedFactor = 0.6f;

    public readonly List<TechDef> techs = new List<TechDef>();
    private readonly Dictionary<string, TechDef> byId = new Dictionary<string, TechDef>();

    private class State
    {
        public HashSet<string> done = new HashSet<string>();
        public Dictionary<string, float> active = new Dictionary<string, float>(); // id -> points
    }
    private readonly Dictionary<int, State> states = new Dictionary<int, State>();
    private readonly Dictionary<long, float> multCache = new Dictionary<long, float>();

    private PersonnelRosterManager roster;
    private ProvinceSelector provinceSelector;
    private float aiTimer;

    void Awake()
    {
        if (Instance == null) Instance = this; else { Destroy(gameObject); return; }
        EnsureTree();
    }

    /// <summary>Builds the default tech list once (also callable from editor tools).</summary>
    public void EnsureTree()
    {
        if (techs.Count != 0) return;
        BuildTree();
        // cost = seconds of research at x1 speed (1 point per second per slot)
        foreach (TechDef t in techs)
            t.cost = researchMinutes * 60f * (1f + extraTimePerTier * t.tier);
    }

    void Start()
    {
        roster = FindObjectOfType<PersonnelRosterManager>();
        provinceSelector = FindObjectOfType<ProvinceSelector>();
    }

    // ------------------------------------------------------------------ tree
    private void Add(string id, string name, TechBranch b, int tier, int year, float cost, string desc,
                     string prereq, string imageTitle, float costMult = 1f, float combat = 1f, float prod = 1f)
    {
        TechDef t = new TechDef { id = id, name = name, branch = b, tier = tier, year = year, cost = cost, description = desc,
            prereqs = prereq == null ? new string[0] : new[] { prereq }, imageTitle = imageTitle,
            costMult = costMult, combatMult = combat, productionMult = prod };
        techs.Add(t); byId[id] = t;
    }

    private void BuildTree()
    {
        // Infantry weapons
        Add("inf0", "M14 Rifle",        TechBranch.Infantry, 0, 1960, 60,  "+8% infantry strength",               null,   "M14 rifle", 1f, 1.08f);
        Add("inf1", "M16A2 / M4",       TechBranch.Infantry, 1, 1990, 130, "+10% strength, -5% manpower cost",     "inf0", "M16 rifle", 0.95f, 1.10f);
        Add("inf2", "XM7 Rifle",        TechBranch.Infantry, 2, 2020, 240, "+12% strength, -5% manpower cost",     "inf1", "XM7 rifle", 0.95f, 1.12f);
        Add("inf3", "Smart Rifle",      TechBranch.Infantry, 3, 2034, 380, "+20% strength (futuristic)",           "inf2", "XM25 CDTE", 0.95f, 1.20f);
        // Armor
        Add("arm0", "M60 Patton",       TechBranch.Armor, 0, 1960, 80,  "+8% tank strength",                       null,   "M60 Patton", 1f, 1.08f);
        Add("arm1", "M1 Abrams",        TechBranch.Armor, 1, 1990, 150, "+12% tank strength",                      "arm0", "M1 Abrams", 1f, 1.12f);
        Add("arm2", "K2 Black Panther", TechBranch.Armor, 2, 2020, 260, "+15% strength, -8% tank cost",            "arm1", "K2 Black Panther", 0.92f, 1.15f);
        Add("arm3", "Future MBT",       TechBranch.Armor, 3, 2034, 400, "+22% strength (futuristic)",              "arm2", "KF51 Panther", 0.92f, 1.22f);
        // Motorized
        Add("mot0", "M113 APC",         TechBranch.Motorized, 0, 1960, 60,  "-8% motorized cost",                  null,   "M113 armored personnel carrier", 0.92f);
        Add("mot1", "M2 Bradley",       TechBranch.Motorized, 1, 1990, 130, "+10% strength, -5% cost",             "mot0", "M2 Bradley", 0.95f, 1.10f);
        Add("mot2", "JLTV",             TechBranch.Motorized, 2, 2020, 230, "+15% strength, -5% cost",             "mot1", "Joint Light Tactical Vehicle", 0.95f, 1.15f);
        Add("mot3", "Autonomous IFV",   TechBranch.Motorized, 3, 2034, 370, "+22% strength (futuristic)",          "mot2", "Milrem Robotics THeMIS", 0.95f, 1.22f);
        // Air (helicopters)
        Add("air0", "UH-1 Huey",        TechBranch.Air, 0, 1960, 90,  "-8% helicopter cost",                       null,   "Bell UH-1 Iroquois", 0.92f);
        Add("air1", "AH-64 Apache",     TechBranch.Air, 1, 1990, 170, "+12% helicopter strength",                  "air0", "Boeing AH-64 Apache", 1f, 1.12f);
        Add("air2", "V-280 Valor",      TechBranch.Air, 2, 2020, 280, "+15% strength, -8% cost",                   "air1", "Bell V-280 Valor", 0.92f, 1.15f);
        Add("air3", "Stealth Gunship",  TechBranch.Air, 3, 2034, 420, "+22% strength (futuristic)",                "air2", "Boeing–Sikorsky RAH-66 Comanche", 0.92f, 1.22f);
        // Artillery
        Add("art0", "M114 Howitzer",    TechBranch.Artillery, 0, 1960, 80,  "+8% artillery strength",              null,   "M114 155 mm howitzer", 1f, 1.08f);
        Add("art1", "M109 Paladin",     TechBranch.Artillery, 1, 1990, 150, "+12% strength",                       "art0", "M109 howitzer", 1f, 1.12f);
        Add("art2", "PzH 2000",         TechBranch.Artillery, 2, 2020, 250, "+15% strength, -8% cost",             "art1", "PzH 2000", 0.92f, 1.15f);
        Add("art3", "Railgun Battery",  TechBranch.Artillery, 3, 2034, 390, "+22% strength (futuristic)",          "art2", "Railgun", 0.92f, 1.22f);
        // Industry
        Add("ind0", "Assembly Lines",   TechBranch.Industry, 0, 1960, 70,  "+15% stockpile production",            null,   "Assembly line", 1f, 1f, 1.15f);
        Add("ind1", "CNC Automation",   TechBranch.Industry, 1, 1990, 140, "+20% production, -3% all costs",       "ind0", "Numerical control", 0.97f, 1f, 1.20f);
        Add("ind2", "Robotic Factories",TechBranch.Industry, 2, 2020, 240, "+25% production, -3% all costs",       "ind1", "Industrial robot", 0.97f, 1f, 1.25f);
        Add("ind3", "Autonomous Fabrication", TechBranch.Industry, 3, 2034, 380, "+35% production, -4% all costs",  "ind2", "3D printing", 0.96f, 1f, 1.35f);
    }

    public static DivisionType? TypeOf(TechBranch b)
    {
        switch (b)
        {
            case TechBranch.Infantry: return DivisionType.Infantry;
            case TechBranch.Armor: return DivisionType.Tank;
            case TechBranch.Motorized: return DivisionType.Motorized;
            case TechBranch.Air: return DivisionType.Heli;
            case TechBranch.Artillery: return DivisionType.Artillery;
            default: return null; // Industry = all types
        }
    }

    // ------------------------------------------------------------------ state
    private State S(int c) { if (!states.TryGetValue(c, out State s)) states[c] = s = new State(); return s; }
    public TechDef Get(string id) { byId.TryGetValue(id, out TechDef t); return t; }
    public bool IsDone(int c, string id) { return S(c).done.Contains(id); }
    public bool IsActive(int c, string id) { return S(c).active.ContainsKey(id); }
    public int ActiveCount(int c) { return S(c).active.Count; }

    public int Slots(int c)
    {
        var icons = ResearchBuildingMapIcons.Instance;
        int labs = icons != null ? icons.CountOfType(c, ResearchBuildingMapIcons.FacilityType.ResearchLab) : 1;
        return Mathf.Max(1, labs);
    }

    public bool IsAvailable(int c, TechDef t)
    {
        if (IsDone(c, t.id) || IsActive(c, t.id)) return false;
        foreach (string p in t.prereqs) if (!IsDone(c, p)) return false;
        return true;
    }

    public bool StartResearch(int c, string id)
    {
        TechDef t = Get(id);
        if (t == null || !IsAvailable(c, t) || ActiveCount(c) >= Slots(c)) return false;
        S(c).active[id] = 0f;
        return true;
    }

    public void Cancel(int c, string id) { S(c).active.Remove(id); }   // progress is lost
    public float SecondsLeft(int c, string id)
    {
        TechDef t = Get(id);
        if (t == null || !S(c).active.TryGetValue(id, out float p)) return 0f;
        return Mathf.Max(0f, (t.cost - p) / Mathf.Max(0.001f, PointsPerSecond(c, t)));
    }

    public float SecondsTotal(int c, TechDef t) { return t.cost / Mathf.Max(0.001f, PointsPerSecond(c, t)); }

    public float Progress01(int c, string id) { return S(c).active.TryGetValue(id, out float p) ? Mathf.Clamp01(p / Get(id).cost) : 0f; }

    public float PointsPerSecond(int c, TechDef t)
    {
        float speed = speedMultiplier;
        var icons = ResearchBuildingMapIcons.Instance;
        if (icons != null)
        {
            speed *= 1f + 0.10f * icons.CountOfType(c, ResearchBuildingMapIcons.FacilityType.ExperimentalFacility)
                        + 0.10f * icons.CountOfType(c, ResearchBuildingMapIcons.FacilityType.ResearchFacility);
        }
        if (roster == null) roster = FindObjectOfType<PersonnelRosterManager>();
        ScientistProfile sci = roster != null ? roster.GetAssignedScientist(c) : null;
        if (sci != null)
        {
            bool match = !string.IsNullOrEmpty(sci.specialty) &&
                         sci.specialty.IndexOf(t.branch.ToString(), StringComparison.OrdinalIgnoreCase) >= 0;
            speed *= match ? 1.25f : 1.10f;
        }
        return speed;
    }

    // ------------------------------------------------------------------ ticking
    void Update()
    {
        float dt = Time.deltaTime;
        Tick(GameState.SelectedPlayerCountryId, dt);

        aiTimer += dt;
        if (aiTimer >= 1f)
        {
            float step = aiTimer * aiSpeedFactor; aiTimer = 0f;
            if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
            if (provinceSelector == null || provinceSelector.worldData == null) return;
            foreach (CountryData cd in provinceSelector.worldData.countries)
            {
                if (cd.id == GameState.SelectedPlayerCountryId) continue;
                AutoPick(cd.id);
                Tick(cd.id, step);
            }
        }
    }

    private void AutoPick(int c)
    {
        while (ActiveCount(c) < Slots(c))
        {
            TechDef best = null;
            foreach (TechDef t in techs) if (IsAvailable(c, t) && (best == null || t.cost < best.cost)) best = t;
            if (best == null) return;
            S(c).active[best.id] = 0f;
        }
    }

    private void Tick(int c, float dt)
    {
        State s = S(c);
        if (s.active.Count == 0) return;
        List<string> finished = null;
        foreach (string id in new List<string>(s.active.Keys))
        {
            TechDef t = Get(id);
            s.active[id] += PointsPerSecond(c, t) * dt;
            if (s.active[id] >= t.cost) (finished ?? (finished = new List<string>())).Add(id);
        }
        if (finished == null) return;
        foreach (string id in finished)
        {
            s.active.Remove(id); s.done.Add(id);
            multCache.Clear();
            OnTechCompleted?.Invoke(c, Get(id));
        }
    }

    // ------------------------------------------------------------------ effects (read these from other systems)
    private float Product(int c, DivisionType type, int which)
    {
        long key = ((long)c * 8 + (int)type) * 4 + which;
        if (multCache.TryGetValue(key, out float cached)) return cached;
        float m = 1f;
        foreach (string id in S(c).done)
        {
            TechDef t = Get(id);
            DivisionType? bt = TypeOf(t.branch);
            if (bt.HasValue && bt.Value != type) continue;
            m *= which == 0 ? t.costMult : t.combatMult;
        }
        multCache[key] = m;
        return m;
    }

    public float GetCostMultiplier(int c, DivisionType type)   { return Product(c, type, 0); }
    public float GetCombatMultiplier(int c, DivisionType type) { return Product(c, type, 1); }

    public float GetProductionMultiplier(int c)
    {
        float m = 1f;
        foreach (string id in S(c).done) m *= Get(id).productionMult;
        return m;
    }
}