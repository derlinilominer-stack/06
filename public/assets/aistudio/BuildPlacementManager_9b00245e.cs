using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;

public enum BuildKind { None, ADF, Silo, Bank, Airbase }

/// <summary>
/// HOI4-style placement.  Pick a building -> your country gets a GREEN BORDER (+ light green tint)
/// -> a ghost marker follows the mouse (green = valid, red = outside your land) -> click to build.
/// Shift-click keeps placing.  Right-click / Esc cancels.
/// Uses the prefabs already assigned in AdvancedBuildingManager (ADF/Silo/Bank) and AIManager (Airbase).
/// </summary>
public class BuildPlacementManager : MonoBehaviour
{
    public static BuildPlacementManager Instance { get; private set; }

    [Header("Prefabs (leave empty = taken from AdvancedBuildingManager / AIManager)")]
    public GameObject adfPrefab;
    public GameObject siloPrefab;
    public GameObject bankPrefab;
    public GameObject airbasePrefab;
    public Transform buildingsParent;

    [Header("Extra costs (ADF / Bank come from EconomyManager, Silo from AdvancedBuildingManager)")]
    public float siloCostFallback = 100000f;
    public float airbaseCost = 80000f;
    public float planeCost = 15000f;
    public float airbaseUpgradeCostPerLevel = 40000f;

    [Header("Bank cooldown (used if AdvancedBuildingManager is missing)")]
    public int maxBanksPerWindow = 5;
    public float bankCooldownDuration = 60f;

    [Header("Territory overlay")]
    public Color borderColor = new Color(0.15f, 1f, 0.30f, 1f);
    public Color fillColor = new Color(0.15f, 1f, 0.30f, 0.10f);
    [Tooltip("Border thickness in overlay-texture pixels.")]
    public int borderThickness = 2;
    [Tooltip("Height above the map surface (raise it if the border flickers).")]
    public float overlayHeight = 0.2f;
    public int maxOverlayWidth = 2048;

    [Header("Ghost marker")]
    public float ghostSize = 3f;

    // ---- state read by the UI ----
    public BuildKind Mode { get; private set; }
    public string LastMessage { get; private set; }
    public float LastMessageTime { get; private set; }
    public bool LastMessageIsError { get; private set; }
    public bool BankOnCooldown { get { return bankOnCooldown; } }
    public float BankCooldownRemaining { get { return Mathf.Max(0f, bankCooldownTimer); } }

    /// <summary>SelectionManager should ignore map clicks while this is true.</summary>
    public bool BlocksMapClicks { get { return Mode != BuildKind.None || Time.frameCount == lastClickFrame; } }

    private AdvancedBuildingManager adv;
    private ProvinceSelector provinceSelector;
    private Camera cam;

    private int banksPlaced;
    private float bankCooldownTimer;
    private bool bankOnCooldown;
    private int lastClickFrame = -10;
    private int lastPlayerId = int.MinValue;

    // overlay
    private GameObject overlayObj;
    private MeshFilter overlayMeshFilter;
    private MeshRenderer overlayMeshRenderer;
    private Material overlayMat;
    private readonly Dictionary<int, Texture2D> overlayCache = new Dictionary<int, Texture2D>();
    private int overlayBuildingFor = -1;

    // ghost
    private GameObject ghost;
    private Material ghostMat;
    private LineRenderer ringLine;

    // =====================================================================

    void Awake()
    {
        if (Instance == null) Instance = this;
    }

    void Start()
    {
        adv = FindObjectOfType<AdvancedBuildingManager>();
        provinceSelector = FindObjectOfType<ProvinceSelector>();
        cam = Camera.main;
        Invoke(nameof(RefreshAllOwnership), 0.7f);   // after every building ran its own Start()
    }

    void OnDestroy()
    {
        if (Instance == this) Instance = null;
    }

