using System.Collections.Generic;
using UnityEngine;

// =====================================================================
//  IntelData.cs  -  real-world intelligence agencies + operation rules
//  (every number here is meant to be tweaked)
// =====================================================================

public enum IntelOpType
{
    Network,          // HUMINT: build a spy network inside the target
    Satellite,        // IMINT : count silos / airbases / air defenses / banks
    Signals,          // SIGINT: war status, troops, missiles in flight, threat level
    Agents,           // HUMINT: exact stockpiles (needs a network)
    SabotageSilo,     // destroy missiles in the fullest silo
    SabotageAirbase,  // destroy aircraft
    SabotageBank,     // blow up a bank
    CounterIntel,     // defensive: hunt foreign spies in YOUR country
    Destabilize,      // POLITICAL: stir unrest / raise an ideology's support in the target
    SponsorCoup,      // POLITICAL: coup d'etat in the target
    IncitCivilWar     // POLITICAL: start a civil war in the target
}

public class IntelOpDef
{
    public IntelOpType type;
    public string name;
    public string desc;
    public float cost;            // $ (paid from EconomyManager)
    public float days;            // game days to complete
    public float baseSuccess;     // 0..1 before ratings / network / target counter-intel
    public int minHumint, minSigint, minImint;
    public float minNetwork;      // spy network needed in the target (0-100)
    public bool needsTarget = true;
    public bool covert;           // can get your agents caught / cause an incident
}

public class IntelAgencyProfile
{
    public int countryId;
    public string country;        // short name used on buttons
    public string agency;         // e.g. "CIA"
    public string services;       // other services of that country
    public int humint, sigint, imint;   // 1..10  (spies / signals / satellites)
    public int counterIntel;      // 1..10  (how hard it is to spy on them)
    public int maxOps;            // operations that can run in parallel
}

public static class IntelRegistry
{
    public static readonly IReadOnlyList<IntelAgencyProfile> All = BuildAgencies();
    public static readonly IReadOnlyList<IntelOpDef> Ops = BuildOps();
    // political operations live in their own list so the Intelligence window layout does not change;
    // they are launched from the POLITICS window (PoliticsUI)
    public static readonly IReadOnlyList<IntelOpDef> PoliticalOps = BuildPoliticalOps();

    private static IntelAgencyProfile A(int id, string country, string agency, string services,
        int humint, int sigint, int imint, int ci, int ops)
    {
        return new IntelAgencyProfile
        {
            countryId = id, country = country, agency = agency, services = services,
            humint = humint, sigint = sigint, imint = imint, counterIntel = ci, maxOps = ops
        };
    }

