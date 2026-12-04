using UnityEngine;
using UnityEngine.UI;
using UnityEngine.Events;
using UnityEngine.EventSystems;

/// <summary>
/// One place that decides where every HUD button lives: a stack on the RIGHT side of the screen.
///   0 SUPREME COMMAND   1 CONSTRUCTION   2 AIRFORCE   3 NUCLEAR PROGRAM   4 INTELLIGENCE   5 POLITICS
/// </summary>
public static class HudLayout
{
    public const int SlotSupreme = 0, SlotConstruction = 1, SlotAirforce = 2, SlotNuclear = 3, SlotIntel = 4, SlotPolitics = 5;

    public const float ButtonW = 250f, ButtonH = 44f, Margin = 18f, Top = 70f, Step = 52f;

    /// <summary>Right edge offset for side windows that open next to the button stack.</summary>
    public static float SideWindowRight { get { return -(Margin + ButtonW + 12f); } }

    public static void PlaceButton(RectTransform rt, int slot)
    {
        rt.anchorMin = rt.anchorMax = new Vector2(1f, 1f);
        rt.pivot = new Vector2(1f, 1f);
        rt.sizeDelta = new Vector2(ButtonW, ButtonH);
        rt.anchoredPosition = new Vector2(-Margin, -(Top + slot * Step));
    }

    /// <summary>True while a placement or an intel-target pick wants the map click for itself.</summary>
    public static bool BlocksMapClicks
    {
        get
        {
            if (BuildPlacementManager.Instance != null && BuildPlacementManager.Instance.BlocksMapClicks) return true;
            if (IntelligenceManager.Instance != null && IntelligenceManager.Instance.BlocksMapClicks) return true;
            return false;
        }
    }
}

/// <summary>Small helpers shared by the code-built UIs (same look as the HOI4 window).</summary>
public static class HudUIKit
{
    private static Font font;

    public static Font GetFont()
    {
        if (font != null) return font;
        try { font = Resources.GetBuiltinResource<Font>("Arial.ttf"); } catch { }
        if (font == null) { try { font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf"); } catch { } }
        if (font == null) font = Font.CreateDynamicFontFromOSFont("Arial", 14);
        return font;
    }

    public static void EnsureEventSystem()
    {
        if (Object.FindObjectOfType<EventSystem>() == null)
        {
            GameObject es = new GameObject("EventSystem");
            es.AddComponent<EventSystem>();
            es.AddComponent<StandaloneInputModule>();
        }
    }

    public static GameObject MakeCanvas(string name, int sortingOrder)
    {
        GameObject go = new GameObject(name);
        Canvas canvas = go.AddComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        canvas.sortingOrder = sortingOrder;
        CanvasScaler scaler = go.AddComponent<CanvasScaler>();
        scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
        scaler.referenceResolution = new Vector2(1920, 1080);
        go.AddComponent<GraphicRaycaster>();
        return go;
    }

    /// <summary>Top-left anchored rect (x right, y DOWN) - used for everything inside windows.</summary>
    public static RectTransform MakeRect(string name, Transform parent, float x, float y, float w, float h)
    {
        GameObject go = new GameObject(name, typeof(RectTransform));
        go.transform.SetParent(parent, false);
        RectTransform rt = go.GetComponent<RectTransform>();
        rt.anchorMin = rt.anchorMax = new Vector2(0f, 1f);
        rt.pivot = new Vector2(0f, 1f);
        rt.anchoredPosition = new Vector2(x, -y);
        rt.sizeDelta = new Vector2(w, h);
        return rt;
    }

    public static Image MakeImage(string name, Transform parent, float x, float y, float w, float h, Color c)
    {
        RectTransform rt = MakeRect(name, parent, x, y, w, h);
        Image img = rt.gameObject.AddComponent<Image>();
        img.color = c;
        return img;
    }

    public static Text MakeText(Transform parent, string name, float x, float y, float w, float h, int size, TextAnchor anchor, Color color, FontStyle style)
    {
        RectTransform rt = MakeRect(name, parent, x, y, w, h);
        Text t = rt.gameObject.AddComponent<Text>();
        t.font = GetFont();
        t.fontSize = size;
        t.fontStyle = style;
        t.alignment = anchor;
        t.color = color;
        t.supportRichText = true;
        t.horizontalOverflow = HorizontalWrapMode.Wrap;
        t.verticalOverflow = VerticalWrapMode.Truncate;
        t.raycastTarget = false;
        return t;
    }

    public static Button MakeButton(Transform parent, string name, string label, float x, float y, float w, float h, UnityAction onClick, out Text labelText)
    {
        Image img = MakeImage(name, parent, x, y, w, h, new Color(0.22f, 0.30f, 0.42f, 1f));
        Button b = img.gameObject.AddComponent<Button>();
        b.onClick.AddListener(onClick);
        labelText = MakeText(img.transform, "Label", 0, 0, w, h, 12, TextAnchor.MiddleCenter, Color.white, FontStyle.Bold);
        labelText.text = label;
        return b;
    }

    /// <summary>A button in the right-hand HUD stack.</summary>
    public static Button MakeHudButton(Transform canvas, string name, int slot, UnityAction onClick, out Image bg, out Text label)
    {
        bg = MakeImage(name, canvas, 0, 0, HudLayout.ButtonW, HudLayout.ButtonH, new Color(0.12f, 0.16f, 0.22f, 0.95f));
        HudLayout.PlaceButton(bg.rectTransform, slot);
        Button b = bg.gameObject.AddComponent<Button>();
        b.onClick.AddListener(onClick);
        label = MakeText(bg.transform, "Label", 0, 0, HudLayout.ButtonW, HudLayout.ButtonH, 12, TextAnchor.MiddleCenter, Color.white, FontStyle.Bold);
        return b;
    }

    /// <summary>A window anchored to the top-right (rightOffset is negative = distance from the right edge).</summary>
    public static Image MakeRightWindow(Transform canvas, string name, float w, float h, float rightOffset, float top, Color bg)
    {
        GameObject go = new GameObject(name, typeof(RectTransform));
        go.transform.SetParent(canvas, false);
        RectTransform rt = go.GetComponent<RectTransform>();
        rt.anchorMin = rt.anchorMax = new Vector2(1f, 1f);
        rt.pivot = new Vector2(1f, 1f);
        rt.sizeDelta = new Vector2(w, h);
        rt.anchoredPosition = new Vector2(rightOffset, -top);
        Image img = go.AddComponent<Image>();
        img.color = bg;
        return img;
    }
}
