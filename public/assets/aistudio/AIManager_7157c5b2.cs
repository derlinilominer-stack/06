using UnityEngine;
using System.Collections.Generic;

[System.Serializable]
public class AICountry
{
    public string profileName = "Unknown Country";
    public FactionType faction;
    public int countryId;

    [Header("Country Economics & Demographics")]
    public long population = 50000000;
    public double gdpInBillions = 250.5;

    [Header("Pre-placed Map Assets")]
    public List<SiloSelection> ownedSilos = new List<SiloSelection>();
    public List<AirforceBase> ownedAirbases = new List<AirforceBase>();
    public List<AntiDefenseSystem> ownedADFs = new List<AntiDefenseSystem>();
    public List<BankBuilding> ownedBanks = new List<BankBuilding>();
    [HideInInspector] public List<TroopUnit> ownedTroops = new List<TroopUnit>();

    [Header("AI Timers & Pacing")]
    public float attackCooldown = 15f;
    public float upgradeCooldown = 40f;
    public float troopSpawnCooldown = 35f;
    public int maxTroopsPerCountry = 25;

    [Header("War Planning")]
    [Range(0.1f, 0.8f)] public float garrisonRatio = 0.25f;
    [System.NonSerialized] public List<int> cachedEnemyIds = new List<int>();
    public float spawnCooldown = 5f;

    [HideInInspector] public float nextSpawnTime = 0f;
    [HideInInspector] public float buildCooldown;
    [HideInInspector] public float currentAttackTimer;
    [HideInInspector] public float currentBuildTimer;
    [HideInInspector] public float currentUpgradeTimer;
    [HideInInspector] public float currentTroopTimer;
    [HideInInspector] public float currentInvasionTimer;

    [System.NonSerialized] public float nextEnemyRefreshTime = 0f;
}

/// <summary>
/// AIManager: High-level AI military doctrine and invasion coordinator.
/// Detects non-border wars and routes divisions via naval amphibious corridors across water.
/// </summary>
public class AIManager : MonoBehaviour
{
    public static AIManager Instance;

    [Header("Player Tracking")]
    public int playerCountryId = 77;
    public List<SiloSelection> playerSilos = new List<SiloSelection>();
    public List<AirforceBase> playerAirbases = new List<AirforceBase>();

    [Header("AI Nations Roster")]
    public List<AICountry> aiCountries = new List<AICountry>();

    [Header("Specialized Division Prefabs")]
    public GameObject infantryPrefab;
    public GameObject tankPrefab;
    public GameObject heliPrefab;
    public GameObject artilleryPrefab;
    public GameObject motorizedPrefab;
    public GameObject troopPrefab;

    [Header("Diplomacy & Behavior")]
    public bool allowRandomAIWars = false;
    public float minWarInterval = 30f;
    public float maxWarInterval = 180f;
    private float nextWarDeclarationTime;

    [Header("Map & Building References")]
    public ProvinceSelector provinceSelector;
    public Collider worldMapCollider;

    public GameObject siloPrefab;
    public GameObject airbasePrefab;
    public GameObject adfPrefab;
    public GameObject bankPrefab;

    [Header("War Planning")]
    public int minGarrison = 1;
    public float engageRadius = 60f;
    public float garrisonDefendRadius = 35f;
    public float orderRefreshSeconds = 4f;

    [Header("AI Organisation / Anti-Freeze")]
    public float earlyWarningRadiusMultiplier = 2.0f;
    public float freezeWatchdogInterval = 3f;
    private float nextWatchdogSweep = 0f;

    [Header("Nuclear Escalation")]
    public float nuclearEscalationDelaySeconds = 90f;

    private readonly Dictionary<int, AICountry> aiLookup = new Dictionary<int, AICountry>();
    private readonly Dictionary<int, List<TroopUnit>> troopsByOwner = new Dictionary<int, List<TroopUnit>>();
    private float nextTroopIndexTime = 0f;

    // Reusable scratch collections & cursor to avoid GC churn
    private readonly List<KeyValuePair<float, int>> _rankedEnemies = new List<KeyValuePair<float, int>>();
    private readonly List<int> _frontsBuffer = new List<int>();
    private readonly List<TroopUnit> _offensiveBuffer = new List<TroopUnit>();
    private readonly List<AirforceBase> _readyBases = new List<AirforceBase>();
    private readonly List<SiloSelection> _readySilos = new List<SiloSelection>();
    private readonly List<AICountry> _validTargetCountries = new List<AICountry>();
    private readonly List<Transform> _targetedStructures = new List<Transform>();
    private readonly List<SiloSelection> _targetNuclearStructures = new List<SiloSelection>();
    private int _watchdogCursor = 0;

    [System.NonSerialized] private AICountry playerTargetProfileCache;

    private AICountry GetPlayerTargetProfile()
    {
        if (playerTargetProfileCache == null) playerTargetProfileCache = new AICountry();
        playerTargetProfileCache.countryId = playerCountryId;
        playerTargetProfileCache.faction = FactionType.Player;
        playerTargetProfileCache.profileName = GameState.SelectedPlayerCountryName;
        return playerTargetProfileCache;
    }

    void Awake()
    {
        if (Instance == null) Instance = this;
        if (FindObjectOfType<HOI4ProductionManager>() == null) gameObject.AddComponent<HOI4ProductionManager>();
        if (FindObjectOfType<HOI4CommandUI>() == null) gameObject.AddComponent<HOI4CommandUI>();
        if (FindObjectOfType<StrategicNavigation>() == null) gameObject.AddComponent<StrategicNavigation>();
        if (FindObjectOfType<AllianceManager>() == null) gameObject.AddComponent<AllianceManager>();
        if (FindObjectOfType<EquipmentManager>() == null) gameObject.AddComponent<EquipmentManager>();
        if (FindObjectOfType<HistoricMapModeManager>() == null) gameObject.AddComponent<HistoricMapModeManager>();
    }

