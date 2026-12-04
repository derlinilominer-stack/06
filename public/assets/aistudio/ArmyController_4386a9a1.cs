using UnityEngine;
using UnityEngine.UI;
using System.Collections.Generic;
using UnityEngine.EventSystems;

public class ArmyController : MonoBehaviour
{
    public GameObject troopPrefab;
    public Camera cam;

    [Header("Player Ownership Setup")]
    public int playerCountryId = 77;

    [Header("UI & Selection")]
    public Text countryIdDisplay;
    public List<TroopUnit> selectedTroops = new List<TroopUnit>();
    public List<AntiDefenseSystem> selectedDefenses = new List<AntiDefenseSystem>();

    [Header("RTS Selection Rectangle Setup")]
    public bool enableBoxSelection = true;
    public Color selectionBoxFillColor = new Color(0.12f, 0.75f, 0.35f, 0.18f);
    public Color selectionBoxBorderColor = new Color(0.25f, 1f, 0.45f, 0.9f);
    public float selectionBoxBorderWidth = 2f;
    private bool isDraggingSelection = false;
    private Vector3 dragStartMousePos;
    private static Texture2D whiteBoxTexture;

    [Header("Division Prefabs for Player")]
    public GameObject infantryPrefab;
    public GameObject tankPrefab;
    public GameObject heliPrefab;
    public GameObject artilleryPrefab;
    public GameObject motorizedPrefab;

    [Header("Civil War Setup")]
    public InputField civilWarUprisingsInput;
    private GameObject selectedDivisionPrefabToSpawn;
    public DivisionType selectedDivisionType = DivisionType.Infantry;

    [Header("HOI4 Frontline System")]
    public LineRenderer frontlineRenderer;
    public float frontlineWidth = 1.8f;
    private readonly List<LineRenderer> extraFrontlineLines = new List<LineRenderer>();
    private Material frontlineMaterial;
    public bool isPlacing = false;
    [HideInInspector] public int selectedTargetCountryId = -1;

    private List<int> multiSelectedTargetCountryIds = new List<int>();
    private ProvinceSelector provinceSelector;

    [Header("Audio Setup")]
    public AudioSource selectionAudioSource;
    public AudioClip[] selectionSounds;

    [Header("Country Voices (auto from Resources folders)")]
    public string voicesResourcesPath = "Sounds";
    public bool useCountryVoices = true;
    [Range(0f, 1f)] public float voiceVolume = 1f;
    public float voiceMinInterval = 0.35f;
    [System.Serializable] public class VoiceFolderOverride { public int countryId; public string folder; }
    public List<VoiceFolderOverride> voiceFolderOverrides = new List<VoiceFolderOverride>();

    private AudioSource voiceSource;
    private float nextVoiceTime = 0f;
    private bool voiceSetupDone = false;

    [Header("Real-Time Pathfinding Visualization")]
    public bool showInvasionPaths = true;

    public void SelectInfantryPrefab() { selectedDivisionPrefabToSpawn = infantryPrefab; selectedDivisionType = DivisionType.Infantry; EnablePlacement(); }
    public void SelectTankPrefab() { selectedDivisionPrefabToSpawn = tankPrefab; selectedDivisionType = DivisionType.Tank; EnablePlacement(); }
    public void SelectHeliPrefab() { selectedDivisionPrefabToSpawn = heliPrefab; selectedDivisionType = DivisionType.Heli; EnablePlacement(); }
    public void SelectArtilleryPrefab() { selectedDivisionPrefabToSpawn = artilleryPrefab; selectedDivisionType = DivisionType.Artillery; EnablePlacement(); }
    public void SelectMotorizedPrefab() { selectedDivisionPrefabToSpawn = motorizedPrefab; selectedDivisionType = DivisionType.Motorized; EnablePlacement(); }

    void Start()
    {
        playerCountryId = GameState.SelectedPlayerCountryId;
        provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (cam == null) cam = Camera.main;
        if (countryIdDisplay != null) countryIdDisplay.text = $"Playing as: {GameState.SelectedPlayerCountryName}";
    }

