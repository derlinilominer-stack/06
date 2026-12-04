using UnityEngine;
using System.Collections.Generic;

public enum DivisionType { Infantry, Tank, Heli, Artillery, Motorized }

public enum NuclearDoctrine
{
    None,
    MinimalDeterrence,
    MAD,
    Aggressive
}

[System.Serializable]
public class MilitaryProfile
{
    public string displayName = "Unknown";
    public float combatRating = 1.0f;
    public int militaryFactories = 10;
    public bool hasStandingMilitary = true;
    public int maxDivisions = 5; // Hard performance division cap for this country

    public int startInfantryDivisions = 3;
    public int startTankDivisions = 1;
    public int startHeliDivisions = 0;
    public int startArtilleryDivisions = 1;
    public int startMotorizedDivisions = 1;

    public float reserveManpower = 60000f;
    public float reserveTanks = 400f;
    public float reserveHelis = 40f;
    public float reserveArtillery = 250f;
    public float reserveMotorizedVehicles = 900f;

    public bool nuclearCapable = false;
    public NuclearDoctrine nuclearDoctrine = NuclearDoctrine.None;
}

public static class MilitaryProfileDatabase
{
    private static readonly Dictionary<int, MilitaryProfile> Profiles = new Dictionary<int, MilitaryProfile>
    {
        // --- Superpowers (High Limits) ---
        [77] = new MilitaryProfile // United States
        {
            displayName = "United States",
            combatRating = 1.55f,
            militaryFactories = 50,
            hasStandingMilitary = true,
            maxDivisions = 15,
            startInfantryDivisions = 4, startTankDivisions = 5, startHeliDivisions = 8, startArtilleryDivisions = 3, startMotorizedDivisions = 4,
            reserveManpower = 480000f, reserveTanks = 5000f, reserveHelis = 950f, reserveArtillery = 2200f, reserveMotorizedVehicles = 10000f,
            nuclearCapable = true, nuclearDoctrine = NuclearDoctrine.MAD
        },
        [35] = new MilitaryProfile // Russia
        {
            displayName = "Russia",
            combatRating = 1.4f,
            militaryFactories = 40,
            hasStandingMilitary = true,
            maxDivisions = 15,
            startInfantryDivisions = 6, startTankDivisions = 6, startHeliDivisions = 4, startArtilleryDivisions = 6, startMotorizedDivisions = 5,
            reserveManpower = 700000f, reserveTanks = 3300f, reserveHelis = 400f, reserveArtillery = 4200f, reserveMotorizedVehicles = 9000f,
            nuclearCapable = true, nuclearDoctrine = NuclearDoctrine.MAD
        },
        [58] = new MilitaryProfile // China
        {
            displayName = "China",
            combatRating = 1.3f,
            militaryFactories = 45,
            hasStandingMilitary = true,
            maxDivisions = 12,
            startInfantryDivisions = 8, startTankDivisions = 4, startHeliDivisions = 3, startArtilleryDivisions = 5, startMotorizedDivisions = 5,
            reserveManpower = 1000000f, reserveTanks = 3200f, reserveHelis = 280f, reserveArtillery = 3500f, reserveMotorizedVehicles = 7000f,
            nuclearCapable = true, nuclearDoctrine = NuclearDoctrine.MinimalDeterrence
        },

        // --- Major Powers & European Nations ---
        [4]  = new MilitaryProfile { displayName = "France", combatRating = 1.2f, militaryFactories = 18, hasStandingMilitary = true, maxDivisions = 3, startInfantryDivisions = 3, startTankDivisions = 2, startHeliDivisions = 2, startArtilleryDivisions = 2, startMotorizedDivisions = 2, reserveManpower = 120000f, reserveTanks = 400f, reserveHelis = 150f, reserveArtillery = 400f, reserveMotorizedVehicles = 2500f, nuclearCapable = true, nuclearDoctrine = NuclearDoctrine.MAD },
        [0]  = new MilitaryProfile { displayName = "Germany", combatRating = 1.15f, militaryFactories = 20, hasStandingMilitary = true, maxDivisions = 4, startInfantryDivisions = 3, startTankDivisions = 2, startHeliDivisions = 1, startArtilleryDivisions = 2, startMotorizedDivisions = 2, reserveManpower = 100000f, reserveTanks = 300f, reserveHelis = 120f, reserveArtillery = 300f, reserveMotorizedVehicles = 2000f },
        [61] = new MilitaryProfile { displayName = "Japan", combatRating = 1.25f, militaryFactories = 22, hasStandingMilitary = true, maxDivisions = 5, startInfantryDivisions = 3, startTankDivisions = 2, startHeliDivisions = 3, startArtilleryDivisions = 2, startMotorizedDivisions = 2, reserveManpower = 150000f, reserveTanks = 600f, reserveHelis = 150f, reserveArtillery = 500f, reserveMotorizedVehicles = 2800f },
        [46] = new MilitaryProfile { displayName = "Israel", combatRating = 1.35f, militaryFactories = 15, hasStandingMilitary = true, maxDivisions = 4, startInfantryDivisions = 3, startTankDivisions = 3, startHeliDivisions = 3, startArtilleryDivisions = 2, startMotorizedDivisions = 2, reserveManpower = 170000f, reserveTanks = 1300f, reserveHelis = 200f, reserveArtillery = 500f, reserveMotorizedVehicles = 3000f, nuclearCapable = true, nuclearDoctrine = NuclearDoctrine.MinimalDeterrence },
        [52] = new MilitaryProfile { displayName = "India", combatRating = 1.1f, militaryFactories = 25, hasStandingMilitary = true, maxDivisions = 10, startInfantryDivisions = 7, startTankDivisions = 3, startHeliDivisions = 2, startArtilleryDivisions = 4, startMotorizedDivisions = 3, reserveManpower = 1400000f, reserveTanks = 4200f, reserveHelis = 300f, reserveArtillery = 3000f, reserveMotorizedVehicles = 6000f, nuclearCapable = true, nuclearDoctrine = NuclearDoctrine.MinimalDeterrence },
        [51] = new MilitaryProfile { displayName = "Pakistan", combatRating = 0.95f, militaryFactories = 12, hasStandingMilitary = true, maxDivisions = 6, startInfantryDivisions = 6, startTankDivisions = 2, startHeliDivisions = 1, startArtilleryDivisions = 3, startMotorizedDivisions = 2, reserveManpower = 650000f, reserveTanks = 2200f, reserveHelis = 100f, reserveArtillery = 1600f, reserveMotorizedVehicles = 4500f, nuclearCapable = true, nuclearDoctrine = NuclearDoctrine.MinimalDeterrence },
        [24] = new MilitaryProfile { displayName = "Turkey", combatRating = 1.05f, militaryFactories = 16, hasStandingMilitary = true, maxDivisions = 5, startInfantryDivisions = 5, startTankDivisions = 2, startHeliDivisions = 2, startArtilleryDivisions = 3, startMotorizedDivisions = 2, reserveManpower = 350000f, reserveTanks = 2200f, reserveHelis = 90f, reserveArtillery = 1300f, reserveMotorizedVehicles = 4000f },
        [60] = new MilitaryProfile { displayName = "South Korea", combatRating = 1.2f, militaryFactories = 20, hasStandingMilitary = true, maxDivisions = 6, startInfantryDivisions = 5, startTankDivisions = 3, startHeliDivisions = 3, startArtilleryDivisions = 3, startMotorizedDivisions = 2, reserveManpower = 500000f, reserveTanks = 2000f, reserveHelis = 150f, reserveArtillery = 1500f, reserveMotorizedVehicles = 3500f },
        [78] = new MilitaryProfile { displayName = "Canada", combatRating = 1.05f, militaryFactories = 8, hasStandingMilitary = true, maxDivisions = 3, startInfantryDivisions = 2, startTankDivisions = 1, startHeliDivisions = 1, startArtilleryDivisions = 1, startMotorizedDivisions = 1, reserveManpower = 65000f, reserveTanks = 90f, reserveHelis = 60f, reserveArtillery = 60f, reserveMotorizedVehicles = 1200f },
        [69] = new MilitaryProfile { displayName = "Australia", combatRating = 1.05f, militaryFactories = 8, hasStandingMilitary = true, maxDivisions = 3, startInfantryDivisions = 2, startTankDivisions = 1, startHeliDivisions = 1, startArtilleryDivisions = 1, startMotorizedDivisions = 1, reserveManpower = 60000f, reserveTanks = 60f, reserveHelis = 70f, reserveArtillery = 50f, reserveMotorizedVehicles = 1300f },
        [89] = new MilitaryProfile { displayName = "Brazil", combatRating = 0.9f, militaryFactories = 10, hasStandingMilitary = true, maxDivisions = 4, startInfantryDivisions = 5, startTankDivisions = 1, startHeliDivisions = 1, startArtilleryDivisions = 2, startMotorizedDivisions = 2, reserveManpower = 330000f, reserveTanks = 450f, reserveHelis = 80f, reserveArtillery = 600f, reserveMotorizedVehicles = 2500f },
        [11] = new MilitaryProfile { displayName = "Italy", combatRating = 1.05f, militaryFactories = 14, hasStandingMilitary = true, maxDivisions = 4, startInfantryDivisions = 3, startTankDivisions = 1, startHeliDivisions = 1, startArtilleryDivisions = 2, startMotorizedDivisions = 2, reserveManpower = 95000f, reserveTanks = 200f, reserveHelis = 100f, reserveArtillery = 200f, reserveMotorizedVehicles = 1800f },
        [13] = new MilitaryProfile { displayName = "Spain", combatRating = 1.0f, militaryFactories = 10, hasStandingMilitary = true, maxDivisions = 4, startInfantryDivisions = 3, startTankDivisions = 1, startHeliDivisions = 1, startArtilleryDivisions = 1, startMotorizedDivisions = 2, reserveManpower = 85000f, reserveTanks = 300f, reserveHelis = 90f, reserveArtillery = 150f, reserveMotorizedVehicles = 1700f },
        [48] = new MilitaryProfile { displayName = "Egypt", combatRating = 0.9f, militaryFactories = 12, hasStandingMilitary = true, maxDivisions = 4, startInfantryDivisions = 5, startTankDivisions = 2, startHeliDivisions = 1, startArtilleryDivisions = 2, startMotorizedDivisions = 2, reserveManpower = 450000f, reserveTanks = 4200f, reserveHelis = 150f, reserveArtillery = 2000f, reserveMotorizedVehicles = 3500f },
        [47] = new MilitaryProfile { displayName = "Saudi Arabia", combatRating = 0.85f, militaryFactories = 10, hasStandingMilitary = true, maxDivisions = 4, startInfantryDivisions = 3, startTankDivisions = 2, startHeliDivisions = 2, startArtilleryDivisions = 1, startMotorizedDivisions = 2, reserveManpower = 230000f, reserveTanks = 1200f, reserveHelis = 200f, reserveArtillery = 400f, reserveMotorizedVehicles = 3000f },
        [59] = new MilitaryProfile // North Korea
        {
            displayName = "North Korea",
            combatRating = 0.75f,
            militaryFactories = 8,
            hasStandingMilitary = true,
            maxDivisions = 8,
            startInfantryDivisions = 10, startTankDivisions = 2, startHeliDivisions = 1, startArtilleryDivisions = 5, startMotorizedDivisions = 1,
            reserveManpower = 1100000f, reserveTanks = 3500f, reserveHelis = 50f, reserveArtillery = 5500f, reserveMotorizedVehicles = 2000f,
            nuclearCapable = true, nuclearDoctrine = NuclearDoctrine.Aggressive
        },
        [41] = new MilitaryProfile { displayName = "Iran", combatRating = 0.85f, militaryFactories = 9, hasStandingMilitary = true, maxDivisions = 5, startInfantryDivisions = 6, startTankDivisions = 2, startHeliDivisions = 1, startArtilleryDivisions = 3, startMotorizedDivisions = 2, reserveManpower = 580000f, reserveTanks = 1700f, reserveHelis = 80f, reserveArtillery = 2200f, reserveMotorizedVehicles = 2800f },
        [26] = new MilitaryProfile { displayName = "Ukraine", combatRating = 0.95f, militaryFactories = 12, hasStandingMilitary = true, maxDivisions = 5, startInfantryDivisions = 5, startTankDivisions = 2, startHeliDivisions = 1, startArtilleryDivisions = 3, startMotorizedDivisions = 2, reserveManpower = 400000f, reserveTanks = 850f, reserveHelis = 50f, reserveArtillery = 1800f, reserveMotorizedVehicles = 2200f },

        // --- Minor / Depleted Powers ---
        [44] = new MilitaryProfile // Syria
        {
            displayName = "Syria",
            combatRating = 0.55f,
            militaryFactories = 3,
            hasStandingMilitary = true,
            maxDivisions = 2,
            startInfantryDivisions = 4, startTankDivisions = 1, startHeliDivisions = 0, startArtilleryDivisions = 1, startMotorizedDivisions = 1,
            reserveManpower = 60000f, reserveTanks = 300f, reserveHelis = 10f, reserveArtillery = 350f, reserveMotorizedVehicles = 600f
        },
    };

