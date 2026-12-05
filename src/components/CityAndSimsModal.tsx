import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  BookOpen,
  Building2,
  Car,
  ChefHat,
  Coins,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  PhoneCall,
  RefreshCw,
  Shield,
  ShowerHead,
  Sparkles,
  Trash2,
  Tv,
  User,
  Utensils,
  Wrench,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CitySceneEngine } from '../city/CitySceneEngine';
import {
  CITY_BUILDING_CATALOG,
  CITY_BUILDING_MAP,
  CitizenProfile,
  CityBuildingType,
  CityPlot,
  CitySaveState,
  SimsActionId,
  SimsNeeds,
  computeCityStats,
  createDefaultCityState,
  generateCitizenProfile,
} from '../city/cityTypes';
import { HouseSimsEngine, SimsStationInfo } from '../city/HouseSimsEngine';
import type { CityRecord, PerformanceSettings } from '../sim/types';

interface CityAndSimsModalProps {
  city: CityRecord;
  countryName: string;
  countryColorRgb: [number, number, number];
  treasury: number;
  savedState?: CitySaveState;
  androidMode?: boolean;
  perfSettings?: PerformanceSettings;
  onUpdateTreasury: (delta: number) => void;
  onUpdateCityPopulation: (cityId: string, newPopM: number) => void;
  onSaveCityState: (state: CitySaveState) => void;
  onClose: () => void;
}

const DEFAULT_NEEDS: SimsNeeds = {
  hunger: 68,
  energy: 78,
  hygiene: 74,
  fun: 64,
  social: 58,
};

