using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// HOI4 3D World Battle Bubble
/// Floats above engaged divisions. Displays battle advantage (0 - 100).
/// Turns Green when friendly forces are winning, Yellow when contested, and Red when losing.
/// </summary>
public class CombatBattleBubble : MonoBehaviour
{
    private TroopUnit parentTroop;
    private Canvas bubbleCanvas;
    private Image bubbleBackground;
    private Image progressFill;
    private Text scoreText;

    private static readonly Color ColorWinning = new Color(0.18f, 0.85f, 0.35f, 0.95f);
    private static readonly Color ColorContested = new Color(0.95f, 0.80f, 0.20f, 0.95f);
    private static readonly Color ColorLosing = new Color(0.92f, 0.22f, 0.22f, 0.95f);

    public static CombatBattleBubble Attach(TroopUnit troop)
    {
        if (troop == null) return null;
        CombatBattleBubble existing = troop.GetComponentInChildren<CombatBattleBubble>();
        if (existing != null) return existing;

        GameObject bubbleObj = new GameObject("CombatBattleBubble");
        bubbleObj.transform.SetParent(troop.transform, false);
        bubbleObj.transform.localPosition = new Vector3(0f, 3.2f, 0f);

        CombatBattleBubble bubble = bubbleObj.AddComponent<CombatBattleBubble>();
        bubble.parentTroop = troop;
        bubble.BuildBubbleUI();
        return bubble;
    }

    private void BuildBubbleUI()
    {
        bubbleCanvas = gameObject.AddComponent<Canvas>();
        bubbleCanvas.renderMode = RenderMode.WorldSpace;
        bubbleCanvas.sortingOrder = 80;

        RectTransform cRt = bubbleCanvas.GetComponent<RectTransform>();
        cRt.sizeDelta = new Vector2(48f, 48f);
        transform.localScale = Vector3.one * 0.045f;

        // Background Circle
        GameObject bgObj = new GameObject("Background");
        bgObj.transform.SetParent(transform, false);
        bubbleBackground = bgObj.AddComponent<Image>();
        bubbleBackground.color = new Color(0.1f, 0.12f, 0.15f, 0.95f);
        RectTransform bgRt = bgObj.GetComponent<RectTransform>();
        bgRt.sizeDelta = new Vector2(44f, 44f);

        // Circular Fill
        GameObject fillObj = new GameObject("ProgressFill");
        fillObj.transform.SetParent(transform, false);
        progressFill = fillObj.AddComponent<Image>();
        progressFill.color = ColorContested;
        RectTransform fRt = fillObj.GetComponent<RectTransform>();
        fRt.sizeDelta = new Vector2(38f, 38f);

        // Score Text
        GameObject txtObj = new GameObject("ScoreText");
        txtObj.transform.SetParent(transform, false);
        scoreText = txtObj.AddComponent<Text>();
        scoreText.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        scoreText.alignment = TextAnchor.MiddleCenter;
        scoreText.fontSize = 20;
        scoreText.fontStyle = FontStyle.Bold;
        scoreText.color = Color.white;
        txtObj.GetComponent<RectTransform>().sizeDelta = new Vector2(44f, 44f);
    }

    void LateUpdate()
    {
        if (parentTroop == null || parentTroop.currentState != TroopUnit.TroopState.Combat || parentTroop.currentEnemyTarget == null)
        {
            Destroy(gameObject);
            return;
        }

        // Always face camera
        if (Camera.main != null)
        {
            transform.rotation = Camera.main.transform.rotation;
        }

        UpdateBattleProgress();
    }

    private void UpdateBattleProgress()
    {
        TroopUnit enemy = parentTroop.currentEnemyTarget;
        if (enemy == null) return;

        float myCombatPower = (parentTroop.currentOrganization * 0.7f) + (parentTroop.health * 0.3f);
        float enemyCombatPower = (enemy.currentOrganization * 0.7f) + (enemy.health * 0.3f);
        float total = myCombatPower + enemyCombatPower;

        float progress = total > 0.001f ? (myCombatPower / total) * 100f : 50f;
        int score = Mathf.Clamp(Mathf.RoundToInt(progress), 1, 99);

        scoreText.text = score.ToString();

        // Color coding: player or friendly unit perspective
        Color bubbleColor;
        if (score >= 56)
        {
            bubbleColor = Color.Lerp(ColorContested, ColorWinning, (score - 55f) / 45f);
        }
        else if (score <= 44)
        {
            bubbleColor = Color.Lerp(ColorLosing, ColorContested, score / 45f);
        }
        else
        {
            bubbleColor = ColorContested;
        }

        progressFill.color = bubbleColor;
    }
}