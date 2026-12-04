using UnityEngine;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using TMPro;

public class TroopUnit : MonoBehaviour
{
    public static List<TroopUnit> AllActiveTroops = new List<TroopUnit>();
    private static readonly Dictionary<int, List<TroopUnit>> troopsByOwner = new Dictionary<int, List<TroopUnit>>();
    private static readonly List<TroopUnit> emptyTroopList = new List<TroopUnit>();
    private static Dictionary<int, Sprite> flagCache = new Dictionary<int, Sprite>();
    private static readonly Dictionary<string, Sprite> namedFlagCache = new Dictionary<string, Sprite>();
    private static Camera cachedMainCamera;

    private static Material sharedBubbleGreen;
    private static Material sharedBubbleYellow;
    private static Material sharedBubbleRed;
    private static Material sharedHullMat;
    private static Material sharedCabinMat;
    private static Material sharedInvasionPathMat;

    public static IReadOnlyList<TroopUnit> GetTroopsForOwner(int countryId)
    {
        return troopsByOwner.TryGetValue(countryId, out var list) ? list : emptyTroopList;
    }

    public enum TroopState { Idle, Moving, Combat, Garrison }
    public TroopState currentState = TroopState.Idle;
    private bool renderersCached = false;
    public enum AIRole { None, Garrison, Offensive }
    public AIRole aiRole = AIRole.None;
    private float idleTimer = 0f;

    [Header("Movement Settings")]
    public float moveSpeed = 5f;
    public float navalSpeed = 6.2f;
    public float rotationSpeed = 10f;
    public ProvinceSelector provinceSelector;
    public int ownerCountryId = 77;

    [HideInInspector] public bool isRemoteProxy = false;
    [HideInInspector] public bool isRevealedByFogOfWar = false;
    public Vector3 targetDestination;
    [HideInInspector] public FactionType myCachedFaction;

    [Header("Division Identity")]
    public DivisionType divisionType = DivisionType.Infantry;
    [HideInInspector] public string templateId;   // HOI4TemplateManager template this division was built from (empty = default for its type)
    private float balanceTickTimer = 0f;

    [Header("Amphibious Model Switcher")]
    public bool isAtSea = false;

    [Header("Sea Coast Sliding")]
    public float coastSlideLookAhead = 1.5f;
    public float coastClearance = 2.5f;
    public float detourArriveRadius = 1.5f;
    private List<Vector3> seaDetour;
    private int seaDetourIdx;
    private Vector3 seaDetourFor;
    private float nextDetourCheck = 0f;
    private int slideSign = 1;
    private float lastSeaTime = -999f;
    private Vector3 seaCommitDir;
    private float seaCommitUntil = 0f;
    private Vector3 landCommitDir;
    private float landCommitUntil = 0f;
    private float lastPushBackTime = -999f;
    private float illegalGroundSince = -1f;

    public float seaStateDebounce = 0.4f;
    private bool pendingSeaState = false;
    private float pendingSeaSince = 0f;

    [Header("Land Border Sliding")]
    public float landSlideGiveUpTime = 8f;
    private int landSlideSign = 1;
    private float landSlideTimer = 0f;
    private float landSlideBestDist = float.PositiveInfinity;
    private int landSlideStrikes = 0;
    public GameObject landModelVisual;
    public GameObject navalTransportVisual;
    public float waterSurfaceHeightOffset = -0.15f;
    public float seaBobbingSpeed = 2.5f;
    public float seaBobbingAmplitude = 0.08f;
    private float seaBobbingTimer = 0f;

    [Header("Advanced Tactics & Combat")]
    public float entrenchmentLevel = 0f;
    public int enemiesEngagingMe = 0;
    public TroopUnit currentEnemyTarget;

    [Header("Tactical States")]
    public bool isGuardingBorder = false;
    public bool hasSplit = false;

    [Header("Anti-Stacking & Formation Physics")]
    public float separationRadius = 1.8f;
    public float separationStrength = 2.2f;
    private float nextRepulsionCheck = 0f;

    [Header("AI Strategic Behavior & Garrisons")]
    public bool isAIArmy = true;
    public int aiAssignedEnemyId = -1;
    public Vector3 aiPostPosition;
    public bool aiHasPost = false;
    [HideInInspector] public float aiNextOrderTime = 0f;
    public float combatRadius = 1.5f;

    [HideInInspector] public int aiLastFailedTargetId = -1;
    [HideInInspector] public float aiTargetBlacklistUntil = 0f;
    [HideInInspector] public int aiConsecutiveFailures = 0;

    [Header("UI & Visuals")]
    public SpriteRenderer flagRenderer;
    public Renderer troopModelRenderer;
    public GameObject selectionHighlight;
    public LineRenderer movePathRenderer;
    public GameObject flagUI;
    public float currentOrganization = 60f;

    [Header("Real-Time Pathfinding Visualization")]
    public LineRenderer invasionPathRenderer;
    public Color landPathColor = new Color(1f, 0.85f, 0.2f, 0.85f);
    public Color seaPathColor = new Color(0.15f, 0.85f, 1f, 0.95f);
    public float pathLineWidth = 0.6f;
    private readonly Dictionary<int, bool> warCache = new Dictionary<int, bool>();
    private float nextWarCacheClear = 0f;
    [Header("Painting Settings")]
    [Range(0.001f, 0.1f)] public float paintRadius = 0.035f;
    public float paintInterval = 0.5f;
    private float paintTimer = 0f;
    public int brushSize = 5;
    [Header("Distance Rendering Culling")]
    public float maxRenderDistance = 120f;
    public bool cullByCameraDistance = true;
    [Header("Combat & Interception")]
    public float health = 100f;
    public float damagePerSecond = 25f;
    [HideInInspector] public float generalSkillBonus = 0f; // set by ArmyGroupManager (stars x bonusPerStar)
    public float detectionRadius = 15f;
    private static Collider[] hitBuffer = new Collider[64];
    public enum AutoInvasionType { None, Any, LandOnly, NavalOnly }

    [Header("Audio Selection")]
    public AudioSource audioSource;
    public AudioClip[] selectionSounds;

    [Header("Combat UI & Audio")]
    public AudioClip combatSound;
    private AudioSource combatAudioSource;
    private GameObject activeHealthTextObj;
    private TextMesh healthTextMesh;
    private TextMeshPro battleBubbleText;
    private GameObject battleBubbleObj;
    private Renderer battleBubbleRenderer;
    private int lastBattleBubbleState = -1;

    [Header("Visibility & Renderers")]
    public bool isVisibleOnScreen = false;
    public Renderer[] unitRenderers;

    [Header("Auto Invasion Maneuvers")]
    public AutoInvasionType autoInvasionType = AutoInvasionType.None;
    public bool isAutoInvading = false;
    public int invadeTargetCountryId = -1;

    private bool? _lastVisibilitySet = null;
    public bool isPlayerControlled = false;
    private float updateTimer = 0f;
    private float nextScanTime = 0f;
    private float nextAutoInvadeTime = 0f;
    private int registeredOwnerId = int.MinValue;
    private bool flagInitialized = false;

    [HideInInspector] public FogOfWarReveal fogOfWar;

    private void Awake()
    {
        if (!AllActiveTroops.Contains(this))
            AllActiveTroops.Add(this);

        SyncOwnerBucket();
        fogOfWar = GetComponent<FogOfWarReveal>();
    }

    private void OnDestroy()
    {
        AllActiveTroops.Remove(this);
        if (registeredOwnerId != int.MinValue && troopsByOwner.TryGetValue(registeredOwnerId, out var list))
        {
            list.Remove(this);
        }
    }

