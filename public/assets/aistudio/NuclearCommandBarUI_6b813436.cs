using System.Collections.Generic;
using System.IO;
using System.Reflection;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.Video;

/// <summary>
/// Nuclear Command: bottom-left dock toggle (restricted to the 9 nuclear powers).
/// Left side: Silo selection, target + flag badge, strike orders, and Dead Hand protocols[cite: 1, 2, 9].
/// Right side: Live video monitor playing your assigned VideoClip.
/// Top-right corner: Flashing red alert beacon.
/// Needs UiTheme.cs[cite: 1, 2].
/// </summary>
public class NuclearCommandBarUI : MonoBehaviour
{
    public static NuclearCommandBarUI Instance { get; private set; }

    [Header("Auto-found if left empty")]
    public SelectionManager selectionManager;
    public NuclearProgramManager nuclearProgramManager;
    public ProvinceSelector provinceSelector;

    [Header("Red Warning Beacon")]
    public bool enableRedBeacon = true;
    public float beaconFlashSpeed = 5.5f;
    public Color beaconBrightColor = new Color(1f, 0.14f, 0.10f, 1f);
    public Color beaconDimColor = new Color(0.32f, 0.03f, 0.03f, 0.45f);

    [Header("Right-Side Command Video")]
    [Tooltip("Drag your downloaded video clip (.mp4, .webm, etc.) here.")]
    public VideoClip commandVideoClip;
    [Tooltip("Optional fallback path inside a Resources folder (without extension), e.g. NuclearCommand/command_feed")]
    public string resourcesVideoPath = "NuclearCommand/command_feed";
    public bool loopVideo = true;
    public bool muteVideo = true;
    public float videoPanelWidth = 280f;

    [Header("Toggle button position")]
    public Vector2 toggleButtonAnchoredPos = new Vector2(16, 16);
    public Vector2 toggleButtonSize = new Vector2(200, 48);

    [Tooltip("Slot in the bottom-left button dock (0 = bottom).")]
    public int dockSlot = 2;

    private Vector2 DockPos
    {
        get { return new Vector2(toggleButtonAnchoredPos.x, toggleButtonAnchoredPos.y + dockSlot * (toggleButtonSize.y + 8f)); }
    }

    private const float LeftColW = 516f;
    private const float CellH = 60f;
    private const float Gap = 8f;

    private GameObject canvasRoot;
    private GameObject panel;
    private bool isOpen = false;

    private Button toggleButton;
    private Text toggleLabel;
    private Text statusLabel;

    // Flashing red beacon images (corner of panel + dock button)
    private Texture2D beaconGlowTexture;
    private Image dockBeaconHalo;
    private Image dockBeaconCore;
    private Image panelBeaconHalo;
    private Image panelBeaconCore;
    private Text panelBeaconTag;

    // Target + little flag next to it
    private Text targetLabel;
    private RawImage targetFlagImage;

    private float nextRefresh;

    // Video runtime objects
    private RenderTexture videoRenderTexture;
    private VideoPlayer videoPlayer;
    private RawImage videoRawImage;
    private Text videoPlaceholderText;

    private readonly Dictionary<string, Texture2D> flagCache = new Dictionary<string, Texture2D>();
    private string lastRenderedFlagKey = null;
    private int lastCountryId = int.MinValue;

    private struct ActionDef
    {
        public string title;
        public string description;
        public Color color;
        public System.Action action;
    }

    void Awake()
    {
        if (Instance == null) Instance = this;
        else { Destroy(gameObject); return; }
    }

    void Start()
    {
        if (selectionManager == null) selectionManager = FindObjectOfType<SelectionManager>();
        if (nuclearProgramManager == null) nuclearProgramManager = FindObjectOfType<NuclearProgramManager>();
        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();

        HudUIKit.EnsureEventSystem();
        BuildBeaconTexture();
        BuildToggleButton();
        RefreshAvailability();
    }

    void OnDestroy()
    {
        ReleaseVideoResources();
        if (beaconGlowTexture != null)
        {
            Destroy(beaconGlowTexture);
            beaconGlowTexture = null;
        }
        if (Instance == this) Instance = null;
    }

