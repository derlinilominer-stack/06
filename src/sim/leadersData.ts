// ============================================================================
// leadersData.ts — Era-Accurate National Leaders & Story Mod Commanders
// Provides Wikipedia article slugs for live portrait fetching + instant fallback.
// ============================================================================

import type { LeaderProfile, StoryThemeId } from './types';

interface EraLeaderEntry {
  name: string;
  title: string;
  wikiSlug: string | null;
  quote?: string;
}

const LEADERS_2026: Record<number, EraLeaderEntry> = {
  77: { name: 'Donald Trump', title: 'President of the United States', wikiSlug: 'Donald_Trump', quote: 'Peace through unmatched deterrence.' },
  35: { name: 'Vladimir Putin', title: 'President of Russia', wikiSlug: 'Vladimir_Putin', quote: 'Strategic depth decides every campaign.' },
  58: { name: 'Xi Jinping', title: 'President of the PRC', wikiSlug: 'Xi_Jinping', quote: 'Modernize industry, command the seas.' },
  4: { name: 'Emmanuel Macron', title: 'President of France', wikiSlug: 'Emmanuel_Macron', quote: 'Strategic autonomy for the Republic.' },
  5: { name: 'Keir Starmer', title: 'Prime Minister of the UK', wikiSlug: 'Keir_Starmer', quote: 'Steadfast alliances across the Atlantic.' },
  0: { name: 'Friedrich Merz', title: 'Chancellor of Germany', wikiSlug: 'Friedrich_Merz', quote: 'Industrial strength anchors European security.' },
  26: { name: 'Volodymyr Zelenskyy', title: 'President of Ukraine', wikiSlug: 'Volodymyr_Zelenskyy', quote: 'Every province defended, every line held.' },
  28: { name: 'Alexander Lukashenko', title: 'President of Belarus', wikiSlug: 'Alexander_Lukashenko' },
  61: { name: 'Shigeru Ishiba', title: 'Prime Minister of Japan', wikiSlug: 'Shigeru_Ishiba' },
  60: { name: 'Lee Jae-myung', title: 'President of South Korea', wikiSlug: 'Lee_Jae-myung' },
  59: { name: 'Kim Jong Un', title: 'Supreme Leader of DPRK', wikiSlug: 'Kim_Jong_Un' },
  52: { name: 'Narendra Modi', title: 'Prime Minister of India', wikiSlug: 'Narendra_Modi' },
  51: { name: 'Shehbaz Sharif', title: 'Prime Minister of Pakistan', wikiSlug: 'Shehbaz_Sharif' },
  24: { name: 'Recep Tayyip Erdogan', title: 'President of Turkey', wikiSlug: 'Recep_Tayyip_Erdo%C4%9Fan' },
  46: { name: 'Benjamin Netanyahu', title: 'Prime Minister of Israel', wikiSlug: 'Benjamin_Netanyahu' },
  41: { name: 'Masoud Pezeshkian', title: 'President of Iran', wikiSlug: 'Masoud_Pezeshkian' },
  47: { name: 'Mohammed bin Salman', title: 'Crown Prince of Saudi Arabia', wikiSlug: 'Mohammed_bin_Salman' },
  48: { name: 'Abdel Fattah el-Sisi', title: 'President of Egypt', wikiSlug: 'Abdel_Fattah_el-Sisi' },
  78: { name: 'Mark Carney', title: 'Prime Minister of Canada', wikiSlug: 'Mark_Carney' },
  79: { name: 'Claudia Sheinbaum', title: 'President of Mexico', wikiSlug: 'Claudia_Sheinbaum' },
  89: { name: 'Luiz Inacio Lula da Silva', title: 'President of Brazil', wikiSlug: 'Luiz_In%C3%A1cio_Lula_da_Silva' },
  7: { name: 'Donald Tusk', title: 'Prime Minister of Poland', wikiSlug: 'Donald_Tusk' },
  11: { name: 'Giorgia Meloni', title: 'Prime Minister of Italy', wikiSlug: 'Giorgia_Meloni' },
  13: { name: 'Pedro Sanchez', title: 'Prime Minister of Spain', wikiSlug: 'Pedro_S%C3%A1nchez' },
  69: { name: 'Anthony Albanese', title: 'Prime Minister of Australia', wikiSlug: 'Anthony_Albanese' },
  73: { name: 'Min Aung Hlaing', title: 'Chairman of SAC Myanmar', wikiSlug: 'Min_Aung_Hlaing', quote: 'Civil war engulfs frontier command zones.' },
  123: { name: 'Abdel Fattah al-Burhan', title: 'Chairman of Sudan Sovereignty Council', wikiSlug: 'Abdel_Fattah_al-Burhan' },
  66: { name: 'Prabowo Subianto', title: 'President of Indonesia', wikiSlug: 'Prabowo_Subianto' },
  63: { name: 'To Lam', title: 'General Secretary of Vietnam', wikiSlug: 'T%C3%B4_L%C3%A2m' },
  93: { name: 'Javier Milei', title: 'President of Argentina', wikiSlug: 'Javier_Milei' },
};

