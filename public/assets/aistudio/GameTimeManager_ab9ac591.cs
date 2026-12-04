using UnityEngine;
using TMPro;
using System;
using System.Collections.Generic;

/// <summary>
/// GameTimeManager - "smart" clock, solo + multiplayer ready.
///
/// WHY IT CHANGED
///  - Old version: anything could set Time.timeScale = 0/1 directly (the conference even forced it back to 1x),
///    and there was only one "paused" flag. Two systems pausing at once = one of them resumes the game too early.
///  - Now pausing works with REASONS ("manual", "conference", "loading"...). The world runs only when NO reason is
///    active. Each system calls RequestPause("x") / ReleasePause("x") and can't undo someone else's pause.
///  - Speed is a request too: the host decides, or every player votes and the safest speed wins.
///
/// MULTIPLAYER MODEL (transport-agnostic: plug in Netcode / Mirror / Photon / anything)
///  - HOST is authoritative. It runs the days and raises GameTimeManager.OnHostStateChanged(TimeState) whenever
///    pause/speed/day changes -> send that struct to the clients.
///  - CLIENTS call ApplyNetworkState(state) when they receive it. Clients never advance days on their own, so
///    everybody always sees the same date (missed days are replayed one by one, so OnNewDay still fires for each).
///  - A client pressing Space / speed buttons doesn't change anything locally: it raises OnClientRequest(TimeRequest)
///    -> send it to the host -> the host calls HandleClientRequest(playerId, request).
///  - Votes: SpeedPolicy.LowestVote (default) = the slowest speed any player asked for wins, so nobody is
///    overwhelmed. Pause needs a majority of players (host can always pause).
///  - Conference: in multiplayer it does NOT pause the world (see ConferenceManager), only solo does.
///
/// CAMERA / UI: they must use Time.unscaledDeltaTime (see StrategyCameraController) so they keep working while paused.
/// </summary>
public class GameTimeManager : MonoBehaviour
{
    public static GameTimeManager Instance { get; private set; }

    public enum SpeedPolicy { HostOnly, LowestVote, MedianVote }
    public enum TimeRequestKind { Pause, Resume, SetSpeed }

    [Serializable]
    public struct TimeState
    {
        public bool paused;
        public float speed;
        public int day;      // TotalDaysElapsed on the host
    }

    [Serializable]
    public struct TimeRequest
    {
        public TimeRequestKind kind;
        public float value;  // speed for SetSpeed
    }

    [Header("Date Settings")]
    public TextMeshProUGUI dateText;
    [Tooltip("How many real-world seconds equal one in-game day at 1x speed?")]
    public float realSecondsPerDay = 1f;
    public DateTime StartDate = new DateTime(2026, 1, 1);

    [Header("Multiplayer")]
    public bool isMultiplayer = false;
    [Tooltip("In multiplayer: true on the host, false on clients. Solo: leave true.")]
    public bool isHost = true;
    public SpeedPolicy speedPolicy = SpeedPolicy.LowestVote;
    public float maxSpeed = 5f;

    [Header("Debug")]
    [SerializeField] private float effectiveSpeed = 1f;
    [SerializeField] private bool effectivePaused = false;
    [SerializeField] private List<string> activePauseReasons = new List<string>();

    /// <summary>Fired once for every in-game day that passes.</summary>
    public event Action<DateTime> OnNewDay;
    /// <summary>Fired on pause/resume (true = now paused).</summary>
    public event Action<bool> OnPauseChanged;
    /// <summary>Fired when the effective speed changes.</summary>
    public event Action<float> OnSpeedChanged;

    /// <summary>HOST ONLY: send this state to all clients.</summary>
    public static event Action<TimeState> OnHostStateChanged;
    /// <summary>CLIENT ONLY: send this request to the host.</summary>
    public static event Action<TimeRequest> OnClientRequest;

    public DateTime CurrentDate => currentDate;
    public int TotalDaysElapsed { get; private set; }
    public bool IsPaused => effectivePaused;
    public float CurrentSpeed => effectiveSpeed;
    public bool IsAuthority => !isMultiplayer || isHost;

    private DateTime currentDate;
    private float dayTimer = 0f;

