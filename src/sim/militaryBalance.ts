// ============================================================================
// militaryBalance.ts — 1:1 Mirror of MilitaryProfileDatabase.cs,
// EquipmentManager.cs, HOI4TemplateSystem.cs, DoctrineManager.cs,
// and CombatBattleBubble.cs
// ============================================================================

import {
  CountryRecord,
  DivisionTemplate,
  DivisionType,
  DoctrineType,
  EquipmentPool,
  MilitaryProfile,
  NuclearDoctrine,
  TroopUnitState,
} from './types';

// Exact superpower & major nation profiles from MilitaryProfileDatabase.cs
const EXPLICIT_PROFILES: Record<number, MilitaryProfile> = {
  77: {
    displayName: 'United States',
    combatRating: 1.55,
    militaryFactories: 45,
    hasStandingMilitary: true,
    maxDivisions: 32,
    startInfantryDivisions: 8,
    startTankDivisions: 6,
    startHeliDivisions: 4,
    startArtilleryDivisions: 4,
    startMotorizedDivisions: 4,
    reserveManpower: 850000,
    reserveTanks: 650,
    reserveHelis: 420,
    reserveArtillery: 500,
    reserveMotorizedVehicles: 1200,
    nuclearCapable: true,
    nuclearDoctrine: NuclearDoctrine.MAD,
  },
  35: {
    displayName: 'Russia',
    combatRating: 1.40,
    militaryFactories: 38,
    hasStandingMilitary: true,
    maxDivisions: 30,
    startInfantryDivisions: 8,
    startTankDivisions: 6,
    startHeliDivisions: 3,
    startArtilleryDivisions: 5,
    startMotorizedDivisions: 4,
    reserveManpower: 900000,
    reserveTanks: 700,
    reserveHelis: 320,
    reserveArtillery: 600,
    reserveMotorizedVehicles: 1000,
    nuclearCapable: true,
    nuclearDoctrine: NuclearDoctrine.MAD,
  },
  58: {
    displayName: 'China',
    combatRating: 1.48,
    militaryFactories: 42,
    hasStandingMilitary: true,
    maxDivisions: 34,
    startInfantryDivisions: 10,
    startTankDivisions: 5,
    startHeliDivisions: 3,
    startArtilleryDivisions: 4,
    startMotorizedDivisions: 4,
    reserveManpower: 1400000,
    reserveTanks: 620,
    reserveHelis: 300,
    reserveArtillery: 550,
    reserveMotorizedVehicles: 1100,
    nuclearCapable: true,
    nuclearDoctrine: NuclearDoctrine.MAD,
  },
  4: {
    displayName: 'France',
    combatRating: 1.25,
    militaryFactories: 22,
    hasStandingMilitary: true,
    maxDivisions: 18,
    startInfantryDivisions: 5,
    startTankDivisions: 3,
    startHeliDivisions: 2,
    startArtilleryDivisions: 2,
    startMotorizedDivisions: 2,
    reserveManpower: 320000,
    reserveTanks: 240,
    reserveHelis: 140,
    reserveArtillery: 190,
    reserveMotorizedVehicles: 420,
    nuclearCapable: true,
    nuclearDoctrine: NuclearDoctrine.MinimalDeterrence,
  },
  5: {
    displayName: 'England',
    combatRating: 1.25,
    militaryFactories: 21,
    hasStandingMilitary: true,
    maxDivisions: 16,
    startInfantryDivisions: 4,
    startTankDivisions: 3,
    startHeliDivisions: 2,
    startArtilleryDivisions: 2,
    startMotorizedDivisions: 2,
    reserveManpower: 280000,
    reserveTanks: 210,
    reserveHelis: 130,
    reserveArtillery: 170,
    reserveMotorizedVehicles: 390,
    nuclearCapable: true,
    nuclearDoctrine: NuclearDoctrine.MinimalDeterrence,
  },
  0: {
    displayName: 'Germany',
    combatRating: 1.28,
    militaryFactories: 28,
    hasStandingMilitary: true,
    maxDivisions: 20,
    startInfantryDivisions: 5,
    startTankDivisions: 4,
    startHeliDivisions: 2,
    startArtilleryDivisions: 2,
    startMotorizedDivisions: 3,
    reserveManpower: 340000,
    reserveTanks: 320,
    reserveHelis: 140,
    reserveArtillery: 220,
    reserveMotorizedVehicles: 500,
    nuclearCapable: false,
    nuclearDoctrine: NuclearDoctrine.None,
  },
  61: {
    displayName: 'Japan',
    combatRating: 1.26,
    militaryFactories: 25,
    hasStandingMilitary: true,
    maxDivisions: 18,
    startInfantryDivisions: 5,
    startTankDivisions: 3,
    startHeliDivisions: 2,
    startArtilleryDivisions: 2,
    startMotorizedDivisions: 2,
    reserveManpower: 310000,
    reserveTanks: 260,
    reserveHelis: 160,
    reserveArtillery: 200,
    reserveMotorizedVehicles: 450,
    nuclearCapable: false,
    nuclearDoctrine: NuclearDoctrine.None,
  },
  52: {
    displayName: 'India',
    combatRating: 1.26,
    militaryFactories: 24,
    hasStandingMilitary: true,
    maxDivisions: 24,
    startInfantryDivisions: 8,
    startTankDivisions: 4,
    startHeliDivisions: 2,
    startArtilleryDivisions: 3,
    startMotorizedDivisions: 2,
    reserveManpower: 980000,
    reserveTanks: 380,
    reserveHelis: 160,
    reserveArtillery: 320,
    reserveMotorizedVehicles: 520,
    nuclearCapable: true,
    nuclearDoctrine: NuclearDoctrine.MinimalDeterrence,
  },
  51: {
    displayName: 'Pakistan',
    combatRating: 1.12,
    militaryFactories: 14,
    hasStandingMilitary: true,
    maxDivisions: 16,
    startInfantryDivisions: 6,
    startTankDivisions: 2,
    startHeliDivisions: 1,
    startArtilleryDivisions: 2,
    startMotorizedDivisions: 1,
    reserveManpower: 460000,
    reserveTanks: 180,
    reserveHelis: 80,
    reserveArtillery: 160,
    reserveMotorizedVehicles: 260,
    nuclearCapable: true,
    nuclearDoctrine: NuclearDoctrine.MinimalDeterrence,
  },
  46: {
    displayName: 'Israel',
    combatRating: 1.32,
    militaryFactories: 16,
    hasStandingMilitary: true,
    maxDivisions: 12,
    startInfantryDivisions: 3,
    startTankDivisions: 3,
    startHeliDivisions: 1,
    startArtilleryDivisions: 1,
    startMotorizedDivisions: 1,
    reserveManpower: 210000,
    reserveTanks: 240,
    reserveHelis: 110,
    reserveArtillery: 150,
    reserveMotorizedVehicles: 240,
    nuclearCapable: true,
    nuclearDoctrine: NuclearDoctrine.MinimalDeterrence,
  },
  59: {
    displayName: 'North Korea',
    combatRating: 1.05,
    militaryFactories: 11,
    hasStandingMilitary: true,
    maxDivisions: 14,
    startInfantryDivisions: 6,
    startTankDivisions: 2,
    startHeliDivisions: 0,
    startArtilleryDivisions: 3,
    startMotorizedDivisions: 1,
    reserveManpower: 420000,
    reserveTanks: 150,
    reserveHelis: 30,
    reserveArtillery: 220,
    reserveMotorizedVehicles: 180,
    nuclearCapable: true,
    nuclearDoctrine: NuclearDoctrine.Aggressive,
  },
  24: {
    displayName: 'Turkey',
    combatRating: 1.18,
    militaryFactories: 16,
    hasStandingMilitary: true,
    maxDivisions: 16,
    startInfantryDivisions: 5,
    startTankDivisions: 3,
    startHeliDivisions: 1,
    startArtilleryDivisions: 2,
    startMotorizedDivisions: 2,
    reserveManpower: 400000,
    reserveTanks: 230,
    reserveHelis: 95,
    reserveArtillery: 190,
    reserveMotorizedVehicles: 310,
    nuclearCapable: false,
    nuclearDoctrine: NuclearDoctrine.None,
  },
  60: {
    displayName: 'South Korea',
    combatRating: 1.22,
    militaryFactories: 18,
    hasStandingMilitary: true,
    maxDivisions: 16,
    startInfantryDivisions: 5,
    startTankDivisions: 3,
    startHeliDivisions: 1,
    startArtilleryDivisions: 3,
    startMotorizedDivisions: 2,
    reserveManpower: 380000,
    reserveTanks: 260,
    reserveHelis: 110,
    reserveArtillery: 240,
    reserveMotorizedVehicles: 340,
    nuclearCapable: false,
    nuclearDoctrine: NuclearDoctrine.None,
  },
  26: {
    displayName: 'Ukraine',
    combatRating: 1.16,
    militaryFactories: 14,
    hasStandingMilitary: true,
    maxDivisions: 16,
    startInfantryDivisions: 6,
    startTankDivisions: 2,
    startHeliDivisions: 1,
    startArtilleryDivisions: 2,
    startMotorizedDivisions: 2,
    reserveManpower: 390000,
    reserveTanks: 180,
    reserveHelis: 75,
    reserveArtillery: 180,
    reserveMotorizedVehicles: 260,
    nuclearCapable: false,
    nuclearDoctrine: NuclearDoctrine.None,
  },
  41: {
    displayName: 'Iran',
    combatRating: 1.12,
    militaryFactories: 14,
    hasStandingMilitary: true,
    maxDivisions: 15,
    startInfantryDivisions: 5,
    startTankDivisions: 2,
    startHeliDivisions: 1,
    startArtilleryDivisions: 2,
    startMotorizedDivisions: 2,
    reserveManpower: 430000,
    reserveTanks: 170,
    reserveHelis: 70,
    reserveArtillery: 180,
    reserveMotorizedVehicles: 260,
    nuclearCapable: false,
    nuclearDoctrine: NuclearDoctrine.None,
  },
  89: {
    displayName: 'Brazil',
    combatRating: 1.12,
    militaryFactories: 15,
    hasStandingMilitary: true,
    maxDivisions: 15,
    startInfantryDivisions: 5,
    startTankDivisions: 2,
    startHeliDivisions: 1,
    startArtilleryDivisions: 2,
    startMotorizedDivisions: 2,
    reserveManpower: 410000,
    reserveTanks: 160,
    reserveHelis: 85,
    reserveArtillery: 160,
    reserveMotorizedVehicles: 280,
    nuclearCapable: false,
    nuclearDoctrine: NuclearDoctrine.None,
  },
};

