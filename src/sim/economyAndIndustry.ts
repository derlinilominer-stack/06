// ============================================================================
// economyAndIndustry.ts — 1:1 Mirror of HOI4ProductionManager.cs,
// BuildPlacementManager.cs, ResearchManager.cs, and PersonnelRosterManager.cs
// ============================================================================

import {
  BuildKind,
  BuildingEntity,
  ConscriptionLawId,
  ConstructionQueueItem,
  CountryRecord,
  DivisionType,
  EconomyLawId,
  GeneralProfile,
  NationalLawsState,
  ResourceBundle,
  ResourceType,
  ScientistProfile,
  TechBranch,
  TradeDeal,
  TradeLawId,
  Vec3,
} from './types';
import { getTemplateEquipmentCost, HOI4TemplateManager } from './militaryBalance';
import { WorldMapGrid } from './worldMapGrid';

// ============================================================================
// Building Costs & Placement Rules (BuildPlacementManager.cs)
// ============================================================================
export interface BuildSpec {
  cost: number; // Initial treasury mobilization cost
  civCost: number; // Civilian factory-days required in queue
  label: string;
  desc: string;
  category: 'industry' | 'logistics' | 'defense' | 'strategic';
  coastalOnly?: boolean;
}

export const BUILD_COSTS: Record<Exclude<BuildKind, BuildKind.None>, BuildSpec> = {
  [BuildKind.CivFactory]: {
    cost: 160_000_000,
    civCost: 48,
    label: 'Civilian Factory',
    desc: '+1 Civilian Factory for construction queue, trade imports, and tax revenue.',
    category: 'industry',
  },
  [BuildKind.MilFactory]: {
    cost: 150_000_000,
    civCost: 40,
    label: 'Military Factory',
    desc: '+1 Military Factory to assign to tanks, rifles, artillery, and aircraft lines.',
    category: 'industry',
  },
  [BuildKind.Dockyard]: {
    cost: 180_000_000,
    civCost: 44,
    label: 'Naval Dockyard',
    desc: '+15% fleet & convoy production and coastal amphibious supply projection.',
    category: 'industry',
    coastalOnly: true,
  },
  [BuildKind.SyntheticRefinery]: {
    cost: 190_000_000,
    civCost: 46,
    label: 'Synthetic Refinery',
    desc: 'Produces +8 Oil/Fuel and +6 Rubber domestically without foreign trade.',
    category: 'industry',
  },
  [BuildKind.Infrastructure]: {
    cost: 90_000_000,
    civCost: 24,
    label: 'Infrastructure & Rail',
    desc: '+20% local supply, +15% troop speed, +15% resource yield in state.',
    category: 'logistics',
  },
  [BuildKind.Bunker]: {
    cost: 110_000_000,
    civCost: 26,
    label: 'Land Fortification',
    desc: '+28% defensive mitigation and +22% entrenchment cap for nearby divisions.',
    category: 'defense',
  },
  [BuildKind.Bank]: {
    cost: 220_000_000,
    civCost: 34,
    label: 'Central Bank',
    desc: 'Generates +$42M daily treasury revenue per bank.',
    category: 'industry',
  },
  [BuildKind.ADF]: {
    cost: 280_000_000,
    civCost: 38,
    label: 'Air Defense (ADF)',
    desc: 'Intercepts incoming enemy ICBMs and tactical airstrikes within radius.',
    category: 'defense',
  },
  [BuildKind.Airbase]: {
    cost: 300_000_000,
    civCost: 40,
    label: 'Strategic Airbase',
    desc: 'Houses strike squadrons (up to 6 aircraft) for tactical bombing runs.',
    category: 'strategic',
  },
  [BuildKind.Silo]: {
    cost: 420_000_000,
    civCost: 54,
    label: 'Missile Silo',
    desc: 'Stores up to 8 nuclear warheads and launches precision ICBM strikes.',
    category: 'strategic',
  },
  [BuildKind.ResearchLab]: {
    cost: 340_000_000,
    civCost: 48,
    label: 'Research Lab',
    desc: 'Unlocks +1 simultaneous research slot across technology branches.',
    category: 'strategic',
  },
  [BuildKind.ResearchFacility]: {
    cost: 290_000_000,
    civCost: 40,
    label: 'Research Facility',
    desc: 'Accelerates all active research progress by +12% per facility.',
    category: 'strategic',
  },
  [BuildKind.Railway]: {
    cost: 85_000_000,
    civCost: 22,
    label: 'Strategic Rail Hub',
    desc: 'Links nearby cities into the rail network (+35% supply & +50% redeployment speed).',
    category: 'logistics',
  },
  [BuildKind.Spaceport]: {
    cost: 520_000_000,
    civCost: 62,
    label: 'Space Launch Complex',
    desc: 'Unlocks reconnaissance satellites, GPS networks, ASAT interceptors, and orbital stations.',
    category: 'strategic',
  },
  [BuildKind.Turret]: {
    cost: 140_000_000,
    civCost: 24,
    label: 'Automated Defense Turret',
    desc: 'Auto-fires on hostile divisions within 4.2u and slows enemy border occupation.',
    category: 'defense',
  },
  [BuildKind.Radar]: {
    cost: 240_000_000,
    civCost: 34,
    label: 'Long-Range Radar Array',
    desc: 'Clears Fog of War and reveals exact enemy division counts ("?" -> numbers) within 16u.',
    category: 'defense',
  },
};

