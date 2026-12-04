using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// Research Staff: small toggle button (bottom-left dock) opens a panel with the assigned scientist
/// (portrait card), a facility summary (Labs / Experimental / Research Facility counts) and a
/// "Change Scientist" button. Clicking a ResearchBuildingIcon on the map opens it for that country.
/// Needs UiTheme.cs.
/// </summary>
public class ScientistAssignmentUI : MonoBehaviour
{
    public static ScientistAssignmentUI Instance { get; private set; }

    [Header("Auto-found if left empty")]
    public PersonnelRosterManager rosterManager;

    [Header("Toggle button position")]
    public Vector2 toggleButtonAnchoredPos = new Vector2(16, 16);
    public Vector2 toggleButtonSize = new Vector2(210, 48);

    [Tooltip("Slot in the bottom-left button dock (0 = leftmost).")]
    public int dockSlot = 2;

    private Vector2 DockPos { get { return new Vector2(toggleButtonAnchoredPos.x, toggleButtonAnchoredPos.y + dockSlot * (toggleButtonSize.y + 8f)); } } // buttons stack vertically

    private const float PanelW = 360f;

    private GameObject canvasRoot;
    private GameObject panel;
    private bool isOpen = false;
    private int currentCountryId = -1;
    private ProvinceSelector provinceSelector;

    private Image portraitImage;
    private Text portraitPlaceholder;
    private Text nameLabel;
    private Text specialtyLabel;

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    void Start()
    {
        if (rosterManager == null) rosterManager = FindObjectOfType<PersonnelRosterManager>();
        provinceSelector = FindObjectOfType<ProvinceSelector>();
        HudUIKit.EnsureEventSystem();
        BuildToggleButton();
    }

    void OnEnable()  { ResearchBuildingIcon.OnFacilityClicked += HandleFacilityClicked; }
    void OnDisable() { ResearchBuildingIcon.OnFacilityClicked -= HandleFacilityClicked; }

    private void HandleFacilityClicked(ResearchBuildingIcon icon)
    {
        if (icon == null) return;
        OpenPanel(icon.countryId);
    }

    // ---------------------------------------------------------------
    //  Toggle button
    // ---------------------------------------------------------------
    private void BuildToggleButton()
    {
        canvasRoot = UiTheme.MakeCanvas("ScientistAssignmentCanvas", 200);

        Text t, d;
        Button b = UiTheme.MakeButton(canvasRoot.transform, "RESEARCH STAFF", "", UiTheme.BtnBlue,
            () => TogglePanel(GameState.SelectedPlayerCountryId), out t, out d);
        RectTransform rt = (RectTransform)b.transform;
        rt.anchorMin = rt.anchorMax = rt.pivot = Vector2.zero;
        rt.sizeDelta = toggleButtonSize;
        rt.anchoredPosition = DockPos;
        t.alignment = TextAnchor.MiddleCenter;
        t.rectTransform.offsetMin = new Vector2(8, 0);
    }

    private void TogglePanel(int countryId)
    {
        if (isOpen && countryId == currentCountryId) { ClosePanel(); return; }
        OpenPanel(countryId);
    }

    private void OpenPanel(int countryId)
    {
        currentCountryId = countryId;
        isOpen = true;
        BuildPanel();
        UiLayer.Raise(canvasRoot);
    }

    private void ClosePanel()
    {
        isOpen = false;
        if (panel != null) Destroy(panel);
        UiLayer.Lower(canvasRoot, 200);
    }

    // ---------------------------------------------------------------
    //  Panel
    // ---------------------------------------------------------------
    private void BuildPanel()
    {
        if (panel != null) Destroy(panel);

        RectTransform pr = UiTheme.Panel(canvasRoot.transform, "ScientistPanel", UiTheme.PanelBg, true);
        panel = pr.gameObject;
        pr.anchorMin = pr.anchorMax = pr.pivot = Vector2.zero;
        pr.sizeDelta = new Vector2(PanelW, 0f);
        pr.anchoredPosition = DockPos + new Vector2(toggleButtonSize.x + 10f, 0f);

        UiTheme.VStack(panel, 0, 0);
        ContentSizeFitter csf = panel.AddComponent<ContentSizeFitter>();
        csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
        csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;

        UiTheme.Header(panel.transform, "RESEARCH STAFF", GetCountryName(currentCountryId), ClosePanel);

        GameObject body = UiTheme.Container(panel.transform, "Body");
        UiTheme.VStack(body, 14, 6);

        // ---- scientist card ----
        UiTheme.SectionLabel(body.transform, "ASSIGNED SCIENTIST");
        RectTransform card = UiTheme.Panel(body.transform, "Card", UiTheme.CardBg, false);
        UiTheme.Size(card.gameObject, -1, 124);
        UiTheme.HStack(card.gameObject, 14, 14);

        RectTransform frame = UiTheme.Panel(card, "PortraitFrame", new Color(0.05f, 0.06f, 0.08f, 1f), true);
        UiTheme.Size(frame.gameObject, 96, 96);
        portraitImage = frame.GetComponent<Image>();
        portraitImage.preserveAspect = true;
        portraitPlaceholder = UiTheme.Label(frame, "?", 38, FontStyle.Bold, UiTheme.TextDim);

        GameObject info = UiTheme.Container(card, "Info");
        UiTheme.Size(info, -1, -1, 1);
        VerticalLayoutGroup iv = UiTheme.VStack(info, 0, 4);
        iv.childAlignment = TextAnchor.MiddleLeft;

        nameLabel = UiTheme.Label(info.transform, "No scientist assigned", 17, FontStyle.Bold, UiTheme.TextMain, TextAnchor.LowerLeft);
        UiTheme.Size(nameLabel.gameObject, -1, 30);
        specialtyLabel = UiTheme.Label(info.transform, "", 12, FontStyle.Italic, UiTheme.TextDim, TextAnchor.UpperLeft);
        UiTheme.Size(specialtyLabel.gameObject, -1, 44);

        // ---- facilities ----
        UiTheme.SectionLabel(body.transform, "RESEARCH FACILITIES");
        AddFacilityRow(body.transform, ResearchBuildingMapIcons.FacilityType.ResearchLab, "Research Lab");
        AddFacilityRow(body.transform, ResearchBuildingMapIcons.FacilityType.ExperimentalFacility, "Experimental Facility");
        AddFacilityRow(body.transform, ResearchBuildingMapIcons.FacilityType.ResearchFacility, "Research Facility");

        // ---- change button (only for your own staff) ----
        GameObject spacer = UiTheme.Container(body.transform, "Spacer");
        UiTheme.Size(spacer, -1, 6);

        bool isOwn = currentCountryId == GameState.SelectedPlayerCountryId;
        Text ct, cd;
        Button change = UiTheme.MakeButton(body.transform, "Change Scientist",
            isOwn ? "Pick from your available scientists" : "You can only manage your own research staff",
            UiTheme.BtnBlue, OpenScientistPicker, out ct, out cd);
        UiTheme.Size(change.gameObject, -1, 58);
        change.interactable = isOwn;

        RefreshAssignedLabel();
    }

