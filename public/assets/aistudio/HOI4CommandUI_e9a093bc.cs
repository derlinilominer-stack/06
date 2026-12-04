using UnityEngine;
using UnityEngine.UI;
using System.IO;
using System.Collections.Generic;

public class HOI4CommandUI : MonoBehaviour
{
    public static HOI4CommandUI Instance { get; private set; }

    [Header("Window Hotkey")]
    public KeyCode toggleKey = KeyCode.U;
    public bool isWindowOpen = false;

    private GameObject rootCanvasObj;
    private GameObject mainPanel;
    private Text headerStatsText;
    private Image headerFlagImage;
    private Text tabNoticeText;

    private enum Tab { FocusTree, Decisions, Production, Templates, Recruitment, Diplomacy, WarTheater }
    private Tab activeTab = Tab.FocusTree;

    private GameObject focusScrollObj;
    private RectTransform focusContentRect;
    private Transform decisionContent;
    private Transform productionContent;
    private Transform templateContent;
    private Transform recruitContent;
    private Transform diplomacyContent;
    private Transform warTheatersContent;

    private HOI4ProductionManager.TrainingDivision divisionAwaitingDeployment = null;

    void Awake()
    {
        if (Instance == null) Instance = this;
    }

    void Start()
    {
        BuildInterface();
        SetWindowVisible(false);
        FocusIconProvider.PreloadMajorNations();
    }

    void Update()
    {
        if (Input.GetKeyDown(toggleKey)) ToggleWindow();

        if (isWindowOpen && mainPanel != null && mainPanel.activeSelf)
        {
            UpdateLiveStats();
        }

        if (divisionAwaitingDeployment != null && Input.GetMouseButtonDown(0))
        {
            if (UnityEngine.EventSystems.EventSystem.current != null &&
                UnityEngine.EventSystems.EventSystem.current.IsPointerOverGameObject())
                return;

            Ray ray = Camera.main.ScreenPointToRay(Input.mousePosition);
            if (Physics.Raycast(ray, out RaycastHit hit))
            {
                ProvinceSelector prov = FindObjectOfType<ProvinceSelector>();
                int clickCountry = prov != null ? prov.GetCountryIdAtWorldPoint(hit.point) : -1;

                if (clickCountry == GameState.SelectedPlayerCountryId)
                {
                    bool ok = HOI4ProductionManager.Instance.DeployTrainedDivision(divisionAwaitingDeployment, hit.point);
                    if (ok)
                    {
                        SetNotice($"<color=green>Deployed {divisionAwaitingDeployment.divisionName}!</color>");
                        divisionAwaitingDeployment = null;
                        RefreshTabs();
                    }
                }
                else
                {
                    SetNotice("<color=red>Can only deploy divisions in friendly territory!</color>");
                }
            }
        }
    }

    public void ToggleWindow() => SetWindowVisible(!isWindowOpen);

    public void SetWindowVisible(bool visible)
    {
        isWindowOpen = visible;
        if (mainPanel != null) mainPanel.SetActive(visible);
        if (visible)
        {
            UpdateHeaderFlag();
            RefreshTabs();
        }
    }

    private void SetNotice(string msg)
    {
        if (tabNoticeText != null) tabNoticeText.text = msg;
    }

