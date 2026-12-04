import React, { useState } from 'react';
import { Building2, Flame, FlaskConical, Scale, ShieldCheck, Star, Swords, UserPlus, Users, X } from 'lucide-react';
import { getIdeologyFlagUrl } from '../data/flagAssets';
import { CABINET_ADVISORS, IDEOLOGY_NAMES } from '../sim/diplomacyAndPolitics';
import { CONSCRIPTION_LAWS, ECONOMY_LAWS, TECH_TREE, TRADE_LAWS } from '../sim/economyAndIndustry';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { DOCTRINE_NODES } from '../sim/militaryBalance';
import { ConscriptionLawId, CwIdeology, DoctrineType, EconomyLawId, TechBranch, TradeLawId } from '../sim/types';
import { LeaderPortraitBadge } from './LeaderPortraitBadge';

interface ModalProps {
  engine: GrandStrategyEngine;
  onClose: () => void;
  onRefresh: () => void;
}

const IDEOLOGY_COLORS = ['#3b82f6', '#94a3b8', '#ef4444', '#b45309', '#a855f7'];

export const PoliticsModal: React.FC<ModalProps> = ({ engine, onClose, onRefresh }) => {
  const player = engine.getPlayerCountry();
  if (!player) return null;
  const pol = engine.politics.getState(player.id);
  const laws = engine.laws.getLaws(player.id);
  const hiredIds = engine.politics.getHiredAdvisorIds(player.id);
  const [cwIdeology, setCwIdeology] = useState<CwIdeology>(CwIdeology.Communist);
  const [allianceName, setAllianceName] = useState(`${player.name} Coalition`);
  const myAlliance = engine.alliances.getAllianceOf(player.id);

  return (
    <div className="fixed left-12 right-1.5 sm:left-auto sm:right-4 top-11 sm:top-15 z-25 sm:w-[420px] max-w-[calc(100vw-3.5rem)] max-h-[calc(100dvh-7.5rem)] sm:max-h-[82vh] hoi-panel-brass rounded-none flex flex-col overflow-hidden">
      <div className="px-3.5 py-2.5 hoi-header flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Building2 className="w-4 h-4 text-violet-400 shrink-0" />
          <h3 className="font-display text-base font-bold uppercase tracking-wider text-amber-200 truncate">
            Government, Laws &amp; Cabinet
          </h3>
        </div>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 text-xs overflow-y-auto flex-1 min-h-0">
        <div className="p-2.5 bg-[#0d1521] border border-slate-800 rounded-sm">
          <LeaderPortraitBadge
            countryId={player.id}
            countryName={player.name}
            year={engine.customYearOverride ?? engine.scenario.year}
            storyTheme={engine.customModConfig?.storyTheme}
            isAiTechnocracy={engine.aiTechnocracyCountries.has(player.id)}
            accentRgb={player.colorRgb}
            size="md"
            showExtract
          />
        </div>

        <div className="grid grid-cols-3 gap-2 font-mono-num">
          <div className="bg-slate-900 p-2 rounded-sm border border-slate-800">
            <div className="text-[10px] text-slate-400">STABILITY</div>
            <div className="text-sm font-bold text-amber-300">{Math.round(pol.stability)}%</div>
          </div>
          <div className="bg-slate-900 p-2 rounded-sm border border-slate-800">
            <div className="text-[10px] text-slate-400">WAR SUPP</div>
            <div className="text-sm font-bold text-orange-300">{Math.round(pol.warSupport)}%</div>
          </div>
          <div className="bg-slate-900 p-2 rounded-sm border border-slate-800">
            <div className="text-[10px] text-slate-400">TENSION</div>
            <div className="text-sm font-bold text-rose-300">{Math.round(engine.diplomacy.worldTension)}%</div>
          </div>
        </div>

        {/* National Laws (Conscription, Economy, Trade) */}
        <div className="pt-1 border-t border-slate-800 space-y-2">
          <div className="text-[11px] font-display font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5" /> National Mobilization Laws
          </div>

          <label className="block">
            <span className="text-[10px] uppercase text-slate-400">Conscription Law</span>
            <select
              data-testid="select-conscription-law"
              value={laws.conscription}
              onChange={(e) => {
                engine.setConscriptionLaw(e.target.value as ConscriptionLawId);
                onRefresh();
              }}
              className="mt-0.5 w-full bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-slate-100"
            >
              {CONSCRIPTION_LAWS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label} ({l.recruitablePopPct}% Pop · {l.ppCost} PP)
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[10px] uppercase text-slate-400">Economic Mobilization</span>
            <select
              data-testid="select-economy-law"
              value={laws.economy}
              onChange={(e) => {
                engine.setEconomyLaw(e.target.value as EconomyLawId);
                onRefresh();
              }}
              className="mt-0.5 w-full bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-slate-100"
            >
              {ECONOMY_LAWS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label} (CG {Math.round(l.consumerGoodsRatio * 100)}% · Mil x{l.milOutputMult} · {l.ppCost} PP)
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[10px] uppercase text-slate-400">Trade &amp; Export Policy</span>
            <select
              data-testid="select-trade-law"
              value={laws.trade}
              onChange={(e) => {
                engine.setTradeLaw(e.target.value as TradeLawId);
                onRefresh();
              }}
              className="mt-0.5 w-full bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-slate-100"
            >
              {TRADE_LAWS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label} (Export {Math.round(l.exportRatio * 100)}% · +{Math.round(l.researchBonus * 100)}% Tech · {l.ppCost} PP)
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* 3-Slot Cabinet Advisors */}
        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="text-[11px] font-display font-bold uppercase tracking-wider text-sky-300 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" /> Political Cabinet Advisors ({hiredIds.length}/3)
            </span>
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
            {CABINET_ADVISORS.map((adv) => {
              const isHired = hiredIds.includes(adv.id);
              return (
                <div
                  key={adv.id}
                  className={`p-2 rounded-sm border flex items-center justify-between gap-2 ${
                    isHired ? 'bg-sky-950/50 border-sky-400/70' : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-100 truncate">
                      {adv.name} <span className="text-[10px] text-amber-300">({adv.role})</span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{adv.summary}</div>
                  </div>
                  {isHired ? (
                    <button
                      type="button"
                      onClick={() => {
                        engine.fireAdvisor(adv.id);
                        onRefresh();
                      }}
                      className="px-2 py-1 bg-rose-900/70 hover:bg-rose-800 border border-rose-500/60 text-rose-100 text-[10px] font-bold uppercase rounded-sm shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={hiredIds.length >= 3}
                      onClick={() => {
                        engine.hireAdvisor(adv.id);
                        onRefresh();
                      }}
                      className="px-2 py-1 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-[10px] font-bold uppercase rounded-sm shrink-0 cursor-pointer"
                    >
                      {adv.ppCost} PP
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 5-Ideology Stacked Bar + Ideology Flags */}
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-300 font-semibold">
            <span>
              Ruling Party: <span className="text-amber-300">{IDEOLOGY_NAMES[pol.rulingIdeology]}</span>
            </span>
            {getIdeologyFlagUrl(pol.rulingIdeology) && (
              <img
                src={getIdeologyFlagUrl(pol.rulingIdeology)!}
                alt={IDEOLOGY_NAMES[pol.rulingIdeology]}
                className="w-7 h-[18px] object-cover border border-[#c8a557]/70"
              />
            )}
          </div>
          <div className="h-3.5 w-full flex overflow-hidden border border-slate-700">
            {pol.support.map((val, idx) => (
              <div
                key={idx}
                style={{ width: `${val}%`, backgroundColor: IDEOLOGY_COLORS[idx] }}
                title={`${IDEOLOGY_NAMES[idx as CwIdeology]}: ${val.toFixed(1)}%`}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-300">
            {pol.support.map((val, idx) => {
              const idFlag = getIdeologyFlagUrl(idx as CwIdeology);
              return (
                <div key={idx} className="flex items-center gap-1.5 font-mono-num hoi-well px-1.5 py-1">
                  {idFlag ? (
                    <img src={idFlag} alt="" className="w-4 h-3 object-cover border border-slate-600 shrink-0" />
                  ) : (
                    <span className="w-4 h-3 border border-slate-600 shrink-0" style={{ backgroundColor: IDEOLOGY_COLORS[idx] }} />
                  )}
                  <span className="truncate">{IDEOLOGY_NAMES[idx as CwIdeology]}: {val.toFixed(0)}%</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              pol.propagandaActive = !pol.propagandaActive;
              onRefresh();
            }}
            className={`py-2 px-2 rounded-sm border font-bold uppercase text-[11px] cursor-pointer ${
              pol.propagandaActive
                ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            Propaganda: {pol.propagandaActive ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => {
              pol.martialLawActive = !pol.martialLawActive;
              onRefresh();
            }}
            className={`py-2 px-2 rounded-sm border font-bold uppercase text-[11px] cursor-pointer ${
              pol.martialLawActive
                ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            Martial Law: {pol.martialLawActive ? 'ON' : 'OFF'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (player.treasury >= 250_000_000) {
              player.treasury -= 250_000_000;
              engine.politics.adjustStability(player.id, 12);
              engine.showToast('Economic concessions raised stability +12%.');
              onRefresh();
            } else {
              engine.showToast('Needs $250M for public concessions.');
            }
          }}
          className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold uppercase tracking-wider rounded-sm cursor-pointer"
        >
          Make Public Concessions ($250M, +12% Stab)
        </button>

        {/* Secret Path: Algorithm-01 Cyber-Technocracy Coup */}
        <div className="p-2.5 bg-[#0a1322] border border-cyan-500/50 rounded-sm space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-display text-xs font-bold uppercase tracking-wider text-cyan-300">
              Secret Path: Algorithm-01 Governance
            </span>
            <span className="font-mono-num text-[10px] text-slate-400">
              {engine.aiTechnocracyCountries.has(player.id) ? 'ACTIVE' : '75 PP'}
            </span>
          </div>
          <div className="text-[10px] text-slate-400">
            Hand supreme state control to an autonomous AI for +25% Industry &amp; Research speed and zero war exhaustion.
          </div>
          {!engine.aiTechnocracyCountries.has(player.id) && (
            <button
              type="button"
              data-testid="activate-cyber-technocracy-btn"
              onClick={() => {
                engine.activateCyberTechnocracy(player.id);
                onRefresh();
              }}
              className="w-full py-1.5 bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-display font-bold uppercase tracking-wider text-[11px] rounded-sm cursor-pointer"
            >
              Install Algorithm-01 Cyber-Technocracy (75 PP)
            </button>
          )}
        </div>

        {/* Alliance Bloc Controls */}
        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="text-[11px] text-sky-300 font-semibold uppercase flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> Military Alliance: {myAlliance ? myAlliance.name : 'Non-Aligned'}
          </div>
          {myAlliance ? (
            <button
              type="button"
              onClick={() => {
                engine.leaveCurrentAlliance();
                onRefresh();
              }}
              className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold uppercase text-[11px] rounded-sm cursor-pointer"
            >
              Leave {myAlliance.name}
            </button>
          ) : (
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={28}
                value={allianceName}
                onChange={(e) => setAllianceName(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-xs text-slate-100"
              />
              <button
                type="button"
                onClick={() => {
                  engine.createPlayerAlliance(allianceName);
                  onRefresh();
                }}
                className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white font-bold uppercase text-[11px] rounded-sm cursor-pointer"
              >
                Form Bloc
              </button>
            </div>
          )}
        </div>

        {/* World Tension Flashpoint Log */}
        {engine.diplomacy.tensionLog.length > 0 && (
          <div className="pt-2 border-t border-slate-800 space-y-1">
            <div className="text-[10px] font-bold uppercase text-rose-300 flex items-center gap-1">
              <Flame className="w-3 h-3" /> Global Flashpoint Log
            </div>
            <div className="max-h-20 overflow-y-auto space-y-1 text-[10px] text-slate-400">
              {engine.diplomacy.tensionLog.slice(0, 6).map((entry) => (
                <div key={entry.id} className="flex justify-between gap-2">
                  <span className="truncate">{entry.actorName}: {entry.reason}</span>
                  <span className={`font-mono-num shrink-0 ${entry.delta >= 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {entry.delta >= 0 ? `+${entry.delta}%` : `${entry.delta}%`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Civil War Flashpoint */}
        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="text-[11px] text-rose-300 font-semibold uppercase">Regime Change / Civil War</div>
          <div className="flex items-center gap-2">
            {getIdeologyFlagUrl(cwIdeology) && (
              <img
                src={getIdeologyFlagUrl(cwIdeology)!}
                alt={IDEOLOGY_NAMES[cwIdeology]}
                className="w-7 h-5 object-cover border border-[#c8a557]/70 shrink-0"
              />
            )}
            <select
              value={cwIdeology}
              onChange={(e) => setCwIdeology(Number(e.target.value) as CwIdeology)}
              className="flex-1 bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
            >
              {[CwIdeology.Democratic, CwIdeology.Neutrality, CwIdeology.Communist, CwIdeology.Fascist, CwIdeology.Monarchist]
                .filter((id) => id !== pol.rulingIdeology)
                .map((id) => (
                  <option key={id} value={id}>
                    {IDEOLOGY_NAMES[id]} Uprising
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={pol.inCivilWar}
              onClick={() => {
                engine.triggerCivilWar(player.id, cwIdeology);
                onClose();
                onRefresh();
              }}
              className="px-3 py-1 hoi-btn-danger disabled:opacity-50 font-bold uppercase text-[11px] cursor-pointer"
            >
              Spark
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ArmyDoctrineModal: React.FC<ModalProps> = ({ engine, onClose, onRefresh }) => {
  const player = engine.getPlayerCountry();
  if (!player) return null;

  const selectedDoc = engine.doctrines.selectedDoctrine.get(player.id) ?? DoctrineType.SuperiorFirepower;
  const xp = Math.floor(engine.doctrines.getXp(player.id));
  const unlocked = engine.doctrines.unlockedNodes.get(player.id) ?? new Set<string>();
  const nodes = DOCTRINE_NODES[selectedDoc];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-1.5 sm:p-4 bg-black/55">
      <div className="w-full max-w-3xl xl:max-w-4xl 2xl:max-w-5xl max-h-[94dvh] hoi-panel-brass rounded-none overflow-hidden flex flex-col">
        <div className="px-3 sm:px-4 py-2 sm:py-3 hoi-header flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Swords className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="font-display text-base sm:text-lg font-bold uppercase tracking-wider text-slate-100 truncate">
              Land Warfare Doctrines &bull; <span className="font-mono-num text-amber-300">{xp} Army XP</span>
            </h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4 space-y-3 sm:space-y-4 overflow-y-auto flex-1 min-h-0">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 sm:gap-2">
            {Object.values(DoctrineType).map((doc) => (
              <button
                key={doc}
                type="button"
                onClick={() => {
                  engine.doctrines.selectDoctrine(player.id, doc);
                  onRefresh();
                }}
                className={`p-2 rounded-sm border text-xs font-display font-bold uppercase cursor-pointer ${
                  selectedDoc === doc
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {doc.replace(/([A-Z])/g, ' $1').trim()}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {nodes.map((node) => {
              const isUnlocked = unlocked.has(node.id);
              const prevUnlocked = node.tier === 1 || unlocked.has(nodes.find((x) => x.tier === node.tier - 1)!.id);
              const canUnlock = !isUnlocked && prevUnlocked && xp >= node.xpCost;
              return (
                <div
                  key={node.id}
                  className={`p-3 rounded-sm border ${
                    isUnlocked
                      ? 'bg-emerald-950/50 border-emerald-500/60'
                      : 'bg-slate-900 border-slate-700'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-display text-sm font-bold uppercase text-slate-100">
                      Tier {node.tier}: {node.title}
                    </span>
                    <span className="font-mono-num text-xs text-amber-300">{node.xpCost} XP</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{node.description}</p>
                  <button
                    type="button"
                    disabled={!canUnlock}
                    onClick={() => {
                      engine.doctrines.unlockNode(player.id, node.id);
                      onRefresh();
                    }}
                    className="mt-2.5 w-full py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold uppercase text-xs rounded-sm cursor-pointer"
                  >
                    {isUnlocked ? 'Adopted' : 'Adopt Doctrine'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ResearchModal: React.FC<ModalProps> = ({ engine, onClose, onRefresh }) => {
  const player = engine.getPlayerCountry();
  if (!player) return null;

  const maxSlots = engine.research.getMaxSlots(player.id, engine.buildings);
  const active = engine.research.activeSlotsByCountry.get(player.id) ?? [];
  const completed = engine.research.completedByCountry.get(player.id) ?? new Set<string>();
  const scientist = engine.roster.assignedScientist.get(player.id) ?? null;
  const speed = engine.research.getSpeedMultiplier(player.id, engine.buildings, scientist);
  const branches = Object.values(TechBranch);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-1.5 sm:p-4 bg-black/55">
      <div className="w-full max-w-5xl xl:max-w-6xl 2xl:max-w-7xl max-h-[94dvh] sm:max-h-[82vh] hoi-panel-brass rounded-none flex flex-col overflow-hidden">
        <div className="px-3 sm:px-4 py-2 sm:py-3 hoi-header flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span className="w-7 h-7 rounded-sm bg-[#dbe5f1] p-0.5 flex items-center justify-center shrink-0">
              <img src="/assets/aistudio/lab_ccf90645.png" alt="" className="w-full h-full object-contain" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-bold uppercase tracking-wider text-slate-100 truncate">
                National Research &amp; Development
              </h3>
              <div className="text-[10.5px] sm:text-xs text-slate-400 font-mono-num truncate">
                Slots: <span className="text-emerald-300 font-bold">{active.length}/{maxSlots}</span> &bull; Speed:{' '}
                <span className="text-sky-300 font-bold">{speed}x</span> &bull; Sci:{' '}
                <span className="text-amber-300">{scientist?.name ?? 'None'}</span>
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {branches.map((br) => (
            <div key={br} className="space-y-2">
              <div className="font-display text-sm font-bold uppercase tracking-wider text-center text-emerald-300 border-b border-slate-700 pb-1 flex items-center justify-center gap-1">
                <FlaskConical className="w-3.5 h-3.5" /> {br}
              </div>
              {TECH_TREE.filter((t) => t.branch === br).map((t) => {
                const isDone = completed.has(t.id);
                const actSlot = active.find((a) => a.techId === t.id);
                const canStart = engine.research.canStartTech(player.id, t.id, engine.buildings);
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!canStart && !actSlot}
                    onClick={() => {
                      engine.research.startTech(player.id, t.id, engine.buildings);
                      onRefresh();
                    }}
                    className={`w-full p-2.5 text-left rounded-sm border transition-colors ${
                      isDone
                        ? 'bg-emerald-950/60 border-emerald-500 text-emerald-200'
                        : actSlot
                          ? 'bg-amber-950/60 border-amber-400 text-amber-100'
                          : canStart
                            ? 'bg-slate-900 border-sky-500/60 hover:border-sky-400 text-slate-100 cursor-pointer'
                            : 'bg-slate-950 border-slate-800 text-slate-500 opacity-60'
                    }`}
                  >
                    <div className="flex justify-between text-[10px] font-mono-num text-slate-400">
                      <span>{t.eraYear}</span>
                      <span>{t.researchDays}d</span>
                    </div>
                    <div className="text-xs font-bold mt-0.5 leading-tight">{t.title}</div>
                    <div className="text-[10px] text-slate-400 mt-1">{t.description}</div>
                    {actSlot && (
                      <div className="mt-1.5 h-1.5 bg-slate-950 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${Math.round((actSlot.progressDays / actSlot.totalDays) * 100)}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const PersonnelModal: React.FC<ModalProps> = ({ engine, onClose, onRefresh }) => {
  const player = engine.getPlayerCountry();
  if (!player) return null;

  const generals = engine.roster.getGeneralsFor(player);
  const scientists = engine.roster.getScientistsFor(player);
  const activeGen = engine.roster.assignedGeneral.get(player.id);
  const activeSci = engine.roster.assignedScientist.get(player.id);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-1.5 sm:p-4 bg-black/55">
      <div className="w-full max-w-3xl xl:max-w-4xl 2xl:max-w-5xl max-h-[94dvh] hoi-panel-brass rounded-none overflow-hidden flex flex-col">
        <div className="px-3 sm:px-4 py-2 sm:py-3 hoi-header flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-sm bg-[#dbe5f1] p-0.5 flex items-center justify-center shrink-0">
              <img src="/assets/aistudio/observation_f784ed57.png" alt="" className="w-full h-full object-contain" />
            </span>
            <h3 className="font-display text-base sm:text-lg font-bold uppercase tracking-wider text-slate-100 truncate">
              High Command &amp; Science Directorate
            </h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4 grid md:grid-cols-2 gap-3 sm:gap-4 text-xs overflow-y-auto flex-1 min-h-0">
          <div className="space-y-2">
            <h4 className="font-display text-sm font-bold uppercase text-amber-300 flex items-center gap-1.5">
              <Users className="w-4 h-4" /> Field Marshals & Generals
            </h4>
            {generals.map((g) => {
              const isAssigned = activeGen?.id === g.id;
              const isWounded = (g.woundedUntilDay ?? -1) > engine.totalDays;
              const daysLeft = isWounded ? Math.max(1, Math.ceil((g.woundedUntilDay ?? 0) - engine.totalDays)) : 0;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    engine.roster.assignedGeneral.set(player.id, g);
                    onRefresh();
                  }}
                  className={`w-full p-2.5 rounded-sm border text-left flex items-center justify-between cursor-pointer ${
                    isWounded
                      ? 'bg-rose-950/35 border-rose-500/60 text-rose-100'
                      : isAssigned
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-200'
                  }`}
                >
                  <div>
                    <div className="font-bold flex items-center gap-1.5">
                      <span>{g.name}</span>
                      {isWounded && (
                        <span className="px-1 py-[0.5px] bg-rose-600/30 border border-rose-400/70 rounded-sm font-mono-num text-[9px] uppercase text-rose-200">
                          WOUNDED {daysLeft}d
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {isWounded ? 'Out of action — command bonus suspended' : g.trait}
                    </div>
                  </div>
                  <div className={`flex items-center gap-0.5 ${isWounded ? 'text-slate-500 opacity-50' : 'text-amber-400'}`}>
                    {Array.from({ length: g.skillLevel }).map((_, i) => (
                      <Star key={i} className="w-3 h-3 fill-current" />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <h4 className="font-display text-sm font-bold uppercase text-cyan-300 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4" /> Lead Research Scientists
            </h4>
            {scientists.map((s) => {
              const isAssigned = activeSci?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    engine.roster.assignedScientist.set(player.id, s);
                    onRefresh();
                  }}
                  className={`w-full p-2.5 rounded-sm border text-left flex items-center justify-between cursor-pointer ${
                    isAssigned ? 'bg-cyan-500/20 border-cyan-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-200'
                  }`}
                >
                  <div>
                    <div className="font-bold">{s.name}</div>
                    <div className="text-[11px] text-slate-400">Specialty: {s.specialty}</div>
                  </div>
                  <span className="text-[10px] font-bold uppercase text-cyan-300">
                    {isAssigned ? 'Assigned' : 'Assign'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