    void Update()
    {
        if (cam == null) cam = Camera.main;

        bool mouseDown0 = Input.GetMouseButtonDown(0);
        bool mouseUp0 = Input.GetMouseButtonUp(0);
        bool mouseDown1 = Input.GetMouseButtonDown(1);

        if (!isDraggingSelection && (mouseDown0 || mouseDown1) && IsPointerOverBlockingUI())
            return;

        if (isPlacing && mouseDown0)
        {
            HandlePlacementClick();
            return;
        }

        if (enableBoxSelection && !isPlacing)
        {
            if (mouseDown0)
            {
                dragStartMousePos = Input.mousePosition;
                isDraggingSelection = true;
            }

            if (mouseUp0 && isDraggingSelection)
            {
                isDraggingSelection = false;
                Vector3 dragEndMousePos = Input.mousePosition;

                if (Vector3.Distance(dragStartMousePos, dragEndMousePos) >= 6f)
                {
                    ExecuteBoxSelection(dragStartMousePos, dragEndMousePos);
                    return;
                }
                else
                {
                    if (!IsPointerOverBlockingUI())
                        HandleLeftClick();
                    return;
                }
            }
        }
        else if (mouseDown0)
        {
            HandleLeftClick();
        }

        if (mouseDown1 && (selectedTroops.Count > 0 || selectedDefenses.Count > 0))
        {
            HandleRightClickMove();
        }
    }

    private static readonly List<RaycastResult> _uiHits = new List<RaycastResult>();
    private static readonly Vector3[] _uiCorners = new Vector3[4];
    private static PointerEventData _cachedPointerData;
    private static EventSystem _cachedPointerEventSystem;
    private static readonly RaycastHit[] _clickHits = new RaycastHit[32];
    private static bool _warnedFullScreenUI = false;

    /// <summary>
    /// Like EventSystem.IsPointerOverGameObject(), but ignores full-screen non-interactive UI
    /// (an invisible overlay that covers the whole screen would otherwise block box selection and troop clicks).
    /// Real buttons / panels still block the click as before.
    /// </summary>
    public bool IsPointerOverBlockingUI()
    {
        EventSystem es = EventSystem.current;
        if (es == null || !es.IsPointerOverGameObject()) return false;

        if (_cachedPointerData == null || _cachedPointerEventSystem != es)
        {
            _cachedPointerEventSystem = es;
            _cachedPointerData = new PointerEventData(es);
        }
        _cachedPointerData.position = Input.mousePosition;
        _uiHits.Clear();
        es.RaycastAll(_cachedPointerData, _uiHits);

        for (int i = 0; i < _uiHits.Count; i++)
        {
            RaycastResult h = _uiHits[i];
            if (h.gameObject == null) continue;
            if (h.gameObject.GetComponentInParent<Selectable>() != null) return true;

            RectTransform rt = h.gameObject.transform as RectTransform;
            if (rt != null)
            {
                rt.GetWorldCorners(_uiCorners);
                float w = Mathf.Abs(_uiCorners[2].x - _uiCorners[0].x);
                float ht = Mathf.Abs(_uiCorners[2].y - _uiCorners[0].y);
                if (w >= Screen.width * 0.9f && ht >= Screen.height * 0.9f)
                {
                    if (!_warnedFullScreenUI)
                    {
                        _warnedFullScreenUI = true;
                        Debug.LogWarning("[ArmyController] Ignoring full-screen UI object that was blocking clicks: " + h.gameObject.name);
                    }
                    continue;
                }
            }
            return true;
        }
        return false;
    }

    private void HandlePlacementClick()
    {
        Ray placementRay = (cam != null ? cam : Camera.main).ScreenPointToRay(Input.mousePosition);
        if (Physics.Raycast(placementRay, out RaycastHit placeHit))
        {
            if (!HOI4ProductionManager.CanCountryRecruitTroop(playerCountryId))
            {
                int maxLimit = HOI4ProductionManager.GetCountryMaxTroopLimit(playerCountryId);
                if (countryIdDisplay != null) countryIdDisplay.text = $"Troop limit reached! Max allowed: {maxLimit}";
                isPlacing = false;
                return;
            }

            if (EquipmentManager.Instance != null && !EquipmentManager.Instance.TryConsume(playerCountryId, selectedDivisionType))
            {
                if (countryIdDisplay != null) countryIdDisplay.text = $"Not enough {selectedDivisionType} equipment!";
                isPlacing = false;
                return;
            }

            GameObject prefabToUse = selectedDivisionPrefabToSpawn != null ? selectedDivisionPrefabToSpawn : troopPrefab;
            GameObject newTroop = Instantiate(prefabToUse, placeHit.point + (Vector3.up * 0.1f), Quaternion.identity);

            TroopUnit unitScript = newTroop.GetComponent<TroopUnit>();
            if (unitScript != null)
            {
                unitScript.provinceSelector = provinceSelector;
                unitScript.ownerCountryId = playerCountryId;
                unitScript.divisionType = selectedDivisionType;
                unitScript.ActivateAsPlayerControlled();
            }
            isPlacing = false;
        }
    }