    void Update()
    {
        int currentId = GameState.SelectedPlayerCountryId;
        if (currentId != lastCountryId)
        {
            lastCountryId = currentId;
            RefreshAvailability();
        }

        UpdateFlashingBeacon();

        if (isOpen && Time.unscaledTime >= nextRefresh)
        {
            nextRefresh = Time.unscaledTime + 0.25f;
            RefreshAvailability();
            RefreshStatusCard();
            RefreshTargetAndFlag();
        }
    }

    // ---------------------------------------------------------------
    //  Flashing Red Warning Beacon
    // ---------------------------------------------------------------
    private void BuildBeaconTexture()
    {
        if (beaconGlowTexture != null) return;

        const int size = 64;
        beaconGlowTexture = new Texture2D(size, size, TextureFormat.RGBA32, false);
        beaconGlowTexture.wrapMode = TextureWrapMode.Clamp;

        Vector2 center = new Vector2((size - 1) * 0.5f, (size - 1) * 0.5f);
        float maxRadius = size * 0.5f;

        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float dist = Vector2.Distance(new Vector2(x, y), center) / maxRadius;
                float alpha = Mathf.Clamp01(1f - dist);
                alpha = alpha * alpha; // smooth radial falloff
                beaconGlowTexture.SetPixel(x, y, new Color(1f, 1f, 1f, alpha));
            }
        }
        beaconGlowTexture.Apply();
    }

    private Sprite CreateBeaconSprite()
    {
        if (beaconGlowTexture == null) BuildBeaconTexture();
        return Sprite.Create(
            beaconGlowTexture,
            new Rect(0, 0, beaconGlowTexture.width, beaconGlowTexture.height),
            new Vector2(0.5f, 0.5f));
    }

    private void CreateCornerBeacon(Transform parent, Vector2 anchoredPos, float size, bool showAlertText, out Image haloImg, out Image coreImg, out Text tagText)
    {
        GameObject root = new GameObject("RedWarningBeacon", typeof(RectTransform));
        root.transform.SetParent(parent, false);
        RectTransform rt = root.GetComponent<RectTransform>();
        rt.anchorMin = rt.anchorMax = rt.pivot = new Vector2(1f, 1f);
        rt.anchoredPosition = anchoredPos;
        rt.sizeDelta = new Vector2(size, size);

        // Soft outer glow halo
        GameObject haloGo = new GameObject("BeaconHalo", typeof(RectTransform));
        haloGo.transform.SetParent(root.transform, false);
        RectTransform hrt = haloGo.GetComponent<RectTransform>();
        hrt.anchorMin = Vector2.zero;
        hrt.anchorMax = Vector2.one;
        hrt.offsetMin = Vector2.zero;
        hrt.offsetMax = Vector2.zero;
        haloImg = haloGo.AddComponent<Image>();
        haloImg.sprite = CreateBeaconSprite();
        haloImg.color = beaconBrightColor;
        haloImg.raycastTarget = false;

        // Bright inner bulb core
        GameObject coreGo = new GameObject("BeaconCore", typeof(RectTransform));
        coreGo.transform.SetParent(root.transform, false);
        RectTransform crt = coreGo.GetComponent<RectTransform>();
        crt.anchorMin = new Vector2(0.28f, 0.28f);
        crt.anchorMax = new Vector2(0.72f, 0.72f);
        crt.offsetMin = Vector2.zero;
        crt.offsetMax = Vector2.zero;
        coreImg = coreGo.AddComponent<Image>();
        coreImg.sprite = CreateBeaconSprite();
        coreImg.color = Color.white;
        coreImg.raycastTarget = false;

        tagText = null;
        if (showAlertText)
        {
            tagText = UiTheme.Label(root.transform, "STRATEGIC ALERT", 10, FontStyle.Bold, beaconBrightColor, TextAnchor.MiddleRight);
            RectTransform trt = tagText.rectTransform;
            trt.anchorMin = trt.anchorMax = trt.pivot = new Vector2(1f, 0.5f);
            trt.sizeDelta = new Vector2(130f, 20f);
            trt.anchoredPosition = new Vector2(-size - 4f, 0f);
        }
    }

    private void UpdateFlashingBeacon()
    {
        bool allowed = IsPlayerNuclearPower();
        bool active = enableRedBeacon && allowed;

        // Smooth strobe pulse (works even when Time.timeScale == 0)
        float wave = 0.5f + 0.5f * Mathf.Sin(Time.unscaledTime * beaconFlashSpeed * Mathf.PI);
        float sharpPulse = Mathf.Pow(wave, 1.6f);

        Color haloCol = Color.Lerp(beaconDimColor, beaconBrightColor, sharpPulse);
        Color coreCol = Color.Lerp(new Color(0.55f, 0.06f, 0.06f, 0.65f), new Color(1f, 0.88f, 0.85f, 1f), sharpPulse);
        float haloScale = Mathf.Lerp(0.85f, 1.22f, sharpPulse);

        if (dockBeaconHalo != null && dockBeaconCore != null)
        {
            dockBeaconHalo.gameObject.SetActive(active);
            dockBeaconCore.gameObject.SetActive(active);
            if (active)
            {
                dockBeaconHalo.color = haloCol;
                dockBeaconHalo.rectTransform.localScale = Vector3.one * haloScale;
                dockBeaconCore.color = coreCol;
            }
        }

        if (panelBeaconHalo != null && panelBeaconCore != null)
        {
            panelBeaconHalo.gameObject.SetActive(active);
            panelBeaconCore.gameObject.SetActive(active);
            if (active)
            {
                panelBeaconHalo.color = haloCol;
                panelBeaconHalo.rectTransform.localScale = Vector3.one * haloScale;
                panelBeaconCore.color = coreCol;
                if (panelBeaconTag != null)
                {
                    panelBeaconTag.color = Color.Lerp(new Color(0.75f, 0.25f, 0.25f, 0.75f), beaconBrightColor, sharpPulse);
                }
            }
        }
    }

    // ---------------------------------------------------------------
    //  Nuclear Power Gate (9 powers only)[cite: 4, 5, 6]
    // ---------------------------------------------------------------
    private bool IsPlayerNuclearPower()
    {
        int playerId = GameState.SelectedPlayerCountryId;
        if (NuclearRegistry.IsNuclear(playerId)) return true; //[cite: 4]
        if (nuclearProgramManager != null && nuclearProgramManager.PlayerIsNuclear) return true; //[cite: 5, 6]
        if (NuclearProgramManager.Instance != null && NuclearProgramManager.Instance.PlayerIsNuclear) return true; //[cite: 5, 6]
        return false;
    }

    private void RefreshAvailability()
    {
        bool allowed = IsPlayerNuclearPower();

        if (toggleButton != null)
        {
            toggleButton.interactable = allowed;
            if (toggleLabel != null)
            {
                toggleLabel.text = allowed ? "NUCLEAR COMMAND" : "NUCLEAR CMD (LOCKED)";
            }
        }

        if (!allowed && isOpen)
        {
            ClosePanel();
        }
    }

    // ---------------------------------------------------------------
    //  Toggle button
    // ---------------------------------------------------------------
    private void BuildToggleButton()
    {
        canvasRoot = UiTheme.MakeCanvas("NuclearCommandCanvas", 200);

        Text t, d;
        Color btnCol = new Color(0.55f, 0.24f, 0.06f, 1f);
        Button b = UiTheme.MakeButton(canvasRoot.transform, "NUCLEAR COMMAND", "", btnCol, TogglePanel, out t, out d);
        RectTransform rt = (RectTransform)b.transform;
        rt.anchorMin = rt.anchorMax = rt.pivot = Vector2.zero;
        rt.sizeDelta = toggleButtonSize;
        rt.anchoredPosition = DockPos;
        t.alignment = TextAnchor.MiddleCenter;
        t.rectTransform.offsetMin = new Vector2(8, 0);

        // Small flashing red beacon in the top-right corner of the dock button
        Text unusedTag;
        CreateCornerBeacon(b.transform, new Vector2(-4f, -4f), 16f, false, out dockBeaconHalo, out dockBeaconCore, out unusedTag);

        toggleButton = b;
        toggleLabel = t;
    }

    private void TogglePanel()
    {
        if (!IsPlayerNuclearPower())
        {
            RefreshAvailability();
            if (selectionManager != null)
            {
                selectionManager.ShowWarNotification(
                    "<color=grey><b>LOCKED:</b> Nuclear Command is restricted to the 9 nuclear powers.</color>"); //[cite: 4, 9]
            }
            return;
        }

        if (isOpen) ClosePanel();
        else OpenPanel();
    }

    private void OpenPanel()
    {
        isOpen = true;
        BuildPanel();
        UiLayer.Raise(canvasRoot);
    }

    private void ClosePanel()
    {
        isOpen = false;
        lastRenderedFlagKey = null;
        panelBeaconHalo = null;
        panelBeaconCore = null;
        panelBeaconTag = null;
        ReleaseVideoResources();
        if (panel != null) Destroy(panel);
        if (canvasRoot != null) UiLayer.Lower(canvasRoot, 200);
    }

    // ---------------------------------------------------------------
    //  Panel (Left = Command Controls, Right = Video Feed)
    // ---------------------------------------------------------------
    private void BuildPanel()
    {
        if (panel != null) Destroy(panel);
        ReleaseVideoResources();
        lastRenderedFlagKey = null;

        float totalW = LeftColW + videoPanelWidth + 14f + 24f;

        RectTransform pr = UiTheme.Panel(canvasRoot.transform, "NuclearCommandPanel", UiTheme.PanelBg, true);
        panel = pr.gameObject;
        pr.anchorMin = pr.anchorMax = pr.pivot = Vector2.zero;
        pr.sizeDelta = new Vector2(totalW, 0f);
        pr.anchoredPosition = DockPos + new Vector2(toggleButtonSize.x + 10f, 0f);

        UiTheme.VStack(panel, 0, 0);
        ContentSizeFitter csf = panel.AddComponent<ContentSizeFitter>();
        csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
        csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;

        string powerName = GetNuclearPowerName(GameState.SelectedPlayerCountryId);
        UiTheme.Header(panel.transform, "NUCLEAR COMMAND", powerName + " — Silos, targeting & Dead Hand", TogglePanel);

        // Flashing red beacon in the top-right corner of the panel (next to the close button)
        GameObject beaconOverlay = new GameObject("CornerBeaconOverlay", typeof(RectTransform));
        beaconOverlay.transform.SetParent(panel.transform, false);
        LayoutElement ignoreLayout = beaconOverlay.AddComponent<LayoutElement>();
        ignoreLayout.ignoreLayout = true;
        RectTransform bort = beaconOverlay.GetComponent<RectTransform>();
        bort.anchorMin = Vector2.zero;
        bort.anchorMax = Vector2.one;
        bort.offsetMin = Vector2.zero;
        bort.offsetMax = Vector2.zero;

        CreateCornerBeacon(beaconOverlay.transform, new Vector2(-46f, -10f), 26f, true, out panelBeaconHalo, out panelBeaconCore, out panelBeaconTag);

        GameObject body = UiTheme.Container(panel.transform, "Body");
        HorizontalLayoutGroup hlg = UiTheme.HStack(body, 12, 14f);
        hlg.childControlHeight = true;
        hlg.childForceExpandHeight = false;

        // ---------------- LEFT COLUMN: COMMAND CONTROLS ----------------
        GameObject leftCol = UiTheme.Container(body.transform, "CommandCol");
        UiTheme.VStack(leftCol, 0, 4);
        UiTheme.Size(leftCol, LeftColW, -1);

        UiTheme.SectionLabel(leftCol.transform, "STRATEGIC READINESS");
        RectTransform card = UiTheme.Panel(leftCol.transform, "ReadinessCard", UiTheme.CardBg, false);
        UiTheme.Size(card.gameObject, LeftColW, 60);
        statusLabel = UiTheme.Label(card, "", 13, FontStyle.Normal, UiTheme.TextMain, TextAnchor.MiddleLeft);
        UiTheme.Stretch(statusLabel.rectTransform, 12, 6, 12, 6);

        // ---- TARGET + LITTLE FLAG RIGHT NEXT TO IT ----
        UiTheme.SectionLabel(leftCol.transform, "ACTIVE TARGET");
        RectTransform targetBar = UiTheme.Panel(leftCol.transform, "TargetBar", UiTheme.CardBg, false);
        UiTheme.Size(targetBar.gameObject, LeftColW, 38);

        HorizontalLayoutGroup thlg = targetBar.gameObject.AddComponent<HorizontalLayoutGroup>();
        thlg.padding = new RectOffset(12, 12, 5, 5);
        thlg.spacing = 8f;
        thlg.childAlignment = TextAnchor.MiddleLeft;
        thlg.childControlWidth = false;
        thlg.childControlHeight = false;
        thlg.childForceExpandWidth = false;
        thlg.childForceExpandHeight = false;

        GameObject flagGo = new GameObject("TargetFlag", typeof(RectTransform));
        flagGo.transform.SetParent(targetBar, false);
        RectTransform flagRt = flagGo.GetComponent<RectTransform>();
        flagRt.sizeDelta = new Vector2(40f, 26f);
        targetFlagImage = flagGo.AddComponent<RawImage>();
        targetFlagImage.raycastTarget = false;
        targetFlagImage.color = Color.clear;

        targetLabel = UiTheme.Label(targetBar, "No target selected", 13, FontStyle.Bold, UiTheme.TextMain, TextAnchor.MiddleLeft);
        UiTheme.Size(targetLabel.gameObject, LeftColW - 72f, 28f);

        AddSection(leftCol.transform, "SILO SELECTION", new List<ActionDef>
        {
            new ActionDef
            {
                title = "Select All Silos",
                description = "Select every missile silo you own",
                color = UiTheme.BtnNeutral,
                action = SelectAllPlayerSilos
            },
            new ActionDef
            {
                title = "Select Armed Silos",
                description = "Select your silos with warheads ready",
                color = UiTheme.BtnNeutral,
                action = SelectArmedPlayerSilos
            },
            new ActionDef
            {
                title = "Clear Selection",
                description = "Deselect silos, targets & open panels",
                color = UiTheme.BtnNeutral,
                action = () => { selectionManager?.ResetSelection(); RefreshStatusCard(); RefreshTargetAndFlag(); }
            },
            new ActionDef
            {
                title = "Upgrade Silo",
                description = "Upgrade single selected silo tier",
                color = UiTheme.BtnBlue,
                action = () => { selectionManager?.OnUpgradeButtonPressed(); RefreshStatusCard(); RefreshTargetAndFlag(); }
            },
        });

        AddSection(leftCol.transform, "STRIKE & TARGETING", new List<ActionDef>
        {
            new ActionDef
            {
                title = "Fire Selected",
                description = "Launch at target (Hold Shift for all)",
                color = UiTheme.BtnRed,
                action = () => { selectionManager?.OnFireButtonPressed(); RefreshStatusCard(); RefreshTargetAndFlag(); }
            },
            new ActionDef
            {
                title = "Volley Map Target",
                description = "Fire all selected warheads at map point",
                color = UiTheme.BtnRed,
                action = () => { selectionManager?.OnLaunchAllButtonPressed(); RefreshStatusCard(); RefreshTargetAndFlag(); }
            },
        });

        AddSection(leftCol.transform, "DEAD HAND PROTOCOL", new List<ActionDef>
        {
            new ActionDef
            {
                title = "Dead Hand Retaliation",
                description = "Fire all warheads at enemies at war",
                color = new Color(0.68f, 0.14f, 0.14f, 1f),
                action = () => { selectionManager?.TriggerDeadHand(); RefreshStatusCard(); RefreshTargetAndFlag(); }
            },
            new ActionDef
            {
                title = "Global Dead Hand",
                description = "World nuclear launch & fallout state",
                color = new Color(0.45f, 0.08f, 0.08f, 1f),
                action = () => { selectionManager?.TriggerGlobalDeadHandApocalypse(); RefreshStatusCard(); RefreshTargetAndFlag(); }
            },
        });

        // ---------------- RIGHT COLUMN: VIDEO MONITOR ----------------
        GameObject rightCol = UiTheme.Container(body.transform, "VideoCol");
        UiTheme.VStack(rightCol, 0, 6);
        UiTheme.Size(rightCol, videoPanelWidth, -1);

        UiTheme.SectionLabel(rightCol.transform, "STRATEGIC COMMAND FEED");

        RectTransform frame = UiTheme.Panel(rightCol.transform, "VideoFrame", new Color(0.05f, 0.06f, 0.08f, 1f), true);
        UiTheme.Size(frame.gameObject, videoPanelWidth, 340f);

        GameObject screenGo = new GameObject("VideoScreen", typeof(RectTransform));
        screenGo.transform.SetParent(frame, false);
        videoRawImage = screenGo.AddComponent<RawImage>();
        videoRawImage.raycastTarget = false;
        UiTheme.Stretch(videoRawImage.rectTransform, 4, 4, 4, 4);

        videoPlaceholderText = UiTheme.Label(
            frame,
            "NO VIDEO ASSIGNED\n\nDrag your downloaded video into\nNuclearCommandBarUI -> Command Video Clip\nin the Inspector.",
            12,
            FontStyle.Italic,
            UiTheme.TextDim,
            TextAnchor.MiddleCenter);
        UiTheme.Stretch(videoPlaceholderText.rectTransform, 14, 14, 14, 14);

        Text caption = UiTheme.Label(
            rightCol.transform,
            powerName.ToUpper() + " // STRATEGIC COMMAND LINK",
            11,
            FontStyle.Bold,
            UiTheme.TextDim,
            TextAnchor.MiddleCenter);
        UiTheme.Size(caption.gameObject, videoPanelWidth, 24f);

        SetupAndPlayVideo();
        RefreshStatusCard();
        RefreshTargetAndFlag();
    }

    // ---------------------------------------------------------------
    //  Target Lookup + Flag System (Resources/Flags/ + RawImage)[cite: 11]
    // ---------------------------------------------------------------
    private void RefreshTargetAndFlag()
    {
        if (targetLabel == null || targetFlagImage == null) return;

        int targetCountryId = -1;
        string targetName = null;
        string extraDetail = "";

        if (selectionManager != null)
        {
            FieldInfo fCountry = typeof(SelectionManager).GetField("targetedEnemyCountryId", BindingFlags.Instance | BindingFlags.NonPublic);
            if (fCountry != null) targetCountryId = (int)fCountry.GetValue(selectionManager);

            FieldInfo fEnemySilos = typeof(SelectionManager).GetField("enemySilos", BindingFlags.Instance | BindingFlags.NonPublic);
            if (targetCountryId == -1 && fEnemySilos != null)
            {
                var list = fEnemySilos.GetValue(selectionManager) as System.Collections.IList;
                if (list != null && list.Count > 0 && list[0] is SiloSelection es && es != null)
                {
                    targetCountryId = es.ownerCountryId;
                    extraDetail = " (Silo)";
                }
            }

            FieldInfo fEnemyBases = typeof(SelectionManager).GetField("enemyAirbases", BindingFlags.Instance | BindingFlags.NonPublic);
            if (targetCountryId == -1 && fEnemyBases != null)
            {
                var list = fEnemyBases.GetValue(selectionManager) as System.Collections.IList;
                if (list != null && list.Count > 0 && list[0] is AirforceBase eb && eb != null)
                {
                    targetCountryId = eb.ownerCountryId;
                    extraDetail = " (Airbase)";
                }
            }
        }

        if (targetCountryId == -1 && string.IsNullOrEmpty(targetName))
        {
            targetLabel.text = "<color=#9fb0c6>Target:</color> None (click map or enemy structure)";
            targetFlagImage.texture = null;
            targetFlagImage.color = Color.clear;
            lastRenderedFlagKey = null;
            return;
        }

        targetName = ResolveCountryName(targetCountryId);
        targetLabel.text = "<color=#ffb347>Target:</color> " + targetName + extraDetail;

        string cacheKey = targetCountryId + "|" + targetName;
        if (lastRenderedFlagKey == cacheKey) return;
        lastRenderedFlagKey = cacheKey;

        Texture2D flagTex = LoadFlagTexture(targetCountryId, targetName);
        if (flagTex != null)
        {
            targetFlagImage.texture = flagTex;
            targetFlagImage.color = Color.white;
        }
        else
        {
            targetFlagImage.texture = null;
            targetFlagImage.color = Color.clear;
        }
    }

    private string ResolveCountryName(int countryId)
    {
        NuclearPowerProfile prof = NuclearRegistry.Get(countryId); //[cite: 4]
        if (prof != null && !string.IsNullOrEmpty(prof.displayName))
            return prof.displayName;

        if (AIManager.Instance != null)
        {
            AICountry ai = AIManager.Instance.GetAICountryById(countryId);
            if (ai != null && !string.IsNullOrEmpty(ai.profileName))
                return ai.profileName;
        }

        if (provinceSelector == null) provinceSelector = FindObjectOfType<ProvinceSelector>();
        if (provinceSelector != null)
        {
            CountryData cd = provinceSelector.GetCountryDataById(countryId);
            if (cd != null && !string.IsNullOrEmpty(cd.name))
                return cd.name;
        }

        return "Country #" + countryId;
    }

    private Texture2D LoadFlagTexture(int countryId, string countryName)
    {
        List<string> candidates = new List<string>();
        if (!string.IsNullOrEmpty(countryName)) candidates.Add(countryName);

        NuclearPowerProfile prof = NuclearRegistry.Get(countryId); //[cite: 4]
        if (prof != null)
        {
            if (!string.IsNullOrEmpty(prof.displayName)) candidates.Add(prof.displayName);
            if (!string.IsNullOrEmpty(prof.photoKey)) candidates.Add(prof.photoKey);
            candidates.Add(prof.faction.ToString().Replace("_", " "));
            candidates.Add(prof.faction.ToString());
        }

        for (int i = 0; i < candidates.Count; i++)
        {
            string raw = candidates[i];
            if (string.IsNullOrWhiteSpace(raw)) continue;

            string safeName = string.Join("_", raw.Trim().Split(Path.GetInvalidFileNameChars())); //[cite: 11]
            if (flagCache.TryGetValue(safeName, out Texture2D cached) && cached != null)
                return cached;

            Texture2D tex = Resources.Load<Texture2D>("Flags/" + safeName); //[cite: 11]
            if (tex != null)
            {
                flagCache[safeName] = tex;
                return tex;
            }
        }

        return null;
    }

    // ---------------------------------------------------------------
    //  Video Setup & Cleanup
    // ---------------------------------------------------------------
    private void SetupAndPlayVideo()
    {
        VideoClip clipToPlay = commandVideoClip;
        if (clipToPlay == null && !string.IsNullOrEmpty(resourcesVideoPath))
        {
            clipToPlay = Resources.Load<VideoClip>(resourcesVideoPath);
        }

        if (clipToPlay == null)
        {
            if (videoRawImage != null) videoRawImage.color = new Color(0.08f, 0.10f, 0.13f, 1f);
            if (videoPlaceholderText != null) videoPlaceholderText.gameObject.SetActive(true);
            return;
        }

        if (videoPlaceholderText != null) videoPlaceholderText.gameObject.SetActive(false);

        int texW = clipToPlay.width > 0 ? (int)clipToPlay.width : 640;
        int texH = clipToPlay.height > 0 ? (int)clipToPlay.height : 360;

        videoRenderTexture = new RenderTexture(texW, texH, 0, RenderTextureFormat.ARGB32);
        videoRenderTexture.Create();

        videoRawImage.texture = videoRenderTexture;
        videoRawImage.color = Color.white;

        videoPlayer = panel.AddComponent<VideoPlayer>();
        videoPlayer.playOnAwake = false;
        videoPlayer.source = VideoSource.VideoClip;
        videoPlayer.clip = clipToPlay;
        videoPlayer.isLooping = loopVideo;
        videoPlayer.renderMode = VideoRenderMode.RenderTexture;
        videoPlayer.targetTexture = videoRenderTexture;
        videoPlayer.aspectRatio = VideoAspectRatio.FitInside;

        videoPlayer.audioOutputMode = muteVideo
            ? VideoAudioOutputMode.None
            : VideoAudioOutputMode.Direct;

        videoPlayer.Prepare();
        videoPlayer.prepareCompleted += (vp) =>
        {
            if (vp != null) vp.Play();
        };
    }

    private void ReleaseVideoResources()
    {
        if (videoPlayer != null)
        {
            videoPlayer.Stop();
            Destroy(videoPlayer);
            videoPlayer = null;
        }

        if (videoRenderTexture != null)
        {
            videoRenderTexture.Release();
            Destroy(videoRenderTexture);
            videoRenderTexture = null;
        }
    }

    private void AddSection(Transform parent, string heading, List<ActionDef> actions)
    {
        UiTheme.SectionLabel(parent, heading);

        int rows = Mathf.CeilToInt(actions.Count / 2f);
        GameObject grid = UiTheme.Container(parent, heading + "Grid");
        UiTheme.Size(grid, -1, rows * CellH + (rows - 1) * Gap);

        float cellW = (LeftColW - Gap) / 2f;
        GridLayoutGroup glg = grid.AddComponent<GridLayoutGroup>();
        glg.cellSize = new Vector2(cellW, CellH);
        glg.spacing = new Vector2(Gap, Gap);
        glg.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
        glg.constraintCount = 2;

        foreach (ActionDef a in actions)
        {
            System.Action act = a.action;
            Text t, d;
            UiTheme.MakeButton(grid.transform, a.title, a.description, a.color, () =>
            {
                if (!IsPlayerNuclearPower())
                {
                    RefreshAvailability();
                    return;
                }
                if (act != null) act();
            }, out t, out d);
        }
    }

    // ---------------------------------------------------------------
    //  Silo Selection & Readiness Helpers
    // ---------------------------------------------------------------
    private void SelectAllPlayerSilos()
    {
        if (selectionManager == null) return;
        selectionManager.ResetSelection();

        SiloSelection[] allSilos = FindObjectsOfType<SiloSelection>();
        foreach (SiloSelection silo in allSilos)
        {
            if (silo != null && silo.IsPlayerOwned)
            {
                selectionManager.HandleSiloClick(silo);
            }
        }
        RefreshStatusCard();
        RefreshTargetAndFlag();
    }

    private void SelectArmedPlayerSilos()
    {
        if (selectionManager == null) return;
        selectionManager.ResetSelection();

        SiloSelection[] allSilos = FindObjectsOfType<SiloSelection>();
        foreach (SiloSelection silo in allSilos)
        {
            if (silo != null && silo.IsPlayerOwned && silo.missileCount > 0)
            {
                selectionManager.HandleSiloClick(silo);
            }
        }
        RefreshStatusCard();
        RefreshTargetAndFlag();
    }

    private void RefreshStatusCard()
    {
        if (statusLabel == null) return;

        int playerId = GameState.SelectedPlayerCountryId;
        int siloCount = 0;
        int totalWarheads = 0;
        int totalCapacity = 0;

        SiloSelection[] allSilos = FindObjectsOfType<SiloSelection>();
        for (int i = 0; i < allSilos.Length; i++)
        {
            SiloSelection s = allSilos[i];
            if (s == null || s.ownerCountryId != playerId) continue;
            siloCount++;
            totalWarheads += s.missileCount;
            totalCapacity += s.MissileCapacity;
        }

        string deadHandState = (selectionManager != null && selectionManager.deadHandEnabled)
            ? "<color=#8fd18f>ARMED</color>"
            : "<color=#e08080>DISABLED</color>";

        statusLabel.text =
            "<color=#9fb0c6>Owned Silos:</color> <b>" + siloCount + "</b>    " +
            "<color=#9fb0c6>Warheads Ready:</color> <b>" + totalWarheads + " / " + totalCapacity + "</b>\n" +
            "<color=#9fb0c6>Dead Hand:</color> " + deadHandState + "    " +
            "<color=#9fb0c6>Tip:</color> Left-click map to set target, right-click to clear.";
    }

    private string GetNuclearPowerName(int countryId)
    {
        NuclearPowerProfile prof = NuclearRegistry.Get(countryId); //[cite: 4]
        if (prof != null && !string.IsNullOrEmpty(prof.displayName))
            return prof.displayName;
        return GameState.SelectedPlayerCountryName;
    }
}