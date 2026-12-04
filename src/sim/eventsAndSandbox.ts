// ============================================================================
// eventsAndSandbox.ts — Emergent Crisis Event Engine, Custom Mod & Scenario
// Builder, Preset Alternate History Scenarios, and Sandbox God Mode Helpers.
// Pure deterministic simulation module (runs in Node tests & Browser).
// ============================================================================

import { LEONIDA_ALLIANCES, LEONIDA_FACTIONS } from './leonidaMapData';
import {
  CountryRecord,
  CrisisEvent,
  CustomModScenarioConfig,
  CwIdeology,
  MapPresetId,
  ScenarioId,
  StoryThemeId,
  UiThemeId,
} from './types';

function mergeList(sources: number[], targetId: number): Array<{ sourceId: number; targetId: number }> {
  return sources.map((sourceId) => ({ sourceId, targetId }));
}

const VALID_STORY_THEMES = new Set<StoryThemeId>([
  'seven_hour_war',
  'cod_mw',
  'tno',
  'tfr',
  'kaiserreich',
  'ussr_1995',
  'leonida',
]);

export interface ModPresetTemplate {
  id: string;
  name: string;
  tagline: string;
  config: CustomModScenarioConfig;
}

export const MOD_PRESET_TEMPLATES: ModPresetTemplate[] = [
  {
    id: 'preset_gta6_leonida',
    name: 'GTA 6: State of Leonida',
    tagline: 'Playable Leonida map (Vice-Dale, Leonard, Kelly, Hamlet, Mariana & Gator Keys) — Police vs Gangs & Cartels.',
    config: {
      id: 'mod_gta6_leonida',
      name: 'GTA 6: State of Leonida',
      author: 'Vice Cartography',
      baseScenarioId: '2026',
      mapPreset: 'leonida',
      customYear: 2026,
      initialWorldTension: 72,
      economyScaleMult: 1.2,
      aiAggression: 'aggressive',
      sandboxEnabled: false,
      instantBuild: false,
      instantResearch: false,
      storyTheme: 'leonida',
      territoryMergers: [],
      countryOverrides: LEONIDA_FACTIONS.map((f) => ({
        countryId: f.id,
        name: f.name,
        colorRgb: f.colorRgb,
        ideology: f.ideology,
        milMult: f.milMult,
        warSupport: f.role === 'police' ? 82 : 90,
      })),
      startingWars: [
        [0, 1],  // VCPD vs Vice Beach Syndicate
        [0, 9],  // VCPD vs Little Cuba Crews
        [10, 5], // State Troopers vs Port Gellhorn Outlaws
      ],
      startingGuarantees: [
        [11, 0], // FIB guarantees VCPD
        [10, 2], // State Troopers guarantee Leonard Sheriff
        [1, 8],  // Vice Syndicate guarantees Gator Keys
      ],
      startingEmbargoes: [
        [0, 1],
        [0, 8],
        [11, 5],
        [11, 6],
      ],
      customAlliances: LEONIDA_ALLIANCES,
    },
  },
  {
    id: 'preset_kaiserreich_1936',
    name: 'Kaiserreich (1936): Germany Won WWI',
    tagline: 'Reichspakt & Mittelafrika vs Third Internationale syndicalists, Danubian Empire, Entente Exiles, and Savinkov Russia.',
    config: {
      id: 'mod_kaiserreich_1936',
      name: 'Kaiserreich (1936): Germany Won WWI',
      author: 'Weltkrieg Archive',
      baseScenarioId: '1922',
      customYear: 1936,
      initialWorldTension: 54,
      economyScaleMult: 1.25,
      aiAggression: 'aggressive',
      sandboxEnabled: false,
      instantBuild: false,
      instantResearch: false,
      storyTheme: 'kaiserreich',
      territoryMergers: [
        // German Empire + Mittelafrika + German East Asia (Malaya/PNG)
        ...mergeList([101, 106, 109, 110, 111, 129, 130, 131, 132, 133, 135, 136, 144, 70, 68], 0),
        // United Baltic Duchy (Latvia + Estonia + Lithuania)
        ...mergeList([29, 31], 30),
        // Austria-Hungary / Danubian Federation (Austria + Hungary + Bohemia/Slovakia + Croatia + Bosnia + Slovenia)
        ...mergeList([16, 8, 10, 18, 15, 25], 9),
        // Russian State (Russia + Central Asia)
        ...mergeList([36, 37, 38, 53, 54], 35),
        // Ottoman Empire (Anatolia + Levant + Iraq + Palestine/Jordan)
        ...mergeList([43, 44, 45, 46], 24),
        // National France (French Exiles in North/West Africa)
        ...mergeList([114, 117, 121, 122, 138, 139, 142, 143, 145], 119),
        // Australasia Confederation (Australia + New Zealand)
        { sourceId: 67, targetId: 69 },
        // British Raj / Dominion of India
        ...mergeList([51, 73, 74], 52),
        // Empire of Japan (Korea + Taiwan)
        ...mergeList([59, 60, 64], 61),
      ],
      countryOverrides: [
        { countryId: 0, name: 'German Empire', colorRgb: [94, 108, 124], ideology: CwIdeology.Monarchist, milMult: 1.75, gdpMult: 1.7, stability: 78, warSupport: 70 },
        { countryId: 9, name: 'Austria-Hungary', colorRgb: [217, 174, 88], ideology: CwIdeology.Monarchist, milMult: 1.35, gdpMult: 1.3 },
        { countryId: 30, name: 'United Baltic Duchy', colorRgb: [130, 142, 156], ideology: CwIdeology.Monarchist, milMult: 1.05 },
        { countryId: 26, name: 'Ukrainian State', colorRgb: [165, 180, 120], ideology: CwIdeology.Neutrality, milMult: 1.15 },
        { countryId: 28, name: 'White Ruthenia', colorRgb: [148, 163, 184], ideology: CwIdeology.Monarchist, milMult: 0.95 },
        { countryId: 7, name: 'Kingdom of Poland', colorRgb: [219, 138, 150], ideology: CwIdeology.Monarchist, milMult: 1.05 },
        { countryId: 1, name: 'Flanders-Wallonia', colorRgb: [190, 150, 90], ideology: CwIdeology.Monarchist },
        { countryId: 4, name: 'Commune of France', colorRgb: [214, 42, 42], ideology: CwIdeology.Communist, milMult: 1.5, gdpMult: 1.35, warSupport: 86 },
        { countryId: 5, name: 'Union of Britain', colorRgb: [228, 64, 64], ideology: CwIdeology.Communist, milMult: 1.45, gdpMult: 1.3, warSupport: 82 },
        { countryId: 11, name: 'Socialist Republic of Italy', colorRgb: [196, 56, 56], ideology: CwIdeology.Communist, milMult: 1.2 },
        { countryId: 78, name: 'Dominion of Canada', colorRgb: [212, 72, 94], ideology: CwIdeology.Monarchist, milMult: 1.35, gdpMult: 1.35, warSupport: 78 },
        { countryId: 119, name: 'National France (Exiles)', colorRgb: [56, 118, 210], ideology: CwIdeology.Neutrality, milMult: 1.25, warSupport: 80 },
        { countryId: 35, name: 'Russian State', colorRgb: [46, 138, 72], ideology: CwIdeology.Fascist, milMult: 1.6, gdpMult: 1.4, warSupport: 84 },
        { countryId: 24, name: 'Ottoman Empire', colorRgb: [176, 134, 84], ideology: CwIdeology.Monarchist, milMult: 1.25 },
        { countryId: 77, name: 'United States of America', colorRgb: [59, 130, 246], ideology: CwIdeology.Democratic, stability: 44, gdpMult: 1.15 },
      ],
      startingWars: [],
      startingPuppets: [
        { puppetId: 30, masterId: 0 }, // United Baltic Duchy
        { puppetId: 28, masterId: 0 }, // White Ruthenia
        { puppetId: 26, masterId: 0 }, // Ukrainian State
        { puppetId: 7, masterId: 0 },  // Kingdom of Poland
        { puppetId: 1, masterId: 0 },  // Flanders-Wallonia
      ],
      startingGuarantees: [
        [0, 26],
        [0, 28],
        [0, 7],
        [0, 30],
        [78, 119],
        [4, 11],
      ],
      startingEmbargoes: [
        [0, 4],
        [0, 5],
        [4, 0],
        [5, 0],
        [78, 5],
        [119, 4],
      ],
      customAlliances: [
        { id: 'KR_REICHSPAKT', name: 'Reichspakt', colorRgb: [100, 116, 139], memberIds: [0, 30, 28, 26, 7, 1, 32, 39, 40] },
        { id: 'KR_DONAU', name: 'Donau-Adriabund', colorRgb: [217, 174, 88], memberIds: [9] },
        { id: 'KR_INTERNATIONALE', name: 'Third Internationale', colorRgb: [220, 38, 38], memberIds: [4, 5, 11] },
        { id: 'KR_ENTENTE', name: 'Entente', colorRgb: [59, 130, 246], memberIds: [78, 119, 69, 52, 17, 100] },
        { id: 'KR_MOSCOW_ACCORD', name: 'Moscow Accord', colorRgb: [46, 138, 72], memberIds: [35, 19, 14] },
      ],
    },
  },
  {
    id: 'preset_tno_1962',
    name: 'The New Order (1962): Last Days of Europe',
    tagline: 'Einheitspakt & SS-Burgundy vs Triumvirate, OFN, Co-Prosperity Sphere, and shattered Russian warlords.',
    config: {
      id: 'mod_tno_1962',
      name: 'The New Order (1962): Last Days of Europe',
      author: 'Ordenstaat Desk',
      baseScenarioId: '1955',
      customYear: 1962,
      initialWorldTension: 84,
      economyScaleMult: 1.28,
      aiAggression: 'aggressive',
      sandboxEnabled: false,
      instantBuild: false,
      instantResearch: false,
      preferredUiTheme: 'tno',
      storyTheme: 'tno',
      territoryMergers: [
        // Greater Germanic Reich direct core (Germany + Austria + Bohemia-Moravia + Slovenia)
        ...mergeList([9, 8, 25], 0),
        // Reichskommissariat Ostland (Latvia + Lithuania + Estonia + Belarus)
        ...mergeList([29, 31, 28], 30),
        // Reichskommissariat Ukraine (+ Moldova / Transnistria)
        ...mergeList([27], 26),
        // Reichskommissariat Kaukasien (Georgia + Azerbaijan + Armenia)
        ...mergeList([39, 42], 40),
        // Italian Empire (Italy + Libya + East Africa + Albania + Montenegro + Greece)
        ...mergeList([120, 125, 126, 127, 20, 21, 23], 11),
        // Iberian Union (Spain + Portugal)
        ...mergeList([17], 13),
        // Greater Turkish Republic (+ Levant / Syria)
        ...mergeList([44], 24),
        // Empire of Japan (Home Islands + Korea + Taiwan)
        ...mergeList([59, 60, 64], 61),
        // Azad Hind / partitioned India
        ...mergeList([74], 52),
        // Danish-Norwegian North Atlantic
        ...mergeList([150], 77), // OFN Greenland administration
      ],
      countryOverrides: [
        { countryId: 0, name: 'Greater Germanic Reich', colorRgb: [68, 78, 92], ideology: CwIdeology.Fascist, milMult: 1.9, gdpMult: 1.8, stability: 48, warSupport: 78, nuclearWarheads: 16 },
        { countryId: 1, name: 'SS-Ordenstaat Burgund', colorRgb: [48, 24, 62], ideology: CwIdeology.Fascist, milMult: 1.5, stability: 65, warSupport: 98, nuclearWarheads: 4 },
        { countryId: 30, name: 'RK Ostland', colorRgb: [108, 96, 82], ideology: CwIdeology.Fascist, milMult: 1.1 },
        { countryId: 26, name: 'RK Ukraine', colorRgb: [128, 114, 88], ideology: CwIdeology.Fascist, milMult: 1.15 },
        { countryId: 40, name: 'RK Kaukasien', colorRgb: [96, 84, 78], ideology: CwIdeology.Fascist },
        { countryId: 7, name: 'Generalgouvernement', colorRgb: [104, 108, 116], ideology: CwIdeology.Fascist },
        { countryId: 34, name: 'RK Norwegen', colorRgb: [92, 104, 122], ideology: CwIdeology.Fascist },
        { countryId: 2, name: 'RK Niederlande', colorRgb: [112, 118, 126], ideology: CwIdeology.Fascist },
        { countryId: 4, name: 'French State', colorRgb: [56, 92, 152], ideology: CwIdeology.Neutrality, milMult: 1.05 },
        { countryId: 5, name: 'Kingdom of England (Collab)', colorRgb: [184, 72, 86], ideology: CwIdeology.Neutrality, milMult: 1.1 },
        { countryId: 11, name: 'Italian Empire', colorRgb: [38, 148, 72], ideology: CwIdeology.Fascist, milMult: 1.45, gdpMult: 1.4, stability: 72 },
        { countryId: 13, name: 'Iberian Union', colorRgb: [196, 148, 62], ideology: CwIdeology.Fascist, milMult: 1.2 },
        { countryId: 61, name: 'Empire of Japan', colorRgb: [224, 168, 38], ideology: CwIdeology.Fascist, milMult: 1.75, gdpMult: 1.65, nuclearWarheads: 12 },
        { countryId: 58, name: 'Reorganized Rep. of China', colorRgb: [232, 194, 76], ideology: CwIdeology.Neutrality, milMult: 1.35, gdpMult: 1.35 },
        { countryId: 77, name: 'United States of America (OFN)', colorRgb: [37, 99, 235], ideology: CwIdeology.Democratic, milMult: 1.75, gdpMult: 1.7, nuclearWarheads: 18 },
        { countryId: 35, name: 'West Russian Revolutionary Front', colorRgb: [185, 28, 28], ideology: CwIdeology.Communist, milMult: 1.2, gdpMult: 0.75, warSupport: 94 },
        { countryId: 36, name: 'Central Siberian Republic', colorRgb: [56, 168, 142], ideology: CwIdeology.Democratic, milMult: 0.95 },
      ],
      startingWars: [],
      startingPuppets: [
        { puppetId: 30, masterId: 0 }, // RK Ostland
        { puppetId: 26, masterId: 0 }, // RK Ukraine
        { puppetId: 40, masterId: 0 }, // RK Kaukasien
        { puppetId: 7, masterId: 0 },  // Generalgouvernement
        { puppetId: 34, masterId: 0 }, // RK Norwegen
        { puppetId: 2, masterId: 0 },  // RK Niederlande
        { puppetId: 1, masterId: 0 },  // SS-Burgund nominally Pakt-aligned
        { puppetId: 58, masterId: 61 }, // Nanjing China Sphere subject
      ],
      startingGuarantees: [
        [77, 78],
        [77, 69],
        [77, 67],
        [77, 149],
        [77, 100], // South Africa
        [0, 30],
        [0, 26],
        [61, 58],
      ],
      startingEmbargoes: [
        [0, 77],
        [77, 0],
        [77, 61],
        [61, 77],
        [0, 35],
        [35, 0],
        [1, 77],
      ],
      customAlliances: [
        { id: 'TNO_PAKT', name: 'Einheitspakt', colorRgb: [82, 94, 110], memberIds: [0, 1, 2, 7, 14, 16, 22, 26, 30, 34, 40, 147, 5] },
        { id: 'TNO_TRIUMVIRATE', name: 'The Triumvirate', colorRgb: [38, 148, 72], memberIds: [11, 13, 24, 48] },
        { id: 'TNO_OFN', name: 'Organization of Free Nations', colorRgb: [37, 99, 235], memberIds: [77, 78, 69, 67, 149, 100] },
        { id: 'TNO_SPHERE', name: 'Co-Prosperity Sphere', colorRgb: [224, 168, 38], memberIds: [61, 58, 63, 62, 72, 65, 66, 71, 73] },
      ],
    },
  },
  {
    id: 'preset_ussr_cold_war_1995',
    name: 'Red Dawn Victory (1995): USSR Won Cold War',
    tagline: 'Unbroken USSR & expanded Warsaw Pact rule Eurasia while Fortress America defends the Atlantic remnant.',
    config: {
      id: 'mod_ussr_cold_war_1995',
      name: 'Red Dawn Victory (1995): USSR Won Cold War',
      author: 'Gosplan Archive',
      baseScenarioId: '1980',
      customYear: 1995,
      initialWorldTension: 76,
      economyScaleMult: 1.3,
      aiAggression: 'aggressive',
      sandboxEnabled: false,
      instantBuild: false,
      instantResearch: false,
      preferredUiTheme: 'md',
      storyTheme: 'ussr_1995',
      territoryMergers: [
        // Full intact USSR (Russia + Ukraine + Belarus + Caucasus + Central Asia + Baltics + Moldova)
        ...mergeList([26, 28, 36, 37, 38, 39, 40, 42, 53, 54, 27, 29, 30, 31], 35),
        // Yugoslavia intact
        ...mergeList([15, 18, 21, 25], 19),
        // Czechoslovakia intact
        { sourceId: 10, targetId: 8 },
        // Red Germany (GDR absorbed West Germany)
        { sourceId: 9, targetId: 0 },
      ],
      countryOverrides: [
        { countryId: 35, name: 'Union of Soviet Socialist Republics', colorRgb: [185, 28, 28], ideology: CwIdeology.Communist, milMult: 1.95, gdpMult: 1.75, stability: 86, warSupport: 86, nuclearWarheads: 22 },
        { countryId: 0, name: 'German People’s Republic', colorRgb: [212, 52, 52], ideology: CwIdeology.Communist, milMult: 1.45, gdpMult: 1.4 },
        { countryId: 4, name: 'French Socialist Republic', colorRgb: [224, 62, 62], ideology: CwIdeology.Communist, milMult: 1.3, gdpMult: 1.25 },
        { countryId: 58, name: 'People’s Republic of China', colorRgb: [217, 119, 6], ideology: CwIdeology.Communist, milMult: 1.55, gdpMult: 1.5, nuclearWarheads: 12 },
        { countryId: 77, name: 'United States (Fortress America)', colorRgb: [59, 130, 246], ideology: CwIdeology.Democratic, milMult: 1.4, gdpMult: 1.25, stability: 54, nuclearWarheads: 16 },
      ],
      startingWars: [],
      startingPuppets: [
        { puppetId: 0, masterId: 35 },
        { puppetId: 7, masterId: 35 },
        { puppetId: 8, masterId: 35 },
        { puppetId: 16, masterId: 35 },
        { puppetId: 14, masterId: 35 },
        { puppetId: 22, masterId: 35 },
      ],
      startingGuarantees: [
        [35, 151], // USSR -> Cuba
        [35, 59],  // USSR -> DPRK
        [77, 78],  // USA -> Canada
        [77, 5],   // USA -> UK
        [77, 61],  // USA -> Japan
        [77, 60],  // USA -> South Korea
      ],
      startingEmbargoes: [
        [35, 77],
        [77, 35],
        [0, 77],
        [77, 0],
        [35, 5],
      ],
      customAlliances: [
        { id: 'USSR_COMINTERN', name: 'Global Warsaw Pact', colorRgb: [220, 38, 38], memberIds: [35, 0, 7, 8, 16, 14, 22, 4, 19, 58, 59, 63, 44, 48, 151] },
        { id: 'USSR_ATLANTIC_REMNANT', name: 'Atlantic Defense Remnant', colorRgb: [59, 130, 246], memberIds: [77, 78, 5, 69, 61, 60] },
      ],
    },
  },
  {
    id: 'preset_the_fire_rises_2026',
    name: 'The Fire Rises (2026): Global Escalation',
    tagline: 'NATO vs CSTO in Europe, Taiwan Strait & PDTO vs China in the Pacific, Middle East flame & US instability.',
    config: {
      id: 'mod_the_fire_rises_2026',
      name: 'The Fire Rises (2026): Global Escalation',
      author: 'TFR Operations',
      baseScenarioId: '2026',
      customYear: 2026,
      initialWorldTension: 90,
      economyScaleMult: 1.3,
      aiAggression: 'chaotic',
      sandboxEnabled: false,
      instantBuild: false,
      instantResearch: false,
      preferredUiTheme: 'tfr',
      storyTheme: 'tfr',
      territoryMergers: [],
      countryOverrides: [
        { countryId: 77, name: 'United States (Crisis)', ideology: CwIdeology.Democratic, milMult: 1.45, stability: 34, warSupport: 82, nuclearWarheads: 16 },
        { countryId: 35, name: 'Russian Federation', ideology: CwIdeology.Fascist, milMult: 1.6, warSupport: 90, nuclearWarheads: 16 },
        { countryId: 58, name: 'People’s Republic of China', ideology: CwIdeology.Communist, milMult: 1.6, warSupport: 86, nuclearWarheads: 14 },
        { countryId: 41, name: 'Iran (Axis of Resistance)', ideology: CwIdeology.Neutrality, milMult: 1.35, warSupport: 88 },
        { countryId: 0, name: 'Germany (EU Defense)', ideology: CwIdeology.Democratic, milMult: 1.35, warSupport: 74 },
      ],
      startingWars: [
        [35, 26], // Russia-Ukraine War
        [46, 41], // Israel-Iran War
        [58, 64], // Taiwan Strait War
      ],
      startingGuarantees: [
        [77, 64], // USA -> Taiwan
        [77, 60], // USA -> South Korea
        [77, 61], // USA -> Japan
        [77, 46], // USA -> Israel
        [58, 59], // PRC -> DPRK
      ],
      startingEmbargoes: [
        [35, 4],
        [35, 0],
        [35, 5],
        [35, 77],
        [77, 35],
        [77, 58],
        [77, 41],
        [4, 35],
      ],
      customAlliances: [
        { id: 'TFR_NATO', name: 'NATO', colorRgb: [56, 130, 246], memberIds: [77, 78, 5, 4, 0, 7, 11, 13, 14, 24, 32, 33, 34, 2, 1, 8, 22, 23, 29, 30, 31] },
        { id: 'TFR_CSTO', name: 'CSTO', colorRgb: [220, 62, 62], memberIds: [35, 28, 36, 42, 53, 54] },
        { id: 'TFR_PDTO', name: 'PDTO (Pacific Treaty)', colorRgb: [14, 165, 233], memberIds: [61, 60, 64, 69, 65] },
        { id: 'TFR_EADI', name: 'EADI Coalition', colorRgb: [234, 88, 12], memberIds: [58, 59, 51, 73] },
      ],
    },
  },
  {
    id: 'preset_cod_mw',
    name: 'COD: Modern Warfare (WW3: 2016)',
    tagline: 'Makarov’s Ultranationalist Russia invades USA, Germany, France & UK while USMC battles Al-Asad’s OpFor.',
    config: {
      id: 'mod_cod_mw',
      name: 'COD: Modern Warfare (WW3: 2016)',
      author: 'Task Force 141 Ops',
      baseScenarioId: '2026',
      customYear: 2016,
      initialWorldTension: 96,
      economyScaleMult: 1.35,
      aiAggression: 'chaotic',
      sandboxEnabled: false,
      instantBuild: false,
      instantResearch: false,
      storyTheme: 'cod_mw',
      territoryMergers: [
        // OpFor Regional Regime (Khaled Al-Asad unites Iraq/Syria/Middle East theater)
        ...mergeList([44, 45], 43),
        // Ultranationalist Russia absorbs Crimea/Belarus forward staging if needed — keep Belarus 28 as Inner Circle ally
      ],
      countryOverrides: [
        { countryId: 35, name: 'Ultranationalist Russia', colorRgb: [190, 24, 38], ideology: CwIdeology.Fascist, milMult: 1.9, gdpMult: 1.45, warSupport: 98, nuclearWarheads: 16 },
        { countryId: 28, name: 'Belarus (Inner Circle)', colorRgb: [153, 27, 27], ideology: CwIdeology.Fascist, milMult: 1.25 },
        { countryId: 43, name: 'OpFor (Al-Asad Regime)', colorRgb: [217, 119, 6], ideology: CwIdeology.Fascist, milMult: 1.4, warSupport: 94 },
        { countryId: 77, name: 'United States (USMC / Delta)', colorRgb: [37, 99, 235], ideology: CwIdeology.Democratic, milMult: 1.65, warSupport: 92, nuclearWarheads: 14 },
        { countryId: 5, name: 'UK (SAS / Task Force 141)', colorRgb: [239, 68, 68], ideology: CwIdeology.Democratic, milMult: 1.45, warSupport: 90 },
        { countryId: 4, name: 'France (GIGN / NATO West)', colorRgb: [56, 130, 246], ideology: CwIdeology.Democratic, milMult: 1.35, warSupport: 88 },
        { countryId: 0, name: 'Germany (Bundeswehr / Delta)', colorRgb: [100, 116, 139], ideology: CwIdeology.Democratic, milMult: 1.4, warSupport: 88 },
      ],
      startingWars: [
        [35, 77], // MW2/MW3 Russian invasion of USA
        [35, 0],  // MW3 Russian offensive across Germany (Hamburg/Berlin)
        [35, 4],  // MW3 Russian offensive in France (Paris)
        [35, 5],  // MW3 Chemical/London attack & UK conflict
        [77, 43], // MW1 USMC invasion of OpFor (Al-Asad)
      ],
      startingGuarantees: [
        [77, 5],
        [77, 0],
        [77, 4],
        [35, 43],
      ],
      startingEmbargoes: [
        [35, 77],
        [77, 35],
        [35, 4],
        [4, 35],
      ],
      customAlliances: [
        { id: 'MOD_TF141', name: 'Task Force 141 / NATO', colorRgb: [59, 130, 246], memberIds: [77, 5, 4, 0, 7, 11, 13, 1, 2, 78] },
        { id: 'MOD_INNER_CIRCLE', name: 'Inner Circle & OpFor', colorRgb: [220, 38, 38], memberIds: [35, 28, 36, 43] },
      ],
    },
  },
  {
    id: 'preset_seven_hour_war',
    name: 'Half-Life: Seven Hour War',
    tagline: 'Combine Universal Union rips open Superportal Citadels (City 17 & Black Mesa) against sovereign Earth nations.',
    config: {
      id: 'mod_seven_hour_war',
      name: 'Half-Life: Seven Hour War',
      author: 'Black Mesa Archive',
      baseScenarioId: '2026',
      customYear: 2003,
      initialWorldTension: 98,
      economyScaleMult: 1.35,
      aiAggression: 'chaotic',
      sandboxEnabled: false,
      instantBuild: false,
      instantResearch: false,
      storyTheme: 'seven_hour_war',
      countryOverrides: [
        { countryId: 77, name: 'United States (NORAD & HECU)', colorRgb: [37, 99, 235], ideology: CwIdeology.Democratic, milMult: 1.45, gdpMult: 1.35, warSupport: 92, nuclearWarheads: 10 },
        { countryId: 35, name: 'Russian Federation', colorRgb: [34, 197, 94], ideology: CwIdeology.Neutrality, milMult: 1.35, gdpMult: 1.25, warSupport: 90, nuclearWarheads: 10 },
        { countryId: 58, name: 'People’s Republic of China', colorRgb: [239, 68, 68], ideology: CwIdeology.Communist, milMult: 1.35, gdpMult: 1.3, warSupport: 88, nuclearWarheads: 6 },
        { countryId: 22, name: 'City 17 Free Resistance', colorRgb: [249, 115, 22], ideology: CwIdeology.Democratic, milMult: 1.95, gdpMult: 1.4, warSupport: 100 },
        { countryId: 4, name: 'France', colorRgb: [96, 165, 250], ideology: CwIdeology.Democratic, milMult: 1.3 },
        { countryId: 5, name: 'United Kingdom', colorRgb: [59, 130, 246], ideology: CwIdeology.Democratic, milMult: 1.3 },
        { countryId: 0, name: 'Germany', colorRgb: [148, 163, 184], ideology: CwIdeology.Democratic, milMult: 1.3 },
      ],
      startingWars: [],
      customAlliances: [
        { id: 'MOD_UN_COALITION', name: 'Earth Defense Coalition', colorRgb: [59, 130, 246], memberIds: [77, 35, 58, 5, 4, 0, 26, 22, 61, 52] },
      ],
    },
  },
  {
    id: 'preset_unthinkable_1946',
    name: 'Operation Unthinkable (1946): Allies vs USSR',
    tagline: 'Churchill’s contingency erupts across Central Europe immediately after 1945.',
    config: {
      id: 'mod_unthinkable_1946',
      name: 'Operation Unthinkable (1946): Allies vs USSR',
      author: 'Command Archive',
      baseScenarioId: '1940',
      customYear: 1946,
      initialWorldTension: 94,
      economyScaleMult: 1.25,
      aiAggression: 'aggressive',
      sandboxEnabled: false,
      instantBuild: false,
      instantResearch: false,
      countryOverrides: [
        { countryId: 77, ideology: CwIdeology.Democratic, milMult: 1.5, nuclearWarheads: 6 },
        { countryId: 5, ideology: CwIdeology.Democratic, milMult: 1.35 },
        { countryId: 35, name: 'Soviet Union', ideology: CwIdeology.Communist, milMult: 1.75, warSupport: 90 },
      ],
      startingWars: [
        [5, 35],
        [77, 35],
      ],
      customAlliances: [
        { id: 'UNTHINKABLE_ALLIES', name: 'Western Allied Command', colorRgb: [59, 130, 246], memberIds: [77, 5, 4, 78, 69] },
      ],
    },
  },
  {
    id: 'preset_pax_imperial_1905',
    name: 'Great Game (1905): Imperial Clash',
    tagline: 'Turn-of-the-century dreadnought races, colonial rivalries, and Russo-Japanese escalation.',
    config: {
      id: 'mod_pax_imperial_1905',
      name: 'Great Game (1905): Imperial Clash',
      author: 'Imperial Staff',
      baseScenarioId: '1890',
      customYear: 1905,
      initialWorldTension: 64,
      economyScaleMult: 1.15,
      aiAggression: 'aggressive',
      sandboxEnabled: false,
      instantBuild: false,
      instantResearch: false,
      countryOverrides: [
        { countryId: 61, milMult: 1.45, warSupport: 86 },
        { countryId: 35, milMult: 1.35, stability: 54 },
      ],
      startingWars: [[61, 35]],
      customAlliances: [],
    },
  },
  {
    id: 'preset_sandbox_godmode',
    name: 'Grand Sandbox Studio',
    tagline: 'Instant construction, instant research, unlimited map painting & diplomacy.',
    config: {
      id: 'mod_sandbox_godmode',
      name: 'Grand Sandbox Studio',
      author: 'Sandbox Architect',
      baseScenarioId: '2026',
      customYear: 2026,
      initialWorldTension: 25,
      economyScaleMult: 1.5,
      aiAggression: 'balanced',
      sandboxEnabled: true,
      instantBuild: true,
      instantResearch: true,
      countryOverrides: [],
      startingWars: [],
      customAlliances: [],
    },
  },
];