    private void BuildInterface()
    {
        rootCanvasObj = new GameObject("HOI4Command_Canvas");
        Canvas canvas = rootCanvasObj.AddComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        canvas.sortingOrder = 95;

        CanvasScaler scaler = rootCanvasObj.AddComponent<CanvasScaler>();
        scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
        scaler.referenceResolution = new Vector2(1920, 1080);
        rootCanvasObj.AddComponent<GraphicRaycaster>();

        GameObject hudBtnObj = new GameObject("HOI4_HUD_Button");
        hudBtnObj.transform.SetParent(rootCanvasObj.transform, false);
        Image hudImg = hudBtnObj.AddComponent<Image>();
        hudImg.color = new Color(0.12f, 0.16f, 0.22f, 0.95f);
        Button hudBtn = hudBtnObj.AddComponent<Button>();
        hudBtn.onClick.AddListener(ToggleWindow);

        RectTransform hudRt = hudBtnObj.GetComponent<RectTransform>();
        HudLayout.PlaceButton(hudRt, HudLayout.SlotSupreme);   // right-hand button stack

        GameObject hudTxtObj = new GameObject("Text");
        hudTxtObj.transform.SetParent(hudBtnObj.transform, false);
        Text hudTxt = hudTxtObj.AddComponent<Text>();
        hudTxt.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        hudTxt.text = "★ SUPREME COMMAND (U)";
        hudTxt.fontSize = 12;
        hudTxt.fontStyle = FontStyle.Bold;
        hudTxt.alignment = TextAnchor.MiddleCenter;
        hudTxt.color = Color.cyan;
        hudTxtObj.GetComponent<RectTransform>().sizeDelta = hudRt.sizeDelta;

        mainPanel = new GameObject("HOI4_MainPanel");
        mainPanel.transform.SetParent(rootCanvasObj.transform, false);
        Image mainBg = mainPanel.AddComponent<Image>();
        mainBg.color = new Color(0.08f, 0.10f, 0.13f, 0.98f);

        RectTransform panelRt = mainPanel.GetComponent<RectTransform>();
        panelRt.anchorMin = new Vector2(0.5f, 0.5f);
        panelRt.anchorMax = new Vector2(0.5f, 0.5f);
        panelRt.pivot = new Vector2(0.5f, 0.5f);
        panelRt.sizeDelta = new Vector2(1200f, 700f);

        GameObject headerObj = new GameObject("Header");
        headerObj.transform.SetParent(mainPanel.transform, false);
        Image headerBg = headerObj.AddComponent<Image>();
        headerBg.color = new Color(0.13f, 0.17f, 0.23f, 1f);
        RectTransform headerRt = headerObj.GetComponent<RectTransform>();
        headerRt.anchorMin = new Vector2(0f, 1f);
        headerRt.anchorMax = new Vector2(1f, 1f);
        headerRt.pivot = new Vector2(0.5f, 1f);
        headerRt.sizeDelta = new Vector2(0f, 65f);

        GameObject flagObj = new GameObject("HeaderFlag");
        flagObj.transform.SetParent(headerObj.transform, false);
        headerFlagImage = flagObj.AddComponent<Image>();
        RectTransform flagRt = flagObj.GetComponent<RectTransform>();
        flagRt.anchorMin = new Vector2(0f, 0.5f);
        flagRt.anchorMax = new Vector2(0f, 0.5f);
        flagRt.pivot = new Vector2(0f, 0.5f);
        flagRt.sizeDelta = new Vector2(52f, 34f);
        flagRt.anchoredPosition = new Vector2(15f, 0f);

        GameObject statsObj = new GameObject("HeaderStats");
        statsObj.transform.SetParent(headerObj.transform, false);
        headerStatsText = statsObj.AddComponent<Text>();
        headerStatsText.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        headerStatsText.fontSize = 13;
        headerStatsText.fontStyle = FontStyle.Bold;
        headerStatsText.color = Color.white;
        headerStatsText.alignment = TextAnchor.MiddleLeft;
        RectTransform statsRt = statsObj.GetComponent<RectTransform>();
        statsRt.anchorMin = Vector2.zero;
        statsRt.anchorMax = Vector2.one;
        statsRt.offsetMin = new Vector2(78f, 0f);
        statsRt.offsetMax = new Vector2(-50f, 0f);

        GameObject closeObj = new GameObject("CloseButton");
        closeObj.transform.SetParent(headerObj.transform, false);
        Button closeBtn = closeObj.AddComponent<Button>();
        Image closeImg = closeObj.AddComponent<Image>();
        closeImg.color = new Color(0.8f, 0.2f, 0.2f, 0.95f);
        closeBtn.onClick.AddListener(() => SetWindowVisible(false));
        RectTransform closeRt = closeObj.GetComponent<RectTransform>();
        closeRt.anchorMin = new Vector2(1f, 0.5f);
        closeRt.anchorMax = new Vector2(1f, 0.5f);
        closeRt.pivot = new Vector2(1f, 0.5f);
        closeRt.sizeDelta = new Vector2(36f, 36f);
        closeRt.anchoredPosition = new Vector2(-15f, 0f);

        GameObject closeTxtObj = new GameObject("X");
        closeTxtObj.transform.SetParent(closeObj.transform, false);
        Text closeTxt = closeTxtObj.AddComponent<Text>();
        closeTxt.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        closeTxt.text = "X";
        closeTxt.fontSize = 18;
        closeTxt.fontStyle = FontStyle.Bold;
        closeTxt.alignment = TextAnchor.MiddleCenter;
        closeTxt.color = Color.white;
        closeTxtObj.GetComponent<RectTransform>().sizeDelta = closeRt.sizeDelta;

        float tabW = 166f;
        CreateTabButton("NATIONAL FOCUS", Tab.FocusTree, 15f + (tabW * 0), tabW);
        CreateTabButton("DECISIONS & PP", Tab.Decisions, 15f + (tabW * 1), tabW);
        CreateTabButton("MILITARY INDUSTRY", Tab.Production, 15f + (tabW * 2), tabW);
        CreateTabButton("DIVISION DESIGNER", Tab.Templates, 15f + (tabW * 3), tabW);
        CreateTabButton("RECRUIT & DEPLOY", Tab.Recruitment, 15f + (tabW * 4), tabW);
        CreateTabButton("DIPLOMACY & PACTS", Tab.Diplomacy, 15f + (tabW * 5), tabW);
        CreateTabButton("WAR THEATERS", Tab.WarTheater, 15f + (tabW * 6), tabW);

        GameObject noticeObj = new GameObject("NoticeText");
        noticeObj.transform.SetParent(mainPanel.transform, false);
        tabNoticeText = noticeObj.AddComponent<Text>();
        tabNoticeText.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        tabNoticeText.fontSize = 13;
        tabNoticeText.alignment = TextAnchor.MiddleLeft;
        tabNoticeText.color = Color.yellow;
        RectTransform noticeRt = noticeObj.GetComponent<RectTransform>();
        noticeRt.anchorMin = new Vector2(0f, 0f);
        noticeRt.anchorMax = new Vector2(1f, 0f);
        noticeRt.sizeDelta = new Vector2(-40f, 32f);
        noticeRt.anchoredPosition = new Vector2(20f, 15f);

        Build2DFocusCanvas();

        decisionContent = CreateScrollArea("DecisionScroll");
        productionContent = CreateScrollArea("ProductionScroll");
        templateContent = CreateScrollArea("TemplateScroll");
        recruitContent = CreateScrollArea("RecruitScroll");
        diplomacyContent = CreateScrollArea("DiplomacyScroll");
        warTheatersContent = CreateScrollArea("WarTheatersScroll");
    }

