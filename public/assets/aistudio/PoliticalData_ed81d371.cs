using System.Collections.Generic;
using UnityEngine;

// =====================================================================
//  PoliticalData.cs  -  ideologies, propaganda, per-country political state
//  (every number here is meant to be tweaked)
// =====================================================================

public enum CwIdeology { Democratic = 0, Neutrality = 1, Communist = 2, Fascist = 3, Monarchist = 4 }

public static class PoliticalBalance
{
    // ---- stability (0..1, stored in PoliticsManager.CountryPoliticsData.stability) ----
    public const float BaseStability       = 0.70f;
    public const float DriftPerDay         = 0.02f;   // how fast stability moves to its target
    public const float WarPenalty          = 0.05f;   // per active war
    public const float MaxWarPenalty       = 0.20f;
    public const float DissentWeight       = 0.40f;   // x (opposition support / 100)
    public const float AgitationWeight     = 0.30f;   // x (foreign agitation / 100)
    public const float SupportNeutralStab  = 0.55f;   // below this the people drift away from the government
    public const float SupportDriftPerDay  = 0.30f;   // support points / day per 1.0 of unrest pressure
    public const float SupportFloor        = 2f;      // every ideology keeps at least this %

    // ---- collapse -> civil war ----
    public const float CivilWarStability   = 0.20f;   // below this the "collapse timer" runs
    public const float CivilWarDaysNeeded  = 12f;
    public const float CivilWarMinSupport  = 12f;     // an opposition ideology needs this % to raise an army
    public const float CivilWarDailyChance = 0.25f;   // once the timer is full
    public const int   MaxRebelFactions    = 3;
    public const float CivilWarCooldown    = 150f;    // days before the same country can fall again
    public const float PlayerCivilWarPP    = 100f;
    public const float RebelMinBoost       = 15f;     // the ideology you choose starts with at least this %

    // ---- coup d'etat ----
    public const float CoupBase            = 0.04f;
    public const float CoupSupportFactor   = 0.45f;   // x (support / 100)
    public const float CoupUnrestFactor    = 0.30f;   // x (0.5 - stability)
    public const float CoupMaxChance       = 0.45f;
    public const float CoupFailToCivilWar  = 0.25f;   // a failed coup may turn into a civil war
    public const float CoupCooldown        = 40f;
    public const float CoupCostPP          = 75f;
    public const float CoupCostMoney       = 50000f;

    // ---- domestic actions ----
    public const float MartialLawDays      = 25f;
    public const float MartialLawBonus     = 0.18f;
    public const float MartialLawPP        = 40f;
    public const float ConcessionPP        = 20f;
    public const float ConcessionMoney     = 40000f;
    public const float ConcessionStability = 0.10f;

    public const int   MaxCampaigns        = 2;
    public const int   AiTickInterval      = 3;       // AI countries are simulated every N days
}

public class IdeologyInfo
{
    public CwIdeology id;
    public string name;
    public string adjective;
    public string blurb;
    public Color color;
    public string hex;
}

public class PropagandaDef
{
    public string name;
    public string desc;
    public float money;           // $
    public float politicalPower;
    public float days;
    public float perDay;          // support points gained per day (before modifiers)
}

public static class PoliticalRegistry
{
    public const int Count = 5;
    public static readonly IdeologyInfo[] Ideologies = BuildIdeologies();
    public static readonly PropagandaDef[] Propaganda = BuildPropaganda();

    public static IdeologyInfo Info(CwIdeology i) { return Ideologies[(int)i]; }

    private static IdeologyInfo I(CwIdeology id, string name, string adj, string blurb, Color c)
    {
        return new IdeologyInfo { id = id, name = name, adjective = adj, blurb = blurb, color = c, hex = ColorUtility.ToHtmlStringRGB(c) };
    }

    private static IdeologyInfo[] BuildIdeologies()
    {
        return new IdeologyInfo[]
        {
            I(CwIdeology.Democratic, "Democratic", "Democratic", "Free elections, open markets, civil liberties.", new Color(0.25f, 0.50f, 0.90f)),
            I(CwIdeology.Neutrality, "Neutrality", "Neutralist", "Non-aligned, pragmatic, keeps out of the blocs.",  new Color(0.65f, 0.68f, 0.62f)),
            I(CwIdeology.Communist,  "Communist",  "Communist",  "Workers' state, planned economy, one party.",     new Color(0.80f, 0.15f, 0.15f)),
            I(CwIdeology.Fascist,    "Fascist",    "Fascist",    "Ultra-nationalist, militarised, authoritarian.",  new Color(0.45f, 0.30f, 0.20f)),
            I(CwIdeology.Monarchist, "Monarchist", "Royalist",   "Restore the crown, tradition and aristocracy.",   new Color(0.55f, 0.30f, 0.70f)),
        };
    }

    private static PropagandaDef P(string name, string desc, float money, float pp, float days, float perDay)
    {
        return new PropagandaDef { name = name, desc = desc, money = money, politicalPower = pp, days = days, perDay = perDay };
    }

    private static PropagandaDef[] BuildPropaganda()
    {
        return new PropagandaDef[]
        {
            P("POSTERS & LEAFLETS", "Cheap street campaign.",             20000f, 10f, 10f, 0.40f),
            P("RADIO BROADCAST",    "National radio programme.",          60000f, 25f, 15f, 0.60f),
            P("MASS MEDIA DRIVE",   "Press, cinema, radio, rallies.",    150000f, 50f, 20f, 0.80f),
        };
    }
}

// ---------------------------------------------------------------------
//  Runtime state
// ---------------------------------------------------------------------

public class PropagandaCampaign
{
    public CwIdeology ideology;
    public int def;
    public float daysLeft;
    public float totalDays;
}

public class PoliticalState
{
    public int countryId;
    public CwIdeology government;
    public float[] support = new float[PoliticalRegistry.Count];   // sums to 100

    public float foreignAgitation;      // 0..100, caused by foreign intelligence
    public float martialLaw;            // days left
    public float lowStabilityDays;      // collapse timer
    public float civilWarCooldown;
    public float coupCooldown;
    public int   warnLevel;             // last warning shown to the player
    public int   wars;                  // cached
    public List<PropagandaCampaign> campaigns = new List<PropagandaCampaign>();
}

// ---------------------------------------------------------------------
//  Passed to ProvinceSelector.TriggerCivilWar: who rebels and how strong they are
// ---------------------------------------------------------------------

public class RebelSpec
{
    public CwIdeology ideology;
    public string ideologyKey;      // enum name, used to map onto your own IdeologyType enum if the names match
    public string adjective;        // "Communist" -> "<Country> Communist Uprising"
    public float weight;            // popular support (%): decides the share of the territory and troops
    public Color color;
}

public class CivilWarSpec
{
    public CwIdeology governmentIdeology;
    public string governmentName;
    public float loyalistWeight = 1f;
    public List<RebelSpec> rebels = new List<RebelSpec>();
    public bool showPicker;                                   // let the player choose which side to play
    public List<int> createdFactionIds = new List<int>();     // filled by ProvinceSelector (same order as rebels)

    public float TotalWeight
    {
        get { float t = loyalistWeight; for (int i = 0; i < rebels.Count; i++) t += rebels[i].weight; return Mathf.Max(0.01f, t); }
    }
}
