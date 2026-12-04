using UnityEngine;
using UnityEngine.UI;
using TMPro;
using System.Collections.Generic;

public class SelectionManager : MonoBehaviour
{
    public static SelectionManager Instance { get; private set; }

    [Header("Main UI")]
    public TextMeshProUGUI selectionText;
    public Button fireButton; 
    private int inspectedCountryId = -1;
[Header("Dead Hand System")]
public bool deadHandEnabled = true;
    [Header("War Notification UI Banner")]
    public TextMeshProUGUI warNotificationText; 
    public float notificationDisplayDuration = 5f;
    private float currentNotificationTimer = 0f;

    private float lastMapClickTime = 0f;
    private int lastClickedCountryId = -1;
    private readonly float doubleClickThreshold = 0.35f;

    public LiveIntelligenceFetcher intelFetcher;

    [Header("Upgrade UI Subpanel")]
    public GameObject upgradePanel;           
    public Slider upgradeProgressBar;         
    public TextMeshProUGUI upgradeLevelText;  
    public Button upgradeActionButton;       
[Header("Dead Hand Apocalypse Settings")]
public AudioClip sirenSoundEffect;
public Color falloutGreyColor = new Color(0.3f, 0.3f, 0.3f, 1f);
private bool isApocalypseTriggered = false;
    [Header("Country Info UI Panel")]
    public GameObject infoPanel;
    public TextMeshProUGUI infoPanelTitle;
    public TextMeshProUGUI infoPanelDetails; 
    public Button declareWarButton;

    [Header("Super Event UI")]
    public GameObject superEventPanel;
    public TextMeshProUGUI superEventText;
    public AudioClip superEventSound;
public AudioClip nukeLaunchSound;
    [Header("Audio")]
    public AudioClip selectSFX;
    private AudioSource audioSource;

    private List<SiloSelection> playerSilos = new List<SiloSelection>();
    private List<SiloSelection> enemySilos = new List<SiloSelection>();
    private List<AirforceBase> playerAirbases = new List<AirforceBase>();
    private List<AirforceBase> enemyAirbases = new List<AirforceBase>();

    private int targetedEnemyCountryId = -1;
    private Vector3 targetedMapCoordinates;
    private ProvinceSelector provinceSelector;
    private FactionType inspectedFaction;

    void Awake()
    {
        if (Instance == null) Instance = this;
        else Destroy(gameObject);

        audioSource = gameObject.AddComponent<AudioSource>();
        audioSource.playOnAwake = false;
    }

    void Start()
    {
        provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (fireButton != null) fireButton.gameObject.SetActive(false);
        if (infoPanel != null) infoPanel.SetActive(false);
        if (upgradePanel != null) upgradePanel.SetActive(false);
        if (warNotificationText != null) warNotificationText.gameObject.SetActive(false);
        if (superEventPanel != null) superEventPanel.SetActive(false); 
        
        UpdateUI();
    }

