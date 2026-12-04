using UnityEngine;
using System.Collections.Generic;

public class ExclusiveTroopSystem : MonoBehaviour
{
    public static ExclusiveTroopSystem Instance;
[Header("Performance")]
public float enforceInterval = 0.2f;
private float nextEnforceTime = 0f;
private Camera cachedCam;

    [Header("Settings")]
    public bool disableAIArmies = true;

    [HideInInspector] public bool gameHasStarted = false;

    // Caches each AI nation's real troop cap the first time EnforceExclusivePlayerTroops
    // sees it, so it can be restored for a nation once it's at war with the player
    // instead of staying zeroed forever.
    private readonly Dictionary<int, int> originalMaxTroopsPerCountry = new Dictionary<int, int>();
    private readonly Dictionary<int, bool> warCache = new Dictionary<int, bool>();
    private readonly List<Vector3> activeHumanPositions = new List<Vector3>(64);

    private void Awake()
    {
        if (Instance == null)
        {
            Instance = this;
            DontDestroyOnLoad(gameObject);
        }
        else
        {
            Destroy(gameObject);
        }
    }

    void Update()
    {
        if (!gameHasStarted) return;
        if (Time.time < nextEnforceTime) return;
        nextEnforceTime = Time.time + enforceInterval;

        if (cachedCam == null) cachedCam = Camera.main;
        EnforceExclusivePlayerTroops();
    }

    /// <summary>
    /// Preview mode while selecting a country (Before clicking Play As).
    /// </summary>
    public void ShowTroopsForCountry(int countryId)
    {
        if (gameHasStarted || countryId == -1) return;

        // Check if troops exist; if not, spawn starting army
        bool hasTroops = false;
        var allTroops = TroopUnit.AllActiveTroops;
        for (int i = 0; i < allTroops.Count; i++)
        {
            TroopUnit t = allTroops[i];
            if (t != null && t.ownerCountryId == countryId)
            {
                hasTroops = true;
                break;
            }
        }

        if (!hasTroops && AIManager.Instance != null)
        {
            AIManager.Instance.SpawnAuthenticStartingArmy(countryId);
        }

        // Force-enable selected country's troops, hide others
        for (int i = 0; i < allTroops.Count; i++)
        {
            TroopUnit troop = allTroops[i];
            if (troop == null) continue;

            if (troop.ownerCountryId == countryId)
            {
                if (!troop.gameObject.activeSelf)
                    troop.gameObject.SetActive(true);

                troop.enabled = true;
                troop.SetVisibility(true, true); // Forced update
            }
            else
            {
                if (troop.gameObject.activeSelf)
                    troop.gameObject.SetActive(false);
            }
        }
    }

    private bool IsCountryAtWarCached(int countryId)
    {
        if (warCache.TryGetValue(countryId, out bool result))
            return result;

        result = IsCountryAtWar(countryId);
        warCache[countryId] = result;
        return result;
    }

