using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// Keeps the border / frontline lines between you and a target country UP TO DATE.
/// Before, the line was computed once when you pressed the button and never changed, so after
/// you conquered land it no longer matched the real border. Now every tracked pair is recomputed
/// every few seconds (one pair per frame at most, so it never causes a hitch) and ALL border
/// chains are drawn, not just the first one.
///
/// Invasion lines (red) disappear by themselves when the war ends. Patrol lines (yellow) stay.
/// </summary>
public class FrontlineRefresher : MonoBehaviour
{
    private static FrontlineRefresher _instance;
    public static FrontlineRefresher Ensure()
    {
        if (_instance == null)
        {
            _instance = FindObjectOfType<FrontlineRefresher>();
            if (_instance == null) _instance = new GameObject("FrontlineRefresher").AddComponent<FrontlineRefresher>();
        }
        return _instance;
    }

    [Header("Look")]
    public float lineWidth = 1.6f;
    [Tooltip("Lift the line above the map so it never sinks into the terrain.")]
    public float lift = 0.35f;
    public Color invasionColor = new Color(1f, 0.25f, 0.2f, 1f);
    public Color patrolColor = new Color(1f, 0.9f, 0.1f, 1f);

    [Header("Refresh")]
    [Tooltip("Seconds between two refreshes of the same border.")]
    public float refreshInterval = 3f;
    [Tooltip("Border scan resolution in pixels (bigger = faster, less precise).")]
    public int sampleStep = 4;

    private class Line
    {
        public int owner, target;
        public bool invasion;
        public Color color;
        public float nextRefresh;
        public List<LineRenderer> renderers = new List<LineRenderer>();
    }

    private readonly List<Line> lines = new List<Line>();
    private ProvinceSelector ps;
    private Collider mapCol;
    private Material mat;

    // ------------------------------------------------------------------ API

    public void Track(int owner, int target, bool invasion)
    {
        if (target < 0 || target == owner) return;
        Line l = lines.Find(x => x.owner == owner && x.target == target);
        if (l == null)
        {
            l = new Line { owner = owner, target = target };
            lines.Add(l);
        }
        l.invasion = invasion;
        l.color = invasion ? invasionColor : patrolColor;
        l.nextRefresh = 0f; // refresh on the next frame
    }

    public void Untrack(int owner, int target)
    {
        Line l = lines.Find(x => x.owner == owner && x.target == target);
        if (l != null) Remove(l);
    }

    public void ClearAll()
    {
        for (int i = lines.Count - 1; i >= 0; i--) Remove(lines[i]);
    }

    // ------------------------------------------------------------------ update

    void Update()
    {
        if (lines.Count == 0) return;
        if (ps == null) ps = FindObjectOfType<ProvinceSelector>();
        if (ps == null) return;
        if (mapCol == null) mapCol = ps.GetComponent<Collider>();
        if (mapCol == null) return;

        // one border per frame at most
        for (int i = 0; i < lines.Count; i++)
        {
            Line l = lines[i];
            if (Time.time < l.nextRefresh) continue;

            if (l.invasion && DiplomacyManager.Instance != null && !DiplomacyManager.Instance.AreAtWar(l.owner, l.target))
            {
                Remove(l);
                return;
            }

            Rebuild(l);
            l.nextRefresh = Time.time + refreshInterval;
            return;
        }
    }

    private void Rebuild(Line l)
    {
        List<List<Vector3>> chains = ps.FindSharedBorderChains(l.owner, l.target, mapCol, Mathf.Max(1, sampleStep));

        while (l.renderers.Count < chains.Count) l.renderers.Add(NewRenderer());
        while (l.renderers.Count > chains.Count)
        {
            LineRenderer extra = l.renderers[l.renderers.Count - 1];
            if (extra != null) Destroy(extra.gameObject);
            l.renderers.RemoveAt(l.renderers.Count - 1);
        }

        for (int c = 0; c < chains.Count; c++)
        {
            LineRenderer lr = l.renderers[c];
            lr.startWidth = lr.endWidth = lineWidth;
            lr.startColor = lr.endColor = l.color;
            List<Vector3> pts = chains[c];
            lr.positionCount = pts.Count;
            for (int k = 0; k < pts.Count; k++)
            {
                Vector3 p = pts[k];
                p.y += lift;
                lr.SetPosition(k, p);
            }
        }
    }

    private LineRenderer NewRenderer()
    {
        if (mat == null) mat = new Material(Shader.Find("Sprites/Default"));
        GameObject go = new GameObject("Frontline");
        go.transform.SetParent(transform, false);
        LineRenderer lr = go.AddComponent<LineRenderer>();
        lr.sharedMaterial = mat;
        lr.useWorldSpace = true;
        lr.numCapVertices = 2;
        lr.numCornerVertices = 2;
        return lr;
    }

    private void Remove(Line l)
    {
        foreach (LineRenderer r in l.renderers) if (r != null) Destroy(r.gameObject);
        l.renderers.Clear();
        lines.Remove(l);
    }
}