    void Start()
    {
        AutoRegisterAllCountries();
        aiCountries.RemoveAll(ai => ai.countryId == playerCountryId);
        aiLookup.Clear();

        SetNextWarTime();

        foreach (var ai in aiCountries)
        {
            ai.currentAttackTimer = Random.Range(5f, ai.attackCooldown);
            ai.currentUpgradeTimer = Random.Range(20f, ai.upgradeCooldown);
            ai.currentTroopTimer = Random.Range(10f, ai.troopSpawnCooldown);
            ai.currentInvasionTimer = Random.Range(0.2f, 2.8f);
            ai.nextEnemyRefreshTime = Random.Range(0f, 2.5f);
            ai.buildCooldown = GetRandomBuildInterval();
            ai.currentBuildTimer = ai.buildCooldown;

            // MULTIPLAYER: only the host builds AI armies, and never for a country a human plays
            // (that human spawns their own army on their own PC). Clients receive the host's troops over the network.
            if (MultiplayerWorldSync.AiRunsHere(ai.countryId))
                SpawnAuthenticStartingArmy(ai.countryId);
        }

        SpawnAuthenticStartingArmy(playerCountryId);
    }

    public void SpawnAuthenticStartingArmy(int countryId)
    {
        MilitaryProfile profile = MilitaryProfileDatabase.GetProfile(countryId);
        if (!profile.hasStandingMilitary) return;

        SpawnDivisionsOfType(countryId, DivisionType.Infantry, profile.startInfantryDivisions);
        SpawnDivisionsOfType(countryId, DivisionType.Tank, profile.startTankDivisions);
        SpawnDivisionsOfType(countryId, DivisionType.Motorized, profile.startMotorizedDivisions);
        SpawnDivisionsOfType(countryId, DivisionType.Artillery, profile.startArtilleryDivisions);
        SpawnDivisionsOfType(countryId, DivisionType.Heli, profile.startHeliDivisions);
    }

    private void SpawnDivisionsOfType(int countryId, DivisionType type, int count)
    {
        for (int i = 0; i < count; i++)
        {
            Vector3? pt = FindTerritoryPoint(countryId);
            if (!pt.HasValue) continue;

            GameObject prefab = GetPrefabForDivisionType(type);
            GameObject obj = Instantiate(prefab, pt.Value + Vector3.up * 0.1f, Quaternion.identity);
            TroopUnit unit = obj.GetComponent<TroopUnit>();

            if (unit != null)
            {
                unit.ownerCountryId = countryId;
                unit.divisionType = type;
                unit.RefreshFactionVisuals();

                bool isPlayer = (countryId == GameState.SelectedPlayerCountryId);
                unit.SetVisibility(isPlayer);

                if (!isPlayer)
                {
                    AICountry ai = GetAICountryById(countryId);
                    if (ai != null && !ai.ownedTroops.Contains(unit))
                        ai.ownedTroops.Add(unit);
                }
            }
        }
    }

    public void MobilizeForWar(int countryId, int againstEnemyId)
    {
        if (!MultiplayerWorldSync.AiRunsHere(countryId)) return;   // MULTIPLAYER: AI orders come from the host only

        AICountry ai = GetAICountryById(countryId);
        if (ai == null) return;

        ai.nextEnemyRefreshTime = 0f;
        RefreshEnemyList(ai, true);

        foreach (var troop in ai.ownedTroops)
        {
            if (troop == null) continue;
            troop.aiLastFailedTargetId = -1;
            troop.aiTargetBlacklistUntil = 0f;
            troop.aiConsecutiveFailures = 0;
            troop.aiAssignedEnemyId = againstEnemyId;
            troop.aiNextOrderTime = 0f;

            if (troop.currentState == TroopUnit.TroopState.Idle || troop.currentState == TroopUnit.TroopState.Garrison)
            {
                troop.aiRole = TroopUnit.AIRole.Offensive;
                troop.currentState = TroopUnit.TroopState.Idle;
            }
        }

        ProcessInvasionLogic(ai);
        Debug.Log($"<color=red><b>[AIManager]</b></color> Country {ai.profileName} mobilized against Enemy ID {againstEnemyId}!");
    }

    public AICountry GetAICountryByFaction(FactionType faction) 
    { 
        return aiCountries.Find(c => c.faction == faction); 
    }

    public AICountry GetAICountryById(int id)
    {
        if (aiLookup.TryGetValue(id, out AICountry cached) && cached != null) return cached;
        cached = aiCountries.Find(c => c.countryId == id);
        if (cached != null) aiLookup[id] = cached;
        return cached;
    }

    private FactionType? FactionOf(int countryId)
    {
        if (countryId == playerCountryId) return FactionType.Player;
        AICountry c = GetAICountryById(countryId);
        return c != null ? (FactionType?)c.faction : null;
    }

    /// <summary>
    /// The single source of truth for "is countryB a legal war target for countryA".
    /// A country can be an enemy two ways: a direct DeclareWar between the two of them,
    /// OR because the whole faction it belongs to is at war with ours (e.g. it joined as
    /// an ally and was never individually added to DiplomacyManager's country-pair table).
    /// ProcessInvasionLogic/target selection already understands this (see the
    /// "ai.faction != other.faction && dip.AreAtWar(ai.faction, other.faction)" checks
    /// below) - but TroopUnit's movement/combat code and StrategicNavigation's route and
    /// land-grid checks used to call DiplomacyManager.AreAtWar(countryId, countryId) directly,
    /// which only sees the direct pair. That mismatch is why troops the AI legitimately sent
    /// to invade a faction-war enemy get treated as "standing on neutral ground" the moment
    /// they actually reach it: movement marks it illegal, pathfinding won't walk into it, and
    /// combat disengages mid-fight. Every legality check on a country pair should go through
    /// this instead of calling DiplomacyManager.AreAtWar directly.
    /// </summary>
    public static bool AreEffectivelyAtWar(int countryA, int countryB)
    {
        if (DiplomacyManager.Instance == null) return false;
        if (DiplomacyManager.Instance.AreAtWar(countryA, countryB)) return true;
        if (Instance == null) return false;

        FactionType? factionA = Instance.FactionOf(countryA);
        FactionType? factionB = Instance.FactionOf(countryB);
        if (factionA == null || factionB == null || factionA == factionB) return false;

        return DiplomacyManager.Instance.AreAtWar(factionA.Value, factionB.Value);
    }

