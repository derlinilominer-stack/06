import React, { useState } from 'react';
import { Anchor, Crosshair, Hammer, Navigation, Plane, Train, X } from 'lucide-react';
import { BUILD_COSTS } from '../sim/economyAndIndustry';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import {
  computeFleetStats,
  formatFleetComposition,
  NAVAL_MISSIONS,
  SHIP_CLASS_LIST,
  SHIP_CLASS_SPECS,
} from '../sim/navalSystem';
import { BuildKind } from '../sim/types';

interface SidePanelProps {
  engine: GrandStrategyEngine;
  onClose: () => void;
  onRefresh: () => void;
}

export const ConstructionDrawer: React.FC<SidePanelProps> = ({ engine, onClose, onRefresh }) => {
  const player = engine.getPlayerCountry();
  const ownedCities = player ? engine.cities.filter((c) => c.countryId === player.id) : [];
  const [cityAId, setCityAId] = useState<string>(ownedCities[0]?.id ?? '');
  const [cityBId, setCityBId] = useState<string>(ownedCities[1]?.id ?? ownedCities[0]?.id ?? '');

  if (!player) return null;

  const kinds: Array<Exclude<BuildKind, BuildKind.None>> = [
    BuildKind.CivFactory,
    BuildKind.MilFactory,
    BuildKind.Dockyard,
    BuildKind.SyntheticRefinery,
    BuildKind.Infrastructure,
    BuildKind.Railway,
    BuildKind.Spaceport,
    BuildKind.Turret,
    BuildKind.Radar,
    BuildKind.Bunker,
    BuildKind.Bank,
    BuildKind.ADF,
    BuildKind.Airbase,
    BuildKind.Silo,
    BuildKind.ResearchLab,
    BuildKind.ResearchFacility,
  ];

  const econLaw = engine.laws.getEconomySpec(player.id);
  const tradeLaw = engine.laws.getTradeSpec(player.id);
  const lines = engine.production.linesByCountry.get(player.id) ?? [];
  const resSnap = engine.resources.getSnapshot(player.id, engine.buildings, lines, tradeLaw.exportRatio);
  const { consumerCivs, freeCivs, effectiveTotal } = engine.construction.getAvailableCivs(
    player.civilianFactories,
    econLaw.consumerGoodsRatio,
    resSnap.civsSpentOnImports,
    resSnap.civsEarnedFromExports
  );
  const queue = engine.construction.getQueue(player.id);
  const activeRailA = ownedCities.find((c) => c.id === cityAId)?.id ?? ownedCities[0]?.id ?? '';
  const activeRailB =
    ownedCities.find((c) => c.id === cityBId && c.id !== activeRailA)?.id ??
    ownedCities.find((c) => c.id !== activeRailA)?.id ??
    '';

  return (
    <div className="fixed left-12 right-1.5 sm:right-auto sm:left-40 md:left-46 top-11 sm:top-15 z-25 sm:w-96 max-w-[calc(100vw-3.5rem)] bg-[#0a1019] border border-emerald-500/60 rounded-sm shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-7.5rem)] sm:max-h-[82vh]">
      <div className="px-3.5 py-2.5 bg-[#0e1726] border-b border-slate-700 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Hammer className="w-4 h-4 text-emerald-400" />
          <h3 className="font-display text-base font-bold uppercase tracking-wider text-slate-100">
            Construction &amp; Railway Corps
          </h3>
        </div>
        <button
          type="button"
          onClick={() => {
            engine.activeBuildMode = BuildKind.None;
            onClose();
          }}
          className="text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Civilian Factory Allocation */}
      <div className="px-3 py-2 bg-[#070b12] border-b border-slate-800 flex items-center justify-between text-[11px] font-mono-num tabular-nums shrink-0">
        <span className="text-slate-300">
          Free Civs: <strong className="text-emerald-400">{freeCivs}</strong> / {effectiveTotal}
        </span>
        <span className="text-slate-400">
          Consumer: {consumerCivs} &bull; Trade: {resSnap.civsSpentOnImports}
        </span>
      </div>

      <div className="p-3 space-y-2.5 overflow-y-auto">
        {engine.activeBuildMode !== BuildKind.None && (
          <div className="p-2 bg-emerald-950/75 border border-emerald-400/70 rounded-sm text-[11px] text-emerald-200 flex items-center justify-between">
            <span>Click inside green-bordered territory to place {BUILD_COSTS[engine.activeBuildMode].label}.</span>
            <button
              type="button"
              onClick={() => {
                engine.activeBuildMode = BuildKind.None;
                onRefresh();
              }}
              className="ml-2 underline font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Strategic Inter-City Railway Builder */}
        {ownedCities.length >= 2 && (
          <div className="bg-[#0e1624] border border-sky-500/45 rounded-sm p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <Train className="w-3.5 h-3.5 text-amber-400" /> Trunk Railway Corridor
              </span>
              <span className="font-mono-num text-[10px] text-emerald-400">$280M</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <select
                value={activeRailA}
                onChange={(e) => setCityAId(e.target.value)}
                className="bg-[#070b12] border border-slate-700 rounded-sm px-1.5 py-1 text-slate-100"
              >
                {ownedCities.map((ct) => (
                  <option key={ct.id} value={ct.id}>
                    {ct.name}
                  </option>
                ))}
              </select>
              <select
                value={activeRailB}
                onChange={(e) => setCityBId(e.target.value)}
                className="bg-[#070b12] border border-slate-700 rounded-sm px-1.5 py-1 text-slate-100"
              >
                {ownedCities
                  .filter((ct) => ct.id !== activeRailA)
                  .map((ct) => (
                    <option key={ct.id} value={ct.id}>
                      {ct.name}
                    </option>
                  ))}
              </select>
            </div>
            <button
              type="button"
              disabled={!activeRailA || !activeRailB || activeRailA === activeRailB}
              onClick={() => {
                engine.buildRailway(activeRailA, activeRailB);
                onRefresh();
              }}
              className="w-full py-1.5 bg-sky-700 hover:bg-sky-600 disabled:bg-slate-800 text-white rounded-sm font-display text-[11px] font-bold uppercase tracking-wider cursor-pointer"
            >
              Construct / Upgrade Trunk Rail
            </button>
          </div>
        )}

        {/* Active Construction Queue */}
        {queue.length > 0 && (
          <div className="bg-[#0e1624] border border-amber-500/45 rounded-sm p-2 space-y-1.5">
            <div className="text-[10px] font-display font-bold uppercase tracking-wider text-amber-300">
              Active Queue ({queue.length})
            </div>
            {queue.map((item, idx) => (
              <div key={item.id} className="bg-[#070b12] border border-slate-800 px-2 py-1.5 rounded-sm space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-100 truncate">
                    {idx + 1}. {item.label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="font-mono-num text-amber-300 text-[10px] mr-1 tabular-nums">
                      {Math.round(item.progress * 100)}%
                    </span>
                    {idx > 0 && (
                      <button
                        type="button"
                        title="Move to Top of Queue"
                        onClick={() => {
                          engine.prioritizeConstruction(item.id);
                          onRefresh();
                        }}
                        className="px-1 py-0.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm text-[10px] text-sky-300 cursor-pointer"
                      >
                        ↑
                      </button>
                    )}
                    <button
                      type="button"
                      title="Cancel Construction (75% Refund)"
                      onClick={() => {
                        engine.cancelConstruction(item.id);
                        onRefresh();
                      }}
                      className="px-1 py-0.5 bg-slate-800 hover:bg-rose-900 border border-slate-600 rounded-sm text-[10px] text-rose-300 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <div className="h-1 bg-slate-950 overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${Math.round(item.progress * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Building Catalog */}
        {kinds.map((k) => {
          const cfg = BUILD_COSTS[k];
          const count = engine.buildings.filter((b) => b.ownerCountryId === player.id && b.kind === k).length;
          const active = engine.activeBuildMode === k;
          const canAfford = player.treasury >= cfg.cost || engine.sandboxEnabled;
          return (
            <button
              key={k}
              type="button"
              data-build-kind={k}
              onClick={() => {
                engine.nuclearTargetingActive = false;
                engine.airStrikeTargetingActive = false;
                engine.activeTerritoryBrushCountryId = null;
                engine.activeBuildMode = active ? BuildKind.None : k;
                onRefresh();
              }}
              className={`w-full p-2 text-left rounded-sm border transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-500/20 border-emerald-400 text-white'
                  : 'bg-[#0e1624] border-slate-700 hover:border-slate-500 text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-sm font-bold uppercase truncate">
                  {cfg.label} ({count})
                </span>
                <span className={`font-mono-num text-[11px] font-semibold shrink-0 tabular-nums ${canAfford ? 'text-emerald-400' : 'text-rose-400'}`}>
                  ${Math.round(cfg.cost / 1e6)}M &bull; {cfg.civCost}d
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{cfg.desc}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const AirforceModal: React.FC<SidePanelProps> = ({ engine, onClose, onRefresh }) => {
  const player = engine.getPlayerCountry();
  if (!player) return null;

  const airbases = engine.buildings.filter((b) => b.ownerCountryId === player.id && b.kind === BuildKind.Airbase);
  const readyBases = airbases.filter((b) => (b.aircraftCount ?? 0) > 0 && (b.airStrikeCooldown ?? 0) <= 0);

  const wings = [
    { unitClass: 'Fighter' as const, mission: 'AirSuperiority' as const, label: 'Interceptor Wing', role: 'Air Superiority • Shoots down enemy sorties' },
    { unitClass: 'CAS' as const, mission: 'GroundSupport' as const, label: 'CAS Strike Wing', role: 'Ground Support • Heavy anti-armor & org shock' },
    { unitClass: 'Bomber' as const, mission: 'StrategicStrike' as const, label: 'Heavy Bomber Wing', role: 'Strategic Strike • Damages bases & industry' },
    { unitClass: 'ReconDrone' as const, mission: 'Recon' as const, label: 'UAV Recon Wing', role: 'Deep Recon • Clears Fog of War for 45 days' },
  ];

  return (
    <div className="fixed left-12 right-1.5 sm:right-auto sm:left-40 md:left-46 top-11 sm:top-15 z-25 sm:w-84 max-w-[calc(100vw-3.5rem)] max-h-[calc(100dvh-7.5rem)] sm:max-h-[82vh] bg-[#0a1019] border border-sky-500/60 rounded-sm shadow-2xl overflow-hidden flex flex-col">
      <div className="px-3.5 py-2.5 bg-[#0e1726] border-b border-slate-700 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Plane className="w-4 h-4 text-sky-400" />
          <h3 className="font-display text-base font-bold uppercase tracking-wider text-slate-100">
            Airforce Command
          </h3>
        </div>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3.5 space-y-3 text-xs overflow-y-auto flex-1 min-h-0">
        <div className="grid grid-cols-2 gap-2 font-mono-num tabular-nums">
          <div className="bg-[#0e1624] p-2 rounded-sm border border-slate-800">
            <div className="text-[10px] text-slate-400">AIRBASES</div>
            <div className="text-sm font-bold text-slate-100">{airbases.length}</div>
          </div>
          <div className="bg-[#0e1624] p-2 rounded-sm border border-slate-800">
            <div className="text-[10px] text-slate-400">READY WINGS</div>
            <div className="text-sm font-bold text-sky-300">{readyBases.length}</div>
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-[10px] font-display font-bold uppercase tracking-wider text-slate-400">
            Select Squadron &amp; Sortie Mission
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {wings.map((w) => {
              const selected = engine.selectedAirUnitClass === w.unitClass;
              return (
                <button
                  key={w.unitClass}
                  type="button"
                  onClick={() => {
                    engine.selectedAirUnitClass = w.unitClass;
                    engine.selectedAirMission = w.mission;
                    onRefresh();
                  }}
                  className={`p-2 text-left rounded-sm border cursor-pointer transition-colors ${
                    selected
                      ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                      : 'bg-[#0e1624] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold uppercase text-[11px]">{w.label}</span>
                    <span className="text-[10px] font-mono-num text-amber-300">{w.mission}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{w.role}</div>
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          disabled={readyBases.length === 0}
          onClick={() => {
            engine.activeBuildMode = BuildKind.None;
            engine.nuclearTargetingActive = false;
            engine.airStrikeTargetingActive = !engine.airStrikeTargetingActive;
            onRefresh();
          }}
          className={`w-full py-2 font-display font-bold uppercase tracking-wider rounded-sm flex items-center justify-center gap-1.5 cursor-pointer ${
            engine.airStrikeTargetingActive
              ? 'bg-amber-500 text-slate-950'
              : 'bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white'
          }`}
        >
          <Crosshair className="w-4 h-4" />
          {engine.airStrikeTargetingActive
            ? `Click Map Target (${engine.selectedAirUnitClass})`
            : `Launch ${engine.selectedAirUnitClass} Sortie`}
        </button>
      </div>
    </div>
  );
};

export const NavyCommandModal: React.FC<SidePanelProps> = ({ engine, onClose, onRefresh }) => {
  const [navTab, setNavTab] = useState<'fleets' | 'dockyards'>('fleets');
  const [targetFleetId, setTargetFleetId] = useState<string>('auto');

  const player = engine.getPlayerCountry();
  if (!player) return null;

  const fleets = engine.fleets.filter((f) => f.ownerCountryId === player.id);
  const dockyards = engine.buildings.filter((b) => b.ownerCountryId === player.id && b.kind === BuildKind.Dockyard).length;
  const navQueue = engine.navyManager.getQueue(player.id);

  return (
    <div className="fixed left-12 right-1.5 sm:right-auto sm:left-40 md:left-46 top-11 sm:top-15 z-25 sm:w-[440px] max-w-[calc(100vw-3.5rem)] bg-[#0a1019] border border-sky-500/60 rounded-sm shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-7.5rem)] sm:max-h-[82vh]">
      <div className="px-3.5 py-2.5 bg-[#0e1726] border-b border-slate-700 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Anchor className="w-4 h-4 text-sky-400" />
          <div>
            <h3 className="font-display text-base font-bold uppercase tracking-wider text-slate-100 leading-none">
              Admiralty &amp; Dockyard Command
            </h3>
            <div className="text-[10px] font-mono-num text-sky-300/80 tabular-nums">
              {dockyards} DOCKYARDS &bull; {fleets.length} FLEETS &bull; {fleets.reduce((s, f) => s + f.ships, 0)} WARSHIPS
            </div>
          </div>
        </div>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 bg-[#070b12] border-b border-slate-800 text-xs font-display font-bold uppercase shrink-0">
        <button
          type="button"
          onClick={() => setNavTab('fleets')}
          className={`py-2 border-b-2 cursor-pointer ${
            navTab === 'fleets'
              ? 'border-sky-400 text-sky-200 bg-[#0e1726]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Active Fleets ({fleets.length})
        </button>
        <button
          type="button"
          onClick={() => setNavTab('dockyards')}
          className={`py-2 border-b-2 cursor-pointer ${
            navTab === 'dockyards'
              ? 'border-sky-400 text-sky-200 bg-[#0e1726]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Dockyard Production ({navQueue.length})
        </button>
      </div>

      <div className="p-3.5 space-y-3 overflow-y-auto text-xs">
        {navTab === 'fleets' ? (
          <>
            <button
              type="button"
              onClick={() => {
                engine.spawnPlayerFleet();
                onRefresh();
              }}
              className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white font-display font-bold uppercase tracking-wider rounded-sm cursor-pointer"
            >
              Quick-Commission Task Force (1 CG · 2 DDG · 1 FFG — $500M)
            </button>

            {fleets.length === 0 ? (
              <div className="text-slate-400 text-[11px]">No commissioned surface fleets. Switch to Dockyard Production to lay ship keels.</div>
            ) : (
              <div className="space-y-2">
                {fleets.map((f) => {
                  const stats = computeFleetStats(f.composition);
                  const hpPct = Math.max(4, Math.min(100, Math.round((f.hp / Math.max(1, f.maxHp)) * 100)));
                  return (
                    <div key={f.id} className="bg-[#0e1624] border border-slate-700 p-2.5 rounded-sm space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display text-sm font-bold uppercase text-slate-100">
                            {f.name}
                          </div>
                          <div className="text-[10px] font-mono-num text-sky-300 tabular-nums">
                            {formatFleetComposition(f.composition)}
                          </div>
                          <div className="text-[10px] font-mono-num text-slate-400 tabular-nums mt-0.5">
                            ATK {stats.attack} &bull; AIR {stats.carrierAir} &bull; ASW {stats.aswPower} &bull; SHORE {stats.shoreBombard}
                          </div>
                        </div>
                        <span className="px-1.5 py-0.5 bg-[#070b12] border border-slate-700 rounded-sm font-mono-num text-[10px] uppercase text-amber-300 shrink-0">
                          {f.status}
                        </span>
                      </div>

                      <div className="h-1.5 bg-[#070b12] overflow-hidden" title={`Fleet Hull Integrity ${hpPct}%`}>
                        <div className="h-full bg-emerald-400" style={{ width: `${hpPct}%` }} />
                      </div>

                      <div className="grid grid-cols-4 gap-1">
                        {NAVAL_MISSIONS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            title={m.summary}
                            onClick={() => {
                              engine.setFleetMission(f.id, m.id);
                              onRefresh();
                            }}
                            className={`py-1 px-1 rounded-sm border font-display text-[10px] font-bold uppercase cursor-pointer ${
                              f.mission === m.id
                                ? 'bg-sky-600/35 border-sky-400 text-sky-100'
                                : 'bg-[#070b12] border-slate-700 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {m.id === 'ShoreBombardment' ? 'Bombard' : m.id}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            engine.selectedFleetId = f.id;
                            engine.fleetMoveTargetingId = f.id;
                            engine.showToast(`Left-click ocean sector to plot course for ${f.name}`);
                            onRefresh();
                          }}
                          className="py-1 px-2 bg-[#162133] hover:bg-slate-700 border border-slate-600 rounded-sm font-display text-[10px] font-bold uppercase text-sky-200 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Navigation className="w-3 h-3" /> Plot Course
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const enemies = engine.diplomacy.getWarEnemies(player.id);
                            const tgt =
                              enemies.length > 0
                                ? engine.nav.getCoastalPortPoint(engine.grid.getCountry(enemies[0])!.capitalWorld)
                                : null;
                            if (tgt) {
                              engine.moveFleet(f.id, tgt);
                            } else {
                              engine.showToast('At peace — use Plot Course to reposition.');
                            }
                            onRefresh();
                          }}
                          className="py-1 px-2 bg-rose-900/70 hover:bg-rose-800 border border-rose-500/60 rounded-sm font-display text-[10px] font-bold uppercase text-rose-100 cursor-pointer"
                        >
                          Engage Warfront
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            {/* Target Fleet Assignment */}
            <div className="flex items-center gap-2 bg-[#0e1624] border border-slate-800 p-2 rounded-sm">
              <span className="text-[11px] text-slate-400 shrink-0">Deploy Hulls To:</span>
              <select
                value={targetFleetId}
                onChange={(e) => setTargetFleetId(e.target.value)}
                className="flex-1 bg-[#070b12] border border-slate-700 rounded-sm px-2 py-1 text-xs text-slate-100"
              >
                <option value="auto">Home Fleet (Auto-Assign)</option>
                {fleets.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Active Slipway Queue */}
            {navQueue.length > 0 && (
              <div className="bg-[#0e1624] border border-sky-500/45 rounded-sm p-2 space-y-1.5">
                <div className="text-[10px] font-display font-bold uppercase tracking-wider text-sky-300">
                  Dockyard Slipway Queue ({navQueue.length}/8)
                </div>
                {navQueue.map((ord, idx) => {
                  const pct = Math.min(100, Math.round((ord.progressDays / Math.max(1, ord.totalDays)) * 100));
                  return (
                    <div key={ord.id} className="bg-[#070b12] border border-slate-800 px-2 py-1.5 rounded-sm space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-100">
                          {idx + 1}. {SHIP_CLASS_SPECS[ord.shipClass].label} ({SHIP_CLASS_SPECS[ord.shipClass].hullCode})
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num text-sky-300 text-[10px] tabular-nums">{pct}%</span>
                          <button
                            type="button"
                            onClick={() => {
                              engine.cancelNavalOrder(ord.id);
                              onRefresh();
                            }}
                            className="px-1 bg-slate-800 hover:bg-rose-900 text-rose-300 rounded-sm text-[10px] cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                      <div className="h-1 bg-slate-900 overflow-hidden">
                        <div className="h-full bg-sky-400" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Ship Class Production Catalog */}
            <div className="space-y-1.5">
              {SHIP_CLASS_LIST.map((cls) => {
                const sp = SHIP_CLASS_SPECS[cls];
                const canAfford = player.treasury >= sp.cost || engine.sandboxEnabled;
                return (
                  <div
                    key={cls}
                    className="bg-[#0e1624] border border-slate-700/80 p-2.5 rounded-sm flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold uppercase text-slate-100 flex items-center gap-1.5">
                        <span className="px-1 py-[1px] bg-sky-950 border border-sky-500/60 rounded-sm font-mono-num text-[10px] text-sky-300">
                          {sp.hullCode}
                        </span>
                        <span className="truncate">{sp.label}</span>
                      </div>
                      <div className="text-[10px] font-mono-num text-slate-300 tabular-nums mt-0.5">
                        HP {sp.hp} &bull; ATK {sp.attack} &bull; ASW {sp.aswPower} &bull; BOMBARD {sp.shoreBombard}
                        {sp.carrierAir > 0 ? ` • AIR ${sp.carrierAir}` : ''}
                      </div>
                      <div className="text-[10px] text-slate-400">{sp.role}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => {
                        engine.queueNavalShip(cls, targetFleetId === 'auto' ? null : targetFleetId);
                        onRefresh();
                      }}
                      className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-sm font-display text-xs font-bold uppercase tracking-wider shrink-0 cursor-pointer"
                    >
                      <div>Lay Keel</div>
                      <div className="font-mono-num text-[9px] font-normal tabular-nums">
                        ${Math.round(sp.cost / 1e6)}M &bull; {sp.dockyardDays}d
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
