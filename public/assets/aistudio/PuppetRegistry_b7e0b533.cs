using System.Collections.Generic;

/// <summary>
/// Plain bookkeeping for "released as puppet" conference outcomes. Doesn't touch territory,
/// diplomacy or AI -- it's just the record of who answers to whom, for any other system
/// (AI behaviour, UI labels, war-join rules) to read later.
/// </summary>
public static class PuppetRegistry
{
    private static readonly Dictionary<int, int> overlordOf = new Dictionary<int, int>();

    public static void SetPuppet(int puppetCountryId, int overlordCountryId)
    {
        overlordOf[puppetCountryId] = overlordCountryId;
    }

    public static void ClearPuppet(int puppetCountryId)
    {
        overlordOf.Remove(puppetCountryId);
    }

    public static bool IsPuppet(int countryId) => overlordOf.ContainsKey(countryId);

    public static int GetOverlord(int puppetCountryId) => overlordOf.TryGetValue(puppetCountryId, out int o) ? o : -1;

    public static List<int> GetPuppetsOf(int overlordCountryId)
    {
        List<int> result = new List<int>();
        foreach (var kv in overlordOf) if (kv.Value == overlordCountryId) result.Add(kv.Key);
        return result;
    }
}