    void Update()
    {
        if (Input.GetMouseButtonDown(1)) ResetSelection();

        RenderUpgradeTickProgress();
        HandleNotificationTimer();

        if ((playerSilos.Count > 0 || playerAirbases.Count > 0) && Input.GetMouseButtonDown(0))
        {
            SelectGeographicTarget();
        }
        else if (Input.GetMouseButtonDown(1))
        {
            InspectGeographicTerritory();
        }
        
    }
    public void TriggerGlobalDeadHandApocalypse()
{
    if (isApocalypseTriggered) return;
    isApocalypseTriggered = true;

    // 1. Play Siren Sound Effect
    if (sirenSoundEffect != null && audioSource != null)
    {
        audioSource.PlayOneShot(sirenSoundEffect);
    }

    // 2. Hide all Player UI to leave a clean cinematic view
    if (selectionText != null) selectionText.gameObject.SetActive(false);
    if (fireButton != null) fireButton.gameObject.SetActive(false);
    if (upgradePanel != null) upgradePanel.SetActive(false);
    if (infoPanel != null) infoPanel.SetActive(false);
    if (superEventPanel != null) superEventPanel.SetActive(false);
    
    ResetSelection();

    // 3. Command EVERY silo in the entire world to fire all remaining missiles
    SiloSelection[] allSilos = FindObjectsOfType<SiloSelection>();
    List<SiloSelection> validTargets = new List<SiloSelection>(allSilos);

    SiloSelection.BeginLaunchVolley();
    SiloSelection firstLauncher = null;
    int totalLaunched = 0;

    foreach (SiloSelection silo in allSilos)
    {
        if (silo == null) continue;

        int reserves = silo.missileCount;
        for (int i = 0; i < reserves; i++)
        {
            if (silo.missileCount <= 0) break;

            // Pick a random target silo from across the world
            SiloSelection targetSilo = null;
            if (validTargets.Count > 1)
            {
                do
                {
                    targetSilo = validTargets[Random.Range(0, validTargets.Count)];
                } while (targetSilo == silo && validTargets.Count > 1);
            }
            else if (validTargets.Count == 1)
            {
                targetSilo = validTargets[0];
            }

            if (targetSilo != null)
            {
                // Launch missile using SiloSelection's existing launch function
                silo.FireMissileAtStructure(targetSilo.transform, targetSilo.ownerCountryId);
            }
            else
            {
                // Fallback to terrain launch if no structures remain
                Vector2 randomOffset = Random.insideUnitCircle * 50f;
                Vector3 fallbackTarget = silo.transform.position + new Vector3(randomOffset.x, 0f, randomOffset.y);
                silo.FireMissileAtTerrain(fallbackTarget, -1);
            }

            if (firstLauncher == null) firstLauncher = silo;
            totalLaunched++;
        }
    }

    if (totalLaunched > 0)
    {
        SiloSelection.PlayVolleyLaunchSoundOnce(firstLauncher);
    }
    SiloSelection.EndLaunchVolley();

    // 4. Turn all countries on the map grey to represent nuclear fallout
    if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
    if (provinceSelector != null && provinceSelector.worldData != null && provinceSelector.worldData.countries != null)
    {
        Dictionary<int, Color32> falloutColors = new Dictionary<int, Color32>();
        Color32 grey32 = (Color32)falloutGreyColor;
        grey32.a = (byte)Mathf.RoundToInt(provinceSelector.countryAlpha * 255f);

        foreach (CountryData cd in provinceSelector.worldData.countries)
        {
            falloutColors[cd.id] = grey32;
        }

        // Apply fallout grey coloring across all provinces
        provinceSelector.SetColorMode(falloutColors, grey32, null, default(Color32), 0);
    }

    Debug.Log("<color=red><b>[DEAD HAND APOCALYPSE]</b> Global nuclear exchange initiated. Total destruction achieved.</color>");
}

    public void ShowWarNotification(string message)
    {
        if (warNotificationText != null)
        {
            warNotificationText.gameObject.SetActive(true);
            warNotificationText.text = message;
            currentNotificationTimer = notificationDisplayDuration;
        }
    }

    private void HandleNotificationTimer()
    {
        if (currentNotificationTimer > 0)
        {
            currentNotificationTimer -= Time.deltaTime;
            if (currentNotificationTimer <= 0 && warNotificationText != null)
            {
                warNotificationText.gameObject.SetActive(false);
            }
        }
    }

    public void HandleSiloClick(SiloSelection clickedSilo)
    {
        if (selectSFX != null) audioSource.PlayOneShot(selectSFX);

        if (clickedSilo.faction == FactionType.Player)
        {
            if (infoPanel != null) infoPanel.SetActive(false);
            if (playerSilos.Contains(clickedSilo)) { clickedSilo.Deselect(); playerSilos.Remove(clickedSilo); }
            else { clickedSilo.Select(); playerSilos.Add(clickedSilo); }
        }
        else 
        {
            targetedEnemyCountryId = -1;
            ProcessEnemySiloSelection(clickedSilo);
        }
        CheckFireAndUpgradePanels();
        UpdateUI();
    }

