// ============================================================================
// scenarios.ts — Historical & Modern Grand Strategy Scenarios
// Covers: 1890, 1922, 1940, 1955, 1980, 2026
// Configures start date, full global colonial empires & historical borders,
// era alliances, starting wars, nuclear readiness, ideologies, and economy scale.
// ============================================================================

import { CwIdeology, ScenarioId } from './types';

export interface ScenarioAllianceDef {
  id: string;
  name: string;
  colorRgb: [number, number, number];
  memberIds: number[];
}

export interface ScenarioDefinition {
  id: ScenarioId;
  year: number;
  startDateIso: string; // YYYY-MM-DD
  title: string;
  eraTag: string;
  summary: string;
  featuredCountryIds: number[];
  nuclearEnabledAtStart: boolean;
  nuclearPowers: number[];
  economyScale: number;
  armorEraRatio: number; // 0.0 (1890) -> 1.0 (2026) scales tanks/helis
  /** Merge child territory & polygons into parent sovereign at campaign start */
  territoryMergers: Array<{ sourceId: number; targetId: number }>;
  /** Historical sovereign display name overrides */
  countryNames: Record<number, string>;
  /** Historical color overrides [r, g, b] */
  countryColors: Record<number, [number, number, number]>;
  /** Scenario alliances */
  alliances: ScenarioAllianceDef[];
  /** Historical active wars when Historical Wars toggle is enabled */
  historicalWars: Array<[number, number]>;
  /** Initial Guarantees of Independence [guarantorId, targetId] */
  startingGuarantees?: Array<[number, number]>;
  /** Initial Trade Embargoes [actorId, targetId] */
  startingEmbargoes?: Array<[number, number]>;
  /** Initial Puppet States */
  startingPuppets?: Array<{ puppetId: number; masterId: number }>;
  /** Ruling ideologies for key powers */
  ideologies: Record<number, CwIdeology>;
  /** Era GDP / military multipliers for key nations */
  powerOverrides: Record<number, { gdpMult?: number; milMult?: number; combatBonus?: number }>;
}

const USSR_CORE_REPUBLICS = [26, 28, 36, 37, 38, 39, 40, 42, 53, 54];
const USSR_1940_BALTICS_MOLD = [27, 29, 30, 31];
const YUGOSLAVIA_PARTS = [15, 18, 21, 25];
const RAJ_PARTS = [51, 73, 74];

const FRENCH_AFRICA_WEST_EQ = [
  114, // Tunisia
  117, // Mauritania
  119, // Algeria
  121, // Niger
  122, // Chad
  128, // Djibouti
  130, // Central African Republic
  131, // Gabon
  132, // Republic of the Congo
  137, // Benin
  138, // Guinea
  139, // Senegal
  142, // Ivory Coast
  143, // Burkina Faso
  145, // Mali
  146, // Madagascar
];
const FRENCH_INDOCHINA = [62, 63, 72];
const FRENCH_MANDATE_AFRICA = [115, 133, 136]; // Morocco, Cameroon, Togo

const BRITISH_AFRICA_CORE = [
  102, // Botswana
  103, // Eswatini
  104, // Malawi
  105, // Zimbabwe (Rhodesia)
  108, // Zambia
  113, // Uganda
  123, // Sudan
  124, // South Sudan
  129, // Kenya
  135, // Nigeria
  141, // Sierra Leone
  144, // Ghana
];

