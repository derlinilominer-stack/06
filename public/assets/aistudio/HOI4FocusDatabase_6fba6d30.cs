using UnityEngine;
using System.Collections.Generic;
using System;
// ====================================================================
// 1. FOCUS & DECISION DATABASE
// ====================================================================
public static class HOI4FocusDatabase
{
  public static List<NationalFocus> GenerateTreeForCountry(int countryId, string countryName)
    {
        List<NationalFocus> tree = new List<NationalFocus>();
        string tag = GetCountryTag(countryId, countryName);
        string cName = string.IsNullOrEmpty(countryName) ? "National" : countryName;

        // ROOT NODE (Node 1)
        tree.Add(new NationalFocus { id = tag + "_root", title = cName + " Sovereignty", gridColumn = 2, gridRow = 0, durationDays = 10f, politicalPowerBonus = 50f });

        // --- BRANCH 1: INDUSTRIAL ENGINE (Cols 0-1, 8 Nodes) ---
        tree.Add(new NationalFocus { id = tag + "_ind_1", title = "Civilian Mobilization", prerequisiteId = tag + "_root", gridColumn = 0, gridRow = 1, durationDays = 12f, bonusCivFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_ind_2", title = "Infrastructure Expansion", prerequisiteId = tag + "_ind_1", gridColumn = 0, gridRow = 2, durationDays = 14f, bonusCivFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_ind_3", title = "Heavy Resource Extraction", prerequisiteId = tag + "_ind_2", gridColumn = 0, gridRow = 3, durationDays = 14f, bonusCivFactories = 2 });
        tree.Add(new NationalFocus { id = tag + "_ind_4", title = "Armament Redirection", prerequisiteId = tag + "_ind_3", gridColumn = 0, gridRow = 4, durationDays = 14f, bonusMilFactories = 2 });

        tree.Add(new NationalFocus { id = tag + "_ind_5", title = "Synthetic Refineries", prerequisiteId = tag + "_ind_4", gridColumn = 1, gridRow = 2, durationDays = 15f, bonusCivFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_ind_6", title = "Military Logistics Hubs", prerequisiteId = tag + "_ind_5", gridColumn = 1, gridRow = 3, durationDays = 15f, bonusMilFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_ind_7", title = "State Steel Foundries", prerequisiteId = tag + "_ind_6", gridColumn = 1, gridRow = 4, durationDays = 15f, bonusCivFactories = 2 });
        tree.Add(new NationalFocus { id = tag + "_ind_8", title = "Total War Economy", prerequisiteId = tag + "_ind_7", gridColumn = 1, gridRow = 5, durationDays = 25f, bonusMilFactories = 3 });

        // --- BRANCH 2: DOMESTIC REFORMS (Col 2, 8 Nodes) ---
        tree.Add(new NationalFocus { id = tag + "_pol_1", title = "Political Reform", prerequisiteId = tag + "_root", gridColumn = 2, gridRow = 1, durationDays = 10f, politicalPowerBonus = 50f });
        tree.Add(new NationalFocus { id = tag + "_pol_2", title = "Bureaucratic Efficiency", prerequisiteId = tag + "_pol_1", gridColumn = 2, gridRow = 2, durationDays = 12f, politicalPowerBonus = 75f });
        tree.Add(new NationalFocus { id = tag + "_pol_3", title = "State Security Act", prerequisiteId = tag + "_pol_2", gridColumn = 2, gridRow = 3, durationDays = 14f, stabilityBonus = 0.05f });
        tree.Add(new NationalFocus { id = tag + "_pol_4", title = "National Propaganda", prerequisiteId = tag + "_pol_3", gridColumn = 2, gridRow = 4, durationDays = 14f, warSupportBonus = 0.05f });
        tree.Add(new NationalFocus { id = tag + "_pol_5", title = "Judicial Consolidation", prerequisiteId = tag + "_pol_4", gridColumn = 2, gridRow = 5, durationDays = 15f, stabilityBonus = 0.05f });
        tree.Add(new NationalFocus { id = tag + "_pol_6", title = "Emergency Measures", prerequisiteId = tag + "_pol_5", gridColumn = 2, gridRow = 6, durationDays = 15f, politicalPowerBonus = 100f });
        tree.Add(new NationalFocus { id = tag + "_pol_7", title = "Ideological Unity", prerequisiteId = tag + "_pol_6", gridColumn = 2, gridRow = 7, durationDays = 20f, stabilityBonus = 0.10f });
        tree.Add(new NationalFocus { id = tag + "_pol_8", title = "Supreme State Directive", prerequisiteId = tag + "_pol_7", gridColumn = 2, gridRow = 8, durationDays = 30f, politicalPowerBonus = 150f });

        // --- BRANCH 3: MILITARY LAND DOCTRINE (Cols 3-4, 8 Nodes) ---
        tree.Add(new NationalFocus { id = tag + "_mil_1", title = "Army Modernization", prerequisiteId = tag + "_root", gridColumn = 3, gridRow = 1, durationDays = 12f, warSupportBonus = 0.05f });
        tree.Add(new NationalFocus { id = tag + "_mil_2", title = "Infantry Equipment Standard", prerequisiteId = tag + "_mil_1", gridColumn = 3, gridRow = 2, durationDays = 14f, bonusMilFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_mil_3", title = "Motorization Program", prerequisiteId = tag + "_mil_2", gridColumn = 3, gridRow = 3, durationDays = 15f, bonusMilFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_mil_4", title = "Armored Doctrine", prerequisiteId = tag + "_mil_3", gridColumn = 3, gridRow = 4, durationDays = 18f, bonusMilFactories = 2 });

        tree.Add(new NationalFocus { id = tag + "_mil_5", title = "Artillery Concentration", prerequisiteId = tag + "_mil_1", gridColumn = 4, gridRow = 2, durationDays = 14f, bonusMilFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_mil_6", title = "Fortified Line Initiative", prerequisiteId = tag + "_mil_5", gridColumn = 4, gridRow = 3, durationDays = 15f, stabilityBonus = 0.05f });
        tree.Add(new NationalFocus { id = tag + "_mil_7", title = "Conscription Expansion", prerequisiteId = tag + "_mil_6", gridColumn = 4, gridRow = 4, durationDays = 15f, manpowerBonus = 150000f });
        tree.Add(new NationalFocus { id = tag + "_mil_8", title = "General Staff High Command", prerequisiteId = tag + "_mil_7", gridColumn = 4, gridRow = 5, durationDays = 25f, warSupportBonus = 0.15f });

        // --- BRANCH 4: AIR & NAVAL SUPREMACY (Col 5, 8 Nodes) ---
        tree.Add(new NationalFocus { id = tag + "_air_1", title = "Aviation Expansion", prerequisiteId = tag + "_root", gridColumn = 5, gridRow = 1, durationDays = 12f, bonusMilFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_air_2", title = "Fighter Design Bureau", prerequisiteId = tag + "_air_1", gridColumn = 5, gridRow = 2, durationDays = 14f, bonusMilFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_air_3", title = "Strategic Bomber Fleet", prerequisiteId = tag + "_air_2", gridColumn = 5, gridRow = 3, durationDays = 15f, bonusCivFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_air_4", title = "Radar Station Network", prerequisiteId = tag + "_air_3", gridColumn = 5, gridRow = 4, durationDays = 15f, stabilityBonus = 0.05f });
        tree.Add(new NationalFocus { id = tag + "_air_5", title = "Naval Dockyard Modernization", prerequisiteId = tag + "_air_4", gridColumn = 5, gridRow = 5, durationDays = 15f, bonusCivFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_air_6", title = "Carrier Aviation Program", prerequisiteId = tag + "_air_5", gridColumn = 5, gridRow = 6, durationDays = 18f, bonusMilFactories = 2 });
        tree.Add(new NationalFocus { id = tag + "_air_7", title = "Submarine Warfare Command", prerequisiteId = tag + "_air_6", gridColumn = 5, gridRow = 7, durationDays = 18f, bonusMilFactories = 1 });
        tree.Add(new NationalFocus { id = tag + "_air_8", title = "Global Air Supremacy", prerequisiteId = tag + "_air_7", gridColumn = 5, gridRow = 8, durationDays = 25f, warSupportBonus = 0.15f });

        // --- BRANCH 5: 8 SPECIAL NATION-SPECIFIC HISTORICAL FOCUSES ---
        AddNationSpecificSpecialFocuses(tree, countryId, tag, cName);

        return tree;
    }
    private static void AddNationSpecificSpecialFocuses(List<NationalFocus> tree, int countryId, string tag, string cName)
    {
        string parentNode = tag + "_pol_3";

        switch (countryId)
        {
            case 77: // USA
                tree.Add(new NationalFocus { id = tag + "_sp_1", title = "Pass the Neutrality Act", prerequisiteId = parentNode, gridColumn = 6, gridRow = 1, durationDays = 14f, stabilityBonus = 0.10f });
                tree.Add(new NationalFocus { id = tag + "_sp_2", title = "The New Deal Expansion", prerequisiteId = tag + "_sp_1", gridColumn = 6, gridRow = 2, durationDays = 15f, bonusCivFactories = 3 });
                tree.Add(new NationalFocus { id = tag + "_sp_3", title = "Arsenal of Democracy", prerequisiteId = tag + "_sp_2", gridColumn = 6, gridRow = 3, durationDays = 20f, bonusMilFactories = 4 });
                tree.Add(new NationalFocus { id = tag + "_sp_4", title = "Manhattan Project", prerequisiteId = tag + "_sp_3", gridColumn = 6, gridRow = 4, durationDays = 30f, politicalPowerBonus = 200f });
                tree.Add(new NationalFocus { id = tag + "_sp_5", title = "Lend-Lease Act", prerequisiteId = tag + "_sp_4", gridColumn = 6, gridRow = 5, durationDays = 15f, bonusCivFactories = 2 });
                tree.Add(new NationalFocus { id = tag + "_sp_6", title = "Two-Ocean Navy Act", prerequisiteId = tag + "_sp_5", gridColumn = 6, gridRow = 6, durationDays = 20f, bonusMilFactories = 3 });
                tree.Add(new NationalFocus { id = tag + "_sp_7", title = "War Production Board", prerequisiteId = tag + "_sp_6", gridColumn = 6, gridRow = 7, durationDays = 15f, bonusMilFactories = 2 });
                tree.Add(new NationalFocus { id = tag + "_sp_8", title = "Pax Americana Directive", prerequisiteId = tag + "_sp_7", gridColumn = 6, gridRow = 8, durationDays = 25f, warSupportBonus = 0.20f });
                break;

            case 0: // Germany
                tree.Add(new NationalFocus { id = tag + "_sp_1", title = "Reoccupy Rhineland", prerequisiteId = parentNode, gridColumn = 6, gridRow = 1, durationDays = 10f, politicalPowerBonus = 75f });
                tree.Add(new NationalFocus { id = tag + "_sp_2", title = "Anschluss of Austria", prerequisiteId = tag + "_sp_1", gridColumn = 6, gridRow = 2, durationDays = 14f, bonusCivFactories = 2 });
                tree.Add(new NationalFocus { id = tag + "_sp_3", title = "Demand Sudetenland", prerequisiteId = tag + "_sp_2", gridColumn = 6, gridRow = 3, durationDays = 15f, bonusMilFactories = 2 });
                tree.Add(new NationalFocus { id = tag + "_sp_4", title = "Molotov-Ribbentrop Pact", prerequisiteId = tag + "_sp_3", gridColumn = 6, gridRow = 4, durationDays = 15f, stabilityBonus = 0.10f });
                tree.Add(new NationalFocus { id = tag + "_sp_5", title = "Operation Weserübung", prerequisiteId = tag + "_sp_4", gridColumn = 6, gridRow = 5, durationDays = 14f, warSupportBonus = 0.10f });
                tree.Add(new NationalFocus { id = tag + "_sp_6", title = "Fall Gelb Mobilization", prerequisiteId = tag + "_sp_5", gridColumn = 6, gridRow = 6, durationDays = 15f, bonusMilFactories = 3 });
                tree.Add(new NationalFocus { id = tag + "_sp_7", title = "Wunderwaffe Program", prerequisiteId = tag + "_sp_6", gridColumn = 6, gridRow = 7, durationDays = 25f, politicalPowerBonus = 150f });
                tree.Add(new NationalFocus { id = tag + "_sp_8", title = "Grossdeutsches Reich", prerequisiteId = tag + "_sp_7", gridColumn = 6, gridRow = 8, durationDays = 30f, warSupportBonus = 0.25f });
                break;

            case 35: // USSR / Russia
                tree.Add(new NationalFocus { id = tag + "_sp_1", title = "Third Five-Year Plan", prerequisiteId = parentNode, gridColumn = 6, gridRow = 1, durationDays = 15f, bonusCivFactories = 3 });
                tree.Add(new NationalFocus { id = tag + "_sp_2", title = "Reorganize the Red Army", prerequisiteId = tag + "_sp_1", gridColumn = 6, gridRow = 2, durationDays = 14f, bonusMilFactories = 2 });
                tree.Add(new NationalFocus { id = tag + "_sp_3", title = "Relocate Industry East", prerequisiteId = tag + "_sp_2", gridColumn = 6, gridRow = 3, durationDays = 15f, bonusCivFactories = 2 });
                tree.Add(new NationalFocus { id = tag + "_sp_4", title = "Great Patriotic War Directive", prerequisiteId = tag + "_sp_3", gridColumn = 6, gridRow = 4, durationDays = 20f, warSupportBonus = 0.20f });
                tree.Add(new NationalFocus { id = tag + "_sp_5", title = "Tankograd Foundries", prerequisiteId = tag + "_sp_4", gridColumn = 6, gridRow = 5, durationDays = 15f, bonusMilFactories = 3 });
                tree.Add(new NationalFocus { id = tag + "_sp_6", title = "Smersh Counter-Intelligence", prerequisiteId = tag + "_sp_5", gridColumn = 6, gridRow = 6, durationDays = 14f, stabilityBonus = 0.10f });
                tree.Add(new NationalFocus { id = tag + "_sp_7", title = "Order No. 227 Enforcement", prerequisiteId = tag + "_sp_6", gridColumn = 6, gridRow = 7, durationDays = 15f, manpowerBonus = 300000f });
                tree.Add(new NationalFocus { id = tag + "_sp_8", title = "Red Star Hegemony", prerequisiteId = tag + "_sp_7", gridColumn = 6, gridRow = 8, durationDays = 25f, politicalPowerBonus = 200f });
                break;

            default: // Generic Regional Power Special Path
                for (int i = 1; i <= 8; i++)
                {
                    string prev = (i == 1) ? parentNode : tag + "_sp_" + (i - 1);
                    tree.Add(new NationalFocus
                    {
                        id = tag + "_sp_" + i,
                        title = cName + " Special Priority " + i,
                        prerequisiteId = prev,
                        gridColumn = 6,
                        gridRow = i,
                        durationDays = 15f,
                        bonusMilFactories = (i % 2 == 0) ? 2 : 1,
                        bonusCivFactories = (i % 2 != 0) ? 2 : 1
                    });
                }
                break;
        }
    }

    private static string GetCountryTag(int countryId, string countryName)
    {
        switch (countryId)
        {
            case 0: return "ger";
            case 5: return "eng";
            case 4: return "fra";
            case 11: return "ita";
            case 35: return "sov";
            case 61: return "jap";
            case 77: return "usa";
            default:
                if (!string.IsNullOrEmpty(countryName) && countryName.Length >= 3)
                    return countryName.Substring(0, 3).ToLower();
                return "nat_" + countryId;
        }
    }


    public static List<NationalDecision> GetDecisionsForCountry(int countryId)
    {
        List<NationalDecision> list = new List<NationalDecision>();

        list.Add(new NationalDecision
        {
            id = "dec_bonds",
            title = "Issue War Bonds",
            description = "Raise public capital to fund government and military expenditures ($100M).",
            category = DecisionCategory.DomesticPolitics,
            politicalPowerCost = 50f,
            stabilityChange = -0.05f,
            isOneTime = false
        });

        list.Add(new NationalDecision
        {
            id = "dec_conscription",
            title = "Emergency Conscription",
            description = "Draft an additional 250,000 manpower into our active reserves.",
            category = DecisionCategory.MilitaryEmergency,
            politicalPowerCost = 75f,
            warSupportChange = 0.05f,
            isOneTime = false
        });

        list.Add(new NationalDecision
        {
            id = "dec_industry",
            title = "Accelerate War Production",
            description = "Convert civilian bureaucracy to establish 2 immediate military factories.",
            category = DecisionCategory.MilitaryEmergency,
            politicalPowerCost = 100f,
            warSupportChange = 0.02f,
            isOneTime = false
        });

        list.Add(new NationalDecision
        {
            id = "dec_instigate_coup",
            title = "Instigate Ideological Uprising",
            description = "Spark an armed communist uprising to destabilize rival factions.",
            category = DecisionCategory.TerritorialExpansion,
            politicalPowerCost = 150f,
            stabilityChange = -0.10f,
            isOneTime = true
        });

        list.Add(new NationalDecision
        {
            id = "dec_proclaim_empire",
            title = "Proclaim Imperial Hegemony",
            description = "Reorganize the state into an empire, maximizing national unity and stability.",
            category = DecisionCategory.TerritorialExpansion,
            politicalPowerCost = 200f,
            stabilityChange = 0.25f,
            warSupportChange = 0.20f,
            isOneTime = true
        });

        return list;
    }
}

// ====================================================================
// 2. NATIONAL FOCUS TREE SYSTEM
// ====================================================================

[System.Serializable]
public class NationalFocus
{
    public string id;
    public string title;
    public string description;
    public string prerequisiteId;
    public string mutuallyExclusiveId;
    public string iconSymbol = "★";
    
    public int gridColumn = 0;
    public int gridRow = 0;

    public float durationDays = 25f;
    public float currentProgress = 0f;
    public bool isCompleted = false;

    // DIRECT CIVIL WAR TRIGGER
    public bool triggersCivilWar = false;
    public string civilWarIdeology = "Communist";

    // Rewards
    public int bonusCivFactories = 0;
    public int bonusMilFactories = 0;
    public float stabilityBonus = 0f;
    public float warSupportBonus = 0f;
    public float politicalPowerBonus = 0f;
    public float manpowerBonus = 0f;
    public string customEffectText = "";
}

public class FocusTreeManager : MonoBehaviour
{
    private static FocusTreeManager _instance;
    public static FocusTreeManager Instance
    {
        get
        {
            if (_instance == null)
            {
                _instance = FindObjectOfType<FocusTreeManager>();
                if (_instance == null)
                {
                    GameObject go = new GameObject("FocusTreeManager");
                    _instance = go.AddComponent<FocusTreeManager>();
                    DontDestroyOnLoad(go);
                }
            }
            return _instance;
        }
    }

    private readonly Dictionary<int, List<NationalFocus>> countryTrees = new Dictionary<int, List<NationalFocus>>();
    private readonly Dictionary<int, NationalFocus> activeFocuses = new Dictionary<int, NationalFocus>();

    void Awake()
    {
        if (_instance == null) _instance = this;
        else if (_instance != this) { Destroy(gameObject); return; }
    }

    void Update()
    {
        float dt = Time.deltaTime;
        List<int> activeKeys = new List<int>(activeFocuses.Keys);

        foreach (int cId in activeKeys)
        {
            NationalFocus focus = activeFocuses[cId];
            if (focus == null || focus.isCompleted) continue;

            focus.currentProgress += dt;
            if (focus.currentProgress >= focus.durationDays)
            {
                CompleteFocus(cId, focus);
            }
        }
    }

    public List<NationalFocus> GetTreeForCountry(int countryId, string countryName)
    {
        if (!countryTrees.TryGetValue(countryId, out var tree))
        {
            tree = HOI4FocusDatabase.GenerateTreeForCountry(countryId, countryName);
            countryTrees[countryId] = tree;
        }
        return tree;
    }

    public NationalFocus GetActiveFocus(int countryId)
    {
        activeFocuses.TryGetValue(countryId, out var f);
        return f;
    }

    public bool StartFocus(int countryId, string countryName, string focusId, out string error)
    {
        if (activeFocuses.TryGetValue(countryId, out var current) && current != null && !current.isCompleted)
        {
            error = $"Already pursuing: {current.title}";
            return false;
        }

        List<NationalFocus> tree = GetTreeForCountry(countryId, countryName);
        NationalFocus target = tree.Find(f => f.id == focusId);
        if (target == null) { error = "Focus node not found."; return false; }
        if (target.isCompleted) { error = "Focus already completed."; return false; }

        if (!string.IsNullOrEmpty(target.mutuallyExclusiveId))
        {
            NationalFocus rival = tree.Find(f => f.id == target.mutuallyExclusiveId);
            if (rival != null && rival.isCompleted)
            {
                error = $"Mutually exclusive with: {rival.title}!";
                return false;
            }
        }

        if (!string.IsNullOrEmpty(target.prerequisiteId))
        {
            NationalFocus prereq = tree.Find(f => f.id == target.prerequisiteId);
            if (prereq == null || !prereq.isCompleted)
            {
                error = $"Requires completion of: {prereq?.title ?? target.prerequisiteId}";
                return false;
            }
        }

        target.currentProgress = 0f;
        activeFocuses[countryId] = target;
        error = "";
        return true;
    }

    private void CompleteFocus(int countryId, NationalFocus focus)
    {
        focus.isCompleted = true;
        focus.currentProgress = focus.durationDays;
        activeFocuses[countryId] = null;

        if (focus.triggersCivilWar)
        {
            ProvinceSelector prov = FindObjectOfType<ProvinceSelector>();
            if (prov != null)
            {
                prov.TriggerCivilWarWithIdeology(countryId, 1, focus.civilWarIdeology);
            }
        }

        EconomyManager eco = EconomyManager.Instance;
        HOI4ProductionManager pm = HOI4ProductionManager.Instance;
        PoliticsManager pol = PoliticsManager.Instance;
        EquipmentManager eq = EquipmentManager.Instance;

        if (eco != null && focus.bonusCivFactories > 0) eco.civilianFactories += focus.bonusCivFactories;
        if (pm != null && focus.bonusMilFactories > 0) pm.GetProductionData(countryId).totalMilitaryFactories += focus.bonusMilFactories;
        if (pol != null)
        {
            pol.AddStability(countryId, focus.stabilityBonus);
            pol.AddWarSupport(countryId, focus.warSupportBonus);
            pol.AddPoliticalPower(countryId, focus.politicalPowerBonus);
        }
        if (eq != null && focus.manpowerBonus > 0)
        {
            var pool = eq.GetPool(countryId);
            if (pool != null) pool.manpower += focus.manpowerBonus;
        }

        Debug.Log($"<color=green><b>[FOCUS COMPLETED]</b></color> Country #{countryId} completed: {focus.title}");
        if (HOI4CommandUI.Instance != null) HOI4CommandUI.Instance.RefreshTabs();
    }
}

// ====================================================================
// 3. DECISIONS & POLITICS
// ====================================================================

public enum DecisionCategory { TerritorialExpansion, DomesticPolitics, MilitaryEmergency, Wunderwaffe }

[System.Serializable]
public class NationalDecision
{
    public string id;
    public string title;
    public string description;
    public DecisionCategory category = DecisionCategory.DomesticPolitics;
    public float politicalPowerCost = 50f;
    public float stabilityChange = 0f;
    public float warSupportChange = 0f;
    public bool isOneTime = false;
}

public class PoliticsManager : MonoBehaviour
{
    private static PoliticsManager _instance;
    public static PoliticsManager Instance
    {
        get
        {
            if (_instance == null)
            {
                _instance = FindObjectOfType<PoliticsManager>();
                if (_instance == null)
                {
                    GameObject go = new GameObject("PoliticsManager");
                    _instance = go.AddComponent<PoliticsManager>();
                    DontDestroyOnLoad(go);
                }
            }
            return _instance;
        }
    }

    [System.Serializable]
    public class CountryPoliticsData
    {
        public int countryId;
        public float politicalPower = 150f;
        public float stability = 0.75f;
        public float warSupport = 0.60f;
        public HashSet<string> enactedDecisions = new HashSet<string>();
    }

    private readonly Dictionary<int, CountryPoliticsData> polData = new Dictionary<int, CountryPoliticsData>();

    void Awake()
    {
        if (_instance == null) _instance = this;
        else if (_instance != this) { Destroy(gameObject); return; }
    }

    void Update()
    {
        float dt = Time.deltaTime;
        foreach (var data in polData.Values)
        {
            data.politicalPower += dt * 1.5f;
        }
    }

    public CountryPoliticsData GetData(int countryId)
    {
        if (!polData.TryGetValue(countryId, out var d))
        {
            d = new CountryPoliticsData { countryId = countryId };
            polData[countryId] = d;
        }
        return d;
    }

    public void AddPoliticalPower(int countryId, float amount) => GetData(countryId).politicalPower += amount;
    public void AddStability(int countryId, float amount) => GetData(countryId).stability = Mathf.Clamp01(GetData(countryId).stability + amount);
    public void AddWarSupport(int countryId, float amount) => GetData(countryId).warSupport = Mathf.Clamp01(GetData(countryId).warSupport + amount);

    public bool ExecuteDecision(int countryId, NationalDecision dec, out string err)
    {
        CountryPoliticsData d = GetData(countryId);
        if (d.politicalPower < dec.politicalPowerCost)
        {
            err = $"Insufficient Political Power! ({d.politicalPower:F0}/{dec.politicalPowerCost:F0} PP)";
            return false;
        }

        if (dec.isOneTime && d.enactedDecisions.Contains(dec.id))
        {
            err = "Already enacted!";
            return false;
        }

        d.politicalPower -= dec.politicalPowerCost;
        d.stability = Mathf.Clamp01(d.stability + dec.stabilityChange);
        d.warSupport = Mathf.Clamp01(d.warSupport + dec.warSupportChange);
        d.enactedDecisions.Add(dec.id);

        ProvinceSelector prov = FindObjectOfType<ProvinceSelector>();

        switch (dec.id)
        {
            case "dec_bonds":
                if (EconomyManager.Instance != null) EconomyManager.Instance.currentMoney += 100000000f;
                break;
            case "dec_conscription":
                if (EquipmentManager.Instance != null)
                {
                    var pool = EquipmentManager.Instance.GetPool(countryId);
                    if (pool != null) pool.manpower += 250000f;
                }
                break;
            case "dec_industry":
                if (HOI4ProductionManager.Instance != null)
                    HOI4ProductionManager.Instance.GetProductionData(countryId).totalMilitaryFactories += 2;
                break;
            case "dec_instigate_coup":
                if (prov != null)
                {
                    prov.TriggerCivilWarWithIdeology(countryId, 1, "Communist");
                    err = "Sparked an armed ideological uprising!";
                    return true;
                }
                break;
            case "dec_proclaim_empire":
                GameState.SelectedPlayerCountryName = $"Greater {GameState.SelectedPlayerCountryName} Empire";
                d.stability = 1f; d.warSupport = 1f;
                err = $"PROCLAIMED THE {GameState.SelectedPlayerCountryName.ToUpper()}!";
                return true;
        }

        err = $"Enacted: {dec.title}";
        return true;
    }
}