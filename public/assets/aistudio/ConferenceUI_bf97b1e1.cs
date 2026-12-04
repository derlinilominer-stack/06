using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.EventSystems;

/// <summary>
/// Self-building conference screen. Subscribes to ConferenceManager's static events, so it
/// needs zero wiring -- just have exactly one of these in the scene. Needs UiTheme.cs.
///
/// BORDER DRAW (rewritten)
///  - The old version dropped ONE quad per mouse-frame on ONE pixel -> dots with gaps, slow (List.Contains).
///  - Now it's a real brush: a circle of adjustable radius, stamped continuously along the mouse path
///    (no gaps even if you drag fast), left mouse = paint, right mouse = erase.
///  - Live preview is ONE texture laid over the map (cheap, smooth), plus a brush ring under the cursor.
///  - Only pixels that belong to the defeated country can be painted.
///  - Brush size: [ and ] keys, mouse wheel while holding Shift, or the - / + buttons.
///  - Works while the game is paused: it only uses unscaled input.
///
/// PRE-WAR VIEW
///  - "Draw Annexation Zone" first shows the WHOLE defeated country as it was before the war (recorded by
///    PreWarTerritory when the war started), including the land you occupied. White line = pre-war border.
///  - "Start Drawing" moves on to the lasso/brush step. You can draw anywhere on the whole country.
///  - Confirm: drawn land goes to you. If returnUndrawnOccupiedLand is on, pre-war land you had occupied but did
///    NOT draw is handed back to them (puppet). Skipped in multiplayer (not synced).
///  - Without a pre-war record (war already running before the recorder saw it) only their current land is
///    shown/drawable and the banner says so.
/// </summary>
public class ConferenceUI : MonoBehaviour
{
    private static ConferenceUI instance;

    [Header("Border-draw mode")]
    public Camera cam;
    public LayerMask mapLayerMask = ~0;
    [Tooltip("Brush radius in WORLD units.")]
    public float brushRadius = 3f;
    public float minBrushRadius = 0.5f;
    public float maxBrushRadius = 30f;
    public Color paintColor = new Color(1f, 0.85f, 0.15f, 0.6f);
    [Tooltip("Max width of the preview texture (smaller = lighter).")]
    public int previewMaxWidth = 2048;

    [Header("Pre-war territory view")]
    [Tooltip("Tint of the whole pre-war country.")]
    public Color preWarColor = new Color(0.30f, 0.65f, 1f, 0.45f);
    public Color preWarBorderColor = new Color(1f, 1f, 1f, 0.95f);
    [Tooltip("ON: pre-war land you occupied but did not draw goes back to the defeated country (puppet). OFF: it stays yours. Ignored in multiplayer.")]
    public bool returnUndrawnOccupiedLand = true;

    private GameObject canvasRoot;
    private GameObject borderDrawOverlay;
    private Text paintedCountLabel;
    private Text brushLabel;
    private ProvinceSelector provinceSelector;

    private readonly HashSet<Vector2Int> painted = new HashSet<Vector2Int>();
    private bool isBorderDrawMode = false;

    private enum DrawPhase { None, PreWarView, Drawing }
    private DrawPhase phase = DrawPhase.None;
    private GameObject viewBar;
    private GameObject preWarQuad;
    private Texture2D preWarTex;
    private bool hasPreWarRecord;
    private System.Collections.BitArray preWarBits;
    private int preWarPixelCount;
    private string preWarStats = "";
    private Text preWarBtnLabel;

    [Header("Lasso mode (draw a loop, everything of theirs inside it is annexed)")]
    public bool lassoMode = true;
    private bool lassoActive;
    private bool lassoErase;
    private readonly List<Vector3> lassoPts = new List<Vector3>();
    private LineRenderer lassoLine;
    private Text hintLabel;
    private Text modeLabel;

    // map geometry (world <-> preview)
    private Bounds mapBounds;
    private float sampleStep = 0.1f;
    private int totalDefeatedPixels = 1;

    // preview overlay
    private GameObject previewQuad;
    private Texture2D previewTex;
    private Color32[] previewPixels;
    private int prevW, prevH;
    private bool previewDirty;

    // brush ring
    private LineRenderer ring;

    private bool hasLast;
    private Vector3 lastPoint;

    void Awake()
    {
        if (instance == null) instance = this;
        if (cam == null) cam = Camera.main;
        PreWarTerritory.Ensure();   // starts recording pre-war borders as soon as the scene runs
    }

    void OnEnable()
    {
        ConferenceManager.OnConferenceOpened += HandleOpened;
        ConferenceManager.OnConferenceClosed += HandleClosed;
    }

    void OnDisable()
    {
        ConferenceManager.OnConferenceOpened -= HandleOpened;
        ConferenceManager.OnConferenceClosed -= HandleClosed;
    }

