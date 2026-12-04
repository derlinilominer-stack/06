import React, { useEffect, useState } from 'react';
import { Anchor, Crosshair, Navigation, Plane, Radiation, ShieldAlert, Swords, X } from 'lucide-react';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { INTEL_OP_SPECS, REAL_NUCLEAR_TRIAD_SPECS } from '../sim/nuclearAndIntel';
import { BuildKind, IntelOpType } from '../sim/types';

interface ModalProps {
  engine: GrandStrategyEngine;
  onClose: () => void;
  onRefresh: () => void;
}

type TriadTab = 'silo' | 'ssbn' | 'bomber' | 'program';

export const NuclearModal: React.FC<ModalProps> = ({ engine, onClose, onRefresh }) => {
  const [tab, setTab] = useState<TriadTab>('silo');
  const player = engine.getPlayerCountry();
  if (!player) return null;

  const nuc = engine.nuclear.getState(player.id);
  const triad = REAL_NUCLEAR_TRIAD_SPECS[player.id];
  const silos = engine.buildings.filter((b) => b.ownerCountryId === player.id && b.kind === BuildKind.Silo);
  const siloMissiles = silos.reduce((sum, s) => sum + (s.missileCount ?? 0), 0);
  const subs = engine.nuclearSubs.filter((s) => s.ownerCountryId === player.id);
  const bombers = engine.nuclearBombers.filter((b) => b.ownerCountryId === player.id);

  return (
    <div className="fixed left-12 right-1.5 sm:right-auto sm:left-40 md:left-46 top-11 sm:top-15 z-25 sm:w-[420px] max-w-[calc(100vw-3.5rem)] bg-[#0a1019] border border-orange-500/60 rounded-sm shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-7.5rem)] sm:max-h-[82vh]">
      <div className="px-3.5 py-2.5 bg-[#181110] border-b border-orange-900/60 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Radiation className="w-4 h-4 text-orange-400" />
          <div>
            <h3 className="font-display text-base font-bold uppercase tracking-wider text-orange-200 leading-none">
              Strategic Nuclear Triad
            </h3>
            <div className="text-[10px] font-mono-num text-orange-300/80 tabular-nums">
              {triad ? `${triad.siloSystem} · ${triad.subClass}` : `${player.name} Strategic Deterrent`} &bull; DEFCON {engine.defconLevel}
            </div>
          </div>
        </div>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Platform Tabs */}
      {nuc.unlocked && (
        <div className="grid grid-cols-4 bg-[#070b12] border-b border-slate-800 text-[11px] font-display font-bold uppercase shrink-0">
          {(
            [
              { id: 'silo', label: `Silos (${silos.length})` },
              { id: 'ssbn', label: `SSBN (${subs.length})` },
              { id: 'bomber', label: `Bombers (${bombers.length})` },
              { id: 'program', label: 'Arsenal' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-2 px-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'border-orange-400 text-orange-200 bg-[#141216]'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <div className="p-3.5 space-y-3 overflow-y-auto text-xs">
        {!nuc.unlocked ? (
          <div className="space-y-3">
            <p className="text-slate-300">
              {player.name} does not currently possess an operational Nuclear Triad. Initiate sovereign fissile enrichment to construct warheads, ICBM silos, and SSBN patrols.
            </p>
            <button
              type="button"
              onClick={() => {
                const res = engine.nuclear.unlockProgram(player);
                if (!res.ok && res.reason) engine.showToast(res.reason);
                onRefresh();
              }}
              className="w-full py-2.5 bg-orange-600 hover:bg-orange-500 text-white font-display font-bold uppercase tracking-wider rounded-sm cursor-pointer"
            >
              Launch Enrichment Program ($2.5B)
            </button>
          </div>
        ) : (
          <>
            {/* Top Stats Strip */}
            <div className="grid grid-cols-4 gap-1.5 font-mono-num tabular-nums">
              <div className="bg-[#0e1624] p-2 rounded-sm border border-slate-800">
                <div className="text-[9px] text-slate-400">WARHEADS</div>
                <div className="text-sm font-bold text-orange-300">{nuc.warheadsReady + siloMissiles}</div>
              </div>
              <div className="bg-[#0e1624] p-2 rounded-sm border border-slate-800">
                <div className="text-[9px] text-slate-400">SLBMs</div>
                <div className="text-sm font-bold text-sky-300">
                  {subs.reduce((a, s) => a + s.missilesReady, 0)}
                </div>
              </div>
              <div className="bg-[#0e1624] p-2 rounded-sm border border-slate-800">
                <div className="text-[9px] text-slate-400">ALCMs</div>
                <div className="text-sm font-bold text-amber-300">
                  {bombers.reduce((a, b) => a + b.nuclearPayloads, 0)}
                </div>
              </div>
              <div className="bg-[#0e1624] p-2 rounded-sm border border-slate-800">
                <div className="text-[9px] text-slate-400">DEFCON</div>
                <div className={`text-sm font-bold ${engine.defconLevel <= 2 ? 'text-rose-400' : 'text-emerald-300'}`}>
                  LVL {engine.defconLevel}
                </div>
              </div>
            </div>

            {tab === 'silo' && (
              <div className="space-y-2.5">
                <div className="bg-[#0e1624] border border-slate-700/80 p-2.5 rounded-sm space-y-1">
                  <div className="font-display font-bold uppercase text-amber-300">
                    Land Leg: {triad?.siloSystem ?? 'Hardened ICBM Regiments'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {silos.length} Hardened Silo Complexes &bull; {siloMissiles} Silo ICBMs Loaded &bull; {nuc.warheadsReady} Reserve Warheads
                  </div>
                </div>

                {silos.length > 0 && (
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {silos.map((s, idx) => (
                      <div key={s.id} className="bg-[#0e1624] border border-slate-800 px-2.5 py-1.5 rounded-sm flex justify-between font-mono-num text-[11px] tabular-nums">
                        <span className="text-slate-200">
                          Silo #{idx + 1} &bull; {s.missileSystemName ?? 'ICBM'}
                        </span>
                        <span className="text-orange-300 font-bold">
                          {s.missileCount ?? 0}/{s.missileCapacity ?? 8} Ready
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  disabled={nuc.warheadsReady + siloMissiles <= 0}
                  onClick={() => {
                    engine.activeBuildMode = BuildKind.None;
                    engine.airStrikeTargetingActive = false;
                    engine.activeNuclearPlatform = 'Silo';
                    engine.nuclearTargetingActive = !engine.nuclearTargetingActive;
                    onRefresh();
                  }}
                  className={`w-full py-2.5 font-display font-bold uppercase tracking-wider rounded-sm flex items-center justify-center gap-1.5 cursor-pointer ${
                    engine.nuclearTargetingActive && engine.activeNuclearPlatform === 'Silo'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-rose-600 hover:bg-rose-500 disabled:bg-slate-800 disabled:text-slate-500 text-white'
                  }`}
                >
                  <Crosshair className="w-4 h-4" />
                  {engine.nuclearTargetingActive && engine.activeNuclearPlatform === 'Silo'
                    ? 'Click Target on World Map'
                    : 'Designate Silo ICBM Strike Target'}
                </button>
              </div>
            )}

            {tab === 'ssbn' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 bg-[#0e1624] border border-slate-700/80 p-2.5 rounded-sm">
                  <div>
                    <div className="font-display font-bold uppercase text-sky-300 flex items-center gap-1">
                      <Anchor className="w-3.5 h-3.5" /> {triad?.subClass ?? 'Nuclear Ballistic Submarine'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Silent submerged second-strike SLBM patrol boats
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      engine.commissionNuclearSubmarine();
                      onRefresh();
                    }}
                    className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-display text-[11px] font-bold uppercase rounded-sm shrink-0 cursor-pointer"
                  >
                    Commission ($1.2B)
                  </button>
                </div>

                {subs.length === 0 ? (
                  <div className="text-slate-400 text-[11px]">No SSBN submarines deployed in ocean basins.</div>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto">
                    {subs.map((sub) => (
                      <div key={sub.id} className="bg-[#0e1624] border border-slate-700 p-2 rounded-sm space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-bold text-slate-100">{sub.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {sub.className} &bull; {sub.detectedDays > 0 ? 'SONAR PINGED' : 'SUBMERGED STEALTH'}
                            </div>
                          </div>
                          <span className="font-mono-num text-xs font-bold text-sky-300 tabular-nums">
                            {sub.missilesReady}/{sub.maxMissiles} SLBM
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              engine.selectedSubId = sub.id;
                              engine.subPatrolTargetingId = sub.id;
                              engine.showToast(`Left-click ocean basin to patrol ${sub.name}`);
                              onRefresh();
                            }}
                            className="py-1 px-2 bg-[#162133] hover:bg-slate-700 border border-slate-600 rounded-sm font-display text-[10px] font-bold uppercase text-sky-200 flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Navigation className="w-3 h-3" /> Patrol Ocean
                          </button>
                          <button
                            type="button"
                            disabled={sub.missilesReady <= 0}
                            onClick={() => {
                              engine.selectedSubId = sub.id;
                              engine.activeNuclearPlatform = 'SSBN';
                              engine.nuclearTargetingActive = true;
                              engine.showToast(`SLBM Targeting Active (${sub.name}) — Click strike target`);
                              onRefresh();
                            }}
                            className="py-1 px-2 bg-rose-700 hover:bg-rose-600 disabled:bg-slate-800 disabled:text-slate-500 rounded-sm font-display text-[10px] font-bold uppercase text-white flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Crosshair className="w-3 h-3" /> Launch SLBM
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'bomber' && (
              <div className="space-y-2.5">
                <div className="bg-[#0e1624] border border-slate-700/80 p-2.5 rounded-sm">
                  <div className="font-display font-bold uppercase text-amber-300 flex items-center gap-1">
                    <Plane className="w-3.5 h-3.5" /> Air Leg: {triad?.bomberModel ?? 'Strategic Heavy Bomber'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Long-range airborne nuclear cruise missile sorties
                  </div>
                </div>

                {bombers.length === 0 ? (
                  <div className="text-slate-400 text-[11px]">No strategic bomber wings assigned.</div>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto">
                    {bombers.map((bw) => (
                      <div key={bw.id} className="bg-[#0e1624] border border-slate-700 p-2 rounded-sm flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-100">{bw.name}</div>
                          <div className="text-[10px] font-mono-num text-slate-400 tabular-nums">
                            {bw.aircraftModel} &bull; {bw.nuclearPayloads}/{bw.maxPayloads} ALCM &bull; {bw.alertStatus}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={bw.nuclearPayloads <= 0 || bw.alertStatus === 'Sortie'}
                          onClick={() => {
                            engine.activeNuclearPlatform = 'Bomber';
                            engine.nuclearTargetingActive = true;
                            engine.showToast(`Strategic Bomber ${bw.aircraftModel} targeting active — Click map target`);
                            onRefresh();
                          }}
                          className="px-2.5 py-1.5 bg-orange-600 hover:bg-orange-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-sm font-display text-[10px] font-bold uppercase shrink-0 cursor-pointer"
                        >
                          {bw.alertStatus === 'Sortie' ? 'In Flight' : 'Nuclear Sortie'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'program' && (
              <div className="space-y-2.5">
                <div className="bg-[#0e1624] p-2 rounded-sm border border-slate-800 flex justify-between font-mono-num tabular-nums">
                  <span className="text-slate-400">Fissile Stockpile:</span>
                  <span className="text-emerald-300 font-bold">{Math.floor(nuc.fissileStockpile)} kg</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      engine.nuclear.upgradeEnrichment(player);
                      onRefresh();
                    }}
                    className="py-1.5 px-2 bg-[#0e1624] hover:bg-slate-800 border border-slate-700 rounded-sm text-left cursor-pointer"
                  >
                    <div className="font-bold text-slate-200">Enrichment Lv.{nuc.enrichmentLevel}/4</div>
                    <div className="text-[10px] font-mono-num text-amber-300">Upgrade (${0.75 * nuc.enrichmentLevel}B)</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.nuclear.upgradeCentrifuge(player);
                      onRefresh();
                    }}
                    className="py-1.5 px-2 bg-[#0e1624] hover:bg-slate-800 border border-slate-700 rounded-sm text-left cursor-pointer"
                  >
                    <div className="font-bold text-slate-200">Centrifuges Lv.{nuc.centrifugeLevel}/4</div>
                    <div className="text-[10px] font-mono-num text-amber-300">Upgrade (${0.65 * nuc.centrifugeLevel}B)</div>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {[1, 2, 4].map((batch) => (
                    <button
                      key={batch}
                      type="button"
                      onClick={() => {
                        const res = engine.nuclear.queueWarheadBatch(player, batch);
                        if (!res.ok && res.reason) engine.showToast(res.reason);
                        onRefresh();
                      }}
                      className="flex-1 py-1.5 bg-[#162133] hover:bg-slate-700 border border-slate-600 rounded-sm font-bold text-slate-100 cursor-pointer"
                    >
                      Build +{batch}
                    </button>
                  ))}
                </div>

                {nuc.queue.length > 0 && (
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {nuc.queue.map((ord) => (
                      <div key={ord.id} className="bg-[#0e1624] p-2 rounded-sm border border-slate-800">
                        <div className="flex justify-between text-[11px] font-mono-num tabular-nums">
                          <span className="text-slate-200">{ord.batchSize}x Warheads &bull; {ord.stage}</span>
                          <span className="text-orange-300">
                            {Math.round((ord.stageProgressDays / Math.max(1, ord.stageTotalDays)) * 100)}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between bg-[#0e1624] border border-slate-700 px-3 py-2 rounded-sm">
                  <div>
                    <div className="font-bold text-rose-300 flex items-center gap-1">
                      <ShieldAlert className="w-3.5 h-3.5" /> Dead Hand Protocol
                    </div>
                    <div className="text-[10px] text-slate-400">Auto-launch MAD strike if nuked</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      nuc.deadHandArmed = !nuc.deadHandArmed;
                      onRefresh();
                    }}
                    className={`px-2.5 py-1 rounded-sm font-bold uppercase text-[11px] cursor-pointer ${
                      nuc.deadHandArmed ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {nuc.deadHandArmed ? 'ARMED' : 'SAFE'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export const IntelligenceModal: React.FC<ModalProps> = ({ engine, onClose, onRefresh }) => {
  const player = engine.getPlayerCountry();
  if (!player) return null;

  const [targetId, setTargetId] = useState<number>(
    engine.selectedCountryId && engine.selectedCountryId !== player.id
      ? engine.selectedCountryId
      : engine.grid.getAllCountries().find((c) => c.id !== player.id && c.pixelCount > 0)?.id ?? 35
  );

  useEffect(() => {
    if (engine.selectedCountryId && engine.selectedCountryId !== player.id) {
      setTargetId(engine.selectedCountryId);
    }
  }, [engine.selectedCountryId, player.id]);

  const agency = engine.intel.getAgencyMeta(player);
  const target = engine.grid.getCountry(targetId);
  const entry = target ? engine.intel.getEntry(player.id, target.id) : null;
  const targets = engine.grid
    .getAllCountries()
    .filter((c) => c.id !== player.id && c.pixelCount > 0)
    .sort((a, b) => b.gdpBillions - a.gdpBillions);

  return (
    <div className="fixed left-12 right-1.5 sm:right-auto sm:left-40 md:left-46 top-11 sm:top-15 z-25 sm:w-96 max-w-[calc(100vw-3.5rem)] max-h-[calc(100dvh-7.5rem)] sm:max-h-[82vh] bg-[#0a1019] border border-cyan-500/60 rounded-sm shadow-2xl overflow-hidden flex flex-col">
      <div className="px-3.5 py-2.5 bg-[#0e1726] border-b border-slate-700 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-sm bg-[#dbe5f1] p-0.5 flex items-center justify-center shrink-0">
            <img src="/assets/aistudio/analytics_323a020e.png" alt="" className="w-full h-full object-contain" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold uppercase tracking-wider text-cyan-200 leading-none truncate">
              {agency.acronym} Directorate
            </h3>
            <div className="text-[10px] text-slate-400 truncate">{agency.fullName}</div>
          </div>
        </div>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 text-xs overflow-y-auto flex-1 min-h-0">
        <div className="flex items-center gap-2">
          <label className="text-slate-400 text-[11px] shrink-0">Target:</label>
          <select
            value={targetId}
            onChange={(e) => setTargetId(Number(e.target.value))}
            className="flex-1 bg-[#070b12] border border-slate-700 rounded-sm px-2 py-1 text-xs text-slate-100"
          >
            {targets.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {target && entry && (
          <div className="bg-[#0e1624] border border-slate-700 p-2.5 rounded-sm space-y-1.5">
            <div className="flex justify-between">
              <span className="font-bold text-slate-100">{target.name} Intel Coverage</span>
              <span className="font-mono-num text-cyan-300 font-bold tabular-nums">{entry.intelLevel}%</span>
            </div>
            <div className="h-1.5 bg-[#070b12] rounded-sm overflow-hidden">
              <div className="h-full bg-cyan-400" style={{ width: `${entry.intelLevel}%` }} />
            </div>
            <div className="text-[10px] text-slate-400">
              {entry.revealedOnMap ? 'Troops revealed through Fog of War' : 'Reach 65% or run Satellite Sweep to reveal troops'}
            </div>
            {(() => {
              const targetGen = engine.roster.assignedGeneral.get(target.id);
              if (!targetGen) return null;
              const isWounded = (targetGen.woundedUntilDay ?? -1) > engine.totalDays;
              if (!isWounded && entry.intelLevel < 25) return null;
              const remDays = isWounded ? Math.max(1, Math.ceil((targetGen.woundedUntilDay ?? 0) - engine.totalDays)) : 0;
              return (
                <div className="pt-1 border-t border-slate-800/80 flex items-center justify-between text-[10px]">
                  <span className="text-slate-300 truncate">
                    HQ Cmd: <span className="font-semibold text-amber-200">{targetGen.name}</span>
                  </span>
                  <span className={`font-mono-num font-bold ${isWounded ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {isWounded ? `NEUTRALIZED ${remDays}d` : `ACTIVE ★${targetGen.skillLevel}`}
                  </span>
                </div>
              );
            })()}
          </div>
        )}

        <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5">
          {INTEL_OP_SPECS.map((op) => {
            const cd = target ? engine.intel.getCooldown(player.id, target.id, op.type) : 0;
            const isRaid = op.type === IntelOpType.RaidMilitaryHQ;
            const isKillGen = op.type === IntelOpType.NeutralizeGeneral;
            const isPmc = op.type === IntelOpType.SponsorPmcMutiny;
            const isFakeNuke = op.type === IntelOpType.FakeNukeAlert;
            const isMemetic = op.type === IntelOpType.GpsSpoofing || op.type === IntelOpType.LeakDossier;
            return (
              <button
                key={op.type}
                type="button"
                data-testid={`intel-op-${op.type}`}
                disabled={cd > 0 || player.treasury < op.cost}
                onClick={() => {
                  if (target) {
                    engine.runIntelOp(target.id, op.type);
                    onRefresh();
                  }
                }}
                className={`w-full p-2 text-left disabled:opacity-50 border rounded-sm cursor-pointer ${
                  isRaid
                    ? 'bg-[#1a140d] hover:bg-[#261c12] border-amber-500/55'
                    : isKillGen || isFakeNuke
                      ? 'bg-[#1b0f16] hover:bg-[#281420] border-rose-500/55'
                      : isPmc
                        ? 'bg-[#1a110f] hover:bg-[#271815] border-orange-500/60'
                        : isMemetic
                          ? 'bg-[#0e1726] hover:bg-[#142238] border-cyan-500/55'
                          : 'bg-[#0e1624] hover:bg-slate-800 border-slate-700'
                }`}
              >
                <div className="flex justify-between items-center gap-2">
                  <span className="font-bold text-slate-100 flex items-center gap-1.5">
                    {isRaid && <Swords className="w-3 h-3 text-amber-400 shrink-0" />}
                    {isKillGen && <Crosshair className="w-3 h-3 text-rose-400 shrink-0" />}
                    {isPmc && <ShieldAlert className="w-3 h-3 text-orange-400 shrink-0" />}
                    {isFakeNuke && <Radiation className="w-3 h-3 text-rose-400 shrink-0" />}
                    {isMemetic && <Navigation className="w-3 h-3 text-cyan-300 shrink-0" />}
                    {op.label}
                  </span>
                  <span className="font-mono-num text-emerald-400 tabular-nums shrink-0">
                    {cd > 0 ? `${Math.ceil(cd)}d CD` : `$${Math.round(op.cost / 1e6)}M`}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">{op.description}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
