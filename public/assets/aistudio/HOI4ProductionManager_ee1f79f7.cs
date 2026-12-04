using UnityEngine;
using System.Collections.Generic;

public class HOI4ProductionManager : MonoBehaviour
{
    public static HOI4ProductionManager Instance { get; private set; }

    [System.Serializable]
    public class ProductionLine
    {
        public string lineId;
        public DivisionType type;
        public int assignedFactories = 1;
        public int productionLevel = 1;
        public float efficiency = 0.5f;
        public float DailyRate => assignedFactories * (0.25f * productionLevel) * efficiency;
    }

    [System.Serializable]
    public class CountryProductionData
    {
        public int countryId;
        public int totalMilitaryFactories = 10;
        public List<ProductionLine> lines = new List<ProductionLine>();
    }

    [System.Serializable]
    public class TrainingDivision
    {
        public string queueId;
        public int countryId;
        public string divisionName;
        public DivisionType type;
        public string templateId;

        public float currentProgress = 0f;
        public float equipmentFulfillment = 0f;
        public float trainingDuration = 18f;
        public bool isCompleted = false;
        public bool isDeployed = false;

        public bool CanDeployEarly => currentProgress >= 0.20f && equipmentFulfillment >= 0.50f;
    }

    [Header("Simulation Pacing")]
    public float efficiencyGrowthRate = 0.008f;