    private void Build2DFocusCanvas()
    {
        focusScrollObj = new GameObject("Focus2DScroll");
        focusScrollObj.transform.SetParent(mainPanel.transform, false);
        RectTransform sRt = focusScrollObj.AddComponent<RectTransform>();
        sRt.anchorMin = new Vector2(0f, 0f);
        sRt.anchorMax = new Vector2(1f, 1f);
        sRt.offsetMin = new Vector2(20f, 50f);
        sRt.offsetMax = new Vector2(-20f, -118f);

        ScrollRect sr = focusScrollObj.AddComponent<ScrollRect>();
        sr.horizontal = true;
        sr.vertical = true;

        GameObject viewport = new GameObject("Viewport");
        viewport.transform.SetParent(focusScrollObj.transform, false);
        RectTransform vpRt = viewport.AddComponent<RectTransform>();
        vpRt.anchorMin = Vector2.zero;
        vpRt.anchorMax = Vector2.one;
        vpRt.sizeDelta = Vector2.zero;
        viewport.AddComponent<Mask>().showMaskGraphic = false;
        viewport.AddComponent<Image>().color = new Color(0.06f, 0.08f, 0.10f, 1f);

        GameObject content = new GameObject("TreeContent");
        content.transform.SetParent(viewport.transform, false);
        focusContentRect = content.AddComponent<RectTransform>();
        focusContentRect.anchorMin = new Vector2(0f, 1f);
        focusContentRect.anchorMax = new Vector2(0f, 1f);
        focusContentRect.pivot = new Vector2(0f, 1f);
        focusContentRect.sizeDelta = new Vector2(1900f, 950f);

        sr.viewport = vpRt;
        sr.content = focusContentRect;
    }

    private void CreateTabButton(string label, Tab tab, float xPos, float width)
    {
        GameObject btnObj = new GameObject("Tab_" + tab);
        btnObj.transform.SetParent(mainPanel.transform, false);
        Image img = btnObj.AddComponent<Image>();
        img.color = new Color(0.16f, 0.20f, 0.26f, 1f);
        Button btn = btnObj.AddComponent<Button>();
        btn.onClick.AddListener(() => { activeTab = tab; RefreshTabs(); });

        RectTransform rt = btnObj.GetComponent<RectTransform>();
        rt.anchorMin = new Vector2(0f, 1f);
        rt.anchorMax = new Vector2(0f, 1f);
        rt.pivot = new Vector2(0f, 1f);
        rt.sizeDelta = new Vector2(width - 4f, 36f);
        rt.anchoredPosition = new Vector2(xPos, -72f);

        GameObject txtObj = new GameObject("Text");
        txtObj.transform.SetParent(btnObj.transform, false);
        Text txt = txtObj.AddComponent<Text>();
        txt.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        txt.text = label;
        txt.fontSize = 11;
        txt.fontStyle = FontStyle.Bold;
        txt.alignment = TextAnchor.MiddleCenter;
        txt.color = Color.white;
        txt.GetComponent<RectTransform>().sizeDelta = rt.sizeDelta;
    }

    private Transform CreateScrollArea(string name)
    {
        GameObject scrollObj = new GameObject(name);
        scrollObj.transform.SetParent(mainPanel.transform, false);
        RectTransform sRt = scrollObj.AddComponent<RectTransform>();
        sRt.anchorMin = new Vector2(0f, 0f);
        sRt.anchorMax = new Vector2(1f, 1f);
        sRt.offsetMin = new Vector2(20f, 50f);
        sRt.offsetMax = new Vector2(-20f, -118f);

        ScrollRect sr = scrollObj.AddComponent<ScrollRect>();
        sr.horizontal = false;
        sr.vertical = true;

        GameObject viewport = new GameObject("Viewport");
        viewport.transform.SetParent(scrollObj.transform, false);
        RectTransform vpRt = viewport.AddComponent<RectTransform>();
        vpRt.anchorMin = Vector2.zero;
        vpRt.anchorMax = Vector2.one;
        vpRt.sizeDelta = Vector2.zero;
        viewport.AddComponent<Mask>().showMaskGraphic = false;
        viewport.AddComponent<Image>();

        GameObject content = new GameObject("Content");
        content.transform.SetParent(viewport.transform, false);
        RectTransform cRt = content.AddComponent<RectTransform>();
        cRt.anchorMin = new Vector2(0f, 1f);
        cRt.anchorMax = new Vector2(1f, 1f);
        cRt.pivot = new Vector2(0f, 1f);
        cRt.sizeDelta = new Vector2(0f, 600f);

        VerticalLayoutGroup vlg = content.AddComponent<VerticalLayoutGroup>();
        vlg.childControlWidth = true;
        vlg.childControlHeight = false;
        vlg.childForceExpandWidth = true;
        vlg.childForceExpandHeight = false;
        vlg.spacing = 10;

        ContentSizeFitter csf = content.AddComponent<ContentSizeFitter>();
        csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

        sr.viewport = vpRt;
        sr.content = cRt;
        return content.transform;
    }

    private void UpdateHeaderFlag()
    {
        if (headerFlagImage == null) return;
        string name = GameState.SelectedPlayerCountryName;

        string ideology = "neutral";
        if (name.ToLower().Contains("communist")) ideology = "communist";
        else if (name.ToLower().Contains("monarch")) ideology = "monarchist";
        else if (name.ToLower().Contains("democrat")) ideology = "democratic";

        if (FlagDownloadManager.Instance != null)
        {
            FlagDownloadManager.Instance.GetFlag(name, ideology, sp =>
            {
                if (sp != null && headerFlagImage != null)
                {
                    headerFlagImage.sprite = sp;
                    headerFlagImage.enabled = true;
                }
            });
        }
    }

