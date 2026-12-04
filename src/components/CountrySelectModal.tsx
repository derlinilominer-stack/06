import React, { useEffect, useMemo, useState } from 'react';
import { Globe2, MapPin, Search, Shield, Swords } from 'lucide-react';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { FlagSvg } from './FlagSvg';
import { LeaderPortraitBadge } from './LeaderPortraitBadge';

interface CountrySelectModalProps {
  engine: GrandStrategyEngine;
  inspectedCountryId: number | null;
  onInspectCountry: (id: number) => void;
  onConfirmCountry: (id: number) => void;
  onEnterTerritoryDrop?: (countryId: number, customName: string, customColor: [number, number, number]) => void;
}

const TERRITORY_COLORS: Array<[number, number, number]> = [
  [52, 211, 153],
  [56, 189, 248],
  [244, 63, 94],
  [245, 158, 11],
  [168, 85, 247],
  [234, 179, 8],
];

export const CountrySelectModal: React.FC<CountrySelectModalProps> = ({
  engine,
  inspectedCountryId,
  onInspectCountry,
  onConfirmCountry,
  onEnterTerritoryDrop,
}) => {
  const [query, setQuery] = useState('');
  const [mobilePane, setMobilePane] = useState<'list' | 'dossier'>('list');
  const isBlankWorld = engine.grid.blankWorld;

  const allCountries = useMemo(
    () =>
      engine.grid
        .getAllCountries()
        .filter((c) => !c.isCivilWarFaction && (isBlankWorld || c.pixelCount > 0))
        .sort((a, b) => b.gdpBillions - a.gdpBillions),
    [engine, isBlankWorld]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allCountries;
    return allCountries.filter((c) => c.name.toLowerCase().includes(q));
  }, [allCountries, query]);

  const isLeonida = engine.grid.mapPreset === 'leonida';
  const activeId = inspectedCountryId ?? (isLeonida ? 0 : 77);
  const activeCountry = engine.grid.getCountry(activeId) ?? allCountries[0];
  const [customName, setCustomName] = useState(activeCountry?.name ?? 'Free Commonwealth');
  const [customColor, setCustomColor] = useState<[number, number, number]>(
    activeCountry?.colorRgb ?? [52, 211, 153]
  );

  useEffect(() => {
    if (activeCountry && isBlankWorld) {
      setCustomName(activeCountry.name);
      setCustomColor(activeCountry.colorRgb);
    }
  }, [activeCountry?.id, isBlankWorld]);

  const profile = activeCountry ? engine.profiles.get(activeCountry.id) : undefined;
  const alliance = activeCountry ? engine.alliances.getAllianceOf(activeCountry.id) : null;
  const startDivs = isBlankWorld
    ? 3
    : profile
      ? profile.startInfantryDivisions +
        profile.startTankDivisions +
        profile.startHeliDivisions +
        profile.startArtilleryDivisions +
        profile.startMotorizedDivisions
      : 0;

  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col sm:flex-row items-stretch sm:items-center justify-end sm:justify-between gap-2 p-2 sm:p-4">
      {/* Mobile-only compact Pane Switcher (< sm) */}
      <div className="pointer-events-auto sm:hidden grid grid-cols-2 gap-1 hoi-panel-brass p-1 shrink-0">
        <button
          type="button"
          onClick={() => setMobilePane('list')}
          className={`py-1.5 font-display text-xs font-bold uppercase tracking-wider cursor-pointer ${
            mobilePane === 'list' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          Nations ({allCountries.length})
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('dossier')}
          className={`py-1.5 font-display text-xs font-bold uppercase tracking-wider truncate px-1 cursor-pointer ${
            mobilePane === 'dossier' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          Dossier: {activeCountry?.name ?? 'Select'}
        </button>
      </div>

      {/* Left Nation Directory */}
      <div
        className={`pointer-events-auto w-full sm:w-[46vw] md:w-[356px] 2xl:w-[410px] max-h-[68dvh] sm:max-h-[88dvh] hoi-panel-brass rounded-none flex-col overflow-hidden ${
          mobilePane === 'list' ? 'flex' : 'hidden sm:flex'
        }`}
      >
        <div className="px-3 sm:px-4 py-2 sm:py-3 hoi-header flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Globe2 className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wider uppercase text-slate-100 leading-tight truncate">
                {isBlankWorld ? 'Choose Starting Identity' : 'Select Sovereign Nation'}
              </h2>
              <div className="font-mono-num text-[10px] text-amber-300 truncate">
                {isBlankWorld ? 'BLANK WORLD (TERRITORY.IO) · START FROM SCRATCH' : `${engine.scenario.year} · ${engine.scenario.title}`}
              </div>
            </div>
          </div>
          <span className="font-mono-num text-xs text-slate-400 shrink-0">{allCountries.length}</span>
        </div>

        {/* Quick Major Powers */}
        <div className="p-2 sm:p-2.5 border-b border-slate-800 bg-[#0d1521] shrink-0">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            {isBlankWorld
              ? 'Quick Banners'
              : isLeonida
                ? 'Leonida Factions (2026)'
                : `Great Powers (${engine.scenario.year})`}
          </div>
          <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
            {engine.scenario.featuredCountryIds.map((fid) => {
              const c = engine.grid.getCountry(fid);
              if (!c || (!isBlankWorld && c.pixelCount <= 0)) return null;
              const isSel = c.id === activeCountry?.id;
              return (
                <button
                  key={fid}
                  type="button"
                  onClick={() => onInspectCountry(fid)}
                  className={`flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-sm border text-left text-[11px] sm:text-xs transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-sky-500/20 border-sky-400 text-slate-100'
                      : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <FlagSvg country={c} className="w-4 h-3 sm:w-5 sm:h-3.5 shrink-0" />
                  <span className="truncate font-medium">{c.name === 'United States' ? 'USA' : c.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search */}
        <div className="p-2 border-b border-slate-800 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isBlankWorld ? 'Search banner or customize right...' : 'Search any country or tap map...'}
              className="w-full pl-8 pr-3 py-1 bg-slate-950 border border-slate-700 rounded-sm text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        {/* Full List */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-800/70">
          {filtered.map((c) => {
            const isSel = c.id === activeCountry?.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onInspectCountry(c.id);
                  setMobilePane('dossier');
                }}
                className={`w-full px-3 py-1.5 sm:py-2 flex items-center justify-between text-left transition-colors cursor-pointer ${
                  isSel ? 'bg-sky-500/20 text-white' : 'hover:bg-slate-800/60 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FlagSvg country={c} className="w-5 h-3.5 sm:w-6 sm:h-4 shrink-0" />
                  <span className="text-xs font-medium truncate">{c.name}</span>
                </div>
                <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                  {isBlankWorld
                    ? '0 px'
                    : `$${c.gdpBillions >= 1000 ? `${(c.gdpBillions / 1000).toFixed(1)}T` : `${c.gdpBillions}B`}`}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quick Play bar inside mobile list view */}
        {activeCountry && !isBlankWorld && (
          <div className="sm:hidden p-2 bg-[#070b12] border-t border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => onConfirmCountry(activeCountry.id)}
              className="w-full py-2 hoi-btn-brass font-display text-sm font-bold tracking-wider uppercase cursor-pointer"
            >
              Play as {activeCountry.name}
            </button>
          </div>
        )}
      </div>

      {/* Right Country Dossier & Launch CTA */}
      {activeCountry && (
        <div
          className={`pointer-events-auto w-full sm:w-[46vw] md:w-84 2xl:w-96 max-h-[68dvh] sm:max-h-[88dvh] hoi-panel-brass rounded-none flex-col overflow-hidden ${
            mobilePane === 'dossier' ? 'flex' : 'hidden sm:flex'
          }`}
        >
          <div className="px-3 sm:px-4 py-2 sm:py-3 hoi-header flex items-center gap-2.5 sm:gap-3 shrink-0">
            <FlagSvg country={activeCountry} className="w-9 h-6 sm:w-11 sm:h-7 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-2xl font-bold uppercase tracking-wide text-slate-100 truncate">
                {isBlankWorld ? customName || activeCountry.name : activeCountry.name}
              </h3>
              <div className="text-[11px] sm:text-xs text-slate-400 truncate">
                {isBlankWorld
                  ? 'Frontier Settler State'
                  : alliance
                    ? `${alliance.name} Member`
                    : 'Non-Aligned Sovereign'}
                {!isBlankWorld && engine.scenario.nuclearEnabledAtStart && engine.nuclear.isNuclearPower(activeCountry.id)
                  ? ' · Nuclear Power'
                  : ''}
              </div>
            </div>
          </div>

          <div className="p-3 sm:p-4 space-y-2.5 sm:space-y-3 text-xs overflow-y-auto flex-1 min-h-0">
            <div className="p-2 bg-[#0e1624] border border-slate-800 rounded-sm">
              <LeaderPortraitBadge
                countryId={activeCountry.id}
                countryName={isBlankWorld ? customName || activeCountry.name : activeCountry.name}
                year={engine.customYearOverride ?? engine.scenario.year}
                storyTheme={engine.customModConfig?.storyTheme}
                accentRgb={isBlankWorld ? customColor : activeCountry.colorRgb}
                size="sm"
                showExtract
              />
            </div>

            {isBlankWorld ? (
              <div className="space-y-2.5 hoi-well p-2.5">
                <label className="block">
                  <span className="text-[10px] uppercase text-slate-400">Custom Nation Name</span>
                  <input
                    type="text"
                    maxLength={32}
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="mt-1 w-full bg-slate-950 border border-slate-700 rounded-sm px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                  />
                </label>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block mb-1">Territory Color</span>
                  <div className="flex items-center gap-2">
                    {TERRITORY_COLORS.map((rgb, idx) => {
                      const activeCol =
                        rgb[0] === customColor[0] && rgb[1] === customColor[1] && rgb[2] === customColor[2];
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setCustomColor(rgb)}
                          className={`w-6 h-6 border cursor-pointer ${
                            activeCol ? 'border-white ring-1 ring-amber-400' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-slate-900/90 border border-slate-800 p-2.5 rounded-sm">
                  <div className="text-slate-400 uppercase text-[10px]">GDP Output</div>
                  <div className="font-mono-num text-sm font-semibold text-emerald-400 mt-0.5">
                    ${activeCountry.gdpBillions.toLocaleString()}B
                  </div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 p-2.5 rounded-sm">
                  <div className="text-slate-400 uppercase text-[10px]">Population</div>
                  <div className="font-mono-num text-sm font-semibold text-slate-100 mt-0.5">
                    {(activeCountry.population / 1_000_000).toFixed(1)}M
                  </div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 p-2.5 rounded-sm">
                  <div className="text-slate-400 uppercase text-[10px] flex items-center gap-1">
                    <Swords className="w-3 h-3 text-amber-400" /> Divisions
                  </div>
                  <div className="font-mono-num text-sm font-semibold text-amber-300 mt-0.5">
                    {startDivs} Active
                  </div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 p-2.5 rounded-sm">
                  <div className="text-slate-400 uppercase text-[10px] flex items-center gap-1">
                    <Shield className="w-3 h-3 text-sky-400" /> Factories
                  </div>
                  <div className="font-mono-num text-sm font-semibold text-sky-300 mt-0.5">
                    {profile?.militaryFactories ?? 4} Mil / {activeCountry.civilianFactories} Civ
                  </div>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-400">
              {isBlankWorld
                ? 'Choose any unclaimed continent spot on the blank globe to drop your founding capital, or quick-drop right away.'
                : 'Click any nation directly on the 3D map to inspect its strategic profile before assuming command.'}
            </p>

            {isBlankWorld && onEnterTerritoryDrop ? (
              <div className="space-y-2">
                <button
                  type="button"
                  data-testid="territory-drop-map-btn"
                  onClick={() => onEnterTerritoryDrop(activeCountry.id, customName, customColor)}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 border border-emerald-300 text-white font-display text-base font-bold tracking-wider uppercase rounded-none flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <MapPin className="w-4 h-4" /> Click Map to Drop Capital
                </button>
                <button
                  type="button"
                  data-testid="confirm-play-country"
                  onClick={() => {
                    activeCountry.name = customName.trim() || activeCountry.name;
                    activeCountry.colorRgb = customColor;
                    onConfirmCountry(activeCountry.id);
                  }}
                  className="w-full py-2 hoi-btn font-display text-xs font-bold tracking-wider uppercase rounded-none cursor-pointer"
                >
                  Quick Start at Default Coordinates
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="confirm-play-country"
                onClick={() => onConfirmCountry(activeCountry.id)}
                className="w-full py-3 hoi-btn-brass font-display text-lg font-bold tracking-wider uppercase rounded-none cursor-pointer transition-colors"
              >
                Play as {activeCountry.name}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
