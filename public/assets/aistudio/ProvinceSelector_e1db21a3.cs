using UnityEngine;
using UnityEngine.UI;
using System.Collections.Generic;
using System.IO;

public partial class ProvinceSelector : MonoBehaviour
{
    private bool mapNeedsUpdate = false;
    [Header("Camera & Visuals")]
    public Camera cam;
    public Material highlightMaterial;
    public Texture2D provinceMap;
    public CountryManager countryManager;

    [Range(0f, 1f)]
    public float countryAlpha = 0.9f;

    [Header("Country Outline Settings")]
    public bool showOutlines = true;
    public Color outlineColor = new Color(0.1f, 0.1f, 0.1f, 1f);
    public Color highlightOutlineColor = Color.yellow;

    [Header("Civil War Border Shape")]
    [Tooltip("Frequency of the border wobble. Lower = long, sweeping bends. Higher = tighter, busier wiggles.")]
    public float civilWarBorderWarpScale = 0.02f;
    [Tooltip("How far the border gets pushed by the warp, as a FRACTION of the noise wavelength (~1/civilWarBorderWarpScale pixels) — NOT of territory size, so the same value looks right whether you're splitting Nigeria or Russia. Keep this under ~0.4: going much higher than that makes the displacement fold back on itself and produces speckle/islands instead of a smooth wavy line. 0 = perfectly straight Voronoi edges.")]
    public float civilWarBorderWarpStrength = 0.28f;
    [Tooltip("Noise octaves used for the warp. 1 = simple single-frequency wobble. 3-4 = more organic, multi-scale wiggling (big bends plus small jagged bits), closer to a real hand-drawn border.")]
    public int civilWarBorderWarpOctaves = 3;
    [Tooltip("Every uprising gets AT LEAST this many fresh divisions on top of whatever existing troops it inherited, so it's never stuck with nothing to fight with.")]
    public int civilWarStartingDivisionsPerFaction = 3;

    [Header("UI Selection & Game UI Panels")]
    public GameObject selectionPanel;
    public GameObject gameplayUIPanel;
    public Text countryIdText;
    public InputField countryNameInput;
    public InputField countryIdInput;
    public Button applyButton;
    public Button playAsCountryButton;

    public WorldData worldData;
    public Dictionary<int, Color> countryColors = new Dictionary<int, Color>();
    public Dictionary<int, int> provinceHashToCountryId = new Dictionary<int, int>();
    public Dictionary<int, List<Vector2Int>> countryPixelsCache = new Dictionary<int, List<Vector2Int>>();
    public Dictionary<int, HashSet<int>> countryBorderIndices = new Dictionary<int, HashSet<int>>();

    private Color32[] provinceMapPixels;
    private Color32[] countryMapPixels;
    private Texture2D countryMapTexture;

    private int[] pixelOwnerOverrides;
    private int[] basePixelOwners;

    private int mapWidth;
    private int mapHeight;

    private int selectedCountryId = -1;
    private int previousSelectedCountryId = -1;
    private string jsonFilePath;

    public int OwnershipVersion { get; private set; }
    public int MapWidth { get { return mapWidth; } }
    public int MapHeight { get { return mapHeight; } }
    public Text playAsButtonText;
    public int CurrentInspectedCountryId { get; private set; } = -1;

    private Dictionary<int, Color32> activeModeColors;
    private Color32 activeModeDefault;
    private List<Vector2Int> activeModeMarkers = new List<Vector2Int>();
    private Color32 activeModeMarkerColor;
    private int activeModeMarkerRadius = 6;
    private bool[] outlineMask;
    public bool HasColorMode { get { return activeModeColors != null; } }

    private Collider mapColliderCache;
    private Bounds cachedMapBounds;
    private float nextBoundsRefreshTime = -1f;
    private float nextTextureApplyTime = 0f;
    private const float TextureApplyInterval = 0.12f;

    private Collider MapCollider
    {
        get
        {
            if (mapColliderCache == null)
            {
                mapColliderCache = GetComponent<Collider>();
                nextBoundsRefreshTime = -1f;
            }
            return mapColliderCache;
        }
    }

    private Bounds GetCachedMapBounds()
    {
        Collider col = MapCollider;
        if (col == null) return default;
        if (Time.unscaledTime >= nextBoundsRefreshTime)
        {
            cachedMapBounds = col.bounds;
            nextBoundsRefreshTime = Time.unscaledTime + 2.0f;
        }
        return cachedMapBounds;
    }

    void Start()
    {
        jsonFilePath = Path.Combine(Application.dataPath, "Resources/countries.json");

        if (applyButton != null)
            applyButton.onClick.AddListener(OnApplyButtonClicked);

        if (playAsCountryButton != null)
            playAsCountryButton.onClick.AddListener(OnPlayAsCountryClicked);

        if (provinceMap == null) return;

        mapWidth = provinceMap.width;
        mapHeight = provinceMap.height;

        provinceMapPixels = provinceMap.GetPixels32();
        countryMapPixels = new Color32[provinceMapPixels.Length];
        pixelOwnerOverrides = new int[provinceMapPixels.Length];
        basePixelOwners = new int[provinceMapPixels.Length];

        for (int i = 0; i < pixelOwnerOverrides.Length; i++)
        {
            pixelOwnerOverrides[i] = -1;
            basePixelOwners[i] = -1;
            countryMapPixels[i] = new Color32(0, 0, 0, 0);
        }

        countryMapTexture = new Texture2D(mapWidth, mapHeight, TextureFormat.RGBA32, false);
        countryMapTexture.filterMode = FilterMode.Point;

        if (highlightMaterial != null)
        {
            highlightMaterial.SetTexture("_CountryMap", countryMapTexture);
            highlightMaterial.SetColor("_TargetColor", Color.clear);
            highlightMaterial.SetColor("_HighlightColor", new Color(1f, 1f, 0f, 0.5f));
            highlightMaterial.SetFloat("_Tolerance", 0.01f);
            highlightMaterial.SetInt("_DisplayMode", 1);
        }

        if (countryManager == null) countryManager = FindObjectOfType<CountryManager>();
        LoadCountriesFromResources();

        // Curved 3D country names (HOI4 style). Skipped if you already placed the component yourself.
        if (FindObjectOfType<CountryLabelManager>() == null)
        {
            CountryLabelManager labels = gameObject.AddComponent<CountryLabelManager>();
            labels.provinceSelector = this;
            labels.cam = cam;
        }

        bool inMultiplayer = MultiplayerCountryAssigner.IsMultiplayerSession;
        if (selectionPanel != null) selectionPanel.SetActive(!inMultiplayer);
        if (gameplayUIPanel != null) gameplayUIPanel.SetActive(inMultiplayer);
    }

  public void OnPlayAsCountryClicked()
    {
        if (selectedCountryId == -1) return;

        CountryData data = (worldData != null && worldData.countries != null) ? worldData.countries.Find(c => c.id == selectedCountryId) : null;
        string countryName = (data != null && !string.IsNullOrEmpty(data.name)) ? data.name : GetFallbackCountryName(selectedCountryId);

        // --- HANDLED BY EXCLUSIVE TROOP SYSTEM ---
        if (ExclusiveTroopSystem.Instance != null)
        {
            ExclusiveTroopSystem.Instance.StartGameWithCountry(selectedCountryId, countryName);
        }
        else
        {
            GameState.SelectedPlayerCountryId = selectedCountryId;
            GameState.SelectedPlayerCountryName = countryName;
            GameSessionManager.ApplySelection();
        }
        // ------------------------------------------

      bool inMultiplayer = MultiplayerCountryAssigner.IsMultiplayerSession ||
            (NuclearMultiplayerManager.Instance != null &&
             Unity.Netcode.NetworkManager.Singleton != null &&
             (Unity.Netcode.NetworkManager.Singleton.IsClient || Unity.Netcode.NetworkManager.Singleton.IsServer));

        if (inMultiplayer && FindObjectOfType<MultiplayerCountryAssigner>() == null)
        {
            GameObject mpBootstrap = new GameObject("MultiplayerBootstrap");
            mpBootstrap.AddComponent<MultiplayerCountryAssigner>();
        }

        if (selectionPanel != null) selectionPanel.SetActive(!inMultiplayer);
        if (gameplayUIPanel != null) gameplayUIPanel.SetActive(inMultiplayer);

        CenterCameraOnPlayerCountry(selectedCountryId, Camera.main, GetComponent<Collider>());
    }

