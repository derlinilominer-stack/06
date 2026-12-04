using UnityEngine;
using UnityEngine.UI;
using System.Collections.Generic;

public class CivilWarFactionPickerUI : MonoBehaviour
{
    public static CivilWarFactionPickerUI Instance { get; private set; }

    private GameObject rootModalObj;
    private Transform cardContainer;

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }

        BuildPickerModal();
        rootModalObj.SetActive(false);
    }

    public void ShowPicker(int originalCountryId, string originalName, List<int> factionIds, Dictionary<int, string> factionNames, Dictionary<int, string> blurbs = null)
    {
        if (rootModalObj == null) BuildPickerModal();

        // Clear previous cards
        for (int i = cardContainer.childCount - 1; i >= 0; i--)
            Destroy(cardContainer.GetChild(i).gameObject);

        foreach (int fId in factionIds)
        {
            string fName = factionNames.TryGetValue(fId, out string fn) ? fn : $"Faction #{fId}";
            string blurb = null;
            if (blurbs != null) blurbs.TryGetValue(fId, out blurb);
            CreateFactionOptionCard(fId, fName, fId == originalCountryId, blurb);
        }

        rootModalObj.SetActive(true);
    }

    private void CreateFactionOptionCard(int factionId, string factionName, bool isLoyalist, string blurb = null)
    {
        GameObject card = new GameObject("FactionCard_" + factionId);
        card.transform.SetParent(cardContainer, false);
        Image bg = card.AddComponent<Image>();
        bg.color = isLoyalist ? new Color(0.14f, 0.20f, 0.28f, 1f) : new Color(0.28f, 0.14f, 0.16f, 1f);
        card.GetComponent<RectTransform>().sizeDelta = new Vector2(0f, 80f);

        GameObject txtObj = new GameObject("Text");
        txtObj.transform.SetParent(card.transform, false);
        Text t = txtObj.AddComponent<Text>();
        t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        t.fontSize = 14;
        t.fontStyle = FontStyle.Bold;
        t.color = Color.white;
        t.alignment = TextAnchor.MiddleLeft;
        string tag = isLoyalist ? "<color=cyan>[LOYALIST GOVERNMENT]</color>" : "<color=red>[REBEL REVOLUTION]</color>";
        string desc = string.IsNullOrEmpty(blurb) ? "Command this faction's armed divisions and secure national victory." : blurb;
        t.text = $"  {tag} <b>{factionName.ToUpper()}</b>\n  <size=11><color=#aaaaaa>{desc}</color></size>";
        RectTransform tRt = txtObj.GetComponent<RectTransform>();
        tRt.anchorMin = Vector2.zero; tRt.anchorMax = Vector2.one;
        tRt.offsetMin = new Vector2(15f, 0f); tRt.offsetMax = new Vector2(-160f, 0f);

        // Play Button
        GameObject btnObj = new GameObject("PlayBtn");
        btnObj.transform.SetParent(card.transform, false);
        Image btnImg = btnObj.AddComponent<Image>();
        btnImg.color = new Color(0.18f, 0.65f, 0.35f, 1f);
        Button btn = btnObj.AddComponent<Button>();
        RectTransform bRt = btnObj.GetComponent<RectTransform>();
        bRt.anchorMin = new Vector2(1f, 0.5f);
        bRt.anchorMax = new Vector2(1f, 0.5f);
        bRt.pivot = new Vector2(1f, 0.5f);
        bRt.sizeDelta = new Vector2(140f, 44f);
        bRt.anchoredPosition = new Vector2(-15f, 0f);

        GameObject btTxtObj = new GameObject("Text");
        btTxtObj.transform.SetParent(btnObj.transform, false);
        Text btTxt = btTxtObj.AddComponent<Text>();
        btTxt.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        btTxt.text = "TAKE COMMAND";
        btTxt.fontSize = 12;
        btTxt.fontStyle = FontStyle.Bold;
        btTxt.alignment = TextAnchor.MiddleCenter;
        btTxt.color = Color.white;
        btTxtObj.GetComponent<RectTransform>().sizeDelta = bRt.sizeDelta;

        int selectedId = factionId;
        string selectedName = factionName;
        btn.onClick.AddListener(() => SelectFactionToPlay(selectedId, selectedName));
    }

    private void SelectFactionToPlay(int factionId, string factionName)
    {
        rootModalObj.SetActive(false);

        GameState.SelectedPlayerCountryId = factionId;
        GameState.SelectedPlayerCountryName = factionName;

        // Reassign unit controls
        foreach (var troop in TroopUnit.AllActiveTroops)
        {
            if (troop != null)
            {
                if (troop.ownerCountryId == factionId)
                {
                    troop.ActivateAsPlayerControlled();
                }
                else
                {
                    troop.isPlayerControlled = false;
                }
            }
        }

        // Center Camera on New Faction's Territory
        ProvinceSelector prov = FindObjectOfType<ProvinceSelector>();
        if (prov != null)
        {
            prov.CenterCameraOnPlayerCountry(factionId, Camera.main, prov.GetComponent<Collider>());
        }

        if (HOI4CommandUI.Instance != null)
        {
            HOI4CommandUI.Instance.RefreshTabs();
        }

        Debug.Log($"<color=green><b>[FACTION SELECTED]</b></color> You now command <b>{factionName}</b> (Country ID: {factionId})!");
    }

    private void BuildPickerModal()
    {
        rootModalObj = new GameObject("CivilWarFactionPicker_Canvas");
        Canvas canvas = rootModalObj.AddComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        canvas.sortingOrder = 110; // Over top of supreme command

        CanvasScaler scaler = rootModalObj.AddComponent<CanvasScaler>();
        scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
        scaler.referenceResolution = new Vector2(1920, 1080);
        rootModalObj.AddComponent<GraphicRaycaster>();

        GameObject backdrop = new GameObject("Backdrop");
        backdrop.transform.SetParent(rootModalObj.transform, false);
        Image bImg = backdrop.AddComponent<Image>();
        bImg.color = new Color(0f, 0f, 0f, 0.85f);
        RectTransform bRt = backdrop.GetComponent<RectTransform>();
        bRt.anchorMin = Vector2.zero; bRt.anchorMax = Vector2.one;

        GameObject panel = new GameObject("ModalPanel");
        panel.transform.SetParent(backdrop.transform, false);
        Image pImg = panel.AddComponent<Image>();
        pImg.color = new Color(0.10f, 0.12f, 0.16f, 0.98f);
        RectTransform pRt = panel.GetComponent<RectTransform>();
        pRt.anchorMin = new Vector2(0.5f, 0.5f);
        pRt.anchorMax = new Vector2(0.5f, 0.5f);
        pRt.sizeDelta = new Vector2(680f, 480f);

        GameObject header = new GameObject("Header");
        header.transform.SetParent(panel.transform, false);
        Text ht = header.AddComponent<Text>();
        ht.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
        ht.fontSize = 18;
        ht.fontStyle = FontStyle.Bold;
        ht.alignment = TextAnchor.MiddleCenter;
        ht.color = Color.red;
        ht.text = "⚡ CIVIL WAR BREAKS OUT: CHOOSE YOUR SIDE ⚡";
        RectTransform hRt = header.GetComponent<RectTransform>();
        hRt.anchorMin = new Vector2(0f, 1f); hRt.anchorMax = new Vector2(1f, 1f);
        hRt.pivot = new Vector2(0.5f, 1f);
        hRt.sizeDelta = new Vector2(0f, 55f);
        hRt.anchoredPosition = new Vector2(0f, -10f);

        GameObject containerObj = new GameObject("CardContainer");
        containerObj.transform.SetParent(panel.transform, false);
        cardContainer = containerObj.transform;
        RectTransform cRt = containerObj.AddComponent<RectTransform>();
        cRt.anchorMin = new Vector2(0f, 0f); cRt.anchorMax = new Vector2(1f, 1f);
        cRt.offsetMin = new Vector2(25f, 25f); cRt.offsetMax = new Vector2(-25f, -70f);

        VerticalLayoutGroup vlg = containerObj.AddComponent<VerticalLayoutGroup>();
        vlg.childControlWidth = true; vlg.childControlHeight = false;
        vlg.spacing = 15f;
    }
}