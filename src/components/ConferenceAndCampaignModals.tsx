import React from 'react';
import { Brush, Check, RotateCcw, Scale, ShieldAlert } from 'lucide-react';
import { NATO_FLAG_URL } from '../data/flagAssets';
import type { GrandStrategyEngine } from '../sim/gameEngine';

interface RefreshProps {
  engine: GrandStrategyEngine;
  onRefresh: () => void;
}

export const ConferenceModal: React.FC<RefreshProps> = ({ engine, onRefresh }) => {
  const conf = engine.activeConference;
  if (!conf) return null;

  const canEstablishNatoMandate =
    engine.isNatoMember(conf.victorCountryId) || engine.hasNatoWarAgainst(conf.defeatedCountryId);

  if (conf.mode === 'DrawZone') {
    return (
      <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 hoi-panel-brass border-emerald-400 rounded-none px-4 py-2.5 flex items-center gap-4">
        <div className="text-xs">
          <div className="font-display text-sm font-bold uppercase text-emerald-300">
            Draw Annexation Zone — {conf.defeatedCountryName}
          </div>
          <div className="text-slate-300">
            Drag mouse over {conf.defeatedCountryName} territory to claim districts ({conf.selectedPixelIndices.length} px selected).
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            engine.confirmConferenceDrawZone();
            onRefresh();
          }}
          className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold uppercase text-xs rounded-none flex items-center gap-1 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" /> Confirm Treaty
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-35 flex items-center justify-center p-2 sm:p-4 bg-black/65">
      <div className="w-full max-w-md max-h-[94dvh] hoi-panel-brass rounded-none overflow-hidden flex flex-col">
        <div className="px-3 sm:px-4 py-2.5 sm:py-3 hoi-header flex items-center gap-2.5 shrink-0">
          <Scale className="w-5 h-5 text-amber-400 shrink-0" />
          <h3 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wider text-slate-100 truncate">
            Peace Conference: {conf.defeatedCountryName}
          </h3>
        </div>
        <div className="p-3 sm:p-4 space-y-2.5 text-xs overflow-y-auto flex-1 min-h-0">
          <p className="text-slate-300 hoi-well p-2.5">
            {conf.defeatedCountryName} has capitulated! Dictate the post-war territorial settlement:
          </p>
          {canEstablishNatoMandate && (
            <button
              type="button"
              data-testid="conference-nato-mandate-btn"
              onClick={() => {
                engine.resolveConferenceNatoMandate();
                onRefresh();
              }}
              className="w-full py-2.5 px-3 hoi-btn-nato font-display font-bold uppercase tracking-wider rounded-none flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <img
                src={NATO_FLAG_URL}
                alt="NATO"
                className="w-7 h-5 object-cover border border-sky-200/70 shrink-0"
              />
              <span>Establish NATO-{conf.defeatedCountryName} Mandate</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              engine.resolveConferenceAnnexAll();
              onRefresh();
            }}
            className="w-full py-2.5 hoi-btn-danger font-display font-bold uppercase tracking-wider rounded-none cursor-pointer"
          >
            Annex Entire Country
          </button>
          <button
            type="button"
            onClick={() => {
              engine.resolveConferencePuppet();
              onRefresh();
            }}
            className="w-full py-2.5 hoi-btn border-sky-500/70 text-sky-100 font-display font-bold uppercase tracking-wider rounded-none cursor-pointer"
          >
            Release as Puppet Client State (+20% Tax Tribute)
          </button>
          <button
            type="button"
            onClick={() => {
              conf.mode = 'DrawZone';
              onRefresh();
            }}
            className="w-full py-2.5 hoi-btn border-emerald-500/70 text-emerald-200 font-display font-bold uppercase tracking-wider rounded-none flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Brush className="w-4 h-4" /> Draw Annexation Zone on Map
          </button>
        </div>
      </div>
    </div>
  );
};