export function validateBuildingPlacement(
  grid: WorldMapGrid,
  buildings: BuildingEntity[],
  countryId: number,
  kind: Exclude<BuildKind, BuildKind.None>,
  pos: Vec3,
  treasury: number,
  queuedItems: ConstructionQueueItem[] = []
): { ok: boolean; reason?: string } {
  const cfg = BUILD_COSTS[kind];
  if (treasury < cfg.cost) {
    return { ok: false, reason: `Insufficient funds ($${Math.round(cfg.cost / 1e6)}M required).` };
  }
  const owner = grid.getCountryIdAtWorldPoint(pos);
  if (owner !== countryId) {
    return { ok: false, reason: 'Must place inside your own sovereign territory.' };
  }
  const minDist = kind === BuildKind.Turret || kind === BuildKind.Radar ? 1.35 : 1.8;
  for (const b of buildings) {
    const d = Math.hypot(b.position.x - pos.x, b.position.z - pos.z);
    if (d < minDist) {
      return { ok: false, reason: 'Too close to an existing installation.' };
    }
  }
  for (const q of queuedItems) {
    const d = Math.hypot(q.position.x - pos.x, q.position.z - pos.z);
    if (d < minDist) {
      return { ok: false, reason: 'Too close to a queued construction site.' };
    }
  }
  return { ok: true };
}

// ============================================================================
// National Laws Manager (HOI4 Conscription, Economy, Trade Laws)
// ============================================================================
export interface ConscriptionLawSpec {
  id: ConscriptionLawId;
  label: string;
  ppCost: number;
  recruitablePopPct: number; // 1.5 .. 20
  factoryOutputMult: number;
  trainingSpeedMult: number;
  stabilityDelta: number;
  requiresWarSupport?: number;
  requiresAtWar?: boolean;
}

export interface EconomyLawSpec {
  id: EconomyLawId;
  label: string;
  ppCost: number;
  consumerGoodsRatio: number; // 0.10 .. 0.35
  milOutputMult: number;
  civConstructionMult: number;
  maxEfficiencyCap: number;
  requiresWarSupport?: number;
  requiresAtWar?: boolean;
}

export interface TradeLawSpec {
  id: TradeLawId;
  label: string;
  ppCost: number;
  exportRatio: number; // 0 .. 0.50
  factoryOutputBonus: number;
  constructionBonus: number;
  researchBonus: number;
}

export const CONSCRIPTION_LAWS: ConscriptionLawSpec[] = [
  { id: 'volunteer_only', label: 'Volunteer Only', ppCost: 0, recruitablePopPct: 1.5, factoryOutputMult: 1.04, trainingSpeedMult: 1.0, stabilityDelta: 0 },
  { id: 'limited_conscription', label: 'Limited Conscription', ppCost: 100, recruitablePopPct: 2.5, factoryOutputMult: 1.0, trainingSpeedMult: 1.0, stabilityDelta: 0 },
  { id: 'extensive_conscription', label: 'Extensive Conscription', ppCost: 125, recruitablePopPct: 5.0, factoryOutputMult: 0.96, trainingSpeedMult: 0.95, stabilityDelta: -2, requiresWarSupport: 20 },
  { id: 'service_by_requirement', label: 'Service by Requirement', ppCost: 150, recruitablePopPct: 10.0, factoryOutputMult: 0.90, trainingSpeedMult: 0.88, stabilityDelta: -5, requiresWarSupport: 35 },
  { id: 'scraping_the_barrel', label: 'Scraping the Barrel', ppCost: 175, recruitablePopPct: 20.0, factoryOutputMult: 0.78, trainingSpeedMult: 0.78, stabilityDelta: -10, requiresAtWar: true },
];

export const ECONOMY_LAWS: EconomyLawSpec[] = [
  { id: 'civilian_economy', label: 'Civilian Economy', ppCost: 0, consumerGoodsRatio: 0.35, milOutputMult: 0.85, civConstructionMult: 0.90, maxEfficiencyCap: 0.80 },
  { id: 'early_mobilization', label: 'Early Mobilization', ppCost: 100, consumerGoodsRatio: 0.28, milOutputMult: 0.95, civConstructionMult: 1.00, maxEfficiencyCap: 0.85 },
  { id: 'partial_mobilization', label: 'Partial Mobilization', ppCost: 125, consumerGoodsRatio: 0.22, milOutputMult: 1.08, civConstructionMult: 1.10, maxEfficiencyCap: 0.92, requiresWarSupport: 25 },
  { id: 'war_economy', label: 'War Economy', ppCost: 150, consumerGoodsRatio: 0.15, milOutputMult: 1.22, civConstructionMult: 1.18, maxEfficiencyCap: 0.98, requiresWarSupport: 45 },
  { id: 'total_mobilization', label: 'Total Mobilization', ppCost: 175, consumerGoodsRatio: 0.10, milOutputMult: 1.35, civConstructionMult: 1.25, maxEfficiencyCap: 1.00, requiresAtWar: true },
];

export const TRADE_LAWS: TradeLawSpec[] = [
  { id: 'free_trade', label: 'Free Trade', ppCost: 100, exportRatio: 0.50, factoryOutputBonus: 0.15, constructionBonus: 0.15, researchBonus: 0.10 },
  { id: 'export_focus', label: 'Export Focus', ppCost: 100, exportRatio: 0.30, factoryOutputBonus: 0.10, constructionBonus: 0.08, researchBonus: 0.05 },
  { id: 'limited_exports', label: 'Limited Exports', ppCost: 100, exportRatio: 0.15, factoryOutputBonus: 0.05, constructionBonus: 0.03, researchBonus: 0.02 },
  { id: 'closed_economy', label: 'Closed Economy', ppCost: 125, exportRatio: 0.00, factoryOutputBonus: 0.00, constructionBonus: 0.00, researchBonus: 0.00 },
];

export class LawsManager {
  public readonly lawsByCountry = new Map<number, NationalLawsState>();

  public initCountry(countryId: number, isWarState = false): void {
    if (!this.lawsByCountry.has(countryId)) {
      this.lawsByCountry.set(countryId, {
        conscription: isWarState ? 'extensive_conscription' : 'limited_conscription',
        economy: isWarState ? 'war_economy' : 'early_mobilization',
        trade: 'export_focus',
      });
    }
  }

