using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// Compact HOI4-style army group bar (bottom of the screen, shifted right of the Army Command dock).
///
///  [Orders panel - only when a group is selected and the panel is open]
///     [portrait] [general / group / order / target]   [General | + Selected | Disband | Cancel ]
///                                                     [Invade  | Naval      | Land    | Border ]
///                                                     [Garrison| Attack     | Off.Line| Conc.Ln]
///  [Orders/Hide]  [+ New Group]  [group card] [group card] ...      (strip scrolls sideways)
///
/// Portrait: Resources/Portraits/<general name> first, then Resources/<portraitResourcesFolder>/<general name>,
/// then the generated GeneralProfile.portrait as a last resort.
/// Needs UiTheme.cs and HudUIKit.cs and an ArmyGroupManager in the scene.
/// </summary>
public class ArmyGroupBarUI : MonoBehaviour
{
    public ArmyGroupManager manager;
    public float barWidth = 640f;
    public float bottomMargin = 6f;
    [Tooltip("Pushes the bar to the right so it never covers the Army Command dock / its panel.")]
    public float xOffset = 120f;
    public int canvasOrder = 190;
    [Tooltip("Fallback: Resources/<folder>/<general name>.png (set the texture type to Sprite).")]
    public string portraitResourcesFolder = "Generals";
    public bool ordersPanelOpen = true;

    private GameObject canvasRoot;
    private RectTransform bar;
    private bool dirty = true;
    private int lastTarget = -2;
    private static Font _font;
    private readonly Dictionary<string, Sprite> portraitCache = new Dictionary<string, Sprite>();