    private void ExecuteBoxSelection(Vector3 screenPos1, Vector3 screenPos2)
    {
        if (!Input.GetKey(KeyCode.LeftShift) && !Input.GetKey(KeyCode.RightShift))
        {
            DeselectAllTroops();
        }

        float minX = Mathf.Min(screenPos1.x, screenPos2.x);
        float maxX = Mathf.Max(screenPos1.x, screenPos2.x);
        float minY = Mathf.Min(screenPos1.y, screenPos2.y);
        float maxY = Mathf.Max(screenPos1.y, screenPos2.y);

        foreach (TroopUnit troop in TroopUnit.AllActiveTroops)
        {
            if (troop == null || troop.isRemoteProxy || troop.ownerCountryId != playerCountryId) continue;

            Vector3 screenPoint = cam.WorldToScreenPoint(troop.transform.position);

            if (screenPoint.z > 0 &&
                screenPoint.x >= minX && screenPoint.x <= maxX &&
                screenPoint.y >= minY && screenPoint.y <= maxY)
            {
                if (!selectedTroops.Contains(troop))
                {
                    selectedTroops.Add(troop);
                    troop.SetSelected(true);
                }
            }
        }

        if (selectedTroops.Count > 0)
        {
            PlaySelectionAudio();
            if (countryIdDisplay != null)
                countryIdDisplay.text = $"{selectedTroops.Count} Division(s) Selected via Drag Box";
        }
    }

    private void HandleLeftClick()
    {
        Ray ray = (cam != null ? cam : Camera.main).ScreenPointToRay(Input.mousePosition);
        int hitCount = Physics.RaycastNonAlloc(ray, _clickHits);
        bool foundUnit = false;

        for (int i = 0; i < hitCount; i++)
        {
            RaycastHit hit = _clickHits[i];
            TroopUnit unit = hit.collider.GetComponent<TroopUnit>();
            if (unit != null && !unit.isRemoteProxy && unit.ownerCountryId == playerCountryId)
            {
                if (!Input.GetKey(KeyCode.LeftShift)) DeselectAllTroops();
                if (!selectedTroops.Contains(unit))
                {
                    selectedTroops.Add(unit);
                    unit.SetSelected(true);
                    PlaySelectionAudio();
                }
                foundUnit = true;
                if (countryIdDisplay != null) countryIdDisplay.text = $"{selectedTroops.Count} Division(s) Selected";
                break;
            }

            AntiDefenseSystem defense = hit.collider.GetComponent<AntiDefenseSystem>();
            if (defense != null && defense.ownerCountryId == playerCountryId)
            {
                if (!Input.GetKey(KeyCode.LeftShift)) DeselectAllTroops();
                if (!selectedDefenses.Contains(defense))
                {
                    selectedDefenses.Add(defense);
                    defense.SetSelected(true);
                }
                foundUnit = true;
                if (countryIdDisplay != null) countryIdDisplay.text = $"{selectedDefenses.Count} Defense(s) Selected";
                break;
            }
        }

        if (!foundUnit && Physics.Raycast(ray, out RaycastHit mapHit))
        {
            if (provinceSelector == null) return;
            Vector2 uv = provinceSelector.GetUVFromPoint(mapHit.point);
            int px = Mathf.FloorToInt(uv.x * provinceSelector.provinceMap.width);
            int py = Mathf.FloorToInt(uv.y * provinceSelector.provinceMap.height);
            int clickedCountry = provinceSelector.GetCountryIdAtPixel(px, py);

            if (Input.GetKey(KeyCode.LeftAlt) || Input.GetKey(KeyCode.RightAlt))
            {
                if (clickedCountry != -1 && clickedCountry != playerCountryId && !multiSelectedTargetCountryIds.Contains(clickedCountry))
                {
                    multiSelectedTargetCountryIds.Add(clickedCountry);
                    if (countryIdDisplay != null) countryIdDisplay.text = $"Multi-Countries Selected: {multiSelectedTargetCountryIds.Count}";
                    return;
                }
            }

            selectedTargetCountryId = clickedCountry;
            multiSelectedTargetCountryIds.Clear();
            if (countryIdDisplay != null)
            {
                string targetName = (selectedTargetCountryId == -1) ? "Ocean" : $"Country #{selectedTargetCountryId}";
                if (provinceSelector.worldData != null && provinceSelector.worldData.countries != null)
                {
                    CountryData cd = provinceSelector.worldData.countries.Find(c => c.id == selectedTargetCountryId);
                    if (cd != null && !string.IsNullOrEmpty(cd.name)) targetName = cd.name;
                }
                countryIdDisplay.text = (selectedTargetCountryId == -1) ? "Ocean Selected" : $"Selected Target: {targetName}";
            }
        }
    }