    private static List<IntelAgencyProfile> BuildAgencies()
    {
        // ids from your countries.json
        return new List<IntelAgencyProfile>
        {
            // ---- the 9 nuclear powers ----
            A(77, "USA",     "CIA",     "NSA (signals), NRO (satellites), DIA (military)",  9, 10, 10, 8, 4),
            A(35, "Russia",  "SVR",     "GRU (military), FSB (counter-intel)",             9,  7,  6, 9, 4),
            A(58, "China",   "MSS",     "PLA Strategic Support Force (cyber / space)",     8,  8,  8, 8, 4),
            A(5,  "UK",      "MI6 (SIS)","GCHQ (signals), MI5 (counter-intel)",            8,  9,  6, 8, 3),
            A(4,  "France",  "DGSE",    "DGSI (counter-intel), DRM (military)",            7,  7,  7, 7, 3),
            A(46, "Israel",  "Mossad",  "Unit 8200 (signals), Aman (military), Shin Bet",  10, 9,  7, 9, 3),
            A(52, "India",   "RAW",     "IB (domestic), NTRO (technical)",                 6,  6,  6, 6, 2),
            A(51, "Pakistan","ISI",     "Inter-Services Intelligence",                     7,  5,  3, 7, 2),
            A(59, "N.Korea", "RGB",     "Reconnaissance General Bureau",                   5,  3,  2, 8, 2),

            // ---- other countries with a serious intelligence service ----
            A(0,  "Germany", "BND",     "BfV (domestic), MAD (military)",                  6,  7,  5, 7, 2),
            A(41, "Iran",    "MOIS",    "IRGC Intelligence Organization",                  6,  5,  3, 7, 2),
            A(24, "Turkey",  "MIT",     "National Intelligence Organization",              6,  6,  4, 6, 2),
            A(60, "S.Korea", "NIS",     "National Intelligence Service",                   6,  7,  5, 6, 2),
            A(26, "Ukraine", "HUR / SBU","Defence Intelligence + Security Service",        6,  5,  3, 7, 2),
            A(47, "Saudi",   "GIP",     "General Intelligence Presidency",                 4,  4,  3, 5, 1),
            A(61, "Japan",   "CIRO",    "PSIA, Defense Intelligence HQ",                   4,  6,  6, 5, 1),
            A(69, "Australia","ASIS",   "ASD (signals), ASIO (domestic)",                  5,  7,  5, 7, 1),
            A(78, "Canada",  "CSIS",    "CSE (signals)",                                   4,  7,  3, 6, 1),
            A(11, "Italy",   "AISE",    "AISI (domestic)",                                 4,  5,  4, 5, 1),
            A(13, "Spain",   "CNI",     "National Intelligence Centre",                    4,  5,  3, 5, 1),
            A(2,  "Netherlands","AIVD", "MIVD (military)",                                 4,  6,  3, 6, 1),
            A(7,  "Poland",  "AW",      "SWW (military), ABW (domestic)",                  5,  5,  3, 5, 1),
            A(33, "Sweden",  "FRA",     "MUST (military), Sapo",                           4,  7,  3, 6, 1),
            A(48, "Egypt",   "GIS",     "General Intelligence Service",                    5,  4,  2, 6, 1),
            A(89, "Brazil",  "ABIN",    "Brazilian Intelligence Agency",                   3,  4,  3, 4, 1),
            A(28, "Belarus", "KGB",     "State Security Committee",                        5,  3,  1, 8, 1),
            A(151,"Cuba",    "DI",      "Dirección de Inteligencia",                       6,  3,  1, 8, 1),
            A(49, "UAE",     "NSA-UAE", "State Security Department",                       3,  4,  3, 4, 1),
        };
    }

    private static IntelOpDef Op(IntelOpType t, string name, string desc, float cost, float days, float baseSuccess,
        int minH, int minS, int minI, float minNet, bool needsTarget, bool covert)
    {
        return new IntelOpDef
        {
            type = t, name = name, desc = desc, cost = cost, days = days, baseSuccess = baseSuccess,
            minHumint = minH, minSigint = minS, minImint = minI, minNetwork = minNet,
            needsTarget = needsTarget, covert = covert
        };
    }

    private static List<IntelOpDef> BuildOps()
    {
        return new List<IntelOpDef>
        {
            Op(IntelOpType.Network,  "SPY NETWORK",         "Recruit informants inside the target. +20 network (max 100). Needed for deep-cover reports and sabotage.",
               15000, 12, 0.70f, 1, 0, 0,  0, true,  false),
            Op(IntelOpType.Satellite,"SATELLITE SURVEY",    "Photograph the target: how many silos, air bases, air defenses and banks.",
               25000,  6, 0.85f, 0, 0, 3,  0, true,  false),
            Op(IntelOpType.Signals,  "SIGNALS INTERCEPT",   "Listen in: who they are at war with, troop strength, missiles in flight, threat level.",
               20000,  8, 0.80f, 0, 3, 0,  0, true,  false),
            Op(IntelOpType.Agents,   "DEEP-COVER REPORT",   "Your agents report missiles per silo, aircraft and economy. Needs network 25+.",
               30000, 14, 0.70f, 0, 0, 0, 25, true,  false),
            Op(IntelOpType.SabotageSilo,   "SABOTAGE MISSILES", "Destroy 1-3 missiles in their fullest silo. Needs network 40+. Risk of being caught.",
               45000, 18, 0.30f, 0, 0, 0, 40, true,  true),
            Op(IntelOpType.SabotageAirbase,"SABOTAGE AIRCRAFT", "Destroy 1-2 aircraft at their fullest air base. Needs network 35+. Risk of being caught.",
               35000, 15, 0.35f, 0, 0, 0, 35, true,  true),
            Op(IntelOpType.SabotageBank,   "SABOTAGE BANK",     "Blow up one of their banks (hits their economy). Needs network 40+. Risk of being caught.",
               40000, 16, 0.35f, 0, 0, 0, 40, true,  true),
            Op(IntelOpType.CounterIntel,   "COUNTER-INTELLIGENCE", "Hunt foreign spies in YOUR country: +10 counter-intel (max 100).",
               30000, 20, 0.95f, 0, 0, 0,  0, false, false),
        };
    }

