import React, { useEffect, useMemo, useState } from 'react';
import {
  Coins,
  Crown,
  Flame,
  Globe2,
  Package,
  Plane,
  Shield,
  TrendingUp,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { IDEOLOGY_NAMES } from '../sim/diplomacyAndPolitics';
import { FlagSvg } from './FlagSvg';

interface InfluenceModalProps {
  engine: GrandStrategyEngine;
  initialTargetId?: number | null;
  onClose: () => void;
  onOpenDiploWeb?: (countryId: number) => void;
  onRefresh: () => void;
}

export const InfluenceModal: React.FC<InfluenceModalProps> = ({
  engine,
  initialTargetId,
  onClose,
  onOpenDiploWeb,
  onRefresh,
}) => {
  const player = engine.getPlayerCountry();
  const foreignTargets = useMemo(() => {
    if (!player) return [];
    return engine.grid
      .getAllCountries()
      .filter((c) => c.id !== player.id && c.pixelCount > 0 && !c.isOccupationZone)
      .sort((a, b) => b.gdpBillions - a.gdpBillions);
  }, [engine, player]);

  const resolvedInitial = useMemo(() => {
    if (
      initialTargetId !== undefined &&
      initialTargetId !== null &&
      foreignTargets.some((c) => c.id === initialTargetId)
    ) {
      return initialTargetId;
    }
    return foreignTargets[0]?.id ?? -1;
  }, [foreignTargets, initialTargetId]);

  const [targetId, setTargetId] = useState<number>(resolvedInitial);

  useEffect(() => {
    if (
      initialTargetId !== undefined &&
      initialTargetId !== null &&
      foreignTargets.some((c) => c.id === initialTargetId)
    ) {
      setTargetId(initialTargetId);
    }
  }, [initialTargetId, foreignTargets]);

  if (!player) return null;
  const target = foreignTargets.find((c) => c.id === targetId) ?? foreignTargets[0];
  if (!target) return null;

  const pp = Math.floor(engine.focus.politicalPower.get(player.id) ?? 0);
  const eq = engine.equipment.getPool(player.id);
  const targetEq = engine.equipment.getPool(target.id);
  const atWar = engine.isHostileTo(player.id, target.id);
  const isEmbargoed = engine.diplomacy.isEmbargoed(player.id, target.id);
  const relation = Math.round(engine.diplomacy.getRelation(player.id, target.id));
  const masterId = engine.diplomacy.getMaster(target.id);
  const masterCountry = masterId !== null ? engine.grid.getCountry(masterId) : null;

  const influencers = engine.diplomacy.getForeignInfluencers(target.id);
  const domesticPct = engine.diplomacy.getDomesticInfluencePct(target.id);
  const playerInfEntry = influencers.find((e) => e.actorId === player.id);
  const playerInfPoints = engine.diplomacy.getInfluence(player.id, target.id);
  const playerInfSharePct = playerInfEntry?.sharePct ?? 0;

  const playerIdeology = engine.politics.getState(player.id).rulingIdeology;
  const targetPol = engine.politics.getState(target.id);

  const armsRows: Array<{
    kind: 'manpower' | 'tanks' | 'artillery' | 'motorized' | 'helis';
    label: string;
    detail: string;
    stock: number;
    minNeed: number;
    infGain: number;
    icon: React.ReactNode;
  }> = [
    {
      kind: 'manpower',
      label: 'Volunteers',
      detail: '1.2k–5k MP',
      stock: Math.round(eq.manpower),
      minNeed: 1500,
      infGain: 9,
      icon: <Users className="w-3.5 h-3.5 text-emerald-300" />,
    },
    {
      kind: 'tanks',
      label: 'Armor Aid',
      detail: '10–40 Tanks',
      stock: Math.round(eq.tanks),
      minNeed: 10,
      infGain: 15,
      icon: <Shield className="w-3.5 h-3.5 text-amber-300" />,
    },
    {
      kind: 'artillery',
      label: 'Artillery',
      detail: '10–40 Guns',
      stock: Math.round(eq.artillery),
      minNeed: 10,
      infGain: 13,
      icon: <Flame className="w-3.5 h-3.5 text-orange-300" />,
    },
    {
      kind: 'motorized',
      label: 'Motorized',
      detail: '12–50 Trucks',
      stock: Math.round(eq.motorizedVehicles),
      minNeed: 12,
      infGain: 11,
      icon: <Truck className="w-3.5 h-3.5 text-sky-300" />,
    },
    {
      kind: 'helis',
      label: 'Helicopters',
      detail: '6–24 Airframes',
      stock: Math.round(eq.helis),
      minNeed: 6,
      infGain: 16,
      icon: <Plane className="w-3.5 h-3.5 text-cyan-300" />,
    },
  ];

  const canPuppet = masterId !== player.id && playerInfPoints >= 55 && pp >= 40;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-1.5 sm:p-4 bg-black/55">
      <div
        data-testid="influence-modal"
        className="w-full max-w-2xl hoi-panel-brass rounded-none overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[86vh]"
      >
        {/* Header */}
        <div className="px-4 py-3 hoi-header flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FlagSvg country={target} className="w-8 h-5 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold uppercase tracking-wider text-slate-100 truncate">
                Foreign Influence &amp; Arms Diplomacy
              </h3>
              <div className="text-[11px] font-mono-num text-slate-400 tabular-nums">
                Target: <span className="text-amber-300 font-semibold">{target.name}</span> &bull; PP:{' '}
                <span className="text-sky-300 font-semibold">{pp}</span> &bull; Treasury:{' '}
                <span className="text-emerald-300 font-semibold">${(player.treasury / 1e9).toFixed(2)}B</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Influence Window"
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Target Nation Selector + Status Strip */}
          <div className="grid sm:grid-cols-12 gap-2.5 items-end">
            <label className="sm:col-span-7 block">
              <span className="text-[10px] font-display font-bold uppercase tracking-wider text-slate-400">
                Select Target Nation
              </span>
              <select
                data-testid="influence-target-select"
                value={target.id}
                onChange={(e) => setTargetId(Number(e.target.value))}
                className="mt-1 w-full bg-[#0a1019] border border-slate-700 rounded-sm px-2.5 py-1.5 text-slate-100 text-xs focus:outline-none focus:border-amber-400"
              >
                {foreignTargets.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (${c.gdpBillions}B)
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-5 grid grid-cols-3 gap-1.5 font-mono-num tabular-nums text-[11px]">
              <div className="bg-[#0d1522] border border-slate-800 px-2 py-1.5 rounded-sm">
                <div className="text-[9px] text-slate-400 uppercase">Rel</div>
                <div className={relation >= 15 ? 'text-emerald-300 font-bold' : relation <= -20 ? 'text-rose-400 font-bold' : 'text-slate-200 font-bold'}>
                  {relation > 0 ? `+${relation}` : relation}
                </div>
              </div>
              <div className="bg-[#0d1522] border border-slate-800 px-2 py-1.5 rounded-sm">
                <div className="text-[9px] text-slate-400 uppercase">Our Inf</div>
                <div className="text-amber-300 font-bold">{playerInfPoints.toFixed(0)} pts</div>
              </div>
              <div className="bg-[#0d1522] border border-slate-800 px-2 py-1.5 rounded-sm">
                <div className="text-[9px] text-slate-400 uppercase">Regime</div>
                <div className="text-sky-300 font-bold truncate">
                  {IDEOLOGY_NAMES[targetPol.rulingIdeology]?.slice(0, 6) ?? 'Neutral'}
                </div>
              </div>
            </div>
          </div>

          {/* Domestic vs Foreign Influence Breakdown */}
          <div className="bg-[#0c1421] border border-slate-700/85 p-3 rounded-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                Domestic Sovereignty vs Foreign Influence Share
              </span>
              <span className="font-mono-num text-[11px] text-amber-300 tabular-nums">
                Domestic {domesticPct}% &bull; Ours {playerInfSharePct}% ({playerInfPoints.toFixed(0)}/55 Puppet Req)
              </span>
            </div>

            {/* Stacked Progress Bar */}
            <div className="h-4 w-full bg-slate-950 border border-slate-700 rounded-sm overflow-hidden flex">
              <div
                style={{ width: `${domesticPct}%` }}
                className="h-full bg-slate-600 transition-all"
                title={`Domestic Sovereignty: ${domesticPct}%`}
              />
              {influencers.map((inf) => {
                const actor = engine.grid.getCountry(inf.actorId);
                const rgb = actor?.colorRgb ?? [56, 189, 248];
                return (
                  <div
                    key={inf.actorId}
                    style={{
                      width: `${inf.sharePct}%`,
                      backgroundColor: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`,
                    }}
                    className="h-full border-l border-black/40 transition-all"
                    title={`${actor?.name ?? `#${inf.actorId}`}: ${inf.sharePct}% (${inf.amount.toFixed(0)} pts)`}
                  />
                );
              })}
            </div>

            {/* Influencers List */}
            {influencers.length === 0 ? (
              <div className="text-[11px] text-slate-400">
                No major foreign influence embedded yet. Spread Influence or send Economic/Arms Aid to establish leverage.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-1.5">
                {influencers.slice(0, 6).map((inf) => {
                  const actor = engine.grid.getCountry(inf.actorId);
                  if (!actor) return null;
                  const isPlayer = actor.id === player.id;
                  return (
                    <div
                      key={inf.actorId}
                      className={`px-2 py-1.5 rounded-sm border flex items-center justify-between gap-2 ${
                        isPlayer
                          ? 'bg-amber-950/35 border-amber-500/70'
                          : 'bg-[#090f19] border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <FlagSvg country={actor} className="w-5 h-3.5 shrink-0" />
                        <span className="truncate font-semibold text-slate-200">{actor.name}</span>
                      </div>
                      <span className="font-mono-num text-[11px] font-bold text-amber-300 tabular-nums shrink-0">
                        {inf.sharePct}% ({inf.amount.toFixed(0)})
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {masterCountry && (
              <div className="text-[11px] text-sky-300 font-semibold">
                Current Overlord Status: Satellite Puppet of {masterCountry.name}
              </div>
            )}
          </div>

          {/* Core Political & Economic Influence Actions */}
          <div className="grid sm:grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="spread-influence-btn"
              disabled={atWar || pp < 20}
              onClick={() => {
                engine.spreadInfluence(target.id);
                onRefresh();
              }}
              className="p-2.5 bg-[#101c2d] hover:bg-[#172840] disabled:opacity-45 border border-sky-500/60 rounded-sm text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold uppercase text-sky-200 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-sky-400" /> Spread Influence
                </span>
                <span className="font-mono-num text-[11px] text-sky-300 font-bold">20 PP</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">
                +12 Influence pts &bull; +5 Bilateral Relations
              </div>
            </button>

            <button
              type="button"
              data-testid="invest-aid-btn"
              disabled={atWar || player.treasury < 350_000_000}
              onClick={() => {
                engine.investEconomicAid(target.id);
                onRefresh();
              }}
              className="p-2.5 bg-[#0f211a] hover:bg-[#163026] disabled:opacity-45 border border-emerald-500/60 rounded-sm text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold uppercase text-emerald-200 flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-emerald-400" /> Economic Investment
                </span>
                <span className="font-mono-num text-[11px] text-emerald-300 font-bold">$350M</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">
                +$300M to {target.name} &bull; +16 Influence &bull; +14 Rel
              </div>
            </button>

            <button
              type="button"
              data-testid="boost-ideology-btn"
              disabled={pp < 25}
              onClick={() => {
                engine.boostIdeologyInfluence(target.id);
                onRefresh();
              }}
              className="p-2.5 bg-[#1b1429] hover:bg-[#251b38] disabled:opacity-45 border border-violet-500/60 rounded-sm text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold uppercase text-violet-200 flex items-center gap-1.5">
                  <Globe2 className="w-3.5 h-3.5 text-violet-400" /> Boost {IDEOLOGY_NAMES[playerIdeology]}
                </span>
                <span className="font-mono-num text-[11px] text-violet-300 font-bold">25 PP</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">
                +18% Regime Alignment &bull; +8 Influence pts
              </div>
            </button>

            <button
              type="button"
              data-testid="puppet-via-influence-btn"
              disabled={!canPuppet}
              onClick={() => {
                engine.puppetViaInfluence(target.id);
                onRefresh();
              }}
              className={`p-2.5 border rounded-sm text-left transition-colors ${
                canPuppet
                  ? 'bg-amber-950/60 hover:bg-amber-900/70 border-amber-400 cursor-pointer'
                  : 'bg-[#10141c] border-slate-700 opacity-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold uppercase text-amber-200 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-400" /> Puppet via Influence
                </span>
                <span className="font-mono-num text-[11px] text-amber-300 font-bold">55 Inf · 40 PP</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">
                {masterId === player.id
                  ? 'Already your loyal Satellite State'
                  : playerInfPoints >= 55
                    ? 'Threshold met: Install compliant satellite regime'
                    : `Need ${(55 - playerInfPoints).toFixed(0)} more Influence points`}
              </div>
            </button>
          </div>

          {/* Give Arms Aid (Millennium Dawn Stockpile Gifts) */}
          <div className="bg-[#0c1421] border border-slate-700/85 p-3 rounded-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-display text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" /> Give Arms Aid From National Stockpile
              </div>
              <div className="font-mono-num text-[10px] text-slate-400 tabular-nums">
                Target Reserves: {Math.round(targetEq.tanks)} Tnk · {Math.round(targetEq.artillery)} Art ·{' '}
                {Math.round(targetEq.helis)} Hel
              </div>
            </div>

            {(atWar || isEmbargoed) && (
              <div className="text-[11px] text-rose-300">
                {atWar
                  ? 'Cannot transfer arms while actively at war with this state.'
                  : 'Active trade embargo blocks arms shipments.'}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {armsRows.map((row) => {
                const disabled = atWar || isEmbargoed || row.stock < row.minNeed;
                return (
                  <button
                    key={row.kind}
                    type="button"
                    data-testid={`give-arms-${row.kind}`}
                    disabled={disabled}
                    onClick={() => {
                      engine.giveArmsAid(target.id, row.kind);
                      onRefresh();
                    }}
                    className="p-2 bg-[#111b2c] hover:bg-[#192840] disabled:opacity-40 border border-slate-700 hover:border-amber-400/70 rounded-sm text-left cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between gap-1">
                      {row.icon}
                      <span className="font-mono-num text-[9.5px] text-emerald-300 font-bold">
                        +{row.infGain} Inf
                      </span>
                    </div>
                    <div className="font-display text-[11px] font-bold uppercase text-slate-100 mt-1">
                      {row.label}
                    </div>
                    <div className="text-[9.5px] text-slate-400">{row.detail}</div>
                    <div className="font-mono-num text-[9.5px] text-amber-300/90 mt-0.5 tabular-nums">
                      Stock: {row.stock.toLocaleString()}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#090f18] border-t border-slate-800 flex items-center justify-between gap-2 text-xs">
          {onOpenDiploWeb ? (
            <button
              type="button"
              onClick={() => onOpenDiploWeb(target.id)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm font-display text-xs font-bold uppercase tracking-wider text-sky-300 cursor-pointer"
            >
              Inspect {target.name} Diplomatic Web
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm font-display text-xs font-bold uppercase tracking-wider text-slate-200 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