    private readonly Dictionary<int, CountryProductionData> productionData = new Dictionary<int, CountryProductionData>();
    private readonly List<TrainingDivision> trainingQueue = new List<TrainingDivision>();

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }

        if (FindObjectOfType<HOI4TemplateManager>() == null) gameObject.AddComponent<HOI4TemplateManager>();
        if (FindObjectOfType<FlagDownloadManager>() == null) gameObject.AddComponent<FlagDownloadManager>();
        if (FindObjectOfType<CivilWarFactionPickerUI>() == null) gameObject.AddComponent<CivilWarFactionPickerUI>();
    }

    void Start()
    {
        InitializeCountryProductions();
    }

    public void InitializeCountryProductions()
    {
        ProvinceSelector prov = FindObjectOfType<ProvinceSelector>();
        if (prov == null || prov.worldData == null || prov.worldData.countries == null) return;

        foreach (var cd in prov.worldData.countries)
        {
            if (productionData.ContainsKey(cd.id)) continue;
            MilitaryProfile profile = MilitaryProfileDatabase.GetProfile(cd.id);
            CountryProductionData data = new CountryProductionData
            {
                countryId = cd.id,
                totalMilitaryFactories = profile.militaryFactories
            };

            if (profile.hasStandingMilitary && profile.militaryFactories > 0)
            {
                data.lines.Add(new ProductionLine { lineId = System.Guid.NewGuid().ToString(), type = DivisionType.Infantry, assignedFactories = Mathf.Max(1, data.totalMilitaryFactories / 3) });
                data.lines.Add(new ProductionLine { lineId = System.Guid.NewGuid().ToString(), type = DivisionType.Tank, assignedFactories = Mathf.Max(0, data.totalMilitaryFactories / 4) });
                data.lines.Add(new ProductionLine { lineId = System.Guid.NewGuid().ToString(), type = DivisionType.Motorized, assignedFactories = Mathf.Max(0, data.totalMilitaryFactories / 5) });
                data.lines.Add(new ProductionLine { lineId = System.Guid.NewGuid().ToString(), type = DivisionType.Artillery, assignedFactories = Mathf.Max(0, data.totalMilitaryFactories / 6) });
                data.lines.Add(new ProductionLine { lineId = System.Guid.NewGuid().ToString(), type = DivisionType.Heli, assignedFactories = Mathf.Max(0, data.totalMilitaryFactories / 10) });
            }
            productionData[cd.id] = data;
        }
    }

    void Update()
    {
        float dt = Time.deltaTime;

        // 1. Factory Equipment Generation
        foreach (var kvp in productionData)
        {
            CountryProductionData data = kvp.Value;
            CountryEquipmentPool pool = EquipmentManager.Instance != null ? EquipmentManager.Instance.GetPool(data.countryId) : null;
            if (pool == null) continue;

            foreach (var line in data.lines)
            {
                if (line.assignedFactories <= 0) continue;
                line.efficiency = Mathf.Min(1.0f, line.efficiency + (efficiencyGrowthRate * dt));
                float produced = line.DailyRate * dt;

                switch (line.type)
                {
                    case DivisionType.Infantry: pool.manpower += produced * 25f; break;
                    case DivisionType.Tank: pool.tanks += produced * 0.5f; break;
                    case DivisionType.Motorized: pool.motorizedVehicles += produced * 0.8f; break;
                    case DivisionType.Artillery: pool.artillery += produced * 0.6f; break;
                    case DivisionType.Heli: pool.helis += produced * 0.2f; break;
                }
            }
        }

        // 2. Training Queue Progression & Equipment Allocation
        for (int i = trainingQueue.Count - 1; i >= 0; i--)
        {
            TrainingDivision item = trainingQueue[i];
            if (item.isCompleted || item.isDeployed) continue;

            if (item.equipmentFulfillment < 1.0f && EquipmentManager.Instance != null)
            {
                if (EquipmentManager.Instance.TryConsume(item.countryId, item.type))
                {
                    item.equipmentFulfillment = 1.0f;
                }
            }

            if (item.equipmentFulfillment >= 0.5f)
            {
                item.currentProgress += dt / item.trainingDuration;
                if (item.currentProgress >= 1.0f)
                {
                    item.currentProgress = 1.0f;
                    item.isCompleted = true;
                }
            }
        }
    }

    // Overload 1 (Legacy 3-parameter call)
    public bool QueueDivisionTraining(int countryId, DivisionType type, out string message)
    {
        return QueueDivisionTraining(countryId, type, $"{type} Template", out message);
    }

    // Overload 2 (Full 4-parameter call)
    public bool QueueDivisionTraining(int countryId, DivisionType type, string templateName, out string message)
    {
        if (!CanCountryRecruitTroop(countryId))
        {
            message = "Division cap reached! Build more factories or research military branch.";
            return false;
        }

        int count = 1;
        foreach (var t in trainingQueue) if (t.countryId == countryId && t.type == type) count++;

        TrainingDivision newDiv = new TrainingDivision
        {
            queueId = System.Guid.NewGuid().ToString(),
            countryId = countryId,
            type = type,
            templateId = ResolveTemplateId(countryId, type, templateName),
            divisionName = $"{count}th {type} Division ({templateName})",
            trainingDuration = MilitaryProfileDatabase.GetDivisionTrainingTime(type) * 0.5f,
            currentProgress = 0f,
            equipmentFulfillment = 0.5f,
            isCompleted = false
        };

        if (EquipmentManager.Instance != null && EquipmentManager.Instance.TryConsume(countryId, type))
        {
            newDiv.equipmentFulfillment = 1.0f;
        }

        trainingQueue.Add(newDiv);
        message = $"Enlisted {newDiv.divisionName} into training.";
        return true;
    }

    // Finds the template a queued division was built from: by name first, else the country's default for that type.
    private static string ResolveTemplateId(int countryId, DivisionType type, string templateName)
    {
        HOI4TemplateManager tm = HOI4TemplateManager.Instance;
        if (tm == null) return null;
        List<DivisionTemplate> list = tm.GetTemplates(countryId);
        for (int i = 0; i < list.Count; i++)
            if (list[i].templateName == templateName) return list[i].templateId;
        for (int i = 0; i < list.Count; i++)
            if (list[i].primaryType == type) return list[i].templateId;
        return null;
    }

    public bool DeployTrainedDivision(TrainingDivision item, Vector3 worldPosition)
    {
        if (item == null || item.isDeployed) return false;
        if (!item.isCompleted && !item.CanDeployEarly) return false;

        AIManager aim = AIManager.Instance;
        GameObject prefab = aim != null ? aim.GetPrefabForDivisionType(item.type) : null;
        if (prefab == null) return false;

        GameObject spawned = Instantiate(prefab, worldPosition + Vector3.up * 0.1f, Quaternion.identity);
        TroopUnit unit = spawned.GetComponent<TroopUnit>();
        if (unit != null)
        {
            unit.ownerCountryId = item.countryId;
            unit.divisionType = item.type;
            unit.templateId = item.templateId;   // combat now uses this template's attack / defense / organisation (MilitaryBalance)
            unit.health = item.isCompleted ? 100f : Mathf.Max(35f, 100f * item.currentProgress);
            unit.RefreshFactionVisuals();
            unit.SetVisibility(true);

            if (item.countryId != GameState.SelectedPlayerCountryId && aim != null)
            {
                AICountry ai = aim.GetAICountryById(item.countryId);
                if (ai != null && !ai.ownedTroops.Contains(unit)) ai.ownedTroops.Add(unit);
            }
        }

        item.isDeployed = true;
        trainingQueue.Remove(item);
        return true;
    }

    public static int GetCountryTotalTroops(int countryId)
    {
        int count = 0;
        foreach (var troop in TroopUnit.AllActiveTroops) if (troop != null && troop.ownerCountryId == countryId) count++;
        return count;
    }

    public static int GetCountryMaxTroopLimit(int countryId)
    {
        MilitaryProfile profile = MilitaryProfileDatabase.GetProfile(countryId);
        return profile != null ? profile.maxDivisions : 5;
    }

    public static bool CanCountryRecruitTroop(int countryId)
    {
        int active = GetCountryTotalTroops(countryId);
        int training = 0;
        if (Instance != null)
        {
            foreach (var item in Instance.trainingQueue) if (item.countryId == countryId && !item.isDeployed) training++;
        }
        return (active + training) < GetCountryMaxTroopLimit(countryId);
    }

    public CountryProductionData GetProductionData(int countryId)
    {
        if (!productionData.TryGetValue(countryId, out CountryProductionData data))
        {
            data = new CountryProductionData { countryId = countryId, totalMilitaryFactories = 10 };
            productionData[countryId] = data;
        }
        return data;
    }

    public int GetFreeFactories(int countryId)
    {
        CountryProductionData data = GetProductionData(countryId);
        int assigned = 0;
        foreach (var l in data.lines) assigned += l.assignedFactories;
        return Mathf.Max(0, data.totalMilitaryFactories - assigned);
    }

    public bool ModifyFactoryAllocation(int countryId, DivisionType type, int delta)
    {
        CountryProductionData data = GetProductionData(countryId);
        ProductionLine line = data.lines.Find(l => l.type == type);
        if (line == null)
        {
            line = new ProductionLine { lineId = System.Guid.NewGuid().ToString(), type = type, assignedFactories = 0 };
            data.lines.Add(line);
        }

        if (delta > 0 && GetFreeFactories(countryId) < delta) return false;
        if (delta < 0 && line.assignedFactories <= 0) return false;

        line.assignedFactories = Mathf.Max(0, line.assignedFactories + delta);
        return true;
    }

    public bool UpgradeProductionLevel(int countryId, DivisionType type)
    {
        CountryProductionData data = GetProductionData(countryId);
        ProductionLine line = data.lines.Find(l => l.type == type);
        if (line != null && line.productionLevel < 4)
        {
            line.productionLevel++;
            line.efficiency = 0.4f;
            return true;
        }
        return false;
    }

    public List<TrainingDivision> GetCountryTrainingQueue(int countryId)
    {
        List<TrainingDivision> list = new List<TrainingDivision>();
        foreach (var item in trainingQueue) if (item.countryId == countryId && !item.isDeployed) list.Add(item);
        return list;
    }
}