   void ProcessEnemySiloSelection(SiloSelection clickedSilo)
    {
        bool atWar = DiplomacyManager.Instance != null &&
                     (DiplomacyManager.Instance.AreAtWar(GameState.SelectedPlayerCountryId, clickedSilo.ownerCountryId) ||
                      DiplomacyManager.Instance.AreAtWar(FactionType.Player, clickedSilo.faction));

        if (atWar)
        {
            if (infoPanel != null) infoPanel.SetActive(false);
            if (enemySilos.Contains(clickedSilo)) { clickedSilo.Deselect(); enemySilos.Remove(clickedSilo); }
            else { clickedSilo.Select(); enemySilos.Add(clickedSilo); }
        }
        else OpenCountryInfoPanel(GetOrAutoCreateAICountry(clickedSilo.ownerCountryId));
    }
    public void HandleAirbaseClick(AirforceBase clickedBase)
    {
        if (selectSFX != null) audioSource.PlayOneShot(selectSFX);

        if (clickedBase.faction == FactionType.Player)
        {
            if (infoPanel != null) infoPanel.SetActive(false);
            if (playerAirbases.Contains(clickedBase)) { clickedBase.Deselect(); playerAirbases.Remove(clickedBase); }
            else { clickedBase.Select(); playerAirbases.Add(clickedBase); }
        }
        else 
        {
            targetedEnemyCountryId = -1;
            ProcessEnemyAirbaseSelection(clickedBase);
        }
        CheckFireAndUpgradePanels();
        UpdateUI();
    }

    void ProcessEnemyAirbaseSelection(AirforceBase clickedBase)
    {
        bool atWar = DiplomacyManager.Instance != null &&
                     DiplomacyManager.Instance.AreAtWar(GameState.SelectedPlayerCountryId, clickedBase.ownerCountryId) ||
                     DiplomacyManager.Instance.AreAtWar(FactionType.Player, clickedBase.faction);

        if (atWar)
        {
            if (infoPanel != null) infoPanel.SetActive(false);
            if (enemyAirbases.Contains(clickedBase)) { clickedBase.Deselect(); enemyAirbases.Remove(clickedBase); }
            else { clickedBase.Select(); enemyAirbases.Add(clickedBase); }
        }
        else OpenCountryInfoPanel(clickedBase.faction);
    }

    private void InspectGeographicTerritory()
    {
        Ray ray = Camera.main.ScreenPointToRay(Input.mousePosition);
        if (Physics.Raycast(ray, out RaycastHit hit))
        {
            if (hit.collider.GetComponent<SiloSelection>() != null || hit.collider.GetComponent<AirforceBase>() != null) return;
            if (provinceSelector == null || provinceSelector.provinceMap == null) return;

            Bounds b = hit.collider.bounds;
            float u = Mathf.InverseLerp(b.min.x, b.max.x, hit.point.x);
            float v = Mathf.InverseLerp(b.min.z, b.max.z, hit.point.z);
            
            int px = Mathf.FloorToInt(u * provinceSelector.provinceMap.width);
            int py = Mathf.FloorToInt(v * provinceSelector.provinceMap.height);
            int clickedCountryId = provinceSelector.GetCountryIdAtPixel(px, py);

            if (clickedCountryId != -1)
            {
                if (Time.time - lastMapClickTime <= doubleClickThreshold && lastClickedCountryId == clickedCountryId)
                {
                    AICountry country = GetOrAutoCreateAICountry(clickedCountryId);
                    if (country != null)
                    {
                        OpenCountryInfoPanel(country);
                    }
                    lastMapClickTime = 0f;
                    lastClickedCountryId = -1;
                }
                else
                {
                    lastMapClickTime = Time.time;
                    lastClickedCountryId = clickedCountryId;
                }
            }
        }
    }

