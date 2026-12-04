using UnityEngine;
using UnityEngine.EventSystems;
using System.Collections;
using System.Collections.Generic;
using System.Reflection;
using System.Text;

/// <summary>
/// Alliances + the "I" map modes.
///   Press I once  -> alliance map (NATO = blue, CSTO = green, everybody else = grey)
///   Press I again -> war map (countries at war with the player = red, their capitals = dark red dot)
///   Press I again -> back to the normal political map
///
/// Alliance members are matched by country NAME (as written in countries.json) and/or by hard IDs.
/// You can edit / add alliances in the Inspector. If this component is not in the scene,
/// AIManager adds it automatically with the default NATO + CSTO lists.
/// </summary>
public class AllianceManager : MonoBehaviour
{
    public static AllianceManager Instance;

    [System.Serializable]
    public class Alliance
    {
        public string allianceName = "New Alliance";
        public Color color = Color.white;
        [Tooltip("Country names as written in countries.json (common aliases like USA / Czechia / Turkiye are understood).")]
        public List<string> memberNames = new List<string>();
        [Tooltip("Optional: hard-coded country IDs.")]
        public List<int> memberIds = new List<int>();
        [System.NonSerialized] public HashSet<int> resolvedIds = new HashSet<int>();
    }

    [System.Serializable]
    public class CapitalOverride
    {
        public int countryId;
        public Transform marker;
    }

    public enum MapMode { Normal, Alliances, Wars }

    [Header("References (auto-found if empty)")]
    public ProvinceSelector provinceSelector;

    [Header("Controls")]
    public KeyCode toggleKey = KeyCode.I;
    public MapMode currentMode = MapMode.Normal;

    [Header("Alliances")]
    public List<Alliance> alliances = new List<Alliance>();

    [Header("Colours")]
    public Color neutralColor = new Color(0.33f, 0.33f, 0.35f, 1f);
    public Color enemyColor = new Color(0.9f, 0.1f, 0.1f, 1f);
    public Color playerColor = new Color(0.25f, 0.65f, 1f, 1f);
    public Color capitalColor = new Color(0.45f, 0f, 0f, 1f);
    public int capitalMarkerRadius = 6;

    [Header("Capitals (optional)")]
    [Tooltip("If your cities have no 'isCapital' flag, drop each capital's Transform here.")]
    public List<CapitalOverride> capitalOverrides = new List<CapitalOverride>();

    private readonly Dictionary<int, Alliance> idToAlliance = new Dictionary<int, Alliance>();
    private int resolvedCountryCount = -1;
    private Coroutine warWatcher;
    private int lastWarSignature = int.MinValue;

    private static readonly Dictionary<string, string> aliases = new Dictionary<string, string>
    {
        { "czechrepublic", "czechia" },
        { "turkiye", "turkey" },
        { "türkiye", "turkey" },
        { "unitedstatesofamerica", "unitedstates" },
        { "usa", "unitedstates" },
        { "us", "unitedstates" },
        { "uk", "unitedkingdom" },
        { "greatbritain", "unitedkingdom" },
        { "macedonia", "northmacedonia" },
        { "russianfederation", "russia" },
        { "slovakrepublic", "slovakia" },
        { "holland", "netherlands" },
        { "thenetherlands", "netherlands" },
        { "kyrgyzrepublic", "kyrgyzstan" }
    };

    void Reset()
    {
        alliances = BuildDefaultAlliances();
    }

    void Awake()
    {
        if (Instance == null) Instance = this;
        if (alliances == null || alliances.Count == 0) alliances = BuildDefaultAlliances();
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
    }

    private List<Alliance> BuildDefaultAlliances()
    {
        List<Alliance> list = new List<Alliance>();

        Alliance nato = new Alliance();
        nato.allianceName = "NATO";
        nato.color = new Color(0.15f, 0.42f, 0.95f, 1f);
        nato.memberNames.AddRange(new string[] {
            "Albania", "Belgium", "Bulgaria", "Canada", "Croatia", "Czechia", "Denmark", "Estonia",
            "Finland", "France", "Germany", "Greece", "Hungary", "Iceland", "Italy", "Latvia",
            "Lithuania", "Luxembourg", "Montenegro", "Netherlands", "North Macedonia", "Norway",
            "Poland", "Portugal", "Romania", "Slovakia", "Slovenia", "Spain", "Sweden", "Turkey",
            "United Kingdom", "United States"
        });
        list.Add(nato);

        Alliance csto = new Alliance();
        csto.allianceName = "CSTO";
        csto.color = new Color(0.15f, 0.72f, 0.28f, 1f);
        csto.memberNames.AddRange(new string[] {
            "Russia", "Belarus", "Armenia", "Kazakhstan", "Kyrgyzstan", "Tajikistan"
        });
        list.Add(csto);

        return list;
    }

