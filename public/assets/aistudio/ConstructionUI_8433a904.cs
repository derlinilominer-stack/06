using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// Two HUD buttons in the right-hand stack (same style as SUPREME COMMAND / NUCLEAR PROGRAM):
///   [ CONSTRUCTION (B) ]  -> window with ADF / SILO / BANK / AIR BASE placement buttons
///   [ AIRFORCE COMMAND (F4) ] -> window to order planes and upgrade air bases
/// When you start placing, the construction window hides and a banner shows the controls,
/// while your country gets the green border (see BuildPlacementManager).
/// </summary>
public class ConstructionUI : MonoBehaviour
{
    public KeyCode constructionKey = KeyCode.B;
    public KeyCode airforceKey = KeyCode.F4;

    private const int MaxRows = 8;

    private static readonly Color PanelBg   = new Color(0.07f, 0.09f, 0.12f, 0.97f);
    private static readonly Color CardBg    = new Color(0.12f, 0.15f, 0.20f, 1f);
    private static readonly Color BtnOn     = new Color(0.22f, 0.30f, 0.42f, 1f);
    private static readonly Color BtnOff    = new Color(0.17f, 0.17f, 0.17f, 1f);
    private static readonly Color BtnActive = new Color(0.85f, 0.55f, 0.1f, 1f);
    private static readonly Color Dim       = new Color(0.55f, 0.55f, 0.55f, 1f);

    private class AirRow
    {
        public GameObject root;
        public Text info, prod;
        public Button planeBtn, upgradeBtn;
        public Text planeLbl, upgradeLbl;
    }

    private readonly BuildKind[] kinds = { BuildKind.ADF, BuildKind.Silo, BuildKind.Bank, BuildKind.Airbase };
    private readonly string[] kindNames = { "ANTI-AIR DEFENSE", "MISSILE SILO", "BANK", "AIR BASE" };

    private GameObject canvasObj, conWindow, airWindow, banner;
    private Image conHudImg, airHudImg;
    private Text conHudLabel, airHudLabel;
    private Text moneyText, hintText, bannerText;
    private Button[] buildButtons = new Button[4];
    private Text[] buildLabels = new Text[4];

    private Text airStats, airFooter;
    private AirRow[] rows = new AirRow[MaxRows];
    private readonly List<AirforceBase> myBases = new List<AirforceBase>();
    private float nextRefresh, nextBaseScan;
    private string airMsg = ""; private float airMsgTime = -99f; private bool airMsgErr;
    private BuildKind prevMode = BuildKind.None;

    // ===================================================================

    void Start()
    {
        HudUIKit.EnsureEventSystem();
        BuildUI();
        conWindow.SetActive(false);
        airWindow.SetActive(false);
        banner.SetActive(false);
    }

    void Update()
    {
        if (Input.GetKeyDown(constructionKey)) ToggleConstruction();
        if (Input.GetKeyDown(airforceKey)) ToggleAirforce();

        if (Time.unscaledTime >= nextRefresh)
        {
            nextRefresh = Time.unscaledTime + 0.15f;
            Refresh();
        }
    }

    private void ToggleConstruction()
    {
        BuildPlacementManager pm = BuildPlacementManager.Instance;
        if (pm != null && pm.Mode != BuildKind.None) { pm.Cancel(); return; }
        conWindow.SetActive(!conWindow.activeSelf);
        if (conWindow.activeSelf) Refresh();
    }

    private void ToggleAirforce()
    {
        airWindow.SetActive(!airWindow.activeSelf);
        if (airWindow.activeSelf) { nextBaseScan = 0f; Refresh(); }
    }

    private void OnBuildClicked(int index)
    {
        if (BuildPlacementManager.Instance != null) BuildPlacementManager.Instance.StartPlacement(kinds[index]);
    }

    // ===================================================================
    //  Refresh
    // ===================================================================

    private void Refresh()
    {
        BuildPlacementManager pm = BuildPlacementManager.Instance;
        if (pm == null) return;

        // HUD button look
        conHudImg.color = conWindow.activeSelf ? new Color(0.20f, 0.32f, 0.22f, 0.98f) : new Color(0.12f, 0.16f, 0.22f, 0.95f);
        conHudLabel.color = new Color(0.45f, 1f, 0.55f, 1f);
        conHudLabel.text = "CONSTRUCTION (" + constructionKey + ")";
        airHudImg.color = airWindow.activeSelf ? new Color(0.18f, 0.28f, 0.40f, 0.98f) : new Color(0.12f, 0.16f, 0.22f, 0.95f);
        airHudLabel.color = new Color(0.55f, 0.8f, 1f, 1f);
        airHudLabel.text = "AIRFORCE COMMAND (" + airforceKey + ")";

        // hide the window the moment placement starts (HOI4 style)
        if (pm.Mode != BuildKind.None && prevMode == BuildKind.None) conWindow.SetActive(false);
        prevMode = pm.Mode;

        RefreshBanner(pm);
        if (conWindow.activeSelf) RefreshConstructionWindow(pm);
        if (airWindow.activeSelf) RefreshAirWindow(pm);
    }