    private static List<IntelOpDef> BuildPoliticalOps()
    {
        return new List<IntelOpDef>
        {
            Op(IntelOpType.Destabilize,   "STIR UNREST",         "Propaganda + agitators: raises the chosen ideology's support in the target and lowers its stability.",
               30000, 10, 0.60f, 1, 0, 0, 20, true, true),
            Op(IntelOpType.SponsorCoup,   "SPONSOR COUP D'ETAT", "Arm and fund officers of the chosen ideology. Small chance; a failed coup may become a civil war. Needs network 45+.",
               90000, 20, 0.30f, 0, 0, 0, 45, true, true),
            Op(IntelOpType.IncitCivilWar, "INCITE CIVIL WAR",    "Fund an uprising of the chosen ideology. Stable countries resist. Territory depends on the rebels' support. Needs network 60+.",
               150000, 25, 0.30f, 0, 0, 0, 60, true, true),
        };
    }

    public static IntelAgencyProfile Get(int countryId)
    {
        for (int i = 0; i < All.Count; i++) if (All[i].countryId == countryId) return All[i];
        return null;
    }

    public static IntelOpDef GetOp(IntelOpType t)
    {
        for (int i = 0; i < Ops.Count; i++) if (Ops[i].type == t) return Ops[i];
        for (int i = 0; i < PoliticalOps.Count; i++) if (PoliticalOps[i].type == t) return PoliticalOps[i];
        return null;
    }
}

// ---------------------------------------------------------------------
//  Runtime state
// ---------------------------------------------------------------------

public class IntelOperation
{
    public IntelOpType type;
    public int targetId;
    public float daysLeft;
    public float totalDays;
    public int ideology;          // CwIdeology used by the political operations
}

public class IntelReport
{
    public int targetId;
    public IntelOpType type;
    public int day;
    public string text;
}

public class IntelState
{
    public IntelAgencyProfile agency;
    public float counterIntel;                                   // 0..100 (your defence)
    public int day;
    public Dictionary<int, float> network = new Dictionary<int, float>();
    public List<IntelOperation> ops = new List<IntelOperation>();
    public Dictionary<string, IntelReport> reports = new Dictionary<string, IntelReport>();
    public List<string> log = new List<string>();

    public IntelState(IntelAgencyProfile a)
    {
        agency = a;
        counterIntel = a.counterIntel * 6f;                      // e.g. CIA 8 -> 48
    }

    public float Network(int targetId)
    {
        float v;
        return network.TryGetValue(targetId, out v) ? v : 0f;
    }

    public static string Key(int targetId, IntelOpType t) { return targetId + ":" + (int)t; }

    public IntelReport Report(int targetId, IntelOpType t)
    {
        IntelReport r;
        return reports.TryGetValue(Key(targetId, t), out r) ? r : null;
    }

    public void Log(string msg)
    {
        string stamp = GameTimeManager.Instance != null
            ? GameTimeManager.Instance.CurrentDate.ToString("yyyy-MM-dd")
            : "Day " + day;
        log.Add("<color=#8899aa>" + stamp + "</color>  " + msg);
        if (log.Count > 40) log.RemoveAt(0);
    }
}
