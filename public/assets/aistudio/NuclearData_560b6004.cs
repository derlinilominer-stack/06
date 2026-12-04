using System.Collections.Generic;
using UnityEngine;

// =====================================================================
//  NuclearData.cs  -  the 9 nuclear powers + all tunable balance numbers
// =====================================================================

public enum NuclearStage
{
    AwaitingMaterial,   // queued, waiting for a free line + fissile material
    Fabrication,        // warhead fabrication
    Assembly,           // missile assembly
    Integration,        // silo integration & testing
    AwaitingSilo,       // finished, but no silo has free space
    Delivered
}

/// <summary>Everything you may want to tweak for game balance is here.</summary>
public static class NuclearBalance
{
    public const float FissilePerMissile   = 10f;    // material units used by ONE missile
    public const float CostPerMissile      = 0.12f;  // $ billions per missile (paid when ordering)

    // Base days per stage for 1 missile (multiplied by each country's industryFactor)
    public const float FabricationDays     = 20f;
    public const float AssemblyDays        = 15f;
    public const float IntegrationDays     = 10f;
    public const float BatchTimePenalty    = 0.30f;  // +30% stage time for every extra missile in a batch

    public const float SetbackChance       = 0.06f;  // chance of a quality-control failure at the end of a stage
    public const int   MaxSetbacksPerOrder = 2;

    public const int   MaxQueue            = 6;      // orders in the queue at once
    public const int   MaxLines            = 4;
    public const int   MaxEnrichLevel      = 4;
    public const float EnrichBonusPerLevel = 0.25f;  // +25% material per day per level above 1

    public const float EnrichUpgradeBaseCost = 0.5f; // x current level, $B
    public const float EnrichUpgradeDays     = 60f;
    public const float LineUpgradeBaseCost   = 0.8f; // x current lines, $B
    public const float LineUpgradeDays       = 90f;
}

public class NuclearPowerProfile
{
    public int countryId;
    public FactionType faction;
    public string displayName;
    public string photoKey;        // photo file name in Resources/NuclearICBM/<photoKey>
    public string icbmName;
    public string icbmSpecs;

    public float startFissile;     // starting material stock (units)
    public float fissilePerDay;    // enrichment / plutonium output
    public float startFunds;       // $B
    public float fundsPerDay;      // $B per day of nuclear budget
    public float industryFactor;   // 1.0 = fast, 2.0 = twice as slow
    public int   startLines;       // parallel production lines

    public long   population;      // used only when an AI entry has to be created
    public double gdpBillions;
}

public static class NuclearRegistry
{
    public const int USA_ID = 77;

    public static readonly IReadOnlyList<NuclearPowerProfile> All = Build();

    private static NuclearPowerProfile P(int id, FactionType f, string name, string key, string icbm, string specs,
        float fissile, float fissileRate, float funds, float fundsRate, float industry, int lines, long pop, double gdp)
    {
        return new NuclearPowerProfile
        {
            countryId = id, faction = f, displayName = name, photoKey = key, icbmName = icbm, icbmSpecs = specs,
            startFissile = fissile, fissilePerDay = fissileRate, startFunds = funds, fundsPerDay = fundsRate,
            industryFactor = industry, startLines = lines, population = pop, gdpBillions = gdp
        };
    }

    private static List<NuclearPowerProfile> Build()
    {
        // IDs come from your countries.json: France 4, England(UK) 5, Russia 35, Israel 46,
        // Pakistan 51, India 52, China 58, North Korea 59, United States 77.
        // Edit icbmName / icbmSpecs so they match the photos you use.
        return new List<NuclearPowerProfile>
        {
            P(77, FactionType.USA,         "United States", "usa",
              "LGM-30G Minuteman III", "Range: ~13,000 km\nBasing: underground silo\nPropellant: solid\nWarheads: MIRV capable",
              80f, 1.20f, 1.50f, 0.100f, 1.00f, 3, 331_000_000, 27000),

            P(35, FactionType.Russia,      "Russia", "russia",
              "RS-24 Yars", "Range: ~12,000 km\nBasing: road-mobile & silo\nPropellant: solid\nWarheads: MIRV (up to 4)",
              90f, 1.30f, 1.00f, 0.070f, 1.00f, 3, 144_000_000, 2200),

            P(58, FactionType.China,       "China", "china",
              "DF-41", "Range: ~12,000+ km\nBasing: road-mobile / silo\nPropellant: solid\nWarheads: MIRV capable",
              60f, 0.90f, 1.20f, 0.080f, 1.10f, 2, 1_410_000_000, 18000),

            P(4,  FactionType.France,      "France", "france",
              "M51 SLBM", "Range: ~9,000 km\nBasing: ballistic-missile submarine\nPropellant: solid\nWarheads: MIRV (up to 6)",
              40f, 0.60f, 0.60f, 0.040f, 1.20f, 2, 68_000_000, 3000),

            P(5,  FactionType.UK,          "United Kingdom", "uk",
              "Trident II D5", "Range: ~12,000 km\nBasing: Vanguard-class submarine\nPropellant: solid\nWarheads: MIRV capable",
              35f, 0.50f, 0.60f, 0.040f, 1.25f, 2, 67_000_000, 3300),

            P(52, FactionType.India,       "India", "india",
              "Agni-V", "Range: ~5,000-8,000 km\nBasing: road/rail-mobile\nPropellant: solid\nWarheads: MIRV in testing",
              30f, 0.45f, 0.50f, 0.035f, 1.40f, 1, 1_400_000_000, 3500),

            P(51, FactionType.Pakistan,    "Pakistan", "pakistan",
              "Shaheen-III", "Range: ~2,750 km\nBasing: road-mobile\nPropellant: solid\nWarheads: single",
              28f, 0.40f, 0.30f, 0.020f, 1.50f, 1, 230_000_000, 340),

            P(46, FactionType.Israel,      "Israel", "israel",
              "Jericho III", "Range: ~4,800-6,500 km\nBasing: silo / mobile\nPropellant: solid\nWarheads: single / MIRV (est.)",
              22f, 0.30f, 0.40f, 0.025f, 1.50f, 1, 9_700_000, 520),

            P(59, FactionType.North_Korea, "North Korea", "northkorea",
              "Hwasong-18", "Range: ~15,000 km (est.)\nBasing: road-mobile TEL\nPropellant: solid\nWarheads: single",
              10f, 0.12f, 0.12f, 0.008f, 2.00f, 1, 26_000_000, 30),
        };
    }

