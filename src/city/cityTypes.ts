import { CityRecord } from '../sim/types';

export type CityBuildingType =
  | 'house'
  | 'apartment'
  | 'school'
  | 'hospital'
  | 'market'
  | 'factory'
  | 'power_plant'
  | 'park'
  | 'police_fire'
  | 'university'
  | 'transit_hub';

export interface CityBuildingSpec {
  id: CityBuildingType;
  name: string;
  category: 'Housing' | 'Education & Civic' | 'Economy' | 'Utilities' | 'Transit & Parks';
  cost: number;
  populationGainM: number;
  educationBoost: number;
  happinessBoost: number;
  healthBoost: number;
  safetyBoost: number;
  powerDelta: number;
  dailyTaxIncome: number;
  colorHex: number;
  summary: string;
}

export const CITY_BUILDING_CATALOG: CityBuildingSpec[] = [
  {
    id: 'house',
    name: 'Suburban House',
    category: 'Housing',
    cost: 40,
    populationGainM: 0.08,
    educationBoost: 0,
    happinessBoost: 4,
    healthBoost: 0,
    safetyBoost: 0,
    powerDelta: -2,
    dailyTaxIncome: 4,
    colorHex: 0xe6d5b8,
    summary: 'Family neighborhood home · Enterable in Sims Mode',
  },
  {
    id: 'apartment',
    name: 'Residential Tower',
    category: 'Housing',
    cost: 110,
    populationGainM: 0.34,
    educationBoost: 0,
    happinessBoost: 1,
    healthBoost: -1,
    safetyBoost: -1,
    powerDelta: -6,
    dailyTaxIncome: 11,
    colorHex: 0xcbd5e1,
    summary: 'High-density housing block · Enterable in Sims Mode',
  },
  {
    id: 'school',
    name: 'Public School',
    category: 'Education & Civic',
    cost: 95,
    populationGainM: 0.04,
    educationBoost: 16,
    happinessBoost: 7,
    healthBoost: 2,
    safetyBoost: 3,
    powerDelta: -4,
    dailyTaxIncome: 2,
    colorHex: 0xd97742,
    summary: 'Educates youth, lowers crime & raises workforce skill',
  },
  {
    id: 'university',
    name: 'State University',
    category: 'Education & Civic',
    cost: 240,
    populationGainM: 0.14,
    educationBoost: 28,
    happinessBoost: 9,
    healthBoost: 4,
    safetyBoost: 4,
    powerDelta: -10,
    dailyTaxIncome: 16,
    colorHex: 0xfef08a,
    summary: 'Research campus boosting national tax & tech output',
  },
  {
    id: 'hospital',
    name: 'Medical Center',
    category: 'Education & Civic',
    cost: 160,
    populationGainM: 0.09,
    educationBoost: 3,
    happinessBoost: 9,
    healthBoost: 24,
    safetyBoost: 2,
    powerDelta: -8,
    dailyTaxIncome: 5,
    colorHex: 0xf8fafc,
    summary: 'Full trauma ER & clinic raising city health & lifespan',
  },
  {
    id: 'police_fire',
    name: 'Police & Fire HQ',
    category: 'Education & Civic',
    cost: 120,
    populationGainM: 0.02,
    educationBoost: 1,
    happinessBoost: 6,
    healthBoost: 3,
    safetyBoost: 24,
    powerDelta: -5,
    dailyTaxIncome: 3,
    colorHex: 0x3b82f6,
    summary: 'Emergency dispatch cutting crime & fire risk across city',
  },
  {
    id: 'market',
    name: 'Commercial Plaza',
    category: 'Economy',
    cost: 115,
    populationGainM: 0.06,
    educationBoost: 2,
    happinessBoost: 8,
    healthBoost: 0,
    safetyBoost: 0,
    powerDelta: -5,
    dailyTaxIncome: 22,
    colorHex: 0x38bdf8,
    summary: 'Shops, cafes & offices generating steady city tax income',
  },
  {
    id: 'factory',
    name: 'Industrial Plant',
    category: 'Economy',
    cost: 175,
    populationGainM: 0.08,
    educationBoost: 0,
    happinessBoost: -6,
    healthBoost: -7,
    safetyBoost: -3,
    powerDelta: -14,
    dailyTaxIncome: 38,
    colorHex: 0x94a3b8,
    summary: 'Heavy manufacturing plant with high treasury output',
  },
  {
    id: 'power_plant',
    name: 'Power Station',
    category: 'Utilities',
    cost: 140,
    populationGainM: 0.01,
    educationBoost: 0,
    happinessBoost: -3,
    healthBoost: -4,
    safetyBoost: 0,
    powerDelta: 36,
    dailyTaxIncome: 6,
    colorHex: 0xf59e0b,
    summary: 'Supplies +36 MW clean grid capacity to city districts',
  },
  {
    id: 'park',
    name: 'Central Park',
    category: 'Transit & Parks',
    cost: 55,
    populationGainM: 0.03,
    educationBoost: 2,
    happinessBoost: 14,
    healthBoost: 8,
    safetyBoost: 4,
    powerDelta: -1,
    dailyTaxIncome: 2,
    colorHex: 0x22c55e,
    summary: 'Trees, fountain plaza & playgrounds raising morale',
  },
  {
    id: 'transit_hub',
    name: 'Metro & Bus Hub',
    category: 'Transit & Parks',
    cost: 145,
    populationGainM: 0.11,
    educationBoost: 4,
    happinessBoost: 10,
    healthBoost: 2,
    safetyBoost: 3,
    powerDelta: -6,
    dailyTaxIncome: 18,
    colorHex: 0x8b5cf6,
    summary: 'Reduces congestion & connects commuters across avenues',
  },
];