    private void SelectGeographicTarget()
    {
        Ray ray = Camera.main.ScreenPointToRay(Input.mousePosition);
        if (Physics.Raycast(ray, out RaycastHit hit))
        {
            if (hit.collider.GetComponent<SiloSelection>() != null || hit.collider.GetComponent<AirforceBase>() != null) return;
            if (provinceSelector == null || provinceSelector.provinceMap == null) return;

            Bounds b = hit.collider.bounds;
            float u = Mathf.InverseLerp(b.min.x, b.max.x, hit.point.x);
            float v = Mathf.InverseLerp(b.min.z, b.max.z, hit.point.z);
            
            int px = Mathf.FloorToInt(u * provinceSelector.provinceMap.width);
            int py = Mathf.FloorToInt(v * provinceSelector.provinceMap.height);
            int clickedCountryId = provinceSelector.GetCountryIdAtPixel(px, py);

            if (clickedCountryId != -1)
            {
                enemySilos.Clear(); 
                enemyAirbases.Clear();
                targetedEnemyCountryId = clickedCountryId;
                targetedMapCoordinates = hit.point;
                CheckFireAndUpgradePanels();
                UpdateUI();
            }
        }
    }

    private void CheckFireAndUpgradePanels()
    {
        bool singleSelection = (playerSilos.Count == 1 && playerAirbases.Count == 0) || (playerAirbases.Count == 1 && playerSilos.Count == 0);
        if (upgradePanel != null) upgradePanel.SetActive(singleSelection);

        bool hasWeapons = playerSilos.Count > 0 || playerAirbases.Count > 0;
        bool hasTarget = enemySilos.Count > 0 || enemyAirbases.Count > 0 || targetedEnemyCountryId != -1;
        
        if (fireButton != null) fireButton.gameObject.SetActive(hasWeapons && hasTarget);
    }

    public void OnFireButtonPressed()
    {
        bool isShiftHeld = Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);

        SiloSelection.BeginLaunchVolley();
        SiloSelection firstLauncher = null;
        int totalMissilesFired = 0;

        foreach (SiloSelection pSilo in playerSilos)
        {
            if (pSilo.missileCount <= 0) continue;

            int missilesToFire = isShiftHeld ? pSilo.missileCount : 1;

            for (int i = 0; i < missilesToFire; i++)
            {
                if (pSilo.missileCount <= 0) break;

                if (enemySilos.Count > 0)
                {
                    SiloSelection randomEnemyTarget = enemySilos[Random.Range(0, enemySilos.Count)];
                    pSilo.FireMissileAtStructure(randomEnemyTarget.transform, randomEnemyTarget.ownerCountryId);
                }
                else if (targetedEnemyCountryId != -1)
                {
                    SiloSelection[] totalSilos = FindObjectsOfType<SiloSelection>();
                    List<SiloSelection> targetCountrySilos = new List<SiloSelection>();

                    foreach (SiloSelection s in totalSilos)
                    {
                        if (s.ownerCountryId == targetedEnemyCountryId) targetCountrySilos.Add(s);
                    }

                    if (targetCountrySilos.Count > 0)
                    {
                        SiloSelection randomSiloTarget = targetCountrySilos[Random.Range(0, targetCountrySilos.Count)];
                        pSilo.FireMissileAtStructure(randomSiloTarget.transform, targetedEnemyCountryId);
                    }
                    else
                    {
                        Vector3 launchTarget = targetedMapCoordinates;
                        if (isShiftHeld && i > 0)
                        {
                            Vector2 randomOffset = Random.insideUnitCircle * 3f;
                            launchTarget += new Vector3(randomOffset.x, 0f, randomOffset.y);
                        }
                        pSilo.FireMissileAtTerrain(launchTarget, targetedEnemyCountryId);
                    }
                }

                if (firstLauncher == null) firstLauncher = pSilo;
                totalMissilesFired++;
            }
        }

        if (totalMissilesFired > 0)
        {
            SiloSelection.PlayVolleyLaunchSoundOnce(firstLauncher);
        }
        SiloSelection.EndLaunchVolley();