    void Update()
    {
        playerCountryId = GameState.SelectedPlayerCountryId;
        if (MultiplayerWorldSync.IsHostOrOffline) HandleGlobalDiplomacy();   // MULTIPLAYER: only the host rolls AI wars (they are broadcast)

        float dt = Time.deltaTime;
        for (int i = 0; i < aiCountries.Count; i++)
        {
            AICountry ai = aiCountries[i];
            if (ai.countryId == playerCountryId) continue;
            if (!MultiplayerWorldSync.AiRunsHere(ai.countryId)) continue;   // MULTIPLAYER: no AI on clients, none for human countries

            ProcessAILogic(ai);

            ai.currentInvasionTimer -= dt;
            if (ai.currentInvasionTimer <= 0f)
            {
                ProcessInvasionLogic(ai);
                ai.currentInvasionTimer = Random.Range(1.5f, 2.8f);
            }
        }

        if (MultiplayerWorldSync.IsHostOrOffline && Time.time >= nextWatchdogSweep)
        {
            nextWatchdogSweep = Time.time + freezeWatchdogInterval;
            RunFreezeWatchdog();
        }
    }

    void ProcessAILogic(AICountry ai)
    {
        ai.currentBuildTimer -= Time.deltaTime;
        if (ai.currentBuildTimer <= 0)
        {
            TryBuildInfrastructure(ai);
            ai.buildCooldown = GetDynamicBuildInterval(ai);
            ai.currentBuildTimer = ai.buildCooldown;
        }

        ai.currentTroopTimer -= Time.deltaTime;
        if (ai.currentTroopTimer <= 0)
        {
            TrySpawnTroop(ai);
            ai.currentTroopTimer = ai.troopSpawnCooldown;
        }

        ai.currentUpgradeTimer -= Time.deltaTime;
        if (ai.currentUpgradeTimer <= 0)
        {
            TryUpgradeAsset(ai);
            ai.currentUpgradeTimer = ai.upgradeCooldown;
        }

        ai.currentAttackTimer -= Time.deltaTime;
        if (ai.currentAttackTimer <= 0)
        {
            ExecuteAttack(ai);
            ai.currentAttackTimer = ai.attackCooldown;
        }
    }

    void ProcessInvasionLogic(AICountry ai)
    {
        for (int i = ai.ownedTroops.Count - 1; i >= 0; i--)
        {
            TroopUnit t = ai.ownedTroops[i];
            if (t == null || t.health <= 0f) ai.ownedTroops.RemoveAt(i);
        }
        if (ai.ownedTroops.Count == 0 || DiplomacyManager.Instance == null) return;

        EnsureTroopIndex();
        RefreshEnemyList(ai);
        bool atWar = ai.cachedEnemyIds != null && ai.cachedEnemyIds.Count > 0;

        AssignRoles(ai, atWar);

        if (atWar)
        {
            List<int> fronts = RankReachableEnemies(ai);
            AssignOffensiveTargets(ai, fronts);
        }

        for (int i = 0; i < ai.ownedTroops.Count; i++)
        {
            TroopUnit troop = ai.ownedTroops[i];
            if (troop == null || troop.currentState == TroopUnit.TroopState.Combat) continue;

            if (troop.aiRole == TroopUnit.AIRole.Garrison)
            {
                HandleGarrison(troop, ai);
            }
            else if (troop.aiRole == TroopUnit.AIRole.Offensive)
            {
                if (troop.currentState == TroopUnit.TroopState.Idle || Time.time >= troop.aiNextOrderTime)
                {
                    PlanOffensiveStep(troop);
                }
            }
        }
    }

    /// <summary>
    /// Plans the next tactical step for an offensive AI division.
    /// Handles both contiguous land borders and non-border water crossings.
    /// </summary>
    public void PlanOffensiveStep(TroopUnit troop)
    {
        if (troop == null || troop.health <= 0f || troop.currentState == TroopUnit.TroopState.Combat) return;

        StrategicNavigation nav = StrategicNavigation.Instance;
        if (nav == null || DiplomacyManager.Instance == null) return;

        AICountry ai = GetAICountryById(troop.ownerCountryId);
        if (ai == null) return;

        int enemyId = troop.aiAssignedEnemyId;
        if (enemyId == -1 || !IsEnemy(ai, enemyId))
        {
            enemyId = PickNonBlacklistedEnemy(troop, ai);
            if (enemyId == -1) return;
            troop.aiAssignedEnemyId = enemyId;
        }

        EnsureTroopIndex();

        // 1. Direct melee engage if close & legally passable on land
        if (!troop.isAtSea)
        {
            TroopUnit foe = FindNearestEnemyTroop(troop, ai, engageRadius);
            if (foe != null && !foe.isAtSea && nav.IsSegmentPassable(troop.transform.position, foe.transform.position, ai.countryId))
            {
                troop.aiConsecutiveFailures = 0;
                troop.AIOrderMove(foe.transform.position);
                troop.aiNextOrderTime = Time.time + orderRefreshSeconds;
                return;
            }
        }

        // 2. Determine invasion type: if non-border, force Naval invasion!
        bool hasLandRoute = nav.HasContiguousLandRoute(ai.countryId, enemyId);
        TroopUnit.AutoInvasionType invasionType = hasLandRoute ? TroopUnit.AutoInvasionType.Any : TroopUnit.AutoInvasionType.NavalOnly;

        Vector3 waypoint;
        if (nav.TryGetInvasionWaypoint(troop, enemyId, invasionType, out waypoint))
        {
            troop.aiConsecutiveFailures = 0;
            troop.AIOrderMove(waypoint);
            troop.aiNextOrderTime = Time.time + orderRefreshSeconds;
            return;
        }

        troop.aiConsecutiveFailures++;
        if (troop.aiConsecutiveFailures >= 3)
        {
            troop.aiConsecutiveFailures = 0;
            if (nav != null) nav.ClearPlan(troop);
        }

        troop.aiNextOrderTime = Time.time + 1.5f;
    }

