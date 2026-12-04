using UnityEngine;

// These lines FORCE Unity to add physics components so you cannot ghost through terrain
[RequireComponent(typeof(Rigidbody))]
[RequireComponent(typeof(BoxCollider))] 
public class PingPongMovement : MonoBehaviour
{
    public Transform pointA;
    public Transform pointB;
    public float speed = 5.0f;

    private Rigidbody rb;
    private Transform currentTarget;

    void Start()
    {
        rb = GetComponent<Rigidbody>();

        // 1. OVERRIDE INSPECTOR SETTINGS: Force the exact physics needed to hit terrain
        rb.isKinematic = false; 
        rb.useGravity = false; 
        rb.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic; 
        rb.constraints = RigidbodyConstraints.FreezeRotation;

        // 2. LOUD FAILSAFE: If points are empty, throw a massive error and stop
        if (pointA == null || pointB == null)
        {
            Debug.LogError("🛑 SCRIPT STOPPED: You did not assign Point A and Point B in the Inspector! Drag them into the empty slots!");
            enabled = false;
            return;
        }

        currentTarget = pointB;
    }

    void FixedUpdate()
    {
        // 3. Check distance to the target
        float distance = Vector3.Distance(transform.position, currentTarget.position);

        // 4. Turn around if we get close
        if (distance < 0.5f)
        {
            currentTarget = (currentTarget == pointA) ? pointB : pointA;
        }

        // 5. Move using raw physical velocity so it crashes into terrain instead of passing through
        Vector3 direction = (currentTarget.position - transform.position).normalized;
        rb.velocity = direction * speed;

        // 6. Rotate to face the direction of travel
        if (direction != Vector3.zero)
        {
            rb.MoveRotation(Quaternion.LookRotation(direction));
        }
    }
}