const LEADERS_1980: Record<number, EraLeaderEntry> = {
  77: { name: 'Jimmy Carter', title: 'President of the United States', wikiSlug: 'Jimmy_Carter' },
  35: { name: 'Leonid Brezhnev', title: 'General Secretary of the CPSU', wikiSlug: 'Leonid_Brezhnev' },
  58: { name: 'Deng Xiaoping', title: 'Paramount Leader of China', wikiSlug: 'Deng_Xiaoping' },
  5: { name: 'Margaret Thatcher', title: 'Prime Minister of the UK', wikiSlug: 'Margaret_Thatcher' },
  4: { name: 'Valery Giscard dEstaing', title: 'President of France', wikiSlug: 'Val%C3%A9ry_Giscard_d%27Estaing' },
  0: { name: 'Helmut Schmidt', title: 'Chancellor of West Germany', wikiSlug: 'Helmut_Schmidt' },
  52: { name: 'Indira Gandhi', title: 'Prime Minister of India', wikiSlug: 'Indira_Gandhi' },
  41: { name: 'Ruhollah Khomeini', title: 'Supreme Leader of Iran', wikiSlug: 'Ruhollah_Khomeini' },
  43: { name: 'Saddam Hussein', title: 'President of Iraq', wikiSlug: 'Saddam_Hussein' },
};

const LEADERS_1955: Record<number, EraLeaderEntry> = {
  77: { name: 'Dwight D. Eisenhower', title: 'President of the United States', wikiSlug: 'Dwight_D._Eisenhower' },
  35: { name: 'Nikita Khrushchev', title: 'First Secretary of the CPSU', wikiSlug: 'Nikita_Khrushchev' },
  58: { name: 'Mao Zedong', title: 'Chairman of the PRC', wikiSlug: 'Mao_Zedong' },
  5: { name: 'Anthony Eden', title: 'Prime Minister of the UK', wikiSlug: 'Anthony_Eden' },
  4: { name: 'Rene Coty', title: 'President of France', wikiSlug: 'Ren%C3%A9_Coty' },
  0: { name: 'Konrad Adenauer', title: 'Chancellor of West Germany', wikiSlug: 'Konrad_Adenauer' },
  52: { name: 'Jawaharlal Nehru', title: 'Prime Minister of India', wikiSlug: 'Jawaharlal_Nehru' },
  48: { name: 'Gamal Abdel Nasser', title: 'President of Egypt', wikiSlug: 'Gamal_Abdel_Nasser' },
};

const LEADERS_1940: Record<number, EraLeaderEntry> = {
  77: { name: 'Franklin D. Roosevelt', title: 'President of the United States', wikiSlug: 'Franklin_D._Roosevelt' },
  35: { name: 'Joseph Stalin', title: 'General Secretary of the Soviet Union', wikiSlug: 'Joseph_Stalin' },
  0: { name: 'Adolf Hitler', title: 'Chancellor of Germany', wikiSlug: 'Adolf_Hitler' },
  5: { name: 'Winston Churchill', title: 'Prime Minister of the UK', wikiSlug: 'Winston_Churchill' },
  4: { name: 'Charles de Gaulle', title: 'Leader of Free France', wikiSlug: 'Charles_de_Gaulle' },
  156: { name: 'Philippe Petain', title: 'Chief of State of Vichy France', wikiSlug: 'Philippe_P%C3%A9tain' },
  11: { name: 'Benito Mussolini', title: 'Prime Minister of Italy', wikiSlug: 'Benito_Mussolini' },
  61: { name: 'Emperor Hirohito', title: 'Emperor of Japan', wikiSlug: 'Hirohito' },
  58: { name: 'Chiang Kai-shek', title: 'Chairman of China', wikiSlug: 'Chiang_Kai-shek' },
};

