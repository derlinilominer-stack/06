using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// Army Command: a small toggle button (bottom-left) that opens a compact, organised panel.
/// Actions are grouped (Selection / Invasion / Defence / Loadout), every button shows its name
/// and what it does. Still wires into the EXISTING ArmyController methods -- nothing there changes.
/// Needs UiTheme.cs.
/// </summary>
public class ArmyCommandBarUI : MonoBehaviour
{
    public static ArmyCommandBarUI Instance { get; private set; }

    [Header("Auto-found if left empty")]
    public ArmyController armyController;
    public DoctrineManager doctrineManager;
    public PersonnelRosterManager rosterManager;

    [Header("Toggle button position")]
    public Vector2 toggleButtonAnchoredPos = new Vector2(16, 16);
    public Vector2 toggleButtonSize = new Vector2(200, 48);

    [Tooltip("Slot in the bottom-left button dock (0 = bottom).")]
    public int dockSlot = 0;

    private Vector2 DockPos { get { return new Vector2(toggleButtonAnchoredPos.x, toggleButtonAnchoredPos.y + dockSlot * (toggleButtonSize.y + 8f)); } } // dock buttons stack vertically

    private const float PanelW = 540f;
    private const float CellH = 60f;
    private const float Gap = 8f;

    private GameObject canvasRoot;
    private GameObject panel;
    private bool isOpen = false;

    private Text doctrineLabel;
    private Text generalNameLabel;

    private struct ActionDef { public string title; public string description; public Color color; public System.Action action; }

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    void Start()
    {
        if (armyController == null) armyController = FindObjectOfType<ArmyController>();
        if (doctrineManager == null) doctrineManager = FindObjectOfType<DoctrineManager>();
        if (rosterManager == null) rosterManager = FindObjectOfType<PersonnelRosterManager>();

        HudUIKit.EnsureEventSystem();
        BuildToggleButton();
    }

    // ---------------------------------------------------------------
    //  Toggle button
    // ---------------------------------------------------------------
    private void BuildToggleButton()
    {
        canvasRoot = UiTheme.MakeCanvas("ArmyCommandCanvas", 200);

        Text t, d;
        Button b = UiTheme.MakeButton(canvasRoot.transform, "ARMY COMMAND", "", UiTheme.BtnGreen, TogglePanel, out t, out d);
        RectTransform rt = (RectTransform)b.transform;
        rt.anchorMin = rt.anchorMax = rt.pivot = Vector2.zero;
        rt.sizeDelta = toggleButtonSize;
        rt.anchoredPosition = DockPos;
        t.alignment = TextAnchor.MiddleCenter;
        t.rectTransform.offsetMin = new Vector2(8, 0);
    }

    private void TogglePanel()
    {
        isOpen = !isOpen;
        if (isOpen) { BuildPanel(); UiLayer.Raise(canvasRoot); }          // draw in front of every other HUD canvas
        else { if (panel != null) Destroy(panel); UiLayer.Lower(canvasRoot, 200); }
    }

