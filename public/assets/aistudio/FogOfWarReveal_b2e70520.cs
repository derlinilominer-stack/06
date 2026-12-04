using UnityEngine;
using System.Collections.Generic;

/// <summary>
/// FogOfWarReveal
///
/// Attach to the same GameObject/prefab as TroopUnit (infantry, tank, heli, artillery,
/// motorized — all of them). By default ExclusiveTroopSystem force-disables every troop
/// that isn't the player's, every single frame, which is why AI nations previously just
/// sat there doing nothing even while at war.
///
/// This script gives a non-player troop two ways to "wake up", HOI4-style:
///   1) SPOTTED  — a player-owned troop gets within sightRange of it.
///   2) AT WAR   — its own nation is currently at war with the player, so it needs to be
///                 able to actually move/fight/retaliate, not just sit disabled.
///
/// It only sets a flag (TroopUnit.isRevealedByFogOfWar); ExclusiveTroopSystem is the one
/// that reads that flag and skips disabling the troop. This script never force-hides a
/// troop itself — it only ever grants the exception.
/// </summary>
[RequireComponent(typeof(TroopUnit))]
public class FogOfWarReveal : MonoBehaviour
{
    [Header("Fog of War")]
    [Tooltip("How close a player troop needs to be to spot this unit, in world units.")]
    public float sightRange = 25f;

    [Tooltip("How often (seconds) this unit re-checks for nearby player troops. Staggered automatically so every unit in the world doesn't scan on the same frame.")]
    public float scanInterval = 0.5f;

    [Tooltip("Once spotted, stay revealed for this many extra seconds after the player troop leaves range (0 = hide the instant contact is lost).")]
    public float revealLingerTime = 4f;

    [HideInInspector] public float externalRevealUntil = -1f;

    private TroopUnit self;
    private float lingerTimer = 0f;
    private float nextEvaluateTime = 0f;

    void Awake()
    {
        self = GetComponent<TroopUnit>();
        // Stagger first check so hundreds of troops don't all distance-check on the
        // exact same frame.
        nextEvaluateTime = Time.time + Random.Range(0f, scanInterval);
    }

    /// <summary>
    /// Called by ExclusiveTroopSystem (which is always active, unlike this
    /// troop) instead of running our own coroutine. A coroutine on this component would
    /// freeze the instant ExclusiveTroopSystem deactivates this troop's GameObject —
    /// which is exactly the case we need to detect our way out of (war just declared,
    /// player wandered close). A direct method call like this one still executes fine
    /// even while the GameObject is inactive, so the check keeps running regardless.
    /// </summary>
    public void EvaluateIfDue(int playerId)
    {
        EvaluateIfDue(playerId, null);
    }

    public void EvaluateIfDue(int playerId, List<Vector3> precollectedHumanPositions)
    {
        if (Time.time < nextEvaluateTime) return;
        nextEvaluateTime = Time.time + scanInterval;
        Evaluate(playerId, precollectedHumanPositions);
    }

    private void Evaluate(int playerId, List<Vector3> precollectedHumanPositions)
    {
        if (self == null) return;

        // Own nation is itself the player — nothing to reveal, ExclusiveTroopSystem
        // already keeps these active and visible.
        if (self.ownerCountryId == playerId)
        {
            self.isRevealedByFogOfWar = false;
            return;
        }

        // MULTIPLAYER: a human player's country never sleeps, and AI wakes up for ANY human (not just the local one).
        if (IsHumanCountry(self.ownerCountryId, playerId))
        {
            self.isRevealedByFogOfWar = true;
            return;
        }

        bool atWar = IsAtWarWithAnyHuman(playerId);

        bool spottedNow = precollectedHumanPositions != null
            ? IsAnyPositionNearby(precollectedHumanPositions)
            : IsAnyPlayerTroopNearby(playerId);

        if (spottedNow) lingerTimer = revealLingerTime;
        else lingerTimer = Mathf.Max(0f, lingerTimer - scanInterval);

        bool stillLingering = lingerTimer > 0f;
        bool externalReveal = Time.time < externalRevealUntil;

        self.isRevealedByFogOfWar = atWar || spottedNow || stillLingering || externalReveal;
    }

    private bool IsAnyPositionNearby(List<Vector3> positions)
    {
        float sqrRange = sightRange * sightRange;
        Vector3 myPos = transform.position;

        for (int i = 0; i < positions.Count; i++)
        {
            Vector3 d = positions[i] - myPos;
            if ((d.x * d.x + d.y * d.y + d.z * d.z) <= sqrRange)
                return true;
        }
        return false;
    }

    private static bool IsHumanCountry(int id, int localPlayerId)
    {
        if (id == localPlayerId) return true;
        return MultiplayerCountryAssigner.IsMultiplayerSession &&
               MultiplayerCountryAssigner.HumanControlledCountryIds.Contains(id);
    }

    private bool IsAtWarWithAnyHuman(int localPlayerId)
    {
        if (DiplomacyManager.Instance == null) return false;
        if (DiplomacyManager.Instance.AreAtWar(self.ownerCountryId, localPlayerId)) return true;

        if (MultiplayerCountryAssigner.IsMultiplayerSession)
        {
            foreach (int humanId in MultiplayerCountryAssigner.HumanControlledCountryIds)
            {
                if (humanId != self.ownerCountryId && DiplomacyManager.Instance.AreAtWar(self.ownerCountryId, humanId))
                    return true;
            }
        }
        return false;
    }

    private bool IsAnyPlayerTroopNearby(int playerId)
    {
        float sqrRange = sightRange * sightRange;
        Vector3 myPos = transform.position;

        var all = TroopUnit.AllActiveTroops;
        for (int i = 0; i < all.Count; i++)
        {
            TroopUnit other = all[i];
            if (other == null || other == self) continue;
            if (!IsHumanCountry(other.ownerCountryId, playerId)) continue;
            if (!other.gameObject.activeInHierarchy) continue;

            if ((other.transform.position - myPos).sqrMagnitude <= sqrRange)
                return true;
        }

        return false;
    }
}