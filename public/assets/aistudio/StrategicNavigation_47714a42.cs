using UnityEngine;
using System.Collections;
using System.Collections.Generic;

/// <summary>
/// StrategicNavigation: High-level strategic route planning for land and naval invasions.
/// Naval routes are now: Land March -> Port Embarkation -> REAL water path (A* on a water grid)
/// -> Beachhead Landing -> Inland Push.
/// Sea edges are only allowed as the FINAL hop into the target, so ships never "land" in an
/// intermediate country (e.g. France) before sailing on.
/// </summary>
public partial class StrategicNavigation : MonoBehaviour
{
    public static StrategicNavigation Instance;

    [Header("References")]
    public ProvinceSelector provinceSelector;

    [Header("Graph Build Settings")]
    public int sampleStep = 4;
    public float seaHopCostMultiplier = 1.2f;
    public float graphRebuildInterval = 30f;
    public float waypointArrivalRadius = 3.5f;
    public int segmentSampleCount = 6;

    [Header("Land Border Crossings")]
    [Tooltip("Min distance between two stored crossing points of the same border.")]
    public float crossingSpacing = 4f;
    public int maxCrossingsPerBorder = 80;

    [Header("Sea Pathfinding")]
    [Tooltip("Pixels per water-grid cell. Smaller = more precise (narrow straits) but slower to build.")]
    public int seaGridStep = 4;
    [Tooltip("Extra path cost for water cells touching land. Higher = routes stay farther from the coast.")]
    public float coastPenalty = 3f;

    public class Edge
    {
        public int toCountry;
        public Vector3 fromPoint;
        public Vector3 toPoint;
        public bool isSea;
        public float baseCost;
        // Every known crossing point of this border (land edges only). Lets troops
        // use the crossing nearest to them instead of always the first one found.
        public List<Vector3> crossFrom;
        public List<Vector3> crossTo;
    }

    private readonly Dictionary<int, List<Edge>> graph = new Dictionary<int, List<Edge>>();
    private readonly HashSet<int> coastalCountries = new HashSet<int>();
    private readonly Dictionary<int, List<Vector3>> coastalPorts = new Dictionary<int, List<Vector3>>();
    private bool graphReady = false;
    private bool buildInFlight = false;
    private float nextRebuildTime = 0f;

    // ---- Water grid (for sea pathfinding) ----
    private bool[,] waterGrid;
    private bool[,] nearLand;
    private bool[,] waterGridLoose;   // water if ANY sample is water: keeps 1-2 pixel straits (Bosphorus...) open
    private bool[,] activeGrid;       // grid used by the A* helpers during one search
    private bool activePenalty = true;
    private int gridW, gridH, mapPxW, mapPxH;
    private Vector3 mapP00, mapAxisX, mapAxisY;

    // Reusable A* buffers (avoid allocating megabytes per path request)
    private float[] aG;
    private int[] aParent;
    private int[] aGStamp;
    private int[] aClosedStamp;
    private int aStamp = 0;

    public class PathPlan
    {
        public int targetCountry;
        public int sourceCountryAtCompute;
        public List<Vector3> waypoints = new List<Vector3>();
        public List<bool> isSeaWaypoint = new List<bool>();
        public int cursor;
        public bool valid;
        public bool isNavalRoute;
        public float computedAt;
        // Debounce for "current country no longer matches the one this plan was computed
        // from": a single straddling pixel right on a border makes GetCountryIdAtWorldPoint
        // flicker between two ids for a frame. Tearing up the whole plan (cursor back to 0,
        // PickCrossing re-run from the current, border-straddling position) on every flicker
        // is what makes troops visibly twitch forward/back right at a border crossing.
        public float sourceMismatchSince = -1f;
    }
    private readonly Dictionary<TroopUnit, PathPlan> plans = new Dictionary<TroopUnit, PathPlan>();
    private const float PlanLifetime = 25f;

    // Caches & reusable buffers to eliminate per-frame allocations and pathfinding spikes
    private readonly Dictionary<long, (bool ok, float expiresAt)> landRouteCache = new Dictionary<long, (bool, float)>();
    private readonly Queue<int> bfsQueue = new Queue<int>();
    private readonly HashSet<int> bfsVisited = new HashSet<int>();
    private readonly List<TroopUnit> stalePlanTroops = new List<TroopUnit>();

    // Reusable sea A* min-heap & path buffers
    private readonly List<int> sHeapN = new List<int>();
    private readonly List<float> sHeapF = new List<float>();
    private readonly List<Vector2Int> sCells = new List<Vector2Int>();

    // Reusable strategic Dijkstra collections & min-heap
    private readonly Dictionary<int, float> rDist = new Dictionary<int, float>();
    private readonly Dictionary<int, Edge> rPrevEdge = new Dictionary<int, Edge>();
    private readonly Dictionary<int, int> rPrevNode = new Dictionary<int, int>();
    private readonly HashSet<int> rVisited = new HashSet<int>();
    private readonly Dictionary<int, Vector3> rArrive = new Dictionary<int, Vector3>();
    private readonly List<int> rHeapN = new List<int>();
    private readonly List<float> rHeapF = new List<float>();

    // Per-frame compute budget & failed-route cooldowns so swarms don't stall on one frame
    private int lastPlanFrame = -1;
    private int plansComputedThisFrame = 0;
    private const int MaxPlansPerFrame = 4;
    private readonly Dictionary<long, float> failedRouteCooldown = new Dictionary<long, float>();
    private const float FailedRouteCooldownSeconds = 3.5f;

    void Awake()
    {
        if (Instance == null) Instance = this;
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
    }

    void Start()
    {
        StartCoroutine(BuildGraphRoutine());
    }

    void Update()
    {
        if (graphReady && !buildInFlight && Time.time >= nextRebuildTime)
        {
            nextRebuildTime = Time.time + graphRebuildInterval;
            StartCoroutine(BuildGraphRoutine());
        }
    }

    public void ForceRebuildGraph()
    {
        if (!buildInFlight)
        {
            StopAllCoroutines();
            StartCoroutine(BuildGraphRoutine());
        }
    }