    private static Font UiFont
    {
        get
        {
            if (_font != null) return _font;
            try { _font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf"); } catch { }
            if (_font == null)
            {
                try { _font = Resources.GetBuiltinResource<Font>("Arial.ttf"); } catch { }
            }
            return _font;
        }
    }

    void Start()
    {
        if (manager == null) manager = ArmyGroupManager.Instance != null ? ArmyGroupManager.Instance : FindObjectOfType<ArmyGroupManager>();
        if (manager == null)
        {
            Debug.LogWarning("[ArmyGroupBarUI] No ArmyGroupManager in the scene.");
            enabled = false;
            return;
        }
        HudUIKit.EnsureEventSystem();
        canvasRoot = UiTheme.MakeCanvas("ArmyGroupCanvas", canvasOrder);
        manager.Changed += MarkDirty;
    }

    void OnDestroy()
    {
        if (manager != null) manager.Changed -= MarkDirty;
    }

    private void MarkDirty() { dirty = true; }

    void Update()
    {
        if (manager == null || canvasRoot == null) return;

        int target = manager.army != null ? manager.army.selectedTargetCountryId : -1;
        if (target != lastTarget) { lastTarget = target; dirty = true; }

        if (dirty)
        {
            dirty = false;
            Rebuild();
        }
    }

    // ------------------------------------------------------------------ build

    private void Rebuild()
    {
        if (bar != null) Destroy(bar.gameObject);

        GameObject go = new GameObject("GroupBar", typeof(RectTransform), typeof(Image), typeof(VerticalLayoutGroup), typeof(ContentSizeFitter));
        go.transform.SetParent(canvasRoot.transform, false);
        bar = (RectTransform)go.transform;
        bar.anchorMin = bar.anchorMax = new Vector2(0.5f, 0f);
        bar.pivot = new Vector2(0.5f, 0f);
        bar.anchoredPosition = new Vector2(xOffset, bottomMargin);
        bar.sizeDelta = new Vector2(barWidth, 0f);

        go.GetComponent<Image>().color = new Color(0.06f, 0.08f, 0.1f, 0.94f);
        Outline ol = go.AddComponent<Outline>();
        ol.effectColor = UiTheme.Border;
        ol.effectDistance = new Vector2(1.5f, -1.5f);

        VerticalLayoutGroup v = go.GetComponent<VerticalLayoutGroup>();
        v.padding = new RectOffset(6, 6, 6, 6);
        v.spacing = 4f;
        v.childControlWidth = true;
        v.childControlHeight = true;
        v.childForceExpandWidth = true;
        v.childForceExpandHeight = false;

        ContentSizeFitter f = go.GetComponent<ContentSizeFitter>();
        f.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
        f.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;

        if (manager.IsPicking)
        {
            Text hint = MakeText(bar, manager.PickHint, 12, FontStyle.Bold, new Color(1f, 0.75f, 0.25f), 20f);
            hint.alignment = TextAnchor.MiddleCenter;
        }

        if (manager.selected != null && ordersPanelOpen) BuildOrdersRow(manager.selected);
        BuildGroupRow();
    }

    private void BuildOrdersRow(ArmyGroup g)
    {
        GameObject row = Row(bar, 96f);

        // ---- portrait in a gold frame
        GameObject frame = new GameObject("PortraitFrame", typeof(RectTransform), typeof(Image));
        frame.transform.SetParent(row.transform, false);
        Fixed(frame, 66f, 84f);
        frame.GetComponent<Image>().color = UiTheme.CardBg;
        Outline fo = frame.AddComponent<Outline>();
        fo.effectColor = UiTheme.Border;
        fo.effectDistance = new Vector2(1.5f, -1.5f);

        GameObject inner = new GameObject("Portrait", typeof(RectTransform), typeof(Image));
        inner.transform.SetParent(frame.transform, false);
        RectTransform irt = (RectTransform)inner.transform;
        irt.anchorMin = Vector2.zero;
        irt.anchorMax = Vector2.one;
        irt.offsetMin = new Vector2(2f, 2f);
        irt.offsetMax = new Vector2(-2f, -2f);
        Image pimg = inner.GetComponent<Image>();
        Sprite sp = ResolvePortrait(g.general);
        if (sp != null)
        {
            pimg.sprite = sp;
            pimg.color = Color.white;
            pimg.preserveAspect = true;
        }
        else
        {
            pimg.color = new Color(0.14f, 0.17f, 0.22f, 1f);
            Text q = MakeText(inner.transform, "?", 26, FontStyle.Bold, UiTheme.TextDim, 30f);
            q.alignment = TextAnchor.MiddleCenter;
            RectTransform qr = q.rectTransform;
            qr.anchorMin = Vector2.zero; qr.anchorMax = Vector2.one;
            qr.offsetMin = Vector2.zero; qr.offsetMax = Vector2.zero;
            q.GetComponent<LayoutElement>().ignoreLayout = true;
        }

        // ---- info column
        GameObject info = new GameObject("Info", typeof(RectTransform), typeof(VerticalLayoutGroup));
        info.transform.SetParent(row.transform, false);
        Fixed(info, 176f, 92f);
        VerticalLayoutGroup iv = info.GetComponent<VerticalLayoutGroup>();
        iv.spacing = 0f;
        iv.childControlWidth = true;
        iv.childControlHeight = true;
        iv.childForceExpandWidth = true;
        iv.childForceExpandHeight = false;

        int clicked = manager.army != null ? manager.army.selectedTargetCountryId : -1;
        string clickedName = clicked >= 0 ? manager.CountryName(clicked) : "(click a country)";
        string genName = g.general != null ? g.general.name : "No general";
        string genSub = g.general != null ? (g.general.trait + "  " + g.general.skillLevel + "★") : "press General";

        MakeText(info.transform, genName, 13, FontStyle.Bold, UiTheme.Accent, 18f);
        MakeText(info.transform, genSub, 11, FontStyle.Normal, UiTheme.TextDim, 15f);
        MakeText(info.transform, g.name + "  -  " + CountAlive(g) + " div", 11, FontStyle.Normal, UiTheme.TextMain, 15f);
        Text order = MakeText(info.transform, manager.TaskLabel(g), 11, FontStyle.Normal, new Color(0.7f, 1f, 0.7f), 30f);
        order.horizontalOverflow = HorizontalWrapMode.Wrap;
        MakeText(info.transform, "Target: " + clickedName, 11, FontStyle.Normal, new Color(1f, 0.72f, 0.6f), 15f);

        // ---- buttons (4 x 3)
        GameObject grid = new GameObject("Buttons", typeof(RectTransform), typeof(GridLayoutGroup));
        grid.transform.SetParent(row.transform, false);
        Fixed(grid, 364f, 92f);
        GridLayoutGroup glg = grid.GetComponent<GridLayoutGroup>();
        glg.cellSize = new Vector2(88f, 28f);
        glg.spacing = new Vector2(4f, 4f);
        glg.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
        glg.constraintCount = 4;

        AddButton(grid.transform, "General", UiTheme.BtnGold, () => manager.PickGeneral(g));
        AddButton(grid.transform, "+ Selected", UiTheme.BtnNeutral, () => manager.AddSelectedTo(g));
        AddButton(grid.transform, "Disband", UiTheme.BtnNeutral, () => manager.Disband(g));
        AddButton(grid.transform, "Cancel", UiTheme.BtnNeutral, () => manager.CancelOrder(g));

        AddButton(grid.transform, "Invade", UiTheme.BtnRed, () => manager.Order(g, GroupTask.Invade));
        AddButton(grid.transform, "Naval", UiTheme.BtnRed, () => manager.Order(g, GroupTask.NavalInvade));
        AddButton(grid.transform, "Land", UiTheme.BtnRed, () => manager.Order(g, GroupTask.LandInvade));
        AddButton(grid.transform, "Border", UiTheme.BtnBlue, () => manager.Order(g, GroupTask.BorderPatrol));

        AddButton(grid.transform, "Garrison", UiTheme.BtnBlue, () => manager.Order(g, GroupTask.Garrison));
        AddButton(grid.transform, "Attack", UiTheme.BtnGreen, () => manager.Order(g, GroupTask.Attack));
        AddButton(grid.transform, "Off. Line", UiTheme.BtnGreen, () => manager.Order(g, GroupTask.OffensiveLine));
        AddButton(grid.transform, "Conc. Line", UiTheme.BtnGreen, () => manager.Order(g, GroupTask.ConcentratedLine));
    }

    private void BuildGroupRow()
    {
        GameObject row = Row(bar, 44f);

        Button toggle = UiTheme.MakeButton(row.transform, ordersPanelOpen ? "Hide" : "Orders", "", UiTheme.BtnNeutral,
            () => { ordersPanelOpen = !ordersPanelOpen; MarkDirty(); }, out Text tt, out Text td);
        CenterLabel(tt, td, 13);
        Fixed(toggle.gameObject, 62f, 40f);

        Button newBtn = UiTheme.MakeButton(row.transform, "+ New", "from selection", UiTheme.BtnGreen,
            () => manager.CreateFromSelection(), out Text nt, out Text nd);
        nt.fontSize = 13;
        if (nd != null) nd.fontSize = 10;
        Fixed(newBtn.gameObject, 92f, 40f);

        // horizontally scrolling strip of group cards
        GameObject scroll = new GameObject("GroupScroll", typeof(RectTransform), typeof(Image), typeof(RectMask2D), typeof(ScrollRect), typeof(LayoutElement));
        scroll.transform.SetParent(row.transform, false);
        scroll.GetComponent<Image>().color = new Color(0f, 0f, 0f, 0.25f);
        LayoutElement sle = scroll.GetComponent<LayoutElement>();
        sle.flexibleWidth = 1f;
        sle.preferredHeight = 40f;
        sle.minHeight = 40f;

        GameObject content = new GameObject("Content", typeof(RectTransform), typeof(HorizontalLayoutGroup), typeof(ContentSizeFitter));
        content.transform.SetParent(scroll.transform, false);
        RectTransform crt = (RectTransform)content.transform;
        crt.anchorMin = new Vector2(0f, 0f);
        crt.anchorMax = new Vector2(0f, 1f);
        crt.pivot = new Vector2(0f, 0.5f);
        crt.offsetMin = Vector2.zero;
        crt.offsetMax = Vector2.zero;

        HorizontalLayoutGroup chl = content.GetComponent<HorizontalLayoutGroup>();
        chl.spacing = 4f;
        chl.padding = new RectOffset(2, 2, 0, 0);
        chl.childControlWidth = true;
        chl.childControlHeight = true;
        chl.childForceExpandWidth = false;
        chl.childForceExpandHeight = true;
        ContentSizeFitter csf = content.GetComponent<ContentSizeFitter>();
        csf.horizontalFit = ContentSizeFitter.FitMode.PreferredSize;
        csf.verticalFit = ContentSizeFitter.FitMode.Unconstrained;

        ScrollRect sr = scroll.GetComponent<ScrollRect>();
        sr.content = crt;
        sr.horizontal = true;
        sr.vertical = false;
        sr.movementType = ScrollRect.MovementType.Clamped;

        if (manager.groups.Count == 0)
        {
            Text hint = MakeText(content.transform, "Select divisions, then press + New   (Ctrl+1..9)", 11, FontStyle.Italic, UiTheme.TextDim, 36f);
            hint.alignment = TextAnchor.MiddleLeft;
            Fixed(hint.gameObject, 360f, 36f);
            return;
        }

        foreach (ArmyGroup g in manager.groups)
        {
            ArmyGroup captured = g;
            Color col = (g == manager.selected) ? UiTheme.BtnGold : TaskColor(g.task);
            string gen = g.general != null ? g.general.name : "no general";
            Button card = UiTheme.MakeButton(content.transform, g.name, CountAlive(g) + " div - " + gen, col,
                () => manager.SelectGroup(captured), out Text ct, out Text cd);
            ct.fontSize = 12;
            if (cd != null) cd.fontSize = 10;
            Fixed(card.gameObject, 150f, 36f);
        }
    }

    // ------------------------------------------------------------------ helpers

    private Sprite ResolvePortrait(GeneralProfile gen)
    {
        if (gen == null) return null;

        // Your own picture wins over the generated face:
        //   1) Resources/Portraits/<general name>   (png/jpg, any import type)
        //   2) Resources/<portraitResourcesFolder>/<general name>   (must be imported as Sprite)
        //   3) gen.portrait (generated placeholder)
        Sprite cached;
        if (portraitCache.TryGetValue(gen.name, out cached) && cached != null) return cached;

        Sprite loaded = PortraitFetcher.Instance.TryGetLocal(gen.name);
        if (loaded == null && !string.IsNullOrEmpty(portraitResourcesFolder))
            loaded = Resources.Load<Sprite>(portraitResourcesFolder + "/" + gen.name);

        if (loaded != null) { portraitCache[gen.name] = loaded; return loaded; }
        return gen.portrait;
    }

    private static Color TaskColor(GroupTask t)
    {
        switch (t)
        {
            case GroupTask.Invade:
            case GroupTask.NavalInvade:
            case GroupTask.LandInvade: return UiTheme.BtnRed;
            case GroupTask.BorderPatrol:
            case GroupTask.Garrison: return UiTheme.BtnBlue;
            case GroupTask.Attack:
            case GroupTask.OffensiveLine:
            case GroupTask.ConcentratedLine: return UiTheme.BtnGreen;
            default: return UiTheme.BtnNeutral;
        }
    }

    private static int CountAlive(ArmyGroup g)
    {
        int n = 0;
        foreach (TroopUnit t in g.troops) if (t != null) n++;
        return n;
    }

    private void AddButton(Transform parent, string title, Color color, System.Action action)
    {
        Text t, d;
        UiTheme.MakeButton(parent, title, "", color, () => { if (action != null) action(); }, out t, out d);
        CenterLabel(t, d, 12);
    }

    private static void CenterLabel(Text t, Text d, int size)
    {
        if (t != null)
        {
            t.fontSize = size;
            t.alignment = TextAnchor.MiddleCenter;
            t.rectTransform.offsetMin = new Vector2(4f, 0f);
        }
        if (d != null) d.gameObject.SetActive(false);
    }

    private static GameObject Row(Transform parent, float height)
    {
        GameObject go = new GameObject("Row", typeof(RectTransform), typeof(HorizontalLayoutGroup), typeof(LayoutElement));
        go.transform.SetParent(parent, false);
        HorizontalLayoutGroup h = go.GetComponent<HorizontalLayoutGroup>();
        h.spacing = 6f;
        h.childAlignment = TextAnchor.MiddleLeft;
        h.childControlWidth = true;
        h.childControlHeight = true;
        h.childForceExpandWidth = false;
        h.childForceExpandHeight = false;
        LayoutElement le = go.GetComponent<LayoutElement>();
        le.preferredHeight = height;
        le.minHeight = height;
        return go;
    }

    private static void Fixed(GameObject go, float w, float h)
    {
        LayoutElement le = go.GetComponent<LayoutElement>();
        if (le == null) le = go.AddComponent<LayoutElement>();
        if (w >= 0f) { le.preferredWidth = w; le.minWidth = w; }
        if (h >= 0f) { le.preferredHeight = h; le.minHeight = h; }
    }

    private static Text MakeText(Transform parent, string s, int size, FontStyle style, Color color, float height)
    {
        GameObject go = new GameObject("Text", typeof(RectTransform), typeof(Text), typeof(LayoutElement));
        go.transform.SetParent(parent, false);
        Text t = go.GetComponent<Text>();
        t.font = UiFont;
        t.text = s;
        t.fontSize = size;
        t.fontStyle = style;
        t.color = color;
        t.alignment = TextAnchor.MiddleLeft;
        t.horizontalOverflow = HorizontalWrapMode.Overflow;
        t.verticalOverflow = VerticalWrapMode.Truncate;
        t.raycastTarget = false;
        LayoutElement le = go.GetComponent<LayoutElement>();
        le.preferredHeight = height;
        le.minHeight = height;
        return t;
    }
}