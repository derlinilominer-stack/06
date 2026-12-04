using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// Internal politics for EVERY country (player + AI):
///  - STABILITY (stored in PoliticsManager, so your focuses / decisions keep working) drifts toward a target made of
///    wars, popular dissent, foreign agitation, martial law and (for you) bankruptcy.
///  - POPULAR SUPPORT per ideology (sums to 100). Unrest makes people leave the government; propaganda moves support.
///  - COUP D'ETAT: small chance of success; a failed coup can turn into a civil war.
///  - CIVIL WAR: started on purpose, by a failed coup, by a foreign agency, or when stability collapses.
///    The more support an ideology has, the more territory and troops it gets (see ProvinceSelector.TriggerCivilWar).
///  - Foreign operations (Intelligence): stir unrest, sponsor a coup, incite a civil war in another country.
/// </summary>
public class PoliticalStabilityManager : MonoBehaviour
{
    public static PoliticalStabilityManager Instance { get; private set; }

    /// <summary>Ideology used by the political intelligence operations (set by PoliticsUI).</summary>
    public static CwIdeology IntelIdeology = CwIdeology.Communist;

    [Tooltip("Show world news when an AI country has a coup or a civil war.")]
    public bool worldNews = true;
    [Tooltip("Only used if there is no GameTimeManager in the scene.")]
    public float fallbackSecondsPerDay = 1f;

    public List<string> PlayerLog { get { return playerLog; } }

    private readonly Dictionary<int, PoliticalState> states = new Dictionary<int, PoliticalState>();
    private readonly List<string> playerLog = new List<string>();
    private readonly List<int> tickIds = new List<int>();
    private int lastAiCount = -1;
    private int lastPlayerId = int.MinValue;
    private int dayCounter;
    private bool subscribed;
    private bool cwSubscribed;
    private float fallbackTimer;
    private ProvinceSelector prov;

    private enum CoupResult { Success, Failed, CivilWar }

    void Awake()
    {
        if (Instance == null) Instance = this;
        else if (Instance != this) Destroy(gameObject);
    }

    void OnDestroy()
    {
        if (subscribed && GameTimeManager.Instance != null) GameTimeManager.Instance.OnNewDay -= HandleNewDay;
        if (cwSubscribed && CivilWarManager.Instance != null) CivilWarManager.Instance.OnCivilWarResolved -= HandleCivilWarResolved;
        if (Instance == this) Instance = null;
    }

