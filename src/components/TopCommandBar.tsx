import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  Compass,
  FastForward,
  Flag,
  Flame,
  Fuel,
  Globe2,
  LayoutGrid,
  Music,
  Pause,
  Play,
  Radiation,
  ShieldAlert,
  SkipForward,
  Sliders,
  Smartphone,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { MapMode, Vec3 } from '../sim/types';
import { FlagSvg } from './FlagSvg';
import { PWAInstallButton } from './PWAInstallButton';

export const THEATER_JUMPS: Array<{ id: string; label: string; target: Vec3; height: number }> = [
  { id: 'global', label: 'Global', target: { x: 4, y: 0, z: -10 }, height: 82 },
  { id: 'na', label: 'N. America', target: { x: -64, y: 0, z: -18 }, height: 38 },
  { id: 'eu', label: 'Europe', target: { x: 10, y: 0, z: -24 }, height: 28 },
  { id: 'me', label: 'Middle East', target: { x: 28, y: 0, z: -14 }, height: 30 },
  { id: 'ea', label: 'E. Asia', target: { x: 74, y: 0, z: -17 }, height: 38 },
];

export const LEONIDA_THEATER_JUMPS: Array<{ id: string; label: string; target: Vec3; height: number }> = [
  { id: 'statewide', label: 'Leonida Statewide', target: { x: 0, y: 0, z: 0 }, height: 64 },
  { id: 'vice', label: 'Vice-Dale Metro', target: { x: 11, y: 0, z: 3 }, height: 24 },
  { id: 'lake', label: 'Lake Leonida', target: { x: 6, y: 0, z: -17 }, height: 24 },
  { id: 'gellhorn', label: 'Port Gellhorn', target: { x: -14, y: 0, z: -9 }, height: 24 },
  { id: 'keys', label: 'Gator Keys', target: { x: -6, y: 0, z: 30 }, height: 26 },
];

const MAP_MODES: Array<{ mode: MapMode; short: string }> = [
  { mode: MapMode.Normal, short: 'Polit' },
  { mode: MapMode.Alliances, short: 'Ally' },
  { mode: MapMode.Wars, short: 'War' },
  { mode: MapMode.Ideology, short: 'Ideol' },
  { mode: MapMode.Resources, short: 'Res' },
  { mode: MapMode.Supply, short: 'Sup' },
];

const DEFCON_STYLES: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'bg-rose-950 border-rose-500 text-rose-200',
  2: 'bg-orange-950 border-orange-500 text-orange-200',
  3: 'bg-amber-950 border-amber-500 text-amber-200',
  4: 'bg-emerald-950 border-emerald-600 text-emerald-200',
  5: 'bg-sky-950 border-sky-600 text-sky-200',
};

interface TopCommandBarProps {
  engine: GrandStrategyEngine;
  audioMuted: boolean;
  musicMuted: boolean;
  androidMode?: boolean;
  tutorialOpen?: boolean;
  isRtsMode?: boolean;
  multiplayerRoomCode?: string | null;
  onTogglePause: () => void;
  onSetSpeed: (s: 1 | 2 | 5) => void;
  onSetMapMode: (m: MapMode) => void;
  onJumpTheater: (target: Vec3, height: number) => void;
  onToggleRtsMode?: () => void;
  onToggleAudioMute: () => void;
  onToggleMusicMute: () => void;
  onNextTrack?: () => void;
  showMapFlags?: boolean;
  activePresetId?: string;
  onToggleMapFlags?: () => void;
  onToggleAndroidMode?: () => void;
  onToggleTutorial?: () => void;
  onOpenPerformance: () => void;
  onOpenFocus: () => void;
  onOpenTrade?: () => void;
  onOpenDiplomacy?: () => void;
  onOpenInfluence?: () => void;
  onOpenNuclear?: () => void;
  onOpenSandboxMod: () => void;
  onOpenSystemMenu: () => void;
}