    private void HandleRightClickMove()
    {
        Ray ray = (cam != null ? cam : Camera.main).ScreenPointToRay(Input.mousePosition);
        if (Physics.Raycast(ray, out RaycastHit mapHit))
        {
            if (provinceSelector == null) return;
            Vector2 uv = provinceSelector.GetUVFromPoint(mapHit.point);
            int px = Mathf.FloorToInt(uv.x * provinceSelector.provinceMap.width);
            int py = Mathf.FloorToInt(uv.y * provinceSelector.provinceMap.height);
            int targetCountryId = provinceSelector.GetCountryIdAtPixel(px, py);

            bool isAtWar = AIManager.AreEffectivelyAtWar(playerCountryId, targetCountryId); // faction wars count too, not just a direct DeclareWar pair
            bool isAllyOrSea = targetCountryId == -1 ||
                               (AllianceManager.Instance != null && AllianceManager.Instance.AreAllies(playerCountryId, targetCountryId));

            if (targetCountryId == playerCountryId || isAtWar || isAllyOrSea)
            {
                int cols = Mathf.CeilToInt(Mathf.Sqrt(selectedTroops.Count));
                float spacing = 2.0f;

                for (int i = 0; i < selectedTroops.Count; i++)
                {
                    if (selectedTroops[i] == null) continue;
                    int row = i / cols;
                    int col = i % cols;
                    Vector3 offset = new Vector3((col - cols / 2f) * spacing, 0, (row - cols / 2f) * spacing);
                    selectedTroops[i].OrderMove(mapHit.point + offset, mapHit.collider);
                }

                foreach (var defense in selectedDefenses)
                {
                    if (defense != null) defense.OrderMove(mapHit.point, mapHit.collider);
                }

                if (selectedTroops.Count > 0) PlayMoveAudio();
            }
        }
        DeselectAllTroops();
    }

    public void OnClickAutoNavalInvadeButton()
    {
        if (selectedTargetCountryId == -1 || selectedTargetCountryId == playerCountryId)
        {
            if (countryIdDisplay != null) countryIdDisplay.text = "Select a target country on the map first!";
            return;
        }

        EnsureWarDeclared(selectedTargetCountryId);
        FrontlineRefresher.Ensure().Track(playerCountryId, selectedTargetCountryId, true); // NEW: live border line

        List<TroopUnit> troops = selectedTroops.Count > 0 ? new List<TroopUnit>(selectedTroops) : GetPlayerTroops();
        if (troops.Count == 0)
        {
            if (countryIdDisplay != null) countryIdDisplay.text = "No player troops available to execute naval invasion!";
            return;
        }

        int launchedCount = 0;
        foreach (var t in troops)
        {
            if (t != null)
            {
                t.StartAutoNavalInvade(selectedTargetCountryId);
                launchedCount++;
            }
        }

        if (countryIdDisplay != null)
            countryIdDisplay.text = $"Auto Naval Invasion Launched: {launchedCount} division(s) en route to water!";

        DeselectAllTroops();
    }

