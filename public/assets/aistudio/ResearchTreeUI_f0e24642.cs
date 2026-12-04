using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// HOI4-style research tree window. Rows = branches (Infantry / Armor / Motorized / Air /
/// Artillery / Industry), columns = tiers. Click an available tech to research it; click an
/// active one to cancel. Needs UiTheme.cs + ResearchManager.cs.
/// </summary>
public class ResearchTreeUI : MonoBehaviour
{
    [Header("Toggle button position")]
    public Vector2 toggleButtonAnchoredPos = new Vector2(16, 16);
    public Vector2 toggleButtonSize = new Vector2(210, 48);
    [Tooltip("Slot in the bottom-left button dock (0 = leftmost). Pick a free one.")]
    public int dockSlot = 3;

    private Vector2 DockPos { get { return new Vector2(toggleButtonAnchoredPos.x, toggleButtonAnchoredPos.y + dockSlot * (toggleButtonSize.y + 8f)); } } // buttons stack vertically

    private const float NodeW = 215f, NodeH = 64f, GapX = 30f, GapY = 14f, LeftPad = 110f, TopPad = 78f;

    private GameObject canvasRoot, panel;
    private bool isOpen;
    private Text statusText;
    private float nextRefresh;

    private class NodeView { public TechDef tech; public Image bg; public Text title, sub; public Image bar; public Image icon; public Text iconFallback; }
    private readonly List<NodeView> nodes = new List<NodeView>();

    void Start()
    {
        HudUIKit.EnsureEventSystem();
        canvasRoot = UiTheme.MakeCanvas("ResearchTreeCanvas", 210);
        Text t, d;
        Button b = UiTheme.MakeButton(canvasRoot.transform, "RESEARCH TREE", "", UiTheme.BtnGold, Toggle, out t, out d);
        RectTransform rt = (RectTransform)b.transform;
        rt.anchorMin = rt.anchorMax = rt.pivot = Vector2.zero;
        rt.sizeDelta = toggleButtonSize;
        rt.anchoredPosition = DockPos;
        t.alignment = TextAnchor.MiddleCenter;
        t.rectTransform.offsetMin = new Vector2(8, 0);
    }

    void Update()
    {
        if (!isOpen || Time.unscaledTime < nextRefresh) return;
        nextRefresh = Time.unscaledTime + 0.4f;
        Refresh();
    }

    private void Toggle()
    {
        isOpen = !isOpen;
        if (isOpen) { Build(); UiLayer.Raise(canvasRoot); }
        else { if (panel != null) Destroy(panel); UiLayer.Lower(canvasRoot, 210); }
    }