    /// <summary>
    /// Checks whether two countries can be reached exclusively over contiguous land.
    /// Returns false for islands (e.g. UK, Japan) or countries separated by water.
    /// </summary>
    public bool HasContiguousLandRoute(int countryA, int countryB)
    {
        if (countryA == countryB) return true;
        if (!graph.ContainsKey(countryA) || !graph.ContainsKey(countryB)) return false;

        long cacheKey = DirectedPairKey(countryA, countryB);
        float now = Time.time;
        if (landRouteCache.TryGetValue(cacheKey, out var cached) && now < cached.expiresAt)
        {
            return cached.ok;
        }

        bfsQueue.Clear();
        bfsVisited.Clear();
        bfsQueue.Enqueue(countryA);
        bfsVisited.Add(countryA);

        bool reachable = false;
        while (bfsQueue.Count > 0)
        {
            int cur = bfsQueue.Dequeue();
            if (cur == countryB) { reachable = true; break; }

            if (graph.TryGetValue(cur, out var edges))
            {
                for (int i = 0; i < edges.Count; i++)
                {
                    Edge e = edges[i];
                    if (e.isSea) continue; // Pure land edges only
                    if (!bfsVisited.Contains(e.toCountry))
                    {
                        if (e.toCountry == countryB ||
                            (AllianceManager.Instance != null && AllianceManager.Instance.AreAllies(countryA, e.toCountry)) ||
                            AIManager.AreEffectivelyAtWar(countryA, e.toCountry))
                        {
                            bfsVisited.Add(e.toCountry);
                            bfsQueue.Enqueue(e.toCountry);
                        }
                    }
                }
            }
        }

        landRouteCache[cacheKey] = (reachable, now + 2.0f);
        return reachable;
    }

    private static long DirectedPairKey(int a, int b)
    {
        long la = (long)(a + 200000);
        long lb = (long)(b + 200000);
        return (la << 24) | (lb & 0xFFFFFFL);
    }

    private Collider GetMapCollider()
    {
        if (AIManager.Instance != null && AIManager.Instance.worldMapCollider != null)
            return AIManager.Instance.worldMapCollider;
        if (provinceSelector != null)
            return provinceSelector.GetComponent<Collider>();
        return null;
    }

    private IEnumerator BuildGraphRoutine()
    {
        buildInFlight = true;
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        Collider mapCol = GetMapCollider();

        if (provinceSelector == null || provinceSelector.provinceMap == null || mapCol == null)
        {
            buildInFlight = false;
            yield break;
        }

        int w = provinceSelector.provinceMap.width;
        int h = provinceSelector.provinceMap.height;

        var newGraph = new Dictionary<int, List<Edge>>();
        var coastal = new HashSet<int>();
        var ports = new Dictionary<int, List<Vector3>>();
        var seenPairs = new Dictionary<long, Edge[]>();

        int step = Mathf.Max(1, sampleStep);
        int sinceYield = 0;

        for (int y = 0; y < h; y += step)
        {
            for (int x = 0; x < w; x += step)
            {
                int owner = provinceSelector.GetCountryIdAtPixel(x, y);
                int rightOwner = (x + step < w) ? provinceSelector.GetCountryIdAtPixel(x + step, y) : -1;
                int downOwner = (y + step < h) ? provinceSelector.GetCountryIdAtPixel(x, y + step) : -1;

                TryAddEdge(owner, rightOwner, x, y, x + step, y, mapCol, newGraph, coastal, ports, seenPairs);
                TryAddEdge(owner, downOwner, x, y, x, y + step, mapCol, newGraph, coastal, ports, seenPairs);
            }

            if (++sinceYield >= 30) { sinceYield = 0; yield return null; }
        }

        // Connect coastal nations via maritime corridors (closest pair of ports).
        List<int> coastalList = new List<int>(coastal);
        int coastPairsChecked = 0;
        for (int i = 0; i < coastalList.Count; i++)
        {
            int cA = coastalList[i];
            if (!ports.TryGetValue(cA, out var portListA) || portListA.Count == 0) continue;

            for (int j = i + 1; j < coastalList.Count; j++)
            {
                int cB = coastalList[j];
                if (!ports.TryGetValue(cB, out var portListB) || portListB.Count == 0) continue;

                Vector3 bestPortA = portListA[0];
                Vector3 bestPortB = portListB[0];
                float bestSqrDist = float.PositiveInfinity;

                for (int paIdx = 0; paIdx < portListA.Count; paIdx++)
                {
                    Vector3 pA = portListA[paIdx];
                    for (int pbIdx = 0; pbIdx < portListB.Count; pbIdx++)
                    {
                        Vector3 pB = portListB[pbIdx];
                        float dx = pA.x - pB.x;
                        float dy = pA.y - pB.y;
                        float dz = pA.z - pB.z;
                        float sqr = dx * dx + dy * dy + dz * dz;
                        if (sqr < bestSqrDist)
                        {
                            bestSqrDist = sqr;
                            bestPortA = pA;
                            bestPortB = pB;
                        }
                    }
                }

                float bestDist = Mathf.Sqrt(bestSqrDist);
                AddDirected(newGraph, cA, cB, bestPortA, bestPortB, true, bestDist * seaHopCostMultiplier);
                AddDirected(newGraph, cB, cA, bestPortB, bestPortA, true, bestDist * seaHopCostMultiplier);

                if (++coastPairsChecked >= 150) { coastPairsChecked = 0; yield return null; }
            }
        }

        // Water grid depends only on static ocean (-1) vs land; build once instead of every 30s rebuild.
        if (waterGrid == null)
        {
            yield return StartCoroutine(BuildWaterGrid(w, h, mapCol));
        }

        graph.Clear();
        foreach (var kv in newGraph) graph[kv.Key] = kv.Value;

        coastalCountries.Clear();
        foreach (int c in coastal) coastalCountries.Add(c);

        coastalPorts.Clear();
        foreach (var kv in ports) coastalPorts[kv.Key] = kv.Value;

        landRouteCache.Clear();
        failedRouteCooldown.Clear();

        // Prune dead/destroyed troop entries so plans dictionary stays bounded.
        if (plans.Count > 0)
        {
            stalePlanTroops.Clear();
            foreach (var kv in plans)
            {
                if (kv.Key == null || kv.Key.health <= 0f) stalePlanTroops.Add(kv.Key);
            }
            for (int k = 0; k < stalePlanTroops.Count; k++) plans.Remove(stalePlanTroops[k]);
            stalePlanTroops.Clear();
        }

        // FIX: do NOT plans.Clear() here. The graph rebuilds every 30s, and wiping plans
        // made ships at sea re-plan from their home country (or from a coast they were
        // passing), which restarted the voyage. Plans only store world points, so they
        // stay valid across rebuilds.
        graphReady = true;
        buildInFlight = false;
        Debug.Log($"<color=cyan><b>[StrategicNav]</b></color> Navigation graph ready. {graph.Count} nations ({coastalCountries.Count} coastal). Water grid {gridW}x{gridH}.");
    }

