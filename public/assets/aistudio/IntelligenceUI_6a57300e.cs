using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// INTELLIGENCE window (HUD button on the right, key I).
/// Grey + LOCKED if the country you play has no intelligence agency.
/// Left : your agency (name, services, HUMINT / SIGINT / IMINT / counter-intel) + reports on the selected target.
/// Right: pick a target (quick buttons or click the map), launch operations, watch running operations.
/// </summary>
public class IntelligenceUI : MonoBehaviour
{
    public KeyCode toggleKey = KeyCode.I;

    private const int MaxOpRows = 4;

    private static readonly Color PanelBg = new Color(0.07f, 0.09f, 0.12f, 0.97f);
    private static readonly Color CardBg  = new Color(0.12f, 0.15f, 0.20f, 1f);
    private static readonly Color BtnOn   = new Color(0.22f, 0.30f, 0.42f, 1f);
    private static readonly Color BtnOff  = new Color(0.17f, 0.17f, 0.17f, 1f);
    private static readonly Color BtnSel  = new Color(0.55f, 0.35f, 0.75f, 1f);
    private static readonly Color Dim     = new Color(0.55f, 0.55f, 0.55f, 1f);
    private static readonly Color Purple  = new Color(0.82f, 0.62f, 1f, 1f);

    private class OpRow
    {
        public GameObject root;
        public Text text;
        public RectTransform fill;
    }

    private GameObject canvasObj, window, banner;
    private Image hudImg;
    private Text hudLabel, bannerText;

    // left
    private Text agencyTitle, agencyInfo, reportText;
    private Text[] ratingLabels = new Text[4];
    private RectTransform[] ratingFills = new RectTransform[4];

    // right
    private Button[] quickButtons = new Button[9];
    private Text[] quickLabels = new Text[9];
    private int[] quickIds = new int[9];
    private Text targetText;
    private RectTransform networkFill;
    private Button pickButton; private Text pickLabel;
    private Button[] opButtons;
    private Text[] opLabels;
    private OpRow[] opRows = new OpRow[MaxOpRows];
    private Text logText;

    private float nextRefresh;
    private string lastMsg = ""; private float lastMsgTime = -99f; private bool lastMsgErr;
    private bool wasPicking;

    private IntelligenceManager Mgr { get { return IntelligenceManager.Instance; } }

    // ===================================================================

    void Start()
    {
        HudUIKit.EnsureEventSystem();
        BuildUI();
        window.SetActive(false);
        banner.SetActive(false);
    }

    void Update()
    {
        if (Input.GetKeyDown(toggleKey)) ToggleWindow();

        if (Time.unscaledTime >= nextRefresh)
        {
            nextRefresh = Time.unscaledTime + 0.2f;
            RefreshHud();
            if (window.activeSelf) RefreshWindow();
        }
    }

    private bool HasAgency { get { return Mgr != null && Mgr.PlayerHasAgency; } }

    private void ToggleWindow()
    {
        if (!HasAgency)
        {
            if (SelectionManager.Instance != null)
                SelectionManager.Instance.ShowWarNotification("<color=grey><b>LOCKED:</b> " + GameState.SelectedPlayerCountryName + " has no major intelligence agency.</color>");
            return;
        }
        window.SetActive(!window.activeSelf);
        if (window.activeSelf) RefreshWindow();
    }

    // ===================================================================
    //  HUD button + banner
    // ===================================================================

    private void RefreshHud()
    {
        bool ok = HasAgency;
        IntelAgencyProfile a = ok ? Mgr.Agency : null;
        hudImg.GetComponent<Button>().interactable = ok;
        hudImg.color = ok ? (window.activeSelf ? new Color(0.28f, 0.18f, 0.40f, 0.98f) : new Color(0.12f, 0.16f, 0.22f, 0.95f))
                          : new Color(0.22f, 0.22f, 0.22f, 0.95f);
        hudLabel.color = ok ? Purple : new Color(0.5f, 0.5f, 0.5f, 1f);
        hudLabel.text = ok ? "INTELLIGENCE - " + a.agency + " (" + toggleKey + ")" : "INTELLIGENCE - LOCKED";

        if (!ok && window.activeSelf) window.SetActive(false);

        // picking a target on the map: hide the window so the map is clickable, show it again afterwards
        bool picking = Mgr != null && Mgr.PickingTarget;
        if (picking && !wasPicking) window.SetActive(false);
        if (!picking && wasPicking && ok) { window.SetActive(true); }
        wasPicking = picking;

        banner.SetActive(picking);
        if (picking) bannerText.text = "<b>INTELLIGENCE TARGET</b>  -  click a country on the map   \u2022   Right-click / Esc: cancel";
    }