    public void CenterCameraOnPlayerCountry(int countryId, Camera targetCam, Collider mapCollider)
    {
        Vector3? playerPoint = GetRandomWorldPointInCountry(countryId, mapCollider);
        if (playerPoint.HasValue && targetCam != null)
        {
            Vector3 newPos = new Vector3(playerPoint.Value.x, targetCam.transform.position.y, playerPoint.Value.z - 10f);
            targetCam.transform.position = newPos;
        }
    }

    void Update()
    {
        if (Input.GetMouseButtonDown(0))
        {
            if (UnityEngine.EventSystems.EventSystem.current != null &&
                UnityEngine.EventSystems.EventSystem.current.IsPointerOverGameObject())
                return;

            Ray ray = cam != null ? cam.ScreenPointToRay(Input.mousePosition) : Camera.main.ScreenPointToRay(Input.mousePosition);
            if (Physics.Raycast(ray, out RaycastHit hit))
            {
                if (hit.collider != MapCollider) return;

                int x = Mathf.Clamp(Mathf.FloorToInt(hit.textureCoord.x * mapWidth), 0, mapWidth - 1);
                int y = Mathf.Clamp(Mathf.FloorToInt(hit.textureCoord.y * mapHeight), 0, mapHeight - 1);

                int clickedCountryId = GetCountryIdAtPixel(x, y);

                if (clickedCountryId != -1)
                {
                    SelectCountry(clickedCountryId);
                }

               bool gameStarted = (ExclusiveTroopSystem.Instance != null && ExclusiveTroopSystem.Instance.gameHasStarted)
                    || MultiplayerCountryAssigner.IsMultiplayerSession;
                if (!gameStarted)
                {
                    UpdateTroopVisibilityForSelection(clickedCountryId);
                }
            }
        }
    }

    public void UpdateTroopVisibilityForSelection(int inspectedCountryId)
    {
        CurrentInspectedCountryId = inspectedCountryId;

        foreach (TroopUnit troop in TroopUnit.AllActiveTroops)
        {
            if (troop == null) continue;

            if (troop.ownerCountryId == GameState.SelectedPlayerCountryId)
            {
                troop.SetVisibility(true);
            }
            else
            {
                bool isInspected = (troop.ownerCountryId == inspectedCountryId);
                troop.SetVisibility(isInspected);
            }
        }
    }

    void LateUpdate()
    {
        if (mapNeedsUpdate && countryMapTexture != null && Time.unscaledTime >= nextTextureApplyTime)
        {
            nextTextureApplyTime = Time.unscaledTime + TextureApplyInterval;
            countryMapTexture.SetPixels32(countryMapPixels);
            countryMapTexture.Apply(false);
            mapNeedsUpdate = false;
        }
    }

 private void SelectCountry(int countryId)
    {
        bool inMultiplayer = MultiplayerCountryAssigner.IsMultiplayerSession;
        if (!inMultiplayer && selectionPanel != null && !selectionPanel.activeSelf && (gameplayUIPanel == null || !gameplayUIPanel.activeSelf))
            selectionPanel.SetActive(true);
        previousSelectedCountryId = selectedCountryId;
        selectedCountryId = countryId;
        CurrentInspectedCountryId = countryId; // Track inspected country
        
        if (worldData == null) worldData = new WorldData();
        if (worldData.countries == null) worldData.countries = new List<CountryData>();

        CountryData data = worldData.countries.Find(c => c.id == countryId);
        string countryName = (data != null && !string.IsNullOrEmpty(data.name)) ? data.name : GetFallbackCountryName(countryId);

        LiveIntelligenceFetcher intelFetcher = FindObjectOfType<LiveIntelligenceFetcher>();
        if (intelFetcher != null)
        {
            intelFetcher.FetchData(countryName);
        }

        if (playAsButtonText != null)
        {
            playAsButtonText.text = $"Play as:\n{countryName}";
        }

       if (!MultiplayerCountryAssigner.IsMultiplayerSession && selectionPanel != null && !selectionPanel.activeSelf && (gameplayUIPanel == null || !gameplayUIPanel.activeSelf))
            selectionPanel.SetActive(true);

        if (countryNameInput != null) 
            countryNameInput.text = countryName;

        if (countryIdInput != null) 
            countryIdInput.text = countryId.ToString();

        UpdateUIDisplayText(countryName, countryId);

        // Selection outline updates on every click, in or out of game.
        HighlightCountryOutline(previousSelectedCountryId, selectedCountryId);

       bool gameStarted = (ExclusiveTroopSystem.Instance != null && ExclusiveTroopSystem.Instance.gameHasStarted)
            || MultiplayerCountryAssigner.IsMultiplayerSession;
        if (!gameStarted)
        {
            // --- 1. INSTANT HUD FLAG SWITCH DURING SELECTION (pre-game only) ---
            GameState.SelectedPlayerCountryName = countryName;
            if (PlayerHUDManager.Instance != null)
            {
                PlayerHUDManager.Instance.RefreshHUD();
            }

            // --- 2. INSTANT TROOP PREVIEW ON 3D MAP (pre-game only) ---
            if (ExclusiveTroopSystem.Instance != null)
            {
                ExclusiveTroopSystem.Instance.ShowTroopsForCountry(countryId);
            }
        }
    }
    private void HighlightCountryOutline(int oldId, int newId)
    {
        bool textureUpdated = false;

        if (oldId != -1 && countryBorderIndices.TryGetValue(oldId, out var oldBorders))
        {
            Color32 normOutline = (Color32)outlineColor;
            foreach (int pixelIndex in oldBorders)
            {
                countryMapPixels[pixelIndex] = normOutline;
            }
            textureUpdated = true;
        }

        if (newId != -1 && countryBorderIndices.TryGetValue(newId, out var newBorders))
        {
            Color32 highOutline = (Color32)highlightOutlineColor;
            foreach (int pixelIndex in newBorders)
            {
                countryMapPixels[pixelIndex] = highOutline;
            }
            textureUpdated = true;
        }

        if (textureUpdated)
        {
            countryMapTexture.SetPixels32(countryMapPixels);
            countryMapTexture.Apply(false);
        }
    }

    private void UpdateUIDisplayText(CountryData data)
    {
        if (countryIdText != null)
        {
            countryIdText.text = $"Selected: {data.name} (ID: {data.id})";
        }
    }

    public void OnApplyButtonClicked()
    {
        if (selectedCountryId == -1) return;

        CountryData data = worldData.countries.Find(c => c.id == selectedCountryId);
        if (data == null) return;

        string newName = countryNameInput.text;
        if (int.TryParse(countryIdInput.text, out int newId))
        {
            if (newId != data.id)
            {
                ReassignCountryID(data.id, newId);
                data.id = newId;
                selectedCountryId = newId;
            }

            data.name = newName;
            SaveCountriesToJson();
            RebuildEntireMapVisuals();
            UpdateUIDisplayText(data);
        }

        if (UnityEngine.EventSystems.EventSystem.current != null)
        {
            UnityEngine.EventSystems.EventSystem.current.SetSelectedGameObject(null);
        }
    }

    private void ReassignCountryID(int oldId, int newId)
    {
        if (countryColors.ContainsKey(oldId))
        {
            Color c = countryColors[oldId];
            countryColors.Remove(oldId);
            countryColors[newId] = c;
        }

        List<int> keysToUpdate = new List<int>();
        foreach (var kvp in provinceHashToCountryId)
        {
            if (kvp.Value == oldId)
                keysToUpdate.Add(kvp.Key);
        }

        foreach (int key in keysToUpdate)
        {
            provinceHashToCountryId[key] = newId;
        }
    }

    public void LoadCountriesFromResources()
    {
        string jsonText = "";

        if (File.Exists(jsonFilePath))
        {
            jsonText = File.ReadAllText(jsonFilePath);
        }
        else
        {
            TextAsset jsonFile = Resources.Load<TextAsset>("countries");
            if (jsonFile != null) jsonText = jsonFile.text;
        }

        if (string.IsNullOrEmpty(jsonText)) return;

        worldData = JsonUtility.FromJson<WorldData>(jsonText);
        if (worldData == null) worldData = new WorldData();
        if (worldData.countries == null) worldData.countries = new List<CountryData>();

        countryColors.Clear();
        provinceHashToCountryId.Clear();

        foreach (CountryData cd in worldData.countries)
        {
            countryColors[cd.id] = new Color(cd.color.x, cd.color.y, cd.color.z, 1f);
            foreach (Vector3 prov in cd.provinces)
            {
                provinceHashToCountryId[GetColorHash(prov.x, prov.y, prov.z)] = cd.id;
            }
        }
        RebuildEntireMapVisuals();
    }

