import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Compass,
  Crosshair,
  Globe2,
  Hammer,
  Radiation,
  Rocket,
  ShieldCheck,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { BuildKind } from '../sim/types';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import type { ActiveModal } from './CommandHudOverlay';

interface TutorialOverlayProps {
  engine: GrandStrategyEngine;
  activeModal: ActiveModal;
  stepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onOpenModal: (modal: ActiveModal) => void;
  onClose: () => void;
}

interface TutorialStep {
  title: string;
  subtitle: string;
  summary: string;
  actionHint: string;
  targetModal?: ActiveModal;
  icon: React.ReactNode;
  isComplete: (engine: GrandStrategyEngine, activeModal: ActiveModal) => boolean;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: '01. Theater Camera & Globe Zoom',
    subtitle: 'Navigation & Map Modes',
    summary:
      'Pan across continents with WASD or Right-Drag, and scroll to zoom deep into tactical sectors with low-altitude angle tilt. Press I or use the top bar to switch Political, Alliance, War, Ideology, Resource, or Supply views.',
    actionHint: 'Inspect any nation or click a Theater jump in the top command bar.',
    icon: <Compass className="w-4 h-4 text-amber-300" />,
    isComplete: (engine) => engine.hasPickedCountry,
  },
  {
    title: '02. Division Selection & Maneuver',
    subtitle: 'Ground Forces & Frontlines',
    summary:
      'Left-drag a box over your NATO unit counters (or press Select All at the bottom) to command divisions. Right-click friendly land to redeploy, or right-click hostile territory at war to launch an armored breakthrough.',
    actionHint: 'Select one or more of your divisions on the map.',
    icon: <Swords className="w-4 h-4 text-emerald-300" />,
    isComplete: (engine) =>
      engine.getSelectedTroops().length > 0 ||
      engine.troops.some((u) => u.ownerCountryId === engine.playerCountryId && u.targetDestination !== null),
  },
  {
    title: '03. Army Groups & Battleplans',
    subtitle: 'High-Speed Theater Automation',
    summary:
      'Press G or click New Army to bind divisions under a Field Marshal. Assign a Frontline or Spearhead in the bottom theater bar, choose Balanced/Aggressive/Blitz stance, then press Execute to advance automatically.',
    actionHint: 'Form an Army Group in the bottom Theater bar.',
    icon: <ShieldCheck className="w-4 h-4 text-sky-300" />,
    isComplete: (engine) => engine.armyGroups.some((g) => g.ownerCountryId === engine.playerCountryId),
  },
  {
    title: '04. Industry, Dockyards & Railways',
    subtitle: 'Construction & Supply Logistics',
    summary:
      'Open Build & Rail to construct Civilian Factories, Military Factories, Dockyards, Airbases, Spaceports, and ICBM Silos. Connect major cities with Railways to boost division speed and supply.',
    actionHint: 'Open the Build & Rail drawer from the left Command Rail.',
    targetModal: 'construction',
    icon: <Hammer className="w-4 h-4 text-emerald-400" />,
    isComplete: (engine, modal) =>
      modal === 'construction' ||
      engine.activeBuildMode !== BuildKind.None ||
      engine.construction.getQueue(engine.playerCountryId).length > 0,
  },
  {
    title: '05. Politics, Traits & Secret Coup',
    subtitle: 'Laws, Cabinet & Algorithm-01',
    summary:
      'Open Politics to inspect your leader’s quirky trait, enact Mobilization Laws, appoint up to 3 Cabinet Advisors, or trigger the secret Algorithm-01 Cyber-Technocracy Coup (75 PP) for +25% Factory & Research speed.',
    actionHint: 'Open Politics from the left rail to review laws or trigger Algorithm-01.',
    targetModal: 'politics',
    icon: <Sparkles className="w-4 h-4 text-violet-300" />,
    isComplete: (engine, modal) =>
      modal === 'politics' || engine.aiTechnocracyCountries.has(engine.playerCountryId),
  },
  {
    title: '06. Memetic Ops & Rogue PMCs',
    subtitle: 'Covert Hybrid Warfare',
    summary:
      'Open Intelligence to run GPS Spoofing (disorients enemy divisions), Leak Dossiers, broadcast Fake Nuclear Alerts, or Sponsor a Rogue PMC Mutiny — spawning Wagner, Blackpaw, or Free Militia insurgents against rivals.',
    actionHint: 'Open the Intelligence Directorate modal.',
    targetModal: 'intel',
    icon: <Crosshair className="w-4 h-4 text-cyan-300" />,
    isComplete: (engine, modal) =>
      modal === 'intel' ||
      engine.grid.getAllCountries().some((c) => c.isRoguePmc && c.pixelCount > 0),
  },
  {
    title: '07. Real Estate, NATO & UN Security Council',
    subtitle: 'Coalitions, Purchases & Mandates',
    summary:
      'Click any foreign nation to Buy Territory ($800M), sign Non-Aggression Pacts, or Invoke Article 5. NATO conquests consolidate cleanly into NATO Occupation Zones and Mandates, while reckless wars escalate UN Resolutions.',
    actionHint: 'Click any foreign nation on the map to open its Diplomatic Inspector.',
    icon: <Globe2 className="w-4 h-4 text-sky-400" />,
    isComplete: (engine) =>
      engine.selectedCountryId !== null && engine.selectedCountryId !== engine.playerCountryId,
  },
  {
    title: '08. Space Superweapons & Nuclear Triad',
    subtitle: 'Orbital Strikes, Moon Base & Blank World',
    summary:
      'Open Space Program to deploy Spy Weather Balloons, Mach-10 Kinetic Rods from God (zero fallout!), or Moon Base Alpha — letting you survive Earth annexation and launch Moon Drop Liberation forces.',
    actionHint: 'Open Space Program or Nuclear Triad to inspect strategic assets.',
    targetModal: 'space',
    icon: <Rocket className="w-4 h-4 text-amber-400" />,
    isComplete: (engine, modal) =>
      modal === 'space' ||
      modal === 'nuclear' ||
      engine.spaceProgram.satellites.some((s) => s.ownerCountryId === engine.playerCountryId),
  },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  engine,
  activeModal,
  stepIndex,
  onStepChange,
  onOpenModal,
  onClose,
}) => {
  const clampedIdx = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, stepIndex));
  const step = TUTORIAL_STEPS[clampedIdx];
  const done = step.isComplete(engine, activeModal);
  const completedCount = TUTORIAL_STEPS.filter((s) => s.isComplete(engine, activeModal)).length;

  return (
    <aside
      data-testid="tutorial-overlay"
      className="fixed left-12 right-1.5 sm:right-auto sm:left-40 md:left-46 top-11 sm:top-14 z-24 sm:w-[356px] max-w-[calc(100vw-3.5rem)] max-h-[calc(100dvh-7.5rem)] sm:max-h-[82vh] hoi-panel-brass rounded-none select-none overflow-hidden flex flex-col"
    >
      <div className="px-3.5 py-2 hoi-header flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {step.icon}
          <div className="min-w-0">
            <div className="font-mono-num text-[10px] uppercase tracking-wider text-amber-300 tabular-nums">
              Field Briefing &middot; Step {clampedIdx + 1}/{TUTORIAL_STEPS.length} &middot; {completedCount} Ready
            </div>
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-slate-100 truncate">
              {step.title}
            </h4>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Tutorial"
          className="text-slate-400 hover:text-white p-1 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Step progress segments */}
      <div className="grid grid-cols-8 gap-0.5 bg-[#070c14] px-3 pt-2 shrink-0">
        {TUTORIAL_STEPS.map((s, idx) => {
          const isCurrent = idx === clampedIdx;
          const isDone = s.isComplete(engine, activeModal);
          return (
            <button
              key={s.title}
              type="button"
              onClick={() => onStepChange(idx)}
              title={s.title}
              className={`h-1.5 transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-amber-400'
                  : isDone
                    ? 'bg-emerald-500'
                    : 'bg-slate-700 hover:bg-slate-500'
              }`}
            />
          );
        })}
      </div>

      <div className="p-3.5 space-y-2.5 text-xs overflow-y-auto flex-1 min-h-0">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300 flex items-center justify-between gap-2">
          <span>{step.subtitle}</span>
          {done && (
            <span className="inline-flex items-center gap-1 text-emerald-400 font-mono-num text-[10px]">
              <CheckCircle2 className="w-3.5 h-3.5" /> Verified
            </span>
          )}
        </div>

        <p className="text-slate-200 leading-relaxed text-[11.5px]">{step.summary}</p>

        <div className="hoi-well px-2.5 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-2">
          <span className="leading-snug">{step.actionHint}</span>
          {step.targetModal && (
            <button
              type="button"
              onClick={() => onOpenModal(step.targetModal!)}
              className="px-2 py-1 hoi-btn-brass text-[10px] font-display font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Panel
            </button>
          )}
        </div>

        {engine.grid.blankWorld && (
          <div className="hoi-well px-2.5 py-1.5 text-[10.5px] text-emerald-300 flex items-center gap-1.5">
            <Radiation className="w-3.5 h-3.5 shrink-0" />
            <span>Blank World Active: Press E to expand frontier or march divisions into slate land.</span>
          </div>
        )}

        <div className="pt-1 flex items-center justify-between gap-2 border-t border-slate-800">
          <button
            type="button"
            disabled={clampedIdx === 0}
            onClick={() => onStepChange(clampedIdx - 1)}
            className="hoi-btn px-2.5 py-1.5 text-[11px] font-display font-bold uppercase disabled:opacity-40 flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Prev
          </button>

          <button
            type="button"
            onClick={onClose}
            className="text-[10px] uppercase tracking-wider text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            Skip Tutorial
          </button>

          {clampedIdx < TUTORIAL_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => onStepChange(clampedIdx + 1)}
              className="hoi-btn-brass px-3 py-1.5 text-[11px] font-display font-bold uppercase flex items-center gap-1 cursor-pointer"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400 text-[11px] font-display font-bold uppercase cursor-pointer"
            >
              Finish
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
