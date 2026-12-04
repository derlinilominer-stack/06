using UnityEngine;
using UnityEngine.UI;
using UnityEngine.Events;
using UnityEngine.EventSystems;

/// <summary>
/// Nuclear production window.  HUD button (top-left, under SUPREME COMMAND) or press N.
/// The button is GREY and locked unless the country you play is one of the 9 nuclear powers.
/// Left side = photo of your country's ICBM.  Right side = production.
/// Built entirely from code (same style as HOI4CommandUI) - nothing to wire in the Inspector.
/// </summary>
public class NuclearProductionUI : MonoBehaviour
{
    public KeyCode toggleKey = KeyCode.N;

    private const int MaxRows = NuclearBalance.MaxQueue;

    // colours
    private static readonly Color PanelBg   = new Color(0.07f, 0.09f, 0.12f, 0.97f);
    private static readonly Color CardBg    = new Color(0.12f, 0.15f, 0.20f, 1f);
    private static readonly Color BtnOn     = new Color(0.22f, 0.30f, 0.42f, 1f);
    private static readonly Color BtnOff    = new Color(0.17f, 0.17f, 0.17f, 1f);
    private static readonly Color Accent    = new Color(1f, 0.78f, 0.2f, 1f);

    private class Row
    {
        public GameObject root;
        public Text title, status;
        public RectTransform fill;
        public Image fillImg;
    }

    private Font font;
    private GameObject canvasObj, window;
    private Button hudButton;
    private Image hudImage;
    private Text hudLabel;

    private Image photoImg;
    private Text photoPlaceholder, countryTitle, icbmTitle, icbmSpecs;
    private Text fissileText, fundsText, linesText, storageText;
    private Row[] rows = new Row[MaxRows];
    private Button[] orderButtons = new Button[3];
    private Text[] orderLabels = new Text[3];
    private readonly int[] batchSizes = { 1, 3, 5 };
    private Text hintText, logText;
    private Button enrichBtn, lineBtn;
    private Text enrichLabel, lineLabel;

    private int shownCountryId = -999;
    private float nextRefresh;
    private string lastActionMsg = "";
    private float lastActionTime = -99f;
    private bool lastActionWasError;

    // ===================================================================

    void Start()
    {
        font = LoadFont();
        EnsureEventSystem();
        BuildUI();
        window.SetActive(false);
        RefreshHudButton();
    }

    void Update()
    {
        if (Input.GetKeyDown(toggleKey)) ToggleWindow();

        if (Time.unscaledTime >= nextRefresh)
        {
            nextRefresh = Time.unscaledTime + 0.2f;
            RefreshHudButton();
            if (window != null && window.activeSelf) RefreshWindow();
        }
    }

    private bool PlayerIsNuclear
    {
        get { return NuclearProgramManager.Instance != null && NuclearProgramManager.Instance.PlayerIsNuclear; }
    }

    private void ToggleWindow()
    {
        if (!PlayerIsNuclear)
        {
            if (SelectionManager.Instance != null)
                SelectionManager.Instance.ShowWarNotification("<color=grey><b>LOCKED:</b> " + GameState.SelectedPlayerCountryName + " is not a nuclear power.</color>");
            return;
        }
        bool show = !window.activeSelf;
        window.SetActive(show);
        if (show) { shownCountryId = -999; RefreshWindow(); }
    }

    // ===================================================================
    //  HUD button (grey when you do not play one of the 9 nuclear powers)
    // ===================================================================

    private void RefreshHudButton()
    {
        if (hudButton == null) return;
        bool ok = PlayerIsNuclear;
        hudButton.interactable = ok;
        hudImage.color = ok ? new Color(0.30f, 0.20f, 0.05f, 0.95f) : new Color(0.22f, 0.22f, 0.22f, 0.95f);
        hudLabel.color = ok ? Accent : new Color(0.5f, 0.5f, 0.5f, 1f);
        hudLabel.text = ok ? "\u2622 NUCLEAR PROGRAM (" + toggleKey + ")" : "\u2622 NUCLEAR PROGRAM - LOCKED";

        if (!ok && window != null && window.activeSelf) window.SetActive(false);
    }

    // ===================================================================
    //  Window refresh
    // ===================================================================