  public getLaws(countryId: number): NationalLawsState {
    let st = this.lawsByCountry.get(countryId);
    if (!st) {
      st = { conscription: 'limited_conscription', economy: 'early_mobilization', trade: 'export_focus' };
      this.lawsByCountry.set(countryId, st);
    }
    return st;
  }

  public getConscriptionSpec(countryId: number): ConscriptionLawSpec {
    const id = this.getLaws(countryId).conscription;
    return CONSCRIPTION_LAWS.find((l) => l.id === id) ?? CONSCRIPTION_LAWS[1];
  }

  public getEconomySpec(countryId: number): EconomyLawSpec {
    const id = this.getLaws(countryId).economy;
    return ECONOMY_LAWS.find((l) => l.id === id) ?? ECONOMY_LAWS[1];
  }

  public getTradeSpec(countryId: number): TradeLawSpec {
    const id = this.getLaws(countryId).trade;
    return TRADE_LAWS.find((l) => l.id === id) ?? TRADE_LAWS[1];
  }
}

// ============================================================================
// ResourceAndTradeManager (Steel, Oil, Tungsten, Aluminum, Rubber + Fuel)
// ============================================================================
export const RESOURCE_TYPES: ResourceType[] = ['steel', 'oil', 'tungsten', 'aluminum', 'rubber'];

export const RESOURCE_LABELS: Record<ResourceType, string> = {
  steel: 'Steel',
  oil: 'Oil / Fuel',
  tungsten: 'Tungsten',
  aluminum: 'Aluminum',
  rubber: 'Rubber',
};

export interface CountryResourceSnapshot {
  extracted: ResourceBundle;
  exportedToMarket: ResourceBundle;
  imported: ResourceBundle;
  available: ResourceBundle;
  demand: ResourceBundle;
  balance: ResourceBundle;
  civsSpentOnImports: number;
  civsEarnedFromExports: number;
  fuelLevel: number; // 0..100
  dailyFuelNet: number;
}

export class ResourceAndTradeManager {
  public readonly baseResourcesByCountry = new Map<number, ResourceBundle>();
  public readonly tradeDeals: TradeDeal[] = [];
  public readonly fuelByCountry = new Map<number, number>();
  public readonly lastFuelNetByCountry = new Map<number, number>();
  private nextDealId = 1;

  public initCountry(country: CountryRecord): void {
    const gdpScale = Math.max(0.25, Math.sqrt(Math.max(10, country.gdpBillions) / 140));
    const pxScale = Math.max(0.5, Math.min(3.5, country.pixelCount / 180));
    const cx = country.capitalWorld.x;
    const cz = country.capitalWorld.z;
    // Geographic resource specialization by world theater
    const isMiddleEast = cx > 18 && cx < 46 && cz > -24 && cz < -4;
    const isAmericas = cx < -30;
    const isSeAsia = cx > 55 && cz > -14;
    const isAfrica = cx > -16 && cx < 34 && cz > -14 && cz < 24;
    const isEastAsia = cx > 55 && cz <= -14;

    const steel = Math.round(Math.max(6, 10 * gdpScale + pxScale * 5));
    const oil = Math.round(
      Math.max(3, 4 * gdpScale + (isMiddleEast ? 34 : isAmericas ? 18 : isAfrica ? 10 : pxScale * 4))
    );
    const tungsten = Math.round(
      Math.max(2, 3 * gdpScale + (isEastAsia ? 18 : isAmericas ? 8 : pxScale * 2))
    );
    const aluminum = Math.round(
      Math.max(3, 5 * gdpScale + (isAmericas || isEastAsia ? 10 : pxScale * 3))
    );
    const rubber = Math.round(
      Math.max(2, 2 * gdpScale + (isSeAsia ? 26 : isAfrica || isAmericas ? 10 : 1))
    );

    this.baseResourcesByCountry.set(country.id, { steel, oil, tungsten, aluminum, rubber });
    this.fuelByCountry.set(country.id, 88);
    this.lastFuelNetByCountry.set(country.id, 0);
  }

  public setTradeDeal(
    importerId: number,
    exporterId: number,
    resource: ResourceType,
    civFactories: number
  ): TradeDeal | null {
    const existingIdx = this.tradeDeals.findIndex(
      (d) => d.importerId === importerId && d.exporterId === exporterId && d.resource === resource
    );
    const clampedCivs = Math.max(0, Math.min(8, Math.round(civFactories)));
    if (clampedCivs === 0 || importerId === exporterId) {
      if (existingIdx >= 0) this.tradeDeals.splice(existingIdx, 1);
      return null;
    }
    const amount = clampedCivs * 8;
    if (existingIdx >= 0) {
      this.tradeDeals[existingIdx].civFactories = clampedCivs;
      this.tradeDeals[existingIdx].amount = amount;
      return this.tradeDeals[existingIdx];
    }
    const deal: TradeDeal = {
      id: `trd_${this.nextDealId++}`,
      importerId,
      exporterId,
      resource,
      civFactories: clampedCivs,
      amount,
    };
    this.tradeDeals.push(deal);
    return deal;
  }

  public clearHostileDeals(a: number, b: number): void {
    for (let i = this.tradeDeals.length - 1; i >= 0; i--) {
      const d = this.tradeDeals[i];
      if ((d.importerId === a && d.exporterId === b) || (d.importerId === b && d.exporterId === a)) {
        this.tradeDeals.splice(i, 1);
      }
    }
  }

