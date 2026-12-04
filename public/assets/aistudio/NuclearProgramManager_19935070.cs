using System.Collections.Generic;
using UnityEngine;

public class NuclearProgramManager : MonoBehaviour
{
    public static NuclearProgramManager Instance { get; private set; }

    [System.Serializable]
    public class PhotoEntry { public int countryId; public Sprite sprite; }

    [Header("ICBM photos")]
    public List<PhotoEntry> photoOverrides = new List<PhotoEntry>();

    [Header("Clock")]
    public float fallbackSecondsPerDay = 1f;

    public struct CapacityInfo
    {
        public int silos, stored, capacity;
        public int Free { get { return Mathf.Max(0, capacity - stored); } }
    }

    private readonly Dictionary<int, NuclearProgram> programs = new Dictionary<int, NuclearProgram>();
    private readonly Dictionary<int, Sprite> photoCache = new Dictionary<int, Sprite>();

    private bool subscribed;
    private float fallbackTimer;
    private int lastPlayerId = int.MinValue;

    private CapacityInfo cachedCapacity;
    private int cachedCapacityCountry = -999;
    private float nextCapacityRefresh;

    void Awake()
    {
        if (Instance == null) Instance = this;
    }

    void Start()
    {
        Invoke(nameof(SyncSiloOwnership), 0.5f);
    }

    void OnDestroy()
    {
        if (subscribed && GameTimeManager.Instance != null) GameTimeManager.Instance.OnNewDay -= HandleNewDay;
        if (Instance == this) Instance = null;
    }

    void Update()
    {
        int pid = GameState.SelectedPlayerCountryId;
        if (pid != lastPlayerId)
        {
            lastPlayerId = pid;
            SyncSiloOwnership();
        }

        if (GameTimeManager.Instance != null)
        {
            if (!subscribed)
            {
                GameTimeManager.Instance.OnNewDay += HandleNewDay;
                subscribed = true;
            }
        }
        else
        {
            fallbackTimer += Time.deltaTime;
            float step = Mathf.Max(0.05f, fallbackSecondsPerDay);
            while (fallbackTimer >= step) { fallbackTimer -= step; AdvanceDay(); }
        }
    }

    private void HandleNewDay(System.DateTime date) { AdvanceDay(); }

    public bool PlayerIsNuclear { get { return NuclearRegistry.IsNuclear(GameState.SelectedPlayerCountryId); } }
    public NuclearProgram PlayerProgram { get { return GetProgram(GameState.SelectedPlayerCountryId); } }

    public NuclearProgram GetProgram(int countryId)
    {
        NuclearPowerProfile prof = NuclearRegistry.Get(countryId);
        if (prof == null) return null;
        NuclearProgram p;
        if (!programs.TryGetValue(countryId, out p))
        {
            p = new NuclearProgram(prof);
            programs[countryId] = p;
        }
        return p;
    }