    private void RefreshWindow()
    {
        NuclearProgramManager mgr = NuclearProgramManager.Instance;
        NuclearProgram p = mgr != null ? mgr.PlayerProgram : null;
        if (p == null) { window.SetActive(false); return; }

        NuclearPowerProfile prof = p.profile;

        // left column (only when the played country changes)
        if (shownCountryId != prof.countryId)
        {
            shownCountryId = prof.countryId;
            countryTitle.text = prof.displayName.ToUpper();
            icbmTitle.text = prof.icbmName;
            icbmSpecs.text = prof.icbmSpecs;

            Sprite s = mgr.GetPhoto(prof.countryId);
            photoImg.sprite = s;
            photoImg.color = s != null ? Color.white : new Color(0.1f, 0.12f, 0.16f, 1f);
            photoPlaceholder.gameObject.SetActive(s == null);
            photoPlaceholder.text = "ADD ICBM PHOTO:\nAssets/Resources/NuclearICBM/" + prof.photoKey + ".png";
        }

        // stats
        NuclearProgramManager.CapacityInfo cap = mgr.GetCapacity(prof.countryId, false);
        int inFlight = p.InFlightMissiles;

        fissileText.text = "<size=11><color=#8899aa>FISSILE MATERIAL</color></size>\n<b>" + p.fissile.ToString("F1") + " u</b>\n<size=11>+" + p.FissilePerDay.ToString("F2") + " / day  (Lv " + p.enrichLevel + ")</size>";
        fundsText.text   = "<size=11><color=#8899aa>NUCLEAR BUDGET</color></size>\n<b>$" + p.funds.ToString("F2") + "B</b>\n<size=11>+$" + prof.fundsPerDay.ToString("F3") + "B / day</size>";
        linesText.text   = "<size=11><color=#8899aa>PRODUCTION LINES</color></size>\n<b>" + p.BusyLines + " / " + p.lines + " busy</b>\n<size=11>" + p.totalDelivered + " missiles built so far</size>";
        storageText.text = "<size=11><color=#8899aa>SILO STORAGE</color></size>\n<b>" + cap.stored + " / " + cap.capacity + "</b>\n<size=11>" + cap.silos + " silos  \u2022  " + inFlight + " in production</size>";

        // queue rows
        for (int i = 0; i < MaxRows; i++)
        {
            Row r = rows[i];
            if (i >= p.orders.Count) { r.root.SetActive(false); continue; }

            r.root.SetActive(true);
            NuclearOrder o = p.orders[i];
            r.title.text = "<b>#" + o.id + "</b>   x" + o.batch + (o.delivered > 0 ? "  (" + o.delivered + " delivered)" : "");

            float fill = 0f;
            string status;
            Color barColor = new Color(0.30f, 0.65f, 0.95f, 1f);

            switch (o.stage)
            {
                case NuclearStage.AwaitingMaterial:
                    status = p.BusyLines >= p.lines
                        ? "<color=#ffb347>Queued - all lines busy</color>"
                        : "<color=#ffb347>Needs " + o.fissileNeeded.ToString("F0") + " u fissile material</color>";
                    break;
                case NuclearStage.AwaitingSilo:
                    status = "<color=#ff7070>Finished - no silo space</color>";
                    fill = 1f; barColor = new Color(1f, 0.45f, 0.3f, 1f);
                    break;
                default:
                    fill = 1f - Mathf.Clamp01(o.daysLeft / Mathf.Max(1f, o.stageTotalDays));
                    status = NuclearProgram.StageName(o.stage) + "  -  " + Mathf.CeilToInt(o.daysLeft) + " d left" + (o.setbacks > 0 ? "  <color=#ffb347>(delayed)</color>" : "");
                    break;
            }

            r.status.text = status;
            r.fill.anchorMax = new Vector2(Mathf.Clamp01(fill), 1f);
            r.fillImg.color = barColor;
        }

        // order buttons
        string firstReason = null;
        for (int i = 0; i < 3; i++)
        {
            string reason;
            bool can = mgr.CanOrder(batchSizes[i], out reason);
            SetButton(orderButtons[i], orderLabels[i], can);
            if (!can && firstReason == null && i == 0) firstReason = reason;
        }

        if (Time.unscaledTime - lastActionTime < 4f)
        {
            hintText.text = (lastActionWasError ? "<color=#ff7070>" : "<color=#7CFC8A>") + lastActionMsg + "</color>";
        }
        else if (firstReason != null)
        {
            hintText.text = "<color=#ff7070>" + firstReason + "</color>";
        }
        else
        {
            hintText.text = "Each missile costs <b>$" + NuclearBalance.CostPerMissile.ToString("F2") + "B</b> + <b>" + NuclearBalance.FissilePerMissile.ToString("F0") + " u</b> fissile material and takes about <b>"
                + p.TotalDaysForBatch(1).ToString("F0") + " days</b> (fabrication, assembly, silo integration). Bigger batches are faster per missile but tie up a line longer.";
        }

        // infrastructure
        string r1;
        bool canEnrich = mgr.CanUpgradeEnrichment(out r1);
        SetButton(enrichBtn, enrichLabel, canEnrich);
        if (p.enrichProject.active)
            enrichLabel.text = "<b>ENRICHMENT EXPANSION</b>\nBuilding... " + Mathf.CeilToInt(p.enrichProject.daysLeft) + " d left";
        else if (p.enrichLevel >= NuclearBalance.MaxEnrichLevel)
            enrichLabel.text = "<b>ENRICHMENT CAPACITY</b>\nMAX LEVEL";
        else
            enrichLabel.text = "<b>EXPAND ENRICHMENT</b>  (Lv " + p.enrichLevel + " > " + (p.enrichLevel + 1) + ")\n$" + mgr.EnrichUpgradeCost(p).ToString("F2") + "B  \u2022  " + NuclearBalance.EnrichUpgradeDays + " days  \u2022  +25% material";

        string r2;
        bool canLine = mgr.CanUpgradeLines(out r2);
        SetButton(lineBtn, lineLabel, canLine);
        if (p.lineProject.active)
            lineLabel.text = "<b>NEW ASSEMBLY LINE</b>\nBuilding... " + Mathf.CeilToInt(p.lineProject.daysLeft) + " d left";
        else if (p.lines >= NuclearBalance.MaxLines)
            lineLabel.text = "<b>ASSEMBLY LINES</b>\nMAX";
        else
            lineLabel.text = "<b>BUILD ASSEMBLY LINE</b>  (" + p.lines + " > " + (p.lines + 1) + ")\n$" + mgr.LineUpgradeCost(p).ToString("F2") + "B  \u2022  " + NuclearBalance.LineUpgradeDays + " days  \u2022  +1 parallel order";

        // log (latest 5)
        string log = "";
        int start = Mathf.Max(0, p.log.Count - 5);
        for (int i = p.log.Count - 1; i >= start; i--) log += p.log[i] + "\n";
        logText.text = log;
    }