    private void SyncOwnerBucket()
    {
        if (registeredOwnerId == ownerCountryId) return;
        if (registeredOwnerId != int.MinValue && troopsByOwner.TryGetValue(registeredOwnerId, out var oldList))
        {
            oldList.Remove(this);
        }
        registeredOwnerId = ownerCountryId;
        if (!troopsByOwner.TryGetValue(ownerCountryId, out var newList))
        {
            newList = new List<TroopUnit>(8);
            troopsByOwner[ownerCountryId] = newList;
        }
        if (!newList.Contains(this)) newList.Add(this);
    }

    private static void EnsureSharedBubbleMaterials()
    {
        if (sharedBubbleGreen != null) return;
        Shader s = Shader.Find("Unlit/Color");
        sharedBubbleGreen = new Material(s) { color = Color.green };
        sharedBubbleYellow = new Material(s) { color = Color.yellow };
        sharedBubbleRed = new Material(s) { color = Color.red };
    }

    private void SetupBattleBubble()
    {
        if (battleBubbleObj != null) return;
        EnsureSharedBubbleMaterials();
        battleBubbleObj = GameObject.CreatePrimitive(PrimitiveType.Sphere);
        battleBubbleObj.name = "BattleBubble";
        battleBubbleObj.transform.SetParent(transform, false);
        battleBubbleObj.transform.localPosition = new Vector3(0f, 3.2f, 0f);
        battleBubbleObj.transform.localScale = new Vector3(0.6f, 0.6f, 0.6f);
        Destroy(battleBubbleObj.GetComponent<Collider>());

        battleBubbleRenderer = battleBubbleObj.GetComponentInChildren<Renderer>();
        if (battleBubbleRenderer != null) battleBubbleRenderer.sharedMaterial = sharedBubbleYellow;
        lastBattleBubbleState = -1;
        battleBubbleObj.SetActive(false);
    }

    private void UpdateBattleBubble(float ratio)
    {
        SetupBattleBubble();
        if (battleBubbleObj == null) return;

        int state = ratio > 1.2f ? 0 : (ratio >= 0.8f ? 1 : 2);
        if (battleBubbleRenderer != null && state != lastBattleBubbleState)
        {
            lastBattleBubbleState = state;
            battleBubbleRenderer.sharedMaterial = state == 0 ? sharedBubbleGreen : (state == 1 ? sharedBubbleYellow : sharedBubbleRed);
        }
        if (!battleBubbleObj.activeSelf) battleBubbleObj.SetActive(true);
    }

    void Start()
    {
        SyncOwnerBucket();

        if (provinceSelector == null)
            provinceSelector = FindObjectOfType<ProvinceSelector>();

        // Network proxy units spawned by MultiplayerSceneState stay active & visible without running local AI
        if (isRemoteProxy)
        {
            isPlayerControlled = false;
            myCachedFaction = FindFactionByCountryId(ownerCountryId);
            EnsureModelSwitcherSetup();
            SetupFlag();
            if (unitRenderers == null || unitRenderers.Length == 0)
                unitRenderers = GetComponentsInChildren<Renderer>(true);
            SetSelected(false);
            if (movePathRenderer != null) movePathRenderer.enabled = false;
            bool showProxy = MultiplayerSceneState.Instance == null || MultiplayerSceneState.Instance.ShouldShowRemoteTroop(ownerCountryId);
            SetVisibility(showProxy, true);
            if (!isAtSea) SnapToTerrain();
            return;
        }

        isPlayerControlled = (ownerCountryId == GameState.SelectedPlayerCountryId);
        myCachedFaction = FindFactionByCountryId(ownerCountryId);

        EnsureModelSwitcherSetup();

        if (isPlayerControlled)
        {
            combatAudioSource = gameObject.AddComponent<AudioSource>();
            if (combatAudioSource != null) combatAudioSource.spatialBlend = 1.0f;
            SetupHealthText();
            SetupInvasionPathVisualizer();
        }

        nextScanTime = Time.time + Random.Range(0f, 2.0f);
        nextAutoInvadeTime = Time.time + Random.Range(0.5f, 2.0f);

        if (!isPlayerControlled && ExclusiveTroopSystem.Instance != null)
        {
            SetSelected(false);
            if (movePathRenderer != null) movePathRenderer.enabled = false;
            RegisterWithAICountry();
            gameObject.SetActive(false);
            return;
        }

        if (TroopManager.Instance != null)
        {
            Collider col = AIManager.Instance != null ? AIManager.Instance.worldMapCollider : null;
            TroopManager.Instance.RegisterTroop(this, col);
        }

        SetupFlag();

        if (unitRenderers == null || unitRenderers.Length == 0)
            unitRenderers = GetComponentsInChildren<Renderer>(true);

        SetSelected(false);
        if (movePathRenderer != null) movePathRenderer.enabled = false;

        bool isInspected = provinceSelector != null &&
                           provinceSelector.CurrentInspectedCountryId == ownerCountryId;

        SetVisibility(isPlayerControlled || isInspected);
        SnapToTerrain();

        if (!isPlayerControlled)
        {
            RegisterWithAICountry();
        }
    }

    void Update()
    {
        SyncOwnerBucket();

        if (isRemoteProxy)
        {
            if (isAtSea)
            {
                seaBobbingTimer += Time.deltaTime * seaBobbingSpeed;
                float bobOffset = Mathf.Sin(seaBobbingTimer) * seaBobbingAmplitude;
                if (navalTransportVisual != null)
                    navalTransportVisual.transform.localPosition = new Vector3(0f, waterSurfaceHeightOffset + bobOffset, 0f);
            }
            else
            {
                SnapToTerrain();
            }
            return;
        }

        bool fullFidelity = isPlayerControlled || isVisibleOnScreen;

        if (fullFidelity && !isAtSea)
        {
            SnapToTerrain();
        }

        if (isAtSea && fullFidelity)
        {
            seaBobbingTimer += Time.deltaTime * seaBobbingSpeed;
            float bobOffset = Mathf.Sin(seaBobbingTimer) * seaBobbingAmplitude;
            if (navalTransportVisual != null)
            {
                navalTransportVisual.transform.localPosition = new Vector3(0f, waterSurfaceHeightOffset + bobOffset, 0f);
            }
        }

        if (fullFidelity)
        {
            ApplySoftSeparation();
        }

        // organisation regeneration + digging in (4x per second is plenty)
        balanceTickTimer += Time.deltaTime;
        if (balanceTickTimer >= 0.25f)
        {
            MilitaryBalance.TickOrganization(this, balanceTickTimer);
            balanceTickTimer = 0f;
        }

        // Timer-based enemy scan & auto-invade (survives SetActive(false) / SetActive(true) unlike coroutines)
        if (Time.time >= nextScanTime)
        {
            if (!fullFidelity)
            {
                nextScanTime = Time.time + 3.0f;
            }
            else
            {
                if (currentState != TroopState.Combat)
                    PerformFastEnemyScan();
                nextScanTime = Time.time + 0.75f;
            }
        }

        if (isAutoInvading && currentState == TroopState.Idle && Time.time >= nextAutoInvadeTime)
        {
            nextAutoInvadeTime = Time.time + 1.5f;
            ExecuteRealInvasion();
        }

        paintTimer += Time.deltaTime;
        if (paintTimer >= paintInterval)
        {
            paintTimer = 0f;
            HandleTerritoryPainting();
        }

        if (!isPlayerControlled)
        {
            updateTimer += Time.deltaTime;
            if (updateTimer < 0.12f)
            {
                if (currentState == TroopState.Moving) ProcessSmartMovement();
                return;
            }
            updateTimer = 0f;
        }

        if (activeHealthTextObj != null && activeHealthTextObj.activeSelf)
        {
            healthTextMesh.text = Mathf.Ceil(health).ToString() + " HP";
            if (cachedMainCamera == null) cachedMainCamera = Camera.main;
            if (cachedMainCamera != null) activeHealthTextObj.transform.rotation = cachedMainCamera.transform.rotation;
        }

        if (currentState == TroopState.Moving)
        {
            ProcessSmartMovement();
        }
        else if (currentState == TroopState.Combat)
        {
            ProcessCombat();
        }

        if (currentState == TroopState.Idle)
        {
            idleTimer += isPlayerControlled ? Time.deltaTime : 0.12f;
            if (idleTimer > 3.0f)
            {
                idleTimer = 0f;
                if (!isPlayerControlled && AIManager.Instance != null)
                {
                    AICountry ai = AIManager.Instance.GetAICountryById(ownerCountryId);
                    if (ai != null && ai.cachedEnemyIds != null && ai.cachedEnemyIds.Count > 0)
                    {
                        int target = ChoosePreferredInvasionTarget(ai);
                        if (target != -1)
                        {
                            aiRole = AIRole.Offensive;
                            aiAssignedEnemyId = target;
                            AIManager.Instance.PlanOffensiveStep(this);
                        }
                    }
                }
            }
        }
        else idleTimer = 0f;

        if (invasionPathRenderer != null && invasionPathRenderer.enabled)
            UpdatePathVisualization();
    }

