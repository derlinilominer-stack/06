using UnityEngine;
using UnityEngine.UI;

public class EquipmentPanelUI : MonoBehaviour
{
    [Header("UI Integration")]
    public RectTransform customParentContainer;

    [Header("Layout & Positioning")]
    public Vector2 anchoredPosition = new Vector2(-20f, -20f);
    public Vector2 panelSize = new Vector2(250f, 190f);
    public TextAnchor panelAnchor = TextAnchor.UpperRight; // Fixed: Unity uses UpperRight instead of TopRight
    public float refreshInterval = 0.5f;

    private Text titleText;
    private Text manpowerText;
    private Text tankText;
    private Text heliText;
    private Text artilleryText;
    private Text motorizedText;

    private float nextRefresh;

    void Start()
    {
        BuildUI();
    }

    void Update()
    {
        if (Time.time < nextRefresh) return;
        nextRefresh = Time.time + refreshInterval;
        Refresh();
    }

    private void BuildUI()
    {
        Transform parentTransform = customParentContainer != null ? customParentContainer : transform;

        GameObject panel = new GameObject("EquipmentPanel_Dedicated");
        panel.transform.SetParent(parentTransform, false);
        Image bg = panel.AddComponent<Image>();
        bg.color = new Color(0.1f, 0.1f, 0.12f, 0.85f);

        RectTransform panelRect = panel.GetComponent<RectTransform>();
        ConfigureRectTransform(panelRect);

        Font font = Resources.GetBuiltinResource<Font>("Arial.ttf");

        titleText = CreateLine(panel.transform, font, "EQUIPMENT RESERVES", 0, 16, FontStyle.Bold, Color.cyan);
        manpowerText = CreateLine(panel.transform, font, "Manpower: --", 1, 13, FontStyle.Normal, Color.white);
        tankText = CreateLine(panel.transform, font, "Tanks: --", 2, 13, FontStyle.Normal, new Color(0.85f, 0.85f, 1f));
        heliText = CreateLine(panel.transform, font, "Helicopters: --", 3, 13, FontStyle.Normal, new Color(0.85f, 1f, 0.85f));
        artilleryText = CreateLine(panel.transform, font, "Artillery: --", 4, 13, FontStyle.Normal, new Color(1f, 0.9f, 0.7f));
        motorizedText = CreateLine(panel.transform, font, "Motorized: --", 5, 13, FontStyle.Normal, new Color(1f, 0.85f, 0.85f));
    }

    private void ConfigureRectTransform(RectTransform rect)
    {
        rect.sizeDelta = panelSize;
        rect.anchoredPosition = anchoredPosition;

        switch (panelAnchor)
        {
            case TextAnchor.UpperLeft:
                rect.anchorMin = new Vector2(0f, 1f); rect.anchorMax = new Vector2(0f, 1f); rect.pivot = new Vector2(0f, 1f);
                break;
            case TextAnchor.UpperRight:
                rect.anchorMin = new Vector2(1f, 1f); rect.anchorMax = new Vector2(1f, 1f); rect.pivot = new Vector2(1f, 1f);
                break;
            case TextAnchor.LowerLeft:
                rect.anchorMin = new Vector2(0f, 0f); rect.anchorMax = new Vector2(0f, 0f); rect.pivot = new Vector2(0f, 0f);
                break;
            case TextAnchor.LowerRight:
                rect.anchorMin = new Vector2(1f, 0f); rect.anchorMax = new Vector2(1f, 0f); rect.pivot = new Vector2(1f, 0f);
                break;
            default:
                rect.anchorMin = new Vector2(1f, 1f); rect.anchorMax = new Vector2(1f, 1f); rect.pivot = new Vector2(1f, 1f);
                break;
        }
    }

    private Text CreateLine(Transform parent, Font font, string initial, int row, int fontSize, FontStyle style, Color color)
    {
        GameObject lineObj = new GameObject("Line_" + row);
        lineObj.transform.SetParent(parent, false);

        Text text = lineObj.AddComponent<Text>();
        text.font = font;
        text.fontSize = fontSize;
        text.fontStyle = style;
        text.color = color;
        text.alignment = TextAnchor.MiddleLeft;
        text.text = initial;

        RectTransform rect = lineObj.GetComponent<RectTransform>();
        rect.anchorMin = new Vector2(0f, 1f);
        rect.anchorMax = new Vector2(1f, 1f);
        rect.pivot = new Vector2(0f, 1f);
        rect.sizeDelta = new Vector2(-16f, 24f);
        rect.anchoredPosition = new Vector2(8f, -6f - row * 26f);

        return text;
    }

    private void Refresh()
    {
        if (EquipmentManager.Instance == null) return;

        int countryId = GameState.SelectedPlayerCountryId;
        CountryEquipmentPool pool = EquipmentManager.Instance.GetPool(countryId);

        if (manpowerText != null) manpowerText.text = $"Manpower: {Mathf.FloorToInt(pool.manpower):N0}";
        if (tankText != null) tankText.text = $"Tanks: {Mathf.FloorToInt(pool.tanks):N0}";
        if (heliText != null) heliText.text = $"Helicopters: {Mathf.FloorToInt(pool.helis):N0}";
        if (artilleryText != null) artilleryText.text = $"Artillery: {Mathf.FloorToInt(pool.artillery):N0}";
        if (motorizedText != null) motorizedText.text = $"Motorized: {Mathf.FloorToInt(pool.motorizedVehicles):N0}";
    }
}