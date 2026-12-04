using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// Builds its own Canvas/panel/grid at runtime -- no prefab or Inspector wiring needed.
/// Call PortraitPickerUI.Show(...) from anywhere to pop up a scrollable grid of portrait cards
/// and get a callback with the chosen index. Close with the X, by clicking outside, or with Esc.
/// Needs UiTheme.cs.
/// </summary>
public class PortraitPickerUI : MonoBehaviour
{
    private static PortraitPickerUI instance;

    public static void Show(string title, List<string> names, List<Sprite> portraits, List<string> subtitles, Action<int> onPicked)
    {
        if (instance == null)
        {
            GameObject go = new GameObject("PortraitPickerUI");
            DontDestroyOnLoad(go);
            instance = go.AddComponent<PortraitPickerUI>();
        }
        instance.BuildAndShow(title, names, portraits, subtitles, onPicked);
    }

    private const float PanelW = 720f;
    private const float PanelH = 540f;
    private const float CardW = 152f;
    private const float CardH = 196f;
    private const float Gap = 12f;

    private GameObject canvasRoot;

    void Update()
    {
        if (canvasRoot != null && Input.GetKeyDown(KeyCode.Escape)) Close();
    }

    private void Close()
    {
        if (canvasRoot != null) Destroy(canvasRoot);
    }

    private void BuildAndShow(string title, List<string> names, List<Sprite> portraits, List<string> subtitles, Action<int> onPicked)
    {
        if (canvasRoot != null) Destroy(canvasRoot);
        HudUIKit.EnsureEventSystem();

        canvasRoot = UiTheme.MakeCanvas("PortraitPickerCanvas", 500);
        UiLayer.Raise(canvasRoot);
        int count = names != null ? names.Count : 0;

        // ---- dim background (click outside to close) ----
        RectTransform dim = UiTheme.Panel(canvasRoot.transform, "Dim", UiTheme.Dim, false);
        UiTheme.Stretch(dim);
        Button dimBtn = dim.gameObject.AddComponent<Button>();
        dimBtn.transition = Selectable.Transition.None;
        dimBtn.onClick.AddListener(Close);

        // ---- panel ----
        RectTransform panel = UiTheme.Panel(canvasRoot.transform, "PickerPanel", UiTheme.PanelBg, true);
        panel.anchorMin = panel.anchorMax = panel.pivot = new Vector2(0.5f, 0.5f);
        panel.sizeDelta = new Vector2(PanelW, PanelH);
        panel.anchoredPosition = Vector2.zero;
        UiTheme.VStack(panel.gameObject, 0, 0);

        UiTheme.Header(panel, title.ToUpper(), count + (count == 1 ? " candidate available" : " candidates available"), Close);

        // ---- scroll area ----
        RectTransform scrollRt = UiTheme.Panel(panel, "Scroll", new Color(0.05f, 0.06f, 0.09f, 1f), false);
        UiTheme.Size(scrollRt.gameObject, -1, -1).flexibleHeight = 1;
        scrollRt.gameObject.AddComponent<RectMask2D>();

        GameObject content = new GameObject("Content", typeof(RectTransform));
        content.transform.SetParent(scrollRt, false);
        RectTransform contentRt = content.GetComponent<RectTransform>();
        contentRt.anchorMin = new Vector2(0f, 1f);
        contentRt.anchorMax = new Vector2(1f, 1f);
        contentRt.pivot = new Vector2(0.5f, 1f);
        contentRt.anchoredPosition = Vector2.zero;
        contentRt.sizeDelta = Vector2.zero;

        GridLayoutGroup glg = content.AddComponent<GridLayoutGroup>();
        glg.cellSize = new Vector2(CardW, CardH);
        glg.spacing = new Vector2(Gap, Gap);
        glg.padding = new RectOffset(16, 16, 16, 16);
        glg.childAlignment = TextAnchor.UpperCenter;
        glg.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
        glg.constraintCount = 4;

        ContentSizeFitter csf = content.AddComponent<ContentSizeFitter>();
        csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

        ScrollRect sr = scrollRt.gameObject.AddComponent<ScrollRect>();
        sr.viewport = scrollRt;
        sr.content = contentRt;
        sr.horizontal = false;
        sr.vertical = true;
        sr.movementType = ScrollRect.MovementType.Clamped;
        sr.scrollSensitivity = 30f;

        // ---- empty state ----
        if (count == 0)
        {
            Text empty = UiTheme.Label(scrollRt, "Nobody is available right now.", 16, FontStyle.Italic, UiTheme.TextDim);
            return;
        }

        // ---- cards ----
        for (int i = 0; i < count; i++)
        {
            int idx = i;
            Sprite portrait = (portraits != null && idx < portraits.Count) ? portraits[idx] : null;
            string sub = (subtitles != null && idx < subtitles.Count) ? subtitles[idx] : "";
            BuildCard(content.transform, names[idx], sub, portrait, () =>
            {
                if (onPicked != null) onPicked(idx);
                Close();
            });
        }
    }

