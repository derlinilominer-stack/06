using System;
using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// HOI4-style peace conference. Opened by CapitulationManager when the HUMAN player is the
/// conqueror; AI-vs-AI and AI-vs-player-victim capitulations keep the old automatic full-annex
/// behaviour (no human needs to sit through a conference for those).
///
/// Pauses Time.timeScale while open and raises OnConferenceOpened/Closed so any other UI
/// (ArmyCommandBarUI, your existing HOI4CommandUI, etc.) can hide/show itself -- drag those
/// panels into uiPanelsToHideDuringConference if you want them auto-hidden, or just subscribe
/// to the static events yourself.
///
/// Partial annex ("draw a border") needs ONE small addition to ProvinceSelector.cs that isn't
/// safe for me to splice into a 1700-line file blind. Paste this method into ProvinceSelector
/// (anywhere inside the class, e.g. right after FullyAnnexCountry):
///
///     public void TransferPixelsToCountry(List&lt;Vector2Int&gt; pixels, int newOwnerId)
///     {
///         if (!countryColors.ContainsKey(newOwnerId)) return;
///         Color32 newColor32 = GetDisplayColor32(newOwnerId);
///         foreach (Vector2Int p in pixels)
///         {
///             int index = p.y * MapWidth + p.x;
///             if (index &lt; 0 || index >= countryMapPixels.Length) continue;
///             pixelOwnerOverrides[index] = newOwnerId;
///             countryMapPixels[index] = newColor32;
///         }
///         RebuildEntireMapVisuals();
///     }
///
/// (GetDisplayColor32 already exists in your file -- FullyAnnexCountry uses it the same way.)
/// Without that method, Annex and Puppet still work; only the border-draw option will log a
/// warning and do nothing.
/// </summary>
public class ConferenceManager : MonoBehaviour
{
    public static ConferenceManager Instance { get; private set; }

    public static event Action<int, int> OnConferenceOpened; // (defeatedCountryId, conquerorCountryId)
    public static event Action<int> OnConferenceClosed;       // (defeatedCountryId)

    [Header("Optional: panels to auto-hide while the conference is open")]
    public List<GameObject> uiPanelsToHideDuringConference = new List<GameObject>();

    public bool IsOpen { get; private set; }
    public int DefeatedCountryId { get; private set; } = -1;
    public int ConquerorCountryId { get; private set; } = -1;

    private ProvinceSelector provinceSelector;
    private readonly List<bool> hiddenPanelsPreviousState = new List<bool>();

    public const string PauseReason = "conference";

    [Header("Multiplayer")]
    [Tooltip("In multiplayer the world is NOT paused for one player's conference. After this many REAL seconds the conference auto-annexes.")]
    public float multiplayerTimeoutSeconds = 90f;
    private bool pausedWorld;
    private float openedAtRealtime;

    void Update()
    {
        if (!IsOpen) return;
        GameTimeManager gt = GameTimeManager.Instance;
        if (gt != null && gt.isMultiplayer && Time.unscaledTime - openedAtRealtime >= multiplayerTimeoutSeconds)
        {
            Debug.Log("[CONFERENCE] Timed out in multiplayer -> annexing everything.");
            AnnexAll();
        }
    }

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    public void OpenConference(int defeatedCountryId, int conquerorCountryId, ProvinceSelector selector)
    {
        if (IsOpen) return;

        DefeatedCountryId = defeatedCountryId;
        ConquerorCountryId = conquerorCountryId;
        provinceSelector = selector;
        IsOpen = true;

        openedAtRealtime = Time.unscaledTime;
        GameTimeManager gt = GameTimeManager.Instance;
        pausedWorld = gt == null || !gt.isMultiplayer;   // solo: pause. Multiplayer: the world keeps running.
        if (pausedWorld)
        {
            if (gt != null) gt.RequestPause(PauseReason);
            else Time.timeScale = 0f;
        }

        hiddenPanelsPreviousState.Clear();
        foreach (GameObject go in uiPanelsToHideDuringConference)
        {
            if (go == null) { hiddenPanelsPreviousState.Add(false); continue; }
            hiddenPanelsPreviousState.Add(go.activeSelf);
            go.SetActive(false);
        }

        OnConferenceOpened?.Invoke(defeatedCountryId, conquerorCountryId);
    }

