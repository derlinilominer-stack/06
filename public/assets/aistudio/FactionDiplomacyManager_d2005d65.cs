using UnityEngine;
using System.Collections.Generic;

[System.Serializable]
public class CustomFaction
{
    public string factionId;
    public string factionName;
    public int leaderCountryId;
    public Color factionColor = new Color(0.2f, 0.6f, 1f);
    public List<int> memberIds = new List<int>();
}

/// <summary>
/// FactionDiplomacyManager
/// Self-healing singleton managing custom alliances, non-aggression pacts,
/// and military access treaties.
/// </summary>
public class FactionDiplomacyManager : MonoBehaviour
{
    private static FactionDiplomacyManager _instance;
    public static FactionDiplomacyManager Instance
    {
        get
        {
            if (_instance == null)
            {
                _instance = FindObjectOfType<FactionDiplomacyManager>();
                if (_instance == null)
                {
                    GameObject go = new GameObject("FactionDiplomacyManager");
                    _instance = go.AddComponent<FactionDiplomacyManager>();
                    DontDestroyOnLoad(go);
                }
            }
            return _instance;
        }
    }

    public List<CustomFaction> customFactions = new List<CustomFaction>();
    private readonly HashSet<string> nonAggressionPacts = new HashSet<string>();
    private readonly HashSet<string> militaryAccessPacts = new HashSet<string>();

    void Awake()
    {
        if (_instance == null) _instance = this;
        else if (_instance != this) { Destroy(gameObject); return; }
    }

    public CustomFaction CreateFaction(int leaderCountryId, string name, Color color)
    {
        CustomFaction faction = new CustomFaction
        {
            factionId = System.Guid.NewGuid().ToString(),
            factionName = name,
            leaderCountryId = leaderCountryId,
            factionColor = color,
            memberIds = new List<int> { leaderCountryId }
        };
        customFactions.Add(faction);
        Debug.Log($"<color=cyan><b>[FACTION FORMED]</b></color> {name} founded by Country #{leaderCountryId}!");
        return faction;
    }

    public bool InviteToFaction(string factionId, int targetCountryId)
    {
        CustomFaction faction = customFactions.Find(f => f.factionId == factionId);
        if (faction == null || faction.memberIds.Contains(targetCountryId)) return false;

        faction.memberIds.Add(targetCountryId);
        return true;
    }

    public bool SignNonAggressionPact(int countryA, int countryB)
    {
        string key = GetKey(countryA, countryB);
        nonAggressionPacts.Add(key);
        return true;
    }

    public bool HasNonAggressionPact(int countryA, int countryB)
    {
        return nonAggressionPacts.Contains(GetKey(countryA, countryB));
    }

    public bool GrantMilitaryAccess(int granter, int receiver)
    {
        string key = $"{granter}_{receiver}";
        militaryAccessPacts.Add(key);
        return true;
    }

    public bool HasMilitaryAccess(int movingCountry, int territoryOwner)
    {
        if (movingCountry == territoryOwner) return true;
        return militaryAccessPacts.Contains($"{territoryOwner}_{movingCountry}");
    }

    private string GetKey(int a, int b) => a < b ? $"{a}_{b}" : $"{b}_{a}";
}