export function getMilitaryProfile(country: CountryRecord): MilitaryProfile {
  const explicit = EXPLICIT_PROFILES[country.id];
  if (explicit) return { ...explicit };

  // Dynamic scaled profile based on GDP & population (matching MilitaryProfileDatabase.cs fallback)
  const power = Math.max(0.2, Math.min(2.5, Math.sqrt(country.gdpBillions / 250)));
  const milFactories = Math.max(3, Math.min(24, Math.round(4 + power * 7)));
  const maxDivisions = Math.max(4, Math.min(18, Math.round(3 + power * 5)));
  const startInf = Math.max(2, Math.min(6, Math.round(1.5 + power * 1.5)));
  const startTank = power > 0.7 ? Math.min(3, Math.round(power)) : 0;
  const startArt = power > 0.55 ? 1 : 0;
  const startMot = power > 0.65 ? 1 : 0;
  const startHeli = power > 1.0 ? 1 : 0;

  return {
    displayName: country.name,
    combatRating: Number((0.78 + power * 0.24).toFixed(2)),
    militaryFactories: milFactories,
    hasStandingMilitary: true,
    maxDivisions,
    startInfantryDivisions: startInf,
    startTankDivisions: startTank,
    startHeliDivisions: startHeli,
    startArtilleryDivisions: startArt,
    startMotorizedDivisions: startMot,
    reserveManpower: Math.round(Math.max(90000, country.population * 0.008)),
    reserveTanks: Math.round(40 + power * 90),
    reserveHelis: Math.round(15 + power * 45),
    reserveArtillery: Math.round(45 + power * 90),
    reserveMotorizedVehicles: Math.round(90 + power * 160),
    nuclearCapable: false,
    nuclearDoctrine: NuclearDoctrine.None,
  };
}