    public Sprite GetPhoto(int countryId)
    {
        Sprite cached;
        if (photoCache.TryGetValue(countryId, out cached) && cached != null) return cached;

        for (int i = 0; i < photoOverrides.Count; i++)
        {
            if (photoOverrides[i] != null && photoOverrides[i].countryId == countryId && photoOverrides[i].sprite != null)
            {
                photoCache[countryId] = photoOverrides[i].sprite;
                return photoOverrides[i].sprite;
            }
        }

        NuclearPowerProfile prof = NuclearRegistry.Get(countryId);
        if (prof == null) return null;

        string path = "NuclearICBM/" + prof.photoKey;
        Sprite s = Resources.Load<Sprite>(path);
        if (s == null)
        {
            Texture2D tex = Resources.Load<Texture2D>(path);
            if (tex != null) s = Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f), 100f);
        }
        if (s != null) photoCache[countryId] = s;
        return s;
    }

    public CapacityInfo GetCapacity(int countryId, bool forceRefresh)
    {
        if (!forceRefresh && cachedCapacityCountry == countryId && Time.unscaledTime < nextCapacityRefresh)
            return cachedCapacity;

        CapacityInfo info = new CapacityInfo();
        SiloSelection[] all = FindObjectsOfType<SiloSelection>();
        for (int i = 0; i < all.Length; i++)
        {
            SiloSelection s = all[i];
            if (s == null || s.ownerCountryId != countryId) continue;
            info.silos++;
            info.stored += s.missileCount;
            info.capacity += s.MissileCapacity;
        }
        cachedCapacity = info;
        cachedCapacityCountry = countryId;
        nextCapacityRefresh = Time.unscaledTime + 0.4f;
        return info;
    }

    public bool CanOrder(int batch, out string reason)
    {
        reason = null;
        NuclearProgram p = PlayerProgram;
        if (p == null) { reason = "Your nation has no nuclear program."; return false; }
        if (p.orders.Count >= NuclearBalance.MaxQueue) { reason = "The production queue is full."; return false; }

        CapacityInfo cap = GetCapacity(p.profile.countryId, false);
        if (cap.silos == 0) { reason = "You have no operational missile silo."; return false; }

        int free = cap.Free - p.InFlightMissiles;
        if (free < batch) { reason = "Not enough silo space (" + Mathf.Max(0, free) + " free). Upgrade or build silos."; return false; }

        float cost = NuclearBalance.CostPerMissile * batch;
        if (p.funds < cost) { reason = "Insufficient funds: need $" + cost.ToString("F2") + "B."; return false; }
        return true;
    }

    public bool PlaceOrder(int batch, out string message)
    {
        if (!CanOrder(batch, out message)) return false;

        NuclearProgram p = PlayerProgram;
        p.funds -= NuclearBalance.CostPerMissile * batch;

        NuclearOrder o = new NuclearOrder
        {
            id = p.NextOrderId(),
            batch = batch,
            stage = NuclearStage.AwaitingMaterial,
            fissileNeeded = NuclearBalance.FissilePerMissile * batch
        };
        p.orders.Add(o);
        p.Log("Order #" + o.id + " placed: " + batch + " x " + p.profile.icbmName + ".");
        message = "Order #" + o.id + " placed (" + batch + " missile" + (batch > 1 ? "s" : "") + ").";
        return true;
    }

    public float EnrichUpgradeCost(NuclearProgram p) { return NuclearBalance.EnrichUpgradeBaseCost * p.enrichLevel; }
    public float LineUpgradeCost(NuclearProgram p)   { return NuclearBalance.LineUpgradeBaseCost * p.lines; }

    public bool CanUpgradeEnrichment(out string reason)
    {
        reason = null;
        NuclearProgram p = PlayerProgram;
        if (p == null) { reason = "No program."; return false; }
        if (p.enrichProject.active) { reason = "Project already in progress."; return false; }
        if (p.enrichLevel >= NuclearBalance.MaxEnrichLevel) { reason = "Maximum enrichment capacity reached."; return false; }
        if (p.funds < EnrichUpgradeCost(p)) { reason = "Need $" + EnrichUpgradeCost(p).ToString("F2") + "B."; return false; }
        return true;
    }

    public bool UpgradeEnrichment(out string message)
    {
        if (!CanUpgradeEnrichment(out message)) return false;
        NuclearProgram p = PlayerProgram;
        p.funds -= EnrichUpgradeCost(p);
        p.enrichProject.active = true;
        p.enrichProject.daysLeft = p.enrichProject.totalDays = NuclearBalance.EnrichUpgradeDays;
        p.Log("Enrichment expansion started (" + NuclearBalance.EnrichUpgradeDays + " days).");
        message = "Enrichment expansion started.";
        return true;
    }

    public bool CanUpgradeLines(out string reason)
    {
        reason = null;
        NuclearProgram p = PlayerProgram;
        if (p == null) { reason = "No program."; return false; }
        if (p.lineProject.active) { reason = "Project already in progress."; return false; }
        if (p.lines >= NuclearBalance.MaxLines) { reason = "Maximum production lines reached."; return false; }
        if (p.funds < LineUpgradeCost(p)) { reason = "Need $" + LineUpgradeCost(p).ToString("F2") + "B."; return false; }
        return true;
    }

    public bool UpgradeLines(out string message)
    {
        if (!CanUpgradeLines(out message)) return false;
        NuclearProgram p = PlayerProgram;
        p.funds -= LineUpgradeCost(p);
        p.lineProject.active = true;
        p.lineProject.daysLeft = p.lineProject.totalDays = NuclearBalance.LineUpgradeDays;
        p.Log("New assembly line under construction (" + NuclearBalance.LineUpgradeDays + " days).");
        message = "Assembly line construction started.";
        return true;
    }

    private void AdvanceDay()
    {
        NuclearProgram p = PlayerProgram;
        if (p == null) return;
        TickProgram(p);
    }

    private void TickProgram(NuclearProgram p)
    {
        p.dayCount++;
        p.fissile += p.FissilePerDay;
        p.funds += p.profile.fundsPerDay;

        TickProject(p.enrichProject, () => { p.enrichLevel++; p.Log("Enrichment capacity increased to level " + p.enrichLevel + "."); });
        TickProject(p.lineProject,   () => { p.lines++; p.Log("New assembly line online (" + p.lines + " lines)."); });

        int busy = p.BusyLines;
        bool queueBlocked = false;

        for (int i = 0; i < p.orders.Count; i++)
        {
            NuclearOrder o = p.orders[i];
            switch (o.stage)
            {
                case NuclearStage.AwaitingMaterial:
                    if (queueBlocked) break;
                    if (busy >= p.lines || p.fissile < o.fissileNeeded) { queueBlocked = true; break; }
                    p.fissile -= o.fissileNeeded;
                    busy++;
                    BeginStage(p, o, NuclearStage.Fabrication);
                    p.Log("Order #" + o.id + ": " + o.fissileNeeded.ToString("F0") + " u of material allocated, fabrication started.");
                    break;

                case NuclearStage.Fabrication:
                case NuclearStage.Assembly:
                case NuclearStage.Integration:
                    o.daysLeft -= 1f;
                    if (o.daysLeft <= 0f) FinishStage(p, o);
                    break;

                case NuclearStage.AwaitingSilo:
                    TryDeliver(p, o);
                    break;
            }
        }

        p.orders.RemoveAll(x => x.stage == NuclearStage.Delivered);
    }

    private void TickProject(NuclearProject proj, System.Action onDone)
    {
        if (!proj.active) return;
        proj.daysLeft -= 1f;
        if (proj.daysLeft <= 0f) { proj.active = false; onDone(); }
    }

    private void BeginStage(NuclearProgram p, NuclearOrder o, NuclearStage stage)
    {
        o.stage = stage;
        o.daysLeft = o.stageTotalDays = p.StageDays(stage, o.batch);
    }

    private void FinishStage(NuclearProgram p, NuclearOrder o)
    {
        if (o.setbacks < NuclearBalance.MaxSetbacksPerOrder && Random.value < NuclearBalance.SetbackChance)
        {
            o.setbacks++;
            int extra = Random.Range(5, 12);
            o.daysLeft = extra;
            o.stageTotalDays += extra;
            p.Log("<color=#ffb347>Order #" + o.id + ": quality-control failure during " + NuclearProgram.StageName(o.stage).ToLower() + " (+" + extra + " days).</color>");
            return;
        }

        switch (o.stage)
        {
            case NuclearStage.Fabrication: BeginStage(p, o, NuclearStage.Assembly); break;
            case NuclearStage.Assembly:    BeginStage(p, o, NuclearStage.Integration); break;
            case NuclearStage.Integration:
                o.stage = NuclearStage.AwaitingSilo;
                o.daysLeft = 0f;
                TryDeliver(p, o);
                break;
        }
    }

    private void TryDeliver(NuclearProgram p, NuclearOrder o)
    {
        List<SiloSelection> mine = new List<SiloSelection>();
        SiloSelection[] all = FindObjectsOfType<SiloSelection>();
        for (int i = 0; i < all.Length; i++)
            if (all[i] != null && all[i].ownerCountryId == p.profile.countryId) mine.Add(all[i]);

        mine.Sort((a, b) => (b.MissileCapacity - b.missileCount).CompareTo(a.MissileCapacity - a.missileCount));

        int placed = 0;
        for (int i = 0; i < mine.Count && o.Remaining > 0; i++)
        {
            int free = mine[i].MissileCapacity - mine[i].missileCount;
            if (free <= 0) continue;
            int n = Mathf.Min(free, o.Remaining);
            mine[i].missileCount += n;
            mine[i].UpdateFloatingText();
            o.delivered += n;
            placed += n;
        }

        if (placed > 0 && SelectionManager.Instance != null) SelectionManager.Instance.UpdateUI();

        if (o.Remaining <= 0)
        {
            o.stage = NuclearStage.Delivered;
            p.totalDelivered += o.batch;
            p.Log("<color=#7CFC8A>Order #" + o.id + " complete: " + o.batch + " x " + p.profile.icbmName + " delivered to silos.</color>");
            if (SelectionManager.Instance != null)
                SelectionManager.Instance.ShowWarNotification("<color=green><b>NUCLEAR PRODUCTION:</b> " + o.batch + " x " + p.profile.icbmName + " delivered.</color>");
        }
        else
        {
            o.stage = NuclearStage.AwaitingSilo;
            if (placed == 0 && p.dayCount % 10 == 0)
                p.Log("<color=#ffb347>Order #" + o.id + ": finished but no silo has free space.</color>");
        }
    }

    public void SyncSiloOwnership()
    {
        int playerId = GameState.SelectedPlayerCountryId;

        SiloSelection[] all = FindObjectsOfType<SiloSelection>();
        for (int i = 0; i < all.Length; i++) if (all[i] != null) all[i].RefreshOwnership();

        AIManager ai = AIManager.Instance;
        if (ai == null) return;

        for (int i = 0; i < NuclearRegistry.All.Count; i++)
        {
            NuclearPowerProfile prof = NuclearRegistry.All[i];
            if (prof.countryId == playerId) continue;

            // Never turn another connected human player's nation back into an AI country!
            if (MultiplayerCountryAssigner.IsMultiplayerSession &&
                MultiplayerCountryAssigner.HumanControlledCountryIds.Contains(prof.countryId))
                continue;

            if (ai.GetAICountryById(prof.countryId) != null) continue;

            AICountry created = new AICountry
            {
                countryId = prof.countryId,
                profileName = prof.displayName,
                faction = prof.faction,
                population = prof.population,
                gdpInBillions = prof.gdpBillions
            };
            created.currentAttackTimer  = Random.Range(5f, created.attackCooldown);
            created.currentUpgradeTimer = Random.Range(20f, created.upgradeCooldown);
            created.currentTroopTimer   = Random.Range(10f, created.troopSpawnCooldown);
            created.buildCooldown = ai.GetDynamicBuildInterval(created);
            created.currentBuildTimer = created.buildCooldown;
            ai.aiCountries.Add(created);
        }

        for (int i = 0; i < ai.aiCountries.Count; i++)
        {
            AICountry c = ai.aiCountries[i];
            if (c == null) continue;
            c.faction = NuclearRegistry.FactionFor(c.countryId);
        }

        ai.playerSilos.Clear();
        for (int i = 0; i < ai.aiCountries.Count; i++)
        {
            if (ai.aiCountries[i].ownedSilos == null) ai.aiCountries[i].ownedSilos = new List<SiloSelection>();
            ai.aiCountries[i].ownedSilos.Clear();
        }

        for (int i = 0; i < all.Length; i++)
        {
            SiloSelection s = all[i];
            if (s == null) continue;
            if (s.ownerCountryId == playerId) { ai.playerSilos.Add(s); continue; }
            AICountry owner = ai.GetAICountryById(s.ownerCountryId);
            if (owner != null) owner.ownedSilos.Add(s);
        }
    }
}