using UnityEngine;

/// <summary>
/// One placed research-building badge on the map. Faces the camera every frame and
/// raises OnFacilityClicked when clicked (needs its own BoxCollider -- already added
/// by ResearchBuildingMapIcons.SpawnIcon). Hook a UI panel to OnFacilityClicked to show
/// the facility's name/type/owner, the same way other click-for-info windows in the
/// project work.
/// </summary>
public class ResearchBuildingIcon : MonoBehaviour
{
    public static System.Action<ResearchBuildingIcon> OnFacilityClicked;

    public ResearchBuildingMapIcons.FacilityType facilityType;
    public int countryId;

    private Camera cam;

    public void Initialize(ResearchBuildingMapIcons.FacilityType type, int ownerCountryId, Camera camera)
    {
        facilityType = type;
        countryId = ownerCountryId;
        cam = camera;
    }

    void LateUpdate()
    {
        if (cam == null) cam = Camera.main;
        if (cam == null) return;
        transform.rotation = Quaternion.LookRotation(transform.position - cam.transform.position);
    }

    void OnMouseDown()
    {
        OnFacilityClicked?.Invoke(this);
    }

    public string DisplayName()
    {
        switch (facilityType)
        {
            case ResearchBuildingMapIcons.FacilityType.ResearchLab: return "Research Lab";
            case ResearchBuildingMapIcons.FacilityType.ExperimentalFacility: return "Experimental Facility";
            case ResearchBuildingMapIcons.FacilityType.ResearchFacility: return "Research Facility";
            default: return "Research Building";
        }
    }
}