    public void OnTroopArrived(TroopUnit troop)
    {
        if (troop == null) return;
        if (troop.aiRole == TroopUnit.AIRole.Offensive)
        {
            PlanOffensiveStep(troop);
        }
        else if (troop.aiRole == TroopUnit.AIRole.Garrison)
        {
            AICountry ai = GetAICountryById(troop.ownerCountryId);
            if (ai != null && !IsFriendlyGround(troop.transform.position, ai.countryId)) StepHome(troop, ai);
        }
    }

    public float GetDynamicBuildInterval(AICountry ai)
    {
        float timeScaler = Mathf.Clamp(10000f / (float)Mathf.Max(1f, (float)ai.gdpInBillions), 15f, 1200f);
        return Random.Range(timeScaler * 0.8f, timeScaler * 1.2f);
    }

    float GetRandomBuildInterval()
    {
        float[] specificIntervals = { 2f, 30f, 180f, 600f };
        if (Random.value < 0.3f) return specificIntervals[Random.Range(0, specificIntervals.Length)];
        return Random.Range(2f, 600f);
    }

    private void RefreshEnemyList(AICountry ai, bool force = false)
    {
        if (!force && Time.time < ai.nextEnemyRefreshTime) return;
        ai.nextEnemyRefreshTime = Time.time + 2.5f;

        if (ai.cachedEnemyIds == null) ai.cachedEnemyIds = new List<int>();
        ai.cachedEnemyIds.Clear();

        DiplomacyManager dip = DiplomacyManager.Instance;
        if (dip == null) return;

        int human = GameState.SelectedPlayerCountryId;
        for (int i = 0; i < aiCountries.Count; i++)
        {
            AICountry other = aiCountries[i];
            if (other.countryId == ai.countryId || other.countryId == human) continue;
            if (dip.AreAtWar(ai.countryId, other.countryId) || (ai.faction != other.faction && dip.AreAtWar(ai.faction, other.faction)))
            {
                ai.cachedEnemyIds.Add(other.countryId);
            }
        }

        if (dip.AreAtWar(ai.countryId, human) || dip.AreAtWar(ai.faction, FactionType.Player))
        {
            ai.cachedEnemyIds.Add(human);
        }
    }

    private bool IsEnemy(AICountry ai, int countryId)
    {
        return ai.cachedEnemyIds != null && ai.cachedEnemyIds.Contains(countryId);
    }

    private void EnsureTroopIndex()
    {
        // TroopUnit now maintains troopsByOwner incrementally via GetTroopsForOwner(int countryId).
        nextTroopIndexTime = Time.time + 0.6f;
    }

    private TroopUnit FindNearestEnemyTroop(TroopUnit me, AICountry ai, float radius)
    {
        TroopUnit found = null;
        float bestSqr = radius * radius;
        Vector3 pos = me.transform.position;

        if (ai.cachedEnemyIds == null) return null;
        for (int ei = 0; ei < ai.cachedEnemyIds.Count; ei++)
        {
            int enemyId = ai.cachedEnemyIds[ei];
            var list = TroopUnit.GetTroopsForOwner(enemyId);
            for (int ti = 0; ti < list.Count; ti++)
            {
                TroopUnit t = list[ti];
                if (t == null || t.health <= 0f) continue;
                Vector3 d = t.transform.position - pos;
                d.y = 0f;
                float sqr = d.sqrMagnitude;
                if (sqr < bestSqr) { bestSqr = sqr; found = t; }
            }
        }
        return found;
    }

    private void SetRole(TroopUnit t, TroopUnit.AIRole role)
    {
        t.aiRole = role;
        t.aiAssignedEnemyId = -1;
        t.aiHasPost = false;
        t.aiNextOrderTime = 0f;
        t.isGuardingBorder = (role == TroopUnit.AIRole.Garrison);

        if (role == TroopUnit.AIRole.Garrison && t.currentState == TroopUnit.TroopState.Idle)
            t.currentState = TroopUnit.TroopState.Garrison;
        else if (role == TroopUnit.AIRole.Offensive && t.currentState == TroopUnit.TroopState.Garrison)
            t.currentState = TroopUnit.TroopState.Idle;
    }

    private void AssignRoles(AICountry ai, bool atWar)
    {
        List<TroopUnit> army = ai.ownedTroops;
        int n = army.Count;
        if (n == 0) return;

        int desiredGarrison = n;
        if (atWar)
        {
            float activeGarrisonRatio = Mathf.Clamp(ai.garrisonRatio, 0.1f, 0.4f);
            desiredGarrison = Mathf.RoundToInt(n * activeGarrisonRatio);
            if (n >= 2) desiredGarrison = Mathf.Min(desiredGarrison, n - 1);
        }

        int garrison = 0;
        for (int i = 0; i < n; i++)
        {
            TroopUnit t = army[i];
            if (t != null && t.aiRole == TroopUnit.AIRole.Garrison) garrison++;
        }

        for (int i = 0; i < n; i++)
        {
            TroopUnit t = army[i];
            if (t == null || t.aiRole != TroopUnit.AIRole.None) continue;
            if (garrison < desiredGarrison) { SetRole(t, TroopUnit.AIRole.Garrison); garrison++; }
            else SetRole(t, TroopUnit.AIRole.Offensive);
        }
    }

