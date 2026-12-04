// ============================================================================
// navalSystem.ts — Full Naval Classes, Dockyard Production Queue & Fleet Combat
// ============================================================================

import type { CountryRecord, NavalMissionType, NavalProductionOrder, ShipClassType } from './types';

export interface ShipClassSpec {
  id: ShipClassType;
  label: string;
  hullCode: string;
  cost: number;
  dockyardDays: number;
  steelCost: number;
  hp: number;
  attack: number;
  carrierAir: number;
  aswPower: number;
  shoreBombard: number;
  speed: number;
  role: string;
}

export const SHIP_CLASS_LIST: ShipClassType[] = [
  'Frigate',
  'Destroyer',
  'Cruiser',
  'Carrier',
  'AttackSub',
];

export const SHIP_CLASS_SPECS: Record<ShipClassType, ShipClassSpec> = {
  Frigate: {
    id: 'Frigate',
    label: 'Guided-Missile Frigate',
    hullCode: 'FFG',
    cost: 90_000_000,
    dockyardDays: 14,
    steelCost: 8,
    hp: 110,
    attack: 12,
    carrierAir: 0,
    aswPower: 18,
    shoreBombard: 4,
    speed: 5.0,
    role: 'Fast Escort & Littoral Screen',
  },
  Destroyer: {
    id: 'Destroyer',
    label: 'AEGIS Destroyer',
    hullCode: 'DDG',
    cost: 160_000_000,
    dockyardDays: 22,
    steelCost: 14,
    hp: 185,
    attack: 22,
    carrierAir: 0,
    aswPower: 34,
    shoreBombard: 10,
    speed: 4.8,
    role: 'Fleet Air Defense & ASW Hunter',
  },
  Cruiser: {
    id: 'Cruiser',
    label: 'Guided-Missile Cruiser',
    hullCode: 'CG',
    cost: 280_000_000,
    dockyardDays: 34,
    steelCost: 22,
    hp: 310,
    attack: 38,
    carrierAir: 0,
    aswPower: 16,
    shoreBombard: 20,
    speed: 4.3,
    role: 'Heavy Surface & Land-Attack Salvo',
  },
  Carrier: {
    id: 'Carrier',
    label: 'Supercarrier Strike Hull',
    hullCode: 'CVN',
    cost: 680_000_000,
    dockyardDays: 58,
    steelCost: 42,
    hp: 560,
    attack: 24,
    carrierAir: 48,
    aswPower: 14,
    shoreBombard: 32,
    speed: 4.1,
    role: 'Embarked Air Wing & Blue-Water Hegemony',
  },
  AttackSub: {
    id: 'AttackSub',
    label: 'Nuclear Attack Submarine',
    hullCode: 'SSN',
    cost: 240_000_000,
    dockyardDays: 28,
    steelCost: 16,
    hp: 165,
    attack: 32,
    carrierAir: 0,
    aswPower: 42,
    shoreBombard: 6,
    speed: 4.0,
    role: 'Stealth Convoy Raider & SSBN Stalker',
  },
};

export function createEmptyComposition(): Record<ShipClassType, number> {
  return {
    Frigate: 0,
    Destroyer: 0,
    Cruiser: 0,
    Carrier: 0,
    AttackSub: 0,
  };
}

export function sumFleetShips(comp: Record<ShipClassType, number>): number {
  return comp.Frigate + comp.Destroyer + comp.Cruiser + comp.Carrier + comp.AttackSub;
}

export function computeFleetMaxHp(comp: Record<ShipClassType, number>): number {
  let total = 0;
  for (const k of SHIP_CLASS_LIST) {
    total += (comp[k] ?? 0) * SHIP_CLASS_SPECS[k].hp;
  }
  return Math.max(100, total);
}

export function pickFlagshipClass(comp: Record<ShipClassType, number>): ShipClassType {
  if ((comp.Carrier ?? 0) > 0) return 'Carrier';
  if ((comp.Cruiser ?? 0) > 0) return 'Cruiser';
  if ((comp.Destroyer ?? 0) > 0) return 'Destroyer';
  if ((comp.AttackSub ?? 0) > 0) return 'AttackSub';
  return 'Frigate';
}

export function computeFleetStats(comp: Record<ShipClassType, number>): {
  attack: number;
  carrierAir: number;
  aswPower: number;
  shoreBombard: number;
  speed: number;
  totalShips: number;
} {
  let attack = 0;
  let carrierAir = 0;
  let aswPower = 0;
  let shoreBombard = 0;
  let minSpeed = 5.2;
  let totalShips = 0;
  for (const k of SHIP_CLASS_LIST) {
    const cnt = comp[k] ?? 0;
    if (cnt <= 0) continue;
    const sp = SHIP_CLASS_SPECS[k];
    totalShips += cnt;
    attack += cnt * sp.attack;
    carrierAir += cnt * sp.carrierAir;
    aswPower += cnt * sp.aswPower;
    shoreBombard += cnt * sp.shoreBombard;
    minSpeed = Math.min(minSpeed, sp.speed);
  }
  return {
    attack,
    carrierAir,
    aswPower,
    shoreBombard,
    speed: totalShips > 0 ? minSpeed : 4.2,
    totalShips,
  };
}