    // ---------------------------------------------------------------
    //  Panel (only exists while open)
    // ---------------------------------------------------------------
    private void BuildPanel()
    {
        if (panel != null) Destroy(panel);

        RectTransform pr = UiTheme.Panel(canvasRoot.transform, "CommandPanel", UiTheme.PanelBg, true);
        panel = pr.gameObject;
        pr.anchorMin = pr.anchorMax = pr.pivot = Vector2.zero;
        pr.sizeDelta = new Vector2(PanelW, 0f);
        pr.anchoredPosition = DockPos + new Vector2(toggleButtonSize.x + 10f, 0f); // opens to the RIGHT of the dock so it never covers the other dock buttons

        UiTheme.VStack(panel, 0, 0);
        ContentSizeFitter csf = panel.AddComponent<ContentSizeFitter>();
        csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
        csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;

        UiTheme.Header(panel.transform, "ARMY COMMAND", "Orders for your divisions", TogglePanel);

        GameObject body = UiTheme.Container(panel.transform, "Body");
        UiTheme.VStack(body, 12, 4);

        AddSection(body.transform, "SELECTION", new List<ActionDef>
        {
            new ActionDef { title = "Select All",      description = "Select every division you own",    color = UiTheme.BtnNeutral, action = () => armyController?.SelectAllPlayerTroops() },
            new ActionDef { title = "Deselect",        description = "Clear the current selection",      color = UiTheme.BtnNeutral, action = () => armyController?.DeselectAllTroops() },
            new ActionDef { title = "Split Division",  description = "Split the selected division in two", color = UiTheme.BtnNeutral, action = () => armyController?.OnClickSplitSelectedTroops() },
        });

        AddSection(body.transform, "INVASION", new List<ActionDef>
        {
            new ActionDef { title = "Auto-Invade",  description = "Invade the enemy, by land or sea", color = UiTheme.BtnRed, action = () => armyController?.OnClickAutoInvadeButton() },
            new ActionDef { title = "Naval Invade", description = "Auto-invade by sea only",         color = UiTheme.BtnRed, action = () => armyController?.OnClickAutoNavalInvadeButton() },
            new ActionDef { title = "Land Invade",  description = "Auto-invade by land only",        color = UiTheme.BtnRed, action = () => armyController?.OnClickAutoLandInvadeButton() },
        });

        AddSection(body.transform, "DEFENCE", new List<ActionDef>
        {
            new ActionDef { title = "Border Patrol",    description = "Guard your borders automatically", color = UiTheme.BtnBlue, action = () => armyController?.OnClickBorderPatrolButton() },
            new ActionDef { title = "Garrison Cities",  description = "Station troops in your cities",    color = UiTheme.BtnBlue, action = () => armyController?.OnClickGarrisonProtectCities() },
        });

        // ---- loadout: doctrine + general side by side ----
        UiTheme.SectionLabel(body.transform, "LOADOUT");
        GameObject row = UiTheme.Container(body.transform, "LoadoutRow");
        UiTheme.Size(row, -1, CellH);
        HorizontalLayoutGroup hlg = UiTheme.HStack(row, 0, Gap);
        hlg.childForceExpandWidth = true;

        Text dTitle, dDesc, gTitle, gDesc;
        Button doctrineBtn = UiTheme.MakeButton(row.transform, "Doctrine: ...", "Click to cycle your land doctrine", UiTheme.BtnGold, CycleDoctrine, out dTitle, out dDesc);
        Button generalBtn  = UiTheme.MakeButton(row.transform, "No General", "Click to assign a general", UiTheme.BtnGold, OpenGeneralPicker, out gTitle, out gDesc);
        UiTheme.Size(doctrineBtn.gameObject, -1, CellH, 1);
        UiTheme.Size(generalBtn.gameObject, -1, CellH, 1);
        doctrineLabel = dTitle;
        generalNameLabel = gTitle;

        RefreshDoctrineLabel();
        RefreshGeneralLabel();
    }

    private void AddSection(Transform parent, string heading, List<ActionDef> actions)
    {
        UiTheme.SectionLabel(parent, heading);

        int rows = Mathf.CeilToInt(actions.Count / 2f);
        GameObject grid = UiTheme.Container(parent, heading + "Grid");
        UiTheme.Size(grid, -1, rows * CellH + (rows - 1) * Gap);

        float cellW = (PanelW - 24f - Gap) / 2f;
        GridLayoutGroup glg = grid.AddComponent<GridLayoutGroup>();
        glg.cellSize = new Vector2(cellW, CellH);
        glg.spacing = new Vector2(Gap, Gap);
        glg.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
        glg.constraintCount = 2;

        foreach (ActionDef a in actions)
        {
            System.Action act = a.action;
            Text t, d;
            UiTheme.MakeButton(grid.transform, a.title, a.description, a.color, () => { if (act != null) act(); }, out t, out d);
        }
    }

    // ---------------------------------------------------------------
    //  Doctrine / general
    // ---------------------------------------------------------------
    private void CycleDoctrine()
    {
        if (doctrineManager == null) return;
        doctrineManager.CycleNext(GameState.SelectedPlayerCountryId);
        RefreshDoctrineLabel();
    }

    private void RefreshDoctrineLabel()
    {
        if (doctrineLabel == null) return;
        if (doctrineManager == null) { doctrineLabel.text = "Doctrine: N/A"; return; }
        DoctrineDef def = doctrineManager.GetBonus(GameState.SelectedPlayerCountryId);
        doctrineLabel.text = "Doctrine: " + def.displayName;
    }

    private void OpenGeneralPicker()
    {
        if (rosterManager == null) return;
        int countryId = GameState.SelectedPlayerCountryId;
        List<GeneralProfile> generals = rosterManager.GetGeneralsFor(countryId);

        List<string> names = new List<string>();
        List<Sprite> portraits = new List<Sprite>();
        List<string> subtitles = new List<string>();
        foreach (GeneralProfile g in generals)
        {
            names.Add(g.name);
            portraits.Add(g.portrait);
            subtitles.Add(g.trait + " (" + g.skillLevel + "★)");
        }

        PortraitPickerUI.Show("Assign General", names, portraits, subtitles, (idx) =>
        {
            rosterManager.AssignGeneral(countryId, generals[idx]);
            RefreshGeneralLabel();
        });
    }

    private void RefreshGeneralLabel()
    {
        if (rosterManager == null || generalNameLabel == null) return;
        GeneralProfile assigned = rosterManager.GetAssignedGeneral(GameState.SelectedPlayerCountryId);
        generalNameLabel.text = assigned == null ? "No General" : assigned.name;
    }
}