using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// Land pathfinding for StrategicNavigation (partial class).
///
/// WHY: the route planner only knew "Russia -> Belarus, cross at border point X". The walk from the
/// troop to that point was a STRAIGHT LINE, so it cut through Ukraine (forbidden), the troop slid
/// along the border, gave up after a few seconds, re-planned the same line, and so on forever.
///
/// FIX: every land leg is now an A* over a grid of cells the troop is ALLOWED to stand on
/// (own country, allies, countries at war). Forbidden countries and water are walls, so the path
/// naturally goes around them (the blue line in your drawing).
/// </summary>
public partial class StrategicNavigation
{
    [Header("Land Pathfinding (keeps troops out of forbidden countries)")]
    [Tooltip("Pixels per land-grid cell. Smaller = more precise but slower.")]
    public int landGridStep = 6;
    [Tooltip("Extra cost for cells touching forbidden land/water. Higher = route keeps away from borders.")]
    public float landNearPenalty = 3f;
    [Tooltip("Safety cap on A* node expansions per request.")]
    public int landMaxExpansions = 300000;

    private float[] lG;
    private int[] lParent;
    private int[] lOpenStamp;
    private int[] lClosedStamp;
    private int[] lCellStamp;
    private byte[] lCellVal;
    private int lStamp = 0;
    private int lW, lH, lStepUsed;
    private int lOwner;
    private readonly Dictionary<int, bool> lCountryOk = new Dictionary<int, bool>();
    private readonly List<float> hF = new List<float>();
    private readonly List<int> hN = new List<int>();
    private readonly List<Vector2Int> lCells = new List<Vector2Int>();
    private readonly List<Vector2Int> lKeep = new List<Vector2Int>();

    // ------------------------------------------------------------------ public API

    /// <summary>
    /// Land-only A* from -> to for a troop owned by 'owner'. Returns simplified waypoints
    /// (start excluded, goal included) or null if the goal cannot be reached on allowed ground.
    /// </summary>
    public List<Vector3> FindLandPath(Vector3 fromWorld, Vector3 toWorld, int owner)
    {
        if (provinceSelector == null || !graphReady || mapPxW <= 0) return null;
        EnsureLandBuffers();

        lOwner = owner;
        lCountryOk.Clear();
        lStamp++;

        Vector2Int start = NearestLandCell(ToLandCell(fromWorld), 10);
        Vector2Int goal = NearestLandCell(ToLandCell(toWorld), 10);
        if (start.x < 0 || goal.x < 0) return null;

        int sI = start.y * lW + start.x;
        int gI = goal.y * lW + goal.x;
        if (sI == gI) return new List<Vector3> { toWorld };

        // Fast-path: if the straight grid line has clear allowed ground & isn't border-hugging, skip A* completely.
        if (LandLineClear(start, goal)) return new List<Vector3> { toWorld };

        hN.Clear();
        hF.Clear();
        lG[sI] = 0f;
        lParent[sI] = -1;
        lOpenStamp[sI] = lStamp;
        HeapPush(sI, 1.25f * LandHeuristic(start.x, start.y, goal.x, goal.y));

        int effectiveCap = Mathf.Min(landMaxExpansions, 45000);
        int expansions = 0;
        bool found = false;
        while (hN.Count > 0 && expansions < effectiveCap)
        {
            int cur = HeapPop();
            if (lClosedStamp[cur] == lStamp) continue;
            lClosedStamp[cur] = lStamp;
            expansions++;
            if (cur == gI) { found = true; break; }

            int cx = cur % lW;
            int cy = cur / lW;
            for (int dy = -1; dy <= 1; dy++)
            {
                for (int dx = -1; dx <= 1; dx++)
                {
                    if (dx == 0 && dy == 0) continue;
                    int nx = cx + dx, ny = cy + dy;
                    if (!LandCellOk(nx, ny)) continue;
                    // no cutting corners between two blocked cells
                    if (dx != 0 && dy != 0 && (!LandCellOk(cx + dx, cy) || !LandCellOk(cx, cy + dy))) continue;

                    int ni = ny * lW + nx;
                    if (lClosedStamp[ni] == lStamp) continue;

                    float step = (dx != 0 && dy != 0) ? 1.414f : 1f;
                    if (LandCellNear(nx, ny)) step += landNearPenalty;

                    float g = lG[cur] + step;
                    if (lOpenStamp[ni] != lStamp || g < lG[ni])
                    {
                        lOpenStamp[ni] = lStamp;
                        lG[ni] = g;
                        lParent[ni] = cur;
                        HeapPush(ni, g + 1.25f * LandHeuristic(nx, ny, goal.x, goal.y));
                    }
                }
            }
        }

        if (!found) return null;

        // rebuild cell chain
        lCells.Clear();
        for (int n = gI; n != -1; n = lParent[n]) lCells.Add(new Vector2Int(n % lW, n / lW));
        lCells.Reverse(); // start ... goal

        // string-pulling: keep only the cells needed to stay on clear ground
        lKeep.Clear();
        int i = 0;
        while (i < lCells.Count - 1)
        {
            int j = lCells.Count - 1;
            while (j > i + 1 && !LandLineClear(lCells[i], lCells[j])) j--;
            lKeep.Add(lCells[j]);
            i = j;
        }

        List<Vector3> result = new List<Vector3>(lKeep.Count);
        for (int k = 0; k < lKeep.Count; k++) result.Add(LandCellToWorld(lKeep[k]));

        // end exactly on the requested point when it is standable
        Vector2Int exact = ToLandCell(toWorld);
        if (result.Count > 0 && LandCellOk(exact.x, exact.y)) result[result.Count - 1] = toWorld;
        return result;
    }