// ============================================================================
// EquipmentManager
// ============================================================================
export interface DivisionCost {
  manpower: number;
  tanks: number;
  helis: number;
  artillery: number;
  motorizedVehicles: number;
}

export function getTemplateEquipmentCost(t: DivisionTemplate): DivisionCost {
  return {
    manpower:
      t.infantryBattalions * 1200 +
      t.motorizedBattalions * 1000 +
      t.tankBattalions * 700 +
      t.artilleryBattalions * 800 +
      t.heliBattalions * 500,
    tanks: t.tankBattalions * 18,
    helis: t.heliBattalions * 12,
    artillery: t.artilleryBattalions * 16,
    motorizedVehicles: t.motorizedBattalions * 24,
  };
}

export class EquipmentManager {
  public readonly pools = new Map<number, EquipmentPool>();

  public initCountry(countryId: number, profile: MilitaryProfile): void {
    this.pools.set(countryId, {
      countryId,
      manpower: profile.reserveManpower,
      tanks: profile.reserveTanks,
      helis: profile.reserveHelis,
      artillery: profile.reserveArtillery,
      motorizedVehicles: profile.reserveMotorizedVehicles,
    });
  }

  public getPool(countryId: number): EquipmentPool {
    let p = this.pools.get(countryId);
    if (!p) {
      p = { countryId, manpower: 120000, tanks: 40, helis: 15, artillery: 40, motorizedVehicles: 80 };
      this.pools.set(countryId, p);
    }
    return p;
  }

