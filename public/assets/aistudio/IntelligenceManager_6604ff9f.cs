using System.Collections.Generic;
using System.Text;
using UnityEngine;
using UnityEngine.EventSystems;

/// <summary>
/// Intelligence services (renseignement) for countries that have one in real life.
///
///  - SATELLITE (IMINT) / SIGNALS (SIGINT) / AGENTS (HUMINT) give you REPORTS about a target
///    (numbers are noisy: the better your ratings and spy network, the closer to the truth).
///  - SPY NETWORK per target country (0-100) unlocks deep-cover reports and sabotage.
///  - SABOTAGE can destroy missiles / aircraft / banks, but agents can be caught and the target may declare war.
///  - COUNTER-INTELLIGENCE protects you from foreign agencies (who are active against you when at war).
/// Time runs on the game calendar (GameTimeManager) like the Nuclear Program.
/// </summary>
public class IntelligenceManager : MonoBehaviour
{
    public static IntelligenceManager Instance { get; private set; }

    [Header("Rules")]
    [Tooltip("Chance (when sabotage agents are caught) that the target declares war on you.")]
    [Range(0f, 1f)] public float warWhenCaughtChance = 0.25f;
    public float networkDecayPerDay = 0.05f;
    [Tooltip("Only used if there is no GameTimeManager in the scene.")]
    public float fallbackSecondsPerDay = 1f;

    public int SelectedTarget { get; set; }
    public bool PickingTarget { get; private set; }
    public bool BlocksMapClicks { get { return PickingTarget || Time.frameCount == lastClickFrame; } }

    private readonly Dictionary<int, IntelState> states = new Dictionary<int, IntelState>();
    private ProvinceSelector provinceSelector;
    private Camera cam;
    private bool subscribed;
    private float fallbackTimer;
    private int lastPlayerId = int.MinValue;
    private int lastClickFrame = -10;

    void Awake()
    {
        if (Instance == null) Instance = this;
        SelectedTarget = -1;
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
            SelectedTarget = -1;
            PickingTarget = false;
        }

        if (GameTimeManager.Instance != null)
        {
            if (!subscribed) { GameTimeManager.Instance.OnNewDay += HandleNewDay; subscribed = true; }
        }
        else
        {
            fallbackTimer += Time.deltaTime;
            float step = Mathf.Max(0.05f, fallbackSecondsPerDay);
            while (fallbackTimer >= step) { fallbackTimer -= step; DailyTick(); }
        }