const LEADERS_1922: Record<number, EraLeaderEntry> = {
  77: { name: 'Warren G. Harding', title: 'President of the United States', wikiSlug: 'Warren_G._Harding' },
  35: { name: 'Vladimir Lenin', title: 'Chairman of Soviet Russia', wikiSlug: 'Vladimir_Lenin' },
  5: { name: 'David Lloyd George', title: 'Prime Minister of the UK', wikiSlug: 'David_Lloyd_George' },
  4: { name: 'Alexandre Millerand', title: 'President of France', wikiSlug: 'Alexandre_Millerand' },
  0: { name: 'Friedrich Ebert', title: 'President of Germany', wikiSlug: 'Friedrich_Ebert' },
  24: { name: 'Mustafa Kemal Ataturk', title: 'President of Turkey', wikiSlug: 'Mustafa_Kemal_Atat%C3%BCrk' },
};

const LEADERS_1890: Record<number, EraLeaderEntry> = {
  77: { name: 'Benjamin Harrison', title: 'President of the United States', wikiSlug: 'Benjamin_Harrison' },
  35: { name: 'Alexander III', title: 'Emperor of Russia', wikiSlug: 'Alexander_III_of_Russia' },
  5: { name: 'Lord Salisbury', title: 'Prime Minister of the British Empire', wikiSlug: 'Robert_Gascoyne-Cecil,_3rd_Marquess_of_Salisbury' },
  4: { name: 'Marie Francois Sadi Carnot', title: 'President of France', wikiSlug: 'Marie_Fran%C3%A7ois_Sadi_Carnot' },
  0: { name: 'Wilhelm II', title: 'German Emperor', wikiSlug: 'Wilhelm_II' },
  9: { name: 'Franz Joseph I', title: 'Emperor of Austria-Hungary', wikiSlug: 'Franz_Joseph_I_of_Austria' },
  61: { name: 'Emperor Meiji', title: 'Emperor of Japan', wikiSlug: 'Emperor_Meiji' },
  58: { name: 'Guangxu Emperor', title: 'Emperor of Great Qing', wikiSlug: 'Guangxu_Emperor' },
};

const SEVEN_HOUR_WAR_LEADERS: Record<number, EraLeaderEntry> = {
  77: { name: 'George W. Bush / NORAD & HECU', title: 'US Emergency Coalition Command · Black Mesa Sector', wikiSlug: 'George_W._Bush', quote: 'NORAD DEFCON 1 active. Contain the New Mexico breach at all costs.' },
  35: { name: 'Vladimir Putin', title: 'Eurasian Coalition Defense Directorate', wikiSlug: 'Vladimir_Putin', quote: 'Portal storms detected across the Steppe. All armies to combat readiness.' },
  58: { name: 'Hu Jintao', title: 'Pacific Coalition Defense Command', wikiSlug: 'Hu_Jintao', quote: 'Defend the Yangtze sectors against alien Synth incursions.' },
  22: { name: 'Dr. Eli Vance & Alyx Vance', title: 'City 17 Lambda Resistance · Black Mesa East', wikiSlug: null, quote: 'Gordon Freeman is back. Every citizen with a crowbar or pulse rifle, stand ready!' },
  4: { name: 'Jacques Chirac', title: 'European Defense Sector HQ', wikiSlug: 'Jacques_Chirac' },
  5: { name: 'Tony Blair', title: 'North Sea Defense Directorate', wikiSlug: 'Tony_Blair' },
  0: { name: 'Gerhard Schroder', title: 'Central European Defense Command', wikiSlug: 'Gerhard_Schr%C3%B6der' },
  61: { name: 'Junichiro Koizumi', title: 'Pacific Rim Air Defense Command', wikiSlug: 'Junichiro_Koizumi' },
  52: { name: 'Atal Bihari Vajpayee', title: 'South Asian Coalition Command', wikiSlug: 'Atal_Bihari_Vajpayee' },
};

