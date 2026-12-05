import React, { useMemo } from 'react';
import {
  Cpu,
  Flag,
  Gauge,
  HardDrive,
  Monitor,
  MousePointer2,
  Music,
  Palette,
  SkipBack,
  SkipForward,
  Sliders,
  Smartphone,
  Sparkles,
  Type,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { MUSIC_PLAYLIST } from '../audio/SoundAndMusicEngine';
import {
  detectHardwareCapabilities,
  estimateVramUsageMb,
  OPTIMIZATION_PRESETS,
  resolveRenderBudgets,
} from '../perf/hardwareProfile';
import { PerfMetricsSnapshot } from '../render/WorldScene';
import type {
  PerfPresetId,
  PerformanceSettings,
  RtsModelLod,
  ShaderQuality,
  SimScalingMode,
  UiThemeId,
  VramTier,
} from '../sim/types';

interface PerformanceSettingsModalProps {
  settings: PerformanceSettings;
  metrics: PerfMetricsSnapshot | null;
  uiTheme: UiThemeId;
  onChangeUiTheme: (theme: UiThemeId) => void;
  audioMuted: boolean;
  audioVolume: number;
  musicMuted: boolean;
  musicVolume: number;
  currentTrackIndex?: number;
  onSelectTrack?: (idx: number) => void;
  onNextTrack?: () => void;
  onPrevTrack?: () => void;
  onChangeSettings: (next: PerformanceSettings) => void;
  onToggleAudioMute: () => void;
  onChangeAudioVolume: (v: number) => void;
  onToggleMusicMute: () => void;
  onChangeMusicVolume: (v: number) => void;
  onClose: () => void;
}

const UI_THEMES: Array<{ id: UiThemeId; label: string; desc: string }> = [
  { id: 'hoi4', label: 'HOI4 Classic', desc: 'Iron Brass & Steel' },
  { id: 'tfr', label: 'The Fire Rises', desc: 'Cyber Crimson & Neon' },
  { id: 'md', label: 'Millennium Dawn', desc: 'Modern Slate Blue' },
  { id: 'tno', label: 'The New Order', desc: 'CRT Teal Terminal' },
];

const PRESET_CARDS: Array<{ id: PerfPresetId; title: string; desc: string }> = [
  { id: 'potato', title: 'Potato / A06', desc: '60% · 30 FPS · Min VRAM' },
  { id: 'super_fps', title: 'Super FPS 60+', desc: '72% · Low VRAM · Fast LOD' },
  { id: 'balanced', title: 'Balanced', desc: '90% · 60 FPS · Standard' },
  { id: 'ultra', title: 'Ultra Quality', desc: '100% · Full PBR & Bloom' },
  { id: 'super_max', title: 'Super Max', desc: '4K Borders · High VRAM' },
];

export const PerformanceSettingsModal: React.FC<PerformanceSettingsModalProps> = ({
  settings,
  metrics,
  uiTheme,
  onChangeUiTheme,
  audioMuted,
  audioVolume,
  musicMuted,
  musicVolume,
  currentTrackIndex = 0,
  onSelectTrack,
  onNextTrack,
  onPrevTrack,
  onChangeSettings,
  onToggleAudioMute,
  onChangeAudioVolume,
  onToggleMusicMute,
  onChangeMusicVolume,
  onClose,
}) => {
  const hwProfile = useMemo(() => detectHardwareCapabilities(), []);
  const vramEstimate = useMemo(
    () => estimateVramUsageMb(settings, hwProfile.maxTextureSize, hwProfile.isSoftwareGl),
    [settings, hwProfile.maxTextureSize, hwProfile.isSoftwareGl]
  );
  const budgets = useMemo(
    () => resolveRenderBudgets(settings, hwProfile.maxTextureSize, hwProfile.isSoftwareGl, 1),
    [settings, hwProfile.maxTextureSize, hwProfile.isSoftwareGl]
  );

  const applyPreset = (preset: PerfPresetId) => {
    onChangeSettings({
      ...OPTIMIZATION_PRESETS[preset],
      androidMode: settings.androidMode ?? hwProfile.recommendAndroidMode,
      showMapFlags: settings.showMapFlags ?? false,
      showCurvedLabels: settings.showCurvedLabels ?? OPTIMIZATION_PRESETS[preset].showCurvedLabels,
      edgeScrollEnabled: settings.edgeScrollEnabled ?? true,
    });
  };

  const applyAutoOptimize = () => {
    const rec = OPTIMIZATION_PRESETS[hwProfile.recommendedPreset];
    onChangeSettings({
      ...rec,
      androidMode: hwProfile.recommendAndroidMode || Boolean(settings.androidMode),
      showMapFlags: settings.showMapFlags ?? false,
      edgeScrollEnabled: settings.edgeScrollEnabled ?? true,
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-1.5 sm:p-4 bg-black/75">
      <div className="w-full max-w-2xl 2xl:max-w-3xl hoi-panel-brass rounded-none overflow-hidden max-h-[94dvh] sm:max-h-[92vh] flex flex-col">
        <div className="px-3 sm:px-4 py-2 sm:py-3 hoi-header flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Zap className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold uppercase tracking-wider text-slate-100 truncate">
              Super Optimizer, VRAM &amp; Handheld Mode
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Close Performance Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4 space-y-3 sm:space-y-4 text-xs overflow-y-auto flex-1 min-h-0">
          {/* Detected Hardware Profile + Auto-Optimize */}
          <div
            data-testid="hardware-profile-card"
            className="bg-[#09121e] border border-cyan-500/40 p-2.5 sm:p-3 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="font-semibold text-cyan-100 uppercase tracking-wide text-[11px]">
                  Detected Hardware:
                </span>
                <span className="px-1.5 py-0.5 rounded-sm bg-cyan-500/15 border border-cyan-400/50 font-mono-num text-[10px] font-bold uppercase text-cyan-200">
                  {hwProfile.tier === 'potato' ? 'A06 / POTATO TIER' : `${hwProfile.tier.toUpperCase()} TIER`}
                </span>
                <span className="font-mono-num text-[10px] text-slate-400">
                  {hwProfile.hasWebGL2 ? 'WebGL2' : 'WebGL1'} · MaxTex {hwProfile.maxTextureSize}px
                </span>
              </div>
              <div className="text-[11px] font-mono-num text-slate-200 truncate" title={hwProfile.gpuLabel}>
                GPU: {hwProfile.gpuLabel}
              </div>
              <div className="text-[10px] text-slate-400 leading-snug">{hwProfile.summaryReason}</div>
            </div>
            <button
              type="button"
              data-testid="auto-optimize-btn"
              onClick={applyAutoOptimize}
              className="px-3 py-2 min-h-[40px] rounded-sm bg-cyan-600 hover:bg-cyan-500 border border-cyan-300 text-slate-950 font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Auto-Optimize ({hwProfile.recommendedPreset.replace('_', ' ')})
            </button>
          </div>

          {/* Live Renderer Telemetry + Estimated VRAM Footprint */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#070d16] border border-slate-800 p-2.5 rounded-sm font-mono-num tabular-nums">
            <div>
              <div className="text-[10px] uppercase text-slate-400">Est. VRAM</div>
              <div
                data-testid="vram-estimate-total"
                className={`text-sm sm:text-base font-bold ${
                  vramEstimate.totalEstimatedMb <= 20
                    ? 'text-emerald-400'
                    : vramEstimate.totalEstimatedMb <= 65
                      ? 'text-amber-300'
                      : 'text-rose-300'
                }`}
              >
                {vramEstimate.totalEstimatedMb} MB
              </div>
              <div className="text-[9px] text-slate-500">
                GS {vramEstimate.gsTerrainMb + vramEstimate.gsOverlayMb}MB · RTS {vramEstimate.rtsTerrainMb}MB
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Live Frame Rate</div>
              <div className="text-sm sm:text-base font-bold text-emerald-400">
                {metrics ? `${metrics.fps} FPS` : '-- FPS'}
              </div>
              <div className="text-[9px] text-slate-500">Cap {settings.maxFps === 0 ? 'MAX' : `${settings.maxFps} FPS`}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Frame Time</div>
              <div className="text-sm sm:text-base font-bold text-sky-300">
                {metrics ? `${metrics.frameMs} ms` : '-- ms'}
              </div>
              <div className="text-[9px] text-slate-500">{budgets.shaderQuality === 'fast_lambert' ? 'Fast Lambert' : 'PBR'}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">3D Active Units</div>
              <div className="text-sm sm:text-base font-bold text-amber-300">
                {metrics ? `${metrics.visible3dUnits} / ${metrics.totalUnits}` : `Cap ${budgets.gsMaxDetailed3dUnits}`}
              </div>
              <div className="text-[9px] text-slate-500">AI: {budgets.simScaling.toUpperCase()}</div>
            </div>
          </div>

          {/* Presets */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-sky-400" /> Hardware Optimization Profile
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {PRESET_CARDS.map((p) => {
                const active = settings.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`perf-preset-${p.id}`}
                    onClick={() => applyPreset(p.id)}
                    className={`p-2 min-h-[44px] rounded-sm border text-left transition-colors cursor-pointer ${
                      active
                        ? p.id === 'potato'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                          : p.id === 'super_max'
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                            : 'bg-amber-500/20 border-amber-400 text-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="font-display text-sm font-bold uppercase tracking-wide leading-tight">
                      {p.title}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{p.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Android / Tablet Touch Mode */}
          <div className="bg-[#0d1521] border border-emerald-500/40 p-2.5 sm:p-3 rounded-sm flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-semibold text-emerald-200 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" /> Android / Handheld Touch Mode
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                Enables 2-finger pinch-zoom &amp; pan, 44px touch buttons, floating command pad, and compact mobile HUD.
              </div>
            </div>
            <button
              type="button"
              data-testid="toggle-android-mode"
              onClick={() =>
                onChangeSettings({
                  ...settings,
                  androidMode: !(settings.androidMode ?? false),
                })
              }
              className={`px-3.5 py-2 min-h-[42px] rounded-sm border font-mono-num text-xs font-bold uppercase shrink-0 cursor-pointer ${
                settings.androidMode
                  ? 'bg-emerald-600 border-emerald-300 text-white'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              {settings.androidMode ? 'ENABLED' : 'DISABLED'}
            </button>
          </div>

          {/* Super Mod Engine Controls (VRAM, Shaders, RTS LOD, GS AI Scaling) */}
          <div className="bg-[#0d1521] border border-slate-800 p-3 rounded-sm space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-amber-400" /> Minimal VRAM &amp; Engine Scaling Controls
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* VRAM Saver Tier */}
              <div className="bg-[#080e18] border border-slate-800 p-2 rounded-sm">
                <div className="text-[10px] uppercase text-slate-400 font-semibold mb-1.5">
                  VRAM Texture Budget
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(['minimal', 'low', 'standard', 'high'] as VramTier[]).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      data-testid={`vram-tier-${tier}`}
                      onClick={() => onChangeSettings({ ...settings, vramTier: tier })}
                      className={`py-1.5 px-1 rounded-sm border font-mono-num text-[10px] font-bold uppercase cursor-pointer ${
                        budgets.vramTier === tier
                          ? 'bg-emerald-600/30 border-emerald-400 text-emerald-100'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tier === 'minimal' ? 'Min' : tier === 'standard' ? 'Std' : tier}
                    </button>
                  ))}
                </div>
              </div>

              {/* Shader Pipeline */}
              <div className="bg-[#080e18] border border-slate-800 p-2 rounded-sm">
                <div className="text-[10px] uppercase text-slate-400 font-semibold mb-1.5">
                  GPU Shader Mode
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'fast_lambert', label: 'Fast Lambert (Low GPU)' },
                      { id: 'pbr', label: 'Standard PBR' },
                    ] as Array<{ id: ShaderQuality; label: string }>
                  ).map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      data-testid={`shader-mode-${sh.id}`}
                      onClick={() => onChangeSettings({ ...settings, shaderQuality: sh.id })}
                      className={`py-1.5 px-1.5 rounded-sm border font-mono-num text-[10px] font-bold uppercase cursor-pointer ${
                        budgets.shaderQuality === sh.id
                          ? 'bg-sky-600/30 border-sky-400 text-sky-100'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* RTS Model LOD */}
              <div className="bg-[#080e18] border border-slate-800 p-2 rounded-sm">
                <div className="text-[10px] uppercase text-slate-400 font-semibold mb-1.5">
                  RTS Model LOD &amp; Foliage
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'ultra_low', label: 'Ultra-Low' },
                      { id: 'low', label: 'Low' },
                      { id: 'standard', label: 'Standard' },
                    ] as Array<{ id: RtsModelLod; label: string }>
                  ).map((lod) => (
                    <button
                      key={lod.id}
                      type="button"
                      data-testid={`rts-lod-${lod.id}`}
                      onClick={() => onChangeSettings({ ...settings, rtsModelLod: lod.id })}
                      className={`py-1.5 px-1 rounded-sm border font-mono-num text-[10px] font-bold uppercase cursor-pointer ${
                        budgets.rtsModelLod === lod.id
                          ? 'bg-amber-600/30 border-amber-400 text-amber-100'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lod.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* GS AI Crowd Scaling */}
              <div className="bg-[#080e18] border border-slate-800 p-2 rounded-sm">
                <div className="text-[10px] uppercase text-slate-400 font-semibold mb-1.5">
                  GS AI Massive-Scale Slicing
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'turbo', label: 'Turbo AI' },
                      { id: 'auto', label: 'Auto Scale' },
                      { id: 'full', label: 'Full Tick' },
                    ] as Array<{ id: SimScalingMode; label: string }>
                  ).map((sim) => (
                    <button
                      key={sim.id}
                      type="button"
                      data-testid={`sim-scaling-${sim.id}`}
                      onClick={() => onChangeSettings({ ...settings, simScaling: sim.id })}
                      className={`py-1.5 px-1 rounded-sm border font-mono-num text-[10px] font-bold uppercase cursor-pointer ${
                        budgets.simScaling === sim.id
                          ? 'bg-violet-600/30 border-violet-400 text-violet-100'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sim.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-3 bg-[#0d1521] border border-slate-800 p-3 rounded-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
              <div className="min-w-0">
                <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-sky-400" /> Resolution Scale
                </div>
                <div className="text-[10px] text-slate-400">
                  50%–75% dramatically reduces fill-rate on Mali-G52 &amp; older Intel HD GPUs.
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={5}
                  value={Math.round(settings.resolutionScale * 100)}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      resolutionScale: Number(e.target.value) / 100,
                    })
                  }
                  className="w-36 sm:w-28 accent-amber-400 cursor-pointer"
                />
                <span className="font-mono-num text-amber-300 w-10 text-right">
                  {Math.round(settings.resolutionScale * 100)}%
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
              <div className="min-w-0">
                <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-emerald-400" /> 3D Unit LOD Zoom Cutoff
                </div>
                <div className="text-[10px] text-slate-400">
                  Switch zoomed-out divisions to lightweight NATO counters above camera height.
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="range"
                  min={14}
                  max={112}
                  step={4}
                  value={settings.unitLodHeight}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      unitLodHeight: Number(e.target.value),
                    })
                  }
                  className="w-36 sm:w-28 accent-emerald-400 cursor-pointer"
                />
                <span className="font-mono-num text-emerald-300 w-10 text-right">{settings.unitLodHeight}m</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
              <div className="min-w-0">
                <div className="font-semibold text-slate-200">HUD Overlay Sync Interval</div>
                <div className="text-[10px] text-slate-400">Higher interval reduces DOM label churn during large wars.</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="range"
                  min={35}
                  max={280}
                  step={15}
                  value={settings.overlayThrottleMs}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      overlayThrottleMs: Number(e.target.value),
                    })
                  }
                  className="w-36 sm:w-28 accent-sky-400 cursor-pointer"
                />
                <span className="font-mono-num text-sky-300 w-12 text-right">{settings.overlayThrottleMs}ms</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onChangeSettings({ ...settings, shadowsEnabled: !budgets.rtsShadowsEnabled })}
                className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer ${
                  budgets.rtsShadowsEnabled
                    ? 'bg-amber-500/15 border-amber-400/70 text-amber-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold">RTS Shadows</div>
                <div className="text-[10px] font-mono-num">{budgets.rtsShadowsEnabled ? 'ON' : 'OFF (FAST)'}</div>
              </button>

              <button
                type="button"
                onClick={() => onChangeSettings({ ...settings, bloomEnabled: !budgets.rtsBloomEnabled })}
                className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer ${
                  budgets.rtsBloomEnabled
                    ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold">Post-FX Bloom</div>
                <div className="text-[10px] font-mono-num">{budgets.rtsBloomEnabled ? 'ON' : 'OFF (FAST)'}</div>
              </button>

              <button
                type="button"
                onClick={() => onChangeSettings({ ...settings, showBorderGlow: !settings.showBorderGlow })}
                className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer ${
                  settings.showBorderGlow
                    ? 'bg-emerald-500/15 border-emerald-500/70 text-emerald-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold">Border Etching</div>
                <div className="text-[10px] font-mono-num">{settings.showBorderGlow ? 'ON' : 'OFF'}</div>
              </button>

              <button
                type="button"
                onClick={() => onChangeSettings({ ...settings, showWaterGrid: !settings.showWaterGrid })}
                className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer ${
                  settings.showWaterGrid
                    ? 'bg-sky-500/15 border-sky-500/70 text-sky-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold">Ocean Graticule</div>
                <div className="text-[10px] font-mono-num">{settings.showWaterGrid ? 'ON' : 'OFF'}</div>
              </button>

              <button
                type="button"
                data-testid="toggle-day-night"
                onClick={() => onChangeSettings({ ...settings, showDayNight: settings.showDayNight === false })}
                className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer ${
                  settings.showDayNight !== false
                    ? 'bg-indigo-500/15 border-indigo-400/70 text-indigo-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold">Day / Night Cycle</div>
                <div className="text-[10px] font-mono-num">{settings.showDayNight !== false ? 'ON' : 'OFF'}</div>
              </button>

              <button
                type="button"
                data-testid="toggle-clouds"
                onClick={() => onChangeSettings({ ...settings, showClouds: settings.showClouds === false })}
                className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer ${
                  settings.showClouds !== false
                    ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold">Ambient Clouds</div>
                <div className="text-[10px] font-mono-num">{settings.showClouds !== false ? 'ON' : 'OFF'}</div>
              </button>

              <button
                type="button"
                data-testid="toggle-map-flags"
                onClick={() => onChangeSettings({ ...settings, showMapFlags: !(settings.showMapFlags ?? false) })}
                className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer ${
                  settings.showMapFlags
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold flex items-center gap-1">
                  <Flag className="w-3 h-3" /> Country Map Flags
                </div>
                <div className="text-[10px] font-mono-num">{settings.showMapFlags ? 'ON' : 'OFF'}</div>
              </button>

              <button
                type="button"
                data-testid="toggle-curved-labels"
                onClick={() => onChangeSettings({ ...settings, showCurvedLabels: settings.showCurvedLabels === false })}
                className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer ${
                  settings.showCurvedLabels !== false
                    ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold flex items-center gap-1">
                  <Type className="w-3 h-3" /> Curved Map Text
                </div>
                <div className="text-[10px] font-mono-num">{settings.showCurvedLabels !== false ? 'ON' : 'OFF'}</div>
              </button>

              <button
                type="button"
                data-testid="toggle-edge-scroll"
                onClick={() => onChangeSettings({ ...settings, edgeScrollEnabled: settings.edgeScrollEnabled === false })}
                className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer ${
                  settings.edgeScrollEnabled !== false
                    ? 'bg-sky-500/15 border-sky-400/70 text-sky-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-semibold flex items-center gap-1">
                  <MousePointer2 className="w-3 h-3" /> Edge Cursor Scroll
                </div>
                <div className="text-[10px] font-mono-num">{settings.edgeScrollEnabled !== false ? 'ON' : 'OFF'}</div>
              </button>

              <div className="bg-slate-900 border border-slate-700 rounded-sm px-2.5 py-2 flex flex-col justify-between col-span-2 sm:col-span-3">
                <span className="font-semibold text-slate-300">FPS Cap</span>
                <div className="flex gap-1.5 mt-1">
                  {([0, 60, 30] as const).map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, maxFps: cap })}
                      className={`px-3 py-1 text-[10px] font-mono-num rounded-sm cursor-pointer ${
                        settings.maxFps === cap ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {cap === 0 ? 'MAX' : `${cap} FPS`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* HOI4 Mod UI Theme Switcher */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-amber-400" /> Command Interface Theme
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {UI_THEMES.map((t) => {
                const active = uiTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`ui-theme-${t.id}`}
                    onClick={() => onChangeUiTheme(t.id)}
                    className={`p-2 rounded-sm border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/20 border-amber-400 text-slate-100'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="font-display text-xs font-bold uppercase tracking-wide">{t.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{t.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Audio & Soundtrack Playlist Controls */}
          <div className="hoi-well p-3 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
              <button
                type="button"
                onClick={onToggleMusicMute}
                className="hoi-btn flex items-center gap-2 px-2.5 py-2 text-slate-200 cursor-pointer"
              >
                <Music className={`w-4 h-4 ${musicMuted ? 'text-rose-400' : 'text-amber-400'}`} />
                <span className="font-semibold">{musicMuted ? 'Soundtrack Muted' : 'Command Soundtrack'}</span>
              </button>
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Music Vol</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(musicVolume * 100)}
                  onChange={(e) => onChangeMusicVolume(Number(e.target.value) / 100)}
                  className="w-32 sm:w-28 accent-amber-400 cursor-pointer"
                />
                <span className="font-mono-num text-amber-300 w-9 text-right">{Math.round(musicVolume * 100)}%</span>
              </div>
            </div>

            {onSelectTrack && (
              <div className="bg-[#090f1a] border border-slate-800 rounded-sm p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold truncate">
                    Now Playing:{' '}
                    <span className="text-amber-300">
                      {MUSIC_PLAYLIST[currentTrackIndex]?.title ?? MUSIC_PLAYLIST[0].title}
                    </span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {onPrevTrack && (
                      <button
                        type="button"
                        onClick={onPrevTrack}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-sm text-slate-200 cursor-pointer"
                        title="Previous Track"
                      >
                        <SkipBack className="w-3 h-3" />
                      </button>
                    )}
                    {onNextTrack && (
                      <button
                        type="button"
                        onClick={onNextTrack}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-sm text-amber-300 cursor-pointer"
                        title="Next Track"
                      >
                        <SkipForward className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {MUSIC_PLAYLIST.map((trk, idx) => (
                    <button
                      key={trk.id}
                      type="button"
                      onClick={() => onSelectTrack(idx)}
                      className={`px-2 py-1.5 rounded-sm border text-left text-[10px] truncate cursor-pointer ${
                        idx === currentTrackIndex
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {idx + 1}. {trk.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
              <button
                type="button"
                onClick={onToggleAudioMute}
                className="hoi-btn flex items-center gap-2 px-2.5 py-2 text-slate-200 cursor-pointer"
              >
                {audioMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
                <span className="font-semibold">{audioMuted ? 'SFX & Voices Muted' : 'SFX & Radio Voices'}</span>
              </button>
              <div className="flex items-center gap-2">
                <span className="text-slate-400">SFX Vol</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(audioVolume * 100)}
                  onChange={(e) => onChangeAudioVolume(Number(e.target.value) / 100)}
                  className="w-32 sm:w-28 accent-sky-400 cursor-pointer"
                />
                <span className="font-mono-num text-slate-200 w-9 text-right">{Math.round(audioVolume * 100)}%</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="hoi-btn-brass px-5 py-2.5 min-h-[42px] font-display font-bold uppercase tracking-wider cursor-pointer"
            >
              Apply &amp; Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