    /// <summary>
    /// Active gameplay mode (After clicking Play As).
    /// </summary>
    public void EnforceExclusivePlayerTroops()
    {
        int currentPlayerId = GameState.SelectedPlayerCountryId;
        if (currentPlayerId == -1) return;

        if (cachedCam == null) cachedCam = Camera.main;

        warCache.Clear();
        activeHumanPositions.Clear();

        var allTroops = TroopUnit.AllActiveTroops;
        bool isMp = MultiplayerCountryAssigner.IsMultiplayerSession;

        // Pre-collect active human-controlled troop positions once so FogOfWarReveal is O(P) instead of O(N).
        for (int i = 0; i < allTroops.Count; i++)
        {
            TroopUnit t = allTroops[i];
            if (t == null) continue;
            bool isHuman = (t.ownerCountryId == currentPlayerId) ||
                           (isMp && MultiplayerCountryAssigner.HumanControlledCountryIds.Contains(t.ownerCountryId));
            if (isHuman && t.gameObject.activeInHierarchy)
            {
                activeHumanPositions.Add(t.transform.position);
            }
        }

        for (int i = 0; i < allTroops.Count; i++)
        {
            TroopUnit troop = allTroops[i];
            if (troop == null) continue;

            bool isPlayer = (troop.ownerCountryId == currentPlayerId);
            if (troop.isRemoteProxy)
            {
                if (!troop.gameObject.activeSelf) troop.gameObject.SetActive(true);
                troop.enabled = true;

                bool showRemote = MultiplayerSceneState.Instance == null ||
                                  MultiplayerSceneState.Instance.ShouldShowRemoteTroop(troop.ownerCountryId);

                if (!showRemote && troop.fogOfWar != null)
                {
                    troop.fogOfWar.EvaluateIfDue(currentPlayerId, activeHumanPositions);
                    showRemote = troop.isRevealedByFogOfWar;
                }

                troop.SetVisibility(showRemote, false);
                continue;
            }

            // MULTIPLAYER: another HUMAN's troops are driven by the network (position/health come from their PC).
            // They must never be put to sleep, otherwise they freeze, turn invisible and can't fight.
            if (!isPlayer && isMp &&
                MultiplayerCountryAssigner.HumanControlledCountryIds.Contains(troop.ownerCountryId))
            {
                if (!troop.gameObject.activeSelf) troop.gameObject.SetActive(true);
                troop.enabled = true;
                continue;
            }

            // Fog of war exception: a non-player troop that's been spotted nearby, or
            // whose nation is at war with the player, stays active instead of being
            // force-disabled, so it can actually be seen and retaliate.
            if (!isPlayer && troop.fogOfWar != null)
            {
                troop.fogOfWar.EvaluateIfDue(currentPlayerId, activeHumanPositions);
            }

            bool revealed = isPlayer || troop.isRevealedByFogOfWar;
            bool atWarWithSomeone = !isPlayer && IsCountryAtWarCached(troop.ownerCountryId);
            bool shouldSimulate = isPlayer || revealed || atWarWithSomeone || troop.isAutoInvading;

            // Render when player-owned or revealed by fog-of-war/proximity (distance culling applied inside)
            bool shouldRender = isPlayer || revealed;
            troop.UpdateSimulationAndRender(shouldSimulate, shouldRender, cachedCam);
        }

        if (disableAIArmies && AIManager.Instance != null)
        {
            var aiCountries = AIManager.Instance.aiCountries;
            for (int i = 0; i < aiCountries.Count; i++)
            {
                var ai = aiCountries[i];
                if (ai == null || ai.countryId == currentPlayerId) continue;

                // Remember each nation's real cap the first time we see it, BEFORE we
                // ever zero it out below — AICountry doesn't expose a "base" cap field,
                // so we cache it here instead of guessing at AIManager's internals.
                if (!originalMaxTroopsPerCountry.ContainsKey(ai.countryId))
                    originalMaxTroopsPerCountry[ai.countryId] = ai.maxTroopsPerCountry;

                // Nations actually at war - with the player OR with another AI nation, e.g.
                // North Korea vs South Korea - keep their real recruitment cap so they can
                // reinforce and fight back instead of being stuck at 0.
                bool atWar = IsCountryAtWarCached(ai.countryId);
                ai.maxTroopsPerCountry = atWar ? originalMaxTroopsPerCountry[ai.countryId] : 0;
            }
        }
    }

    /// <summary>
    /// Is this country at war with ANYONE - the player, or another AI nation? Reuses
    /// AICountry.cachedEnemyIds, which AIManager already refreshes on its own ~2.5s timer
    /// and already folds in faction wars and the player, so this is a cheap lookup, not a
    /// fresh diplomacy scan - safe to call per-troop, per-frame.
    /// </summary>
    private bool IsCountryAtWar(int countryId)
    {
        if (AIManager.Instance != null)
        {
            AICountry ai = AIManager.Instance.GetAICountryById(countryId);
            if (ai != null && ai.cachedEnemyIds != null && ai.cachedEnemyIds.Count > 0) return true;
        }

        // MULTIPLAYER: cachedEnemyIds is only refreshed against the LOCAL player's country,
        // so a war against a different human in the session needs an explicit check here.
        if (DiplomacyManager.Instance != null && MultiplayerCountryAssigner.IsMultiplayerSession)
        {
            foreach (int humanId in MultiplayerCountryAssigner.HumanControlledCountryIds)
            {
                if (humanId != countryId && DiplomacyManager.Instance.AreAtWar(countryId, humanId)) return true;
            }
        }
        return false;
    }

    public void StartGameWithCountry(int countryId, string countryName)
    {
        gameHasStarted = true;
        GameState.SelectedPlayerCountryId = countryId;
        GameState.SelectedPlayerCountryName = countryName;

        GameSessionManager.ApplySelection();

        if (PlayerHUDManager.Instance != null)
        {
            PlayerHUDManager.Instance.RefreshHUD();
        }

        EnforceExclusivePlayerTroops();
    }
}