const COD_MW_LEADERS: Record<number, EraLeaderEntry> = {
  35: { name: 'Vladimir Makarov', title: 'Ultranationalist Inner Circle', wikiSlug: null, quote: 'Remember: every front burns at once.' },
  28: { name: 'Viktor Zakhaev', title: 'Ultranationalist Forward Command', wikiSlug: null },
  77: { name: 'General Shepherd', title: 'US Joint Special Operations Command', wikiSlug: null, quote: 'Task Force 141 cleared for global strike operations.' },
  5: { name: 'Capt. John Price', title: 'SAS / Task Force 141 Directorate', wikiSlug: null, quote: 'Bravo Six going dark along the Eastern Front.' },
  4: { name: 'Capt. Sabre (GIGN)', title: 'Paris Tactical Defense Command', wikiSlug: null },
  0: { name: 'Master Sgt. Sandman', title: 'Delta Task Force Metal', wikiSlug: null },
  43: { name: 'Khaled Al-Asad', title: 'OpFor Revolutionary High Command', wikiSlug: null, quote: 'Every garrison in the basin answers to OpFor.' },
  41: { name: 'Khaled Al-Asad', title: 'OpFor Revolutionary High Command', wikiSlug: null },
  26: { name: 'Gen. Serhiy Kovalenko', title: 'Eastern Shield Coalition', wikiSlug: null },
};

const TNO_1962_LEADERS: Record<number, EraLeaderEntry> = {
  0: { name: 'Adolf Hitler', title: 'Fuhrer of the Greater Germanic Reich', wikiSlug: 'Adolf_Hitler', quote: 'A succession crisis brews behind the concrete walls of Germania.' },
  1: { name: 'Heinrich Himmler', title: 'Reichsfuhrer-SS · Ordenstaat Burgund', wikiSlug: 'Heinrich_Himmler', quote: 'The Black Sun watches every border in silence.' },
  30: { name: 'Hinrich Lohse', title: 'Reichskommissar Ostland', wikiSlug: 'Hinrich_Lohse' },
  26: { name: 'Erich Koch', title: 'Reichskommissar Ukraine', wikiSlug: 'Erich_Koch' },
  40: { name: 'Arno Schickedanz', title: 'Reichskommissar Kaukasien', wikiSlug: 'Arno_Schickedanz' },
  7: { name: 'Hans Frank', title: 'Generalgouverneur', wikiSlug: 'Hans_Frank' },
  11: { name: 'Galeazzo Ciano', title: 'Duce of the Italian Empire', wikiSlug: 'Galeazzo_Ciano', quote: 'The Mediterranean Triumvirate will not bow to Germania.' },
  13: { name: 'Francisco Franco', title: 'Caudillo of the Iberian Union', wikiSlug: 'Francisco_Franco' },
  24: { name: 'Ismet Inonu', title: 'President of the Turkish Republic', wikiSlug: '%C4%B0smet_%C4%B0n%C3%B6n%C3%BC' },
  61: { name: 'Hayato Ikeda', title: 'Prime Minister · Empire of Japan', wikiSlug: 'Hayato_Ikeda' },
  58: { name: 'Gao Zongwu', title: 'President · Reorganized Rep. of China', wikiSlug: null },
  77: { name: 'John F. Kennedy', title: 'President of the United States (OFN)', wikiSlug: 'John_F._Kennedy', quote: 'The Organization of Free Nations stands on the frontier of liberty.' },
  78: { name: 'John Diefenbaker', title: 'Prime Minister of Canada', wikiSlug: 'John_Diefenbaker' },
  4: { name: 'Pierre Poujade', title: 'Chief of the French State', wikiSlug: 'Pierre_Poujade' },
  5: { name: 'Harold Macmillan', title: 'Prime Minister · Collaborationist England', wikiSlug: 'Harold_Macmillan' },
  35: { name: 'Kliment Voroshilov', title: 'Marshal · West Russian Revolutionary Front', wikiSlug: 'Kliment_Voroshilov', quote: 'From Archangelsk, the Red Army prepares the Great Trial!' },
  36: { name: 'Nikolai Nekrasov', title: 'Chairman · Central Siberian Republic', wikiSlug: null },
};