    // ------------------------------------------------------------------ plan integration

    /// <summary>Appends the land path from -> to to the plan (all but the last point; the caller adds the target itself).</summary>
    private void AddLandLeg(PathPlan plan, Vector3 from, Vector3 to, int owner)
    {
        if ((to - from).sqrMagnitude < 4f) return;
        List<Vector3> path = FindLandPath(from, to, owner);
        if (path == null || path.Count == 0) return; // no allowed route: old straight line behaviour
        for (int k = 0; k < path.Count - 1; k++)
        {
            plan.waypoints.Add(path[k]);
            plan.isSeaWaypoint.Add(false);
        }
    }

    // ------------------------------------------------------------------ grid helpers

    private void EnsureLandBuffers()
    {
        int s = Mathf.Max(1, landGridStep);
        int w = mapPxW / s + 1;
        int h = mapPxH / s + 1;
        if (lG != null && lW == w && lH == h && lStepUsed == s) return;

        lW = w; lH = h; lStepUsed = s;
        int n = w * h;
        lG = new float[n];
        lParent = new int[n];
        lOpenStamp = new int[n];
        lClosedStamp = new int[n];
        lCellStamp = new int[n];
        lCellVal = new byte[n];
        lStamp = 0;
    }

    private bool LandCountryOk(int id)
    {
        if (id == -1) return false; // water
        if (id == lOwner) return true;
        if (lCountryOk.TryGetValue(id, out bool ok)) return ok;
        ok = (AllianceManager.Instance != null && AllianceManager.Instance.AreAllies(lOwner, id)) ||
             AIManager.AreEffectivelyAtWar(lOwner, id);
        lCountryOk[id] = ok;
        return ok;
    }

    private bool LandCellOk(int cx, int cy)
    {
        if (cx < 0 || cy < 0 || cx >= lW || cy >= lH) return false;
        int idx = cy * lW + cx;
        if (lCellStamp[idx] == lStamp) return lCellVal[idx] == 1;

        int s = lStepUsed;
        int px = Mathf.Min(cx * s, mapPxW - 1);
        int py = Mathf.Min(cy * s, mapPxH - 1);
        bool ok = LandCountryOk(provinceSelector.GetCountryIdAtPixel(px, py));
        lCellStamp[idx] = lStamp;
        lCellVal[idx] = (byte)(ok ? 1 : 0);
        return ok;
    }

