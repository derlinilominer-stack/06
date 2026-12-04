using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

public enum GroupTask { None, Invade, NavalInvade, LandInvade, BorderPatrol, Garrison, Attack, OffensiveLine, ConcentratedLine }

public class ArmyGroup
{
    public int id;
    public string name;
    public List<TroopUnit> troops = new List<TroopUnit>();
    public GeneralProfile general;
    public GroupTask task = GroupTask.None;
    public int targetCountryId = -1;
    public string targetName = "";
    public string planStatus = "";
}

/// <summary>
/// HOI4-style army groups. Select divisions -> "+ New Group" -> give the group a general and an order.
///
/// Orders:
///   Invade / Naval / Land / Border / Garrison   existing ArmyController behaviour
///   Attack              click a point on enemy land, the group marches there in a line
///   Offensive Line      group spreads along the whole border with the target and pushes in waves
///   Conc. Line          click a spot on the border, the group bunches up there and pushes in waves
///
/// Hotkeys: Ctrl + 1..9 put the selection in group N, Shift + 1..9 select group N, Esc cancels a pending click.
/// </summary>
public class ArmyGroupManager : MonoBehaviour
{
    public static ArmyGroupManager Instance { get; private set; }

    [Header("Auto-found if left empty")]
    public ArmyController army;
    public PersonnelRosterManager roster;
    public ProvinceSelector provinceSelector;

    [Header("Generals")]
    [Tooltip("Damage bonus per star of the group's general (0.05 = +5% per star). Needs the TroopUnit patch.")]
    public float generalBonusPerStar = 0.05f;

    public bool enableHotkeys = true;

    public readonly List<ArmyGroup> groups = new List<ArmyGroup>();
    public ArmyGroup selected;
    public event System.Action Changed;

    private readonly Dictionary<ArmyGroup, BattlePlan> plans = new Dictionary<ArmyGroup, BattlePlan>();
    private ArmyGroup pickGroup;
    private GroupTask pickTask;

    private int nextId = 1;
    private float nextPrune;

    public bool IsPicking { get { return pickGroup != null; } }