const KAISERREICH_1936_LEADERS: Record<number, EraLeaderEntry> = {
  0: { name: 'Kaiser Wilhelm II', title: 'German Emperor · Reichspakt', wikiSlug: 'Wilhelm_II', quote: 'The sun never sets on the Weltmacht we forged in 1919.' },
  9: { name: 'Emperor Karl I', title: 'Emperor of Austria-Hungary', wikiSlug: 'Charles_I_of_Austria', quote: 'Federalism or dissolution — Vienna must hold the Danube.' },
  4: { name: 'Sebastien Faure', title: 'Chairman · Commune of France', wikiSlug: 'S%C3%A9bastien_Faure', quote: 'The Third Internationale shall shatter Berlin’s chains!' },
  5: { name: 'Oswald Mosley', title: 'Grand Protector · Union of Britain', wikiSlug: 'Oswald_Mosley', quote: 'Direct rule from London until the Revolution is won.' },
  11: { name: 'Palmiro Togliatti', title: 'Chairman · Socialist Republic of Italy', wikiSlug: 'Palmiro_Togliatti' },
  78: { name: 'King Edward VIII', title: 'King-Emperor · Entente Exiles', wikiSlug: 'Edward_VIII', quote: 'Reclaim the Birthright across the Atlantic!' },
  119: { name: 'Philippe Petain', title: 'Marshal · National France (Algiers)', wikiSlug: 'Philippe_P%C3%A9tain' },
  35: { name: 'Boris Savinkov', title: 'Vozhd of the Russian State', wikiSlug: 'Boris_Savinkov', quote: 'Brest-Litovsk will be avenged in blood and steel.' },
  24: { name: 'Abdulmejid II', title: 'Caliph & Sultan · Ottoman Empire', wikiSlug: 'Abdulmejid_II' },
  77: { name: 'Herbert Hoover', title: 'President · United States (Crisis)', wikiSlug: 'Herbert_Hoover' },
  61: { name: 'Emperor Hirohito', title: 'Emperor of Japan', wikiSlug: 'Hirohito' },
};

const USSR_1995_LEADERS: Record<number, EraLeaderEntry> = {
  35: { name: 'Gennady Yanayev', title: 'General Secretary of the USSR', wikiSlug: 'Gennady_Yanayev', quote: 'The Union endures from Berlin to Vladivostok.' },
  0: { name: 'Egon Krenz', title: 'Chairman · German People’s Republic', wikiSlug: 'Egon_Krenz' },
  4: { name: 'Georges Marchais', title: 'Premier · French Socialist Republic', wikiSlug: 'Georges_Marchais' },
  58: { name: 'Jiang Zemin', title: 'General Secretary · PRC', wikiSlug: 'Jiang_Zemin' },
  77: { name: 'Bob Dole', title: 'President · Fortress America', wikiSlug: 'Bob_Dole', quote: 'Hold the Atlantic Sea Lines at all costs.' },
  5: { name: 'John Major', title: 'Prime Minister · United Kingdom', wikiSlug: 'John_Major' },
};

const TFR_2026_LEADERS: Record<number, EraLeaderEntry> = {
  77: { name: 'Donald Trump / Emergency Council', title: 'United States Federal Command', wikiSlug: 'Donald_Trump', quote: 'Keep the Union together while the world ignites.' },
  35: { name: 'Vladimir Putin', title: 'Supreme Commander · CSTO Coalition', wikiSlug: 'Vladimir_Putin', quote: 'Break NATO’s eastern flanks before mobilization finishes.' },
  58: { name: 'Xi Jinping', title: 'Chairman · EADI Pacific High Command', wikiSlug: 'Xi_Jinping', quote: 'Cross the strait and lock the First Island Chain.' },
  0: { name: 'Friedrich Merz', title: 'Chancellor · European Defense Command', wikiSlug: 'Friedrich_Merz' },
  41: { name: 'Masoud Pezeshkian', title: 'Axis of Resistance Directorate', wikiSlug: 'Masoud_Pezeshkian' },
  61: { name: 'Shigeru Ishiba', title: 'PDTO Pacific Command', wikiSlug: 'Shigeru_Ishiba' },
};

