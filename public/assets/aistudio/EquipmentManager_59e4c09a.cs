using UnityEngine;
using System.Collections.Generic;

// One country's current raw equipment stockpile. These are the numbers the UI panel
// reads from (e.g. "5000 tanks remaining").
public class CountryEquipmentPool
{
    public int countryId;
    public float manpower;
    public float tanks;
    public float helis;
    public float artillery;
    public float motorizedVehicles;
}

// Central authority for "can this country actually afford to field another division
// right now". AIManager.TrySpawnTroop and ArmyController's placement tool both have to
// go through TryConsume() before instantiating a troop prefab — nothing should spawn a
// division for free anymore.
public class EquipmentManager : MonoBehaviour
{
    public static EquipmentManager Instance;

    [Header("Passive production (industry slowly refills stockpiles over time)")]
    [Tooltip("Fraction of a country's RESERVE regenerated per second at 100Bn GDP. Scales linearly with GDP.")]
    public float baseProductionRatePer100Gdp = 0.00035f;

    private readonly Dictionary<int, CountryEquipmentPool> pools = new Dictionary<int, CountryEquipmentPool>();
    // Keeps each pool's ceiling (its starting reserve) so production never overshoots it.
    private readonly Dictionary<int, CountryEquipmentPool> caps = new Dictionary<int, CountryEquipmentPool>();

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    void Update()
    {
        if (pools.Count == 0) return;

        float dt = Time.deltaTime;
        foreach (var kv in pools)
        {
            // MULTIPLAYER: only the machine that owns this country simulates its production; others receive it over the network.
            if (!MultiplayerWorldSync.IsAuthoritative(kv.Key)) continue;

            CountryEquipmentPool pool = kv.Value;
            CountryEquipmentPool cap = caps[kv.Key];

            double gdp = 100.0;
            if (AIManager.Instance != null)
            {
                AICountry ai = AIManager.Instance.GetAICountryById(kv.Key);
                if (ai != null) gdp = ai.gdpInBillions;
                else if (kv.Key == AIManager.Instance.playerCountryId) gdp = 150.0; // player has no AICountry entry
            }

            float rate = baseProductionRatePer100Gdp * (float)(gdp / 100.0) * dt;
            if (ResearchManager.Instance != null)
                rate *= ResearchManager.Instance.GetProductionMultiplier(kv.Key);   // Industry research

            // Never clamp DOWN: equipment seized from a capitulated country can legitimately sit above the cap.
            pool.manpower = Regen(pool.manpower, cap.manpower, rate);
            pool.tanks = Regen(pool.tanks, cap.tanks, rate);
            pool.helis = Regen(pool.helis, cap.helis, rate);
            pool.artillery = Regen(pool.artillery, cap.artillery, rate);
            pool.motorizedVehicles = Regen(pool.motorizedVehicles, cap.motorizedVehicles, rate);
        }
    }

    private static float Regen(float current, float cap, float rate)
    {
        return current >= cap ? current : Mathf.Min(cap, current + cap * rate);
    }

    // ---- Multiplayer replication (used by MultiplayerWorldSync) ----
    public IEnumerable<CountryEquipmentPool> GetAllPools() => pools.Values;

    public void ApplyRemotePool(int countryId, float manpower, float tanks, float helis, float artillery, float motorized)
    {
        CountryEquipmentPool p = GetOrCreatePool(countryId);
        p.manpower = manpower;
        p.tanks = tanks;
        p.helis = helis;
        p.artillery = artillery;
        p.motorizedVehicles = motorized;
    }

    private CountryEquipmentPool GetOrCreatePool(int countryId)
    {
        if (pools.TryGetValue(countryId, out CountryEquipmentPool existing)) return existing;

        AICountry context = (AIManager.Instance != null) ? AIManager.Instance.GetAICountryById(countryId) : null;
        MilitaryProfile profile = MilitaryProfileDatabase.GetProfile(countryId, context);

        var pool = new CountryEquipmentPool
        {
            countryId = countryId,
            manpower = profile.reserveManpower,
            tanks = profile.reserveTanks,
            helis = profile.reserveHelis,
            artillery = profile.reserveArtillery,
            motorizedVehicles = profile.reserveMotorizedVehicles
        };
        var cap = new CountryEquipmentPool
        {
            countryId = countryId,
            manpower = profile.reserveManpower,
            tanks = profile.reserveTanks,
            helis = profile.reserveHelis,
            artillery = profile.reserveArtillery,
            motorizedVehicles = profile.reserveMotorizedVehicles
        };

        pools[countryId] = pool;
        caps[countryId] = cap;
        return pool;
    }

    public CountryEquipmentPool GetPool(int countryId) => GetOrCreatePool(countryId);

    // Base division cost, reduced by the country's researched technologies.
    private float CostFor(int countryId, DivisionType type)
    {
        float cost = MilitaryProfileDatabase.GetDivisionEquipmentCost(type);
        if (ResearchManager.Instance != null)
            cost *= ResearchManager.Instance.GetCostMultiplier(countryId, type);
        return cost;
    }

    private float GetStockFor(CountryEquipmentPool pool, DivisionType type)
    {
        switch (type)
        {
            case DivisionType.Tank: return pool.tanks;
            case DivisionType.Heli: return pool.helis;
            case DivisionType.Artillery: return pool.artillery;
            case DivisionType.Motorized: return pool.motorizedVehicles;
            default: return pool.manpower;
        }
    }

    private void SubtractFrom(CountryEquipmentPool pool, DivisionType type, float amount)
    {
        switch (type)
        {
            case DivisionType.Tank: pool.tanks -= amount; break;
            case DivisionType.Heli: pool.helis -= amount; break;
            case DivisionType.Artillery: pool.artillery -= amount; break;
            case DivisionType.Motorized: pool.motorizedVehicles -= amount; break;
            default: pool.manpower -= amount; break;
        }
    }

    public bool CanAfford(int countryId, DivisionType type)
    {
        CountryEquipmentPool pool = GetOrCreatePool(countryId);
        float cost = CostFor(countryId, type);
        return GetStockFor(pool, type) >= cost;
    }

    // The ONE gate every spawn path (AI or player) must pass through before Instantiate().
    public bool TryConsume(int countryId, DivisionType type)
    {
        CountryEquipmentPool pool = GetOrCreatePool(countryId);
        float cost = CostFor(countryId, type);

        if (GetStockFor(pool, type) < cost) return false;

        SubtractFrom(pool, type, cost);
        return true;
    }

    // Picks the cheapest/most-affordable division type this country can currently field,
    // weighted by its doctrine's preferred composition. Returns false if NOTHING is
    // affordable (country is genuinely out of equipment).
    public bool TryConsumeBestAffordable(int countryId, int[] weightedPreferenceOrder, out DivisionType chosen)
    {
        foreach (int raw in weightedPreferenceOrder)
        {
            DivisionType type = (DivisionType)raw;
            if (TryConsume(countryId, type))
            {
                chosen = type;
                return true;
            }
        }
        chosen = DivisionType.Infantry;
        return false;
    }
}