        foreach (AirforceBase pBase in playerAirbases)
        {
            if (pBase.planeCount <= 0) continue;

            int planesToLaunch = isShiftHeld ? pBase.planeCount : 1;

            for (int i = 0; i < planesToLaunch; i++)
            {
                if (pBase.planeCount <= 0) break;

                if (enemySilos.Count > 0)
                {
                    SiloSelection randomEnemyTarget = enemySilos[Random.Range(0, enemySilos.Count)];
                    pBase.FirePlaneAt(randomEnemyTarget.transform, randomEnemyTarget.faction);
                }
                else if (enemyAirbases.Count > 0)
                {
                    AirforceBase randomEnemyBase = enemyAirbases[Random.Range(0, enemyAirbases.Count)];
                    pBase.FirePlaneAt(randomEnemyBase.transform, randomEnemyBase.faction);
                }
            }
        }
        
        ResetSelection();
    }

    private void RenderUpgradeTickProgress()
    {
        if (upgradePanel == null || !upgradePanel.activeSelf) return;

        if (playerSilos.Count == 1)
        {
            SiloSelection activeSilo = playerSilos[0];
            upgradeLevelText.text = activeSilo.isUpgrading ? $"Upgrading to Level {activeSilo.currentLevel + 1}..." : $"Silo Tier: Level {activeSilo.currentLevel}";
            upgradeProgressBar.value = activeSilo.isUpgrading ? (activeSilo.upgradeTimer / activeSilo.timeToUpgrade) : 0f;
            if (upgradeActionButton != null) upgradeActionButton.interactable = !activeSilo.isUpgrading && activeSilo.currentLevel < 4;
        }
        else if (playerAirbases.Count == 1)
        {
            AirforceBase activeBase = playerAirbases[0];
            upgradeLevelText.text = activeBase.isUpgrading ? $"Upgrading to Level {activeBase.currentLevel + 1}..." : $"Airbase Tier: Level {activeBase.currentLevel}";
            upgradeProgressBar.value = activeBase.isUpgrading ? (activeBase.upgradeTimer / activeBase.timeToUpgrade) : 0f;
            if (upgradeActionButton != null) upgradeActionButton.interactable = !activeBase.isUpgrading && activeBase.currentLevel < 4;
        }
    }

    public void OnUpgradeButtonPressed()
    {
        if (playerSilos.Count == 1) playerSilos[0].StartUpgrade();
        else if (playerAirbases.Count == 1) playerAirbases[0].StartUpgrade();
    }

    public void OnDeclareWarButtonPressed()
    {
        DiplomacyManager.Instance.DeclareWar(GameState.SelectedPlayerCountryId, GameState.SelectedPlayerCountryName, inspectedCountryId, infoPanelTitle.text);

        bool isMajorPower = false;
        AICountry targetAI = null;

        if (AIManager.Instance != null)
        {
            targetAI = AIManager.Instance.GetAICountryById(inspectedCountryId);
            if (targetAI != null && (targetAI.ownedSilos.Count > 0 || targetAI.ownedAirbases.Count > 0))
            {
                isMajorPower = true;
            }
        }

        if (isMajorPower && superEventPanel != null)
        {
            superEventPanel.SetActive(true);
            if (superEventText != null)
            {
                superEventText.text = $"GLOBAL ESCALATION\n\nYou have initiated hostilities against {infoPanelTitle.text}.\nNuclear authorization is now in effect.";
            }
            if (superEventSound != null && audioSource != null)
            {
                audioSource.PlayOneShot(superEventSound);
            }
        }
        else
        {
            ShowWarNotification($"<color=red><b>WAR DECLARED:</b> You declared war on {infoPanelTitle.text}!</color>");
        }

        if (targetAI != null)
        {
            targetAI.currentAttackTimer = 0f; 
            
            List<TroopUnit> currentTroops = new List<TroopUnit>(targetAI.ownedTroops);
            foreach (TroopUnit troop in currentTroops)
            {
                if (troop != null)
                {
                    if (!troop.hasSplit) troop.SplitDivision();
                    troop.SetVisibility(true); 
                    troop.isGuardingBorder = false; 
                }
            }
        }
        
        if (infoPanel != null) infoPanel.SetActive(false);
    }

    public void ResetSelection()
    {
        foreach (SiloSelection silo in playerSilos) silo.Deselect();
        foreach (SiloSelection silo in enemySilos) silo.Deselect();
        foreach (AirforceBase b in playerAirbases) b.Deselect();
        foreach (AirforceBase b in enemyAirbases) b.Deselect();

        playerSilos.Clear(); enemySilos.Clear(); playerAirbases.Clear(); enemyAirbases.Clear();
        targetedEnemyCountryId = -1;

        if (fireButton != null) fireButton.gameObject.SetActive(false);
        if (infoPanel != null) infoPanel.SetActive(false);
        if (upgradePanel != null) upgradePanel.SetActive(false);
        UpdateUI();
    }
    public void TriggerDeadHand()
{
    if (!deadHandEnabled) return;

    // 1. Gather all silos in the game scene to find enemy targets
    SiloSelection[] allSilos = FindObjectsOfType<SiloSelection>();
    List<SiloSelection> enemySilos = new List<SiloSelection>();

    foreach (SiloSelection silo in allSilos)
    {
        // Check if this silo belongs to an enemy country we are currently at war with
        if (silo.faction != FactionType.Player)
        {
            bool atWar = false;
            
            // Check ID-based war status
            if (DiplomacyManager.Instance != null)
            {
                atWar = DiplomacyManager.Instance.AreAtWar(GameState.SelectedPlayerCountryId, silo.ownerCountryId) ||
                        DiplomacyManager.Instance.AreAtWar(FactionType.Player, silo.faction);
            }

            if (atWar)
            {
                enemySilos.Add(silo);
            }
        }
    }

    // If no specific enemy silos are found at war, fallback or exit
    if (enemySilos.Count == 0)
    {
        Debug.LogWarning("[Dead Hand] Triggered, but no active enemy silos found for countries at war.");
        ShowWarNotification("<color=red><b>DEAD HAND FAILED:</b> No active enemy targets at war!</color>");
        return;
    }

    // 2. Find all player silos with remaining missiles
    // If playerSilos list is empty, grab all player silos dynamically from the scene
    List<SiloSelection> activePlayerSilos = new List<SiloSelection>(playerSilos);
    if (activePlayerSilos.Count == 0)
    {
        foreach (SiloSelection silo in allSilos)
        {
            if (silo.faction == FactionType.Player && silo.missileCount > 0)
            {
                activePlayerSilos.Add(silo);
            }
        }
    }
    

    int totalLaunched = 0;

    SiloSelection.BeginLaunchVolley();
    SiloSelection firstLauncher = null;

    // 3. Launch all reserves at the enemies at war
    foreach (SiloSelection pSilo in activePlayerSilos)
    {
        while (pSilo.missileCount > 0)
        {
            // Pick a random target from the enemy silos belonging to countries we're at war with
            SiloSelection targetSilo = enemySilos[Random.Range(0, enemySilos.Count)];
            
            pSilo.FireMissileAtStructure(targetSilo.transform, targetSilo.ownerCountryId);
            if (firstLauncher == null) firstLauncher = pSilo;
            totalLaunched++;
        }
    }

   if (totalLaunched > 0)
{
    if (nukeLaunchSound != null && audioSource != null)
        audioSource.PlayOneShot(nukeLaunchSound);
    else
        SiloSelection.PlayVolleyLaunchSoundOnce(firstLauncher);
}
    SiloSelection.EndLaunchVolley();

    // 4. Notifications and UI feedback
    ShowWarNotification($"<color=red><b>DEAD HAND ACTIVATED:</b> {totalLaunched} retaliatory strikes launched!</color>");
    
    if (superEventPanel != null)
    {
        superEventPanel.SetActive(true);
        if (superEventText != null)
        {
            superEventText.text = "AUTOMATED RETALIATION\n\nDead Hand protocol initiated. All nuclear reserves have been unleashed upon belligerent nations.";
        }
        if (superEventSound != null && audioSource != null)
        {
            audioSource.PlayOneShot(superEventSound);
        }
    }

    ResetSelection();
}


    public void UpdateUI()
    {
        if (selectionText == null) return;
        string uiDisplay = "<b>=== GLOBAL COMMAND ===</b>\n\n";
        
        uiDisplay += $"<b>Active Assets ({playerSilos.Count + playerAirbases.Count}):</b>\n";
        foreach (SiloSelection silo in playerSilos) uiDisplay += $" <color=green>• {silo.gameObject.name} (Lvl {silo.currentLevel})</color>\n";
        foreach (AirforceBase ab in playerAirbases) uiDisplay += $" <color=green>✈ {ab.gameObject.name} (Lvl {ab.currentLevel})</color>\n";

        uiDisplay += "\n";
        if (enemySilos.Count > 0 || enemyAirbases.Count > 0) uiDisplay += $"<color=red>>> Structural Targets Acquired</color>\n";
        else if (targetedEnemyCountryId != -1) uiDisplay += $"<color=orange>>> Map Target: Country ID {targetedEnemyCountryId}</color>\n";

        selectionText.text = uiDisplay;
    }

  public void HandleSiloDestroyed(SiloSelection destroyedSilo)
{
    if (playerSilos.Contains(destroyedSilo)) playerSilos.Remove(destroyedSilo);
    if (enemySilos.Contains(destroyedSilo)) enemySilos.Remove(destroyedSilo);

    // Check if a Player silo was destroyed and if we want Dead Hand to auto-launch
    if (destroyedSilo.faction == FactionType.Player && deadHandEnabled)
    {
        // Count remaining active player silos in the scene
        SiloSelection[] remainingSilos = FindObjectsOfType<SiloSelection>();
        int playerSilnCount = 0;
        foreach (var s in remainingSilos)
        {
            if (s.faction == FactionType.Player) playerSilnCount++;
        }

        // If all or most silos are gone, trigger the Dead Hand protocol automatically
        if (playerSilnCount == 0)
        {
            TriggerDeadHand();
        }
    }

    CheckFireAndUpgradePanels();
    UpdateUI();
}

    public void HandleAirbaseDestroyed(AirforceBase destroyedBase)
    {
        if (playerAirbases.Contains(destroyedBase)) playerAirbases.Remove(destroyedBase);
        if (enemyAirbases.Contains(destroyedBase)) enemyAirbases.Remove(destroyedBase);
        CheckFireAndUpgradePanels();
        UpdateUI();
    }
    
    private AICountry GetOrAutoCreateAICountry(int countryId)
    {
        if (AIManager.Instance == null) return null;

        AICountry existing = AIManager.Instance.GetAICountryById(countryId);
        if (existing != null) return existing;

        string countryName = $"Country #{countryId}";
        if (provinceSelector != null)
        {
            CountryData data = provinceSelector.GetCountryDataById(countryId);
            if (data != null && !string.IsNullOrEmpty(data.name))
            {
                countryName = data.name;
            }
        }

        AICountry newAI = new AICountry
        {
            countryId = countryId,
            profileName = countryName
        };

        if (System.Enum.IsDefined(typeof(FactionType), countryId))
        {
            newAI.faction = (FactionType)countryId;
        }
        else
        {
            newAI.faction = FactionType.AI_Enemy;
        }

        newAI.population = Random.Range(2_000_000, 60_000_000);
        newAI.gdpInBillions = Random.Range(15.0f, 1500.0f);

        newAI.ownedSilos = new List<SiloSelection>();
        newAI.ownedAirbases = new List<AirforceBase>();
        newAI.ownedADFs = new List<AntiDefenseSystem>();
        newAI.ownedBanks = new List<BankBuilding>();
        newAI.ownedTroops = new List<TroopUnit>();

        AIManager.Instance.aiCountries.Add(newAI);
        return newAI;
    }
    
    public void OpenCountryInfoPanel(AICountry aiData)
    {
        if (aiData == null) return;

        inspectedFaction = aiData.faction;
        inspectedCountryId = aiData.countryId;
        if (infoPanel != null)
        {
            infoPanel.SetActive(true);
            if (intelFetcher != null) intelFetcher.FetchData(aiData.profileName);

            if (infoPanelTitle != null) 
                infoPanelTitle.text = aiData.profileName;

            aiData.ownedSilos?.RemoveAll(s => s == null);
            aiData.ownedAirbases?.RemoveAll(b => b == null);
            aiData.ownedADFs?.RemoveAll(a => a == null);
            aiData.ownedBanks?.RemoveAll(bk => bk == null);
            aiData.ownedTroops?.RemoveAll(t => t == null);

            int silos = aiData.ownedSilos != null ? aiData.ownedSilos.Count : 0;
            int bases = aiData.ownedAirbases != null ? aiData.ownedAirbases.Count : 0;
            int adfs = aiData.ownedADFs != null ? aiData.ownedADFs.Count : 0;
            int banks = aiData.ownedBanks != null ? aiData.ownedBanks.Count : 0;
            int troops = aiData.ownedTroops != null ? aiData.ownedTroops.Count : 0;

            if (infoPanelDetails != null)
            {
                infoPanelDetails.text = 
                    $"<b>Country ID:</b> {aiData.countryId}\n" +
                    $"<b>Population:</b> {aiData.population:N0}\n" +
                    $"<b>GDP:</b> ${aiData.gdpInBillions:F1} Billion\n\n" +
                    $"<b>--- Infrastructure & Military ---</b>\n" +
                    $"<b>Nuclear Silos:</b> {silos}\n" +
                    $"<b>Airforce Bases:</b> {bases}\n" +
                    $"<b>Anti-Air Defenses:</b> {adfs}\n" +
                    $"<b>Banks:</b> {banks}\n" +
                    $"<b>Active Divisions:</b> {troops}";
            }

            if (declareWarButton != null)
            {
                bool isPlayer = (aiData.countryId == GameState.SelectedPlayerCountryId || aiData.faction == FactionType.Player);
                bool alreadyAtWar = DiplomacyManager.Instance != null && DiplomacyManager.Instance.AreAtWar(GameState.SelectedPlayerCountryId, aiData.countryId);
                declareWarButton.gameObject.SetActive(!isPlayer && !alreadyAtWar);
            }
        }
    }

    void OpenCountryInfoPanel(FactionType faction)
    {
        AICountry aiData = AIManager.Instance != null ? AIManager.Instance.GetAICountryByFaction(faction) : null;
        if (aiData != null)
        {
            OpenCountryInfoPanel(aiData);
        }
        else
        {
            inspectedFaction = faction;
            if (infoPanel != null)
            {
                infoPanel.SetActive(true);
                if (infoPanelTitle != null) infoPanelTitle.text = faction.ToString().Replace("_", " ");
                if (infoPanelDetails != null) infoPanelDetails.text = "No detailed intelligence available for this territory.";
                
                if (declareWarButton != null)
                {
                    bool alreadyAtWar = DiplomacyManager.Instance != null && DiplomacyManager.Instance.AreAtWar(FactionType.Player, faction);
                    declareWarButton.gameObject.SetActive(!alreadyAtWar);
                }
            }
        }
    }

    public void OnLaunchAllButtonPressed()
    {
        SiloSelection.BeginLaunchVolley();
        SiloSelection firstLauncher = null;
        int totalMissilesFired = 0;

        foreach (SiloSelection pSilo in playerSilos)
        {
            if (pSilo.missileCount <= 0) continue;
            
            int missilesToFire = pSilo.missileCount;
            for (int i = 0; i < missilesToFire; i++)
            {
                if (targetedEnemyCountryId != -1)
                {
                    Vector2 randomOffset = Random.insideUnitCircle * 3f;
                    Vector3 spreadTarget = targetedMapCoordinates + new Vector3(randomOffset.x, 0f, randomOffset.y);
                    pSilo.FireMissileAtTerrain(spreadTarget, targetedEnemyCountryId);
                    if (firstLauncher == null) firstLauncher = pSilo;
                    totalMissilesFired++;
                }
            }
        }

        if (totalMissilesFired > 0)
        {
            SiloSelection.PlayVolleyLaunchSoundOnce(firstLauncher);
        }
        SiloSelection.EndLaunchVolley();

        ResetSelection();
    }

    public void CloseSuperEventPanel()
    {
        if (superEventPanel != null)
        {
            superEventPanel.SetActive(false);
        }
    }
}