    // ===================================================================
    //  Window refresh
    // ===================================================================

    private void RefreshWindow()
    {
        IntelligenceManager m = Mgr;
        if (m == null) return;
        IntelState st = m.State;
        if (st == null) { window.SetActive(false); return; }
        IntelAgencyProfile a = st.agency;

        // ---- left: agency
        agencyTitle.text = a.agency + "  <size=12><color=#8899aa>" + a.country + "</color></size>";
        agencyInfo.text = "<color=#8899aa>" + a.services + "</color>\nOperations: <b>" + st.ops.Count + " / " + a.maxOps + "</b>";

        string[] names = { "HUMINT (spies)", "SIGINT (signals)", "IMINT (satellites)", "COUNTER-INTEL (defence)" };
        float[] vals = { a.humint / 10f, a.sigint / 10f, a.imint / 10f, st.counterIntel / 100f };
        string[] nums = { a.humint + "/10", a.sigint + "/10", a.imint + "/10", st.counterIntel.ToString("F0") + "/100" };
        for (int i = 0; i < 4; i++)
        {
            ratingLabels[i].text = names[i] + "   <b>" + nums[i] + "</b>";
            ratingFills[i].anchorMax = new Vector2(Mathf.Clamp01(vals[i]), 1f);
        }

        // ---- right: target
        int pid = GameState.SelectedPlayerCountryId;
        int target = m.SelectedTarget;

        int qi = 0;
        for (int i = 0; i < NuclearRegistry.All.Count && qi < 9; i++)
        {
            int id = NuclearRegistry.All[i].countryId;
            if (id == pid) continue;
            quickIds[qi] = id;
            IntelAgencyProfile ia = IntelRegistry.Get(id);
            quickLabels[qi].text = ia != null ? ia.country : NuclearRegistry.All[i].displayName;
            quickButtons[qi].gameObject.SetActive(true);
            quickButtons[qi].GetComponent<Image>().color = (id == target) ? BtnSel : BtnOn;
            qi++;
        }
        for (; qi < 9; qi++) quickButtons[qi].gameObject.SetActive(false);

        if (target >= 0)
        {
            IntelAgencyProfile t = IntelRegistry.Get(target);
            targetText.text = "TARGET: <b>" + m.GetCountryName(target) + "</b>\n<size=11><color=#8899aa>" +
                (t != null ? "Service: " + t.agency + "  (counter-intel " + t.counterIntel + "/10)" : "No major intelligence service (counter-intel ~3/10)") +
                "   |   Spy network: <b>" + st.Network(target).ToString("F0") + "/100</b></color></size>";
            networkFill.anchorMax = new Vector2(Mathf.Clamp01(st.Network(target) / 100f), 1f);
        }
        else
        {
            targetText.text = "TARGET: <color=#ffb347>none selected</color>\n<size=11><color=#8899aa>Pick a nation above or click PICK ON MAP.</color></size>";
            networkFill.anchorMax = new Vector2(0f, 1f);
        }

        // ---- operations
        for (int i = 0; i < IntelRegistry.Ops.Count; i++)
        {
            IntelOpDef def = IntelRegistry.Ops[i];
            string why;
            bool can = m.CanStartOp(def, target, out why);

            string line2;
            if (can)
            {
                float p = def.needsTarget ? m.SuccessChance(def, target) : 0.95f;
                line2 = "<color=#9fe8a8>$" + def.cost.ToString("N0") + "</color>  \u2022  " + def.days + " days  \u2022  success " + Mathf.RoundToInt(p * 100f) + "%";
            }
            else line2 = "<color=#ff8a8a>" + why + "</color>";

            opLabels[i].text = "<b>" + def.name + "</b>\n" + line2;
            opButtons[i].interactable = can;
            opButtons[i].GetComponent<Image>().color = can ? BtnOn : BtnOff;
            opLabels[i].color = can ? Color.white : Dim;
        }

        // ---- running operations
        for (int i = 0; i < MaxOpRows; i++)
        {
            OpRow r = opRows[i];
            if (i >= st.ops.Count) { r.root.SetActive(false); continue; }
            IntelOperation op = st.ops[i];
            IntelOpDef def = IntelRegistry.GetOp(op.type);
            r.root.SetActive(true);
            r.text.text = "<b>" + def.name + "</b>" + (op.targetId >= 0 ? "  >  " + m.GetCountryName(op.targetId) : "") + "   <color=#8899aa>" + Mathf.CeilToInt(op.daysLeft) + " d left</color>";
            r.fill.anchorMax = new Vector2(Mathf.Clamp01(1f - op.daysLeft / Mathf.Max(1f, op.totalDays)), 1f);
        }

        // pick button
        pickLabel.text = m.PickingTarget ? "CLICK A COUNTRY..." : "PICK ON MAP";

        // ---- reports for the selected target
        if (target < 0) reportText.text = "<color=#667788>Select a target to see your intelligence reports.</color>";
        else
        {
            string txt = "";
            IntelOpType[] types = { IntelOpType.Satellite, IntelOpType.Signals, IntelOpType.Agents };
            string[] titles = { "SATELLITE SURVEY", "SIGNALS INTERCEPT", "DEEP-COVER REPORT" };
            for (int i = 0; i < 3; i++)
            {
                IntelReport rep = st.Report(target, types[i]);
                if (rep == null) { txt += "<b>" + titles[i] + "</b>\n<color=#667788>No data.</color>\n\n"; continue; }
                int age = st.day - rep.day;
                string ageCol = age > 40 ? "#ff8a8a" : (age > 15 ? "#ffb347" : "#7CFC8A");
                txt += "<b>" + titles[i] + "</b>  <color=" + ageCol + ">(" + (age <= 0 ? "today" : age + " days old") + ")</color>\n" + rep.text + "\n\n";
            }
            reportText.text = txt;
        }

        // ---- log
        string log = "";
        if (Time.unscaledTime - lastMsgTime < 4f)
            log += (lastMsgErr ? "<color=#ff8a8a>" : "<color=#7CFC8A>") + lastMsg + "</color>\n";
        int start = Mathf.Max(0, st.log.Count - 4);
        for (int i = st.log.Count - 1; i >= start; i--) log += st.log[i] + "\n";
        logText.text = log;
    }

