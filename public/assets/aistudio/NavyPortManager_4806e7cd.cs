using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// One port per country, placed on (or very near) the coast rather than purely at random
/// inland, with a cost to actually launch a boat from it. Navy.cs reads this instead of using
/// a single hand-placed dedicatedNavyPort.
/// </summary>
public class NavyPortManager : MonoBehaviour
{
    public static NavyPortManager Instance { get; private set; }

    [Header("Auto-found if left empty")]
    public ProvinceSelector provinceSelector;
    public Camera cam;

    [Header("Placement")]
    [Tooltip("How many random candidate pixels to try per country before giving up on finding a coastal one and just using any land pixel.")]
    public int coastalSearchAttempts = 40;
    public float portFloatHeight = 0.6f;
    public float portWorldSize = 2.2f;

    [Header("Cost")]
    public float baseCostPerPort = 40000f;

    private readonly Dictionary<int, NavyPort> portsByCountry = new Dictionary<int, NavyPort>();
    private bool hasGenerated = false;

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    void Start()
    {
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (cam == null) cam = Camera.main;
        Invoke(nameof(GenerateAllPorts), 1.1f);
    }

    [ContextMenu("Regenerate Ports")]
    public void GenerateAllPorts()
    {
        if (hasGenerated) return;
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector == null || provinceSelector.worldData == null || provinceSelector.worldData.countries == null) return;

        Collider mapCollider = provinceSelector.GetComponent<Collider>();
        if (mapCollider == null) return;

        foreach (CountryData cd in provinceSelector.worldData.countries)
        {
            Vector3? pos = FindCoastalPoint(cd.id, mapCollider);
            if (!pos.HasValue) continue;
            SpawnPort(cd.id, pos.Value);
        }

        hasGenerated = true;
        Debug.Log($"<color=cyan><b>[NAVY PORTS]</b></color> Placed {portsByCountry.Count} ports.");
    }

    private Vector3? FindCoastalPoint(int countryId, Collider mapCollider)
    {
        if (!provinceSelector.countryPixelsCache.TryGetValue(countryId, out List<Vector2Int> pixels) || pixels.Count == 0)
            return null;

        int[] dx = { -1, 1, 0, 0 };
        int[] dy = { 0, 0, -1, 1 };

        Vector2Int? best = null;
        for (int attempt = 0; attempt < Mathf.Min(coastalSearchAttempts, pixels.Count); attempt++)
        {
            Vector2Int p = pixels[Random.Range(0, pixels.Count)];
            for (int d = 0; d < 4; d++)
            {
                int nx = p.x + dx[d];
                int ny = p.y + dy[d];
                if (provinceSelector.GetCountryIdAtPixel(nx, ny) == -1)
                {
                    best = p;
                    break;
                }
            }
            if (best.HasValue) break;
        }

        Vector2Int chosen = best ?? pixels[Random.Range(0, pixels.Count)];
        return PixelToWorld(chosen, mapCollider);
    }

    private Vector3 PixelToWorld(Vector2Int pixel, Collider mapCollider)
    {
        Bounds b = mapCollider.bounds;
        float u = (float)pixel.x / Mathf.Max(1, provinceSelector.MapWidth);
        float v = (float)pixel.y / Mathf.Max(1, provinceSelector.MapHeight);
        float worldX = Mathf.Lerp(b.min.x, b.max.x, u);
        float worldZ = Mathf.Lerp(b.min.z, b.max.z, v);

        Vector3 rayStart = new Vector3(worldX, b.max.y + 10f, worldZ);
        if (Physics.Raycast(rayStart, Vector3.down, out RaycastHit hit, b.size.y + 20f) && hit.collider == mapCollider)
            return hit.point + Vector3.up * portFloatHeight;

        return new Vector3(worldX, b.center.y + portFloatHeight, worldZ);
    }

    private void SpawnPort(int countryId, Vector3 worldPos)
    {
        GameObject go = new GameObject($"NavyPort_{countryId}");
        go.transform.SetParent(transform, true);
        go.transform.position = worldPos;

        GameObject badge = GameObject.CreatePrimitive(PrimitiveType.Quad);
        badge.name = "Badge";
        badge.transform.SetParent(go.transform, false);
        badge.transform.localScale = Vector3.one * portWorldSize;
        Collider badgeCol = badge.GetComponent<Collider>();
        if (badgeCol != null) Destroy(badgeCol);
        Material mat = new Material(Shader.Find("Sprites/Default"));
        mat.color = new Color(0.2f, 0.55f, 0.85f);
        badge.GetComponent<MeshRenderer>().sharedMaterial = mat;

        NavyPort port = go.AddComponent<NavyPort>();
        port.Initialize(countryId, baseCostPerPort, cam);

        portsByCountry[countryId] = port;
    }

    public NavyPort GetPortForCountry(int countryId)
    {
        return portsByCountry.TryGetValue(countryId, out NavyPort p) ? p : null;
    }

    /// <summary>Deducts money from EconomyManager when the port's owner is the human player; AI launches free.</summary>
    public bool TryPayForLaunch(int countryId)
    {
        NavyPort port = GetPortForCountry(countryId);
        if (port == null) return false;

        if (countryId == GameState.SelectedPlayerCountryId)
        {
            EconomyManager eco = EconomyManager.Instance;
            if (eco == null) return true; // no economy system present -> don't block the player
            if (eco.currentMoney < port.cost) return false;
            eco.currentMoney -= port.cost;
        }
        return true;
    }
}