    // =====================================================================
    //                       SEA PATHFINDING (WATER GRID + A*)
    // =====================================================================

    private IEnumerator BuildWaterGrid(int w, int h, Collider mapCol)
    {
        int s = Mathf.Max(1, seaGridStep);
        int gw = w / s + 1;
        int gh = h / s + 1;
        var grid = new bool[gw, gh];
        var gridLoose = new bool[gw, gh];
        int half = Mathf.Max(1, s / 2);
        int[] ox = { 0, -half, half, -half, half };
        int[] oy = { 0, -half, -half, half, half };

        for (int cy = 0; cy < gh; cy++)
        {
            for (int cx = 0; cx < gw; cx++)
            {
                int px = cx * s;
                int py = cy * s;
                // A cell counts as water if at least 2 of 5 samples are water.
                // This keeps thin straits (Gibraltar, Danish straits...) OPEN for pathfinding.
                int waterSamples = 0;
                for (int k = 0; k < 5; k++)
                {
                    int sx = Mathf.Clamp(px + ox[k], 0, w - 1);
                    int sy = Mathf.Clamp(py + oy[k], 0, h - 1);
                    if (provinceSelector.GetCountryIdAtPixel(sx, sy) == -1) waterSamples++;
                }
                grid[cx, cy] = waterSamples >= 2;

                // Loose grid: any water in a 3x3 sample pattern across the cell
                bool anyWater = waterSamples > 0;
                for (int ay = -1; ay <= 1 && !anyWater; ay++)
                    for (int ax = -1; ax <= 1 && !anyWater; ax++)
                    {
                        int sx = Mathf.Clamp(px + ax * half, 0, w - 1);
                        int sy = Mathf.Clamp(py + ay * half, 0, h - 1);
                        if (provinceSelector.GetCountryIdAtPixel(sx, sy) == -1) anyWater = true;
                    }
                gridLoose[cx, cy] = anyWater;
            }
            if (cy % 20 == 0) yield return null;
        }

        // Linear pixel <-> world mapping (assumes a flat map quad).
        mapP00 = provinceSelector.PixelToWorld(0, 0, mapCol);
        mapAxisX = provinceSelector.PixelToWorld(w - 1, 0, mapCol) - mapP00;
        mapAxisY = provinceSelector.PixelToWorld(0, h - 1, mapCol) - mapP00;
        mapPxW = w;
        mapPxH = h;

        // Mark water cells that touch land (coast hugging gets a path-cost penalty)
        var near = new bool[gw, gh];
        for (int y = 0; y < gh; y++)
            for (int x = 0; x < gw; x++)
            {
                if (!grid[x, y]) continue;
                for (int dy = -1; dy <= 1 && !near[x, y]; dy++)
                    for (int dx = -1; dx <= 1; dx++)
                    {
                        int nx = x + dx, ny = y + dy;
                        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
                        if (!grid[nx, ny]) { near[x, y] = true; break; }
                    }
            }

        waterGrid = grid;
        waterGridLoose = gridLoose;
        nearLand = near;
        gridW = gw;
        gridH = gh;

        aG = new float[gw * gh];
        aParent = new int[gw * gh];
        aGStamp = new int[gw * gh];
        aClosedStamp = new int[gw * gh];
        aStamp = 0;
    }

    /// <summary>
    /// True if the straight line from -> to stays over water (the last 'landingSlack'
    /// world units are ignored so ships may touch the beach at the end).
    /// </summary>
    public bool IsSeaLineClear(Vector3 from, Vector3 to, float landingSlack = -1f)
    {
        if (waterGrid == null) return true;
        if (landingSlack < 0f) landingSlack = waypointArrivalRadius * 2f;

        Vector2Int a = WorldToCell(from), b = WorldToCell(to);
        int n = Mathf.Max(4, Mathf.Max(Mathf.Abs(b.x - a.x), Mathf.Abs(b.y - a.y)) * 2);

        Vector3 f = new Vector3(from.x, 0f, from.z), t3 = new Vector3(to.x, 0f, to.z);
        float totalLen = Vector3.Distance(f, t3);

        for (int i = 0; i <= n; i++)
        {
            float t = (float)i / n;
            if (totalLen * (1f - t) <= landingSlack) break;
            int cx = Mathf.RoundToInt(Mathf.Lerp(a.x, b.x, t));
            int cy = Mathf.RoundToInt(Mathf.Lerp(a.y, b.y, t));
            if (!waterGrid[cx, cy]) return false;
        }
        return true;
    }

    /// <summary>Nearest water point to pos (used to push a ship back off the land).</summary>
    public bool TryGetNearestWaterPoint(Vector3 pos, out Vector3 water)
    {
        water = pos;
        if (waterGrid == null) return false;
        activeGrid = waterGridLoose != null ? waterGrid : null;
        if (activeGrid == null) return false;
        Vector2Int c = NearestWaterCell(WorldToCell(pos), 12);
        if (c.x < 0) return false;
        water = CellToWorld(c);
        return true;
    }