const LEONIDA_LEADERS: Record<number, EraLeaderEntry> = {
  0: { name: 'Chief Lucia Castellano', title: 'Commissioner · Vice-Dale Police Dept', wikiSlug: null, quote: 'Lock down Ocean Drive and hold the Downtown causeways.' },
  1: { name: 'Tommy "Neon" Cruz', title: 'Boss · Vice Beach Syndicate', wikiSlug: null, quote: 'The strip belongs to the Syndicate tonight.' },
  2: { name: 'Sheriff Earl Boone', title: 'Sheriff · Leonard County Dept', wikiSlug: null, quote: 'Nobody crosses the I-97 toll bridge without paying the badge.' },
  3: { name: 'Marshal Hank Mercer', title: 'Chief · Hamlet County Police', wikiSlug: null },
  4: { name: 'Buck "Gator" Wyatt', title: 'Warlord · Kelly County Thrillbillies', wikiSlug: null, quote: 'Airboats, mud trucks, and total hillbilly sovereignty.' },
  5: { name: 'Jax Delgado', title: 'Captain · Port Gellhorn Outlaws', wikiSlug: null, quote: 'Control the docks, control all Leonida contraband.' },
  6: { name: 'Dutch Vance', title: 'President · Ambrosia Biker MC', wikiSlug: null, quote: 'No badge rides past Lake Leonida alive.' },
  7: { name: 'Lt. Mateo Reyes', title: 'Commander · Mariana County Patrol', wikiSlug: null },
  8: { name: 'El Tiburon Navarro', title: 'Lord · Gator Keys Cartel', wikiSlug: null, quote: 'The Overseas Highway is our smuggling artery.' },
  9: { name: 'Dante & Zoe Kings', title: 'Little Cuba & Haitian Crews Council', wikiSlug: null },
  10: { name: 'Col. Vance Holloway', title: 'Director · Leonida State Troopers', wikiSlug: null, quote: 'All I-97 sectors cleared for pursuit.' },
  11: { name: 'SAC Agent Miller', title: 'Director · FIB & NOOSE Taskforce', wikiSlug: null, quote: 'Heavy armored tactical response deployed across Leonida.' },
  12: { name: 'Col. Jack Callahan', title: 'CEO · Dreadnought Security PMC', wikiSlug: null },
  13: { name: 'Boudreaux Twins', title: 'Leaders · Grassrivers Swamp Cartel', wikiSlug: null },
};

const FUNNY_LEADER_TRAITS: Array<{ name: string; summary: string }> = [
  { name: 'Twitter Diplomat', summary: '-15% PP Cost · Periodic unscripted diplomatic gaffes' },
  { name: 'Bunker Enthusiast', summary: '+12% Defense · Obsessed with concrete fortifications' },
  { name: 'Sleeps Through Alerts', summary: '+10% Entrenchment · Ignores minor border alarms' },
  { name: '4D Chess Grandmaster', summary: '+12% Intel Gain · Confuses allies and enemies alike' },
  { name: 'Spreadsheet Overlord', summary: '+10% Factory Output · Loves color-coded logistics' },
  { name: 'Caffeine Commander', summary: '+8% Division Speed · Never pauses at 5x speed' },
];

