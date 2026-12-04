import React, { useMemo, useState } from 'react';
import {
  Brush,
  Download,
  Flame,
  FolderOpen,
  Play,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { IDEOLOGY_NAMES } from '../sim/diplomacyAndPolitics';
import {
  createDefaultModConfig,
  MOD_PRESET_TEMPLATES,
  validateCustomModConfig,
} from '../sim/eventsAndSandbox';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { SHIP_CLASS_LIST, SHIP_CLASS_SPECS } from '../sim/navalSystem';
import { SCENARIO_LIST } from '../sim/scenarios';
import {
  AiAggressionLevel,
  BuildKind,
  CustomCountryOverride,
  CustomModScenarioConfig,
  CwIdeology,
  DivisionType,
  RawCountryJsonEntry,
  ScenarioId,
  ShipClassType,
} from '../sim/types';

const LOCAL_STORAGE_MODS_KEY = 'iron_horizon_custom_mods_v1';

function loadSavedMods(): CustomModScenarioConfig[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_MODS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => validateCustomModConfig(item))
      .filter((x): x is CustomModScenarioConfig => Boolean(x));
  } catch {
    return [];
  }
}

function saveModsList(list: CustomModScenarioConfig[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_MODS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

interface SandboxModModalProps {
  mode: 'studio' | 'ingame';
  engine?: GrandStrategyEngine | null;
  rawCountries?: RawCountryJsonEntry[];
  activeModConfig?: CustomModScenarioConfig | null;
  onApplyModConfig?: (mod: CustomModScenarioConfig | null, launchNow?: boolean) => void;
  onSwitchToGsMode?: () => void;
  onClose: () => void;
  onRefresh?: () => void;
}

export const SandboxModModal: React.FC<SandboxModModalProps> = ({
  mode,
  engine,
  rawCountries,
  activeModConfig,
  onApplyModConfig,
  onSwitchToGsMode,
  onClose,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'sandbox' | 'studio'>(mode === 'ingame' ? 'sandbox' : 'studio');
  const [draft, setDraft] = useState<CustomModScenarioConfig>(() =>
    activeModConfig ? { ...activeModConfig } : createDefaultModConfig('2026')
  );
  const [savedMods, setSavedMods] = useState<CustomModScenarioConfig[]>(() => loadSavedMods());
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Studio override form state
  const [ovCountryId, setOvCountryId] = useState<number>(77);
  const [ovName, setOvName] = useState('');
  const [ovIdeology, setOvIdeology] = useState<CwIdeology>(CwIdeology.Democratic);
  const [ovMilMult, setOvMilMult] = useState<number>(1.2);
  const [ovGdpMult, setOvGdpMult] = useState<number>(1.2);
  const [ovWarheads, setOvWarheads] = useState<number>(0);

  const [warA, setWarA] = useState<number>(0);
  const [warB, setWarB] = useState<number>(4);

  // Live sandbox state
  const targetDefault = engine?.selectedCountryId ?? engine?.playerCountryId ?? 77;
  const [sbCountryA, setSbCountryA] = useState<number>(engine?.playerCountryId ?? 77);
  const [sbCountryB, setSbCountryB] = useState<number>(targetDefault !== (engine?.playerCountryId ?? 77) ? targetDefault : 79);
  const [sbDivType, setSbDivType] = useState<DivisionType>(DivisionType.Tank);
  const [sbShipClass, setSbShipClass] = useState<ShipClassType>('Carrier');
  const [sbIdeology, setSbIdeology] = useState<CwIdeology>(CwIdeology.Fascist);
  const [tensionSlider, setTensionSlider] = useState<number>(Math.round(engine?.diplomacy.worldTension ?? 25));

  const countryList = useMemo(() => {
    if (engine) {
      return engine.grid
        .getAllCountries()
        .filter((c) => c.pixelCount > 0)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((c) => ({ id: c.id, name: c.name }));
    }
    return (rawCountries ?? [])
      .map((c) => ({ id: c.id, name: c.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [engine, rawCountries]);

  const handleSaveToLocal = () => {
    const clean = validateCustomModConfig({
      ...draft,
      id: draft.id || `mod_${Date.now()}`,
    });
    if (!clean) return;
    const next = [clean, ...savedMods.filter((m) => m.id !== clean.id)].slice(0, 16);
    setSavedMods(next);
    saveModsList(next);
    setStatusNotice(`Saved "${clean.name}" to local Mod Archive.`);
  };

  const handleExportJson = () => {
    const json = JSON.stringify(draft, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'custom_scenario'}.ihmod.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNotice('Exported .ihmod.json scenario file.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = validateCustomModConfig(JSON.parse(String(reader.result)));
        if (!parsed) {
          setStatusNotice('Invalid .ihmod.json format.');
          return;
        }
        setDraft(parsed);
        setStatusNotice(`Imported "${parsed.name}".`);
      } catch {
        setStatusNotice('Failed to parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const addCountryOverride = () => {
    const ov: CustomCountryOverride = {
      countryId: ovCountryId,
      name: ovName.trim() || undefined,
      ideology: ovIdeology,
      milMult: ovMilMult,
      gdpMult: ovGdpMult,
      nuclearWarheads: ovWarheads > 0 ? ovWarheads : undefined,
    };
    setDraft((prev) => ({
      ...prev,
      countryOverrides: [...prev.countryOverrides.filter((o) => o.countryId !== ovCountryId), ov],
    }));
    setOvName('');
  };

  const addStartingWar = () => {
    if (warA === warB) return;
    const exists = draft.startingWars.some(
      ([a, b]) => (a === warA && b === warB) || (a === warB && b === warA)
    );
    if (exists) return;
    setDraft((prev) => ({
      ...prev,
      startingWars: [...prev.startingWars, [warA, warB]],
    }));
  };

  const getCountryName = (id: number) => countryList.find((c) => c.id === id)?.name ?? `#${id}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 bg-black/70">
      <div
        data-testid="sandbox-mod-modal"
        className="w-full max-w-5xl xl:max-w-6xl 2xl:max-w-7xl max-h-[94dvh] sm:max-h-[86vh] bg-[#0b121c] border border-amber-500/70 rounded-sm shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-3 sm:px-4 py-2 sm:py-3 bg-[#101a28] border-b border-slate-700 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Wrench className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-xl font-bold uppercase tracking-wider text-slate-100 truncate">
                {mode === 'ingame' ? 'Sandbox Command & Scenario Studio' : 'Mod & Custom Scenario Studio'}
              </h2>
              <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                Forge alternate-history theaters, configure AI aggression, paint borders live, and share .ihmod.json mods
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Studio"
            className="text-slate-400 hover:text-white p-1 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'ingame' && (
          <div className="flex items-center gap-1 px-3 sm:px-4 pt-1.5 sm:pt-2 bg-[#0d1521] border-b border-slate-700 overflow-x-auto no-scrollbar shrink-0">
            <button
              type="button"
              onClick={() => setTab('sandbox')}
              className={`px-3 py-2 text-xs font-display font-bold uppercase tracking-wider border-b-2 cursor-pointer flex items-center gap-1.5 ${
                tab === 'sandbox'
                  ? 'border-amber-400 text-amber-300 bg-slate-800/70'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> Live Sandbox God Mode
            </button>
            <button
              type="button"
              onClick={() => setTab('studio')}
              className={`px-3 py-2 text-xs font-display font-bold uppercase tracking-wider border-b-2 cursor-pointer flex items-center gap-1.5 ${
                tab === 'studio'
                  ? 'border-sky-400 text-sky-300 bg-slate-800/70'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" /> Mod & Scenario Builder
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 text-xs space-y-4">
          {statusNotice && (
            <div className="px-3 py-2 bg-sky-950/75 border border-sky-500/70 rounded-sm text-sky-200 flex items-center justify-between">
              <span>{statusNotice}</span>
              <button type="button" onClick={() => setStatusNotice(null)} className="text-sky-300 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>
          )}

          {tab === 'sandbox' && engine && (
            <div className="grid md:grid-cols-2 gap-4">
              {/* Left: Player Cheats & Map Territory Painter */}
              <div className="space-y-3 bg-[#0e1726] border border-slate-700/80 p-3.5 rounded-sm">
                <div className="font-display text-sm font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Instant Logistics & Economy Controls
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({ kind: 'grantFunds', amount: 10_000_000_000 });
                      onRefresh?.();
                    }}
                    className="py-2 px-2 bg-emerald-700/80 hover:bg-emerald-600 border border-emerald-500/70 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                  >
                    +$10B Treasury
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({ kind: 'grantPp', amount: 250 });
                      onRefresh?.();
                    }}
                    className="py-2 px-2 bg-sky-700/80 hover:bg-sky-600 border border-sky-500/70 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                  >
                    +250 Political Power
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({ kind: 'refillAllSupplies' });
                      onRefresh?.();
                    }}
                    className="col-span-2 py-2 px-2 bg-amber-600/80 hover:bg-amber-500 border border-amber-400/70 text-slate-950 font-display font-bold uppercase rounded-sm cursor-pointer"
                  >
                    Restock Manpower, Tanks, Artillery & 100% Fuel
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({
                        kind: 'toggleInstantBuild',
                        enabled: !engine.sandboxInstantBuild,
                      });
                      onRefresh?.();
                    }}
                    className={`py-2 px-1.5 rounded-sm border font-display font-bold uppercase text-[11px] whitespace-nowrap cursor-pointer ${
                      engine.sandboxInstantBuild
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    Instant Build: {engine.sandboxInstantBuild ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({
                        kind: 'toggleInstantResearch',
                        enabled: !engine.sandboxInstantResearch,
                      });
                      onRefresh?.();
                    }}
                    className={`py-2 px-1.5 rounded-sm border font-display font-bold uppercase text-[11px] whitespace-nowrap cursor-pointer ${
                      engine.sandboxInstantResearch
                        ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    Instant Tech: {engine.sandboxInstantResearch ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    data-testid="sandbox-toggle-ai-btn"
                    onClick={() => {
                      engine.applySandboxAction({
                        kind: 'togglePauseAi',
                        paused: !engine.sandboxAiPaused,
                      });
                      onRefresh?.();
                    }}
                    className={`py-2 px-1.5 rounded-sm border font-display font-bold uppercase text-[11px] whitespace-nowrap cursor-pointer ${
                      engine.sandboxAiPaused
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    AI Logic: {engine.sandboxAiPaused ? 'PAUSED' : 'LIVE'}
                  </button>
                </div>

                {/* World Tension Slider */}
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold uppercase text-rose-300">World Tension Override</span>
                    <span className="font-mono-num text-amber-300 font-bold">{tensionSlider}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={tensionSlider}
                      onChange={(e) => setTensionSlider(Number(e.target.value))}
                      className="flex-1 accent-rose-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        engine.applySandboxAction({ kind: 'setWorldTension', value: tensionSlider });
                        onRefresh?.();
                      }}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold uppercase rounded-sm cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>

                {/* Live Interactive Territory Brush */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="font-display font-bold uppercase text-emerald-300 flex items-center gap-1.5">
                    <Brush className="w-4 h-4" /> Interactive Map Territory Paint Brush
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={sbCountryA}
                      onChange={(e) => setSbCountryA(Number(e.target.value))}
                      className="bg-slate-950 border border-slate-700 rounded-sm px-2 py-1.5 text-slate-100"
                    >
                      {countryList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={engine.territoryBrushRadius}
                      onChange={(e) => {
                        engine.territoryBrushRadius = Number(e.target.value);
                        onRefresh?.();
                      }}
                      className="bg-slate-950 border border-slate-700 rounded-sm px-2 py-1.5 text-slate-100"
                    >
                      <option value={1}>Brush: Fine (1 px)</option>
                      <option value={2}>Brush: Region (2 px)</option>
                      <option value={4}>Brush: District (4 px)</option>
                      <option value={6}>Brush: Theater (6 px)</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-territory-brush"
                    onClick={() => {
                      if (engine.activeTerritoryBrushCountryId !== null) {
                        engine.activeTerritoryBrushCountryId = null;
                      } else {
                        engine.activeBuildMode = BuildKind.None;
                        engine.activeTerritoryBrushCountryId = sbCountryA;
                        onClose();
                      }
                      onRefresh?.();
                    }}
                    className={`w-full py-2 font-display font-bold uppercase tracking-wider rounded-sm cursor-pointer flex items-center justify-center gap-1.5 ${
                      engine.activeTerritoryBrushCountryId !== null
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    <Brush className="w-4 h-4" />
                    {engine.activeTerritoryBrushCountryId !== null
                      ? 'Disable Territory Brush'
                      : `Activate Brush for ${getCountryName(sbCountryA)}`}
                  </button>
                </div>
              </div>

              {/* Right: Nation God Tools (Spawn Divisions, Diplomacy, Ideology, AI Aggression) */}
              <div className="space-y-3 bg-[#0e1726] border border-slate-700/80 p-3.5 rounded-sm">
                <div className="font-display text-sm font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <Swords className="w-4 h-4" /> Geopolitical Puppetmaster & Force Spawner
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10px] uppercase text-slate-400">Nation A (Actor)</span>
                    <select
                      value={sbCountryA}
                      onChange={(e) => setSbCountryA(Number(e.target.value))}
                      className="mt-1 w-full bg-slate-950 border border-slate-700 rounded-sm px-2 py-1.5 text-slate-100"
                    >
                      {countryList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] uppercase text-slate-400">Nation B (Target)</span>
                    <select
                      value={sbCountryB}
                      onChange={(e) => setSbCountryB(Number(e.target.value))}
                      className="mt-1 w-full bg-slate-950 border border-slate-700 rounded-sm px-2 py-1.5 text-slate-100"
                    >
                      {countryList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Spawn Division (GS Mode Only) */}
                <div className="space-y-1">
                  <div className="flex gap-2">
                    <select
                      value={sbDivType}
                      onChange={(e) => setSbDivType(e.target.value as DivisionType)}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-sm px-2 py-1.5 text-slate-100"
                    >
                      {Object.values(DivisionType).map((dt) => (
                        <option key={dt} value={dt}>
                          {dt} Division
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={engine.isRtsMode}
                      onClick={() => {
                        engine.applySandboxAction({
                          kind: 'spawnDivision',
                          countryId: sbCountryA,
                          divisionType: sbDivType,
                        });
                        onRefresh?.();
                      }}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold uppercase rounded-sm cursor-pointer"
                    >
                      {engine.isRtsMode ? 'GS Mode Only' : `Spawn in ${getCountryName(sbCountryA).slice(0, 12)}`}
                    </button>
                  </div>
                  {engine.isRtsMode && (
                    <div className="flex items-center justify-between text-[10px] text-amber-300 bg-amber-950/60 border border-amber-500/50 px-2 py-1 rounded-sm">
                      <span>Spawning troops is disabled in RTS view (GS Mode only).</span>
                      {onSwitchToGsMode && (
                        <button
                          type="button"
                          onClick={onSwitchToGsMode}
                          className="underline font-bold text-amber-200 hover:text-white cursor-pointer ml-2 shrink-0"
                        >
                          Switch to GS
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Spawn Naval Warships & SSBN */}
                <div className="flex gap-2">
                  <select
                    value={sbShipClass}
                    onChange={(e) => setSbShipClass(e.target.value as ShipClassType)}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-sm px-2 py-1.5 text-slate-100"
                  >
                    {SHIP_CLASS_LIST.map((sc) => (
                      <option key={sc} value={sc}>
                        {SHIP_CLASS_SPECS[sc].hullCode} — {SHIP_CLASS_SPECS[sc].label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    data-testid="sandbox-spawn-ship-btn"
                    onClick={() => {
                      engine.applySandboxAction({
                        kind: 'spawnShip',
                        countryId: sbCountryA,
                        shipClass: sbShipClass,
                      });
                      onRefresh?.();
                    }}
                    className="px-2.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-display font-bold uppercase whitespace-nowrap rounded-sm cursor-pointer"
                  >
                    + Warship
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({
                        kind: 'spawnNuclearSub',
                        countryId: sbCountryA,
                      });
                      onRefresh?.();
                    }}
                    className="px-2.5 py-1.5 bg-amber-700 hover:bg-amber-600 text-white font-display font-bold uppercase whitespace-nowrap rounded-sm cursor-pointer"
                  >
                    + SSBN
                  </button>
                </div>

                {/* Force War / Peace / Puppet / Annex */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({ kind: 'forceWar', countryA: sbCountryA, countryB: sbCountryB });
                      onRefresh?.();
                    }}
                    className="py-1.5 bg-rose-700 hover:bg-rose-600 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                  >
                    Force War (A vs B)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({ kind: 'forcePeace', countryA: sbCountryA, countryB: sbCountryB });
                      onRefresh?.();
                    }}
                    className="py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                  >
                    Force Peace (A & B)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({ kind: 'forcePuppet', puppetId: sbCountryB, masterId: sbCountryA });
                      onRefresh?.();
                    }}
                    className="py-1.5 bg-sky-700 hover:bg-sky-600 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                  >
                    Make B Puppet of A
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({ kind: 'annexCountry', victorId: sbCountryA, targetId: sbCountryB });
                      onRefresh?.();
                    }}
                    className="py-1.5 bg-amber-700 hover:bg-amber-600 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                  >
                    Annex B into A
                  </button>
                </div>

                {/* Regime Ideology Override */}
                <div className="pt-2 border-t border-slate-800 flex gap-2">
                  <select
                    value={sbIdeology}
                    onChange={(e) => setSbIdeology(Number(e.target.value) as CwIdeology)}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-sm px-2 py-1.5 text-slate-100"
                  >
                    {Object.entries(IDEOLOGY_NAMES).map(([idStr, lbl]) => (
                      <option key={idStr} value={Number(idStr)}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      engine.applySandboxAction({
                        kind: 'setCountryIdeology',
                        countryId: sbCountryA,
                        ideology: sbIdeology,
                      });
                      onRefresh?.();
                    }}
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                  >
                    Set Ideology (A)
                  </button>
                </div>

                {/* AI Aggression Live Selector */}
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-slate-300">Live AI Expansion Aggression</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['passive', 'balanced', 'aggressive', 'chaotic'] as AiAggressionLevel[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          engine.aiAggression = lvl;
                          onRefresh?.();
                        }}
                        className={`py-1.5 rounded-sm border font-display font-bold uppercase text-[11px] cursor-pointer ${
                          engine.aiAggression === lvl
                            ? 'bg-amber-500 text-slate-950 border-amber-300'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'studio' && (
            <div className="grid lg:grid-cols-12 gap-4">
              {/* Left 4 cols: Curated Preset Scenarios + Saved Local Mods + Import/Export */}
              <div className="lg:col-span-4 space-y-3">
                <div className="bg-[#0e1726] border border-slate-700/80 p-3 rounded-sm space-y-2">
                  <div className="font-display text-sm font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Flame className="w-4 h-4" /> Alternate History Presets
                  </div>
                  <div className="space-y-1.5">
                    {MOD_PRESET_TEMPLATES.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setDraft({ ...preset.config });
                          setStatusNotice(`Loaded preset "${preset.name}".`);
                        }}
                        className={`w-full p-2 text-left rounded-sm border cursor-pointer transition-colors ${
                          draft.id === preset.config.id
                            ? 'bg-amber-500/18 border-amber-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        <div className="font-display text-xs font-bold uppercase">{preset.name}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{preset.tagline}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-[#0e1726] border border-slate-700/80 p-3 rounded-sm space-y-2">
                  <div className="font-display text-sm font-bold uppercase tracking-wider text-sky-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <FolderOpen className="w-4 h-4" /> Saved Mods ({savedMods.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraft(createDefaultModConfig('2026'))}
                      className="text-[10px] px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 rounded-sm text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Blank
                    </button>
                  </div>

                  {savedMods.length === 0 ? (
                    <div className="text-[11px] text-slate-500 py-2">No saved custom mods yet.</div>
                  ) : (
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {savedMods.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between bg-slate-900 border border-slate-800 px-2 py-1.5 rounded-sm"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setDraft({ ...m });
                              setStatusNotice(`Loaded "${m.name}".`);
                            }}
                            className="text-left flex-1 min-w-0 cursor-pointer"
                          >
                            <div className="font-bold text-slate-100 truncate">{m.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono-num">
                              {m.customYear} &bull; Base {m.baseScenarioId}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = savedMods.filter((x) => x.id !== m.id);
                              setSavedMods(next);
                              saveModsList(next);
                            }}
                            className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                            aria-label={`Delete ${m.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={handleSaveToLocal}
                      className="py-1.5 px-2 bg-sky-700 hover:bg-sky-600 text-white font-bold uppercase rounded-sm flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3 h-3" /> Save
                    </button>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold uppercase rounded-sm flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" /> Export
                    </button>
                    <label className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold uppercase rounded-sm flex items-center justify-center gap-1 cursor-pointer">
                      <Upload className="w-3 h-3" /> Import
                      <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
                    </label>
                  </div>
                </div>
              </div>

              {/* Right 8 cols: Scenario Parameters, Nation Overrides & Starting Wars */}
              <div className="lg:col-span-8 space-y-3 bg-[#0e1726] border border-slate-700/80 p-4 rounded-sm">
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <label className="block sm:col-span-2">
                    <span className="text-[10px] uppercase text-slate-400">Scenario / Mod Name</span>
                    <input
                      type="text"
                      maxLength={48}
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="mt-1 w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] uppercase text-slate-400">Base Historical Map</span>
                    <select
                      value={draft.baseScenarioId}
                      onChange={(e) => setDraft({ ...draft, baseScenarioId: e.target.value as ScenarioId })}
                      className="mt-1 w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                    >
                      {SCENARIO_LIST.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.year} — {s.title}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid sm:grid-cols-4 gap-2.5 font-mono-num">
                  <label className="block">
                    <span className="text-[10px] uppercase text-slate-400 font-sans">Custom Year</span>
                    <input
                      type="number"
                      min={1850}
                      max={2150}
                      value={draft.customYear}
                      onChange={(e) => setDraft({ ...draft, customYear: Number(e.target.value) || 2026 })}
                      className="mt-1 w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-amber-300"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] uppercase text-slate-400 font-sans">Start Tension (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={draft.initialWorldTension}
                      onChange={(e) => setDraft({ ...draft, initialWorldTension: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                      className="mt-1 w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-rose-300"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] uppercase text-slate-400 font-sans">Economy Scale</span>
                    <input
                      type="number"
                      step={0.1}
                      min={0.5}
                      max={4}
                      value={draft.economyScaleMult}
                      onChange={(e) => setDraft({ ...draft, economyScaleMult: Number(e.target.value) || 1 })}
                      className="mt-1 w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-emerald-300"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] uppercase text-slate-400 font-sans">AI Aggression</span>
                    <select
                      value={draft.aiAggression}
                      onChange={(e) => setDraft({ ...draft, aiAggression: e.target.value as AiAggressionLevel })}
                      className="mt-1 w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100 font-sans"
                    >
                      <option value="passive">Passive</option>
                      <option value="balanced">Balanced</option>
                      <option value="aggressive">Aggressive</option>
                      <option value="chaotic">Chaotic</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap gap-3 text-xs pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.sandboxEnabled}
                      onChange={(e) => setDraft({ ...draft, sandboxEnabled: e.target.checked })}
                      className="accent-amber-400"
                    />
                    Sandbox Mode
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.instantBuild}
                      onChange={(e) => setDraft({ ...draft, instantBuild: e.target.checked })}
                      className="accent-emerald-400"
                    />
                    Instant Construction
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.instantResearch}
                      onChange={(e) => setDraft({ ...draft, instantResearch: e.target.checked })}
                      className="accent-sky-400"
                    />
                    Instant Research
                  </label>
                </div>

                {/* Nation Overrides Editor */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="font-display font-bold uppercase text-sky-300 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5" /> Nation Regime & Power Overrides ({draft.countryOverrides.length})
                  </div>
                  <div className="grid sm:grid-cols-6 gap-1.5">
                    <select
                      value={ovCountryId}
                      onChange={(e) => setOvCountryId(Number(e.target.value))}
                      className="sm:col-span-2 bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-slate-100"
                    >
                      {countryList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Custom Name"
                      value={ovName}
                      onChange={(e) => setOvName(e.target.value)}
                      className="bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-slate-100"
                    />
                    <select
                      value={ovIdeology}
                      onChange={(e) => setOvIdeology(Number(e.target.value) as CwIdeology)}
                      className="bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-slate-100"
                    >
                      {Object.entries(IDEOLOGY_NAMES).map(([idStr, lbl]) => (
                        <option key={idStr} value={Number(idStr)}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step={0.1}
                      min={0.4}
                      max={4}
                      title="Military Multiplier"
                      value={ovMilMult}
                      onChange={(e) => setOvMilMult(Number(e.target.value) || 1)}
                      className="bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-amber-300 font-mono-num"
                    />
                    <button
                      type="button"
                      onClick={addCountryOverride}
                      className="px-2 py-1 bg-sky-600 hover:bg-sky-500 text-white font-bold uppercase rounded-sm flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <label className="flex items-center gap-2 text-[11px] text-slate-400">
                      GDP Mult:
                      <input
                        type="number"
                        step={0.1}
                        min={0.4}
                        max={4}
                        value={ovGdpMult}
                        onChange={(e) => setOvGdpMult(Number(e.target.value) || 1)}
                        className="w-20 bg-slate-950 border border-slate-700 rounded-sm px-1.5 py-0.5 text-emerald-300 font-mono-num"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-[11px] text-slate-400">
                      Start Nukes:
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={ovWarheads}
                        onChange={(e) => setOvWarheads(Math.max(0, Number(e.target.value) || 0))}
                        className="w-20 bg-slate-950 border border-slate-700 rounded-sm px-1.5 py-0.5 text-rose-300 font-mono-num"
                      />
                    </label>
                  </div>

                  {draft.countryOverrides.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {draft.countryOverrides.map((o) => (
                        <div
                          key={o.countryId}
                          className="px-2 py-1 bg-slate-900 border border-slate-700 rounded-sm flex items-center gap-2 text-[11px]"
                        >
                          <span className="font-semibold text-slate-100">
                            {o.name ?? getCountryName(o.countryId)}
                          </span>
                          <span className="text-slate-400">
                            {o.ideology !== undefined ? IDEOLOGY_NAMES[o.ideology] : ''} {o.milMult ? `x${o.milMult} Mil` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                countryOverrides: prev.countryOverrides.filter((x) => x.countryId !== o.countryId),
                              }))
                            }
                            className="text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Starting Wars */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="font-display font-bold uppercase text-rose-300">
                    Starting Flashpoint Wars ({draft.startingWars.length})
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={warA}
                      onChange={(e) => setWarA(Number(e.target.value))}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-slate-100"
                    >
                      {countryList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <span className="self-center font-bold text-rose-400">VS</span>
                    <select
                      value={warB}
                      onChange={(e) => setWarB(Number(e.target.value))}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-sm px-2 py-1 text-slate-100"
                    >
                      {countryList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={addStartingWar}
                      className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold uppercase rounded-sm cursor-pointer"
                    >
                      Add War
                    </button>
                  </div>
                  {draft.startingWars.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {draft.startingWars.map(([a, b], idx) => (
                        <div
                          key={`${a}-${b}-${idx}`}
                          className="px-2 py-1 bg-rose-950/60 border border-rose-500/50 rounded-sm flex items-center gap-2 text-[11px] text-rose-200"
                        >
                          <span>
                            {getCountryName(a)} vs {getCountryName(b)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                startingWars: prev.startingWars.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-rose-300 hover:text-white cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Launch / Apply Controls */}
                {onApplyModConfig && (
                  <div className="pt-3 border-t border-slate-700 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyModConfig(null, false);
                        onClose();
                      }}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 font-display font-bold uppercase rounded-sm cursor-pointer"
                    >
                      Clear Custom Mod
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyModConfig(draft, false);
                        onClose();
                      }}
                      className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                    >
                      Apply to Campaign Config
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyModConfig(draft, true);
                        onClose();
                      }}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold uppercase rounded-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Launch Custom Campaign
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