    // ------------------------------------------------------------------
    //  QUERIES (used by the AI, pathfinding and army controls)
    // ------------------------------------------------------------------
    public bool AreAllies(int countryA, int countryB)
    {
        if (countryA == countryB || countryA < 0 || countryB < 0) return false;
        ResolveMembers(false);
        Alliance a, b;
        return idToAlliance.TryGetValue(countryA, out a) && idToAlliance.TryGetValue(countryB, out b) && a == b;
    }

    public Alliance GetAllianceOf(int countryId)
    {
        ResolveMembers(false);
        Alliance a;
        return idToAlliance.TryGetValue(countryId, out a) ? a : null;
    }

    private static string Normalize(string s)
    {
        if (string.IsNullOrEmpty(s)) return "";
        StringBuilder sb = new StringBuilder();
        foreach (char ch in s.ToLowerInvariant())
        {
            if (char.IsLetterOrDigit(ch)) sb.Append(ch);
        }
        string key = sb.ToString();
        string canonical;
        return aliases.TryGetValue(key, out canonical) ? canonical : key;
    }

    private void ResolveMembers(bool force)
    {
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector == null || provinceSelector.worldData == null || provinceSelector.worldData.countries == null) return;

        int count = provinceSelector.worldData.countries.Count;
        if (!force && count == resolvedCountryCount && resolvedCountryCount > 0) return;
        resolvedCountryCount = count;

