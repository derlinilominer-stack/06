import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Building2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  Flame,
  Gamepad2,
  Globe2,
  Hand,
  Lock,
  Map as MapIcon,
  Moon,
  MousePointer2,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Smartphone,
  Sun,
  Swords,
  Trees,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { WarnoEngine } from '../game/engine';
import { FastLabelPosition, HudSnapshot, RtsTouchMode, SectorState, UnitCategory } from '../game/types';
import { CATEGORY_LABELS, getDeckForFaction } from '../game/unitsCatalog';
import { NatoSymbol } from './NatoSymbol';
import { TacticalMinimap } from './TacticalMinimap';
import { FlagSvg } from './FlagSvg';

const FLAG_USSR = '/assets/aistudio/t_l_chargement__5__6d3944d8.png';
const FLAG_NATO = '/assets/aistudio/t_l_chargement__2__002a7747.png';
const FLAG_UN = '/assets/aistudio/t_l_chargement__3__579acb0d.png';

function liftCountryRgb(rgb: [number, number, number]): [number, number, number] {
  const maxC = Math.max(rgb[0], rgb[1], rgb[2], 1);
  const boost = maxC < 155 ? 155 / maxC : 1.0;
  return [
    Math.min(255, Math.round(rgb[0] * boost)),
    Math.min(255, Math.round(rgb[1] * boost)),
    Math.min(255, Math.round(rgb[2] * boost)),
  ];
}

interface BattleHudProps {
  hud: HudSnapshot;
  engine: WarnoEngine | null;
  selectionBox: { x: number; y: number; w: number; h: number } | null;
  labelSyncHandlerRef: React.MutableRefObject<((items: FastLabelPosition[]) => void) | null>;
  androidMode?: boolean;
  activePresetId?: string;
  onToggleAndroidMode?: () => void;
  onOpenPerformance?: () => void;
  onRequestExitToGs?: () => void;
}