  public getExtracted(
    countryId: number,
    buildings: BuildingEntity[],
    precomputed?: { infra: number; refineries: number }
  ): ResourceBundle {
    const base = this.baseResourcesByCountry.get(countryId) ?? { steel: 6, oil: 4, tungsten: 3, aluminum: 4, rubber: 2 };
    let infra = precomputed?.infra ?? 0;
    let refineries = precomputed?.refineries ?? 0;
    if (!precomputed) {
      for (const b of buildings) {
        if (b.ownerCountryId !== countryId) continue;
        if (b.kind === BuildKind.Infrastructure) infra++;
        else if (b.kind === BuildKind.SyntheticRefinery) refineries++;
      }
    }
    const mult = 1 + Math.min(1.5, infra * 0.15);
    return {
      steel: Math.round(base.steel * mult),
      oil: Math.round(base.oil * mult + refineries * 8),
      tungsten: Math.round(base.tungsten * mult),
      aluminum: Math.round(base.aluminum * mult),
      rubber: Math.round(base.rubber * mult + refineries * 6),
    };
  }

  public getSnapshot(
    countryId: number,
    buildings: BuildingEntity[],
    lines: ProductionLine[],
    exportRatio: number,
    precomputed?: { infra: number; refineries: number }
  ): CountryResourceSnapshot {
    const extracted = this.getExtracted(countryId, buildings, precomputed);
    const exportedToMarket: ResourceBundle = {
      steel: Math.floor(extracted.steel * exportRatio),
      oil: Math.floor(extracted.oil * exportRatio),
      tungsten: Math.floor(extracted.tungsten * exportRatio),
      aluminum: Math.floor(extracted.aluminum * exportRatio),
      rubber: Math.floor(extracted.rubber * exportRatio),
    };
    const imported: ResourceBundle = { steel: 0, oil: 0, tungsten: 0, aluminum: 0, rubber: 0 };
    let civsSpentOnImports = 0;
    let civsEarnedFromExports = 0;
    for (const d of this.tradeDeals) {
      if (d.importerId === countryId) {
        imported[d.resource] += d.amount;
        civsSpentOnImports += d.civFactories;
      } else if (d.exporterId === countryId) {
        civsEarnedFromExports += d.civFactories;
      }
    }
    const demand: ResourceBundle = { steel: 0, oil: 0, tungsten: 0, aluminum: 0, rubber: 0 };
    for (const l of lines) {
      if (l.assignedFactories <= 0) continue;
      const req = getLineResourceCostPerFactory(l.equipmentType);
      for (const r of RESOURCE_TYPES) {
        demand[r] += req[r] * l.assignedFactories;
      }
    }
    const available: ResourceBundle = {
      steel: extracted.steel - exportedToMarket.steel + imported.steel,
      oil: extracted.oil - exportedToMarket.oil + imported.oil,
      tungsten: extracted.tungsten - exportedToMarket.tungsten + imported.tungsten,
      aluminum: extracted.aluminum - exportedToMarket.aluminum + imported.aluminum,
      rubber: extracted.rubber - exportedToMarket.rubber + imported.rubber,
    };
    const balance: ResourceBundle = {
      steel: available.steel - demand.steel,
      oil: available.oil - demand.oil,
      tungsten: available.tungsten - demand.tungsten,
      aluminum: available.aluminum - demand.aluminum,
      rubber: available.rubber - demand.rubber,
    };
    return {
      extracted,
      exportedToMarket,
      imported,
      available,
      demand,
      balance,
      civsSpentOnImports,
      civsEarnedFromExports,
      fuelLevel: this.fuelByCountry.get(countryId) ?? 85,
      dailyFuelNet: this.lastFuelNetByCountry.get(countryId) ?? 0,
    };
  }

  public getLineResourceEfficiency(line: ProductionLine, snap: CountryResourceSnapshot): number {
    if (line.assignedFactories <= 0) return 1;
    const req = getLineResourceCostPerFactory(line.equipmentType);
    let minRatio = 1.0;
    for (const r of RESOURCE_TYPES) {
      if (req[r] <= 0 || snap.demand[r] <= 0) continue;
      const ratio = Math.max(0, Math.min(1, snap.available[r] / snap.demand[r]));
      if (ratio < minRatio) minRatio = ratio;
    }
    return 0.35 + 0.65 * minRatio;
  }

  public tickFuelDay(countryId: number, oilNet: number, armoredCount: number, fleetCount: number, days: number): void {
    const inflow = Math.max(0.4, oilNet * 0.38);
    const burn = armoredCount * 0.22 + fleetCount * 0.45;
    const net = inflow - burn;
    this.lastFuelNetByCountry.set(countryId, Number(net.toFixed(1)));
    const cur = this.fuelByCountry.get(countryId) ?? 85;
    this.fuelByCountry.set(countryId, Math.max(0, Math.min(100, cur + net * days)));
  }

  public getFuelCombatMult(countryId: number): number {
    const f = this.fuelByCountry.get(countryId) ?? 85;
    if (f <= 3) return 0.65;
    if (f <= 15) return 0.84;
    return 1.0;
  }
}

export function getLineResourceCostPerFactory(
  type: ProductionLine['equipmentType']
): ResourceBundle {
  switch (type) {
    case 'InfantryKit':
      return { steel: 1, oil: 0, tungsten: 0, aluminum: 0, rubber: 0 };
    case 'TankChassis':
      return { steel: 2, oil: 1, tungsten: 1, aluminum: 0, rubber: 0 };
    case 'ArtilleryTube':
      return { steel: 2, oil: 0, tungsten: 1, aluminum: 0, rubber: 0 };
    case 'MotorizedTruck':
      return { steel: 1, oil: 1, tungsten: 0, aluminum: 0, rubber: 1 };
    case 'Helicopter':
      return { steel: 1, oil: 1, tungsten: 0, aluminum: 2, rubber: 1 };
    case 'StrikeAircraft':
      return { steel: 1, oil: 1, tungsten: 0, aluminum: 2, rubber: 1 };
    case 'NavalConvoy':
      return { steel: 2, oil: 1, tungsten: 0, aluminum: 0, rubber: 0 };
  }
}

// ============================================================================
// ConstructionQueueManager (HOI4 Civilian Factory Construction Queue)
// ============================================================================
export class ConstructionQueueManager {
  public readonly queueByCountry = new Map<number, ConstructionQueueItem[]>();
  private nextItemId = 1;