    public void OnClickAutoLandInvadeButton()
    {
        if (selectedTargetCountryId == -1 || selectedTargetCountryId == playerCountryId)
        {
            if (countryIdDisplay != null) countryIdDisplay.text = "Select a target country on the map first!";
            return;
        }

        if (StrategicNavigation.Instance != null &&
            !StrategicNavigation.Instance.HasContiguousLandRoute(playerCountryId, selectedTargetCountryId))
        {
            if (countryIdDisplay != null)
                countryIdDisplay.text = $"No land route to Country #{selectedTargetCountryId}! Non-border or island: Click 'Auto Naval Invade'!";
            return;
        }

        EnsureWarDeclared(selectedTargetCountryId);
        FrontlineRefresher.Ensure().Track(playerCountryId, selectedTargetCountryId, true); // NEW: live border line

        List<TroopUnit> troops = selectedTroops.Count > 0 ? new List<TroopUnit>(selectedTroops) : GetPlayerTroops();
        if (troops.Count == 0)
        {
            if (countryIdDisplay != null) countryIdDisplay.text = "No player troops available for land invasion!";
            return;
        }

        int launchedCount = 0;
        foreach (var t in troops)
        {
            if (t != null)
            {
                t.StartAutoLandInvade(selectedTargetCountryId);
                launchedCount++;
            }
        }

        if (countryIdDisplay != null)
            countryIdDisplay.text = $"Auto Land Invasion Launched: {launchedCount} division(s) advancing overland!";

        DeselectAllTroops();
    }

    public void OnClickAutoInvadeButton()
    {
        if (selectedTargetCountryId == -1 || selectedTargetCountryId == playerCountryId) return;

        EnsureWarDeclared(selectedTargetCountryId);
        FrontlineRefresher.Ensure().Track(playerCountryId, selectedTargetCountryId, true); // NEW: live border line

        List<TroopUnit> troops = selectedTroops.Count > 0 ? selectedTroops : GetPlayerTroops();
        foreach (var t in troops)
        {
            if (t != null) t.StartAutoInvade(selectedTargetCountryId);
        }
        DeselectAllTroops();
    }

    public void EnsureWarDeclared(int targetCountryId)
    {
        if (DiplomacyManager.Instance != null && !DiplomacyManager.Instance.AreAtWar(playerCountryId, targetCountryId))
        {
            string enemyName = null;
            FactionType enemyFaction = FactionType.AI_Enemy;

            if (AIManager.Instance != null)
            {
                AICountry ai = AIManager.Instance.GetAICountryById(targetCountryId);
                if (ai != null)
                {
                    enemyName = ai.profileName;
                    enemyFaction = ai.faction;
                }
            }

            if (string.IsNullOrEmpty(enemyName) && provinceSelector != null)
            {
                CountryData cd = provinceSelector.GetCountryDataById(targetCountryId);
                if (cd != null && !string.IsNullOrEmpty(cd.name)) enemyName = cd.name;
            }

            if (string.IsNullOrEmpty(enemyName) && NuclearMultiplayerManager.Instance != null)
            {
                enemyName = NuclearMultiplayerManager.Instance.GetCountryName(targetCountryId);
            }

            if (string.IsNullOrEmpty(enemyName))
            {
                enemyName = $"Country #{targetCountryId}";
            }

            DiplomacyManager.Instance.PlayerDeclareWar(targetCountryId, enemyName, enemyFaction);
        }
    }

    public void OnClickBorderPatrolButton()
    {
        if (provinceSelector == null) return;
        Collider mapCollider = provinceSelector.GetComponent<Collider>();
        List<List<Vector3>> allChains = new List<List<Vector3>>();

        if (multiSelectedTargetCountryIds.Count > 0)
        {
            foreach (int enemyId in multiSelectedTargetCountryIds)
            {
                allChains.AddRange(provinceSelector.FindSharedBorderChains(playerCountryId, enemyId, mapCollider));
            }
        }
        else if (selectedTargetCountryId != -1 && selectedTargetCountryId != playerCountryId)
        {
            allChains = provinceSelector.FindSharedBorderChains(playerCountryId, selectedTargetCountryId, mapCollider);
        }

        if (allChains.Count == 0) return;

        if (multiSelectedTargetCountryIds.Count > 0)
            foreach (int eid in multiSelectedTargetCountryIds) FrontlineRefresher.Ensure().Track(playerCountryId, eid, false);
        else
            FrontlineRefresher.Ensure().Track(playerCountryId, selectedTargetCountryId, false); // NEW: live border line
        List<Vector3> borderPoints = new List<Vector3>();
        foreach (var c in allChains) borderPoints.AddRange(c);

        List<TroopUnit> troops = (selectedTroops.Count > 0) ? new List<TroopUnit>(selectedTroops) : GetPlayerTroops();
        for (int i = 0; i < troops.Count; i++)
        {
            if (troops[i] == null) continue;
            int idx = Mathf.Clamp(Mathf.FloorToInt(((float)i / troops.Count) * borderPoints.Count), 0, borderPoints.Count - 1);
            troops[i].OrderMove(borderPoints[idx], mapCollider);
            troops[i].isGuardingBorder = true;
        }

        multiSelectedTargetCountryIds.Clear();
        DeselectAllTroops();
    }

