using UnityEngine;
using System.Collections.Generic;

[System.Serializable]
public class DivisionTemplate
{
    public string templateId;
    public string templateName = "Standard Infantry Division";
    public DivisionType primaryType = DivisionType.Infantry;

    // Battalion Counts
    public int infantryBattalions = 9;
    public int tankBattalions = 0;
    public int motorizedBattalions = 0;
    public int artilleryBattalions = 2;
    public int heliBattalions = 0;

    // Dynamic HOI4 Stats
    public float SoftAttack => (infantryBattalions * 8f) + (motorizedBattalions * 10f) + (artilleryBattalions * 35f);
    public float HardAttack => (tankBattalions * 32f) + (artilleryBattalions * 6f) + (heliBattalions * 22f);
    public float Defense => (infantryBattalions * 22f) + (motorizedBattalions * 24f) + (tankBattalions * 18f);
    public float Breakthrough => (tankBattalions * 36f) + (motorizedBattalions * 16f) + (heliBattalions * 20f);
    public int CombatWidth => (infantryBattalions * 2) + (motorizedBattalions * 2) + (tankBattalions * 2) + (artilleryBattalions * 3) + (heliBattalions * 1);
    public float MaxOrganization => Mathf.Clamp(60f - (artilleryBattalions * 4f) + (infantryBattalions * 3f), 20f, 90f);

    public float ManpowerCost => (infantryBattalions * 1000f) + (motorizedBattalions * 1200f) + (tankBattalions * 500f) + (artilleryBattalions * 500f) + (heliBattalions * 200f);
    public float EquipmentCost => (tankBattalions * 50f) + (motorizedBattalions * 60f) + (artilleryBattalions * 36f) + (heliBattalions * 12f) + (infantryBattalions * 100f);
}

public class HOI4TemplateManager : MonoBehaviour
{
    public static HOI4TemplateManager Instance { get; private set; }

    private readonly Dictionary<int, List<DivisionTemplate>> countryTemplates = new Dictionary<int, List<DivisionTemplate>>();

    void Awake()
    {
        if (Instance == null) Instance = this;
        else Destroy(gameObject);
    }

    public List<DivisionTemplate> GetTemplates(int countryId)
    {
        if (!countryTemplates.TryGetValue(countryId, out var list))
        {
            list = new List<DivisionTemplate>
            {
                new DivisionTemplate { templateId = "inf_std", templateName = "Infantry Division (24w)", primaryType = DivisionType.Infantry, infantryBattalions = 9, artilleryBattalions = 2 },
                new DivisionTemplate { templateId = "arm_std", templateName = "Armored Spearhead (30w)", primaryType = DivisionType.Tank, tankBattalions = 6, motorizedBattalions = 6, artilleryBattalions = 2 },
                new DivisionTemplate { templateId = "mot_std", templateName = "Motorized Infantry (20w)", primaryType = DivisionType.Motorized, motorizedBattalions = 8, artilleryBattalions = 2 },
                new DivisionTemplate { templateId = "art_std", templateName = "Heavy Artillery Brigade (18w)", primaryType = DivisionType.Artillery, infantryBattalions = 6, artilleryBattalions = 4 },
                new DivisionTemplate { templateId = "air_std", templateName = "Air Cavalry Squadron (15w)", primaryType = DivisionType.Heli, heliBattalions = 5, motorizedBattalions = 4 }
            };
            countryTemplates[countryId] = list;
        }
        return list;
    }

    public void SaveTemplate(int countryId, DivisionTemplate template)
    {
        var list = GetTemplates(countryId);
        int idx = list.FindIndex(t => t.templateId == template.templateId);
        if (idx >= 0) list[idx] = template;
        else list.Add(template);
    }
}