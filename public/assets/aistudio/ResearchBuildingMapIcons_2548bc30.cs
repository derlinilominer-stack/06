using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// Places small HOI4-style building icons (Research Lab, Experimental Facility,
/// Research Facility) at random points inside each country's own territory, purely as
/// a visual/informational layer on the strategic map. It reads country territory the
/// same way CapitulationManager / CityBuilder do (provinceSelector.worldData.countries +
/// GetRandomWorldPointInCountry), so it doesn't need anything that isn't already in your
/// project.
///
/// This does NOT grant any research bonus by itself yet -- it's the visual/placement layer.
/// Once you have an actual tech-tree manager, read AllFacilities / CountOfType(countryId, type)
/// from it to turn "has 2 Research Labs" into a real research-speed bonus.
///
/// Drop this on any object in the scene (same GameObject as ProvinceSelector is fine) and
/// assign provinceSelector if it isn't auto-found.
/// </summary>
public class ResearchBuildingMapIcons : MonoBehaviour
{
    public static ResearchBuildingMapIcons Instance { get; private set; }

    public enum FacilityType { ResearchLab, ExperimentalFacility, ResearchFacility }

    [System.Serializable]
    public class FacilityIconSet
    {
        public FacilityType type;
        [Tooltip("Optional icon texture drawn on the badge. Leave empty for a flat colored badge.")]
        public Sprite icon;
        [Tooltip("Flat badge color behind/around the icon, HOI4 building-icon style.")]
        public Color badgeColor = Color.white;
        [Tooltip("How many of this type get scattered per country.")]
        public int countPerCountry = 1;
    }

    [Header("References (auto-found if left empty)")]
    public ProvinceSelector provinceSelector;
    public Camera cam;

    [Header("Icon sets")]
    public List<FacilityIconSet> facilityTypes = new List<FacilityIconSet>
    {
        new FacilityIconSet { type = FacilityType.ResearchLab,          countPerCountry = 2, badgeColor = new Color(0.25f, 0.55f, 0.95f) },
        new FacilityIconSet { type = FacilityType.ExperimentalFacility, countPerCountry = 1, badgeColor = new Color(0.85f, 0.35f, 0.15f) },
        new FacilityIconSet { type = FacilityType.ResearchFacility,     countPerCountry = 1, badgeColor = new Color(0.35f, 0.80f, 0.35f) },
    };

    [Header("Visuals")]
    public float iconWorldSize = 1.4f;
    public float iconFloatHeight = 0.6f;

    [Header("Fog of info")]
    [Tooltip("If true, only show icons belonging to your own country or the country you're currently inspecting (same rule ProvinceSelector uses for troop visibility).")]
    public bool onlyShowPlayerAndInspected = true;

    public readonly List<ResearchBuildingIcon> AllFacilities = new List<ResearchBuildingIcon>();

    private bool hasGenerated = false;
    private int lastPlayerId = int.MinValue;
    private int lastInspectedId = int.MinValue;

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    void Start()
    {
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (cam == null) cam = Camera.main;

        // Wait a beat so ProvinceSelector has finished building countryPixelsCache (same delay CapitulationManager uses).
        Invoke(nameof(GenerateAllFacilities), 1.0f);
    }

    void Update()
    {
        if (!hasGenerated || !onlyShowPlayerAndInspected) return;

        int playerId = GameState.SelectedPlayerCountryId;
        int inspectedId = provinceSelector != null ? provinceSelector.CurrentInspectedCountryId : -1;
        if (playerId == lastPlayerId && inspectedId == lastInspectedId) return;

        lastPlayerId = playerId;
        lastInspectedId = inspectedId;
        RefreshVisibility();
    }

    [ContextMenu("Regenerate Facilities")]
    public void GenerateAllFacilities()
    {
        if (hasGenerated) return;
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector == null || provinceSelector.worldData == null || provinceSelector.worldData.countries == null) return;

        Collider mapCollider = provinceSelector.GetComponent<Collider>();
        if (mapCollider == null) return;

        foreach (CountryData cd in provinceSelector.worldData.countries)
        {
            // Water / unassigned territory has no CountryData entry so this naturally skips the ocean.
            foreach (FacilityIconSet set in facilityTypes)
            {
                for (int i = 0; i < set.countPerCountry; i++)
                {
                    Vector3? pos = provinceSelector.GetRandomWorldPointInCountry(cd.id, mapCollider);
                    if (!pos.HasValue) continue;
                    SpawnIcon(set, cd.id, pos.Value + Vector3.up * iconFloatHeight);
                }
            }
        }

        hasGenerated = true;
        RefreshVisibility();
        Debug.Log($"<color=cyan><b>[RESEARCH ICONS]</b></color> Placed {AllFacilities.Count} research buildings across {provinceSelector.worldData.countries.Count} countries.");
    }

    private void SpawnIcon(FacilityIconSet set, int countryId, Vector3 worldPos)
    {
        GameObject go = new GameObject($"{set.type}_{countryId}");
        go.transform.SetParent(transform, true);
        go.transform.position = worldPos;

        GameObject badge = GameObject.CreatePrimitive(PrimitiveType.Quad);
        badge.name = "Badge";
        badge.transform.SetParent(go.transform, false);
        badge.transform.localScale = Vector3.one * iconWorldSize;

        Collider badgeCol = badge.GetComponent<Collider>();
        if (badgeCol != null) Destroy(badgeCol);

        MeshRenderer mr = badge.GetComponent<MeshRenderer>();
        Material mat = new Material(Shader.Find("Sprites/Default"));
        mat.color = set.badgeColor;
        if (set.icon != null) mat.mainTexture = set.icon.texture;
        mr.sharedMaterial = mat;

        // Click target lives on the parent so ResearchBuildingIcon.OnMouseDown fires.
        BoxCollider clickCollider = go.AddComponent<BoxCollider>();
        clickCollider.size = Vector3.one * iconWorldSize;
        clickCollider.isTrigger = true;

        ResearchBuildingIcon icon = go.AddComponent<ResearchBuildingIcon>();
        icon.Initialize(set.type, countryId, cam);

        AllFacilities.Add(icon);
    }

    private void RefreshVisibility()
    {
        if (!onlyShowPlayerAndInspected)
        {
            foreach (ResearchBuildingIcon f in AllFacilities) if (f != null) f.gameObject.SetActive(true);
            return;
        }

        int playerId = GameState.SelectedPlayerCountryId;
        int inspectedId = provinceSelector != null ? provinceSelector.CurrentInspectedCountryId : -1;

        foreach (ResearchBuildingIcon f in AllFacilities)
        {
            if (f == null) continue;
            bool visible = f.countryId == playerId || f.countryId == inspectedId;
            f.gameObject.SetActive(visible);
        }
    }

    public List<ResearchBuildingIcon> GetFacilitiesForCountry(int countryId)
    {
        List<ResearchBuildingIcon> result = new List<ResearchBuildingIcon>();
        foreach (ResearchBuildingIcon f in AllFacilities)
            if (f != null && f.countryId == countryId) result.Add(f);
        return result;
    }

    public int CountOfType(int countryId, FacilityType type)
    {
        int c = 0;
        foreach (ResearchBuildingIcon f in AllFacilities)
            if (f != null && f.countryId == countryId && f.facilityType == type) c++;
        return c;
    }
}
