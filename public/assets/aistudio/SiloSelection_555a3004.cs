using UnityEngine;
using TMPro;

[RequireComponent(typeof(Collider))]
public class SiloSelection : MonoBehaviour
{
    [Header("Faction & Combat Identification")]
    public FactionType faction;
    public int ownerCountryId;
    public GameObject missilePrefab;
    public Transform launchPoint;

    [Header("Resource Management")]
    public int missileCount = 5;
    public float productionTime = 30f;
    public TextMeshPro floatingText;

    [Tooltip("AI-owned silos keep producing missiles on their own timer (old behaviour).")]
    public bool aiSilosAutoProduce = true;
    [Tooltip("Leave OFF: the player gets missiles only through the Nuclear Production UI.")]
    public bool playerSilosAutoProduce = false;

    [Header("Health & Upgrades")]
    public int currentHealth = 12;
    public int currentLevel = 1;
    public bool isUpgrading = false;
    public float upgradeTimer = 0f;
    public float timeToUpgrade = 12f;

    [Header("Pulse Settings")]
    public float pulseSpeed = 4f;
    public float minOpacity = 0.4f;
    public float maxOpacity = 1.0f;

    [Header("Audio")]
    public AudioClip launchSound;
    public AudioSource launchAudioSource;
    [Range(0f, 1f)] public float launchVolume = 1f;

    private static bool suppressIndividualLaunchSound = false;
    private static bool volleySoundPlayedThisBatch = false;

    private float productionTimer = 0f;
    private bool isSelected = false;
    private Renderer[] siloRenderers;
    private Color[] originalColors;

    public bool IsPlayerOwned => ownerCountryId == GameState.SelectedPlayerCountryId;
    public int MissileCapacity => 4 + currentLevel * 2;

    void Awake()
    {
        if (ownerCountryId <= 0)
        {
            if (faction == FactionType.Player)
            {
                ownerCountryId = Time.timeSinceLevelLoad < 1f
                    ? NuclearRegistry.USA_ID
                    : GameState.SelectedPlayerCountryId;
            }
            else
            {
                int id = NuclearRegistry.CountryIdForFaction(faction);
                if (id >= 0) ownerCountryId = id;
            }
        }

        EnsureLaunchAudioSource();
    }

    private void EnsureLaunchAudioSource()
    {
        if (launchAudioSource == null)
        {
            launchAudioSource = gameObject.AddComponent<AudioSource>();
            launchAudioSource.playOnAwake = false;
            launchAudioSource.spatialBlend = 0f; // 2D so launch audio is always audible
        }
    }

    public static void BeginLaunchVolley()
    {
        suppressIndividualLaunchSound = true;
        volleySoundPlayedThisBatch = false;
    }

    public static void PlayVolleyLaunchSoundOnce(SiloSelection sourceSilo = null)
    {
        if (volleySoundPlayedThisBatch) return;
        volleySoundPlayedThisBatch = true;

        SiloSelection emitter = sourceSilo != null ? sourceSilo : FindObjectOfType<SiloSelection>();
        if (emitter != null)
        {
            emitter.PlayLaunchClipNow();
        }
    }

    public static void EndLaunchVolley()
    {
        suppressIndividualLaunchSound = false;
        volleySoundPlayedThisBatch = false;
    }

    public void PlayLaunchClipNow()
    {
        if (launchSound == null) return;
        EnsureLaunchAudioSource();
        launchAudioSource.PlayOneShot(launchSound, launchVolume);
    }

    public void RefreshOwnership()
    {
        faction = IsPlayerOwned ? FactionType.Player : NuclearRegistry.FactionFor(ownerCountryId);

        if (isSelected && !IsPlayerOwned && SelectionManager.Instance != null)
        {
            Deselect();
        }
        UpdateFloatingText();
    }

    void Start()
    {
        siloRenderers = GetComponentsInChildren<Renderer>();
        originalColors = new Color[siloRenderers.Length];
        for (int i = 0; i < siloRenderers.Length; i++) originalColors[i] = siloRenderers[i].material.color;

        if (launchPoint == null) launchPoint = transform;
        RefreshOwnership();
    }

    void Update()
    {
        bool authoritative = MultiplayerWorldSync.IsAuthoritative(ownerCountryId);

        if (authoritative)
        {
            bool mayAutoProduce = IsPlayerOwned ? playerSilosAutoProduce : aiSilosAutoProduce;
            if (mayAutoProduce)
            {
                productionTimer += Time.deltaTime;
                if (productionTimer >= productionTime)
                {
                    if (missileCount < MissileCapacity) missileCount++;
                    productionTimer = 0f;
                    UpdateFloatingText();
                }
            }
        }

        if (isUpgrading)
        {
            upgradeTimer += Time.deltaTime;
            if (authoritative && upgradeTimer >= timeToUpgrade)
            {
                currentLevel++;
                isUpgrading = false;
                upgradeTimer = 0f;
                UpdateFloatingText();

                if (MultiplayerMissileSync.Instance != null)
                    MultiplayerMissileSync.Instance.NotifySiloState(this);
            }
        }

        if (isSelected && siloRenderers != null)
        {
            float wave = (Mathf.Sin(Time.time * pulseSpeed) + 1f) / 2f;
            float currentAlpha = Mathf.Lerp(minOpacity, maxOpacity, wave);
            for (int i = 0; i < siloRenderers.Length; i++)
            {
                Color pulseColor = originalColors[i];
                pulseColor.a = currentAlpha;
                siloRenderers[i].material.color = pulseColor;
            }
        }
    }