    public string PickHint
    {
        get
        {
            if (pickGroup == null) return "";
            if (pickTask == GroupTask.Attack) return "ATTACK: click a point on ENEMY land   (Esc = cancel)";
            return "CONCENTRATED LINE: click the border spot to push through   (Esc = cancel)";
        }
    }

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(this); return; }
    }

    void Start()
    {
        if (army == null) army = FindObjectOfType<ArmyController>();
        if (roster == null) roster = FindObjectOfType<PersonnelRosterManager>();
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
    }

    private int PlayerId { get { return army != null ? army.playerCountryId : GameState.SelectedPlayerCountryId; } }

    private bool IsMine(TroopUnit t)
    {
        return t != null && !t.isRemoteProxy && t.ownerCountryId == PlayerId;
    }

    private void Raise() { if (Changed != null) Changed(); }

    void Update()
    {
        if (Time.unscaledTime >= nextPrune)
        {
            nextPrune = Time.unscaledTime + 1f;
            Prune();
        }

        TickPlans();
        HandlePick();
        if (enableHotkeys) HandleHotkeys();
    }

    // ------------------------------------------------------------------ groups

    public ArmyGroup CreateFromSelection()
    {
        List<TroopUnit> picked = PickedFromSelection();
        if (picked.Count == 0) { Message("Select some divisions first, then create a group."); return null; }

        RemoveFromAllGroups(picked);
        ArmyGroup g = new ArmyGroup { id = nextId, name = "Army Group " + nextId };
        nextId++;
        g.troops.AddRange(picked);
        groups.Add(g);
        selected = g;
        Raise();
        return g;
    }

    public void AddSelectedTo(ArmyGroup g)
    {
        if (g == null) return;
        List<TroopUnit> picked = PickedFromSelection();
        if (picked.Count == 0) { Message("Select some divisions first."); return; }

        RemoveFromAllGroups(picked);
        g.troops.AddRange(picked);
        ApplyGeneralBonus(g);
        Raise();
    }

    public void Disband(ArmyGroup g)
    {
        if (g == null) return;
        CancelPlan(g);
        if (pickGroup == g) pickGroup = null;
        ResetBonus(g.troops);
        groups.Remove(g);
        if (selected == g) selected = null;
        Raise();
    }

    public void SelectGroup(ArmyGroup g)
    {
        if (g == null || army == null) return;
        army.DeselectAllTroops();
        foreach (TroopUnit t in g.troops)
        {
            if (t == null) continue;
            army.selectedTroops.Add(t);
            t.SetSelected(true);
        }
        selected = g;
        Message(g.name + ": " + army.selectedTroops.Count + " division(s) selected");
        Raise();
    }

    private List<TroopUnit> PickedFromSelection()
    {
        List<TroopUnit> picked = new List<TroopUnit>();
        if (army == null) return picked;
        foreach (TroopUnit t in army.selectedTroops)
            if (IsMine(t) && !picked.Contains(t)) picked.Add(t);
        return picked;
    }

    private void RemoveFromAllGroups(List<TroopUnit> troops)
    {
        foreach (ArmyGroup g in groups)
            g.troops.RemoveAll(t => troops.Contains(t));
        ResetBonus(troops);
    }

    private void Prune()
    {
        bool changed = false;
        for (int i = groups.Count - 1; i >= 0; i--)
        {
            ArmyGroup g = groups[i];
            int removed = g.troops.RemoveAll(t => t == null);
            if (removed > 0) changed = true;
            if (g.troops.Count == 0)
            {
                CancelPlan(g);
                if (pickGroup == g) pickGroup = null;
                groups.RemoveAt(i);
                if (selected == g) selected = null;
                changed = true;
            }
        }
        if (changed) Raise();
    }

    // ------------------------------------------------------------------ generals

    public void PickGeneral(ArmyGroup g)
    {
        if (g == null) return;
        if (roster == null) { Message("No personnel roster found in the scene."); return; }

        int countryId = PlayerId;
        List<GeneralProfile> all = roster.GetGeneralsFor(countryId);
        List<GeneralProfile> avail = new List<GeneralProfile>();
        if (all != null)
        {
            foreach (GeneralProfile gen in all)
            {
                if (gen == null) continue;
                bool usedElsewhere = false;
                foreach (ArmyGroup other in groups)
                {
                    if (other != g && other.general != null && other.general.name == gen.name) { usedElsewhere = true; break; }
                }
                if (!usedElsewhere) avail.Add(gen);
            }
        }
        if (avail.Count == 0) { Message("No free general: all of them lead another group."); return; }

        List<string> names = new List<string>();
        List<Sprite> portraits = new List<Sprite>();
        List<string> subtitles = new List<string>();
        foreach (GeneralProfile gen in avail)
        {
            names.Add(gen.name);
            portraits.Add(gen.portrait);
            subtitles.Add(gen.trait + " (" + gen.skillLevel + "★)");
        }

        PortraitPickerUI.Show("Assign General to " + g.name, names, portraits, subtitles, (idx) =>
        {
            if (idx < 0 || idx >= avail.Count) return;
            g.general = avail[idx];
            ApplyGeneralBonus(g);
            Raise();
        });
    }

    private float Skill(GeneralProfile gen)
    {
        if (gen == null) return 0f;
        try { return System.Convert.ToSingle(gen.skillLevel); }
        catch { return 1f; }
    }

    private void ApplyGeneralBonus(ArmyGroup g)
    {
        float bonus = g.general != null ? Skill(g.general) * generalBonusPerStar : 0f;
        foreach (TroopUnit t in g.troops) if (t != null) t.generalSkillBonus = bonus;
    }

    private void ResetBonus(List<TroopUnit> troops)
    {
        foreach (TroopUnit t in troops) if (t != null) t.generalSkillBonus = 0f;
    }

    // ------------------------------------------------------------------ orders

    /// <summary>
    /// Gives the group a task. The target is the country you last CLICKED on the map
    /// (the same one ArmyController tracks as selectedTargetCountryId).
    /// Attack and Concentrated Line first ask you to click a point on the map.
    /// </summary>
    public void Order(ArmyGroup g, GroupTask task)
    {
        if (g == null || army == null) return;
        pickGroup = null;

        if (task == GroupTask.Attack || task == GroupTask.ConcentratedLine)
        {
            pickGroup = g;
            pickTask = task;
            Message(PickHint);
            Raise();
            return;
        }

        CancelPlan(g);

        int target = g.targetCountryId;
        if (task != GroupTask.Garrison)
        {
            int clicked = army.selectedTargetCountryId;
            if (clicked != -1 && clicked != PlayerId) target = clicked;
            if (target == -1 || target == PlayerId)
            {
                Message("Click the target country on the map first, then press the order.");
                return;
            }
        }

        if (task == GroupTask.OffensiveLine)
        {
            string err;
            BattlePlan plan = BattlePlan.CreateLine(g, army, provinceSelector, target, false, Vector3.zero, out err);
            if (plan == null) { Message(err); return; }
            RegisterPlan(g, task, plan);
            return;
        }

        g.task = task;
        g.planStatus = "";
        g.targetCountryId = (task == GroupTask.Garrison) ? -1 : target;
        g.targetName = (task == GroupTask.Garrison) ? "" : CountryName(target);
        Dispatch(g);
        Raise();
    }

    /// <summary>Stops the current order / battle plan of a group (divisions stay where they are).</summary>
    public void CancelOrder(ArmyGroup g)
    {
        if (g == null) return;
        CancelPlan(g);
        if (pickGroup == g) pickGroup = null;

        Collider col = provinceSelector != null ? provinceSelector.GetComponent<Collider>() : null;
        foreach (TroopUnit t in g.troops)
        {
            if (t == null) continue;
            t.isGuardingBorder = false;
            if (col != null) t.OrderMove(t.transform.position, col, false);
        }
        g.task = GroupTask.None;
        g.planStatus = "";
        Message(g.name + ": order cancelled");
        Raise();
    }

    private void Dispatch(ArmyGroup g)
    {
        if (g == null || army == null || g.task == GroupTask.None) return;
        List<TroopUnit> live = g.troops.FindAll(t => t != null);
        if (live.Count == 0) return;

        int previousTarget = army.selectedTargetCountryId;
        army.DeselectAllTroops();
        army.selectedTroops.AddRange(live);
        army.selectedTargetCountryId = g.targetCountryId;

        switch (g.task)
        {
            case GroupTask.Invade:       army.OnClickAutoInvadeButton(); break;
            case GroupTask.NavalInvade:  army.OnClickAutoNavalInvadeButton(); break;
            case GroupTask.LandInvade:   army.OnClickAutoLandInvadeButton(); break;
            case GroupTask.BorderPatrol: army.OnClickBorderPatrolButton(); break;
            case GroupTask.Garrison:     army.OnClickGarrisonProtectCities(); break;
        }

        army.selectedTargetCountryId = previousTarget;
        army.DeselectAllTroops();
        Message(g.name + ": " + TaskLabel(g));
    }

    // ------------------------------------------------------------------ battle plans

    private void RegisterPlan(ArmyGroup g, GroupTask task, BattlePlan plan)
    {
        plans[g] = plan;
        g.task = task;
        g.targetCountryId = plan.targetCountryId;
        g.targetName = CountryName(plan.targetCountryId);
        g.planStatus = plan.status;

        if (task != GroupTask.Attack)
            FrontlineRefresher.Ensure().Track(PlayerId, plan.targetCountryId, true);

        Message(g.name + ": " + TaskLabel(g));
        Raise();
    }

    private void CancelPlan(ArmyGroup g)
    {
        BattlePlan p;
        if (plans.TryGetValue(g, out p))
        {
            p.Cancel();
            plans.Remove(g);
        }
    }

    private void TickPlans()
    {
        if (plans.Count == 0) return;

        bool changed = false;
        List<ArmyGroup> keys = new List<ArmyGroup>(plans.Keys);
        foreach (ArmyGroup g in keys)
        {
            BattlePlan p = plans[g];
            p.Tick();
            if (g.planStatus != p.status) { g.planStatus = p.status; changed = true; }
            if (p.finished) { plans.Remove(g); changed = true; }
        }
        if (changed) Raise();
    }

    private void HandlePick()
    {
        if (pickGroup == null) return;

        if (Input.GetKeyDown(KeyCode.Escape))
        {
            pickGroup = null;
            Message("Cancelled.");
            Raise();
            return;
        }

        if (!Input.GetMouseButtonDown(0)) return;
        if (army != null && army.IsPointerOverBlockingUI()) return;
        if (provinceSelector == null) return;

        Camera cam = (army != null && army.cam != null) ? army.cam : Camera.main;
        Collider col = provinceSelector.GetComponent<Collider>();
        if (cam == null || col == null) return;

        RaycastHit hit;
        if (!col.Raycast(cam.ScreenPointToRay(Input.mousePosition), out hit, 1000000f)) return;

        ArmyGroup g = pickGroup;
        GroupTask task = pickTask;
        pickGroup = null;
        StartPlanAtPoint(g, task, hit.point);
        Raise();
    }

    private void StartPlanAtPoint(ArmyGroup g, GroupTask task, Vector3 point)
    {
        CancelPlan(g);
        string err;
        BattlePlan plan;

        if (task == GroupTask.Attack)
        {
            plan = BattlePlan.CreateAttack(g, army, provinceSelector, point, out err);
        }
        else
        {
            int target = provinceSelector.GetCountryIdAtWorldPoint(point);
            if (target < 0 || target == PlayerId) target = army.selectedTargetCountryId;
            if (target < 0 || target == PlayerId)
            {
                Message("Click on the enemy country (or right on its border).");
                return;
            }
            plan = BattlePlan.CreateLine(g, army, provinceSelector, target, true, point, out err);
        }

        if (plan == null) { Message(err); return; }
        RegisterPlan(g, task, plan);
    }

    // ------------------------------------------------------------------ labels

    public string TaskLabel(ArmyGroup g)
    {
        switch (g.task)
        {
            case GroupTask.Invade:           return "Invading " + g.targetName;
            case GroupTask.NavalInvade:      return "Naval invasion of " + g.targetName;
            case GroupTask.LandInvade:       return "Land invasion of " + g.targetName;
            case GroupTask.BorderPatrol:     return "Patrolling border with " + g.targetName;
            case GroupTask.Garrison:         return "Garrisoning cities";
            case GroupTask.Attack:           return "Attack: " + g.planStatus;
            case GroupTask.OffensiveLine:    return "Offensive line vs " + g.targetName + " - " + g.planStatus;
            case GroupTask.ConcentratedLine: return "Concentrated push vs " + g.targetName + " - " + g.planStatus;
            default:                         return "No order";
        }
    }

    public string CountryName(int id)
    {
        if (id < 0) return "";
        if (provinceSelector != null)
        {
            CountryData cd = provinceSelector.GetCountryDataById(id);
            if (cd != null && !string.IsNullOrEmpty(cd.name)) return cd.name;
        }
        return "Country #" + id;
    }

    // ------------------------------------------------------------------ hotkeys / feedback

    private void HandleHotkeys()
    {
        if (EventSystem.current != null)
        {
            GameObject sel = EventSystem.current.currentSelectedGameObject;
            if (sel != null && sel.GetComponent<InputField>() != null) return;
        }

        bool ctrl = Input.GetKey(KeyCode.LeftControl) || Input.GetKey(KeyCode.RightControl);
        bool shift = Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);
        if (!ctrl && !shift) return;

        for (int i = 1; i <= 9; i++)
        {
            if (!Input.GetKeyDown((KeyCode)((int)KeyCode.Alpha0 + i))) continue;
            int idx = i - 1;
            if (ctrl)
            {
                if (idx < groups.Count) AddSelectedTo(groups[idx]);
                else CreateFromSelection();
            }
            else if (idx < groups.Count)
            {
                SelectGroup(groups[idx]);
            }
        }
    }

    private void Message(string s)
    {
        if (army != null && army.countryIdDisplay != null) army.countryIdDisplay.text = s;
        Debug.Log("[ArmyGroups] " + s);
    }
}