    private void OnOrderClicked(int index)
    {
        NuclearProgramManager mgr = NuclearProgramManager.Instance;
        if (mgr == null) return;
        string msg;
        bool ok = mgr.PlaceOrder(batchSizes[index], out msg);
        SetAction(msg, !ok);
        RefreshWindow();
    }

    private void OnEnrichClicked()
    {
        string msg; bool ok = NuclearProgramManager.Instance.UpgradeEnrichment(out msg);
        SetAction(msg, !ok); RefreshWindow();
    }

    private void OnLineClicked()
    {
        string msg; bool ok = NuclearProgramManager.Instance.UpgradeLines(out msg);
        SetAction(msg, !ok); RefreshWindow();
    }

    private void SetAction(string msg, bool error)
    {
        lastActionMsg = msg; lastActionWasError = error; lastActionTime = Time.unscaledTime;
    }

    private void SetButton(Button b, Text label, bool on)
    {
        b.interactable = on;
        b.GetComponent<Image>().color = on ? BtnOn : BtnOff;
        label.color = on ? Color.white : new Color(0.5f, 0.5f, 0.5f, 1f);
    }

    // ===================================================================
    //  UI construction
    // ===================================================================

    private void BuildUI()
    {
        canvasObj = new GameObject("NuclearProduction_Canvas");
        Canvas canvas = canvasObj.AddComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        canvas.sortingOrder = 96;
        CanvasScaler scaler = canvasObj.AddComponent<CanvasScaler>();
        scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
        scaler.referenceResolution = new Vector2(1920, 1080);
        canvasObj.AddComponent<GraphicRaycaster>();

        // ---- HUD button
        Image hud = MakeImage("NuclearHudButton", canvasObj.transform, 18, 120, 250, 44, new Color(0.3f, 0.2f, 0.05f, 0.95f));
        hudImage = hud;
        HudLayout.PlaceButton(hud.rectTransform, HudLayout.SlotNuclear);   // right-hand button stack
        hudButton = hud.gameObject.AddComponent<Button>();
        hudButton.onClick.AddListener(ToggleWindow);
        hudLabel = MakeText(hud.transform, "Label", 0, 0, 250, 44, 12, TextAnchor.MiddleCenter, Accent, FontStyle.Bold);

        // ---- window (centered)
        GameObject w = new GameObject("NuclearWindow", typeof(RectTransform));
        w.transform.SetParent(canvasObj.transform, false);
        RectTransform wrt = w.GetComponent<RectTransform>();
        wrt.anchorMin = wrt.anchorMax = wrt.pivot = new Vector2(0.5f, 0.5f);
        wrt.sizeDelta = new Vector2(1180, 680);
        wrt.anchoredPosition = Vector2.zero;
        Image wbg = w.AddComponent<Image>();
        wbg.color = PanelBg;
        window = w;
        Transform t = w.transform;

        // title bar
        MakeImage("TitleBar", t, 0, 0, 1180, 56, new Color(0.30f, 0.20f, 0.05f, 1f));
        MakeText(t, "Title", 20, 0, 800, 56, 20, TextAnchor.MiddleLeft, Accent, FontStyle.Bold).text = "\u2622  STRATEGIC NUCLEAR PROGRAM";
        Text closeLbl;
        Button close = MakeButton(t, "Close", "X", 1120, 10, 44, 36, ToggleWindow, out closeLbl);
        SetButton(close, closeLbl, true);

        // ---- left column: ICBM photo
        MakeImage("PhotoFrame", t, 12, 68, 388, 308, new Color(0.35f, 0.28f, 0.1f, 1f));
        photoImg = MakeImage("Photo", t, 16, 72, 380, 300, new Color(0.1f, 0.12f, 0.16f, 1f));
        photoImg.preserveAspect = true;
        photoPlaceholder = MakeText(t, "PhotoHint", 30, 180, 350, 80, 12, TextAnchor.MiddleCenter, new Color(0.6f, 0.6f, 0.6f, 1f), FontStyle.Italic);

        countryTitle = MakeText(t, "Country", 16, 384, 380, 30, 22, TextAnchor.MiddleLeft, Color.white, FontStyle.Bold);
        icbmTitle    = MakeText(t, "Icbm",    16, 416, 380, 26, 16, TextAnchor.MiddleLeft, Accent, FontStyle.Bold);
        icbmSpecs    = MakeText(t, "Specs",   16, 446, 380, 120, 13, TextAnchor.UpperLeft, new Color(0.8f, 0.85f, 0.9f, 1f), FontStyle.Normal);

        // ---- right column: stats cards
        float rx = 416f;
        Text[] statTexts = new Text[4];
        for (int i = 0; i < 4; i++)
        {
            MakeImage("Stat" + i, t, rx + i * 190, 72, 178, 74, CardBg);
            statTexts[i] = MakeText(t, "StatText" + i, rx + i * 190 + 10, 76, 160, 68, 15, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);
        }
        fissileText = statTexts[0]; fundsText = statTexts[1]; linesText = statTexts[2]; storageText = statTexts[3];

        // ---- production queue
        MakeText(t, "QueueLabel", rx, 154, 400, 22, 13, TextAnchor.MiddleLeft, new Color(0.6f, 0.7f, 0.8f, 1f), FontStyle.Bold).text = "PRODUCTION QUEUE";
        for (int i = 0; i < MaxRows; i++)
        {
            Row r = new Row();
            float y = 180 + i * 38;
            Image bg = MakeImage("Row" + i, t, rx, y, 748, 34, CardBg);
            r.root = bg.gameObject;
            r.title  = MakeText(bg.transform, "T", 8, 0, 190, 34, 14, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);
            r.status = MakeText(bg.transform, "S", 200, 0, 330, 34, 12, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);
            Image barBg = MakeImage("BarBg", bg.transform, 540, 12, 196, 10, new Color(0.05f, 0.06f, 0.08f, 1f));
            Image fill = MakeImage("Fill", barBg.transform, 0, 0, 196, 10, new Color(0.3f, 0.65f, 0.95f, 1f));
            RectTransform frt = fill.rectTransform;
            frt.anchorMin = new Vector2(0, 0); frt.anchorMax = new Vector2(0, 1);
            frt.pivot = new Vector2(0, 0.5f);
            frt.offsetMin = Vector2.zero; frt.offsetMax = Vector2.zero;
            r.fill = frt; r.fillImg = fill;
            r.root.SetActive(false);
            rows[i] = r;
        }

        // ---- order buttons
        MakeText(t, "OrderLabel", rx, 420, 190, 40, 13, TextAnchor.MiddleLeft, new Color(0.6f, 0.7f, 0.8f, 1f), FontStyle.Bold).text = "NEW PRODUCTION ORDER";
        string[] names = { "ORDER x1 MISSILE", "ORDER x3 MISSILES", "ORDER x5 MISSILES" };
        for (int i = 0; i < 3; i++)
        {
            int idx = i;
            orderButtons[i] = MakeButton(t, "Order" + i, names[i], rx + 200 + i * 180, 420, 170, 40, () => OnOrderClicked(idx), out orderLabels[i]);
        }
        hintText = MakeText(t, "Hint", rx, 466, 748, 44, 12, TextAnchor.UpperLeft, new Color(0.8f, 0.85f, 0.9f, 1f), FontStyle.Normal);

        // ---- infrastructure
        MakeText(t, "InfraLabel", rx, 512, 400, 22, 13, TextAnchor.MiddleLeft, new Color(0.6f, 0.7f, 0.8f, 1f), FontStyle.Bold).text = "INFRASTRUCTURE PROJECTS";
        enrichBtn = MakeButton(t, "Enrich", "", rx, 536, 366, 46, OnEnrichClicked, out enrichLabel);
        lineBtn   = MakeButton(t, "Line",   "", rx + 382, 536, 366, 46, OnLineClicked, out lineLabel);
        enrichLabel.fontSize = 12; lineLabel.fontSize = 12;

        // ---- log
        MakeImage("LogBg", t, 12, 592, 1156, 80, CardBg);
        logText = MakeText(t, "Log", 20, 595, 1140, 76, 12, TextAnchor.UpperLeft, new Color(0.85f, 0.88f, 0.92f, 1f), FontStyle.Normal);
    }

