using UnityEngine;

public class Missile : MonoBehaviour
{
    public float speed = 40f;

    [Header("Flight Dynamics")]
    [Tooltip("For a perfect half-circle, this should technically be half the distance. Adjust it to stretch or squash the circle!")]
    public float peakHeight = 100f;
    [Tooltip("How smoothly the missile turns to follow the half-circle curve.")]
    public float rotationSmoothness = 10f;

    [Header("Combat & Health")]
    public int health = 3;
    public FactionType attackerFaction;

    [Header("Visual Effects")]
    public GameObject midAirExplosionPrefab;
    public GameObject groundExplosionPrefab;

    [HideInInspector] public bool isRemoteVisual = false;
    [HideInInspector] public int networkLaunchSeq = 0;

    private Vector3 startPosition;
    private Vector3 targetPosition;
    private Transform targetTransform;
    private int damage;
    private bool isTargetingStructure;

    public int attackerCountryId { get; private set; }
    public int targetCountryId { get; private set; }

    private float progress = 0f;
    private float totalDistance;

    public void LaunchAtStructure(Transform target, int attackerId, int targetId, int dmg, FactionType faction)
    {
        attackerFaction = faction;
        targetTransform = target;
        targetPosition = target.position;
        isTargetingStructure = true;
        Initialize(dmg, attackerId, targetId);
    }

    public void LaunchAtTerrain(Vector3 targetPoint, int attackerId, int targetId, int dmg, FactionType faction)
    {
        attackerFaction = faction;
        targetPosition = targetPoint;
        isTargetingStructure = false;
        Initialize(dmg, attackerId, targetId);
    }

    private void Initialize(int dmg, int attackerId, int targetId)
    {
        this.attackerCountryId = attackerId;
        this.targetCountryId = targetId;
        this.damage = dmg;

        startPosition = transform.position;
        totalDistance = Vector3.Distance(startPosition, targetPosition);
        progress = 0f;

        transform.rotation = Quaternion.Euler(-90f, 0f, 0f);
    }

    void Update()
    {
        if (isTargetingStructure && targetTransform == null)
        {
            DestroyMidAir();
            return;
        }

        if (isTargetingStructure && targetTransform != null)
        {
            targetPosition = targetTransform.position;
        }

        if (totalDistance > 0f)
        {
            progress += (speed / totalDistance) * Time.deltaTime;
        }
        else
        {
            progress = 1f;
        }

        if (progress >= 1f)
        {
            Impact();
            return;
        }

        Vector3 currentPos = GetPositionOnHalfCircle(progress);
        float lookAheadProgress = Mathf.Clamp(progress + 0.02f, 0f, 0.999f);
        Vector3 lookAheadPos = GetPositionOnHalfCircle(lookAheadProgress);

        Vector3 moveDirection = lookAheadPos - currentPos;

        if (moveDirection.sqrMagnitude > 0.001f)
        {
            Quaternion targetRotation = Quaternion.LookRotation(moveDirection);
            transform.rotation = Quaternion.Slerp(transform.rotation, targetRotation, Time.deltaTime * rotationSmoothness);
        }

        transform.position = currentPos;
    }

    private Vector3 GetPositionOnHalfCircle(float t)
    {
        Vector3 basePos = Vector3.Lerp(startPosition, targetPosition, t);
        float x = (2f * t) - 1f;
        float y = Mathf.Sqrt(1f - (x * x));
        basePos.y += peakHeight * y;
        return basePos;
    }

    private void Impact()
    {
        if (groundExplosionPrefab != null)
        {
            GameObject fx = Instantiate(groundExplosionPrefab, transform.position, Quaternion.identity);
            Destroy(fx, 10f);
        }

        // Only the missile's authoritative owner applies structure damage and broadcasts the hit.
        if (!isRemoteVisual && isTargetingStructure && targetTransform != null)
        {
            if (MultiplayerMissileSync.Instance != null)
                MultiplayerMissileSync.Instance.NotifyStructureHit(targetTransform.position, attackerCountryId, damage);

            SiloSelection targetSilo = targetTransform.GetComponent<SiloSelection>();
            if (targetSilo != null) targetSilo.TakeDamage(damage, attackerCountryId);

            AirforceBase hitBase = targetTransform.GetComponent<AirforceBase>();
            if (hitBase != null) hitBase.TakeDamage(damage);

            BankBuilding hitBank = targetTransform.GetComponent<BankBuilding>();
            if (hitBank != null) hitBank.DestroyBank();
        }

        Destroy(gameObject);
    }

    public void TakeDamage(int dmg)
    {
        if (isRemoteVisual) return;
        health -= dmg;
        if (health <= 0) DestroyMidAir();
    }

    public void TakeDamage(float dmg)
    {
        if (isRemoteVisual) return;
        health -= Mathf.RoundToInt(dmg);
        if (health <= 0) DestroyMidAir();
    }

    public void ForceRemoteMidAirDestroy()
    {
        if (midAirExplosionPrefab != null)
        {
            GameObject fx = Instantiate(midAirExplosionPrefab, transform.position, Quaternion.identity);
            Destroy(fx, 10f);
        }
        Destroy(gameObject);
    }

    private void DestroyMidAir()
    {
        if (!isRemoteVisual && MultiplayerMissileSync.Instance != null && networkLaunchSeq != 0)
            MultiplayerMissileSync.Instance.NotifyMissileIntercepted(attackerCountryId, networkLaunchSeq);

        ForceRemoteMidAirDestroy();
    }
}