    public void OnClickGarrisonProtectCities()
    {
        List<TroopUnit> troops = (selectedTroops.Count > 0) ? new List<TroopUnit>(selectedTroops) : GetPlayerTroops();
        if (troops.Count == 0) return;

        CityVictoryPoint[] allCities = FindObjectsOfType<CityVictoryPoint>();
        List<Vector3> cityPositions = new List<Vector3>();

        foreach (var city in allCities)
        {
            if (city != null && city.ownerCountryId == playerCountryId)
                cityPositions.Add(city.transform.position);
        }

        if (cityPositions.Count == 0) return;
        Collider mapCollider = provinceSelector.GetComponent<Collider>();

        for (int i = 0; i < troops.Count; i++)
        {
            if (troops[i] == null) continue;
            troops[i].OrderMove(cityPositions[i % cityPositions.Count], mapCollider);
            troops[i].isGuardingBorder = true;
        }
        DeselectAllTroops();
    }

    public void OnClickSplitSelectedTroops()
    {
        List<TroopUnit> copy = new List<TroopUnit>(selectedTroops);
        foreach (var t in copy) if (t != null && !t.hasSplit) t.SplitDivision();
    }

    public void OnClickTriggerCivilWar()
    {
        int targetCountry = selectedTargetCountryId != -1 ? selectedTargetCountryId : playerCountryId;
        int uprisings = 2;
        if (civilWarUprisingsInput != null && int.TryParse(civilWarUprisingsInput.text, out int val))
            uprisings = Mathf.Max(1, val);

        if (provinceSelector != null) provinceSelector.TriggerCivilWar(targetCountry, uprisings);
        DeselectAllTroops();
    }

    private void DrawFrontline(List<List<Vector3>> chains, Color color)
    {
        if (frontlineRenderer == null) frontlineRenderer = gameObject.AddComponent<LineRenderer>();
        if (frontlineMaterial == null) frontlineMaterial = new Material(Shader.Find("Sprites/Default"));

        frontlineRenderer.startWidth = frontlineWidth;
        frontlineRenderer.endWidth = frontlineWidth;
        frontlineRenderer.sharedMaterial = frontlineMaterial;
        frontlineRenderer.startColor = color;
        frontlineRenderer.endColor = color;
        frontlineRenderer.positionCount = chains[0].Count;
        frontlineRenderer.SetPositions(chains[0].ToArray());
    }

    public void SelectAllPlayerTroops()
    {
        DeselectAllTroops();
        foreach (var t in TroopUnit.AllActiveTroops)
        {
            if (t != null && !t.isRemoteProxy && t.ownerCountryId == playerCountryId)
            {
                selectedTroops.Add(t);
                t.SetSelected(true);
            }
        }
        if (selectedTroops.Count > 0) PlaySelectionAudio();
    }

    public void DeclareWarOnTargetCountry()
    {
        if (selectedTargetCountryId != -1 && selectedTargetCountryId != playerCountryId)
        {
            EnsureWarDeclared(selectedTargetCountryId);
        }
    }

    public void EnablePlacement() => isPlacing = true;

    private List<TroopUnit> GetPlayerTroops()
    {
        List<TroopUnit> list = new List<TroopUnit>();
        foreach (var t in TroopUnit.AllActiveTroops)
        {
            if (t != null && !t.isRemoteProxy && t.ownerCountryId == playerCountryId) list.Add(t);
        }
        return list;
    }