    public void ProcessSmartMovement()
    {
        if (currentState != TroopState.Moving) return;

        if (provinceSelector != null)
        {
            int currentGround = provinceSelector.GetCountryIdAtWorldPoint(transform.position);
            bool touchingWater = (currentGround == -1);
            if (!touchingWater && isAtSea && seaDetour != null && StrategicNavigation.Instance != null &&
                StrategicNavigation.Instance.IsWaterCellLoose(transform.position))
                touchingWater = true;

            if (touchingWater != isAtSea)
            {
                if (pendingSeaState != touchingWater)
                {
                    pendingSeaState = touchingWater;
                    pendingSeaSince = Time.time;
                }
                else if (Time.time - pendingSeaSince >= seaStateDebounce)
                {
                    isAtSea = touchingWater;
                    UpdateModelSwitcher(isAtSea);
                }
            }
            else
            {
                pendingSeaState = isAtSea;
                pendingSeaSince = Time.time;
            }
            if (isAtSea) lastSeaTime = Time.time;

            if (!isAtSea && currentGround != -1 && currentGround != ownerCountryId)
            {
                bool isAlly = AllianceManager.Instance != null && AllianceManager.Instance.AreAllies(ownerCountryId, currentGround);
                bool isWar = AIManager.AreEffectivelyAtWar(ownerCountryId, currentGround); // faction wars count too, not just direct DeclareWar pairs

                bool justFromSea = (Time.time - lastSeaTime) < 3f;
                if (!isAlly && !isWar && !(justFromSea && PushBackToWater()))
                {
                    if (illegalGroundSince < 0f) illegalGroundSince = Time.time;

                    if (Time.time - illegalGroundSince >= landSlideGiveUpTime)
                    {
                        currentState = TroopState.Idle;

                        if (StrategicNavigation.Instance != null)
                        {
                            StrategicNavigation.Instance.ClearPlan(this);
                        }
                        aiLastFailedTargetId = invadeTargetCountryId;
                        aiTargetBlacklistUntil = Time.time + 10f;

                        if (AIManager.Instance != null && !isPlayerControlled)
                        {
                            AIManager.Instance.PlanOffensiveStep(this);
                        }
                        illegalGroundSince = -1f;
                        return;
                    }
                }
                else
                {
                    illegalGroundSince = -1f;
                }
            }
            else
            {
                illegalGroundSince = -1f;
            }
        }

        Vector3 toTarget = targetDestination - transform.position;
        toTarget.y = 0;

        float distance = toTarget.magnitude;
        float currentSpeed = isAtSea ? navalSpeed : moveSpeed;

        if (distance <= currentSpeed * Time.deltaTime || distance < 0.4f)
        {
            transform.position = new Vector3(targetDestination.x, transform.position.y, targetDestination.z);
            SnapToTerrain();
            currentState = (isGuardingBorder ? TroopState.Garrison : TroopState.Idle);
            if (movePathRenderer != null) movePathRenderer.enabled = false;
            NotifyAIArrival();
            return;
        }

        Vector3 steerTarget = GetSeaSteeringTarget(currentSpeed);
        Vector3 dir = steerTarget - transform.position;
        dir.y = 0;
        dir.Normalize();

        if (isAtSea)
        {
            Vector3 wanted = dir;
            dir = SlideAlongCoast(dir, currentSpeed * Time.deltaTime);
            if (dir == Vector3.zero)
            {
                if (seaDetour != null) dir = wanted;
                else { PushBackToWater(); return; }
            }
        }
        else
        {
            dir = SlideAlongForbiddenLand(dir, currentSpeed * Time.deltaTime, out bool slid);

            if (slid)
            {
                landSlideTimer += Time.deltaTime;
                if (landSlideTimer >= 1f)
                {
                    landSlideTimer = 0f;
                    if (landSlideBestDist - distance < 0.3f) landSlideStrikes++;
                    else landSlideStrikes = 0;
                    landSlideBestDist = Mathf.Min(landSlideBestDist, distance);
                }
            }
            else
            {
                landSlideTimer = 0f;
                landSlideStrikes = 0;
                landSlideBestDist = distance;
            }

            if (dir == Vector3.zero || landSlideStrikes >= landSlideGiveUpTime)
            {
                landSlideStrikes = 0;
                GiveUpBlockedMove();
                return;
            }
        }

        transform.position += dir * currentSpeed * Time.deltaTime;

        if (!isAtSea)
        {
            SnapToTerrain();
        }

        if (dir != Vector3.zero)
        {
            Quaternion targetRotation = Quaternion.LookRotation(dir);
            transform.rotation = Quaternion.Slerp(transform.rotation, targetRotation, rotationSpeed * Time.deltaTime);
        }

        if (movePathRenderer != null && movePathRenderer.enabled)
        {
            movePathRenderer.SetPosition(0, transform.position + Vector3.up * 0.3f);
        }
    }
    public void UpdateSimulationAndRender(bool shouldSimulate, bool shouldRender)
    {
        UpdateSimulationAndRender(shouldSimulate, shouldRender, null);
    }

    public void UpdateSimulationAndRender(bool shouldSimulate, bool shouldRender, Camera activeCam)
    {
        if (!gameObject.activeSelf && shouldSimulate)
            gameObject.SetActive(true);

        enabled = shouldSimulate;

        if (!shouldSimulate)
        {
            SetVisibility(false, false);
            if (gameObject.activeSelf)
                gameObject.SetActive(false);
            return;
        }

        bool finalRender = shouldRender;
        if (finalRender && cullByCameraDistance && !isPlayerControlled && !isRemoteProxy)
        {
            if (activeCam == null)
            {
                if (cachedMainCamera == null) cachedMainCamera = Camera.main;
                activeCam = cachedMainCamera;
            }
            if (activeCam != null)
            {
                float sqrMax = maxRenderDistance * maxRenderDistance;
                float sqrDist = (transform.position - activeCam.transform.position).sqrMagnitude;
                if (sqrDist > sqrMax)
                    finalRender = false;
            }
        }

        SetVisibility(finalRender, false);
    }

    private bool SeaOk(Vector3 p, int destCountry)
    {
        if (provinceSelector == null) return true;
        int id = provinceSelector.GetCountryIdAtWorldPoint(p);
        if (id == -1) return true;
        if (id == ownerCountryId) return true;
        if (id == destCountry) return true;
        if (isAutoInvading && id == invadeTargetCountryId) return true;
        if (seaDetour != null && StrategicNavigation.Instance != null &&
            StrategicNavigation.Instance.IsWaterCellLoose(p)) return true;
        return false;
    }

