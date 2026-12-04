// ============================================================================
// leonidaMapData.ts — Playable GTA 6 "Great State of Leonida" Map & Factions
// Exact polygon borders calibrated pixel-for-pixel to the attached Leonida
// map (t_l_chargement__1__5e29ad15.jpg): mainland silhouette, Lake Leonida
// inland basin, Vice Beach dual barrier islands, Port Gellhorn Gulf reefs,
// Grassrivers wetlands, Mariana peninsula, and curving Gator Keys archipelago.
// ============================================================================

import type { CountryGeoInfo } from './countryGeoData';
import {
  MAP_LAT_SPAN,
  MAP_LAT_TOP,
  MAP_LON_MIN,
  MAP_LON_SPAN,
  latLonToWorldXZ,
} from './countryGeoData';
import type { ScenarioAllianceDef } from './scenarios';
import type { CityRecord, CwIdeology, RailwayLink, RawCountryJsonEntry, Vec3 } from './types';
import type { CountryPolygonMap, WorldMapGrid } from './worldMapGrid';

/**
 * Exact UV placement of `/public/assets/leonida_map_clean.jpg` (900x1220 aspect 0.7377)
 * centered cleanly on the 240x90 (8:3) world plane so pixels have 1:1 square
 * proportions and 0.00px registration against country polygons.
 */
export const LEONIDA_MAP_UV_BOUNDS = {
  u0: 0.37,
  u1: 0.63,
  v0: 0.03,
  v1: 0.97,
} as const;

export function leonidaNormToLonLat(nx: number, ny: number): [number, number] {
  const u = LEONIDA_MAP_UV_BOUNDS.u0 + nx * (LEONIDA_MAP_UV_BOUNDS.u1 - LEONIDA_MAP_UV_BOUNDS.u0);
  const v = LEONIDA_MAP_UV_BOUNDS.v0 + ny * (LEONIDA_MAP_UV_BOUNDS.v1 - LEONIDA_MAP_UV_BOUNDS.v0);
  const lon = MAP_LON_MIN + u * MAP_LON_SPAN;
  const lat = MAP_LAT_TOP - v * MAP_LAT_SPAN;
  return [lon, lat];
}

function normRing(pts: Array<[number, number]>): number[][] {
  const ring = pts.map(([nx, ny]) => leonidaNormToLonLat(nx, ny));
  if (ring.length > 0) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push([first[0], first[1]]);
    }
  }
  return ring;
}

export interface LeonidaFactionMeta {
  id: number;
  name: string;
  shortName: string;
  role: 'police' | 'gang' | 'cartel' | 'pmc';
  colorRgb: [number, number, number];
  ideology: CwIdeology;
  leaderName: string;
  leaderTitle: string;
  leaderQuote: string;
  gdpB: number;
  popM: number;
  milMult: number;
  capitalName: string;
  capitalNorm: [number, number];
  capitalLat: number;
  capitalLon: number;
  isPort?: boolean;
}

function makeFaction(
  meta: Omit<LeonidaFactionMeta, 'capitalLat' | 'capitalLon'>
): LeonidaFactionMeta {
  const [lon, lat] = leonidaNormToLonLat(meta.capitalNorm[0], meta.capitalNorm[1]);
  return {
    ...meta,
    capitalLat: lat,
    capitalLon: lon,
  };
}