    void Update()
    {
        if (!cwSubscribed && CivilWarManager.Instance != null)
        {
            CivilWarManager.Instance.OnCivilWarResolved += HandleCivilWarResolved;
            cwSubscribed = true;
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
    }

    private void HandleNewDay(System.DateTime d) { DailyTick(); }

    // =====================================================================
    //  Access / creation
    // =====================================================================

    private int PlayerId { get { return GameState.SelectedPlayerCountryId; } }
    private PoliticsManager.CountryPoliticsData Pol(int id) { return PoliticsManager.Instance.GetData(id); }

    public PoliticalState GetState(int id)
    {
        PoliticalState s;
        if (!states.TryGetValue(id, out s)) { s = NewState(id, DefaultGovernment(id)); states[id] = s; }
        return s;
    }

    public float Stability(int id) { return Pol(id).stability; }

    /// <summary>Edit this table to match your countries.json ids.</summary>
    public static CwIdeology DefaultGovernment(int id)
    {
        switch (id)
        {
            case 58: case 59: case 151: return CwIdeology.Communist;             // China, N.Korea, Cuba
            case 35: case 28: case 41: case 24: case 48: return CwIdeology.Neutrality; // Russia, Belarus, Iran, Turkey, Egypt
            case 47: case 49: return CwIdeology.Monarchist;                      // Saudi Arabia, UAE
            default: return CwIdeology.Democratic;
        }
    }

    private PoliticalState NewState(int id, CwIdeology gov)
    {
        PoliticalState s = new PoliticalState { countryId = id, government = gov };
        System.Random r = new System.Random(id * 7919 + 17);
        float govShare = 52f + (float)r.NextDouble() * 18f;
        float rest = 100f - govShare;
        float floor = PoliticalBalance.SupportFloor;

        float[] w = new float[PoliticalRegistry.Count];
        float sum = 0f;
        for (int i = 0; i < w.Length; i++)
        {
            if (i == (int)gov) continue;
            w[i] = 0.2f + (float)r.NextDouble();
            sum += w[i];
        }
        for (int i = 0; i < w.Length; i++)
            s.support[i] = (i == (int)gov) ? govShare : floor + (rest - 4f * floor) * w[i] / Mathf.Max(0.001f, sum);
        return s;
    }

    public string CountryName(int id)
    {
        if (id == PlayerId && !string.IsNullOrEmpty(GameState.SelectedPlayerCountryName)) return GameState.SelectedPlayerCountryName;
        if (IntelligenceManager.Instance != null) return IntelligenceManager.Instance.GetCountryName(id);
        return "Country #" + id;
    }

    // =====================================================================
    //  Daily simulation
    // =====================================================================

    private void RefreshTickIds()
    {
        int aiCount = (AIManager.Instance != null && AIManager.Instance.aiCountries != null) ? AIManager.Instance.aiCountries.Count : 0;
        if (aiCount == lastAiCount && PlayerId == lastPlayerId) return;
        lastAiCount = aiCount; lastPlayerId = PlayerId;

        tickIds.Clear();
        HashSet<int> seen = new HashSet<int>();
        if (PlayerId >= 0) { tickIds.Add(PlayerId); seen.Add(PlayerId); }
        if (AIManager.Instance != null && AIManager.Instance.aiCountries != null)
        {
            foreach (AICountry c in AIManager.Instance.aiCountries)
            {
                if (c == null || c.countryId < 0 || c.countryId >= 8000) continue;   // 8000+ = civil war factions
                if (seen.Add(c.countryId)) tickIds.Add(c.countryId);
            }
        }
    }

    private void DailyTick()
    {
        dayCounter++;
        RefreshTickIds();
        for (int i = 0; i < tickIds.Count; i++)
        {
            int id = tickIds[i];
            bool isPlayer = id == PlayerId;
            if (!isPlayer && (dayCounter + id) % PoliticalBalance.AiTickInterval != 0) continue;
            Tick(GetState(id), isPlayer ? 1f : PoliticalBalance.AiTickInterval, isPlayer);
        }
        // faction states created by civil wars (the player may be playing one of them)
        if (PlayerId >= 8000 && !tickIds.Contains(PlayerId)) Tick(GetState(PlayerId), 1f, true);
    }

    private int CountWars(int id)
    {
        DiplomacyManager dip = DiplomacyManager.Instance;
        if (dip == null || AIManager.Instance == null || AIManager.Instance.aiCountries == null) return 0;
        int n = 0;
        foreach (AICountry c in AIManager.Instance.aiCountries)
        {
            if (c == null || c.countryId == id || c.countryId >= 8000) continue;
            if (dip.AreAtWar(id, c.countryId)) n++;
        }
        return n;
    }

    private void Tick(PoliticalState s, float dt, bool isPlayer)
    {
        PoliticsManager.CountryPoliticsData pol = Pol(s.countryId);
        int g = (int)s.government;

        s.civilWarCooldown = Mathf.Max(0f, s.civilWarCooldown - dt);
        s.coupCooldown = Mathf.Max(0f, s.coupCooldown - dt);

        // ---------- stability target ----------
        s.wars = CountWars(s.countryId);
        float opposition = 100f - s.support[g];
        float target = PoliticalBalance.BaseStability
            - Mathf.Min(PoliticalBalance.MaxWarPenalty, s.wars * PoliticalBalance.WarPenalty) * Mathf.Clamp(1.3f - pol.warSupport, 0.3f, 1.3f)
            - opposition / 100f * PoliticalBalance.DissentWeight
            - s.foreignAgitation / 100f * PoliticalBalance.AgitationWeight
            + (s.martialLaw > 0f ? PoliticalBalance.MartialLawBonus : 0f);
        if (isPlayer && EconomyManager.Instance != null && EconomyManager.Instance.currentMoney < 0f) target -= 0.10f;
        target = Mathf.Clamp01(target);

        float maxStep = PoliticalBalance.DriftPerDay * dt;
        pol.stability = Mathf.Clamp01(pol.stability + Mathf.Clamp(target - pol.stability, -maxStep, maxStep));

        // ---------- the people follow the mood ----------
        float pressure = PoliticalBalance.SupportNeutralStab - pol.stability;          // + = unrest
        float amount = pressure * PoliticalBalance.SupportDriftPerDay * dt;
        if (amount > 0f && s.martialLaw > 0f) amount *= 0.25f;
        Shift(s.support, g, -amount);                                                    // + amount: government loses support

        s.foreignAgitation = Mathf.Max(0f, s.foreignAgitation - 0.8f * dt);

        if (s.martialLaw > 0f)
        {
            s.martialLaw -= dt;
            if (s.martialLaw <= 0f)
            {
                s.martialLaw = 0f;
                pol.stability = Mathf.Clamp01(pol.stability - 0.06f);
                if (isPlayer) PlayerNote("<color=#ffb347>Martial law lifted - resentment lingers (stability -6%).</color>");
            }
        }

        // ---------- propaganda ----------
        for (int i = s.campaigns.Count - 1; i >= 0; i--)
        {
            PropagandaCampaign c = s.campaigns[i];
            PropagandaDef def = PoliticalRegistry.Propaganda[c.def];
            bool forGov = c.ideology == s.government;
            float eff = forGov ? 1f : (1f + Mathf.Max(0f, PoliticalBalance.SupportNeutralStab - pol.stability) * 1.2f) * (s.martialLaw > 0f ? 0.4f : 1f);
            float gain = def.perDay * eff * dt;
            Shift(s.support, (int)c.ideology, gain);
            if (forGov) pol.stability = Mathf.Clamp01(pol.stability + gain * 0.01f);

            c.daysLeft -= dt;
            if (c.daysLeft <= 0f)
            {
                s.campaigns.RemoveAt(i);
                if (isPlayer) PlayerNote("<color=#7CFC8A>Propaganda campaign finished: " + PoliticalRegistry.Info(c.ideology).name + ".</color>");
            }
        }

        if (!isPlayer) AiBehaviour(s, pol, dt);

        // ---------- collapse -> civil war ----------
        if (pol.stability < PoliticalBalance.CivilWarStability) s.lowStabilityDays += dt;
        else s.lowStabilityDays = Mathf.Max(0f, s.lowStabilityDays - 2f * dt);

        if (isPlayer) PlayerWarnings(s, pol);

        if (s.civilWarCooldown <= 0f && s.lowStabilityDays >= PoliticalBalance.CivilWarDaysNeeded)
        {
            int top = TopOpposition(s);
            if (s.support[top] >= PoliticalBalance.CivilWarMinSupport && Random.value < 1f - Mathf.Pow(1f - PoliticalBalance.CivilWarDailyChance, dt))
            {
                StartCivilWar(s.countryId, null, true);
            }
        }
    }

    private void AiBehaviour(PoliticalState s, PoliticsManager.CountryPoliticsData pol, float dt)
    {
        int g = (int)s.government;
        int top = TopOpposition(s);

        // opposition propaganda when the country is shaky
        if (pol.stability < 0.60f && s.campaigns.Count < PoliticalBalance.MaxCampaigns && Random.value < 0.02f * dt)
            s.campaigns.Add(new PropagandaCampaign { ideology = (CwIdeology)top, def = 1, daysLeft = PoliticalRegistry.Propaganda[1].days, totalDays = PoliticalRegistry.Propaganda[1].days });

        // government answers with loyalty propaganda or martial law
        if (pol.stability < 0.50f && s.campaigns.Count < PoliticalBalance.MaxCampaigns && Random.value < 0.02f * dt)
            s.campaigns.Add(new PropagandaCampaign { ideology = s.government, def = 1, daysLeft = PoliticalRegistry.Propaganda[1].days, totalDays = PoliticalRegistry.Propaganda[1].days });
        if (pol.stability < 0.35f && s.martialLaw <= 0f && Random.value < 0.10f * dt) s.martialLaw = PoliticalBalance.MartialLawDays;

        // a strong opposition may try a coup
        if (s.coupCooldown <= 0f && pol.stability < 0.35f && s.support[top] >= 22f && Random.value < 1f - Mathf.Pow(1f - 0.01f, dt))
        {
            string text;
            DoCoup(s.countryId, (CwIdeology)top, 0f, out text);
        }
    }

    private void PlayerWarnings(PoliticalState s, PoliticsManager.CountryPoliticsData pol)
    {
        int level = 0;
        if (pol.stability < 0.40f) level = 1;
        if (pol.stability < 0.28f) level = 2;
        if (s.lowStabilityDays >= 6f) level = 3;
        if (pol.stability > 0.45f) { s.warnLevel = 0; return; }
        if (level <= s.warnLevel) return;
        s.warnLevel = level;

        if (level == 1) PlayerNote("<color=#ffb347><b>UNREST:</b> protests are spreading (stability " + Mathf.RoundToInt(pol.stability * 100f) + "%).</color>", true);
        else if (level == 2) PlayerNote("<color=#ff8a5a><b>RIOTS:</b> the government is losing control! Act now.</color>", true);
        else PlayerNote("<color=#ff5050><b>CIVIL WAR IMMINENT:</b> about " + Mathf.CeilToInt(Mathf.Max(0f, PoliticalBalance.CivilWarDaysNeeded - s.lowStabilityDays)) + " days left to restore order!</color>", true);
    }

    // =====================================================================
    //  Support helpers
    // =====================================================================

    private int TopOpposition(PoliticalState s)
    {
        int best = -1;
        for (int i = 0; i < s.support.Length; i++)
        {
            if (i == (int)s.government) continue;
            if (best < 0 || s.support[i] > s.support[best]) best = i;
        }
        return best;
    }

    /// <summary>amount &gt; 0: target gains it from the others (in proportion to their size). amount &lt; 0: target loses it to the others.</summary>
    private static void Shift(float[] s, int target, float amount)
    {
        float floor = PoliticalBalance.SupportFloor;
        if (amount > 0f)
        {
            float pool = 0f;
            for (int i = 0; i < s.Length; i++) if (i != target) pool += Mathf.Max(0f, s[i] - floor);
            if (pool <= 0.001f) return;
            float take = Mathf.Min(amount, pool);
            for (int i = 0; i < s.Length; i++)
            {
                if (i == target) continue;
                float avail = Mathf.Max(0f, s[i] - floor);
                s[i] -= take * avail / pool;
            }
            s[target] += take;
        }
        else if (amount < 0f)
        {
            float give = Mathf.Min(-amount, Mathf.Max(0f, s[target] - floor));
            if (give <= 0.0001f) return;
            float tot = 0f;
            for (int i = 0; i < s.Length; i++) if (i != target) tot += s[i] + floor;
            for (int i = 0; i < s.Length; i++)
            {
                if (i == target) continue;
                s[i] += give * (s[i] + floor) / tot;
            }
            s[target] -= give;
        }
    }

    // =====================================================================
    //  Player actions
    // =====================================================================

    public bool CanPropaganda(int defIndex, out string reason)
    {
        reason = null;
        PoliticalState s = GetState(PlayerId);
        PropagandaDef def = PoliticalRegistry.Propaganda[defIndex];
        if (s.campaigns.Count >= PoliticalBalance.MaxCampaigns) { reason = "All " + PoliticalBalance.MaxCampaigns + " campaign slots busy"; return false; }
        if (Pol(PlayerId).politicalPower < def.politicalPower) { reason = "Need " + def.politicalPower.ToString("F0") + " political power"; return false; }
        if (EconomyManager.Instance == null || EconomyManager.Instance.currentMoney < def.money) { reason = "Need $" + def.money.ToString("N0"); return false; }
        return true;
    }

    public bool StartPropaganda(CwIdeology ideology, int defIndex, out string msg)
    {
        if (!CanPropaganda(defIndex, out msg)) return false;
        PropagandaDef def = PoliticalRegistry.Propaganda[defIndex];
        PoliticalState s = GetState(PlayerId);

        for (int i = 0; i < s.campaigns.Count; i++)
            if (s.campaigns[i].ideology == ideology) { msg = "A campaign for " + PoliticalRegistry.Info(ideology).name + " is already running"; return false; }

        if (!EconomyManager.Instance.TrySpendMoney(def.money)) { msg = "Not enough funds."; return false; }
        Pol(PlayerId).politicalPower -= def.politicalPower;
        s.campaigns.Add(new PropagandaCampaign { ideology = ideology, def = defIndex, daysLeft = def.days, totalDays = def.days });
        msg = def.name + " started for " + PoliticalRegistry.Info(ideology).name + ".";
        PlayerNote("<color=#7CFC8A>" + msg + "</color>");
        return true;
    }

    public bool CanMartialLaw(out string reason)
    {
        reason = null;
        if (GetState(PlayerId).martialLaw > 0f) { reason = "Martial law already active"; return false; }
        if (Pol(PlayerId).politicalPower < PoliticalBalance.MartialLawPP) { reason = "Need " + PoliticalBalance.MartialLawPP.ToString("F0") + " political power"; return false; }
        return true;
    }

    public bool MartialLaw(out string msg)
    {
        if (!CanMartialLaw(out msg)) return false;
        Pol(PlayerId).politicalPower -= PoliticalBalance.MartialLawPP;
        GetState(PlayerId).martialLaw = PoliticalBalance.MartialLawDays;
        msg = "Martial law declared for " + PoliticalBalance.MartialLawDays.ToString("F0") + " days.";
        PlayerNote("<color=#ffb347>" + msg + "</color>");
        return true;
    }

    public bool CanConcessions(out string reason)
    {
        reason = null;
        if (Pol(PlayerId).politicalPower < PoliticalBalance.ConcessionPP) { reason = "Need " + PoliticalBalance.ConcessionPP.ToString("F0") + " political power"; return false; }
        if (EconomyManager.Instance == null || EconomyManager.Instance.currentMoney < PoliticalBalance.ConcessionMoney) { reason = "Need $" + PoliticalBalance.ConcessionMoney.ToString("N0"); return false; }
        return true;
    }

    public bool Concessions(out string msg)
    {
        if (!CanConcessions(out msg)) return false;
        if (!EconomyManager.Instance.TrySpendMoney(PoliticalBalance.ConcessionMoney)) { msg = "Not enough funds."; return false; }
        PoliticsManager.CountryPoliticsData d = Pol(PlayerId);
        d.politicalPower -= PoliticalBalance.ConcessionPP;
        d.stability = Mathf.Clamp01(d.stability + PoliticalBalance.ConcessionStability);
        msg = "Concessions granted: stability +" + Mathf.RoundToInt(PoliticalBalance.ConcessionStability * 100f) + "%.";
        PlayerNote("<color=#7CFC8A>" + msg + "</color>");
        return true;
    }

    // ---------------- coup ----------------

    public float CoupChance(int countryId, CwIdeology ideology, float bonus)
    {
        PoliticalState s = GetState(countryId);
        float p = PoliticalBalance.CoupBase
                + s.support[(int)ideology] / 100f * PoliticalBalance.CoupSupportFactor
                + Mathf.Max(0f, 0.5f - Pol(countryId).stability) * PoliticalBalance.CoupUnrestFactor
                + bonus;
        if (s.martialLaw > 0f) p -= 0.10f;
        return Mathf.Clamp(p, 0.03f, PoliticalBalance.CoupMaxChance);
    }

    public bool CanCoup(CwIdeology ideology, out string reason)
    {
        reason = null;
        PoliticalState s = GetState(PlayerId);
        if (ideology == s.government) { reason = "Already the government's ideology"; return false; }
        if (s.coupCooldown > 0f) { reason = "Plotters hiding: " + Mathf.CeilToInt(s.coupCooldown) + " days"; return false; }
        if (Pol(PlayerId).politicalPower < PoliticalBalance.CoupCostPP) { reason = "Need " + PoliticalBalance.CoupCostPP.ToString("F0") + " political power"; return false; }
        if (EconomyManager.Instance == null || EconomyManager.Instance.currentMoney < PoliticalBalance.CoupCostMoney) { reason = "Need $" + PoliticalBalance.CoupCostMoney.ToString("N0"); return false; }
        return true;
    }

    public bool PlayerCoup(CwIdeology ideology, out string msg)
    {
        if (!CanCoup(ideology, out msg)) return false;
        if (!EconomyManager.Instance.TrySpendMoney(PoliticalBalance.CoupCostMoney)) { msg = "Not enough funds."; return false; }
        Pol(PlayerId).politicalPower -= PoliticalBalance.CoupCostPP;
        DoCoup(PlayerId, ideology, 0f, out msg);
        return true;
    }

    private CoupResult DoCoup(int id, CwIdeology ideology, float bonus, out string text)
    {
        PoliticalState s = GetState(id);
        PoliticsManager.CountryPoliticsData pol = Pol(id);
        IdeologyInfo info = PoliticalRegistry.Info(ideology);
        string cname = CountryName(id);
        bool isPlayerCountry = id == PlayerId;

        s.coupCooldown = PoliticalBalance.CoupCooldown;

        if (Random.value < CoupChance(id, ideology, bonus))
        {
            CwIdeology old = s.government;
            s.government = ideology;
            Shift(s.support, (int)ideology, 25f);
            pol.stability = Mathf.Clamp01(pol.stability - 0.15f);
            s.lowStabilityDays = 0f;
            s.martialLaw = 0f;
            s.foreignAgitation *= 0.5f;
            s.campaigns.Clear();

            text = "<color=#7CFC8A><b>COUP SUCCEEDED:</b> " + info.name + " officers seized power in " + cname + " (was " + PoliticalRegistry.Info(old).name + ").</color>";
            Announce(id, text);
            return CoupResult.Success;
        }

        if (s.civilWarCooldown <= 0f && Random.value < PoliticalBalance.CoupFailToCivilWar)
        {
            if (StartCivilWar(id, ideology, false))
            {
                text = "<color=#ff5050><b>COUP FAILED - CIVIL WAR:</b> the " + info.name + " plotters kept part of the army in " + cname + "!</color>";
                Announce(id, text);
                return CoupResult.CivilWar;
            }
        }

        Shift(s.support, (int)ideology, -8f);
        pol.stability = Mathf.Clamp01(pol.stability - 0.12f);
        text = "<color=#ff8a8a><b>COUP FAILED:</b> the " + info.name + " plot in " + cname + " was crushed (their support -8%, stability -12%).</color>";
        Announce(id, text);
        return CoupResult.Failed;
    }

    // ---------------- civil war ----------------

    /// <summary>Who would rebel, and with what weight, if the country fell into civil war right now.</summary>
    public CivilWarSpec BuildSpec(int countryId, CwIdeology? chosen)
    {
        PoliticalState s = GetState(countryId);
        float[] sup = (float[])s.support.Clone();
        int g = (int)s.government;

        if (chosen.HasValue && (int)chosen.Value != g)
        {
            int c = (int)chosen.Value;
            if (sup[c] < PoliticalBalance.RebelMinBoost) { sup[g] -= PoliticalBalance.RebelMinBoost - sup[c]; sup[c] = PoliticalBalance.RebelMinBoost; }
        }

        List<int> idx = new List<int>();
        for (int i = 0; i < sup.Length; i++)
            if (i != g && sup[i] >= PoliticalBalance.CivilWarMinSupport) idx.Add(i);
        idx.Sort((a, b) => sup[b].CompareTo(sup[a]));
        if (idx.Count > PoliticalBalance.MaxRebelFactions) idx.RemoveRange(PoliticalBalance.MaxRebelFactions, idx.Count - PoliticalBalance.MaxRebelFactions);

        if (chosen.HasValue && (int)chosen.Value != g && !idx.Contains((int)chosen.Value))
        {
            if (idx.Count >= PoliticalBalance.MaxRebelFactions) idx.RemoveAt(idx.Count - 1);
            idx.Insert(0, (int)chosen.Value);
        }
        if (idx.Count == 0) idx.Add(TopOpposition(s));

        CivilWarSpec spec = new CivilWarSpec();
        spec.governmentIdeology = s.government;
        spec.governmentName = PoliticalRegistry.Info(s.government).name;
        spec.loyalistWeight = Mathf.Max(5f, sup[g]);
        for (int k = 0; k < idx.Count; k++)
        {
            IdeologyInfo info = PoliticalRegistry.Ideologies[idx[k]];
            spec.rebels.Add(new RebelSpec
            {
                ideology = info.id, ideologyKey = info.id.ToString(), adjective = info.adjective,
                weight = Mathf.Max(5f, sup[idx[k]]), color = info.color
            });
        }
        return spec;
    }

    /// <summary>Share (0..1) of the territory the chosen ideology would hold if the war started now.</summary>
    public float PreviewTerritory(int countryId, CwIdeology ideology)
    {
        CivilWarSpec spec = BuildSpec(countryId, ideology);
        for (int i = 0; i < spec.rebels.Count; i++)
            if (spec.rebels[i].ideology == ideology) return spec.rebels[i].weight / spec.TotalWeight;
        return 0f;
    }

    public bool CanCivilWar(CwIdeology ideology, out string reason)
    {
        reason = null;
        PoliticalState s = GetState(PlayerId);
        if (ideology == s.government) { reason = "Already the government's ideology"; return false; }
        if (s.civilWarCooldown > 0f) { reason = "Too soon after the last war: " + Mathf.CeilToInt(s.civilWarCooldown) + " days"; return false; }
        if (Pol(PlayerId).politicalPower < PoliticalBalance.PlayerCivilWarPP) { reason = "Need " + PoliticalBalance.PlayerCivilWarPP.ToString("F0") + " political power"; return false; }
        return true;
    }

    public bool PlayerCivilWar(CwIdeology ideology, out string msg)
    {
        if (!CanCivilWar(ideology, out msg)) return false;
        PoliticalState s = GetState(PlayerId);
        Pol(PlayerId).politicalPower -= PoliticalBalance.PlayerCivilWarPP;

        if (!StartCivilWar(PlayerId, ideology, false))
        {
            Pol(PlayerId).politicalPower += PoliticalBalance.PlayerCivilWarPP;
            s.civilWarCooldown = 0f;
            msg = "The country is too small to split into factions.";
            return false;
        }
        msg = "Civil war! Choose which side you will command.";
        return true;
    }

    /// <summary>Starts a civil war in any country. 'chosen' = the rebel ideology that must take part (null = automatic).</summary>
    public bool StartCivilWar(int countryId, CwIdeology? chosen, bool collapse)
    {
        if (prov == null) prov = FindObjectOfType<ProvinceSelector>();
        if (prov == null || countryId >= 8000) return false;

        PoliticalState s = GetState(countryId);
        if (s.civilWarCooldown > 0f && collapse) return false;

        if (chosen.HasValue && (int)chosen.Value != (int)s.government)
        {
            int c = (int)chosen.Value;
            if (s.support[c] < PoliticalBalance.RebelMinBoost) Shift(s.support, c, PoliticalBalance.RebelMinBoost - s.support[c]);
        }

        CivilWarSpec spec = BuildSpec(countryId, chosen);
        spec.showPicker = countryId == PlayerId;

        bool ok = prov.TriggerCivilWar(countryId, spec.rebels.Count, spec);
        if (!ok) { s.civilWarCooldown = 30f; s.lowStabilityDays = 0f; return false; }

        s.civilWarCooldown = PoliticalBalance.CivilWarCooldown;
        s.lowStabilityDays = 0f;
        s.martialLaw = 0f;
        s.campaigns.Clear();
        Pol(countryId).stability = 0.45f;

        // every rebel faction gets its own political state (the player may end up playing one)
        for (int i = 0; i < spec.createdFactionIds.Count && i < spec.rebels.Count; i++)
        {
            int fid = spec.createdFactionIds[i];
            PoliticalState fs = NewState(fid, spec.rebels[i].ideology);
            fs.civilWarCooldown = PoliticalBalance.CivilWarCooldown;
            states[fid] = fs;
            Pol(fid).stability = 0.55f;
        }

        string names = "";
        for (int i = 0; i < spec.rebels.Count; i++) names += (i > 0 ? ", " : "") + PoliticalRegistry.Info(spec.rebels[i].ideology).name;
        string why = collapse ? "the state collapsed" : "an uprising was launched";
        Announce(countryId, "<color=#ff5050><b>CIVIL WAR in " + CountryName(countryId) + "!</b> " + why + " - " + names + " rebels rise against the " + spec.governmentName + " government.</color>");
        return true;
    }

    /// <summary>The war is over (CivilWarManager reunified the country): the winner's ideology now governs it.</summary>
    private void HandleCivilWarResolved(CivilWarManager.CivilWarState war, int winnerId)
    {
        int orig = war.originalCountryId;
        PoliticalState os = GetState(orig);

        CwIdeology winIdeology = os.government;
        PoliticalState winnerState;
        if (winnerId != orig && states.TryGetValue(winnerId, out winnerState)) winIdeology = winnerState.government;

        bool playerInWar = war.factionIds.Contains(PlayerId);

        // forget the rebel factions' politics, rebuild the reunified country's
        for (int i = 0; i < war.factionIds.Count; i++)
            if (war.factionIds[i] != orig) states.Remove(war.factionIds[i]);

        os.government = winIdeology;
        float have = os.support[(int)winIdeology];
        if (have < 65f) Shift(os.support, (int)winIdeology, 65f - have);
        os.lowStabilityDays = 0f;
        os.martialLaw = 0f;
        os.foreignAgitation = 0f;
        os.campaigns.Clear();
        os.civilWarCooldown = PoliticalBalance.CivilWarCooldown;
        os.warnLevel = 0;
        Pol(orig).stability = 0.50f;

        // the player was commanding a faction id that no longer exists: move them to the reunified country
        if (playerInWar && PlayerId != orig)
        {
            bool won = PlayerId == winnerId;
            GameState.SelectedPlayerCountryId = orig;
            GameState.SelectedPlayerCountryName = war.originalCountryName;

            foreach (TroopUnit tr in new List<TroopUnit>(TroopUnit.AllActiveTroops))
                if (tr != null && tr.ownerCountryId == orig) tr.ActivateAsPlayerControlled();

            if (prov == null) prov = FindObjectOfType<ProvinceSelector>();
            if (prov != null) prov.CenterCameraOnPlayerCountry(orig, Camera.main, prov.GetComponent<Collider>());
            if (HOI4CommandUI.Instance != null) HOI4CommandUI.Instance.RefreshTabs();

            PlayerNote(won ? "<color=#7CFC8A><b>VICTORY:</b> your faction reunified the country.</color>"
                           : "<color=#ff8a8a><b>DEFEAT:</b> your faction lost the civil war.</color>", true);
        }

        Announce(orig, "<color=#7CFC8A><b>CIVIL WAR ENDED in " + war.originalCountryName + ":</b> the " + PoliticalRegistry.Info(winIdeology).name + " side won and now governs the country.</color>");
    }

    // =====================================================================
    //  Foreign operations (called by IntelligenceManager when an op succeeds)
    // =====================================================================

    public string ApplyForeignOperation(IntelOpType type, int targetId, CwIdeology ideology, float network, out bool success)
    {
        success = false;
        PoliticalState s = GetState(targetId);
        PoliticsManager.CountryPoliticsData pol = Pol(targetId);
        IdeologyInfo info = PoliticalRegistry.Info(ideology);
        string tname = CountryName(targetId);

        if (type == IntelOpType.Destabilize)
        {
            if (ideology == s.government)
            {
                Shift(s.support, (int)ideology, 8f);
                pol.stability = Mathf.Clamp01(pol.stability + 0.05f);
                success = true;
                return "your agents propped up the " + info.name + " regime in " + tname + " (support +8%, stability +5%)";
            }
            Shift(s.support, (int)ideology, 8f);
            pol.stability = Mathf.Clamp01(pol.stability - 0.08f);
            s.foreignAgitation = Mathf.Min(100f, s.foreignAgitation + 25f);
            success = true;
            return "unrest stirred in " + tname + ": " + info.name + " support +8%, stability -8%";
        }

        if (ideology == s.government) return "the " + info.name + " ideology already rules " + tname + " - choose another ideology";

        if (type == IntelOpType.SponsorCoup)
        {
            string text;
            CoupResult r = DoCoup(targetId, ideology, network * 0.002f, out text);
            success = r != CoupResult.Failed;
            return "the coup attempt in " + tname + ": " + (r == CoupResult.Success ? "SUCCESS" : (r == CoupResult.CivilWar ? "turned into a civil war" : "failed"));
        }

        if (type == IntelOpType.IncitCivilWar)
        {
            if (s.civilWarCooldown > 0f) return tname + " is still recovering from its last civil war";
            float resist = Mathf.Lerp(1f, 0.35f, pol.stability);        // a stable country is hard to tear apart
            if (Random.value > resist) return "agents in " + tname + " could not raise an army - the country is too stable";
            Shift(s.support, (int)ideology, 15f);
            if (StartCivilWar(targetId, ideology, false)) { success = true; return "CIVIL WAR started in " + tname + " (" + info.name + " rebels)"; }
            return "the uprising in " + tname + " fizzled out";
        }
        return null;
    }

    /// <summary>One line for the SIGNALS INTERCEPT report (accuracy 0..1).</summary>
    public string IntelLine(int targetId, float accuracy)
    {
        PoliticalState s = GetState(targetId);
        float err = (1f - accuracy) * 25f;
        int stab = Mathf.Clamp(Mathf.RoundToInt(Pol(targetId).stability * 100f + Random.Range(-1f, 1f) * err), 0, 100);
        int top = TopOpposition(s);
        int sup = Mathf.Clamp(Mathf.RoundToInt(s.support[top] + Random.Range(-1f, 1f) * err), 0, 100);
        return "Stability: <b>~" + stab + "%</b>   Government: <b>" + PoliticalRegistry.Info(s.government).name + "</b>   Main opposition: <b>" + PoliticalRegistry.Info((CwIdeology)top).name + " ~" + sup + "%</b>";
    }

    // =====================================================================
    //  Messages
    // =====================================================================

    private string Stamp()
    {
        return GameTimeManager.Instance != null ? GameTimeManager.Instance.CurrentDate.ToString("yyyy-MM-dd") : "Day " + dayCounter;
    }

    private void PlayerNote(string msg, bool popup = false)
    {
        playerLog.Add("<color=#8899aa>" + Stamp() + "</color>  " + msg);
        if (playerLog.Count > 30) playerLog.RemoveAt(0);
        if (popup && SelectionManager.Instance != null) SelectionManager.Instance.ShowWarNotification(msg);
    }

    /// <summary>Big political events: always shown for the player's country, shown as world news for others.</summary>
    private void Announce(int countryId, string msg)
    {
        bool mine = countryId == PlayerId;
        if (mine) PlayerNote(msg, true);
        else if (worldNews)
        {
            playerLog.Add("<color=#8899aa>" + Stamp() + "</color>  " + msg);
            if (playerLog.Count > 30) playerLog.RemoveAt(0);
            if (SelectionManager.Instance != null) SelectionManager.Instance.ShowWarNotification(msg);
        }
    }
}