export function resolveCountryLeader(
  countryId: number,
  countryName: string,
  year: number,
  storyTheme?: StoryThemeId,
  isAiTechnocracy = false
): LeaderProfile {
  if (isAiTechnocracy) {
    return {
      countryId,
      name: 'Algorithm-01',
      title: `Autonomous Neural Directorate of ${countryName}`,
      eraLabel: 'Cyber-Technocracy',
      wikiSlug: null,
      fallbackQuote: 'War exhaustion is statistically suboptimal. Optimizing border geometry.',
      traitName: 'Zero-Sleep Hyper-Rationality',
      traitSummary: '+25% Factory & Research Speed · Immune to War Weariness',
    };
  }

  const traitPick = FUNNY_LEADER_TRAITS[Math.abs(countryId + Math.floor(year / 10)) % FUNNY_LEADER_TRAITS.length];

  if (/combine universal union|combine overwatch/i.test(countryName)) {
    return {
      countryId,
      name: 'Combine Advisors & Dr. Wallace Breen',
      title: 'Universal Union Overwatch · City 17 Citadel',
      eraLabel: 'Seven Hour War',
      wikiSlug: null,
      fallbackQuote:
        'Welcome. Welcome to City 17. You have chosen, or been chosen, to relocate to one of our finest remaining urban centers.',
      traitName: 'Transhuman Assimilation',
      traitSummary: 'Strider Synth Legions · Superportal Logistics · Zero Dissent',
    };
  }

  if (/lambda/i.test(countryName)) {
    return {
      countryId,
      name: 'Gordon Freeman & Dr. Eli Vance',
      title: 'Lambda Resistance High Command · Black Mesa East',
      eraLabel: 'Resistance',
      wikiSlug: null,
      fallbackQuote: 'The right man in the wrong place can make all the difference in the world.',
      traitName: 'Zero-Point Energy Vanguard',
      traitSummary: '+20% Urban Liberation Attack · Sabotage Citadel Relays',
    };
  }

  const themeLookup: Partial<Record<StoryThemeId, { table: Record<number, EraLeaderEntry>; label: string }>> = {
    seven_hour_war: { table: SEVEN_HOUR_WAR_LEADERS, label: 'Seven Hour War' },
    cod_mw: { table: COD_MW_LEADERS, label: 'Modern Warfare' },
    tno: { table: TNO_1962_LEADERS, label: 'TNO 1962' },
    kaiserreich: { table: KAISERREICH_1936_LEADERS, label: 'Kaiserreich 1936' },
    ussr_1995: { table: USSR_1995_LEADERS, label: 'Red Dawn 1995' },
    tfr: { table: TFR_2026_LEADERS, label: 'The Fire Rises' },
    leonida: { table: LEONIDA_LEADERS, label: 'Leonida 2026' },
  };
  const activeTheme = storyTheme ? themeLookup[storyTheme] : undefined;
  if (activeTheme && activeTheme.table[countryId]) {
    const e = activeTheme.table[countryId];
    return {
      countryId,
      name: e.name,
      title: e.title,
      eraLabel: activeTheme.label,
      wikiSlug: e.wikiSlug,
      fallbackQuote: e.quote,
      traitName: traitPick.name,
      traitSummary: traitPick.summary,
    };
  }

  let table = LEADERS_2026;
  let eraLabel = `${year} Era`;
  if (year <= 1905) {
    table = LEADERS_1890;
    eraLabel = '1890 Imperial';
  } else if (year <= 1932) {
    table = LEADERS_1922;
    eraLabel = '1922 Interwar';
  } else if (year <= 1948) {
    table = LEADERS_1940;
    eraLabel = '1940 WWII';
  } else if (year <= 1969) {
    table = LEADERS_1955;
    eraLabel = '1955 Cold War';
  } else if (year <= 1998) {
    table = LEADERS_1980;
    eraLabel = '1980 Cold War';
  }

  const found = table[countryId];
  if (found) {
    return {
      countryId,
      name: found.name,
      title: found.title,
      eraLabel,
      wikiSlug: found.wikiSlug,
      fallbackQuote: found.quote,
      traitName: traitPick.name,
      traitSummary: traitPick.summary,
    };
  }

  const clean = countryName.replace(/\s*\([^)]*\)/g, '');
  const titlePrefix = year <= 1918 ? 'Head of State' : 'Supreme Commander';
  return {
    countryId,
    name: `${clean} High Command`,
    title: `${titlePrefix} of ${clean}`,
    eraLabel,
    wikiSlug: null,
    traitName: traitPick.name,
    traitSummary: traitPick.summary,
  };
}