    public void DeselectAllTroops()
    {
        foreach (var t in selectedTroops) if (t != null) t.SetSelected(false);
        selectedTroops.Clear();
        foreach (var d in selectedDefenses) if (d != null) d.SetSelected(false);
        selectedDefenses.Clear();
    }

    private void SetupVoices()
    {
        if (voiceSetupDone) return;
        voiceSetupDone = true;
        CountryVoiceLibrary.ResourcesPath = voicesResourcesPath;
        foreach (var o in voiceFolderOverrides)
            if (o != null) CountryVoiceLibrary.SetFolderOverride(o.countryId, o.folder);

        voiceSource = gameObject.AddComponent<AudioSource>();
        voiceSource.playOnAwake = false;
        voiceSource.spatialBlend = 0f;
    }

    private string GetCountryNameForVoice(int id)
    {
        if (id == GameState.SelectedPlayerCountryId && !string.IsNullOrEmpty(GameState.SelectedPlayerCountryName))
            return GameState.SelectedPlayerCountryName;
        if (provinceSelector != null && provinceSelector.worldData != null && provinceSelector.worldData.countries != null)
        {
            var cd = provinceSelector.worldData.countries.Find(c => c.id == id);
            if (cd != null && !string.IsNullOrEmpty(cd.name)) return cd.name;
        }
        return "";
    }

    private bool TryPlayCountryVoice(params string[] categories)
    {
        if (!useCountryVoices) return false;
        SetupVoices();
        if (Time.unscaledTime < nextVoiceTime) return true;

        int owner = playerCountryId;
        foreach (var t in selectedTroops) if (t != null) { owner = t.ownerCountryId; break; }

        AudioClip clip = CountryVoiceLibrary.GetClip(owner, GetCountryNameForVoice(owner), categories);
        if (clip == null) return false;

        voiceSource.Stop();
        voiceSource.clip = clip;
        voiceSource.volume = voiceVolume;
        voiceSource.Play();
        nextVoiceTime = Time.unscaledTime + voiceMinInterval;
        return true;
    }

    private void PlaySelectionAudio()
    {
        bool allIdle = true;
        foreach (var t in selectedTroops)
            if (t != null && t.currentState != TroopUnit.TroopState.Idle) { allIdle = false; break; }

        if (allIdle ? TryPlayCountryVoice("idle", "neutral") : TryPlayCountryVoice("neutral", "idle")) return;

        if (selectionAudioSource != null && selectionSounds != null && selectionSounds.Length > 0)
        {
            AudioClip clip = selectionSounds[Random.Range(0, selectionSounds.Length)];
            if (clip != null) selectionAudioSource.PlayOneShot(clip);
        }
    }

    private void PlayMoveAudio()
    {
        TryPlayCountryVoice("moving", "neutral");
    }

    void OnGUI()
    {
        if (isDraggingSelection && enableBoxSelection)
        {
            if (whiteBoxTexture == null)
            {
                whiteBoxTexture = new Texture2D(1, 1);
                whiteBoxTexture.SetPixel(0, 0, Color.white);
                whiteBoxTexture.Apply();
            }

            Vector3 currentMousePos = Input.mousePosition;
            float x1 = dragStartMousePos.x;
            float y1 = Screen.height - dragStartMousePos.y;
            float x2 = currentMousePos.x;
            float y2 = Screen.height - currentMousePos.y;

            Rect rect = new Rect(Mathf.Min(x1, x2), Mathf.Min(y1, y2), Mathf.Abs(x2 - x1), Mathf.Abs(y2 - y1));

            Color prevColor = GUI.color;
            GUI.color = selectionBoxFillColor;
            GUI.DrawTexture(rect, whiteBoxTexture);

            GUI.color = selectionBoxBorderColor;
            GUI.DrawTexture(new Rect(rect.x, rect.y, rect.width, selectionBoxBorderWidth), whiteBoxTexture);
            GUI.DrawTexture(new Rect(rect.x, rect.yMax - selectionBoxBorderWidth, rect.width, selectionBoxBorderWidth), whiteBoxTexture);
            GUI.DrawTexture(new Rect(rect.x, rect.y, selectionBoxBorderWidth, rect.height), whiteBoxTexture);
            GUI.DrawTexture(new Rect(rect.xMax - selectionBoxBorderWidth, rect.y, selectionBoxBorderWidth, rect.height), whiteBoxTexture);

            GUI.color = prevColor;
        }
    }
}