    private void Build()
    {
        ResearchManager rm = ResearchManager.Instance;
        if (rm == null) { Debug.LogWarning("ResearchTreeUI: add a ResearchManager to the scene."); isOpen = false; return; }
        if (panel != null) Destroy(panel);
        nodes.Clear();

        float w = LeftPad + 4 * NodeW + 3 * GapX + 24f;
        float h = TopPad + 6 * NodeH + 5 * GapY + 24f;

        RectTransform pr = UiTheme.Panel(canvasRoot.transform, "ResearchPanel", UiTheme.PanelBg, true);
        panel = pr.gameObject;
        pr.anchorMin = pr.anchorMax = pr.pivot = new Vector2(0.5f, 0.5f);
        pr.sizeDelta = new Vector2(w, h);
        pr.anchoredPosition = Vector2.zero;

        Text title = UiTheme.Label(pr, "RESEARCH", 20, FontStyle.Bold, UiTheme.Accent, TextAnchor.MiddleLeft);
        PlaceTopLeft(title.rectTransform, 16, -10, 300, 30);
        statusText = UiTheme.Label(pr, "", 13, FontStyle.Normal, UiTheme.TextDim, TextAnchor.MiddleLeft);
        PlaceTopLeft(statusText.rectTransform, 16, -36, w - 160, 38);

        Text ct, cd;
        Button close = UiTheme.MakeButton(pr, "Close", "", UiTheme.BtnRed, Toggle, out ct, out cd);
        RectTransform crt = (RectTransform)close.transform;
        crt.anchorMin = crt.anchorMax = crt.pivot = new Vector2(1, 1);
        crt.sizeDelta = new Vector2(100, 36);
        crt.anchoredPosition = new Vector2(-12, -12);
        ct.alignment = TextAnchor.MiddleCenter;

        string[] branchNames = System.Enum.GetNames(typeof(TechBranch));
        for (int r = 0; r < branchNames.Length; r++)
        {
            float y = -TopPad - r * (NodeH + GapY);
            Text rowLbl = UiTheme.Label(pr, branchNames[r].ToUpper(), 12, FontStyle.Bold, UiTheme.TextDim, TextAnchor.MiddleLeft);
            PlaceTopLeft(rowLbl.rectTransform, 14, y, LeftPad - 20, NodeH);
        }

        foreach (TechDef tech in rm.techs)
        {
            int row = (int)tech.branch;
            float x = LeftPad + tech.tier * (NodeW + GapX);
            float y = -TopPad - row * (NodeH + GapY);

            if (tech.tier > 0) // connector to previous tier
            {
                RectTransform line = UiTheme.Panel(pr, "Link", UiTheme.TextDim, false);
                PlaceTopLeft(line, x - GapX, y - NodeH / 2f + 2f, GapX, 4);
            }

            RectTransform nrt = UiTheme.Panel(pr, "Tech_" + tech.id, UiTheme.CardBg, true);
            PlaceTopLeft(nrt, x, y, NodeW, NodeH);
            NodeView v = new NodeView { tech = tech, bg = nrt.GetComponent<Image>() };

            Button btn = nrt.gameObject.AddComponent<Button>();
            btn.targetGraphic = v.bg;
            TechDef captured = tech;
            btn.onClick.AddListener(() => OnNodeClicked(captured));

            // picture (left) : Resources/TechIcons/<id>, else Wikipedia thumbnail, else year placeholder
            RectTransform iconFrame = UiTheme.Panel(nrt, "Icon", new Color(0.05f, 0.06f, 0.08f, 1f), true);
            PlaceTopLeft(iconFrame, 6, -6, 52, 52);
            v.icon = iconFrame.GetComponent<Image>();
            v.icon.preserveAspect = true; v.icon.raycastTarget = false;
            v.iconFallback = UiTheme.Label(iconFrame, tech.year.ToString(), 12, FontStyle.Bold, UiTheme.TextDim);
            v.iconFallback.raycastTarget = false;
            LoadIcon(v);

            v.title = UiTheme.Label(nrt, tech.name, 13, FontStyle.Bold, UiTheme.TextMain, TextAnchor.UpperLeft);
            PlaceTopLeft(v.title.rectTransform, 64, -4, NodeW - 70, 20);
            v.sub = UiTheme.Label(nrt, tech.year + " - " + tech.description, 10, FontStyle.Normal, UiTheme.TextDim, TextAnchor.UpperLeft);
            PlaceTopLeft(v.sub.rectTransform, 64, -24, NodeW - 70, 36);
            v.title.raycastTarget = false; v.sub.raycastTarget = false;

            RectTransform bar = UiTheme.Panel(nrt, "Bar", UiTheme.Accent, false);
            bar.anchorMin = new Vector2(0, 0); bar.anchorMax = new Vector2(0, 0); bar.pivot = new Vector2(0, 0);
            bar.anchoredPosition = Vector2.zero; bar.sizeDelta = new Vector2(0, 5);
            v.bar = bar.GetComponent<Image>(); v.bar.raycastTarget = false;
            nodes.Add(v);
        }
        Refresh();
    }

    private void LoadIcon(NodeView v)
    {
        Sprite local = Resources.Load<Sprite>("TechIcons/" + v.tech.id);
        if (local != null) { ApplyIcon(v, local); return; }
        if (string.IsNullOrEmpty(v.tech.imageTitle)) return;
        PortraitFetcher.Instance.RequestWiki(v.tech.imageTitle, 120, spr => ApplyIcon(v, spr));
    }