  public getQueue(countryId: number): ConstructionQueueItem[] {
    let q = this.queueByCountry.get(countryId);
    if (!q) {
      q = [];
      this.queueByCountry.set(countryId, q);
    }
    return q;
  }

  public enqueue(
    countryId: number,
    kind: Exclude<BuildKind, BuildKind.None>,
    pos: Vec3
  ): ConstructionQueueItem {
    const spec = BUILD_COSTS[kind];
    const item: ConstructionQueueItem = {
      id: `cst_${this.nextItemId++}`,
      countryId,
      kind,
      label: spec.label,
      position: { x: pos.x, y: 0, z: pos.z },
      progress: 0,
      totalCost: spec.civCost,
      treasuryCost: spec.cost,
    };
    const q = this.getQueue(countryId);
    q.push(item);
    return item;
  }

  public cancel(countryId: number, itemId: string): ConstructionQueueItem | null {
    const q = this.getQueue(countryId);
    const idx = q.findIndex((i) => i.id === itemId);
    if (idx < 0) return null;
    const [removed] = q.splice(idx, 1);
    return removed;
  }

  public prioritize(countryId: number, itemId: string): boolean {
    const q = this.getQueue(countryId);
    const idx = q.findIndex((i) => i.id === itemId);
    if (idx <= 0) return false;
    const [item] = q.splice(idx, 1);
    q.unshift(item);
    return true;
  }

  public getAvailableCivs(
    totalCivs: number,
    consumerGoodsRatio: number,
    tradeImportCivs: number,
    tradeExportBonusCivs: number
  ): { consumerCivs: number; freeCivs: number; effectiveTotal: number } {
    const effectiveTotal = Math.max(2, totalCivs + tradeExportBonusCivs);
    const consumerCivs = Math.max(1, Math.floor(effectiveTotal * consumerGoodsRatio));
    const freeCivs = Math.max(1, effectiveTotal - consumerCivs - tradeImportCivs);
    return { consumerCivs, freeCivs, effectiveTotal };
  }

  public tickDay(
    countryId: number,
    freeCivs: number,
    speedMult: number,
    days: number
  ): ConstructionQueueItem[] {
    const q = this.getQueue(countryId);
    if (q.length === 0) return [];
    let remCivs = freeCivs;
    const completed: ConstructionQueueItem[] = [];

    for (let i = 0; i < q.length && remCivs > 0; i++) {
      const item = q[i];
      const assigned = Math.min(15, remCivs);
      remCivs -= assigned;
      const dailyWork = assigned * speedMult * 0.95 * days;
      item.progress = Math.min(1, item.progress + dailyWork / Math.max(1, item.totalCost));
      if (item.progress >= 1) {
        completed.push(item);
      }
    }

    if (completed.length > 0) {
      const doneIds = new Set(completed.map((c) => c.id));
      this.queueByCountry.set(
        countryId,
        q.filter((c) => !doneIds.has(c.id))
      );
    }
    return completed;
  }
}

// ============================================================================
// HOI4ProductionManager (Production Lines & Division Training Queue)
// ============================================================================
export interface ProductionLine {
  id: string;
  countryId: number;
  equipmentType:
    | 'InfantryKit'
    | 'TankChassis'
    | 'ArtilleryTube'
    | 'MotorizedTruck'
    | 'Helicopter'
    | 'StrikeAircraft'
    | 'NavalConvoy';
  label: string;
  assignedFactories: number;
  efficiency: number; // 0.25 .. 1.0
  progress: number;   // 0 .. 1
}

export interface TrainingItem {
  id: string;
  countryId: number;
  templateId: string;
  templateName: string;
  primaryType: DivisionType;
  progress: number; // 0 .. 1
  daysTotal: number;
  deployPoint: Vec3 | null;
}

export class ProductionAndTrainingManager {
  public readonly milFactoriesByCountry = new Map<number, number>();
  public readonly linesByCountry = new Map<number, ProductionLine[]>();
  public readonly trainingByCountry = new Map<number, TrainingItem[]>();
  public readonly convoysByCountry = new Map<number, number>();
  public readonly infantryKitsByCountry = new Map<number, number>();
  private nextId = 1;

  public initCountry(countryId: number, milFactories: number): void {
    this.milFactoriesByCountry.set(countryId, milFactories);
    const infFac = Math.max(1, Math.floor(milFactories * 0.28));
    const tankFac = Math.max(1, Math.floor(milFactories * 0.20));
    const artFac = Math.max(1, Math.floor(milFactories * 0.14));
    const motFac = Math.max(1, Math.floor(milFactories * 0.14));
    const heliFac = Math.max(0, Math.floor(milFactories * 0.10));
    const airFac = Math.max(0, Math.floor(milFactories * 0.08));
    const navFac = Math.max(0, milFactories - (infFac + tankFac + artFac + motFac + heliFac + airFac));

    this.linesByCountry.set(countryId, [
      { id: `pl_${countryId}_inf`, countryId, equipmentType: 'InfantryKit', label: 'Small Arms & Rifles', assignedFactories: infFac, efficiency: 0.68, progress: 0 },
      { id: `pl_${countryId}_tnk`, countryId, equipmentType: 'TankChassis', label: 'Main Battle Tanks', assignedFactories: tankFac, efficiency: 0.56, progress: 0 },
      { id: `pl_${countryId}_art`, countryId, equipmentType: 'ArtilleryTube', label: 'Self-Propelled Artillery', assignedFactories: artFac, efficiency: 0.56, progress: 0 },
      { id: `pl_${countryId}_mot`, countryId, equipmentType: 'MotorizedTruck', label: 'Armored Transports', assignedFactories: motFac, efficiency: 0.60, progress: 0 },
      { id: `pl_${countryId}_hel`, countryId, equipmentType: 'Helicopter', label: 'Attack Helicopters', assignedFactories: heliFac, efficiency: 0.48, progress: 0 },
      { id: `pl_${countryId}_air`, countryId, equipmentType: 'StrikeAircraft', label: 'Multi-Role Fighters', assignedFactories: airFac, efficiency: 0.50, progress: 0 },
      { id: `pl_${countryId}_nav`, countryId, equipmentType: 'NavalConvoy', label: 'Convoys & Escorts', assignedFactories: navFac, efficiency: 0.55, progress: 0 },
    ]);
    this.trainingByCountry.set(countryId, []);
    this.convoysByCountry.set(countryId, Math.max(12, milFactories * 2));
    this.infantryKitsByCountry.set(countryId, Math.max(400, milFactories * 80));
  }