export const TopCommandBar: React.FC<TopCommandBarProps> = ({
  engine,
  audioMuted,
  musicMuted,
  androidMode = false,
  tutorialOpen = false,
  isRtsMode = false,
  multiplayerRoomCode,
  onTogglePause,
  onSetSpeed,
  onSetMapMode,
  onJumpTheater,
  onToggleRtsMode,
  onToggleAudioMute,
  onToggleMusicMute,
  onNextTrack,
  showMapFlags = false,
  activePresetId,
  onToggleMapFlags,
  onToggleAndroidMode,
  onToggleTutorial,
  onOpenPerformance,
  onOpenFocus,
  onOpenTrade,
  onOpenDiplomacy,
  onOpenInfluence,
  onOpenNuclear,
  onOpenSandboxMod,
  onOpenSystemMenu,
}) => {
  const [toolsDrawerOpen, setToolsDrawerOpen] = React.useState(false);
  const theaterJumps = engine.grid.mapPreset === 'leonida' ? LEONIDA_THEATER_JUMPS : THEATER_JUMPS;
  const player = engine.getPlayerCountry();
  if (!player) return null;

  const pol = engine.politics.getState(player.id);
  const pp = Math.floor(engine.focus.politicalPower.get(player.id) ?? 0);
  const activeFocus = engine.focus.getActiveFocus(player.id);
  const divCount = engine.getPlayerTroops().length;
  const fleetShips = engine.fleets
    .filter((f) => f.ownerCountryId === player.id)
    .reduce((s, f) => s + f.ships, 0);
  const paused = engine.isPaused();
  const atWarCount = engine.diplomacy.getWarEnemies(player.id).length;
  const tension = engine.diplomacy.worldTension;

  const lines = engine.production.linesByCountry.get(player.id) ?? [];
  const tradeLaw = engine.laws.getTradeSpec(player.id);
  const resSnap = engine.resources.getSnapshot(player.id, engine.buildings, lines, tradeLaw.exportRatio);
  const fuelPct = Math.round(resSnap.fuelLevel);
  const hasResourceDeficit = Object.values(resSnap.balance).some((v) => v < 0);

  return (
    <>
    <header
      className={`fixed top-0 left-0 right-0 z-20 h-11 sm:h-12 hoi-header px-1.5 sm:px-2.5 flex items-center justify-between gap-1 sm:gap-2 select-none overflow-hidden`}
    >
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 flex-1 min-w-0 overflow-x-auto scroll-x-touch no-scrollbar lg:overflow-visible">
      {/* Left: Flag + Nation + Tabular Telemetry + DEFCON */}
      <div className={`flex items-center gap-1.5 shrink-0 lg:shrink lg:min-w-0 lg:flex-1 ${androidMode ? 'lg:overflow-x-auto scroll-x-touch' : 'lg:overflow-hidden'}`}>
        <div className="flex items-center gap-1.5 pr-1.5 sm:pr-2 border-r border-[#c8a557]/35 shrink-0">
          <FlagSvg country={player} className="w-5 h-[14px] sm:w-6 sm:h-[16px]" />
          <div className="leading-tight">
            <div className="flex items-center gap-1">
              <span className="font-display text-[12px] sm:text-[13px] font-bold tracking-wide uppercase text-slate-100 truncate max-w-[82px] sm:max-w-[110px] xl:max-w-[140px] 2xl:max-w-[190px]">
                {player.name}
              </span>
              {engine.gameMode === 'sandbox' && (
                <span className="px-1 py-[0.5px] bg-emerald-500/20 border border-emerald-400/70 rounded-sm text-[8.5px] font-mono-num font-bold uppercase text-emerald-300 shrink-0">
                  SBX
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 text-[9.5px] sm:text-[10px] leading-none">
              <span className="font-mono-num text-amber-300/90 tabular-nums">
                {engine.customYearOverride ?? engine.scenario.year}
              </span>
              {engine.aiTechnocracyCountries.has(player.id) && (
                <span className="font-mono-num text-cyan-300 font-semibold whitespace-nowrap">
                  · AI-01
                </span>
              )}
              {engine.lunarExileMode && (
                <span className="font-mono-num text-amber-300 font-semibold whitespace-nowrap">
                  · LUNAR
                </span>
              )}
              {atWarCount > 0 && (
                <span className="font-semibold text-rose-400 flex items-center gap-0.5 whitespace-nowrap">
                  <ShieldAlert className="w-3 h-3" /> WAR ({atWarCount})
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 text-[10.5px] sm:text-[11px] font-mono-num tabular-nums min-w-0">
          <div className="whitespace-nowrap">
            <span className="text-slate-400 mr-0.5 sm:mr-1">$</span>
            <span className="text-emerald-400 font-semibold">{(player.treasury / 1e9).toFixed(2)}B</span>
          </div>
          <div className="whitespace-nowrap">
            <span className="text-slate-400 mr-1">PP</span>
            <span className="text-sky-300 font-semibold">{pp}</span>
          </div>
          <div className="hidden md:block whitespace-nowrap">
            <span className="text-slate-400 mr-1">STAB</span>
            <span className={pol.stability < 35 ? 'text-rose-400 font-semibold' : 'text-amber-300 font-semibold'}>
              {Math.round(pol.stability)}%
            </span>
          </div>
          <div className="hidden xl:flex items-center gap-1 whitespace-nowrap" title="Fuel Stockpile">
            <Fuel className={`w-3 h-3 ${fuelPct < 20 ? 'text-rose-400' : 'text-amber-400'}`} />
            <span className={fuelPct < 20 ? 'text-rose-400 font-semibold' : 'text-slate-200 font-semibold'}>
              {fuelPct}%
            </span>
          </div>
          <div className="hidden sm:block whitespace-nowrap">
            <span className="text-slate-400 mr-1">FORCES</span>
            <span className="text-slate-100 font-semibold">{divCount}D·{fleetShips}S</span>
          </div>
          <div
            title={`World Tension: ${tension.toFixed(0)}%`}
            className="hidden lg:flex items-center gap-1 px-1.5 py-0.5 bg-[#101725] border border-slate-700 rounded-sm whitespace-nowrap"
          >
            <Flame className={`w-3 h-3 ${tension >= 65 ? 'text-rose-400' : tension >= 35 ? 'text-amber-400' : 'text-sky-400'}`} />
            <span className={tension >= 65 ? 'text-rose-300 font-bold' : 'text-amber-200 font-bold'}>
              {Math.round(tension)}%
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenNuclear}
            title={`Global DEFCON ${engine.defconLevel} — Click to open Nuclear Triad Command`}
            className={`flex items-center gap-1 px-1.5 py-0.5 border rounded-sm font-mono-num text-[10px] font-bold whitespace-nowrap cursor-pointer ${DEFCON_STYLES[engine.defconLevel]}`}
          >
            <Radiation className="w-3 h-3" />
            DEFCON {engine.defconLevel}
          </button>

          {hasResourceDeficit && (
            <button
              type="button"
              onClick={onOpenTrade ?? onOpenFocus}
              title="Strategic Resource Deficit — Click to Import Resources"
              className="hidden lg:flex items-center gap-1 px-1.5 py-0.5 bg-rose-950 border border-rose-500/70 rounded-sm text-[10px] font-bold text-rose-200 whitespace-nowrap cursor-pointer"
            >
              <AlertTriangle className="w-3 h-3 text-rose-400" />
              RES
            </button>
          )}
        </div>

        {/* Active Focus */}
        <button
          type="button"
          onClick={onOpenFocus}
          className="hidden 2xl:flex items-center gap-1.5 ml-1 px-2 py-1 bg-[#101725] border border-slate-700 hover:border-amber-400/70 rounded-sm text-[11px] whitespace-nowrap cursor-pointer"
        >
          <span className="text-[10px] uppercase tracking-wider text-amber-400 font-semibold">Focus</span>
          <span className="text-slate-200 truncate max-w-[115px] 2xl:max-w-[175px]">
            {activeFocus ? activeFocus.title : 'Select Focus'}
          </span>
          {activeFocus && (
            <span className="font-mono-num text-[10px] text-amber-300 tabular-nums">
              {Math.round((activeFocus.currentProgressDays / activeFocus.durationDays) * 100)}%
            </span>
          )}
        </button>
      </div>

      {/* Right: Theater + Map Modes + Clock + Sandbox/Tools */}
      <div className="flex items-center gap-1.5 shrink-0">
        {multiplayerRoomCode && (
          <div
            title="Multiplayer Room Active"
            className="hidden sm:flex items-center gap-1 px-1.5 py-1 bg-sky-950 border border-sky-500/70 rounded-sm font-mono-num text-[10px] text-sky-200"
          >
            <Users className="w-3 h-3 text-sky-400" />
            {multiplayerRoomCode}
          </div>
        )}

        <div className="hidden xl:flex items-center bg-[#101725] border border-slate-700 rounded-sm px-1.5 py-0.5 gap-1">
          <Compass className="w-3 h-3 text-amber-400" />
          <select
            aria-label="Jump to theater"
            defaultValue=""
            onChange={(e) => {
              const found = theaterJumps.find((j) => j.id === e.target.value);
              if (found) onJumpTheater(found.target, found.height);
              e.target.value = '';
            }}
            className="bg-transparent text-[11px] text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="" disabled className="bg-slate-900">
              Theater
            </option>
            {theaterJumps.map((t) => (
              <option key={t.id} value={t.id} className="bg-slate-900 text-slate-100">
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="hidden md:flex items-center bg-[#101725] border border-slate-700 rounded-sm overflow-hidden text-[10px]">
          {MAP_MODES.map(({ mode, short }) => (
            <button
              key={mode}
              type="button"
              data-mapmode={mode}
              title={`Map Mode: ${mode}`}
              onClick={() => onSetMapMode(mode)}
              className={`px-1.5 py-1 uppercase font-semibold tracking-wider whitespace-nowrap cursor-pointer ${
                engine.mapMode === mode
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {short}
            </button>
          ))}
        </div>

        {/* Date + Speed */}
        <div className="flex items-center bg-[#101725] border border-slate-700 rounded-sm px-1.5 py-0.5 gap-1 tabular-nums">
          <span className="font-mono-num text-[11px] font-semibold text-slate-100 mr-0.5 whitespace-nowrap">
            {engine.getFormattedDate()}
          </span>
          <button
            type="button"
            onClick={onTogglePause}
            title="Pause / Resume (Space)"
            className={`p-1 rounded-sm cursor-pointer ${
              paused ? 'bg-rose-500 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          </button>
          {([1, 2, 5] as const).map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => onSetSpeed(sp)}
              className={`px-1 py-0.5 text-[10px] font-mono-num font-bold rounded-sm cursor-pointer ${
                !paused && engine.timeSpeed === sp
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {sp}x
            </button>
          ))}
          <FastForward className="w-3 h-3 text-slate-500 hidden sm:block" />
        </div>

        {onToggleRtsMode && (
          <button
            type="button"
            data-testid="gs-rts-toggle-btn"
            onClick={onToggleRtsMode}
            title={isRtsMode ? 'Currently in RTS Tactical View — Click to zoom out to GS Mode' : 'Currently in Grand Strategy View — Click to zoom into RTS Mode'}
            className={`hidden lg:flex px-2 py-1 border rounded-sm font-mono-num text-[10px] font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer ${
              isRtsMode
                ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                : 'bg-sky-950/85 border-sky-500/70 text-sky-200'
            }`}
          >
            {isRtsMode ? 'RTS MODE' : 'GS MODE'}
          </button>
        )}

        {onToggleTutorial && (
          <button
            type="button"
            data-testid="toggle-tutorial-btn"
            onClick={onToggleTutorial}
            title="Toggle Interactive Tutorial"
            className={`hidden lg:flex hoi-btn px-2 py-1 text-[10px] font-display font-bold uppercase tracking-wider items-center gap-1 whitespace-nowrap cursor-pointer ${
              tutorialOpen ? 'border-emerald-400 text-emerald-200' : 'text-sky-200 border-slate-600'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            <span>Guide</span>
          </button>
        )}

        {onOpenDiplomacy && (
          <button
            type="button"
            data-testid="topbar-diplo-btn"
            onClick={onOpenDiplomacy}
            title="Global Diplomatic Matrix & Trade Treaties"
            className="hidden lg:flex hoi-btn px-2 py-1 border-sky-500/50 text-[10px] font-display font-bold uppercase tracking-wider text-sky-200 items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Globe2 className="w-3 h-3 text-sky-400" />
            <span>Diplo</span>
          </button>
        )}

        {onOpenInfluence && (
          <button
            type="button"
            data-testid="topbar-influence-btn"
            onClick={onOpenInfluence}
            title="Millennium Dawn Foreign Influence & Give Arms"
            className="hidden lg:flex hoi-btn px-2 py-1 border-amber-500/50 text-[10px] font-display font-bold uppercase tracking-wider text-amber-200 items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <TrendingUp className="w-3 h-3 text-amber-400" />
            <span>Influence</span>
          </button>
        )}

        <button
          type="button"
          data-testid="open-sandbox-mod-btn"
          onClick={onOpenSandboxMod}
          title="Sandbox God Mode & Scenario Studio"
          className="hidden lg:flex hoi-btn px-2 py-1 border-[#c8a557]/60 text-[10px] font-display font-bold uppercase tracking-wider text-amber-200 items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <Wrench className="w-3 h-3 text-amber-400" />
          <span>Sandbox</span>
        </button>

        {onToggleMapFlags && (
          <button
            type="button"
            data-testid="topbar-map-flags-btn"
            onClick={onToggleMapFlags}
            title={showMapFlags ? 'Hide Country Flags on Map' : 'Project Country Flags onto Map'}
            className={`hidden lg:flex hoi-btn px-1.5 py-1 text-[10px] font-display font-bold uppercase tracking-wider items-center gap-1 whitespace-nowrap cursor-pointer ${
              showMapFlags ? 'border-amber-400 text-amber-200 bg-amber-500/15' : 'text-slate-300 border-slate-600'
            }`}
          >
            <Flag className="w-3 h-3 text-amber-300" />
            <span>Flags</span>
          </button>
        )}

        <button
          type="button"
          data-testid="toggle-music-btn"
          onClick={onToggleMusicMute}
          title={musicMuted ? 'Unmute Soundtrack' : 'Mute Soundtrack'}
          className={`hidden lg:flex hoi-btn p-1.5 cursor-pointer items-center gap-1 ${
            musicMuted ? 'text-slate-500 border-slate-700' : 'text-amber-300 border-[#c8a557]/60'
          }`}
        >
          <Music className="w-3.5 h-3.5" />
        </button>

        {onNextTrack && (
          <button
            type="button"
            data-testid="next-track-btn"
            onClick={onNextTrack}
            title="Next Music Track"
            className="hidden lg:flex hoi-btn p-1.5 text-amber-300 cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleAudioMute}
          title={audioMuted ? 'Unmute Unit Voices & SFX' : 'Mute Unit Voices & SFX'}
          className="hidden lg:flex hoi-btn p-1.5 text-slate-300 cursor-pointer"
        >
          {audioMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
        </button>

      </div>
      </div>

      {/* Pinned Mobile/Desktop Quick Access: GS/RTS, Android Touch, Tools Drawer, Optimizer, Menu */}
      <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-slate-700/70">
        {onToggleRtsMode && (
          <button
            type="button"
            data-testid="mobile-gs-rts-toggle-btn"
            onClick={onToggleRtsMode}
            title={isRtsMode ? 'Return to GS Map' : 'Zoom into 3D RTS Mode'}
            className={`lg:hidden h-8 px-1.5 border rounded-sm font-mono-num text-[9.5px] font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer ${
              isRtsMode
                ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                : 'bg-sky-950/85 border-sky-500/70 text-sky-200'
            }`}
          >
            {isRtsMode ? 'GS' : 'RTS'}
          </button>
        )}

        {onToggleAndroidMode && (
          <button
            type="button"
            data-testid="topbar-android-btn"
            onClick={onToggleAndroidMode}
            title={androidMode ? 'Android Touch Mode: ON (Click to disable)' : 'Android Touch Mode: OFF (Click to enable)'}
            aria-label="Toggle Android Touch Mode"
            className={`hoi-btn h-8 sm:h-auto min-w-[34px] sm:min-w-0 px-1.5 sm:px-2 py-1 text-[10px] font-display font-bold uppercase tracking-wider flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
              androidMode
                ? 'border-emerald-400 bg-emerald-950/75 text-emerald-200'
                : 'border-slate-600 text-slate-300'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">{androidMode ? 'Touch ON' : 'Touch'}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="topbar-tools-btn"
          onClick={() => setToolsDrawerOpen((prev) => !prev)}
          title="All Theater Tools, Map Modes, Flags & Audio"
          aria-label="Open Quick Tools Drawer"
          className={`lg:hidden hoi-btn h-8 min-w-[34px] px-1.5 py-1 flex items-center justify-center gap-1 text-[10px] font-display font-bold uppercase cursor-pointer ${
            toolsDrawerOpen
              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
              : 'text-sky-300 border-sky-500/50'
          }`}
        >
          {toolsDrawerOpen ? <X className="w-3.5 h-3.5" /> : <LayoutGrid className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          data-testid="topbar-perf-btn"
          onClick={onOpenPerformance}
          title="Super Optimizer, Performance & Audio"
          aria-label="Open Super Optimizer"
          className="hoi-btn h-8 sm:h-auto min-w-[34px] sm:min-w-0 px-2 py-1 text-[10px] font-display font-bold uppercase text-amber-300 flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 shrink-0" />
          {activePresetId && (
            <span className="hidden xl:inline text-[9.5px] font-mono-num uppercase text-emerald-300">
              {activePresetId === 'potato' ? 'A06' : activePresetId === 'super_fps' ? 'FPS' : activePresetId}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSystemMenu}
          className="hoi-btn h-8 sm:h-auto px-2 sm:px-2.5 py-1 text-[11px] font-display font-bold uppercase tracking-wider text-slate-200 whitespace-nowrap cursor-pointer"
        >
          Menu
        </button>
      </div>
    </header>

    {/* Mobile / Narrow-Screen Quick-Tools Drawer (exposes all top-bar actions cleanly) */}
    {toolsDrawerOpen && (
      <div
        data-testid="mobile-tools-drawer"
        className="lg:hidden fixed top-12 right-1.5 left-1.5 sm:left-auto sm:w-80 z-30 hoi-panel-brass rounded-none p-2.5 space-y-2.5 max-h-[80dvh] overflow-y-auto select-none"
      >
        <div className="flex items-center justify-between border-b border-slate-700/80 pb-1.5">
          <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
            Command &amp; Theater Tools
          </span>
          <button
            type="button"
            onClick={() => setToolsDrawerOpen(false)}
            aria-label="Close Quick Tools"
            className="min-w-[34px] min-h-[34px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {onOpenDiplomacy && (
            <button
              type="button"
              onClick={() => {
                onOpenDiplomacy();
                setToolsDrawerOpen(false);
              }}
              className="hoi-btn min-h-[44px] px-2.5 py-2 border-sky-500/60 text-xs font-display font-bold uppercase text-sky-200 flex items-center gap-2 cursor-pointer"
            >
              <Globe2 className="w-4 h-4 text-sky-400 shrink-0" /> Diplomacy
            </button>
          )}
          {onOpenInfluence && (
            <button
              type="button"
              onClick={() => {
                onOpenInfluence();
                setToolsDrawerOpen(false);
              }}
              className="hoi-btn min-h-[44px] px-2.5 py-2 border-amber-500/60 text-xs font-display font-bold uppercase text-amber-200 flex items-center gap-2 cursor-pointer"
            >
              <TrendingUp className="w-4 h-4 text-amber-400 shrink-0" /> Influence
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onOpenSandboxMod();
              setToolsDrawerOpen(false);
            }}
            className="hoi-btn min-h-[44px] px-2.5 py-2 border-[#c8a557]/60 text-xs font-display font-bold uppercase text-amber-200 flex items-center gap-2 cursor-pointer"
          >
            <Wrench className="w-4 h-4 text-amber-400 shrink-0" /> Sandbox
          </button>
          {onToggleAndroidMode && (
            <button
              type="button"
              onClick={onToggleAndroidMode}
              className={`hoi-btn min-h-[44px] px-2.5 py-2 text-xs font-display font-bold uppercase flex items-center gap-2 cursor-pointer ${
                androidMode ? 'border-emerald-400 bg-emerald-950/70 text-emerald-200' : 'border-slate-600 text-slate-200'
              }`}
            >
              <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" /> Touch: {androidMode ? 'ON' : 'OFF'}
            </button>
          )}
          {onToggleMapFlags && (
            <button
              type="button"
              onClick={onToggleMapFlags}
              className={`hoi-btn min-h-[44px] px-2.5 py-2 text-xs font-display font-bold uppercase flex items-center gap-2 cursor-pointer ${
                showMapFlags ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-600 text-slate-200'
              }`}
            >
              <Flag className="w-4 h-4 text-amber-300 shrink-0" /> Map Flags
            </button>
          )}
          {onToggleTutorial && (
            <button
              type="button"
              onClick={() => {
                onToggleTutorial();
                setToolsDrawerOpen(false);
              }}
              className={`hoi-btn min-h-[44px] px-2.5 py-2 text-xs font-display font-bold uppercase flex items-center gap-2 cursor-pointer ${
                tutorialOpen ? 'border-emerald-400 text-emerald-200' : 'border-slate-600 text-sky-200'
              }`}
            >
              <BookOpen className="w-4 h-4 text-sky-400 shrink-0" /> Field Guide
            </button>
          )}
        </div>

        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
            Map Modes
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MAP_MODES.map(({ mode, short }) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  onSetMapMode(mode);
                  setToolsDrawerOpen(false);
                }}
                className={`min-h-[38px] px-2 py-1 text-[10px] uppercase font-bold border rounded-sm cursor-pointer ${
                  engine.mapMode === mode
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-[#0c131f] border-slate-700 text-slate-300'
                }`}
              >
                {short}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
            Jump Theater
          </div>
          <div className="grid grid-cols-3 gap-1">
            {theaterJumps.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onJumpTheater(t.target, t.height);
                  setToolsDrawerOpen(false);
                }}
                className="min-h-[36px] px-1.5 py-1 bg-[#0c131f] border border-slate-700 rounded-sm text-[10px] text-slate-200 truncate cursor-pointer"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800">
          <button
            type="button"
            onClick={onToggleMusicMute}
            className={`flex-1 min-h-[40px] hoi-btn px-2 py-1.5 text-[10px] font-display font-bold uppercase flex items-center justify-center gap-1 cursor-pointer ${
              musicMuted ? 'text-slate-400' : 'text-amber-300'
            }`}
          >
            <Music className="w-3.5 h-3.5" /> {musicMuted ? 'Music Off' : 'Music On'}
          </button>
          {onNextTrack && (
            <button
              type="button"
              onClick={onNextTrack}
              className="min-h-[40px] hoi-btn px-2.5 py-1.5 text-[10px] font-display font-bold uppercase text-amber-300 flex items-center gap-1 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" /> Next
            </button>
          )}
          <button
            type="button"
            onClick={onToggleAudioMute}
            className="flex-1 min-h-[40px] hoi-btn px-2 py-1.5 text-[10px] font-display font-bold uppercase text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
          >
            {audioMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
            SFX
          </button>
        </div>

        <PWAInstallButton className="w-full hoi-btn min-h-[42px] px-3 py-2 text-xs font-display font-bold uppercase tracking-wider text-sky-300 border-sky-500/60 flex items-center justify-center gap-1.5 cursor-pointer" />
      </div>
    )}
    </>
  );
};