    private static readonly Dictionary<int, MilitaryProfile> SynthesizedProfiles = new Dictionary<int, MilitaryProfile>();

    public static MilitaryProfile GetProfile(int countryId, AICountry context = null)
    {
        if (Profiles.TryGetValue(countryId, out MilitaryProfile explicitProfile))
            return explicitProfile;

        if (!SynthesizedProfiles.TryGetValue(countryId, out MilitaryProfile synthesized))
        {
            synthesized = new MilitaryProfile
            {
                displayName = context != null ? context.profileName : $"Country {countryId}",
                combatRating = 0.8f,
                militaryFactories = 5,
                hasStandingMilitary = true,
                maxDivisions = 3, // Default hard cap for unlisted minor countries
                startInfantryDivisions = 2,
                startTankDivisions = 0,
                startHeliDivisions = 0,
                startArtilleryDivisions = 1,
                startMotorizedDivisions = 1,
                reserveManpower = 30000f,
                reserveTanks = 100f,
                reserveHelis = 10f,
                reserveArtillery = 50f,
                reserveMotorizedVehicles = 200f,
                nuclearCapable = false,
                nuclearDoctrine = NuclearDoctrine.None
            };
            SynthesizedProfiles[countryId] = synthesized;
        }
        else if (context != null && !string.IsNullOrEmpty(context.profileName) && synthesized.displayName != context.profileName)
        {
            synthesized.displayName = context.profileName;
        }

        return synthesized;
    }

    public static float GetCombatRating(int countryId, AICountry context = null) => GetProfile(countryId, context).combatRating;
    public static float GetDivisionDamageMultiplier(DivisionType type) => type switch { DivisionType.Tank => 1.5f, DivisionType.Heli => 1.4f, DivisionType.Artillery => 1.3f, DivisionType.Motorized => 1.1f, _ => 1.0f };
    public static float GetDivisionEquipmentCost(DivisionType type) => type switch { DivisionType.Tank => 100f, DivisionType.Heli => 24f, DivisionType.Artillery => 72f, DivisionType.Motorized => 150f, _ => 10000f };
    public static float GetDivisionTrainingTime(DivisionType type) => type switch { DivisionType.Tank => 120f, DivisionType.Heli => 90f, DivisionType.Artillery => 60f, DivisionType.Motorized => 45f, _ => 30f };
}