    private void RefreshBanner(BuildPlacementManager pm)
    {
        if (pm.Mode != BuildKind.None)
        {
            banner.SetActive(true);
            bannerText.text = "<b>PLACING " + BuildPlacementManager.KindName(pm.Mode) + "</b>  -  click inside the <color=#4dff6b>green border</color>   \u2022   Shift+click: keep placing   \u2022   Right-click / Esc: cancel"
                + (string.IsNullOrEmpty(pm.LastMessage) ? "" : "\n<color=#ff8a8a>" + pm.LastMessage + "</color>");
        }
        else if (!string.IsNullOrEmpty(pm.LastMessage) && Time.unscaledTime - pm.LastMessageTime < 4f)
        {
            banner.SetActive(true);
            bannerText.text = (pm.LastMessageIsError ? "<color=#ff8a8a>" : "<color=#7CFC8A>") + pm.LastMessage + "</color>";
        }
        else banner.SetActive(false);
    }

    private void RefreshConstructionWindow(BuildPlacementManager pm)
    {
        EconomyManager eco = EconomyManager.Instance;
        if (eco != null)
            moneyText.text = "<size=11><color=#8899aa>TREASURY</color></size>\n<b>$" + eco.currentMoney.ToString("N0") + "</b>   <size=11>+$" + eco.GetTotalIncome().ToString("N0") + "/s</size>";

        for (int i = 0; i < 4; i++)
        {
            string why;
            bool can = pm.CanStart(kinds[i], out why);
            float cost = pm.GetCost(kinds[i]);

            string line2 = can ? "<color=#9fe8a8>$" + cost.ToString("N0") + "</color>" : "<color=#ff8a8a>" + why + "</color>";
            buildLabels[i].text = "<b>" + kindNames[i] + "</b>\n" + line2;
            buildButtons[i].interactable = can;
            buildButtons[i].GetComponent<Image>().color = can ? BtnOn : BtnOff;
            buildLabels[i].color = can ? Color.white : Dim;
        }

        hintText.text = "Choose a building: your country gets a <color=#4dff6b>green border</color> showing where you may build.\nSilos are for nuclear powers only.";
    }

    // ===================================================================
    //  Airforce window
    // ===================================================================

    private void ScanBases()
    {
        nextBaseScan = Time.unscaledTime + 0.5f;
        myBases.Clear();
        AirforceBase[] all = FindObjectsOfType<AirforceBase>();
        for (int i = 0; i < all.Length; i++)
            if (all[i] != null && all[i].IsPlayerOwned) myBases.Add(all[i]);
        myBases.Sort((a, b) => a.GetInstanceID().CompareTo(b.GetInstanceID()));
    }