    public void UpdateFloatingText()
    {
        if (floatingText != null)
        {
            floatingText.text = $"ID: {ownerCountryId}\nLvl {currentLevel} [{missileCount}/{MissileCapacity}]";
            floatingText.color = IsPlayerOwned ? Color.green : Color.red;
        }
    }

    void OnMouseDown()
    {
        if (SelectionManager.Instance != null) SelectionManager.Instance.HandleSiloClick(this);
    }

    public void StartUpgrade()
    {
        if (currentLevel < 4 && !isUpgrading)
        {
            isUpgrading = true;
            upgradeTimer = 0f;
            if (MultiplayerMissileSync.Instance != null)
                MultiplayerMissileSync.Instance.NotifySiloState(this);
        }
    }

    public void FireMissileAtStructure(Transform target, int enemyCountryId)
    {
        if (!MultiplayerWorldSync.IsAuthoritative(ownerCountryId)) return;

        if (!suppressIndividualLaunchSound)
            PlayLaunchClipNow();

        GameObject m = Instantiate(missilePrefab, transform.position, Quaternion.identity);
        Missile script = m.GetComponent<Missile>();
        int dmg = GetDamageOutput();
        int seq = MultiplayerMissileSync.Instance != null ? MultiplayerMissileSync.Instance.AllocateLaunchSeq() : 0;
        script.networkLaunchSeq = seq;
        script.LaunchAtStructure(target, this.ownerCountryId, enemyCountryId, dmg, this.faction);

        missileCount--;
        UpdateFloatingText();
        if (SelectionManager.Instance != null) SelectionManager.Instance.UpdateUI();

        if (MultiplayerMissileSync.Instance != null)
            MultiplayerMissileSync.Instance.NotifyMissileLaunch(
                transform.position, ownerCountryId, seq, true, target.position, enemyCountryId, dmg, (int)faction, missileCount);
    }

    public void FireMissileAtTerrain(Vector3 targetPoint, int enemyCountryId)
    {
        if (!MultiplayerWorldSync.IsAuthoritative(ownerCountryId)) return;

        if (!suppressIndividualLaunchSound)
            PlayLaunchClipNow();

        GameObject m = Instantiate(missilePrefab, transform.position, Quaternion.identity);
        Missile script = m.GetComponent<Missile>();
        int dmg = GetDamageOutput();
        int seq = MultiplayerMissileSync.Instance != null ? MultiplayerMissileSync.Instance.AllocateLaunchSeq() : 0;
        script.networkLaunchSeq = seq;
        script.LaunchAtTerrain(targetPoint, this.ownerCountryId, enemyCountryId, dmg, this.faction);

        missileCount--;
        UpdateFloatingText();
        if (SelectionManager.Instance != null) SelectionManager.Instance.UpdateUI();

        if (MultiplayerMissileSync.Instance != null)
            MultiplayerMissileSync.Instance.NotifyMissileLaunch(
                transform.position, ownerCountryId, seq, false, targetPoint, enemyCountryId, dmg, (int)faction, missileCount);
    }

    private int GetDamageOutput()
    {
        if (currentLevel == 2) return 4;
        if (currentLevel == 3) return 6;
        if (currentLevel == 4) return 12;
        return 3;
    }

    public void TakeDamage(int damage, int attackerId)
    {
        currentHealth -= damage;

        if (!IsPlayerOwned && attackerId >= 0 && DiplomacyManager.Instance != null &&
            !DiplomacyManager.Instance.AreAtWar(ownerCountryId, attackerId))
        {
            string defenderName = NuclearMultiplayerManager.Instance != null
                ? NuclearMultiplayerManager.Instance.GetCountryName(ownerCountryId)
                : faction.ToString();
            string attackerName = NuclearMultiplayerManager.Instance != null
                ? NuclearMultiplayerManager.Instance.GetCountryName(attackerId)
                : $"Country #{attackerId}";
            DiplomacyManager.Instance.DeclareWar(ownerCountryId, defenderName, attackerId, attackerName);
        }

        if (!IsPlayerOwned && AIManager.Instance != null && MultiplayerWorldSync.AiRunsHere(ownerCountryId))
        {
            AICountry myAI = AIManager.Instance.GetAICountryById(ownerCountryId);
            if (myAI != null) myAI.currentAttackTimer = 0f;
        }

        if (currentHealth <= 0) DestroySilo(attackerId);
    }

    public void Select() { isSelected = true; }
    public void Deselect()
    {
        isSelected = false;
        if (siloRenderers == null) return;
        for (int i = 0; i < siloRenderers.Length; i++) siloRenderers[i].material.color = originalColors[i];
    }

    public void DestroySilo(int killerCountryId)
    {
        if (MultiplayerMissileSync.Instance != null && !MultiplayerMissileSync.IsApplyingRemote)
            MultiplayerMissileSync.Instance.NotifySiloDestroyed(transform.position, ownerCountryId, killerCountryId);

        if (SelectionManager.Instance != null) SelectionManager.Instance.HandleSiloDestroyed(this);
        Destroy(gameObject);
    }

    public void TakeDamage(int damage)
    {
        TakeDamage(damage, -1);
    }
}