export function formatFleetComposition(comp: Record<ShipClassType, number>): string {
  const parts: string[] = [];
  const order: ShipClassType[] = ['Carrier', 'Cruiser', 'Destroyer', 'Frigate', 'AttackSub'];
  for (const k of order) {
    const cnt = comp[k] ?? 0;
    if (cnt > 0) {
      parts.push(`${cnt}× ${SHIP_CLASS_SPECS[k].hullCode}`);
    }
  }
  return parts.length > 0 ? parts.join(' · ') : '0 Vessels';
}

export const NAVAL_MISSIONS: Array<{ id: NavalMissionType; label: string; summary: string }> = [
  { id: 'Patrol', label: 'Sea Control Patrol', summary: 'Contest sea lanes & engage hostile surface fleets' },
  { id: 'ASWHunt', label: 'ASW Hunter-Killer', summary: 'Sweep ocean basins with active sonar to reveal & strike enemy SSBNs' },
  { id: 'ConvoyRaid', label: 'Convoy Interdiction', summary: 'Raid enemy sea-borne trade & hostile troop transports' },
  { id: 'ShoreBombardment', label: 'Shore Bombardment', summary: 'Shell hostile coastal armies & bunkers within naval gun/air range' },
];

export class NavyDockyardManager {
  public readonly queuesByCountry = new Map<number, NavalProductionOrder[]>();
  private nextOrderId = 1;

  public getQueue(countryId: number): NavalProductionOrder[] {
    let q = this.queuesByCountry.get(countryId);
    if (!q) {
      q = [];
      this.queuesByCountry.set(countryId, q);
    }
    return q;
  }

  public queueShip(
    country: CountryRecord,
    shipClass: ShipClassType,
    targetFleetId: string | null = null,
    instant = false
  ): { ok: boolean; reason?: string; order?: NavalProductionOrder } {
    const q = this.getQueue(country.id);
    if (q.length >= 8) {
      return { ok: false, reason: 'Dockyard slipway queue full (max 8 hulls).' };
    }
    const spec = SHIP_CLASS_SPECS[shipClass];
    if (!instant && country.treasury < spec.cost) {
      return { ok: false, reason: `Needs $${Math.round(spec.cost / 1e6)}M for ${spec.label}.` };
    }
    if (!instant) {
      country.treasury -= spec.cost;
    }
    const order: NavalProductionOrder = {
      id: `ship_${this.nextOrderId++}`,
      countryId: country.id,
      shipClass,
      targetFleetId,
      progressDays: instant ? spec.dockyardDays : 0,
      totalDays: spec.dockyardDays,
      treasuryCost: spec.cost,
    };
    q.push(order);
    return { ok: true, order };
  }

  public cancelOrder(countryId: number, orderId: string, country?: CountryRecord): boolean {
    const q = this.getQueue(countryId);
    const idx = q.findIndex((o) => o.id === orderId);
    if (idx < 0) return false;
    const [removed] = q.splice(idx, 1);
    if (country) {
      country.treasury += Math.round(removed.treasuryCost * 0.75);
    }
    return true;
  }

  public tickDay(
    countryId: number,
    dockyardCount: number,
    econSpeedMult: number,
    days: number
  ): NavalProductionOrder[] {
    const q = this.queuesByCountry.get(countryId);
    if (!q || q.length === 0) return [];

    // Active dockyards speed up ship construction smoothly
    const effectiveYards = Math.max(1, dockyardCount);
    const ratePerDay = (0.72 + effectiveYards * 0.42) * Math.max(0.65, econSpeedMult);
    const completed: NavalProductionOrder[] = [];

    const active = q[0];
    active.progressDays += ratePerDay * days;
    if (active.progressDays >= active.totalDays) {
      q.shift();
      completed.push(active);
    }
    return completed;
  }

  public getStarterComposition(countryId: number, milFactories: number, year: number): Record<ShipClassType, number> {
    const c = createEmptyComposition();
    // Historic / modern flagship powers
    if (countryId === 77) {
      // USA
      c.Carrier = year >= 1945 ? 2 : 1;
      c.Cruiser = 2;
      c.Destroyer = 4;
      c.AttackSub = year >= 1960 ? 2 : 0;
      c.Frigate = 2;
      return c;
    }
    if (countryId === 108) {
      // China
      c.Carrier = year >= 2010 ? 2 : 0;
      c.Cruiser = year >= 1990 ? 2 : 1;
      c.Destroyer = 4;
      c.Frigate = 3;
      c.AttackSub = year >= 1965 ? 2 : 0;
      return c;
    }
    if (countryId === 35) {
      // Russia
      c.Carrier = year >= 1985 ? 1 : 0;
      c.Cruiser = 2;
      c.Destroyer = 3;
      c.Frigate = 2;
      c.AttackSub = year >= 1960 ? 2 : 0;
      return c;
    }
    if (countryId === 4 || countryId === 2) {
      // UK or France
      c.Carrier = year >= 1945 ? 1 : 0;
      c.Cruiser = 1;
      c.Destroyer = 3;
      c.Frigate = 2;
      c.AttackSub = year >= 1965 ? 1 : 0;
      return c;
    }
    if (countryId === 111 || countryId === 98) {
      // Japan or India
      c.Carrier = year >= 2015 || year === 1940 ? 1 : 0;
      c.Destroyer = 3;
      c.Frigate = 2;
      c.AttackSub = year >= 1975 ? 1 : 0;
      return c;
    }
    // Generic regional coastal power
    if (milFactories >= 22) {
      c.Cruiser = 1;
      c.Destroyer = 2;
      c.Frigate = 2;
    } else {
      c.Destroyer = 1;
      c.Frigate = 2;
    }
    return c;
  }
}