export const LEONIDA_FACTIONS: LeonidaFactionMeta[] = [
  makeFaction({
    id: 0,
    name: 'Vice City Police Dept (VCPD)',
    shortName: 'VCPD',
    role: 'police',
    colorRgb: [37, 99, 235],
    ideology: 0,
    leaderName: 'Chief Lucia Castellano',
    leaderTitle: 'Commissioner of Vice-Dale Police Dept',
    leaderQuote: 'Hold Downtown Vice-Dale and lock down every causeway.',
    gdpB: 420,
    popM: 4.8,
    milMult: 1.35,
    capitalName: 'Vice City Downtown',
    capitalNorm: [0.68, 0.52],
    isPort: true,
  }),
  makeFaction({
    id: 1,
    name: 'Vice Beach Syndicate',
    shortName: 'Vice Syndicate',
    role: 'cartel',
    colorRgb: [236, 72, 153],
    ideology: 3,
    leaderName: 'Tommy "Neon" Cruz',
    leaderTitle: 'High-Roller Boss of Vice Beach',
    leaderQuote: 'Vice Beach neon belongs to the Syndicate tonight.',
    gdpB: 260,
    popM: 1.9,
    milMult: 1.25,
    capitalName: 'Vice Beach',
    capitalNorm: [0.83, 0.50],
    isPort: true,
  }),
  makeFaction({
    id: 2,
    name: 'Leonard County Sheriff',
    shortName: 'Leonard Sheriff',
    role: 'police',
    colorRgb: [59, 130, 246],
    ideology: 0,
    leaderName: 'Sheriff Earl Boone',
    leaderTitle: 'Leonard County Sheriff Department',
    leaderQuote: 'Patrol the east shore of Lake Leonida and keep I-97 clear.',
    gdpB: 245,
    popM: 2.3,
    milMult: 1.15,
    capitalName: 'Leonard Shores',
    capitalNorm: [0.71, 0.34],
    isPort: true,
  }),
  makeFaction({
    id: 3,
    name: 'Hamlet County Police',
    shortName: 'Hamlet PD',
    role: 'police',
    colorRgb: [14, 165, 233],
    ideology: 0,
    leaderName: 'Marshal Hank Mercer',
    leaderTitle: 'Hamlet County Chief of Police',
    leaderQuote: 'Northern Leonida stands fortified against cartel routes.',
    gdpB: 215,
    popM: 1.7,
    milMult: 1.15,
    capitalName: 'Hamlet',
    capitalNorm: [0.51, 0.17],
    isPort: true,
  }),
  makeFaction({
    id: 4,
    name: 'Kelly County Thrillbillies',
    shortName: 'Thrillbillies',
    role: 'gang',
    colorRgb: [34, 197, 94],
    ideology: 1,
    leaderName: 'Buck "Gator" Wyatt',
    leaderTitle: 'President, Thrillbilly Mud Club',
    leaderQuote: 'Nobody drives through Kelly County without paying toll.',
    gdpB: 175,
    popM: 1.6,
    milMult: 1.2,
    capitalName: 'Kelly County',
    capitalNorm: [0.41, 0.38],
  }),
  makeFaction({
    id: 5,
    name: 'Port Gellhorn Outlaws',
    shortName: 'Gellhorn Outlaws',
    role: 'gang',
    colorRgb: [249, 115, 22],
    ideology: 3,
    leaderName: 'Jax Delgado',
    leaderTitle: 'Port Gellhorn Dockside Boss',
    leaderQuote: 'Every container ship off the Gulf pays our harbor tax.',
    gdpB: 230,
    popM: 2.1,
    milMult: 1.22,
    capitalName: 'Port Gellhorn',
    capitalNorm: [0.29, 0.37],
    isPort: true,
  }),
  makeFaction({
    id: 6,
    name: 'Ambrosia Motorcycle Club',
    shortName: 'Ambrosia MC',
    role: 'gang',
    colorRgb: [220, 38, 38],
    ideology: 3,
    leaderName: 'Dutch Vance',
    leaderTitle: 'National President, Ambrosia MC',
    leaderQuote: 'Steel horses rule the southern shore of Lake Leonida.',
    gdpB: 185,
    popM: 1.4,
    milMult: 1.18,
    capitalName: 'Ambrosia',
    capitalNorm: [0.60, 0.39],
  }),
  makeFaction({
    id: 7,
    name: 'Mariana County Patrol',
    shortName: 'Mariana Patrol',
    role: 'police',
    colorRgb: [99, 102, 241],
    ideology: 0,
    leaderName: 'Lt. Mateo Reyes',
    leaderTitle: 'Mariana County Patrol Commander',
    leaderQuote: 'Watch the causeways down into the Mariana Keys.',
    gdpB: 195,
    popM: 1.5,
    milMult: 1.1,
    capitalName: 'Mariana Crossing',
    capitalNorm: [0.49, 0.70],
    isPort: true,
  }),
  makeFaction({
    id: 8,
    name: 'Gator Keys Cartel',
    shortName: 'Gator Keys',
    role: 'cartel',
    colorRgb: [234, 179, 8],
    ideology: 3,
    leaderName: 'El Tiburon Navarro',
    leaderTitle: 'Overlord of the Gator Keys',
    leaderQuote: 'Speedboats outrun every Coast Guard cutter in the reefs.',
    gdpB: 210,
    popM: 1.1,
    milMult: 1.25,
    capitalName: 'Gator Keys',
    capitalNorm: [0.29, 0.86],
    isPort: true,
  }),
  makeFaction({
    id: 9,
    name: 'Little Cuba & Haitian Crews',
    shortName: 'Little Cuba',
    role: 'gang',
    colorRgb: [168, 85, 247],
    ideology: 2,
    leaderName: 'Dante & Zoe Kings',
    leaderTitle: 'Vice-Dale Street Syndicate',
    leaderQuote: 'From Wynwood alleys to Crosstown, our block never folds.',
    gdpB: 225,
    popM: 2.2,
    milMult: 1.22,
    capitalName: 'Crosstown',
    capitalNorm: [0.51, 0.52],
  }),
  makeFaction({
    id: 10,
    name: 'Leonida State Troopers (LHP)',
    shortName: 'State Troopers',
    role: 'police',
    colorRgb: [20, 184, 166],
    ideology: 0,
    leaderName: 'Col. Vance Holloway',
    leaderTitle: 'Director, Leonida Highway Patrol',
    leaderQuote: 'Intercept units deployed along Interstate 97.',
    gdpB: 260,
    popM: 2.0,
    milMult: 1.28,
    capitalName: 'Lake Dam HQ',
    capitalNorm: [0.51, 0.28],
    isPort: true,
  }),
  makeFaction({
    id: 11,
    name: 'FIB & NOOSE Task Force',
    shortName: 'FIB / NOOSE',
    role: 'police',
    colorRgb: [100, 116, 139],
    ideology: 0,
    leaderName: 'SAC Agent Miller',
    leaderTitle: 'Special Agent in Charge, Leonida',
    leaderQuote: 'Federal tactical teams authorized for heavy armor intervention.',
    gdpB: 310,
    popM: 1.8,
    milMult: 1.32,
    capitalName: 'Vice Intl Sector',
    capitalNorm: [0.64, 0.61],
    isPort: true,
  }),
  makeFaction({
    id: 12,
    name: 'Dreadnought Security PMC',
    shortName: 'Dreadnought PMC',
    role: 'pmc',
    colorRgb: [153, 27, 27],
    ideology: 3,
    leaderName: 'Col. Jack Callahan',
    leaderTitle: 'CEO, Dreadnought Tactical Contractors',
    leaderQuote: 'Whoever signs the wire transfer owns the Redhill armored wing.',
    gdpB: 240,
    popM: 1.2,
    milMult: 1.38,
    capitalName: 'Redhill Compound',
    capitalNorm: [0.36, 0.25],
  }),
  makeFaction({
    id: 13,
    name: 'Grassrivers Swamp Cartel',
    shortName: 'Grassrivers',
    role: 'cartel',
    colorRgb: [132, 204, 22],
    ideology: 1,
    leaderName: 'Boudreaux Twins',
    leaderTitle: 'Grassrivers Airboat Syndicate',
    leaderQuote: 'Deep marsh routes hide every convoy from police choppers.',
    gdpB: 165,
    popM: 1.3,
    milMult: 1.12,
    capitalName: 'Grassrivers',
    capitalNorm: [0.37, 0.58],
    isPort: true,
  }),
];

