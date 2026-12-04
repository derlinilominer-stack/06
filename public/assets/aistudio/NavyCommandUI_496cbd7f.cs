using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// Navy Command: same pattern as Army Command / Research Staff. A small toggle button in the
/// bottom-left dock opens a compact panel with a live fleet status card and the fleet orders.
/// Navy messages ("Not enough funds...", "Boat selected...") also pop up as a toast at the bottom
/// of the screen, even when the panel is closed. Wires into the existing Navy.cs.
/// Needs UiTheme.cs.
/// </summary>
public class NavyCommandUI : MonoBehaviour
{
    public static NavyCommandUI Instance { get; private set; }

    [Header("Auto-found if left empty")]
    public Navy navy;

    [Header("Toggle button position")]
    public Vector2 toggleButtonAnchoredPos = new Vector2(16, 16);
    public Vector2 toggleButtonSize = new Vector2(200, 48);
    [Tooltip("Slot in the bottom-left button dock (0 = leftmost).")]
    public int dockSlot = 1;

    private const float PanelW = 440f;
    private const float CellH = 60f;
    private const float Gap = 8f;

    private Vector2 DockPos { get { return new Vector2(toggleButtonAnchoredPos.x, toggleButtonAnchoredPos.y + dockSlot * (toggleButtonSize.y + 8f)); } } // buttons stack vertically

    private GameObject canvasRoot;
    private GameObject panel;
    private bool isOpen = false;
    private Text statusLabel;
    private float nextRefresh;

    private GameObject toast;
    private Text toastText;
    private float toastUntil;

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    void Start()
    {
        if (navy == null) navy = FindObjectOfType<Navy>();
        HudUIKit.EnsureEventSystem();
        BuildToggleButton();
        BuildToast();
    }

    void OnEnable()  { Navy.OnFeedback += ShowToast; }
    void OnDisable() { Navy.OnFeedback -= ShowToast; }

    void Update()
    {
        if (toast != null && toast.activeSelf && Time.unscaledTime > toastUntil) toast.SetActive(false);

        if (isOpen && Time.unscaledTime > nextRefresh)
        {
            nextRefresh = Time.unscaledTime + 0.25f;
            RefreshStatus();
        }
    }

    // ---------------------------------------------------------------
    //  Toggle button + toast
    // ---------------------------------------------------------------
    private void BuildToggleButton()
    {
        canvasRoot = UiTheme.MakeCanvas("NavyCommandCanvas", 200);

        Text t, d;
        Button b = UiTheme.MakeButton(canvasRoot.transform, "NAVY COMMAND", "", UiTheme.BtnBlue, TogglePanel, out t, out d);
        RectTransform rt = (RectTransform)b.transform;
        rt.anchorMin = rt.anchorMax = rt.pivot = Vector2.zero;
        rt.sizeDelta = toggleButtonSize;
        rt.anchoredPosition = DockPos;
        t.alignment = TextAnchor.MiddleCenter;
        t.rectTransform.offsetMin = new Vector2(8, 0);
    }

    private void BuildToast()
    {
        RectTransform rt = UiTheme.Panel(canvasRoot.transform, "Toast", new Color(0.07f, 0.09f, 0.12f, 0.95f), true);
        rt.anchorMin = rt.anchorMax = rt.pivot = new Vector2(0.5f, 0f);
        rt.sizeDelta = new Vector2(600f, 44f);
        rt.anchoredPosition = new Vector2(0f, 90f);
        rt.GetComponent<Image>().raycastTarget = false;
        toastText = UiTheme.Label(rt, "", 15, FontStyle.Bold, UiTheme.TextMain);
        UiTheme.Stretch(toastText.rectTransform, 14, 0, 14, 0);
        toast = rt.gameObject;
        toast.SetActive(false);
    }

    private void ShowToast(string message, float duration)
    {
        if (toast == null) return;
        toastText.text = message;
        toast.SetActive(true);
        toastUntil = Time.unscaledTime + Mathf.Max(1.5f, duration);
    }

    private void TogglePanel()
    {
        isOpen = !isOpen;
        if (isOpen) { BuildPanel(); UiLayer.Raise(canvasRoot); }
        else { if (panel != null) Destroy(panel); UiLayer.Lower(canvasRoot, 200); }
    }

    // ---------------------------------------------------------------
    //  Panel
    // ---------------------------------------------------------------
    private const float StatusW = 250f;
    private const float BtnW = 180f;
    private const float BtnH = 54f;

