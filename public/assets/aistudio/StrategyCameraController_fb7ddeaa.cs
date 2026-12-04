using UnityEngine;
using UnityEngine.EventSystems;

/// <summary>
/// Drop-in camera for a flat map on the XZ plane. Works while paused / in the conference, because
/// EVERYTHING uses Time.unscaledDeltaTime (Time.deltaTime is 0 when Time.timeScale = 0, which is
/// exactly why your camera froze).
///
/// If you want to keep your OWN camera script instead: just replace every Time.deltaTime in it with
/// Time.unscaledDeltaTime (and avoid Mathf.SmoothDamp(..., Time.deltaTime) -> pass Time.unscaledDeltaTime).
///
/// Controls: WASD / arrows, middle- or right-mouse drag to pan, mouse wheel to zoom,
/// Shift = faster, edge-scrolling optional. Pan speed scales with zoom so it's fast when zoomed out.
/// </summary>
[RequireComponent(typeof(Camera))]
public class StrategyCameraController : MonoBehaviour
{
    [Header("Pan")]
    public float panSpeed = 1.2f;            // multiplied by zoom level
    public float fastMultiplier = 3f;
    public bool edgeScrolling = false;
    public float edgeSize = 12f;
    public float dragSpeed = 1f;

    [Header("Zoom")]
    public float zoomSpeed = 12f;
    public float minZoom = 8f;               // height (perspective) or orthographicSize
    public float maxZoom = 140f;
    [Tooltip("Higher = snappier. 0 = no smoothing.")]
    public float smoothing = 14f;

    [Header("Bounds (optional)")]
    public bool useBounds = false;
    public Vector2 minXZ = new Vector2(-500f, -300f);
    public Vector2 maxXZ = new Vector2(500f, 300f);

    private Camera cam;
    private Vector3 targetPos;
    private float targetZoom;
    private Vector3 lastMouse;

    void Awake()
    {
        cam = GetComponent<Camera>();
        targetPos = transform.position;
        targetZoom = cam.orthographic ? cam.orthographicSize : transform.position.y;
    }

    void Update()
    {
        float dt = Time.unscaledDeltaTime;   // <- the whole point
        if (dt <= 0f) return;

        float zoomNow = cam.orthographic ? cam.orthographicSize : transform.position.y;
        bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();

        // keyboard pan
        Vector3 move = Vector3.zero;
        if (Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow)) move.z += 1f;
        if (Input.GetKey(KeyCode.S) || Input.GetKey(KeyCode.DownArrow)) move.z -= 1f;
        if (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow)) move.x += 1f;
        if (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow)) move.x -= 1f;

        if (edgeScrolling && !overUi)
        {
            Vector3 m = Input.mousePosition;
            if (m.x <= edgeSize) move.x -= 1f;
            if (m.x >= Screen.width - edgeSize) move.x += 1f;
            if (m.y <= edgeSize) move.z -= 1f;
            if (m.y >= Screen.height - edgeSize) move.z += 1f;
        }

        float speed = panSpeed * zoomNow * (Input.GetKey(KeyCode.LeftShift) ? fastMultiplier : 1f);
        if (move.sqrMagnitude > 0f) targetPos += move.normalized * speed * dt;

        // mouse drag pan (middle or right button) -- skipped while the ConferenceUI paints with right-click erase
        bool dragging = Input.GetMouseButton(2);
        if (dragging && !overUi)
        {
            Vector3 delta = Input.mousePosition - lastMouse;
            float worldPerPixel = cam.orthographic
                ? (cam.orthographicSize * 2f) / Screen.height
                : (zoomNow * 2f * Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad)) / Screen.height;
            targetPos += new Vector3(-delta.x, 0f, -delta.y) * worldPerPixel * dragSpeed;
        }
        lastMouse = Input.mousePosition;

        // zoom (not while Shift is held: ConferenceUI uses Shift+wheel for the brush size)
        float wheel = Input.mouseScrollDelta.y;
        if (!overUi && Mathf.Abs(wheel) > 0.01f && !Input.GetKey(KeyCode.LeftShift) && !Input.GetKey(KeyCode.RightShift))
            targetZoom = Mathf.Clamp(targetZoom - wheel * zoomSpeed * (zoomNow / 40f + 0.25f), minZoom, maxZoom);

        if (useBounds)
        {
            targetPos.x = Mathf.Clamp(targetPos.x, minXZ.x, maxXZ.x);
            targetPos.z = Mathf.Clamp(targetPos.z, minXZ.y, maxXZ.y);
        }

        float k = smoothing <= 0f ? 1f : 1f - Mathf.Exp(-smoothing * dt);

        Vector3 p = transform.position;
        p.x = Mathf.Lerp(p.x, targetPos.x, k);
        p.z = Mathf.Lerp(p.z, targetPos.z, k);
        if (cam.orthographic)
            cam.orthographicSize = Mathf.Lerp(cam.orthographicSize, targetZoom, k);
        else
            p.y = Mathf.Lerp(p.y, targetZoom, k);
        transform.position = p;
    }
}