    private void BuildCard(Transform parent, string name, string subtitle, Sprite portrait, UnityEngine.Events.UnityAction onClick)
    {
        Sprite saved = PortraitFetcher.Instance.TryGetLocal(name);   // Resources/Portraits/<name> overrides the roster's generated face
        if (saved != null) portrait = saved;

        RectTransform card = UiTheme.Panel(parent, name + "Card", UiTheme.BtnNeutral, false);
        Image cardImg = card.GetComponent<Image>();
        Outline o = card.gameObject.AddComponent<Outline>();
        o.effectColor = UiTheme.SoftBorder;
        o.effectDistance = new Vector2(1f, -1f);

        Button b = card.gameObject.AddComponent<Button>();
        b.targetGraphic = cardImg;
        ColorBlock cb = b.colors;
        cb.normalColor = new Color(0.80f, 0.80f, 0.80f, 1f);
        cb.highlightedColor = Color.white;
        cb.pressedColor = new Color(0.60f, 0.60f, 0.60f, 1f);
        cb.selectedColor = new Color(0.80f, 0.80f, 0.80f, 1f);
        cb.fadeDuration = 0.08f;
        b.colors = cb;
        b.onClick.AddListener(onClick);

        // portrait frame (placeholder "?" when there is no sprite)
        RectTransform frame = UiTheme.Panel(card, "Frame", new Color(0.05f, 0.06f, 0.08f, 1f), true);
        frame.anchorMin = frame.anchorMax = frame.pivot = new Vector2(0.5f, 1f);
        frame.sizeDelta = new Vector2(100f, 100f);
        frame.anchoredPosition = new Vector2(0f, -12f);
        frame.GetComponent<Image>().raycastTarget = false;

        if (portrait != null)
        {
            Image img = frame.GetComponent<Image>();
            img.sprite = portrait;
            img.color = Color.white;
            img.preserveAspect = true;
        }
        else
        {
            Text placeholder = UiTheme.Label(frame, "?", 38, FontStyle.Bold, UiTheme.TextDim);
            Image frameImg = frame.GetComponent<Image>();
            // Real photo (Wikipedia thumbnail / Resources/Portraits) -> random face fallback
            PortraitFetcher.Instance.RequestPerson(name, false, spr =>
            {
                if (spr == null || frameImg == null) return;   // picker may have been closed
                frameImg.sprite = spr;
                frameImg.color = Color.white;
                frameImg.preserveAspect = true;
                if (placeholder != null) placeholder.gameObject.SetActive(false);
            });
        }

        // name + subtitle
        string txt = "<b>" + name + "</b>";
        if (!string.IsNullOrEmpty(subtitle)) txt += "\n<size=11><color=#b4c0d0>" + subtitle + "</color></size>";
        Text label = UiTheme.Label(card, txt, 14, FontStyle.Normal, UiTheme.TextMain, TextAnchor.UpperCenter);
        label.rectTransform.anchorMin = Vector2.zero;
        label.rectTransform.anchorMax = new Vector2(1f, 0f);
        label.rectTransform.pivot = new Vector2(0.5f, 0f);
        label.rectTransform.sizeDelta = new Vector2(-12f, 74f);
        label.rectTransform.anchoredPosition = new Vector2(0f, 6f);
    }
}