    private void OnQuickClicked(int i)
    {
        if (Mgr != null) Mgr.SelectedTarget = quickIds[i];
        RefreshWindow();
    }

    private void OnPickClicked()
    {
        if (Mgr == null) return;
        if (Mgr.PickingTarget) Mgr.CancelPick(); else Mgr.StartPickTarget();
    }

    private void OnOpClicked(int i)
    {
        if (Mgr == null) return;
        string msg;
        bool ok = Mgr.StartOp(IntelRegistry.Ops[i], Mgr.SelectedTarget, out msg);
        lastMsg = msg; lastMsgErr = !ok; lastMsgTime = Time.unscaledTime;
        RefreshWindow();
    }

    // ===================================================================
    //  UI construction
    // ===================================================================

    private void BuildUI()
    {
        canvasObj = HudUIKit.MakeCanvas("Intelligence_Canvas", 97);
        Transform root = canvasObj.transform;

        HudUIKit.MakeHudButton(root, "Intel_HUD_Button", HudLayout.SlotIntel, ToggleWindow, out hudImg, out hudLabel);

        // ---- window (centred)
        float W = 1000f, H = 680f;
        GameObject w = new GameObject("IntelWindow", typeof(RectTransform));
        w.transform.SetParent(root, false);
        RectTransform wrt = w.GetComponent<RectTransform>();
        wrt.anchorMin = wrt.anchorMax = wrt.pivot = new Vector2(0.5f, 0.5f);
        wrt.sizeDelta = new Vector2(W, H);
        wrt.anchoredPosition = Vector2.zero;
        w.AddComponent<Image>().color = PanelBg;
        window = w;
        Transform t = w.transform;

        HudUIKit.MakeImage("TitleBar", t, 0, 0, W, 48, new Color(0.22f, 0.12f, 0.34f, 1f));
        HudUIKit.MakeText(t, "Title", 20, 0, 700, 48, 20, TextAnchor.MiddleLeft, Purple, FontStyle.Bold).text = "INTELLIGENCE SERVICES";
        Text closeLbl;
        HudUIKit.MakeButton(t, "Close", "X", W - 56, 8, 44, 32, ToggleWindow, out closeLbl);

        // ---- left column
        float lx = 12f, lw = 300f;
        HudUIKit.MakeImage("AgencyCard", t, lx, 58, lw, 222, CardBg);
        agencyTitle = HudUIKit.MakeText(t, "AgencyTitle", lx + 10, 62, lw - 20, 34, 24, TextAnchor.MiddleLeft, Color.white, FontStyle.Bold);
        agencyInfo  = HudUIKit.MakeText(t, "AgencyInfo", lx + 10, 98, lw - 20, 52, 11, TextAnchor.UpperLeft, new Color(0.85f, 0.88f, 0.92f, 1f), FontStyle.Normal);
        for (int i = 0; i < 4; i++)
        {
            float y = 156 + i * 30;
            ratingLabels[i] = HudUIKit.MakeText(t, "RatingLbl" + i, lx + 10, y, lw - 20, 16, 11, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);
            HudUIKit.MakeImage("RatingBg" + i, t, lx + 10, y + 17, lw - 20, 7, new Color(0.05f, 0.06f, 0.08f, 1f));
            Image f = HudUIKit.MakeImage("RatingFill" + i, t, lx + 10, y + 17, lw - 20, 7, i == 3 ? new Color(0.35f, 0.8f, 0.45f, 1f) : new Color(0.65f, 0.45f, 0.95f, 1f));
            StretchFill(f.rectTransform);
            ratingFills[i] = f.rectTransform;
        }

        HudUIKit.MakeImage("ReportCard", t, lx, 288, lw, 306, CardBg);
        reportText = HudUIKit.MakeText(t, "Reports", lx + 8, 292, lw - 16, 298, 11, TextAnchor.UpperLeft, new Color(0.9f, 0.92f, 0.95f, 1f), FontStyle.Normal);

        // ---- right column
        float rx = 328f, rw = 660f;
        HudUIKit.MakeText(t, "TargetLbl", rx, 58, 300, 16, 11, TextAnchor.MiddleLeft, new Color(0.6f, 0.7f, 0.8f, 1f), FontStyle.Bold).text = "QUICK TARGETS (nuclear powers)";
        for (int i = 0; i < 9; i++)
        {
            int idx = i;
            quickButtons[i] = HudUIKit.MakeButton(t, "Quick" + i, "", rx + i * 73, 78, 69, 30, () => OnQuickClicked(idx), out quickLabels[i]);
            quickLabels[i].fontSize = 10;
        }

        HudUIKit.MakeImage("TargetCard", t, rx, 116, rw, 70, CardBg);
        targetText = HudUIKit.MakeText(t, "TargetText", rx + 10, 118, 480, 44, 14, TextAnchor.UpperLeft, Color.white, FontStyle.Normal);
        HudUIKit.MakeImage("NetBg", t, rx + 10, 168, 480, 10, new Color(0.05f, 0.06f, 0.08f, 1f));
        Image nf = HudUIKit.MakeImage("NetFill", t, rx + 10, 168, 480, 10, new Color(0.65f, 0.45f, 0.95f, 1f));
        StretchFill(nf.rectTransform);
        networkFill = nf.rectTransform;
        pickButton = HudUIKit.MakeButton(t, "Pick", "PICK ON MAP", rx + rw - 150, 128, 140, 40, OnPickClicked, out pickLabel);

        HudUIKit.MakeText(t, "OpsLbl", rx, 194, 300, 16, 11, TextAnchor.MiddleLeft, new Color(0.6f, 0.7f, 0.8f, 1f), FontStyle.Bold).text = "OPERATIONS";
        int n = IntelRegistry.Ops.Count;
        opButtons = new Button[n]; opLabels = new Text[n];
        for (int i = 0; i < n; i++)
        {
            int idx = i;
            float x = rx + (i % 2) * 334;
            float y = 214 + (i / 2) * 62;
            opButtons[i] = HudUIKit.MakeButton(t, "Op" + i, "", x, y, 326, 56, () => OnOpClicked(idx), out opLabels[i]);
            opLabels[i].fontSize = 11;
        }

        HudUIKit.MakeText(t, "RunLbl", rx, 466, 300, 16, 11, TextAnchor.MiddleLeft, new Color(0.6f, 0.7f, 0.8f, 1f), FontStyle.Bold).text = "ACTIVE OPERATIONS";
        for (int i = 0; i < MaxOpRows; i++)
        {
            OpRow r = new OpRow();
            Image bg = HudUIKit.MakeImage("RunRow" + i, t, rx, 486 + i * 28, rw, 24, CardBg);
            r.root = bg.gameObject;
            r.text = HudUIKit.MakeText(bg.transform, "T", 8, 0, 420, 24, 11, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);
            HudUIKit.MakeImage("BarBg", bg.transform, 440, 8, 210, 8, new Color(0.05f, 0.06f, 0.08f, 1f));
            Image fill = HudUIKit.MakeImage("Fill", bg.transform, 440, 8, 210, 8, new Color(0.65f, 0.45f, 0.95f, 1f));
            StretchFill(fill.rectTransform);
            r.fill = fill.rectTransform;
            r.root.SetActive(false);
            opRows[i] = r;
        }

        // ---- log
        HudUIKit.MakeImage("LogBg", t, 12, 602, W - 24, 68, CardBg);
        logText = HudUIKit.MakeText(t, "Log", 20, 605, W - 40, 62, 11, TextAnchor.UpperLeft, new Color(0.85f, 0.88f, 0.92f, 1f), FontStyle.Normal);

        // ---- banner (picking a target)
        GameObject b = new GameObject("IntelBanner", typeof(RectTransform));
        b.transform.SetParent(root, false);
        RectTransform brt = b.GetComponent<RectTransform>();
        brt.anchorMin = brt.anchorMax = new Vector2(0.5f, 0f);
        brt.pivot = new Vector2(0.5f, 0f);
        brt.sizeDelta = new Vector2(760f, 50f);
        brt.anchoredPosition = new Vector2(0f, 24f);
        Image bimg = b.AddComponent<Image>();
        bimg.color = new Color(0.12f, 0.07f, 0.18f, 0.93f);
        bimg.raycastTarget = false;
        banner = b;
        bannerText = HudUIKit.MakeText(b.transform, "Text", 10, 0, 740, 50, 13, TextAnchor.MiddleCenter, Color.white, FontStyle.Normal);
    }