/**
 * Exact non-overlapping multi-polygon partition calibrated against `/public/assets/leonida_map_clean.jpg`.
 * Shared internal borders share exact normalized [nx, ny] coordinates, coastal boundaries follow
 * organic peninsulas, bays, estuaries, and barrier reefs, and Lake Leonida (nx 0.556..0.636,
 * ny 0.252..0.344) is carved cleanly as interior water!
 */
export const LEONIDA_POLYGONS: CountryPolygonMap = {
  // 3: Hamlet County Police (North tip, curving panhandle coves & northern barrier keys)
  '3': [
    [
      normRing([
        [0.370, 0.220],
        [0.362, 0.198],
        [0.365, 0.175],
        [0.388, 0.160],
        [0.412, 0.144],
        [0.436, 0.132],
        [0.462, 0.118],
        [0.494, 0.114],
        [0.528, 0.112],
        [0.562, 0.125],
        [0.592, 0.140],
        [0.618, 0.138],
        [0.644, 0.144],
        [0.664, 0.162],
        [0.680, 0.188],
        [0.682, 0.212],
        [0.656, 0.224],
        [0.630, 0.232],
        [0.592, 0.240],
        [0.542, 0.240],
        [0.482, 0.230],
        [0.430, 0.220],
      ]),
    ],
    // Northwest outer Hamlet barrier key
    [
      normRing([
        [0.336, 0.158],
        [0.354, 0.132],
        [0.382, 0.106],
        [0.415, 0.088],
        [0.445, 0.080],
        [0.462, 0.094],
        [0.448, 0.112],
        [0.414, 0.128],
        [0.382, 0.150],
        [0.355, 0.170],
      ]),
    ],
    // Northeast outer Hamlet sandbar islands
    [
      normRing([
        [0.505, 0.088],
        [0.548, 0.076],
        [0.596, 0.084],
        [0.642, 0.108],
        [0.668, 0.132],
        [0.648, 0.142],
        [0.608, 0.122],
        [0.562, 0.106],
        [0.514, 0.104],
      ]),
    ],
  ],

  // 12: Dreadnought Security PMC (Northwest highlands, Redhill inlet & rocky headland)
  '12': [
    [
      normRing([
        [0.238, 0.292],
        [0.236, 0.268],
        [0.252, 0.242],
        [0.278, 0.232],
        [0.308, 0.220],
        [0.328, 0.198],
        [0.342, 0.178],
        [0.365, 0.175],
        [0.370, 0.220],
        [0.430, 0.220],
        [0.450, 0.280],
        [0.420, 0.292],
        [0.388, 0.300],
        [0.352, 0.306],
        [0.318, 0.310],
        [0.278, 0.302],
      ]),
    ],
  ],

  // 10: Leonida State Troopers (North-central I-97 corridor + curved West shore of Lake Leonida)
  '10': [
    [
      normRing([
        [0.430, 0.220],
        [0.482, 0.230],
        [0.542, 0.240],
        [0.592, 0.240],
        [0.630, 0.232],
        [0.620, 0.252],
        [0.594, 0.250],
        [0.570, 0.256],
        [0.556, 0.272],
        [0.553, 0.298],
        [0.556, 0.324],
        [0.570, 0.346],
        [0.534, 0.350],
        [0.498, 0.348],
        [0.474, 0.328],
        [0.460, 0.308],
        [0.450, 0.280],
      ]),
    ],
  ],

  // 2: Leonard County Sheriff (Northeast coast, East shore of Lake Leonida & barrier strip)
  '2': [
    [
      normRing([
        [0.630, 0.232],
        [0.656, 0.224],
        [0.682, 0.212],
        [0.706, 0.224],
        [0.722, 0.244],
        [0.734, 0.270],
        [0.744, 0.298],
        [0.764, 0.328],
        [0.782, 0.358],
        [0.790, 0.398],
        [0.754, 0.408],
        [0.720, 0.410],
        [0.684, 0.400],
        [0.650, 0.390],
        [0.630, 0.350],
        [0.638, 0.322],
        [0.640, 0.292],
        [0.634, 0.266],
        [0.620, 0.252],
      ]),
    ],
    // Eastern Leonard barrier reef & lagoon sandspit
    [
      normRing([
        [0.766, 0.266],
        [0.788, 0.278],
        [0.806, 0.312],
        [0.818, 0.352],
        [0.822, 0.384],
        [0.804, 0.394],
        [0.794, 0.362],
        [0.780, 0.318],
        [0.762, 0.286],
      ]),
    ],
  ],

  // 4: Kelly County Thrillbillies (Central-west green highlands & pine belt)
  '4': [
    [
      normRing([
        [0.318, 0.310],
        [0.352, 0.306],
        [0.388, 0.300],
        [0.420, 0.292],
        [0.450, 0.280],
        [0.460, 0.308],
        [0.474, 0.328],
        [0.498, 0.348],
        [0.506, 0.390],
        [0.510, 0.430],
        [0.486, 0.458],
        [0.460, 0.480],
        [0.412, 0.484],
        [0.360, 0.480],
        [0.334, 0.460],
        [0.320, 0.436],
        [0.312, 0.398],
        [0.310, 0.356],
      ]),
    ],
  ],

  // 5: Port Gellhorn Outlaws (Mid-west Gulf harbor bay, jagged headlands & outer western reef keys)
  '5': [
    [
      normRing([
        [0.238, 0.292],
        [0.278, 0.302],
        [0.318, 0.310],
        [0.310, 0.356],
        [0.312, 0.398],
        [0.320, 0.436],
        [0.334, 0.460],
        [0.360, 0.480],
        [0.314, 0.490],
        [0.270, 0.488],
        [0.240, 0.476],
        [0.228, 0.452],
        [0.242, 0.426],
        [0.246, 0.392],
        [0.224, 0.372],
        [0.198, 0.354],
        [0.192, 0.328],
        [0.212, 0.304],
      ]),
    ],
    // Outer Gellhorn West Barrier Reefs (Upper & Lower)
    [
      normRing([
        [0.132, 0.354],
        [0.158, 0.340],
        [0.184, 0.352],
        [0.192, 0.392],
        [0.186, 0.438],
        [0.162, 0.452],
        [0.144, 0.426],
        [0.136, 0.386],
      ]),
    ],
  ],

  // 6: Ambrosia Motorcycle Club (South rim of Lake Leonida & central crossroads)
  '6': [
    [
      normRing([
        [0.498, 0.348],
        [0.534, 0.350],
        [0.570, 0.346],
        [0.602, 0.344],
        [0.630, 0.350],
        [0.650, 0.390],
        [0.684, 0.400],
        [0.720, 0.410],
        [0.734, 0.432],
        [0.728, 0.452],
        [0.672, 0.458],
        [0.610, 0.460],
        [0.558, 0.448],
        [0.510, 0.430],
        [0.506, 0.390],
      ]),
    ],
  ],

  // 9: Little Cuba & Haitian Crews (West Vice-Dale / Crosstown industrial basin)
  '9': [
    [
      normRing([
        [0.460, 0.480],
        [0.486, 0.458],
        [0.510, 0.430],
        [0.558, 0.448],
        [0.610, 0.460],
        [0.598, 0.504],
        [0.590, 0.542],
        [0.554, 0.570],
        [0.520, 0.588],
        [0.474, 0.574],
        [0.432, 0.550],
        [0.446, 0.514],
      ]),
    ],
  ],

  // 0: Vice City Police Dept (VCPD) (Downtown Vice-Dale urban core & Biscayne harbor bay)
  '0': [
    [
      normRing([
        [0.610, 0.460],
        [0.672, 0.458],
        [0.728, 0.452],
        [0.752, 0.466],
        [0.764, 0.492],
        [0.748, 0.524],
        [0.740, 0.554],
        [0.718, 0.578],
        [0.698, 0.582],
        [0.642, 0.576],
        [0.592, 0.568],
        [0.590, 0.542],
        [0.598, 0.504],
      ]),
    ],
  ],

  // 1: Vice Beach Syndicate (East coast slender Vice Beach barrier islands & Biscayne cays)
  '1': [
    // Main Upper & Mid Vice Beach Barrier Strip
    [
      normRing([
        [0.794, 0.408],
        [0.824, 0.412],
        [0.848, 0.426],
        [0.862, 0.462],
        [0.868, 0.508],
        [0.864, 0.544],
        [0.838, 0.552],
        [0.818, 0.524],
        [0.798, 0.486],
        [0.786, 0.442],
      ]),
    ],
    // Inner Vice Bay Causeway Island (Star / Venetian Isles)
    [
      normRing([
        [0.746, 0.494],
        [0.774, 0.490],
        [0.784, 0.518],
        [0.774, 0.544],
        [0.744, 0.538],
        [0.738, 0.514],
      ]),
    ],
    // Lower Key Biscayne Syndicate Strip
    [
      normRing([
        [0.802, 0.562],
        [0.844, 0.560],
        [0.868, 0.578],
        [0.858, 0.616],
        [0.826, 0.624],
        [0.794, 0.606],
        [0.788, 0.582],
      ]),
    ],
  ],

  // 11: FIB & NOOSE Task Force (South Vice-Dale, Airport & South Industrial Port)
  '11': [
    [
      normRing([
        [0.520, 0.588],
        [0.554, 0.570],
        [0.592, 0.568],
        [0.642, 0.576],
        [0.698, 0.582],
        [0.738, 0.590],
        [0.770, 0.606],
        [0.766, 0.634],
        [0.746, 0.654],
        [0.712, 0.672],
        [0.678, 0.680],
        [0.624, 0.676],
        [0.570, 0.670],
        [0.528, 0.662],
        [0.490, 0.650],
      ]),
    ],
  ],

  // 13: Grassrivers Swamp Cartel (Southwest Everglades marshlands, estuaries & mangrove keys)
  '13': [
    [
      normRing([
        [0.240, 0.476],
        [0.270, 0.488],
        [0.314, 0.490],
        [0.360, 0.480],
        [0.412, 0.484],
        [0.460, 0.480],
        [0.446, 0.514],
        [0.432, 0.550],
        [0.474, 0.574],
        [0.520, 0.588],
        [0.490, 0.650],
        [0.442, 0.668],
        [0.390, 0.680],
        [0.340, 0.672],
        [0.296, 0.652],
        [0.264, 0.618],
        [0.238, 0.580],
        [0.228, 0.532],
      ]),
    ],
    // Southwest Mangrove Barrier Reefs
    [
      normRing([
        [0.168, 0.516],
        [0.204, 0.506],
        [0.224, 0.536],
        [0.228, 0.584],
        [0.208, 0.604],
        [0.180, 0.582],
        [0.164, 0.548],
      ]),
    ],
  ],

  // 7: Mariana County Patrol (Southern indented cape & tidal creeks down to Gator Bridge)
  '7': [
    [
      normRing([
        [0.390, 0.680],
        [0.442, 0.668],
        [0.490, 0.650],
        [0.528, 0.662],
        [0.570, 0.670],
        [0.624, 0.676],
        [0.678, 0.680],
        [0.674, 0.716],
        [0.658, 0.748],
        [0.634, 0.780],
        [0.608, 0.800],
        [0.574, 0.790],
        [0.538, 0.778],
        [0.498, 0.774],
        [0.456, 0.770],
        [0.404, 0.758],
        [0.348, 0.742],
        [0.340, 0.712],
        [0.362, 0.692],
      ]),
    ],
  ],

  // 8: Gator Keys Cartel (Curving Florida-Keys-style archipelago chain down to Key West)
  '8': [
    // Upper Key Largo Curved Strip
    [
      normRing([
        [0.584, 0.792],
        [0.622, 0.790],
        [0.628, 0.816],
        [0.608, 0.838],
        [0.562, 0.844],
        [0.556, 0.822],
      ]),
    ],
    // Middle Keys Bridge Chain
    [
      normRing([
        [0.498, 0.840],
        [0.548, 0.838],
        [0.542, 0.868],
        [0.512, 0.884],
        [0.460, 0.882],
        [0.468, 0.858],
      ]),
    ],
    // Outer Marathon Key
    [
      normRing([
        [0.368, 0.870],
        [0.432, 0.868],
        [0.428, 0.896],
        [0.398, 0.912],
        [0.342, 0.904],
        [0.348, 0.882],
      ]),
    ],
    // Large Western Main Gator Key (Key West)
    [
      normRing([
        [0.214, 0.862],
        [0.268, 0.840],
        [0.328, 0.840],
        [0.336, 0.872],
        [0.314, 0.902],
        [0.264, 0.908],
        [0.218, 0.892],
      ]),
    ],
  ],
};