    private Vector3 SlideAlongCoast(Vector3 desiredDir, float stepLen)
    {
        if (desiredDir == Vector3.zero || provinceSelector == null) return desiredDir;

        int destCountry = provinceSelector.GetCountryIdAtWorldPoint(targetDestination);
        float look = Mathf.Max(stepLen * 4f, coastSlideLookAhead);

        if (Time.time < seaCommitUntil && seaCommitDir != Vector3.zero &&
            SeaClear(transform.position + seaCommitDir * look, seaCommitDir, 0f, destCountry))
            return seaCommitDir;

        Vector3 r = SlideTry(desiredDir, look, coastClearance, destCountry);
        if (r == Vector3.zero) r = SlideTry(desiredDir, look, 0f, destCountry);

        if (r != Vector3.zero && r != desiredDir)
        {
            seaCommitDir = r;
            seaCommitUntil = Time.time + 0.5f;
        }
        return r;
    }

    private bool SeaClear(Vector3 p, Vector3 heading, float clearance, int destCountry)
    {
        if (!SeaOk(p, destCountry)) return false;
        if (clearance <= 0f) return true;
        Vector3 side = Vector3.Cross(Vector3.up, heading).normalized * clearance;
        return SeaOk(p + side, destCountry) && SeaOk(p - side, destCountry);
    }

    private Vector3 SlideTry(Vector3 desiredDir, float look, float clearance, int destCountry)
    {
        Vector3 p = transform.position;

        if (SeaClear(p + desiredDir * look, desiredDir, clearance, destCountry) &&
            SeaClear(p + desiredDir * look * 0.5f, desiredDir, clearance, destCountry))
            return desiredDir;

        for (int i = 1; i <= 12; i++)
        {
            float ang = i * 15f;
            for (int k = 0; k < 2; k++)
            {
                int sign = (k == 0) ? slideSign : -slideSign;
                Vector3 d = Quaternion.AngleAxis(sign * ang, Vector3.up) * desiredDir;
                if (SeaClear(p + d * look, d, clearance, destCountry) &&
                    SeaClear(p + d * look * 0.5f, d, clearance, destCountry))
                {
                    slideSign = sign;
                    return d;
                }
            }
        }
        return Vector3.zero;
    }

    private void ApplySoftSeparation()
    {
        if (Time.time < nextRepulsionCheck) return;
        nextRepulsionCheck = Time.time + 0.15f;

        Vector3 repulsionForce = Vector3.zero;
        int nearbyFriends = 0;
        Vector3 myPos = transform.position;

        var sameOwnerTroops = GetTroopsForOwner(ownerCountryId);
        for (int i = 0; i < sameOwnerTroops.Count; i++)
        {
            TroopUnit other = sameOwnerTroops[i];
            if (other == null || other == this || other.isAtSea != isAtSea) continue;
            if (other.ownerCountryId != ownerCountryId) continue;

            Vector3 diff = myPos - other.transform.position;
            diff.y = 0;
            float sqrDist = diff.sqrMagnitude;

            if (sqrDist < (separationRadius * separationRadius) && sqrDist > 0.001f)
            {
                float dist = Mathf.Sqrt(sqrDist);
                repulsionForce += (diff / dist) * (separationRadius - dist);
                nearbyFriends++;
            }
        }

        if (nearbyFriends > 0)
        {
            Vector3 push = repulsionForce * (separationStrength * 0.15f);
            transform.position += push;
            SnapToTerrain();
        }
    }

    private Vector3 GetSeaSteeringTarget(float currentSpeed)
    {
        StrategicNavigation nav = StrategicNavigation.Instance;
        if (!isAtSea || nav == null || !nav.IsReady)
        {
            seaDetour = null;
            return targetDestination;
        }

        if (seaDetour != null && (seaDetourFor - targetDestination).sqrMagnitude > 0.01f)
            seaDetour = null;

        if (seaDetour == null)
        {
            if (Time.time < nextDetourCheck) return targetDestination;
            nextDetourCheck = Time.time + 0.5f;

            if (nav.IsSeaLineClear(transform.position, targetDestination)) return targetDestination;

            List<Vector3> path = nav.FindSeaPath(transform.position, targetDestination);
            if (path == null || path.Count == 0) return targetDestination;

            seaDetour = path;
            seaDetourIdx = 0;
            seaDetourFor = targetDestination;
        }

        float arrive = Mathf.Max(detourArriveRadius, currentSpeed * Time.deltaTime * 2f);
        while (seaDetourIdx < seaDetour.Count)
        {
            Vector3 d = seaDetour[seaDetourIdx] - transform.position;
            d.y = 0;
            if (d.magnitude > arrive) break;
            seaDetourIdx++;
        }

        if (seaDetourIdx >= seaDetour.Count)
        {
            seaDetour = null;
            return targetDestination;
        }
        return seaDetour[seaDetourIdx];
    }

    private bool LandOk(Vector3 p, bool allowWater)
    {
        if (provinceSelector == null) return true;
        int id = provinceSelector.GetCountryIdAtWorldPoint(p);
        if (id == -1) return allowWater;
        if (id == ownerCountryId) return true;
        if (AllianceManager.Instance != null && AllianceManager.Instance.AreAllies(ownerCountryId, id)) return true;
        if (AIManager.AreEffectivelyAtWar(ownerCountryId, id)) return true;
        return false;
    }

    private bool IsDirectionClear(Vector3 from, Vector3 dir, float look, bool allowWater)
    {
        const int samples = 5;
        for (int i = 1; i <= samples; i++)
        {
            float t = look * i / samples;
            if (!LandOk(from + dir * t, allowWater)) return false;
        }
        return true;
    }

    private Vector3 SlideAlongForbiddenLand(Vector3 desiredDir, float stepLen, out bool slid)
    {
        slid = false;
        if (desiredDir == Vector3.zero || provinceSelector == null) return desiredDir;

        float look = Mathf.Max(stepLen * 4f, coastSlideLookAhead);
        Vector3 p = transform.position;

        if (IsDirectionClear(p, desiredDir, look, true))
            return desiredDir;

        slid = true;

        if (Time.time < landCommitUntil && landCommitDir != Vector3.zero &&
            IsDirectionClear(p, landCommitDir, look, false))
            return landCommitDir;

        for (int pass = 0; pass < 2; pass++)
        {
            bool allowWater = (pass == 1);
            for (int i = 1; i <= 11; i++)
            {
                float ang = i * 15f;
                for (int k = 0; k < 2; k++)
                {
                    int sign = (k == 0) ? landSlideSign : -landSlideSign;
                    Vector3 d = Quaternion.AngleAxis(sign * ang, Vector3.up) * desiredDir;
                    if (IsDirectionClear(p, d, look, allowWater))
                    {
                        landSlideSign = sign;
                        landCommitDir = d;
                        landCommitUntil = Time.time + 0.5f;
                        return d;
                    }
                }
            }
        }
        return Vector3.zero;
    }

    private void GiveUpBlockedMove()
    {
        currentState = TroopState.Idle;
        if (StrategicNavigation.Instance != null) StrategicNavigation.Instance.ClearPlan(this);
        aiLastFailedTargetId = invadeTargetCountryId;
        aiTargetBlacklistUntil = Time.time + 10f;

        if (AIManager.Instance != null && !isPlayerControlled)
            AIManager.Instance.PlanOffensiveStep(this);
    }

    private bool PushBackToWater()
    {
        if (StrategicNavigation.Instance == null) return false;
        if (Time.time - lastPushBackTime < 1f) return true;
        if (!StrategicNavigation.Instance.TryGetNearestWaterPoint(transform.position, out Vector3 w)) return false;
        lastPushBackTime = Time.time;
        Vector2 jitter = Random.insideUnitCircle * 0.8f;
        transform.position = new Vector3(w.x + jitter.x, transform.position.y, w.z + jitter.y);
        return true;
    }