    void Update()
    {
        if (!isBorderDrawMode) return;
        if (cam == null) cam = Camera.main;
        if (cam == null || provinceSelector == null || ConferenceManager.Instance == null) return;
        if (phase != DrawPhase.Drawing) return;   // PreWarView: look only, no painting yet

        HandleBrushKeys();

        if (lassoMode)
        {
            UpdateRing(false, Vector3.zero);
            HandleLasso();
            return;
        }

        bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
        Vector3 point = Vector3.zero;
        bool gotPoint = !overUi && TryGetMapPoint(out point);

        UpdateRing(gotPoint, point);

        bool paint = Input.GetMouseButton(0);
        bool erase = Input.GetMouseButton(1);
        if (!gotPoint || (!paint && !erase))
        {
            hasLast = false;
            FlushPreview();
            return;
        }

        // stamp along the segment from the last point so fast drags leave no gaps
        if (hasLast)
        {
            float dist = Vector3.Distance(lastPoint, point);
            float spacing = Mathf.Max(0.05f, brushRadius * 0.5f);
            int steps = Mathf.Max(1, Mathf.CeilToInt(dist / spacing));
            for (int i = 1; i <= steps; i++)
                Stamp(Vector3.Lerp(lastPoint, point, i / (float)steps), erase);
        }
        else Stamp(point, erase);

        lastPoint = point;
        hasLast = true;
        FlushPreview();
        UpdatePaintedCount();
    }

