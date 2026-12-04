using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// POLITICS &amp; STABILITY window (HUD button on the right, key U).
/// Left : stability, government, popular support per ideology (click a row to select the ideology you work for).
/// Right: propaganda, coup d'etat, civil war, martial law, concessions, and foreign operations
///        (stir unrest / sponsor a coup / incite a civil war in ANOTHER country, run by your intelligence agency).
/// Add this component to any object in the scene (it creates the PoliticalStabilityManager by itself).
/// </summary>
public class PoliticsUI : MonoBehaviour
{
    public KeyCode toggleKey = KeyCode.U;

    private static readonly Color PanelBg = new Color(0.07f, 0.09f, 0.12f, 0.97f);
    private static readonly Color CardBg  = new Color(0.12f, 0.15f, 0.20f, 1f);
    private static readonly Color BtnOn   = new Color(0.22f, 0.30f, 0.42f, 1f);
    private static readonly Color BtnOff  = new Color(0.17f, 0.17f, 0.17f, 1f);
    private static readonly Color BtnDanger = new Color(0.55f, 0.18f, 0.18f, 1f);
    private static readonly Color Dim     = new Color(0.55f, 0.55f, 0.55f, 1f);
    private static readonly Color Gold    = new Color(1f, 0.82f, 0.45f, 1f);

    private const float BarW = 280f;

    private GameObject canvasObj, window;
    private Image hudImg;
    private Text hudLabel;

    // left
    private Text stateText, stabLabel, statusText;
    private RectTransform stabFill; private Image stabFillImg;
    private Button[] rowButtons = new Button[PoliticalRegistry.Count];
    private Text[] rowLabels = new Text[PoliticalRegistry.Count];
    private RectTransform[] rowFills = new RectTransform[PoliticalRegistry.Count];

    // right
    private Text selText;
    private Button[] propButtons = new Button[3]; private Text[] propLabels = new Text[3];
    private Text[] campaignTexts = new Text[PoliticalBalance.MaxCampaigns];
    private Button coupButton, warButton, lawButton, concButton;
    private Text coupLabel, warLabel, lawLabel, concLabel;
    private Button prevBtn, nextBtn; private Text targetText;
    private Button[] opButtons = new Button[3]; private Text[] opLabels = new Text[3];
    private Text logText;

    private CwIdeology selected = CwIdeology.Communist;
    private bool selectedInit;
    private string confirmKey = ""; private float confirmTime;
    private string lastMsg = ""; private float lastMsgTime = -99f; private bool lastMsgErr;
    private float nextRefresh;
    private readonly List<int> targetIds = new List<int>();
    private int targetCountCache = -1;

    private PoliticalStabilityManager Mgr { get { return PoliticalStabilityManager.Instance; } }

    // ===================================================================