export const CivilWarPickerModal: React.FC<RefreshProps> = ({ engine, onRefresh }) => {
  const cw = engine.pendingCivilWarChoice;
  if (!cw) return null;

  return (
    <div className="fixed inset-0 z-35 flex items-center justify-center p-2 sm:p-4 bg-black/65">
      <div className="w-full max-w-lg max-h-[94dvh] hoi-panel border-rose-500/80 rounded-none overflow-hidden flex flex-col">
        <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-[#1e1015] border-b border-rose-900/70 flex items-center gap-2 shrink-0">
          <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
          <h3 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wider text-rose-100 truncate">
            Civil War in {cw.parentCountryName}!
          </h3>
        </div>
        <div className="p-3 sm:p-4 space-y-3 text-xs overflow-y-auto flex-1 min-h-0">
          <p className="text-slate-300">
            National cohesion has fractured. Choose which faction you will lead in the conflict for reunification:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                engine.chooseCivilWarFaction(cw.loyalistId);
                onRefresh();
              }}
              className="p-3 bg-sky-950/70 hover:bg-sky-900/80 border border-sky-400 rounded-sm text-left cursor-pointer"
            >
              <div className="font-display text-base font-bold uppercase text-sky-200">{cw.loyalistName}</div>
              <div className="font-mono-num text-xs text-sky-300 mt-1">{cw.loyalistPercent}% Territory</div>
              <div className="text-[11px] text-slate-300 mt-2">Defend the constitutional government.</div>
            </button>
            <button
              type="button"
              onClick={() => {
                engine.chooseCivilWarFaction(cw.rebelId);
                onRefresh();
              }}
              className="p-3 bg-rose-950/70 hover:bg-rose-900/80 border border-rose-400 rounded-sm text-left cursor-pointer"
            >
              <div className="font-display text-base font-bold uppercase text-rose-200">{cw.rebelName}</div>
              <div className="font-mono-num text-xs text-rose-300 mt-1">{cw.rebelPercent}% Territory</div>
              <div className="text-[11px] text-slate-300 mt-2">Lead the {cw.rebelIdeologyName} revolution.</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SystemAndGameOverModal: React.FC<{
  mode: 'paused' | 'gameover';
  outcome?: { victory: boolean; title: string; summary: string } | null;
  onResume: () => void;
  onOpenPerformance?: () => void;
  onToggleFullscreen?: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}> = ({
  mode,
  outcome,
  onResume,
  onOpenPerformance,
  onToggleFullscreen,
  onRestart,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/65">
      <div className="w-full max-w-sm max-h-[94dvh] overflow-y-auto hoi-panel-brass rounded-none p-4 sm:p-6 text-center space-y-3 sm:space-y-4">
        <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wider text-slate-100">
          {mode === 'gameover' ? outcome?.title ?? 'Campaign Ended' : 'Command Paused'}
        </h2>
        <p className="text-xs text-slate-300">
          {mode === 'gameover'
            ? outcome?.summary
            : 'Theater clock is halted. Resume command, tune performance, restart scenario, or return to the main menu.'}
        </p>
        <div className="space-y-2 pt-2">
          {mode === 'paused' && (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-2.5 hoi-btn-brass font-display font-bold uppercase tracking-wider rounded-none cursor-pointer"
            >
              Resume Campaign
            </button>
          )}
          {onOpenPerformance && (
            <button
              type="button"
              onClick={onOpenPerformance}
              className="w-full py-2 hoi-btn border-emerald-500/60 text-emerald-200 font-display font-bold uppercase text-xs tracking-wider rounded-none cursor-pointer"
            >
              Super Optimizer & Audio
            </button>
          )}
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-display font-bold uppercase text-xs tracking-wider rounded-sm cursor-pointer"
            >
              Toggle Fullscreen (F11)
            </button>
          )}
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-display font-bold uppercase tracking-wider rounded-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> New Campaign
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-display font-bold uppercase text-xs tracking-wider rounded-sm cursor-pointer"
          >
            Return to Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};