    private Vector2Int WorldToCell(Vector3 p)
    {
        // Exact mapping straight from ProvinceSelector (same one GetCountryIdAtWorldPoint uses).
        provinceSelector.WorldToPixel(p, out int px, out int py);
        int s = Mathf.Max(1, seaGridStep);
        int cx = Mathf.Clamp(Mathf.RoundToInt((float)px / s), 0, gridW - 1);
        int cy = Mathf.Clamp(Mathf.RoundToInt((float)py / s), 0, gridH - 1);
        return new Vector2Int(cx, cy);
    }

    private Vector3 CellToWorld(Vector2Int c)
    {
        int s = Mathf.Max(1, seaGridStep);
        int px = Mathf.Min(c.x * s, mapPxW - 1);
        int py = Mathf.Min(c.y * s, mapPxH - 1);
        return provinceSelector.PixelToWorld(px, py, GetMapCollider());
    }

    private Vector2Int NearestWaterCell(Vector2Int c, int maxR = 40)
    {
        if (activeGrid[c.x, c.y]) return c;
        for (int r = 1; r <= maxR; r++)
        {
            for (int dy = -r; dy <= r; dy++)
            {
                for (int dx = -r; dx <= r; dx++)
                {
                    if (Mathf.Abs(dx) != r && Mathf.Abs(dy) != r) continue; // ring only
                    int x = c.x + dx, y = c.y + dy;
                    if (x < 0 || y < 0 || x >= gridW || y >= gridH) continue;
                    if (activeGrid[x, y]) return new Vector2Int(x, y);
                }
            }
        }
        return new Vector2Int(-1, -1);
    }