    // ---------------------------------------------------------------
    //  Input helpers
    // ---------------------------------------------------------------
    private void HandleBrushKeys()
    {
        if (Input.GetKeyDown(KeyCode.LeftBracket)) AdjustBrush(-1);
        if (Input.GetKeyDown(KeyCode.RightBracket)) AdjustBrush(+1);

        if (Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift))
        {
            float wheel = Input.mouseScrollDelta.y;
            if (Mathf.Abs(wheel) > 0.01f) AdjustBrush(wheel > 0 ? 1 : -1);
        }
    }

    private void AdjustBrush(int dir)
    {
        brushRadius = Mathf.Clamp(brushRadius * (dir > 0 ? 1.25f : 0.8f), minBrushRadius, maxBrushRadius);
        if (brushLabel != null) brushLabel.text = "Brush: " + brushRadius.ToString("0.0");
    }

    private bool TryGetMapPoint(out Vector3 point)
    {
        Ray ray = cam.ScreenPointToRay(Input.mousePosition);
        if (Physics.Raycast(ray, out RaycastHit hit, Mathf.Infinity, mapLayerMask))
        {
            point = hit.point;
            return true;
        }
        // fallback: flat map plane
        Plane plane = new Plane(Vector3.up, new Vector3(0f, mapBounds.max.y, 0f));
        if (plane.Raycast(ray, out float enter))
        {
            point = ray.GetPoint(enter);
            return true;
        }
        point = default;
        return false;
    }

    // ---------------------------------------------------------------
    //  Painting
    // ---------------------------------------------------------------
    /// <summary>True if this map pixel is part of the country as it was before the war (or their current land without a record).</summary>
    private bool IsDrawable(int px, int py)
    {
        if (hasPreWarRecord && preWarBits != null)
        {
            int w = provinceSelector.MapWidth;
            if (px < 0 || py < 0 || px >= w || py >= provinceSelector.MapHeight) return false;
            return preWarBits[py * w + px];
        }
        return provinceSelector.GetCountryIdAtPixel(px, py) == ConferenceManager.Instance.DefeatedCountryId;
    }

    private void Stamp(Vector3 center, bool erase)
    {
        int defeated = ConferenceManager.Instance.DefeatedCountryId;
        float r = brushRadius;
        float step = sampleStep;
        // keep one stamp bounded even for a huge brush
        float maxSamples = 40000f;
        float needed = (2f * r / step) * (2f * r / step);
        if (needed > maxSamples) step *= Mathf.Sqrt(needed / maxSamples);

        float r2 = r * r;
        for (float dx = -r; dx <= r; dx += step)
        {
            for (float dz = -r; dz <= r; dz += step)
            {
                if (dx * dx + dz * dz > r2) continue;
                Vector3 q = new Vector3(center.x + dx, center.y, center.z + dz);

                provinceSelector.WorldToPixel(q, out int px, out int py);
                if (!IsDrawable(px, py)) continue;

                Vector2Int pix = new Vector2Int(px, py);
                bool changed = erase ? painted.Remove(pix) : painted.Add(pix);
                if (changed) SetPreviewTexel(q, !erase);
            }
        }
    }

    private void SetPreviewTexel(Vector3 world, bool on)
    {
        if (previewPixels == null) return;
        int tx = Mathf.Clamp(Mathf.FloorToInt((world.x - mapBounds.min.x) / mapBounds.size.x * prevW), 0, prevW - 1);
        int ty = Mathf.Clamp(Mathf.FloorToInt((world.z - mapBounds.min.z) / mapBounds.size.z * prevH), 0, prevH - 1);
        previewPixels[ty * prevW + tx] = on ? (Color32)paintColor : new Color32(0, 0, 0, 0);
        previewDirty = true;
    }

    private void FlushPreview()
    {
        if (!previewDirty || previewTex == null) return;
        previewTex.SetPixels32(previewPixels);
        previewTex.Apply(false);
        previewDirty = false;
    }

    private void ClearPainted()
    {
        painted.Clear();
        if (previewPixels != null)
        {
            for (int i = 0; i < previewPixels.Length; i++) previewPixels[i] = new Color32(0, 0, 0, 0);
            previewDirty = true;
            FlushPreview();
        }
        UpdatePaintedCount();
    }

    // ---------------------------------------------------------------
    //  Preview overlay + brush ring
    // ---------------------------------------------------------------
    private bool BuildMapGeometry()
    {
        Collider mapCol = provinceSelector != null ? provinceSelector.GetComponent<Collider>() : null;
        if (mapCol == null)
        {
            Debug.LogWarning("[CONFERENCE] ProvinceSelector has no Collider - cannot build the border-draw preview.");
            return false;
        }
        mapBounds = mapCol.bounds;

        // how many real map pixels span the world width/height -> sample spacing
        Vector3 c = mapBounds.center;
        provinceSelector.WorldToPixel(new Vector3(c.x - mapBounds.size.x * 0.49f, c.y, c.z - mapBounds.size.z * 0.49f), out int ax, out int ay);
        provinceSelector.WorldToPixel(new Vector3(c.x + mapBounds.size.x * 0.49f, c.y, c.z + mapBounds.size.z * 0.49f), out int bx, out int by);
        float pxW = Mathf.Max(1f, Mathf.Abs(bx - ax) / 0.98f);
        float pxH = Mathf.Max(1f, Mathf.Abs(by - ay) / 0.98f);
        sampleStep = Mathf.Max(0.02f, Mathf.Min(mapBounds.size.x / pxW, mapBounds.size.z / pxH) * 0.9f);

        prevW = Mathf.Clamp(Mathf.RoundToInt(pxW), 64, previewMaxWidth);
        prevH = Mathf.Clamp(Mathf.RoundToInt(prevW * (mapBounds.size.z / mapBounds.size.x)), 32, previewMaxWidth);
        previewPixels = new Color32[prevW * prevH];

        previewTex = new Texture2D(prevW, prevH, TextureFormat.RGBA32, false);
        previewTex.filterMode = FilterMode.Point;
        previewTex.wrapMode = TextureWrapMode.Clamp;
        previewTex.SetPixels32(previewPixels);
        previewTex.Apply(false);

        previewQuad = GameObject.CreatePrimitive(PrimitiveType.Quad);
        previewQuad.name = "BorderDrawPreview";
        Collider col = previewQuad.GetComponent<Collider>();
        if (col != null) Destroy(col);
        previewQuad.transform.position = new Vector3(mapBounds.center.x, mapBounds.max.y + 0.08f, mapBounds.center.z);
        previewQuad.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
        previewQuad.transform.localScale = new Vector3(mapBounds.size.x, mapBounds.size.z, 1f);
        Material mat = new Material(Shader.Find("Sprites/Default"));
        mat.mainTexture = previewTex;
        previewQuad.GetComponent<MeshRenderer>().sharedMaterial = mat;

        GameObject ringObj = new GameObject("BrushRing");
        ring = ringObj.AddComponent<LineRenderer>();
        ring.useWorldSpace = true;
        ring.loop = true;
        ring.positionCount = 48;
        ring.sharedMaterial = new Material(Shader.Find("Sprites/Default"));
        ring.enabled = false;
        return true;
    }

    private void UpdateRing(bool visible, Vector3 center)
    {
        if (ring == null) return;
        ring.enabled = visible;
        if (!visible) return;

        bool onTerritory = false;
        provinceSelector.WorldToPixel(center, out int px, out int py);
        onTerritory = IsDrawable(px, py);

        Color c = onTerritory ? new Color(0.3f, 1f, 0.4f, 1f) : new Color(1f, 0.3f, 0.3f, 1f);
        ring.startColor = ring.endColor = c;
        float w = Mathf.Max(0.05f, brushRadius * 0.06f);
        ring.startWidth = ring.endWidth = w;

        float y = mapBounds.max.y + 0.15f;
        for (int i = 0; i < ring.positionCount; i++)
        {
            float a = i / (float)ring.positionCount * Mathf.PI * 2f;
            ring.SetPosition(i, new Vector3(center.x + Mathf.Cos(a) * brushRadius, y, center.z + Mathf.Sin(a) * brushRadius));
        }
    }

    private void DestroyPreview()
    {
        if (previewQuad != null) Destroy(previewQuad);
        if (previewTex != null) Destroy(previewTex);
        if (ring != null) Destroy(ring.gameObject);
        if (lassoLine != null) Destroy(lassoLine.gameObject);
        if (preWarQuad != null) Destroy(preWarQuad);
        if (preWarTex != null) Destroy(preWarTex);
        lassoLine = null;
        preWarQuad = null; preWarTex = null;
        previewQuad = null; previewTex = null; ring = null; previewPixels = null;
    }

    // ---------------------------------------------------------------
    //  Events
    // ---------------------------------------------------------------
    private void HandleOpened(int defeatedId, int conquerorId)
    {
        provinceSelector = FindObjectOfType<ProvinceSelector>();
        HudUIKit.EnsureEventSystem();
        BuildModal(defeatedId, conquerorId);
    }

    private void HandleClosed(int defeatedId)
    {
        ExitBorderDrawMode();
        if (canvasRoot != null) Destroy(canvasRoot);
    }

    // ---------------------------------------------------------------
    //  Main decision modal
    // ---------------------------------------------------------------
    private void BuildModal(int defeatedId, int conquerorId)
    {
        string defeatedName = GetCountryName(defeatedId);
        string conquerorName = GetCountryName(conquerorId);

        canvasRoot = UiTheme.MakeCanvas("ConferenceCanvas", 1000);

        RectTransform dim = UiTheme.Panel(canvasRoot.transform, "Dim", UiTheme.Dim, false);
        UiTheme.Stretch(dim);

        RectTransform panel = UiTheme.Panel(canvasRoot.transform, "ConferencePanel", UiTheme.PanelBg, true);
        panel.anchorMin = panel.anchorMax = panel.pivot = new Vector2(0.5f, 0.5f);
        panel.sizeDelta = new Vector2(600f, 0f);
        panel.anchoredPosition = Vector2.zero;

        UiTheme.VStack(panel.gameObject, 0, 0);
        ContentSizeFitter csf = panel.gameObject.AddComponent<ContentSizeFitter>();
        csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
        csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;

        UiTheme.Header(panel, "PEACE CONFERENCE", null, null);

        GameObject body = UiTheme.Container(panel, "Body");
        UiTheme.VStack(body, 20, 10);

        Text title = UiTheme.Label(body.transform, defeatedName + " has capitulated to " + conquerorName, 22, FontStyle.Bold, UiTheme.TextMain);
        UiTheme.Size(title.gameObject, -1, 62);

        Text sub = UiTheme.Label(body.transform, "Decide the fate of their territory.", 14, FontStyle.Italic, UiTheme.TextDim);
        UiTheme.Size(sub.gameObject, -1, 26);

        Text t, d;
        Button annex = UiTheme.MakeButton(body.transform, "Annex Entire Country", "Take all of their territory for yourself.", UiTheme.BtnGreen,
            () => ConferenceManager.Instance.AnnexAll(), out t, out d);
        UiTheme.Size(annex.gameObject, -1, 66);

        Button puppet = UiTheme.MakeButton(body.transform, "Release as Puppet", "They survive as a puppet state under your control.", UiTheme.BtnBlue,
            () => ConferenceManager.Instance.ReleaseAsPuppet(), out t, out d);
        UiTheme.Size(puppet.gameObject, -1, 66);

        Button partial = UiTheme.MakeButton(body.transform, "Draw Annexation Zone", "Draw a loop on the map: their land inside it is annexed. The rest becomes a puppet.", UiTheme.BtnGold,
            EnterBorderDrawMode, out t, out d);
        UiTheme.Size(partial.gameObject, -1, 66);
    }

    // ---------------------------------------------------------------
    //  Border-draw mode
    // ---------------------------------------------------------------
    private void EnterBorderDrawMode()
    {
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector == null) return;

        painted.Clear();
        hasLast = false;
        DestroyPreview();
        if (!BuildMapGeometry()) return;

        int defeated = ConferenceManager.Instance.DefeatedCountryId;
        totalDefeatedPixels = 1;
        if (provinceSelector.countryPixelsCache != null &&
            provinceSelector.countryPixelsCache.TryGetValue(defeated, out var all))
            totalDefeatedPixels = Mathf.Max(1, all.Count);

        isBorderDrawMode = true;
        phase = DrawPhase.PreWarView;
        if (canvasRoot != null) canvasRoot.SetActive(false);

        BuildPreWarOverlay();
        if (preWarPixelCount > 0) totalDefeatedPixels = preWarPixelCount;

        borderDrawOverlay = UiTheme.MakeCanvas("BorderDrawOverlayCanvas", 1000);
        BuildBanner(PreWarHintText());
        BuildPreWarBar();
    }

    // ---------------------------------------------------------------
    //  Step 1: territory before the war
    // ---------------------------------------------------------------
    private void BuildBanner(string text)
    {
        RectTransform banner = UiTheme.Panel(borderDrawOverlay.transform, "Banner", new Color(0.07f, 0.09f, 0.12f, 0.92f), true);
        banner.anchorMin = new Vector2(0f, 1f);
        banner.anchorMax = new Vector2(1f, 1f);
        banner.pivot = new Vector2(0.5f, 1f);
        banner.sizeDelta = new Vector2(0f, 64f);
        banner.anchoredPosition = Vector2.zero;

        Text hint = UiTheme.Label(banner, text, 15, FontStyle.Normal, UiTheme.TextMain);
        hintLabel = hint;
        UiTheme.Stretch(hint.rectTransform, 20, 0, 20, 0);
    }

    private string PreWarHintText()
    {
        string country = GetCountryName(ConferenceManager.Instance != null ? ConferenceManager.Instance.DefeatedCountryId : -1);
        string s = "<b>" + country.ToUpperInvariant() + " BEFORE THE WAR</b>   The whole country is shown, including the land you occupied   |   " +
                   "White line = pre-war border   |   Next: draw the part you want to annex";
        if (!hasPreWarRecord)
            s += "\n<color=#ffb060>No pre-war record found for this war - showing their current territory instead.</color>";
        else if (returnUndrawnOccupiedLand && !MultiplayerCountryAssigner.IsMultiplayerSession)
            s += "\n<color=#ffb060>Occupied land you do not draw goes back to them as a puppet.</color>";
        return s;
    }

    private void BuildPreWarOverlay()
    {
        int defeated = ConferenceManager.Instance.DefeatedCountryId;
        int conqueror = ConferenceManager.Instance.ConquerorCountryId;
        int mapW = provinceSelector.MapWidth;
        int mapH = provinceSelector.MapHeight;

        preWarBits = null;
        PreWarTerritory pw = PreWarTerritory.Instance;
        hasPreWarRecord = pw != null && pw.TryGet(defeated, mapW, mapH, out preWarBits);
        preWarPixelCount = hasPreWarRecord ? pw.Count(defeated) : 0;

        Color32 land = preWarColor, border = preWarBorderColor;
        Color32[] px = new Color32[prevW * prevH];
        bool[] mask = new bool[prevW * prevH];
        int total = 0, nOccupied = 0;

        for (int ty = 0; ty < prevH; ty++)
        {
            int py = Mathf.Min(mapH - 1, (int)((((long)ty * 2 + 1) * mapH) / (2L * prevH)));
            for (int tx = 0; tx < prevW; tx++)
            {
                int pxl = Mathf.Min(mapW - 1, (int)((((long)tx * 2 + 1) * mapW) / (2L * prevW)));
                int owner = provinceSelector.GetCountryIdAtPixel(pxl, py);
                bool inPreWar = hasPreWarRecord ? preWarBits[py * mapW + pxl] : owner == defeated;
                if (!inPreWar) continue;

                int ti = ty * prevW + tx;
                mask[ti] = true;
                px[ti] = land;
                total++;
                if (owner == conqueror) nOccupied++;
            }
        }

        // outline: a masked texel with an unmasked (or out-of-map) 4-neighbour
        for (int ty = 0; ty < prevH; ty++)
        {
            for (int tx = 0; tx < prevW; tx++)
            {
                int ti = ty * prevW + tx;
                if (!mask[ti]) continue;
                bool edge = tx == 0 || ty == 0 || tx == prevW - 1 || ty == prevH - 1 ||
                            !mask[ti - 1] || !mask[ti + 1] || !mask[ti - prevW] || !mask[ti + prevW];
                if (edge) px[ti] = border;
            }
        }

        preWarTex = new Texture2D(prevW, prevH, TextureFormat.RGBA32, false);
        preWarTex.filterMode = FilterMode.Point;
        preWarTex.wrapMode = TextureWrapMode.Clamp;
        preWarTex.SetPixels32(px);
        preWarTex.Apply(false);

        preWarQuad = GameObject.CreatePrimitive(PrimitiveType.Quad);
        preWarQuad.name = "PreWarTerritoryOverlay";
        Collider col = preWarQuad.GetComponent<Collider>();
        if (col != null) Destroy(col);
        preWarQuad.transform.position = new Vector3(mapBounds.center.x, mapBounds.max.y + 0.04f, mapBounds.center.z);
        preWarQuad.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
        preWarQuad.transform.localScale = new Vector3(mapBounds.size.x, mapBounds.size.z, 1f);
        Material mat = new Material(Shader.Find("Sprites/Default"));
        mat.mainTexture = preWarTex;
        preWarQuad.GetComponent<MeshRenderer>().sharedMaterial = mat;

        preWarStats = total > 0
            ? "Whole country as it was   |   you occupy " + (nOccupied * 100f / total).ToString("0") + "% of it"
            : "Nothing to show for this country.";
    }

    private void BuildPreWarBar()
    {
        RectTransform bar = UiTheme.Panel(borderDrawOverlay.transform, "PreWarBar", UiTheme.PanelBg, true);
        viewBar = bar.gameObject;
        bar.anchorMin = bar.anchorMax = bar.pivot = new Vector2(0.5f, 0f);
        bar.sizeDelta = new Vector2(900f, 76f);
        bar.anchoredPosition = new Vector2(0f, 24f);
        UiTheme.HStack(bar.gameObject, 12, 10, TextAnchor.MiddleCenter);

        Text stats = UiTheme.Label(bar, preWarStats, 14, FontStyle.Bold, UiTheme.Accent, TextAnchor.MiddleLeft);
        UiTheme.Size(stats.gameObject, -1, 52, 1);

        Text t, d;
        Button back = UiTheme.MakeButton(bar, "Back", "", UiTheme.BtnRed, CancelBorderDraw, out t, out d);
        UiTheme.Size(back.gameObject, 130, 52);
        t.alignment = TextAnchor.MiddleCenter;

        Button start = UiTheme.MakeButton(bar, "Start Drawing", "", UiTheme.BtnGreen, StartDrawing, out t, out d);
        UiTheme.Size(start.gameObject, 200, 52);
        t.alignment = TextAnchor.MiddleCenter;
    }

    private void StartDrawing()
    {
        if (phase != DrawPhase.PreWarView) return;
        phase = DrawPhase.Drawing;
        if (viewBar != null) { Destroy(viewBar); viewBar = null; }
        if (hintLabel != null) hintLabel.text = HintText();
        BuildDrawBar();
    }

    private void TogglePreWar()
    {
        if (preWarQuad == null) return;
        bool on = !preWarQuad.activeSelf;
        preWarQuad.SetActive(on);
        if (preWarBtnLabel != null) preWarBtnLabel.text = on ? "Pre-war: ON" : "Pre-war: OFF";
    }

    // ---------------------------------------------------------------
    //  Step 2: draw
    // ---------------------------------------------------------------
    private void BuildDrawBar()
    {
        RectTransform bar = UiTheme.Panel(borderDrawOverlay.transform, "ActionBar", UiTheme.PanelBg, true);
        bar.anchorMin = bar.anchorMax = bar.pivot = new Vector2(0.5f, 0f);
        bar.sizeDelta = new Vector2(1220f, 76f);
        bar.anchoredPosition = new Vector2(0f, 24f);
        UiTheme.HStack(bar.gameObject, 12, 10, TextAnchor.MiddleCenter);

        paintedCountLabel = UiTheme.Label(bar, "Marked: 0 tiles", 15, FontStyle.Bold, UiTheme.Accent, TextAnchor.MiddleLeft);
        UiTheme.Size(paintedCountLabel.gameObject, -1, 52, 1);

        Text t, d;
        Button minus = UiTheme.MakeButton(bar, "-", "", UiTheme.BtnBlue, () => AdjustBrush(-1), out t, out d);
        UiTheme.Size(minus.gameObject, 48, 52);
        t.alignment = TextAnchor.MiddleCenter;

        brushLabel = UiTheme.Label(bar, "Brush: " + brushRadius.ToString("0.0"), 14, FontStyle.Bold, UiTheme.TextMain, TextAnchor.MiddleCenter);
        UiTheme.Size(brushLabel.gameObject, 100, 52);

        Button plus = UiTheme.MakeButton(bar, "+", "", UiTheme.BtnBlue, () => AdjustBrush(+1), out t, out d);
        UiTheme.Size(plus.gameObject, 48, 52);
        t.alignment = TextAnchor.MiddleCenter;

        Button modeBtn = UiTheme.MakeButton(bar, lassoMode ? "Mode: Lasso" : "Mode: Brush", "", UiTheme.BtnBlue, ToggleDrawMode, out t, out d);
        UiTheme.Size(modeBtn.gameObject, 140, 52);
        t.alignment = TextAnchor.MiddleCenter;
        modeLabel = t;

        bool preWarOn = preWarQuad != null && preWarQuad.activeSelf;
        Button warBtn = UiTheme.MakeButton(bar, preWarOn ? "Pre-war: ON" : "Pre-war: OFF", "", UiTheme.BtnBlue, TogglePreWar, out t, out d);
        UiTheme.Size(warBtn.gameObject, 150, 52);
        t.alignment = TextAnchor.MiddleCenter;
        preWarBtnLabel = t;

        Button clear = UiTheme.MakeButton(bar, "Clear", "", UiTheme.BtnGold, ClearPainted, out t, out d);
        UiTheme.Size(clear.gameObject, 100, 52);
        t.alignment = TextAnchor.MiddleCenter;

        Button cancel = UiTheme.MakeButton(bar, "Cancel", "", UiTheme.BtnRed, CancelBorderDraw, out t, out d);
        UiTheme.Size(cancel.gameObject, 120, 52);
        t.alignment = TextAnchor.MiddleCenter;

        Button confirm = UiTheme.MakeButton(bar, "Confirm Border", "", UiTheme.BtnGreen, ConfirmBorderDraw, out t, out d);
        UiTheme.Size(confirm.gameObject, 180, 52);
        t.alignment = TextAnchor.MiddleCenter;

        UpdatePaintedCount();
    }

    private void UpdatePaintedCount()
    {
        if (paintedCountLabel == null) return;
        float pct = painted.Count * 100f / totalDefeatedPixels;
        paintedCountLabel.text = "Marked: " + painted.Count.ToString("N0") + " tiles (" + pct.ToString("0.#") + "%)";
    }

    private void ConfirmBorderDraw()
    {
        if (painted.Count == 0)
        {
            if (paintedCountLabel != null) paintedCountLabel.text = "Paint at least some land first!";
            return;
        }

        int conqueror = ConferenceManager.Instance.ConquerorCountryId;

        // drawn land that is not already yours changes hands
        List<Vector2Int> annex = new List<Vector2Int>();
        foreach (Vector2Int p in painted)
            if (provinceSelector.GetCountryIdAtPixel(p.x, p.y) != conqueror) annex.Add(p);

        // pre-war land you occupied but did not draw goes back (single player only: the return is not networked)
        List<Vector2Int> giveBack = null;
        if (returnUndrawnOccupiedLand && hasPreWarRecord && preWarBits != null && !MultiplayerCountryAssigner.IsMultiplayerSession)
        {
            giveBack = new List<Vector2Int>();
            int w = provinceSelector.MapWidth, h = provinceSelector.MapHeight;
            for (int y = 0; y < h; y++)
            {
                int row = y * w;
                for (int x = 0; x < w; x++)
                {
                    if (!preWarBits[row + x]) continue;
                    if (provinceSelector.GetCountryIdAtPixel(x, y) != conqueror) continue;
                    if (painted.Contains(new Vector2Int(x, y))) continue;
                    giveBack.Add(new Vector2Int(x, y));
                }
            }
        }

        ExitBorderDrawMode();
        ConferenceManager.Instance.ConfirmBorderDraw(annex, giveBack);
    }

    private void CancelBorderDraw()
    {
        ExitBorderDrawMode();
        if (canvasRoot != null) canvasRoot.SetActive(true);
    }

    private void ExitBorderDrawMode()
    {
        isBorderDrawMode = false;
        phase = DrawPhase.None;
        hasLast = false;
        if (borderDrawOverlay != null) Destroy(borderDrawOverlay);
        viewBar = null;
        preWarBtnLabel = null;
        preWarBits = null;
        paintedCountLabel = null;
        brushLabel = null;
        hintLabel = null;
        modeLabel = null;
        CancelLassoStroke();
        painted.Clear();
        DestroyPreview();
    }

    // ---------------------------------------------------------------
    //  Lasso mode: draw a loop, everything of the defeated country inside it is annexed
    // ---------------------------------------------------------------
    private void ToggleDrawMode()
    {
        CancelLassoStroke();
        lassoMode = !lassoMode;
        hasLast = false;
        if (ring != null) ring.enabled = false;
        if (modeLabel != null) modeLabel.text = lassoMode ? "Mode: Lasso" : "Mode: Brush";
        if (hintLabel != null) hintLabel.text = HintText();
    }

    private string HintText()
    {
        string country = GetCountryName(ConferenceManager.Instance != null ? ConferenceManager.Instance.DefeatedCountryId : -1);
        if (lassoMode)
            return "<b>DRAW ANNEXATION ZONE</b>   Left-drag a loop around the part of " + country + " you want (it closes itself)   |   Right-drag a loop = remove   |   Several loops are fine";
        return "<b>DRAW BORDER</b>   Left-drag = paint " + country + "'s land you keep   |   Right-drag = erase   |   [ ] or Shift+Wheel = brush size";
    }

    private void HandleLasso()
    {
        float minSpacing = Mathf.Max(0.05f, sampleStep * 2f);

        if (!lassoActive)
        {
            bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
            bool down0 = Input.GetMouseButtonDown(0);
            bool down1 = Input.GetMouseButtonDown(1);
            if (overUi || (!down0 && !down1)) return;

            Vector3 start;
            if (!TryGetMapPoint(out start)) return;

            lassoActive = true;
            lassoErase = down1 && !down0;
            lassoPts.Clear();
            lassoPts.Add(start);
            EnsureLassoLine();
            UpdateLassoLine();
            return;
        }

        bool held = lassoErase ? Input.GetMouseButton(1) : Input.GetMouseButton(0);
        if (held)
        {
            Vector3 p;
            if (TryGetMapPoint(out p) && (p - lassoPts[lassoPts.Count - 1]).sqrMagnitude >= minSpacing * minSpacing)
            {
                lassoPts.Add(p);
                UpdateLassoLine();
            }
            return;
        }

        FinishLasso();
    }

    private void FinishLasso()
    {
        if (lassoPts.Count >= 3)
        {
            List<Vector2> poly = new List<Vector2>(lassoPts.Count);
            foreach (Vector3 w in lassoPts)
            {
                int px, py;
                provinceSelector.WorldToPixel(w, out px, out py);
                poly.Add(new Vector2(px + 0.5f, py + 0.5f));
            }
            ApplyLasso(poly, lassoErase);
        }

        CancelLassoStroke();
        FlushPreview();
        UpdatePaintedCount();
    }

    /// <summary>Even-odd scanline fill of the loop in MAP PIXELS. Only pixels owned by the defeated country count.</summary>
    private void ApplyLasso(List<Vector2> poly, bool erase)
    {
        int defeated = ConferenceManager.Instance.DefeatedCountryId;
        int mapW = provinceSelector.MapWidth;
        int mapH = provinceSelector.MapHeight;
        int n = poly.Count;

        float minY = float.MaxValue, maxY = float.MinValue;
        foreach (Vector2 v in poly) { if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y; }
        int y0 = Mathf.Max(0, Mathf.CeilToInt(minY));
        int y1 = Mathf.Min(mapH - 1, Mathf.FloorToInt(maxY));

        List<float> xs = new List<float>();
        for (int y = y0; y <= y1; y++)
        {
            float sy = y + 0.5f;
            xs.Clear();
            for (int i = 0; i < n; i++)
            {
                Vector2 a = poly[i];
                Vector2 b = poly[(i + 1) % n];
                if ((a.y <= sy && b.y > sy) || (b.y <= sy && a.y > sy))
                    xs.Add(a.x + (sy - a.y) / (b.y - a.y) * (b.x - a.x));
            }
            if (xs.Count < 2) continue;
            xs.Sort();

            for (int k = 0; k + 1 < xs.Count; k += 2)
            {
                int xStart = Mathf.Max(0, Mathf.CeilToInt(xs[k] - 0.5f));
                int xEnd = Mathf.Min(mapW - 1, Mathf.FloorToInt(xs[k + 1] - 0.5f));
                for (int x = xStart; x <= xEnd; x++)
                {
                    if (!IsDrawable(x, y)) continue;
                    Vector2Int pix = new Vector2Int(x, y);
                    bool changed = erase ? painted.Remove(pix) : painted.Add(pix);
                    if (changed) SetPreviewTexelPx(x, y, !erase, mapW, mapH);
                }
            }
        }
    }

    private void SetPreviewTexelPx(int px, int py, bool on, int mapW, int mapH)
    {
        if (previewPixels == null) return;
        int tx = Mathf.Clamp((int)((long)px * prevW / mapW), 0, prevW - 1);
        int ty = Mathf.Clamp((int)((long)py * prevH / mapH), 0, prevH - 1);
        previewPixels[ty * prevW + tx] = on ? (Color32)paintColor : new Color32(0, 0, 0, 0);
        previewDirty = true;
    }

    private void EnsureLassoLine()
    {
        if (lassoLine == null)
        {
            GameObject go = new GameObject("AnnexLasso");
            lassoLine = go.AddComponent<LineRenderer>();
            lassoLine.useWorldSpace = true;
            lassoLine.loop = true;
            lassoLine.numCornerVertices = 2;
            lassoLine.sharedMaterial = new Material(Shader.Find("Sprites/Default"));
        }
        lassoLine.enabled = true;
        Color c = lassoErase ? new Color(1f, 0.35f, 0.3f, 1f) : new Color(1f, 0.85f, 0.15f, 1f);
        lassoLine.startColor = lassoLine.endColor = c;
    }

    private void UpdateLassoLine()
    {
        if (lassoLine == null) return;
        float w = Mathf.Max(0.1f, brushRadius * 0.15f);
        lassoLine.startWidth = lassoLine.endWidth = w;
        float y = mapBounds.max.y + 0.2f;
        lassoLine.positionCount = lassoPts.Count;
        for (int i = 0; i < lassoPts.Count; i++)
            lassoLine.SetPosition(i, new Vector3(lassoPts[i].x, y, lassoPts[i].z));
    }

    private void CancelLassoStroke()
    {
        lassoActive = false;
        lassoPts.Clear();
        if (lassoLine != null) lassoLine.enabled = false;
    }

    private string GetCountryName(int countryId)
    {
        if (countryId == GameState.SelectedPlayerCountryId) return GameState.SelectedPlayerCountryName;
        if (provinceSelector != null && provinceSelector.worldData != null)
        {
            CountryData cd = provinceSelector.worldData.countries.Find(c => c.id == countryId);
            if (cd != null && !string.IsNullOrEmpty(cd.name)) return cd.name;
        }
        return "Country #" + countryId;
    }
}