    private readonly HashSet<string> pauseReasons = new HashSet<string>();
    private float hostSpeed = 1f;
    private float lastActiveSpeed = 1f;
    private readonly Dictionary<int, float> speedVotes = new Dictionary<int, float>();
    private readonly HashSet<int> pauseVotes = new HashSet<int>();
    private readonly HashSet<int> knownPlayers = new HashSet<int>();
    private bool clientWantsPause = false;   // client side: my own pause vote

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
        currentDate = StartDate;
    }

    void Start()
    {
        Recompute(true);
        UpdateUI();
    }

    void OnDestroy()
    {
        if (Instance == this && Time.timeScale == 0f) Time.timeScale = 1f;
    }

    void Update()
    {
        // Space = manual pause. Ignored while a modal (conference) holds the pause, so it can't resume under it.
        if (Input.GetKeyDown(KeyCode.Space)) TogglePause();

        // Clients don't simulate days: they follow the host (ApplyNetworkState).
        if (!IsAuthority) return;
        if (effectivePaused || Time.timeScale <= 0f || realSecondsPerDay <= 0.0001f) return;

        dayTimer += Time.deltaTime;
        bool advanced = false;
        while (dayTimer >= realSecondsPerDay)
        {
            dayTimer -= realSecondsPerDay;
            AdvanceOneDay();
            advanced = true;
        }
        if (advanced)
        {
            UpdateUI();
            BroadcastIfHost();
        }
    }

    private void AdvanceOneDay()
    {
        currentDate = currentDate.AddDays(1);
        TotalDaysElapsed++;
        OnNewDay?.Invoke(currentDate);
    }

    // ------------------------------------------------------------------
    //  Pause reasons (use these from other systems)
    // ------------------------------------------------------------------
    public void RequestPause(string reason)
    {
        if (string.IsNullOrEmpty(reason)) reason = "unknown";
        if (!IsAuthority && reason == "manual") { clientWantsPause = true; SendRequest(TimeRequestKind.Pause, 0f); return; }
        if (pauseReasons.Add(reason)) Recompute(false);
    }

    public void ReleasePause(string reason)
    {
        if (!IsAuthority && reason == "manual") { clientWantsPause = false; SendRequest(TimeRequestKind.Resume, 0f); return; }
        if (pauseReasons.Remove(reason)) Recompute(false);
    }

    public bool IsPausedBy(string reason) => pauseReasons.Contains(reason);

    // ------------------------------------------------------------------
    //  Classic API (buttons / old scripts keep working)
    // ------------------------------------------------------------------
    public void PauseGame() => RequestPause("manual");
    public void SetSpeed1x() => SetTimeScale(1f);
    public void SetSpeed2x() => SetTimeScale(2f);
    public void SetSpeed5x() => SetTimeScale(5f);

    public void SetTimeScale(float scale)
    {
        if (scale <= 0f) { RequestPause("manual"); return; }
        scale = Mathf.Min(scale, maxSpeed);

        if (!IsAuthority)
        {
            if (clientWantsPause) { clientWantsPause = false; SendRequest(TimeRequestKind.Resume, 0f); }
            SendRequest(TimeRequestKind.SetSpeed, scale);
            return;
        }

        hostSpeed = scale;
        lastActiveSpeed = scale;
        if (pauseReasons.Contains("manual")) pauseReasons.Remove("manual"); // picking a speed resumes the manual pause
        Recompute(false);
    }

    public void TogglePause()
    {
        if (!IsAuthority) { if (clientWantsPause) ReleasePause("manual"); else RequestPause("manual"); return; }
        if (pauseReasons.Contains("manual")) ReleasePause("manual");
        else if (!effectivePaused || !IsAuthority) RequestPause("manual"); // only pause if running (a modal pause can't be toggled away)
    }

    // ------------------------------------------------------------------
    //  Multiplayer: votes, remote requests, state sync
    // ------------------------------------------------------------------
    public void RegisterPlayer(int playerId) { knownPlayers.Add(playerId); Recompute(false); }

    public void RemovePlayer(int playerId)
    {
        knownPlayers.Remove(playerId);
        speedVotes.Remove(playerId);
        pauseVotes.Remove(playerId);
        Recompute(false);
    }

    /// <summary>HOST: a player asks for a speed (counts as a vote).</summary>
    public void SetSpeedVote(int playerId, float speed)
    {
        if (!IsAuthority) return;
        knownPlayers.Add(playerId);
        speedVotes[playerId] = Mathf.Clamp(speed, 0.5f, maxSpeed);
        Recompute(false);
    }

    /// <summary>HOST: a player votes to pause/resume. Majority of registered players pauses.</summary>
    public void SetPauseVote(int playerId, bool wantsPause)
    {
        if (!IsAuthority) return;
        knownPlayers.Add(playerId);
        if (wantsPause) pauseVotes.Add(playerId); else pauseVotes.Remove(playerId);
        Recompute(false);
    }

    /// <summary>HOST: call this when a client's TimeRequest arrives over the network.</summary>
    public void HandleClientRequest(int playerId, TimeRequest req)
    {
        if (!IsAuthority) return;
        switch (req.kind)
        {
            case TimeRequestKind.Pause: SetPauseVote(playerId, true); break;
            case TimeRequestKind.Resume: SetPauseVote(playerId, false); break;
            case TimeRequestKind.SetSpeed: SetSpeedVote(playerId, req.value); break;
        }
    }

    /// <summary>CLIENT: call this when the host's TimeState arrives.</summary>
    public void ApplyNetworkState(TimeState s)
    {
        if (IsAuthority) return;

        // replay missed days so every OnNewDay listener (production, intel...) stays in sync
        int guard = 0;
        while (TotalDaysElapsed < s.day && guard++ < 400) AdvanceOneDay();
        if (TotalDaysElapsed < s.day) // huge gap (late join): snap
        {
            currentDate = StartDate.AddDays(s.day);
            TotalDaysElapsed = s.day;
        }

        bool pauseChanged = effectivePaused != s.paused;
        bool speedChanged = !Mathf.Approximately(effectiveSpeed, s.speed);
        effectivePaused = s.paused;
        effectiveSpeed = s.speed;
        Time.timeScale = effectivePaused ? 0f : effectiveSpeed;
        if (pauseChanged) OnPauseChanged?.Invoke(effectivePaused);
        if (speedChanged) OnSpeedChanged?.Invoke(effectiveSpeed);
        UpdateUI();
    }

    public TimeState GetState() => new TimeState { paused = effectivePaused, speed = effectiveSpeed, day = TotalDaysElapsed };

    private void SendRequest(TimeRequestKind kind, float value)
    {
        OnClientRequest?.Invoke(new TimeRequest { kind = kind, value = value });
    }

    private void BroadcastIfHost()
    {
        if (isMultiplayer && isHost) OnHostStateChanged?.Invoke(GetState());
    }

    // ------------------------------------------------------------------
    //  Core: turn reasons + votes into one effective pause/speed
    // ------------------------------------------------------------------
    private void Recompute(bool force)
    {
        if (!IsAuthority) return;

        // pause: any hard reason, or a majority vote
        bool paused = pauseReasons.Count > 0;
        if (!paused && isMultiplayer && knownPlayers.Count > 0)
            paused = pauseVotes.Count * 2 > knownPlayers.Count;

        // speed
        float speed = hostSpeed;
        if (isMultiplayer && speedPolicy != SpeedPolicy.HostOnly && speedVotes.Count > 0)
        {
            List<float> all = new List<float>(speedVotes.Values) { hostSpeed };
            all.Sort();
            speed = speedPolicy == SpeedPolicy.LowestVote ? all[0] : all[all.Count / 2];
        }
        speed = Mathf.Clamp(speed, 0.1f, maxSpeed);

        bool pauseChanged = paused != effectivePaused;
        bool speedChanged = !Mathf.Approximately(speed, effectiveSpeed);
        if (!force && !pauseChanged && !speedChanged) return;

        effectivePaused = paused;
        effectiveSpeed = speed;
        Time.timeScale = paused ? 0f : speed;

        activePauseReasons.Clear();
        activePauseReasons.AddRange(pauseReasons);

        if (pauseChanged) OnPauseChanged?.Invoke(effectivePaused);
        if (speedChanged) OnSpeedChanged?.Invoke(effectiveSpeed);
        BroadcastIfHost();
    }

    void UpdateUI()
    {
        if (dateText != null) dateText.text = currentDate.ToString("yyyy-MM-dd");
    }
}