    private void UpdateLiveStats()
    {
        int pId = GameState.SelectedPlayerCountryId;
        HOI4ProductionManager pm = HOI4ProductionManager.Instance;
        PoliticsManager pol = PoliticsManager.Instance;
        EconomyManager eco = EconomyManager.Instance;
        if (pm == null) return;

        int totalMil = pm.GetProductionData(pId).totalMilitaryFactories;
        int freeMil = pm.GetFreeFactories(pId);
        int activeTroops = HOI4ProductionManager.GetCountryTotalTroops(pId);
        int maxTroops = HOI4ProductionManager.GetCountryMaxTroopLimit(pId);

        float pp = pol != null ? pol.GetData(pId).politicalPower : 100f;
        float stab = pol != null ? pol.GetData(pId).stability * 100f : 70f;
        float ws = pol != null ? pol.GetData(pId).warSupport * 100f : 50f;
        float money = eco != null ? eco.currentMoney : 0f;
        int civFac = eco != null ? eco.civilianFactories : 0;

        headerStatsText.text = $"<b>{GameState.SelectedPlayerCountryName.ToUpper()}</b>  |  " +
                               $"PP: <color=cyan>{pp:F0}</color>  |  " +
                               $"Stab: <color=yellow>{stab:F0}%</color>  |  " +
                               $"War Support: <color=orange>{ws:F0}%</color>  |  " +
                               $"Treasury: <color=green>${money:N0}</color>  |  " +
                               $"Civs: <color=white>{civFac}</color>  |  " +
                               $"Mils: <color=orange>{totalMil - freeMil}/{totalMil}</color>  |  " +
                               $"Troops: <color=cyan>{activeTroops}/{maxTroops}</color>";
    }

    public void RefreshTabs()
    {
        if (focusScrollObj != null) focusScrollObj.SetActive(activeTab == Tab.FocusTree);
        if (decisionContent != null) decisionContent.parent.parent.gameObject.SetActive(activeTab == Tab.Decisions);
        if (productionContent != null) productionContent.parent.parent.gameObject.SetActive(activeTab == Tab.Production);
        if (templateContent != null) templateContent.parent.parent.gameObject.SetActive(activeTab == Tab.Templates);
        if (recruitContent != null) recruitContent.parent.parent.gameObject.SetActive(activeTab == Tab.Recruitment);
        if (diplomacyContent != null) diplomacyContent.parent.parent.gameObject.SetActive(activeTab == Tab.Diplomacy);
        if (warTheatersContent != null) warTheatersContent.parent.parent.gameObject.SetActive(activeTab == Tab.WarTheater);

        switch (activeTab)
        {
            case Tab.FocusTree: Render2DFocusTree(); break;
            case Tab.Decisions: RenderCategorizedDecisions(); break;
            case Tab.Production: RenderProductionTab(); break;
            case Tab.Templates: RenderTemplateDesignerTab(); break;
            case Tab.Recruitment: RenderRecruitmentTab(); break;
            case Tab.Diplomacy: RenderDiplomacyTab(); break;
            case Tab.WarTheater: RenderWarTheaterTab(); break;
        }
    }

   private void Render2DFocusTree()
    {
        ClearContainer(focusContentRect);
        int pId = GameState.SelectedPlayerCountryId;
        string pName = GameState.SelectedPlayerCountryName;
        FocusTreeManager ftm = FocusTreeManager.Instance;
        if (ftm == null) return;

        NationalFocus activeFocus = ftm.GetActiveFocus(pId);
        List<NationalFocus> tree = ftm.GetTreeForCountry(pId, pName);

        Dictionary<string, Vector2> nodeCenterPositions = new Dictionary<string, Vector2>();

        float colWidth = 260f;
        float rowHeight = 170f;
        float startX = 60f;
        float startY = -50f;

        // Dynamically compute max bounds so scroll bars cover the entire tree perfectly
        int maxCol = 0;
        int maxRow = 0;
        foreach (var focus in tree)
        {
            if (focus.gridColumn > maxCol) maxCol = focus.gridColumn;
            if (focus.gridRow > maxRow) maxRow = focus.gridRow;
        }
        float totalWidth = Mathf.Max(1900f, startX + (maxCol + 2) * colWidth);
        float totalHeight = Mathf.Max(950f, startY + (maxRow + 2) * rowHeight);
        focusContentRect.sizeDelta = new Vector2(totalWidth, totalHeight);

        foreach (var focus in tree)
        {
            float posX = startX + (focus.gridColumn * colWidth);
            float posY = startY - (focus.gridRow * rowHeight);
            nodeCenterPositions[focus.id] = new Vector2(posX + 100f, posY - 50f);
        }

        foreach (var focus in tree)
        {
            if (!string.IsNullOrEmpty(focus.prerequisiteId) && nodeCenterPositions.ContainsKey(focus.prerequisiteId))
            {
                Vector2 parentPos = nodeCenterPositions[focus.prerequisiteId];
                Vector2 childPos = nodeCenterPositions[focus.id];
                NationalFocus parentFocus = tree.Find(f => f.id == focus.prerequisiteId);

                Color lineColor = parentFocus != null && parentFocus.isCompleted ? new Color(0.2f, 0.85f, 0.4f, 0.8f) : new Color(0.35f, 0.42f, 0.5f, 0.5f);
                DrawConnectorLine(focusContentRect, parentPos + new Vector2(0f, -50f), childPos + new Vector2(0f, 50f), lineColor);
            }
        }

        foreach (var focus in tree)
        {
            float posX = startX + (focus.gridColumn * colWidth);
            float posY = startY - (focus.gridRow * rowHeight);

            GameObject nodeObj = new GameObject("FocusNode_" + focus.id);
            nodeObj.transform.SetParent(focusContentRect, false);
            RectTransform nRt = nodeObj.AddComponent<RectTransform>();
            nRt.anchorMin = new Vector2(0f, 1f);
            nRt.anchorMax = new Vector2(0f, 1f);
            nRt.pivot = new Vector2(0f, 1f);
            nRt.sizeDelta = new Vector2(200f, 115f);
            nRt.anchoredPosition = new Vector2(posX, posY);

            Image bg = nodeObj.AddComponent<Image>();
            if (focus.isCompleted) bg.color = new Color(0.12f, 0.28f, 0.16f, 1f);
            else if (activeFocus != null && activeFocus.id == focus.id) bg.color = new Color(0.28f, 0.25f, 0.10f, 1f);
            else bg.color = new Color(0.13f, 0.16f, 0.21f, 1f);

            Button btn = nodeObj.AddComponent<Button>();

            GameObject iconObj = new GameObject("FocusIcon");
            iconObj.transform.SetParent(nodeObj.transform, false);
            Image iconImg = iconObj.AddComponent<Image>();
            iconImg.color = new Color(1f, 1f, 1f, 0f);

            FocusIconProvider.GetIconAsync(focus.id, focus.title, sprite =>
            {
                if (iconImg != null && sprite != null)
                {
                    iconImg.sprite = sprite;
                    iconImg.color = Color.white;
                    iconImg.preserveAspect = true;
                }
            });

            RectTransform iRt = iconObj.GetComponent<RectTransform>();
            iRt.anchorMin = new Vector2(0.5f, 1f);
            iRt.anchorMax = new Vector2(0.5f, 1f);
            iRt.pivot = new Vector2(0.5f, 1f);
            iRt.sizeDelta = new Vector2(40f, 40f);
            iRt.anchoredPosition = new Vector2(0f, -6f);

            GameObject txtObj = new GameObject("Text");
            txtObj.transform.SetParent(nodeObj.transform, false);
            Text t = txtObj.AddComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = 10;
            t.fontStyle = FontStyle.Bold;
            t.alignment = TextAnchor.MiddleCenter;
            t.color = Color.white;

            string statusTag;
            if (focus.isCompleted) statusTag = "<color=#55ff55>[COMPLETED]</color>";
            else if (activeFocus != null && activeFocus.id == focus.id) statusTag = $"<color=yellow>[{(focus.currentProgress / focus.durationDays * 100f):F0}%]</color>";
            else if (!string.IsNullOrEmpty(focus.prerequisiteId) && !tree.Exists(f => f.id == focus.prerequisiteId && f.isCompleted))
                statusTag = "<color=#ff5555>[LOCKED]</color>";
            else statusTag = "<color=#00e5ff>[AVAILABLE]</color>";

            t.text = $"<b>{focus.title.ToUpper()}</b>\n{statusTag}\n<size=9><color=#aaaaaa>Grants Mechanical Buff</color></size>";
            RectTransform tRt = txtObj.GetComponent<RectTransform>();
            tRt.anchorMin = Vector2.zero;
            tRt.anchorMax = Vector2.one;
            tRt.offsetMin = new Vector2(4f, 2f);
            tRt.offsetMax = new Vector2(-4f, -44f);

            string fId = focus.id;
            string fTitle = focus.title;
            btn.onClick.AddListener(() =>
            {
                if (ftm.StartFocus(pId, pName, fId, out string err))
                {
                    SetNotice($"<color=green>Commenced Focus: {fTitle}</color>");
                    RefreshTabs();
                }
                else SetNotice($"<color=red>{err}</color>");
            });
        }
    }