export const CityAndSimsModal: React.FC<CityAndSimsModalProps> = ({
  city,
  countryName,
  countryColorRgb,
  treasury,
  savedState,
  androidMode = false,
  perfSettings,
  onUpdateTreasury,
  onUpdateCityPopulation,
  onSaveCityState,
  onClose,
}) => {
  const [cityState, setCityState] = useState<CitySaveState>(() => savedState ?? createDefaultCityState(city));
  const [viewMode, setViewMode] = useState<'CITY' | 'SIMS'>('CITY');
  const [selectedPlotId, setSelectedPlotId] = useState<number | null>(3);
  const [activeBuildType, setActiveBuildType] = useState<CityBuildingType | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>(
    `Welcome to ${city.name}. Click districts to build schools, homes & utilities, or zoom into any house.`,
  );

  // Sims House State
  const [activeHousePlotId, setActiveHousePlotId] = useState<number | null>(null);
  const [citizen, setCitizen] = useState<CitizenProfile>(() =>
    generateCitizenProfile(`${city.id}_default_sim`),
  );
  const [needs, setNeeds] = useState<SimsNeeds>(DEFAULT_NEEDS);
  const [hoveredStation, setHoveredStation] = useState<SimsStationInfo | null>(null);

  const cityMountRef = useRef<HTMLDivElement | null>(null);
  const cityEngineRef = useRef<CitySceneEngine | null>(null);
  const simsMountRef = useRef<HTMLDivElement | null>(null);
  const simsEngineRef = useRef<HouseSimsEngine | null>(null);

  const cityStateRef = useRef(cityState);
  cityStateRef.current = cityState;
  const activeBuildRef = useRef(activeBuildType);
  activeBuildRef.current = activeBuildType;
  const treasuryRef = useRef(treasury);
  treasuryRef.current = treasury;
  const citizenRef = useRef(citizen);
  citizenRef.current = citizen;

  const stats = useMemo(() => computeCityStats(cityState), [cityState]);

  const commitCityState = useCallback(
    (next: CitySaveState) => {
      setCityState(next);
      onSaveCityState(next);
      const nextStats = computeCityStats(next);
      onUpdateCityPopulation(city.id, nextStats.populationM);
      cityEngineRef.current?.rebuildPlotsAndTraffic(next);
    },
    [city.id, onSaveCityState, onUpdateCityPopulation],
  );

  const buildOnPlot = useCallback(
    (plotId: number, bType: CityBuildingType) => {
      const cur = cityStateRef.current;
      const plot = cur.plots.find((p) => p.id === plotId);
      if (!plot) return;
      if (plot.building !== null) {
        setStatusMessage(`District #${plotId + 1} already has a ${CITY_BUILDING_MAP[plot.building].name}. Demolish it first to replace.`);
        return;
      }
      const spec = CITY_BUILDING_MAP[bType];
      if (treasuryRef.current < spec.cost) {
        setStatusMessage(`Insufficient treasury ($${Math.round(treasuryRef.current)}M) for ${spec.name} ($${spec.cost}M).`);
        return;
      }
      const nextStatsEdu = computeCityStats(cur).educationPct;
      const isRes = bType === 'house' || bType === 'apartment';
      const nextPlots: CityPlot[] = cur.plots.map((p) =>
        p.id === plotId
          ? {
              ...p,
              building: bType,
              level: 1,
              citizen: isRes ? generateCitizenProfile(`${cur.cityId}_plot_${plotId}`, nextStatsEdu, true) : null,
            }
          : p,
      );
      onUpdateTreasury(-spec.cost);
      commitCityState({ ...cur, plots: nextPlots });
      setActiveBuildType(null);
      setSelectedPlotId(plotId);
      setStatusMessage(`Constructed ${spec.name} in District #${plotId + 1} (-$${spec.cost}M).`);
    },
    [commitCityState, onUpdateTreasury],
  );

  const upgradeSelectedPlot = useCallback(() => {
    if (selectedPlotId === null) return;
    const cur = cityStateRef.current;
    const plot = cur.plots.find((p) => p.id === selectedPlotId);
    if (!plot || !plot.building) return;
    if (plot.level >= 3) {
      setStatusMessage(`${CITY_BUILDING_MAP[plot.building].name} is already at max Tier 3.`);
      return;
    }
    const spec = CITY_BUILDING_MAP[plot.building];
    const upgCost = Math.round(spec.cost * 0.75 * plot.level);
    if (treasuryRef.current < upgCost) {
      setStatusMessage(`Need $${upgCost}M treasury to upgrade ${spec.name}.`);
      return;
    }
    const nextPlots = cur.plots.map((p) => (p.id === selectedPlotId ? { ...p, level: p.level + 1 } : p));
    onUpdateTreasury(-upgCost);
    commitCityState({ ...cur, plots: nextPlots });
    setStatusMessage(`Upgraded ${spec.name} to Tier ${plot.level + 1} (-$${upgCost}M).`);
  }, [commitCityState, onUpdateTreasury, selectedPlotId]);

  const demolishSelectedPlot = useCallback(() => {
    if (selectedPlotId === null) return;
    const cur = cityStateRef.current;
    const plot = cur.plots.find((p) => p.id === selectedPlotId);
    if (!plot || !plot.building) return;
    const spec = CITY_BUILDING_MAP[plot.building];
    const refund = Math.round(spec.cost * 0.5);
    const nextPlots = cur.plots.map((p) =>
      p.id === selectedPlotId ? { ...p, building: null, level: 0, citizen: null } : p,
    );
    onUpdateTreasury(refund);
    commitCityState({ ...cur, plots: nextPlots });
    setStatusMessage(`Cleared ${spec.name} from District #${selectedPlotId + 1} (+$${refund}M salvage).`);
  }, [commitCityState, onUpdateTreasury, selectedPlotId]);

  const enterSimsForPlot = useCallback((plotId: number) => {
    const cur = cityStateRef.current;
    const plot = cur.plots.find((p) => p.id === plotId);
    if (!plot || (plot.building !== 'house' && plot.building !== 'apartment')) {
      setStatusMessage('Select a Suburban House or Residential Tower to enter Sims House Mode.');
      return;
    }
    const curEdu = computeCityStats(cur).educationPct;
    let resident = plot.citizen;
    if (!resident) {
      resident = generateCitizenProfile(`${cur.cityId}_plot_${plotId}`, curEdu, true);
      const nextPlots = cur.plots.map((p) => (p.id === plotId ? { ...p, citizen: resident! } : p));
      commitCityState({ ...cur, plots: nextPlots });
    }
    setActiveHousePlotId(plotId);
    setCitizen(resident);
    setNeeds({
      hunger: 55 + (resident.age % 25),
      energy: 65 + (resident.age % 20),
      hygiene: 62 + (resident.age % 22),
      fun: 54 + (resident.age % 24),
      social: 50 + (resident.age % 25),
    });
    setHoveredStation(null);
    setViewMode('SIMS');
    setStatusMessage(`Inside ${resident.name}'s home (Age ${resident.age}, ${resident.job}).`);
  }, [commitCityState]);

  const handleRerollCitizen = useCallback(() => {
    const cur = cityStateRef.current;
    const nextEdu = computeCityStats(cur).educationPct;
    const fresh = generateCitizenProfile(`${cur.cityId}_plot_${activeHousePlotId ?? 0}`, nextEdu, true);
    setCitizen(fresh);
    simsEngineRef.current?.setCitizenProfile(fresh);
    if (activeHousePlotId !== null) {
      const nextPlots = cur.plots.map((p) => (p.id === activeHousePlotId ? { ...p, citizen: fresh } : p));
      commitCityState({ ...cur, plots: nextPlots });
    }
    setStatusMessage(`Generated new resident: ${fresh.name}, Age ${fresh.age} (${fresh.job}).`);
  }, [activeHousePlotId, commitCityState]);

  const applySimsAction = useCallback((actionId: SimsActionId, stationLabel?: string) => {
    const c = citizenRef.current;
    const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

    if (actionId === 'cook_meal') {
      if (c.cash < 14) {
        setStatusMessage(`${c.name} needs $14 for groceries — work a shift at the desk first!`);
        return;
      }
      setCitizen((prev) => ({ ...prev, cash: prev.cash - 14 }));
      setNeeds((n) => ({ ...n, hunger: clamp(n.hunger + 48), fun: clamp(n.fun + 8), energy: clamp(n.energy + 4) }));
      setStatusMessage(`${c.name} cooked & ate a hot home meal (-$14, +48 Hunger).`);
      return;
    }
    if (actionId === 'snack') {
      if (c.cash < 6) {
        setStatusMessage(`${c.name} needs $6 for a fridge snack.`);
        return;
      }
      setCitizen((prev) => ({ ...prev, cash: prev.cash - 6 }));
      setNeeds((n) => ({ ...n, hunger: clamp(n.hunger + 24), fun: clamp(n.fun + 3) }));
      setStatusMessage(`${c.name} grabbed a quick fridge snack (-$6, +24 Hunger).`);
      return;
    }
    if (actionId === 'sleep') {
      setNeeds((n) => ({ ...n, energy: clamp(n.energy + 58), hunger: clamp(n.hunger - 8) }));
      setStatusMessage(`${c.name} slept in bed (+58 Energy).`);
      return;
    }
    if (actionId === 'shower') {
      setNeeds((n) => ({ ...n, hygiene: clamp(n.hygiene + 62), fun: clamp(n.fun + 4) }));
      setStatusMessage(`${c.name} took a refreshing hot shower (+62 Hygiene).`);
      return;
    }
    if (actionId === 'watch_tv') {
      setNeeds((n) => ({ ...n, fun: clamp(n.fun + 38), energy: clamp(n.energy - 6) }));
      setStatusMessage(`${c.name} watched the evening broadcast (+38 Fun).`);
      return;
    }
    if (actionId === 'study_work') {
      setNeeds((n) => {
        if (n.energy < 16) {
          setStatusMessage(`${c.name} is too tired to work — sleep or eat first!`);
          return n;
        }
        setCitizen((prev) => ({ ...prev, cash: prev.cash + 55 }));
        setStatusMessage(`${c.name} completed a remote work shift (+$55 cash, -18 Energy).`);
        return { ...n, energy: clamp(n.energy - 18), fun: clamp(n.fun - 10), hunger: clamp(n.hunger - 8) };
      });
      return;
    }
    if (actionId === 'phone_chat') {
      setNeeds((n) => ({ ...n, social: clamp(n.social + 42), fun: clamp(n.fun + 10) }));
      setStatusMessage(`${c.name} chatted with neighbors (${stationLabel ?? 'Phone'}) (+42 Social).`);
    }
  }, []);

  // Gentle Sims needs decay & City daily revenue tick while modal is active
  useEffect(() => {
    const id = window.setInterval(() => {
      if (viewMode === 'SIMS') {
        setNeeds((n) => ({
          hunger: Math.max(0, n.hunger - 1),
          energy: Math.max(0, n.energy - 1),
          hygiene: Math.max(0, n.hygiene - 1),
          fun: Math.max(0, n.fun - 1),
          social: Math.max(0, n.social - 1),
        }));
      }
    }, 3500);
    return () => window.clearInterval(id);
  }, [viewMode]);

  // Esc key navigates SIMS -> CITY -> World Map
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (viewMode === 'SIMS') {
          setViewMode('CITY');
          setStatusMessage(`Zoomed back out to ${city.name}. Scroll out further to return to World Map.`);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [city.name, onClose, viewMode]);

  // Mount Three.js 3D City Engine when viewMode === 'CITY'
  useEffect(() => {
    if (viewMode !== 'CITY') return;
    const el = cityMountRef.current;
    if (!el) return;

    const engine = new CitySceneEngine(
      el,
      cityStateRef.current,
      {
        onSelectPlot: (pid) => {
          setSelectedPlotId(pid);
          if (pid !== null && activeBuildRef.current) {
            const targetPlot = cityStateRef.current.plots.find((p) => p.id === pid);
            if (targetPlot && !targetPlot.building) {
              buildOnPlot(pid, activeBuildRef.current);
            }
          }
        },
        onZoomIntoHouse: (pid) => enterSimsForPlot(pid),
        onZoomOutToWorld: () => onClose(),
      },
      perfSettings,
    );
    cityEngineRef.current = engine;
    if (selectedPlotId !== null) engine.selectPlot(selectedPlotId);

    return () => {
      engine.dispose();
      cityEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  // Mount Three.js 3D Sims Interior Engine when viewMode === 'SIMS'
  useEffect(() => {
    if (viewMode !== 'SIMS') return;
    const el = simsMountRef.current;
    if (!el) return;

    const engine = new HouseSimsEngine(
      el,
      citizenRef.current,
      {
        onSelectStation: (st) => setHoveredStation(st),
        onReachStation: (actionId, label) => applySimsAction(actionId, label),
        onZoomOutToCity: () => {
          setViewMode('CITY');
          setStatusMessage(`Zoomed out to ${city.name}.`);
        },
      },
      perfSettings,
    );
    simsEngineRef.current = engine;

    return () => {
      engine.dispose();
      simsEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  const selectedPlot = useMemo(
    () => cityState.plots.find((p) => p.id === selectedPlotId) ?? null,
    [cityState.plots, selectedPlotId],
  );
  const firstEnterablePlot = useMemo(
    () => cityState.plots.find((p) => p.building === 'house' || p.building === 'apartment') ?? null,
    [cityState.plots],
  );

  const selectedSpec = selectedPlot?.building ? CITY_BUILDING_MAP[selectedPlot.building] : null;
  const rgbBadge = `rgb(${countryColorRgb[0]}, ${countryColorRgb[1]}, ${countryColorRgb[2]})`;

  const triggerTouchMove = (dx: number, dz: number) => {
    simsEngineRef.current?.setTouchInput(dx, dz);
  };

  return (
    <div
      data-testid={viewMode === 'CITY' ? 'city-mode-modal' : 'sims-house-modal'}
      className="fixed inset-0 z-50 bg-[#080d14] text-slate-100 select-none overflow-hidden"
    >
      {/* 3D Canvas Host */}
      {viewMode === 'CITY' ? (
        <div ref={cityMountRef} className="w-full h-full" />
      ) : (
        <div ref={simsMountRef} className="w-full h-full" />
      )}

      {/* TOP HEADER BAR */}
      <div className="fixed top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0c121b]/95 border-b border-[#3a4a5e]">
        <div className="flex items-center gap-2.5">
          <span className="w-3 h-3 border border-white/40 shrink-0" style={{ backgroundColor: rgbBadge }} />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm sm:text-base font-bold uppercase tracking-wider text-amber-300">
                {viewMode === 'CITY' ? `${city.name} · City Command` : `${citizen.name}'s Home · Sims Mode`}
              </span>
              {city.isCapital && (
                <span className="px-1.5 py-0.5 text-[9px] font-mono-num uppercase bg-amber-950 border border-amber-500/60 text-amber-300">
                  Capital
                </span>
              )}
              {viewMode === 'SIMS' && (
                <span
                  data-testid="sims-age-badge"
                  className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold bg-sky-950 border border-sky-400/60 text-sky-200"
                >
                  Age {citizen.age}
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-400">
              {countryName} · {viewMode === 'CITY' ? 'Scroll wheel out to World Map · Scroll into house for Sims' : 'Click floor or furniture · WASD walk · Scroll out to City'}
            </div>
          </div>
        </div>

        {/* Metrics Strip (City Mode) or Citizen Wallet (Sims Mode) */}
        {viewMode === 'CITY' ? (
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
            <div className="px-2 py-1 bg-[#121a26] border border-slate-700 flex items-center gap-1">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span>${Math.round(treasury)}M</span>
            </div>
            <div className="px-2 py-1 bg-[#121a26] border border-slate-700 flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-sky-400" />
              <span>{stats.populationM.toFixed(2)}M</span>
            </div>
            <div className="px-2 py-1 bg-[#121a26] border border-slate-700 flex items-center gap-1">
              <GraduationCap className="w-3.5 h-3.5 text-amber-300" />
              <span>Edu {stats.educationPct}%</span>
            </div>
            <div className="px-2 py-1 bg-[#121a26] border border-slate-700 flex items-center gap-1">
              <HeartPulse className="w-3.5 h-3.5 text-emerald-400" />
              <span>Mood {stats.happiness}%</span>
            </div>
            <div
              className={`px-2 py-1 bg-[#121a26] border flex items-center gap-1 ${
                stats.powerProduced >= stats.powerConsumed ? 'border-slate-700 text-amber-200' : 'border-rose-500 text-rose-300'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>
                {stats.powerConsumed}/{stats.powerProduced}MW
              </span>
            </div>
            <div className="hidden md:flex px-2 py-1 bg-[#121a26] border border-slate-700 items-center gap-1 text-slate-300">
              <Car className="w-3.5 h-3.5 text-cyan-300" />
              <span>{stats.activeCars} Vehicles</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[11px] font-mono-num">
            <div className="px-2.5 py-1 bg-[#121a26] border border-emerald-500/60 text-emerald-300 flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5" />
              <span>Household Cash: ${citizen.cash}</span>
            </div>
            <button
              type="button"
              data-testid="sims-reroll-citizen-btn"
              onClick={handleRerollCitizen}
              className="px-2.5 py-1 bg-[#162030] border border-slate-600 hover:border-sky-400 text-slate-100 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-300" />
              <span>New Resident</span>
            </button>
          </div>
        )}

        {/* Zoom & Exit Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              viewMode === 'CITY'
                ? cityEngineRef.current?.zoomByFactor(0.82)
                : simsEngineRef.current?.zoomByFactor(0.84)
            }
            className="w-8 h-8 flex items-center justify-center bg-[#121a26] border border-slate-600 hover:border-amber-400 text-slate-200 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              viewMode === 'CITY'
                ? cityEngineRef.current?.zoomByFactor(1.22)
                : simsEngineRef.current?.zoomByFactor(1.22)
            }
            className="w-8 h-8 flex items-center justify-center bg-[#121a26] border border-slate-600 hover:border-amber-400 text-slate-200 cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          {viewMode === 'SIMS' ? (
            <button
              type="button"
              data-testid="sims-exit-to-city-btn"
              onClick={() => setViewMode('CITY')}
              className="px-3 py-1.5 bg-amber-950 border border-amber-500 text-amber-200 text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer hover:bg-amber-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to City</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="city-exit-btn"
              onClick={onClose}
              className="px-3 py-1.5 bg-rose-950 border border-rose-500/80 text-rose-100 text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer hover:bg-rose-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>World Map</span>
            </button>
          )}
        </div>
      </div>

      {/* STATUS BANNER */}
      <div className="fixed top-[58px] left-1/2 -translate-x-1/2 z-20 px-3 py-1 bg-[#0c121b]/95 border border-slate-700 text-[11px] text-amber-200 pointer-events-none max-w-xl truncate">
        {statusMessage}
      </div>

      {/* CITY MODE SIDE PANELS */}
      {viewMode === 'CITY' && (
        <>
          {/* Left Panel: Basic & Expanded City Construction Catalog */}
          <div
            data-testid="city-build-catalog"
            className="fixed left-2 top-24 bottom-3 z-20 w-60 sm:w-64 bg-[#0c121b]/95 border border-[#3a4a5e] flex flex-col overflow-hidden"
          >
            <div className="px-3 py-2 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                <Building2 className="w-3.5 h-3.5" />
                <span>City Buildings</span>
              </div>
              {activeBuildType && (
                <button
                  type="button"
                  onClick={() => setActiveBuildType(null)}
                  className="text-[10px] text-rose-300 hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {CITY_BUILDING_CATALOG.map((spec) => {
                const isArmed = activeBuildType === spec.id;
                const canAfford = treasury >= spec.cost;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    data-testid={`city-build-${spec.id}`}
                    onClick={() => {
                      if (selectedPlot && !selectedPlot.building) {
                        buildOnPlot(selectedPlot.id, spec.id);
                      } else {
                        setActiveBuildType(isArmed ? null : spec.id);
                        setStatusMessage(
                          isArmed
                            ? 'Construction blueprint cleared.'
                            : `Blueprint armed: ${spec.name} ($${spec.cost}M) — Click any empty district pad in 3D.`,
                        );
                      }
                    }}
                    className={`w-full text-left p-2 border transition cursor-pointer ${
                      isArmed
                        ? 'bg-amber-950/90 border-amber-400'
                        : 'bg-[#121b28] border-slate-700 hover:border-sky-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-100">{spec.name}</span>
                      <span
                        className={`font-mono-num text-[11px] font-bold ${
                          canAfford ? 'text-emerald-300' : 'text-rose-400'
                        }`}
                      >
                        ${spec.cost}M
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{spec.summary}</div>
                    <div className="flex flex-wrap gap-2 mt-1 text-[9.5px] font-mono-num text-cyan-300">
                      {spec.populationGainM > 0 && <span>+{spec.populationGainM.toFixed(2)}M Pop</span>}
                      {spec.educationBoost > 0 && <span>+{spec.educationBoost}% Edu</span>}
                      {spec.dailyTaxIncome > 0 && <span>+${spec.dailyTaxIncome}M/d</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Selected District Inspector + City Management & Ordinances */}
          <div className="fixed right-2 top-24 bottom-3 z-20 w-64 sm:w-72 bg-[#0c121b]/95 border border-[#3a4a5e] flex flex-col overflow-y-auto p-3 space-y-3">
            {/* Quick Sims Entry */}
            {firstEnterablePlot && (
              <button
                type="button"
                data-testid="city-quick-enter-sims-btn"
                onClick={() => enterSimsForPlot(firstEnterablePlot.id)}
                className="w-full py-2 px-3 bg-sky-950 border border-sky-400 hover:bg-sky-900 text-sky-100 text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4 text-sky-300" />
                <span>Enter House (Sims Mode)</span>
              </button>
            )}

            {/* Selected Plot Inspector */}
            <div className="p-2.5 bg-[#121b28] border border-slate-700 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                  {selectedPlot ? `District #${selectedPlot.id + 1}` : 'No District Selected'}
                </span>
                {selectedPlot?.building && (
                  <span className="text-[10px] font-mono-num px-1.5 py-0.5 bg-slate-800 border border-slate-600 text-amber-200">
                    Tier {selectedPlot.level}/3
                  </span>
                )}
              </div>

              {selectedPlot ? (
                selectedSpec ? (
                  <div className="space-y-2">
                    <div className="text-sm font-bold text-slate-100">{selectedSpec.name}</div>
                    <div className="text-[11px] text-slate-400">{selectedSpec.summary}</div>

                    {selectedPlot.citizen && (
                      <div className="p-2 bg-[#0b131e] border border-sky-500/40 text-[11px] space-y-0.5">
                        <div className="font-semibold text-sky-200">
                          Resident: {selectedPlot.citizen.name} (Age {selectedPlot.citizen.age})
                        </div>
                        <div className="text-slate-400">
                          {selectedPlot.citizen.job} · {selectedPlot.citizen.trait}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5 pt-1">
                      {(selectedPlot.building === 'house' || selectedPlot.building === 'apartment') && (
                        <button
                          type="button"
                          data-testid="city-enter-sims-btn"
                          onClick={() => enterSimsForPlot(selectedPlot.id)}
                          className="w-full py-1.5 bg-emerald-950 border border-emerald-400 hover:bg-emerald-900 text-emerald-100 text-xs font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Home className="w-3.5 h-3.5" />
                          <span>Zoom Inside Home (Sims)</span>
                        </button>
                      )}
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={upgradeSelectedPlot}
                          disabled={selectedPlot.level >= 3}
                          className="py-1.5 px-2 bg-[#162233] border border-slate-600 hover:border-amber-400 disabled:opacity-45 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-amber-300" />
                          <span>Upgrade</span>
                        </button>
                        <button
                          type="button"
                          onClick={demolishSelectedPlot}
                          className="py-1.5 px-2 bg-rose-950/70 border border-rose-500/70 hover:bg-rose-900 text-[11px] font-semibold text-rose-200 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Demolish</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-[11px] text-slate-300">
                    <p>Empty zoned district. Pick any building on the left catalog to construct here immediately.</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => buildOnPlot(selectedPlot.id, 'house')}
                        className="py-1.5 px-2 bg-[#162233] border border-slate-600 hover:border-emerald-400 text-[11px] cursor-pointer"
                      >
                        + House ($40M)
                      </button>
                      <button
                        type="button"
                        onClick={() => buildOnPlot(selectedPlot.id, 'school')}
                        className="py-1.5 px-2 bg-[#162233] border border-slate-600 hover:border-amber-400 text-[11px] cursor-pointer"
                      >
                        + School ($95M)
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="text-[11px] text-slate-400">
                  Click any city block in the 3D view to inspect, build, or enter homes.
                </div>
              )}
            </div>

            {/* City Management & Budget Sliders */}
            <div className="p-2.5 bg-[#121b28] border border-slate-700 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-sky-300">
                  City Management
                </span>
                <span className="font-mono-num text-[11px] text-emerald-300">
                  {stats.dailyNetRevenue >= 0 ? `+$${stats.dailyNetRevenue}M/d` : `-$${Math.abs(stats.dailyNetRevenue)}M/d`}
                </span>
              </div>

              <label className="block text-[11px]">
                <div className="flex justify-between text-slate-300 mb-0.5">
                  <span>Municipal Tax Rate</span>
                  <span className="font-mono-num text-amber-300">{cityState.policies.taxRate}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={25}
                  value={cityState.policies.taxRate}
                  onChange={(e) => {
                    const taxRate = Number(e.target.value);
                    commitCityState({
                      ...cityState,
                      policies: { ...cityState.policies, taxRate },
                    });
                  }}
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px]">
                <div className="flex justify-between text-slate-300 mb-0.5">
                  <span>School &amp; Education Budget</span>
                  <span className="font-mono-num text-sky-300">{cityState.policies.educationBudget}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cityState.policies.educationBudget}
                  onChange={(e) => {
                    const educationBudget = Number(e.target.value);
                    commitCityState({
                      ...cityState,
                      policies: { ...cityState.policies, educationBudget },
                    });
                  }}
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block text-[11px]">
                <div className="flex justify-between text-slate-300 mb-0.5">
                  <span>Public Healthcare Budget</span>
                  <span className="font-mono-num text-emerald-300">{cityState.policies.healthcareBudget}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cityState.policies.healthcareBudget}
                  onChange={(e) => {
                    const healthcareBudget = Number(e.target.value);
                    commitCityState({
                      ...cityState,
                      policies: { ...cityState.policies, healthcareBudget },
                    });
                  }}
                  className="w-full accent-emerald-400"
                />
              </label>

              <div className="pt-1 border-t border-slate-700/80 space-y-1.5 text-[11px]">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  City Ordinances
                </div>
                {[
                  { key: 'freeSchoolLunches' as const, label: 'Free School Lunches (+Edu, +Mood)' },
                  { key: 'greenTransit' as const, label: 'Green Transit Subsidies (+Health, +Mood)' },
                  { key: 'techGrants' as const, label: 'Municipal Tech Grants (+15% Tax, +Edu)' },
                ].map((ord) => {
                  const active = cityState.policies.ordinances[ord.key];
                  return (
                    <label key={ord.key} className="flex items-center gap-2 cursor-pointer text-slate-200">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() =>
                          commitCityState({
                            ...cityState,
                            policies: {
                              ...cityState.policies,
                              ordinances: {
                                ...cityState.policies.ordinances,
                                [ord.key]: !active,
                              },
                            },
                          })
                        }
                        className="accent-amber-400"
                      />
                      <span>{ord.label}</span>
                    </label>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10.5px] font-mono-num text-slate-300">
                <div className="px-2 py-1 bg-[#0b131e] border border-slate-800 flex items-center gap-1">
                  <HeartPulse className="w-3 h-3 text-rose-400" />
                  <span>Health {stats.healthPct}%</span>
                </div>
                <div className="px-2 py-1 bg-[#0b131e] border border-slate-800 flex items-center gap-1">
                  <Shield className="w-3 h-3 text-blue-400" />
                  <span>Safety {stats.safetyPct}%</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* SIMS HOUSE MODE PANELS */}
      {viewMode === 'SIMS' && (
        <>
          {/* Left Panel: Citizen Profile & Needs Bars */}
          <div
            data-testid="sims-profile-panel"
            className="fixed left-2 top-24 z-20 w-64 bg-[#0c121b]/95 border border-[#3a4a5e] p-3 space-y-3"
          >
            <div className="flex items-start gap-2.5 pb-2 border-b border-slate-700">
              <div className="w-10 h-10 bg-[#162233] border border-sky-400 flex items-center justify-center shrink-0">
                <User className="w-5 h-5 text-sky-300" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-slate-100 truncate">{citizen.name}</div>
                <div className="text-[11px] font-mono-num text-amber-300">
                  Age {citizen.age} · ${citizen.cash}
                </div>
                <div className="text-[11px] text-slate-300 truncate">{citizen.job}</div>
                <div className="text-[10px] text-sky-300">Trait: {citizen.trait}</div>
              </div>
            </div>

            <div className="space-y-2 text-[11px]">
              {[
                { label: 'Hunger', value: needs.hunger },
                { label: 'Energy', value: needs.energy },
                { label: 'Hygiene', value: needs.hygiene },
                { label: 'Fun', value: needs.fun },
                { label: 'Social', value: needs.social },
              ].map((need) => {
                const barCls =
                  need.value >= 60 ? 'bg-emerald-400' : need.value >= 30 ? 'bg-amber-400' : 'bg-rose-500';
                return (
                  <div key={need.label}>
                    <div className="flex justify-between mb-0.5">
                      <span className="text-slate-300">{need.label}</span>
                      <span className="font-mono-num font-bold text-slate-100">{need.value}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-900 border border-slate-700 overflow-hidden">
                      <div className={`h-full transition-all ${barCls}`} style={{ width: `${need.value}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {hoveredStation && (
              <div className="px-2 py-1.5 bg-sky-950/80 border border-sky-400/60 text-[11px] text-sky-200">
                Heading to: {hoveredStation.label}
              </div>
            )}
          </div>

          {/* Right Panel: Interactive House Actions */}
          <div
            data-testid="sims-actions-panel"
            className="fixed right-2 top-24 z-20 w-64 bg-[#0c121b]/95 border border-[#3a4a5e] p-3 space-y-2"
          >
            <div className="font-display text-xs font-bold uppercase tracking-wider text-amber-300 pb-1 border-b border-slate-700 flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5" />
              <span>House Activities</span>
            </div>

            <button
              type="button"
              data-testid="sims-action-cook-eat"
              onClick={() => simsEngineRef.current?.walkToStation('cook_meal')}
              className="w-full py-2 px-2.5 bg-amber-950/90 border border-amber-500 hover:bg-amber-900 text-left flex items-center gap-2 cursor-pointer"
            >
              <ChefHat className="w-4 h-4 text-amber-300 shrink-0" />
              <div>
                <div className="text-xs font-bold text-amber-100">Cook &amp; Eat Meal (-$14)</div>
                <div className="text-[10px] text-amber-300">+48 Hunger · +8 Fun</div>
              </div>
            </button>

            <button
              type="button"
              data-testid="sims-action-snack"
              onClick={() => simsEngineRef.current?.walkToStation('snack')}
              className="w-full py-1.5 px-2.5 bg-[#121b28] border border-slate-600 hover:border-sky-400 text-left flex items-center gap-2 cursor-pointer"
            >
              <Utensils className="w-4 h-4 text-sky-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-100">Quick Fridge Snack (-$6)</div>
                <div className="text-[10px] text-slate-400">+24 Hunger</div>
              </div>
            </button>

            <button
              type="button"
              data-testid="sims-action-sleep"
              onClick={() => simsEngineRef.current?.walkToStation('sleep')}
              className="w-full py-1.5 px-2.5 bg-[#121b28] border border-slate-600 hover:border-sky-400 text-left flex items-center gap-2 cursor-pointer"
            >
              <BedDouble className="w-4 h-4 text-indigo-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-100">Sleep in Queen Bed</div>
                <div className="text-[10px] text-slate-400">+58 Energy</div>
              </div>
            </button>

            <button
              type="button"
              data-testid="sims-action-shower"
              onClick={() => simsEngineRef.current?.walkToStation('shower')}
              className="w-full py-1.5 px-2.5 bg-[#121b28] border border-slate-600 hover:border-sky-400 text-left flex items-center gap-2 cursor-pointer"
            >
              <ShowerHead className="w-4 h-4 text-cyan-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-100">Take Hot Shower</div>
                <div className="text-[10px] text-slate-400">+62 Hygiene</div>
              </div>
            </button>

            <button
              type="button"
              data-testid="sims-action-tv"
              onClick={() => simsEngineRef.current?.walkToStation('watch_tv')}
              className="w-full py-1.5 px-2.5 bg-[#121b28] border border-slate-600 hover:border-sky-400 text-left flex items-center gap-2 cursor-pointer"
            >
              <Tv className="w-4 h-4 text-sky-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-100">Watch TV on Sofa</div>
                <div className="text-[10px] text-slate-400">+38 Fun</div>
              </div>
            </button>

            <button
              type="button"
              data-testid="sims-action-work"
              onClick={() => simsEngineRef.current?.walkToStation('study_work')}
              className="w-full py-1.5 px-2.5 bg-emerald-950/70 border border-emerald-500/70 hover:bg-emerald-900 text-left flex items-center gap-2 cursor-pointer"
            >
              <Laptop className="w-4 h-4 text-emerald-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-emerald-100">Work / Study Shift (+$55)</div>
                <div className="text-[10px] text-emerald-300">Earn household cash</div>
              </div>
            </button>

            <button
              type="button"
              data-testid="sims-action-chat"
              onClick={() => simsEngineRef.current?.walkToStation('phone_chat')}
              className="w-full py-1.5 px-2.5 bg-[#121b28] border border-slate-600 hover:border-sky-400 text-left flex items-center gap-2 cursor-pointer"
            >
              <PhoneCall className="w-4 h-4 text-amber-300 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-100">Call Friends &amp; Neighbors</div>
                <div className="text-[10px] text-slate-400">+42 Social · +10 Fun</div>
              </div>
            </button>

            <div className="pt-1 text-[10px] text-slate-400 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Scroll wheel out anytime to zoom back into {city.name}.</span>
            </div>
          </div>

          {/* Android Touch D-Pad for Walking Inside Home */}
          {androidMode && (
            <div className="fixed bottom-4 left-4 z-20 grid grid-cols-3 gap-1 bg-[#0c121b]/95 border border-slate-600 p-1.5">
              <div />
              <button
                type="button"
                onPointerDown={() => triggerTouchMove(0, 1)}
                onPointerUp={() => triggerTouchMove(0, 0)}
                onPointerLeave={() => triggerTouchMove(0, 0)}
                className="w-10 h-10 bg-[#142030] border border-slate-600 text-xs font-bold"
              >
                W
              </button>
              <div />
              <button
                type="button"
                onPointerDown={() => triggerTouchMove(-1, 0)}
                onPointerUp={() => triggerTouchMove(0, 0)}
                onPointerLeave={() => triggerTouchMove(0, 0)}
                className="w-10 h-10 bg-[#142030] border border-slate-600 text-xs font-bold"
              >
                A
              </button>
              <button
                type="button"
                onPointerDown={() => triggerTouchMove(0, -1)}
                onPointerUp={() => triggerTouchMove(0, 0)}
                onPointerLeave={() => triggerTouchMove(0, 0)}
                className="w-10 h-10 bg-[#142030] border border-slate-600 text-xs font-bold"
              >
                S
              </button>
              <button
                type="button"
                onPointerDown={() => triggerTouchMove(1, 0)}
                onPointerUp={() => triggerTouchMove(0, 0)}
                onPointerLeave={() => triggerTouchMove(0, 0)}
                className="w-10 h-10 bg-[#142030] border border-slate-600 text-xs font-bold"
              >
                D
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