export const CITY_BUILDING_MAP: Record<CityBuildingType, CityBuildingSpec> = Object.fromEntries(
  CITY_BUILDING_CATALOG.map((s) => [s.id, s]),
) as Record<CityBuildingType, CityBuildingSpec>;

export interface CityPlot {
  id: number;
  row: number;
  col: number;
  x: number;
  z: number;
  building: CityBuildingType | null;
  level: number;
  citizen: CitizenProfile | null;
}

export interface CityPolicies {
  taxRate: number; // 5..25%
  educationBudget: number; // 0..100%
  healthcareBudget: number; // 0..100%
  ordinances: {
    freeSchoolLunches: boolean;
    greenTransit: boolean;
    techGrants: boolean;
  };
}

export interface CityStatsSummary {
  populationM: number;
  happiness: number;
  educationPct: number;
  healthPct: number;
  safetyPct: number;
  powerProduced: number;
  powerConsumed: number;
  dailyNetRevenue: number;
  schoolCount: number;
  houseCount: number;
  activeCars: number;
}

export interface CitizenProfile {
  id: string;
  name: string;
  age: number;
  job: string;
  trait: string;
  cash: number;
  shirtColor: number;
  pantsColor: number;
}

export interface SimsNeeds {
  hunger: number;
  energy: number;
  hygiene: number;
  fun: number;
  social: number;
}

export type SimsActionId =
  | 'cook_meal'
  | 'snack'
  | 'sleep'
  | 'shower'
  | 'watch_tv'
  | 'study_work'
  | 'phone_chat';

export interface CitySaveState {
  cityId: string;
  plots: CityPlot[];
  policies: CityPolicies;
  basePopulationM: number;
}

const FIRST_NAMES = [
  'Alex', 'Maya', 'Liam', 'Elena', 'Marcus', 'Nora', 'Tariq', 'Sofia',
  'Daniel', 'Hana', 'Jonas', 'Chloe', 'Victor', 'Amina', 'Noah', 'Claire',
];
const LAST_NAMES = [
  'Mercer', 'Kovacs', 'Lindqvist', 'Sato', 'Vance', 'Moreau', 'Haddad', 'Silva',
  'Novak', 'Weber', 'Reyes', 'Okafor', 'Jensen', 'Cho', 'Bauer', 'Costa',
];
const TRAITS = [
  'Early Bird', 'Bookworm', 'Foodie', 'Handy Fixer', 'Night Owl',
  'Community Volunteer', 'Tech Enthusiast', 'Outdoorsy',
];
const JOBS_BASE = [
  'School Teacher', 'City Bus Driver', 'Line Cook', 'Auto Mechanic',
  'Nurse', 'Shopkeeper', 'Civil Engineer', 'Accountant',
  'Electrician', 'Software Dev', 'Postal Carrier', 'Paramedic',
];
const SHIRT_COLORS = [0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0x7c3aed, 0x0f766e, 0xe11d48];
const PANTS_COLORS = [0x1e293b, 0x334155, 0x3f3f46, 0x1e3a8a, 0x451a03];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function generateCitizenProfile(seedKey: string, educationPct = 55, forceRandom = false): CitizenProfile {
  const baseSeed = forceRandom ? (Date.now() ^ Math.floor(Math.random() * 1e9)) : hashString(seedKey);
  let s = (baseSeed % 2147483646) + 1;
  const nextRand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const first = FIRST_NAMES[Math.floor(nextRand() * FIRST_NAMES.length)];
  const last = LAST_NAMES[Math.floor(nextRand() * LAST_NAMES.length)];
  const age = 18 + Math.floor(nextRand() * 55); // 18..72 random realistic citizen age
  const jobPool =
    educationPct >= 70
      ? ['Civil Engineer', 'Software Dev', 'Medical Doctor', 'University Lecturer', ...JOBS_BASE]
      : JOBS_BASE;
  const job = age >= 65 && nextRand() < 0.55 ? 'Retired Pensioner' : jobPool[Math.floor(nextRand() * jobPool.length)];
  const trait = TRAITS[Math.floor(nextRand() * TRAITS.length)];
  const cash = 120 + Math.floor(nextRand() * 640);
  const shirtColor = SHIRT_COLORS[Math.floor(nextRand() * SHIRT_COLORS.length)];
  const pantsColor = PANTS_COLORS[Math.floor(nextRand() * PANTS_COLORS.length)];
  return {
    id: `cit_${seedKey}_${s}`,
    name: `${first} ${last}`,
    age,
    job,
    trait,
    cash,
    shirtColor,
    pantsColor,
  };
}

