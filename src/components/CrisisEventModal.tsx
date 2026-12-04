import React from 'react';
import { AlertTriangle, Flame, Globe2, ShieldAlert, TrendingUp, X } from 'lucide-react';
import { UN_FLAG_URL } from '../data/flagAssets';
import type { GrandStrategyEngine } from '../sim/gameEngine';

interface CrisisEventModalProps {
  engine: GrandStrategyEngine;
  isOpen: boolean;
  suppressMinorDispatches?: boolean;
  onToggleSuppressMinor?: () => void;
  onClose: () => void;
  onRefresh: () => void;
}

export const CrisisEventModal: React.FC<CrisisEventModalProps> = ({
  engine,
  isOpen,
  suppressMinorDispatches = true,
  onToggleSuppressMinor,
  onClose,
  onRefresh,
}) => {
  const evt = engine.events.pendingEvent;
  if (!isOpen || !evt) return null;

  const isUn = Boolean(evt.isUnResolution);
  const categoryIcon = isUn ? (
    <img
      src={UN_FLAG_URL}
      alt="United Nations"
      className="w-11 h-7 object-cover border border-sky-400/80 shrink-0 shadow"
    />
  ) : evt.category === 'diplomatic' ? (
    <Globe2 className="w-5 h-5 text-sky-400" />
  ) : evt.category === 'economic' ? (
    <TrendingUp className="w-5 h-5 text-emerald-400" />
  ) : evt.category === 'military' ? (
    <Flame className="w-5 h-5 text-rose-400" />
  ) : (
    <ShieldAlert className="w-5 h-5 text-amber-400" />
  );

  const categoryBorder = isUn
    ? 'border-[#38bdf8]'
    : evt.category === 'diplomatic'
      ? 'border-sky-500/75'
      : evt.category === 'economic'
        ? 'border-emerald-500/75'
        : evt.category === 'military'
          ? 'border-rose-500/75'
          : 'border-[#c8a557]/80';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/70">
      <div
        data-testid="crisis-event-modal"
        className={`w-full max-w-xl max-h-[94dvh] hoi-panel border ${categoryBorder} rounded-none overflow-hidden flex flex-col`}
      >
        <div className="px-3 sm:px-4 py-2.5 sm:py-3 hoi-header flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {categoryIcon}
            <div className="min-w-0">
              <div className="text-[10px] font-mono-num uppercase tracking-widest text-amber-400">
                {isUn
                  ? `UN Security Council Stage ${evt.unStage ?? 1} · Day ${evt.issuedDay}`
                  : `High Command ${evt.category} Dispatch · Day ${evt.issuedDay}`}
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wider text-slate-100 truncate">
                  {evt.title}
                </h3>
                {evt.isVetoed && (
                  <span
                    data-testid="un-vetoed-stamp"
                    className="px-2 py-0.5 border-2 border-rose-500 text-rose-400 font-display text-xs font-bold uppercase tracking-widest shrink-0 -rotate-2"
                  >
                    VETOED
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Defer Crisis Decision"
            className="text-slate-400 hover:text-white p-1 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4 space-y-3 sm:space-y-4 text-xs overflow-y-auto flex-1 min-h-0">
          <p className="text-slate-200 leading-relaxed hoi-well p-3">
            {evt.description}
          </p>

          <div className="space-y-2">
            {evt.choices.map((ch) => (
              <button
                key={ch.id}
                type="button"
                data-crisis-choice={ch.id}
                onClick={() => {
                  engine.resolveCrisisEvent(ch.id);
                  onClose();
                  onRefresh();
                }}
                className={`w-full p-3 border text-left transition-colors cursor-pointer ${
                  ch.triggerWarWithTarget
                    ? 'hoi-btn-danger'
                    : ch.unAction && ch.unAction !== 'defy'
                      ? 'hoi-btn-nato'
                      : 'hoi-btn text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold uppercase tracking-wide flex items-center gap-1.5">
                    {ch.triggerWarWithTarget && <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />}
                    {ch.label}
                  </span>
                </div>
                <div className="mt-1 font-mono-num text-[11px] text-amber-300/95">
                  {ch.summary}
                </div>
              </button>
            ))}
          </div>

          {onToggleSuppressMinor && (
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                data-testid="toggle-quiet-dispatches-btn"
                onClick={onToggleSuppressMinor}
                className={`px-2.5 py-1 border rounded-sm font-mono-num uppercase cursor-pointer ${
                  suppressMinorDispatches
                    ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                Quiet Minor Dispatches: {suppressMinorDispatches ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm text-slate-200 cursor-pointer"
              >
                Defer to Side Rail
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