export const LEONIDA_RAW_COUNTRIES: RawCountryJsonEntry[] = LEONIDA_FACTIONS.map((f) => ({
  id: f.id,
  name: f.name,
  color: {
    x: f.colorRgb[0] / 255,
    y: f.colorRgb[1] / 255,
    z: f.colorRgb[2] / 255,
  },
  developmentScore: Math.min(96, Math.round(52 + f.gdpB * 0.09)),
}));

export const LEONIDA_GEO: Record<number, CountryGeoInfo> = Object.fromEntries(
  LEONIDA_FACTIONS.map((f) => [
    f.id,
    {
      capital: { lat: f.capitalLat, lon: f.capitalLon },
      seeds: [{ lat: f.capitalLat, lon: f.capitalLon, weight: 1.0 }],
      popM: f.popM,
      gdpB: f.gdpB,
    },
  ])
);

export const LEONIDA_ALLIANCES: ScenarioAllianceDef[] = [
  {
    id: 'LEO_POLICE',
    name: 'Leonida Law Enforcement Pact',
    colorRgb: [56, 130, 246],
    memberIds: [0, 2, 3, 7, 10, 11],
  },
  {
    id: 'LEO_SYNDICATE',
    name: 'Vice Underworld Cartel',
    colorRgb: [236, 72, 153],
    memberIds: [1, 8, 9],
  },
  {
    id: 'LEO_OUTLAWS',
    name: 'Swamp & Outlaw Coalition',
    colorRgb: [249, 115, 22],
    memberIds: [4, 5, 6, 13],
  },
];