    private bool LandCellNear(int cx, int cy)
    {
        return !LandCellOk(cx + 1, cy) || !LandCellOk(cx - 1, cy) || !LandCellOk(cx, cy + 1) || !LandCellOk(cx, cy - 1);
    }

    private Vector2Int ToLandCell(Vector3 world)
    {
        provinceSelector.WorldToPixel(world, out int px, out int py);
        int s = lStepUsed;
        int cx = Mathf.Clamp(Mathf.RoundToInt((float)px / s), 0, lW - 1);
        int cy = Mathf.Clamp(Mathf.RoundToInt((float)py / s), 0, lH - 1);
        return new Vector2Int(cx, cy);
    }

    private Vector3 LandCellToWorld(Vector2Int c)
    {
        int s = lStepUsed;
        int px = Mathf.Min(c.x * s, mapPxW - 1);
        int py = Mathf.Min(c.y * s, mapPxH - 1);
        return provinceSelector.PixelToWorld(px, py, GetMapCollider());
    }

    private Vector2Int NearestLandCell(Vector2Int c, int maxR)
    {
        if (LandCellOk(c.x, c.y)) return c;
        for (int r = 1; r <= maxR; r++)
        {
            for (int dy = -r; dy <= r; dy++)
            {
                for (int dx = -r; dx <= r; dx++)
                {
                    if (Mathf.Abs(dx) != r && Mathf.Abs(dy) != r) continue; // ring only
                    if (LandCellOk(c.x + dx, c.y + dy)) return new Vector2Int(c.x + dx, c.y + dy);
                }
            }
        }
        return new Vector2Int(-1, -1);
    }

    /// <summary>Bresenham check: every cell strictly between a and b must be allowed AND not touching forbidden ground.</summary>
    private bool LandLineClear(Vector2Int a, Vector2Int b)
    {
        int x0 = a.x, y0 = a.y, x1 = b.x, y1 = b.y;
        int dx = Mathf.Abs(x1 - x0), dy = Mathf.Abs(y1 - y0);
        int sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        int err = dx - dy;
        while (true)
        {
            bool isEnd = (x0 == a.x && y0 == a.y) || (x0 == b.x && y0 == b.y);
            if (!LandCellOk(x0, y0)) return false;
            if (!isEnd && LandCellNear(x0, y0)) return false;
            if (x0 == x1 && y0 == y1) return true;
            int e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x0 += sx; }
            if (e2 < dx) { err += dx; y0 += sy; }
        }
    }

    private static float LandHeuristic(int x, int y, int gx, int gy)
    {
        float dx = Mathf.Abs(x - gx), dy = Mathf.Abs(y - gy);
        return (dx + dy) - 0.586f * Mathf.Min(dx, dy);
    }

    // ------------------------------------------------------------------ tiny binary heap

    private void HeapPush(int node, float f)
    {
        hN.Add(node); hF.Add(f);
        int i = hN.Count - 1;
        while (i > 0)
        {
            int p = (i - 1) / 2;
            if (hF[p] <= hF[i]) break;
            HeapSwap(i, p);
            i = p;
        }
    }

    private int HeapPop()
    {
        int top = hN[0];
        int last = hN.Count - 1;
        hN[0] = hN[last]; hF[0] = hF[last];
        hN.RemoveAt(last); hF.RemoveAt(last);
        int n = hN.Count, i = 0;
        while (true)
        {
            int l = 2 * i + 1, r = l + 1, m = i;
            if (l < n && hF[l] < hF[m]) m = l;
            if (r < n && hF[r] < hF[m]) m = r;
            if (m == i) break;
            HeapSwap(i, m);
            i = m;
        }
        return top;
    }

    private void HeapSwap(int a, int b)
    {
        int tn = hN[a]; hN[a] = hN[b]; hN[b] = tn;
        float tf = hF[a]; hF[a] = hF[b]; hF[b] = tf;
    }
}