    private List<int> RankReachableEnemies(AICountry ai)
    {
        _frontsBuffer.Clear();
        if (ai.cachedEnemyIds == null || ai.cachedEnemyIds.Count == 0) return _frontsBuffer;

        StrategicNavigation nav = StrategicNavigation.Instance;
        _rankedEnemies.Clear();
        Vector3 origin = (ai.ownedTroops.Count > 0 && ai.ownedTroops[0] != null) ? ai.ownedTroops[0].transform.position : Vector3.zero;

        for (int i = 0; i < ai.cachedEnemyIds.Count; i++)
        {
            int enemyId = ai.cachedEnemyIds[i];
            float cost = nav != null ? nav.GetCostAt(origin, ai.countryId, enemyId) : 500f;
            _rankedEnemies.Add(new KeyValuePair<float, int>(cost, enemyId));
        }

        _rankedEnemies.Sort((a, b) => a.Key.CompareTo(b.Key));
        for (int i = 0; i < _rankedEnemies.Count; i++) _frontsBuffer.Add(_rankedEnemies[i].Value);
        return _frontsBuffer;
    }

   // Inside AIManager.cs:
private void AssignOffensiveTargets(AICountry ai, List<int> fronts)
{
    _offensiveBuffer.Clear();
    for (int i = 0; i < ai.ownedTroops.Count; i++)
    {
        TroopUnit t = ai.ownedTroops[i];
        if (t != null && t.aiRole == TroopUnit.AIRole.Offensive) _offensiveBuffer.Add(t);
    }

    if (_offensiveBuffer.Count == 0) return;
    if (fronts.Count == 0 && ai.cachedEnemyIds != null && ai.cachedEnemyIds.Count > 0)
    {
        fronts.AddRange(ai.cachedEnemyIds);
    }
    if (fronts.Count == 0) return;

    // Distribute targets round-robin across available fronts to avoid single-point death-stacks
    for (int i = 0; i < _offensiveBuffer.Count; i++)
    {
        int targetEnemy = fronts[i % fronts.Count];
        _offensiveBuffer[i].aiAssignedEnemyId = targetEnemy;
        _offensiveBuffer[i].aiNextOrderTime = Time.time + Random.Range(0.2f, 1.2f);
    }
}
    private bool IsFriendlyGround(Vector3 pos, int countryId)
    {
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector == null) return true;