  public canAfford(countryId: number, cost: DivisionCost): boolean {
    const p = this.getPool(countryId);
    return (
      p.manpower >= cost.manpower &&
      p.tanks >= cost.tanks &&
      p.helis >= cost.helis &&
      p.artillery >= cost.artillery &&
      p.motorizedVehicles >= cost.motorizedVehicles
    );
  }

  public consume(countryId: number, cost: DivisionCost): boolean {
    if (!this.canAfford(countryId, cost)) return false;
    const p = this.getPool(countryId);
    p.manpower -= cost.manpower;
    p.tanks -= cost.tanks;
    p.helis -= cost.helis;
    p.artillery -= cost.artillery;
    p.motorizedVehicles -= cost.motorizedVehicles;
    return true;
  }
}

// ============================================================================
// HOI4TemplateSystem
// ============================================================================
export interface SupportCompanySpec {
  id: 'recon' | 'engineer' | 'logistics' | 'hospital' | 'antitank';
  label: string;
  bonusText: string;
}

export const SUPPORT_COMPANY_SPECS: SupportCompanySpec[] = [
  { id: 'recon', label: 'Recon Company', bonusText: '+12% Speed, +8% Breakthrough' },
  { id: 'engineer', label: 'Engineers', bonusText: '+18% Defense, +20% Entrench' },
  { id: 'logistics', label: 'Logistics Co.', bonusText: '-22% Supply Draw' },
  { id: 'hospital', label: 'Field Hospital', bonusText: '+6 Max Org, +15% Recovery' },
  { id: 'antitank', label: 'Support AT', bonusText: '+10 Hard Atk, +16 Piercing' },
];

export interface TemplateCombatStats {
  softAttack: number;
  hardAttack: number;
  defense: number;
  breakthrough: number;
  armor: number;
  piercing: number;
  speed: number;
  maxOrg: number;
  combatWidth: number;
  supplyUse: number;
}

export function evaluateTemplateStats(t: DivisionTemplate): TemplateCombatStats {
  const supports = new Set(t.supportCompanies ?? []);
  let softAttack =
    t.infantryBattalions * 6 +
    t.motorizedBattalions * 7 +
    t.tankBattalions * 12 +
    t.artilleryBattalions * 16 +
    t.heliBattalions * 15;
  let hardAttack =
    t.infantryBattalions * 2 +
    t.motorizedBattalions * 3 +
    t.tankBattalions * 14 +
    t.artilleryBattalions * 5 +
    t.heliBattalions * 12;
  let defense =
    t.infantryBattalions * 11 +
    t.motorizedBattalions * 9 +
    t.tankBattalions * 10 +
    t.artilleryBattalions * 5 +
    t.heliBattalions * 7;
  let breakthrough =
    t.infantryBattalions * 4 +
    t.motorizedBattalions * 7 +
    t.tankBattalions * 14 +
    t.artilleryBattalions * 4 +
    t.heliBattalions * 11;
  const totalBats = Math.max(
    1,
    t.infantryBattalions + t.motorizedBattalions + t.tankBattalions + t.artilleryBattalions + t.heliBattalions
  );
  let armor = (t.tankBattalions * 38 + t.motorizedBattalions * 6 + t.heliBattalions * 12) / totalBats;
  let piercing = (t.tankBattalions * 32 + t.artilleryBattalions * 14 + t.heliBattalions * 24 + t.infantryBattalions * 5) / totalBats;
  let speed =
    t.heliBattalions > 0 && t.infantryBattalions === 0
      ? 2.9
      : t.motorizedBattalions > 0 && t.infantryBattalions === 0
        ? 2.35
        : t.tankBattalions > t.infantryBattalions
          ? 2.05
          : 1.55;
  let maxOrg = Math.max(25, Math.min(85, 58 + t.infantryBattalions * 3 - t.artilleryBattalions * 2));
  const combatWidth = totalBats * 2;
  let supplyUse = Number((0.4 + totalBats * 0.14 + t.tankBattalions * 0.16 + t.heliBattalions * 0.18).toFixed(2));

  // Specialized combat doctrine bonuses per primaryType
  switch (t.primaryType) {
    case DivisionType.Mechanized:
      softAttack = Math.round(softAttack * 1.25);
      armor += 8.5;
      speed = Math.max(speed, 2.25);
      break;
    case DivisionType.HeavyTank:
      armor = armor * 1.55 + 14;
      piercing += 14;
      breakthrough = Math.round(breakthrough * 1.4);
      hardAttack = Math.round(hardAttack * 1.3);
      speed = Math.min(speed, 1.68);
      supplyUse = Number((supplyUse * 1.25).toFixed(2));
      break;
    case DivisionType.RocketArtillery:
      softAttack = Math.round(softAttack * 1.4);
      breakthrough = Math.round(breakthrough * 1.22);
      maxOrg = Math.max(24, maxOrg - 8);
      speed = Math.max(speed, 2.0);
      break;
    case DivisionType.Paratroopers:
      maxOrg = Math.min(92, maxOrg + 8);
      speed = Math.max(speed, 2.15);
      breakthrough = Math.round(breakthrough * 1.25);
      supplyUse = Number((supplyUse * 0.8).toFixed(2));
      break;
    case DivisionType.SpecialForces:
      softAttack = Math.round(softAttack * 1.35);
      hardAttack = Math.round(hardAttack * 1.35);
      piercing += 12;
      maxOrg = Math.min(94, maxOrg + 12);
      speed = Math.max(speed, 2.2);
      supplyUse = Number((supplyUse * 0.65).toFixed(2));
      break;
    default:
      break;
  }

  if (supports.has('recon')) {
    speed = Number((speed * 1.12).toFixed(2));
    breakthrough = Math.round(breakthrough * 1.08);
  }
  if (supports.has('engineer')) {
    defense = Math.round(defense * 1.18);
  }
  if (supports.has('logistics')) {
    supplyUse = Number((supplyUse * 0.78).toFixed(2));
  }
  if (supports.has('hospital')) {
    maxOrg = Math.min(94, maxOrg + 6);
  }
  if (supports.has('antitank')) {
    hardAttack += 10;
    piercing = Number((piercing + 16).toFixed(1));
  }

  return {
    softAttack,
    hardAttack,
    defense,
    breakthrough,
    armor: Number(armor.toFixed(1)),
    piercing: Number(piercing.toFixed(1)),
    speed: Number(speed.toFixed(2)),
    maxOrg,
    combatWidth,
    supplyUse,
  };
}

