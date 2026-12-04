using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// HOI4-style land doctrines. Pure data + a per-country selection -- no other file needs to
/// change for this to compile. To make a doctrine actually DO something, multiply the relevant
/// TroopUnit field by the bonus, e.g. in TroopUnit.ProcessSmartMovement():
///     float speed = moveSpeed * DoctrineManager.Instance.GetBonus(ownerCountryId).moveSpeedMult;
/// and wherever you resolve combat damage, multiply by .attackMult / .defenseMult.
/// That's a 1-line edit per spot rather than me guessing your whole combat formula blind.
/// </summary>
public enum DoctrineType { MobileWarfare, Blitzkrieg, GrandBattlePlan, SuperiorFirepower, MassAssault }

[System.Serializable]
public class DoctrineDef
{
    public DoctrineType type;
    public string displayName;
    public string description;
    public float moveSpeedMult = 1f;
    public float attackMult = 1f;
    public float defenseMult = 1f;
    public float organizationMult = 1f;
}

public static class DoctrineDatabase
{
    public static readonly Dictionary<DoctrineType, DoctrineDef> All = new Dictionary<DoctrineType, DoctrineDef>
    {
        [DoctrineType.MobileWarfare] = new DoctrineDef
        {
            type = DoctrineType.MobileWarfare, displayName = "Mobile Warfare",
            description = "Balanced default. No strong bonus, no weakness.",
            moveSpeedMult = 1.00f, attackMult = 1.00f, defenseMult = 1.00f, organizationMult = 1.00f
        },
        [DoctrineType.Blitzkrieg] = new DoctrineDef
        {
            type = DoctrineType.Blitzkrieg, displayName = "Blitzkrieg",
            description = "Fast, aggressive breakthroughs. Big speed & attack, weaker on defense.",
            moveSpeedMult = 1.35f, attackMult = 1.25f, defenseMult = 0.85f, organizationMult = 1.05f
        },
        [DoctrineType.GrandBattlePlan] = new DoctrineDef
        {
            type = DoctrineType.GrandBattlePlan, displayName = "Grand Battle Plan",
            description = "Methodical, heavily-prepared offensives. Strong organization & defense, slower to move.",
            moveSpeedMult = 0.85f, attackMult = 1.05f, defenseMult = 1.30f, organizationMult = 1.30f
        },
        [DoctrineType.SuperiorFirepower] = new DoctrineDef
        {
            type = DoctrineType.SuperiorFirepower, displayName = "Superior Firepower",
            description = "Artillery/armor-heavy doctrine. Highest raw attack, average everything else.",
            moveSpeedMult = 0.95f, attackMult = 1.40f, defenseMult = 1.00f, organizationMult = 0.95f
        },
        [DoctrineType.MassAssault] = new DoctrineDef
        {
            type = DoctrineType.MassAssault, displayName = "Mass Assault",
            description = "Overwhelm with numbers. Cheap organization regen, lower per-unit attack.",
            moveSpeedMult = 1.00f, attackMult = 0.90f, defenseMult = 1.00f, organizationMult = 1.25f
        },
    };
}

public class DoctrineManager : MonoBehaviour
{
    public static DoctrineManager Instance { get; private set; }

    private readonly Dictionary<int, DoctrineType> selected = new Dictionary<int, DoctrineType>();

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    public DoctrineType GetSelectedType(int countryId)
    {
        return selected.TryGetValue(countryId, out DoctrineType t) ? t : DoctrineType.MobileWarfare;
    }

    public DoctrineDef GetBonus(int countryId)
    {
        return DoctrineDatabase.All[GetSelectedType(countryId)];
    }

    public void SetDoctrine(int countryId, DoctrineType type)
    {
        selected[countryId] = type;
        Debug.Log($"<color=orange><b>[DOCTRINE]</b></color> Country {countryId} adopted {DoctrineDatabase.All[type].displayName}.");
    }

    public DoctrineType CycleNext(int countryId)
    {
        DoctrineType current = GetSelectedType(countryId);
        DoctrineType[] values = (DoctrineType[])System.Enum.GetValues(typeof(DoctrineType));
        int idx = System.Array.IndexOf(values, current);
        DoctrineType next = values[(idx + 1) % values.Length];
        SetDoctrine(countryId, next);
        return next;
    }
}