export function createDefaultModConfig(baseScenarioId: ScenarioId = '2026'): CustomModScenarioConfig {
  const yearMap: Record<ScenarioId, number> = {
    '1890': 1890,
    '1922': 1922,
    '1940': 1940,
    '1955': 1955,
    '1980': 1980,
    '2026': 2026,
  };
  return {
    id: `mod_custom_${Date.now()}`,
    name: 'Custom Grand Campaign',
    author: 'Commander',
    baseScenarioId,
    customYear: yearMap[baseScenarioId] ?? 2026,
    initialWorldTension: 25,
    economyScaleMult: 1.0,
    aiAggression: 'balanced',
    sandboxEnabled: false,
    instantBuild: false,
    instantResearch: false,
    countryOverrides: [],
    startingWars: [],
    customAlliances: [],
  };
}

export function validateCustomModConfig(raw: unknown): CustomModScenarioConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const validScenarios = new Set<ScenarioId>(['1890', '1922', '1940', '1955', '1980', '2026']);
  const baseScenarioId: ScenarioId =
    typeof r.baseScenarioId === 'string' && validScenarios.has(r.baseScenarioId as ScenarioId)
      ? (r.baseScenarioId as ScenarioId)
      : '2026';
  const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 48) : 'Imported Custom Mod';
  const author = typeof r.author === 'string' && r.author.trim() ? r.author.trim().slice(0, 32) : 'Modder';
  const customYear =
    typeof r.customYear === 'number' && Number.isFinite(r.customYear)
      ? Math.max(1850, Math.min(2150, Math.round(r.customYear)))
      : 2026;
  const initialWorldTension =
    typeof r.initialWorldTension === 'number' && Number.isFinite(r.initialWorldTension)
      ? Math.max(0, Math.min(100, Math.round(r.initialWorldTension)))
      : 25;
  const economyScaleMult =
    typeof r.economyScaleMult === 'number' && Number.isFinite(r.economyScaleMult)
      ? Math.max(0.4, Math.min(4.0, Number(r.economyScaleMult)))
      : 1.0;
  const aiAggression =
    r.aiAggression === 'passive' ||
    r.aiAggression === 'balanced' ||
    r.aiAggression === 'aggressive' ||
    r.aiAggression === 'chaotic'
      ? r.aiAggression
      : 'balanced';

  const countryOverrides = Array.isArray(r.countryOverrides)
    ? r.countryOverrides
        .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
        .map((o) => ({
          countryId: Number(o.countryId),
          name: typeof o.name === 'string' ? o.name.slice(0, 36) : undefined,
          colorRgb: Array.isArray(o.colorRgb) && o.colorRgb.length === 3
            ? ([Number(o.colorRgb[0]), Number(o.colorRgb[1]), Number(o.colorRgb[2])] as [number, number, number])
            : undefined,
          ideology: typeof o.ideology === 'number' ? (o.ideology as CwIdeology) : undefined,
          gdpMult: typeof o.gdpMult === 'number' ? Math.max(0.2, Math.min(5, o.gdpMult)) : undefined,
          milMult: typeof o.milMult === 'number' ? Math.max(0.2, Math.min(5, o.milMult)) : undefined,
          stability: typeof o.stability === 'number' ? Math.max(5, Math.min(100, o.stability)) : undefined,
          warSupport: typeof o.warSupport === 'number' ? Math.max(5, Math.min(100, o.warSupport)) : undefined,
          nuclearWarheads: typeof o.nuclearWarheads === 'number' ? Math.max(0, Math.min(50, o.nuclearWarheads)) : undefined,
        }))
        .filter((o) => Number.isInteger(o.countryId) && o.countryId >= 0)
    : [];

  const startingWars = Array.isArray(r.startingWars)
    ? r.startingWars
        .filter((w): w is [number, number] => Array.isArray(w) && w.length === 2 && Number.isInteger(w[0]) && Number.isInteger(w[1]) && w[0] !== w[1])
    : [];

  const customAlliances = Array.isArray(r.customAlliances)
    ? r.customAlliances
        .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
        .map((a, idx) => ({
          id: typeof a.id === 'string' ? a.id.slice(0, 24) : `MOD_AL_${idx}`,
          name: typeof a.name === 'string' ? a.name.slice(0, 32) : `Coalition ${idx + 1}`,
          colorRgb: (Array.isArray(a.colorRgb) && a.colorRgb.length === 3
            ? [Number(a.colorRgb[0]), Number(a.colorRgb[1]), Number(a.colorRgb[2])]
            : [56, 189, 248]) as [number, number, number],
          memberIds: Array.isArray(a.memberIds) ? a.memberIds.filter((id): id is number => Number.isInteger(id)) : [],
        }))
    : [];

  const validUiThemes = new Set<UiThemeId>(['hoi4', 'tfr', 'md', 'tno']);
  const mapPreset: MapPresetId | undefined =
    r.mapPreset === 'leonida' ? 'leonida' : r.mapPreset === 'earth' ? 'earth' : undefined;
  const territoryMergers = Array.isArray(r.territoryMergers)
    ? r.territoryMergers
        .filter((m): m is { sourceId: number; targetId: number } =>
          Boolean(m && typeof m === 'object' && Number.isInteger((m as { sourceId?: unknown }).sourceId) && Number.isInteger((m as { targetId?: unknown }).targetId))
        )
    : undefined;
  const startingPuppets = Array.isArray(r.startingPuppets)
    ? r.startingPuppets
        .filter((p): p is { puppetId: number; masterId: number } =>
          Boolean(p && typeof p === 'object' && Number.isInteger((p as { puppetId?: unknown }).puppetId) && Number.isInteger((p as { masterId?: unknown }).masterId))
        )
    : undefined;
  const startingGuarantees = Array.isArray(r.startingGuarantees)
    ? r.startingGuarantees
        .filter((g): g is [number, number] => Array.isArray(g) && g.length === 2 && Number.isInteger(g[0]) && Number.isInteger(g[1]) && g[0] !== g[1])
    : undefined;
  const startingEmbargoes = Array.isArray(r.startingEmbargoes)
    ? r.startingEmbargoes
        .filter((e): e is [number, number] => Array.isArray(e) && e.length === 2 && Number.isInteger(e[0]) && Number.isInteger(e[1]) && e[0] !== e[1])
    : undefined;

  return {
    id: typeof r.id === 'string' ? r.id : `mod_${Date.now()}`,
    name,
    author,
    baseScenarioId,
    mapPreset,
    customYear,
    initialWorldTension,
    economyScaleMult,
    aiAggression,
    sandboxEnabled: Boolean(r.sandboxEnabled),
    instantBuild: Boolean(r.instantBuild),
    instantResearch: Boolean(r.instantResearch),
    countryOverrides,
    startingWars,
    customAlliances,
    territoryMergers,
    startingPuppets,
    startingGuarantees,
    startingEmbargoes,
    storyTheme:
      typeof r.storyTheme === 'string' && VALID_STORY_THEMES.has(r.storyTheme as StoryThemeId)
        ? (r.storyTheme as StoryThemeId)
        : undefined,
    preferredUiTheme:
      typeof r.preferredUiTheme === 'string' && validUiThemes.has(r.preferredUiTheme as UiThemeId)
        ? (r.preferredUiTheme as UiThemeId)
        : undefined,
  };
}