    private static void ApplyIcon(NodeView v, Sprite spr)
    {
        if (spr == null || v.icon == null) return;   // panel may have been closed meanwhile
        v.icon.sprite = spr; v.icon.color = Color.white;
        if (v.iconFallback != null) v.iconFallback.gameObject.SetActive(false);
    }

    private static void PlaceTopLeft(RectTransform rt, float x, float y, float w, float h)
    {
        rt.anchorMin = rt.anchorMax = rt.pivot = new Vector2(0, 1);
        rt.anchoredPosition = new Vector2(x, y);
        rt.sizeDelta = new Vector2(w, h);
    }

    private void OnNodeClicked(TechDef t)
    {
        ResearchManager rm = ResearchManager.Instance;
        int c = GameState.SelectedPlayerCountryId;
        if (rm.IsActive(c, t.id)) rm.Cancel(c, t.id);
        else rm.StartResearch(c, t.id);
        Refresh();
    }

    private static string FormatTime(float seconds)
    {
        int s = Mathf.CeilToInt(seconds);
        return (s / 60) + ":" + (s % 60).ToString("00");
    }

    private static string BonusSummary(ResearchManager rm, int c)
    {
        System.Text.StringBuilder sb = new System.Text.StringBuilder();
        DivisionType[] types = { DivisionType.Infantry, DivisionType.Tank, DivisionType.Motorized, DivisionType.Heli, DivisionType.Artillery };
        foreach (DivisionType d in types)
        {
            float cm = rm.GetCombatMultiplier(c, d), co = rm.GetCostMultiplier(c, d);
            if (cm > 1.001f || co < 0.999f)
                sb.Append(d).Append(" ").Append(cm > 1.001f ? "+" + Mathf.RoundToInt((cm - 1f) * 100f) + "% dmg " : "")
                  .Append(co < 0.999f ? "-" + Mathf.RoundToInt((1f - co) * 100f) + "% cost" : "").Append("  |  ");
        }
        float prod = rm.GetProductionMultiplier(c);
        if (prod > 1.001f) sb.Append("Production +" + Mathf.RoundToInt((prod - 1f) * 100f) + "%");
        return sb.Length == 0 ? "none yet" : sb.ToString();
    }

    private void Refresh()
    {
        ResearchManager rm = ResearchManager.Instance;
        if (rm == null) return;
        int c = GameState.SelectedPlayerCountryId;

        Color done = new Color(0.20f, 0.45f, 0.25f, 1f), active = new Color(0.18f, 0.32f, 0.55f, 1f),
              avail = new Color(0.45f, 0.38f, 0.14f, 1f), locked = new Color(0.14f, 0.15f, 0.18f, 1f);

        foreach (NodeView v in nodes)
        {
            TechDef t = v.tech;
            float pr = 0f; string tag;
            Color col;
            if (rm.IsDone(c, t.id)) { col = done; tag = "  [DONE]"; pr = 1f; }
            else if (rm.IsActive(c, t.id)) { col = active; pr = rm.Progress01(c, t.id); tag = "  " + Mathf.RoundToInt(pr * 100f) + "%"; }
            else if (rm.IsAvailable(c, t)) { col = avail; tag = "  (" + FormatTime(rm.SecondsTotal(c, t)) + ")"; }
            else { col = locked; tag = "  (locked)"; }

            v.bg.color = col;
            v.title.text = t.name + tag;
            v.sub.text = rm.IsActive(c, t.id) ? FormatTime(rm.SecondsLeft(c, t.id)) + " remaining" : t.year + " - " + t.description;
            RectTransform br = v.bar.rectTransform;
            br.sizeDelta = new Vector2(NodeW * pr, 5);
        }

        if (statusText != null)
            statusText.text = "Slots: " + rm.ActiveCount(c) + "/" + rm.Slots(c) +
                              "   (more Research Labs = more slots, Experimental/Research Facilities + scientist = faster)\n" +
                              "Active bonuses: " + BonusSummary(rm, c);
    }
}