    private void DrawConnectorLine(Transform parent, Vector2 from, Vector2 to, Color color)
    {
        float midY = (from.y + to.y) * 0.5f;
        CreateLineSegment(parent, from, new Vector2(from.x, midY), color);
        CreateLineSegment(parent, new Vector2(from.x, midY), new Vector2(to.x, midY), color);
        CreateLineSegment(parent, new Vector2(to.x, midY), to, color);
    }

    private void CreateLineSegment(Transform parent, Vector2 p1, Vector2 p2, Color color)
    {
        GameObject line = new GameObject("Line");
        line.transform.SetParent(parent, false);
        Image img = line.AddComponent<Image>();
        img.color = color;

        RectTransform rt = line.GetComponent<RectTransform>();
        rt.anchorMin = new Vector2(0f, 1f);
        rt.anchorMax = new Vector2(0f, 1f);
        rt.pivot = new Vector2(0.5f, 0.5f);

        Vector2 diff = p2 - p1;
        rt.sizeDelta = new Vector2(Mathf.Max(3f, Mathf.Abs(diff.x)), Mathf.Max(3f, Mathf.Abs(diff.y)));
        rt.anchoredPosition = (p1 + p2) * 0.5f;
    }

    private void RenderCategorizedDecisions()
    {
        ClearContainer(decisionContent);
        int pId = GameState.SelectedPlayerCountryId;
        PoliticsManager pol = PoliticsManager.Instance;
        if (pol == null) return;

        float currentPP = pol.GetData(pId).politicalPower;

        GameObject ppHeader = new GameObject("PPHeader");
        ppHeader.transform.SetParent(decisionContent, false);
        Image pphBg = ppHeader.AddComponent<Image>();
        pphBg.color = new Color(0.12f, 0.18f, 0.25f, 1f);
        ppHeader.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 44f);

        GameObject ppTxtObj = new GameObject("Text");
        ppTxtObj.transform.SetParent(ppHeader.transform, false);
        Text ppt = ppTxtObj.AddComponent<Text>();
        ppt.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        ppt.fontSize = 13;
        ppt.fontStyle = FontStyle.Bold;
        ppt.color = Color.cyan;
        ppt.alignment = TextAnchor.MiddleLeft;
        ppt.text = $"  POLITICAL POWER RESERVES: {currentPP:F0} PP (Gain: +1.5 PP/sec)";
        RectTransform ppRt = ppTxtObj.GetComponent<RectTransform>();
        ppRt.anchorMin = Vector2.zero; ppRt.anchorMax = Vector2.one;
        ppRt.offsetMin = new Vector2(15f, 0f); ppRt.offsetMax = new Vector2(-15f, 0f);

        List<NationalDecision> decisions = HOI4FocusDatabase.GetDecisionsForCountry(pId);
        foreach (var dec in decisions)
        {
            GameObject card = new GameObject("Dec_" + dec.id);
            card.transform.SetParent(decisionContent, false);
            Image bg = card.AddComponent<Image>();
            bg.color = new Color(0.14f, 0.18f, 0.24f, 1f);
            card.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 62f);