// ============================================================================
// Emergent Crisis & Geopolitical Event Manager
// ============================================================================
export class EmergentEventManager {
  public pendingEvent: CrisisEvent | null = null;
  public readonly eventHistory: Array<{ id: string; title: string; chosenLabel: string; day: number }> = [];
  private firedKeys = new Set<string>();
  private lastEventDay = -15;
  private nextEventSeq = 1;

  public evaluateDaily(params: {
    totalDays: number;
    playerCountry: CountryRecord;
    neighbors: CountryRecord[];
    worldTension: number;
    stability: number;
    warSupport: number;
    atWar: boolean;
    activeWarCount?: number;
    recentNuclearDetonation?: boolean;
    hasResourceDeficit: boolean;
    nuclearEra: boolean;
    storyTheme?: StoryThemeId;
  }): CrisisEvent | null {
    if (this.pendingEvent) return null;

    if (params.storyTheme === 'seven_hour_war') {
      if (params.totalDays >= 3 && !this.firedKeys.has('story_7hw_portal')) {
        this.firedKeys.add('story_7hw_portal');
        this.lastEventDay = params.totalDays;
        this.pendingEvent = {
          id: `evt_${this.nextEventSeq++}`,
          title: 'Black Mesa Resonance Cascade & Xen Portal Storms',
          category: 'military',
          description: `Following the Resonance Cascade at Black Mesa, Superportal Citadels have opened over City 17, North America, Europe, and Eurasia! Free City 17 Lambda armories and emergency strategic reserves are unlocking for ${params.playerCountry.name}.`,
          issuedDay: params.totalDays,
          choices: [
            {
              id: '7hw_norad_alert',
              label: 'Deploy FREE City 17 Vanguard & Mobilize Reserves',
              summary: 'FREE 4 Veteran Divisions · +120 PP · +14% War Support · +8% Stability',
              ppDelta: 120,
              warSupportDelta: 14,
              stabilityDelta: 8,
              spawnLambdaCell: true,
            },
            {
              id: '7hw_heavy_industry',
              label: 'Claim FREE City 17 Heavy Foundry & Dark-Energy Cache',
              summary: 'FREE +$950M Funds · +75 Steel, +60 Oil, +50 Tungsten & Aluminum',
              treasuryDelta: 950_000_000,
              grantResources: { steel: 75, oil: 60, tungsten: 50, aluminum: 50 },
            },
          ],
        };
        return this.pendingEvent;
      }

      if (!this.firedKeys.has('story_7hw_invasion') && params.totalDays >= 14) {
        this.firedKeys.add('story_7hw_invasion');
        this.lastEventDay = params.totalDays;
        this.pendingEvent = {
          id: `evt_${this.nextEventSeq++}`,
          title: 'The Seven Hour War: Combine Overwatch Blitz',
          category: 'military',
          description: `The Combine Universal Union is sweeping continents with towering Citadel spires, Striders, and Overwatch Synth armies! Nations are collapsing hour by hour unless reinforced by the Free City 17 network.`,
          issuedDay: params.totalDays,
          choices: [
            {
              id: '7hw_counteroffensive',
              label: 'Launch FREE City 17 Counter-Offensive Against Citadels',
              summary: 'FREE 4 Veteran Shock Divisions · +120 PP · +14% War Support',
              ppDelta: 120,
              warSupportDelta: 14,
              stabilityDelta: -3,
              spawnLambdaCell: true,
            },
            {
              id: '7hw_defensive_perimeter',
              label: 'Claim FREE Fortress City 17 Supply & War Chest',
              summary: 'FREE +$1.1B Emergency Credit · +10% Stability · +65 Steel & Aluminum',
              treasuryDelta: 1_100_000_000,
              stabilityDelta: 10,
              grantResources: { steel: 65, aluminum: 65 },
            },
          ],
        };
        return this.pendingEvent;
      }

      if (!this.firedKeys.has('story_7hw_breen') && params.totalDays >= 26) {
        this.firedKeys.add('story_7hw_breen');
        this.lastEventDay = params.totalDays;
        this.pendingEvent = {
          id: `evt_${this.nextEventSeq++}`,
          title: "Dr. Wallace Breen's Earth Surrender Ultimatum",
          category: 'diplomatic',
          description: `Former Black Mesa Administrator Dr. Wallace Breen is broadcasting across all Earth frequencies from the City 17 Citadel, claiming our only survival lies in immediate Earth vassalization to the Combine Universal Union.`,
          issuedDay: params.totalDays,
          choices: [
            {
              id: '7hw_defy_breen',
              label: 'Reject Breen! Earth Will Never Kneel to Overwatch',
              summary: '+140 PP · +16% War Support · +6% Stability · FREE Lambda Division Surge',
              ppDelta: 140,
              warSupportDelta: 16,
              stabilityDelta: 6,
              spawnLambdaCell: true,
            },
            {
              id: '7hw_accept_vassal',
              label: 'Sign Armistice: Become Combine Protectorate',
              summary: 'Ceasefire with Combine & Become Overwatch Vassal · +15% Stability · -20% War Support',
              stabilityDelta: 15,
              warSupportDelta: -20,
              vassalizeToCombine: true,
            },
          ],
        };
        return this.pendingEvent;
      }

      if (!this.firedKeys.has('story_7hw_lambda') && params.totalDays >= 40) {
        this.firedKeys.add('story_7hw_lambda');
        this.lastEventDay = params.totalDays;
        this.pendingEvent = {
          id: `evt_${this.nextEventSeq++}`,
          title: 'Free City 17 Lambda Uprising — "Rise and Shine, Mr. Freeman"',
          category: 'military',
          description: `Dr. Eli Vance and Gordon Freeman have reactivated Black Mesa East and the Free City 17 Lambda teleporter network! Underground rebel brigades and captured Strider pulse batteries are ready to storm the Citadels.`,
          issuedDay: params.totalDays,
          choices: [
            {
              id: '7hw_lambda_uprising',
              label: 'Arm Free City 17 Resistance & Storm the Citadel!',
              summary: 'FREE 4 Veteran Lambda Divisions · +130 PP · +15% War Support',
              ppDelta: 130,
              warSupportDelta: 15,
              spawnLambdaCell: true,
            },
            {
              id: '7hw_lambda_tech',
              label: 'Harvest FREE Combine Dark-Energy & Zero-Point Armory',
              summary: 'FREE +$1.2B War Funds · +80 Steel, Tungsten & Aluminum · +8% Stability',
              treasuryDelta: 1_200_000_000,
              stabilityDelta: 8,
              grantResources: { steel: 80, tungsten: 80, aluminum: 80 },
            },
          ],
        };
        return this.pendingEvent;
      }
    }

    // Strict global crisis modal cooldown so High Command dispatches never spam the screen
    if (params.totalDays < 45 || params.totalDays - this.lastEventDay < 210) return null;

    if (params.storyTheme === 'cod_mw' && !this.firedKeys.has('story_mw_emp')) {
      this.firedKeys.add('story_mw_emp');
      this.lastEventDay = params.totalDays;
      this.pendingEvent = {
        id: `evt_${this.nextEventSeq++}`,
        title: 'Operation Second Sun: High-Altitude EMP Alert',
        category: 'military',
        description: `Intelligence intercepts from Task Force 141 warn of an imminent high-altitude orbital nuclear detonation & EMP blackout over the East Coast front.`,
        issuedDay: params.totalDays,
        choices: [
          {
            id: 'mw_harden_comms',
            label: 'Harden Command Relays & Launch Counter-Ops',
            summary: '+80 PP · +8% War Support · +4% Tension',
            ppDelta: 80,
            warSupportDelta: 8,
            tensionDelta: 4,
          },
          {
            id: 'mw_emergency_reserve',
            label: 'Deploy Contingency Fuel & Munitions Reserves',
            summary: '+$450M Treasury · +40 Oil & Aluminum · +5% Stability',
            treasuryDelta: 450_000_000,
            stabilityDelta: 5,
            grantResources: { oil: 40, aluminum: 40 },
          },
        ],
      };
      return this.pendingEvent;
    }

    const activeWarCount = params.activeWarCount ?? (params.atWar ? 1 : 0);
    const unBucket = Math.floor(params.totalDays / 240);
    if (
      params.storyTheme !== 'seven_hour_war' &&
      params.storyTheme !== 'leonida' &&
      (params.recentNuclearDetonation || (params.worldTension >= 28 && activeWarCount > 0)) &&
      !this.firedKeys.has(`un_intervention_${unBucket}`)
    ) {
      this.firedKeys.add(`un_intervention_${unBucket}`);
      this.lastEventDay = params.totalDays;
      const isP5Member = [77, 35, 58, 4, 5].includes(params.playerCountry.id);

      if (!params.recentNuclearDetonation && params.worldTension < 45) {
        this.pendingEvent = {
          id: `evt_${this.nextEventSeq++}`,
          title: 'UN Security Council: Strongly Worded Letter',
          category: 'diplomatic',
          isUnResolution: true,
          isMinorDispatch: true,
          unStage: 'letter',
          description: `After emergency tea & deliberation, the United Nations Security Council has drafted an extremely sternly worded diplomatic letter condemning escalating hostilities while taking no physical action.`,
          issuedDay: params.totalDays,
          choices: [
            {
              id: 'un_letter',
              label: 'Sign & Dispatch Strongly Worded Letter',
              summary: 'Express Deep Concern · +15 PP · -2% Tension · Mild Enemy Embarrassment',
              ppDelta: 15,
              tensionDelta: -2,
              unAction: 'letter',
            },
            {
              id: 'un_defy',
              label: 'Shred Letter & Press Military Advantage',
              summary: '+35 PP · +5% War Support · +4% Tension',
              ppDelta: 35,
              warSupportDelta: 5,
              tensionDelta: 4,
              unAction: 'defy',
            },
          ],
        };
        return this.pendingEvent;
      }

      if (!params.recentNuclearDetonation && params.worldTension < 58 && isP5Member) {
        this.pendingEvent = {
          id: `evt_${this.nextEventSeq++}`,
          title: 'UN Resolution 404: Sanctions & Freeze Vetoed',
          category: 'diplomatic',
          isUnResolution: true,
          isMinorDispatch: true,
          isVetoed: true,
          unStage: 'veto',
          description: `A sweeping Security Council sanctions package targeting military supply lines was brought to the floor — only for a Permanent Member to slam down an immediate diplomatic VETO.`,
          issuedDay: params.totalDays,
          choices: [
            {
              id: 'un_veto_uphold',
              label: 'Stamp "VETOED" & Continue Operations',
              summary: '+45 PP · +6% War Support · +5% World Tension',
              ppDelta: 45,
              warSupportDelta: 6,
              tensionDelta: 5,
              unAction: 'veto',
            },
            {
              id: 'un_sanctions',
              label: 'Voluntarily Impose Bilateral Sanctions Anyway',
              summary: '+20 PP · -8% World Tension · +4% Stability',
              ppDelta: 20,
              tensionDelta: -8,
              stabilityDelta: 4,
              unAction: 'sanctions',
            },
          ],
        };
        return this.pendingEvent;
      }

      this.pendingEvent = {
        id: `evt_${this.nextEventSeq++}`,
        title: params.recentNuclearDetonation
          ? 'UN Security Council Emergency Nuclear Intervention'
          : 'UN Security Council Resolution: Peacekeeping & Ceasefire',
        category: 'diplomatic',
        isUnResolution: true,
        unStage: 'peacekeepers',
        description: params.recentNuclearDetonation
          ? `Following nuclear weapons employment, the United Nations Security Council has convened an emergency session demanding immediate UN Peacekeeping intervention and strategic de-escalation.`
          : `Amid ${Math.round(params.worldTension)}% Global Tension and active armed conflict, the United Nations Security Council proposes dispatching Blue Helmet Peacekeepers or enforcing a diplomatic ceasefire.`,
        issuedDay: params.totalDays,
        choices: [
          {
            id: 'un_peacekeepers',
            label: 'Authorize UN Peacekeeping Mandate (Blue Helmets)',
            summary: 'Deploy UN Peacekeepers · -12% Tension · +6% Stability · +25 PP',
            ppDelta: 25,
            stabilityDelta: 6,
            tensionDelta: -12,
            unAction: 'peacekeepers',
          },
          {
            id: 'un_ceasefire',
            label: 'Enforce UN-Brokered Ceasefire Accord',
            summary: 'Halt Escalating Flashpoint War · -16% Tension · +8% Stability',
            stabilityDelta: 8,
            tensionDelta: -16,
            unAction: 'ceasefire',
          },
          {
            id: 'un_defy',
            label: 'Exercise Veto & Maintain Military Operations',
            summary: '+55 PP · +8% War Support · +6% Tension',
            ppDelta: 55,
            warSupportDelta: 8,
            tensionDelta: 6,
            unAction: 'defy',
          },
        ],
      };
      return this.pendingEvent;
    }

    const neighbor =
      params.neighbors.length > 0
        ? params.neighbors[params.totalDays % params.neighbors.length]
        : null;

    // Deterministic priority checks so emergent geopolitical crises react directly to campaign state
    if (params.hasResourceDeficit && !this.firedKeys.has(`res_crunch_${Math.floor(params.totalDays / 240)}`)) {
      const key = `res_crunch_${Math.floor(params.totalDays / 240)}`;
      this.firedKeys.add(key);
      this.lastEventDay = params.totalDays;
      this.pendingEvent = {
        id: `evt_${this.nextEventSeq++}`,
        title: 'Strategic Supply Bottleneck',
        category: 'economic',
        isMinorDispatch: true,
        description: `Domestic military factories in ${params.playerCountry.name} report acute shortages of critical industrial alloys and refined fuel, threatening equipment delivery schedules.`,
        issuedDay: params.totalDays,
        choices: [
          {
            id: 'emergency_subsidies',
            label: 'Authorize Emergency Commodity Subsidies',
            summary: '-$350M Funds · +35 Steel, +25 Oil, +20 Rubber · +4% Stability',
            treasuryDelta: -350_000_000,
            stabilityDelta: 4,
            grantResources: { steel: 35, oil: 25, rubber: 20 },
          },
          {
            id: 'ration_civilian',
            label: 'Impose Civilian Rationing & Stockpile Seizure',
            summary: '+50 PP · -5% Stability · +4% War Support',
            ppDelta: 50,
            stabilityDelta: -5,
            warSupportDelta: 4,
          },
        ],
      };
      return this.pendingEvent;
    }

    if (params.stability < 48 && !this.firedKeys.has(`unrest_${Math.floor(params.totalDays / 240)}`)) {
      const key = `unrest_${Math.floor(params.totalDays / 240)}`;
      this.firedKeys.add(key);
      this.lastEventDay = params.totalDays;
      this.pendingEvent = {
        id: `evt_${this.nextEventSeq++}`,
        title: 'General Strike & Coalition Crisis',
        category: 'internal',
        isMinorDispatch: true,
        description: `Labor unions and parliamentary opposition across ${params.playerCountry.name} demand immediate political concessions amid rising domestic strain.`,
        issuedDay: params.totalDays,
        choices: [
          {
            id: 'concessions',
            label: 'Negotiate Parliamentary Accord',
            summary: '-40 PP · -$220M Funds · +12% Stability',
            ppDelta: -40,
            treasuryDelta: -220_000_000,
            stabilityDelta: 12,
          },
          {
            id: 'crackdown',
            label: 'Deploy Security Forces & Emergency Powers',
            summary: '+35 PP · +7% War Support · +4% Tension · Shift Nationalist',
            ppDelta: 35,
            warSupportDelta: 7,
            tensionDelta: 4,
            ideologyShift: { ideology: CwIdeology.Fascist, delta: 8 },
          },
        ],
      };
      return this.pendingEvent;
    }

    // Limit Frontier Flashpoint to at most 1 global peacetime border event every 360 days
    if (
      neighbor &&
      !params.atWar &&
      params.storyTheme !== 'seven_hour_war' &&
      params.worldTension >= 40 &&
      !this.firedKeys.has(`border_flashpoint_${Math.floor(params.totalDays / 360)}`)
    ) {
      const key = `border_flashpoint_${Math.floor(params.totalDays / 360)}`;
      this.firedKeys.add(key);
      this.lastEventDay = params.totalDays;
      this.pendingEvent = {
        id: `evt_${this.nextEventSeq++}`,
        title: `Frontier Flashpoint with ${neighbor.name}`,
        category: 'diplomatic',
        isMinorDispatch: true,
        description: `Forward reconnaissance patrols report escalated military buildup along the ${neighbor.name} frontier. Foreign ministries urge an immediate posture decision.`,
        targetCountryId: neighbor.id,
        targetCountryName: neighbor.name,
        issuedDay: params.totalDays,
        choices: [
          {
            id: 'detente',
            label: 'Open Backchannel De-escalation Summit',
            summary: '+25 Relations · -5% World Tension · +3% Stability',
            targetRelationDelta: 25,
            tensionDelta: -5,
            stabilityDelta: 3,
          },
          {
            id: 'mobilize',
            label: 'Stage Forward Deterrence Exercises',
            summary: '+8% War Support · +6% World Tension · -18 Relations · +30 PP',
            ppDelta: 30,
            warSupportDelta: 8,
            tensionDelta: 6,
            targetRelationDelta: -18,
          },
          {
            id: 'preemptive',
            label: 'Authorize Cross-Border Operations',
            summary: `Declare War on ${neighbor.name} · +12% Tension · +10% War Support`,
            tensionDelta: 12,
            warSupportDelta: 10,
            triggerWarWithTarget: true,
          },
        ],
      };
      return this.pendingEvent;
    }

    if (
      params.storyTheme !== 'seven_hour_war' &&
      params.totalDays % 30 === 0 &&
      !this.firedKeys.has(`summit_${Math.floor(params.totalDays / 300)}`)
    ) {
      const key = `summit_${Math.floor(params.totalDays / 300)}`;
      this.firedKeys.add(key);
      this.lastEventDay = params.totalDays;
      this.pendingEvent = {
        id: `evt_${this.nextEventSeq++}`,
        title: params.nuclearEra ? 'Global Strategic Arms & Trade Compact' : 'International Industrial Exposition',
        category: 'military',
        isMinorDispatch: true,
        description: `Major powers have convened a multinational summit on armaments modernization, maritime trade corridors, and regional security guarantees.`,
        issuedDay: params.totalDays,
        choices: [
          {
            id: 'trade_compact',
            label: 'Champion Free Maritime Trade Corridors',
            summary: '+$450M Treasury · +5% Stability · -4% World Tension',
            treasuryDelta: 450_000_000,
            stabilityDelta: 5,
            tensionDelta: -4,
          },
          {
            id: 'defense_rearm',
            label: 'Sign Joint Defense Procurement Pact',
            summary: '+65 PP · +6% War Support · +4% World Tension',
            ppDelta: 65,
            warSupportDelta: 6,
            tensionDelta: 4,
          },
        ],
      };
      return this.pendingEvent;
    }

    return null;
  }

  public clearPending(chosenLabel: string, day: number): void {
    if (!this.pendingEvent) return;
    this.eventHistory.unshift({
      id: this.pendingEvent.id,
      title: this.pendingEvent.title,
      chosenLabel,
      day,
    });
    if (this.eventHistory.length > 24) this.eventHistory.pop();
    this.pendingEvent = null;
  }
}
