using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// Owns the pool of generals/scientists for every country and who's currently assigned.
/// Everything is generated on first request (lazy) -- instant, no network.
///
/// PORTRAITS COME FROM YOUR FILES:  Assets/Resources/Portraits/<Name>.png|jpg
///   - The FILE NAME is the person's name:  Resources/Portraits/Erwin Rommel.jpg  ->  general "Erwin Rommel".
///   - Files whose name starts with "Sci_" are scientists (prefix removed from the shown name):
///       Resources/Portraits/Sci_Albert Einstein.png  ->  scientist "Albert Einstein".
///   - Each country gets a stable (seeded) pick from those files. If there are fewer files than slots,
///     the remaining slots fall back to a random name + generated face (turn off with fillMissingWithGenerated).
/// Every UI reads GeneralProfile.portrait / ScientistProfile.portrait, so setting it here is enough.
/// </summary>
public class PersonnelRosterManager : MonoBehaviour
{
    public static PersonnelRosterManager Instance { get; private set; }

    [Header("Setup")]
    public ProvinceSelector provinceSelector;
    public int generalsPerCountry = 4;
    public int scientistsPerCountry = 4;

    [Header("Portraits (Resources folder)")]
    [Tooltip("Folder inside any Resources folder. Each image's file name is the person's name.")]
    public string portraitsFolder = "Portraits";
    [Tooltip("Files starting with this prefix are scientists; everything else is a general.")]
    public string scientistPrefix = "Sci_";
    [Tooltip("true = slots with no matching file get a random name + generated face. false = empty slot (\"?\").")]
    public bool fillMissingWithGenerated = true;

    private List<string> generalFiles;
    private List<string> scientistFiles;

    private readonly Dictionary<int, List<GeneralProfile>> generalsByCountry = new Dictionary<int, List<GeneralProfile>>();
    private readonly Dictionary<int, List<ScientistProfile>> scientistsByCountry = new Dictionary<int, List<ScientistProfile>>();
    private readonly Dictionary<int, GeneralProfile> assignedGeneral = new Dictionary<int, GeneralProfile>();
    private readonly Dictionary<int, ScientistProfile> assignedScientist = new Dictionary<int, ScientistProfile>();

    private static readonly string[] FirstNames = { "John", "Erik", "Viktor", "Hans", "Pierre", "Ahmed", "Chen", "Yuki", "Ravi", "Carlos", "Boris", "Luca", "Omar", "Ivan", "Marco" };
    private static readonly string[] LastNames = { "Steiner", "Volkov", "Dubois", "Al-Masri", "Nakamura", "Costa", "Novak", "Keller", "Petrov", "Rossi", "Haddad", "Larsen", "Mendez", "Okafor", "Lindqvist" };
    private static readonly string[] GeneralTraits = { "Offensive Specialist", "Defense Expert", "Logistics Wizard", "Fortress Breaker", "Winter War Veteran", "Desert Fox" };
    private static readonly string[] Specialties = { "Land Doctrine", "Naval Doctrine", "Air Doctrine", "Electronics", "Industry", "Nuclear Physics" };

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    void Start()
    {
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
    }

    public List<GeneralProfile> GetGeneralsFor(int countryId)
    {
        if (!generalsByCountry.TryGetValue(countryId, out List<GeneralProfile> list))
        {
            list = GenerateGenerals(countryId);
            generalsByCountry[countryId] = list;
        }
        return list;
    }

    public List<ScientistProfile> GetScientistsFor(int countryId)
    {
        if (!scientistsByCountry.TryGetValue(countryId, out List<ScientistProfile> list))
        {
            list = GenerateScientists(countryId);
            scientistsByCountry[countryId] = list;
        }
        return list;
    }

    public GeneralProfile GetAssignedGeneral(int countryId)
    {
        return assignedGeneral.TryGetValue(countryId, out GeneralProfile g) ? g : null;
    }

    public ScientistProfile GetAssignedScientist(int countryId)
    {
        return assignedScientist.TryGetValue(countryId, out ScientistProfile s) ? s : null;
    }

    public void AssignGeneral(int countryId, GeneralProfile general)
    {
        assignedGeneral[countryId] = general;
    }

    public void AssignScientist(int countryId, ScientistProfile scientist)
    {
        assignedScientist[countryId] = scientist;
    }