    public void AnnexAll()
    {
        if (!IsOpen) return;
        if (provinceSelector != null) provinceSelector.FullyAnnexCountry(DefeatedCountryId, ConquerorCountryId);
        if (MultiplayerSceneState.Instance != null) MultiplayerSceneState.Instance.NotifyConferenceResult(0, DefeatedCountryId, ConquerorCountryId, null);
        EndWar();
        CloseConference();
    }

    public void ReleaseAsPuppet()
    {
        if (!IsOpen) return;
        PuppetRegistry.SetPuppet(DefeatedCountryId, ConquerorCountryId);
        EndWar();
        if (MultiplayerSceneState.Instance != null) MultiplayerSceneState.Instance.NotifyConferenceResult(1, DefeatedCountryId, ConquerorCountryId, null);
        CloseConference();
    }

    /// <summary>
    /// Call once after the border-draw step.
    ///  annexedPixels  = land that changes to the conqueror.
    ///  returnedPixels = (optional) pre-war land the conqueror had occupied but did NOT draw: handed back to the
    ///                   defeated country (the puppet). Applied on this machine only, so ConferenceUI leaves it null
    ///                   in multiplayer.
    /// </summary>
    public void ConfirmBorderDraw(List<Vector2Int> annexedPixels, List<Vector2Int> returnedPixels = null)
    {
        if (!IsOpen) return;

        if (provinceSelector == null)
        {
            Debug.LogWarning("[CONFERENCE] No ProvinceSelector reference -- cannot apply border draw.");
            CloseConference();
            return;
        }

        if (annexedPixels != null && annexedPixels.Count > 0)
            provinceSelector.AnnexPixels(annexedPixels, ConquerorCountryId);   // see ProvinceSelectorAnnex.cs

        // occupied land that was not drawn goes back to the defeated country
        if (returnedPixels != null && returnedPixels.Count > 0)
            provinceSelector.AnnexPixels(returnedPixels, DefeatedCountryId);

        // whatever the player didn't paint over stays with the defeated country, released as a puppet
        PuppetRegistry.SetPuppet(DefeatedCountryId, ConquerorCountryId);
        EndWar();
        if (MultiplayerSceneState.Instance != null) MultiplayerSceneState.Instance.NotifyConferenceResult(2, DefeatedCountryId, ConquerorCountryId, annexedPixels);

        CloseConference();
    }

    /// <summary>Ends the war for good: peace + a lock so the AI / alliances cannot restart it (see DiplomacyManager.MakeLastingPeace).</summary>
    private void EndWar()
    {
        DiplomacyManager dm = DiplomacyManager.Instance;
        if (dm != null) dm.MakeLastingPeace(DefeatedCountryId, ConquerorCountryId);
    }

    private void CloseConference()
    {
        if (pausedWorld)
        {
            if (GameTimeManager.Instance != null) GameTimeManager.Instance.ReleasePause(PauseReason);
            else Time.timeScale = 1f;
        }
        pausedWorld = false;
        int defeated = DefeatedCountryId;

        for (int i = 0; i < uiPanelsToHideDuringConference.Count; i++)
        {
            GameObject go = uiPanelsToHideDuringConference[i];
            if (go != null && i < hiddenPanelsPreviousState.Count) go.SetActive(hiddenPanelsPreviousState[i]);
        }

        IsOpen = false;
        DefeatedCountryId = -1;
        ConquerorCountryId = -1;
        provinceSelector = null;

        OnConferenceClosed?.Invoke(defeated);
    }
}