function mergeMany(sources: number[], targetId: number): Array<{ sourceId: number; targetId: number }> {
  return sources.map((sourceId) => ({ sourceId, targetId }));
}

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  '1890': {
    id: '1890',
    year: 1890,
    startDateIso: '1890-01-01',
    title: 'Concert of Empires',
    eraTag: '1890 · Imperial Age',
    summary:
      'Colonial empires span Africa, South Asia, and the Pacific while Great Powers maintain fragile dynastic treaties across Europe.',
    featuredCountryIds: [5, 4, 0, 35, 9, 24, 77, 61, 58],
    nuclearEnabledAtStart: false,
    nuclearPowers: [],
    economyScale: 0.24,
    armorEraRatio: 0.15,
    territoryMergers: [
      // Austro-Hungarian Empire (centered on Austria 9)
      ...mergeMany([8, 10, 15, 16, 18, 25], 9),
      // Russian Empire (Congress Poland, Ukraine, Finland, Baltics, Caucasus, Central Asia)
      ...mergeMany([7, ...USSR_CORE_REPUBLICS, ...USSR_1940_BALTICS_MOLD, 32], 35),
      // Ottoman Empire (Anatolia, Levant, Mesopotamia, Ottoman Libya, Ottoman Albania)
      ...mergeMany([20, 43, 44, 45, 46, 120], 24),
      // German Empire African colonies (Namibia, Tanzania/Rwanda/Burundi, Cameroon, Togo)
      ...mergeMany([101, 109, 110, 111, 133, 136], 0),
      // French Third Republic (North/West/Equatorial Africa, Madagascar, Indochina, Guiana)
      ...mergeMany([...FRENCH_AFRICA_WEST_EQ, ...FRENCH_INDOCHINA, 92], 4),
      // British Empire (Ireland, Egypt, British Africa + Cape, Malaya, Aden/Gulf, Caribbean/Guyana)
      ...mergeMany(
        [6, 48, 49, 56, 70, 82, 91, 100, ...BRITISH_AFRICA_CORE, 134, 154],
        5
      ),
      // British Raj (India + Pakistan + Myanmar + Bangladesh)
      ...mergeMany(RAJ_PARTS, 52),
      // Belgian Congo Free State
      ...mergeMany([106], 1),
      // Portuguese Empire (Angola + Mozambique)
      ...mergeMany([107, 112], 17),
      // Dutch Empire (Dutch East Indies + Suriname)
      ...mergeMany([66, 90], 2),
      // Italian East Africa (Eritrea + Somalia)
      ...mergeMany([126, 127], 11),
      // Spanish Empire (Cuba, Puerto Rico, Philippines, Spanish Sahara)
      ...mergeMany([65, 140, 151, 155], 13),
      // Qing Empire (Outer Mongolia + Taiwan pre-1895)
      ...mergeMany([57, 64], 58),
      // Sweden-Norway Union & Danish North Atlantic
      ...mergeMany([34], 33),
      ...mergeMany([149, 150], 147),
    ],
    countryNames: {
      0: 'German Empire',
      1: 'Belgium (Congo Free State)',
      2: 'Netherlands (East Indies)',
      4: 'French Third Republic',
      5: 'British Empire',
      9: 'Austria-Hungary',
      11: 'Kingdom of Italy',
      13: 'Spanish Empire',
      17: 'Portuguese Empire',
      24: 'Ottoman Empire',
      33: 'Sweden-Norway',
      35: 'Russian Empire',
      52: 'British Raj',
      58: 'Qing Empire',
      61: 'Empire of Japan',
    },
    countryColors: {
      0: [108, 122, 137],
      4: [54, 122, 214],
      5: [212, 72, 94],
      9: [214, 178, 92],
      24: [176, 134, 84],
      35: [74, 140, 88],
      52: [224, 92, 110],
      58: [212, 168, 62],
    },
    alliances: [
      { id: 'TRIPLE_ALLIANCE', name: 'Triple Alliance', colorRgb: [168, 122, 68], memberIds: [0, 9, 11] },
      { id: 'ENTENTE', name: 'Franco-Russian Pact', colorRgb: [64, 138, 226], memberIds: [4, 35] },
      { id: 'IMPERIAL_CROWN', name: 'British Crown Realm', colorRgb: [220, 74, 96], memberIds: [5, 78, 69, 67, 52] },
    ],
    historicalWars: [],
    ideologies: {
      0: CwIdeology.Monarchist,
      9: CwIdeology.Monarchist,
      35: CwIdeology.Monarchist,
      24: CwIdeology.Monarchist,
      58: CwIdeology.Monarchist,
      61: CwIdeology.Monarchist,
      5: CwIdeology.Monarchist,
      11: CwIdeology.Monarchist,
      13: CwIdeology.Monarchist,
      17: CwIdeology.Monarchist,
      4: CwIdeology.Democratic,
      77: CwIdeology.Democratic,
    },
    powerOverrides: {
      5: { gdpMult: 1.75, milMult: 1.6, combatBonus: 0.14 },
      4: { gdpMult: 1.45, milMult: 1.45, combatBonus: 0.08 },
      0: { gdpMult: 1.4, milMult: 1.55, combatBonus: 0.16 },
      35: { gdpMult: 1.2, milMult: 1.45, combatBonus: 0.05 },
      9: { gdpMult: 1.35, milMult: 1.35, combatBonus: 0.05 },
      24: { gdpMult: 1.2, milMult: 1.2 },
      58: { gdpMult: 0.5, milMult: 0.72 },
      77: { gdpMult: 0.85, milMult: 0.85 },
    },
  },

  '1922': {
    id: '1922',
    year: 1922,
    startDateIso: '1922-01-01',
    title: 'Interwar Fracture',
    eraTag: '1922 · Post-Versailles',
    summary:
      'Central empires have shattered into new republics and the USSR while victorious colonial powers govern League of Nations mandates across Africa and Asia.',
    featuredCountryIds: [5, 4, 35, 77, 0, 11, 61, 7, 24],
    nuclearEnabledAtStart: false,
    nuclearPowers: [],
    economyScale: 0.42,
    armorEraRatio: 0.40,
    territoryMergers: [
      ...mergeMany(USSR_CORE_REPUBLICS, 35),
      ...mergeMany(YUGOSLAVIA_PARTS, 19),
      { sourceId: 10, targetId: 8 }, // Czechoslovakia
      ...mergeMany(RAJ_PARTS, 52),
      // French Colonial Empire & Syria Mandate
      ...mergeMany([...FRENCH_AFRICA_WEST_EQ, ...FRENCH_MANDATE_AFRICA, ...FRENCH_INDOCHINA, 44, 92], 4),
      // British Empire & Middle East / African Mandates
      ...mergeMany(
        [43, 45, 46, 49, 56, 70, 82, 91, ...BRITISH_AFRICA_CORE, 109, 134, 154],
        5
      ),
      { sourceId: 101, targetId: 100 }, // South-West Africa -> South Africa
      { sourceId: 68, targetId: 69 },   // Papua -> Australia
      ...mergeMany([106, 110, 111], 1), // Belgian Congo + Ruanda-Urundi
      ...mergeMany([107, 112], 17),     // Portuguese Angola & Mozambique
      ...mergeMany([66, 90], 2),        // Dutch East Indies + Suriname
      ...mergeMany([120, 126, 127], 11),// Italian Libya, Eritrea, Somalia
      { sourceId: 140, targetId: 13 },  // Spanish Sahara
      ...mergeMany([59, 60, 64], 61),   // Japanese Korea & Taiwan
      ...mergeMany([65, 155], 77),      // US Philippines & Puerto Rico
      ...mergeMany([149, 150], 147),    // Danish Iceland & Greenland
    ],
    countryNames: {
      35: 'Soviet Union',
      0: 'Weimar Germany',
      8: 'Czechoslovakia',
      19: 'Kingdom of Yugoslavia',
      4: 'French Republic',
      5: 'British Empire',
      52: 'British Raj',
      58: 'Republic of China',
      24: 'Turkish Republic',
      61: 'Empire of Japan',
    },
    countryColors: {
      35: [178, 52, 52],
      0: [115, 128, 142],
      4: [54, 122, 214],
      5: [212, 72, 94],
    },
    alliances: [
      { id: 'LEAGUE_ENTENTE', name: 'Western Entente', colorRgb: [62, 134, 232], memberIds: [4, 5, 1, 7, 8, 14, 19] },
      { id: 'COMINTERN', name: 'Comintern', colorRgb: [216, 56, 56], memberIds: [35, 57] },
      { id: 'COMMONWEALTH', name: 'Commonwealth', colorRgb: [222, 86, 108], memberIds: [78, 69, 67, 52, 100] },
    ],
    historicalWars: [[24, 23]],
    ideologies: {
      35: CwIdeology.Communist,
      11: CwIdeology.Fascist,
      0: CwIdeology.Democratic,
      4: CwIdeology.Democratic,
      5: CwIdeology.Democratic,
      77: CwIdeology.Democratic,
      61: CwIdeology.Monarchist,
    },
    powerOverrides: {
      77: { gdpMult: 1.05, milMult: 0.95 },
      5: { gdpMult: 1.45, milMult: 1.45 },
      4: { gdpMult: 1.35, milMult: 1.4 },
      35: { gdpMult: 1.15, milMult: 1.35 },
      0: { gdpMult: 0.85, milMult: 0.75 },
    },
  },

  '1940': {
    id: '1940',
    year: 1940,
    startDateIso: '1940-05-10',
    title: 'Total War',
    eraTag: '1940 · World War II',
    summary:
      'Armored spearheads clash across Europe while colonial empires mobilize global manpower across Africa, the Mediterranean, and the Pacific.',
    featuredCountryIds: [0, 35, 5, 77, 4, 11, 61, 58, 7],
    nuclearEnabledAtStart: false,
    nuclearPowers: [],
    economyScale: 0.58,
    armorEraRatio: 0.72,
    territoryMergers: [
      ...mergeMany([...USSR_CORE_REPUBLICS, ...USSR_1940_BALTICS_MOLD], 35),
      { sourceId: 9, targetId: 0 },     // Anschluss (Austria)
      { sourceId: 8, targetId: 0 },     // Bohemia-Moravia
      { sourceId: 3, targetId: 0 },     // Occupied Denmark (Weserubung)
      ...mergeMany(YUGOSLAVIA_PARTS, 19),
      ...mergeMany(RAJ_PARTS, 52),
      // Vichy French Empire (North & West Africa, Madagascar, Indochina, Syria)
      ...mergeMany(
        [114, 115, 117, 119, 121, 137, 138, 139, 142, 143, 145, 146, 44, 62, 63, 72],
        156
      ),
      // Free France Overseas Strongholds (Equatorial Africa, Djibouti, Guiana)
      ...mergeMany([122, 128, 130, 131, 132, 133, 136, 92], 4),
      // British Empire
      ...mergeMany(
        [45, 46, 49, 56, 70, 82, 91, ...BRITISH_AFRICA_CORE, 109, 134, 154],
        5
      ),
      { sourceId: 101, targetId: 100 },
      { sourceId: 68, targetId: 69 },
      ...mergeMany([106, 110, 111], 1),
      ...mergeMany([107, 112], 17),
      ...mergeMany([66, 90], 2),
      // Kingdom of Italy (Libya, Italian East Africa = Ethiopia + Eritrea + Somalia, Albania)
      ...mergeMany([20, 120, 125, 126, 127], 11),
      { sourceId: 140, targetId: 13 },
      ...mergeMany([59, 60, 64], 61),   // Japan (Korea + Taiwan)
      ...mergeMany([65, 155], 77),      // US Philippines & Puerto Rico
      ...mergeMany([149, 150], 147),
    ],
    countryNames: {
      0: 'German Reich',
      35: 'Soviet Union',
      4: 'Free France',
      156: 'Vichy France',
      5: 'United Kingdom',
      11: 'Kingdom of Italy',
      61: 'Empire of Japan',
      19: 'Yugoslavia',
      52: 'British Raj',
      58: 'Nationalist China',
    },
    countryColors: {
      0: [82, 92, 102],
      35: [192, 46, 46],
      4: [54, 122, 214],
      156: [104, 134, 178],
      5: [212, 72, 94],
      11: [84, 152, 86],
      61: [214, 128, 86],
    },
    alliances: [
      { id: 'AXIS', name: 'Axis Powers', colorRgb: [132, 92, 84], memberIds: [0, 11, 10, 16, 14, 22, 61] },
      {
        id: 'ALLIES',
        name: 'Allied Powers',
        colorRgb: [56, 136, 245],
        memberIds: [5, 4, 78, 69, 67, 100, 52, 48, 7, 1, 2, 34, 23],
      },
      { id: 'COMINTERN', name: 'Comintern', colorRgb: [215, 52, 52], memberIds: [35, 57] },
    ],
    historicalWars: [
      [0, 4],
      [0, 5],
      [0, 7],
      [0, 1],
      [0, 2],
      [61, 58],
    ],
    startingGuarantees: [
      [5, 7],   // UK -> Poland
      [4, 7],   // Free France -> Poland
      [0, 156], // German Reich Armistice Oversight -> Vichy France
      [5, 23],  // UK -> Greece
      [77, 89], // Monroe Doctrine -> Brazil
    ],
    startingEmbargoes: [
      [5, 0],
      [4, 0],
      [77, 61],
    ],
    ideologies: {
      0: CwIdeology.Fascist,
      11: CwIdeology.Fascist,
      61: CwIdeology.Fascist,
      156: CwIdeology.Fascist,
      35: CwIdeology.Communist,
      4: CwIdeology.Democratic,
      5: CwIdeology.Democratic,
      77: CwIdeology.Democratic,
    },
    powerOverrides: {
      0: { gdpMult: 1.5, milMult: 1.72, combatBonus: 0.22 },
      35: { gdpMult: 1.35, milMult: 1.6, combatBonus: 0.1 },
      77: { gdpMult: 1.2, milMult: 1.35, combatBonus: 0.1 },
      5: { gdpMult: 1.4, milMult: 1.45, combatBonus: 0.1 },
      4: { gdpMult: 1.0, milMult: 1.15 },
      156: { gdpMult: 0.9, milMult: 0.85 },
      61: { gdpMult: 1.25, milMult: 1.4, combatBonus: 0.1 },
    },
  },

  '1955': {
    id: '1955',
    year: 1955,
    startDateIso: '1955-05-14',
    title: 'Iron Curtain',
    eraTag: '1955 · Cold War Peak',
    summary:
      'NATO and the Warsaw Pact stand across a divided Europe while decolonization reshapes Asia and the final decades of European rule in Africa.',
    featuredCountryIds: [77, 35, 58, 5, 4, 0, 52, 48, 61],
    nuclearEnabledAtStart: true,
    nuclearPowers: [77, 35, 5],
    economyScale: 0.68,
    armorEraRatio: 0.88,
    territoryMergers: [
      ...mergeMany([...USSR_CORE_REPUBLICS, ...USSR_1940_BALTICS_MOLD], 35),
      ...mergeMany(YUGOSLAVIA_PARTS, 19),
      { sourceId: 10, targetId: 8 },     // Czechoslovakia
      { sourceId: 74, targetId: 51 },    // East Pakistan -> Pakistan until 1971
      // French Union Africa (prior to 1956-60 decolonization)
      ...mergeMany([...FRENCH_AFRICA_WEST_EQ, ...FRENCH_MANDATE_AFRICA, 92], 4),
      // British African & Gulf territories (Ghana 1957, Nigeria 1960, Kenya 1963, Malaya 1957)
      ...mergeMany(
        [49, 56, 70, 82, 91, ...BRITISH_AFRICA_CORE, 109, 134, 154],
        5
      ),
      { sourceId: 101, targetId: 100 },
      { sourceId: 68, targetId: 69 },
      ...mergeMany([106, 110, 111], 1),
      ...mergeMany([107, 112], 17),
      { sourceId: 90, targetId: 2 },
      { sourceId: 140, targetId: 13 },
      { sourceId: 150, targetId: 147 },
    ],
    countryNames: {
      35: 'Soviet Union',
      0: 'West Germany',
      8: 'Czechoslovakia',
      19: 'Yugoslavia',
      58: "People's China",
      5: 'United Kingdom',
    },
    countryColors: {
      35: [196, 48, 48],
      4: [54, 122, 214],
      5: [212, 72, 94],
    },
    alliances: [
      { id: 'NATO', name: 'NATO', colorRgb: [56, 130, 246], memberIds: [77, 78, 5, 4, 0, 11, 1, 2, 3, 17, 34, 147, 149, 23, 24] },
      { id: 'WARSAW', name: 'Warsaw Pact', colorRgb: [215, 54, 54], memberIds: [35, 7, 8, 16, 14, 22, 20] },
      { id: 'NON_ALIGNED', name: 'Non-Aligned Bloc', colorRgb: [34, 184, 140], memberIds: [52, 48, 66, 19] },
    ],
    historicalWars: [],
    startingGuarantees: [
      [77, 60], // USA -> South Korea
      [77, 61], // USA -> Japan
      [77, 64], // USA -> Taiwan
      [77, 65], // USA -> Philippines
      [35, 59], // USSR -> North Korea
    ],
    startingEmbargoes: [
      [77, 58],
      [77, 59],
      [77, 35],
      [35, 77],
    ],
    ideologies: {
      35: CwIdeology.Communist,
      58: CwIdeology.Communist,
      7: CwIdeology.Communist,
      8: CwIdeology.Communist,
      59: CwIdeology.Communist,
      63: CwIdeology.Communist,
      19: CwIdeology.Communist,
      77: CwIdeology.Democratic,
      5: CwIdeology.Democratic,
      4: CwIdeology.Democratic,
      0: CwIdeology.Democratic,
    },
    powerOverrides: {
      77: { gdpMult: 1.15, milMult: 1.2 },
      35: { gdpMult: 1.3, milMult: 1.35, combatBonus: 0.1 },
    },
  },

  '1980': {
    id: '1980',
    year: 1980,
    startDateIso: '1980-01-01',
    title: 'Bipolar Brinkmanship',
    eraTag: '1980 · Late Cold War',
    summary:
      'Strategic missile silos stand on hair-trigger alert across Europe and Asia as proxy wars erupt in the Middle East and Central Asia.',
    featuredCountryIds: [77, 35, 58, 5, 4, 0, 41, 43, 52],
    nuclearEnabledAtStart: true,
    nuclearPowers: [77, 35, 58, 4, 5, 46, 52],
    economyScale: 0.84,
    armorEraRatio: 0.96,
    territoryMergers: [
      ...mergeMany([...USSR_CORE_REPUBLICS, ...USSR_1940_BALTICS_MOLD], 35),
      ...mergeMany(YUGOSLAVIA_PARTS, 19),
      { sourceId: 10, targetId: 8 },     // Czechoslovakia
      { sourceId: 101, targetId: 100 },  // Namibia administered by South Africa until 1990
      { sourceId: 92, targetId: 4 },     // French Guiana
      { sourceId: 150, targetId: 147 },  // Greenland
      { sourceId: 140, targetId: 115 },  // Western Sahara
    ],
    countryNames: {
      35: 'Soviet Union',
      0: 'West Germany',
      8: 'Czechoslovakia',
      19: 'Yugoslavia',
    },
    countryColors: {
      35: [196, 48, 48],
    },
    alliances: [
      { id: 'NATO', name: 'NATO', colorRgb: [56, 130, 246], memberIds: [77, 78, 5, 4, 0, 11, 1, 2, 3, 17, 34, 147, 149, 23, 24] },
      { id: 'WARSAW', name: 'Warsaw Pact', colorRgb: [215, 54, 54], memberIds: [35, 7, 8, 16, 14, 22] },
    ],
    historicalWars: [
      [43, 41], // Iran-Iraq War
      [35, 50], // Soviet-Afghan intervention
    ],
    startingGuarantees: [
      [77, 60], // USA -> South Korea
      [77, 61], // USA -> Japan
      [77, 46], // USA -> Israel
      [77, 47], // USA -> Saudi Arabia
      [35, 44], // USSR -> Syria
      [35, 59], // USSR -> North Korea
    ],
    startingEmbargoes: [
      [77, 41],
      [77, 151],
      [77, 59],
      [35, 77],
    ],
    ideologies: {
      35: CwIdeology.Communist,
      58: CwIdeology.Communist,
      59: CwIdeology.Communist,
      63: CwIdeology.Communist,
      7: CwIdeology.Communist,
      8: CwIdeology.Communist,
    },
    powerOverrides: {
      35: { gdpMult: 1.2, milMult: 1.3 },
    },
  },

  '2026': {
    id: '2026',
    year: 2026,
    startDateIso: '2026-01-01',
    title: 'Multipolar Flashpoints',
    eraTag: '2026 · Modern Era',
    summary:
      'Command modern combined-arms forces, cyber-intelligence agencies, missile defense grids, and strategic alliances across 152 sovereign nations.',
    featuredCountryIds: [77, 35, 58, 0, 4, 5, 52, 61, 89],
    nuclearEnabledAtStart: true,
    nuclearPowers: [77, 35, 58, 4, 5, 52, 51, 46, 59],
    economyScale: 1.0,
    armorEraRatio: 1.0,
    territoryMergers: [],
    countryNames: {},
    countryColors: {},
    alliances: [
      {
        id: 'NATO',
        name: 'NATO',
        colorRgb: [56, 130, 246],
        memberIds: [20, 1, 22, 78, 18, 8, 147, 31, 32, 4, 0, 23, 16, 149, 11, 30, 29, 3, 21, 2, 34, 7, 17, 14, 25, 13, 33, 24, 5, 77],
      },
      {
        id: 'CSTO',
        name: 'CSTO',
        colorRgb: [220, 62, 62],
        memberIds: [35, 28, 42, 36, 53, 54],
      },
    ],
    historicalWars: [[35, 26]],
    startingGuarantees: [
      [77, 60], // USA -> South Korea
      [77, 61], // USA -> Japan
      [77, 64], // USA -> Taiwan
      [77, 65], // USA -> Philippines
      [77, 46], // USA -> Israel
      [58, 59], // China -> North Korea
      [24, 39], // Turkey -> Azerbaijan
    ],
    startingEmbargoes: [
      [35, 4],  // Russia -> France
      [35, 5],  // Russia -> UK
      [35, 0],  // Russia -> Germany
      [35, 77], // Russia -> USA
      [35, 7],  // Russia -> Poland
      [4, 35],  // France -> Russia
      [0, 35],  // Germany -> Russia
      [5, 35],  // UK -> Russia
      [77, 35], // USA -> Russia
      [77, 41], // USA -> Iran
      [77, 59], // USA -> North Korea
      [77, 28], // USA -> Belarus
    ],
    ideologies: {
      58: CwIdeology.Communist,
      59: CwIdeology.Communist,
      63: CwIdeology.Communist,
      62: CwIdeology.Communist,
      35: CwIdeology.Neutrality,
      41: CwIdeology.Neutrality,
      28: CwIdeology.Neutrality,
      47: CwIdeology.Monarchist,
    },
    powerOverrides: {},
  },
};

export const SCENARIO_LIST: ScenarioDefinition[] = [
  SCENARIOS['1890'],
  SCENARIOS['1922'],
  SCENARIOS['1940'],
  SCENARIOS['1955'],
  SCENARIOS['1980'],
  SCENARIOS['2026'],
];
