import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  Cpu,
  Eye,
  Flame,
  Globe2,
  Map as MapIcon,
  Maximize2,
  Play,
  Shield,
  Smartphone,
  Sparkles,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { MOD_PRESET_TEMPLATES } from '../sim/eventsAndSandbox';
import { SCENARIO_LIST, SCENARIOS } from '../sim/scenarios';
import type {
  AiAggressionLevel,
  CustomModScenarioConfig,
  DifficultyId,
  FogIntensityMode,
  GameModeId,
  RawCountryJsonEntry,
  ScenarioId,
  UiThemeId,
  WorldViewMode,
} from '../sim/types';
import { PWAInstallButton } from './PWAInstallButton';
import { SandboxModModal } from './SandboxModModal';

export interface CampaignStartConfig {
  scenarioId: ScenarioId;
  gameMode: GameModeId;
  worldView: WorldViewMode;
  difficulty: DifficultyId;
  aiAggression?: AiAggressionLevel;
  aiEconomyScale?: number;
  fogOfWarEnabled: boolean;
  fogIntensity?: FogIntensityMode;
  historicalWarsEnabled: boolean;
  customModConfig?: CustomModScenarioConfig | null;
}

interface TitleScreenProps {
  initialConfig: CampaignStartConfig;
  uiTheme: UiThemeId;
  androidMode?: boolean;
  activePresetLabel?: string;
  onChangeUiTheme: (theme: UiThemeId) => void;
  onToggleAndroidMode?: () => void;
  rawCountries?: RawCountryJsonEntry[];
  onStartSingleplayer: (cfg: CampaignStartConfig) => void;
  onStartTutorial?: (cfg: CampaignStartConfig) => void;
  onOpenMultiplayer: (cfg: CampaignStartConfig) => void;
  onOpenPerformance: () => void;
  onToggleFullscreen: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  initialConfig,
  uiTheme,
  androidMode = false,
  activePresetLabel,
  onChangeUiTheme,
  onToggleAndroidMode,
  rawCountries,
  onStartSingleplayer,
  onStartTutorial,
  onOpenMultiplayer,
  onOpenPerformance,
  onToggleFullscreen,
}) => {
  const [scenarioId, setScenarioId] = useState<ScenarioId>(initialConfig.scenarioId);
  const [gameMode, setGameMode] = useState<GameModeId>(initialConfig.gameMode ?? 'campaign');
  const [worldView, setWorldView] = useState<WorldViewMode>(initialConfig.worldView ?? 'flat');
  const [difficulty, setDifficulty] = useState<DifficultyId>(initialConfig.difficulty);
  const [aiAggression, setAiAggression] = useState<AiAggressionLevel>(initialConfig.aiAggression ?? 'balanced');
  const [aiEconomyScale, setAiEconomyScale] = useState<number>(initialConfig.aiEconomyScale ?? 1.0);
  const [fogOfWarEnabled, setFogOfWarEnabled] = useState(initialConfig.fogOfWarEnabled);
  const [fogIntensity, setFogIntensity] = useState<FogIntensityMode>(initialConfig.fogIntensity ?? 'deep');
  const [historicalWarsEnabled, setHistoricalWarsEnabled] = useState(initialConfig.historicalWarsEnabled);
  const [customModConfig, setCustomModConfig] = useState<CustomModScenarioConfig | null>(
    initialConfig.customModConfig ?? null
  );
  const [showManual, setShowManual] = useState(false);
  const [showModStudio, setShowModStudio] = useState(false);

  const activeScenario = SCENARIOS[scenarioId];
  const currentCfg: CampaignStartConfig = {
    scenarioId: customModConfig ? customModConfig.baseScenarioId : scenarioId,
    gameMode,
    worldView,
    difficulty,
    aiAggression,
    aiEconomyScale,
    fogOfWarEnabled: gameMode === 'sandbox' ? false : fogOfWarEnabled,
    fogIntensity,
    historicalWarsEnabled,
    customModConfig,
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showModStudio) {
        if (e.key === 'Escape') setShowModStudio(false);
        return;
      }
      if (showManual) {
        if (e.key === 'Escape') setShowManual(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Enter') {
        e.preventDefault();
        onStartSingleplayer(currentCfg);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioId, gameMode, worldView, difficulty, aiAggression, aiEconomyScale, fogOfWarEnabled, fogIntensity, historicalWarsEnabled, customModConfig, showManual, showModStudio]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center pointer-events-auto bg-[#060a12]/80 p-1.5 sm:p-4">
      <div className="w-full max-w-5xl xl:max-w-6xl 2xl:max-w-7xl hoi-panel-brass rounded-none overflow-hidden flex flex-col max-h-[96dvh] sm:max-h-[92vh]">
        {/* Top Command Header */}
        <div className="px-3 py-2 sm:px-6 sm:py-4 hoi-header flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <img
              src="/assets/gns1_icon.png"
              alt="Global Nuclear Strategic 1"
              className="w-9 h-9 sm:w-12 sm:h-12 object-contain shrink-0 drop-shadow-[0_2px_10px_rgba(245,158,11,0.35)]"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[9.5px] sm:text-[11px] font-mono-num font-semibold tracking-[0.12em] sm:tracking-[0.2em] text-amber-400 uppercase">
                <span className="truncate">Grand Strategy &bull; 1890&ndash;2026</span>
                <span className="px-1.5 py-0.5 bg-amber-500/15 border border-amber-500/40 text-amber-200 text-[9px] tracking-wider lowercase shrink-0">
                  made by openstudiog
                </span>
              </div>
              <h1 className="font-display text-xl sm:text-3xl md:text-4xl font-bold tracking-wider text-slate-100 uppercase leading-none mt-0.5 truncate">
                GLOBAL NUCLEAR STRATEGIC 1
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            {onToggleAndroidMode && (
              <button
                type="button"
                data-testid="title-android-btn"
                onClick={onToggleAndroidMode}
                title="Toggle Android / Handheld Touch Mode (Floating Command Pad, Pinch-Zoom & 44px Controls)"
                className={`hoi-btn px-2.5 py-1.5 sm:px-3 sm:py-2 min-h-[38px] sm:min-h-0 text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  androidMode
                    ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                    : 'border-slate-600 text-slate-300'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>Android: {androidMode ? 'ON' : 'OFF'}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="title-optimizer-btn"
              onClick={onOpenPerformance}
              className="hoi-btn px-2.5 py-1.5 sm:px-3 sm:py-2 min-h-[38px] sm:min-h-0 text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider text-emerald-300 border-emerald-500/60 flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Cpu className="w-3.5 h-3.5 shrink-0" />
              <span>{activePresetLabel ? `Optimizer (${activePresetLabel})` : 'Optimizer'}</span>
            </button>
            <button
              type="button"
              data-testid="open-mod-studio-btn"
              onClick={() => setShowModStudio(true)}
              className={`hoi-btn px-2.5 py-1.5 sm:px-3 sm:py-2 min-h-[38px] sm:min-h-0 text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                customModConfig
                  ? 'border-[#e2be6e] text-amber-200'
                  : 'text-amber-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" /> Mod Studio
            </button>
            <PWAInstallButton />
            {onStartTutorial && (
              <button
                type="button"
                data-testid="start-tutorial-btn"
                onClick={() => onStartTutorial(currentCfg)}
                className="hoi-btn px-2.5 py-1.5 sm:px-3 sm:py-2 min-h-[38px] sm:min-h-0 text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider text-emerald-300 border-emerald-500/60 flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" /> Tutorial
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowManual(true)}
              className="hoi-btn px-2.5 py-1.5 sm:px-3 sm:py-2 min-h-[38px] sm:min-h-0 text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" /> Manual
            </button>
            <button
              type="button"
              onClick={onToggleFullscreen}
              title="Toggle Fullscreen (F11)"
              aria-label="Toggle Fullscreen"
              className="hoi-btn p-2 min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 flex items-center justify-center text-slate-300 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5">
          {/* Left 7 cols: Historical & Modern Eras */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-200">
                1. Theater Era Timeline
              </h2>
              <span className="font-mono-num text-[11px] text-slate-400 tabular-nums">6 SCENARIOS</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {SCENARIO_LIST.map((sc) => {
                const selected = sc.id === scenarioId;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setScenarioId(sc.id)}
                    className={`p-3 border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#2a2212] border-[#e2be6e] text-white shadow-inner'
                        : 'hoi-btn text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono-num text-xl font-bold text-amber-300 leading-none tabular-nums">
                        {sc.year}
                      </span>
                      <span className="text-[10px] font-mono-num text-slate-400">
                        {sc.historicalWars.length > 0 ? `${sc.historicalWars.length} WAR` : 'PEACE'}
                      </span>
                    </div>
                    <div className="font-display text-[13px] font-bold uppercase tracking-normal mt-1.5 leading-tight">
                      {sc.title}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{sc.eraTag}</div>
                  </button>
                );
              })}
            </div>

            {/* Briefing Box */}
            <div className="hoi-well p-4 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div>
                  <div className="font-mono-num text-xs text-amber-400 tabular-nums">
                    EPOCH {activeScenario.startDateIso}
                  </div>
                  <div className="font-display text-xl font-bold uppercase text-slate-100">
                    {activeScenario.year} &mdash; {activeScenario.title}
                  </div>
                </div>
                <div className="text-right font-mono-num text-[11px] text-slate-300 tabular-nums">
                  <div>{activeScenario.nuclearEnabledAtStart ? 'NUCLEAR TRIAD ACTIVE' : 'PRE-ATOMIC ERA'}</div>
                  <div>{activeScenario.alliances.length} COALITION BLOCS</div>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{activeScenario.summary}</p>
            </div>

            {/* Featured Custom Story Mods (1-Click Launch) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Featured Total-Conversion Mods
                </h3>
                <button
                  type="button"
                  onClick={() => setShowModStudio(true)}
                  className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:text-amber-300 cursor-pointer"
                >
                  Open Mod Studio &rarr;
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 max-h-48 sm:max-h-56 overflow-y-auto pr-1">
                {MOD_PRESET_TEMPLATES.filter((t) => t.id !== 'preset_sandbox_godmode').map((preset) => {
                  const isSevenHour = preset.id === 'preset_seven_hour_war';
                  const isLeonida = preset.id === 'preset_gta6_leonida';
                  const isTno = preset.config.preferredUiTheme === 'tno';
                  const isTfr = preset.config.preferredUiTheme === 'tfr';
                  const isMd = preset.config.preferredUiTheme === 'md';
                  const isActive = customModConfig?.id === preset.config.id;
                  const cardCls = isActive
                    ? 'bg-amber-500/15 border-amber-400'
                    : isLeonida
                      ? 'bg-[#1f0c24] border-fuchsia-500/60 hover:border-cyan-400'
                      : isSevenHour
                        ? 'bg-[#0b1826] border-cyan-500/45 hover:border-cyan-400/80'
                        : isTno
                          ? 'bg-[#071a1e] border-teal-500/45 hover:border-teal-400/80'
                          : isTfr
                            ? 'bg-[#1a0d17] border-rose-500/45 hover:border-rose-400/80'
                            : isMd
                              ? 'bg-[#0e1b2c] border-sky-500/45 hover:border-sky-400/80'
                              : 'bg-[#121622] border-slate-600/70 hover:border-amber-400/70';
                  const titleCls = isLeonida
                    ? 'text-fuchsia-200'
                    : isSevenHour
                      ? 'text-cyan-200'
                      : isTno
                        ? 'text-teal-200'
                        : isTfr
                          ? 'text-rose-200'
                          : isMd
                            ? 'text-sky-200'
                            : 'text-amber-200';
                  const playCls = isLeonida
                    ? 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'
                    : isSevenHour
                      ? 'bg-cyan-600 hover:bg-cyan-500 text-slate-950'
                      : isTno
                        ? 'bg-teal-600 hover:bg-teal-500 text-slate-950'
                        : isTfr
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950';
                  return (
                    <div
                      key={preset.id}
                      data-testid={`featured-mod-${preset.id}`}
                      className={`p-2.5 rounded-sm border flex flex-col justify-between gap-2 ${cardCls}`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className={`font-display text-xs font-bold uppercase tracking-wide truncate ${titleCls}`}>
                            {preset.name}
                          </span>
                          <span className="font-mono-num text-[10px] text-amber-300 shrink-0 tabular-nums">
                            {preset.config.customYear}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                          {preset.tagline}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCustomModConfig(preset.config);
                            setScenarioId(preset.config.baseScenarioId);
                            if (preset.config.preferredUiTheme) {
                              onChangeUiTheme(preset.config.preferredUiTheme);
                            }
                            onStartSingleplayer({
                              scenarioId: preset.config.baseScenarioId,
                              gameMode,
                              worldView,
                              difficulty,
                              aiAggression,
                              aiEconomyScale,
                              fogOfWarEnabled: gameMode === 'sandbox' ? false : fogOfWarEnabled,
                              fogIntensity,
                              historicalWarsEnabled: true,
                              customModConfig: preset.config,
                            });
                          }}
                          className={`flex-1 py-1 px-2 rounded-sm text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer ${playCls}`}
                        >
                          Play Mod
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomModConfig(preset.config);
                            setScenarioId(preset.config.baseScenarioId);
                            if (preset.config.preferredUiTheme) {
                              onChangeUiTheme(preset.config.preferredUiTheme);
                            }
                          }}
                          className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-sm text-[10px] font-semibold uppercase text-slate-300 cursor-pointer"
                        >
                          {isActive ? 'Loaded' : 'Stage'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Game Mode, Rules & Launch */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-4 bg-[#0e1624] border border-slate-700/80 rounded-sm p-4">
            <div className="space-y-4">
              {/* Game Mode Selector: Grand Campaign vs Sandbox Mode vs Blank World */}
              <div>
                <div className="font-display text-sm font-bold uppercase tracking-wider text-slate-200 mb-2 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-amber-400" /> 2. Game Mode
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    data-gamemode="campaign"
                    onClick={() => setGameMode('campaign')}
                    className={`p-2 rounded-sm border text-left cursor-pointer ${
                      gameMode === 'campaign'
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#0a1019] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="font-display text-xs font-bold uppercase flex items-center gap-1 whitespace-nowrap">
                      <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" /> Campaign
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                      Historical borders, economy &amp; alliances.
                    </div>
                  </button>

                  <button
                    type="button"
                    data-gamemode="territory"
                    onClick={() => setGameMode('territory')}
                    className={`p-2 rounded-sm border text-left cursor-pointer ${
                      gameMode === 'territory'
                        ? 'bg-emerald-500/20 border-emerald-400 text-white'
                        : 'bg-[#0a1019] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="font-display text-xs font-bold uppercase flex items-center gap-1 whitespace-nowrap">
                      <Globe2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Blank World
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                      Territory.io scratch start on empty map.
                    </div>
                  </button>

                  <button
                    type="button"
                    data-gamemode="sandbox"
                    onClick={() => setGameMode('sandbox')}
                    className={`p-2 rounded-sm border text-left cursor-pointer ${
                      gameMode === 'sandbox'
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-[#0a1019] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="font-display text-xs font-bold uppercase flex items-center gap-1 whitespace-nowrap">
                      <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" /> Sandbox
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                      God tools, border brush &amp; no fog.
                    </div>
                  </button>
                </div>
              </div>

              {/* World Projection Selector: Flat Map vs 3D Globe */}
              <div>
                <div className="font-display text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  World Projection
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    data-testid="world-view-flat"
                    onClick={() => setWorldView('flat')}
                    className={`p-2 rounded-sm border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                      worldView === 'flat'
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#0a1019] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <MapIcon className="w-4 h-4 text-sky-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-display text-xs font-bold uppercase leading-tight">Flat Theater Map</div>
                      <div className="text-[10px] text-slate-400 truncate">Classic strategic overview</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid="world-view-globe"
                    onClick={() => setWorldView('globe')}
                    className={`p-2 rounded-sm border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                      worldView === 'globe'
                        ? 'bg-emerald-500/20 border-emerald-400 text-white'
                        : 'bg-[#0a1019] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <Globe2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-display text-xs font-bold uppercase leading-tight">3D Planetary Globe</div>
                      <div className="text-[10px] text-slate-400 truncate">Spherical orbital view</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Difficulty & UI Theme */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="font-display text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Command Difficulty
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-xs">
                    {(
                      [
                        { id: 'recruit', label: 'Recruit' },
                        { id: 'commander', label: 'Commander' },
                        { id: 'marshal', label: 'Marshal' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDifficulty(d.id)}
                        className={`py-1.5 px-1.5 rounded-sm border font-display font-bold uppercase tracking-wider cursor-pointer ${
                          difficulty === d.id
                            ? 'bg-sky-500/25 border-sky-400 text-white'
                            : 'bg-[#0a1019] border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="font-display text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Command UI Theme
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-[10px]">
                    {(
                      [
                        { id: 'hoi4', label: 'HOI4' },
                        { id: 'tfr', label: 'TFR' },
                        { id: 'md', label: 'MD' },
                        { id: 'tno', label: 'TNO' },
                      ] as const
                    ).map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        data-testid={`title-theme-${th.id}`}
                        onClick={() => onChangeUiTheme(th.id)}
                        className={`py-1.5 px-1 rounded-sm border font-display font-bold uppercase tracking-wider cursor-pointer ${
                          uiTheme === th.id
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-[#0a1019] border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {th.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Start AI Settings & Fog Intensity */}
              <div className="bg-[#0a1019] border border-slate-800 rounded-sm p-2.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                    3. Start AI &amp; Fog Settings
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-400 tabular-nums">
                    AI {Math.round(aiEconomyScale * 100)}% ECON
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 text-[10px]">
                  {(
                    [
                      { id: 'passive', label: 'Passive' },
                      { id: 'balanced', label: 'Balanced' },
                      { id: 'aggressive', label: 'Aggro' },
                      { id: 'chaotic', label: 'Total War' },
                    ] as const
                  ).map((ag) => (
                    <button
                      key={ag.id}
                      type="button"
                      data-testid={`ai-aggro-${ag.id}`}
                      onClick={() => setAiAggression(ag.id)}
                      className={`py-1 px-1 rounded-sm border font-display font-bold uppercase cursor-pointer ${
                        aiAggression === ag.id
                          ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {ag.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <label className="flex items-center justify-between gap-1.5 bg-slate-950 border border-slate-800 px-2 py-1 rounded-sm">
                    <span className="text-[10px] uppercase text-slate-400">AI Economy</span>
                    <select
                      data-testid="ai-economy-select"
                      value={aiEconomyScale}
                      onChange={(e) => setAiEconomyScale(Number(e.target.value))}
                      className="bg-transparent font-mono-num text-[11px] text-emerald-300 focus:outline-none cursor-pointer"
                    >
                      <option value={0.75} className="bg-slate-900">0.75x</option>
                      <option value={1.0} className="bg-slate-900">1.0x</option>
                      <option value={1.35} className="bg-slate-900">1.35x</option>
                      <option value={1.75} className="bg-slate-900">1.75x</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    data-testid="fog-intensity-btn"
                    onClick={() => setFogIntensity(fogIntensity === 'deep' ? 'standard' : 'deep')}
                    className="flex items-center justify-between bg-slate-950 border border-slate-800 px-2 py-1 rounded-sm cursor-pointer"
                  >
                    <span className="text-[10px] uppercase text-slate-400">Fog Depth</span>
                    <span className="font-mono-num text-[10px] font-bold text-cyan-300 uppercase">
                      {fogIntensity === 'deep' ? 'Deep (FPS+)' : 'Standard'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Theater Rules */}
              <div className="space-y-2 text-xs">
                <button
                  type="button"
                  disabled={gameMode === 'sandbox'}
                  onClick={() => setFogOfWarEnabled(!fogOfWarEnabled)}
                  className={`w-full px-3 py-2 rounded-sm border flex items-center justify-between cursor-pointer disabled:opacity-65 ${
                    currentCfg.fogOfWarEnabled
                      ? 'bg-sky-500/12 border-sky-500/60 text-slate-100'
                      : 'bg-[#0a1019] border-slate-700 text-slate-400'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Eye className="w-3.5 h-3.5 text-sky-400" /> Tactical Fog of War
                  </span>
                  <span className="font-mono-num text-[11px] font-bold">
                    {currentCfg.fogOfWarEnabled ? 'ENABLED' : 'REVEALED'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setHistoricalWarsEnabled(!historicalWarsEnabled)}
                  className={`w-full px-3 py-2 rounded-sm border flex items-center justify-between cursor-pointer ${
                    historicalWarsEnabled
                      ? 'bg-rose-500/15 border-rose-500/65 text-rose-100'
                      : 'bg-[#0a1019] border-slate-700 text-slate-400'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Flame className="w-3.5 h-3.5 text-rose-400" /> Historical Flashpoint Wars
                  </span>
                  <span className="font-mono-num text-[11px] font-bold">
                    {historicalWarsEnabled ? 'ACTIVE AT START' : 'PEACE START'}
                  </span>
                </button>

                {customModConfig && (
                  <div className="p-2.5 bg-amber-950/50 border border-amber-500/70 rounded-sm flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-bold uppercase text-amber-300 truncate">
                        Mod: {customModConfig.name}
                      </div>
                      <div className="text-[10px] text-slate-300">
                        Year {customModConfig.customYear} &bull; {customModConfig.countryOverrides.length} Nation Mods
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomModConfig(null)}
                      className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm text-[10px] font-bold uppercase text-slate-200 cursor-pointer shrink-0"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                data-start="true"
                onClick={() => onStartSingleplayer(currentCfg)}
                className={`w-full py-2.5 sm:py-3.5 font-display text-base sm:text-xl font-bold tracking-[0.12em] uppercase transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                  gameMode === 'sandbox'
                    ? 'bg-emerald-600 hover:bg-emerald-500 border border-emerald-300 text-white'
                    : 'hoi-btn-brass'
                }`}
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                {gameMode === 'sandbox'
                  ? 'Launch Sandbox Theater'
                  : gameMode === 'territory'
                    ? 'Enter Blank World'
                    : 'Launch Grand Campaign'}
              </button>

              <button
                type="button"
                onClick={() => onOpenMultiplayer(currentCfg)}
                className="w-full py-2 sm:py-2.5 hoi-btn-nato font-display text-xs sm:text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4" /> Multiplayer Lobby
              </button>
            </div>
          </div>
        </div>

        {/* Footer Controls Strip */}
        <div className="hidden sm:flex px-6 py-2.5 bg-[#070b12] border-t border-slate-800 text-[11px] text-slate-400 flex-wrap items-center justify-between gap-2 shrink-0">
          <span>WASD / Right-Drag Pan &bull; Scroll Zoom &bull; Left-Drag Select &bull; Click Fleets / SSBNs / Labs</span>
          <span className="font-mono-num text-slate-500">Space: Pause &bull; G: Army Group &bull; I: Map Modes</span>
        </div>
      </div>

      {/* Field Manual Overlay */}
      {showManual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="w-full max-w-xl bg-[#0a1019] border border-slate-600 rounded-sm shadow-2xl overflow-hidden">
            <div className="px-4 py-3 bg-[#101a28] border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold uppercase tracking-wider text-slate-100">
                Commander Field Manual
              </h3>
              <button
                type="button"
                onClick={() => setShowManual(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 text-xs text-slate-300 leading-relaxed">
              <div>
                <span className="text-amber-300 font-bold uppercase">Nuclear Triad &amp; DEFCON:</span> Command authentic nation silos, ocean-roaming SSBN nuclear submarines, and strategic bombers as tension shifts DEFCON 5&ndash;1.
              </div>
              <div>
                <span className="text-sky-300 font-bold uppercase">Navy &amp; Dockyards:</span> Lay keels for Frigates, Destroyers, Cruisers, Carriers &amp; Attack Subs in coastal Dockyards, then assign fleets to Patrol, ASW Hunt (detects SSBNs), Convoy Raid, or Shore Bombardment.
              </div>
              <div>
                <span className="text-emerald-300 font-bold uppercase">Railways, Cities &amp; Space:</span> Connect cities with strategic Railways for faster troop movement &amp; supply, and launch Reconnaissance, GPS, ASAT &amp; Lunar missions from Spaceports.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Scenario & Mod Studio */}
      {showModStudio && (
        <SandboxModModal
          mode="studio"
          rawCountries={rawCountries}
          activeModConfig={customModConfig}
          onApplyModConfig={(mod, launchNow) => {
            setCustomModConfig(mod);
            if (mod) {
              setScenarioId(mod.baseScenarioId);
              if (mod.sandboxEnabled) setGameMode('sandbox');
              if (mod.preferredUiTheme) onChangeUiTheme(mod.preferredUiTheme);
            }
            setShowModStudio(false);
            if (launchNow) {
              onStartSingleplayer({
                scenarioId: mod ? mod.baseScenarioId : scenarioId,
                gameMode: mod?.sandboxEnabled ? 'sandbox' : gameMode,
                difficulty,
                aiAggression,
                aiEconomyScale,
                worldView,
                fogOfWarEnabled: (mod?.sandboxEnabled || gameMode === 'sandbox') ? false : fogOfWarEnabled,
                fogIntensity,
                historicalWarsEnabled,
                customModConfig: mod,
              });
            }
          }}
          onClose={() => setShowModStudio(false)}
        />
      )}
    </div>
  );
};