    public void SaveCountriesToJson()
    {
        if (worldData == null) return;

        string updatedJson = JsonUtility.ToJson(worldData, true);
        File.WriteAllText(jsonFilePath, updatedJson);

#if UNITY_EDITOR
        UnityEditor.AssetDatabase.Refresh();
#endif
    }

    public void RebuildEntireMapVisuals()
    {
        countryPixelsCache.Clear();

        for (int i = 0; i < provinceMapPixels.Length; i++)
        {
            Color32 mapPixel = provinceMapPixels[i];
            int hash = GetColorHash(mapPixel.r / 255f, mapPixel.g / 255f, mapPixel.b / 255f);
            basePixelOwners[i] = provinceHashToCountryId.TryGetValue(hash, out int countryId) ? countryId : -1;
        }

        FillOwnershipHoles();

        for (int i = 0; i < countryMapPixels.Length; i++)
        {
            int owner = pixelOwnerOverrides[i] != -1 ? pixelOwnerOverrides[i] : basePixelOwners[i];
            if (owner != -1 && countryColors.TryGetValue(owner, out Color c))
            {
                countryMapPixels[i] = new Color32((byte)(c.r * 255), (byte)(c.g * 255), (byte)(c.b * 255), (byte)(countryAlpha * 255));
            }
            else
            {
                countryMapPixels[i] = new Color32(0, 0, 0, 0);
            }
        }

        for (int y = 0; y < mapHeight; y++)
        {
            for (int x = 0; x < mapWidth; x++)
            {
                int ownerId = GetCountryIdAtPixel(x, y);
                if (ownerId != -1)
                {
                    if (!countryPixelsCache.ContainsKey(ownerId))
                        countryPixelsCache[ownerId] = new List<Vector2Int>();
                    countryPixelsCache[ownerId].Add(new Vector2Int(x, y));
                }
            }
        }

        if (showOutlines)
        {
            GenerateCountryOutlines();
            ApplyOutlinesToPixels();
        }
        else
        {
            outlineMask = null;
        }

        OwnershipVersion++;
        if (activeModeColors != null) RepaintAllPixels();

        countryMapTexture.SetPixels32(countryMapPixels);
        countryMapTexture.Apply(false);
    }

    private void FillOwnershipHoles()
    {
        int n = basePixelOwners.Length;
        int[] patched = new int[n];
        int[] temp = new int[n];
        System.Array.Copy(basePixelOwners, patched, n);
        System.Array.Copy(basePixelOwners, temp, n);

        for (int pass = 0; pass < 3; pass++)
        {
            for (int y = 1; y < mapHeight - 1; y++)
            {
                int rowOffset = y * mapWidth;
                for (int x = 1; x < mapWidth - 1; x++)
                {
                    int index = rowOffset + x;
                    int cur = patched[index];
                    if (cur != -1)
                    {
                        temp[index] = cur;
                        continue;
                    }

                    // Zero-allocation 4-neighbor majority vote (identical tie-break order: -x, +x, -y, +y)
                    int n0 = patched[index - 1];
                    int n1 = patched[index + 1];
                    int n2 = patched[index - mapWidth];
                    int n3 = patched[index + mapWidth];

                    int landCount = (n0 != -1 ? 1 : 0) + (n1 != -1 ? 1 : 0) + (n2 != -1 ? 1 : 0) + (n3 != -1 ? 1 : 0);
                    if (landCount < 2)
                    {
                        temp[index] = -1;
                        continue;
                    }

                    int bestOwner = -1;
                    int maxC = 0;

                    if (n0 != -1)
                    {
                        int c = 1 + (n1 == n0 ? 1 : 0) + (n2 == n0 ? 1 : 0) + (n3 == n0 ? 1 : 0);
                        maxC = c; bestOwner = n0;
                    }
                    if (n1 != -1 && n1 != n0)
                    {
                        int c = 1 + (n2 == n1 ? 1 : 0) + (n3 == n1 ? 1 : 0);
                        if (c > maxC) { maxC = c; bestOwner = n1; }
                    }
                    if (n2 != -1 && n2 != n0 && n2 != n1)
                    {
                        int c = 1 + (n3 == n2 ? 1 : 0);
                        if (c > maxC) { maxC = c; bestOwner = n2; }
                    }
                    if (n3 != -1 && n3 != n0 && n3 != n1 && n3 != n2)
                    {
                        if (1 > maxC) { bestOwner = n3; }
                    }

                    temp[index] = bestOwner;
                }
            }

            // Swap buffers cleanly without allocating
            int[] swap = patched;
            patched = temp;
            temp = swap;
        }

        basePixelOwners = patched;
    }

    private void GenerateCountryOutlines()
    {
        countryBorderIndices.Clear();
        outlineMask = new bool[mapWidth * mapHeight];

        int[] dx = { -1, 1, 0, 0 };
        int[] dy = { 0, 0, -1, 1 };

        for (int y = 0; y < mapHeight; y++)
        {
            for (int x = 0; x < mapWidth; x++)
            {
                int ownerId = GetCountryIdAtPixel(x, y);
                if (ownerId == -1) continue;

                bool isBorder = false;

                for (int i = 0; i < 4; i++)
                {
                    int nx = x + dx[i];
                    int ny = y + dy[i];

                    if (nx >= 0 && nx < mapWidth && ny >= 0 && ny < mapHeight)
                    {
                        int neighborOwner = GetCountryIdAtPixel(nx, ny);
                        if (neighborOwner != ownerId)
                        {
                            isBorder = true;
                            break;
                        }
                    }
                    else
                    {
                        isBorder = true;
                        break;
                    }
                }

                if (isBorder)
                {
                    if (!countryBorderIndices.ContainsKey(ownerId))
                        countryBorderIndices[ownerId] = new HashSet<int>();

                    int index = y * mapWidth + x;
                    countryBorderIndices[ownerId].Add(index);
                    outlineMask[index] = true;
                }
            }
        }
    }

    private void ApplyOutlinesToPixels()
    {
        Color32 normOutline = (Color32)outlineColor;
        Color32 highOutline = (Color32)highlightOutlineColor;

        foreach (var kvp in countryBorderIndices)
        {
            int countryId = kvp.Key;
            Color32 activeColor = (countryId == selectedCountryId) ? highOutline : normOutline;

            foreach (int index in kvp.Value)
            {
                countryMapPixels[index] = activeColor;
            }
        }
    }

    public int GetCountryIdAtPixel(int x, int y)
    {
        if (pixelOwnerOverrides == null || x < 0 || y < 0 || x >= mapWidth || y >= mapHeight) return -1;
        int index = y * mapWidth + x;
        if (pixelOwnerOverrides[index] != -1) return pixelOwnerOverrides[index];
        return basePixelOwners[index];
    }

    public Vector3? GetRandomWorldPointInCountry(int countryId, Collider worldMapCollider)
    {
        if (countryPixelsCache.TryGetValue(countryId, out var pixels) && pixels.Count > 0)
        {
            Vector2Int randomPixel = pixels[Random.Range(0, pixels.Count)];
            Bounds b = worldMapCollider.bounds;

            float u = (float)randomPixel.x / mapWidth;
            float v = (float)randomPixel.y / mapHeight;

            float worldX = Mathf.Lerp(b.min.x, b.max.x, u);
            float worldZ = Mathf.Lerp(b.min.z, b.max.z, v);

            Vector3 rayStart = new Vector3(worldX, b.max.y + 10f, worldZ);
            if (Physics.Raycast(rayStart, Vector3.down, out RaycastHit hit, b.size.y + 20f))
            {
                if (hit.collider == worldMapCollider)
                {
                    return hit.point + Vector3.up * 0.5f;
                }
            }

            return new Vector3(worldX, b.center.y, worldZ);
        }
        return null;
    }

    // Fractal Brownian motion: stacks several octaves of Perlin noise at increasing frequency
    // and decreasing amplitude. A single Mathf.PerlinNoise() call gives one smooth wave; summing
    // a few octaves gives that same big sweeping shape PLUS progressively smaller wiggles on top
    // of it, which reads as a much more organic, less obviously-generated border. Returns a
    // normalized value in roughly [0, 1].
    private static float FbmNoise(float x, float y, int octaves)
    {
        float value = 0f;
        float amplitude = 0.5f;
        float frequency = 1f;
        float maxValue = 0f;

        for (int i = 0; i < Mathf.Max(1, octaves); i++)
        {
            value += Mathf.PerlinNoise(x * frequency, y * frequency) * amplitude;
            maxValue += amplitude;
            amplitude *= 0.5f;
            frequency *= 2.1f; // non-integer multiplier avoids octaves re-aligning on the same grid
        }

        return maxValue > 0f ? value / maxValue : 0.5f;
    }