const DECK_TABS: ('ALL' | UnitCategory)[] = ['ALL', 'LOG', 'INF', 'REC', 'TNK', 'IFV', 'ART', 'HEL'];

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatSolarHour(hourFloat?: number): string {
  const hRaw = hourFloat ?? 12;
  const h = Math.floor(hRaw) % 24;
  const m = Math.floor((hRaw - Math.floor(hRaw)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function sectorShortCode(sec: SectorState): string {
  switch (sec.id) {
    case 'AIRBASE':
      return sec.name === 'Airfield Sector' || sec.name.includes('Fliegerhorst')
        ? 'AB'
        : sec.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'AB';
    case 'NUCLEAR_SITE':
      return 'NUK';
    case 'USA_BASE':
      return 'USA';
    case 'KALTENBACH':
      return 'KAL';
    case 'NEUSTADT':
      return 'NEU';
    case 'BRIDGE':
      return sec.name === 'Highway Bridge' || sec.name.includes('Fulda')
        ? 'BRG'
        : sec.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'BRG';
    case 'DEPOT':
      return sec.name === 'Rail Logistics' || sec.name.includes('Rail')
        ? 'RLY'
        : sec.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'RLY';
    case 'BERGDORF':
      return 'BRD';
    case 'EICHENFELD':
      return 'EIC';
    default: {
      const cleaned = sec.name.replace(/[^A-Za-z]/g, '').toUpperCase();
      return cleaned.slice(0, 3) || sec.id.slice(0, 3).toUpperCase();
    }
  }
}

export const BattleHud: React.FC<BattleHudProps> = ({
  hud,
  engine,
  selectionBox,
  labelSyncHandlerRef,
  androidMode = false,
  activePresetId,
  onToggleAndroidMode,
  onOpenPerformance,
  onRequestExitToGs,
}) => {
  const [dockOpen, setDockOpen] = useState(true);
  const [minimapMobileOpen, setMinimapMobileOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'ALL' | UnitCategory>('ALL');
  const labelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());

  const registerLabelEl = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) {
      labelElsRef.current.set(id, el);
    } else {
      labelElsRef.current.delete(id);
    }
  }, []);

  // Zero-lag 60FPS direct DOM transform synchronization synced to camera movement
  useEffect(() => {
    labelSyncHandlerRef.current = (items: FastLabelPosition[]) => {
      const map = labelElsRef.current;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const el = map.get(item.id);
        if (!el) continue;
        if (!item.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = '';
          const anchorY = item.kind === 'UNIT' ? '-100%' : '-50%';
          el.style.transform = `translate3d(${item.screenX}px, ${item.screenY}px, 0) translate(-50%, ${anchorY})`;
        }
      }
    };
    return () => {
      labelSyncHandlerRef.current = null;
    };
  }, [labelSyncHandlerRef]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const triggerExitToGs = () => {
    if (engine && hud.strategicContext) {
      engine.requestExitToStrategic();
    } else if (onRequestExitToGs) {
      onRequestExitToGs();
    } else {
      engine?.returnToTitle();
    }
  };

  const deck = getDeckForFaction(hud.playerFaction).filter(
    (u) => activeTab === 'ALL' || u.category === activeTab,
  );
  const fullDeck = getDeckForFaction(hud.playerFaction);

  const primarySelected = hud.selectedUnits[0] ?? null;
  const anyArtillerySelected = hud.selectedUnits.some((u) => u.isArtillery);
  const anySmokeReady = hud.selectedUnits.some((u) => u.hasSmoke && u.smokeCooldown <= 0);
  const anySelectedSupplyCut = hud.selectedUnits.some((u) => u.supplyCut);
  const ctx = hud.strategicContext ?? null;
  const canDeployReserves = ctx ? ctx.allowTacticalReinforce : true;

  const pCountryObj = ctx
    ? { id: ctx.playerCountryId, name: ctx.playerCountryName, colorRgb: ctx.playerColorRgb }
    : null;
  const eCountryObj =
    ctx && ctx.isAtWar && ctx.enemyCountryId !== null
      ? { id: ctx.enemyCountryId, name: ctx.enemyCountryName, colorRgb: ctx.enemyColorRgb }
      : null;
  const pRgb = ctx ? liftCountryRgb(ctx.playerColorRgb) : ([56, 189, 248] as [number, number, number]);
  const eRgb = ctx ? liftCountryRgb(ctx.enemyColorRgb) : ([239, 68, 68] as [number, number, number]);
  const pCss = `rgb(${pRgb[0]}, ${pRgb[1]}, ${pRgb[2]})`;
  const eCss = `rgb(${eRgb[0]}, ${eRgb[1]}, ${eRgb[2]})`;
  const pBgCss = `rgba(${pRgb[0]}, ${pRgb[1]}, ${pRgb[2]}, 0.16)`;
  const eBgCss = `rgba(${eRgb[0]}, ${eRgb[1]}, ${eRgb[2]}, 0.16)`;

  const playerScore = hud.playerFaction === 'NATO' ? hud.natoScore : hud.pactScore;
  const enemyScore = hud.playerFaction === 'NATO' ? hud.pactScore : hud.natoScore;
  const playerLandPct = hud.playerFaction === 'NATO' ? hud.natoLandPct : hud.pactLandPct;
  const enemyLandPct =
    ctx && !ctx.isAtWar ? 0 : hud.playerFaction === 'NATO' ? hud.pactLandPct : hud.natoLandPct;
  const neutralLandPct = ctx
    ? Math.max(0, 100 - playerLandPct - enemyLandPct)
    : Math.max(0, 100 - hud.natoLandPct - hud.pactLandPct);

  const solarHour = hud.localSolarHour ?? 12;
  const isNightNow = solarHour < 6 || solarHour >= 19.5;
  const zoomOutAlpha = Math.max(0, Math.min(0.88, (hud.zoomOutEscapeProgress ?? 0) * 0.88));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden select-none">
      {/* Smooth Cloud/Altitude Ascent Crossfade as player zooms out to GS World Map */}
      {zoomOutAlpha > 0.02 && (
        <div
          style={{ opacity: zoomOutAlpha }}
          className="fixed inset-0 z-30 pointer-events-none bg-gradient-to-b from-sky-200/35 via-slate-900/65 to-[#07101c] flex items-center justify-center transition-opacity duration-75"
        >
          <div className="px-4 py-2 rounded-sm bg-[#0b1015]/95 border border-amber-400/60 text-xs font-mono-tabular font-bold uppercase tracking-widest text-amber-300 shadow-2xl">
            Ascending to Global Command ({hud.camDistance ?? 380}m)...
          </div>
        </div>
      )}

      {/* World-Space Projected Sector & Unit NATO Badges (60FPS zero-lag sync) */}
      {hud.worldLabels.map((lbl) => {
        if (lbl.kind === 'SECTOR') {
          if (ctx) {
            const isUsaBase = lbl.id === 'USA_BASE';
            const isPlayerOwner = !isUsaBase && lbl.faction === hud.playerFaction;
            const isEnemyOwner =
              !isUsaBase && ctx.isAtWar && lbl.faction !== 'NEUTRAL' && lbl.faction !== hud.playerFaction;
            const sectorRgb = lbl.colorRgb ? liftCountryRgb(lbl.colorRgb) : null;
            const customBorder = isUsaBase
              ? '#60a5fa'
              : sectorRgb
                ? `rgb(${sectorRgb[0]}, ${sectorRgb[1]}, ${sectorRgb[2]})`
                : isPlayerOwner
                  ? pCss
                  : isEnemyOwner
                    ? eCss
                    : 'rgba(203, 213, 225, 0.45)';
            const sectorCountryObj =
              lbl.ownerCountryId !== undefined
                ? {
                    id: lbl.ownerCountryId,
                    name: lbl.ownerCountryName ?? lbl.ownerShortCode ?? '',
                    colorRgb: lbl.colorRgb ?? (isPlayerOwner ? ctx.playerColorRgb : ctx.enemyColorRgb),
                  }
                : null;

            const matchedSector = hud.sectors.find((s) => `sec_${s.id}` === lbl.id);
            const canEnterCity =
              isPlayerOwner &&
              matchedSector?.kind === 'CITY' &&
              Boolean(matchedSector.cityId);

            return (
              <div
                key={lbl.id}
                ref={(el) => registerLabelEl(lbl.id, el)}
                style={{
                  display: lbl.visible ? undefined : 'none',
                  transform: `translate3d(${lbl.screenX}px, ${lbl.screenY}px, 0) translate(-50%, -50%)`,
                  willChange: 'transform',
                  borderColor: customBorder,
                }}
                className="absolute top-0 left-0 px-1.5 sm:px-2 py-0.5 rounded-xs border bg-[#0b1218]/92 text-slate-100 text-[9px] sm:text-[10px] font-mono-tabular whitespace-nowrap shadow-md flex items-center gap-1.5"
              >
                {isUsaBase ? (
                  <img
                    src="/assets/aistudio/USA_dcd9384f.png"
                    alt="USA"
                    className="w-4 h-2.5 object-cover rounded-[1px] border border-white/25 shrink-0"
                  />
                ) : sectorCountryObj ? (
                  <FlagSvg country={sectorCountryObj} className="w-4 h-2.5 shrink-0" />
                ) : isPlayerOwner && pCountryObj ? (
                  <FlagSvg country={pCountryObj} className="w-4 h-2.5 shrink-0" />
                ) : isEnemyOwner && eCountryObj ? (
                  <FlagSvg country={eCountryObj} className="w-4 h-2.5 shrink-0" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-amber-300/75 border border-black/50 shrink-0" />
                )}
                <span className="font-bold tracking-wide">{lbl.title}</span>
                {lbl.sub && <span className="text-slate-400 hidden md:inline">{lbl.sub}</span>}
                {canEnterCity && matchedSector?.cityId && (
                  <button
                    type="button"
                    data-testid={`rts-enter-city-${matchedSector.cityId}`}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      engine?.triggerOpenOwnedCity(matchedSector.cityId!);
                    }}
                    className="pointer-events-auto ml-1 px-1.5 py-0.5 rounded-[2px] bg-emerald-600/85 hover:bg-emerald-500 text-white text-[8px] font-bold uppercase tracking-wider flex items-center gap-0.5 cursor-pointer"
                    title="Inspect Detailed 3D City & Management"
                  >
                    <Building2 className="w-2.5 h-2.5" />
                    <span>City</span>
                  </button>
                )}
              </div>
            );
          }

          const borderColor =
            lbl.faction === 'NATO'
              ? 'border-sky-400/75 text-sky-200 bg-[#0b1824]/92'
              : lbl.faction === 'PACT'
                ? 'border-red-400/75 text-red-200 bg-[#260f12]/92'
                : 'border-sky-300/60 text-slate-100 bg-[#0d141b]/92';
          const flagSrc =
            lbl.faction === 'NATO' ? FLAG_NATO : lbl.faction === 'PACT' ? FLAG_USSR : FLAG_UN;

          return (
            <div
              key={lbl.id}
              ref={(el) => registerLabelEl(lbl.id, el)}
              style={{
                display: lbl.visible ? undefined : 'none',
                transform: `translate3d(${lbl.screenX}px, ${lbl.screenY}px, 0) translate(-50%, -50%)`,
                willChange: 'transform',
              }}
              className={`absolute top-0 left-0 px-2 py-0.5 rounded-xs border ${borderColor} text-[10px] font-mono-tabular whitespace-nowrap shadow-md flex items-center gap-1.5`}
            >
              <img
                src={flagSrc}
                alt=""
                className="w-4 h-2.5 object-cover rounded-[1px] border border-white/20 shrink-0"
              />
              <span className="font-bold tracking-wide">{lbl.title}</span>
              {lbl.sub && <span className="text-slate-400 hidden sm:inline">{lbl.sub}</span>}
            </div>
          );
        }

        if (lbl.kind === 'NAVY') {
          const isFriendlyNavy = lbl.faction === hud.playerFaction;
          const navyHpPct = Math.round((lbl.hpRatio ?? 1) * 100);
          const zoomedInOrSelected = Boolean(lbl.selected) || (hud.camDistance ?? 200) < 120;
          const showCombatDots = Boolean(lbl.inCombat) || zoomedInOrSelected;
          const shipId = lbl.id.replace(/^ship_/, '');
          return (
            <div
              key={lbl.id}
              ref={(el) => registerLabelEl(lbl.id, el)}
              onClick={() => engine?.selectShipById(shipId)}
              style={{
                display: lbl.visible ? undefined : 'none',
                transform: `translate3d(${lbl.screenX}px, ${lbl.screenY}px, 0) translate(-50%, -100%)`,
                willChange: 'transform',
              }}
              className={`pointer-events-auto cursor-pointer absolute top-0 left-0 px-1.5 py-[3px] rounded-[2px] border shadow-md whitespace-nowrap font-mono-tabular ${
                lbl.selected
                  ? 'bg-amber-400/95 text-slate-950 border-amber-200'
                  : isFriendlyNavy
                    ? 'bg-[#081a2b]/92 text-sky-100 border-sky-400/75'
                    : lbl.faction === 'NEUTRAL'
                      ? 'bg-[#121821]/92 text-slate-200 border-amber-300/50'
                      : 'bg-[#2a0e14]/92 text-red-100 border-red-400/75'
              }`}
            >
              <div className="flex items-center gap-1 text-[9px] font-bold leading-none">
                <Anchor className="w-3 h-3 shrink-0" />
                <span>{lbl.title}</span>
                {showCombatDots && (
                  <span
                    className={`px-1 py-[1px] rounded-[2px] text-[8px] tracking-wider ${
                      lbl.inCombat
                        ? 'bg-red-600 text-white animate-pulse'
                        : 'bg-sky-500/30 text-sky-200'
                    }`}
                  >
                    {lbl.inCombat ? 'Combat ...' : '...'}
                  </span>
                )}
              </div>
              {lbl.sub && (
                <div className={`text-[8px] opacity-80 leading-tight mt-0.5`}>
                  {lbl.sub}
                </div>
              )}
              <div className="mt-[2px] w-full min-w-[64px] h-[3px] bg-black/70 overflow-hidden">
                <div
                  style={{ width: `${navyHpPct}%` }}
                  className={`h-full ${isFriendlyNavy ? 'bg-sky-400' : 'bg-red-400'}`}
                />
              </div>
            </div>
          );
        }

        const isNeutralForeign = lbl.isNeutralForeign || lbl.faction === 'NEUTRAL';
        const isFriendly = !isNeutralForeign && lbl.faction === hud.playerFaction;
        const factionKey = isNeutralForeign
          ? lbl.faction === 'PACT'
            ? 'PACT'
            : 'NATO'
          : ctx
            ? isFriendly
              ? 'NATO'
              : 'PACT'
            : lbl.faction === 'PACT'
              ? 'PACT'
              : 'NATO';
        const unitRgb = lbl.colorRgb ? liftCountryRgb(lbl.colorRgb) : null;
        const unitCss = unitRgb ? `rgb(${unitRgb[0]}, ${unitRgb[1]}, ${unitRgb[2]})` : undefined;
        const unitFlagCountry =
          lbl.countryId !== undefined
            ? {
                id: lbl.countryId,
                name: lbl.countryName ?? lbl.countryShortCode ?? '',
                colorRgb: lbl.colorRgb ?? ([148, 163, 184] as [number, number, number]),
              }
            : null;
        const badgeBg = lbl.selected
          ? 'bg-amber-400/95 text-slate-950 border-amber-200'
          : isNeutralForeign
            ? 'bg-[#121821]/92 text-slate-200 border-amber-300/45'
            : isFriendly
              ? 'bg-[#0a1622]/92 text-slate-100 border-sky-400/60'
              : 'bg-[#260e11]/92 text-red-100 border-red-400/60';
        const hpPct = Math.round((lbl.hpRatio ?? 1) * 100);
        const morPct = Math.round((lbl.moraleRatio ?? 1) * 100);

        return (
          <div
            key={lbl.id}
            ref={(el) => registerLabelEl(lbl.id, el)}
            style={{
              display: lbl.visible ? undefined : 'none',
              transform: `translate3d(${lbl.screenX}px, ${lbl.screenY}px, 0) translate(-50%, -100%)`,
              willChange: 'transform',
              borderColor:
                !lbl.selected && ctx
                  ? (unitCss ??
                    (isNeutralForeign
                      ? 'rgba(251, 191, 36, 0.5)'
                      : isFriendly
                        ? pCss
                        : eCss))
                  : undefined,
            }}
            className={`absolute top-0 left-0 px-1.5 py-[2px] rounded-[2px] border ${badgeBg} shadow-sm whitespace-nowrap`}
          >
            <div className="flex items-center gap-1 text-[9px] font-mono-tabular leading-none font-semibold">
              {unitFlagCountry && (
                <FlagSvg country={unitFlagCountry} className="w-3.5 h-2.5 shrink-0" />
              )}
              <NatoSymbol
                category={lbl.category ?? 'INF'}
                faction={factionKey}
                isCommand={lbl.isCommand}
                selected={lbl.selected}
                size={14}
              />
              {lbl.countryShortCode && (
                <span className="px-1 py-[1px] bg-white/10 text-[8px] text-amber-200 rounded-[1px]">
                  {lbl.countryShortCode}
                </span>
              )}
              <span>{lbl.gsDivisionLabel ? lbl.gsDivisionLabel : lbl.title}</span>
              {lbl.supplyCut && (
                <span className="px-1 py-[1px] bg-red-600 text-white text-[8px] font-bold tracking-wider rounded-[1px]">
                  CUT
                </span>
              )}
            </div>
            <div className="mt-[2px] w-full min-w-[54px] h-[3px] bg-black/70 overflow-hidden flex flex-col gap-[1px]">
              <div
                style={{
                  width: `${hpPct}%`,
                  backgroundColor: ctx
                    ? (unitCss ??
                      (isNeutralForeign
                        ? '#cbd5e1'
                        : isFriendly
                          ? pCss
                          : eCss))
                    : undefined,
                }}
                className={`h-[1.5px] ${!ctx ? (isFriendly ? 'bg-sky-400' : 'bg-red-400') : ''}`}
              />
              <div style={{ width: `${morPct}%` }} className="h-[1px] bg-amber-300" />
            </div>
          </div>
        );
      })}

      {/* Drag Box Selection Rectangle */}
      {selectionBox && (
        <div
          style={{
            left: selectionBox.x,
            top: selectionBox.y,
            width: selectionBox.w,
            height: selectionBox.h,
          }}
          className="absolute border border-sky-400 bg-sky-400/15"
        />
      )}

      {/* TOP PERIMETER CLUSTER (Mobile-Compact Responsive Layout) */}
      <div className="absolute top-1.5 left-1.5 right-1.5 sm:top-3 sm:left-3 sm:right-3 flex flex-wrap items-center justify-between gap-1 sm:gap-3">
        {/* Left: Return to GS Mode + CP + Biome/Solar/Fog telemetry */}
        <div className="flex items-center gap-1 sm:gap-2 pointer-events-auto min-w-0">
          <button
            type="button"
            data-testid="rts-return-gs-btn"
            onClick={triggerExitToGs}
            className="bg-[#0b1015]/95 hover:bg-[#132030] border border-amber-400/60 rounded-sm px-2 min-h-[36px] sm:min-h-0 sm:px-3 sm:py-2 flex items-center gap-1 sm:gap-2 shadow-lg cursor-pointer transition-colors shrink-0"
            title="Zoom all the way out or click to return to Grand Strategy Mode"
          >
            <Globe2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
            <div className="text-left leading-tight">
              <div className="text-[10px] font-mono-tabular font-bold text-amber-300 uppercase tracking-wider">
                GS Mode
              </div>
              <div className="text-[9px] font-mono-tabular text-slate-400 hidden sm:block">
                Zoom Out ({hud.camDistance ?? 158}m)
              </div>
            </div>
          </button>

          <div className="bg-[#0b1015]/95 border border-slate-400/20 rounded-sm px-2 py-0.5 sm:px-3.5 sm:py-1.5 flex items-center gap-2 sm:gap-4 shadow-lg">
            {canDeployReserves ? (
              <div>
                <div className="text-[8.5px] sm:text-[10px] font-mono-tabular text-slate-400 uppercase tracking-wider leading-none">
                  CP
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-sm sm:text-xl font-mono-tabular font-bold text-amber-400 leading-tight">
                    {hud.commandPoints}
                  </span>
                  <span className="text-[9.5px] sm:text-[10px] font-mono-tabular text-emerald-400">
                    +{hud.cpIncomePerMin}/m
                  </span>
                </div>
              </div>
            ) : (
              <div className="leading-tight">
                <div className="text-[9px] sm:text-[10px] font-mono-tabular text-emerald-300 uppercase tracking-wider font-bold">
                  Recon View
                </div>
                <div className="text-[9px] sm:text-[10px] font-mono-tabular text-slate-400 hidden sm:block">
                  Recruit in GS Mode
                </div>
              </div>
            )}

            {ctx && (
              <div className="pl-2 border-l border-white/10">
                <div className="hidden md:flex items-center gap-1.5 text-[10px] font-mono-tabular font-bold text-sky-200 uppercase tracking-wider">
                  {pCountryObj && <FlagSvg country={pCountryObj} className="w-4 h-2.5" />}
                  <span className="truncate max-w-[200px]">{ctx.sectorTitle}</span>
                  {eCountryObj && <FlagSvg country={eCountryObj} className="w-4 h-2.5" />}
                </div>
                <div className="text-[9.5px] sm:text-[10px] text-slate-300 font-mono-tabular flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  {(hud.gsDateLabel ?? ctx.gsDateLabel) && (
                    <span className="text-sky-300 font-bold">
                      {hud.gsDateLabel ?? ctx.gsDateLabel}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                    {isNightNow ? <Moon className="w-3 h-3 text-sky-300" /> : <Sun className="w-3 h-3 text-amber-300" />}
                    {formatSolarHour(hud.localSolarHour)}
                  </span>
                  <span className="hidden md:inline text-slate-500">·</span>
                  <span className="hidden md:inline-flex items-center gap-1 text-emerald-300">
                    <Trees className="w-3 h-3" />
                    {hud.biomeLabel ?? ctx.dominantBiome.toUpperCase()}
                  </span>
                  {(hud.fogCoveragePct ?? 0) > 0 && (
                    <>
                      <span className="hidden sm:inline text-slate-500">·</span>
                      <span className={`hidden sm:inline ${hud.fogCoveragePct! >= 95 ? 'text-amber-300 font-semibold' : 'text-slate-300'}`}>
                        {hud.fogCoveragePct! >= 95 ? 'FULL FOG' : `Fog ${hud.fogCoveragePct}%`}
                      </span>
                    </>
                  )}
                  {ctx.landmarks.hasCoastline && (
                    <>
                      <span className="hidden lg:inline text-slate-500">·</span>
                      <span className="hidden lg:inline text-sky-300">COAST</span>
                    </>
                  )}
                </div>
              </div>
            )}

            {hud.cursorMode !== 'DEFAULT' && (
              <div className="pl-2 border-l border-white/10 text-[10px] sm:text-xs font-mono-tabular text-amber-300">
                {hud.cursorMode === 'DEPLOY'
                  ? 'Click map to deploy'
                  : hud.cursorMode === 'FIRE_POS'
                    ? 'Click barrage target'
                    : `Click (${hud.cursorMode.replace('_', ' ')})`}
              </div>
            )}
          </div>
        </div>

        {/* Center: Country Flags / Sectors / Territory Gauge */}
        <div className="bg-[#0b1015]/95 border border-slate-400/20 rounded-sm px-2.5 py-1 sm:px-3.5 sm:py-1.5 pointer-events-auto shadow-lg flex flex-col gap-1 order-3 sm:order-2 w-full sm:w-auto max-w-full overflow-x-auto">
          {ctx ? (
            <>
              <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3.5">
                <div className="flex items-center gap-1.5 font-mono-tabular shrink-0">
                  {pCountryObj && <FlagSvg country={pCountryObj} className="w-5 h-3.5 sm:w-6 sm:h-4" />}
                  <span style={{ color: pCss }} className="text-[10px] sm:text-[11px] font-bold tracking-wider">
                    {ctx.playerShortCode}
                  </span>
                  {ctx.isAtWar && (
                    <span className="text-sm sm:text-base font-bold text-white">{playerScore}</span>
                  )}
                </div>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {(() => {
                    const visibleSectors = hud.sectors.filter((sec) => {
                      if (!hud.fogGrid || hud.gridCols <= 0 || hud.gridRows <= 0) return true;
                      if (sec.owner === hud.playerFaction) return true;
                      const c = Math.max(
                        0,
                        Math.min(hud.gridCols - 1, Math.floor(((sec.x + 700) / 1400) * hud.gridCols)),
                      );
                      const r = Math.max(
                        0,
                        Math.min(hud.gridRows - 1, Math.floor(((sec.z + 480) / 960) * hud.gridRows)),
                      );
                      return hud.fogGrid[r * hud.gridCols + c] !== 0;
                    });
                    if (visibleSectors.length === 0) {
                      return (
                        <span className="px-2 py-0.5 rounded-xs border border-slate-500/40 bg-slate-900/70 text-[9px] sm:text-[10px] font-mono-tabular text-slate-300 uppercase tracking-wider shrink-0">
                          Full Fog · Unscouted
                        </span>
                      );
                    }
                    return visibleSectors.map((sec) => {
                      const isUsaBase = sec.id === 'USA_BASE';
                      const isPlayerSec = !isUsaBase && sec.owner === hud.playerFaction;
                      const isEnemySec =
                        !isUsaBase && ctx.isAtWar && sec.owner !== 'NEUTRAL' && sec.owner !== hud.playerFaction;
                      const contestedRing =
                        sec.contesting === 'CONTESTED' ? 'ring-1 ring-amber-300' : '';
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => engine?.jumpCameraTo(sec.x, sec.z)}
                          title={`${sec.name} (${sec.subtitle}) — Click to focus`}
                          style={
                            isUsaBase
                              ? { backgroundColor: 'rgba(37, 99, 235, 0.22)', borderColor: '#60a5fa', color: '#e0f2fe' }
                              : isPlayerSec
                                ? { backgroundColor: pBgCss, borderColor: pCss, color: '#f8fafc' }
                                : isEnemySec
                                  ? { backgroundColor: eBgCss, borderColor: eCss, color: '#f8fafc' }
                                  : undefined
                          }
                          className={`px-1.5 py-0.5 rounded-xs border text-[9px] sm:text-[10px] font-mono-tabular font-semibold transition-colors cursor-pointer flex items-center gap-1 shrink-0 ${
                            !isUsaBase && !isPlayerSec && !isEnemySec
                              ? 'bg-slate-700/35 border-slate-400/40 text-slate-200'
                              : ''
                          } ${contestedRing}`}
                        >
                          {!isUsaBase && !isPlayerSec && !isEnemySec && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-300/75" />
                          )}
                          <span>{sectorShortCode(sec)}</span>
                        </button>
                      );
                    });
                  })()}
                </div>

                {ctx.isAtWar && eCountryObj ? (
                  <div className="flex items-center gap-1.5 font-mono-tabular shrink-0">
                    <span className="text-sm sm:text-base font-bold text-white">{enemyScore}</span>
                    <span style={{ color: eCss }} className="text-[10px] sm:text-[11px] font-bold tracking-wider">
                      {ctx.enemyShortCode}
                    </span>
                    <FlagSvg country={eCountryObj} className="w-5 h-3.5 sm:w-6 sm:h-4" />
                  </div>
                ) : (
                  <span className="px-1.5 py-0.5 rounded-xs bg-emerald-500/15 border border-emerald-400/40 text-[9px] sm:text-[10px] font-mono-tabular font-bold text-emerald-300 tracking-wider uppercase shrink-0">
                    Peacetime
                  </span>
                )}

                <div className="pl-2 border-l border-white/10 text-[10px] sm:text-[11px] font-mono-tabular text-slate-300 shrink-0 hidden sm:block">
                  {ctx.isAtWar
                    ? `${formatClock(hud.matchTime)} · /${hud.targetScore}`
                    : formatClock(hud.matchTime)}
                </div>
              </div>

              <div className="flex items-center gap-2 text-[9px] sm:text-[10px] font-mono-tabular">
                <span style={{ color: pCss }} className="w-8 text-right">
                  {playerLandPct}%
                </span>
                <div className="flex-1 h-1.5 bg-slate-800 rounded-xs overflow-hidden flex border border-white/10">
                  <div
                    style={{ width: `${playerLandPct}%`, backgroundColor: pCss }}
                    className="transition-all duration-300"
                  />
                  <div
                    style={{ width: `${neutralLandPct}%` }}
                    className="bg-slate-500/50 transition-all duration-300"
                  />
                  {ctx.isAtWar && (
                    <div
                      style={{ width: `${enemyLandPct}%`, backgroundColor: eCss }}
                      className="transition-all duration-300"
                    />
                  )}
                </div>
                <span
                  style={{ color: ctx.isAtWar ? eCss : undefined }}
                  className={`w-8 ${!ctx.isAtWar ? 'text-slate-400' : ''}`}
                >
                  {ctx.isAtWar ? `${enemyLandPct}%` : `${neutralLandPct}%`}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3.5">
                <div className="flex items-center gap-2 font-mono-tabular">
                  <img
                    src={FLAG_NATO}
                    alt="NATO"
                    className="w-6 h-4 object-cover rounded-[1px] border border-sky-400/50"
                  />
                  <span className="text-[11px] font-bold text-sky-400 tracking-wider">NATO</span>
                  <span className="text-base font-bold text-white">{hud.natoScore}</span>
                </div>

                <div className="flex items-center gap-1">
                  {hud.sectors.map((sec) => {
                    const cls =
                      sec.owner === 'NATO'
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : sec.owner === 'PACT'
                          ? 'bg-red-500/20 border-red-400 text-red-200'
                          : 'bg-slate-600/25 border-sky-300/45 text-slate-100';
                    const contestedRing =
                      sec.contesting === 'CONTESTED' ? 'ring-1 ring-amber-300' : '';
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => engine?.jumpCameraTo(sec.x, sec.z)}
                        title={`${sec.name} (${sec.subtitle}) — Click to focus`}
                        className={`px-1.5 py-0.5 rounded-xs border text-[10px] font-mono-tabular font-semibold transition-colors cursor-pointer flex items-center gap-1 ${cls} ${contestedRing}`}
                      >
                        {sec.owner === 'NEUTRAL' && (
                          <img
                            src={FLAG_UN}
                            alt="UN Buffer"
                            className="w-3 h-2 object-cover rounded-[1px]"
                          />
                        )}
                        <span>{sectorShortCode(sec)}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 font-mono-tabular">
                  <span className="text-base font-bold text-white">{hud.pactScore}</span>
                  <span className="text-[11px] font-bold text-red-400 tracking-wider">USSR</span>
                  <img
                    src={FLAG_USSR}
                    alt="USSR"
                    className="w-6 h-4 object-cover rounded-[1px] border border-red-400/50"
                  />
                </div>

                <div className="pl-3 border-l border-white/10 text-[11px] font-mono-tabular text-slate-300">
                  {formatClock(hud.matchTime)} · /{hud.targetScore}
                </div>
              </div>

              <div className="flex items-center gap-2 text-[10px] font-mono-tabular">
                <span className="text-sky-300 w-9 text-right">{hud.natoLandPct}%</span>
                <div className="flex-1 h-1.5 bg-slate-800 rounded-xs overflow-hidden flex border border-white/10">
                  <div
                    style={{ width: `${hud.natoLandPct}%` }}
                    className="bg-sky-500 transition-all duration-300"
                  />
                  <div
                    style={{ width: `${neutralLandPct}%` }}
                    className="bg-slate-500/50 transition-all duration-300"
                  />
                  <div
                    style={{ width: `${hud.pactLandPct}%` }}
                    className="bg-red-500 transition-all duration-300"
                  />
                </div>
                <span className="text-red-300 w-9">{hud.pactLandPct}%</span>
              </div>
            </>
          )}
        </div>

        {/* Right: Simulation & Utility Controls */}
        <div className="bg-[#0b1015]/95 border border-slate-400/20 rounded-sm px-1 py-0.5 sm:px-2.5 sm:py-1.5 pointer-events-auto flex items-center gap-0.5 sm:gap-1.5 shadow-lg order-2 sm:order-3">
          <button
            type="button"
            onClick={() => engine?.togglePause()}
            className={`min-w-[32px] min-h-[32px] sm:min-w-0 sm:min-h-0 p-1 sm:p-1.5 rounded-xs text-xs flex items-center justify-center transition-colors cursor-pointer ${
              hud.paused ? 'bg-amber-500 text-slate-950' : 'text-slate-200 hover:bg-white/10'
            }`}
            title="Pause / Resume (Space)"
          >
            {hud.paused ? <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
          <button
            type="button"
            onClick={() => engine?.setSpeed(hud.speed === 1 ? 2 : 1)}
            className={`min-w-[30px] min-h-[32px] sm:min-w-0 sm:min-h-0 px-1.5 py-1 rounded-xs text-[10.5px] sm:text-[11px] font-mono-tabular font-semibold flex items-center justify-center cursor-pointer ${
              hud.speed === 2
                ? 'bg-amber-500/25 text-amber-300 border border-amber-400/50'
                : 'text-slate-300 hover:bg-white/10'
            }`}
            title="Toggle Simulation Speed"
          >
            {hud.speed}x
          </button>
          <button
            type="button"
            onClick={() => engine?.toggleLosPreview()}
            className={`min-w-[32px] min-h-[32px] sm:min-w-0 sm:min-h-0 p-1 sm:p-1.5 rounded-xs flex items-center justify-center cursor-pointer ${
              hud.losPreviewActive
                ? 'bg-amber-500/25 text-amber-300'
                : 'text-slate-300 hover:bg-white/10'
            }`}
            title="Toggle Optics / LOS Ring (Hold C)"
          >
            <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
          <button
            type="button"
            onClick={() => engine?.toggleMute()}
            className="min-w-[32px] min-h-[32px] sm:min-w-0 sm:min-h-0 p-1 sm:p-1.5 rounded-xs text-slate-300 hover:bg-white/10 flex items-center justify-center cursor-pointer"
            title="Mute / Unmute Audio"
          >
            {hud.muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimapMobileOpen((v) => !v)}
            className={`sm:hidden min-w-[32px] min-h-[32px] p-1 rounded-xs flex items-center justify-center cursor-pointer ${
              minimapMobileOpen ? 'bg-amber-500/25 text-amber-300' : 'text-slate-300 hover:bg-white/10'
            }`}
            title="Toggle Tactical Radar"
          >
            <MapIcon className="w-3.5 h-3.5" />
          </button>
          {onToggleAndroidMode && (
            <button
              type="button"
              data-testid="rts-android-btn"
              onClick={onToggleAndroidMode}
              title={androidMode ? 'Android Touch Controls: ON' : 'Android Touch Controls: OFF'}
              aria-label="Toggle RTS Android Touch Controls"
              className={`min-w-[32px] min-h-[32px] sm:min-w-0 sm:min-h-0 px-1.5 py-1 rounded-xs border text-[10px] font-mono-tabular font-bold flex items-center justify-center gap-1 cursor-pointer ${
                androidMode
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                  : 'border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{androidMode ? 'Touch' : 'Touch'}</span>
            </button>
          )}
          {onOpenPerformance && (
            <button
              type="button"
              data-testid="rts-perf-btn"
              onClick={onOpenPerformance}
              title="Super Optimizer & Handheld Settings"
              aria-label="Open Super Optimizer"
              className="min-w-[32px] min-h-[32px] sm:min-w-0 sm:min-h-0 px-1.5 py-1 rounded-xs border border-amber-400/50 text-amber-300 hover:bg-white/10 text-[10px] font-mono-tabular font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              {activePresetId && (
                <span className="hidden lg:inline uppercase">
                  {activePresetId === 'potato' ? 'A06' : activePresetId === 'super_fps' ? 'FPS' : activePresetId}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={triggerExitToGs}
            className="hidden sm:flex p-1.5 rounded-xs text-slate-300 hover:bg-white/10 items-center justify-center cursor-pointer"
            title={ctx ? 'Return to World Map' : 'Return to Command HQ'}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Transient Battle Event Notice */}
      {hud.battleAlert && (
        <div className="absolute top-[102px] sm:top-[76px] left-1/2 -translate-x-1/2 bg-[#0b1015]/95 border border-amber-400/60 rounded-sm px-3 py-1 text-[11px] sm:text-xs font-mono-tabular font-medium text-amber-300 shadow-lg max-w-[92vw] truncate">
          {hud.battleAlert}
        </div>
      )}

      {/* BOTTOM-RIGHT: Tactical Minimap (Always shown on sm+, docks cleanly on mobile) */}
      <div
        className={`absolute top-24 right-1.5 sm:top-auto sm:bottom-3 sm:right-3 z-20 ${
          minimapMobileOpen ? 'block' : 'hidden sm:block'
        }`}
      >
        <TacticalMinimap
          territoryGrid={hud.territoryGrid}
          fogGrid={hud.fogGrid}
          gridCols={hud.gridCols}
          gridRows={hud.gridRows}
          sectors={hud.sectors}
          blips={hud.minimapBlips}
          cameraRect={hud.cameraRect}
          strategicContext={hud.strategicContext}
          playerFaction={hud.playerFaction}
          onJumpCamera={(x, z) => engine?.jumpCameraTo(x, z)}
        />
      </div>

      {/* Floating 3D RTS Android Touch Command Pad (visible strictly when Android Touch Mode is ON) */}
      {androidMode && hud.phase === 'PLAYING' && (
        <div
          data-testid="rts-touch-pad"
          className="fixed right-1.5 bottom-[170px] sm:bottom-[224px] sm:right-3 z-20 pointer-events-auto bg-[#0b1015]/95 border border-amber-400/55 rounded-sm p-1.5 flex flex-col gap-1 shadow-xl select-none"
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="rts-touch-zoom-in"
              onClick={() => engine?.zoomByFactor(0.78)}
              className="w-11 h-11 flex items-center justify-center bg-[#0f1726] border border-slate-600 text-amber-300 hover:bg-slate-800 rounded-xs cursor-pointer"
              title="RTS Touch Zoom In"
              aria-label="RTS Touch Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="rts-touch-zoom-out"
              onClick={() => engine?.zoomByFactor(1.28)}
              className="w-11 h-11 flex items-center justify-center bg-[#0f1726] border border-slate-600 text-amber-300 hover:bg-slate-800 rounded-xs cursor-pointer"
              title="RTS Touch Zoom Out"
              aria-label="RTS Touch Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1">
            {(
              [
                { mode: 'select', label: 'Select', Icon: MousePointer2, activeCls: 'bg-sky-950 border-sky-400 text-sky-200' },
                { mode: 'pan', label: 'Pan', Icon: Hand, activeCls: 'bg-indigo-950 border-indigo-400 text-indigo-200' },
                { mode: 'order', label: 'Order', Icon: Navigation, activeCls: 'bg-emerald-950 border-emerald-400 text-emerald-200' },
                { mode: 'attack_move', label: 'Atk-Mv', Icon: Swords, activeCls: 'bg-orange-950 border-orange-400 text-orange-200' },
              ] as Array<{ mode: RtsTouchMode; label: string; Icon: React.ComponentType<{ className?: string }>; activeCls: string }>
            ).map(({ mode, label, Icon, activeCls }) => {
              const active = (hud.touchMode ?? 'select') === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  data-testid={`rts-touch-mode-${mode}`}
                  onClick={() => engine?.setTouchMode(mode)}
                  className={`h-10 px-1.5 flex items-center justify-center gap-1 border rounded-xs text-[10px] font-mono-tabular font-bold uppercase cursor-pointer ${
                    active ? activeCls : 'bg-[#0f1726] border-slate-600 text-slate-300 hover:border-slate-400'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="rts-touch-select-all"
              onClick={() => engine?.selectAllPlayerUnits()}
              className="flex-1 h-10 px-2 flex items-center justify-center bg-[#0f1726] border border-slate-600 text-slate-200 hover:border-amber-400 rounded-xs text-[10px] font-mono-tabular font-bold uppercase cursor-pointer"
              title="Select All Friendly Units"
            >
              All
            </button>
            <button
              type="button"
              data-testid="rts-touch-halt-or-clear"
              onClick={() =>
                hud.selectedUnits.length > 0 ? engine?.stopSelectedUnits() : engine?.clearUnitSelection()
              }
              className="flex-1 h-10 px-2 flex items-center justify-center bg-[#0f1726] border border-slate-600 text-slate-200 hover:border-rose-400 rounded-xs text-[10px] font-mono-tabular font-bold uppercase cursor-pointer"
              title={hud.selectedUnits.length > 0 ? 'Halt Selected Units' : 'Clear Selection'}
            >
              {hud.selectedUnits.length > 0 ? 'Halt' : 'Clear'}
            </button>
          </div>
        </div>
      )}

      {/* THIRD-PERSON ACTIVE COMBAT RETICLE & CONTROLS HUD */}
      {hud.thirdPerson?.active && (
        <>
          <div className="fixed inset-0 pointer-events-none flex items-center justify-center z-20">
            <div className="relative flex items-center justify-center">
              <Crosshair className="w-8 h-8 text-amber-300/90 drop-shadow" />
              <div className="absolute -bottom-3 w-12 h-1 bg-black/75 rounded-full overflow-hidden border border-white/20">
                <div
                  style={{ width: `${Math.round((1 - hud.thirdPerson.weaponCooldownRatio) * 100)}%` }}
                  className="h-full bg-amber-400"
                />
              </div>
            </div>
          </div>

          <div
            data-testid="rts-tps-hud"
            className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto bg-[#0b1015]/95 border border-amber-400/65 rounded-sm px-3 py-2 shadow-2xl flex flex-wrap items-center gap-2.5 max-w-[95vw]"
          >
            <div className="flex items-center gap-2">
              <Gamepad2 className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="font-mono-tabular">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>{hud.thirdPerson.entityName}</span>
                  {hud.thirdPerson.inCombat && (
                    <span className="px-1 py-0.5 rounded-[2px] bg-red-600 text-white text-[9px] uppercase">
                      Combat ...
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-300 flex items-center gap-2">
                  <span className="text-emerald-300">
                    HP {hud.thirdPerson.hp}/{hud.thirdPerson.maxHp}
                  </span>
                  <span>·</span>
                  <span className="text-amber-300">
                    Ammo {hud.thirdPerson.ammo}/{hud.thirdPerson.maxAmmo}
                  </span>
                  <span>·</span>
                  <span>{hud.thirdPerson.speedKph} kph</span>
                  {hud.thirdPerson.altitude !== undefined && (
                    <>
                      <span>·</span>
                      <span className="text-sky-300">Alt {hud.thirdPerson.altitude}m</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => engine?.fireThirdPersonPrimary()}
                className="px-2.5 py-1 rounded-xs bg-red-600 hover:bg-red-500 text-white text-[10px] font-mono-tabular font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
              >
                Fire (Click)
              </button>
              <button
                type="button"
                onClick={() => engine?.fireThirdPersonSecondary()}
                className="px-2.5 py-1 rounded-xs bg-amber-600 hover:bg-amber-500 text-slate-950 text-[10px] font-mono-tabular font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
              >
                AT / Missile (F)
              </button>
              {hud.thirdPerson.canManDeckGun && (
                <button
                  type="button"
                  data-testid="rts-tps-toggle-station"
                  onClick={() => engine?.toggleWarshipStation()}
                  className="px-2.5 py-1 rounded-xs bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-mono-tabular font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                >
                  {hud.thirdPerson.mode === 'MARINE_DECK'
                    ? 'Man Warship Helm & Gun (E)'
                    : 'Walk Deck as Marine (E)'}
                </button>
              )}
              <button
                type="button"
                data-testid="rts-exit-tps-btn"
                onClick={() => engine?.exitThirdPerson()}
                className="px-2.5 py-1 rounded-xs bg-[#182330] hover:bg-[#223042] border border-white/20 text-slate-200 text-[10px] font-mono-tabular font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
              >
                Exit 3P (Scroll Out / Esc)
              </button>
            </div>
            <div className="w-full text-[9px] font-mono-tabular text-slate-400">
              WASD Move/Steer · Drag/Q-E Aim · Click/Space Fire · Scroll Out to Return
            </div>
          </div>

          {androidMode && (
            <div className="fixed bottom-24 left-3 right-3 z-30 flex items-end justify-between pointer-events-none">
              <div className="pointer-events-auto grid grid-cols-3 gap-1 bg-[#0b1015]/90 p-1.5 rounded-sm border border-amber-400/40">
                <div />
                <button
                  type="button"
                  onPointerDown={() => engine?.setThirdPersonTouchInput(0, 1, 0, 0, false)}
                  onPointerUp={() => engine?.setThirdPersonTouchInput(0, 0, 0, 0, false)}
                  className="w-11 h-11 bg-[#14202e] text-white rounded-xs font-bold text-xs"
                >
                  FWD
                </button>
                <div />
                <button
                  type="button"
                  onPointerDown={() => engine?.setThirdPersonTouchInput(-1, 0, -0.8, 0, false)}
                  onPointerUp={() => engine?.setThirdPersonTouchInput(0, 0, 0, 0, false)}
                  className="w-11 h-11 bg-[#14202e] text-white rounded-xs font-bold text-xs"
                >
                  L
                </button>
                <button
                  type="button"
                  onPointerDown={() => engine?.setThirdPersonTouchInput(0, -1, 0, 0, false)}
                  onPointerUp={() => engine?.setThirdPersonTouchInput(0, 0, 0, 0, false)}
                  className="w-11 h-11 bg-[#14202e] text-white rounded-xs font-bold text-xs"
                >
                  REV
                </button>
                <button
                  type="button"
                  onPointerDown={() => engine?.setThirdPersonTouchInput(1, 0, 0.8, 0, false)}
                  onPointerUp={() => engine?.setThirdPersonTouchInput(0, 0, 0, 0, false)}
                  className="w-11 h-11 bg-[#14202e] text-white rounded-xs font-bold text-xs"
                >
                  R
                </button>
              </div>
              <div className="pointer-events-auto flex flex-col gap-1.5">
                <button
                  type="button"
                  onPointerDown={() => engine?.setThirdPersonTouchInput(0, 0, 0, 1, false)}
                  onPointerUp={() => engine?.setThirdPersonTouchInput(0, 0, 0, 0, false)}
                  className="px-3 py-2.5 bg-sky-700 text-white rounded-xs font-bold text-xs"
                >
                  Jump / Climb
                </button>
                <button
                  type="button"
                  onPointerDown={() => engine?.setThirdPersonTouchInput(0, 0, 0, 0, true)}
                  onPointerUp={() => engine?.setThirdPersonTouchInput(0, 0, 0, 0, false)}
                  className="px-4 py-3 bg-red-600 text-white rounded-xs font-bold text-xs"
                >
                  FIRE
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* BOTTOM-LEFT/CENTER: Collapsible Tactical Orders & Deployment Dock */}
      {!hud.thirdPerson?.active && (
      <div className="absolute bottom-1.5 left-1.5 sm:bottom-3 sm:left-3 max-w-[calc(100vw-12px)] sm:max-w-[calc(100vw-292px)] flex flex-col items-start pointer-events-auto">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="mb-1 px-2.5 py-1.5 sm:py-1 rounded-t-sm bg-[#0b1015]/95 border border-b-0 border-slate-400/20 text-[10px] sm:text-[11px] font-mono-tabular text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{dockOpen ? 'Hide Command Deck (H)' : 'Show Command Deck (H)'}</span>
        </button>

        {dockOpen && (
          <div className="bg-[#0b1015]/95 border border-slate-400/20 rounded-sm rounded-tl-none p-2 sm:p-2.5 shadow-xl w-full">
            {/* Selected Warship Inspector */}
            {hud.selectedNavySummary && (
              <div
                data-testid="rts-navy-inspector"
                className="mb-2 pb-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-xs">
                  <div className="w-7 h-7 rounded-xs bg-sky-950/90 border border-sky-400/60 flex items-center justify-center text-sky-300">
                    <Anchor className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-white">{hud.selectedNavySummary.name}</span>
                      <span className="px-1.5 py-0.5 rounded-xs bg-sky-500/20 border border-sky-400/50 text-[9px] font-mono-tabular font-bold text-sky-200">
                        {hud.selectedNavySummary.flagshipClass} ×{hud.selectedNavySummary.shipCount}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-xs text-[9px] font-mono-tabular font-bold ${
                          hud.selectedNavySummary.inCombat
                            ? 'bg-red-600/85 text-white animate-pulse'
                            : 'bg-slate-800 text-amber-300 border border-amber-400/40'
                        }`}
                      >
                        {hud.selectedNavySummary.inCombat ? 'Combat ...' : 'Task Force ...'}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                      Hull {hud.selectedNavySummary.hp}/{hud.selectedNavySummary.maxHp} · Right-Click sea to sail
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {hud.selectedNavySummary.side === 'PLAYER' && (
                    <button
                      type="button"
                      data-testid="rts-board-warship-btn"
                      onClick={() => engine?.enterThirdPerson(hud.selectedNavySummary!.id)}
                      className="px-2.5 py-1 rounded-xs bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] font-mono-tabular uppercase flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      Board Warship (Marine 3P)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => engine?.clearUnitSelection()}
                    className="px-2 py-1 rounded-xs bg-[#151e26] text-slate-300 border border-white/15 text-[10px] cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Selected Units Inspector & Order Controls */}
            {hud.selectedUnits.length > 0 && primarySelected && (
              <div className="mb-2 pb-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2 text-xs">
                  {primarySelected.countryId !== undefined && (
                    <FlagSvg
                      country={{
                        id: primarySelected.countryId,
                        name: primarySelected.countryName ?? primarySelected.countryShortCode ?? '',
                        colorRgb: primarySelected.colorRgb ?? pRgb,
                      }}
                      className="w-6 h-4 shrink-0"
                    />
                  )}
                  <NatoSymbol
                    category={primarySelected.category}
                    faction={
                      ctx
                        ? primarySelected.faction === hud.playerFaction
                          ? 'NATO'
                          : 'PACT'
                        : primarySelected.faction
                    }
                    isCommand={primarySelected.isCommand}
                    size={26}
                  />
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {primarySelected.countryShortCode && (
                        <span className="px-1 py-0.5 rounded-[2px] bg-white/10 border border-white/15 text-[9px] font-mono-tabular font-bold text-amber-200">
                          {primarySelected.countryShortCode}
                        </span>
                      )}
                      <span className="font-semibold text-white text-xs">
                        {hud.selectedUnits.length === 1
                          ? primarySelected.gsDivisionLabel
                            ? `${primarySelected.gsDivisionLabel} · ${primarySelected.name}`
                            : primarySelected.name
                          : `${hud.selectedUnits.length} Units Selected`}
                      </span>
                      {anySelectedSupplyCut && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-red-500/20 border border-red-400/60 text-[9px] font-mono-tabular font-bold text-red-300">
                          <AlertTriangle className="w-3 h-3" />
                          SUPPLY CUT
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-mono-tabular text-slate-400 flex items-center gap-1.5 sm:gap-2 mt-0.5 flex-wrap">
                      <span>
                        HP {primarySelected.hp}/{primarySelected.maxHp}
                      </span>
                      <span>·</span>
                      <span
                        className={
                          primarySelected.cohesion === 'STEADY'
                            ? 'text-emerald-400'
                            : primarySelected.cohesion === 'SHAKEN'
                              ? 'text-amber-300'
                              : 'text-red-400'
                        }
                      >
                        {primarySelected.cohesion} ({primarySelected.morale}%)
                      </span>
                      <span>·</span>
                      <span>Ammo {primarySelected.ammo}</span>
                      <span className="hidden sm:inline">·</span>
                      <span className="hidden sm:inline">Cover: {primarySelected.cover}</span>
                      {primarySelected.kills > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-amber-300">{primarySelected.kills} Kills</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tactical Order Buttons */}
                <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                  {hud.selectedUnits.length === 1 && (
                    <button
                      type="button"
                      data-testid="rts-enter-tps-btn"
                      onClick={() => engine?.enterThirdPerson(primarySelected.uid)}
                      className="px-2 py-1 rounded-xs text-[10px] sm:text-[11px] font-bold border bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Gamepad2 className="w-3 h-3" />
                      3rd Person (V)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => engine?.setCursorMode('ATTACK_MOVE')}
                    className={`px-2 py-1 rounded-xs text-[10px] sm:text-[11px] font-medium border cursor-pointer ${
                      hud.cursorMode === 'ATTACK_MOVE'
                        ? 'bg-orange-500 text-slate-950 border-orange-300'
                        : 'bg-[#151e26] text-slate-200 border-white/15 hover:border-white/35'
                    }`}
                  >
                    Attack Move
                  </button>
                  <button
                    type="button"
                    onClick={() => engine?.setCursorMode('FAST_MOVE')}
                    className={`px-2 py-1 rounded-xs text-[10px] sm:text-[11px] font-medium border cursor-pointer ${
                      hud.cursorMode === 'FAST_MOVE'
                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                        : 'bg-[#151e26] text-slate-200 border-white/15 hover:border-white/35'
                    }`}
                  >
                    Fast Road
                  </button>
                  <button
                    type="button"
                    onClick={() => engine?.setCursorMode('REVERSE')}
                    className={`px-2 py-1 rounded-xs text-[10px] sm:text-[11px] font-medium border cursor-pointer ${
                      hud.cursorMode === 'REVERSE'
                        ? 'bg-sky-500 text-slate-950 border-sky-300'
                        : 'bg-[#151e26] text-slate-200 border-white/15 hover:border-white/35'
                    }`}
                  >
                    Reverse
                  </button>
                  {anyArtillerySelected && (
                    <button
                      type="button"
                      onClick={() => engine?.setCursorMode('FIRE_POS')}
                      className={`px-2 py-1 rounded-xs text-[10px] sm:text-[11px] font-medium border flex items-center gap-1 cursor-pointer ${
                        hud.cursorMode === 'FIRE_POS'
                          ? 'bg-red-500 text-white border-red-300'
                          : 'bg-[#2a1518] text-red-200 border-red-400/50 hover:border-red-400'
                      }`}
                    >
                      <Flame className="w-3 h-3" />
                      Barrage
                    </button>
                  )}
                  {anySmokeReady && (
                    <button
                      type="button"
                      onClick={() => engine?.triggerSmokeForSelected()}
                      className="px-2 py-1 rounded-xs text-[10px] sm:text-[11px] font-medium border bg-[#151e26] text-slate-200 border-white/15 hover:border-white/35 flex items-center gap-1 cursor-pointer"
                    >
                      <Shield className="w-3 h-3" />
                      Smoke
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => engine?.toggleHoldFireSelected()}
                    className={`px-2 py-1 rounded-xs text-[10px] sm:text-[11px] font-medium border cursor-pointer ${
                      primarySelected.holdFire
                        ? 'bg-amber-500/25 text-amber-300 border-amber-400/60'
                        : 'bg-[#151e26] text-slate-300 border-white/15 hover:border-white/35'
                    }`}
                  >
                    {primarySelected.holdFire ? 'Weapons Free' : 'Hold Fire'}
                  </button>
                  <button
                    type="button"
                    onClick={() => engine?.stopSelectedUnits()}
                    className="px-2 py-1 rounded-xs text-[10px] sm:text-[11px] font-medium border bg-[#151e26] text-slate-300 border-white/15 hover:border-white/35 cursor-pointer"
                  >
                    Halt
                  </button>
                </div>
              </div>
            )}

            {/* Troop Addition / Recruitment Policy: Strictly GS Mode in Peacetime */}
            {!canDeployReserves ? (
              <div
                data-testid="rts-recruitment-locked-banner"
                className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xs bg-[#0d1520] border border-amber-400/35 text-xs"
              >
                <div className="flex items-center gap-2 text-slate-300">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Adding or recruiting new troops is restricted to <strong className="text-amber-300">GS Mode</strong>. Command local garrison units or scout sector landmarks here.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={triggerExitToGs}
                  className="px-2.5 py-1 rounded-xs bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] uppercase tracking-wider cursor-pointer shrink-0"
                >
                  Open GS Mode to Add Troops
                </button>
              </div>
            ) : (
              <>
                {/* Category Filter Tabs */}
                <div className="flex items-center gap-1 mb-1.5 overflow-x-auto scroll-x-touch no-scrollbar">
                  {DECK_TABS.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`px-2.5 py-1.5 sm:py-1 rounded-xs text-[10px] sm:text-[11px] font-mono-tabular font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeTab === tab
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#151e26] text-slate-300 hover:text-white border border-white/10'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                {/* Deployment Cards Strip with NATO Symbols */}
                <div className="flex items-stretch gap-1.5 overflow-x-auto scroll-x-touch pb-0.5">
                  {deck.map((spec) => {
                    const hotkey = fullDeck.findIndex((u) => u.id === spec.id) + 1;
                    const avail = hud.unitCounts[spec.id] ?? 0;
                    const canAfford = hud.commandPoints >= spec.cost && avail > 0;
                    const isSelected = hud.activeDeploySpecId === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => engine?.selectDeployCard(spec.id)}
                        title={spec.roleDesc}
                        className={`min-w-[106px] sm:min-w-[126px] text-left p-1.5 sm:p-2 rounded-xs border transition-colors shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500/20 border-amber-400 text-white'
                            : canAfford
                              ? 'bg-[#131b22] border-white/15 hover:border-white/35 text-slate-100'
                              : 'bg-[#0e1318] border-white/5 text-slate-500 opacity-65'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-mono-tabular text-slate-400">
                          <span>
                            [{hotkey}] {CATEGORY_LABELS[spec.category]}
                          </span>
                          <span>x{avail}</span>
                        </div>
                        <div className="flex items-center gap-1.5 sm:gap-2 mt-1">
                          <NatoSymbol
                            category={spec.category}
                            faction={ctx ? 'NATO' : spec.faction}
                            isCommand={spec.isCommand}
                            selected={isSelected}
                            size={20}
                          />
                          <div className="text-[11px] sm:text-xs font-semibold truncate">{spec.shortName}</div>
                        </div>
                        <div className="flex items-center justify-between mt-1 text-[10px] sm:text-[11px] font-mono-tabular">
                          <span className={canAfford ? 'text-amber-400 font-semibold' : 'text-slate-500'}>
                            {spec.cost} CP
                          </span>
                          <span className="text-[9px] sm:text-[10px] text-slate-400">
                            {ctx ? ctx.playerShortCode : spec.nationCode}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
      )}

      {/* VICTORY / DEFEAT DEBRIEF MODAL */}
      {(hud.phase === 'VICTORY' || hud.phase === 'DEFEAT') && (
        <div className="fixed inset-0 z-30 bg-black/75 flex items-center justify-center p-4 sm:p-6 pointer-events-auto">
          <div className="bg-[#0b1015] border border-slate-400/25 rounded-sm p-6 sm:p-8 max-w-md w-full text-center shadow-2xl">
            <div className="inline-flex items-center justify-center gap-3 mb-4">
              {ctx && pCountryObj ? (
                <FlagSvg country={pCountryObj} className="w-12 h-8" />
              ) : (
                <img
                  src={hud.playerFaction === 'NATO' ? FLAG_NATO : FLAG_USSR}
                  alt={hud.playerFaction}
                  className="w-12 h-8 object-cover rounded-xs border border-white/25"
                />
              )}
              <div className="w-10 h-8 rounded-xs bg-white/5 border border-white/10 flex items-center justify-center">
                <Crosshair
                  className={`w-5 h-5 ${hud.phase === 'VICTORY' ? 'text-emerald-400' : 'text-red-400'}`}
                />
              </div>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white">
              {hud.phase === 'VICTORY' ? 'Sector Secured' : 'Battlegroup Defeated'}
            </h2>
            <p className="text-sm text-slate-300 mt-1.5">
              {hud.phase === 'VICTORY'
                ? `Your forces established decisive territorial control across ${ctx ? ctx.sectorTitle : 'the operational corridor'}.`
                : `Opposing forces broke through the main frontline across ${ctx ? ctx.sectorTitle : 'the corridor'}.`}
            </p>
            <div className="grid grid-cols-4 gap-2 my-6 py-4 border-y border-white/10 font-mono-tabular">
              <div>
                <div className="text-[10px] text-slate-400">Territory</div>
                <div className="text-base font-bold text-sky-400">
                  {hud.playerFaction === 'NATO' ? hud.natoLandPct : hud.pactLandPct}%
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Deployed</div>
                <div className="text-base font-bold text-white">{hud.stats.unitsDeployed}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Destroyed</div>
                <div className="text-base font-bold text-emerald-400">{hud.stats.enemyDestroyed}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Lost</div>
                <div className="text-base font-bold text-red-400">{hud.stats.unitsLost}</div>
              </div>
            </div>
            <div className="flex items-center justify-center gap-3 flex-wrap">
              {hud.strategicContext ? (
                <button
                  type="button"
                  onClick={() => engine?.requestExitToStrategic()}
                  className="px-5 py-2.5 rounded-sm bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Globe2 className="w-4 h-4" />
                  Apply Result & Return to World Map
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => engine?.startBattle(hud.playerFaction)}
                  className="px-5 py-2.5 rounded-sm bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  Play Again
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  hud.strategicContext
                    ? engine?.startStrategicBattle(hud.strategicContext)
                    : engine?.returnToTitle()
                }
                className="px-5 py-2.5 rounded-sm bg-[#161f28] hover:bg-[#1f2c38] text-slate-200 font-medium text-sm border border-white/15 cursor-pointer"
              >
                {hud.strategicContext ? 'Replay Sector Battle' : 'Switch Faction'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