  public getTotalFactories(countryId: number): number {
    return this.milFactoriesByCountry.get(countryId) ?? 4;
  }

  public addMilFactories(countryId: number, count: number): void {
    const next = Math.max(1, this.getTotalFactories(countryId) + count);
    this.milFactoriesByCountry.set(countryId, next);
    const lines = this.linesByCountry.get(countryId);
    if (lines && count < 0) {
      let over = this.getUsedFactories(countryId) - next;
      for (let i = lines.length - 1; i >= 0 && over > 0; i--) {
        const drop = Math.min(lines[i].assignedFactories, over);
        lines[i].assignedFactories -= drop;
        over -= drop;
      }
    }
  }

  public getUsedFactories(countryId: number): number {
    const lines = this.linesByCountry.get(countryId) ?? [];
    return lines.reduce((sum, l) => sum + l.assignedFactories, 0);
  }

  public adjustLineFactories(countryId: number, lineId: string, delta: number): boolean {
    const lines = this.linesByCountry.get(countryId);
    if (!lines) return false;
    const line = lines.find((l) => l.id === lineId);
    if (!line) return false;
    if (delta > 0 && this.getUsedFactories(countryId) + delta > this.getTotalFactories(countryId)) {
      return false;
    }
    line.assignedFactories = Math.max(0, line.assignedFactories + delta);
    return true;
  }

  public queueDivisionTraining(
    countryId: number,
    templates: HOI4TemplateManager,
    templateId: string,
    deployPoint: Vec3 | null,
    trainingSpeedMult = 1.0
  ): TrainingItem | null {
    const tpl = templates.getTemplate(countryId, templateId);
    const queue = this.trainingByCountry.get(countryId) ?? [];
    if (queue.length >= 8) return null;
    const cost = getTemplateEquipmentCost(tpl);
    const rawDays = 10 + (cost.tanks * 0.08 + cost.helis * 0.1 + cost.manpower / 2500);
    const daysTotal = Math.max(6, Math.round(rawDays / Math.max(0.5, trainingSpeedMult)));
    const item: TrainingItem = {
      id: `trn_${this.nextId++}`,
      countryId,
      templateId: tpl.templateId,
      templateName: tpl.templateName,
      primaryType: tpl.primaryType,
      progress: 0,
      daysTotal,
      deployPoint,
    };
    queue.push(item);
    this.trainingByCountry.set(countryId, queue);
    return item;
  }
}

// ============================================================================
// ResearchManager (6 Branches x 4 Tiers: 1960, 1990, 2020, 2034)
// ============================================================================
export interface TechNode {
  id: string;
  branch: TechBranch;
  tier: number;
  eraYear: number;
  title: string;
  description: string;
  researchDays: number;
  combatBonus: number;
}