    public void UpdateModelSwitcher(bool atSea)
    {
        EnsureModelSwitcherSetup();

        if (atSea)
        {
            if (landModelVisual != null) landModelVisual.SetActive(false);
            if (navalTransportVisual != null) navalTransportVisual.SetActive(true);
        }
        else
        {
            if (landModelVisual != null) landModelVisual.SetActive(true);
            if (navalTransportVisual != null) navalTransportVisual.SetActive(false);
        }
    }

    private static void EnsureSharedBoatMaterials()
    {
        if (sharedHullMat != null) return;
        Shader s = Shader.Find("Standard");
        if (s == null) s = Shader.Find("Diffuse");
        sharedHullMat = new Material(s) { color = new Color(0.45f, 0.52f, 0.58f, 1f) };
        sharedCabinMat = new Material(s) { color = new Color(0.25f, 0.3f, 0.35f, 1f) };
    }

    private void EnsureModelSwitcherSetup()
    {
        if (landModelVisual == null)
        {
            if (troopModelRenderer != null) landModelVisual = troopModelRenderer.gameObject;
            else
            {
                Transform t = transform.Find("Model") ?? transform.Find("Visual");
                if (t != null) landModelVisual = t.gameObject;
            }
        }

        if (navalTransportVisual == null)
        {
            Transform existingBoat = transform.Find("NavalTransport");
            if (existingBoat != null)
            {
                navalTransportVisual = existingBoat.gameObject;
            }
            else if (isAtSea)
            {
                EnsureSharedBoatMaterials();
                GameObject boat = new GameObject("NavalTransport");
                boat.transform.SetParent(transform, false);
                boat.transform.localPosition = new Vector3(0f, waterSurfaceHeightOffset, 0f);

                GameObject hull = GameObject.CreatePrimitive(PrimitiveType.Cube);
                hull.name = "BoatHull";
                hull.transform.SetParent(boat.transform, false);
                hull.transform.localScale = new Vector3(1.2f, 0.4f, 2.4f);
                hull.transform.localPosition = new Vector3(0f, 0.2f, 0f);

                GameObject cabin = GameObject.CreatePrimitive(PrimitiveType.Cube);
                cabin.name = "BoatCabin";
                cabin.transform.SetParent(boat.transform, false);
                cabin.transform.localScale = new Vector3(0.8f, 0.5f, 0.9f);
                cabin.transform.localPosition = new Vector3(0f, 0.55f, -0.3f);

                Destroy(hull.GetComponent<Collider>());
                Destroy(cabin.GetComponent<Collider>());

                Renderer hullR = hull.GetComponent<Renderer>();
                Renderer cabinR = cabin.GetComponent<Renderer>();
                if (hullR != null) hullR.sharedMaterial = sharedHullMat;
                if (cabinR != null) cabinR.sharedMaterial = sharedCabinMat;

                navalTransportVisual = boat;
                renderersCached = false; // Re-cache renderers to include boat visuals
            }
        }

        if (navalTransportVisual != null) navalTransportVisual.SetActive(isAtSea);
        if (landModelVisual != null) landModelVisual.SetActive(!isAtSea);
    }

    [Header("Difficulty (1 = completely fair - the player gets NO hidden combat bonus any more)")]
    public float playerDamageDealtScale = 1f;
    public float playerDamageTakenScale = 1f;

    [Header("Combat Movement")]
    public float attackRange = 6f;
    public float disengageRange = 40f;
    private float lastCombatTime = 0f;
    private Vector3 resumeMoveTarget;
    private bool hasResumeMove = false;

    private void ProcessCombat()
    {
        if (currentEnemyTarget == null || currentEnemyTarget.health <= 0f) { EndCombat(); return; }

        float dt = Mathf.Clamp(Time.time - lastCombatTime, 0f, 0.5f);
        lastCombatTime = Time.time;

        Vector3 delta = currentEnemyTarget.transform.position - transform.position;
        delta.y = 0f;
        float dist = delta.magnitude;

        if (dist > disengageRange || !IsAtWarWith(currentEnemyTarget.ownerCountryId)) { EndCombat(); return; }

        if (dist > 0.01f)
            transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(delta / dist), rotationSpeed * dt);

        if (dist > attackRange)
        {
            if (!isAtSea && !currentEnemyTarget.isAtSea)
            {
                Vector3 next = transform.position + (delta / dist) * moveSpeed * dt;
                if (LandOk(next, false)) { transform.position = next; SnapToTerrain(); }
            }
            return;
        }

        bool fairMultiplayerPvP = MultiplayerCountryAssigner.IsMultiplayerSession &&
                                  MultiplayerCountryAssigner.HumanControlledCountryIds.Contains(ownerCountryId) &&
                                  MultiplayerCountryAssigner.HumanControlledCountryIds.Contains(currentEnemyTarget.ownerCountryId);

        // All combat maths lives in MilitaryBalance.cs (rating, template, doctrine, research, general,
        // entrenchment, flanking, organisation, supply) and is identical for the player and the AI.
        float dmg = MilitaryBalance.DamagePerSecond(this, currentEnemyTarget);
        if (!fairMultiplayerPvP && ownerCountryId == GameState.SelectedPlayerCountryId)
            dmg *= playerDamageDealtScale;

        if (currentEnemyTarget.isRemoteProxy && MultiplayerSceneState.Instance != null)
        {
            // NetworkObject troops forward the damage to their owner; the old snapshot path is only a fallback.
            if (!NetworkTroop.SendDamage(currentEnemyTarget, dmg * dt))
                MultiplayerSceneState.Instance.SendTroopDamage(currentEnemyTarget, dmg * dt);
        }
        else
        {
            currentEnemyTarget.TakeDamage(dmg * dt, this);
        }

        MilitaryBalance.OnCombatTick(this, currentEnemyTarget, dmg, dt);