    private Vector3? GetWorldPointFromPixelList(List<Vector2Int> pixels, Collider mapCollider)
    {
        if (pixels == null || pixels.Count == 0 || mapCollider == null) return null;

        Vector2Int randomPixel = pixels[Random.Range(0, pixels.Count)];
        Bounds b = mapCollider.bounds;

        float u = (float)randomPixel.x / mapWidth;
        float v = (float)randomPixel.y / mapHeight;

        float worldX = Mathf.Lerp(b.min.x, b.max.x, u);
        float worldZ = Mathf.Lerp(b.min.z, b.max.z, v);

        Vector3 rayStart = new Vector3(worldX, b.max.y + 10f, worldZ);
        if (Physics.Raycast(rayStart, Vector3.down, out RaycastHit hit, b.size.y + 20f))
        {
            if (hit.collider == mapCollider)
            {
                return hit.point + Vector3.up * 0.5f;
            }
        }

        return new Vector3(worldX, b.center.y, worldZ);
    }

    private int GetColorHash(float r, float g, float b)
    {
        return (Mathf.RoundToInt(r * 100f) * 10000) + (Mathf.RoundToInt(g * 100f) * 100) + Mathf.RoundToInt(b * 100f);
    }

    public void SetDisplayMode(int mode) { if (highlightMaterial != null) highlightMaterial.SetInt("_DisplayMode", 1); }
    public List<Color> GetCurrentCountryProvinces() { return new List<Color>(); }

    public Vector2 GetUVFromPoint(Vector3 worldPoint)
    {
        Collider col = MapCollider;
        if (col == null) return Vector2.zero;
        Bounds b = GetCachedMapBounds();
        float u = Mathf.InverseLerp(b.min.x, b.max.x, worldPoint.x);
        float v = Mathf.InverseLerp(b.min.z, b.max.z, worldPoint.z);
        return new Vector2(u, v);
    }

    public void WorldToPixel(Vector3 worldPoint, out int px, out int py)
    {
        Vector2 uv = GetUVFromPoint(worldPoint);
        px = Mathf.Clamp(Mathf.FloorToInt(uv.x * mapWidth), 0, mapWidth - 1);
        py = Mathf.Clamp(Mathf.FloorToInt(uv.y * mapHeight), 0, mapHeight - 1);
    }

    public int GetCountryIdByProvince(Color provinceColor)
    {
        int hash = GetColorHash(provinceColor.r, provinceColor.g, provinceColor.b);
        if (provinceHashToCountryId.TryGetValue(hash, out int countryId)) return countryId;
        return -1;
    }

   public void PaintInvasionTerritory(int px, int py, int invaderCountryId, int brushSize, bool broadcastToNetwork = true)
    {
        if (countryMapTexture == null || !countryColors.ContainsKey(invaderCountryId)) return;

        int targetCountryId = GetCountryIdAtPixel(px, py);
        if (targetCountryId == -1 || targetCountryId == invaderCountryId) return;

        if (DiplomacyManager.Instance != null && !AIManager.AreEffectivelyAtWar(invaderCountryId, targetCountryId))
        {
            return;
        }

        Color32 newColor32 = GetDisplayColor32(invaderCountryId);
        bool mapChanged = false;

        int startX = Mathf.Clamp(px - brushSize, 0, mapWidth - 1);
        int endX = Mathf.Clamp(px + brushSize, 0, mapWidth - 1);
        int startY = Mathf.Clamp(py - brushSize, 0, mapHeight - 1);
        int endY = Mathf.Clamp(py + brushSize, 0, mapHeight - 1);

        int sqrRadius = brushSize * brushSize;

        for (int x = startX; x <= endX; x++)
        {
            for (int y = startY; y <= endY; y++)
            {
                int dx = x - px;
                int dy = y - py;
                if (dx * dx + dy * dy > sqrRadius) continue;

                int index = y * mapWidth + x;

                // Same current-owner resolution used everywhere else in this file: an override
                // always wins over the original base owner. Comparing against basePixelOwners
                // alone (the old code) ignored every pixel that had already been painted by
                // ANYTHING — any prior invasion, any reconquest, or (always, 100% of the time)
                // a civil war split — which is why painting looked like it randomly stopped
                // working instead of just never working in those cases.
                int currentPixelOwner = pixelOwnerOverrides[index] != -1 ? pixelOwnerOverrides[index] : basePixelOwners[index];

                if (currentPixelOwner == targetCountryId)
                {
                    pixelOwnerOverrides[index] = invaderCountryId;
                    countryMapPixels[index] = newColor32;
                    mapChanged = true;
                }
            }
        }

       if (mapChanged)
        {
            mapNeedsUpdate = true;
            OwnershipVersion++;
            if (broadcastToNetwork && MultiplayerSceneState.Instance != null)
            {
                MultiplayerSceneState.Instance.NotifyTerritoryPainted(px, py, invaderCountryId, brushSize);
            }
        }
    }

   public void FullyAnnexCountry(int defeatedCountryId, int victorCountryId, bool broadcastToNetwork = true)
    {
        if (countryMapTexture == null || !countryColors.ContainsKey(victorCountryId)) return;

        List<int> keysToReassign = new List<int>();
        foreach (var kvp in provinceHashToCountryId)
        {
            if (kvp.Value == defeatedCountryId)
            {
                keysToReassign.Add(kvp.Key);
            }
        }
        for (int i = 0; i < keysToReassign.Count; i++)
        {
            provinceHashToCountryId[keysToReassign[i]] = victorCountryId;
        }

        Color32 victorColor32 = GetDisplayColor32(victorCountryId);

        for (int i = 0; i < basePixelOwners.Length; i++)
        {
            int x = i % mapWidth;
            int y = i / mapWidth;
            int currentOwner = GetCountryIdAtPixel(x, y);

            if (currentOwner == defeatedCountryId || basePixelOwners[i] == defeatedCountryId)
            {
                basePixelOwners[i] = victorCountryId;
                pixelOwnerOverrides[i] = victorCountryId;
                countryMapPixels[i] = victorColor32;
            }
        }

        if (HasColorMode)
        {
            ClearColorMode();
        }

        RebuildEntireMapVisuals();

        Debug.Log($"<color=green><b>[ANNEXED & RECOLORED]</b></color> Country {defeatedCountryId} fully recolored to Victor {victorCountryId}!");
        if (broadcastToNetwork && MultiplayerSceneState.Instance != null)
        {
            MultiplayerSceneState.Instance.NotifyCountryAnnexed(defeatedCountryId, victorCountryId);
        }
    }

    // Called by CivilWarManager once one faction has captured every rival faction's last city.
    // Re-colors and re-annexes every losing faction's territory (and, if the winner wasn't the
    // original loyalist government, the winner's own territory too) back under
    // originalCountryId, so the map shows one reunified country again instead of several
    // separate civil-war factions.
    public void ReunifyTerritory(int originalCountryId, int winningFactionId, List<int> allFactionIds)
    {
        if (!countryColors.ContainsKey(originalCountryId)) return;

        // The reunified country keeps flying whichever faction's color/ideology actually won.
        if (winningFactionId != originalCountryId && countryColors.TryGetValue(winningFactionId, out Color winnerColor))
        {
            countryColors[originalCountryId] = winnerColor;
        }

        for (int i = 0; i < allFactionIds.Count; i++)
        {
            int factionId = allFactionIds[i];
            if (factionId == originalCountryId) continue;
            FullyAnnexCountry(factionId, originalCountryId);
            if (CountryLabelManager.Instance != null) CountryLabelManager.Instance.ClearNameOverride(factionId);
        }

        RebuildEntireMapVisuals();
        Debug.Log($"<color=green><b>[CIVIL WAR]</b></color> Territory reunified under country {originalCountryId}.");
    }

    public void FastPaintOverlay(Vector2 uv, float radius, int paintColorId)
    {
        if (countryMapTexture == null || !countryColors.ContainsKey(paintColorId)) return;
        if (activeModeColors != null) return;
        int px = Mathf.Clamp(Mathf.FloorToInt(uv.x * mapWidth), 0, mapWidth - 1);
        int py = Mathf.Clamp(Mathf.FloorToInt(uv.y * mapHeight), 0, mapHeight - 1);
        int brushSize = Mathf.Max(1, Mathf.FloorToInt(radius * mapWidth));

        Color c = countryColors[paintColorId];
        Color32 paint32 = new Color32((byte)(c.r * 255), (byte)(c.g * 255), (byte)(c.b * 255), (byte)(countryAlpha * 255));
        bool mapChanged = false;
        int sqr = brushSize * brushSize;

        for (int x = px - brushSize; x <= px + brushSize; x++)
        {
            for (int y = py - brushSize; y <= py + brushSize; y++)
            {
                if (x < 0 || x >= mapWidth || y < 0 || y >= mapHeight) continue;
                if ((x - px) * (x - px) + (y - py) * (y - py) > sqr) continue;

                int index = y * mapWidth + x;

                if (basePixelOwners[index] != -1)
                {
                    Color32 cur = countryMapPixels[index];
                    if (cur.r != paint32.r || cur.g != paint32.g || cur.b != paint32.b)
                    {
                        countryMapPixels[index] = paint32;
                        mapChanged = true;
                    }
                }
            }
        }
        if (mapChanged)
        {
            mapNeedsUpdate = true;
        }
    }