export const TECH_TREE: TechNode[] = [
  // Infantry
  { id: 'inf_1', branch: TechBranch.Infantry, tier: 1, eraYear: 1960, title: 'Battle Rifles & Squad Tactics', description: '+8% Infantry Combat Output', researchDays: 14, combatBonus: 0.08 },
  { id: 'inf_2', branch: TechBranch.Infantry, tier: 2, eraYear: 1990, title: 'Composite Armor & ATGMs', description: '+10% Infantry Combat Output', researchDays: 18, combatBonus: 0.10 },
  { id: 'inf_3', branch: TechBranch.Infantry, tier: 3, eraYear: 2020, title: 'Networked Optics & Drones', description: '+12% Infantry Combat Output', researchDays: 22, combatBonus: 0.12 },
  { id: 'inf_4', branch: TechBranch.Infantry, tier: 4, eraYear: 2034, title: 'Powered Exosuit Battalions', description: '+16% Infantry Combat Output', researchDays: 28, combatBonus: 0.16 },
  // Armor
  { id: 'arm_1', branch: TechBranch.Armor, tier: 1, eraYear: 1960, title: 'Rolled Steel Main Battle Tanks', description: '+10% Armor Combat Output', researchDays: 16, combatBonus: 0.10 },
  { id: 'arm_2', branch: TechBranch.Armor, tier: 2, eraYear: 1990, title: 'Reactive Armor & Stabilizers', description: '+12% Armor Combat Output', researchDays: 20, combatBonus: 0.12 },
  { id: 'arm_3', branch: TechBranch.Armor, tier: 3, eraYear: 2020, title: 'Active Protection Systems', description: '+14% Armor Combat Output', researchDays: 24, combatBonus: 0.14 },
  { id: 'arm_4', branch: TechBranch.Armor, tier: 4, eraYear: 2034, title: 'Electro-Thermal Rail Armor', description: '+18% Armor Combat Output', researchDays: 30, combatBonus: 0.18 },
  // Motorized
  { id: 'mot_1', branch: TechBranch.Motorized, tier: 1, eraYear: 1960, title: 'Tracked Armored Carriers', description: '+8% Motorized Speed & Attack', researchDays: 14, combatBonus: 0.08 },
  { id: 'mot_2', branch: TechBranch.Motorized, tier: 2, eraYear: 1990, title: 'IFV Autocannon Doctrine', description: '+10% Motorized Speed & Attack', researchDays: 18, combatBonus: 0.10 },
  { id: 'mot_3', branch: TechBranch.Motorized, tier: 3, eraYear: 2020, title: 'Modular Wheeled Brigades', description: '+12% Motorized Speed & Attack', researchDays: 22, combatBonus: 0.12 },
  { id: 'mot_4', branch: TechBranch.Motorized, tier: 4, eraYear: 2034, title: 'Autonomous Convoy Routing', description: '+15% Motorized Speed & Attack', researchDays: 26, combatBonus: 0.15 },
  // Air
  { id: 'air_1', branch: TechBranch.Air, tier: 1, eraYear: 1960, title: 'Supersonic Strike Jets', description: '+10% Air & Heli Power', researchDays: 16, combatBonus: 0.10 },
  { id: 'air_2', branch: TechBranch.Air, tier: 2, eraYear: 1990, title: 'Precision Guided Munitions', description: '+12% Air & Heli Power', researchDays: 20, combatBonus: 0.12 },
  { id: 'air_3', branch: TechBranch.Air, tier: 3, eraYear: 2020, title: 'Stealth Loitering Munitions', description: '+15% Air & Heli Power', researchDays: 25, combatBonus: 0.15 },
  { id: 'air_4', branch: TechBranch.Air, tier: 4, eraYear: 2034, title: 'Sixth-Gen Loyal Wingmen', description: '+18% Air & Heli Power', researchDays: 30, combatBonus: 0.18 },
  // Artillery
  { id: 'art_1', branch: TechBranch.Artillery, tier: 1, eraYear: 1960, title: 'Heavy Howitzer Batteries', description: '+10% Artillery Firepower', researchDays: 15, combatBonus: 0.10 },
  { id: 'art_2', branch: TechBranch.Artillery, tier: 2, eraYear: 1990, title: 'Multiple Launch Rocket Systems', description: '+12% Artillery Firepower', researchDays: 19, combatBonus: 0.12 },
  { id: 'art_3', branch: TechBranch.Artillery, tier: 3, eraYear: 2020, title: 'Counter-Battery Radar Net', description: '+14% Artillery Firepower', researchDays: 24, combatBonus: 0.14 },
  { id: 'art_4', branch: TechBranch.Artillery, tier: 4, eraYear: 2034, title: 'Hypersonic Tactical Fires', description: '+18% Artillery Firepower', researchDays: 29, combatBonus: 0.18 },
  // Industry
  { id: 'ind_1', branch: TechBranch.Industry, tier: 1, eraYear: 1960, title: 'Heavy Industrial Tooling', description: '+10% Factory & GDP Yield', researchDays: 15, combatBonus: 0.10 },
  { id: 'ind_2', branch: TechBranch.Industry, tier: 2, eraYear: 1990, title: 'Automated Assembly Lines', description: '+12% Factory & GDP Yield', researchDays: 19, combatBonus: 0.12 },
  { id: 'ind_3', branch: TechBranch.Industry, tier: 3, eraYear: 2020, title: 'AI Logistics Optimization', description: '+14% Factory & GDP Yield', researchDays: 24, combatBonus: 0.14 },
  { id: 'ind_4', branch: TechBranch.Industry, tier: 4, eraYear: 2034, title: 'Zero-Defect Robotic Foundries', description: '+18% Factory & GDP Yield', researchDays: 28, combatBonus: 0.18 },
];

export interface ActiveTechResearch {
  techId: string;
  progressDays: number;
  totalDays: number;
}

export class ResearchManager {
  public readonly completedByCountry = new Map<number, Set<string>>();
  public readonly activeSlotsByCountry = new Map<number, ActiveTechResearch[]>();

  public initCountry(countryId: number): void {
    if (!this.completedByCountry.has(countryId)) {
      this.completedByCountry.set(countryId, new Set());
      this.activeSlotsByCountry.set(countryId, []);
    }
  }

  public getMaxSlots(countryId: number, buildings: BuildingEntity[], precomputedLabs?: number): number {
    let labs = precomputedLabs ?? 0;
    if (precomputedLabs === undefined) {
      for (let i = 0; i < buildings.length; i++) {
        if (buildings[i].ownerCountryId === countryId && buildings[i].kind === BuildKind.ResearchLab) labs++;
      }
    }
    return Math.max(1, labs);
  }

  public getSpeedMultiplier(
    countryId: number,
    buildings: BuildingEntity[],
    assignedScientist: ScientistProfile | null,
    branch?: TechBranch,
    precomputedFacilities?: number
  ): number {
    let facilities = precomputedFacilities ?? 0;
    if (precomputedFacilities === undefined) {
      for (let i = 0; i < buildings.length; i++) {
        if (buildings[i].ownerCountryId === countryId && buildings[i].kind === BuildKind.ResearchFacility) facilities++;
      }
    }
    let mult = 1.0 + facilities * 0.12;
    if (assignedScientist) {
      const specialtyMatches =
        (branch === TechBranch.Industry && assignedScientist.specialty === 'Industry') ||
        (branch === TechBranch.Air && assignedScientist.specialty === 'Air Doctrine') ||
        ((branch === TechBranch.Infantry || branch === TechBranch.Armor || branch === TechBranch.Artillery || branch === TechBranch.Motorized) &&
          assignedScientist.specialty === 'Land Doctrine');
      mult += specialtyMatches ? 0.25 : 0.10;
    }
    return Number(mult.toFixed(2));
  }

  public canStartTech(countryId: number, techId: string, buildings: BuildingEntity[]): boolean {
    this.initCountry(countryId);
    const node = TECH_TREE.find((t) => t.id === techId);
    if (!node) return false;
    const completed = this.completedByCountry.get(countryId)!;
    if (completed.has(techId)) return false;
    const active = this.activeSlotsByCountry.get(countryId)!;
    if (active.some((a) => a.techId === techId)) return false;
    if (active.length >= this.getMaxSlots(countryId, buildings)) return false;
    if (node.tier > 1) {
      const prev = TECH_TREE.find((t) => t.branch === node.branch && t.tier === node.tier - 1);
      if (prev && !completed.has(prev.id)) return false;
    }
    return true;
  }

