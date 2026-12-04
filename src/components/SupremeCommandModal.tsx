import React, { useEffect, useState } from 'react';
import { Ban, Crown, Factory, Flag, Fuel, Globe2, Handshake, Package, ScrollText, Shield, Swords, TrendingUp, Users } from 'lucide-react';
import {
  RESOURCE_LABELS,
  RESOURCE_TYPES,
} from '../sim/economyAndIndustry';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import {
  evaluateTemplateStats,
  getTemplateEquipmentCost,
  SUPPORT_COMPANY_SPECS,
} from '../sim/militaryBalance';
import { IDEOLOGY_NAMES } from '../sim/diplomacyAndPolitics';
import { DivisionTemplate, DivisionType, ResourceType } from '../sim/types';
import { FlagSvg } from './FlagSvg';
import { Hoi4NatoSymbol } from './Hoi4NatoSymbol';

const DivisionVisualPreview: React.FC<{ template: DivisionTemplate; year: number }> = ({
  template,
  year,
}) => {
  const era =
    year <= 1924 ? 'WW1' : year <= 1948 ? 'WW2' : year <= 1990 ? 'Cold War' : 'Modern';
  const accent =
    template.primaryType === DivisionType.HeavyTank || template.primaryType === DivisionType.Tank
      ? '#f59e0b'
      : template.primaryType === DivisionType.RocketArtillery || template.primaryType === DivisionType.Artillery
        ? '#fb7185'
        : template.primaryType === DivisionType.SpecialForces || template.primaryType === DivisionType.Paratroopers
          ? '#38bdf8'
          : '#34d399';
  const bodyTone =
    era === 'WW1' ? '#7c6f52' : era === 'WW2' ? '#5e6b4c' : era === 'Cold War' ? '#4f5d47' : '#3e5446';

  return (
    <div className="bg-[#08101c] border border-slate-700/90 rounded-sm p-2.5 space-y-2">
      <div className="flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-2">
          <Hoi4NatoSymbol divisionType={template.primaryType} className="w-6 h-4 text-amber-300" />
          <span className="font-display font-bold uppercase tracking-wider text-slate-100">
            Formation Model &bull; {template.primaryType}
          </span>
        </div>
        <span className="px-1.5 py-0.5 text-[10px] font-mono-num uppercase bg-slate-800 border border-slate-600 rounded-sm text-amber-200">
          {era} Kit ({year})
        </span>
      </div>
      <svg viewBox="0 0 320 96" className="w-full h-24 rounded-sm border border-slate-800 bg-[#0b1523]">
        <defs>
          <pattern id="divGridPat" width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M 16 0 L 0 0 0 16" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="320" height="96" fill="url(#divGridPat)" />
        {/* Ground plinth shadow */}
        <ellipse cx="160" cy="78" rx="134" ry="11" fill="rgba(15,23,42,0.75)" stroke={accent} strokeOpacity="0.35" strokeWidth="1" />

        {/* Infantry / Paratrooper / SpecOps squads */}
        {Array.from({ length: Math.min(5, Math.max(template.infantryBattalions, template.primaryType === DivisionType.Paratroopers || template.primaryType === DivisionType.SpecialForces ? 3 : 0)) }).map((_, i) => {
          const x = 30 + i * 24;
          const isPara = template.primaryType === DivisionType.Paratroopers;
          const isSf = template.primaryType === DivisionType.SpecialForces;
          return (
            <g key={`inf_${i}`} transform={`translate(${x}, 48)`}>
              {isPara && (
                <path d="M -8 -20 Q 0 -30 8 -20 M -7 -20 L 0 -8 M 7 -20 L 0 -8" fill="none" stroke="#e2e8f0" strokeWidth="1.1" />
              )}
              <circle cx="0" cy="-10" r="3.4" fill={isSf ? '#0f172a' : bodyTone} stroke={isSf ? '#38bdf8' : '#cbd5e1'} strokeWidth="0.9" />
              {isSf && <circle cx="1.6" cy="-10.5" r="1.1" fill="#22d3ee" />}
              <rect x="-3.5" y="-6.5" width="7" height="11" rx="1.5" fill={isSf ? '#1e293b' : bodyTone} stroke="#94a3b8" strokeWidth="0.6" />
              <line x1="-1.5" y1="4.5" x2="-2" y2="12" stroke="#94a3b8" strokeWidth="1.6" />
              <line x1="1.5" y1="4.5" x2="2" y2="12" stroke="#94a3b8" strokeWidth="1.6" />
              <line x1="3" y1="-2" x2="11" y2="-4.5" stroke="#e2e8f0" strokeWidth="1.4" />
            </g>
          );
        })}

        {/* Motorized / Mechanized vehicles */}
        {Array.from({ length: Math.min(3, template.motorizedBattalions) }).map((_, i) => {
          const x = 62 + i * 38;
          const isMech = template.primaryType === DivisionType.Mechanized;
          return (
            <g key={`mot_${i}`} transform={`translate(${x}, 63)`}>
              <rect x="-13" y="-8" width="26" height="9" rx="2" fill={bodyTone} stroke="#cbd5e1" strokeWidth="0.8" />
              <polygon points="-8,-8 -3,-13 10,-13 12,-8" fill={bodyTone} stroke="#94a3b8" strokeWidth="0.7" />
              {isMech ? (
                <>
                  <rect x="-12" y="1" width="24" height="4" rx="2" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.8" />
                  <line x1="3" y1="-11.5" x2="15" y2="-13" stroke="#e2e8f0" strokeWidth="1.4" />
                </>
              ) : (
                <>
                  <circle cx="-8" cy="3" r="3" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
                  <circle cx="8" cy="3" r="3" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
                </>
              )}
            </g>
          );
        })}

        {/* Tanks / Heavy Tanks */}
        {Array.from({ length: Math.min(3, template.tankBattalions) }).map((_, i) => {
          const x = 165 + i * 44;
          const isHeavy = template.primaryType === DivisionType.HeavyTank;
          const sc = isHeavy ? 1.18 : 1.0;
          return (
            <g key={`tnk_${i}`} transform={`translate(${x}, 61) scale(${sc})`}>
              <rect x="-15" y="1" width="30" height="5.5" rx="2.5" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.9" />
              <polygon points="-13,1 -10,-6 11,-6 14,1" fill={bodyTone} stroke="#cbd5e1" strokeWidth="0.8" />
              <rect x="-7" y="-12" width="14" height="6" rx="1.5" fill={isHeavy ? '#475569' : bodyTone} stroke={accent} strokeWidth="0.9" />
              <line x1="6" y1="-9.5" x2={isHeavy ? '22' : '18'} y2="-10.5" stroke="#e2e8f0" strokeWidth={isHeavy ? '2.4' : '1.8'} />
            </g>
          );
        })}

        {/* Artillery / Rocket Artillery */}
        {Array.from({ length: Math.min(2, template.artilleryBattalions) }).map((_, i) => {
          const x = 230 + i * 38;
          const isRocket = template.primaryType === DivisionType.RocketArtillery;
          return (
            <g key={`art_${i}`} transform={`translate(${x}, 65)`}>
              {isRocket ? (
                <>
                  <rect x="-12" y="-7" width="24" height="8" rx="1.5" fill={bodyTone} stroke="#fb7185" strokeWidth="0.9" />
                  <rect x="-8" y="-16" width="14" height="7" transform="rotate(-18)" fill="#b91c1c" stroke="#fecdd3" strokeWidth="0.8" />
                  <circle cx="-7" cy="3" r="2.6" fill="#0f172a" stroke="#cbd5e1" strokeWidth="0.9" />
                  <circle cx="7" cy="3" r="2.6" fill="#0f172a" stroke="#cbd5e1" strokeWidth="0.9" />
                </>
              ) : (
                <>
                  <line x1="-11" y1="3" x2="-1" y2="-3" stroke="#94a3b8" strokeWidth="1.8" />
                  <circle cx="2" cy="1" r="4" fill="#1e293b" stroke="#cbd5e1" strokeWidth="1" />
                  <line x1="1" y1="-2" x2="18" y2="-12" stroke="#e2e8f0" strokeWidth="2.1" />
                </>
              )}
            </g>
          );
        })}

        {/* Helicopters */}
        {Array.from({ length: Math.min(2, template.heliBattalions) }).map((_, i) => {
          const x = 218 + i * 48;
          return (
            <g key={`heli_${i}`} transform={`translate(${x}, 24)`}>
              <ellipse cx="0" cy="0" rx="11" ry="4" fill="#334155" stroke="#38bdf8" strokeWidth="0.8" />
              <line x1="-10" y1="0" x2="-20" y2="-2" stroke="#94a3b8" strokeWidth="1.8" />
              <line x1="-16" y1="-7" x2="16" y2="-7" stroke="#e2e8f0" strokeWidth="1.4" />
              <line x1="0" y1="-4" x2="0" y2="-7" stroke="#94a3b8" strokeWidth="1.4" />
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-num text-slate-300">
        <span>INF {template.infantryBattalions}</span>
        <span>&bull; MOT {template.motorizedBattalions}</span>
        <span>&bull; ARM {template.tankBattalions}</span>
        <span>&bull; ART {template.artilleryBattalions}</span>
        <span>&bull; AIR {template.heliBattalions}</span>
        {(template.supportCompanies?.length ?? 0) > 0 && (
          <span className="text-emerald-300 ml-auto">
            Support: {template.supportCompanies!.map((s) => s.toUpperCase()).join(', ')}
          </span>
        )}
      </div>
    </div>
  );
};

export type SupremeTab =
  | 'focus'
  | 'decisions'
  | 'industry'
  | 'trade'
  | 'designer'
  | 'recruit'
  | 'diplomacy'
  | 'theaters';

interface SupremeCommandModalProps {
  engine: GrandStrategyEngine;
  initialTab?: SupremeTab;
  initialInspectedCountryId?: number | null;
  onOpenInfluence?: (countryId: number) => void;
  onSwitchToGsMode?: () => void;
  onClose: () => void;
  onRefresh: () => void;
}

export const SupremeCommandModal: React.FC<SupremeCommandModalProps> = ({
  engine,
  initialTab = 'focus',
  initialInspectedCountryId,
  onOpenInfluence,
  onSwitchToGsMode,
  onClose,
  onRefresh,
}) => {
  const [tab, setTab] = useState<SupremeTab>(initialTab);
  const [selectedTplId, setSelectedTplId] = useState<string>('');
  const [dipQuery, setDipQuery] = useState('');
  const [dipView, setDipView] = useState<'web' | 'directory' | 'ledger'>('web');
  const [inspectedDipId, setInspectedDipId] = useState<number>(
    initialInspectedCountryId ?? engine.playerCountryId
  );
  const [tradeRes, setTradeRes] = useState<ResourceType>('oil');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialInspectedCountryId !== undefined && initialInspectedCountryId !== null) {
      const c = engine.grid.getCountry(initialInspectedCountryId);
      if (c && c.pixelCount > 0) {
        setInspectedDipId(initialInspectedCountryId);
      }
    }
  }, [initialInspectedCountryId, engine]);

  const player = engine.getPlayerCountry();
  if (!player) return null;

  const pp = Math.floor(engine.focus.politicalPower.get(player.id) ?? 0);
  const tree = engine.focus.getTree(player.id);
  const activeFocusId = engine.focus.activeFocusId.get(player.id);
  const decisions = engine.focus.decisionsByCountry.get(player.id) ?? [];
  const lines = engine.production.linesByCountry.get(player.id) ?? [];
  const totalMil = engine.production.getTotalFactories(player.id);
  const usedMil = engine.production.getUsedFactories(player.id);
  const templates = engine.templates.getTemplates(player.id);
  const activeTpl = templates.find((t) => t.templateId === selectedTplId) ?? templates[0];
  const trainingQueue = engine.production.trainingByCountry.get(player.id) ?? [];
  const eq = engine.equipment.getPool(player.id);
  const enemies = engine.diplomacy.getWarEnemies(player.id);
  const tradeLaw = engine.laws.getTradeSpec(player.id);
  const resSnap = engine.resources.getSnapshot(player.id, engine.buildings, lines, tradeLaw.exportRatio);

  const tabs: Array<{ id: SupremeTab; label: string; icon: React.ReactNode }> = [
    { id: 'focus', label: 'Focus Tree', icon: <Crown className="w-3.5 h-3.5" /> },
    { id: 'decisions', label: 'Decisions', icon: <ScrollText className="w-3.5 h-3.5" /> },
    { id: 'industry', label: 'Military Industry', icon: <Factory className="w-3.5 h-3.5" /> },
    { id: 'trade', label: 'Trade & Resources', icon: <Fuel className="w-3.5 h-3.5" /> },
    { id: 'designer', label: 'Division Designer', icon: <Shield className="w-3.5 h-3.5" /> },
    { id: 'recruit', label: 'Recruit & Deploy', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'diplomacy', label: 'Diplomacy', icon: <Flag className="w-3.5 h-3.5" /> },
    { id: 'theaters', label: 'War Theaters', icon: <Swords className="w-3.5 h-3.5" /> },
  ];

  const foreignCountries = engine.grid
    .getAllCountries()
    .filter((c) => c.id !== player.id && c.pixelCount > 0 && c.name.toLowerCase().includes(dipQuery.toLowerCase()))
    .sort((a, b) => b.gdpBillions - a.gdpBillions);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-1.5 sm:p-4 bg-black/50">
      <div className="w-full max-w-5xl xl:max-w-6xl 2xl:max-w-7xl h-[94dvh] sm:h-[78vh] 2xl:h-[82vh] bg-[#0b121c]/95 border border-slate-600/90 rounded-sm shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-3 sm:px-4 py-2 sm:py-3 bg-[#101a28] border-b border-slate-700 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <FlagSvg country={player} className="w-7 h-4 sm:w-9 sm:h-5 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-xl font-bold uppercase tracking-wider text-slate-100 truncate">
                Supreme Command Headquarters
              </h2>
              <div className="text-[10.5px] sm:text-xs text-slate-400 font-mono-num truncate">
                PP: <span className="text-sky-300 font-semibold">{pp}</span> &bull; Mil:{' '}
                <span className="text-amber-300 font-semibold">{usedMil}/{totalMil}</span> &bull; MP:{' '}
                <span className="text-emerald-300 font-semibold">{Math.round(eq.manpower).toLocaleString()}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm text-xs font-semibold text-slate-200 shrink-0 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* 7 Tabs */}
        <div className="flex items-center gap-1 px-2 sm:px-3 pt-1.5 sm:pt-2 bg-[#0d1521] border-b border-slate-700 overflow-x-auto no-scrollbar shrink-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              data-supreme-tab={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'border-amber-400 text-amber-300 bg-slate-800/70'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4">
          {tab === 'focus' && (
            <div className="overflow-x-auto">
              <div className="text-xs text-slate-400 mb-3">
                Select a National Focus to steer industrial mobilization, domestic stability, military doctrine, or historical directives.
              </div>
              <div className="grid grid-cols-7 gap-2 min-w-[780px]">
                {[0, 1, 2, 3, 4, 5, 6].map((col) => (
                  <div key={col} className="space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-center text-slate-400 pb-1 border-b border-slate-800">
                      {col <= 1 ? 'Industry' : col === 2 ? 'Domestic' : col <= 4 ? 'Land Forces' : col === 5 ? 'Air & Sea' : 'Special Path'}
                    </div>
                    {tree
                      .filter((f) => f.gridColumn === col)
                      .sort((a, b) => a.gridRow - b.gridRow)
                      .map((f) => {
                        const isActive = activeFocusId === f.id;
                        const canStart = engine.focus.canStartFocus(player.id, f.id);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            disabled={!canStart && !isActive}
                            onClick={() => {
                              engine.focus.startFocus(player.id, f.id);
                              onRefresh();
                            }}
                            className={`w-full p-2 rounded-sm border text-left transition-colors ${
                              f.isCompleted
                                ? 'bg-emerald-950/60 border-emerald-500/70 text-emerald-200'
                                : isActive
                                  ? 'bg-amber-950/70 border-amber-400 text-amber-100'
                                  : canStart
                                    ? 'bg-slate-900 border-sky-500/60 hover:border-sky-400 text-slate-100 cursor-pointer'
                                    : 'bg-slate-950/80 border-slate-800 text-slate-500 opacity-65'
                            }`}
                          >
                            <div className="text-[11px] font-bold leading-tight">{f.title}</div>
                            <div className="text-[10px] text-slate-400 mt-1 font-mono-num">
                              {f.isCompleted
                                ? 'Completed'
                                : isActive
                                  ? `${Math.round((f.currentProgressDays / f.durationDays) * 100)}%`
                                  : `${f.durationDays}d`}
                            </div>
                          </button>
                        );
                      })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'decisions' && (
            <div className="grid sm:grid-cols-2 gap-3">
              {decisions.map((d) => (
                <div
                  key={d.id}
                  className="bg-slate-900/90 border border-slate-700 p-3.5 rounded-sm flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="font-display text-base font-bold uppercase text-slate-100">{d.title}</h4>
                      <span className="font-mono-num text-xs text-sky-300 font-semibold">{d.politicalPowerCost} PP</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{d.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(d.isOneTime && d.completed) || pp < d.politicalPowerCost}
                    onClick={() => {
                      engine.enactDecision(d.id);
                      onRefresh();
                    }}
                    className="w-full py-1.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-display font-bold uppercase text-xs tracking-wider rounded-sm cursor-pointer"
                  >
                    {d.completed ? 'Enacted' : 'Enact Decision'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'industry' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs bg-slate-900 border border-slate-700 p-3 rounded-sm">
                <span className="text-slate-300">
                  Allocated Military Factories: <strong className="font-mono-num text-amber-300">{usedMil} / {totalMil}</strong>
                </span>
                <span className="font-mono-num text-slate-400">
                  Reserves: {eq.tanks} Tanks &bull; {eq.artillery} Arty &bull; {eq.motorizedVehicles} Trucks &bull; {eq.helis} Helis
                </span>
              </div>
              {lines.map((line) => (
                <div
                  key={line.id}
                  className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm flex items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-base font-bold uppercase text-slate-100">{line.label}</div>
                    <div className="mt-1 h-2 bg-slate-950 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${Math.round(line.progress * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-xs font-mono-num text-slate-400">
                    Eff {Math.round(line.efficiency * 100)}%
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        engine.production.adjustLineFactories(player.id, line.id, -1);
                        onRefresh();
                      }}
                      className="w-7 h-7 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm font-bold text-slate-200 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-mono-num font-bold text-amber-300">
                      {line.assignedFactories}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        engine.production.adjustLineFactories(player.id, line.id, 1);
                        onRefresh();
                      }}
                      className="w-7 h-7 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm font-bold text-slate-200 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'trade' && (
            <div className="space-y-4">
              {/* Top Fuel & Trade Balance Banner */}
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-slate-900 border border-slate-700 p-3 rounded-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 uppercase font-display font-bold">National Fuel Reserve</span>
                    <span className={`font-mono-num font-bold ${resSnap.fuelLevel < 20 ? 'text-rose-400' : 'text-amber-300'}`}>
                      {Math.round(resSnap.fuelLevel)}% ({resSnap.dailyFuelNet >= 0 ? `+${resSnap.dailyFuelNet}` : resSnap.dailyFuelNet}/d)
                    </span>
                  </div>
                  <div className="mt-2 h-2 bg-slate-950 rounded-sm overflow-hidden">
                    <div
                      className={`h-full ${resSnap.fuelLevel < 20 ? 'bg-rose-500' : 'bg-amber-400'}`}
                      style={{ width: `${Math.round(resSnap.fuelLevel)}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1.5">
                    Low fuel cuts Armored &amp; Air Cavalry speed and combat power by up to 35%.
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-700 p-3 rounded-sm flex flex-col justify-between">
                  <div className="text-slate-400 uppercase font-display font-bold">Trade Law &amp; Market Access</div>
                  <div className="font-display text-base font-bold text-sky-300 mt-1">{tradeLaw.label}</div>
                  <div className="text-[11px] font-mono-num text-slate-300">
                    Market Export Share: {Math.round(tradeLaw.exportRatio * 100)}%
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-700 p-3 rounded-sm flex flex-col justify-between">
                  <div className="text-slate-400 uppercase font-display font-bold">Civilian Factory Trade Balance</div>
                  <div className="grid grid-cols-2 gap-2 mt-1 font-mono-num text-sm">
                    <div>
                      <span className="text-slate-400 text-[10px] block">SPENT ON IMPORTS</span>
                      <span className="text-rose-300 font-bold">-{resSnap.civsSpentOnImports} Civ</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">EXPORT REVENUE</span>
                      <span className="text-emerald-300 font-bold">+{resSnap.civsEarnedFromExports} Civ</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Strategic Resource Matrix */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {RESOURCE_TYPES.map((r) => {
                  const bal = resSnap.balance[r];
                  const isSel = tradeRes === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTradeRes(r)}
                      className={`p-2.5 rounded-sm border text-left cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-xs font-bold uppercase">{RESOURCE_LABELS[r]}</span>
                        <span className={`font-mono-num text-xs font-bold ${bal < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {bal >= 0 ? `+${bal}` : bal}
                        </span>
                      </div>
                      <div className="mt-1.5 text-[10px] font-mono-num text-slate-400 space-y-0.5">
                        <div>Yield {resSnap.extracted[r]} &bull; Exp -{resSnap.exportedToMarket[r]}</div>
                        <div>Imp +{resSnap.imported[r]} &bull; Need {resSnap.demand[r]}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Global Trade Partners for Selected Resource */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <h4 className="font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                    Global {RESOURCE_LABELS[tradeRes]} Exporters (1 Civ Factory = +8 Units)
                  </h4>
                  <span className="text-slate-400">
                    Cannot trade with hostile or embargoed nations
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {engine.grid
                    .getAllCountries()
                    .filter((c) => {
                      if (c.id === player.id || c.pixelCount <= 0) return false;
                      if (engine.isHostileTo(player.id, c.id)) return false;
                      if (engine.diplomacy.isEmbargoed(player.id, c.id)) return false;
                      return true;
                    })
                    .map((c) => {
                      const exLaw = engine.laws.getTradeSpec(c.id);
                      const cExtracted = engine.resources.getExtracted(c.id, engine.buildings)[tradeRes];
                      const exportPool = Math.floor(cExtracted * Math.max(0.15, exLaw.exportRatio));
                      const activeDeal = engine.resources.tradeDeals.find(
                        (d) => d.importerId === player.id && d.exporterId === c.id && d.resource === tradeRes
                      );
                      const civs = activeDeal?.civFactories ?? 0;
                      return { c, exportPool, civs };
                    })
                    .filter((row) => row.exportPool >= 4 || row.civs > 0)
                    .sort((a, b) => b.civs - a.civs || b.exportPool - a.exportPool)
                    .slice(0, 24)
                    .map(({ c, exportPool, civs }) => (
                      <div
                        key={c.id}
                        className="bg-slate-900 border border-slate-700 p-2.5 rounded-sm flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FlagSvg country={c} className="w-6 h-4 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-100 truncate">{c.name}</div>
                            <div className="text-[10px] font-mono-num text-slate-400">
                              Export Pool: <span className="text-sky-300">{exportPool}</span>
                              {civs > 0 && <span className="text-emerald-300 ml-1.5">Importing +{civs * 8}</span>}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={civs <= 0}
                            onClick={() => {
                              engine.setTradeDeal(c.id, tradeRes, civs - 1);
                              onRefresh();
                            }}
                            className="w-6 h-6 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-600 rounded-sm font-bold cursor-pointer"
                          >
                            -
                          </button>
                          <span className="w-10 text-center font-mono-num font-bold text-amber-300">
                            {civs} Civ
                          </span>
                          <button
                            type="button"
                            disabled={civs >= 8}
                            onClick={() => {
                              engine.setTradeDeal(c.id, tradeRes, civs + 1);
                              onRefresh();
                            }}
                            className="w-6 h-6 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-600 rounded-sm font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'designer' && activeTpl && (
            <div className="grid md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                {templates.map((t) => (
                  <button
                    key={t.templateId}
                    type="button"
                    onClick={() => setSelectedTplId(t.templateId)}
                    className={`w-full p-2.5 text-left rounded-sm border text-xs cursor-pointer ${
                      t.templateId === activeTpl.templateId
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-display text-sm font-bold uppercase">{t.templateName}</div>
                    <div className="text-[11px] text-slate-400">
                      {t.primaryType} &bull; {(t.supportCompanies?.length ?? 0)} Support Co.
                    </div>
                  </button>
                ))}
              </div>
              <div className="md:col-span-2 bg-slate-900 border border-slate-700 p-4 rounded-sm space-y-3">
                <h4 className="font-display text-lg font-bold uppercase text-amber-300">
                  {activeTpl.templateName} Battalions &amp; Support
                </h4>
                <DivisionVisualPreview
                  template={activeTpl}
                  year={Math.floor(engine.customYearOverride ?? engine.scenario.year)}
                />
                {(
                  [
                    ['infantryBattalions', 'Infantry Battalions'],
                    ['tankBattalions', 'Armor Battalions'],
                    ['motorizedBattalions', 'Motorized Battalions'],
                    ['artilleryBattalions', 'Artillery Battalions'],
                    ['heliBattalions', 'Air Cavalry Squadrons'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} className="flex items-center justify-between text-xs border-b border-slate-800 pb-2">
                    <span className="text-slate-200">{label}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          engine.templates.updateTemplateBattalion(player.id, activeTpl.templateId, field, -1);
                          onRefresh();
                        }}
                        className="w-7 h-7 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm cursor-pointer"
                      >
                        -
                      </button>
                      <span className="w-6 text-center font-mono-num font-bold">{activeTpl[field]}</span>
                      <button
                        type="button"
                        onClick={() => {
                          engine.templates.updateTemplateBattalion(player.id, activeTpl.templateId, field, 1);
                          onRefresh();
                        }}
                        className="w-7 h-7 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}

                {/* Support Companies */}
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-display font-bold uppercase tracking-wider text-slate-300">
                    Support Companies (Toggle up to 5)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {SUPPORT_COMPANY_SPECS.map((sp) => {
                      const active = activeTpl.supportCompanies?.includes(sp.id) ?? false;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => {
                            engine.toggleSupportCompany(activeTpl.templateId, sp.id);
                            onRefresh();
                          }}
                          className={`p-2 rounded-sm border text-left cursor-pointer ${
                            active
                              ? 'bg-emerald-950/70 border-emerald-400 text-emerald-100'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                          }`}
                        >
                          <div className="font-display text-xs font-bold uppercase">{sp.label}</div>
                          <div className="text-[10px] text-slate-400">{sp.bonusText}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(() => {
                  const s = evaluateTemplateStats(activeTpl);
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 text-[11px] font-mono-num">
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Soft: </span>{s.softAttack}</div>
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Hard: </span>{s.hardAttack}</div>
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Def: </span>{s.defense}</div>
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Brk: </span>{s.breakthrough}</div>
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Org: </span>{s.maxOrg}</div>
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Arm: </span>{s.armor}</div>
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Prc: </span>{s.piercing}</div>
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Spd: </span>{s.speed}</div>
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Width: </span>{s.combatWidth}</div>
                      <div className="bg-slate-950 p-2 rounded-sm"><span className="text-slate-400">Sup: </span>{s.supplyUse}</div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {tab === 'recruit' && (
            <div className="space-y-3">
              {engine.isRtsMode && (
                <div
                  data-testid="rts-recruit-lock-banner"
                  className="bg-amber-950/80 border border-amber-500/80 p-3 rounded-sm flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100"
                >
                  <div>
                    <span className="font-display font-bold uppercase tracking-wider text-amber-300">
                      GS Mode Only:
                    </span>{' '}
                    Training and deploying troops is disabled in zoomed-in RTS Mode. Zoom out or return to Grand Strategy view.
                  </div>
                  {onSwitchToGsMode && (
                    <button
                      type="button"
                      onClick={onSwitchToGsMode}
                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold uppercase text-[11px] rounded-sm cursor-pointer shrink-0"
                    >
                      Switch to GS Mode
                    </button>
                  )}
                </div>
              )}
              <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2.5">
                <h4 className="font-display text-sm font-bold uppercase tracking-wider text-slate-300">
                  Train New Division
                </h4>
                {activeTpl && (
                  <DivisionVisualPreview
                    template={activeTpl}
                    year={Math.floor(engine.customYearOverride ?? engine.scenario.year)}
                  />
                )}
                {templates.map((t) => {
                  const cost = getTemplateEquipmentCost(t);
                  const ok = engine.equipment.canAfford(player.id, cost);
                  const isSelected = activeTpl?.templateId === t.templateId;
                  return (
                    <div
                      key={t.templateId}
                      onClick={() => setSelectedTplId(t.templateId)}
                      className={`p-3 rounded-sm border flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-sky-950/50 border-sky-400'
                          : 'bg-slate-900 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Hoi4NatoSymbol divisionType={t.primaryType} className="w-6 h-4 text-amber-300 shrink-0" />
                        <div>
                          <div className="font-display text-sm font-bold uppercase text-slate-100">{t.templateName}</div>
                          <div className="text-[11px] font-mono-num text-slate-400">
                            {cost.manpower.toLocaleString()} MP &bull; {cost.tanks} Tnk &bull; {cost.artillery} Art &bull; {cost.motorizedVehicles} Mot
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!ok || engine.isRtsMode}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTplId(t.templateId);
                          engine.recruitDivision(t.templateId);
                          onRefresh();
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-display font-bold uppercase text-xs rounded-sm cursor-pointer shrink-0"
                      >
                        {engine.isRtsMode ? 'GS Only' : 'Train'}
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="space-y-2.5">
                <h4 className="font-display text-sm font-bold uppercase tracking-wider text-slate-300">
                  Active Training Queue ({trainingQueue.length}/8)
                </h4>
                {trainingQueue.length === 0 ? (
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-sm text-xs text-slate-400">
                    No divisions currently in training.
                  </div>
                ) : (
                  trainingQueue.map((item) => (
                    <div key={item.id} className="bg-slate-900 border border-slate-700 p-3 rounded-sm space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-100">{item.templateName}</span>
                        <span className="font-mono-num text-amber-300">{Math.round(item.progress * 100)}%</span>
                      </div>
                      <div className="h-2 bg-slate-950 rounded-sm overflow-hidden">
                        <div className="h-full bg-emerald-400" style={{ width: `${Math.round(item.progress * 100)}%` }} />
                      </div>
                      <button
                        type="button"
                        disabled={item.progress < 0.2 || engine.isRtsMode}
                        onClick={() => {
                          engine.deployTrainingEarly(item.id);
                          onRefresh();
                        }}
                        className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-[11px] font-bold uppercase rounded-sm cursor-pointer"
                      >
                        {engine.isRtsMode ? 'GS Mode Only' : 'Deploy Early (≥20%)'}
                      </button>
                    </div>
                  ))
                )}
              </div>
              </div>
            </div>
          )}

          {tab === 'diplomacy' && (() => {
            const allActiveCountries = engine.grid
              .getAllCountries()
              .filter((c) => c.pixelCount > 0)
              .sort((a, b) => b.gdpBillions - a.gdpBillions);
            const focusCountry =
              allActiveCountries.find((c) => c.id === inspectedDipId) ?? player;
            const focusMasterId = engine.diplomacy.getMaster(focusCountry.id);
            const focusMaster = focusMasterId !== null ? engine.grid.getCountry(focusMasterId) : null;
            const focusPuppets = engine.diplomacy
              .getPuppetsOf(focusCountry.id)
              .map((id) => engine.grid.getCountry(id))
              .filter((c): c is NonNullable<typeof c> => Boolean(c && c.pixelCount > 0));
            const focusGuarantors = engine.diplomacy
              .getGuarantorsOf(focusCountry.id)
              .map((id) => engine.grid.getCountry(id))
              .filter((c): c is NonNullable<typeof c> => Boolean(c && c.pixelCount > 0));
            const focusGuaranteed = engine.diplomacy
              .getGuaranteedTargets(focusCountry.id)
              .map((id) => engine.grid.getCountry(id))
              .filter((c): c is NonNullable<typeof c> => Boolean(c && c.pixelCount > 0));
            const focusEmbargoedBy = engine.diplomacy
              .getEmbargoedBy(focusCountry.id)
              .map((id) => engine.grid.getCountry(id))
              .filter((c): c is NonNullable<typeof c> => Boolean(c && c.pixelCount > 0));
            const focusEmbargoes = engine.diplomacy
              .getEmbargoedTargets(focusCountry.id)
              .map((id) => engine.grid.getCountry(id))
              .filter((c): c is NonNullable<typeof c> => Boolean(c && c.pixelCount > 0));
            const focusWars = engine.diplomacy
              .getWarEnemies(focusCountry.id)
              .map((id) => engine.grid.getCountry(id))
              .filter((c): c is NonNullable<typeof c> => Boolean(c && c.pixelCount > 0));
            const focusNaps = engine.diplomacy
              .getNapPartners(focusCountry.id)
              .map((id) => engine.grid.getCountry(id))
              .filter((c): c is NonNullable<typeof c> => Boolean(c && c.pixelCount > 0));
            const focusInfluencers = engine.diplomacy.getForeignInfluencers(focusCountry.id);
            const focusTradeDeals = engine.resources.tradeDeals.filter(
              (d) => d.importerId === focusCountry.id || d.exporterId === focusCountry.id
            );
            const focusAlliance = engine.alliances.getAllianceOf(focusCountry.id);
            const focusIdeology =
              IDEOLOGY_NAMES[engine.politics.getState(focusCountry.id).rulingIdeology] ?? 'Neutral';

            const allGuaranteesList = Array.from(engine.diplomacy.guarantees)
              .map((k) => {
                const [gId, tId] = k.split(':').map(Number);
                return { g: engine.grid.getCountry(gId), t: engine.grid.getCountry(tId) };
              })
              .filter((row) => row.g && row.t && row.g.pixelCount > 0 && row.t.pixelCount > 0);

            const allEmbargoesList = Array.from(engine.diplomacy.embargoes)
              .map((k) => {
                const [aId, tId] = k.split(':').map(Number);
                return { a: engine.grid.getCountry(aId), t: engine.grid.getCountry(tId) };
              })
              .filter((row) => row.a && row.t && row.a.pixelCount > 0 && row.t.pixelCount > 0);

            const allWarsList = Array.from(engine.diplomacy.activeWars)
              .map((k) => {
                const [aId, bId] = k.split(':').map(Number);
                return { a: engine.grid.getCountry(aId), b: engine.grid.getCountry(bId) };
              })
              .filter((row) => row.a && row.b && row.a.pixelCount > 0 && row.b.pixelCount > 0);

            return (
              <div className="space-y-3">
                {/* Diplomacy Sub-Mode Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="diplo-subtab-web"
                      onClick={() => setDipView('web')}
                      className={`px-3 py-1.5 rounded-sm border font-display text-xs font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1.5 ${
                        dipView === 'web'
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <Globe2 className="w-3.5 h-3.5" /> Global Web Inspector
                    </button>
                    <button
                      type="button"
                      data-testid="diplo-subtab-directory"
                      onClick={() => setDipView('directory')}
                      className={`px-3 py-1.5 rounded-sm border font-display text-xs font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1.5 ${
                        dipView === 'directory'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" /> Nation Actions
                    </button>
                    <button
                      type="button"
                      data-testid="diplo-subtab-ledger"
                      onClick={() => setDipView('ledger')}
                      className={`px-3 py-1.5 rounded-sm border font-display text-xs font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1.5 ${
                        dipView === 'ledger'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <Handshake className="w-3.5 h-3.5" /> Global Trade &amp; Pacts ({engine.resources.tradeDeals.length} Deals)
                    </button>
                  </div>
                  <div className="text-xs font-mono-num text-amber-300 tabular-nums">
                    World Tension: {Math.round(engine.diplomacy.worldTension)}% &bull; Guar: {allGuaranteesList.length} &bull; Emb: {allEmbargoesList.length}
                  </div>
                </div>

                {dipView === 'web' && (
                  <div className="space-y-3" data-testid="global-diplo-web-panel">
                    {/* Nation Selector Header */}
                    <div className="bg-slate-900/95 border border-slate-700 p-3 rounded-sm flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <FlagSvg country={focusCountry} className="w-10 h-6 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-display text-lg font-bold uppercase text-slate-100 truncate">
                            {focusCountry.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {focusIdeology} &bull; {focusAlliance ? focusAlliance.name : 'Non-Aligned'}
                            {focusMaster ? ` · Puppet of ${focusMaster.name}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          data-testid="diplo-web-country-select"
                          value={focusCountry.id}
                          onChange={(e) => setInspectedDipId(Number(e.target.value))}
                          className="bg-slate-950 border border-slate-600 rounded-sm px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                        >
                          {allActiveCountries.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} (${c.gdpBillions}B)
                            </option>
                          ))}
                        </select>
                        {focusCountry.id !== player.id && onOpenInfluence && (
                          <button
                            type="button"
                            onClick={() => onOpenInfluence(focusCountry.id)}
                            className="px-2.5 py-1.5 bg-amber-600/85 hover:bg-amber-500 text-slate-950 font-display text-xs font-bold uppercase rounded-sm flex items-center gap-1 cursor-pointer"
                          >
                            <TrendingUp className="w-3.5 h-3.5" /> Influence &amp; Arms
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 6-Card Global Diplomatic & Trade Matrix */}
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                      {/* 1. Guaranteed By */}
                      <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2">
                        <div className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                          Guaranteed By ({focusGuarantors.length})
                        </div>
                        {focusGuarantors.length === 0 ? (
                          <div className="text-[11px] text-slate-500">No foreign independence guarantees.</div>
                        ) : (
                          <div className="space-y-1 max-h-36 overflow-y-auto">
                            {focusGuarantors.map((g) => (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => setInspectedDipId(g.id)}
                                className="w-full px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-sm flex items-center justify-between gap-2 text-left cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <FlagSvg country={g} className="w-5 h-3.5 shrink-0" />
                                  <span className="truncate text-slate-200 font-medium">{g.name}</span>
                                </span>
                                <span className="text-[10px] text-amber-300 shrink-0">Guarantor</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 2. Guarantees Given */}
                      <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2">
                        <div className="font-display text-xs font-bold uppercase tracking-wider text-sky-300">
                          Guarantees Given ({focusGuaranteed.length})
                        </div>
                        {focusGuaranteed.length === 0 ? (
                          <div className="text-[11px] text-slate-500">Not guaranteeing any foreign nations.</div>
                        ) : (
                          <div className="space-y-1 max-h-36 overflow-y-auto">
                            {focusGuaranteed.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setInspectedDipId(t.id)}
                                className="w-full px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-sm flex items-center justify-between gap-2 text-left cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <FlagSvg country={t} className="w-5 h-3.5 shrink-0" />
                                  <span className="truncate text-slate-200 font-medium">{t.name}</span>
                                </span>
                                <span className="text-[10px] text-sky-300 shrink-0">Protected</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 3. Embargoed By & Embargoes Imposed */}
                      <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2">
                        <div className="font-display text-xs font-bold uppercase tracking-wider text-rose-300">
                          Trade Embargoes ({focusEmbargoedBy.length} In · {focusEmbargoes.length} Out)
                        </div>
                        {focusEmbargoedBy.length === 0 && focusEmbargoes.length === 0 ? (
                          <div className="text-[11px] text-slate-500">No active trade sanctions or embargoes.</div>
                        ) : (
                          <div className="space-y-1 max-h-36 overflow-y-auto">
                            {focusEmbargoedBy.map((a) => (
                              <button
                                key={`in-${a.id}`}
                                type="button"
                                onClick={() => setInspectedDipId(a.id)}
                                className="w-full px-2 py-1 bg-rose-950/35 hover:bg-rose-950/60 border border-rose-500/40 rounded-sm flex items-center justify-between gap-2 text-left cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <FlagSvg country={a} className="w-5 h-3.5 shrink-0" />
                                  <span className="truncate text-rose-100 font-medium">{a.name}</span>
                                </span>
                                <span className="text-[10px] text-rose-300 shrink-0">Embargoes Us</span>
                              </button>
                            ))}
                            {focusEmbargoes.map((t) => (
                              <button
                                key={`out-${t.id}`}
                                type="button"
                                onClick={() => setInspectedDipId(t.id)}
                                className="w-full px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-sm flex items-center justify-between gap-2 text-left cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <FlagSvg country={t} className="w-5 h-3.5 shrink-0" />
                                  <span className="truncate text-slate-200 font-medium">{t.name}</span>
                                </span>
                                <span className="text-[10px] text-amber-300 shrink-0">Sanctioned</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 4. Active Wars & NAPs */}
                      <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2">
                        <div className="font-display text-xs font-bold uppercase tracking-wider text-rose-400">
                          Wars ({focusWars.length}) &amp; NAPs ({focusNaps.length})
                        </div>
                        {focusWars.length === 0 && focusNaps.length === 0 ? (
                          <div className="text-[11px] text-slate-500">Currently at peace with no active NAPs.</div>
                        ) : (
                          <div className="space-y-1 max-h-36 overflow-y-auto">
                            {focusWars.map((w) => (
                              <button
                                key={`war-${w.id}`}
                                type="button"
                                onClick={() => setInspectedDipId(w.id)}
                                className="w-full px-2 py-1 bg-rose-950/45 hover:bg-rose-900/50 border border-rose-500/50 rounded-sm flex items-center justify-between gap-2 text-left cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <FlagSvg country={w} className="w-5 h-3.5 shrink-0" />
                                  <span className="truncate text-rose-100 font-semibold">{w.name}</span>
                                </span>
                                <span className="text-[10px] text-rose-300 font-bold shrink-0">AT WAR</span>
                              </button>
                            ))}
                            {focusNaps.map((n) => (
                              <button
                                key={`nap-${n.id}`}
                                type="button"
                                onClick={() => setInspectedDipId(n.id)}
                                className="w-full px-2 py-1 bg-emerald-950/30 hover:bg-emerald-950/50 border border-emerald-500/40 rounded-sm flex items-center justify-between gap-2 text-left cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <FlagSvg country={n} className="w-5 h-3.5 shrink-0" />
                                  <span className="truncate text-emerald-100">{n.name}</span>
                                </span>
                                <span className="text-[10px] text-emerald-300 shrink-0">NAP</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 5. Puppets & Foreign Influence */}
                      <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2">
                        <div className="font-display text-xs font-bold uppercase tracking-wider text-violet-300">
                          Satellites ({focusPuppets.length}) &amp; Influence
                        </div>
                        {focusPuppets.length === 0 && focusInfluencers.length === 0 ? (
                          <div className="text-[11px] text-slate-500">Fully sovereign with no active satellites.</div>
                        ) : (
                          <div className="space-y-1 max-h-36 overflow-y-auto">
                            {focusPuppets.map((p) => (
                              <button
                                key={`pup-${p.id}`}
                                type="button"
                                onClick={() => setInspectedDipId(p.id)}
                                className="w-full px-2 py-1 bg-violet-950/35 hover:bg-violet-950/55 border border-violet-500/40 rounded-sm flex items-center justify-between gap-2 text-left cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <FlagSvg country={p} className="w-5 h-3.5 shrink-0" />
                                  <span className="truncate text-violet-100">{p.name}</span>
                                </span>
                                <span className="text-[10px] text-violet-300 shrink-0">Puppet</span>
                              </button>
                            ))}
                            {focusInfluencers.map((inf) => {
                              const actor = engine.grid.getCountry(inf.actorId);
                              if (!actor) return null;
                              return (
                                <button
                                  key={`inf-${actor.id}`}
                                  type="button"
                                  onClick={() => setInspectedDipId(actor.id)}
                                  className="w-full px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-sm flex items-center justify-between gap-2 text-left cursor-pointer"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <FlagSvg country={actor} className="w-5 h-3.5 shrink-0" />
                                    <span className="truncate text-slate-200">{actor.name}</span>
                                  </span>
                                  <span className="font-mono-num text-[10px] text-amber-300 shrink-0 tabular-nums">
                                    {inf.sharePct}% Inf
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* 6. Active Trade Deals */}
                      <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2">
                        <div className="font-display text-xs font-bold uppercase tracking-wider text-emerald-300">
                          Bilateral Trade Deals ({focusTradeDeals.length})
                        </div>
                        {focusTradeDeals.length === 0 ? (
                          <div className="text-[11px] text-slate-500">No active resource trade contracts.</div>
                        ) : (
                          <div className="space-y-1 max-h-36 overflow-y-auto">
                            {focusTradeDeals.map((d, i) => {
                              const isImporter = d.importerId === focusCountry.id;
                              const partner = engine.grid.getCountry(isImporter ? d.exporterId : d.importerId);
                              if (!partner) return null;
                              return (
                                <button
                                  key={`${d.importerId}-${d.exporterId}-${d.resource}-${i}`}
                                  type="button"
                                  onClick={() => setInspectedDipId(partner.id)}
                                  className="w-full px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-sm flex items-center justify-between gap-2 text-left cursor-pointer"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <FlagSvg country={partner} className="w-5 h-3.5 shrink-0" />
                                    <span className="truncate text-slate-200">{partner.name}</span>
                                  </span>
                                  <span className="font-mono-num text-[10px] text-emerald-300 shrink-0 tabular-nums">
                                    {isImporter ? 'Imp' : 'Exp'} {RESOURCE_LABELS[d.resource]} ({d.civFactories}C)
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {dipView === 'directory' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={dipQuery}
                        onChange={(e) => setDipQuery(e.target.value)}
                        placeholder="Filter nations..."
                        className="w-full max-w-sm px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-xs text-slate-100"
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {foreignCountries.slice(0, 60).map((c) => {
                        const atWar = engine.isHostileTo(player.id, c.id);
                        const al = engine.alliances.getAllianceOf(c.id);
                        const rel = Math.round(engine.diplomacy.getRelation(player.id, c.id));
                        const guar = engine.diplomacy.isGuaranteeing(player.id, c.id);
                        const emb = engine.diplomacy.isEmbargoed(player.id, c.id);
                        return (
                          <div key={c.id} className="bg-slate-900 border border-slate-700 p-2.5 rounded-sm space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <FlagSvg country={c} className="w-6 h-4 shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-100 truncate">{c.name}</div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {al ? al.name : 'Independent'} &bull;{' '}
                                    <span className={rel >= 15 ? 'text-emerald-300' : rel <= -20 ? 'text-rose-400' : 'text-slate-300'}>
                                      Rel {rel > 0 ? `+${rel}` : rel}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  title="Inspect Diplomatic Web"
                                  onClick={() => {
                                    setInspectedDipId(c.id);
                                    setDipView('web');
                                  }}
                                  className="px-1.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sky-300 text-[10px] font-bold uppercase rounded-sm cursor-pointer"
                                >
                                  Web
                                </button>
                                {onOpenInfluence && (
                                  <button
                                    type="button"
                                    title="Open Influence & Arms"
                                    onClick={() => onOpenInfluence(c.id)}
                                    className="px-1.5 py-1 bg-amber-950/70 hover:bg-amber-900 border border-amber-500/60 text-amber-200 text-[10px] font-bold uppercase rounded-sm cursor-pointer"
                                  >
                                    Inf
                                  </button>
                                )}
                                {atWar ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      engine.offerPeace(c.id);
                                      onRefresh();
                                    }}
                                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold uppercase rounded-sm cursor-pointer"
                                  >
                                    Peace
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      engine.declareWar(c.id);
                                      onRefresh();
                                    }}
                                    className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold uppercase rounded-sm cursor-pointer"
                                  >
                                    War
                                  </button>
                                )}
                              </div>
                            </div>
                            {!atWar && (
                              <div className="grid grid-cols-4 gap-1 text-[10px]">
                                <button
                                  type="button"
                                  title="Improve Relations (15 PP)"
                                  onClick={() => {
                                    engine.improveRelations(c.id);
                                    onRefresh();
                                  }}
                                  className="py-0.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm text-sky-200 cursor-pointer"
                                >
                                  <Handshake className="w-3 h-3 mx-auto" />
                                </button>
                                <button
                                  type="button"
                                  title={guar ? 'Revoke Guarantee' : 'Guarantee Independence (25 PP)'}
                                  onClick={() => {
                                    engine.toggleGuarantee(c.id);
                                    onRefresh();
                                  }}
                                  className={`py-0.5 border rounded-sm font-bold cursor-pointer ${
                                    guar ? 'bg-amber-600/40 border-amber-400 text-amber-200' : 'bg-slate-800 border-slate-600 text-slate-300'
                                  }`}
                                >
                                  Guar
                                </button>
                                <button
                                  type="button"
                                  title="Send Lend-Lease Equipment"
                                  onClick={() => {
                                    engine.sendLendLease(c.id);
                                    onRefresh();
                                  }}
                                  className="py-0.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm text-emerald-300 cursor-pointer"
                                >
                                  <Package className="w-3 h-3 mx-auto" />
                                </button>
                                <button
                                  type="button"
                                  title={emb ? 'Lift Embargo' : 'Impose Trade Embargo'}
                                  onClick={() => {
                                    engine.toggleEmbargo(c.id);
                                    onRefresh();
                                  }}
                                  className={`py-0.5 border rounded-sm cursor-pointer ${
                                    emb ? 'bg-rose-700/50 border-rose-400 text-rose-100' : 'bg-slate-800 border-slate-600 text-slate-300'
                                  }`}
                                >
                                  <Ban className="w-3 h-3 mx-auto" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {dipView === 'ledger' && (
                  <div className="grid md:grid-cols-2 gap-3 text-xs" data-testid="global-treaties-ledger">
                    {/* Global Guarantees */}
                    <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2">
                      <div className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                        Global Independence Guarantees ({allGuaranteesList.length})
                      </div>
                      <div className="space-y-1 max-h-52 overflow-y-auto">
                        {allGuaranteesList.length === 0 ? (
                          <div className="text-[11px] text-slate-500">No active guarantees globally.</div>
                        ) : (
                          allGuaranteesList.map(({ g, t }, idx) => (
                            <div
                              key={idx}
                              className="px-2 py-1 bg-slate-950 border border-slate-800 rounded-sm flex items-center justify-between gap-2"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectedDipId(g!.id);
                                  setDipView('web');
                                }}
                                className="flex items-center gap-1.5 min-w-0 hover:text-amber-300 cursor-pointer"
                              >
                                <FlagSvg country={g!} className="w-4 h-3 shrink-0" />
                                <span className="truncate font-semibold">{g!.name}</span>
                              </button>
                              <span className="text-[10px] text-amber-300 shrink-0">guarantees</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectedDipId(t!.id);
                                  setDipView('web');
                                }}
                                className="flex items-center gap-1.5 min-w-0 hover:text-sky-300 cursor-pointer"
                              >
                                <FlagSvg country={t!} className="w-4 h-3 shrink-0" />
                                <span className="truncate font-semibold">{t!.name}</span>
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Global Embargoes */}
                    <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2">
                      <div className="font-display text-xs font-bold uppercase tracking-wider text-rose-300">
                        Global Trade Embargoes ({allEmbargoesList.length})
                      </div>
                      <div className="space-y-1 max-h-52 overflow-y-auto">
                        {allEmbargoesList.length === 0 ? (
                          <div className="text-[11px] text-slate-500">No active trade embargoes globally.</div>
                        ) : (
                          allEmbargoesList.map(({ a, t }, idx) => (
                            <div
                              key={idx}
                              className="px-2 py-1 bg-slate-950 border border-slate-800 rounded-sm flex items-center justify-between gap-2"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectedDipId(a!.id);
                                  setDipView('web');
                                }}
                                className="flex items-center gap-1.5 min-w-0 hover:text-amber-300 cursor-pointer"
                              >
                                <FlagSvg country={a!} className="w-4 h-3 shrink-0" />
                                <span className="truncate font-semibold">{a!.name}</span>
                              </button>
                              <span className="text-[10px] text-rose-400 shrink-0">embargoes</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectedDipId(t!.id);
                                  setDipView('web');
                                }}
                                className="flex items-center gap-1.5 min-w-0 hover:text-sky-300 cursor-pointer"
                              >
                                <FlagSvg country={t!} className="w-4 h-3 shrink-0" />
                                <span className="truncate font-semibold">{t!.name}</span>
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* All Active Global Trade Deals */}
                    <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2 md:col-span-2">
                      <div className="font-display text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Active Global Bilateral Trade Flows ({engine.resources.tradeDeals.length})
                      </div>
                      <div className="grid sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
                        {engine.resources.tradeDeals.length === 0 ? (
                          <div className="text-[11px] text-slate-500">No active global resource deals.</div>
                        ) : (
                          engine.resources.tradeDeals.map((d, idx) => {
                            const imp = engine.grid.getCountry(d.importerId);
                            const exp = engine.grid.getCountry(d.exporterId);
                            if (!imp || !exp) return null;
                            return (
                              <div
                                key={idx}
                                className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-sm flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <FlagSvg country={imp} className="w-4 h-3 shrink-0" />
                                  <span className="truncate font-semibold text-slate-200">{imp.name}</span>
                                  <span className="text-slate-500">&larr;</span>
                                  <FlagSvg country={exp} className="w-4 h-3 shrink-0" />
                                  <span className="truncate text-slate-300">{exp.name}</span>
                                </div>
                                <span className="font-mono-num text-[10px] text-emerald-300 font-bold shrink-0 tabular-nums">
                                  {RESOURCE_LABELS[d.resource]} +{d.amount} ({d.civFactories}C)
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Global Active Wars */}
                    {allWarsList.length > 0 && (
                      <div className="bg-slate-900/90 border border-slate-700 p-3 rounded-sm space-y-2 md:col-span-2">
                        <div className="font-display text-xs font-bold uppercase tracking-wider text-rose-400">
                          Active Global Conflicts ({allWarsList.length})
                        </div>
                        <div className="grid sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                          {allWarsList.map(({ a, b }, idx) => (
                            <div
                              key={idx}
                              className="px-2.5 py-1 bg-rose-950/30 border border-rose-500/40 rounded-sm flex items-center justify-between gap-2"
                            >
                              <span className="flex items-center gap-1.5 min-w-0">
                                <FlagSvg country={a!} className="w-4 h-3 shrink-0" />
                                <span className="truncate text-slate-100 font-semibold">{a!.name}</span>
                              </span>
                              <span className="text-[10px] font-bold text-rose-400">VS</span>
                              <span className="flex items-center gap-1.5 min-w-0">
                                <FlagSvg country={b!} className="w-4 h-3 shrink-0" />
                                <span className="truncate text-slate-100 font-semibold">{b!.name}</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'theaters' && (
            <div className="space-y-3">
              <h4 className="font-display text-base font-bold uppercase text-slate-200">
                Active Wars & Frontlines ({enemies.length})
              </h4>
              {enemies.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-sm text-xs text-slate-400">
                  No active military conflicts. Declare war in Diplomacy or by clicking a nation on the map.
                </div>
              ) : (
                enemies.map((eid) => {
                  const enemy = engine.grid.getCountry(eid);
                  if (!enemy) return null;
                  const pctLeft = Math.round((enemy.pixelCount / Math.max(1, enemy.initialPixelCount)) * 100);
                  return (
                    <div key={eid} className="bg-slate-900 border border-rose-500/40 p-3 rounded-sm flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <FlagSvg country={enemy} className="w-7 h-4" />
                        <div>
                          <div className="font-display text-sm font-bold uppercase text-slate-100">{enemy.name}</div>
                          <div className="text-[11px] font-mono-num text-slate-400">
                            Territorial Integrity: {pctLeft}% (Capitulates at &le;20%)
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          engine.diplomacy.makeLastingPeace(player.id, eid);
                          onRefresh();
                        }}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase rounded-sm cursor-pointer"
                      >
                        Sign Peace
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