    /// <summary>A bar fill that grows from the left: anchors stretch, we only change anchorMax.x.</summary>
    private static void StretchFill(RectTransform rt)
    {
        Vector2 size = rt.sizeDelta;
        Vector2 pos = rt.anchoredPosition;
        Transform parent = rt.parent;
        // convert the top-left rect into a 0..1 stretch inside the same area
        rt.anchorMin = new Vector2(0f, 1f);
        rt.anchorMax = new Vector2(0f, 1f);
        rt.pivot = new Vector2(0f, 1f);
        rt.sizeDelta = size;
        rt.anchoredPosition = pos;
        // wrap it: put the fill inside a clip container so scaling anchorMax works
        GameObject holder = new GameObject(rt.name + "_Holder", typeof(RectTransform));
        RectTransform hrt = holder.GetComponent<RectTransform>();
        hrt.SetParent(parent, false);
        hrt.anchorMin = hrt.anchorMax = new Vector2(0f, 1f);
        hrt.pivot = new Vector2(0f, 1f);
        hrt.sizeDelta = size;
        hrt.anchoredPosition = pos;
        rt.SetParent(hrt, false);
        rt.anchorMin = new Vector2(0f, 0f);
        rt.anchorMax = new Vector2(0f, 1f);     // anchorMax.x is changed by the UI to show progress
        rt.pivot = new Vector2(0f, 0.5f);
        rt.offsetMin = Vector2.zero;
        rt.offsetMax = Vector2.zero;
    }
}