    public static NuclearPowerProfile Get(int countryId)
    {
        for (int i = 0; i < All.Count; i++) if (All[i].countryId == countryId) return All[i];
        return null;
    }

    public static bool IsNuclear(int countryId) { return Get(countryId) != null; }

    /// <summary>Correct faction for any country id (fixes the old '(FactionType)countryId' cast).</summary>
    public static FactionType FactionFor(int countryId)
    {
        NuclearPowerProfile p = Get(countryId);
        return p != null ? p.faction : FactionType.AI_Enemy;
    }

    public static int CountryIdForFaction(FactionType f)
    {
        if (f == FactionType.Player || f == FactionType.None || f == FactionType.AI_Enemy) return -1;
        for (int i = 0; i < All.Count; i++) if (All[i].faction == f) return All[i].countryId;
        return -1;
    }
}

// ---------------------------------------------------------------------
//  Runtime state
// ---------------------------------------------------------------------

[System.Serializable]
public class NuclearOrder
{
    public int id;
    public int batch;
    public int delivered;
    public NuclearStage stage = NuclearStage.AwaitingMaterial;
    public float daysLeft;
    public float stageTotalDays = 1f;
    public int setbacks;
    public float fissileNeeded;

    public int Remaining { get { return batch - delivered; } }
}

[System.Serializable]
public class NuclearProject
{
    public bool active;
    public float daysLeft;
    public float totalDays = 1f;
}

public class NuclearProgram
{
    public NuclearPowerProfile profile;
    public float fissile;
    public float funds;
    public int enrichLevel = 1;
    public int lines;
    public int dayCount;
    public int totalDelivered;

    public List<NuclearOrder> orders = new List<NuclearOrder>();
    public NuclearProject enrichProject = new NuclearProject();
    public NuclearProject lineProject = new NuclearProject();
    public List<string> log = new List<string>();

    private int nextOrderId = 1;

    public NuclearProgram(NuclearPowerProfile p)
    {
        profile = p;
        fissile = p.startFissile;
        funds = p.startFunds;
        lines = p.startLines;
    }

    public float FissilePerDay
    {
        get { return profile.fissilePerDay * (1f + NuclearBalance.EnrichBonusPerLevel * (enrichLevel - 1)); }
    }

    public int BusyLines
    {
        get
        {
            int n = 0;
            for (int i = 0; i < orders.Count; i++)
            {
                NuclearStage s = orders[i].stage;
                if (s == NuclearStage.Fabrication || s == NuclearStage.Assembly || s == NuclearStage.Integration) n++;
            }
            return n;
        }
    }

    public int InFlightMissiles
    {
        get { int n = 0; for (int i = 0; i < orders.Count; i++) n += orders[i].Remaining; return n; }
    }

    public int NextOrderId() { return nextOrderId++; }

    public void Log(string msg)
    {
        string stamp = GameTimeManager.Instance != null
            ? GameTimeManager.Instance.CurrentDate.ToString("yyyy-MM-dd")
            : "Day " + dayCount;
        log.Add("<color=#8899aa>" + stamp + "</color>  " + msg);
        if (log.Count > 40) log.RemoveAt(0);
    }

    public float StageDays(NuclearStage s, int batch)
    {
        float baseDays = 0f;
        if (s == NuclearStage.Fabrication) baseDays = NuclearBalance.FabricationDays;
        else if (s == NuclearStage.Assembly) baseDays = NuclearBalance.AssemblyDays;
        else if (s == NuclearStage.Integration) baseDays = NuclearBalance.IntegrationDays;
        float d = baseDays * profile.industryFactor * (1f + NuclearBalance.BatchTimePenalty * (batch - 1));
        return Mathf.Max(1f, Mathf.Ceil(d));
    }

    public float TotalDaysForBatch(int batch)
    {
        return StageDays(NuclearStage.Fabrication, batch) + StageDays(NuclearStage.Assembly, batch) + StageDays(NuclearStage.Integration, batch);
    }

    public static string StageName(NuclearStage s)
    {
        switch (s)
        {
            case NuclearStage.AwaitingMaterial: return "Awaiting fissile material";
            case NuclearStage.Fabrication:      return "Warhead fabrication";
            case NuclearStage.Assembly:         return "Missile assembly";
            case NuclearStage.Integration:      return "Silo integration";
            case NuclearStage.AwaitingSilo:     return "Awaiting silo space";
            default:                            return "Delivered";
        }
    }
}
