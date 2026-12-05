/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Expand,
  FlaskConical,
  Hand,
  Navigation,
  Pause,
  Plane,
  Play,
  Radiation,
  Rocket,
  Star,
  Swords,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AirforceModal,
  ConstructionDrawer,
  NavyCommandModal,
} from './components/ConstructionAndAirModal';
import { ActiveModal, CommandHudOverlay } from './components/CommandHudOverlay';
import {
  CivilWarPickerModal,
  ConferenceModal,
  SystemAndGameOverModal,
} from './components/ConferenceAndCampaignModals';
import { CountrySelectModal } from './components/CountrySelectModal';
import { CrisisEventModal } from './components/CrisisEventModal';
import { FlagSvg } from './components/FlagSvg';
import { Hoi4NatoSymbol } from './components/Hoi4NatoSymbol';
import { InfluenceModal } from './components/InfluenceModal';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal';
import { IntelligenceModal, NuclearModal } from './components/NuclearAndIntelModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PerformanceSettingsModal } from './components/PerformanceSettingsModal';
import { SoundAndMusicEngine } from './audio/SoundAndMusicEngine';
import {
  GENERIC_MILITIA_FLAG_URL,
  NATO_FLAG_URL,
  RUSSIA_PMC_FLAG_URL,
  UN_FLAG_URL,
  USA_PMC_FLAG_URL,
} from './data/flagAssets';
import {
  ArmyDoctrineModal,
  PersonnelModal,
  PoliticsModal,
  ResearchModal,
} from './components/PoliticsResearchAndStaffModal';
import { SandboxModModal } from './components/SandboxModModal';
import { SpaceProgramModal } from './components/SpaceProgramModal';
import { SupremeCommandModal, SupremeTab } from './components/SupremeCommandModal';
import { CampaignStartConfig, TitleScreen } from './components/TitleScreen';
import { TopCommandBar } from './components/TopCommandBar';
import { TutorialOverlay } from './components/TutorialOverlay';
import { BattleHud } from './components/BattleHud';
import { CityAndSimsModal } from './components/CityAndSimsModal';
import type { CitySaveState } from './city/cityTypes';
import { WarnoEngine } from './game/engine';
import {
  applyTacticalOutcomeToGrandStrategy,
  buildStrategicBattleContext,
} from './game/strategicBridge';
import {
  FastLabelPosition,
  HudSnapshot,
  StrategicBattleContext,
  TacticalBattleOutcome,
} from './game/types';
import { MultiplayerClient } from './net/multiplayerClient';
import {
  detectHardwareCapabilities,
  OPTIMIZATION_PRESETS,
  resolveRenderBudgets,
} from './perf/hardwareProfile';
import {
  PERFORMANCE_PRESETS,
  PerfMetricsSnapshot,
  ScreenOverlayFrame,
  WorldScene,
} from './render/WorldScene';
import { AudioCue, GrandStrategyEngine } from './sim/gameEngine';
import { MultiplayerRoomState } from './sim/multiplayerProtocol';
import { SHIP_CLASS_SPECS } from './sim/navalSystem';
import {
  BuildKind,
  FogIntensityMode,
  GameModeId,
  GameShellState,
  MapMode,
  PerformanceSettings,
  RawCountryJsonEntry,
  UiThemeId,
  Vec3,
} from './sim/types';
import { CountryPolygonMap, WorldMapGrid } from './sim/worldMapGrid';