    public Vector3? GetUnpaintedEnemyPoint(int targetCountryId, int invaderCountryId, Collider mapCollider)
    {
        if (!countryPixelsCache.TryGetValue(targetCountryId, out var pixels) || pixels.Count == 0) return null;
        if (!countryColors.ContainsKey(invaderCountryId)) return null;

        Color c = countryColors[invaderCountryId];
        Color32 invader32 = new Color32((byte)(c.r * 255), (byte)(c.g * 255), (byte)(c.b * 255), (byte)(countryAlpha * 255));

        for (int i = 0; i < 30; i++)
        {
            Vector2Int randomPixel = pixels[Random.Range(0, pixels.Count)];
            int index = randomPixel.y * mapWidth + randomPixel.x;

            // Current/override-aware owner, not raw basePixelOwners — a civil-war faction id
            // NEVER appears in basePixelOwners (only in pixelOwnerOverrides), so the old check
            // could never match and this function would return null for every single civil-war
            // target, every time.
            int currentPixelOwner = pixelOwnerOverrides[index] != -1 ? pixelOwnerOverrides[index] : basePixelOwners[index];

            if (currentPixelOwner == targetCountryId)
            {
                Color32 cur = countryMapPixels[index];
                bool isPainted = (cur.r == invader32.r && cur.g == invader32.g && cur.b == invader32.b);

                if (!isPainted)
                {
                    float u = (float)randomPixel.x / mapWidth;
                    float v = (float)randomPixel.y / mapHeight;
                    Bounds b = mapCollider.bounds;

                    Ray ray = new Ray(new Vector3(Mathf.Lerp(b.min.x, b.max.x, u), b.max.y + 10f, Mathf.Lerp(b.min.z, b.max.z, v)), Vector3.down);
                    if (mapCollider.Raycast(ray, out RaycastHit hit, 50f)) return hit.point;
                }
            }
        }
        return null;
    }

    public List<Vector3> FindSharedBorderPoints(int playerCountryId, int targetCountryId, Collider mapCollider, int sampleStep = 3)
    {
        List<Vector3> flat = new List<Vector3>();
        foreach (List<Vector3> chain in FindSharedBorderChains(playerCountryId, targetCountryId, mapCollider, sampleStep))
            flat.AddRange(chain);
        return flat;
    }

    public List<List<Vector3>> FindSharedBorderChains(int countryA, int countryB, Collider mapCollider, int sampleStep = 3)
    {
        List<List<Vector3>> result = new List<List<Vector3>>();
        if (provinceMap == null || mapCollider == null || pixelOwnerOverrides == null) return result;

        int w = mapWidth;
        int h = mapHeight;
        sampleStep = Mathf.Max(1, sampleStep);
        int gridW = (w + sampleStep - 1) / sampleStep;

        List<Vector2Int> pts = new List<Vector2Int>();
        Dictionary<int, int> cellToPoint = new Dictionary<int, int>();

        for (int y = sampleStep; y < h - sampleStep; y += sampleStep)
        {
            for (int x = sampleStep; x < w - sampleStep; x += sampleStep)
            {
                if (GetCountryIdAtPixel(x, y) != countryA) continue;

                if (GetCountryIdAtPixel(x + sampleStep, y) == countryB ||
                    GetCountryIdAtPixel(x - sampleStep, y) == countryB ||
                    GetCountryIdAtPixel(x, y + sampleStep) == countryB ||
                    GetCountryIdAtPixel(x, y - sampleStep) == countryB)
                {
                    cellToPoint[(y / sampleStep) * gridW + (x / sampleStep)] = pts.Count;
                    pts.Add(new Vector2Int(x, y));
                }
            }
        }

        if (pts.Count == 0) return result;

        bool[] used = new bool[pts.Count];
        for (int i = 0; i < pts.Count; i++)
        {
            if (used[i]) continue;
            used[i] = true;

            List<int> forward = new List<int>();
            List<int> backward = new List<int>();

            int cur = i;
            while (true)
            {
                int next = NearestUnusedBorderPoint(cur, pts, cellToPoint, used, gridW, sampleStep);
                if (next < 0) break;
                used[next] = true;
                forward.Add(next);
                cur = next;
            }

            cur = i;
            while (true)
            {
                int next = NearestUnusedBorderPoint(cur, pts, cellToPoint, used, gridW, sampleStep);
                if (next < 0) break;
                used[next] = true;
                backward.Add(next);
                cur = next;
            }

            List<Vector2> chain = new List<Vector2>();
            for (int k = backward.Count - 1; k >= 0; k--) chain.Add(new Vector2(pts[backward[k]].x, pts[backward[k]].y));
            chain.Add(new Vector2(pts[i].x, pts[i].y));
            for (int k = 0; k < forward.Count; k++) chain.Add(new Vector2(pts[forward[k]].x, pts[forward[k]].y));

            if (chain.Count < 3) continue;

            List<Vector2> smooth = SmoothPolyline(chain, 2);
            List<Vector3> world = new List<Vector3>(smooth.Count);
            for (int k = 0; k < smooth.Count; k++)
                world.Add(PixelToWorldPosition(smooth[k].x, smooth[k].y, mapCollider));

            result.Add(world);
        }

        result.Sort((a, b) => b.Count.CompareTo(a.Count));
        return result;
    }

    private string GetFallbackCountryName(int countryId)
    {
        if (System.Enum.IsDefined(typeof(FactionType), countryId))
        {
            return ((FactionType)countryId).ToString().Replace("_", " ");
        }
        return $"Country #{countryId}";
    }

    private void UpdateUIDisplayText(string name, int id)
    {
        if (countryIdText != null)
        {
            countryIdText.text = $"Selected: {name} (ID: {id})";
        }
    }

    private int NearestUnusedBorderPoint(int cur, List<Vector2Int> pts, Dictionary<int, int> cellToPoint, bool[] used, int gridW, int step)
    {
        Vector2Int p = pts[cur];
        int cx = p.x / step;
        int cy = p.y / step;

        int best = -1;
        int bestSqr = int.MaxValue;

        for (int dy = -2; dy <= 2; dy++)
        {
            for (int dx = -2; dx <= 2; dx++)
            {
                if (dx == 0 && dy == 0) continue;
                int nx = cx + dx;
                int ny = cy + dy;
                if (nx < 0 || ny < 0 || nx >= gridW) continue;

                int idx;
                if (cellToPoint.TryGetValue(ny * gridW + nx, out idx) && !used[idx])
                {
                    int sqr = dx * dx + dy * dy;
                    if (sqr < bestSqr) { bestSqr = sqr; best = idx; }
                }
            }
        }
        return best;
    }

    private List<Vector2> SmoothPolyline(List<Vector2> pts, int window)
    {
        int n = pts.Count;
        List<Vector2> res = new List<Vector2>(n);
        for (int i = 0; i < n; i++)
        {
            if (i == 0 || i == n - 1) { res.Add(pts[i]); continue; }
            int a = Mathf.Max(0, i - window);
            int b = Mathf.Min(n - 1, i + window);
            Vector2 sum = Vector2.zero;
            for (int k = a; k <= b; k++) sum += pts[k];
            res.Add(sum / (b - a + 1));
        }
        return res;
    }

    public Vector3 PixelToWorld(int px, int py, Collider mapCollider)
    {
        return PixelToWorldPosition(px, py, mapCollider);
    }

    private Vector3 PixelToWorldPosition(float px, float py, Collider mapCollider)
    {
        float u = px / provinceMap.width;
        float v = py / provinceMap.height;

        Bounds b = mapCollider.bounds;
        float worldX = Mathf.Lerp(b.min.x, b.max.x, u);
        float worldZ = Mathf.Lerp(b.min.z, b.max.z, v);

        Ray ray = new Ray(new Vector3(worldX, b.max.y + 10f, worldZ), Vector3.down);
        if (mapCollider.Raycast(ray, out RaycastHit hit, 50f))
        {
            return new Vector3(worldX, hit.point.y + 0.02f, worldZ);
        }

        return new Vector3(worldX, b.min.y + 0.02f, worldZ);
    }