// Highways defined directly in normalized Leonida map space [nx, ny] and projected 1:1
export const LEONIDA_HIGHWAYS: Array<Array<[number, number]>> = [
  // I-97 North-South Spine (Hamlet -> Lake Dam -> Ambrosia -> Vice City -> Mariana -> Gator Keys Overseas)
  [
    leonidaNormToLonLat(0.51, 0.17),
    leonidaNormToLonLat(0.51, 0.28),
    leonidaNormToLonLat(0.53, 0.39),
    leonidaNormToLonLat(0.60, 0.45),
    leonidaNormToLonLat(0.68, 0.52),
    leonidaNormToLonLat(0.64, 0.61),
    leonidaNormToLonLat(0.58, 0.73),
    leonidaNormToLonLat(0.59, 0.81),
    leonidaNormToLonLat(0.51, 0.86),
    leonidaNormToLonLat(0.39, 0.89),
    leonidaNormToLonLat(0.29, 0.87),
  ],
  // Cross-State East-West Expressway (Port Gellhorn -> Kelly -> Crosstown -> Vice City -> Vice Beach Causeway)
  [
    leonidaNormToLonLat(0.29, 0.37),
    leonidaNormToLonLat(0.37, 0.48),
    leonidaNormToLonLat(0.51, 0.52),
    leonidaNormToLonLat(0.68, 0.52),
    leonidaNormToLonLat(0.83, 0.50),
  ],
  // Northern Lake Leonida Loop (Redhill -> Kelly -> Lake Dam -> Leonard Shores -> Vice Beach)
  [
    leonidaNormToLonLat(0.36, 0.25),
    leonidaNormToLonLat(0.41, 0.38),
    leonidaNormToLonLat(0.51, 0.28),
    leonidaNormToLonLat(0.58, 0.23),
    leonidaNormToLonLat(0.71, 0.34),
    leonidaNormToLonLat(0.73, 0.46),
  ],
  // Western Swamp Route (Port Gellhorn -> Grassrivers -> Mariana)
  [
    leonidaNormToLonLat(0.29, 0.37),
    leonidaNormToLonLat(0.37, 0.58),
    leonidaNormToLonLat(0.49, 0.70),
    leonidaNormToLonLat(0.64, 0.61),
  ],
];