    void Update()
    {
        // player switched country -> re-sort every building's owner
        int pid = GameState.SelectedPlayerCountryId;
        if (pid != lastPlayerId)
        {
            lastPlayerId = pid;
            ClearOverlayCache();
            if (Mode != BuildKind.None) Cancel();
            RefreshAllOwnership();
        }

        if (bankOnCooldown)
        {
            bankCooldownTimer -= Time.deltaTime;
            if (bankCooldownTimer <= 0f)
            {
                bankOnCooldown = false;
                banksPlaced = 0;
                Say("Bank charges reset - you can build banks again.", false);
            }
        }

        if (Mode == BuildKind.None) { HideVisuals(); return; }

        if (cam == null) cam = Camera.main;
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();

        if (Input.GetMouseButtonDown(1) || Input.GetKeyDown(KeyCode.Escape))
        {
            lastClickFrame = Time.frameCount;
            Cancel();
            return;
        }

        PulseOverlay();

        bool overUI = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
        Vector3 point = Vector3.zero;
        bool onMap = !overUI && TryGetMapPoint(out point);
        int country = onMap ? provinceSelector.GetCountryIdAtWorldPoint(point) : -1;
        bool valid = onMap && country == GameState.SelectedPlayerCountryId;

        UpdateGhost(onMap, point, valid);

        if (Input.GetMouseButtonDown(0) && !overUI)
        {
            lastClickFrame = Time.frameCount;
            if (!onMap) return;

            if (!valid)
            {
                Say(country == -1 ? "You cannot build in the ocean." : "You can only build inside the green border.", true);
                return;
            }

            bool keepPlacing = Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);
            if (TryBuild(point))
            {
                string why;
                if (!keepPlacing || !CanStart(Mode, out why)) Cancel();
            }
        }
    }

    // =====================================================================
    //  Public API (used by ConstructionUI)
    // =====================================================================

    public void StartPlacement(BuildKind kind)
    {
        if (kind == Mode) { Cancel(); return; }

        string why;
        if (!CanStart(kind, out why)) { Say(why, true); return; }

        Mode = kind;
        ShowOverlay();
        Say("", false);
    }

    public void Cancel()
    {
        Mode = BuildKind.None;
        HideVisuals();
    }

    public float GetCost(BuildKind kind)
    {
        EconomyManager eco = EconomyManager.Instance;
        switch (kind)
        {
            case BuildKind.ADF:     return eco != null ? eco.adfCost : 50000f;
            case BuildKind.Bank:    return eco != null ? eco.bankCost : 20000f;
            case BuildKind.Silo:    return adv != null ? adv.siloCost : siloCostFallback;
            case BuildKind.Airbase: return airbaseCost;
        }
        return 0f;
    }

    public bool CanStart(BuildKind kind, out string reason)
    {
        reason = null;
        if (EconomyManager.Instance == null) { reason = "No EconomyManager"; return false; }

        if (kind == BuildKind.Silo && !NuclearRegistry.IsNuclear(GameState.SelectedPlayerCountryId))
        { reason = "Nuclear powers only"; return false; }

        if (GetPrefab(kind) == null) { reason = "No prefab assigned"; return false; }

        if (kind == BuildKind.Bank && bankOnCooldown)
        { reason = "Cooldown " + Mathf.CeilToInt(bankCooldownTimer) + "s"; return false; }

        float cost = GetCost(kind);
        if (EconomyManager.Instance.currentMoney < cost)
        { reason = "Need $" + cost.ToString("N0"); return false; }

        return true;
    }

    public bool TrySpend(float amount)
    {
        return EconomyManager.Instance != null && EconomyManager.Instance.TrySpendMoney(amount);
    }

    public void Say(string msg, bool error)
    {
        LastMessage = msg;
        LastMessageIsError = error;
        LastMessageTime = Time.unscaledTime;
    }

    public static string KindName(BuildKind k)
    {
        switch (k)
        {
            case BuildKind.ADF: return "ANTI-AIR DEFENSE";
            case BuildKind.Silo: return "MISSILE SILO";
            case BuildKind.Bank: return "BANK";
            case BuildKind.Airbase: return "AIR BASE";
        }
        return "";
    }

    // =====================================================================
    //  Building
    // =====================================================================

    private GameObject GetPrefab(BuildKind kind)
    {
        switch (kind)
        {
            case BuildKind.ADF:     return adfPrefab != null ? adfPrefab : (adv != null ? adv.adfPrefab : null);
            case BuildKind.Silo:    return siloPrefab != null ? siloPrefab : (adv != null ? adv.siloPrefab : null);
            case BuildKind.Bank:    return bankPrefab != null ? bankPrefab : (adv != null ? adv.bankPrefab : null);
            case BuildKind.Airbase: return airbasePrefab != null ? airbasePrefab : (AIManager.Instance != null ? AIManager.Instance.airbasePrefab : null);
        }
        return null;
    }

    private bool TryBuild(Vector3 point)
    {
        string why;
        if (!CanStart(Mode, out why)) { Say(why, true); return false; }

        GameObject prefab = GetPrefab(Mode);
        float cost = GetCost(Mode);
        if (!TrySpend(cost)) { Say("Not enough funds.", true); return false; }

        GameObject go = Instantiate(prefab, point, Quaternion.identity);
        Transform parent = buildingsParent != null ? buildingsParent : (adv != null ? adv.buildingsParent : null);
        if (parent != null) go.transform.SetParent(parent);

        int pid = GameState.SelectedPlayerCountryId;
        AIManager ai = AIManager.Instance;

        switch (Mode)
        {
            case BuildKind.ADF:
            {
                AntiDefenseSystem a = go.GetComponent<AntiDefenseSystem>();
                if (a != null) { a.faction = FactionType.Player; a.SetOwner(pid); }
                break;
            }
            case BuildKind.Silo:
            {
                SiloSelection s = go.GetComponent<SiloSelection>();
                if (s != null)
                {
                    s.ownerCountryId = pid;
                    s.faction = FactionType.Player;
                    s.missileCount = 0;                // empty silo - missiles come from the Nuclear Program
                    s.RefreshOwnership();
                    if (ai != null && !ai.playerSilos.Contains(s)) ai.playerSilos.Add(s);
                }
                break;
            }
            case BuildKind.Bank:
            {
                BankBuilding b = go.GetComponent<BankBuilding>();
                if (b != null) { b.faction = FactionType.Player; b.SetOwner(pid); }

                banksPlaced++;
                int maxBanks = adv != null ? adv.maxBanksPerWindow : maxBanksPerWindow;
                if (banksPlaced >= maxBanks)
                {
                    bankOnCooldown = true;
                    bankCooldownTimer = adv != null ? adv.bankCooldownDuration : bankCooldownDuration;
                }
                break;
            }
            case BuildKind.Airbase:
            {
                AirforceBase ab = go.GetComponent<AirforceBase>();
                if (ab != null)
                {
                    ab.faction = FactionType.Player;
                    ab.SetOwner(pid);
                    ab.planeCount = 0;                 // planes are produced from the Airforce UI
                    ab.UpdateFloatingText();
                    if (ai != null && !ai.playerAirbases.Contains(ab)) ai.playerAirbases.Add(ab);
                }
                break;
            }
        }

        Say(KindName(Mode) + " constructed  (-$" + cost.ToString("N0") + ")", false);

        // MULTIPLAYER: show this building on every other machine.
        if (MultiplayerWorldSync.Instance != null)
            MultiplayerWorldSync.Instance.NotifyBuilding((int)Mode, point, pid);

        return true;
    }

    /// <summary>MULTIPLAYER: spawn a building another human built. No funds, cooldowns or local-player lists.</summary>
    public void SpawnRemoteBuilding(BuildKind kind, Vector3 point, int ownerId)
    {
        GameObject prefab = GetPrefab(kind);
        if (prefab == null) return;

        GameObject go = Instantiate(prefab, point, Quaternion.identity);
        Transform parent = buildingsParent != null ? buildingsParent : (adv != null ? adv.buildingsParent : null);
        if (parent != null) go.transform.SetParent(parent);

        // Same faction rule TroopUnit.FindFactionByCountryId uses for remote humans.
        FactionType faction = FactionType.Player;
        if (AIManager.Instance != null)
        {
            AICountry owner = AIManager.Instance.GetAICountryById(ownerId);
            if (owner != null) faction = owner.faction;
        }

        switch (kind)
        {
            case BuildKind.ADF:
            {
                AntiDefenseSystem a = go.GetComponent<AntiDefenseSystem>();
                if (a != null) { a.faction = faction; a.SetOwner(ownerId); }
                break;
            }
            case BuildKind.Silo:
            {
                SiloSelection s = go.GetComponent<SiloSelection>();
                if (s != null)
                {
                    s.ownerCountryId = ownerId;
                    s.faction = faction;
                    s.missileCount = 0;
                    s.RefreshOwnership();
                }
                break;
            }
            case BuildKind.Bank:
            {
                BankBuilding b = go.GetComponent<BankBuilding>();
                if (b != null) { b.faction = faction; b.SetOwner(ownerId); }
                break;
            }
            case BuildKind.Airbase:
            {
                AirforceBase ab = go.GetComponent<AirforceBase>();
                if (ab != null)
                {
                    ab.faction = faction;
                    ab.SetOwner(ownerId);
                    ab.planeCount = 0;
                    ab.UpdateFloatingText();
                }
                break;
            }
        }
    }

    // =====================================================================
    //  Map picking
    // =====================================================================

    private bool TryGetMapPoint(out Vector3 point)
    {
        point = Vector3.zero;
        if (cam == null || provinceSelector == null) return false;
        Collider mapCol = provinceSelector.GetComponent<Collider>();
        if (mapCol == null) return false;

        Ray ray = cam.ScreenPointToRay(Input.mousePosition);
        RaycastHit[] hits = Physics.RaycastAll(ray, Mathf.Infinity);
        for (int i = 0; i < hits.Length; i++)
        {
            if (hits[i].collider == mapCol) { point = hits[i].point; return true; }
        }
        return false;
    }

    // =====================================================================
    //  Green territory overlay (Terrain-Conforming Mesh)
    // =====================================================================

    private Shader FindFlatShader()
    {
        string[] names = { "Sprites/Default", "Unlit/Transparent", "UI/Default" };
        for (int i = 0; i < names.Length; i++)
        {
            Shader s = Shader.Find(names[i]);
            if (s != null) return s;
        }
        return null;
    }

    private void EnsureOverlayObject()
    {
        if (overlayObj != null) return;

        overlayObj = new GameObject("PlacementTerritoryOverlay");
        overlayObj.layer = 2; // Ignore Raycast

        overlayMeshFilter = overlayObj.AddComponent<MeshFilter>();
        overlayMeshRenderer = overlayObj.AddComponent<MeshRenderer>();

        overlayMeshRenderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        overlayMeshRenderer.receiveShadows = false;

        overlayMat = new Material(FindFlatShader());
        overlayMeshRenderer.sharedMaterial = overlayMat;
        overlayObj.SetActive(false);
    }

    private void ShowOverlay()
    {
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector == null) return;
        Collider mapCol = provinceSelector.GetComponent<Collider>();
        if (mapCol == null) return;

        EnsureOverlayObject();

        int pid = GameState.SelectedPlayerCountryId;
        Texture2D tex;
        if (overlayCache.TryGetValue(pid, out tex) && tex != null)
        {
            overlayMat.mainTexture = tex;
            overlayObj.SetActive(true);
        }
        else if (overlayBuildingFor != pid)
        {
            Say("Mapping territory to terrain...", false);
            StartCoroutine(BuildOverlayTextureAndMesh(pid));
        }
    }

    private IEnumerator BuildOverlayTextureAndMesh(int countryId)
    {
        overlayBuildingFor = countryId;

        Collider mapCol = provinceSelector != null ? provinceSelector.GetComponent<Collider>() : null;
        Bounds b = mapCol != null ? mapCol.bounds : new Bounds(Vector3.zero, Vector3.one * 1000f);

        Texture2D map = provinceSelector.provinceMap;
        int W = map.width, H = map.height;
        int step = Mathf.Max(1, Mathf.CeilToInt(W / (float)maxOverlayWidth));
        int w = W / step, h = H / step;

        bool[] mask = new bool[w * h];
        int rowsPerFrame = Mathf.Max(8, 200000 / Mathf.Max(1, w));

        for (int y = 0; y < h; y++)
        {
            for (int x = 0; x < w; x++)
                mask[y * w + x] = provinceSelector.GetCountryIdAtPixel(x * step, y * step) == countryId;

            if (y % rowsPerFrame == 0) yield return null;
        }

        // 1-pixel border = inside pixels that touch an outside pixel
        List<int> border = new List<int>();
        for (int y = 0; y < h; y++)
        {
            for (int x = 0; x < w; x++)
            {
                int i = y * w + x;
                if (!mask[i]) continue;
                bool edge = x == 0 || y == 0 || x == w - 1 || y == h - 1
                            || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w];
                if (edge) border.Add(i);
            }
            if (y % (rowsPerFrame * 2) == 0) yield return null;
        }

        // thicken inwards
        bool[] thick = new bool[w * h];
        int t = Mathf.Max(1, borderThickness);
        for (int n = 0; n < border.Count; n++)
        {
            int bx = border[n] % w, by = border[n] / w;
            for (int dy = -t; dy <= t; dy++)
            {
                int yy = by + dy;
                if (yy < 0 || yy >= h) continue;
                for (int dx = -t; dx <= t; dx++)
                {
                    int xx = bx + dx;
                    if (xx < 0 || xx >= w) continue;
                    int j = yy * w + xx;
                    if (mask[j]) thick[j] = true;
                }
            }
            if (n % 60000 == 0) yield return null;
        }

        Color32 fill = fillColor, line = borderColor;
        Color32 clear = new Color32(fill.r, fill.g, fill.b, 0);      // same rgb, alpha 0 -> no dark fringe
        Color32[] pixels = new Color32[w * h];
        for (int i = 0; i < pixels.Length; i++)
            pixels[i] = !mask[i] ? clear : (thick[i] ? line : fill);

        Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
        tex.wrapMode = TextureWrapMode.Clamp;
        tex.filterMode = FilterMode.Bilinear;
        tex.SetPixels32(pixels);
        tex.Apply();

        overlayCache[countryId] = tex;

        // ---- Generate Terrain-Conforming Grid Mesh ----
        int resX = 64;
        int resZ = 64;
        int vCount = (resX + 1) * (resZ + 1);
        Vector3[] verts = new Vector3[vCount];
        Vector2[] uvs = new Vector2[vCount];

        float minX = b.min.x, maxX = b.max.x;
        float minZ = b.min.z, maxZ = b.max.z;

        int vertIdx = 0;
        for (int z = 0; z <= resZ; z++)
        {
            float vNorm = (float)z / resZ;
            float zWorld = Mathf.Lerp(minZ, maxZ, vNorm);
            for (int x = 0; x <= resX; x++)
            {
                float uNorm = (float)x / resX;
                float xWorld = Mathf.Lerp(minX, maxX, uNorm);

                Vector3 pos = new Vector3(xWorld, b.center.y, zWorld);
                if (mapCol != null)
                {
                    Ray ray = new Ray(new Vector3(xWorld, b.max.y + 100f, zWorld), Vector3.down);
                    if (mapCol.Raycast(ray, out RaycastHit hit, 300f))
                    {
                        pos = hit.point + hit.normal * overlayHeight;
                    }
                }
                verts[vertIdx] = pos;
                uvs[vertIdx] = new Vector2(uNorm, vNorm);
                vertIdx++;
            }
            if (z % 8 == 0) yield return null;
        }

        int[] triangles = new int[resX * resZ * 6];
        int triIdx = 0;
        for (int z = 0; z < resZ; z++)
        {
            for (int x = 0; x < resX; x++)
            {
                int i0 = z * (resX + 1) + x;
                int i1 = (z + 1) * (resX + 1) + x;
                int i2 = z * (resX + 1) + (x + 1);
                int i3 = (z + 1) * (resX + 1) + (x + 1);

                triangles[triIdx++] = i0;
                triangles[triIdx++] = i1;
                triangles[triIdx++] = i2;

                triangles[triIdx++] = i2;
                triangles[triIdx++] = i1;
                triangles[triIdx++] = i3;
            }
        }

        Mesh mesh = new Mesh();
        mesh.vertices = verts;
        mesh.uv = uvs;
        mesh.triangles = triangles;
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();

        overlayMeshFilter.sharedMesh = mesh;
        overlayBuildingFor = -1;

        if (Mode != BuildKind.None && countryId == GameState.SelectedPlayerCountryId)
        {
            overlayMat.mainTexture = tex;
            overlayObj.SetActive(true);
            Say("", false);
        }
    }

    private void PulseOverlay()
    {
        if (overlayObj == null || !overlayObj.activeSelf || overlayMat == null) return;
        if (!overlayMat.HasProperty("_Color")) return;
        float a = Mathf.Lerp(0.7f, 1f, (Mathf.Sin(Time.unscaledTime * 3f) + 1f) * 0.5f);
        overlayMat.color = new Color(1f, 1f, 1f, a);
    }

    private void ClearOverlayCache()
    {
        foreach (var kv in overlayCache) if (kv.Value != null) Destroy(kv.Value);
        overlayCache.Clear();
        if (overlayObj != null) overlayObj.SetActive(false);
    }

    // =====================================================================
    //  Ghost marker (green = valid, red = outside your territory)
    // =====================================================================

    private void EnsureGhost()
    {
        if (ghost != null) return;

        ghost = GameObject.CreatePrimitive(PrimitiveType.Sphere);
        ghost.name = "PlacementGhost";
        ghost.layer = 2;
        Collider c = ghost.GetComponent<Collider>();
        if (c != null) Destroy(c);
        ghost.transform.localScale = Vector3.one * ghostSize;
        ghostMat = new Material(FindFlatShader());
        ghost.GetComponent<MeshRenderer>().sharedMaterial = ghostMat;

        GameObject ringObj = new GameObject("RangeRing");
        ringObj.transform.SetParent(ghost.transform, false);
        ringLine = ringObj.AddComponent<LineRenderer>();
        ringLine.useWorldSpace = true;
        ringLine.loop = true;
        ringLine.positionCount = 48;
        ringLine.startWidth = ringLine.endWidth = 0.4f;
        ringLine.sharedMaterial = new Material(FindFlatShader());
        ghost.SetActive(false);
    }

    private void UpdateGhost(bool onMap, Vector3 p, bool valid)
    {
        EnsureGhost();
        ghost.SetActive(onMap);
        if (!onMap) return;

        ghost.transform.position = p + Vector3.up * (ghostSize * 0.5f);
        ghost.transform.localScale = Vector3.one * ghostSize;

        Color col = valid ? new Color(0.2f, 1f, 0.3f, 0.9f) : new Color(1f, 0.25f, 0.2f, 0.9f);
        ghostMat.color = col;

        bool ring = Mode == BuildKind.ADF;
        ringLine.gameObject.SetActive(ring);
        if (ring)
        {
            float radius = 50f;
            GameObject prefab = GetPrefab(BuildKind.ADF);
            if (prefab != null)
            {
                AntiDefenseSystem a = prefab.GetComponent<AntiDefenseSystem>();
                if (a != null) radius = a.protectionRadius;
            }
            ringLine.sharedMaterial.color = col;
            for (int i = 0; i < 48; i++)
            {
                float ang = (i / 48f) * Mathf.PI * 2f;
                ringLine.SetPosition(i, p + new Vector3(Mathf.Cos(ang) * radius, 0.4f, Mathf.Sin(ang) * radius));
            }
        }
    }

    private void HideVisuals()
    {
        if (overlayObj != null && overlayObj.activeSelf) overlayObj.SetActive(false);
        if (ghost != null && ghost.activeSelf) ghost.SetActive(false);
    }

    // =====================================================================
    //  Ownership sync for banks / ADFs / airbases (silos are synced by NuclearProgramManager)
    // =====================================================================

    public void RefreshAllOwnership()
    {
        AirforceBase[] bases = FindObjectsOfType<AirforceBase>();
        AntiDefenseSystem[] adfs = FindObjectsOfType<AntiDefenseSystem>();
        BankBuilding[] banks = FindObjectsOfType<BankBuilding>();

        foreach (AirforceBase b in bases) if (b != null) b.RefreshOwnership();
        foreach (AntiDefenseSystem a in adfs) if (a != null) a.RefreshOwnership();
        foreach (BankBuilding k in banks) if (k != null) k.RefreshOwnership();

        AIManager ai = AIManager.Instance;
        if (ai == null) return;

        // airbases
        ai.playerAirbases.RemoveAll(b => b == null || !b.IsPlayerOwned);
        foreach (AirforceBase b in bases)
            if (b != null && b.IsPlayerOwned && !ai.playerAirbases.Contains(b)) ai.playerAirbases.Add(b);

        foreach (AICountry c in ai.aiCountries)
        {
            if (c.ownedAirbases == null) c.ownedAirbases = new List<AirforceBase>();
            if (c.ownedADFs == null) c.ownedADFs = new List<AntiDefenseSystem>();
            if (c.ownedBanks == null) c.ownedBanks = new List<BankBuilding>();

            c.ownedAirbases.RemoveAll(b => b == null || (b.ownerCountryId >= 0 && b.ownerCountryId != c.countryId));
            c.ownedADFs.RemoveAll(a => a == null || (a.ownerCountryId >= 0 && a.ownerCountryId != c.countryId));
            c.ownedBanks.RemoveAll(k => k == null || (k.ownerCountryId >= 0 && k.ownerCountryId != c.countryId));
        }

        foreach (AirforceBase b in bases)
        {
            if (b == null || b.IsPlayerOwned || b.ownerCountryId < 0) continue;
            AICountry c = ai.GetAICountryById(b.ownerCountryId);
            if (c != null && !c.ownedAirbases.Contains(b)) c.ownedAirbases.Add(b);
        }
        foreach (AntiDefenseSystem a in adfs)
        {
            if (a == null || a.IsPlayerOwned || a.ownerCountryId < 0) continue;
            AICountry c = ai.GetAICountryById(a.ownerCountryId);
            if (c != null && !c.ownedADFs.Contains(a)) c.ownedADFs.Add(a);
        }
        foreach (BankBuilding k in banks)
        {
            if (k == null || k.IsPlayerOwned || k.ownerCountryId < 0) continue;
            AICountry c = ai.GetAICountryById(k.ownerCountryId);
            if (c != null && !c.ownedBanks.Contains(k)) c.ownedBanks.Add(k);
        }
    }
}