export function createDefaultCityState(city: CityRecord): CitySaveState {
  // 4 rows x 4 cols = 16 interactive urban blocks separated by 2-lane paved avenues
  const gridOffsets = [-42, -14, 14, 42];
  const plots: CityPlot[] = [];
  const starterLayout: Array<CityBuildingType | null> = [
    'power_plant', 'factory', 'warehouse' as never, null,
  ];
  void starterLayout;

  const presets: Array<CityBuildingType | null> = city.isCapital
    ? [
        'power_plant', 'factory', 'school', 'house',
        'market', 'park', 'hospital', 'apartment',
        'house', 'university', 'transit_hub', 'house',
        'police_fire', 'market', null, null,
      ]
    : [
        'power_plant', 'house', 'school', 'house',
        'market', 'park', 'hospital', null,
        'house', 'apartment', 'police_fire', null,
        'factory', null, null, null,
      ];

  let idCounter = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const building = presets[idCounter] ?? null;
      const isRes = building === 'house' || building === 'apartment';
      const plotId = idCounter;
      plots.push({
        id: plotId,
        row: r,
        col: c,
        x: gridOffsets[c],
        z: gridOffsets[r],
        building,
        level: building ? 1 : 0,
        citizen: isRes ? generateCitizenProfile(`${city.id}_plot_${plotId}`) : null,
      });
      idCounter++;
    }
  }

  return {
    cityId: city.id,
    plots,
    policies: {
      taxRate: 11,
      educationBudget: 65,
      healthcareBudget: 60,
      ordinances: {
        freeSchoolLunches: false,
        greenTransit: false,
        techGrants: false,
      },
    },
    basePopulationM: Math.max(0.25, city.populationM),
  };
}

export function computeCityStats(state: CitySaveState): CityStatsSummary {
  let popBonusM = 0;
  let edu = 24;
  let happy = 52;
  let health = 45;
  let safety = 45;
  let powerProduced = 8;
  let powerConsumed = 0;
  let grossBuildingIncome = 0;
  let schoolCount = 0;
  let houseCount = 0;

  for (const p of state.plots) {
    if (!p.building) continue;
    const spec = CITY_BUILDING_MAP[p.building];
    const mult = 1 + (p.level - 1) * 0.45;
    popBonusM += spec.populationGainM * mult;
    edu += spec.educationBoost * mult;
    happy += spec.happinessBoost * mult;
    health += spec.healthBoost * mult;
    safety += spec.safetyBoost * mult;
    if (spec.powerDelta >= 0) powerProduced += Math.round(spec.powerDelta * mult);
    else powerConsumed += Math.round(Math.abs(spec.powerDelta) * mult);
    grossBuildingIncome += spec.dailyTaxIncome * mult;
    if (p.building === 'school' || p.building === 'university') schoolCount++;
    if (p.building === 'house' || p.building === 'apartment') houseCount++;
  }

  const taxFactor = state.policies.taxRate / 11;
  const taxHappinessDelta = (11 - state.policies.taxRate) * 1.4;
  edu += (state.policies.educationBudget - 50) * 0.25;
  health += (state.policies.healthcareBudget - 50) * 0.28;
  happy += (state.policies.educationBudget - 50) * 0.08 + (state.policies.healthcareBudget - 50) * 0.1 + taxHappinessDelta;

  let ordinanceUpkeep = 0;
  if (state.policies.ordinances.freeSchoolLunches) {
    edu += 6;
    happy += 5;
    health += 4;
    ordinanceUpkeep += 8;
  }
  if (state.policies.ordinances.greenTransit) {
    happy += 6;
    health += 5;
    ordinanceUpkeep += 7;
  }
  if (state.policies.ordinances.techGrants) {
    edu += 8;
    grossBuildingIncome *= 1.15;
    ordinanceUpkeep += 10;
  }

  const powerDeficit = Math.max(0, powerConsumed - powerProduced);
  if (powerDeficit > 0) {
    happy -= Math.min(25, powerDeficit * 0.7);
  }

  const policyUpkeep =
    Math.round(state.policies.educationBudget * 0.18 + state.policies.healthcareBudget * 0.18) + ordinanceUpkeep;
  const dailyNetRevenue = Math.round(grossBuildingIncome * taxFactor - policyUpkeep);
  const builtCount = state.plots.filter((p) => p.building !== null).length;

  return {
    populationM: Math.round((state.basePopulationM + popBonusM) * 100) / 100,
    happiness: Math.round(Math.max(5, Math.min(100, happy))),
    educationPct: Math.round(Math.max(5, Math.min(100, edu))),
    healthPct: Math.round(Math.max(5, Math.min(100, health))),
    safetyPct: Math.round(Math.max(5, Math.min(100, safety))),
    powerProduced,
    powerConsumed,
    dailyNetRevenue,
    schoolCount,
    houseCount,
    activeCars: Math.min(24, 6 + builtCount),
  };
}