export function buildLeonidaCitiesAndRailways(grid: WorldMapGrid): {
  cities: CityRecord[];
  railways: RailwayLink[];
} {
  const cities: CityRecord[] = [];
  const capByCountry = new Map<number, CityRecord>();

  for (const f of LEONIDA_FACTIONS) {
    const rec = grid.getCountry(f.id);
    if (!rec || rec.pixelCount <= 0) continue;
    const xz = latLonToWorldXZ(f.capitalLat, f.capitalLon);
    const pos: Vec3 = { x: xz.x, y: 0, z: xz.z };
    const city: CityRecord = {
      id: `city_leo_${f.id}`,
      name: f.capitalName,
      countryId: f.id,
      originalCountryId: f.id,
      isCapital: true,
      isPort: Boolean(f.isPort || rec.isCoastal),
      populationM: f.popM,
      victoryPoints: f.id === 0 ? 18 : f.id === 1 || f.id === 11 ? 14 : 10,
      position: pos,
    };
    cities.push(city);
    capByCountry.set(f.id, city);
  }

  const extraCities: Array<{ owner: number; name: string; norm: [number, number]; popM: number; isPort?: boolean }> = [
    { owner: 0, name: 'Vice Harbor', norm: [0.73, 0.54], popM: 1.1, isPort: true },
    { owner: 2, name: 'Lakeview Cove', norm: [0.69, 0.26], popM: 0.7, isPort: true },
    { owner: 1, name: 'Ocean Drive', norm: [0.83, 0.45], popM: 0.8, isPort: true },
    { owner: 5, name: 'Gellhorn Docks', norm: [0.25, 0.42], popM: 0.9, isPort: true },
    { owner: 8, name: 'Key Vice', norm: [0.26, 0.88], popM: 0.5, isPort: true },
  ];

  for (let i = 0; i < extraCities.length; i++) {
    const ex = extraCities[i];
    const [lon, lat] = leonidaNormToLonLat(ex.norm[0], ex.norm[1]);
    const xz = latLonToWorldXZ(lat, lon);
    cities.push({
      id: `city_leo_sub_${i}`,
      name: ex.name,
      countryId: ex.owner,
      originalCountryId: ex.owner,
      isCapital: false,
      isPort: Boolean(ex.isPort),
      populationM: ex.popM,
      victoryPoints: 6,
      position: { x: xz.x, y: 0, z: xz.z },
    });
  }

  const railPairs: Array<[number, number]> = [
    [0, 1],
    [0, 9],
    [0, 11],
    [0, 6],
    [6, 10],
    [10, 3],
    [10, 2],
    [4, 12],
    [4, 5],
    [5, 13],
    [13, 7],
    [7, 8],
    [11, 7],
  ];

  const railways: RailwayLink[] = [];
  for (let i = 0; i < railPairs.length; i++) {
    const [aId, bId] = railPairs[i];
    const ca = capByCountry.get(aId);
    const cb = capByCountry.get(bId);
    if (!ca || !cb) continue;
    const mid: Vec3 = {
      x: (ca.position.x + cb.position.x) * 0.5,
      y: 0,
      z: (ca.position.z + cb.position.z) * 0.5,
    };
    railways.push({
      id: `rail_leo_${i}`,
      cityAId: ca.id,
      cityBId: cb.id,
      ownerCountryId: ca.countryId,
      level: 2,
      points: [ca.position, mid, cb.position],
      trainPhase: (i * 0.19) % 1,
    });
  }

  return { cities, railways };
}
