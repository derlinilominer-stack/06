using UnityEngine;

/// <summary>
/// Shared ownership rules for banks, ADFs and airbases (same fix as the silos):
/// a building is YOURS only if its owner country is the country you play.
/// </summary>
public static class BuildOwnership
{
    /// <summary>Called once in Start() for buildings that have no explicit owner yet.</summary>
    public static int InferOwner(FactionType f)
    {
        if (f == FactionType.Player)
        {
            // placed by hand in the scene = USA's.  Built at runtime by the human = the country you play.
            return Time.timeSinceLevelLoad < 1f ? NuclearRegistry.USA_ID : GameState.SelectedPlayerCountryId;
        }
        return NuclearRegistry.CountryIdForFaction(f);   // -1 when unknown (ordinary AI country)
    }

    public static bool IsPlayerOwned(int owner, FactionType f)
    {
        return owner >= 0 ? owner == GameState.SelectedPlayerCountryId : f == FactionType.Player;
    }

    /// <summary>Keeps the old 'faction == Player' checks in other scripts working, but only for YOUR buildings.</summary>
    public static FactionType FactionFor(int owner, FactionType current)
    {
        if (owner < 0) return current;
        return owner == GameState.SelectedPlayerCountryId ? FactionType.Player : NuclearRegistry.FactionFor(owner);
    }
}