    public int GetCountryIdAtWorldPoint(Vector3 worldPoint)
    {
        if (provinceMap == null || pixelOwnerOverrides == null) return -1;
        WorldToPixel(worldPoint, out int px, out int py);
        return GetCountryIdAtPixel(px, py);
    }

    public bool IsWaterWorldPoint(Vector3 worldPoint)
    {
        return GetCountryIdAtWorldPoint(worldPoint) == -1;
    }

    public bool IsWaterPixel(int px, int py)
    {
        return GetCountryIdAtPixel(px, py) == -1;
    }

    private Color32 GetDisplayColor32(int ownerId)
    {
        if (activeModeColors != null)
        {
            Color32 m;
            return activeModeColors.TryGetValue(ownerId, out m) ? m : activeModeDefault;
        }

        Color c;
        if (countryColors.TryGetValue(ownerId, out c))
            return new Color32((byte)(c.r * 255), (byte)(c.g * 255), (byte)(c.b * 255), (byte)(countryAlpha * 255));

        return new Color32(0, 0, 0, 0);
    }

    public void SetColorMode(Dictionary<int, Color32> colors, Color32 defaultColor, List<Vector3> markerWorldPoints, Color32 markerColor, int markerRadius)
    {
        activeModeColors = colors;
        activeModeDefault = defaultColor;
        activeModeMarkerColor = markerColor;
        activeModeMarkerRadius = Mathf.Max(1, markerRadius);

        activeModeMarkers.Clear();
        if (markerWorldPoints != null && mapWidth > 0)
        {
            foreach (Vector3 wp in markerWorldPoints)
            {
                Vector2 uv = GetUVFromPoint(wp);
                activeModeMarkers.Add(new Vector2Int(
                    Mathf.Clamp(Mathf.FloorToInt(uv.x * mapWidth), 0, mapWidth - 1),
                    Mathf.Clamp(Mathf.FloorToInt(uv.y * mapHeight), 0, mapHeight - 1)));
            }
        }

        RepaintAllPixels();
    }

    public void ClearColorMode()
    {
        activeModeColors = null;
        activeModeMarkers.Clear();
        RepaintAllPixels();
    }

    private void RepaintAllPixels()
    {
        if (countryMapPixels == null || basePixelOwners == null || pixelOwnerOverrides == null) return;

        int maxId = 0;
        foreach (int k in countryColors.Keys) if (k > maxId) maxId = k;

        Color32[] lut = new Color32[maxId + 1];
        bool[] has = new bool[maxId + 1];
        foreach (int k in countryColors.Keys)
        {
            if (k < 0) continue;
            lut[k] = GetDisplayColor32(k);
            has[k] = true;
        }

        int n = countryMapPixels.Length;
        for (int i = 0; i < n; i++)
        {
            int owner = pixelOwnerOverrides[i] != -1 ? pixelOwnerOverrides[i] : basePixelOwners[i];
            if (owner < 0 || owner > maxId || !has[owner])
            {
                countryMapPixels[i] = new Color32(0, 0, 0, 0);
                continue;
            }

            if (outlineMask != null && i < outlineMask.Length && outlineMask[i]) continue;

            countryMapPixels[i] = lut[owner];
        }

        mapNeedsUpdate = true;
    }

    public CountryData GetCountryDataById(int countryId)
    {
        if (worldData != null && worldData.countries != null)
        {
            return worldData.countries.Find(c => c.id == countryId);
        }
        return null;
    }

    private string NormalizeCountryKey(string countryName)
    {
        return string.IsNullOrEmpty(countryName) ? "" : countryName.Trim().ToLower();
    }