    private void BuildPanel()
    {
        if (panel != null) Destroy(panel);

        float total = StatusW + BtnW + 18f + 24f;

        RectTransform pr = UiTheme.Panel(canvasRoot.transform, "NavyPanel", UiTheme.PanelBg, true);
        panel = pr.gameObject;
        pr.anchorMin = pr.anchorMax = pr.pivot = Vector2.zero;
        pr.sizeDelta = new Vector2(total, 0f);
        pr.anchoredPosition = DockPos + new Vector2(toggleButtonSize.x + 10f, 0f); // opens to the RIGHT of the dock

        UiTheme.VStack(panel, 0, 0);
        ContentSizeFitter csf = panel.AddComponent<ContentSizeFitter>();
        csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
        csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;

        UiTheme.Header(panel.transform, "NAVY COMMAND", "Orders for your fleet", TogglePanel);

        // wide layout: status on the left, vertical button column on the right
        GameObject body = UiTheme.Container(panel.transform, "Body");
        UiTheme.HStack(body, 12, 18f);

        // ---- left column: status + tip ----
        GameObject left = UiTheme.Container(body.transform, "StatusCol");
        UiTheme.VStack(left, 0, 4);
        UiTheme.Size(left, StatusW, -1);
        UiTheme.SectionLabel(left.transform, "FLEET STATUS");
        RectTransform card = UiTheme.Panel(left.transform, "StatusCard", UiTheme.CardBg, false);
        UiTheme.Size(card.gameObject, StatusW, 100);
        statusLabel = UiTheme.Label(card, "", 14, FontStyle.Normal, UiTheme.TextMain, TextAnchor.MiddleLeft);
        UiTheme.Stretch(statusLabel.rectTransform, 14, 6, 10, 6);
        Text hint = UiTheme.Label(left.transform, "Tip: select a boat (tap it, or Select Next Boat), then tap open water to sail there. Right-click cancels.",
            12, FontStyle.Italic, UiTheme.TextDim, TextAnchor.UpperLeft);
        UiTheme.Size(hint.gameObject, StatusW, 70);

        // ---- right column: fleet orders, stacked vertically ----
        GameObject right = UiTheme.Container(body.transform, "OrdersCol");
        UiTheme.VStack(right, 0, Gap);
        UiTheme.Size(right, BtnW, -1);
        UiTheme.SectionLabel(right.transform, "FLEET ORDERS");

        Text t, d;
        Button b1 = UiTheme.MakeButton(right.transform, "Launch Boat", "Deploy at your port", UiTheme.BtnGreen,
            () => { if (navy != null) navy.SpawnBoatAtPort(); RefreshStatus(); }, out t, out d);
        Button b2 = UiTheme.MakeButton(right.transform, "Select Next Boat", "Cycle your boats", UiTheme.BtnNeutral,
            () => { if (navy != null) navy.SelectNextBoat(); RefreshStatus(); }, out t, out d);
        Button b3 = UiTheme.MakeButton(right.transform, "Deselect", "Clear selection", UiTheme.BtnNeutral,
            () => { if (navy != null) navy.CancelNavyAction(); RefreshStatus(); }, out t, out d);
        Button b4 = UiTheme.MakeButton(right.transform, "Scuttle Boat", "Destroy selected boat", UiTheme.BtnRed,
            () => { if (navy != null) navy.ScuttleSelectedBoat(); RefreshStatus(); }, out t, out d);
        foreach (Button b in new[] { b1, b2, b3, b4 }) UiTheme.Size(b.gameObject, BtnW, BtnH);

        RefreshStatus();
    }

    private void RefreshStatus()
    {
        if (statusLabel == null) return;
        if (navy == null) { statusLabel.text = "<color=#e08080>No Navy component found in the scene.</color>"; return; }

        float cost = navy.GetLaunchCost(GameState.SelectedPlayerCountryId);
        string port = cost >= 0f
            ? "<color=#8fd18f>Ready</color>   (launch cost $" + cost.ToString("N0") + ")"
            : "<color=#e08080>No port</color>";

        statusLabel.text =
            "<color=#9fb0c6>Boats at sea:</color>   <b>" + navy.BoatCount + "</b>\n" +
            "<color=#9fb0c6>Selected boat:</color>   <b>" + (navy.HasSelection ? "Yes" : "None") + "</b>\n" +
            "<color=#9fb0c6>Naval port:</color>   " + port;
    }
}