export class HOI4TemplateManager {
  private readonly templatesByCountry = new Map<number, DivisionTemplate[]>();

  public getTemplates(countryId: number): DivisionTemplate[] {
    let list = this.templatesByCountry.get(countryId);
    if (!list) {
      list = [
        {
          templateId: `tpl_inf_${countryId}`,
          templateName: 'Infantry Division',
          primaryType: DivisionType.Infantry,
          infantryBattalions: 6,
          tankBattalions: 0,
          motorizedBattalions: 0,
          artilleryBattalions: 1,
          heliBattalions: 0,
          supportCompanies: ['engineer'],
        },
        {
          templateId: `tpl_tank_${countryId}`,
          templateName: 'Armored Spearhead',
          primaryType: DivisionType.Tank,
          infantryBattalions: 0,
          tankBattalions: 4,
          motorizedBattalions: 2,
          artilleryBattalions: 1,
          heliBattalions: 0,
          supportCompanies: ['recon', 'logistics'],
        },
        {
          templateId: `tpl_mot_${countryId}`,
          templateName: 'Motorized Rifles',
          primaryType: DivisionType.Motorized,
          infantryBattalions: 0,
          tankBattalions: 1,
          motorizedBattalions: 5,
          artilleryBattalions: 1,
          heliBattalions: 0,
          supportCompanies: ['recon'],
        },
        {
          templateId: `tpl_art_${countryId}`,
          templateName: 'Heavy Artillery Brigade',
          primaryType: DivisionType.Artillery,
          infantryBattalions: 3,
          tankBattalions: 0,
          motorizedBattalions: 0,
          artilleryBattalions: 4,
          heliBattalions: 0,
          supportCompanies: ['antitank'],
        },
        {
          templateId: `tpl_heli_${countryId}`,
          templateName: 'Air Cavalry Squadron',
          primaryType: DivisionType.Heli,
          infantryBattalions: 0,
          tankBattalions: 0,
          motorizedBattalions: 2,
          artilleryBattalions: 0,
          heliBattalions: 4,
          supportCompanies: ['recon', 'logistics'],
        },
        {
          templateId: `tpl_mech_${countryId}`,
          templateName: 'Mechanized Brigade',
          primaryType: DivisionType.Mechanized,
          infantryBattalions: 1,
          tankBattalions: 2,
          motorizedBattalions: 4,
          artilleryBattalions: 1,
          heliBattalions: 0,
          supportCompanies: ['recon', 'engineer'],
        },
        {
          templateId: `tpl_htank_${countryId}`,
          templateName: 'Heavy Armored Breakthrough',
          primaryType: DivisionType.HeavyTank,
          infantryBattalions: 0,
          tankBattalions: 5,
          motorizedBattalions: 2,
          artilleryBattalions: 1,
          heliBattalions: 0,
          supportCompanies: ['logistics', 'antitank'],
        },
        {
          templateId: `tpl_rart_${countryId}`,
          templateName: 'MLRS Rocket Artillery',
          primaryType: DivisionType.RocketArtillery,
          infantryBattalions: 2,
          tankBattalions: 0,
          motorizedBattalions: 2,
          artilleryBattalions: 4,
          heliBattalions: 0,
          supportCompanies: ['recon', 'logistics'],
        },
        {
          templateId: `tpl_para_${countryId}`,
          templateName: 'Airborne Paratroopers',
          primaryType: DivisionType.Paratroopers,
          infantryBattalions: 5,
          tankBattalions: 0,
          motorizedBattalions: 1,
          artilleryBattalions: 1,
          heliBattalions: 0,
          supportCompanies: ['recon', 'hospital'],
        },
        {
          templateId: `tpl_sf_${countryId}`,
          templateName: 'Special Forces Tier-1',
          primaryType: DivisionType.SpecialForces,
          infantryBattalions: 4,
          tankBattalions: 0,
          motorizedBattalions: 2,
          artilleryBattalions: 0,
          heliBattalions: 1,
          supportCompanies: ['recon', 'antitank', 'logistics'],
        },
      ];
      this.templatesByCountry.set(countryId, list);
    }
    return list;
  }