declare global {
  interface Window {
    __IRON_HORIZON__?: {
      engine: GrandStrategyEngine;
      scene: WorldScene;
    };
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayRootRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GrandStrategyEngine | null>(null);
  const sceneRef = useRef<WorldScene | null>(null);
  const rawCountriesRef = useRef<RawCountryJsonEntry[] | null>(null);
  const countryPolygonsRef = useRef<CountryPolygonMap | null>(null);
  const landMaskRef = useRef<Uint8Array | null>(null);
  const leonidaImageRef = useRef<HTMLImageElement | null>(null);
  const soundEngineRef = useRef<SoundAndMusicEngine | null>(null);
  if (!soundEngineRef.current) {
    soundEngineRef.current = new SoundAndMusicEngine();
  }
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  if (!mpClientRef.current) {
    mpClientRef.current = new MultiplayerClient();
  }

  // Unified View Layer: Grand Strategy World Map vs Zoomed-In 3D Tactical RTS
  const [viewLayer, setViewLayer] = useState<'grand' | 'tactical'>('grand');
  const viewLayerRef = useRef<'grand' | 'tactical'>('grand');
  viewLayerRef.current = viewLayer;

  const [tacticalMounted, setTacticalMounted] = useState(false);
  const [tacticalOpaque, setTacticalOpaque] = useState(false);
  const transitionTimerRef = useRef<number | null>(null);
  const suspendTimerRef = useRef<number | null>(null);
  const isExitingTacticalRef = useRef(false);
  const tacticalCtxRef = useRef<StrategicBattleContext | null>(null);
  const tacticalPausedGsRef = useRef(false);

  // 3D Tactical RTS Refs & State
  const rtsMountRef = useRef<HTMLDivElement | null>(null);
  const rtsEngineRef = useRef<WarnoEngine | null>(null);
  const rtsLabelSyncRef = useRef<((items: FastLabelPosition[]) => void) | null>(null);
  const [rtsHud, setRtsHud] = useState<HudSnapshot | null>(null);
  const [rtsSelectionBox, setRtsSelectionBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [openCityId, setOpenCityId] = useState<string | null>(null);
  const citySavesRef = useRef<Record<string, CitySaveState>>({});
  const cityPausedGsRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [bootSplashAccepted, setBootSplashAccepted] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [shellState, setShellState] = useState<GameShellState>('title');
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [supremeTab, setSupremeTab] = useState<SupremeTab>('focus');
  const [dismissedCrisisId, setDismissedCrisisId] = useState<string | null>(null);
  const [forcedCrisisId, setForcedCrisisId] = useState<string | null>(null);
  const [suppressMinorDispatches, setSuppressMinorDispatches] = useState(true);
  const [inspectedCountryId, setInspectedCountryId] = useState<number | null>(77);
  const [campaignConfig, setCampaignConfig] = useState<CampaignStartConfig>({
    gameMode: 'campaign',
    scenarioId: '2026',
    difficulty: 'commander',
    aiAggression: 'balanced',
    aiEconomyScale: 1.0,
    worldView: 'flat',
    fogOfWarEnabled: true,
    fogIntensity: 'deep',
    historicalWarsEnabled: false,
    customModConfig: null,
  });
  const [perfSettings, setPerfSettings] = useState<PerformanceSettings>(() => {
    const qs = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const presetParam = qs?.get('preset');
    const androidParam = qs?.get('android');

    let savedSettings: Partial<PerformanceSettings> | null = null;
    let savedAndroid: boolean | null = null;
    try {
      const raw = localStorage.getItem('iron_horizon_perf_settings');
      if (raw) savedSettings = JSON.parse(raw) as Partial<PerformanceSettings>;
      const rawAndroid = localStorage.getItem('iron_horizon_android_mode');
      if (rawAndroid === 'true' || rawAndroid === 'false') {
        savedAndroid = rawAndroid === 'true';
      }
    } catch {
      // ignore storage errors
    }

    const hw = detectHardwareCapabilities();
    const basePresetId =
      presetParam && presetParam in OPTIMIZATION_PRESETS
        ? (presetParam as keyof typeof OPTIMIZATION_PRESETS)
        : savedSettings?.preset && savedSettings.preset in OPTIMIZATION_PRESETS
          ? savedSettings.preset
          : hw.recommendedPreset;

    const base = OPTIMIZATION_PRESETS[basePresetId] ?? PERFORMANCE_PRESETS.balanced;
    const resolvedAndroid =
      androidParam === '1'
        ? true
        : androidParam === '0'
          ? false
          : savedAndroid ?? savedSettings?.androidMode ?? hw.recommendAndroidMode;

    return {
      ...base,
      ...(savedSettings && !presetParam ? savedSettings : {}),
      preset: basePresetId,
      androidMode: resolvedAndroid,
    };
  });
  const [uiTheme, setUiTheme] = useState<UiThemeId>(() => {
    try {
      const saved = localStorage.getItem('iron_horizon_ui_theme');
      if (saved === 'hoi4' || saved === 'tfr' || saved === 'md' || saved === 'tno') {
        return saved;
      }
    } catch {
      // ignore storage failure
    }
    return 'hoi4';
  });
  const [touchActionMode, setTouchActionMode] = useState<'auto' | 'pan' | 'order'>('auto');
  const [perfMetrics, setPerfMetrics] = useState<PerfMetricsSnapshot | null>(null);
  const [showPerfModal, setShowPerfModal] = useState(false);
  const [showMpLobby, setShowMpLobby] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [initialJoinCode, setInitialJoinCode] = useState<string | undefined>(undefined);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.72);
  const [musicMuted, setMusicMuted] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.38);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const perfSettingsRef = useRef(perfSettings);
  perfSettingsRef.current = perfSettings;
  const hudSigRef = useRef('');

  const attachOverlayRoot = useCallback((el: HTMLDivElement | null) => {
    overlayRootRef.current = el;
    sceneRef.current?.registerDomOverlayRoot(el);
  }, []);

  const [overlayFrame, setOverlayFrame] = useState<ScreenOverlayFrame>({
    battles: [],
    labels: [],
    cities: [],
    facilities: [],
    raids: [],
    fleets: [],
    counters: [],
    selectionBox: null,
  });
  const [, setTick] = useState(0);

  const forceRefresh = useCallback(() => {
    setTick((t) => (t + 1) % 1000000);
  }, []);

  const openOwnedCityModal = useCallback((cityId: string) => {
    const eng = engineRef.current;
    if (!eng || !eng.hasPickedCountry) return;
    const targetCity = eng.cities.find(
      (c) => c.id === cityId && c.countryId === eng.playerCountryId,
    );
    if (!targetCity) return;
    if (!eng.isPaused()) {
      eng.pushPauseReason('manual');
      cityPausedGsRef.current = true;
    } else {
      cityPausedGsRef.current = false;
    }
    setActiveModal('none');
    setOpenCityId(targetCity.id);
    forceRefresh();
  }, [forceRefresh]);

  const closeOwnedCityModal = useCallback(() => {
    setOpenCityId(null);
    const eng = engineRef.current;
    if (eng && cityPausedGsRef.current) {
      eng.popPauseReason('manual');
      cityPausedGsRef.current = false;
    }
    forceRefresh();
  }, [forceRefresh]);

  const handleToggleAudioMute = useCallback(() => {
    setAudioMuted((prev) => {
      const next = !prev;
      soundEngineRef.current?.setSfxMuted(next);
      return next;
    });
  }, []);

  const handleChangeAudioVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setAudioVolume(clamped);
    soundEngineRef.current?.setVolumes(clamped);
  }, []);

  const handleToggleMusicMute = useCallback(() => {
    soundEngineRef.current?.unlock();
    setMusicMuted((prev) => {
      const next = !prev;
      soundEngineRef.current?.setMusicMuted(next);
      return next;
    });
  }, []);

  const handleChangeMusicVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setMusicVolume(clamped);
    soundEngineRef.current?.setMusicVolume(clamped);
  }, []);

  const handleSelectTrack = useCallback((idx: number) => {
    soundEngineRef.current?.unlock();
    soundEngineRef.current?.selectTrack(idx);
    setCurrentTrackIndex(soundEngineRef.current?.getCurrentTrackIndex() ?? idx);
  }, []);

  const handleNextTrack = useCallback(() => {
    soundEngineRef.current?.unlock();
    soundEngineRef.current?.nextTrack();
    setCurrentTrackIndex(soundEngineRef.current?.getCurrentTrackIndex() ?? 0);
  }, []);

  const handlePrevTrack = useCallback(() => {
    soundEngineRef.current?.unlock();
    soundEngineRef.current?.prevTrack();
    setCurrentTrackIndex(soundEngineRef.current?.getCurrentTrackIndex() ?? 0);
  }, []);

  const handleChangeUiTheme = useCallback((theme: UiThemeId) => {
    setUiTheme(theme);
    try {
      localStorage.setItem('iron_horizon_ui_theme', theme);
    } catch {
      // ignore storage errors
    }
    document.body.dataset.uiTheme = theme;
  }, []);

  const handleChangePerfSettings = useCallback((next: PerformanceSettings) => {
    perfSettingsRef.current = next;
    setPerfSettings(next);
    const androidOn = Boolean(next.androidMode);
    document.body.dataset.androidMode = androidOn ? 'true' : 'false';
    try {
      localStorage.setItem('iron_horizon_android_mode', androidOn ? 'true' : 'false');
      localStorage.setItem('iron_horizon_perf_settings', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    if (!androidOn) {
      setTouchActionMode('auto');
      sceneRef.current?.setTouchActionMode('auto');
    }
    sceneRef.current?.applyPerformanceSettings(next);
    rtsEngineRef.current?.applyPerformanceSettings(next);
    const budgets = resolveRenderBudgets(next);
    engineRef.current?.setSimScalingMode(budgets.simScaling);
  }, []);

  const handleToggleAndroidMode = useCallback(() => {
    const cur = perfSettingsRef.current;
    handleChangePerfSettings({
      ...cur,
      androidMode: !cur.androidMode,
    });
  }, [handleChangePerfSettings]);

  useEffect(() => {
    document.body.dataset.uiTheme = uiTheme;
  }, [uiTheme]);

  useEffect(() => {
    document.body.dataset.androidMode = perfSettings.androidMode ? 'true' : 'false';
  }, [perfSettings.androidMode]);

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const playCue = useCallback((cue: AudioCue) => {
    soundEngineRef.current?.unlock();
    soundEngineRef.current?.playCue(cue);
  }, []);

  useEffect(() => {
    const onUnlock = () => {
      soundEngineRef.current?.unlock();
    };
    window.addEventListener('pointerdown', onUnlock, { passive: true });
    window.addEventListener('keydown', onUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onUnlock);
      window.removeEventListener('keydown', onUnlock);
      soundEngineRef.current?.dispose();
    };
  }, []);

  // Enter 3D Tactical RTS from zoomed-in Grand Strategy map point
  const enterTacticalFromWorld = useCallback(
    (worldPos: Vec3) => {
      if (viewLayerRef.current === 'tactical') return;
      const eng = engineRef.current;
      const sc = sceneRef.current;
      if (!eng || !sc || !eng.hasPickedCountry) return;

      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
      if (suspendTimerRef.current !== null) {
        window.clearTimeout(suspendTimerRef.current);
        suspendTimerRef.current = null;
      }

      isExitingTacticalRef.current = false;
      const ctx = buildStrategicBattleContext(eng, worldPos);
      tacticalCtxRef.current = ctx;

      if (!eng.isPaused()) {
        eng.pushPauseReason('manual');
        tacticalPausedGsRef.current = true;
      } else {
        tacticalPausedGsRef.current = false;
      }
      eng.isRtsMode = true;

      setActiveModal('none');
      setTacticalOpaque(false);
      setTacticalMounted(true);
      setViewLayer('tactical');
      forceRefresh();

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (viewLayerRef.current === 'tactical') {
            setTacticalOpaque(true);
          }
        });
      });

      suspendTimerRef.current = window.setTimeout(() => {
        suspendTimerRef.current = null;
        if (viewLayerRef.current === 'tactical') {
          sceneRef.current?.setSuspended(true);
        }
      }, 340);
    },
    [forceRefresh]
  );

  // Return from 3D Tactical RTS back to Grand Strategy World Map with clean zoom-out animation
  const exitTacticalToStrategic = useCallback(
    (outcome?: TacticalBattleOutcome) => {
      if (isExitingTacticalRef.current) return;
      isExitingTacticalRef.current = true;

      if (suspendTimerRef.current !== null) {
        window.clearTimeout(suspendTimerRef.current);
        suspendTimerRef.current = null;
      }
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }

      const eng = engineRef.current;
      const sc = sceneRef.current;
      if (eng && sc) {
        if (outcome) {
          applyTacticalOutcomeToGrandStrategy(eng, outcome);
        }
        if (tacticalPausedGsRef.current) {
          eng.popPauseReason('manual');
          tacticalPausedGsRef.current = false;
        }
        eng.isRtsMode = false;
        const focusPt = outcome?.ctx.worldPoint ?? tacticalCtxRef.current?.worldPoint ?? { x: sc.camTarget.x, y: 0, z: sc.camTarget.z };
        sc.focusOnWorldPoint(focusPt, 5.2, true);
        sc.setSuspended(false);
        requestAnimationFrame(() => {
          sc.focusOnWorldPoint(focusPt, 28, false);
        });
      }

      setViewLayer('grand');
      setTacticalOpaque(false);
      forceRefresh();

      transitionTimerRef.current = window.setTimeout(() => {
        transitionTimerRef.current = null;
        setTacticalMounted(false);
        setRtsHud(null);
        setRtsSelectionBox(null);
        tacticalCtxRef.current = null;
        isExitingTacticalRef.current = false;
        forceRefresh();
      }, 300);
    },
    [forceRefresh]
  );

  // Mount & cleanly dispose 3D WARNO RTS Engine while tacticalMounted === true
  useEffect(() => {
    if (!tacticalMounted) return;
    const el = rtsMountRef.current;
    if (!el) return;

    const engine = new WarnoEngine(
      el,
      (snapshot) => setRtsHud(snapshot),
      (box) => setRtsSelectionBox(box),
      (items) => rtsLabelSyncRef.current?.(items),
      (outcome) => exitTacticalToStrategic(outcome),
      perfSettingsRef.current
    );
    rtsEngineRef.current = engine;
    engine.setOnOpenOwnedCity((cityId) => openOwnedCityModal(cityId));

    if (tacticalCtxRef.current) {
      engine.startStrategicBattle(tacticalCtxRef.current);
    }

    return () => {
      engine.setOnOpenOwnedCity(undefined);
      engine.dispose();
      rtsEngineRef.current = null;
    };
  }, [tacticalMounted, exitTacticalToStrategic, openOwnedCityModal]);

  const mountNewCampaign = useCallback(
    (opts: {
      autoPickCountryId?: number | null;
      enterPlaying?: boolean;
      config?: CampaignStartConfig;
      humanControlledCountryIds?: number[];
      isMultiplayer?: boolean;
    }) => {
      if (!mountRef.current || !rawCountriesRef.current) return;
      if (sceneRef.current) {
        sceneRef.current.dispose();
        sceneRef.current = null;
      }

      const cfg = opts.config ?? campaignConfig;
      if (cfg.customModConfig?.preferredUiTheme) {
        handleChangeUiTheme(cfg.customModConfig.preferredUiTheme);
      }
      const fogIntensity: FogIntensityMode = cfg.fogIntensity ?? 'deep';
      const engine = new GrandStrategyEngine(rawCountriesRef.current, {
        gridW: 1280,
        gridH: 480,
        landMask: landMaskRef.current ?? undefined,
        countryPolygons: countryPolygonsRef.current ?? undefined,
        gameMode: cfg.gameMode,
        scenarioId: cfg.scenarioId,
        difficulty: cfg.difficulty,
        aiAggression: cfg.aiAggression ?? 'balanced',
        aiEconomyScale: cfg.aiEconomyScale ?? 1.0,
        fogOfWarEnabled: cfg.gameMode === 'sandbox' ? false : cfg.fogOfWarEnabled,
        fogIntensity,
        historicalWarsEnabled: cfg.historicalWarsEnabled,
        humanControlledCountryIds: opts.humanControlledCountryIds,
        customModConfig: cfg.customModConfig ?? undefined,
      });
      engine.setSimScalingMode(resolveRenderBudgets(perfSettingsRef.current).simScaling);
      engine.onAudioEvent = playCue;
      engine.onLocalCommand = (cmd) => {
        const mp = mpClientRef.current;
        if (mp?.room?.status === 'playing') {
          mp.sendCommand(cmd);
        }
      };

      const scene = new WorldScene(
        mountRef.current,
        engine,
        engine.grid.mapPreset === 'leonida' ? (leonidaImageRef.current ?? undefined) : undefined,
        perfSettingsRef.current,
        cfg.worldView ?? 'flat'
      );
      scene.setTouchActionMode(perfSettingsRef.current.androidMode ? touchActionMode : 'auto');
      if (overlayRootRef.current) {
        scene.registerDomOverlayRoot(overlayRootRef.current);
      }
      scene.onOverlayUpdate = (frame) => setOverlayFrame(frame);
      scene.onPerfMetrics = (m) => setPerfMetrics(m);
      scene.onCountryClicked = (cid) => {
        if (cid !== null) setInspectedCountryId(cid);
        forceRefresh();
      };
      scene.onStateDirty = () => forceRefresh();
      scene.onDeepZoomEnterTactical = (worldPos) => {
        enterTacticalFromWorld(worldPos);
      };
      scene.onPlayerCityClicked = (cityId) => {
        openOwnedCityModal(cityId);
      };

      const defaultInspect =
        engine.scenario.featuredCountryIds[0] ?? (engine.grid.mapPreset === 'leonida' ? 0 : 77);
      setInspectedCountryId(defaultInspect);
      setDismissedCrisisId(null);
      setForcedCrisisId(null);

      if (opts.autoPickCountryId !== undefined && opts.autoPickCountryId !== null) {
        engine.selectPlayerCountry(opts.autoPickCountryId);
        scene.isTitleMode = false;
        const c = engine.getPlayerCountry();
        if (c) scene.focusOnWorldPoint(c.capitalWorld, 36);
        setShellState('playing');
      } else if (opts.enterPlaying) {
        scene.isTitleMode = false;
        if (engine.grid.mapPreset === 'leonida') {
          scene.focusOnWorldPoint({ x: 0, y: 0, z: 0 }, 64);
        } else {
          scene.focusOnWorldPoint({ x: 8, y: 0, z: -14 }, 54);
        }
        setShellState('playing');
      } else {
        scene.isTitleMode = true;
        setShellState('title');
      }

      engineRef.current = engine;
      sceneRef.current = scene;
      window.__IRON_HORIZON__ = { engine, scene };
      setActiveModal('none');
      forceRefresh();
    },
    [campaignConfig, forceRefresh, handleChangeUiTheme, playCue, touchActionMode]
  );

  // Initial Asset Load (countries.json + world_country_borders.json -> exact vector-aligned terrain & mask)
  useEffect(() => {
    let cancelled = false;
    async function initAssets() {
      try {
        const [resp, polyResp, leoImg] = await Promise.all([
          fetch('/assets/aistudio/countries_4fd76059.json'),
          fetch('/assets/world_country_borders.json'),
          new Promise<HTMLImageElement | null>((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
              img.src = '/assets/leonida_map_clean.jpg';
          }),
        ]);
        if (!resp.ok) throw new Error(`HTTP ${resp.status} loading countries.json`);
        if (!polyResp.ok) throw new Error(`HTTP ${polyResp.status} loading world_country_borders.json`);
        const [json, polygons] = await Promise.all([resp.json(), polyResp.json()]);
        const countries = json.countries as RawCountryJsonEntry[];

        if (cancelled) return;
        rawCountriesRef.current = countries;
        countryPolygonsRef.current = polygons as CountryPolygonMap;
        leonidaImageRef.current = leoImg;
        landMaskRef.current = WorldMapGrid.buildLandMaskFromPolygons(
          1280,
          480,
          polygons as CountryPolygonMap
        );

        const qs = new URLSearchParams(window.location.search);
        const rtsParam = qs.get('rts') === '1';
        const autostart = qs.get('autostart') === '1' || rtsParam;
        const joinParam = qs.get('join')?.trim().toUpperCase() || undefined;
        const modeParam: GameModeId = qs.get('mode') === 'sandbox' ? 'sandbox' : 'campaign';
        const viewParam = qs.get('view') === 'globe' ? 'globe' : campaignConfig.worldView;
        const bootConfig: CampaignStartConfig = {
          ...campaignConfig,
          gameMode: modeParam,
          worldView: viewParam,
          fogOfWarEnabled: modeParam === 'sandbox' ? false : campaignConfig.fogOfWarEnabled,
        };
        if (modeParam === 'sandbox' || viewParam !== campaignConfig.worldView) {
          setCampaignConfig(bootConfig);
        }
        if (autostart) {
          setBootSplashAccepted(true);
        }
        mountNewCampaign({
          config: bootConfig,
          autoPickCountryId: autostart ? 77 : null,
          enterPlaying: autostart,
        });
        if (rtsParam) {
          requestAnimationFrame(() => {
            const c = engineRef.current?.getPlayerCountry();
            if (c) enterTacticalFromWorld(c.capitalWorld);
          });
        }
        if (joinParam) {
          setBootSplashAccepted(true);
          setInitialJoinCode(joinParam);
          setShowMpLobby(true);
        }
        setReady(true);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to initialize world data');
        }
      }
    }
    void initAssets();
    return () => {
      cancelled = true;
      sceneRef.current?.dispose();
      mpClientRef.current?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Multiplayer WebSocket Runtime Hooks
  useEffect(() => {
    const mp = mpClientRef.current;
    if (!mp) return;

    mp.onMatchStarted = (room: MultiplayerRoomState) => {
      const cfg: CampaignStartConfig = {
        gameMode: room.gameMode ?? 'campaign',
        scenarioId: room.scenarioId,
        difficulty: room.difficulty,
        aiAggression: room.aiAggression ?? 'balanced',
        aiEconomyScale: campaignConfig.aiEconomyScale ?? 1.0,
        worldView: campaignConfig.worldView,
        fogOfWarEnabled: room.fogOfWarEnabled,
        fogIntensity: campaignConfig.fogIntensity ?? 'deep',
        historicalWarsEnabled: room.historicalWarsEnabled,
        customModConfig: room.customModConfig ?? null,
      };
      setCampaignConfig(cfg);
      const humanIds = room.players
        .map((p) => p.countryId)
        .filter((cid): cid is number => cid !== null);
      const self = room.players.find((p) => p.clientId === mp.clientId);
      setShowMpLobby(false);
      mountNewCampaign({
        config: cfg,
        autoPickCountryId: self?.countryId ?? null,
        enterPlaying: true,
        humanControlledCountryIds: humanIds,
        isMultiplayer: true,
      });
    };

    mp.onRemoteCommand = (ev) => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.applyRemoteCommand(ev.actorCountryId, ev.command);
      forceRefresh();
    };

    mp.onSnapshotRequested = (targetClientId) => {
      const eng = engineRef.current;
      if (!eng) return;
      mp.sendSnapshot(eng.exportNetworkSnapshot(), targetClientId);
    };

    mp.onSnapshotReceived = (json) => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.importNetworkSnapshot(json);
      forceRefresh();
    };
  }, [forceRefresh, mountNewCampaign]);

  // Periodic host state snapshot sync in Multiplayer (every 8s to keep drift zero)
  useEffect(() => {
    const id = setInterval(() => {
      const mp = mpClientRef.current;
      const eng = engineRef.current;
      if (!mp || !eng || !mp.room || mp.room.status !== 'playing') return;
      if (mp.room.hostClientId === mp.clientId && eng.hasPickedCountry) {
        mp.sendSnapshot(eng.exportNetworkSnapshot());
      }
    }, 8000);
    return () => clearInterval(id);
  }, []);

  // Sync body[data-state] & check gameover transitions
  useEffect(() => {
    document.body.dataset.state = shellState;
  }, [shellState]);

  useEffect(() => {
    const id = setInterval(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (eng.gameOverOutcome && shellState !== 'gameover') {
        setShellState('gameover');
      }
      if (eng.hasPickedCountry && !eng.isPaused()) {
        const p = eng.getPlayerCountry();
        const sig = `${Math.floor(eng.totalDays * 4)}|${eng.timeSpeed}|${eng.toastMessage ?? ''}|${eng.eventBanners.length}|${eng.events.pendingEvent?.id ?? ''}|${eng.activeConference ? 1 : 0}|${eng.troops.length}|${eng.buildings.length}|${eng.fleets.length}|${eng.missiles.length}|${Math.round(p?.treasury ?? 0)}|${Math.round(eng.diplomacy.worldTension)}`;
        if (sig !== hudSigRef.current) {
          hudSigRef.current = sig;
          forceRefresh();
        }
      }
    }, 350);
    return () => clearInterval(id);
  }, [forceRefresh, shellState]);

  // Global Hotkeys (Space pause, Esc menu/cancel, I mapmode, G new army group)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!bootSplashAccepted) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          soundEngineRef.current?.unlock();
          setBootSplashAccepted(true);
        }
        return;
      }
      const eng = engineRef.current;
      if (!eng || shellState === 'title' || viewLayerRef.current === 'tactical') return;

      if (e.key === 'Escape') {
        if (showPerfModal) {
          setShowPerfModal(false);
          return;
        }
        if (showMpLobby) {
          setShowMpLobby(false);
          return;
        }
        if (
          eng.activeBuildMode !== BuildKind.None ||
          eng.nuclearTargetingActive ||
          eng.airStrikeTargetingActive ||
          eng.kineticTargetingActive ||
          eng.planTargetingMode !== null ||
          eng.activeTerritoryBrushCountryId !== null ||
          eng.fleetMoveTargetingId !== null ||
          eng.subPatrolTargetingId !== null ||
          eng.railBuildSourceCityId !== null
        ) {
          eng.activeBuildMode = BuildKind.None;
          eng.nuclearTargetingActive = false;
          eng.airStrikeTargetingActive = false;
          eng.kineticTargetingActive = false;
          eng.planTargetingMode = null;
          eng.activeTerritoryBrushCountryId = null;
          eng.fleetMoveTargetingId = null;
          eng.subPatrolTargetingId = null;
          eng.railBuildSourceCityId = null;
          forceRefresh();
          return;
        }
        if (activeModal !== 'none') {
          setActiveModal('none');
          return;
        }
        if (shellState === 'playing') {
          eng.pushPauseReason('manual');
          setShellState('paused');
        } else if (shellState === 'paused') {
          eng.popPauseReason('manual');
          setShellState('playing');
        }
      } else if (e.key === ' ' && eng.hasPickedCountry && shellState === 'playing') {
        e.preventDefault();
        eng.toggleManualPause();
        forceRefresh();
      } else if (e.key.toLowerCase() === 'i' && eng.hasPickedCountry) {
        const order = [
          MapMode.Normal,
          MapMode.Alliances,
          MapMode.Wars,
          MapMode.Ideology,
          MapMode.Resources,
          MapMode.Supply,
        ];
        const next = order[(order.indexOf(eng.mapMode) + 1) % order.length];
        eng.mapMode = next;
        eng.showToast(`Map Mode: ${next}`);
        forceRefresh();
      } else if (e.key.toLowerCase() === 'g' && eng.hasPickedCountry) {
        eng.createArmyGroupFromSelection();
        forceRefresh();
      } else if (e.key.toLowerCase() === 'e' && eng.hasPickedCountry && eng.grid.blankWorld) {
        eng.expandTerritory();
        forceRefresh();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, bootSplashAccepted, forceRefresh, shellState, showMpLobby, showPerfModal]);

  const handleStartSingleplayer = (cfg: CampaignStartConfig) => {
    setCampaignConfig(cfg);
    setTutorialOpen(false);
    if (mpClientRef.current?.room) {
      mpClientRef.current.leaveRoom();
    }
    mountNewCampaign({ config: cfg, enterPlaying: true });
  };

  const handleStartTutorial = (cfg: CampaignStartConfig) => {
    setCampaignConfig(cfg);
    setTutorialStep(0);
    setTutorialOpen(true);
    if (mpClientRef.current?.room) {
      mpClientRef.current.leaveRoom();
    }
    mountNewCampaign({ config: cfg, autoPickCountryId: 77, enterPlaying: true });
  };

  const handleSelectCountry = (id: number) => {
    setInspectedCountryId(id);
    const eng = engineRef.current;
    const sc = sceneRef.current;
    if (eng && sc) {
      eng.selectedCountryId = id;
      const c = eng.grid.getCountry(id);
      if (c) sc.focusOnWorldPoint(c.capitalWorld, 36);
      forceRefresh();
    }
  };

  const handleConfirmCountry = (id: number) => {
    const eng = engineRef.current;
    const sc = sceneRef.current;
    if (!eng || !sc) return;
    eng.selectPlayerCountry(id);
    sc.isTitleMode = false;
    const c = eng.getPlayerCountry();
    if (c) sc.focusOnWorldPoint(c.capitalWorld, 32);
    setShellState('playing');
    forceRefresh();
  };

  const handleJumpTheater = (target: Vec3, height: number) => {
    sceneRef.current?.focusOnWorldPoint(target, height);
  };

  const eng = engineRef.current;
  const activeMpCode =
    mpClientRef.current?.room?.status === 'playing' ? mpClientRef.current.room.code : null;

  const activePresetLabel =
    perfSettings.preset === 'potato'
      ? 'Potato / A06'
      : perfSettings.preset === 'super_fps'
        ? 'Super FPS'
        : perfSettings.preset === 'super_max'
          ? 'Super Max'
          : perfSettings.preset === 'ultra'
            ? 'Ultra'
            : 'Balanced';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#07101c] text-slate-100">
      <OfflineIndicator />

      {/* 1. 3D Grand Strategy World Canvas Mount */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* 2. Zoomed-In 3D WARNO Tactical RTS Canvas Mount (smooth zoom-dive + opacity transition) */}
      {tacticalMounted && (
        <div
          className={`fixed inset-0 z-40 bg-[#0d1114] transition-all duration-300 ease-out ${
            tacticalOpaque ? 'opacity-100 scale-100' : 'opacity-0 scale-105 pointer-events-none'
          }`}
        >
          <div ref={rtsMountRef} className="w-full h-full" />

          {rtsHud && rtsHud.phase !== 'TITLE' && (
            <BattleHud
              hud={rtsHud}
              engine={rtsEngineRef.current}
              selectionBox={rtsSelectionBox}
              labelSyncHandlerRef={rtsLabelSyncRef}
              androidMode={Boolean(perfSettings.androidMode)}
              activePresetId={perfSettings.preset}
              onToggleAndroidMode={handleToggleAndroidMode}
              onOpenPerformance={() => setShowPerfModal(true)}
              onRequestExitToGs={() => exitTacticalToStrategic()}
            />
          )}
        </div>
      )}

      {viewLayer === 'grand' && !ready && !loadError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07101c]">
          <div className="text-center space-y-2">
            <div className="font-display text-2xl font-bold uppercase tracking-widest text-amber-400">
              Initializing Global Theater...
            </div>
            <div className="text-xs text-slate-400">
              Rasterizing sovereign territories &amp; sea lanes
            </div>
          </div>
        </div>
      )}

      {loadError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07101c] p-4">
          <div className="bg-rose-950 border border-rose-500 p-4 rounded-sm max-w-md text-sm">
            Failed to load strategy assets: {loadError}
          </div>
        </div>
      )}

      {/* World-Projected Overlays (Zero-lag 60fps translate3d DOM anchors) */}
      {viewLayer === 'grand' && ready && eng && shellState !== 'title' && (
        <div
          ref={attachOverlayRoot}
          className="fixed inset-0 pointer-events-none z-10 overflow-hidden select-none"
        >
          {overlayFrame.labels.map((lbl) => (
            <div
              key={lbl.id}
              data-oid={`l:${lbl.id}`}
              style={{
                left: 0,
                top: 0,
                transform: `translate3d(${lbl.x.toFixed(1)}px, ${lbl.y.toFixed(1)}px, 0) translate(-50%, -50%)`,
                willChange: 'transform',
              }}
              className={`absolute px-1.5 py-0.5 rounded-[2px] text-[10px] font-display font-bold uppercase tracking-wider whitespace-nowrap ${
                lbl.isPlayer
                  ? 'bg-emerald-950/85 text-emerald-200 border border-emerald-400/70'
                  : lbl.isAtWar
                    ? 'bg-rose-950/85 text-rose-200 border border-rose-400/70'
                    : lbl.isSelected
                      ? 'bg-amber-950/85 text-amber-200 border border-amber-400/70'
                      : 'text-slate-100/85 [text-shadow:0_1px_2px_rgba(0,0,0,0.95)]'
              }`}
            >
              {lbl.name}
            </div>
          ))}

          {overlayFrame.cities.map((ct) =>
            ct.isPlayer ? (
              <button
                key={ct.id}
                type="button"
                data-oid={`ct:${ct.id}`}
                data-testid={`gs-owned-city-${ct.id}`}
                style={{
                  left: 0,
                  top: 0,
                  transform: `translate3d(${ct.x.toFixed(1)}px, ${(ct.y - 6).toFixed(1)}px, 0) translate(-50%, -50%)`,
                  willChange: 'transform',
                }}
                title={`Manage ${ct.name} (3D City & Sims Mode)`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  openOwnedCityModal(ct.id);
                }}
                className="pointer-events-auto absolute flex items-center gap-1 whitespace-nowrap px-1.5 py-0.5 rounded-[2px] bg-[#0b1622]/90 border border-amber-400/75 hover:border-amber-300 hover:bg-[#132336] cursor-pointer shadow-sm"
              >
                {ct.isCapital ? (
                  <Star className="w-2.5 h-2.5 text-amber-300 fill-amber-300 shrink-0" />
                ) : (
                  <span className="w-1.5 h-1.5 bg-amber-300 border border-slate-900 shrink-0" />
                )}
                <span className="text-[9.5px] font-bold tracking-wide text-amber-200 [text-shadow:0_1px_2px_rgba(0,0,0,0.98)]">
                  {ct.name}
                </span>
                <span className="text-[8px] font-mono-num uppercase px-1 bg-sky-900 text-sky-200 border border-sky-400/60">
                  City
                </span>
              </button>
            ) : (
              <div
                key={ct.id}
                data-oid={`ct:${ct.id}`}
                style={{
                  left: 0,
                  top: 0,
                  transform: `translate3d(${ct.x.toFixed(1)}px, ${(ct.y - 6).toFixed(1)}px, 0) translate(-50%, -50%)`,
                  willChange: 'transform',
                }}
                className="absolute pointer-events-none flex items-center gap-1 whitespace-nowrap"
              >
                {ct.isCapital ? (
                  <Star className="w-2.5 h-2.5 text-amber-300 fill-amber-300 shrink-0" />
                ) : (
                  <span className="w-1.5 h-1.5 bg-slate-200 border border-slate-900 shrink-0" />
                )}
                <span
                  className={`text-[9.5px] font-medium tracking-wide [text-shadow:0_1px_2px_rgba(0,0,0,0.98)] ${
                    ct.isCapital ? 'text-slate-100 font-semibold' : 'text-slate-300/90'
                  }`}
                >
                  {ct.name}
                </span>
              </div>
            ),
          )}

          {overlayFrame.facilities.map((fac) => {
            const meta =
              fac.kind === BuildKind.Spaceport
                ? {
                    modal: 'space' as const,
                    testId: 'map-spaceport-icon',
                    label: 'Open Space Program',
                    cls: 'bg-[#1a1307] border-amber-400 text-amber-300',
                    icon: <Rocket className="w-3 h-3" />,
                  }
                : fac.kind === BuildKind.Airbase
                  ? {
                      modal: 'airforce' as const,
                      testId: 'map-airbase-icon',
                      label: 'Open Air Force Command',
                      cls: fac.isPlayer
                        ? 'bg-[#0c1c2e] border-sky-400 text-sky-300'
                        : 'bg-[#101c2a] border-sky-400/70 text-sky-200',
                      icon: <Plane className="w-3 h-3" />,
                    }
                  : fac.kind === BuildKind.Silo
                    ? {
                        modal: 'nuclear' as const,
                        testId: 'map-silo-icon',
                        label: 'Open Strategic Nuclear Silos',
                        cls: fac.isPlayer
                          ? 'bg-[#240e12] border-rose-500 text-amber-300'
                          : 'bg-[#1f1014] border-rose-400/75 text-rose-200',
                        icon: <Radiation className="w-3 h-3" />,
                      }
                    : fac.kind === BuildKind.Dockyard
                      ? {
                          modal: 'navy' as const,
                          testId: 'map-dockyard-icon',
                          label: 'Open Naval Port & Dockyard',
                          cls: fac.isPlayer
                            ? 'bg-[#0a1d28] border-teal-400 text-teal-300'
                            : 'bg-[#0f1c24] border-teal-400/70 text-teal-200',
                          icon: <Anchor className="w-3 h-3" />,
                        }
                      : {
                          modal: 'research' as const,
                          testId: 'map-research-lab-icon',
                          label: 'Open Research Labs',
                          cls: fac.isPlayer
                            ? 'bg-[#e8f0f8] border-cyan-500 text-[#0c4a6e]'
                            : 'bg-[#102030] border-cyan-400/75 text-cyan-200',
                          icon: <FlaskConical className="w-3 h-3" />,
                        };

            return (
              <button
                key={fac.id}
                type="button"
                data-oid={`f:${fac.id}`}
                data-testid={meta.testId}
                style={{
                  left: 0,
                  top: 0,
                  transform: `translate3d(${fac.x.toFixed(1)}px, ${(fac.y + fac.offsetY).toFixed(1)}px, 0) translate(-50%, -50%)`,
                }}
                aria-label={meta.label}
                title={meta.label}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (fac.isPlayer) {
                    setActiveModal(meta.modal);
                  } else {
                    eng.selectedCountryId = fac.ownerCountryId;
                    setInspectedCountryId(fac.ownerCountryId);
                  }
                  forceRefresh();
                }}
                className={`pointer-events-auto absolute w-6 h-6 rounded-sm border flex items-center justify-center shadow-md cursor-pointer hover:brightness-125 ${meta.cls}`}
              >
                <span className="pointer-events-none flex items-center justify-center">{meta.icon}</span>
              </button>
            );
          })}

          {overlayFrame.raids.map((r) => (
            <button
              key={`raid-${r.countryId}`}
              type="button"
              data-oid={`r:${r.countryId}`}
              data-testid="map-raid-icon"
              style={{
                left: 0,
                top: 0,
                transform: `translate3d(${r.x.toFixed(1)}px, ${(r.y + 18).toFixed(1)}px, 0) translate(-50%, -50%)`,
              }}
              aria-label={`Raid ${r.countryName} Military HQ`}
              title={`Command Raid: ${r.countryName} HQ${r.cooldownDays > 0 ? ` (${r.cooldownDays}d CD)` : ' ($280M)'}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                eng.selectedCountryId = r.countryId;
                setInspectedCountryId(r.countryId);
                setActiveModal('intel');
                forceRefresh();
              }}
              className={`pointer-events-auto absolute w-6 h-6 rounded-sm border flex items-center justify-center shadow-md cursor-pointer hover:brightness-125 ${
                r.isAtWar
                  ? 'bg-[#2a0f14] border-rose-500 text-amber-300'
                  : 'bg-[#1f160d] border-amber-500/85 text-amber-200'
              }`}
            >
              <span className="pointer-events-none flex items-center justify-center">
                <Swords className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}

          {overlayFrame.fleets.map((fl) => {
            const totalShips = fl.ships;
            const hullCode = SHIP_CLASS_SPECS[fl.flagshipClass]?.hullCode ?? 'TF';
            const borderCls = fl.isSelected
              ? 'border-amber-400 bg-[#1a2216] ring-1 ring-amber-400/80'
              : fl.isPlayer
                ? 'border-sky-500 bg-[#0b1826] hover:border-amber-300'
                : fl.isEnemy
                  ? 'border-rose-500 bg-[#230e14]'
                  : 'border-slate-500 bg-[#0f172a]';
            return (
              <button
                key={fl.id}
                type="button"
                data-oid={`n:${fl.id}`}
                data-testid="fleet-counter"
                style={{
                  left: 0,
                  top: 0,
                  transform: `translate3d(${fl.x.toFixed(1)}px, ${(fl.y + 11).toFixed(1)}px, 0) translate(-50%, 0)`,
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (fl.isPlayer) {
                    eng.selectedFleetId = eng.selectedFleetId === fl.id ? null : fl.id;
                  } else {
                    eng.selectedCountryId = fl.ownerCountryId;
                    setInspectedCountryId(fl.ownerCountryId);
                  }
                  forceRefresh();
                }}
                className={`pointer-events-auto absolute px-1.5 py-[2px] rounded-[2px] border shadow-sm cursor-pointer ${borderCls}`}
              >
                <div className="flex items-center gap-1 leading-none pointer-events-none">
                  <FlagSvg
                    country={
                      eng.grid.getCountry(fl.ownerCountryId) ?? {
                        id: fl.ownerCountryId,
                        name: fl.countryName,
                        colorRgb: fl.colorRgb,
                      }
                    }
                    className="w-[14px] h-[9px]"
                  />
                  <Anchor className="w-2.5 h-2.5 text-sky-300" />
                  <span className="font-mono-num text-[9.5px] font-bold text-slate-100 leading-none">
                    {hullCode}&times;{totalShips}
                  </span>
                </div>
                <div className="mt-[1px] w-full h-[1.5px] bg-slate-900 overflow-hidden pointer-events-none">
                  <div className="h-full bg-sky-400" style={{ width: `${fl.hpPct}%` }} />
                </div>
              </button>
            );
          })}

          {overlayFrame.counters.map((c) => {
            const borderCls = c.isSelected
              ? 'border-amber-400 bg-[#1a2216]/95 ring-1 ring-amber-400/75'
              : c.isPlayer
                ? 'border-emerald-500/80 bg-[#0d1814]/95 hover:border-amber-300'
                : c.isEnemy
                  ? 'border-rose-500/90 bg-[#230e14]/95 hover:border-rose-300'
                  : c.isAlly
                    ? 'border-sky-400/85 bg-[#0d1826]/95 hover:border-sky-300'
                    : 'border-slate-500/80 bg-[#0f172a]/90 hover:border-slate-300';
            const symbolTone = c.isSelected
              ? 'text-amber-300'
              : c.isEnemy
                ? 'text-rose-200'
                : c.isAlly
                  ? 'text-sky-200'
                  : 'text-emerald-200';
            return (
              <button
                key={c.id}
                type="button"
                data-oid={`c:${c.id}`}
                data-testid="division-counter"
                style={{
                  left: 0,
                  top: 0,
                  transform: `translate3d(${c.x.toFixed(1)}px, ${(c.y + 8).toFixed(1)}px, 0) translate(-50%, 0)`,
                }}
                aria-label={`${c.countryName} ${c.divisionType} ${c.isIntelUnknown ? '?' : `x${c.count}`}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (c.isPlayer) {
                    eng.selectTroopIds(c.troopIds, e.shiftKey);
                  } else {
                    eng.selectedCountryId = c.ownerCountryId;
                    setInspectedCountryId(c.ownerCountryId);
                  }
                  forceRefresh();
                }}
                className={`pointer-events-auto absolute px-1.5 py-[2px] rounded-[2px] border shadow-sm cursor-pointer ${borderCls}`}
              >
                <div className="flex items-center gap-[3px] leading-none pointer-events-none">
                  <FlagSvg
                    country={
                      eng.grid.getCountry(c.ownerCountryId) ?? {
                        id: c.ownerCountryId,
                        name: c.countryName,
                        colorRgb: c.colorRgb,
                      }
                    }
                    className="w-[15px] h-[10px]"
                  />
                  <Hoi4NatoSymbol
                    divisionType={c.divisionType}
                    isAtSea={c.isAtSea}
                    className={`w-3.5 h-2.5 ${symbolTone}`}
                  />
                  <span
                    className={`font-mono-num text-[9.5px] font-bold pr-0.5 leading-none ${
                      c.isIntelUnknown ? 'text-amber-300' : 'text-slate-100'
                    }`}
                  >
                    {c.isIntelUnknown ? '?' : c.count}
                  </span>
                </div>
                <div className="mt-[1px] flex flex-col gap-[1px] pointer-events-none">
                  <div className="w-full h-[1.5px] bg-slate-900/90 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${Math.max(8, Math.round(c.orgPct))}%` }}
                    />
                  </div>
                  <div className="w-full h-[1.5px] bg-slate-900/90 overflow-hidden">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.max(8, Math.round(c.healthPct))}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}

          {overlayFrame.battles.map((b) => {
            const colorCls =
              b.score >= 58
                ? 'bg-emerald-600 border-emerald-300'
                : b.score <= 42
                  ? 'bg-rose-600 border-rose-300'
                  : 'bg-amber-600 border-amber-300';
            return (
              <div
                key={b.id}
                data-oid={`b:${b.id}`}
                style={{
                  left: 0,
                  top: 0,
                  transform: `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) translate(-50%, -50%)`,
                  willChange: 'transform',
                }}
                className={`absolute w-6 h-6 rounded-sm border-2 ${colorCls} flex items-center justify-center font-mono-num text-[10px] font-bold text-white shadow-lg`}
              >
                {b.score}
              </div>
            );
          })}

          {overlayFrame.selectionBox && (
            <div
              style={{
                left: Math.min(overlayFrame.selectionBox.x0, overlayFrame.selectionBox.x1),
                top: Math.min(overlayFrame.selectionBox.y0, overlayFrame.selectionBox.y1),
                width: Math.abs(overlayFrame.selectionBox.x1 - overlayFrame.selectionBox.x0),
                height: Math.abs(overlayFrame.selectionBox.y1 - overlayFrame.selectionBox.y0),
              }}
              className="absolute border border-sky-400 bg-sky-400/15"
            />
          )}
        </div>
      )}

      {/* Pre-Main-Menu Boot Intro Splash */}
      {viewLayer === 'grand' && ready && !bootSplashAccepted && shellState === 'title' && (
        <div
          data-testid="boot-splash-screen"
          onClick={() => {
            soundEngineRef.current?.unlock();
            setBootSplashAccepted(true);
          }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#04070d]/95 p-3 sm:p-6 cursor-pointer select-none overflow-y-auto"
        >
          <div className="max-w-lg w-full hoi-panel-brass p-5 sm:p-8 text-center space-y-3.5 sm:space-y-5 shadow-2xl my-auto">
            <img
              src="/assets/gns1_icon.png"
              alt="Global Nuclear Strategic 1"
              className="w-16 h-16 sm:w-24 sm:h-24 mx-auto object-contain drop-shadow-[0_4px_20px_rgba(245,158,11,0.45)]"
            />
            <div className="space-y-1">
              <div className="text-[10px] sm:text-[11px] font-mono-num uppercase tracking-[0.26em] text-amber-400">
                made by openstudiog
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-wider text-slate-100">
                Global Nuclear Strategic 1
              </h1>
            </div>
            <div className="px-3 py-1.5 sm:px-4 sm:py-2 bg-[#0a1220] border border-slate-700/80 text-xs sm:text-sm font-medium text-cyan-200 tracking-wide">
              ( not made whit unity tho trust 😏)
            </div>
            <button
              type="button"
              data-testid="boot-splash-continue"
              onClick={(e) => {
                e.stopPropagation();
                soundEngineRef.current?.unlock();
                setBootSplashAccepted(true);
              }}
              className="hoi-btn-brass px-5 py-2 sm:px-6 sm:py-2.5 font-display text-sm font-bold uppercase tracking-[0.18em] cursor-pointer"
            >
              Enter High Command
            </button>
          </div>
        </div>
      )}

      {/* Main Menu / Title Screen */}
      {viewLayer === 'grand' && ready && bootSplashAccepted && shellState === 'title' && (
        <TitleScreen
          initialConfig={campaignConfig}
          uiTheme={uiTheme}
          androidMode={Boolean(perfSettings.androidMode)}
          activePresetLabel={activePresetLabel}
          onChangeUiTheme={handleChangeUiTheme}
          onToggleAndroidMode={handleToggleAndroidMode}
          rawCountries={rawCountriesRef.current ?? undefined}
          onStartSingleplayer={handleStartSingleplayer}
          onStartTutorial={handleStartTutorial}
          onOpenMultiplayer={(cfg) => {
            setCampaignConfig(cfg);
            setShowMpLobby(true);
          }}
          onOpenPerformance={() => setShowPerfModal(true)}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {/* Country Selection Phase */}
      {viewLayer === 'grand' && ready && eng && shellState === 'playing' && !eng.hasPickedCountry && !eng.awaitingTerritoryDrop && (
        <CountrySelectModal
          engine={eng}
          inspectedCountryId={inspectedCountryId}
          onInspectCountry={handleSelectCountry}
          onConfirmCountry={handleConfirmCountry}
          onEnterTerritoryDrop={(countryId, customName, customColor) => {
            eng.enterTerritoryDropMode(countryId, customName, customColor);
            sceneRef.current && (sceneRef.current.isTitleMode = false);
            forceRefresh();
          }}
        />
      )}

      {/* Blank World Territory Drop Prompt Banner */}
      {viewLayer === 'grand' && ready && eng && shellState === 'playing' && eng.awaitingTerritoryDrop && !eng.hasPickedCountry && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-30 hoi-panel-brass px-5 py-2.5 rounded-none flex items-center gap-3 select-none">
          <span className="font-display text-sm font-bold uppercase tracking-wider text-emerald-300">
            Blank World Drop: Click any unclaimed slate landmass on the globe to establish your capital
          </span>
        </div>
      )}

      {/* Active Gameplay HUD & Modals */}
      {viewLayer === 'grand' && ready && eng && eng.hasPickedCountry && (shellState === 'playing' || shellState === 'paused') && (
        <>
          <TopCommandBar
            engine={eng}
            audioMuted={audioMuted}
            musicMuted={musicMuted}
            tutorialOpen={tutorialOpen}
            isRtsMode={eng.isRtsMode}
            androidMode={Boolean(perfSettings.androidMode)}
            activePresetId={perfSettings.preset}
            multiplayerRoomCode={activeMpCode}
            onToggleAndroidMode={handleToggleAndroidMode}
            onTogglePause={() => {
              eng.toggleManualPause();
              forceRefresh();
            }}
            onSetSpeed={(s) => {
              eng.setSpeed(s);
              forceRefresh();
            }}
            onSetMapMode={(m) => {
              eng.mapMode = m;
              forceRefresh();
            }}
            onJumpTheater={handleJumpTheater}
            onToggleRtsMode={() => {
              if (viewLayerRef.current === 'tactical') {
                exitTacticalToStrategic();
              } else {
                sceneRef.current?.setRtsMode(true);
              }
            }}
            onToggleAudioMute={handleToggleAudioMute}
            onToggleMusicMute={handleToggleMusicMute}
            onNextTrack={handleNextTrack}
            showMapFlags={Boolean(perfSettings.showMapFlags)}
            onToggleMapFlags={() =>
              handleChangePerfSettings({
                ...perfSettings,
                showMapFlags: !(perfSettings.showMapFlags ?? false),
              })
            }
            onToggleTutorial={() => setTutorialOpen((prev) => !prev)}
            onOpenPerformance={() => setShowPerfModal(true)}
            onOpenFocus={() => {
              setSupremeTab('focus');
              setActiveModal('supreme');
            }}
            onOpenTrade={() => {
              setSupremeTab('trade');
              setActiveModal('supreme');
            }}
            onOpenDiplomacy={() => {
              setSupremeTab('diplomacy');
              setActiveModal('supreme');
            }}
            onOpenInfluence={() => setActiveModal('influence')}
            onOpenNuclear={() => setActiveModal('nuclear')}
            onOpenSandboxMod={() =>
              setActiveModal(activeModal === 'sandbox_mod' ? 'none' : 'sandbox_mod')
            }
            onOpenSystemMenu={() => {
              eng.pushPauseReason('manual');
              setShellState('paused');
            }}
          />

          <CommandHudOverlay
            engine={eng}
            activeModal={activeModal}
            androidMode={Boolean(perfSettings.androidMode)}
            onOpenModal={(m) => {
              if (m !== 'construction') {
                eng.activeBuildMode = BuildKind.None;
                eng.railBuildSourceCityId = null;
              }
              if (m !== 'nuclear') {
                eng.nuclearTargetingActive = false;
                eng.subPatrolTargetingId = null;
              }
              if (m !== 'space') eng.kineticTargetingActive = false;
              if (m !== 'airforce') eng.airStrikeTargetingActive = false;
              if (m !== 'navy') eng.fleetMoveTargetingId = null;
              if (m === 'supreme') setSupremeTab('focus');
              setActiveModal(m);
            }}
            onOpenDiplomacy={(cid) => {
              setInspectedCountryId(cid);
              setSupremeTab('diplomacy');
              setActiveModal('supreme');
            }}
            onOpenInfluence={(cid) => {
              setInspectedCountryId(cid);
              setActiveModal('influence');
            }}
            onOpenCrisis={() => {
              setDismissedCrisisId(null);
              setForcedCrisisId(eng.events.pendingEvent?.id ?? null);
            }}
            onRefresh={forceRefresh}
          />

          {/* Floating Android Touch Command Pad (rendered strictly when Android Mode is enabled in Settings) */}
          {perfSettings.androidMode && (
            <div
              data-testid="android-touch-pad"
              className={`fixed bottom-24 z-30 flex flex-col gap-1 hoi-panel-brass p-1.5 select-none ${
                eng.selectedCountryId !== null && eng.selectedCountryId !== eng.playerCountryId
                  ? 'right-2 md:right-80 md:bottom-4'
                  : 'right-2 md:bottom-4 md:right-4'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => sceneRef.current?.zoomByFactor(0.8)}
                  className="w-11 h-11 flex items-center justify-center bg-[#0f1726] border border-slate-600 text-amber-300 hover:bg-slate-800 cursor-pointer"
                  title="Touch Zoom In"
                  aria-label="Touch Zoom In"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => sceneRef.current?.zoomByFactor(1.25)}
                  className="w-11 h-11 flex items-center justify-center bg-[#0f1726] border border-slate-600 text-amber-300 hover:bg-slate-800 cursor-pointer"
                  title="Touch Zoom Out"
                  aria-label="Touch Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next =
                    touchActionMode === 'auto'
                      ? 'pan'
                      : touchActionMode === 'pan'
                        ? 'order'
                        : 'auto';
                  setTouchActionMode(next);
                  sceneRef.current?.setTouchActionMode(next);
                }}
                className={`h-9 px-2.5 flex items-center justify-center gap-1.5 border text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer ${
                  touchActionMode === 'order'
                    ? 'bg-emerald-950 border-emerald-400 text-emerald-200'
                    : touchActionMode === 'pan'
                      ? 'bg-sky-950 border-sky-400 text-sky-200'
                      : 'bg-[#0f1726] border-slate-600 text-slate-200'
                }`}
                title="Cycle 1-Finger Touch Gesture"
              >
                {touchActionMode === 'pan' ? (
                  <Hand className="w-3.5 h-3.5" />
                ) : (
                  <Navigation className="w-3.5 h-3.5" />
                )}
                <span>
                  {touchActionMode === 'auto'
                    ? 'Touch: Auto'
                    : touchActionMode === 'pan'
                      ? '1-Finger Pan'
                      : '1-Finger Order'}
                </span>
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    eng.toggleManualPause();
                    forceRefresh();
                  }}
                  className="flex-1 h-9 px-2 flex items-center justify-center gap-1 bg-[#0f1726] border border-slate-600 text-slate-200 text-[10px] font-display font-bold uppercase cursor-pointer"
                >
                  {eng.isPaused() ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                  <span>{eng.isPaused() ? 'Go' : 'Pause'}</span>
                </button>
                {eng.grid.blankWorld && (
                  <button
                    type="button"
                    onClick={() => {
                      eng.expandTerritory();
                      forceRefresh();
                    }}
                    className="h-9 px-2.5 flex items-center justify-center gap-1 bg-emerald-950 border border-emerald-500 text-emerald-200 text-[10px] font-display font-bold uppercase cursor-pointer"
                    title="Expand Blank World Borders"
                  >
                    <Expand className="w-3.5 h-3.5" />
                    <span>Expand</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {tutorialOpen && (
            <TutorialOverlay
              engine={eng}
              activeModal={activeModal}
              stepIndex={tutorialStep}
              onStepChange={setTutorialStep}
              onOpenModal={(m) => setActiveModal(m)}
              onClose={() => setTutorialOpen(false)}
            />
          )}

          {/* Plan Placement Mode & Event Banner / Toast Notifications */}
          {(eng.planTargetingMode || eng.toastMessage || eng.eventBanners.length > 0) && (
            <div className="fixed top-14 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
              {eng.planTargetingMode && (
                <div className="hoi-panel-brass px-4 py-1.5 rounded-none text-xs font-display font-bold uppercase tracking-wider text-cyan-200">
                  {eng.planTargetingMode.kind === 'defense'
                    ? 'DEFENSE LINE MODE: Left-click friendly territory to fortify (Right-click / Esc to cancel)'
                    : 'OFFENSIVE SPEARHEAD MODE: Left-click target nation/sector to plot attack arrow (Right-click / Esc to cancel)'}
                </div>
              )}
              {eng.toastMessage && (
                <div className="hoi-panel-brass px-3.5 py-1.5 rounded-none text-xs font-semibold text-amber-200">
                  {eng.toastMessage}
                </div>
              )}
              {eng.eventBanners[0] && Date.now() - eng.eventBanners[0].timestamp < 6500 && (
                <div
                  className={`hoi-panel px-4 py-2 rounded-none text-center max-w-md flex items-center gap-3 ${
                    eng.eventBanners[0].badgeType === 'nato'
                      ? 'border-[#3b82f6]'
                      : eng.eventBanners[0].badgeType === 'un'
                        ? 'border-[#38bdf8]'
                        : eng.eventBanners[0].badgeType === 'pmc_ru' ||
                            eng.eventBanners[0].badgeType === 'pmc_us' ||
                            eng.eventBanners[0].badgeType === 'pmc_militia'
                          ? 'border-rose-500/80'
                          : 'border-[#c8a557]/75'
                  }`}
                >
                  {eng.eventBanners[0].badgeType === 'nato' && (
                    <img
                      src={NATO_FLAG_URL}
                      alt="NATO"
                      className="w-10 h-7 object-cover border border-[#c8a557]/70 shrink-0"
                    />
                  )}
                  {eng.eventBanners[0].badgeType === 'un' && (
                    <img
                      src={UN_FLAG_URL}
                      alt="United Nations"
                      className="w-10 h-7 object-cover border border-sky-400/70 shrink-0"
                    />
                  )}
                  {eng.eventBanners[0].badgeType === 'pmc_ru' && (
                    <img
                      src={RUSSIA_PMC_FLAG_URL}
                      alt="Wagner PMC"
                      className="w-10 h-7 object-cover border border-rose-500/75 shrink-0"
                    />
                  )}
                  {eng.eventBanners[0].badgeType === 'pmc_us' && (
                    <img
                      src={USA_PMC_FLAG_URL}
                      alt="Blackpaw PMC"
                      className="w-10 h-7 object-cover border border-rose-500/75 shrink-0"
                    />
                  )}
                  {eng.eventBanners[0].badgeType === 'pmc_militia' && (
                    <img
                      src={GENERIC_MILITIA_FLAG_URL}
                      alt="Militia Mutiny"
                      className="w-10 h-7 object-cover border border-emerald-500/75 shrink-0"
                    />
                  )}
                  <div className="min-w-0 text-left flex-1">
                    <div className="font-display text-sm font-bold uppercase tracking-wider text-slate-100">
                      {eng.eventBanners[0].title}
                    </div>
                    <div className="text-[11px] text-slate-300">{eng.eventBanners[0].subtitle}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeModal === 'supreme' && (
            <SupremeCommandModal
              engine={eng}
              initialTab={supremeTab}
              initialInspectedCountryId={inspectedCountryId}
              onOpenInfluence={(cid) => {
                setInspectedCountryId(cid);
                setActiveModal('influence');
              }}
              onSwitchToGsMode={() => {
                exitTacticalToStrategic();
                sceneRef.current?.setRtsMode(false);
                setActiveModal('none');
                forceRefresh();
              }}
              onClose={() => setActiveModal('none')}
              onRefresh={forceRefresh}
            />
          )}
          {activeModal === 'influence' && (
            <InfluenceModal
              engine={eng}
              initialTargetId={inspectedCountryId}
              onClose={() => setActiveModal('none')}
              onOpenDiploWeb={(cid) => {
                setInspectedCountryId(cid);
                setSupremeTab('diplomacy');
                setActiveModal('supreme');
              }}
              onRefresh={forceRefresh}
            />
          )}
          {activeModal === 'construction' && (
            <ConstructionDrawer engine={eng} onClose={() => setActiveModal('none')} onRefresh={forceRefresh} />
          )}
          {activeModal === 'airforce' && (
            <AirforceModal engine={eng} onClose={() => setActiveModal('none')} onRefresh={forceRefresh} />
          )}
          {activeModal === 'space' && (
            <SpaceProgramModal
              engine={eng}
              onClose={() => setActiveModal('none')}
              onOpenConstruction={() => setActiveModal('construction')}
              onRefresh={forceRefresh}
            />
          )}
          {activeModal === 'navy' && (
            <NavyCommandModal engine={eng} onClose={() => setActiveModal('none')} onRefresh={forceRefresh} />
          )}
          {activeModal === 'nuclear' && (
            <NuclearModal engine={eng} onClose={() => setActiveModal('none')} onRefresh={forceRefresh} />
          )}
          {activeModal === 'intel' && (
            <IntelligenceModal engine={eng} onClose={() => setActiveModal('none')} onRefresh={forceRefresh} />
          )}
          {activeModal === 'politics' && (
            <PoliticsModal engine={eng} onClose={() => setActiveModal('none')} onRefresh={forceRefresh} />
          )}
          {activeModal === 'army_doctrine' && (
            <ArmyDoctrineModal engine={eng} onClose={() => setActiveModal('none')} onRefresh={forceRefresh} />
          )}
          {activeModal === 'research' && (
            <ResearchModal engine={eng} onClose={() => setActiveModal('none')} onRefresh={forceRefresh} />
          )}
          {activeModal === 'personnel' && (
            <PersonnelModal engine={eng} onClose={() => setActiveModal('none')} onRefresh={forceRefresh} />
          )}
          {activeModal === 'sandbox_mod' && (
            <SandboxModModal
              mode="ingame"
              engine={eng}
              rawCountries={rawCountriesRef.current ?? undefined}
              activeModConfig={campaignConfig.customModConfig ?? null}
              onApplyModConfig={(mod, launchNow) => {
                const nextCfg: CampaignStartConfig = {
                  ...campaignConfig,
                  scenarioId: mod ? mod.baseScenarioId : campaignConfig.scenarioId,
                  customModConfig: mod,
                };
                setCampaignConfig(nextCfg);
                if (launchNow) {
                  mountNewCampaign({ config: nextCfg, enterPlaying: true });
                }
              }}
              onSwitchToGsMode={() => {
                exitTacticalToStrategic();
                sceneRef.current?.setRtsMode(false);
                setActiveModal('none');
                forceRefresh();
              }}
              onClose={() => setActiveModal('none')}
              onRefresh={forceRefresh}
            />
          )}

          {eng.events.pendingEvent &&
            eng.events.pendingEvent.id !== dismissedCrisisId &&
            (!eng.events.pendingEvent.isMinorDispatch ||
              !suppressMinorDispatches ||
              forcedCrisisId === eng.events.pendingEvent.id) && (
              <CrisisEventModal
                engine={eng}
                isOpen={true}
                suppressMinorDispatches={suppressMinorDispatches}
                onToggleSuppressMinor={() => setSuppressMinorDispatches((prev) => !prev)}
                onClose={() => {
                  setDismissedCrisisId(eng.events.pendingEvent?.id ?? null);
                  setForcedCrisisId(null);
                }}
                onRefresh={forceRefresh}
              />
            )}
          <ConferenceModal engine={eng} onRefresh={forceRefresh} />
          <CivilWarPickerModal engine={eng} onRefresh={forceRefresh} />
        </>
      )}

      {/* Pause & Game Over Modals */}
      {viewLayer === 'grand' && ready && (shellState === 'paused' || shellState === 'gameover') && (
        <SystemAndGameOverModal
          mode={shellState}
          outcome={eng?.gameOverOutcome}
          onResume={() => {
            eng?.popPauseReason('manual');
            setShellState('playing');
          }}
          onOpenPerformance={() => setShowPerfModal(true)}
          onToggleFullscreen={handleToggleFullscreen}
          onRestart={() => mountNewCampaign({ config: campaignConfig, enterPlaying: true })}
          onReturnTitle={() => mountNewCampaign({ enterPlaying: false })}
        />
      )}

      {/* Multiplayer Lobby Modal */}
      {showMpLobby && rawCountriesRef.current && mpClientRef.current && (
        <MultiplayerLobbyModal
          client={mpClientRef.current}
          rawCountries={rawCountriesRef.current}
          defaultScenario={campaignConfig.scenarioId}
          defaultDifficulty={campaignConfig.difficulty}
          defaultGameMode={campaignConfig.gameMode}
          defaultAiAggression={campaignConfig.aiAggression ?? 'balanced'}
          defaultFogOfWar={campaignConfig.fogOfWarEnabled}
          defaultHistoricalWars={campaignConfig.historicalWarsEnabled}
          defaultCustomModConfig={campaignConfig.customModConfig ?? null}
          initialJoinCode={initialJoinCode}
          onClose={() => setShowMpLobby(false)}
        />
      )}

      {/* Performance Super-Optimizer Modal */}
      {showPerfModal && (
        <PerformanceSettingsModal
          settings={perfSettings}
          metrics={perfMetrics}
          uiTheme={uiTheme}
          onChangeUiTheme={handleChangeUiTheme}
          audioMuted={audioMuted}
          audioVolume={audioVolume}
          musicMuted={musicMuted}
          musicVolume={musicVolume}
          currentTrackIndex={currentTrackIndex}
          onSelectTrack={handleSelectTrack}
          onNextTrack={handleNextTrack}
          onPrevTrack={handlePrevTrack}
          onChangeSettings={handleChangePerfSettings}
          onToggleAudioMute={handleToggleAudioMute}
          onChangeAudioVolume={handleChangeAudioVolume}
          onToggleMusicMute={handleToggleMusicMute}
          onChangeMusicVolume={handleChangeMusicVolume}
          onClose={() => setShowPerfModal(false)}
        />
      )}
      {/* Detailed 3D City & Sims Interior Mode (opened by clicking any player-owned city) */}
      {openCityId && eng && (() => {
        const activeCity = eng.cities.find(
          (c) => c.id === openCityId && c.countryId === eng.playerCountryId,
        );
        if (!activeCity) return null;
        const playerCountry = eng.getPlayerCountry();
        return (
          <CityAndSimsModal
            city={activeCity}
            countryName={playerCountry?.name ?? 'Your Nation'}
            countryColorRgb={playerCountry?.colorRgb ?? [56, 189, 248]}
            treasury={playerCountry?.treasury ?? 0}
            savedState={citySavesRef.current[activeCity.id]}
            androidMode={Boolean(perfSettings.androidMode)}
            perfSettings={perfSettings}
            onUpdateTreasury={(delta) => {
              const p = engineRef.current?.getPlayerCountry();
              if (p) {
                p.treasury = Math.max(0, p.treasury + delta);
                forceRefresh();
              }
            }}
            onUpdateCityPopulation={(cid, newPopM) => {
              const ct = engineRef.current?.cities.find((c) => c.id === cid);
              if (ct) {
                ct.populationM = newPopM;
                forceRefresh();
              }
            }}
            onSaveCityState={(nextState) => {
              citySavesRef.current[nextState.cityId] = nextState;
            }}
            onClose={closeOwnedCityModal}
          />
        );
      })()}
    </div>
  );
}