            GameObject tObj = new GameObject("Text");
            tObj.transform.SetParent(card.transform, false);
            Text t = tObj.AddComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = 12;
            t.color = Color.white;
            t.alignment = TextAnchor.MiddleLeft;
            t.text = $"  [{dec.category.ToString().ToUpper()}] <b>{dec.title}</b> (Cost: <color=cyan>{dec.politicalPowerCost:F0} PP</color>)\n  <color=#aaaaaa>{dec.description}</color>";
            RectTransform tRt = tObj.GetComponent<RectTransform>();
            tRt.anchorMin = Vector2.zero; tRt.anchorMax = Vector2.one;
            tRt.offsetMin = new Vector2(10f, 0f); tRt.offsetMax = new Vector2(-150f, 0f);

            NationalDecision copyDec = dec;
            bool canAfford = currentPP >= dec.politicalPowerCost;
            string btnLabel = canAfford ? "ENACT" : "NEED PP";

            CreateSmallButton(card.transform, btnLabel, new Vector2(-10f, 0f), () =>
            {
                if (pol.ExecuteDecision(pId, copyDec, out string msg))
                {
                    SetNotice($"<color=green>{msg}</color>");
                    RefreshTabs();
                }
                else SetNotice($"<color=red>{msg}</color>");
            }, 120f);
        }
    }

    private void RenderProductionTab()
    {
        ClearContainer(productionContent);
        int pId = GameState.SelectedPlayerCountryId;
        HOI4ProductionManager pm = HOI4ProductionManager.Instance;
        if (pm == null) return;

        var data = pm.GetProductionData(pId);
        foreach (var line in data.lines)
        {
            GameObject lineObj = new GameObject("Line_" + line.type);
            lineObj.transform.SetParent(productionContent, false);
            Image bg = lineObj.AddComponent<Image>();
            bg.color = new Color(0.13f, 0.17f, 0.22f, 1f);
            lineObj.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 56f);

            GameObject txtObj = new GameObject("Text");
            txtObj.transform.SetParent(lineObj.transform, false);
            Text t = txtObj.AddComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = 12;
            t.fontStyle = FontStyle.Bold;
            t.color = Color.white;
            t.alignment = TextAnchor.MiddleLeft;
            t.text = $"  {line.type} (Tier {line.productionLevel})  |  Factories: {line.assignedFactories}  |  Efficiency: {(line.efficiency * 100f):F0}%  |  Rate: +{line.DailyRate:F1}/day";
            RectTransform tRt = txtObj.GetComponent<RectTransform>();
            tRt.anchorMin = Vector2.zero; tRt.anchorMax = Vector2.one;
            tRt.offsetMin = new Vector2(10f, 0f); tRt.offsetMax = new Vector2(-250f, 0f);

            DivisionType typeCopy = line.type;
            CreateSmallButton(lineObj.transform, "UPGRADE TIER", new Vector2(-140f, 0f), () =>
            {
                if (pm.UpgradeProductionLevel(pId, typeCopy))
                {
                    SetNotice($"<color=green>Upgraded {typeCopy} line to Tier {line.productionLevel}!</color>");
                    RefreshTabs();
                }
            }, 110f);

            CreateSmallButton(lineObj.transform, "-", new Vector2(-80f, 0f), () =>
            {
                pm.ModifyFactoryAllocation(pId, typeCopy, -1);
                RefreshTabs();
            });

            CreateSmallButton(lineObj.transform, "+", new Vector2(-30f, 0f), () =>
            {
                if (!pm.ModifyFactoryAllocation(pId, typeCopy, 1))
                    SetNotice("<color=red>No unassigned Military Factories available!</color>");
                else RefreshTabs();
            });
        }
    }

    private void RenderTemplateDesignerTab()
    {
        ClearContainer(templateContent);
        int pId = GameState.SelectedPlayerCountryId;
        HOI4TemplateManager tm = HOI4TemplateManager.Instance;
        if (tm == null) return;

        List<DivisionTemplate> templates = tm.GetTemplates(pId);
        foreach (var tpl in templates)
        {
            GameObject card = new GameObject("Tpl_" + tpl.templateId);
            card.transform.SetParent(templateContent, false);
            Image bg = card.AddComponent<Image>();
            bg.color = new Color(0.14f, 0.18f, 0.24f, 1f);
            card.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 68f);

            GameObject txtObj = new GameObject("Text");
            txtObj.transform.SetParent(card.transform, false);
            Text t = txtObj.AddComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = 12;
            t.color = Color.white;
            t.alignment = TextAnchor.MiddleLeft;
            t.text = $"  <b>{tpl.templateName}</b> (Combat Width: <color=yellow>{tpl.CombatWidth}</color> | Org: <color=cyan>{tpl.MaxOrganization:F0}</color>)\n" +
                     $"  Soft Attack: <color=orange>{tpl.SoftAttack:F0}</color> | Hard Attack: <color=red>{tpl.HardAttack:F0}</color> | Defense: <color=green>{tpl.Defense:F0}</color> | Breakthrough: <color=yellow>{tpl.Breakthrough:F0}</color>";
            RectTransform tRt = txtObj.GetComponent<RectTransform>();
            tRt.anchorMin = Vector2.zero; tRt.anchorMax = Vector2.one;
            tRt.offsetMin = new Vector2(10f, 0f); tRt.offsetMax = new Vector2(-180f, 0f);

            DivisionTemplate copyTpl = tpl;
            CreateSmallButton(card.transform, "+ BATTALION", new Vector2(-10f, 0f), () =>
            {
                copyTpl.infantryBattalions++;
                tm.SaveTemplate(pId, copyTpl);
                SetNotice($"<color=green>Added battalion logic to {copyTpl.templateName}.</color>");
                RefreshTabs();
            }, 140f);
        }
    }

    private void RenderRecruitmentTab()
    {
        ClearContainer(recruitContent);
        int pId = GameState.SelectedPlayerCountryId;
        HOI4ProductionManager pm = HOI4ProductionManager.Instance;
        if (pm == null) return;

        DivisionType[] divTypes = { DivisionType.Infantry, DivisionType.Tank, DivisionType.Motorized, DivisionType.Artillery, DivisionType.Heli };
        foreach (var type in divTypes)
        {
            GameObject card = new GameObject("Recruit_" + type);
            card.transform.SetParent(recruitContent, false);
            Image bg = card.AddComponent<Image>();
            bg.color = new Color(0.15f, 0.20f, 0.26f, 1f);
            card.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 50f);

            GameObject txtObj = new GameObject("Text");
            txtObj.transform.SetParent(card.transform, false);
            Text t = txtObj.AddComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = 12;
            t.color = Color.white;
            t.alignment = TextAnchor.MiddleLeft;
            t.text = $"  <b>{type} Division Template</b> (Training: {MilitaryProfileDatabase.GetDivisionTrainingTime(type)}s)";
            RectTransform tRt = txtObj.GetComponent<RectTransform>();
            tRt.anchorMin = Vector2.zero; tRt.anchorMax = Vector2.one;
            tRt.offsetMin = new Vector2(10f, 0f); tRt.offsetMax = new Vector2(-150f, 0f);

            DivisionType copyType = type;
            CreateSmallButton(card.transform, "+ TRAIN", new Vector2(-10f, 0f), () =>
            {
                if (pm.QueueDivisionTraining(pId, copyType, $"{copyType} Template", out string msg))
                {
                    SetNotice($"<color=green>{msg}</color>");
                    RefreshTabs();
                }
                else SetNotice($"<color=red>{msg}</color>");
            }, 120f);
        }

        var queue = pm.GetCountryTrainingQueue(pId);
        foreach (var item in queue)
        {
            GameObject entry = new GameObject("Queue_" + item.queueId);
            entry.transform.SetParent(recruitContent, false);
            Image bg = entry.AddComponent<Image>();
            bg.color = new Color(0.11f, 0.14f, 0.18f, 1f);
            entry.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 54f);

            GameObject tObj = new GameObject("Text");
            tObj.transform.SetParent(entry.transform, false);
            Text t = tObj.AddComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = 12;
            t.color = Color.white;
            t.alignment = TextAnchor.MiddleLeft;
            string eqStatus = item.equipmentFulfillment >= 1f ? "<color=green>Equipped</color>" : "<color=orange>Needs Equipment</color>";
            t.text = $"  <b>{item.divisionName}</b>\n  <size=11>Training: {(item.currentProgress * 100f):F0}%  |  Equipment: {eqStatus}</size>";
            RectTransform tRt = tObj.GetComponent<RectTransform>();
            tRt.anchorMin = Vector2.zero; tRt.anchorMax = Vector2.one;
            tRt.offsetMin = new Vector2(10f, 0f); tRt.offsetMax = new Vector2(-280f, 0f);

            var copyItem = item;
            if (item.isCompleted)
            {
                CreateSmallButton(entry.transform, "DEPLOY (100%)", new Vector2(-10f, 0f), () =>
                {
                    divisionAwaitingDeployment = copyItem;
                    SetNotice($"<color=green>Click inside {GameState.SelectedPlayerCountryName} to deploy {copyItem.divisionName}!</color>");
                }, 130f);
            }
            else if (item.CanDeployEarly)
            {
                CreateSmallButton(entry.transform, "DEPLOY EARLY", new Vector2(-10f, 0f), () =>
                {
                    divisionAwaitingDeployment = copyItem;
                    SetNotice($"<color=yellow>Deploying early with reduced division experience & HP.</color>");
                }, 130f);
            }
            else
            {
                CreateSmallButton(entry.transform, "TRAINING", new Vector2(-10f, 0f), null, 100f);
            }
        }
    }

    private void RenderDiplomacyTab()
    {
        ClearContainer(diplomacyContent);
        int pId = GameState.SelectedPlayerCountryId;
        FactionDiplomacyManager fdm = FactionDiplomacyManager.Instance;
        ProvinceSelector prov = FindObjectOfType<ProvinceSelector>();
        if (prov == null || prov.worldData == null) return;

        foreach (var c in prov.worldData.countries)
        {
            if (c.id == pId) continue;
            GameObject cCard = new GameObject("DipCountry_" + c.id);
            cCard.transform.SetParent(diplomacyContent, false);
            Image bg = cCard.AddComponent<Image>();
            bg.color = new Color(0.13f, 0.17f, 0.22f, 1f);
            cCard.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 52f);

            GameObject tObj = new GameObject("Text");
            tObj.transform.SetParent(cCard.transform, false);
            Text t = tObj.AddComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = 12;
            t.color = Color.white;
            t.alignment = TextAnchor.MiddleLeft;
            bool atWar = DiplomacyManager.Instance != null && DiplomacyManager.Instance.AreAtWar(pId, c.id);
            string relation = atWar ? "<color=red>AT WAR</color>" : "<color=green>PEACE</color>";
            t.text = $"  <b>{c.name}</b>  |  Status: {relation}";
            RectTransform tRt = tObj.GetComponent<RectTransform>();
            tRt.anchorMin = Vector2.zero; tRt.anchorMax = Vector2.one;
            tRt.offsetMin = new Vector2(10f, 0f); tRt.offsetMax = new Vector2(-220f, 0f);

            int copyId = c.id;
            string copyName = c.name;
            if (!atWar)
            {
                CreateSmallButton(cCard.transform, "DECLARE WAR", new Vector2(-10f, 0f), () =>
                {
                    if (DiplomacyManager.Instance != null)
                    {
                        DiplomacyManager.Instance.PlayerDeclareWar(copyId, copyName, FactionType.AI_Enemy);
                        SetNotice($"<color=red>Declared war on {copyName}!</color>");
                        RefreshTabs();
                    }
                }, 130f);

                CreateSmallButton(cCard.transform, "PACT", new Vector2(-150f, 0f), () =>
                {
                    if (fdm != null)
                    {
                        fdm.SignNonAggressionPact(pId, copyId);
                        SetNotice($"<color=green>Signed Non-Aggression Pact with {copyName}!</color>");
                    }
                }, 80f);
            }
        }
    }

    private void RenderWarTheaterTab()
    {
        ClearContainer(warTheatersContent);
        int pId = GameState.SelectedPlayerCountryId;
        CapitulationManager cm = CapitulationManager.Instance;
        ProvinceSelector prov = FindObjectOfType<ProvinceSelector>();
        if (prov == null || prov.worldData == null) return;

        bool hasWars = false;
        foreach (var c in prov.worldData.countries)
        {
            if (c.id == pId) continue;
            bool atWar = DiplomacyManager.Instance != null && DiplomacyManager.Instance.AreAtWar(pId, c.id);
            if (!atWar) continue;

            hasWars = true;
            GameObject theaterCard = new GameObject("War_" + c.id);
            theaterCard.transform.SetParent(warTheatersContent, false);
            Image bg = theaterCard.AddComponent<Image>();
            bg.color = new Color(0.22f, 0.12f, 0.14f, 1f);
            theaterCard.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 65f);

            float surrenderProgress = cm != null ? cm.GetCountrySurrenderProgress(c.id) * 100f : 0f;
            float duration = DiplomacyManager.Instance != null ? DiplomacyManager.Instance.GetWarDuration(pId, c.id) : 0f;

            GameObject tObj = new GameObject("Text");
            tObj.transform.SetParent(theaterCard.transform, false);
            Text t = tObj.AddComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = 13;
            t.color = Color.white;
            t.alignment = TextAnchor.MiddleLeft;
            t.text = $"  <b>THEATER: {c.name.ToUpper()}</b> (War Duration: {duration:F0}s)\n" +
                     $"  <color=yellow>Enemy Surrender Progress: {surrenderProgress:F1}% / 80%</color>  |  Capitulates upon reaching 80%";
            RectTransform tRt = tObj.GetComponent<RectTransform>();
            tRt.anchorMin = Vector2.zero; tRt.anchorMax = Vector2.one;
            tRt.offsetMin = new Vector2(10f, 0f); tRt.offsetMax = new Vector2(-180f, 0f);

            int copyId = c.id;
            string copyName = c.name;
            CreateSmallButton(theaterCard.transform, "ENFORCE SURRENDER", new Vector2(-10f, 0f), () =>
            {
                if (surrenderProgress >= 80f && cm != null)
                {
                    cm.ExecuteCapitulation(copyId, pId);
                    SetNotice($"<color=green>{copyName} has surrendered unconditionally!</color>");
                    RefreshTabs();
                }
                else SetNotice("<color=red>Enemy nation has not crossed the 80% surrender threshold!</color>");
            }, 180f);
        }

        if (!hasWars)
        {
            GameObject emptyCard = new GameObject("NoWars");
            emptyCard.transform.SetParent(warTheatersContent, false);
            Image bg = emptyCard.AddComponent<Image>();
            bg.color = new Color(0.12f, 0.16f, 0.22f, 1f);
            emptyCard.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 50f);

            GameObject tObj = new GameObject("Text");
            tObj.transform.SetParent(emptyCard.transform, false);
            Text t = tObj.AddComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = 13;
            t.color = Color.green;
            t.alignment = TextAnchor.MiddleCenter;
            t.text = "Peace Prevails. No Active Belligerents.";
            RectTransform tRt = tObj.GetComponent<RectTransform>();
            tRt.anchorMin = Vector2.zero; tRt.anchorMax = Vector2.one;
        }
    }

    private void CreateSmallButton(Transform parent, string label, Vector2 pos, System.Action onClick, float width = 36f)
    {
        GameObject btnObj = new GameObject("Btn_" + label);
        btnObj.transform.SetParent(parent, false);
        Image img = btnObj.AddComponent<Image>();
        img.color = new Color(0.22f, 0.30f, 0.42f, 1f);
        Button btn = btnObj.AddComponent<Button>();
        btn.onClick.AddListener(() => onClick?.Invoke());

        RectTransform rt = btnObj.GetComponent<RectTransform>();
        rt.anchorMin = new Vector2(1f, 0.5f);
        rt.anchorMax = new Vector2(1f, 0.5f);
        rt.pivot = new Vector2(1f, 0.5f);
        rt.sizeDelta = new Vector2(width, 32f);
        rt.anchoredPosition = pos;

        GameObject txtObj = new GameObject("Text");
        txtObj.transform.SetParent(btnObj.transform, false);
        Text txt = txtObj.AddComponent<Text>();
        txt.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        txt.text = label;
        txt.fontSize = 11;
        txt.fontStyle = FontStyle.Bold;
        txt.alignment = TextAnchor.MiddleCenter;
        txt.color = Color.white;
        txt.GetComponent<RectTransform>().sizeDelta = rt.sizeDelta;
    }

    private void ClearContainer(Transform container)
    {
        if (container == null) return;
        for (int i = container.childCount - 1; i >= 0; i--)
        {
            Destroy(container.GetChild(i).gameObject);
        }
    }
}