        idToAlliance.Clear();
        foreach (Alliance a in alliances)
        {
            if (a.resolvedIds == null) a.resolvedIds = new HashSet<int>();
            a.resolvedIds.Clear();

            foreach (int id in a.memberIds) a.resolvedIds.Add(id);

            HashSet<string> wanted = new HashSet<string>();
            foreach (string n in a.memberNames) wanted.Add(Normalize(n));

            foreach (CountryData cd in provinceSelector.worldData.countries)
            {
                if (!string.IsNullOrEmpty(cd.name) && wanted.Contains(Normalize(cd.name)))
                    a.resolvedIds.Add(cd.id);
            }

            foreach (int id in a.resolvedIds)
            {
                if (!idToAlliance.ContainsKey(id)) idToAlliance[id] = a;
            }
        }
    }

    // ------------------------------------------------------------------
    //  INPUT / MODES
    // ------------------------------------------------------------------
    void Update()
    {
        if (!Input.GetKeyDown(toggleKey)) return;

        // Don't switch the map while typing in a text field (e.g. the country name box)
        if (EventSystem.current != null)
        {
            GameObject sel = EventSystem.current.currentSelectedGameObject;
            if (sel != null && sel.GetComponent<UnityEngine.UI.InputField>() != null) return;
        }

        CycleMapMode();
    }

    public void CycleMapMode()
    {
        SetMode((MapMode)(((int)currentMode + 1) % 3));
    }

    public void SetMode(MapMode mode)
    {
        currentMode = mode;
        if (warWatcher != null) { StopCoroutine(warWatcher); warWatcher = null; }

        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector == null) return;

        switch (mode)
        {
            case MapMode.Normal:
                provinceSelector.ClearColorMode();
                break;

            case MapMode.Alliances:
                ApplyAllianceMode();
                break;

            case MapMode.Wars:
                ApplyWarMode();
                warWatcher = StartCoroutine(WarWatcher());
                break;
        }
    }

    private Color32 ToMapColor(Color c)
    {
        Color32 c32 = (Color32)c;
        c32.a = (byte)Mathf.RoundToInt(provinceSelector.countryAlpha * 255f);
        return c32;
    }

    private void ApplyAllianceMode()
    {
        ResolveMembers(true);
        if (provinceSelector.worldData == null || provinceSelector.worldData.countries == null) return;

        Dictionary<int, Color32> colors = new Dictionary<int, Color32>();
        Color32 neutral32 = ToMapColor(neutralColor);

        foreach (CountryData cd in provinceSelector.worldData.countries)
        {
            Alliance a;
            colors[cd.id] = idToAlliance.TryGetValue(cd.id, out a) ? ToMapColor(a.color) : neutral32;
        }

        provinceSelector.SetColorMode(colors, neutral32, null, default(Color32), 0);
    }

    private HashSet<int> ComputeEnemies()
    {
        HashSet<int> enemies = new HashSet<int>();
        int human = GameState.SelectedPlayerCountryId;
        if (DiplomacyManager.Instance == null || provinceSelector.worldData == null || provinceSelector.worldData.countries == null) return enemies;

        foreach (CountryData cd in provinceSelector.worldData.countries)
        {
            if (cd.id == human) continue;
            if (DiplomacyManager.Instance.AreAtWar(human, cd.id)) enemies.Add(cd.id);
        }
        return enemies;
    }

    private int Signature(HashSet<int> enemies)
    {
        int sig = GameState.SelectedPlayerCountryId * 31 + 7;
        foreach (int id in enemies) sig ^= (id * 7919) + 13;
        return sig;
    }

    private void ApplyWarMode()
    {
        if (provinceSelector.worldData == null || provinceSelector.worldData.countries == null) return;

        HashSet<int> enemies = ComputeEnemies();
        lastWarSignature = Signature(enemies);
        int human = GameState.SelectedPlayerCountryId;

        Dictionary<int, Color32> colors = new Dictionary<int, Color32>();
        Color32 neutral32 = ToMapColor(neutralColor);
        Color32 enemy32 = ToMapColor(enemyColor);
        Color32 player32 = ToMapColor(playerColor);

        foreach (CountryData cd in provinceSelector.worldData.countries)
        {
            if (cd.id == human) colors[cd.id] = player32;
            else if (enemies.Contains(cd.id)) colors[cd.id] = enemy32;
            else colors[cd.id] = neutral32;
        }

        List<Vector3> capitals = FindCapitalPoints(enemies);
        Color32 cap32 = (Color32)capitalColor;
        cap32.a = 255;

        provinceSelector.SetColorMode(colors, neutral32, capitals, cap32, capitalMarkerRadius);
    }

    private IEnumerator WarWatcher()
    {
        while (currentMode == MapMode.Wars)
        {
            yield return new WaitForSeconds(2f);
            if (provinceSelector == null) continue;
            if (Signature(ComputeEnemies()) != lastWarSignature) ApplyWarMode();
        }
    }

    private List<Vector3> FindCapitalPoints(HashSet<int> countryIds)
    {
        List<Vector3> points = new List<Vector3>();
        HashSet<int> done = new HashSet<int>();

        // 1. Manual overrides from the Inspector
        foreach (CapitalOverride o in capitalOverrides)
        {
            if (o != null && o.marker != null && countryIds.Contains(o.countryId) && !done.Contains(o.countryId))
            {
                points.Add(o.marker.position);
                done.Add(o.countryId);
            }
        }

        // 2. Cities flagged as capital: an "isCapital" bool on CityVictoryPoint (if you have one) or "capital" in the object name
        FieldInfo capField = typeof(CityVictoryPoint).GetField("isCapital", BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance);
        CityVictoryPoint[] cities = FindObjectsOfType<CityVictoryPoint>();

        foreach (CityVictoryPoint city in cities)
        {
            if (city == null) continue;
            int owner = city.ownerCountryId;
            if (!countryIds.Contains(owner) || done.Contains(owner)) continue;

            bool isCapital = city.gameObject.name.ToLowerInvariant().Contains("capital");
            if (!isCapital && capField != null && capField.FieldType == typeof(bool))
                isCapital = (bool)capField.GetValue(city);

            if (isCapital)
            {
                points.Add(city.transform.position);
                done.Add(owner);
            }
        }
        return points;
    }

    // ------------------------------------------------------------------
    //  LEGEND
    // ------------------------------------------------------------------
    void OnGUI()
    {
        if (currentMode == MapMode.Normal) return;

        List<KeyValuePair<string, Color>> rows = new List<KeyValuePair<string, Color>>();
        string title;

        if (currentMode == MapMode.Alliances)
        {
            title = "ALLIANCES  (I = next map)";
            foreach (Alliance a in alliances) rows.Add(new KeyValuePair<string, Color>(a.allianceName, a.color));
            rows.Add(new KeyValuePair<string, Color>("No alliance", neutralColor));
        }
        else
        {
            title = "WARS  (I = normal map)";
            rows.Add(new KeyValuePair<string, Color>("Your country", playerColor));
            rows.Add(new KeyValuePair<string, Color>("At war with you", enemyColor));
            rows.Add(new KeyValuePair<string, Color>("Enemy capital", capitalColor));
            rows.Add(new KeyValuePair<string, Color>("Peace", neutralColor));
        }

        float width = 210f;
        float x = Screen.width - width - 12f;
        float y = 12f;
        float height = 30f + rows.Count * 22f;

        Color old = GUI.color;
        GUI.color = new Color(0f, 0f, 0f, 0.65f);
        GUI.DrawTexture(new Rect(x - 8f, y - 6f, width + 16f, height), Texture2D.whiteTexture);
        GUI.color = Color.white;
        GUI.Label(new Rect(x, y, width, 22f), title);

        for (int i = 0; i < rows.Count; i++)
        {
            float ry = y + 26f + i * 22f;
            GUI.color = rows[i].Value;
            GUI.DrawTexture(new Rect(x, ry + 3f, 16f, 14f), Texture2D.whiteTexture);
            GUI.color = Color.white;
            GUI.Label(new Rect(x + 24f, ry, width - 24f, 22f), rows[i].Key);
        }
        GUI.color = old;
    }
}