  public getTemplate(countryId: number, templateId: string): DivisionTemplate {
    const list = this.getTemplates(countryId);
    return list.find((t) => t.templateId === templateId) ?? list[0];
  }

  public getDefaultForType(countryId: number, divType: DivisionType): DivisionTemplate {
    const list = this.getTemplates(countryId);
    return list.find((t) => t.primaryType === divType) ?? list[0];
  }

  public updateTemplateBattalion(
    countryId: number,
    templateId: string,
    field: 'infantryBattalions' | 'tankBattalions' | 'motorizedBattalions' | 'artilleryBattalions' | 'heliBattalions',
    delta: number
  ): DivisionTemplate | null {
    const t = this.getTemplates(countryId).find((x) => x.templateId === templateId);
    if (!t) return null;
    const total =
      t.infantryBattalions + t.tankBattalions + t.motorizedBattalions + t.artilleryBattalions + t.heliBattalions;
    if (delta > 0 && total >= 12) return t;
    const next = t[field] + delta;
    if (next < 0) return t;
    if (total + delta < 1) return t;
    t[field] = next;
    return t;
  }

  public toggleSupportCompany(
    countryId: number,
    templateId: string,
    support: 'recon' | 'engineer' | 'logistics' | 'hospital' | 'antitank'
  ): DivisionTemplate | null {
    const t = this.getTemplates(countryId).find((x) => x.templateId === templateId);
    if (!t) return null;
    const list = t.supportCompanies ? [...t.supportCompanies] : [];
    const idx = list.indexOf(support);
    if (idx >= 0) {
      list.splice(idx, 1);
    } else if (list.length < 5) {
      list.push(support);
    }
    t.supportCompanies = list;
    return t;
  }
}

// ============================================================================
// DoctrineManager (5 Doctrines x 4 Tiers)
// ============================================================================
export interface DoctrineNode {
  id: string;
  tier: number;
  title: string;
  description: string;
  xpCost: number;
  softAttackMult?: number;
  hardAttackMult?: number;
  defenseMult?: number;
  speedMult?: number;
  maxOrgBonus?: number;
}

