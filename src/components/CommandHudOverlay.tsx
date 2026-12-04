import React, { useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Ban,
  Brush,
  Building2,
  Crosshair,
  Crown,
  Flame,
  FlaskConical,
  Hammer,
  Handshake,
  MapPin,
  Package,
  Plane,
  Play,
  Plus,
  Radiation,
  Rocket,
  Shield,
  ShieldAlert,
  Square,
  Swords,
  Trash2,
  TrendingUp,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { NATO_FLAG_URL, UN_FLAG_URL } from '../data/flagAssets';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { formatFleetComposition, NAVAL_MISSIONS } from '../sim/navalSystem';
import { BuildKind, FrontlineStance, GroupTask, TroopState } from '../sim/types';
import { FlagSvg } from './FlagSvg';
import { Hoi4NatoSymbol } from './Hoi4NatoSymbol';
import { LeaderPortraitBadge } from './LeaderPortraitBadge';

const STANCE_CYCLE: FrontlineStance[] = ['Hold', 'Balanced', 'Aggressive', 'Blitz'];

export type ActiveModal =
  | 'none'
  | 'supreme'
  | 'influence'
  | 'construction'
  | 'airforce'
  | 'space'
  | 'nuclear'
  | 'intel'
  | 'politics'
  | 'army_doctrine'
  | 'navy'
  | 'research'
  | 'personnel'
  | 'sandbox_mod'
  | 'system_menu';

interface CommandHudOverlayProps {
  engine: GrandStrategyEngine;
  activeModal: ActiveModal;
  androidMode?: boolean;
  onOpenModal: (m: ActiveModal) => void;
  onOpenDiplomacy?: (countryId: number) => void;
  onOpenInfluence?: (countryId: number) => void;
  onOpenCrisis?: () => void;
  onRefresh: () => void;
}

export const CommandHudOverlay: React.FC<CommandHudOverlayProps> = ({
  engine,
  activeModal,
  androidMode = false,
  onOpenModal,
  onOpenDiplomacy,
  onOpenInfluence,
  onOpenCrisis,
  onRefresh,
}) => {
  const [focusedGroupId, setFocusedGroupId] = useState<number | null>(null);

  const player = engine.getPlayerCountry();
  if (!player) return null;

  const selectedTroops = engine.getSelectedTroops();
  const selectedFleet = engine.selectedFleetId
    ? engine.fleets.find((f) => f.id === engine.selectedFleetId && f.ownerCountryId === player.id) ?? null
    : null;
  const playerGroups = engine.armyGroups.filter((g) => g.ownerCountryId === player.id);
  const selectedUnitGroupId = selectedTroops.find((u) => u.groupId !== null)?.groupId ?? null;
  const activeGroup =
    playerGroups.find((g) => g.id === selectedUnitGroupId) ??
    playerGroups.find((g) => g.id === focusedGroupId) ??
    playerGroups[0] ??
    null;

  const inspected =
    engine.selectedCountryId !== null && engine.selectedCountryId !== engine.playerCountryId
      ? engine.grid.getCountry(engine.selectedCountryId)
      : null;

  const toggle = (m: ActiveModal) => onOpenModal(activeModal === m ? 'none' : m);

  const ensureActiveGroup = () => {
    if (activeGroup) return activeGroup;
    if (selectedTroops.length > 0) {
      const g = engine.createArmyGroupFromSelection(true);
      if (g) setFocusedGroupId(g.id);
      return g;
    }
    const all = engine.getPlayerTroops();
    if (all.length === 0) return null;
    const take = all.slice(0, Math.max(1, Math.ceil(all.length * 0.5)));
    engine.selectTroopIds(take.map((u) => u.id), false);
    const g = engine.createArmyGroupFromSelection(true);
    if (g) setFocusedGroupId(g.id);
    return g;
  };

  const railButtons: Array<{
    id: ActiveModal;
    label: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    { id: 'supreme', label: 'Supreme HQ', icon: <Crown className="w-3.5 h-3.5 text-amber-400" />, accent: 'border-amber-500/40' },
    { id: 'influence', label: 'Influence & Arms', icon: <TrendingUp className="w-3.5 h-3.5 text-amber-300" />, accent: 'border-amber-500/40' },
    { id: 'construction', label: 'Build & Rail', icon: <Hammer className="w-3.5 h-3.5 text-emerald-400" />, accent: 'border-emerald-500/40' },
    { id: 'navy', label: 'Navy & Yards', icon: <Anchor className="w-3.5 h-3.5 text-sky-400" />, accent: 'border-sky-500/40' },
    { id: 'airforce', label: 'Airforce', icon: <Plane className="w-3.5 h-3.5 text-sky-300" />, accent: 'border-sky-400/40' },
    { id: 'space', label: 'Space Program', icon: <Rocket className="w-3.5 h-3.5 text-cyan-400" />, accent: 'border-cyan-500/40' },
    { id: 'nuclear', label: 'Nuclear Triad', icon: <Radiation className="w-3.5 h-3.5 text-orange-400" />, accent: 'border-orange-500/40' },
    { id: 'intel', label: 'Intelligence', icon: <Crosshair className="w-3.5 h-3.5 text-cyan-300" />, accent: 'border-cyan-400/40' },
    { id: 'politics', label: 'Politics', icon: <Building2 className="w-3.5 h-3.5 text-violet-400" />, accent: 'border-violet-500/40' },
    { id: 'army_doctrine', label: 'Doctrines', icon: <Swords className="w-3.5 h-3.5 text-amber-300" />, accent: 'border-amber-400/40' },
    { id: 'research', label: 'Research Labs', icon: <FlaskConical className="w-3.5 h-3.5 text-teal-300" />, accent: 'border-teal-500/40' },
    { id: 'personnel', label: 'High Command', icon: <Users className="w-3.5 h-3.5 text-slate-300" />, accent: 'border-slate-600' },
  ];

  const isAtWarWithInspected = inspected ? engine.isHostileTo(player.id, inspected.id) : false;
  const hasNapWithInspected = inspected ? engine.diplomacy.hasNap(player.id, inspected.id) : false;
  const isGuaranteeingInspected = inspected ? engine.diplomacy.isGuaranteeing(player.id, inspected.id) : false;
  const isEmbargoedInspected = inspected ? engine.diplomacy.isEmbargoed(player.id, inspected.id) : false;
  const inspectedRelation = inspected ? Math.round(engine.diplomacy.getRelation(player.id, inspected.id)) : 0;
  const inspectedAlliance = inspected ? engine.alliances.getAllianceOf(inspected.id) : null;
  const inspectedTroopCount = inspected
    ? engine.troops.filter((u) => u.ownerCountryId === inspected.id).length
    : 0;
  const inspectedIntel = inspected ? engine.intel.getEntry(player.id, inspected.id) : null;

  const activeForceDays = Math.ceil(activeGroup?.forceAttackDays ?? 0);
  const activeStandDays = Math.ceil(activeGroup?.lastStandDays ?? 0);
  const activeStance: FrontlineStance = activeGroup?.stance ?? 'Balanced';
  const nextActiveStance = STANCE_CYCLE[(STANCE_CYCLE.indexOf(activeStance) + 1) % STANCE_CYCLE.length];

  const brushCountry =
    engine.activeTerritoryBrushCountryId !== null
      ? engine.grid.getCountry(engine.activeTerritoryBrushCountryId)
      : null;

  return (
    <>
      {/* SANDBOX TERRITORY BRUSH ACTIVE BAR */}
      {brushCountry && (
        <div className="fixed top-11 sm:top-14 left-1/2 -translate-x-1/2 z-25 max-w-[94vw] bg-[#090e17] border border-emerald-400/80 rounded-sm px-2.5 sm:px-3.5 py-1 sm:py-1.5 shadow-xl flex items-center gap-2 sm:gap-3 select-none">
          <Brush className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="text-[11px] sm:text-xs truncate">
            <span className="font-display font-bold uppercase text-emerald-300">Brush:</span>{' '}
            <span className="text-slate-100 font-semibold">{brushCountry.name}</span>{' '}
            <span className="hidden sm:inline text-slate-400">(Drag on land; Esc to exit)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              engine.activeTerritoryBrushCountryId = null;
              onRefresh();
            }}
            className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded-sm text-[10px] sm:text-[11px] font-display font-bold uppercase shrink-0 cursor-pointer"
          >
            Exit
          </button>
        </div>
      )}

      {/* FLEET / SUB / PLAN / KINETIC TARGETING BANNER */}
      {(engine.fleetMoveTargetingId || engine.subPatrolTargetingId || engine.kineticTargetingActive) && (
        <div className="fixed top-11 sm:top-14 left-1/2 -translate-x-1/2 z-25 max-w-[92vw] bg-[#090e17] border border-sky-400 rounded-sm px-3 py-1 sm:py-1.5 shadow-xl text-[10px] sm:text-xs font-display font-bold uppercase tracking-wider text-sky-200 text-center select-none">
          {engine.kineticTargetingActive
            ? 'RODS FROM GOD: Tap strike target on map'
            : engine.fleetMoveTargetingId
              ? 'FLEET COURSE: Tap ocean waters to steam Task Force'
              : 'SSBN PATROL: Tap ocean basin to station submarine'}
        </div>
      )}

      {/* UNIFIED LEFT COMMAND RAIL (icon rail on <sm mobile, full labels on >=sm) */}
      <nav
        className={`fixed left-1.5 sm:left-3 top-12 sm:top-15 z-20 flex flex-col gap-1 select-none max-h-[calc(100dvh-7.5rem)] sm:max-h-[calc(100dvh-8.5rem)] overflow-y-auto no-scrollbar pr-0.5 ${
          androidMode ? 'w-11 sm:w-36' : 'w-11 sm:w-36 md:w-40 2xl:w-44'
        }`}
      >
        {engine.events.pendingEvent && onOpenCrisis && (
          <button
            type="button"
            onClick={onOpenCrisis}
            title="Crisis Decision"
            className="h-9 sm:h-8 px-1.5 sm:px-2.5 flex items-center justify-center sm:justify-start gap-2 rounded-sm border border-amber-400 bg-amber-950 hover:bg-amber-900 text-amber-100 shadow-lg cursor-pointer shrink-0"
          >
            <AlertTriangle className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" />
            <span className="hidden sm:inline font-display text-xs font-bold tracking-wider uppercase truncate">
              Crisis Decision
            </span>
          </button>
        )}

        {railButtons.map((btn) => {
          const isOpen = activeModal === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              data-hud-btn={btn.id}
              title={btn.label}
              onClick={() => toggle(btn.id)}
              className={`h-9 sm:h-8 px-1.5 sm:px-2.5 flex items-center justify-center sm:justify-start gap-2 border text-left transition-colors cursor-pointer shrink-0 ${
                isOpen
                  ? 'hoi-btn-brass text-white'
                  : `hoi-btn ${btn.accent} text-slate-200`
              }`}
            >
              <span className="w-6 h-6 sm:w-5 sm:h-5 rounded-sm bg-[#0f1726] border border-slate-700/80 shrink-0 flex items-center justify-center">
                {btn.icon}
              </span>
              <span className="hidden sm:inline font-display text-xs font-bold tracking-wider uppercase truncate whitespace-nowrap">
                {btn.label}
              </span>
            </button>
          );
        })}

        {engine.customModConfig?.storyTheme === 'seven_hour_war' && (
          <button
            type="button"
            data-testid="free-city17-btn"
            onClick={() => {
              engine.claimFreeCity17Drop();
              onRefresh();
            }}
            className="h-7 sm:h-8 px-1.5 sm:px-2.5 flex items-center justify-center sm:justify-between gap-1.5 rounded-sm border border-cyan-400 bg-cyan-950/90 hover:bg-cyan-900 text-cyan-100 shadow-lg cursor-pointer shrink-0"
            title="Free City 17 Citadel / Lambda Supply & Division Drop ($0)"
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="hidden sm:inline font-display text-xs font-bold tracking-wider uppercase truncate">
                Free City 17
              </span>
            </span>
            <span className="hidden sm:inline font-mono-num text-[9.5px] font-bold text-amber-300 shrink-0">
              {engine.getFreeCity17CooldownDays() > 0
                ? `${engine.getFreeCity17CooldownDays()}d`
                : 'FREE'}
            </span>
          </button>
        )}

        {(engine.gameMode === 'sandbox' || engine.sandboxEnabled) && (
          <button
            type="button"
            title="Sandbox God"
            onClick={() => toggle('sandbox_mod')}
            className={`h-7 sm:h-8 px-1.5 sm:px-2.5 flex items-center justify-center sm:justify-start gap-2 rounded-sm border text-left transition-colors cursor-pointer shrink-0 ${
              activeModal === 'sandbox_mod'
                ? 'bg-emerald-950 border-emerald-400 text-white'
                : 'bg-[#090e17]/95 border-emerald-500/60 text-emerald-300 hover:bg-emerald-950/70'
            }`}
          >
            <span className="w-5 h-5 rounded-sm bg-emerald-950 border border-emerald-500/60 shrink-0 flex items-center justify-center">
              <Wrench className="w-3.5 h-3.5 text-emerald-400" />
            </span>
            <span className="hidden sm:inline font-display text-xs font-bold tracking-wider uppercase truncate whitespace-nowrap">
              Sandbox God
            </span>
          </button>
        )}
      </nav>

      {/* SELECTED FLEET QUICK COMMAND PANEL */}
      {selectedFleet && (
        <div className="fixed left-[54px] sm:left-40 md:left-46 bottom-20 sm:bottom-24 z-20 w-56 sm:w-72 max-w-[calc(100vw-4rem)] max-h-[42dvh] sm:max-h-[60dvh] hoi-panel border-sky-500/80 rounded-none flex flex-col overflow-hidden select-none">
          <div className="px-2.5 py-1.5 hoi-header flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Anchor className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="font-display text-xs font-bold uppercase text-sky-200 truncate">
                {selectedFleet.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                engine.selectedFleetId = null;
                onRefresh();
              }}
              className="text-xs text-slate-400 hover:text-white px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="p-2.5 space-y-2 text-[11px] overflow-y-auto flex-1 min-h-0">
            <div className="font-mono-num text-slate-200 tabular-nums">
              {formatFleetComposition(selectedFleet.composition)}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono-num tabular-nums text-slate-400">
              <span>HP {Math.round(selectedFleet.hp)}/{Math.round(selectedFleet.maxHp)}</span>
              <span className="text-sky-300 uppercase">{selectedFleet.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {NAVAL_MISSIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    engine.setFleetMission(selectedFleet.id, m.id);
                    onRefresh();
                  }}
                  className={`py-1 px-1.5 rounded-sm border font-display text-[10px] font-bold uppercase cursor-pointer ${
                    selectedFleet.mission === m.id
                      ? 'bg-sky-600/35 border-sky-400 text-sky-100'
                      : 'bg-[#0e1624] border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {m.id === 'ShoreBombardment' ? 'Bombard' : m.id}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-slate-400">
              Right-click sea waters to deploy fleet.
            </div>
          </div>
        </div>
      )}

      {/* SELECTED DIVISIONS PANEL (HOI4 Division Theater Roster) */}
      {selectedTroops.length > 0 && (
        <div
          data-testid="selected-divisions-panel"
          className="fixed left-[54px] sm:left-40 md:left-46 bottom-20 sm:bottom-24 z-20 w-52 sm:w-64 max-w-[calc(100vw-4rem)] max-h-[42dvh] sm:max-h-[60dvh] hoi-panel-brass rounded-none flex flex-col overflow-hidden select-none"
        >
          <div className="px-2.5 py-1.5 hoi-header flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <FlagSvg country={player} className="w-5 h-3.5" />
              <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-300 truncate">
                Divisions ({selectedTroops.length})
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const g = engine.createArmyGroupFromSelection();
                  if (g) setFocusedGroupId(g.id);
                  onRefresh();
                }}
                className="px-1.5 py-0.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-sm font-display text-[10px] font-bold uppercase cursor-pointer"
              >
                Group
              </button>
              <button
                type="button"
                aria-label="Clear selected divisions"
                onClick={() => {
                  engine.clearTroopSelection();
                  onRefresh();
                }}
                className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-sm text-[10px] cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
          <div className="max-h-36 overflow-y-auto divide-y divide-slate-800/80">
            {selectedTroops.slice(0, 14).map((u, idx) => {
              const orgPct = Math.max(0, Math.min(100, Math.round((u.organization / 75) * 100)));
              const hpPct = Math.max(0, Math.min(100, Math.round((u.health / Math.max(1, u.maxHealth)) * 100)));
              const statusLabel = u.isAtSea
                ? 'CONVOY'
                : u.state === TroopState.Combat
                  ? 'COMBAT'
                  : u.state === TroopState.Moving
                    ? 'MARCH'
                    : u.isGuardingBorder
                      ? 'GUARD'
                      : 'READY';
              const statusCls =
                u.state === TroopState.Combat
                  ? 'text-rose-400'
                  : u.isAtSea
                    ? 'text-sky-400'
                    : u.state === TroopState.Moving
                      ? 'text-amber-300'
                      : 'text-emerald-400';
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    engine.selectTroopIds([u.id]);
                    onRefresh();
                  }}
                  className="w-full px-2.5 py-1.5 flex items-center gap-2 hover:bg-slate-800/75 text-left cursor-pointer"
                >
                  <Hoi4NatoSymbol
                    divisionType={u.divisionType}
                    isAtSea={u.isAtSea}
                    className="w-6 h-4 text-emerald-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display text-[11px] font-bold uppercase text-slate-100 truncate">
                        {idx + 1}. {u.divisionType}
                      </span>
                      <span className={`font-mono-num text-[9px] font-bold ${statusCls}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      <div className="h-1 bg-slate-900 rounded-none overflow-hidden" title={`Organization ${orgPct}%`}>
                        <div className="h-full bg-emerald-400" style={{ width: `${orgPct}%` }} />
                      </div>
                      <div className="h-1 bg-slate-900 rounded-none overflow-hidden" title={`Strength ${hpPct}%`}>
                        <div className="h-full bg-amber-400" style={{ width: `${hpPct}%` }} />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
            {selectedTroops.length > 14 && (
              <div className="px-2.5 py-1 text-[10px] text-slate-400 text-center">
                +{selectedTroops.length - 14} more divisions selected
              </div>
            )}
          </div>
          <div className="px-2.5 py-1.5 bg-[#070b12] border-t border-slate-800 space-y-1.5">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => {
                  engine.sendTroopsToBorder(
                    selectedTroops.map((u) => u.id),
                    inspected ? inspected.id : -2
                  );
                  onRefresh();
                }}
                className="flex-1 py-1 px-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-sm font-display text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer"
              >
                <MapPin className="w-3 h-3" />
                {inspected ? `Border: ${inspected.name.slice(0, 10)}` : 'Send to Border'}
              </button>
              <button
                type="button"
                title="Halt Selected Divisions"
                onClick={() => {
                  engine.haltTroops(selectedTroops.map((u) => u.id));
                  onRefresh();
                }}
                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 rounded-sm font-display text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-2.5 h-2.5" /> Halt
              </button>
            </div>
            <div className="text-[10px] text-slate-400">
              Right-click map to march or invade.
            </div>
          </div>
        </div>
      )}

      {/* TWO-TIER BOTTOM-CENTER ARMY THEATER BAR (Compacted cleanly on mobile) */}
      <div
        data-testid="hoi4-command-bar"
        className="fixed bottom-1.5 sm:bottom-2.5 left-[54px] right-1.5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-20 flex flex-col items-stretch sm:items-center gap-1 sm:max-w-[70vw] 2xl:max-w-[1260px] select-none"
      >
        {engine.grid.blankWorld && (
          <div className="flex items-center gap-1.5 sm:gap-2 hoi-panel px-2 sm:px-3 py-0.5 sm:py-1 rounded-none text-[9.5px] sm:text-[11px] overflow-x-auto no-scrollbar">
            <span className="font-mono-num text-emerald-300 font-bold tabular-nums whitespace-nowrap">
              FRONTIER: {Math.floor(engine.territoryExpansionCharge.get(player.id) ?? 0)}%
            </span>
            <button
              type="button"
              data-testid="expand-territory-btn"
              disabled={(engine.territoryExpansionCharge.get(player.id) ?? 0) < 15}
              onClick={() => {
                engine.expandTerritory(player.id);
                onRefresh();
              }}
              className="px-1.5 sm:px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-display font-bold uppercase tracking-wider shrink-0 cursor-pointer"
            >
              <span className="sm:hidden">Expand</span>
              <span className="hidden sm:inline">Expand Territory (E)</span>
            </button>
          </div>
        )}
        <div className="flex flex-nowrap md:flex-wrap items-center justify-start md:justify-center gap-0.5 sm:gap-1 max-w-full overflow-x-auto no-scrollbar hoi-panel-brass rounded-none px-1 sm:px-2 py-0.5 sm:py-1">
          <button
            type="button"
            title="Frontline: Assign Army along neighbor or all borders"
            onClick={() => {
              const g = ensureActiveGroup();
              if (!g) return;
              engine.planTargetingMode = null;
              engine.setArmyGroupTask(g.id, GroupTask.BorderPatrol, inspected ? inspected.id : -2);
              onRefresh();
            }}
            className={`px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm border text-[9.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              activeGroup?.task === GroupTask.BorderPatrol
                ? 'bg-emerald-600/35 border-emerald-400 text-emerald-200'
                : 'bg-[#101725] hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400" />
            <span className="sm:hidden">Front</span>
            <span className="hidden sm:inline">Frontline</span>
          </button>

          <button
            type="button"
            title="Defense Line: Click friendly territory on map to build fortified line"
            onClick={() => {
              const g = ensureActiveGroup();
              if (!g) return;
              engine.activeBuildMode = BuildKind.None;
              engine.nuclearTargetingActive = false;
              engine.airStrikeTargetingActive = false;
              engine.planTargetingMode =
                engine.planTargetingMode?.kind === 'defense'
                  ? null
                  : { kind: 'defense', groupId: g.id };
              onRefresh();
            }}
            className={`px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm border text-[9.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              engine.planTargetingMode?.kind === 'defense' || activeGroup?.task === GroupTask.FallbackLine
                ? 'bg-cyan-600/35 border-cyan-400 text-cyan-200'
                : 'bg-[#101725] hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <ShieldAlert className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-400" />
            <span className="sm:hidden">Def</span>
            <span className="hidden sm:inline">Defense</span>
          </button>

          <button
            type="button"
            title="Offensive Line: Click target nation on map to plot spearhead"
            onClick={() => {
              const g = ensureActiveGroup();
              if (!g) return;
              engine.activeBuildMode = BuildKind.None;
              engine.nuclearTargetingActive = false;
              engine.airStrikeTargetingActive = false;
              engine.planTargetingMode =
                engine.planTargetingMode?.kind === 'offense'
                  ? null
                  : { kind: 'offense', groupId: g.id };
              onRefresh();
            }}
            className={`px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm border text-[9.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              engine.planTargetingMode?.kind === 'offense' || activeGroup?.task === GroupTask.OffensiveLine
                ? 'bg-amber-600/35 border-amber-400 text-amber-200'
                : 'bg-[#101725] hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <Crosshair className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
            <span className="sm:hidden">Push</span>
            <span className="hidden sm:inline">Spearhead</span>
          </button>

          <button
            type="button"
            title="Garrison Cities & Ports"
            onClick={() => {
              const g = ensureActiveGroup();
              if (!g) return;
              engine.planTargetingMode = null;
              engine.setArmyGroupTask(g.id, GroupTask.Garrison);
              onRefresh();
            }}
            className={`px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm border text-[9.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              activeGroup?.task === GroupTask.Garrison
                ? 'bg-sky-600/35 border-sky-400 text-sky-200'
                : 'bg-[#101725] hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-400" />
            <span className="sm:hidden">Gar</span>
            <span className="hidden sm:inline">Garrison</span>
          </button>

          <button
            type="button"
            title="Naval Invasion: Amphibious assault across sea lanes"
            onClick={() => {
              const g = ensureActiveGroup();
              if (!g) return;
              const target =
                engine.selectedCountryId !== null && engine.selectedCountryId !== player.id
                  ? engine.selectedCountryId
                  : -1;
              engine.planTargetingMode = null;
              engine.setArmyGroupTask(g.id, GroupTask.NavalInvade, target);
              onRefresh();
            }}
            className={`px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm border text-[9.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              activeGroup?.task === GroupTask.NavalInvade
                ? 'bg-indigo-600/35 border-indigo-400 text-indigo-200'
                : 'bg-[#101725] hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <Anchor className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-indigo-300" />
            <span className="sm:hidden">Naval</span>
            <span className="hidden sm:inline">Naval Invade</span>
          </button>

          <div className="w-px h-4 sm:h-5 bg-slate-700 mx-0.5" />

          <button
            type="button"
            title="Execute Battleplan"
            onClick={() => {
              const g = ensureActiveGroup();
              if (!g) return;
              engine.executeFrontlinePush(g.id);
              onRefresh();
            }}
            className="px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/70 text-white text-[9.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Play className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            <span className="sm:hidden">Go</span>
            <span className="hidden sm:inline">Execute</span>
          </button>

          <button
            type="button"
            title="Halt Active Plan"
            onClick={() => {
              const g = activeGroup;
              if (g) {
                engine.setArmyGroupTask(g.id, GroupTask.None);
              } else if (selectedTroops.length > 0) {
                engine.haltTroops(selectedTroops.map((u) => u.id));
              }
              engine.planTargetingMode = null;
              onRefresh();
            }}
            className="px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm bg-[#162030] hover:bg-slate-700 border border-slate-600 text-slate-200 text-[9.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Square className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            <span>Halt</span>
          </button>

          <div className="w-px h-4 sm:h-5 bg-slate-700 mx-0.5" />

          <button
            type="button"
            title="Force Attack ($80M, 14d): +40% Attack Breakthrough"
            onClick={() => {
              const g = ensureActiveGroup();
              if (!g) return;
              engine.activateForceAttack(g.id);
              onRefresh();
            }}
            className={`px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm border text-[9.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              activeForceDays > 0
                ? 'bg-rose-600/45 border-rose-400 text-rose-100'
                : 'bg-rose-950/60 hover:bg-rose-900/70 border-rose-700/70 text-rose-200'
            }`}
          >
            <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-400" />
            <span className="sm:hidden">{activeForceDays > 0 ? `${activeForceDays}d` : 'FA'}</span>
            <span className="hidden sm:inline">{activeForceDays > 0 ? `Force ${activeForceDays}d` : 'Force Atk'}</span>
          </button>

          <button
            type="button"
            title="Last Stand ($80M, 14d): +45% Defense"
            onClick={() => {
              const g = ensureActiveGroup();
              if (!g) return;
              engine.activateLastStand(g.id);
              onRefresh();
            }}
            className={`px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm border text-[9.5px] sm:text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              activeStandDays > 0
                ? 'bg-amber-600/45 border-amber-300 text-amber-100'
                : 'bg-amber-950/60 hover:bg-amber-900/70 border-amber-700/70 text-amber-200'
            }`}
          >
            <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
            <span className="sm:hidden">{activeStandDays > 0 ? `${activeStandDays}d` : 'LS'}</span>
            <span className="hidden sm:inline">{activeStandDays > 0 ? `Stand ${activeStandDays}d` : 'Last Stand'}</span>
          </button>

          {activeGroup && (
            <button
              type="button"
              title={`Cycle Execution Stance (${activeStance})`}
              onClick={() => {
                engine.setArmyGroupStance(activeGroup.id, nextActiveStance);
                onRefresh();
              }}
              className="px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-sm bg-[#101725] hover:bg-slate-800 border border-slate-600 font-mono-num text-[9px] sm:text-[10px] font-bold uppercase text-amber-300 whitespace-nowrap cursor-pointer"
            >
              {activeStance}
            </button>
          )}
        </div>

        {/* Tier 2: Army Groups */}
        <div className="flex items-center gap-1 sm:gap-1.5 max-w-full overflow-x-auto no-scrollbar hoi-panel rounded-none px-1 sm:px-2 py-0.5 sm:py-1">
          <button
            type="button"
            onClick={() => {
              engine.selectAllPlayerTroops();
              onRefresh();
            }}
            className="px-1.5 py-0.5 sm:px-2 sm:py-1 bg-[#162030] hover:bg-slate-700 border border-slate-600 text-slate-100 rounded-sm font-display text-[10px] sm:text-xs font-bold uppercase tracking-wider shrink-0 whitespace-nowrap cursor-pointer"
          >
            <span className="sm:hidden">All</span>
            <span className="hidden sm:inline">Select All</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const g = engine.createArmyGroupFromSelection();
              if (g) setFocusedGroupId(g.id);
              onRefresh();
            }}
            className="px-1.5 py-0.5 sm:px-2.5 sm:py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-sm font-display text-[10px] sm:text-xs font-bold uppercase tracking-wider flex items-center gap-0.5 sm:gap-1 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span className="sm:hidden">Army{selectedTroops.length > 0 ? `(${selectedTroops.length})` : ''}</span>
            <span className="hidden sm:inline">New Army {selectedTroops.length > 0 ? `(${selectedTroops.length})` : ''}</span>
          </button>

          {playerGroups.length === 0 ? (
            <span className="hidden sm:inline text-[11px] text-slate-400 px-2 whitespace-nowrap">
              Drag-select divisions or click an order above to form an Army Theater.
            </span>
          ) : (
            playerGroups.map((grp) => {
              const isActive = activeGroup?.id === grp.id;
              const fa = Math.ceil(grp.forceAttackDays ?? 0);
              const ls = Math.ceil(grp.lastStandDays ?? 0);
              return (
                <div
                  key={grp.id}
                  className={`flex items-center gap-1 sm:gap-1.5 border rounded-sm px-1.5 py-0.5 sm:px-2 sm:py-1 shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[#192435] border-amber-400'
                      : 'bg-[#0e1522] border-slate-700 hover:border-slate-500'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedGroupId(grp.id);
                      engine.selectArmyGroup(grp.id);
                      onRefresh();
                    }}
                    className="text-left cursor-pointer pr-0.5 sm:pr-1"
                  >
                    <div className="font-display text-[10px] sm:text-xs font-bold uppercase text-slate-100 leading-tight flex items-center gap-1 tabular-nums">
                      <span>{grp.name}</span>
                      <span className="font-mono-num text-amber-300">({grp.troopIds.length})</span>
                      {grp.prepBonus > 0 && (
                        <span className="hidden sm:inline font-mono-num text-[10px] text-emerald-300">
                          +{Math.round(grp.prepBonus)}%
                        </span>
                      )}
                      {fa > 0 && (
                        <span className="px-1 bg-rose-900 text-rose-200 font-mono-num text-[8.5px] sm:text-[9px] rounded-sm">
                          FA {fa}d
                        </span>
                      )}
                      {ls > 0 && (
                        <span className="px-1 bg-amber-900 text-amber-200 font-mono-num text-[8.5px] sm:text-[9px] rounded-sm">
                          LS {ls}d
                        </span>
                      )}
                    </div>
                    <div className="hidden sm:block text-[10px] text-slate-400 leading-tight">
                      {grp.general ? `${grp.general.name} ★${grp.general.skillLevel}` : 'No General'} &bull; {grp.planStatus}
                    </div>
                  </button>
                  <button
                    type="button"
                    title="Disband Army Group"
                    onClick={() => {
                      engine.disbandArmyGroup(grp.id);
                      onRefresh();
                    }}
                    className="p-0.5 sm:p-1 bg-slate-800 hover:bg-slate-700 rounded-sm text-slate-400 cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* FOREIGN NATION INSPECTOR CARD (Top-Right on mobile, Bottom-Right on md+) */}
      {inspected && inspected.pixelCount > 0 && (
        <div className="fixed right-1.5 sm:right-3 top-12 sm:top-14 md:top-auto md:bottom-3 z-20 w-56 sm:w-72 2xl:w-80 max-w-[calc(100vw-4rem)] max-h-[42dvh] md:max-h-[82dvh] hoi-panel-brass rounded-none flex flex-col overflow-hidden select-none">
          <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 hoi-header flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <FlagSvg country={inspected} className="w-6 h-4 sm:w-7 sm:h-4 shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-bold uppercase text-slate-100 truncate">
                  {inspected.name}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {inspected.isRoguePmc
                    ? 'Rogue PMC Mutiny'
                    : inspected.isOccupationZone
                      ? 'NATO Temporary Occupation'
                      : inspected.isNatoMandate
                        ? 'NATO Transitional Mandate'
                        : inspected.isUnForce
                          ? 'United Nations Peacekeepers'
                          : inspectedAlliance
                            ? inspectedAlliance.name
                            : 'Independent'}{' '}
                  &bull;{' '}
                  {isAtWarWithInspected ? (
                    <span className="text-rose-400 font-semibold">AT WAR</span>
                  ) : hasNapWithInspected ? (
                    <span className="text-emerald-400">NAP Active</span>
                  ) : (
                    'Neutral'
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                engine.selectedCountryId = player.id;
                onRefresh();
              }}
              className="text-xs text-slate-400 hover:text-white px-1 cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>
          <div className="p-2.5 sm:p-3 space-y-2 text-xs overflow-y-auto flex-1 min-h-0">
            <div className="px-2 py-1.5 bg-[#0e1624] border border-slate-800 rounded-sm">
              <LeaderPortraitBadge
                countryId={inspected.id}
                countryName={inspected.name}
                year={engine.customYearOverride ?? engine.scenario.year}
                storyTheme={engine.customModConfig?.storyTheme}
                isAiTechnocracy={engine.aiTechnocracyCountries.has(inspected.id)}
                accentRgb={inspected.colorRgb}
                size="sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 font-mono-num text-[11px] tabular-nums">
              <div className="bg-[#0e1624] px-1.5 py-1 rounded-sm">
                <span className="text-slate-400">GDP </span>
                <span className="text-emerald-300">${inspected.gdpBillions}B</span>
              </div>
              <div className="bg-[#0e1624] px-1.5 py-1 rounded-sm">
                <span className="text-slate-400">DIV </span>
                <span className="text-amber-300">
                  {inspectedIntel && inspectedIntel.intelLevel >= 30 ? inspectedTroopCount : `~${inspectedTroopCount}`}
                </span>
              </div>
              <div className="bg-[#0e1624] px-1.5 py-1 rounded-sm">
                <span className="text-slate-400">REL </span>
                <span className={inspectedRelation >= 15 ? 'text-emerald-300' : inspectedRelation <= -20 ? 'text-rose-400' : 'text-slate-200'}>
                  {inspectedRelation > 0 ? `+${inspectedRelation}` : inspectedRelation}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {!isAtWarWithInspected ? (
                <button
                  type="button"
                  onClick={() => {
                    engine.declareWar(inspected.id);
                    onRefresh();
                  }}
                  className="py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-display font-bold uppercase tracking-wider rounded-sm cursor-pointer"
                >
                  Declare War
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    engine.offerPeace(inspected.id);
                    onRefresh();
                  }}
                  className="py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold uppercase tracking-wider rounded-sm cursor-pointer"
                >
                  Offer Peace
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenModal('intel')}
                className="py-1.5 bg-[#121c2c] hover:bg-slate-800 border border-slate-600 text-cyan-300 font-display font-bold uppercase tracking-wider rounded-sm cursor-pointer"
              >
                Espionage
              </button>
            </div>

            {isAtWarWithInspected && engine.isNatoMember(player.id) && !engine.isNatoMember(inspected.id) && (
              <button
                type="button"
                data-testid="call-nato-allies-btn"
                onClick={() => {
                  engine.callNatoAllies(inspected.id);
                  onRefresh();
                }}
                className="w-full py-1.5 hoi-btn-nato font-display font-bold uppercase tracking-wider rounded-none flex items-center justify-center gap-2 cursor-pointer"
              >
                <img src={NATO_FLAG_URL} alt="NATO" className="w-5 h-3.5 object-cover border border-sky-200/70" />
                <span>Invoke Article 5 (Call NATO)</span>
              </button>
            )}

            {inspected.isOccupationZone && (
              <div className="hoi-well px-2.5 py-1.5 flex items-center gap-2 border-sky-500/40 text-[10px] text-sky-200">
                <img src={NATO_FLAG_URL} alt="NATO" className="w-5 h-3.5 object-cover shrink-0" />
                <span>Conquered NATO sectors consolidate here until enemy capitulation.</span>
              </div>
            )}

            {inspected.isUnForce && (
              <div className="hoi-well px-2.5 py-1.5 flex items-center gap-2 border-sky-400/40 text-[10px] text-sky-200">
                <img src={UN_FLAG_URL} alt="UN" className="w-5 h-3.5 object-cover shrink-0" />
                <span>UN Security Council peacekeeping buffer zone.</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                engine.sendSelectionToBorder(inspected.id);
                onRefresh();
              }}
              className="w-full py-1.5 bg-emerald-700 hover:bg-emerald-600 border border-emerald-500/70 text-white font-display font-bold uppercase tracking-wider rounded-none flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" /> Send Troops to Border
            </button>

            {!isAtWarWithInspected && (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={hasNapWithInspected}
                    onClick={() => {
                      engine.signNonAggressionPact(inspected.id);
                      onRefresh();
                    }}
                    className={`py-1 px-2 rounded-sm border font-display text-[11px] font-bold uppercase flex items-center justify-center gap-1 ${
                      hasNapWithInspected
                        ? 'bg-emerald-950/60 border-emerald-700 text-emerald-400 cursor-default'
                        : 'bg-[#121c2c] hover:bg-slate-800 border-slate-600 text-slate-200 cursor-pointer'
                    }`}
                  >
                    <Handshake className="w-3 h-3" /> {hasNapWithInspected ? 'NAP Signed' : 'Sign NAP'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.inviteCountryToAlliance(inspected.id);
                      onRefresh();
                    }}
                    className="py-1 px-2 bg-sky-700/80 hover:bg-sky-600 border border-sky-500/60 rounded-sm font-display text-[11px] font-bold uppercase text-white cursor-pointer"
                  >
                    {engine.alliances.areAllied(player.id, inspected.id) ? 'Allied' : 'Invite Alliance'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      engine.improveRelations(inspected.id);
                      onRefresh();
                    }}
                    className="py-1 px-2 bg-[#121c2c] hover:bg-slate-800 border border-slate-600 rounded-sm font-display text-[10px] font-bold uppercase text-sky-200 cursor-pointer"
                  >
                    Improve Rel (15 PP)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.toggleGuarantee(inspected.id);
                      onRefresh();
                    }}
                    className={`py-1 px-2 rounded-sm border font-display text-[10px] font-bold uppercase cursor-pointer ${
                      isGuaranteeingInspected
                        ? 'bg-amber-600/35 border-amber-400 text-amber-200'
                        : 'bg-[#121c2c] hover:bg-slate-800 border-slate-600 text-slate-200'
                    }`}
                  >
                    {isGuaranteeingInspected ? 'Guaranteed' : 'Guarantee'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.sendLendLease(inspected.id);
                      onRefresh();
                    }}
                    className="py-1 px-2 bg-[#121c2c] hover:bg-slate-800 border border-slate-600 rounded-sm font-display text-[10px] font-bold uppercase text-emerald-300 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Package className="w-3 h-3" /> Lend-Lease
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.toggleEmbargo(inspected.id);
                      onRefresh();
                    }}
                    className={`py-1 px-2 rounded-sm border font-display text-[10px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer ${
                      isEmbargoedInspected
                        ? 'bg-rose-700/50 border-rose-400 text-rose-100'
                        : 'bg-[#121c2c] hover:bg-slate-800 border-slate-600 text-slate-200'
                    }`}
                  >
                    <Ban className="w-3 h-3" /> {isEmbargoedInspected ? 'Embargoed' : 'Embargo'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="buy-territory-btn"
                    onClick={() => {
                      engine.proposeTerritoryPurchase(inspected.id);
                      onRefresh();
                    }}
                    className="py-1 px-2 bg-amber-950/70 hover:bg-amber-900/80 border border-amber-500/60 text-amber-200 font-display text-[10px] font-bold uppercase tracking-wider rounded-sm cursor-pointer"
                  >
                    Buy Land ($800M)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.demandSubjugation(inspected.id);
                      onRefresh();
                    }}
                    className="py-1 px-2 bg-purple-950/70 hover:bg-purple-900/80 border border-purple-500/60 text-purple-200 font-display text-[10px] font-bold uppercase tracking-wider rounded-sm cursor-pointer"
                  >
                    Subjugate (45 PP)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    data-testid="inspector-influence-btn"
                    onClick={() => (onOpenInfluence ? onOpenInfluence(inspected.id) : onOpenModal('influence'))}
                    className="py-1 px-2 bg-[#161a2e] hover:bg-[#1f2642] border border-amber-400/60 text-amber-200 font-display text-[10px] font-bold uppercase tracking-wider rounded-sm cursor-pointer"
                  >
                    Influence &amp; Arms
                  </button>
                  <button
                    type="button"
                    data-testid="inspector-diplo-web-btn"
                    onClick={() => (onOpenDiplomacy ? onOpenDiplomacy(inspected.id) : onOpenModal('supreme'))}
                    className="py-1 px-2 bg-[#101c2c] hover:bg-slate-800 border border-sky-400/60 text-sky-200 font-display text-[10px] font-bold uppercase tracking-wider rounded-sm cursor-pointer"
                  >
                    Diplo Matrix
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};