    // ---------------------------------------------------------------
    //  Portrait files
    // ---------------------------------------------------------------
    private void EnsurePools()
    {
        if (generalFiles != null) return;
        generalFiles = new List<string>();
        scientistFiles = new List<string>();

        Texture2D[] all = Resources.LoadAll<Texture2D>(portraitsFolder);
        for (int i = 0; i < all.Length; i++)
        {
            if (all[i] == null) continue;
            string n = all[i].name;
            if (!string.IsNullOrEmpty(scientistPrefix) &&
                n.StartsWith(scientistPrefix, System.StringComparison.OrdinalIgnoreCase))
                scientistFiles.Add(n);
            else
                generalFiles.Add(n);
        }
        all = null;
        Resources.UnloadUnusedAssets();   // we only keep the NAMES; sprites are loaded one by one on demand

        // LoadAll order is not guaranteed -> sort so every machine picks the same people
        generalFiles.Sort(System.StringComparer.Ordinal);
        scientistFiles.Sort(System.StringComparer.Ordinal);

        Debug.Log("[PersonnelRoster] Resources/" + portraitsFolder + ": " + generalFiles.Count + " general portraits, " +
                  scientistFiles.Count + " scientist portraits (Sci_ prefix).");
        if (generalFiles.Count == 0 && scientistFiles.Count == 0)
            Debug.LogWarning("[PersonnelRoster] No portraits found. Put images in Assets/Resources/" + portraitsFolder + "/<Name>.png");
    }

    /// <summary>Stable per-country pick: seeded shuffle, first 'count' entries.</summary>
    private static List<string> PickFiles(List<string> pool, int countryId, int salt, int count)
    {
        List<string> copy = new List<string>(pool);
        System.Random rng = new System.Random(countryId * 7919 + salt);
        for (int i = copy.Count - 1; i > 0; i--)
        {
            int j = rng.Next(i + 1);
            string tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
        }
        if (copy.Count > count) copy.RemoveRange(count, copy.Count - count);
        return copy;
    }

    private Color GetCountryColor(int countryId)
    {
        if (provinceSelector != null && provinceSelector.countryColors.TryGetValue(countryId, out Color c)) return c;
        return Color.gray;
    }

    private List<GeneralProfile> GenerateGenerals(int countryId)
    {
        EnsurePools();
        List<GeneralProfile> list = new List<GeneralProfile>();
        Color col = GetCountryColor(countryId);
        List<string> files = PickFiles(generalFiles, countryId, 1, generalsPerCountry);

        for (int i = 0; i < generalsPerCountry; i++)
        {
            int seed = countryId * 1000 + i;
            System.Random rng = new System.Random(seed);
            GeneralProfile g = new GeneralProfile
            {
                id = $"GEN_{countryId}_{i}",
                countryId = countryId,
                skillLevel = rng.Next(1, 6),
                trait = Pick(GeneralTraits, rng)
            };

            if (i < files.Count)
            {
                g.name = files[i];
                g.portrait = PortraitFetcher.Instance.TryGetLocal(files[i]);   // Resources/Portraits/<GeneralName>
            }

            if (string.IsNullOrEmpty(g.name)) g.name = $"{Pick(FirstNames, rng)} {Pick(LastNames, rng)}";
            if (g.portrait == null && fillMissingWithGenerated)
                g.portrait = PortraitGenerator.GenerateGeneralPortrait(seed, col, g.skillLevel);

            list.Add(g);
        }
        return list;
    }

    private List<ScientistProfile> GenerateScientists(int countryId)
    {
        EnsurePools();
        List<ScientistProfile> list = new List<ScientistProfile>();
        Color col = GetCountryColor(countryId);
        List<string> files = PickFiles(scientistFiles, countryId, 2, scientistsPerCountry);

        for (int i = 0; i < scientistsPerCountry; i++)
        {
            int seed = countryId * 2000 + i;
            System.Random rng = new System.Random(seed);
            ScientistProfile s = new ScientistProfile
            {
                id = $"SCI_{countryId}_{i}",
                countryId = countryId,
                specialty = Pick(Specialties, rng)
            };

            if (i < files.Count)
            {
                string file = files[i];
                s.name = file.Substring(scientistPrefix.Length);
                s.portrait = PortraitFetcher.Instance.TryGetLocal(file);       // Resources/Portraits/Sci_<Name>
            }

            if (string.IsNullOrEmpty(s.name)) s.name = $"{Pick(FirstNames, rng)} {Pick(LastNames, rng)}";
            if (s.portrait == null && fillMissingWithGenerated)
                s.portrait = PortraitGenerator.GenerateScientistPortrait(seed, col);

            list.Add(s);
        }
        return list;
    }

    private static string Pick(string[] arr, System.Random rng) => arr[rng.Next(arr.Length)];
}