        if (PickingTarget) UpdatePicking();
    }

    private void HandleNewDay(System.DateTime d) { DailyTick(); }

    // =====================================================================
    //  Access
    // =====================================================================

    public bool PlayerHasAgency { get { return IntelRegistry.Get(GameState.SelectedPlayerCountryId) != null; } }

    public IntelAgencyProfile Agency { get { return IntelRegistry.Get(GameState.SelectedPlayerCountryId); } }

    public IntelState State
    {
        get
        {
            int id = GameState.SelectedPlayerCountryId;
            IntelAgencyProfile a = IntelRegistry.Get(id);
            if (a == null) return null;
            IntelState s;
            if (!states.TryGetValue(id, out s)) { s = new IntelState(a); states[id] = s; }
            return s;
        }
    }

    public string GetCountryName(int id)
    {
        if (id == GameState.SelectedPlayerCountryId) return GameState.SelectedPlayerCountryName;
        if (AIManager.Instance != null)
        {
            AICountry ai = AIManager.Instance.GetAICountryById(id);
            if (ai != null && !string.IsNullOrEmpty(ai.profileName)) return ai.profileName;
        }
        NuclearPowerProfile np = NuclearRegistry.Get(id);
        if (np != null) return np.displayName;
        return "Country #" + id;
    }

    // =====================================================================
    //  Picking a target on the map
    // =====================================================================

    public void StartPickTarget() { PickingTarget = true; }
    public void CancelPick() { PickingTarget = false; lastClickFrame = Time.frameCount; }

    private void UpdatePicking()
    {
        if (Input.GetMouseButtonDown(1) || Input.GetKeyDown(KeyCode.Escape)) { CancelPick(); return; }
        if (!Input.GetMouseButtonDown(0)) return;
        if (EventSystem.current != null && EventSystem.current.IsPointerOverGameObject()) return;

        lastClickFrame = Time.frameCount;

        if (cam == null) cam = Camera.main;
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (cam == null || provinceSelector == null) return;

        Collider mapCol = provinceSelector.GetComponent<Collider>();
        RaycastHit[] hits = Physics.RaycastAll(cam.ScreenPointToRay(Input.mousePosition), Mathf.Infinity);
        for (int i = 0; i < hits.Length; i++)
        {
            if (hits[i].collider != mapCol) continue;
            int id = provinceSelector.GetCountryIdAtWorldPoint(hits[i].point);
            if (id >= 0 && id != GameState.SelectedPlayerCountryId)
            {
                SelectedTarget = id;
                PickingTarget = false;
            }
            return;
        }
    }

    // =====================================================================
    //  Operations
    // =====================================================================

    private float RatingFor(IntelOpDef def, IntelAgencyProfile a)
    {
        if (def.type == IntelOpType.Satellite) return a.imint;
        if (def.type == IntelOpType.Signals) return a.sigint;
        return a.humint;
    }

    private int TargetCounterIntel(int targetId)
    {
        IntelAgencyProfile t = IntelRegistry.Get(targetId);
        return t != null ? t.counterIntel : 3;
    }

    public float SuccessChance(IntelOpDef def, int targetId)
    {
        IntelState st = State;
        if (st == null) return 0f;

        float s = def.baseSuccess + RatingFor(def, st.agency) * 0.02f;
        if (def.needsTarget)
        {
            if (def.covert || def.minNetwork > 0f) s += st.Network(targetId) * 0.002f;
            s -= TargetCounterIntel(targetId) * 0.015f;
        }
        return Mathf.Clamp(s, 0.10f, 0.95f);
    }

    public bool CanStartOp(IntelOpDef def, int targetId, out string reason)
    {
        reason = null;
        IntelState st = State;
        if (st == null) { reason = "No intelligence agency"; return false; }
        if (st.ops.Count >= st.agency.maxOps) { reason = "All " + st.agency.maxOps + " operation slots busy"; return false; }

        if (def.needsTarget)
        {
            if (targetId < 0) { reason = "Select a target first"; return false; }
            if (targetId == GameState.SelectedPlayerCountryId) { reason = "Cannot target yourself"; return false; }
        }
        if (st.agency.humint < def.minHumint) { reason = "Need HUMINT " + def.minHumint; return false; }
        if (st.agency.sigint < def.minSigint) { reason = "Need SIGINT " + def.minSigint; return false; }
        if (st.agency.imint  < def.minImint)  { reason = "Need satellites (IMINT " + def.minImint + ")"; return false; }
        if (def.needsTarget && st.Network(targetId) < def.minNetwork) { reason = "Need network " + def.minNetwork.ToString("F0") + "+ (have " + st.Network(targetId).ToString("F0") + ")"; return false; }

        for (int i = 0; i < st.ops.Count; i++)
            if (st.ops[i].type == def.type && st.ops[i].targetId == (def.needsTarget ? targetId : -1)) { reason = "Already running"; return false; }

        if (EconomyManager.Instance == null || EconomyManager.Instance.currentMoney < def.cost) { reason = "Need $" + def.cost.ToString("N0"); return false; }
        return true;
    }

    public bool StartOp(IntelOpDef def, int targetId, out string message)
    {
        if (!CanStartOp(def, targetId, out message)) return false;
        if (!EconomyManager.Instance.TrySpendMoney(def.cost)) { message = "Not enough funds."; return false; }

        IntelState st = State;
        int tid = def.needsTarget ? targetId : -1;
        st.ops.Add(new IntelOperation { type = def.type, targetId = tid, daysLeft = def.days, totalDays = def.days, ideology = (int)PoliticalStabilityManager.IntelIdeology });
        st.Log("Operation started: " + def.name + (tid >= 0 ? " -> " + GetCountryName(tid) : "") + ".");
        message = def.name + " started.";
        return true;
    }

    // =====================================================================
    //  Daily simulation
    // =====================================================================

    private void DailyTick()
    {
        IntelState st = State;
        if (st == null) return;
        st.day++;

        // networks slowly decay without upkeep
        List<int> keys = new List<int>(st.network.Keys);
        for (int i = 0; i < keys.Count; i++)
            st.network[keys[i]] = Mathf.Max(0f, st.network[keys[i]] - networkDecayPerDay);

        // operations
        for (int i = st.ops.Count - 1; i >= 0; i--)
        {
            st.ops[i].daysLeft -= 1f;
            if (st.ops[i].daysLeft <= 0f)
            {
                IntelOperation op = st.ops[i];
                st.ops.RemoveAt(i);
                Resolve(st, op);
            }
        }

        ForeignActivity(st);
    }

    private void Resolve(IntelState st, IntelOperation op)
    {
        IntelOpDef def = IntelRegistry.GetOp(op.type);
        string tname = op.targetId >= 0 ? GetCountryName(op.targetId) : "";
        bool ok = Random.value < SuccessChance(def, op.targetId);

        switch (op.type)
        {
            case IntelOpType.CounterIntel:
                st.counterIntel = Mathf.Min(100f, st.counterIntel + 10f);
                st.Log("<color=#7CFC8A>Counter-intelligence sweep complete: level " + st.counterIntel.ToString("F0") + ".</color>");
                return;

            case IntelOpType.Network:
                if (ok)
                {
                    float v = Mathf.Min(100f, st.Network(op.targetId) + 20f);
                    st.network[op.targetId] = v;
                    st.Log("<color=#7CFC8A>Spy network in " + tname + " expanded to " + v.ToString("F0") + ".</color>");
                }
                else FailedOp(st, def, op, tname, false);
                return;

            case IntelOpType.Satellite:
            case IntelOpType.Signals:
            case IntelOpType.Agents:
                if (ok)
                {
                    IntelReport r = new IntelReport { targetId = op.targetId, type = op.type, day = st.day, text = BuildReport(st, op) };
                    st.reports[IntelState.Key(op.targetId, op.type)] = r;
                    st.Log("<color=#7CFC8A>" + def.name + " on " + tname + " complete - new report available.</color>");
                    Notify("<color=#7CFC8A><b>INTEL:</b> " + def.name + " on " + tname + " complete.</color>");
                }
                else FailedOp(st, def, op, tname, op.type == IntelOpType.Agents);
                return;

            case IntelOpType.Destabilize:
            case IntelOpType.SponsorCoup:
            case IntelOpType.IncitCivilWar:
                if (ok) ApplyPoliticalOp(st, op, tname);
                else FailedOp(st, def, op, tname, true);
                return;

            default: // sabotage
                if (ok) ApplySabotage(st, op, tname);
                else FailedOp(st, def, op, tname, true);
                return;
        }
    }

    private void FailedOp(IntelState st, IntelOpDef def, IntelOperation op, string tname, bool canBeCaught)
    {
        bool caught = canBeCaught && Random.value < 0.6f;
        if (!caught)
        {
            st.Log("<color=#ffb347>" + def.name + " on " + tname + " failed - nothing gained.</color>");
            return;
        }

        float lost = def.covert ? 20f : 10f;
        st.network[op.targetId] = Mathf.Max(0f, st.Network(op.targetId) - lost);
        st.Log("<color=#ff8a8a>" + def.name + " on " + tname + ": AGENTS CAUGHT! Network -" + lost.ToString("F0") + ".</color>");
        Notify("<color=#ff8a8a><b>INTEL:</b> your agents were caught in " + tname + ".</color>");

        if (def.covert && Random.value < warWhenCaughtChance) TargetDeclaresWar(op.targetId, tname, st);
    }

    private void TargetDeclaresWar(int targetId, string tname, IntelState st)
    {
        DiplomacyManager dip = DiplomacyManager.Instance;
        if (dip == null) return;
        int pid = GameState.SelectedPlayerCountryId;
        if (dip.AreAtWar(targetId, pid)) return;

        dip.DeclareWar(targetId, tname, pid, GameState.SelectedPlayerCountryName);
        st.Log("<color=#ff5050><b>INCIDENT: " + tname + " declared war after the sabotage was traced to you!</b></color>");
        Notify("<color=#ff5050><b>" + tname + " declared war on you after the sabotage!</b></color>");
    }


    // ---------------- assets of a country (explicit owner OR listed in its AICountry) ----------------

    private static void AddUnique<T>(List<T> dst, List<T> src) where T : Component
    {
        if (src == null) return;
        for (int i = 0; i < src.Count; i++)
        {
            Object o = src[i];
            if (o == null) continue;
            if (!dst.Contains(src[i])) dst.Add(src[i]);
        }
    }

    private AICountry AIOf(int id) { return AIManager.Instance != null ? AIManager.Instance.GetAICountryById(id) : null; }

    private List<SiloSelection> SilosOf(int id)
    {
        List<SiloSelection> l = new List<SiloSelection>();
        foreach (SiloSelection x in FindObjectsOfType<SiloSelection>()) if (x != null && x.ownerCountryId == id) l.Add(x);
        AICountry ai = AIOf(id); if (ai != null) AddUnique(l, ai.ownedSilos);
        return l;
    }

    private List<AirforceBase> BasesOf(int id)
    {
        List<AirforceBase> l = new List<AirforceBase>();
        foreach (AirforceBase x in FindObjectsOfType<AirforceBase>()) if (x != null && x.ownerCountryId == id) l.Add(x);
        AICountry ai = AIOf(id); if (ai != null) AddUnique(l, ai.ownedAirbases);
        return l;
    }

    private List<AntiDefenseSystem> AdfsOf(int id)
    {
        List<AntiDefenseSystem> l = new List<AntiDefenseSystem>();
        foreach (AntiDefenseSystem x in FindObjectsOfType<AntiDefenseSystem>()) if (x != null && x.ownerCountryId == id) l.Add(x);
        AICountry ai = AIOf(id); if (ai != null) AddUnique(l, ai.ownedADFs);
        return l;
    }

    private List<BankBuilding> BanksOf(int id)
    {
        List<BankBuilding> l = new List<BankBuilding>();
        foreach (BankBuilding x in FindObjectsOfType<BankBuilding>()) if (x != null && x.ownerCountryId == id) l.Add(x);
        AICountry ai = AIOf(id); if (ai != null) AddUnique(l, ai.ownedBanks);
        return l;
    }

    // ---------------- sabotage ----------------

    private void ApplySabotage(IntelState st, IntelOperation op, string tname)
    {
        int tid = op.targetId;
        string result = null;

        if (op.type == IntelOpType.SabotageSilo)
        {
            SiloSelection best = null;
            foreach (SiloSelection s in SilosOf(tid))
                if (s != null && s.missileCount > 0 && (best == null || s.missileCount > best.missileCount)) best = s;
            if (best != null)
            {
                int n = Mathf.Min(best.missileCount, Random.Range(1, 4));
                best.missileCount -= n;
                best.UpdateFloatingText();
                result = n + " missile" + (n > 1 ? "s" : "") + " destroyed in a " + tname + " silo";
            }
        }
        else if (op.type == IntelOpType.SabotageAirbase)
        {
            AirforceBase best = null;
            foreach (AirforceBase b in BasesOf(tid))
                if (b != null && b.planeCount > 0 && (best == null || b.planeCount > best.planeCount)) best = b;
            if (best != null)
            {
                int n = Mathf.Min(best.planeCount, Random.Range(1, 3));
                best.planeCount -= n;
                best.UpdateFloatingText();
                result = n + " aircraft destroyed at a " + tname + " air base";
            }
        }
        else if (op.type == IntelOpType.SabotageBank)
        {
            List<BankBuilding> banks = BanksOf(tid);
            if (banks.Count > 0)
            {
                banks[Random.Range(0, banks.Count)].DestroyBank();
                result = "a " + tname + " bank was blown up";
            }
        }

        if (result == null)
        {
            st.Log("<color=#ffb347>Sabotage in " + tname + ": no suitable targets found.</color>");
            return;
        }

        st.Log("<color=#7CFC8A>SABOTAGE SUCCESS: " + result + ".</color>");
        Notify("<color=#7CFC8A><b>SABOTAGE:</b> " + result + ".</color>");

        // small chance it is traced back to you even though it worked
        if (Random.value < 0.10f) TargetDeclaresWar(tid, tname, st);
    }

    // ---------------- political operations (stability / coup / civil war) ----------------

    private void ApplyPoliticalOp(IntelState st, IntelOperation op, string tname)
    {
        PoliticalStabilityManager psm = PoliticalStabilityManager.Instance;
        if (psm == null) { st.Log("<color=#ffb347>Political operation: the politics system is not in the scene (add PoliticsUI).</color>"); return; }

        bool success;
        string result = psm.ApplyForeignOperation(op.type, op.targetId, (CwIdeology)op.ideology, st.Network(op.targetId), out success);
        if (result == null) return;

        string col = success ? "#7CFC8A" : "#ffb347";
        st.Log("<color=" + col + ">" + IntelRegistry.GetOp(op.type).name + ": " + result + ".</color>");
        Notify("<color=" + col + "><b>INTEL:</b> " + result + ".</color>");

        // a successful covert political operation can be traced back to you
        if (success && Random.value < 0.15f) TargetDeclaresWar(op.targetId, tname, st);
    }

    // ---------------- reports ----------------

    private static string Fmt(int actual, float accuracy)
    {
        if (actual <= 0) return "0";
        if (accuracy >= 0.97f) return actual.ToString();
        int err = Mathf.RoundToInt(actual * (1f - accuracy) * Random.Range(-1f, 1f));
        return "~" + Mathf.Max(0, actual + err);
    }

    private string BuildReport(IntelState st, IntelOperation op)
    {
        int tid = op.targetId;
        StringBuilder sb = new StringBuilder();

        if (op.type == IntelOpType.Satellite)
        {
            float acc = Mathf.Clamp(0.55f + st.agency.imint * 0.045f, 0f, 0.99f);
            int silos = SilosOf(tid).Count, bases = BasesOf(tid).Count, adfs = AdfsOf(tid).Count, banks = BanksOf(tid).Count;

            sb.AppendLine("Missile silos: <b>" + Fmt(silos, acc) + "</b>");
            sb.AppendLine("Air bases: <b>" + Fmt(bases, acc) + "</b>");
            sb.AppendLine("Air-defense sites: <b>" + Fmt(adfs, acc) + "</b>");
            sb.AppendLine("Banks: <b>" + Fmt(banks, acc) + "</b>");
            sb.Append("<size=10><color=#8899aa>Image quality " + Mathf.RoundToInt(acc * 100f) + "%</color></size>");
        }
        else if (op.type == IntelOpType.Signals)
        {
            float acc = Mathf.Clamp(0.5f + st.agency.sigint * 0.045f, 0f, 0.99f);
            int pid = GameState.SelectedPlayerCountryId;
            DiplomacyManager dip = DiplomacyManager.Instance;

            bool warWithYou = dip != null && dip.AreAtWar(tid, pid);
            List<string> enemies = new List<string>();
            if (warWithYou) enemies.Add("YOU");
            if (dip != null && AIManager.Instance != null)
            {
                foreach (AICountry c in AIManager.Instance.aiCountries)
                {
                    if (c == null || c.countryId == tid) continue;
                    if (dip.AreAtWar(tid, c.countryId)) { enemies.Add(c.profileName); if (enemies.Count >= 6) break; }
                }
            }

            int troops = 0;
            foreach (TroopUnit tu in TroopUnit.AllActiveTroops) if (tu != null && tu.ownerCountryId == tid) troops++;

            int inFlight = 0;
            foreach (Missile m in FindObjectsOfType<Missile>()) if (m != null && m.attackerCountryId == tid) inFlight++;

            string threat = warWithYou ? "<color=#ff5050>HIGH</color>" : (enemies.Count > 0 ? "<color=#ffb347>ELEVATED</color>" : "<color=#7CFC8A>LOW</color>");
            sb.AppendLine("At war with: <b>" + (enemies.Count > 0 ? string.Join(", ", enemies.ToArray()) : "nobody") + "</b>");
            sb.AppendLine("Active troops: <b>" + Fmt(troops, acc) + "</b>");
            sb.AppendLine("Missiles in flight (their launches): <b>" + inFlight + "</b>");
            if (PoliticalStabilityManager.Instance != null) sb.AppendLine(PoliticalStabilityManager.Instance.IntelLine(tid, acc));
            sb.Append("Threat level towards you: <b>" + threat + "</b>");
        }
        else // Agents
        {
            float acc = Mathf.Clamp01(0.40f + st.Network(tid) / 100f * 0.5f + st.agency.humint * 0.01f);
            List<SiloSelection> silos = SilosOf(tid);
            silos.Sort((a, b) => b.missileCount.CompareTo(a.missileCount));

            int totalMissiles = 0;
            for (int i = 0; i < silos.Count; i++) totalMissiles += silos[i].missileCount;
            int planes = 0;
            foreach (AirforceBase b in BasesOf(tid)) planes += b.planeCount;

            sb.AppendLine("Missile stockpile: <b>" + Fmt(totalMissiles, acc) + "</b> in " + silos.Count + " silo" + (silos.Count == 1 ? "" : "s"));
            for (int i = 0; i < Mathf.Min(3, silos.Count); i++)
                sb.AppendLine("  Silo Lvl " + silos[i].currentLevel + ": " + Fmt(silos[i].missileCount, acc) + " missiles");
            sb.AppendLine("Aircraft: <b>" + Fmt(planes, acc) + "</b>");

            AICountry ai = AIManager.Instance != null ? AIManager.Instance.GetAICountryById(tid) : null;
            if (ai != null) sb.Append("GDP: <b>$" + ai.gdpInBillions.ToString("N0") + "B</b>   Population: <b>" + (ai.population / 1000000L) + "M</b>");
            sb.Append("\n<size=10><color=#8899aa>Source reliability " + Mathf.RoundToInt(acc * 100f) + "%</color></size>");
        }

        return sb.ToString();
    }

    // =====================================================================
    //  Foreign agencies working against YOU
    // =====================================================================

    private void ForeignActivity(IntelState st)
    {
        int pid = GameState.SelectedPlayerCountryId;
        DiplomacyManager dip = DiplomacyManager.Instance;

        for (int i = 0; i < IntelRegistry.All.Count; i++)
        {
            IntelAgencyProfile a = IntelRegistry.All[i];
            if (a.countryId == pid) continue;

            bool atWar = dip != null && dip.AreAtWar(a.countryId, pid);
            float chance = (atWar ? 0.025f : 0.003f) * (0.5f + a.humint / 10f);
            if (Random.value > chance) continue;

            float success = Mathf.Clamp(0.25f + a.humint * 0.04f - st.counterIntel * 0.004f, 0.05f, 0.85f);
            if (Random.value > success)
            {
                st.Log("<color=#7CFC8A>Counter-intelligence thwarted a " + a.agency + " (" + a.country + ") operation.</color>");
                continue;
            }

            if (!atWar)
            {
                st.Log("<color=#ffb347>Foreign surveillance by " + a.agency + " (" + a.country + ") detected - no damage.</color>");
                continue;
            }

            string loss = SabotagePlayerAsset();
            if (loss == null) { st.Log("<color=#ffb347>" + a.agency + " agents were active in your country but found no targets.</color>"); continue; }

            st.Log("<color=#ff5050><b>" + a.agency + " SABOTAGE: " + loss + "!</b></color>");
            Notify("<color=#ff5050><b>ENEMY SABOTAGE (" + a.agency + "):</b> " + loss + ".</color>");
        }
    }

    private string SabotagePlayerAsset()
    {
        int roll = Random.Range(0, 3);
        for (int attempt = 0; attempt < 3; attempt++)
        {
            int kind = (roll + attempt) % 3;
            if (kind == 0)
            {
                SiloSelection best = null;
                foreach (SiloSelection s in FindObjectsOfType<SiloSelection>())
                    if (s != null && s.IsPlayerOwned && s.missileCount > 0 && (best == null || s.missileCount > best.missileCount)) best = s;
                if (best != null)
                {
                    int n = Mathf.Min(best.missileCount, Random.Range(1, 3));
                    best.missileCount -= n; best.UpdateFloatingText();
                    return n + " of your missiles destroyed in a silo";
                }
            }
            else if (kind == 1)
            {
                AirforceBase best = null;
                foreach (AirforceBase b in FindObjectsOfType<AirforceBase>())
                    if (b != null && b.IsPlayerOwned && b.planeCount > 0 && (best == null || b.planeCount > best.planeCount)) best = b;
                if (best != null)
                {
                    best.planeCount -= 1; best.UpdateFloatingText();
                    return "an aircraft was destroyed at one of your air bases";
                }
            }
            else
            {
                List<BankBuilding> mine = new List<BankBuilding>();
                foreach (BankBuilding k in FindObjectsOfType<BankBuilding>()) if (k != null && k.IsPlayerOwned) mine.Add(k);
                if (mine.Count > 1)   // never wipe your last bank
                {
                    mine[Random.Range(0, mine.Count)].DestroyBank();
                    return "one of your banks was blown up";
                }
            }
        }
        return null;
    }

    private void Notify(string msg)
    {
        if (SelectionManager.Instance != null) SelectionManager.Instance.ShowWarNotification(msg);
    }
}
