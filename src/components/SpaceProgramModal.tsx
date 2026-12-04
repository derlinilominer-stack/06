import React from 'react';
import { Hammer, Orbit, Rocket, Satellite, Shield, X } from 'lucide-react';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { SPACE_MISSION_LIST, SPACE_MISSIONS } from '../sim/spaceProgram';
import { BuildKind } from '../sim/types';

interface SpaceProgramModalProps {
  engine: GrandStrategyEngine;
  onClose: () => void;
  onOpenConstruction: () => void;
  onRefresh: () => void;
}

export const SpaceProgramModal: React.FC<SpaceProgramModalProps> = ({
  engine,
  onClose,
  onOpenConstruction,
  onRefresh,
}) => {
  const player = engine.getPlayerCountry();
  if (!player) return null;

  const year = engine.customYearOverride ?? engine.scenario.year;
  const st = engine.spaceProgram.getState(player.id, year);
  const bonuses = engine.spaceProgram.getCountryBonuses(player.id);
  const spaceports = engine.buildings.filter(
    (b) => b.ownerCountryId === player.id && b.kind === BuildKind.Spaceport
  );
  const hasPort = spaceports.length > 0 || engine.sandboxEnabled;
  const sats = engine.spaceProgram.satellites.filter((s) => s.ownerCountryId === player.id);

  return (
    <div className="fixed left-12 right-1.5 sm:right-auto sm:left-40 md:left-46 top-11 sm:top-15 z-25 sm:w-[420px] max-w-[calc(100vw-3.5rem)] bg-[#0a1019] border border-sky-500/60 rounded-sm shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-7.5rem)] sm:max-h-[75vh]">
      <div className="px-3.5 py-2.5 bg-[#0e1828] border-b border-slate-700 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Rocket className="w-4 h-4 text-sky-400" />
          <div>
            <h3 className="font-display text-base font-bold uppercase tracking-wider text-slate-100 leading-none">
              Aerospace &amp; Space Command
            </h3>
            <div className="text-[10px] text-slate-400 font-mono-num">
              SPACEPORTS: {spaceports.length} &bull; ACTIVE ORBITALS: {sats.length}
            </div>
          </div>
        </div>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 overflow-y-auto text-xs">
        {/* Orbital Bonus Summary */}
        <div className="grid grid-cols-4 gap-1.5 font-mono-num tabular-nums">
          <div className="bg-[#0e1624] border border-slate-800 p-1.5 rounded-sm">
            <div className="text-[9px] text-slate-400">INTEL RNG</div>
            <div className="text-xs font-bold text-cyan-300">+{bonuses.intelRangeBonus}</div>
          </div>
          <div className="bg-[#0e1624] border border-slate-800 p-1.5 rounded-sm">
            <div className="text-[9px] text-slate-400">ARMY SPD</div>
            <div className="text-xs font-bold text-emerald-300">
              +{Math.round((bonuses.speedMult - 1) * 100)}%
            </div>
          </div>
          <div className="bg-[#0e1624] border border-slate-800 p-1.5 rounded-sm">
            <div className="text-[9px] text-slate-400">RESEARCH</div>
            <div className="text-xs font-bold text-amber-300">
              +{Math.round((bonuses.techSpeedMult - 1) * 100)}%
            </div>
          </div>
          <div className="bg-[#0e1624] border border-slate-800 p-1.5 rounded-sm">
            <div className="text-[9px] text-slate-400">PP / DAY</div>
            <div className="text-xs font-bold text-violet-300">+{bonuses.ppDailyBonus.toFixed(1)}</div>
          </div>
        </div>

        {/* Spaceport Requirement Banner */}
        {!hasPort && (
          <div className="p-2.5 bg-amber-950/60 border border-amber-500/70 rounded-sm flex items-center justify-between gap-2">
            <div className="text-[11px] text-amber-200">
              Build an <strong>Orbital Spaceport</strong> on sovereign land to launch payloads.
            </div>
            <button
              type="button"
              onClick={() => {
                engine.activeBuildMode = BuildKind.Spaceport;
                onOpenConstruction();
                onRefresh();
              }}
              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-sm font-display text-[11px] font-bold uppercase whitespace-nowrap flex items-center gap-1 cursor-pointer"
            >
              <Hammer className="w-3 h-3" /> Place Pad
            </button>
          </div>
        )}

        {/* Orbital Superweapons & Moon Exile Actions */}
        {(st.kineticRodsReady > 0 || st.moonBaseCompleted || st.weatherBalloonCount > 0 || engine.lunarExileMode) && (
          <div className="bg-[#121926] border border-amber-500/60 p-2.5 rounded-sm space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono-num uppercase text-amber-300 tabular-nums">
              <span>Orbital Superweapons</span>
              <span>
                Rods: {st.kineticRodsReady} &middot; Balloons: {st.weatherBalloonCount}
                {st.moonBaseCompleted ? ' · Moon Base Alpha Online' : ''}
              </span>
            </div>

            {st.kineticRodsReady > 0 && (
              <button
                type="button"
                data-testid="target-kinetic-rod-btn"
                onClick={() => {
                  engine.activeBuildMode = BuildKind.None;
                  engine.nuclearTargetingActive = false;
                  engine.airStrikeTargetingActive = false;
                  engine.kineticTargetingActive = true;
                  engine.showToast('Rods from God Targeting Active — Left-click map target (Zero Nuclear Fallout)');
                  onClose();
                  onRefresh();
                }}
                className="w-full py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xs font-bold uppercase tracking-wider rounded-sm cursor-pointer"
              >
                Target Kinetic Rod Strike ({st.kineticRodsReady} Ready)
              </button>
            )}

            {engine.lunarExileMode && (
              <button
                type="button"
                data-testid="launch-moon-liberation-btn"
                onClick={() => {
                  engine.launchMoonLiberation();
                  onClose();
                  onRefresh();
                }}
                className="w-full py-1.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-xs font-bold uppercase tracking-wider rounded-sm cursor-pointer"
              >
                Launch Moon Drop Liberation ($1.5B)
              </button>
            )}
          </div>
        )}

        {/* Active Launch Manifest */}
        {st.queue.length > 0 && (
          <div className="bg-[#0e1624] border border-sky-500/45 rounded-sm p-2 space-y-1.5">
            <div className="text-[10px] font-display font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1">
              <Orbit className="w-3.5 h-3.5" /> Launch Manifest ({st.queue.length})
            </div>
            {st.queue.map((ord) => {
              const pct = Math.min(100, Math.round((ord.progressDays / Math.max(1, ord.totalDays)) * 100));
              return (
                <div key={ord.id} className="bg-[#090e17] border border-slate-800 p-1.5 rounded-sm space-y-1">
                  <div className="flex justify-between text-[11px] font-mono-num tabular-nums">
                    <span className="font-semibold text-slate-100">{ord.label}</span>
                    <span className="text-sky-300">{pct}%</span>
                  </div>
                  <div className="h-1 bg-slate-900 overflow-hidden">
                    <div className="h-full bg-sky-400" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 5 Orbital Mission Catalog */}
        <div className="space-y-1.5">
          <div className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">
            Orbital Launch Programs
          </div>
          {SPACE_MISSION_LIST.map((kind) => {
            const spec = SPACE_MISSIONS[kind];
            const costUsd = spec.costBillions * 1e9;
            const canAfford = player.treasury >= costUsd || engine.sandboxEnabled;
            return (
              <div
                key={kind}
                className="bg-[#0e1624] border border-slate-700/80 p-2.5 rounded-sm flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold uppercase text-slate-100 flex items-center gap-1.5">
                    <Satellite className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="truncate">{spec.name}</span>
                  </div>
                  <div className="text-[10px] text-emerald-300 font-semibold">{spec.effectShort}</div>
                  <div className="text-[10px] text-slate-400 leading-snug">{spec.summary}</div>
                </div>
                <button
                  type="button"
                  disabled={!hasPort || !canAfford}
                  onClick={() => {
                    engine.launchSpaceMission(kind);
                    onRefresh();
                  }}
                  className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-sm font-display text-xs font-bold uppercase tracking-wider shrink-0 cursor-pointer"
                >
                  <div>Launch</div>
                  <div className="font-mono-num text-[9px] font-normal">
                    ${Math.round(spec.costBillions * 1000)}M &bull; {spec.durationDays}d
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* Active Satellites */}
        {sats.length > 0 && (
          <div className="pt-2 border-t border-slate-800 space-y-1">
            <div className="text-[10px] font-display font-bold uppercase text-slate-400">
              Active Orbiting Assets ({sats.length})
            </div>
            <div className="grid grid-cols-2 gap-1">
              {sats.map((sat) => (
                <div
                  key={sat.id}
                  className="bg-[#0e1624] border border-slate-800 px-2 py-1 rounded-sm flex items-center justify-between text-[10px]"
                >
                  <span className="text-slate-200 truncate">{sat.name}</span>
                  <Shield className="w-3 h-3 text-emerald-400 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