    private bool WaterLineClear(Vector2Int a, Vector2Int b)
    {
        int x0 = a.x, y0 = a.y, x1 = b.x, y1 = b.y;
        int dx = Mathf.Abs(x1 - x0), dy = Mathf.Abs(y1 - y0);
        int sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        int err = dx - dy;
        while (true)
        {
            if (!activeGrid[x0, y0]) return false;
            bool isEnd = (x0 == a.x && y0 == a.y) || (x0 == b.x && y0 == b.y);
            if (!isEnd && activePenalty && nearLand[x0, y0]) return false; // don't cut corners along the coast
            if (x0 == x1 && y0 == y1) return true;
            int e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x0 += sx; }
            if (e2 < dx) { err += dx; y0 += sy; }
        }
    }

    /// <summary>
    /// Water-only A* between two world points. Returns simplified waypoints
    /// (start excluded, goal included), or null if no sea path exists.
    /// </summary>
    public List<Vector3> FindSeaPath(Vector3 fromWorld, Vector3 toWorld)
    {
        if (waterGrid == null) return null;

        // 1) normal search (keeps away from the coast)
        List<Vector3> path = FindSeaPathOnGrid(waterGrid, true, fromWorld, toWorld);
        if (path != null) return path;

        // 2) strict grid found no way (thin strait like the Bosphorus closed it): retry loose
        return FindSeaPathOnGrid(waterGridLoose, false, fromWorld, toWorld);
    }

    /// <summary>True if the grid cell under p is water on the LOOSE grid (thin straits count).</summary>
    public bool IsWaterCellLoose(Vector3 p)
    {
        if (waterGridLoose == null) return false;
        Vector2Int c = WorldToCell(p);
        return waterGridLoose[c.x, c.y];
    }

    private List<Vector3> FindSeaPathOnGrid(bool[,] grid, bool penalty, Vector3 fromWorld, Vector3 toWorld)
    {
        activeGrid = grid;
        activePenalty = penalty;

        Vector2Int start = NearestWaterCell(WorldToCell(fromWorld));
        Vector2Int goal = NearestWaterCell(WorldToCell(toWorld));
        if (start.x < 0 || goal.x < 0) return null;

        int W = gridW, H = gridH;
        if (aG == null || aG.Length != W * H) return null;

        aStamp++;
        int stamp = aStamp;
        float[] g = aG;
        int[] parent = aParent;

        int si = start.y * W + start.x;
        int gi = goal.y * W + goal.x;

        var sHeapNList = sHeapN;
        var sHeapFList = sHeapF;
        sHeapNList.Clear();
        sHeapFList.Clear();

        g[si] = 0f; aGStamp[si] = stamp; parent[si] = -1;
        SeaHeapPush(si, Heuristic(start.x, start.y, goal));

        while (sHeapNList.Count > 0)
        {
            int cur = SeaHeapPop();
            if (aClosedStamp[cur] == stamp) continue;
            aClosedStamp[cur] = stamp;
            if (cur == gi) break;

            int cx = cur % W, cy = cur / W;
            for (int dy = -1; dy <= 1; dy++)
            {
                for (int dx = -1; dx <= 1; dx++)
                {
                    if (dx == 0 && dy == 0) continue;
                    int nx = cx + dx, ny = cy + dy;
                    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                    if (!activeGrid[nx, ny]) continue;
                    // no corner cutting through land
                    if (dx != 0 && dy != 0 && (!activeGrid[cx + dx, cy] || !activeGrid[cx, cy + dy])) continue;

                    int ni = ny * W + nx;
                    if (aClosedStamp[ni] == stamp) continue;

                    float ng = g[cur] + ((dx != 0 && dy != 0) ? 1.4142f : 1f) * ((activePenalty && nearLand[nx, ny]) ? coastPenalty : 1f);
                    if (aGStamp[ni] != stamp || ng < g[ni])
                    {
                        g[ni] = ng;
                        aGStamp[ni] = stamp;
                        parent[ni] = cur;
                        SeaHeapPush(ni, ng + Heuristic(nx, ny, goal));
                    }
                }
            }
        }

        if (si != gi && aGStamp[gi] != stamp) return null; // unreachable

        sCells.Clear();
        for (int c = gi; c != -1; c = (aGStamp[c] == stamp ? parent[c] : -1)) sCells.Add(new Vector2Int(c % W, c / W));
        sCells.Reverse();

        // String-pulling: drop intermediate points that have a clear water line of sight.
        var result = new List<Vector3>();
        int anchor = 0;
        while (anchor < sCells.Count - 1)
        {
            int far = sCells.Count - 1;
            while (far > anchor + 1 && !WaterLineClear(sCells[anchor], sCells[far])) far--;
            result.Add(CellToWorld(sCells[far]));
            anchor = far;
        }
        return result;
    }

    private void SeaHeapPush(int node, float f)
    {
        sHeapN.Add(node);
        sHeapF.Add(f);
        int i = sHeapN.Count - 1;
        while (i > 0)
        {
            int p = (i - 1) >> 1;
            if (sHeapF[p] <= sHeapF[i]) break;
            int tn = sHeapN[i]; sHeapN[i] = sHeapN[p]; sHeapN[p] = tn;
            float tf = sHeapF[i]; sHeapF[i] = sHeapF[p]; sHeapF[p] = tf;
            i = p;
        }
    }

    private int SeaHeapPop()
    {
        int top = sHeapN[0];
        int last = sHeapN.Count - 1;
        sHeapN[0] = sHeapN[last];
        sHeapF[0] = sHeapF[last];
        sHeapN.RemoveAt(last);
        sHeapF.RemoveAt(last);
        int n = sHeapN.Count, i = 0;
        while (true)
        {
            int l = (i << 1) + 1, r = l + 1, m = i;
            if (l < n && sHeapF[l] < sHeapF[m]) m = l;
            if (r < n && sHeapF[r] < sHeapF[m]) m = r;
            if (m == i) break;
            int tn = sHeapN[i]; sHeapN[i] = sHeapN[m]; sHeapN[m] = tn;
            float tf = sHeapF[i]; sHeapF[i] = sHeapF[m]; sHeapF[m] = tf;
            i = m;
        }
        return top;
    }

    private static float Heuristic(int x, int y, Vector2Int goal)
    {
        float dx = Mathf.Abs(x - goal.x), dy = Mathf.Abs(y - goal.y);
        return (dx + dy) + (1.4142f - 2f) * Mathf.Min(dx, dy);
    }

    // =====================================================================
    //                              GRAPH HELPERS
    // =====================================================================

    private void TryAddEdge(int a, int b, int ax, int ay, int bx, int by, Collider mapCol,
                            Dictionary<int, List<Edge>> g, HashSet<int> coastal,
                            Dictionary<int, List<Vector3>> ports, Dictionary<long, Edge[]> seenPairs)
    {
        if (a == b) return;

        // Sea/coast edge: only raycast PixelToWorld if this country still needs port candidates
        if (a == -1 && b != -1)
        {
            coastal.Add(b);
            if (!ports.TryGetValue(b, out var existingPorts) || existingPorts.Count < 24)
            {
                Vector3 pb = provinceSelector.PixelToWorld(bx, by, mapCol);
                RegisterPort(ports, b, pb);
            }
            return;
        }
        if (b == -1 && a != -1)
        {
            coastal.Add(a);
            if (!ports.TryGetValue(a, out var existingPorts) || existingPorts.Count < 24)
            {
                Vector3 pa = provinceSelector.PixelToWorld(ax, ay, mapCol);
                RegisterPort(ports, a, pa);
            }
            return;
        }

        // Both are land countries: verify thin straits and capacity BEFORE calling PixelToWorld raycasts
        int steps = Mathf.Max(Mathf.Abs(bx - ax), Mathf.Abs(by - ay));
        for (int k = 1; k < steps; k++)
        {
            int mx = ax + (bx - ax) * k / steps;
            int my = ay + (by - ay) * k / steps;
            if (provinceSelector.GetCountryIdAtPixel(mx, my) == -1) return;
        }

        long key = PairKey(a, b);
        if (seenPairs.TryGetValue(key, out Edge[] pair))
        {
            bool cap0 = pair[0].crossFrom != null && pair[0].crossFrom.Count >= maxCrossingsPerBorder;
            bool cap1 = pair[1].crossFrom != null && pair[1].crossFrom.Count >= maxCrossingsPerBorder;
            if (cap0 && cap1) return;

            Vector3 pa = provinceSelector.PixelToWorld(ax, ay, mapCol);
            Vector3 pb = provinceSelector.PixelToWorld(bx, by, mapCol);
            bool sameOrientation = pair[0].toCountry == b;
            AddCrossing(pair[0], sameOrientation ? pa : pb, sameOrientation ? pb : pa);
            AddCrossing(pair[1], sameOrientation ? pb : pa, sameOrientation ? pa : pb);
            return;
        }

        Vector3 wpa = provinceSelector.PixelToWorld(ax, ay, mapCol);
        Vector3 wpb = provinceSelector.PixelToWorld(bx, by, mapCol);
        float dist = Mathf.Max(0.05f, Vector3.Distance(wpa, wpb));
        Edge ab = AddDirected(g, a, b, wpa, wpb, false, dist);
        Edge ba = AddDirected(g, b, a, wpb, wpa, false, dist);
        seenPairs[key] = new Edge[] { ab, ba };
    }

    private void AddCrossing(Edge e, Vector3 from, Vector3 to)
    {
        if (e.crossFrom == null)
        {
            e.crossFrom = new List<Vector3> { e.fromPoint };
            e.crossTo = new List<Vector3> { e.toPoint };
        }
        if (e.crossFrom.Count >= maxCrossingsPerBorder) return;
        float spacingSqr = crossingSpacing * crossingSpacing;
        for (int i = 0; i < e.crossFrom.Count; i++)
        {
            if ((e.crossFrom[i] - from).sqrMagnitude < spacingSqr) return;
        }
        e.crossFrom.Add(from);
        e.crossTo.Add(to);
    }

    /// <summary>Picks the border crossing of a land edge that is closest to 'from'.</summary>
    public static void PickCrossing(Edge e, Vector3 from, out Vector3 f, out Vector3 t)
    {
        f = e.fromPoint;
        t = e.toPoint;
        if (e.crossFrom == null) return;

        float best = float.PositiveInfinity;
        for (int i = 0; i < e.crossFrom.Count; i++)
        {
            float dx = e.crossFrom[i].x - from.x;
            float dz = e.crossFrom[i].z - from.z;
            float d = dx * dx + dz * dz;
            if (d < best) { best = d; f = e.crossFrom[i]; t = e.crossTo[i]; }
        }
    }

    private void RegisterPort(Dictionary<int, List<Vector3>> ports, int countryId, Vector3 point)
    {
        if (!ports.TryGetValue(countryId, out var list))
        {
            list = new List<Vector3>();
            ports[countryId] = list;
        }

        // Enforce minimum spacing so candidate ports are spread around the whole coast.
        const int maxPorts = 24;
        const float minPortSpacingSqr = 36f; // 6f * 6f

        if (list.Count >= maxPorts) return;
        for (int i = 0; i < list.Count; i++)
        {
            if ((list[i] - point).sqrMagnitude < minPortSpacingSqr) return;
        }

        list.Add(point);
    }

    private Edge AddDirected(Dictionary<int, List<Edge>> g, int from, int to, Vector3 fromPt, Vector3 toPt, bool isSea, float cost)
    {
        if (!g.TryGetValue(from, out var list)) { list = new List<Edge>(); g[from] = list; }
        Edge e = new Edge { toCountry = to, fromPoint = fromPt, toPoint = toPt, isSea = isSea, baseCost = cost };
        list.Add(e);
        return e;
    }

    private static long PairKey(int a, int b)
    {
        long lo = Mathf.Min(a, b) + 200000;
        long hi = Mathf.Max(a, b) + 200000;
        return (lo << 24) ^ hi;
    }

    public class RouteResult
    {
        public bool found;
        public float cost;
        public List<Edge> hops = new List<Edge>();
        public bool hasNavalCrossing = false;
    }

    public RouteResult FindRoute(int source, int target, int homeForRules, bool forceNaval = false, bool forceLand = false,
                                 Vector3? startPos = null, bool navalOnly = false)
    {
        RouteResult result = new RouteResult();
        if (!graphReady) return result;
        if (source == target) { result.found = true; return result; }

        // Handle case where unit is currently in ocean (source == -1)
        if (source == -1)
        {
            if (coastalPorts.TryGetValue(target, out var targetPorts) && targetPorts.Count > 0)
            {
                result.found = true;
                result.hasNavalCrossing = true;
                result.cost = 10f;
                result.hops.Add(new Edge
                {
                    toCountry = target,
                    fromPoint = targetPorts[0],
                    toPoint = targetPorts[0],
                    isSea = true,
                    baseCost = 10f
                });
                return result;
            }
            return result;
        }

        if (!graph.ContainsKey(source)) return result;

        rDist.Clear();
        rPrevEdge.Clear();
        rPrevNode.Clear();
        rVisited.Clear();
        rArrive.Clear();
        rHeapN.Clear();
        rHeapF.Clear();

        rDist[source] = 0f;
        if (startPos.HasValue) rArrive[source] = startPos.Value;
        RouteHeapPush(source, 0f);

        int iter = 0;
        while (rHeapN.Count > 0 && iter++ < 4096)
        {
            int u = RouteHeapPop();
            if (rVisited.Contains(u)) continue;
            if (u == target) break;
            rVisited.Add(u);

            if (!graph.TryGetValue(u, out var edges)) continue;
            float distU = rDist[u];
            bool hasHere = rArrive.TryGetValue(u, out Vector3 here);

            for (int ei = 0; ei < edges.Count; ei++)
            {
                Edge e = edges[ei];
                if (rVisited.Contains(e.toCountry)) continue;
                if (forceLand && e.isSea) continue;
                if (navalOnly && !e.isSea) continue;

                // FIX: a sea crossing may only end in the TARGET country.
                if (e.isSea && e.toCountry != target) continue;

                // --- DIPLOMACY CHECK: BLOCK TRANSIT THROUGH NEUTRAL COUNTRIES ---
                if (e.toCountry != -1 && e.toCountry != target)
                {
                    bool isSelf = (e.toCountry == homeForRules);
                    bool isAlly = AllianceManager.Instance != null && AllianceManager.Instance.AreAllies(homeForRules, e.toCountry);
                    bool isWar = AIManager.AreEffectivelyAtWar(homeForRules, e.toCountry);

                    if (!isSelf && !isAlly && !isWar)
                    {
                        continue; // Neutral country! Impassable for land transit.
                    }
                }

                Vector3 hopFrom = e.fromPoint, hopTo = e.toPoint;
                float walk = 0f;
                if (hasHere)
                {
                    if (!e.isSea) PickCrossing(e, here, out hopFrom, out hopTo);
                    float wx = hopFrom.x - here.x, wz = hopFrom.z - here.z;
                    walk = Mathf.Sqrt(wx * wx + wz * wz);
                }

                float edgeCost = e.baseCost;
                if (forceNaval && e.isSea) edgeCost *= 0.4f;

                float nd = distU + walk + edgeCost;

                if (!rDist.TryGetValue(e.toCountry, out float old) || nd < old)
                {
                    rDist[e.toCountry] = nd;
                    rPrevEdge[e.toCountry] = e;
                    rPrevNode[e.toCountry] = u;
                    rArrive[e.toCountry] = hopTo;
                    RouteHeapPush(e.toCountry, nd);
                }
            }
        }

        if (!rDist.ContainsKey(target)) return result;

        List<Edge> chain = new List<Edge>();
        int cur = target;
        int guard = 0;
        while (rPrevEdge.TryGetValue(cur, out Edge e) && guard++ < 2048)
        {
            chain.Add(e);
            if (e.isSea) result.hasNavalCrossing = true;
            cur = rPrevNode[cur];
            if (cur == source) break;
        }
        chain.Reverse();

        result.found = true;
        result.cost = rDist[target];
        result.hops = chain;
        return result;
    }

    private void RouteHeapPush(int node, float f)
    {
        rHeapN.Add(node);
        rHeapF.Add(f);
        int i = rHeapN.Count - 1;
        while (i > 0)
        {
            int p = (i - 1) >> 1;
            if (rHeapF[p] <= rHeapF[i]) break;
            int tn = rHeapN[i]; rHeapN[i] = rHeapN[p]; rHeapN[p] = tn;
            float tf = rHeapF[i]; rHeapF[i] = rHeapF[p]; rHeapF[p] = tf;
            i = p;
        }
    }

    private int RouteHeapPop()
    {
        int top = rHeapN[0];
        int last = rHeapN.Count - 1;
        rHeapN[0] = rHeapN[last];
        rHeapF[0] = rHeapF[last];
        rHeapN.RemoveAt(last);
        rHeapF.RemoveAt(last);
        int n = rHeapN.Count, i = 0;
        while (true)
        {
            int l = (i << 1) + 1, r = l + 1, m = i;
            if (l < n && rHeapF[l] < rHeapF[m]) m = l;
            if (r < n && rHeapF[r] < rHeapF[m]) m = r;
            if (m == i) break;
            int tn = rHeapN[i]; rHeapN[i] = rHeapN[m]; rHeapN[m] = tn;
            float tf = rHeapF[i]; rHeapF[i] = rHeapF[m]; rHeapF[m] = tf;
            i = m;
        }
        return top;
    }

    /// <summary>
    /// Gets the next invasion waypoint for a troop, smoothly progressing through
    /// land staging, embarkation, maritime transit (real water path), beachhead landing, and inland assault.
    /// </summary>
    public bool TryGetInvasionWaypoint(TroopUnit troop, int enemyId, TroopUnit.AutoInvasionType invasionType, out Vector3 waypoint)
    {
        waypoint = default;
        if (troop == null || provinceSelector == null || !graphReady) return false;

        Vector3 pos = troop.transform.position;
        int here = provinceSelector.GetCountryIdAtWorldPoint(pos);

        // If unit reached enemy inland territory and completed invasion
        if (here == enemyId)
        {
            Collider col = GetMapCollider();
            Vector3? unpainted = provinceSelector.GetUnpaintedEnemyPoint(enemyId, troop.ownerCountryId, col);
            if (unpainted.HasValue)
            {
                waypoint = unpainted.Value;
                return true;
            }
            return false;
        }

        PathPlan plan;
        bool hasPlan = plans.TryGetValue(troop, out plan);

        // If the troop is currently in ocean (here == -1) and has a valid naval plan,
        // do NOT wipe the plan or recompute with source = -1. Keep executing it.
        bool isMidSeaTransit = hasPlan && plan != null && plan.valid && plan.isNavalRoute && (here == -1 || troop.isAtSea);

        // FIX: once a NAVAL plan exists, never recompute it because the ship drifted over
        // a coastal pixel of another country (e.g. France while sailing past Brittany).
        // That recompute used source = France -> picked the Riviera port -> the "France bug".
        bool isNavalPlan = hasPlan && plan != null && plan.valid && plan.isNavalRoute;

        // Require the mismatch to persist briefly before it counts: a border pixel can report
        // the wrong country for a single frame, and that used to be enough to trigger a full
        // recompute (cursor reset to 0 + a fresh PickCrossing from right on top of the border),
        // which is what made troops stutter back and forth exactly at the crossing.
        const float SourceMismatchDebounce = 1f;
        bool rawSourceMismatch = hasPlan && !isNavalPlan && !isMidSeaTransit && plan.sourceCountryAtCompute != here && here != -1;
        if (hasPlan)
        {
            if (rawSourceMismatch)
            {
                if (plan.sourceMismatchSince < 0f) plan.sourceMismatchSince = Time.time;
            }
            else
            {
                plan.sourceMismatchSince = -1f;
            }
        }
        bool confirmedSourceMismatch = rawSourceMismatch && (Time.time - plan.sourceMismatchSince) >= SourceMismatchDebounce;

        bool needsRecompute = !hasPlan
            || plan.targetCountry != enemyId
            || confirmedSourceMismatch
            || (!isNavalPlan && !isMidSeaTransit && Time.time - plan.computedAt > PlanLifetime)
            || (plan.valid && plan.cursor >= plan.waypoints.Count);

        if (needsRecompute)
        {
            int sourceForRoute = (here == -1) ? troop.ownerCountryId : here;
            long failKey = (DirectedPairKey(sourceForRoute, enemyId) << 3) | (long)invasionType;
            if (failedRouteCooldown.TryGetValue(failKey, out float failUntil) && Time.time < failUntil)
            {
                return false;
            }

            if (Time.frameCount != lastPlanFrame)
            {
                lastPlanFrame = Time.frameCount;
                plansComputedThisFrame = 0;
            }
            bool isPlayerTroop = (troop.ownerCountryId == GameState.SelectedPlayerCountryId);
            if (!isPlayerTroop && plansComputedThisFrame >= MaxPlansPerFrame)
            {
                return false;
            }
            plansComputedThisFrame++;

            bool hasContiguousLand = HasContiguousLandRoute(sourceForRoute, enemyId);
            bool forceNaval = (invasionType == TroopUnit.AutoInvasionType.NavalOnly) || !hasContiguousLand;
            bool forceLand = (invasionType == TroopUnit.AutoInvasionType.LandOnly);

            plan = new PathPlan
            {
                targetCountry = enemyId,
                sourceCountryAtCompute = sourceForRoute,
                computedAt = Time.time,
                cursor = 0
            };

            // Enemy not reachable over land (or a naval invasion was ordered): sail straight from
            // our own coast. Do NOT chain through allied countries on foot - that sent Turkish
            // troops marching across NATO instead of sailing the Mediterranean.
            bool navalOnly = !forceLand &&
                             (invasionType == TroopUnit.AutoInvasionType.NavalOnly || !hasContiguousLand);

            RouteResult route = FindRoute(sourceForRoute, enemyId, troop.ownerCountryId, forceNaval, forceLand, pos, navalOnly);
            if (!route.found && navalOnly)
            {
                // Landlocked start (no port of its own): allow marching to a coastal ally first
                route = FindRoute(sourceForRoute, enemyId, troop.ownerCountryId, forceNaval, forceLand, pos, false);
            }

            if (route.found && route.hops.Count > 0)
            {
                plan.valid = true;
                plan.isNavalRoute = route.hasNavalCrossing;

                Vector3 cursorPos = pos; // where the troop will be after the previous hop
                for (int hi = 0; hi < route.hops.Count; hi++)
                {
                    Edge e = route.hops[hi];
                    if (e.isSea)
                    {
                        // 1. Embarkation port on home coast
                        plan.waypoints.Add(e.fromPoint);
                        plan.isSeaWaypoint.Add(false);

                        // 2. Real water route (around Iberia, through Gibraltar, etc.)
                        List<Vector3> seaPath = FindSeaPath(e.fromPoint, e.toPoint);
                        if (seaPath != null && seaPath.Count > 0)
                        {
                            for (int sp = 0; sp < seaPath.Count; sp++)
                            {
                                plan.waypoints.Add(seaPath[sp]);
                                plan.isSeaWaypoint.Add(true);
                            }
                        }
                        else
                        {
                            Debug.LogWarning("[StrategicNav] No sea path found, falling back to straight line.");
                            Vector3 seaDir = (e.toPoint - e.fromPoint).normalized;
                            plan.waypoints.Add(e.fromPoint + seaDir * 5f);
                            plan.isSeaWaypoint.Add(true);
                            plan.waypoints.Add((e.fromPoint + e.toPoint) * 0.5f);
                            plan.isSeaWaypoint.Add(true);
                            plan.waypoints.Add(e.toPoint - seaDir * 5f);
                            plan.isSeaWaypoint.Add(true);
                        }

                        // 3. Beachhead landing on enemy coast
                        plan.waypoints.Add(e.toPoint);
                        plan.isSeaWaypoint.Add(false);
                        cursorPos = e.toPoint;
                    }
                    else
                    {
                        // Land hop: use the border crossing NEAREST to the troop
                        PickCrossing(e, cursorPos, out Vector3 crossA, out Vector3 crossB);
                        // Walk to the crossing over ALLOWED ground only (goes around forbidden countries)
                        AddLandLeg(plan, cursorPos, crossA, troop.ownerCountryId);
                        plan.waypoints.Add(crossA);
                        plan.isSeaWaypoint.Add(false);
                        plan.waypoints.Add(crossB);
                        plan.isSeaWaypoint.Add(false);
                        cursorPos = crossB;
                    }
                }

                // Final inland assault objective inside enemy country
                Collider col = GetMapCollider();
                Vector3? enemyInland = provinceSelector.GetRandomWorldPointInCountry(enemyId, col);
                if (enemyInland.HasValue)
                {
                    AddLandLeg(plan, cursorPos, enemyInland.Value, troop.ownerCountryId);
                    plan.waypoints.Add(enemyInland.Value);
                    plan.isSeaWaypoint.Add(false);
                }
            }
            else
            {
                failedRouteCooldown[failKey] = Time.time + FailedRouteCooldownSeconds;
            }

            plans[troop] = plan;
        }

        if (!plan.valid || plan.waypoints.Count == 0) return false;

        // Advance cursor as unit reaches waypoints
        float arrivalSqr = waypointArrivalRadius * waypointArrivalRadius;
        while (plan.cursor < plan.waypoints.Count - 1 &&
               (pos - plan.waypoints[plan.cursor]).sqrMagnitude <= arrivalSqr)
        {
            plan.cursor++;
        }

        if (plan.cursor >= plan.waypoints.Count) return false;

        waypoint = plan.waypoints[plan.cursor];
        return true;
    }

    /// <summary>
    /// Overload for backward compatibility.
    /// </summary>
    public bool TryGetInvasionWaypoint(TroopUnit troop, int enemyId, out Vector3 waypoint)
    {
        return TryGetInvasionWaypoint(troop, enemyId, TroopUnit.AutoInvasionType.Any, out waypoint);
    }

    /// <summary>
    /// Returns the full list of remaining waypoints for real-time path visualization.
    /// </summary>
    public List<Vector3> GetInvasionWaypoints(TroopUnit troop)
    {
        if (troop == null || !plans.TryGetValue(troop, out PathPlan plan) || !plan.valid)
            return new List<Vector3>();

        List<Vector3> remaining = new List<Vector3>();
        for (int i = plan.cursor; i < plan.waypoints.Count; i++)
        {
            remaining.Add(plan.waypoints[i]);
        }
        return remaining;
    }

    public bool TryGetNextWaypoint(Vector3 pos, int ownerCountryId, int homeCountryId, out Vector3 waypoint)
    {
        waypoint = default;
        if (provinceSelector == null || !graphReady) return false;
        int here = provinceSelector.GetCountryIdAtWorldPoint(pos);

        RouteResult route = FindRoute(here, homeCountryId, ownerCountryId);
        if (!route.found || route.hops.Count == 0) return false;

        waypoint = route.hops[0].toPoint;
        return true;
    }

    public float GetCostAt(Vector3 pos, int homeCountryId, int enemyCountryId)
    {
        if (!graphReady) return 500f;
        int source = provinceSelector != null ? provinceSelector.GetCountryIdAtWorldPoint(pos) : -1;
        if (source == -1) source = homeCountryId;

        RouteResult route = FindRoute(source, enemyCountryId, homeCountryId);
        return route.found ? route.cost : 5000f;
    }

    public bool IsSegmentPassable(Vector3 from, Vector3 to, int homeCountryId)
    {
        if (provinceSelector == null) return true;
        int samples = Mathf.Max(2, segmentSampleCount);
        for (int i = 0; i <= samples; i++)
        {
            Vector3 p = Vector3.Lerp(from, to, (float)i / samples);
            int owner = provinceSelector.GetCountryIdAtWorldPoint(p);
            if (owner == -1 || owner == homeCountryId) continue;
            if (AllianceManager.Instance != null && AllianceManager.Instance.AreAllies(homeCountryId, owner)) continue;
            if (AIManager.AreEffectivelyAtWar(homeCountryId, owner)) continue;
            return false;
        }
        return true;
    }

    public bool IsReady => graphReady;
    public bool IsCoastal(int countryId) => coastalCountries.Contains(countryId);
    public void ClearPlan(TroopUnit troop) { if (troop != null) plans.Remove(troop); }
}