        float combatRatio = health / Mathf.Max(1f, currentEnemyTarget.health);
        UpdateBattleBubble(combatRatio);
    }

    private void EndCombat()
    {
        if (currentEnemyTarget != null)
            currentEnemyTarget.enemiesEngagingMe = Mathf.Max(0, currentEnemyTarget.enemiesEngagingMe - 1);
        currentEnemyTarget = null;
        enemiesEngagingMe = 0;
        currentState = isGuardingBorder ? TroopState.Garrison : TroopState.Idle;
        if (battleBubbleObj != null) battleBubbleObj.SetActive(false);

        if (isAutoInvading) ExecuteRealInvasion();
        else if (hasResumeMove)
        {
            hasResumeMove = false;
            Collider c = provinceSelector != null ? provinceSelector.GetComponent<Collider>() : null;
            OrderMove(resumeMoveTarget, c, false);
        }
    }

    private void HandleTerritoryPainting()
    {
        if (isAtSea || provinceSelector == null || provinceSelector.provinceMap == null) return;

        provinceSelector.WorldToPixel(transform.position, out int px, out int py);
        int currentPixelOwner = provinceSelector.GetCountryIdAtPixel(px, py);

        if (currentPixelOwner != -1 && currentPixelOwner != ownerCountryId)
        {
            if (IsAtWarWith(currentPixelOwner))
            {
                provinceSelector.PaintInvasionTerritory(px, py, ownerCountryId, brushSize);
            }
        }
    }

    private int ChoosePreferredInvasionTarget(AICountry ai)
    {
        if (ai.cachedEnemyIds == null || ai.cachedEnemyIds.Count == 0) return -1;
        if (ai.cachedEnemyIds.Count == 1) return ai.cachedEnemyIds[0];

        bool blacklistActive = Time.time < aiTargetBlacklistUntil;
        if (aiAssignedEnemyId >= 0 && ai.cachedEnemyIds.Contains(aiAssignedEnemyId) &&
            !(blacklistActive && aiAssignedEnemyId == aiLastFailedTargetId))
        {
            return aiAssignedEnemyId;
        }

        foreach (int candidate in ai.cachedEnemyIds)
        {
            if (blacklistActive && candidate == aiLastFailedTargetId) continue;
            return candidate;
        }

        aiTargetBlacklistUntil = 0f;
        return ai.cachedEnemyIds[0];
    }

    private void RegisterWithAICountry()
    {
        if (AIManager.Instance == null) return;
        AICountry ai = AIManager.Instance.GetAICountryById(ownerCountryId);
        if (ai == null) return;
        if (ai.ownedTroops == null) ai.ownedTroops = new List<TroopUnit>();
        if (!ai.ownedTroops.Contains(this)) ai.ownedTroops.Add(this);
    }

    public void AIOrderMove(Vector3 destination)
    {
        Collider col = (AIManager.Instance != null) ? AIManager.Instance.worldMapCollider : null;
        if (col == null && provinceSelector != null) col = provinceSelector.GetComponent<Collider>();
        OrderMove(destination, col, false);
    }

    private void NotifyAIArrival()
    {
        if (isAutoInvading)
        {
            ExecuteRealInvasion();
            return;
        }

        if (isPlayerControlled) return;
        if (aiRole == AIRole.None || AIManager.Instance == null) return;
        AIManager.Instance.OnTroopArrived(this);
    }

    public void SetSelected(bool isSelected)
    {
        if (selectionHighlight != null) selectionHighlight.SetActive(isSelected);
        if (flagRenderer != null)
        {
            flagRenderer.color = isSelected ? new Color(0.4f, 1f, 0.5f, 1f) : Color.white;
        }

        if (invasionPathRenderer != null)
        {
            invasionPathRenderer.enabled = isSelected && isAutoInvading;
        }
    }

    public void StartAutoNavalInvade(int targetCountryId)
    {
        if (currentState == TroopState.Garrison && isGuardingBorder) isGuardingBorder = false;
        autoInvasionType = AutoInvasionType.NavalOnly;
        invadeTargetCountryId = targetCountryId;
        isAutoInvading = true;
        currentState = TroopState.Idle;
        if (StrategicNavigation.Instance != null) StrategicNavigation.Instance.ClearPlan(this);
        ExecuteRealInvasion();
    }

    public void StartAutoLandInvade(int targetCountryId)
    {
        if (currentState == TroopState.Garrison && isGuardingBorder) isGuardingBorder = false;
        autoInvasionType = AutoInvasionType.LandOnly;
        invadeTargetCountryId = targetCountryId;
        isAutoInvading = true;
        currentState = TroopState.Idle;
        if (StrategicNavigation.Instance != null) StrategicNavigation.Instance.ClearPlan(this);
        ExecuteRealInvasion();
    }

    public void StartAutoInvade(int targetCountryId)
    {
        if (currentState == TroopState.Garrison && isGuardingBorder) isGuardingBorder = false;
        autoInvasionType = AutoInvasionType.Any;
        invadeTargetCountryId = targetCountryId;
        isAutoInvading = true;
        currentState = TroopState.Idle;
        if (StrategicNavigation.Instance != null) StrategicNavigation.Instance.ClearPlan(this);
        ExecuteRealInvasion();
    }

    private void ExecuteRealInvasion()
    {
        if (!IsAtWarWith(invadeTargetCountryId))
        {
            isAutoInvading = false;
            currentState = TroopState.Idle;
            if (invasionPathRenderer != null) invasionPathRenderer.enabled = false;
            return;
        }

        Collider mapCol = provinceSelector != null ? provinceSelector.GetComponent<Collider>() : null;

        if (StrategicNavigation.Instance != null &&
            StrategicNavigation.Instance.TryGetInvasionWaypoint(this, invadeTargetCountryId, autoInvasionType, out Vector3 waypoint))
        {
            aiConsecutiveFailures = 0;
            OrderMove(waypoint, mapCol, isPlayerControlled);
            RefreshInvasionPathVisualization();
            return;
        }

        if (TryFallbackInvasionPoint(out Vector3 fallback))
        {
            aiConsecutiveFailures = 0;
            OrderMove(fallback, mapCol, isPlayerControlled);
            RefreshInvasionPathVisualization();
            return;
        }

        currentState = TroopState.Idle;
        if (invasionPathRenderer != null) invasionPathRenderer.enabled = false;
    }

    private static CityVictoryPoint[] _cityCache;
    private static float _cityCacheTime = -999f;
    private float nextClearedReport = 0f;

    private bool TryFallbackInvasionPoint(out Vector3 point)
    {
        point = default;
        if (provinceSelector == null || invadeTargetCountryId < 0 || isAtSea) return false;

        int here = provinceSelector.GetCountryIdAtWorldPoint(transform.position);
        if (here != invadeTargetCountryId && here != ownerCountryId) return false;

        if (_cityCache == null || Time.time - _cityCacheTime > 5f)
        {
            _cityCache = FindObjectsOfType<CityVictoryPoint>();
            _cityCacheTime = Time.time;
        }
        float best = float.MaxValue;
        bool found = false;
        foreach (CityVictoryPoint city in _cityCache)
        {
            if (city == null || city.ownerCountryId != invadeTargetCountryId) continue;
            float sqr = (city.transform.position - transform.position).sqrMagnitude;
            if (sqr < 9f || sqr >= best) continue;
            best = sqr;
            point = city.transform.position;
            found = true;
        }
        if (found) { point.y = transform.position.y; return true; }

        Collider col = provinceSelector.GetComponent<Collider>();
        if (col != null)
        {
            Bounds b = col.bounds;
            int hits = 0;
            for (int i = 0; i < 250 && hits < 8; i++)
            {
                Vector3 p = new Vector3(Random.Range(b.min.x, b.max.x), transform.position.y, Random.Range(b.min.z, b.max.z));
                if (provinceSelector.GetCountryIdAtWorldPoint(p) != invadeTargetCountryId) continue;
                hits++;
                float sqr = (p - transform.position).sqrMagnitude;
                if (sqr < 9f || sqr >= best) continue;
                best = sqr;
                point = p;
                found = true;
            }
        }
        if (found) return true;

        if (CapitulationManager.Instance != null && Time.time >= nextClearedReport)
        {
            nextClearedReport = Time.time + 3f;
            CapitulationManager.Instance.ReportEnemyTerritoryCleared(invadeTargetCountryId, ownerCountryId);
        }
        return false;
    }

    private void SetupInvasionPathVisualizer()
    {
        if (invasionPathRenderer == null)
        {
            if (sharedInvasionPathMat == null)
                sharedInvasionPathMat = new Material(Shader.Find("Sprites/Default"));

            GameObject pathObj = new GameObject("InvasionPathLine");
            pathObj.transform.SetParent(transform, false);
            invasionPathRenderer = pathObj.AddComponent<LineRenderer>();
            invasionPathRenderer.sharedMaterial = sharedInvasionPathMat;
            invasionPathRenderer.startWidth = pathLineWidth;
            invasionPathRenderer.endWidth = pathLineWidth * 0.7f;
            invasionPathRenderer.startColor = seaPathColor;
            invasionPathRenderer.endColor = landPathColor;
            invasionPathRenderer.enabled = false;
            renderersCached = false;
        }
    }

    private void RefreshInvasionPathVisualization()
    {
        if (!isPlayerControlled && invasionPathRenderer == null) return;
        if (invasionPathRenderer == null) SetupInvasionPathVisualizer();
        if (invasionPathRenderer == null || StrategicNavigation.Instance == null) return;

        List<Vector3> planWaypoints = StrategicNavigation.Instance.GetInvasionWaypoints(this);
        if (planWaypoints != null && planWaypoints.Count > 0)
        {
            invasionPathRenderer.enabled = true;
            invasionPathRenderer.positionCount = planWaypoints.Count + 1;
            invasionPathRenderer.SetPosition(0, transform.position + Vector3.up * 0.4f);

            for (int i = 0; i < planWaypoints.Count; i++)
            {
                invasionPathRenderer.SetPosition(i + 1, planWaypoints[i] + Vector3.up * 0.4f);
            }
        }
    }

    private void UpdatePathVisualization()
    {
        if (invasionPathRenderer != null && invasionPathRenderer.enabled && invasionPathRenderer.positionCount > 0)
        {
            invasionPathRenderer.SetPosition(0, transform.position + Vector3.up * 0.4f);
        }
    }

    public void SetVisibility(bool isVisible, bool force = false)
    {
        if (isRemoteProxy && !force && !isVisible &&
            MultiplayerSceneState.Instance != null &&
            MultiplayerSceneState.Instance.ShouldShowRemoteTroop(ownerCountryId))
        {
            isVisible = true;
        }

        if (!force && _lastVisibilitySet.HasValue && _lastVisibilitySet.Value == isVisible) return;
        _lastVisibilitySet = isVisible;
        isVisibleOnScreen = isVisible;

        if (isVisible && !flagInitialized)
        {
            SetupFlag();
        }

        if (!renderersCached)
        {
            unitRenderers = GetComponentsInChildren<Renderer>(true);
            renderersCached = true;
        }

        for (int i = 0; i < unitRenderers.Length; i++)
        {
            if (unitRenderers[i] != null)
                unitRenderers[i].enabled = isVisible;
        }

        if (flagRenderer != null) flagRenderer.enabled = isVisible;
        if (flagUI != null && flagUI.activeSelf != isVisible) flagUI.SetActive(isVisible);
        if (activeHealthTextObj != null && !isVisible && activeHealthTextObj.activeSelf)
            activeHealthTextObj.SetActive(false);
    }

    public void ActivateAsPlayerControlled()
    {
        bool wasNeverFullyInitialized = (unitRenderers == null || unitRenderers.Length == 0);

        isRemoteProxy = false;
        isPlayerControlled = true;
        SyncOwnerBucket();
        if (!gameObject.activeSelf) gameObject.SetActive(true);

        if (combatAudioSource == null)
        {
            combatAudioSource = gameObject.AddComponent<AudioSource>();
            combatAudioSource.spatialBlend = 1.0f;
        }

        if (activeHealthTextObj == null) SetupHealthText();
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();

        EnsureModelSwitcherSetup();
        SetupInvasionPathVisualizer();

        if (unitRenderers == null || unitRenderers.Length == 0)
        {
            unitRenderers = GetComponentsInChildren<Renderer>(true);
            renderersCached = true;
        }

        SetupFlag();
        SetSelected(false);
        SetVisibility(true, true);

        if (wasNeverFullyInitialized)
        {
            nextScanTime = Time.time + Random.Range(0f, 0.75f);
            nextAutoInvadeTime = Time.time + Random.Range(0.5f, 1.5f);
            RegisterWithAICountry();
        }
    }

    public void OrderMove(Vector3 destination, Collider clickedMapCollider, bool showLine = true)
    {
        targetDestination = destination;
        currentState = TroopState.Moving;

        if (movePathRenderer != null)
        {
            if (showLine && isPlayerControlled)
            {
                movePathRenderer.enabled = true;
                movePathRenderer.positionCount = 2;
                movePathRenderer.SetPosition(0, transform.position + Vector3.up * 0.3f);
                movePathRenderer.SetPosition(1, destination + Vector3.up * 0.3f);
            }
            else movePathRenderer.enabled = false;
        }

        TroopManager.ManagedTroop managed = TroopManager.Instance?.GetManagedTroop(this);
        if (managed != null)
        {
            managed.destination = destination;
            managed.mapCollider = clickedMapCollider;
            managed.isCombat = false;
            managed.isMoving = true;
        }
    }

    private void SetupFlag()
    {
        flagInitialized = true;
        if (flagRenderer == null)
        {
            GameObject flagObj = new GameObject("Flag");
            flagObj.transform.SetParent(transform, false);
            flagObj.transform.localPosition = new Vector3(0f, 2f, 0f);
            flagRenderer = flagObj.AddComponent<SpriteRenderer>();
            renderersCached = false;
        }

        string countryName = "Unknown Country";
        if (AIManager.Instance != null)
        {
            AICountry ai = AIManager.Instance.GetAICountryById(ownerCountryId);
            if (ai != null) countryName = ai.profileName;
        }
        if (ownerCountryId == GameState.SelectedPlayerCountryId)
        {
            countryName = GameState.SelectedPlayerCountryName;
        }
        if (countryName == "Unknown Country")
        {
            if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
            if (provinceSelector != null)
            {
                CountryData cd = provinceSelector.GetCountryDataById(ownerCountryId);
                if (cd != null && !string.IsNullOrEmpty(cd.name)) countryName = cd.name;
            }
            else if (NuclearMultiplayerManager.Instance != null)
            {
                countryName = NuclearMultiplayerManager.Instance.GetCountryName(ownerCountryId);
            }
        }

        string ideology = "neutral";
        string lowerName = countryName.ToLower();
        if (lowerName.Contains("communist")) ideology = "communist";
        else if (lowerName.Contains("monarch")) ideology = "monarchist";
        else if (lowerName.Contains("democrat")) ideology = "democratic";

        string cacheKey = ownerCountryId + "|" + countryName + "|" + ideology;
        if (namedFlagCache.TryGetValue(cacheKey, out Sprite cachedSprite) && cachedSprite != null)
        {
            flagRenderer.sprite = cachedSprite;
            flagRenderer.color = Color.white;
            return;
        }

        bool isMajor = IsMajorCountry(countryName, ownerCountryId);

        string fileName = string.Join("_", countryName.Split(Path.GetInvalidFileNameChars()));
        Texture2D flagTex = Resources.Load<Texture2D>("Flags/" + fileName);

        if (flagTex != null)
        {
            Sprite sp = Sprite.Create(flagTex, new Rect(0, 0, flagTex.width, flagTex.height), new Vector2(0.5f, 0.5f), 100f);
            namedFlagCache[cacheKey] = sp;
            flagCache[ownerCountryId] = sp;
            flagRenderer.sprite = sp;
            flagRenderer.color = Color.white;
            return;
        }

        if (isMajor && FlagDownloadManager.Instance != null)
        {
            FlagDownloadManager.Instance.GetFlag(countryName, ideology, sp =>
            {
                if (sp != null)
                {
                    namedFlagCache[cacheKey] = sp;
                    flagCache[ownerCountryId] = sp;
                    if (flagRenderer != null)
                    {
                        flagRenderer.sprite = sp;
                        flagRenderer.color = Color.white;
                    }
                }
                else
                {
                    ApplyProceduralSquareFlag(countryName, cacheKey);
                }
            });
        }
        else
        {
            ApplyProceduralSquareFlag(countryName, cacheKey);
        }
    }

    private bool IsMajorCountry(string countryName, int countryId)
    {
        string lower = countryName.ToLower();
        string[] majorTags = {
            "germany", "united states", "usa", "soviet union", "ussr", "russia", "united kingdom", "england", "france",
            "japan", "italy", "china", "poland", "turkey", "canada", "australia", "india", "brazil", "spain",
            "sweden", "switzerland", "romania", "hungary", "yugoslavia", "greece", "czechoslovakia", "argentina",
            "mexico", "south africa", "norway", "netherlands", "belgium", "finland"
        };
        foreach (var tag in majorTags)
        {
            if (lower.Contains(tag)) return true;
        }
        if (countryId == 0 || countryId == 5 || countryId == 4 || countryId == 11 || countryId == 35 || countryId == 61 || countryId == 77)
            return true;

        return false;
    }

    private void ApplyProceduralSquareFlag(string countryName, string cacheKey = null)
    {
        if (flagRenderer == null) return;
        if (cacheKey != null && namedFlagCache.TryGetValue(cacheKey, out Sprite cached) && cached != null)
        {
            flagRenderer.sprite = cached;
            flagRenderer.color = Color.white;
            return;
        }

        int size = 32;
        Texture2D squareTex = new Texture2D(size, size, TextureFormat.RGBA32, false);
        Color baseCol = GetColorForCountry(countryName);
        Color[] pixels = new Color[size * size];

        for (int i = 0; i < pixels.Length; i++)
        {
            int x = i % size;
            int y = i / size;
            if (x < 2 || x >= size - 2 || y < 2 || y >= size - 2)
                pixels[i] = Color.white;
            else
                pixels[i] = baseCol;
        }

        squareTex.SetPixels(pixels);
        squareTex.Apply();
        Sprite sp = Sprite.Create(squareTex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f);
        if (cacheKey != null) namedFlagCache[cacheKey] = sp;
        flagCache[ownerCountryId] = sp;
        flagRenderer.sprite = sp;
        flagRenderer.color = Color.white;
    }

    private Color GetColorForCountry(string name)
    {
        int hash = name.GetHashCode();
        float r = Mathf.Max(0.3f, ((hash & 0xFF0000) >> 16) / 255f);
        float g = Mathf.Max(0.3f, ((hash & 0x00FF00) >> 8) / 255f);
        float b = Mathf.Max(0.3f, (hash & 0x0000FF) / 255f);
        return new Color(r, g, b, 1f);
    }

    public void RefreshFactionVisuals()
    {
        SyncOwnerBucket();
        myCachedFaction = FindFactionByCountryId(ownerCountryId);
        warCache.Clear();
        SetupFlag();
    }

    private void PerformFastEnemyScan()
    {
        int count = Physics.OverlapSphereNonAlloc(transform.position, detectionRadius, hitBuffer);
        TroopUnit best = null;
        float bestSqr = float.MaxValue;
        for (int i = 0; i < count; i++)
        {
            if (hitBuffer[i] == null) continue;
            TroopUnit enemy = hitBuffer[i].GetComponentInParent<TroopUnit>();
            if (enemy == null || enemy == this || enemy.health <= 0f) continue;
            if (enemy.ownerCountryId == ownerCountryId) continue;
            if (!IsAtWarWith(enemy.ownerCountryId)) continue;
            float sqr = (enemy.transform.position - transform.position).sqrMagnitude;
            if (sqr < bestSqr) { bestSqr = sqr; best = enemy; }
        }
        if (best != null) InterceptEnemy(best);
    }

    private bool IsAtWarWith(int targetCountryId)
    {
        if (DiplomacyManager.Instance == null) return true;
        if (Time.time >= nextWarCacheClear)
        {
            warCache.Clear();
            nextWarCacheClear = Time.time + 0.5f;
        }
        if (warCache.TryGetValue(targetCountryId, out bool cached)) return cached;
        bool atWar = AIManager.AreEffectivelyAtWar(ownerCountryId, targetCountryId);
        warCache[targetCountryId] = atWar;
        return atWar;
    }

    public void InterceptEnemy(TroopUnit enemy)
    {
        if (currentState == TroopState.Moving && !isAutoInvading) { resumeMoveTarget = targetDestination; hasResumeMove = true; }
        lastCombatTime = Time.time;
        currentState = TroopState.Combat;
        currentEnemyTarget = enemy;
        enemy.enemiesEngagingMe++;

        if (isPlayerControlled && combatSound != null && combatAudioSource != null && !combatAudioSource.isPlaying)
        {
            combatAudioSource.PlayOneShot(combatSound);
        }

        if (activeHealthTextObj != null) activeHealthTextObj.SetActive(true);
        if (movePathRenderer != null) movePathRenderer.enabled = false;
    }

    public void TakeDamage(float amount) { TakeDamage(amount, null); }

    public void TakeDamage(float amount, TroopUnit attacker)
    {
        bool fairMultiplayerPvP = MultiplayerCountryAssigner.IsMultiplayerSession &&
                                  attacker != null &&
                                  MultiplayerCountryAssigner.HumanControlledCountryIds.Contains(ownerCountryId) &&
                                  MultiplayerCountryAssigner.HumanControlledCountryIds.Contains(attacker.ownerCountryId);

        if (!fairMultiplayerPvP && attacker != null &&
            ownerCountryId == GameState.SelectedPlayerCountryId && attacker.ownerCountryId != ownerCountryId)
        {
            amount *= playerDamageTakenScale;
        }
        health -= amount;
        if (health <= 0) NetworkTroop.Kill(this);   // despawns on every machine for networked troops, plain Destroy otherwise
    }

    public FactionType FindFactionByCountryId(int countryId)
    {
        if (AIManager.Instance == null) return FactionType.Player;
        foreach (var ai in AIManager.Instance.aiCountries)
        {
            if (ai.countryId == countryId) return ai.faction;
        }
        return FactionType.Player;
    }

    private void SetupHealthText()
    {
        activeHealthTextObj = new GameObject("HealthText");
        activeHealthTextObj.transform.SetParent(transform);
        activeHealthTextObj.transform.localPosition = new Vector3(0, 2.5f, 0);

        healthTextMesh = activeHealthTextObj.AddComponent<TextMesh>();
        healthTextMesh.characterSize = 0.15f;
        healthTextMesh.fontSize = 48;
        healthTextMesh.anchor = TextAnchor.MiddleCenter;
        healthTextMesh.color = Color.green;
        activeHealthTextObj.SetActive(false);
    }

    public void SplitDivision()
    {
        if (hasSplit) return;
        hasSplit = true;
        health /= 3f;

        for (int i = 1; i <= 2; i++)
        {
            Vector3 offset = new Vector3(i * 1.5f, 0, i * 1.5f);
            GameObject newTroopObj = Instantiate(gameObject, transform.position + offset, Quaternion.identity);
            TroopUnit newTroop = newTroopObj.GetComponent<TroopUnit>();

            if (newTroop != null)
            {
                newTroop.health = this.health;
                newTroop.hasSplit = true;
                newTroop.ownerCountryId = this.ownerCountryId;
                newTroop.isGuardingBorder = this.isGuardingBorder;
                newTroop.myCachedFaction = this.myCachedFaction;
                newTroop.divisionType = this.divisionType;

                if (AIManager.Instance != null && ownerCountryId != GameState.SelectedPlayerCountryId)
                {
                    AICountry ai = AIManager.Instance.GetAICountryById(ownerCountryId);
                    if (ai != null) ai.ownedTroops.Add(newTroop);
                }
            }
        }
    }

    private void OnTriggerEnter(Collider other)
    {
        if (isRemoteProxy) return;

        CityVictoryPoint city = other.GetComponent<CityVictoryPoint>();
        if (city == null) city = other.GetComponentInParent<CityVictoryPoint>();

        if (city != null)
        {
            if (city.ownerCountryId != ownerCountryId && city.ownerCountryId != -1)
            {
                if (IsAtWarWith(city.ownerCountryId))
                {
                    city.CaptureCity(ownerCountryId);
                }
            }
        }
    }

    private void SnapToTerrain()
    {
      
    }

    public void ToggleBorderGuard()
    {
        isGuardingBorder = !isGuardingBorder;
        currentState = isGuardingBorder ? TroopState.Garrison : TroopState.Idle;
        if (isGuardingBorder && movePathRenderer != null) movePathRenderer.enabled = false;
    }
}