export const DOCTRINE_NODES: Record<DoctrineType, DoctrineNode[]> = {
  [DoctrineType.MobileWarfare]: [
    { id: 'mw_1', tier: 1, title: 'Mechanized Vanguard', description: '+12% Division Speed', xpCost: 25, speedMult: 0.12 },
    { id: 'mw_2', tier: 2, title: 'Schwerpunkt Thrust', description: '+14% Hard Attack', xpCost: 40, hardAttackMult: 0.14 },
    { id: 'mw_3', tier: 3, title: 'Elastic Defense', description: '+8 Max Organization', xpCost: 55, maxOrgBonus: 8 },
    { id: 'mw_4', tier: 4, title: 'Deep Operations', description: '+15% Speed, +10% Soft Attack', xpCost: 75, speedMult: 0.15, softAttackMult: 0.10 },
  ],
  [DoctrineType.Blitzkrieg]: [
    { id: 'bz_1', tier: 1, title: 'Combined Arms Shock', description: '+15% Hard Attack', xpCost: 25, hardAttackMult: 0.15 },
    { id: 'bz_2', tier: 2, title: 'Armored Spearheads', description: '+15% Speed', xpCost: 40, speedMult: 0.15 },
    { id: 'bz_3', tier: 3, title: 'Encirclement Tempo', description: '+12% Soft Attack', xpCost: 55, softAttackMult: 0.12 },
    { id: 'bz_4', tier: 4, title: 'Lightning Victory', description: '+18% Hard Attack, +10% Speed', xpCost: 75, hardAttackMult: 0.18, speedMult: 0.10 },
  ],
  [DoctrineType.GrandBattlePlan]: [
    { id: 'gbp_1', tier: 1, title: 'Prepared Defenses', description: '+16% Defense', xpCost: 25, defenseMult: 0.16 },
    { id: 'gbp_2', tier: 2, title: 'Staff Coordination', description: '+10 Max Organization', xpCost: 40, maxOrgBonus: 10 },
    { id: 'gbp_3', tier: 3, title: 'Methodical Assault', description: '+12% Soft Attack', xpCost: 55, softAttackMult: 0.12 },
    { id: 'gbp_4', tier: 4, title: 'Infiltration Mastery', description: '+15% Defense, +8 Max Org', xpCost: 75, defenseMult: 0.15, maxOrgBonus: 8 },
  ],
  [DoctrineType.SuperiorFirepower]: [
    { id: 'sf_1', tier: 1, title: 'Concentrated Barrage', description: '+16% Soft Attack', xpCost: 25, softAttackMult: 0.16 },
    { id: 'sf_2', tier: 2, title: 'Air-Land Integration', description: '+14% Hard Attack', xpCost: 40, hardAttackMult: 0.14 },
    { id: 'sf_3', tier: 3, title: 'Shock and Awe', description: '+14% Soft Attack, +8% Defense', xpCost: 55, softAttackMult: 0.14, defenseMult: 0.08 },
    { id: 'sf_4', tier: 4, title: 'Precision Saturation', description: '+18% Soft Attack, +12% Hard Attack', xpCost: 75, softAttackMult: 0.18, hardAttackMult: 0.12 },
  ],
  [DoctrineType.MassAssault]: [
    { id: 'ma_1', tier: 1, title: 'Deep Reserve Pools', description: '+10 Max Organization', xpCost: 25, maxOrgBonus: 10 },
    { id: 'ma_2', tier: 2, title: 'Relentless Attrition', description: '+14% Defense', xpCost: 40, defenseMult: 0.14 },
    { id: 'ma_3', tier: 3, title: 'Human Wave Assault', description: '+14% Soft Attack', xpCost: 55, softAttackMult: 0.14 },
    { id: 'ma_4', tier: 4, title: 'Total Frontline Surge', description: '+12 Max Org, +12% Defense', xpCost: 75, maxOrgBonus: 12, defenseMult: 0.12 },
  ],
};

export interface DoctrineModifiers {
  softAttackMult: number;
  hardAttackMult: number;
  defenseMult: number;
  speedMult: number;
  maxOrgBonus: number;
}

export class DoctrineManager {
  public readonly selectedDoctrine = new Map<number, DoctrineType>();
  public readonly armyXp = new Map<number, number>();
  public readonly unlockedNodes = new Map<number, Set<string>>();

  public initCountry(countryId: number, initialDoctrine: DoctrineType = DoctrineType.SuperiorFirepower): void {
    this.selectedDoctrine.set(countryId, initialDoctrine);
    this.armyXp.set(countryId, 35);
    this.unlockedNodes.set(countryId, new Set());
  }

  public addXp(countryId: number, amount: number): void {
    this.armyXp.set(countryId, (this.armyXp.get(countryId) ?? 0) + amount);
  }

  public getXp(countryId: number): number {
    return this.armyXp.get(countryId) ?? 0;
  }

  public selectDoctrine(countryId: number, doc: DoctrineType): void {
    this.selectedDoctrine.set(countryId, doc);
  }

  public unlockNode(countryId: number, nodeId: string): boolean {
    const doc = this.selectedDoctrine.get(countryId) ?? DoctrineType.SuperiorFirepower;
    const nodes = DOCTRINE_NODES[doc];
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return false;
    const set = this.unlockedNodes.get(countryId) ?? new Set<string>();
    if (set.has(nodeId)) return false;
    // Require prior tier
    if (node.tier > 1) {
      const prev = nodes.find((n) => n.tier === node.tier - 1);
      if (prev && !set.has(prev.id)) return false;
    }
    const xp = this.getXp(countryId);
    if (xp < node.xpCost) return false;
    this.armyXp.set(countryId, xp - node.xpCost);
    set.add(nodeId);
    this.unlockedNodes.set(countryId, set);
    return true;
  }