    void Start()
    {
        HudUIKit.EnsureEventSystem();
        if (PoliticalStabilityManager.Instance == null)
            new GameObject("PoliticalStabilityManager").AddComponent<PoliticalStabilityManager>();
        BuildUI();
        window.SetActive(false);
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

    private void ToggleWindow()
    {
        window.SetActive(!window.activeSelf);
        confirmKey = "";
        if (window.activeSelf) RefreshWindow();
    }

    // ===================================================================
    //  HUD button
    // ===================================================================

    private void RefreshHud()
    {
        if (Mgr == null || PoliticsManager.Instance == null) return;
        float stab = Mgr.Stability(GameState.SelectedPlayerCountryId);
        Color c = stab >= 0.6f ? new Color(0.55f, 0.9f, 0.6f) : (stab >= 0.35f ? new Color(1f, 0.8f, 0.4f) : new Color(1f, 0.4f, 0.4f));
        hudImg.color = window.activeSelf ? new Color(0.18f, 0.22f, 0.30f, 0.98f) : new Color(0.12f, 0.16f, 0.22f, 0.95f);
        hudLabel.color = c;
        hudLabel.text = "POLITICS - STABILITY " + Mathf.RoundToInt(stab * 100f) + "% (" + toggleKey + ")";
    }

    // ===================================================================
    //  Window refresh
    // ===================================================================

    private static string Hex(CwIdeology i) { return PoliticalRegistry.Info(i).hex; }

    private void RefreshWindow()
    {
        PoliticalStabilityManager m = Mgr;
        if (m == null || PoliticsManager.Instance == null) return;

        int pid = GameState.SelectedPlayerCountryId;
        PoliticalState s = m.GetState(pid);
        PoliticsManager.CountryPoliticsData pol = PoliticsManager.Instance.GetData(pid);
        if (!selectedInit || selected == s.government) { selected = FirstOpposition(s); selectedInit = true; }

        // ---- state card
        stateText.text = "<size=20><b>" + GameState.SelectedPlayerCountryName + "</b></size>\n" +
            "Government: <color=#" + Hex(s.government) + "><b>" + PoliticalRegistry.Info(s.government).name + "</b></color>\n" +
            "Political power: <b>" + pol.politicalPower.ToString("F0") + "</b>    War support: <b>" + Mathf.RoundToInt(pol.warSupport * 100f) + "%</b>    Wars: <b>" + s.wars + "</b>";

        float stab = pol.stability;
        stabLabel.text = "STABILITY   <b>" + Mathf.RoundToInt(stab * 100f) + "%</b>";
        stabFill.sizeDelta = new Vector2(BarW * Mathf.Clamp01(stab), 10f);
        stabFillImg.color = stab >= 0.6f ? new Color(0.35f, 0.8f, 0.45f) : (stab >= 0.35f ? new Color(0.95f, 0.75f, 0.25f) : new Color(0.9f, 0.3f, 0.3f));

        string status;
        if (stab < PoliticalBalance.CivilWarStability && s.lowStabilityDays > 0f)
            status = "<color=#ff5050><b>COLLAPSING - civil war in about " + Mathf.CeilToInt(Mathf.Max(0f, PoliticalBalance.CivilWarDaysNeeded - s.lowStabilityDays)) + " days</b></color>";
        else if (stab < 0.35f) status = "<color=#ff8a5a>Riots - the country is close to the edge</color>";
        else if (stab < 0.55f) status = "<color=#ffb347>Unrest - people are leaving the government</color>";
        else status = "<color=#7CFC8A>Stable</color>";
        if (s.martialLaw > 0f) status += "\n<color=#ffb347>Martial law: " + Mathf.CeilToInt(s.martialLaw) + " d left</color>";
        if (s.foreignAgitation > 5f) status += "\n<color=#ff8a8a>Foreign agitation: " + s.foreignAgitation.ToString("F0") + "/100</color>";
        if (s.civilWarCooldown > 0f) status += "\n<color=#8899aa>Civil war cooldown: " + Mathf.CeilToInt(s.civilWarCooldown) + " d</color>";
        statusText.text = status;

        // ---- support rows
        for (int i = 0; i < PoliticalRegistry.Count; i++)
        {
            CwIdeology id = (CwIdeology)i;
            IdeologyInfo info = PoliticalRegistry.Info(id);
            bool gov = id == s.government;
            rowLabels[i].text = "<b>" + info.name + "</b>" + (gov ? "  <color=#ffd27a>[GOVERNMENT]</color>" : "") + "   " + s.support[i].ToString("F0") + "%";
            rowFills[i].sizeDelta = new Vector2((BarW - 8f) * Mathf.Clamp01(s.support[i] / 100f), 6f);
            Color bg = new Color(info.color.r * 0.30f, info.color.g * 0.30f, info.color.b * 0.30f, 1f);
            if (id == selected) bg = new Color(info.color.r * 0.60f, info.color.g * 0.60f, info.color.b * 0.60f, 1f);
            rowButtons[i].GetComponent<Image>().color = bg;
        }

        // ---- selected ideology
        IdeologyInfo si = PoliticalRegistry.Info(selected);
        bool selIsGov = selected == s.government;
        string line2;
        if (selIsGov) line2 = "<color=#9fe8a8>Your government's ideology: propaganda here raises loyalty and stability.</color>";
        else
        {
            float terr = m.PreviewTerritory(pid, selected);
            float coup = m.CoupChance(pid, selected, 0f);
            line2 = "Civil war now: you would hold <b>~" + Mathf.RoundToInt(terr * 100f) + "%</b> of the territory    |    Coup success: <b>" + Mathf.RoundToInt(coup * 100f) + "%</b>";
        }
        selText.text = "WORKING FOR:  <color=#" + si.hex + "><b>" + si.name.ToUpper() + "</b></color>  (" + s.support[(int)selected].ToString("F0") + "% support)\n<size=11><color=#8899aa>" + si.blurb + "</color></size>\n" + line2;

        // ---- propaganda
        for (int i = 0; i < 3; i++)
        {
            PropagandaDef def = PoliticalRegistry.Propaganda[i];
            string why;
            bool can = m.CanPropaganda(i, out why);
            string l2 = can ? "<color=#9fe8a8>$" + def.money.ToString("N0") + "</color> - " + def.politicalPower.ToString("F0") + " PP - " + def.days.ToString("F0") + " d" : "<color=#ff8a8a>" + why + "</color>";
            propLabels[i].text = "<b>" + def.name + "</b>\n" + l2;
            propButtons[i].interactable = can;
            propButtons[i].GetComponent<Image>().color = can ? BtnOn : BtnOff;
            propLabels[i].color = can ? Color.white : Dim;
        }
        for (int i = 0; i < campaignTexts.Length; i++)
        {
            if (i < s.campaigns.Count)
            {
                PropagandaCampaign c = s.campaigns[i];
                campaignTexts[i].text = "<color=#" + Hex(c.ideology) + "><b>" + PoliticalRegistry.Info(c.ideology).name + "</b></color>  " + PoliticalRegistry.Propaganda[c.def].name + "   <color=#8899aa>" + Mathf.CeilToInt(c.daysLeft) + " d left</color>";
            }
            else campaignTexts[i].text = "<color=#556677>- free campaign slot -</color>";
        }

        // ---- political actions
        string r;
        bool canCoup = m.CanCoup(selected, out r);
        coupLabel.text = confirmKey == "coup" && Time.unscaledTime - confirmTime < 4f
            ? "<b>CLICK AGAIN TO CONFIRM</b>\nPlot against " + GameState.SelectedPlayerCountryName
            : "<b>COUP D'ETAT</b>\n" + (canCoup ? "<color=#9fe8a8>" + Mathf.RoundToInt(m.CoupChance(pid, selected, 0f) * 100f) + "% success</color> - $" + PoliticalBalance.CoupCostMoney.ToString("N0") + " - " + PoliticalBalance.CoupCostPP.ToString("F0") + " PP" : "<color=#ff8a8a>" + r + "</color>");
        coupButton.interactable = canCoup;
        coupButton.GetComponent<Image>().color = canCoup ? (confirmKey == "coup" ? BtnDanger : BtnOn) : BtnOff;
        coupLabel.color = canCoup ? Color.white : Dim;

        bool canWar = m.CanCivilWar(selected, out r);
        warLabel.text = confirmKey == "war" && Time.unscaledTime - confirmTime < 4f
            ? "<b>CLICK AGAIN TO CONFIRM</b>\nYou will choose your side next"
            : "<b>START CIVIL WAR</b>\n" + (canWar ? "<color=#9fe8a8>you get ~" + Mathf.RoundToInt(m.PreviewTerritory(pid, selected) * 100f) + "% of the land</color> - " + PoliticalBalance.PlayerCivilWarPP.ToString("F0") + " PP" : "<color=#ff8a8a>" + r + "</color>");
        warButton.interactable = canWar;
        warButton.GetComponent<Image>().color = canWar ? (confirmKey == "war" ? BtnDanger : BtnOn) : BtnOff;
        warLabel.color = canWar ? Color.white : Dim;

        bool canLaw = m.CanMartialLaw(out r);
        lawLabel.text = "<b>MARTIAL LAW</b>\n" + (canLaw ? "<color=#9fe8a8>+stability, blocks rebel propaganda</color> - " + PoliticalBalance.MartialLawPP.ToString("F0") + " PP" : "<color=#ff8a8a>" + r + "</color>");
        lawButton.interactable = canLaw;
        lawButton.GetComponent<Image>().color = canLaw ? BtnOn : BtnOff;
        lawLabel.color = canLaw ? Color.white : Dim;

        bool canConc = m.CanConcessions(out r);
        concLabel.text = "<b>CONCESSIONS</b>\n" + (canConc ? "<color=#9fe8a8>stability +" + Mathf.RoundToInt(PoliticalBalance.ConcessionStability * 100f) + "%</color> - $" + PoliticalBalance.ConcessionMoney.ToString("N0") + " - " + PoliticalBalance.ConcessionPP.ToString("F0") + " PP" : "<color=#ff8a8a>" + r + "</color>");
        concButton.interactable = canConc;
        concButton.GetComponent<Image>().color = canConc ? BtnOn : BtnOff;
        concLabel.color = canConc ? Color.white : Dim;

        if (confirmKey != "" && Time.unscaledTime - confirmTime >= 4f) confirmKey = "";

        // ---- foreign operations
        IntelligenceManager im = IntelligenceManager.Instance;
        bool hasAgency = im != null && im.PlayerHasAgency;
        RebuildTargets(pid);
        int target = hasAgency ? im.SelectedTarget : -1;

        if (!hasAgency) targetText.text = "<color=#ff8a8a>" + GameState.SelectedPlayerCountryName + " has no intelligence agency - foreign operations are locked.</color>";
        else if (target < 0) targetText.text = "TARGET: <color=#ffb347>none</color>   <size=11><color=#8899aa>use the arrows (or pick on the map in the Intelligence window)</color></size>";
        else
        {
            IntelState st = im.State;
            targetText.text = "TARGET: <b>" + im.GetCountryName(target) + "</b>   <size=11><color=#8899aa>spy network " + st.Network(target).ToString("F0") + "/100   -   ideology used: <color=#" + si.hex + ">" + si.name + "</color></color></size>";
        }
        prevBtn.interactable = nextBtn.interactable = hasAgency;

        for (int i = 0; i < 3; i++)
        {
            IntelOpDef def = IntelRegistry.PoliticalOps[i];
            string why = "No agency";
            bool can = hasAgency && im.CanStartOp(def, target, out why);
            string l2 = can ? "<color=#9fe8a8>$" + def.cost.ToString("N0") + "</color> - " + def.days.ToString("F0") + " d - " + Mathf.RoundToInt(im.SuccessChance(def, target) * 100f) + "%" : "<color=#ff8a8a>" + why + "</color>";
            opLabels[i].text = "<b>" + def.name + "</b>\n" + l2;
            opButtons[i].interactable = can;
            opButtons[i].GetComponent<Image>().color = can ? BtnOn : BtnOff;
            opLabels[i].color = can ? Color.white : Dim;
        }

        // ---- log
        string log = "";
        if (Time.unscaledTime - lastMsgTime < 4f) log += (lastMsgErr ? "<color=#ff8a8a>" : "<color=#7CFC8A>") + lastMsg + "</color>\n";
        List<string> pl = m.PlayerLog;
        int start = Mathf.Max(0, pl.Count - 4);
        for (int i = pl.Count - 1; i >= start; i--) log += pl[i] + "\n";
        logText.text = log;
    }

    private CwIdeology FirstOpposition(PoliticalState s)
    {
        int best = -1;
        for (int i = 0; i < s.support.Length; i++)
        {
            if (i == (int)s.government) continue;
            if (best < 0 || s.support[i] > s.support[best]) best = i;
        }
        return (CwIdeology)best;
    }

    private void RebuildTargets(int pid)
    {
        int cnt = (AIManager.Instance != null && AIManager.Instance.aiCountries != null) ? AIManager.Instance.aiCountries.Count : 0;
        if (cnt == targetCountCache) return;
        targetCountCache = cnt;
        targetIds.Clear();
        if (AIManager.Instance == null || AIManager.Instance.aiCountries == null) return;
        List<AICountry> list = new List<AICountry>();
        foreach (AICountry c in AIManager.Instance.aiCountries)
            if (c != null && c.countryId >= 0 && c.countryId < 8000 && !string.IsNullOrEmpty(c.profileName)) list.Add(c);
        list.Sort((a, b) => string.Compare(a.profileName, b.profileName, System.StringComparison.Ordinal));
        foreach (AICountry c in list) targetIds.Add(c.countryId);
    }

    // ===================================================================
    //  Clicks
    // ===================================================================

    private void Say(string msg, bool ok) { lastMsg = msg; lastMsgErr = !ok; lastMsgTime = Time.unscaledTime; RefreshWindow(); }

    private void OnRow(int i) { selected = (CwIdeology)i; confirmKey = ""; RefreshWindow(); }

    private void OnPropaganda(int i)
    {
        string msg; bool ok = Mgr.StartPropaganda(selected, i, out msg); Say(msg, ok);
    }

    private bool Confirm(string key)
    {
        if (confirmKey == key && Time.unscaledTime - confirmTime < 4f) { confirmKey = ""; return true; }
        confirmKey = key; confirmTime = Time.unscaledTime; RefreshWindow(); return false;
    }

    private void OnCoup()
    {
        if (!Confirm("coup")) return;
        string msg; bool ok = Mgr.PlayerCoup(selected, out msg); Say(msg, ok);
    }

    private void OnWar()
    {
        if (!Confirm("war")) return;
        string msg; bool ok = Mgr.PlayerCivilWar(selected, out msg);
        if (ok) window.SetActive(false);        // the side-picker modal takes over
        else Say(msg, false);
    }

    private void OnLaw() { string msg; bool ok = Mgr.MartialLaw(out msg); Say(msg, ok); }
    private void OnConc() { string msg; bool ok = Mgr.Concessions(out msg); Say(msg, ok); }

    private void OnTargetStep(int dir)
    {
        IntelligenceManager im = IntelligenceManager.Instance;
        if (im == null || targetIds.Count == 0) return;
        int idx = targetIds.IndexOf(im.SelectedTarget);
        idx = idx < 0 ? (dir > 0 ? 0 : targetIds.Count - 1) : (idx + dir + targetIds.Count) % targetIds.Count;
        if (targetIds[idx] == GameState.SelectedPlayerCountryId) idx = (idx + dir + targetIds.Count) % targetIds.Count;
        im.SelectedTarget = targetIds[idx];
        RefreshWindow();
    }

    private void OnForeignOp(int i)
    {
        IntelligenceManager im = IntelligenceManager.Instance;
        if (im == null) return;
        PoliticalStabilityManager.IntelIdeology = selected;
        string msg; bool ok = im.StartOp(IntelRegistry.PoliticalOps[i], im.SelectedTarget, out msg);
        Say(msg, ok);
    }

    // ===================================================================
    //  UI construction
    // ===================================================================

    private void BuildUI()
    {
        canvasObj = HudUIKit.MakeCanvas("Politics_Canvas", 96);
        Transform root = canvasObj.transform;

        HudUIKit.MakeHudButton(root, "Politics_HUD_Button", HudLayout.SlotPolitics, ToggleWindow, out hudImg, out hudLabel);

        float W = 1000f, H = 690f;
        GameObject w = new GameObject("PoliticsWindow", typeof(RectTransform));
        w.transform.SetParent(root, false);
        RectTransform wrt = w.GetComponent<RectTransform>();
        wrt.anchorMin = wrt.anchorMax = wrt.pivot = new Vector2(0.5f, 0.5f);
        wrt.sizeDelta = new Vector2(W, H);
        wrt.anchoredPosition = Vector2.zero;
        w.AddComponent<Image>().color = PanelBg;
        window = w;
        Transform t = w.transform;

        HudUIKit.MakeImage("TitleBar", t, 0, 0, W, 48, new Color(0.14f, 0.20f, 0.30f, 1f));
        HudUIKit.MakeText(t, "Title", 20, 0, 800, 48, 20, TextAnchor.MiddleLeft, Gold, FontStyle.Bold).text = "POLITICS & STABILITY";
        Text closeLbl;
        HudUIKit.MakeButton(t, "Close", "X", W - 56, 8, 44, 32, ToggleWindow, out closeLbl);

        // ---- left column
        float lx = 12f, lw = 300f;
        HudUIKit.MakeImage("StateCard", t, lx, 58, lw, 200, CardBg);
        stateText = HudUIKit.MakeText(t, "StateText", lx + 10, 62, lw - 20, 80, 12, TextAnchor.UpperLeft, Color.white, FontStyle.Normal);
        stabLabel = HudUIKit.MakeText(t, "StabLbl", lx + 10, 146, lw - 20, 16, 12, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);
        HudUIKit.MakeImage("StabBg", t, lx + 10, 164, BarW, 10, new Color(0.05f, 0.06f, 0.08f, 1f));
        stabFillImg = HudUIKit.MakeImage("StabFill", t, lx + 10, 164, BarW, 10, new Color(0.35f, 0.8f, 0.45f, 1f));
        stabFill = stabFillImg.rectTransform;
        statusText = HudUIKit.MakeText(t, "Status", lx + 10, 180, lw - 20, 76, 11, TextAnchor.UpperLeft, Color.white, FontStyle.Normal);

        HudUIKit.MakeText(t, "SupLbl", lx, 266, lw, 16, 11, TextAnchor.MiddleLeft, new Color(0.6f, 0.7f, 0.8f, 1f), FontStyle.Bold).text = "POPULAR SUPPORT  (click = work for this ideology)";
        for (int i = 0; i < PoliticalRegistry.Count; i++)
        {
            int idx = i;
            rowButtons[i] = HudUIKit.MakeButton(t, "Row" + i, "", lx, 286 + i * 58, lw, 52, () => OnRow(idx), out rowLabels[i]);
            rowLabels[i].rectTransform.anchoredPosition = new Vector2(8f, -4f);
            rowLabels[i].rectTransform.sizeDelta = new Vector2(lw - 16f, 28f);
            rowLabels[i].alignment = TextAnchor.MiddleLeft;
            rowLabels[i].fontSize = 13;
            HudUIKit.MakeImage("RowBg" + i, rowButtons[i].transform, 8, 36, BarW - 8f, 6, new Color(0.05f, 0.06f, 0.08f, 1f));
            Image f = HudUIKit.MakeImage("RowFill" + i, rowButtons[i].transform, 8, 36, 1f, 6, PoliticalRegistry.Ideologies[i].color);
            rowFills[i] = f.rectTransform;
        }

        // ---- right column
        float rx = 328f, rw = 660f;
        HudUIKit.MakeImage("SelCard", t, rx, 58, rw, 66, CardBg);
        selText = HudUIKit.MakeText(t, "SelText", rx + 10, 60, rw - 20, 62, 13, TextAnchor.UpperLeft, Color.white, FontStyle.Normal);

        HudUIKit.MakeText(t, "PropLbl", rx, 132, 400, 16, 11, TextAnchor.MiddleLeft, new Color(0.6f, 0.7f, 0.8f, 1f), FontStyle.Bold).text = "PROPAGANDA  (raises support of the selected ideology -> more territory in a civil war)";
        for (int i = 0; i < 3; i++)
        {
            int idx = i;
            propButtons[i] = HudUIKit.MakeButton(t, "Prop" + i, "", rx + i * 224, 152, 212, 52, () => OnPropaganda(idx), out propLabels[i]);
            propLabels[i].fontSize = 11;
        }
        for (int i = 0; i < campaignTexts.Length; i++)
        {
            HudUIKit.MakeImage("CampBg" + i, t, rx, 210 + i * 24, rw, 22, CardBg);
            campaignTexts[i] = HudUIKit.MakeText(t, "Camp" + i, rx + 8, 210 + i * 24, rw - 16, 22, 11, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);
        }

        HudUIKit.MakeText(t, "ActLbl", rx, 266, 400, 16, 11, TextAnchor.MiddleLeft, new Color(0.6f, 0.7f, 0.8f, 1f), FontStyle.Bold).text = "POLITICAL ACTIONS";
        coupButton = HudUIKit.MakeButton(t, "Coup", "", rx, 286, 326, 56, OnCoup, out coupLabel);
        warButton  = HudUIKit.MakeButton(t, "War", "", rx + 334, 286, 326, 56, OnWar, out warLabel);
        lawButton  = HudUIKit.MakeButton(t, "Law", "", rx, 348, 326, 56, OnLaw, out lawLabel);
        concButton = HudUIKit.MakeButton(t, "Conc", "", rx + 334, 348, 326, 56, OnConc, out concLabel);
        coupLabel.fontSize = warLabel.fontSize = lawLabel.fontSize = concLabel.fontSize = 11;

        HudUIKit.MakeText(t, "ForLbl", rx, 416, 600, 16, 11, TextAnchor.MiddleLeft, new Color(0.82f, 0.62f, 1f, 1f), FontStyle.Bold).text = "FOREIGN OPERATIONS  (your intelligence agency, uses the selected ideology)";
        HudUIKit.MakeImage("TargetCard", t, rx, 436, rw, 40, CardBg);
        Text pl, nl;
        prevBtn = HudUIKit.MakeButton(t, "Prev", "<", rx + 4, 440, 36, 32, () => OnTargetStep(-1), out pl);
        nextBtn = HudUIKit.MakeButton(t, "Next", ">", rx + rw - 40, 440, 36, 32, () => OnTargetStep(1), out nl);
        targetText = HudUIKit.MakeText(t, "TargetText", rx + 48, 436, rw - 96, 40, 13, TextAnchor.MiddleLeft, Color.white, FontStyle.Normal);

        for (int i = 0; i < 3; i++)
        {
            int idx = i;
            opButtons[i] = HudUIKit.MakeButton(t, "FOp" + i, "", rx + i * 224, 484, 212, 56, () => OnForeignOp(idx), out opLabels[i]);
            opLabels[i].fontSize = 11;
        }
        HudUIKit.MakeText(t, "ForHelp", rx, 546, rw, 48, 10, TextAnchor.UpperLeft, new Color(0.55f, 0.62f, 0.7f, 1f), FontStyle.Normal).text =
            "Agents need a spy network inside the target (Intelligence window, I). Stirring unrest lowers the target's stability; once it collapses the country falls into civil war by itself. " +
            "Read the SIGNALS INTERCEPT report to see a country's stability and main opposition.";

        // ---- log
        HudUIKit.MakeImage("LogBg", t, 12, 606, W - 24, 76, CardBg);
        logText = HudUIKit.MakeText(t, "Log", 20, 609, W - 40, 70, 11, TextAnchor.UpperLeft, new Color(0.85f, 0.88f, 0.92f, 1f), FontStyle.Normal);
    }
}