    private void RefreshAirWindow(BuildPlacementManager pm)
    {
        EconomyManager eco = EconomyManager.Instance;
        if (eco == null) return;
        if (Time.unscaledTime >= nextBaseScan) ScanBases();

        int planes = 0, queued = 0;
        for (int i = 0; i < myBases.Count; i++) { planes += myBases[i].planeCount; queued += myBases[i].queuedPlanes; }

        airStats.text = "<b>" + myBases.Count + "</b> air bases   <b>" + planes + "</b> planes ready   <b>" + queued + "</b> in production      Treasury: <b>$" + eco.currentMoney.ToString("N0") + "</b>";

        for (int i = 0; i < MaxRows; i++)
        {
            AirRow r = rows[i];
            if (i >= myBases.Count) { r.root.SetActive(false); continue; }

            AirforceBase b = myBases[i];
            r.root.SetActive(true);
            r.info.text = "<b>Air Base #" + (i + 1) + "</b>   Lvl " + b.currentLevel + "\nPlanes <b>" + b.planeCount + "</b> / " + b.PlaneCapacity + "   HP " + b.currentHealth;

            if (b.queuedPlanes > 0)
            {
                float left = Mathf.Max(0f, b.SecondsPerPlane - b.planeProgress);
                r.prod.text = "Building plane...\n" + Mathf.CeilToInt(left) + "s  (+" + (b.queuedPlanes - 1) + " queued)";
            }
            else if (b.isUpgrading)
                r.prod.text = "Upgrading...\n" + Mathf.CeilToInt(Mathf.Max(0f, b.timeToUpgrade - b.upgradeTimer)) + "s";
            else r.prod.text = "<color=#8899aa>Idle</color>";

            bool full = b.planeCount + b.queuedPlanes >= b.PlaneCapacity;
            bool canPlane = !full && eco.currentMoney >= pm.planeCost;
            r.planeLbl.text = full ? "HANGAR FULL" : "+ PLANE  $" + pm.planeCost.ToString("N0");
            SetBtn(r.planeBtn, r.planeLbl, canPlane);

            float upCost = pm.airbaseUpgradeCostPerLevel * b.currentLevel;
            bool canUp = b.currentLevel < 4 && !b.isUpgrading && eco.currentMoney >= upCost;
            r.upgradeLbl.text = b.currentLevel >= 4 ? "MAX LEVEL" : (b.isUpgrading ? "UPGRADING" : "UPGRADE  $" + upCost.ToString("N0"));
            SetBtn(r.upgradeBtn, r.upgradeLbl, canUp);
        }

        if (Time.unscaledTime - airMsgTime < 4f)
            airFooter.text = (airMsgErr ? "<color=#ff8a8a>" : "<color=#7CFC8A>") + airMsg + "</color>";
        else if (myBases.Count == 0)
            airFooter.text = "<color=#ffb347>You have no air base. Open CONSTRUCTION and build one.</color>";
        else
            airFooter.text = "Select a base on the map, then click an enemy target to launch planes. Higher level = more hangar space, faster production, bigger bombs.";
    }

    private void OnPlaneClicked(int row)
    {
        if (row >= myBases.Count || myBases[row] == null) return;
        BuildPlacementManager pm = BuildPlacementManager.Instance;
        AirforceBase b = myBases[row];

        if (b.planeCount + b.queuedPlanes >= b.PlaneCapacity) { AirSay("Hangar is full.", true); return; }
        if (!pm.TrySpend(pm.planeCost)) { AirSay("Not enough funds.", true); return; }
        b.QueuePlane();
        AirSay("Plane ordered at Air Base #" + (row + 1) + ".", false);
    }

    private void OnUpgradeClicked(int row)
    {
        if (row >= myBases.Count || myBases[row] == null) return;
        BuildPlacementManager pm = BuildPlacementManager.Instance;
        AirforceBase b = myBases[row];

        if (b.currentLevel >= 4 || b.isUpgrading) return;
        float cost = pm.airbaseUpgradeCostPerLevel * b.currentLevel;
        if (!pm.TrySpend(cost)) { AirSay("Not enough funds.", true); return; }
        b.StartUpgrade();
        AirSay("Air Base #" + (row + 1) + " upgrade started.", false);
    }

    private void AirSay(string m, bool err) { airMsg = m; airMsgErr = err; airMsgTime = Time.unscaledTime; }

    private void SetBtn(Button b, Text label, bool on)
    {
        b.interactable = on;
        b.GetComponent<Image>().color = on ? BtnOn : BtnOff;
        label.color = on ? Color.white : Dim;
    }

    // ===================================================================
    //  UI construction
    // ===================================================================