    // ===================================================================
    //  tiny UI helpers
    // ===================================================================

    private RectTransform MakeRect(string name, Transform parent, float x, float y, float w, float h)
    {
        GameObject go = new GameObject(name, typeof(RectTransform));
        go.transform.SetParent(parent, false);
        RectTransform rt = go.GetComponent<RectTransform>();
        rt.anchorMin = rt.anchorMax = new Vector2(0f, 1f);
        rt.pivot = new Vector2(0f, 1f);
        rt.anchoredPosition = new Vector2(x, -y);
        rt.sizeDelta = new Vector2(w, h);
        return rt;
    }

    private Image MakeImage(string name, Transform parent, float x, float y, float w, float h, Color c)
    {
        RectTransform rt = MakeRect(name, parent, x, y, w, h);
        Image img = rt.gameObject.AddComponent<Image>();
        img.color = c;
        return img;
    }

    private Text MakeText(Transform parent, string name, float x, float y, float w, float h, int size, TextAnchor anchor, Color color, FontStyle style)
    {
        RectTransform rt = MakeRect(name, parent, x, y, w, h);
        Text t = rt.gameObject.AddComponent<Text>();
        t.font = font;
        t.fontSize = size;
        t.fontStyle = style;
        t.alignment = anchor;
        t.color = color;
        t.supportRichText = true;
        t.horizontalOverflow = HorizontalWrapMode.Wrap;
        t.verticalOverflow = VerticalWrapMode.Truncate;
        t.raycastTarget = false;
        return t;
    }

    private Button MakeButton(Transform parent, string name, string label, float x, float y, float w, float h, UnityAction onClick, out Text labelText)
    {
        Image img = MakeImage(name, parent, x, y, w, h, BtnOn);
        Button b = img.gameObject.AddComponent<Button>();
        b.onClick.AddListener(onClick);
        labelText = MakeText(img.transform, "Label", 0, 0, w, h, 12, TextAnchor.MiddleCenter, Color.white, FontStyle.Bold);
        labelText.text = label;
        return b;
    }

    private Font LoadFont()
    {
        Font f = null;
        try { f = Resources.GetBuiltinResource<Font>("Arial.ttf"); } catch { }
        if (f == null) { try { f = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf"); } catch { } }
        if (f == null) f = Font.CreateDynamicFontFromOSFont("Arial", 14);
        return f;
    }

    private void EnsureEventSystem()
    {
        if (FindObjectOfType<EventSystem>() == null)
        {
            GameObject es = new GameObject("EventSystem");
            es.AddComponent<EventSystem>();
            es.AddComponent<StandaloneInputModule>();
        }
    }
}
