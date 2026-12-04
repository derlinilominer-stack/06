using UnityEngine;

/// <summary>
/// Centralized terrain snapper using the exact downward-raycast algorithm from TroopUnit.
/// Can be called statically or attached as a component to any world object.
/// </summary>
[DisallowMultipleComponent]
public class TerrainSnapper : MonoBehaviour
{
    [Tooltip("Height offset above the terrain surface (TroopUnit uses 0.05f).")]
    public float surfaceOffset = 0.05f;

    [Tooltip("Snap continuously every frame (useful for moving objects) or only once on Start.")]
    public bool snapEveryFrame = false;

    private static ProvinceSelector cachedSelector;
    private static Collider cachedMapCollider;

    void Start()
    {
        Snap(transform, surfaceOffset);
    }

    void Update()
    {
        if (snapEveryFrame)
        {
            Snap(transform, surfaceOffset);
        }
    }

    /// <summary>
    /// Snaps any Transform to the world map terrain using the TroopUnit downward raycast.
    /// </summary>
    public static bool Snap(Transform target, float offset = 0.05f)
    {
        if (target == null) return false;

        Collider col = GetMapCollider();
        if (col == null) return false;

        Vector3 rayStart = new Vector3(target.position.x, target.position.y + 30f, target.position.z);
        if (col.Raycast(new Ray(rayStart, Vector3.down), out RaycastHit hit, 100f))
        {
            target.position = new Vector3(target.position.x, hit.point.y + offset, target.position.z);
            return true;
        }

        return false;
    }

    /// <summary>
    /// Snaps an arbitrary world-space position to the terrain and returns the adjusted point.
    /// </summary>
    public static Vector3 SnapPosition(Vector3 position, float offset = 0.05f)
    {
        Collider col = GetMapCollider();
        if (col == null) return position;

        Vector3 rayStart = new Vector3(position.x, position.y + 30f, position.z);
        if (col.Raycast(new Ray(rayStart, Vector3.down), out RaycastHit hit, 100f))
        {
            return new Vector3(position.x, hit.point.y + offset, position.z);
        }

        return position;
    }

    private static Collider GetMapCollider()
    {
        if (cachedMapCollider != null) return cachedMapCollider;

        if (AIManager.Instance != null && AIManager.Instance.worldMapCollider != null)
        {
            cachedMapCollider = AIManager.Instance.worldMapCollider;
            return cachedMapCollider;
        }

        if (cachedSelector == null) cachedSelector = Object.FindObjectOfType<ProvinceSelector>();
        if (cachedSelector != null)
        {
            cachedMapCollider = cachedSelector.GetComponent<Collider>();
            return cachedMapCollider;
        }

        return null;
    }
}