    private void BuildUI()
    {
        canvasObj = HudUIKit.MakeCanvas("Construction_Canvas", 94);
        Transform root = canvasObj.transform;

        // ---------- HUD buttons (right stack) ----------
        HudUIKit.MakeHudButton(root, "Construction_HUD_Button", HudLayout.SlotConstruction, ToggleConstruction, out conHudImg, out conHudLabel);
        HudUIKit.MakeHudButton(root, "Airforce_HUD_Button",     HudLayout.SlotAirforce,     ToggleAirforce,     out airHudImg, out airHudLabel);

        // ---------- construction window (left of the button stack) ----------
        float cw = 300f, ch = 400f;
        Image cbg = HudUIKit.MakeRightWindow(root, "ConstructionWindow", cw, ch, HudLayout.SideWindowRight, HudLayout.Top, PanelBg);
        conWindow = cbg.gameObject;
        Transform t = conWindow.transform;

        HudUIKit.MakeImage("Header", t, 0, 0, cw, 32, new Color(0.14f, 0.30f, 0.18f, 1f));
        HudUIKit.MakeText(t, "HeaderText", 12, 0, cw - 60, 32, 14, TextAnchor.MiddleLeft, Color.white, FontStyle.Bold).text = "CONSTRUCTION";
        Text closeLbl;
        HudUIKit.MakeButton(t, "Close", "X", cw - 40, 3, 34, 26, ToggleConstruction, out closeLbl);

        HudUIKit.MakeImage("MoneyCard", t, 8, 40, cw - 16, 48, CardBg);
        moneyText = HudUIKit.MakeText(t, "Money", 16, 42, cw - 32, 44, 14, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);

        for (int i = 0; i < 4; i++)
        {
            int idx = i;
            buildButtons[i] = HudUIKit.MakeButton(t, "Build" + i, "", 8, 98 + i * 58, cw - 16, 52, () => OnBuildClicked(idx), out buildLabels[i]);
        }

        hintText = HudUIKit.MakeText(t, "Hint", 12, 98 + 4 * 58 + 6, cw - 24, 64, 11, TextAnchor.UpperLeft, new Color(0.7f, 0.78f, 0.86f, 1f), FontStyle.Normal);

        // ---------- airforce window (left of the construction window) ----------
        float ww = 636f, wh = 530f;
        Image wbg = HudUIKit.MakeRightWindow(root, "AirforceWindow", ww, wh, HudLayout.SideWindowRight - cw - 10f, HudLayout.Top, PanelBg);
        airWindow = wbg.gameObject;
        Transform w = airWindow.transform;

        HudUIKit.MakeImage("TitleBar", w, 0, 0, ww, 44, new Color(0.10f, 0.25f, 0.42f, 1f));
        HudUIKit.MakeText(w, "Title", 16, 0, 450, 44, 18, TextAnchor.MiddleLeft, Color.white, FontStyle.Bold).text = "AIRFORCE COMMAND";
        Text closeLbl2;
        HudUIKit.MakeButton(w, "Close", "X", ww - 52, 6, 40, 32, ToggleAirforce, out closeLbl2);

        airStats = HudUIKit.MakeText(w, "Stats", 14, 52, ww - 28, 34, 13, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);

        for (int i = 0; i < MaxRows; i++)
        {
            int idx = i;
            AirRow r = new AirRow();
            Image rb = HudUIKit.MakeImage("Row" + i, w, 8, 92 + i * 48, ww - 16, 44, CardBg);
            r.root = rb.gameObject;
            r.info = HudUIKit.MakeText(rb.transform, "Info", 8, 0, 250, 44, 13, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);
            r.prod = HudUIKit.MakeText(rb.transform, "Prod", 262, 0, 120, 44, 12, TextAnchor.MiddleLeft, new Color(0.9f, 0.85f, 0.6f, 1f), FontStyle.Normal);
            r.planeBtn   = HudUIKit.MakeButton(rb.transform, "Plane",   "", 386, 6, 118, 32, () => OnPlaneClicked(idx), out r.planeLbl);
            r.upgradeBtn = HudUIKit.MakeButton(rb.transform, "Upgrade", "", 508, 6, 112, 32, () => OnUpgradeClicked(idx), out r.upgradeLbl);
            r.planeLbl.fontSize = 11; r.upgradeLbl.fontSize = 11;
            r.root.SetActive(false);
            rows[i] = r;
        }

        airFooter = HudUIKit.MakeText(w, "Footer", 14, 92 + MaxRows * 48 + 4, ww - 28, 44, 12, TextAnchor.UpperLeft, new Color(0.8f, 0.85f, 0.9f, 1f), FontStyle.Normal);

        // ---------- placement banner (bottom centre) ----------
        GameObject b = new GameObject("PlacementBanner", typeof(RectTransform));
        b.transform.SetParent(root, false);
        RectTransform brt = b.GetComponent<RectTransform>();
        brt.anchorMin = brt.anchorMax = new Vector2(0.5f, 0f);
        brt.pivot = new Vector2(0.5f, 0f);
        brt.sizeDelta = new Vector2(980f, 64f);
        brt.anchoredPosition = new Vector2(0f, 24f);
        Image bimg = b.AddComponent<Image>();
        bimg.color = new Color(0.05f, 0.08f, 0.06f, 0.92f);
        bimg.raycastTarget = false;
        banner = b;
        bannerText = HudUIKit.MakeText(b.transform, "Text", 10, 0, 960, 64, 13, TextAnchor.MiddleCenter, Color.white, FontStyle.Normal);
    }
}
