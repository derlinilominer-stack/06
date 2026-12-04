using UnityEngine;

/// <summary>One placed naval port. Billboards toward the camera like the research badges.</summary>
public class NavyPort : MonoBehaviour
{
    public int countryId;
    public float cost;
    private Camera cam;

    public void Initialize(int ownerCountryId, float buildCost, Camera camera)
    {
        countryId = ownerCountryId;
        cost = buildCost;
        cam = camera;
    }

    void LateUpdate()
    {
        if (cam == null) cam = Camera.main;
        if (cam == null) return;
        transform.rotation = Quaternion.LookRotation(transform.position - cam.transform.position);
    }
}