  public getModifiers(countryId: number): DoctrineModifiers {
    const mod: DoctrineModifiers = {
      softAttackMult: 1,
      hardAttackMult: 1,
      defenseMult: 1,
      speedMult: 1,
      maxOrgBonus: 0,
    };
    const doc = this.selectedDoctrine.get(countryId);
    const set = this.unlockedNodes.get(countryId);
    if (!doc || !set) return mod;
    for (const node of DOCTRINE_NODES[doc]) {
      if (!set.has(node.id)) continue;
      mod.softAttackMult += node.softAttackMult ?? 0;
      mod.hardAttackMult += node.hardAttackMult ?? 0;
      mod.defenseMult += node.defenseMult ?? 0;
      mod.speedMult += node.speedMult ?? 0;
      mod.maxOrgBonus += node.maxOrgBonus ?? 0;
    }
    return mod;
  }
}

// ============================================================================
// Combat Damage & Battle Bubble Score (CombatBattleBubble.cs parity)
// ============================================================================
export function computeCombatDps(
  attacker: TroopUnitState,
  defender: TroopUnitState,
  attStats: TemplateCombatStats,
  defStats: TemplateCombatStats,
  attMods: DoctrineModifiers,
  attTechMult: number,
  defTechMult: number,
  attProfileRating: number,
  attStanceBonus = 1.0,
  defStanceMitigation = 1.0,
  terrainDefMult = 1.0
): number {
  const isArmoredTarget = defStats.armor >= 12;
  const rawAttack = isArmoredTarget
    ? attStats.hardAttack * attMods.hardAttackMult * 0.65 + attStats.softAttack * attMods.softAttackMult * 0.35
    : attStats.softAttack * attMods.softAttackMult * 0.78 + attStats.hardAttack * attMods.hardAttackMult * 0.22;

  const forceAttackActive = (attacker.forceAttackDays ?? 0) > 0;
  const lastStandActive = (defender.lastStandDays ?? 0) > 0;
  const rawOrgRatio = Math.max(0.1, attacker.organization / Math.max(1, attStats.maxOrg));
  const orgFactor = forceAttackActive ? Math.max(0.85, 0.45 + 0.55 * rawOrgRatio) : 0.45 + 0.55 * rawOrgRatio;
  const genFactor = 1 + attacker.generalSkillBonus * 0.06;
  const prepFactor = 1 + Math.max(0, Math.min(0.30, attacker.frontlinePrep || 0));
  const supplyFactor = forceAttackActive
    ? 1.0
    : Math.max(0.55, Math.min(1.05, attacker.supplyStatus || 1.0));
  const forceAttMult = forceAttackActive ? 1.4 : 1.0;
  const lastStandMitigation = lastStandActive ? 1.45 : 1.0;

  // Division combat-style bonuses (elite infiltration, heavy armor shock, saturation barrage)
  const isEliteInfiltrator =
    attacker.divisionType === DivisionType.SpecialForces ||
    attacker.divisionType === DivisionType.Paratroopers;
  const effectiveEntrenchment = isEliteInfiltrator ? defender.entrenchment * 0.42 : defender.entrenchment;
  const effectiveTerrainDef = isEliteInfiltrator ? 1 + (terrainDefMult - 1) * 0.45 : terrainDefMult;
  const heavyArmorUnpiercedBonus =
    attacker.divisionType === DivisionType.HeavyTank && attStats.armor > defStats.piercing ? 1.24 : 1.0;
  const shockFirepowerBonus =
    attacker.divisionType === DivisionType.RocketArtillery ? 1.15 : attacker.divisionType === DivisionType.Mechanized ? 1.08 : 1.0;

  const entrenchMitigation =
    1 /
    ((1 + effectiveEntrenchment * 0.42 + defStats.defense * 0.015 * defTechMult) *
      defStanceMitigation *
      lastStandMitigation *
      effectiveTerrainDef);
  const baseDps =
    rawAttack *
    attTechMult *
    attProfileRating *
    orgFactor *
    genFactor *
    prepFactor *
    supplyFactor *
    attStanceBonus *
    forceAttMult *
    heavyArmorUnpiercedBonus *
    shockFirepowerBonus *
    entrenchMitigation;
  return Math.max(2.2, Math.min(38, baseDps * 0.22));
}

export function computeBattleBubbleScore(
  attacker: TroopUnitState,
  defender: TroopUnitState
): number {
  const attPower =
    (attacker.health * 0.6 + attacker.organization * 0.5) *
    (1 + attacker.generalSkillBonus * 0.05 + (attacker.frontlinePrep || 0));
  const defPower =
    (defender.health * 0.6 + defender.organization * 0.5) * (1 + defender.entrenchment * 0.28);
  const ratio = attPower / Math.max(1, attPower + defPower);
  return Math.max(1, Math.min(99, Math.round(ratio * 100)));
}