    // --- NOISE-WARPED ORGANIC CIVIL WAR METHOD (ZERO HOLES, ZERO STRAIGHT LINES) ---
    public bool TriggerCivilWar(int targetCountryId, int uprisingCount, CivilWarSpec spec = null)
    {
        if (worldData == null || worldData.countries == null) return false;
        CountryData parentData = worldData.countries.Find(c => c.id == targetCountryId);
        if (parentData == null) return false;

        AICountry parentAI = AIManager.Instance != null ? AIManager.Instance.GetAICountryById(targetCountryId) : null;
        long parentPopulation = parentAI != null ? parentAI.population : 50000000;
        double parentGdp = parentAI != null ? parentAI.gdpInBillions : 250.0;

        List<Vector2Int> parentPixels;
        if (!countryPixelsCache.TryGetValue(targetCountryId, out parentPixels) || parentPixels.Count == 0)
        {
            Debug.LogWarning("No pixels found in cache for country " + targetCountryId);
            return false;
        }

        List<Vector2Int> validPixels = new List<Vector2Int>();
        foreach (var pxCoord in parentPixels)
        {
            if (pxCoord.x >= 0 && pxCoord.x < mapWidth && pxCoord.y >= 0 && pxCoord.y < mapHeight)
            {
                if (GetCountryIdAtPixel(pxCoord.x, pxCoord.y) == targetCountryId)
                {
                    validPixels.Add(pxCoord);
                }
            }
        }

        int totalFractions = uprisingCount + 1;
        if (validPixels.Count < totalFractions * 20)
        {
            Debug.LogWarning("Not enough territory pixels to split into civil war factions!");
            return false;
        }

        List<int> factionIds = new List<int>();
        Dictionary<int, string> factionNames = new Dictionary<int, string>();

        factionIds.Add(targetCountryId);
        factionNames[targetCountryId] = parentData.name + " (Loyalist)";

        const float goldenRatioConjugate = 0.618033988749895f;
        float baseHue = Random.value;
        string parentKey = NormalizeCountryKey(parentData.name);

        Color parentCol = Color.HSVToRGB(baseHue, 0.7f, 0.9f);
        countryColors[targetCountryId] = parentCol;

        for (int i = 1; i <= uprisingCount; i++)
        {
            int newId = 8000 + targetCountryId * 10 + i;
            factionIds.Add(newId);

            if (spec != null && i - 1 < spec.rebels.Count)
            {
                // chosen / support-driven rebels (PoliticalStabilityManager)
                RebelSpec rebelSpec = spec.rebels[i - 1];
                factionNames[newId] = $"{parentData.name} {rebelSpec.adjective} Uprising";
                countryColors[newId] = rebelSpec.color;
                spec.createdFactionIds.Add(newId);
                if (System.Enum.TryParse(rebelSpec.ideologyKey, true, out IdeologyType mappedIdeology))
                    FactionIdeologyRegistry.Set(newId, mappedIdeology);
            }
            else
            {
            IdeologyType ideology = IdeologyDatabase.GetRandomIdeology();
            FactionIdeologyRegistry.Set(newId, ideology);
            if (IdeologyDatabase.TryGetProfile(parentKey, ideology, out IdeologyProfile profile))
            {
                factionNames[newId] = profile.displayName;
                countryColors[newId] = profile.factionColor;
            }
            else
            {
                factionNames[newId] = $"{parentData.name} {ideology} Uprising {i}";
                float hue = (baseHue + i * goldenRatioConjugate) % 1f;
                countryColors[newId] = Color.HSVToRGB(hue, 0.85f, 0.95f);
            }
            }

            if (AIManager.Instance != null)
            {
                AICountry newAI = new AICountry();
                newAI.countryId = newId;
                newAI.profileName = factionNames[newId];
                newAI.faction = FactionType.AI_Enemy;
                float rebelShare = (spec != null && i - 1 < spec.rebels.Count) ? spec.rebels[i - 1].weight / spec.TotalWeight : 1f / totalFractions;
                newAI.population = (long)(parentPopulation * rebelShare);
                newAI.gdpInBillions = parentGdp * rebelShare;
                AIManager.Instance.aiCountries.Add(newAI);

                if (DiplomacyManager.Instance != null)
                {
                    DiplomacyManager.Instance.DeclareWar(targetCountryId, parentData.name, newId, newAI.profileName);
                }
            }
        }

        // A real free-for-all needs every faction at war with every OTHER faction, not just each
        // uprising vs the loyalist government — otherwise rival uprisings can't capture cities
        // or paint territory off each other at all (both are gated on DiplomacyManager.AreAtWar).
        if (DiplomacyManager.Instance != null)
        {
            for (int a = 0; a < factionIds.Count; a++)
            {
                for (int b = a + 1; b < factionIds.Count; b++)
                {
                    int idA = factionIds[a];
                    int idB = factionIds[b];
                    if (!DiplomacyManager.Instance.AreAtWar(idA, idB))
                    {
                        DiplomacyManager.Instance.DeclareWar(idA, factionNames[idA], idB, factionNames[idB]);
                    }
                }
            }
        }

        if (CountryLabelManager.Instance != null)
        {
            foreach (var kvp in factionNames)
            {
                if (kvp.Key == targetCountryId) continue; // the loyalist government keeps its normal name
                CountryLabelManager.Instance.SetNameOverride(kvp.Key, kvp.Value);
            }
        }

        if (CivilWarManager.Instance != null)
        {
            CivilWarManager.Instance.RegisterCivilWar(targetCountryId, parentData.name, factionIds, factionNames);
        }

        // Shuffle valid pixels to pick well-spaced seed points
        List<Vector2Int> shuffled = new List<Vector2Int>(validPixels);
        for (int i = 0; i < shuffled.Count; i++)
        {
            int r = Random.Range(i, shuffled.Count);
            Vector2Int tmp = shuffled[i];
            shuffled[i] = shuffled[r];
            shuffled[r] = tmp;
        }

        Dictionary<int, Vector2Int> factionSeeds = new Dictionary<int, Vector2Int>();
        int chunk = shuffled.Count / totalFractions;
        for (int i = 0; i < totalFractions; i++)
        {
            int seedIdx = Mathf.Clamp(i * chunk + Random.Range(0, 10), 0, shuffled.Count - 1);
            factionSeeds[factionIds[i]] = shuffled[seedIdx];
        }

        // --- SUPPORT-WEIGHTED TERRITORY ---
        // The more popular support a faction has (spec weights), the bigger its slice of the country.
        Dictionary<int, float> factionWeights = new Dictionary<int, float>();
        for (int fw = 0; fw < factionIds.Count; fw++) factionWeights[factionIds[fw]] = 1f;
        if (spec != null)
        {
            factionWeights[targetCountryId] = Mathf.Max(0.05f, spec.loyalistWeight);
            for (int fw = 1; fw < factionIds.Count && fw - 1 < spec.rebels.Count; fw++)
                factionWeights[factionIds[fw]] = Mathf.Max(0.05f, spec.rebels[fw - 1].weight);
        }

        // --- DOMAIN-WARPED VORONOI ASSIGNMENT (flat array backed for speed) ---
        int totalMapPixels = mapWidth * mapHeight;
        int[] civilAssign = new int[totalMapPixels];
        for (int ci = 0; ci < totalMapPixels; ci++) civilAssign[ci] = -1;

        float randomSeedOffset = Random.Range(0f, 9999f);
        float noiseWavelength = 1f / Mathf.Max(0.0001f, civilWarBorderWarpScale);
        float effectiveWarpStrength = civilWarBorderWarpStrength * noiseWavelength;

        for (int vi = 0; vi < validPixels.Count; vi++)
        {
            Vector2Int px = validPixels[vi];
            float nx = (px.x + randomSeedOffset) * civilWarBorderWarpScale;
            float ny = (px.y + randomSeedOffset) * civilWarBorderWarpScale;

            float warpX = (FbmNoise(nx, ny, civilWarBorderWarpOctaves) - 0.5f) * 2f * effectiveWarpStrength;
            float warpY = (FbmNoise(nx + 93.7f, ny + 191.3f, civilWarBorderWarpOctaves) - 0.5f) * 2f * effectiveWarpStrength;

            float wx = px.x + warpX;
            float wy = px.y + warpY;

            int bestFaction = factionIds[0];
            float bestSqrDist = float.MaxValue;

            for (int fi = 0; fi < factionIds.Count; fi++)
            {
                int fId = factionIds[fi];
                Vector2Int seed = factionSeeds[fId];
                float dx = wx - seed.x;
                float dy = wy - seed.y;
                float sqrDist = (dx * dx + dy * dy) / factionWeights[fId];
                if (sqrDist < bestSqrDist)
                {
                    bestSqrDist = sqrDist;
                    bestFaction = fId;
                }
            }

            civilAssign[px.y * mapWidth + px.x] = bestFaction;
        }

        // --- ENFORCE CONTIGUITY ---
        {
            bool[] visitedCells = new bool[totalMapPixels];
            List<List<int>> components = new List<List<int>>();
            List<int> componentFaction = new List<int>();
            Queue<int> frontier = new Queue<int>();

            for (int vi = 0; vi < validPixels.Count; vi++)
            {
                Vector2Int vp = validPixels[vi];
                int startIdx = vp.y * mapWidth + vp.x;
                if (visitedCells[startIdx]) continue;

                int faction = civilAssign[startIdx];
                List<int> component = new List<int>();
                frontier.Clear();
                frontier.Enqueue(startIdx);
                visitedCells[startIdx] = true;

                while (frontier.Count > 0)
                {
                    int curIdx = frontier.Dequeue();
                    component.Add(curIdx);

                    int cx = curIdx % mapWidth;
                    int cy = curIdx / mapWidth;

                    if (cx + 1 < mapWidth)
                    {
                        int nIdx = curIdx + 1;
                        if (!visitedCells[nIdx] && civilAssign[nIdx] == faction) { visitedCells[nIdx] = true; frontier.Enqueue(nIdx); }
                    }
                    if (cx - 1 >= 0)
                    {
                        int nIdx = curIdx - 1;
                        if (!visitedCells[nIdx] && civilAssign[nIdx] == faction) { visitedCells[nIdx] = true; frontier.Enqueue(nIdx); }
                    }
                    if (cy + 1 < mapHeight)
                    {
                        int nIdx = curIdx + mapWidth;
                        if (!visitedCells[nIdx] && civilAssign[nIdx] == faction) { visitedCells[nIdx] = true; frontier.Enqueue(nIdx); }
                    }
                    if (cy - 1 >= 0)
                    {
                        int nIdx = curIdx - mapWidth;
                        if (!visitedCells[nIdx] && civilAssign[nIdx] == faction) { visitedCells[nIdx] = true; frontier.Enqueue(nIdx); }
                    }
                }

                components.Add(component);
                componentFaction.Add(faction);
            }

            Dictionary<int, int> largestComponentIndex = new Dictionary<int, int>();
            Dictionary<int, int> largestComponentSize = new Dictionary<int, int>();
            for (int c = 0; c < components.Count; c++)
            {
                int faction = componentFaction[c];
                int size = components[c].Count;
                if (!largestComponentSize.TryGetValue(faction, out int bestSize) || size > bestSize)
                {
                    largestComponentSize[faction] = size;
                    largestComponentIndex[faction] = c;
                }
            }

            int reassignedOrphans = 0;
            for (int c = 0; c < components.Count; c++)
            {
                int faction = componentFaction[c];
                if (largestComponentIndex[faction] == c) continue; // this IS the faction's main blob, leave it

                List<int> orphanIndices = components[c];
                for (int oi = 0; oi < orphanIndices.Count; oi++)
                {
                    int idx = orphanIndices[oi];
                    int ox = idx % mapWidth;
                    int oy = idx / mapWidth;

                    int bestFaction = faction;
                    float bestSqrDist = float.MaxValue;

                    for (int fi = 0; fi < factionIds.Count; fi++)
                    {
                        int fId = factionIds[fi];
                        Vector2Int s = factionSeeds[fId];
                        float dx = ox - s.x;
                        float dy = oy - s.y;
                        float sqrDist = (dx * dx + dy * dy) / factionWeights[fId];
                        if (sqrDist < bestSqrDist)
                        {
                            bestSqrDist = sqrDist;
                            bestFaction = fId;
                        }
                    }

                    civilAssign[idx] = bestFaction;
                    reassignedOrphans++;
                }
            }

            if (reassignedOrphans > 0)
            {
                Debug.Log($"[CIVIL WAR] Folded {reassignedOrphans} disconnected pixel(s) into their nearest faction to keep every faction's territory contiguous.");
            }
        }

        Dictionary<int, List<Vector2Int>> pixelsByFaction = new Dictionary<int, List<Vector2Int>>();
        for (int vi = 0; vi < validPixels.Count; vi++)
        {
            Vector2Int vp = validPixels[vi];
            int index = vp.y * mapWidth + vp.x;
            int assignedFaction = civilAssign[index];
            pixelOwnerOverrides[index] = assignedFaction;

            if (!pixelsByFaction.TryGetValue(assignedFaction, out List<Vector2Int> list))
            {
                list = new List<Vector2Int>();
                pixelsByFaction[assignedFaction] = list;
            }
            list.Add(vp);
        }

        // Spawn Capitals for uprisings
        for (int i = 1; i <= uprisingCount; i++)
        {
            int uprisingId = factionIds[i];

            if (pixelsByFaction.TryGetValue(uprisingId, out List<Vector2Int> uPixels) && uPixels.Count > 0)
            {
                Vector2Int capPixel = factionSeeds.ContainsKey(uprisingId) ? factionSeeds[uprisingId] : uPixels[uPixels.Count / 2];
                Vector3 capWorldPos = PixelToWorldPosition(capPixel.x, capPixel.y, MapCollider);
                SpawnUnnamedCapital($"{factionNames[uprisingId]} Capital", capWorldPos, uprisingId);
            }
        }

        List<TroopUnit> parentTroops = new List<TroopUnit>();
        foreach (TroopUnit troop in TroopUnit.AllActiveTroops)
        {
            if (troop != null && troop.ownerCountryId == targetCountryId)
            {
                parentTroops.Add(troop);
            }
        }

        // troops are split in proportion to popular support (equal split when no spec is given)
        int[] troopBounds = new int[totalFractions + 1];
        {
            float totalW = 0f;
            for (int fw = 0; fw < factionIds.Count; fw++) totalW += factionWeights[factionIds[fw]];
            float cum = 0f;
            for (int fw = 0; fw < totalFractions; fw++)
            {
                troopBounds[fw] = Mathf.RoundToInt(parentTroops.Count * cum / totalW);
                cum += factionWeights[factionIds[fw]];
            }
            troopBounds[totalFractions] = parentTroops.Count;
        }
        for (int i = 1; i < totalFractions; i++)
        {
            int uprisingId = factionIds[i];
            int startT = troopBounds[i];
            int endT = troopBounds[i + 1];

            for (int t = startT; t < endT; t++)
            {
                if (t < parentTroops.Count && parentTroops[t] != null)
                {
                    parentTroops[t].ownerCountryId = uprisingId;
                    parentTroops[t].SetSelected(false);
                    parentTroops[t].RefreshFactionVisuals();
                    if (AIManager.Instance != null)
                    {
                        AICountry ai = AIManager.Instance.GetAICountryById(uprisingId);
                        if (ai != null && !ai.ownedTroops.Contains(parentTroops[t]))
                            ai.ownedTroops.Add(parentTroops[t]);
                    }
                }
            }

            pixelsByFaction.TryGetValue(uprisingId, out List<Vector2Int> uprisingPixels);

            int divisionsHere = spec != null ? Mathf.Max(1, Mathf.RoundToInt(civilWarStartingDivisionsPerFaction * totalFractions * (spec.rebels[i - 1].weight / spec.TotalWeight))) : civilWarStartingDivisionsPerFaction;
            for (int d = 0; d < divisionsHere; d++)
            {
                Vector3? spawnPos = GetWorldPointFromPixelList(uprisingPixels, MapCollider);
                if (spawnPos.HasValue && AIManager.Instance != null && AIManager.Instance.infantryPrefab != null)
                {
                    GameObject newDiv = Instantiate(AIManager.Instance.infantryPrefab, spawnPos.Value, Quaternion.identity);
                    TroopUnit troopUnit = newDiv.GetComponent<TroopUnit>();
                    if (troopUnit != null)
                    {
                        troopUnit.ownerCountryId = uprisingId;
                        troopUnit.RefreshFactionVisuals();
                        AICountry ai = AIManager.Instance.GetAICountryById(uprisingId);
                        if (ai != null) ai.ownedTroops.Add(troopUnit);
                    }
                }
                else if (!spawnPos.HasValue)
                {
                    Debug.LogWarning($"[CIVIL WAR] Couldn't find a spawn point for a new {factionNames[uprisingId]} division (faction ended up with 0 pixels).");
                }
            }
        }

        // Point every faction at a target RIGHT NOW instead of waiting for AIManager's own
        // target-selection loop to pick these brand-new country ids up on its own schedule —
        // ties each faction to the next one in a ring (0->1->2->...->0) so every single faction,
        // loyalists included, has an explicit enemy and starts marching immediately rather than
        // sitting idle until some other system notices it exists.
        for (int i = 0; i < factionIds.Count; i++)
        {
            int selfId = factionIds[i];
            int targetId = factionIds[(i + 1) % factionIds.Count];

            foreach (TroopUnit troop in TroopUnit.AllActiveTroops)
            {
                if (troop != null && troop.ownerCountryId == selfId)
                {
                    troop.StartAutoInvade(targetId);
                }
            }
        }

        RebuildEntireMapVisuals();
        Debug.Log($"<color=green><b>[CIVIL WAR]</b></color> Organic noise-warped civil war triggered successfully!");

        if (spec != null && spec.showPicker && CivilWarFactionPickerUI.Instance != null)
        {
            // let the player choose which side to command, with the real territory split shown on the cards
            Dictionary<int, string> blurbs = new Dictionary<int, string>();
            for (int fb = 0; fb < factionIds.Count; fb++)
            {
                int fbId = factionIds[fb];
                int cnt = pixelsByFaction.TryGetValue(fbId, out List<Vector2Int> fbList) ? fbList.Count : 0;
                float pct = 100f * cnt / Mathf.Max(1, validPixels.Count);
                string ideoName = fb == 0 ? spec.governmentName : spec.rebels[fb - 1].adjective;
                blurbs[fbId] = $"{ideoName}  -  holds ~{pct:F0}% of the country";
            }
            CivilWarFactionPickerUI.Instance.ShowPicker(targetCountryId, parentData.name, factionIds, factionNames, blurbs);
        }

        return true;
    }