  public startTech(countryId: number, techId: string, buildings: BuildingEntity[]): boolean {
    if (!this.canStartTech(countryId, techId, buildings)) return false;
    const node = TECH_TREE.find((t) => t.id === techId)!;
    this.activeSlotsByCountry.get(countryId)!.push({
      techId,
      progressDays: 0,
      totalDays: node.researchDays,
    });
    return true;
  }

  public tickDay(
    countryId: number,
    daysDelta: number,
    buildings: BuildingEntity[],
    assignedScientist: ScientistProfile | null,
    precomputedFacilities?: number
  ): TechNode[] {
    this.initCountry(countryId);
    const active = this.activeSlotsByCountry.get(countryId)!;
    if (active.length === 0) return [];
    const completed = this.completedByCountry.get(countryId)!;
    const finished: TechNode[] = [];

    for (let i = active.length - 1; i >= 0; i--) {
      const slot = active[i];
      const node = TECH_TREE.find((t) => t.id === slot.techId);
      if (!node) continue;
      const mult = this.getSpeedMultiplier(countryId, buildings, assignedScientist, node.branch, precomputedFacilities);
      slot.progressDays += daysDelta * mult;
      if (slot.progressDays >= slot.totalDays) {
        completed.add(node.id);
        active.splice(i, 1);
        finished.push(node);
      }
    }
    return finished;
  }

  public getBranchCombatMultiplier(countryId: number, branch: TechBranch): number {
    const completed = this.completedByCountry.get(countryId);
    if (!completed) return 1.0;
    let mult = 1.0;
    for (const node of TECH_TREE) {
      if (node.branch === branch && completed.has(node.id)) {
        mult += node.combatBonus;
      }
    }
    return mult;
  }
}

// ============================================================================
// PersonnelRosterManager (Seeded Deterministic Generals & Scientists)
// ============================================================================
const FIRST_NAMES = ['John', 'Erik', 'Viktor', 'Hans', 'Pierre', 'Ahmed', 'Chen', 'Yuki', 'Ravi', 'Carlos', 'Boris', 'Luca', 'Omar', 'Ivan', 'Marco'];
const LAST_NAMES = ['Steiner', 'Volkov', 'Dubois', 'Al-Masri', 'Nakamura', 'Costa', 'Novak', 'Keller', 'Petrov', 'Rossi', 'Haddad', 'Larsen', 'Mendez', 'Okafor', 'Lindqvist'];
const GENERAL_TRAITS = ['Offensive Specialist', 'Defense Expert', 'Logistics Wizard', 'Fortress Breaker', 'Winter War Veteran', 'Desert Fox'];
const SPECIALTIES = ['Land Doctrine', 'Naval Doctrine', 'Air Doctrine', 'Electronics', 'Industry', 'Nuclear Physics'];

function seededPick<T>(arr: T[], seed: number): T {
  const x = Math.abs(Math.sin(seed * 9301 + 49297) * 233280);
  return arr[Math.floor(x) % arr.length];
}

export class PersonnelRosterManager {
  private readonly generalsByCountry = new Map<number, GeneralProfile[]>();
  private readonly scientistsByCountry = new Map<number, ScientistProfile[]>();
  public readonly assignedGeneral = new Map<number, GeneralProfile>();
  public readonly assignedScientist = new Map<number, ScientistProfile>();

  public getGeneralsFor(country: CountryRecord): GeneralProfile[] {
    let list = this.generalsByCountry.get(country.id);
    if (!list) {
      list = [];
      const hex = `#${country.colorRgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      for (let i = 0; i < 4; i++) {
        const seed = country.id * 100 + i + 1;
        const f = seededPick(FIRST_NAMES, seed * 7);
        const l = seededPick(LAST_NAMES, seed * 13);
        const skillLevel = 1 + (Math.floor(Math.abs(Math.sin(seed * 3.1) * 100)) % 5);
        list.push({
          id: `GEN_${country.id}_${i}`,
          countryId: country.id,
          name: `${f} ${l}`,
          skillLevel,
          trait: seededPick(GENERAL_TRAITS, seed * 19),
          accentHex: hex,
        });
      }
      this.generalsByCountry.set(country.id, list);
      this.assignedGeneral.set(country.id, list[0]);
    }
    return list;
  }

  public getScientistsFor(country: CountryRecord): ScientistProfile[] {
    let list = this.scientistsByCountry.get(country.id);
    if (!list) {
      list = [];
      const hex = `#${country.colorRgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      for (let i = 0; i < 4; i++) {
        const seed = country.id * 200 + i + 5;
        const f = seededPick(FIRST_NAMES, seed * 11);
        const l = seededPick(LAST_NAMES, seed * 17);
        list.push({
          id: `SCI_${country.id}_${i}`,
          countryId: country.id,
          name: `Dr. ${f} ${l}`,
          specialty: seededPick(SPECIALTIES, seed * 23),
          accentHex: hex,
        });
      }
      this.scientistsByCountry.set(country.id, list);
      this.assignedScientist.set(country.id, list[0]);
    }
    return list;
  }

  public woundActiveGeneral(countryId: number, currentDay: number, durationDays = 45): GeneralProfile | null {
    const g = this.assignedGeneral.get(countryId);
    if (!g) return null;
    g.woundedUntilDay = Math.max(g.woundedUntilDay ?? 0, currentDay + durationDays);
    return g;
  }

  public getEffectiveGeneralSkillBonus(countryId: number, currentDay: number): number {
    const g = this.assignedGeneral.get(countryId);
    if (!g) return 0;
    if ((g.woundedUntilDay ?? -1) > currentDay) return 0;
    return g.skillLevel;
  }
}