    private void AddFacilityRow(Transform parent, ResearchBuildingMapIcons.FacilityType type, string label)
    {
        GameObject row = UiTheme.Container(parent, label + "Row");
        UiTheme.Size(row, -1, 26);
        UiTheme.HStack(row, 0, 10);

        Color swatchColor = UiTheme.TextDim;
        int count = 0;
        ResearchBuildingMapIcons icons = ResearchBuildingMapIcons.Instance;
        if (icons != null)
        {
            count = icons.CountOfType(currentCountryId, type);
            foreach (ResearchBuildingMapIcons.FacilityIconSet set in icons.facilityTypes)
                if (set.type == type) { swatchColor = set.badgeColor; break; }
        }

        RectTransform swatch = UiTheme.Panel(row.transform, "Swatch", swatchColor, true);
        UiTheme.Size(swatch.gameObject, 16, 16);

        Text name = UiTheme.Label(row.transform, label, 14, FontStyle.Normal, UiTheme.TextMain, TextAnchor.MiddleLeft);
        UiTheme.Size(name.gameObject, -1, 24, 1);

        Text cnt = UiTheme.Label(row.transform, icons != null ? "x" + count : "-", 14, FontStyle.Bold, UiTheme.Accent, TextAnchor.MiddleRight);
        UiTheme.Size(cnt.gameObject, 44, 24);
    }

    // ---------------------------------------------------------------
    //  Scientist assignment
    // ---------------------------------------------------------------
    private void OpenScientistPicker()
    {
        if (rosterManager == null) return;
        int countryId = currentCountryId;
        List<ScientistProfile> scientists = rosterManager.GetScientistsFor(countryId);

        List<string> names = new List<string>();
        List<Sprite> portraits = new List<Sprite>();
        List<string> subtitles = new List<string>();
        foreach (ScientistProfile s in scientists)
        {
            names.Add(s.name);
            portraits.Add(s.portrait);
            subtitles.Add(s.specialty);
        }

        PortraitPickerUI.Show("Assign Scientist", names, portraits, subtitles, (idx) =>
        {
            rosterManager.AssignScientist(countryId, scientists[idx]);
            RefreshAssignedLabel();
        });
    }

    private void RefreshAssignedLabel()
    {
        if (rosterManager == null || nameLabel == null) return;
        ScientistProfile assigned = rosterManager.GetAssignedScientist(currentCountryId);
        bool has = assigned != null;
        if (has && assigned.portrait == null)
        {
            ScientistProfile sp = assigned;
            PortraitFetcher.Instance.RequestPerson(sp.name, false, spr =>
            {
                if (spr == null) return;
                sp.portrait = spr;
                if (isOpen && panel != null) RefreshAssignedLabel();
            });
        }

        nameLabel.text = has ? assigned.name : "No scientist assigned";
        specialtyLabel.text = has ? assigned.specialty : "Assign one to speed up research.";

        Sprite shown = null;
        if (has)
        {
            shown = PortraitFetcher.Instance.TryGetLocal(assigned.name);   // your saved photo wins
            if (shown == null) shown = assigned.portrait;
        }
        bool hasSprite = shown != null;
        if (portraitImage != null)
        {
            portraitImage.sprite = shown;
            portraitImage.color = hasSprite ? Color.white : new Color(0.05f, 0.06f, 0.08f, 1f);
        }
        if (portraitPlaceholder != null) portraitPlaceholder.gameObject.SetActive(!hasSprite);
    }

    private string GetCountryName(int countryId)
    {
        if (countryId == GameState.SelectedPlayerCountryId) return GameState.SelectedPlayerCountryName;
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector != null && provinceSelector.worldData != null)
        {
            CountryData cd = provinceSelector.worldData.countries.Find(c => c.id == countryId);
            if (cd != null && !string.IsNullOrEmpty(cd.name)) return cd.name;
        }
        return "Country #" + countryId;
    }
}