        int owner = provinceSelector.GetCountryIdAtWorldPoint(pos);
        if (owner == countryId) return true;
        return owner != -1 && AllianceManager.Instance != null && AllianceManager.Instance.AreAllies(countryId, owner);
    }

    private void StepHome(TroopUnit troop, AICountry ai)
    {
        StrategicNavigation nav = StrategicNavigation.Instance;
        if (nav == null) return;
        if (troop.currentState == TroopUnit.TroopState.Moving && Time.time < troop.aiNextOrderTime) return;

        Vector3 waypoint;
        if (nav.TryGetNextWaypoint(troop.transform.position, ai.countryId, ai.countryId, out waypoint))
        {
            troop.AIOrderMove(waypoint);
            troop.aiNextOrderTime = Time.time + orderRefreshSeconds;
        }
    }

    private void HandleGarrison(TroopUnit troop, AICountry ai)
    {
        Vector3 pos = troop.transform.position;
        if (!IsFriendlyGround(pos, ai.countryId))
        {
            StepHome(troop, ai);
            return;
        }

        if (!troop.aiHasPost)
        {
            troop.aiPostPosition = pos;
            troop.aiHasPost = true;
            troop.isGuardingBorder = true;
        }

        if (ai.cachedEnemyIds != null && ai.cachedEnemyIds.Count > 0)
        {
            float scanRadius = garrisonDefendRadius * Mathf.Max(1f, earlyWarningRadiusMultiplier);
            TroopUnit intruder = FindNearestEnemyTroop(troop, ai, scanRadius);
            if (intruder != null && IsFriendlyGround(intruder.transform.position, ai.countryId))
            {
                troop.AIOrderMove(intruder.transform.position);
                troop.aiNextOrderTime = Time.time + orderRefreshSeconds;
                return;
            }
        }
    }

    void TryBuildInfrastructure(AICountry ai)
    {
        Vector3? validSpawn = FindValidPointInCountry(ai.countryId);
        if (validSpawn == null) return;
        int choice = Random.Range(0, 4);
        GameObject newBuilding = null;

        switch (choice)
        {
            case 0:
                if (siloPrefab != null)
                {
                    newBuilding = Instantiate(siloPrefab, validSpawn.Value, Quaternion.identity);
                    SiloSelection siloScript = newBuilding.GetComponent<SiloSelection>();
                    siloScript.faction = ai.faction;
                    siloScript.ownerCountryId = ai.countryId;
                    siloScript.UpdateFloatingText();
                    ai.ownedSilos.Add(siloScript);
                }
                break;
            case 1:
                if (airbasePrefab != null)
                {
                    newBuilding = Instantiate(airbasePrefab, validSpawn.Value, Quaternion.identity);
                    AirforceBase baseScript = newBuilding.GetComponent<AirforceBase>();
                    baseScript.faction = ai.faction;
                    ai.ownedAirbases.Add(baseScript);
                }
                break;
            case 2:
                if (adfPrefab != null)
                {
                    newBuilding = Instantiate(adfPrefab, validSpawn.Value, Quaternion.identity);
                    AntiDefenseSystem adfScript = newBuilding.GetComponent<AntiDefenseSystem>();
                    adfScript.faction = ai.faction;
                    ai.ownedADFs.Add(adfScript);
                }
                break;
            case 3:
                if (bankPrefab != null)
                {
                    newBuilding = Instantiate(bankPrefab, validSpawn.Value, Quaternion.identity);
                    BankBuilding bankScript = newBuilding.GetComponent<BankBuilding>();
                    bankScript.faction = ai.faction;
                    ai.ownedBanks.Add(bankScript);
                }
                break;
        }
    }

    public void TrySpawnTroop(AICountry ai)
    {
        if (ai.countryId == GameState.SelectedPlayerCountryId || ai.countryId == playerCountryId) return;
        if (!MultiplayerWorldSync.AiRunsHere(ai.countryId)) return;
        if (Time.time < ai.nextSpawnTime) return;

        MilitaryProfile profile = MilitaryProfileDatabase.GetProfile(ai.countryId);
        if (!profile.hasStandingMilitary) return;

        ai.ownedTroops.RemoveAll(t => t == null);

        // Same hard division cap the player is under (profile.maxDivisions), but never below the country's starting army,
        // so losses can be replaced up to the starting strength and no AI snowballs past its real size.
        int startTotal = profile.startInfantryDivisions + profile.startTankDivisions + profile.startHeliDivisions +
                         profile.startArtilleryDivisions + profile.startMotorizedDivisions;
        int divisionCap = Mathf.Min(ai.maxTroopsPerCountry, Mathf.Max(profile.maxDivisions, startTotal));
        if (ai.ownedTroops.Count >= divisionCap) return;

        Vector3? spawnPosition = FindValidPointInCountry(ai.countryId);
        if (spawnPosition == null) return;

        DivisionType chosenType = DivisionType.Infantry;
        if (EquipmentManager.Instance != null)
        {
            int[] preferenceOrder = BuildDivisionPreferenceOrder(ai);
            bool consumed = EquipmentManager.Instance.TryConsumeBestAffordable(ai.countryId, preferenceOrder, out chosenType);
            if (!consumed)
            {
                ai.nextSpawnTime = Time.time + ai.spawnCooldown;
                return;
            }
        }

        GameObject chosenPrefab = GetPrefabForDivisionType(chosenType);
        GameObject newTroopObj = Instantiate(chosenPrefab, spawnPosition.Value, Quaternion.identity);
        TroopUnit newTroop = newTroopObj.GetComponent<TroopUnit>();

        if (newTroop != null)
        {
            newTroop.ownerCountryId = ai.countryId;
            newTroop.divisionType = chosenType;
            ai.ownedTroops.Add(newTroop);
        }
        ai.nextSpawnTime = Time.time + ai.spawnCooldown;
    }

    public GameObject GetPrefabForDivisionType(DivisionType type)
    {
        GameObject chosen;
        switch (type)
        {
            case DivisionType.Tank: chosen = tankPrefab; break;
            case DivisionType.Heli: chosen = heliPrefab; break;
            case DivisionType.Artillery: chosen = artilleryPrefab; break;
            case DivisionType.Motorized: chosen = motorizedPrefab; break;
            default: chosen = infantryPrefab; break;
        }
        if (chosen != null) return chosen;
        return troopPrefab != null ? troopPrefab : infantryPrefab;
    }

    private int[] BuildDivisionPreferenceOrder(AICountry ai)
    {
        MilitaryProfile profile = MilitaryProfileDatabase.GetProfile(ai.countryId, ai);
        List<DivisionType> types = new List<DivisionType> { DivisionType.Infantry, DivisionType.Tank, DivisionType.Heli, DivisionType.Artillery, DivisionType.Motorized };
        List<int> weights = new List<int>
        {
            Mathf.Max(1, profile.startInfantryDivisions),
            Mathf.Max(0, profile.startTankDivisions),
            Mathf.Max(0, profile.startHeliDivisions),
            Mathf.Max(0, profile.startArtilleryDivisions),
            Mathf.Max(0, profile.startMotorizedDivisions)
        };

        int totalWeight = 0;
        foreach (int w in weights) totalWeight += w;

        List<DivisionType> order = new List<DivisionType>(types.Count);
        while (types.Count > 0)
        {
            int roll = Random.Range(0, Mathf.Max(1, totalWeight));
            int cumulative = 0;
            int pickIndex = types.Count - 1;
            for (int i = 0; i < types.Count; i++)
            {
                cumulative += weights[i];
                if (roll < cumulative) { pickIndex = i; break; }
            }
            order.Add(types[pickIndex]);
            totalWeight -= weights[pickIndex];
            types.RemoveAt(pickIndex);
            weights.RemoveAt(pickIndex);
        }

        int[] result = new int[order.Count];
        for (int i = 0; i < order.Count; i++) result[i] = (int)order[i];
        return result;
    }

    private Vector3? FindValidPointInCountry(int targetCountryId) { return FindTerritoryPoint(targetCountryId); }

    private Vector3? FindTerritoryPoint(int targetCountryId)
    {
        if (worldMapCollider == null || provinceSelector == null) return null;
        return provinceSelector.GetRandomWorldPointInCountry(targetCountryId, worldMapCollider);
    }

    void TryUpgradeAsset(AICountry ai)
    {
        foreach (SiloSelection silo in ai.ownedSilos)
            if (silo != null && silo.currentLevel < 4 && !silo.isUpgrading) { silo.StartUpgrade(); return; }
        foreach (AirforceBase airbase in ai.ownedAirbases)
            if (airbase != null && airbase.currentLevel < 4 && !airbase.isUpgrading) { airbase.StartUpgrade(); return; }
    }

    private int PickNonBlacklistedEnemy(TroopUnit troop, AICountry ai)
    {
        if (ai.cachedEnemyIds == null || ai.cachedEnemyIds.Count == 0) return -1;
        if (ai.cachedEnemyIds.Count == 1) return ai.cachedEnemyIds[0];

        bool blacklistActive = Time.time < troop.aiTargetBlacklistUntil;
        foreach (int candidate in ai.cachedEnemyIds)
        {
            if (blacklistActive && candidate == troop.aiLastFailedTargetId) continue;
            return candidate;
        }

        troop.aiTargetBlacklistUntil = 0f;
        troop.aiLastFailedTargetId = -1;
        return ai.cachedEnemyIds[Random.Range(0, ai.cachedEnemyIds.Count)];
    }

    private void RunFreezeWatchdog()
    {
        var all = TroopUnit.AllActiveTroops;
        int total = all.Count;
        if (total == 0) return;

        int ordered = 0;
        const int MaxWatchdogOrdersPerSweep = 8;

        for (int checkedCount = 0; checkedCount < total; checkedCount++)
        {
            if (_watchdogCursor >= total) _watchdogCursor = 0;
            TroopUnit troop = all[_watchdogCursor++];
            if (troop == null) continue;
            if (troop.ownerCountryId == playerCountryId) continue;
            if (!MultiplayerWorldSync.AiRunsHere(troop.ownerCountryId)) continue;   // never re-order a human's troops
            if (troop.currentState != TroopUnit.TroopState.Idle && troop.currentState != TroopUnit.TroopState.Garrison) continue;

            // Do not disturb units currently traveling on water
            if (troop.isAtSea) continue;

            AICountry ai = GetAICountryById(troop.ownerCountryId);
            if (ai == null || ai.cachedEnemyIds == null || ai.cachedEnemyIds.Count == 0) continue;

            if (troop.aiRole == TroopUnit.AIRole.Garrison && ai.cachedEnemyIds.Count > 0)
            {
                troop.aiRole = TroopUnit.AIRole.Offensive;
                troop.currentState = TroopUnit.TroopState.Idle;
            }

            troop.aiNextOrderTime = 0f;
            PlanOffensiveStep(troop);
            if (++ordered >= MaxWatchdogOrdersPerSweep) break;
        }
    }

    void ExecuteAttack(AICountry ai)
    {
        if (ai.ownedAirbases.Count == 0 && ai.ownedSilos.Count == 0) return;

        for (int i = ai.ownedAirbases.Count - 1; i >= 0; i--) if (ai.ownedAirbases[i] == null) ai.ownedAirbases.RemoveAt(i);
        for (int i = ai.ownedSilos.Count - 1; i >= 0; i--) if (ai.ownedSilos[i] == null) ai.ownedSilos.RemoveAt(i);
        if (ai.ownedAirbases.Count == 0 && ai.ownedSilos.Count == 0) return;

        _readyBases.Clear();
        for (int i = 0; i < ai.ownedAirbases.Count; i++)
        {
            if (ai.ownedAirbases[i].planeCount > 0) _readyBases.Add(ai.ownedAirbases[i]);
        }
        _readySilos.Clear();
        for (int i = 0; i < ai.ownedSilos.Count; i++)
        {
            if (ai.ownedSilos[i].missileCount > 0) _readySilos.Add(ai.ownedSilos[i]);
        }
        if (_readyBases.Count == 0 && _readySilos.Count == 0) return;
        if (DiplomacyManager.Instance == null) return;

        for (int i = playerSilos.Count - 1; i >= 0; i--) if (playerSilos[i] == null) playerSilos.RemoveAt(i);
        for (int i = playerAirbases.Count - 1; i >= 0; i--) if (playerAirbases[i] == null) playerAirbases.RemoveAt(i);

        _validTargetCountries.Clear();
        for (int i = 0; i < aiCountries.Count; i++)
        {
            AICountry country = aiCountries[i];
            if (country.countryId != ai.countryId &&
               (DiplomacyManager.Instance.AreAtWar(ai.countryId, country.countryId) || DiplomacyManager.Instance.AreAtWar(ai.faction, country.faction)))
            {
                _validTargetCountries.Add(country);
            }
        }

        if (DiplomacyManager.Instance.AreAtWar(ai.countryId, playerCountryId) || DiplomacyManager.Instance.AreAtWar(ai.faction, FactionType.Player))
        {
            _validTargetCountries.Add(GetPlayerTargetProfile());
        }

        if (_validTargetCountries.Count == 0) return;
        AICountry targetCountry = _validTargetCountries[Random.Range(0, _validTargetCountries.Count)];

        bool useAirforce = _readyBases.Count > 0 && (Random.value > 0.5f || _readySilos.Count == 0);
        if (_readySilos.Count > 0 && !useAirforce)
        {
            if (!IsNuclearStrikeAuthorized(ai, targetCountry))
            {
                if (_readyBases.Count > 0) useAirforce = true;
                else return;
            }
        }

        if (useAirforce)
        {
            AirforceBase firingBase = _readyBases[Random.Range(0, _readyBases.Count)];
            _targetedStructures.Clear();
            if (targetCountry.faction == FactionType.Player)
            {
                for (int i = 0; i < playerSilos.Count; i++) if (playerSilos[i] != null) _targetedStructures.Add(playerSilos[i].transform);
                for (int i = 0; i < playerAirbases.Count; i++) if (playerAirbases[i] != null) _targetedStructures.Add(playerAirbases[i].transform);
            }
            else
            {
                for (int i = 0; i < targetCountry.ownedSilos.Count; i++) if (targetCountry.ownedSilos[i] != null) _targetedStructures.Add(targetCountry.ownedSilos[i].transform);
                for (int i = 0; i < targetCountry.ownedAirbases.Count; i++) if (targetCountry.ownedAirbases[i] != null) _targetedStructures.Add(targetCountry.ownedAirbases[i].transform);
            }

            if (_targetedStructures.Count > 0)
                firingBase.FirePlaneAt(_targetedStructures[Random.Range(0, _targetedStructures.Count)], targetCountry.faction);
        }
        else if (_readySilos.Count > 0)
        {
            SiloSelection firingSilo = _readySilos[Random.Range(0, _readySilos.Count)];
            _targetNuclearStructures.Clear();
            if (targetCountry.faction == FactionType.Player)
            {
                for (int i = 0; i < playerSilos.Count; i++) if (playerSilos[i] != null) _targetNuclearStructures.Add(playerSilos[i]);
            }
            else
            {
                for (int i = 0; i < targetCountry.ownedSilos.Count; i++) if (targetCountry.ownedSilos[i] != null) _targetNuclearStructures.Add(targetCountry.ownedSilos[i]);
            }

            DiplomacyManager.Instance.ReportNuclearStrike(ai.countryId);

            if (_targetNuclearStructures.Count > 0)
                firingSilo.FireMissileAtStructure(_targetNuclearStructures[Random.Range(0, _targetNuclearStructures.Count)].transform, targetCountry.countryId);
            else
            {
                Vector3? targetLandfall = FindTerritoryPoint(targetCountry.countryId);
                if (targetLandfall != null) firingSilo.FireMissileAtTerrain(targetLandfall.Value, targetCountry.countryId);
            }
        }
    }

    private bool IsNuclearStrikeAuthorized(AICountry ai, AICountry target)
    {
        MilitaryProfile profile = MilitaryProfileDatabase.GetProfile(ai.countryId, ai);
        if (!profile.nuclearCapable || profile.nuclearDoctrine == NuclearDoctrine.None) return false;
        if (DiplomacyManager.Instance == null) return false;

        float warDuration = DiplomacyManager.Instance.GetWarDuration(ai.countryId, target.countryId);

        // A non-nuclear target (this covers the player too, if they picked a non-nuclear
        // nation) can't retaliate in kind, so none of the deterrence calculus below applies:
        // every doctrine that's nuclear-capable at all just goes for it once the war is
        // actually underway, instead of sitting on warheads against an opponent who can
        // never hit back the same way.
        MilitaryProfile targetProfile = MilitaryProfileDatabase.GetProfile(target.countryId, target);
        if (!targetProfile.nuclearCapable)
        {
            const float noRetaliationRiskWarmup = 5f; // don't nuke in the literal instant war is declared
            return warDuration > noRetaliationRiskWarmup;
        }

        // Target CAN hit back: every doctrine gets more cautious here and would rather let
        // the other side cross the nuclear threshold first.
        switch (profile.nuclearDoctrine)
        {
            case NuclearDoctrine.Aggressive:
                // Still willing to strike first against a nuclear peer, but only after waiting
                // much longer to see whether the other side fires first.
                return DiplomacyManager.Instance.HasNuclearWeaponBeenUsed || warDuration > nuclearEscalationDelaySeconds * 2f;
            case NuclearDoctrine.MAD:
                return DiplomacyManager.Instance.HasNuclearWeaponBeenUsed || warDuration > nuclearEscalationDelaySeconds * 4f;
            case NuclearDoctrine.MinimalDeterrence:
                // True second-strike posture: never fires first on a nuclear-capable foe, only retaliates.
                return DiplomacyManager.Instance.HasNuclearWeaponBeenUsed;
            default:
                return false;
        }
    }

    void HandleGlobalDiplomacy()
    {
        if (!allowRandomAIWars) return;
        if (Time.time >= nextWarDeclarationTime)
        {
            if (aiCountries.Count < 2) return;
            AICountry aggressor = aiCountries[Random.Range(0, aiCountries.Count)];

            // Military logic: an AI only starts a war it can plausibly win (MilitaryBalance.AiShouldDeclareWar).
            // Before, aggressor and victim were pure random picks, so a minor country could attack a superpower.
            AICountry victim = null;
            for (int attempt = 0; attempt < 12 && victim == null; attempt++)
            {
                AICountry candidate = aiCountries[Random.Range(0, aiCountries.Count)];
                if (candidate == aggressor) continue;
                if (DiplomacyManager.Instance.AreAtWar(aggressor.countryId, candidate.countryId)) continue;
                if (MilitaryBalance.AiShouldDeclareWar(aggressor.countryId, candidate.countryId)) victim = candidate;
            }

            if (victim != null)
            {
                DiplomacyManager.Instance.DeclareWar(aggressor.countryId, aggressor.profileName, victim.countryId, victim.profileName);
                foreach (var a in aiCountries) a.nextEnemyRefreshTime = 0f;
            }
            SetNextWarTime();
        }
    }

    void SetNextWarTime() { nextWarDeclarationTime = Time.time + Random.Range(minWarInterval, maxWarInterval); }

    private void AutoRegisterAllCountries()
    {
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector != null && provinceSelector.worldData != null && provinceSelector.worldData.countries != null)
        {
            foreach (var countryData in provinceSelector.worldData.countries)
            {
                if (countryData.id == playerCountryId) continue;
                AICountry existing = GetAICountryById(countryData.id);
                if (existing == null)
                {
                    AICountry newAI = new AICountry
                    {
                        countryId = countryData.id,
                        profileName = !string.IsNullOrEmpty(countryData.name) ? countryData.name : $"Country #{countryData.id}",
                        faction = System.Enum.IsDefined(typeof(FactionType), countryData.id) ? (FactionType)countryData.id : FactionType.AI_Enemy,
                        population = Random.Range(2_000_000, 60_000_000),
                        gdpInBillions = Random.Range(15.0f, 1500.0f),
                        ownedSilos = new List<SiloSelection>(),
                        ownedAirbases = new List<AirforceBase>(),
                        ownedADFs = new List<AntiDefenseSystem>(),
                        ownedBanks = new List<BankBuilding>(),
                        ownedTroops = new List<TroopUnit>()
                    };
                    aiCountries.Add(newAI);
                }
            }
        }
    }
}