    private Vector3? GetWorldPointForProvince(Vector3 provColor, Collider mapCollider)
    {
        int targetHash = GetColorHash(provColor.x, provColor.y, provColor.z);
        for (int i = 0; i < provinceMapPixels.Length; i++)
        {
            Color32 p = provinceMapPixels[i];
            if (GetColorHash(p.r / 255f, p.g / 255f, p.b / 255f) == targetHash)
            {
                int x = i % mapWidth;
                int y = i / mapWidth;
                return PixelToWorldPosition(x, y, mapCollider);
            }
        }
        return null;
    }

    private void SpawnUnnamedCapital(string capName, Vector3 pos, int countryId)
    {
        GameObject cityObj = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        cityObj.transform.position = pos;
        cityObj.transform.localScale = new Vector3(1.5f, 0.5f, 1.5f);
        
        CityVictoryPoint vp = cityObj.GetComponent<CityVictoryPoint>();
        if (vp == null) vp = cityObj.AddComponent<CityVictoryPoint>();
        vp.Initialize(capName, countryId, false);
        vp.isCapital = true;
    }
    // Inside ProvinceSelector.cs:

public void TriggerCivilWarWithIdeology(int targetCountryId, int uprisingCount, string ideology)
{
    if (worldData == null || worldData.countries == null) return;
    CountryData parentData = worldData.countries.Find(c => c.id == targetCountryId);
    if (parentData == null) return;

    List<int> factionIds = new List<int> { targetCountryId };
    Dictionary<int, string> factionNames = new Dictionary<int, string>();
    factionNames[targetCountryId] = $"{parentData.name} (Loyalist)";

    for (int i = 1; i <= uprisingCount; i++)
    {
        int newId = 8000 + targetCountryId * 10 + i;
        factionIds.Add(newId);
        factionNames[newId] = $"{parentData.name} {ideology} Uprising";

        Color ideoColor = ideology.Contains("Communist") ? new Color(0.8f, 0.15f, 0.15f) : 
                         (ideology.Contains("Monarch") ? new Color(0.2f, 0.3f, 0.7f) : new Color(0.3f, 0.7f, 0.3f));
        countryColors[newId] = ideoColor;

        if (AIManager.Instance != null)
        {
            AICountry newAI = new AICountry
            {
                countryId = newId,
                profileName = factionNames[newId],
                faction = FactionType.AI_Enemy,
                population = 25000000,
                gdpInBillions = 150.0
            };
            AIManager.Instance.aiCountries.Add(newAI);

            if (DiplomacyManager.Instance != null)
            {
                DiplomacyManager.Instance.DeclareWar(targetCountryId, parentData.name, newId, newAI.profileName);
            }
        }
    }

    if (CivilWarManager.Instance != null)
    {
        CivilWarManager.Instance.RegisterCivilWar(targetCountryId, parentData.name, factionIds, factionNames);
    }

    // Launch the Faction Picker Modal so player can choose who to play!
    if (CivilWarFactionPickerUI.Instance != null)
    {
        CivilWarFactionPickerUI.Instance.ShowPicker(targetCountryId, parentData.name, factionIds, factionNames);
    }

    RebuildEntireMapVisuals();
}
}