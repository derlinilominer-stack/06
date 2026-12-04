// ============================================================================
// countryGeoData.ts — Geographic lat/lon anchors for countries_4fd76059.json
// Projection calibrated directly against TerrainMap_ee29291a.png (5632 x 2112):
//   lon in [-180, +180]  -> u = (lon + 180) / 360
//   lat in [-60.2, +74.5] -> v = (74.5 - lat) / 134.7
// Multi-seed anchors let large nations (Russia, USA, Canada, China, Brazil,
// Australia, India) span their true continents accurately on the map.
// ============================================================================

export interface GeoSeed {
  lat: number;
  lon: number;
  weight?: number; // >1 expands Voronoi influence, <1 shrinks for city-states
}

export interface CountryGeoInfo {
  seeds: GeoSeed[];
  capital: { lat: number; lon: number };
  popM?: number;     // millions
  gdpB?: number;     // $ billions
}

export const MAP_LON_MIN = -180;
export const MAP_LON_SPAN = 360;
export const MAP_LAT_TOP = 74.5;
export const MAP_LAT_SPAN = 134.7;

export const WORLD_WIDTH = 240;
export const WORLD_HEIGHT = 90; // 240 / 90 = 2.6667 = 5632 / 2112 exact match!

export function latLonToUV(lat: number, lon: number): { u: number; v: number } {
  const u = Math.max(0, Math.min(1, (lon - MAP_LON_MIN) / MAP_LON_SPAN));
  const v = Math.max(0, Math.min(1, (MAP_LAT_TOP - lat) / MAP_LAT_SPAN));
  return { u, v };
}

export function uvToWorldXZ(u: number, v: number): { x: number; z: number } {
  // Unity / Three.js XZ ground plane: +X right (east), +Z down (south)
  const x = (u - 0.5) * WORLD_WIDTH;
  const z = (v - 0.5) * WORLD_HEIGHT;
  return { x, z };
}

export function worldXZToUV(x: number, z: number): { u: number; v: number } {
  const u = x / WORLD_WIDTH + 0.5;
  const v = z / WORLD_HEIGHT + 0.5;
  return { u, v };
}

export function latLonToWorldXZ(lat: number, lon: number): { x: number; z: number } {
  const { u, v } = latLonToUV(lat, lon);
  return uvToWorldXZ(u, v);
}

// Authoritative geographic anchors keyed by country ID from countries_4fd76059.json
export const COUNTRY_GEO: Record<number, CountryGeoInfo> = {
  0:   { capital: { lat: 52.52, lon: 13.40 }, seeds: [{ lat: 51.2, lon: 10.4, weight: 1.05 }], popM: 84, gdpB: 4450 }, // Germany
  1:   { capital: { lat: 50.85, lon: 4.35 },  seeds: [{ lat: 50.6, lon: 4.5, weight: 0.7 }], popM: 11.7, gdpB: 630 },   // Belgium
  2:   { capital: { lat: 52.37, lon: 4.90 },  seeds: [{ lat: 52.3, lon: 5.5, weight: 0.72 }], popM: 17.8, gdpB: 1120 },  // Netherlands
  3:   { capital: { lat: 49.61, lon: 6.13 },  seeds: [{ lat: 49.8, lon: 6.1, weight: 0.45 }], popM: 0.66, gdpB: 86 },   // Luxembourg
  4:   { capital: { lat: 48.86, lon: 2.35 },  seeds: [{ lat: 46.8, lon: 2.5, weight: 1.15 }], popM: 68, gdpB: 3050 },   // France
  5:   { capital: { lat: 51.51, lon: -0.13 }, seeds: [{ lat: 53.5, lon: -1.8, weight: 1.0 }, { lat: 57.0, lon: -4.0, weight: 0.9 }], popM: 67, gdpB: 3340 }, // England / UK
  6:   { capital: { lat: 53.35, lon: -6.26 }, seeds: [{ lat: 53.3, lon: -7.8, weight: 0.8 }], popM: 5.2, gdpB: 545 },   // Ireland
  7:   { capital: { lat: 52.23, lon: 21.01 }, seeds: [{ lat: 52.1, lon: 19.3, weight: 1.0 }], popM: 37.7, gdpB: 840 },  // Poland
  8:   { capital: { lat: 50.08, lon: 14.44 }, seeds: [{ lat: 49.8, lon: 15.5, weight: 0.8 }], popM: 10.8, gdpB: 330 },  // Czechia
  9:   { capital: { lat: 48.21, lon: 16.37 }, seeds: [{ lat: 47.6, lon: 14.3, weight: 0.82 }], popM: 9.1, gdpB: 515 },  // Austria
  11:  { capital: { lat: 41.90, lon: 12.50 }, seeds: [{ lat: 43.2, lon: 12.2, weight: 0.95 }, { lat: 39.2, lon: 16.0, weight: 0.85 }], popM: 59, gdpB: 2250 }, // Italy
  12:  { capital: { lat: 46.95, lon: 7.45 },  seeds: [{ lat: 46.8, lon: 8.2, weight: 0.72 }], popM: 8.8, gdpB: 885 },   // Switzerland
  13:  { capital: { lat: 40.42, lon: -3.70 }, seeds: [{ lat: 40.2, lon: -3.6, weight: 1.1 }], popM: 48, gdpB: 1580 },   // Spain
  14:  { capital: { lat: 44.43, lon: 26.10 }, seeds: [{ lat: 45.8, lon: 25.0, weight: 0.95 }], popM: 19, gdpB: 350 },   // Romania
  15:  { capital: { lat: 43.86, lon: 18.41 }, seeds: [{ lat: 44.1, lon: 17.7, weight: 0.65 }], popM: 3.2, gdpB: 27 },   // Bosnia
  16:  { capital: { lat: 47.50, lon: 19.04 }, seeds: [{ lat: 47.2, lon: 19.4, weight: 0.82 }], popM: 9.6, gdpB: 212 },  // Hungary
  17:  { capital: { lat: 38.72, lon: -9.14 }, seeds: [{ lat: 39.7, lon: -8.1, weight: 0.8 }], popM: 10.4, gdpB: 287 },  // Portugal
  18:  { capital: { lat: 45.81, lon: 15.98 }, seeds: [{ lat: 45.2, lon: 15.8, weight: 0.72 }], popM: 3.8, gdpB: 82 },   // Croatia
  19:  { capital: { lat: 44.79, lon: 20.45 }, seeds: [{ lat: 44.1, lon: 20.8, weight: 0.78 }], popM: 6.6, gdpB: 75 },   // Serbia
  20:  { capital: { lat: 41.33, lon: 19.82 }, seeds: [{ lat: 41.1, lon: 20.1, weight: 0.62 }], popM: 2.8, gdpB: 23 },   // Albania
  21:  { capital: { lat: 42.44, lon: 19.26 }, seeds: [{ lat: 42.7, lon: 19.3, weight: 0.55 }], popM: 0.62, gdpB: 7.4 }, // Montenegro
  22:  { capital: { lat: 42.70, lon: 23.32 }, seeds: [{ lat: 42.7, lon: 25.4, weight: 0.85 }], popM: 6.4, gdpB: 101 },  // Bulgaria
  23:  { capital: { lat: 37.98, lon: 23.73 }, seeds: [{ lat: 39.2, lon: 22.3, weight: 0.9 }], popM: 10.4, gdpB: 239 },  // Greece
  24:  { capital: { lat: 39.93, lon: 32.86 }, seeds: [{ lat: 39.0, lon: 31.0, weight: 1.1 }, { lat: 39.2, lon: 39.5, weight: 1.05 }], popM: 85, gdpB: 1150 }, // Turkey
  25:  { capital: { lat: 46.06, lon: 14.51 }, seeds: [{ lat: 46.1, lon: 14.8, weight: 0.58 }], popM: 2.1, gdpB: 68 },   // Slovenia
  26:  { capital: { lat: 50.45, lon: 30.52 }, seeds: [{ lat: 49.5, lon: 28.0, weight: 1.1 }, { lat: 48.5, lon: 35.0, weight: 1.05 }], popM: 38, gdpB: 178 }, // Ukraine
  27:  { capital: { lat: 47.01, lon: 28.86 }, seeds: [{ lat: 47.2, lon: 28.6, weight: 0.6 }], popM: 2.5, gdpB: 16.5 },  // Moldova
  28:  { capital: { lat: 53.90, lon: 27.57 }, seeds: [{ lat: 53.6, lon: 28.0, weight: 0.95 }], popM: 9.2, gdpB: 72 },   // Belarus
  29:  { capital: { lat: 54.69, lon: 25.28 }, seeds: [{ lat: 55.2, lon: 24.0, weight: 0.72 }], popM: 2.8, gdpB: 78 },   // Lithuania
  30:  { capital: { lat: 56.95, lon: 24.11 }, seeds: [{ lat: 56.9, lon: 24.7, weight: 0.72 }], popM: 1.88, gdpB: 43 },  // Latvia
  31:  { capital: { lat: 59.44, lon: 24.75 }, seeds: [{ lat: 58.7, lon: 25.4, weight: 0.72 }], popM: 1.36, gdpB: 41 },  // Estonia
  32:  { capital: { lat: 60.17, lon: 24.94 }, seeds: [{ lat: 63.0, lon: 26.0, weight: 1.05 }, { lat: 67.5, lon: 26.5, weight: 0.95 }], popM: 5.6, gdpB: 300 }, // Finland
  33:  { capital: { lat: 59.33, lon: 18.07 }, seeds: [{ lat: 59.0, lon: 15.5, weight: 1.0 }, { lat: 64.5, lon: 18.5, weight: 0.95 }], popM: 10.5, gdpB: 593 }, // Sweden
  34:  { capital: { lat: 59.91, lon: 10.75 }, seeds: [{ lat: 61.5, lon: 8.5, weight: 0.95 }, { lat: 68.5, lon: 17.5, weight: 0.9 }], popM: 5.5, gdpB: 485 }, // Norway
  35:  {
    capital: { lat: 55.75, lon: 37.62 },
    seeds: [
      { lat: 56.5, lon: 37.5, weight: 1.35 },
      { lat: 61.0, lon: 48.0, weight: 1.45 },
      { lat: 58.0, lon: 68.0, weight: 1.55 },
      { lat: 62.0, lon: 92.0, weight: 1.65 },
      { lat: 64.0, lon: 125.0, weight: 1.65 },
      { lat: 65.0, lon: 162.0, weight: 1.5 },
      { lat: 48.0, lon: 135.0, weight: 1.25 },
    ],
    popM: 144, gdpB: 2200,
  }, // Russia
  36:  { capital: { lat: 51.16, lon: 71.47 }, seeds: [{ lat: 48.5, lon: 57.0, weight: 1.2 }, { lat: 48.5, lon: 74.0, weight: 1.25 }], popM: 20, gdpB: 260 }, // Kazakhstan
  37:  { capital: { lat: 41.30, lon: 69.24 }, seeds: [{ lat: 41.5, lon: 64.5, weight: 0.98 }], popM: 36, gdpB: 90 },   // Uzbekistan
  38:  { capital: { lat: 37.96, lon: 58.33 }, seeds: [{ lat: 39.1, lon: 59.2, weight: 0.98 }], popM: 6.5, gdpB: 60 },  // Turkmenistan
  39:  { capital: { lat: 40.41, lon: 49.87 }, seeds: [{ lat: 40.3, lon: 47.8, weight: 0.72 }], popM: 10.1, gdpB: 72 }, // Azerbaijan
  40:  { capital: { lat: 41.72, lon: 44.83 }, seeds: [{ lat: 42.1, lon: 43.4, weight: 0.72 }], popM: 3.7, gdpB: 30 },  // Georgia
  41:  { capital: { lat: 35.69, lon: 51.39 }, seeds: [{ lat: 33.5, lon: 50.5, weight: 1.15 }, { lat: 31.5, lon: 57.5, weight: 1.15 }], popM: 89, gdpB: 400 }, // Iran
  42:  { capital: { lat: 40.18, lon: 44.51 }, seeds: [{ lat: 40.2, lon: 44.9, weight: 0.6 }], popM: 2.8, gdpB: 24 },   // Armenia
  43:  { capital: { lat: 33.31, lon: 44.36 }, seeds: [{ lat: 33.2, lon: 43.7, weight: 1.05 }], popM: 45, gdpB: 250 },  // Iraq
  44:  { capital: { lat: 33.51, lon: 36.29 }, seeds: [{ lat: 35.0, lon: 38.5, weight: 0.88 }], popM: 23, gdpB: 20 },   // Syria
  45:  { capital: { lat: 31.95, lon: 35.93 }, seeds: [{ lat: 31.2, lon: 36.8, weight: 0.78 }], popM: 11.3, gdpB: 50 }, // Jordan
  46:  { capital: { lat: 31.77, lon: 35.21 }, seeds: [{ lat: 31.8, lon: 34.9, weight: 0.65 }], popM: 9.7, gdpB: 520 }, // Israel
  47:  { capital: { lat: 24.71, lon: 46.67 }, seeds: [{ lat: 24.5, lon: 44.5, weight: 1.3 }, { lat: 20.0, lon: 50.0, weight: 1.2 }], popM: 36, gdpB: 1070 }, // Saudi Arabia
  48:  { capital: { lat: 30.04, lon: 31.24 }, seeds: [{ lat: 27.0, lon: 30.0, weight: 1.15 }], popM: 112, gdpB: 395 }, // Egypt
  49:  { capital: { lat: 24.45, lon: 54.38 }, seeds: [{ lat: 24.1, lon: 54.5, weight: 0.82 }], popM: 9.5, gdpB: 509 }, // UAE
  50:  { capital: { lat: 34.55, lon: 69.21 }, seeds: [{ lat: 33.9, lon: 66.0, weight: 1.05 }], popM: 42, gdpB: 17 },   // Afghanistan
  51:  { capital: { lat: 33.68, lon: 73.05 }, seeds: [{ lat: 29.8, lon: 69.2, weight: 1.08 }], popM: 240, gdpB: 340 }, // Pakistan
  52:  {
    capital: { lat: 28.61, lon: 77.21 },
    seeds: [
      { lat: 25.0, lon: 78.0, weight: 1.35 },
      { lat: 17.0, lon: 78.0, weight: 1.3 },
      { lat: 24.0, lon: 86.0, weight: 1.15 },
    ],
    popM: 1420, gdpB: 3570,
  }, // India
  53:  { capital: { lat: 42.87, lon: 74.57 }, seeds: [{ lat: 41.4, lon: 74.8, weight: 0.85 }], popM: 7.0, gdpB: 14 }, // Kyrgyzstan
  54:  { capital: { lat: 38.56, lon: 68.78 }, seeds: [{ lat: 38.6, lon: 71.0, weight: 0.8 }], popM: 10.1, gdpB: 12 }, // Tajikistan
  57:  { capital: { lat: 47.89, lon: 106.90 }, seeds: [{ lat: 47.0, lon: 96.0, weight: 1.2 }, { lat: 47.0, lon: 109.0, weight: 1.2 }], popM: 3.4, gdpB: 20 }, // Mongolia
  58:  {
    capital: { lat: 39.90, lon: 116.41 },
    seeds: [
      { lat: 36.0, lon: 114.0, weight: 1.45 },
      { lat: 28.0, lon: 113.0, weight: 1.35 },
      { lat: 35.0, lon: 102.0, weight: 1.45 },
      { lat: 34.0, lon: 86.0, weight: 1.45 },
      { lat: 42.0, lon: 86.0, weight: 1.4 },
      { lat: 45.0, lon: 125.0, weight: 1.25 },
    ],
    popM: 1410, gdpB: 18000,
  }, // China
  59:  { capital: { lat: 39.04, lon: 125.76 }, seeds: [{ lat: 39.9, lon: 126.9, weight: 0.85 }], popM: 26, gdpB: 30 },  // North Korea
  60:  { capital: { lat: 37.57, lon: 126.98 }, seeds: [{ lat: 36.2, lon: 127.8, weight: 0.82 }], popM: 51.7, gdpB: 1710 }, // South Korea
  61:  { capital: { lat: 35.68, lon: 139.65 }, seeds: [{ lat: 36.2, lon: 138.0, weight: 1.05 }, { lat: 43.2, lon: 142.5, weight: 0.95 }], popM: 125, gdpB: 4210 }, // Japan
  62:  { capital: { lat: 17.97, lon: 102.63 }, seeds: [{ lat: 19.3, lon: 103.3, weight: 0.85 }], popM: 7.6, gdpB: 15 },  // Laos
  63:  { capital: { lat: 21.03, lon: 105.85 }, seeds: [{ lat: 21.0, lon: 105.8, weight: 0.88 }, { lat: 12.0, lon: 108.0, weight: 0.85 }], popM: 98, gdpB: 430 }, // Vietnam
  64:  { capital: { lat: 25.03, lon: 121.57 }, seeds: [{ lat: 23.7, lon: 121.0, weight: 0.78 }], popM: 23.5, gdpB: 755 }, // Taiwan
  65:  { capital: { lat: 14.60, lon: 120.98 }, seeds: [{ lat: 15.0, lon: 121.0, weight: 0.95 }, { lat: 8.5, lon: 124.5, weight: 0.9 }], popM: 117, gdpB: 437 }, // Philippines
  66:  { capital: { lat: -6.21, lon: 106.85 }, seeds: [{ lat: -1.5, lon: 102.0, weight: 1.1 }, { lat: -7.2, lon: 110.0, weight: 1.0 }, { lat: -1.0, lon: 114.5, weight: 1.1 }, { lat: -2.5, lon: 121.5, weight: 1.0 }, { lat: -4.0, lon: 137.0, weight: 1.0 }], popM: 277, gdpB: 1370 }, // Indonesia
  68:  { capital: { lat: -9.44, lon: 147.18 }, seeds: [{ lat: -6.0, lon: 145.0, weight: 1.05 }], popM: 10.3, gdpB: 31 }, // Papua New Guinea
  69:  { capital: { lat: -35.28, lon: 149.13 }, seeds: [{ lat: -24.5, lon: 122.0, weight: 1.55 }, { lat: -24.0, lon: 142.0, weight: 1.55 }], popM: 26.6, gdpB: 1720 }, // Australia
  70:  { capital: { lat: 3.14, lon: 101.69 }, seeds: [{ lat: 3.8, lon: 102.2, weight: 0.85 }, { lat: 3.2, lon: 114.5, weight: 0.85 }], popM: 34, gdpB: 400 }, // Malaysia
  71:  { capital: { lat: 13.76, lon: 100.50 }, seeds: [{ lat: 15.5, lon: 101.2, weight: 0.95 }], popM: 71.8, gdpB: 515 }, // Thailand
  72:  { capital: { lat: 11.56, lon: 104.92 }, seeds: [{ lat: 12.6, lon: 104.9, weight: 0.78 }], popM: 16.9, gdpB: 31 }, // Cambodia
  73:  { capital: { lat: 19.76, lon: 96.07 }, seeds: [{ lat: 21.5, lon: 96.2, weight: 1.02 }], popM: 54.6, gdpB: 64 },  // Myanmar
  74:  { capital: { lat: 23.81, lon: 90.41 }, seeds: [{ lat: 23.8, lon: 90.3, weight: 0.8 }], popM: 173, gdpB: 437 },   // Bangladesh
  76:  { capital: { lat: 27.47, lon: 89.64 }, seeds: [{ lat: 27.5, lon: 90.4, weight: 0.55 }], popM: 0.79, gdpB: 2.9 }, // Bhutan
  77:  {
    capital: { lat: 38.90, lon: -77.04 },
    seeds: [
      { lat: 41.0, lon: -116.0, weight: 1.45 },
      { lat: 39.0, lon: -99.0, weight: 1.5 },
      { lat: 38.0, lon: -83.0, weight: 1.4 },
      { lat: 64.5, lon: -152.0, weight: 1.35 },
    ],
    popM: 335, gdpB: 27300,
  }, // United States
  78:  {
    capital: { lat: 45.42, lon: -75.70 },
    seeds: [
      { lat: 57.0, lon: -120.0, weight: 1.55 },
      { lat: 56.0, lon: -97.0, weight: 1.55 },
      { lat: 53.0, lon: -72.0, weight: 1.45 },
      { lat: 67.0, lon: -102.0, weight: 1.45 },
    ],
    popM: 40, gdpB: 2140,
  }, // Canada
  79:  { capital: { lat: 19.43, lon: -99.13 }, seeds: [{ lat: 26.0, lon: -104.0, weight: 1.25 }, { lat: 20.0, lon: -99.0, weight: 1.15 }], popM: 128, gdpB: 1790 }, // Mexico
  80:  { capital: { lat: 14.63, lon: -90.51 }, seeds: [{ lat: 15.6, lon: -90.3, weight: 0.72 }], popM: 18, gdpB: 102 },  // Guatemala
  81:  { capital: { lat: 14.07, lon: -87.19 }, seeds: [{ lat: 14.8, lon: -86.6, weight: 0.72 }], popM: 10.6, gdpB: 34 }, // Honduras
  82:  { capital: { lat: 17.25, lon: -88.77 }, seeds: [{ lat: 17.2, lon: -88.5, weight: 0.52 }], popM: 0.41, gdpB: 3.2 }, // Belize
  83:  { capital: { lat: 13.69, lon: -89.22 }, seeds: [{ lat: 13.8, lon: -88.9, weight: 0.52 }], popM: 6.3, gdpB: 34 },  // El Salvador
  84:  { capital: { lat: 12.11, lon: -86.24 }, seeds: [{ lat: 12.9, lon: -85.2, weight: 0.75 }], popM: 7.0, gdpB: 17.8 }, // Nicaragua
  85:  { capital: { lat: 9.93, lon: -84.09 },  seeds: [{ lat: 10.0, lon: -84.2, weight: 0.65 }], popM: 5.2, gdpB: 86 },  // Costa Rica
  86:  { capital: { lat: 8.98, lon: -79.52 },  seeds: [{ lat: 8.6, lon: -80.2, weight: 0.68 }], popM: 4.4, gdpB: 83 },   // Panama
  87:  { capital: { lat: 4.71, lon: -74.07 },  seeds: [{ lat: 4.5, lon: -73.8, weight: 1.15 }], popM: 52, gdpB: 363 },   // Colombia
  88:  { capital: { lat: 10.48, lon: -66.90 }, seeds: [{ lat: 7.5, lon: -66.2, weight: 1.1 }], popM: 28.8, gdpB: 98 },  // Venezuela
  89:  {
    capital: { lat: -15.79, lon: -47.88 },
    seeds: [
      { lat: -5.0, lon: -60.0, weight: 1.55 },
      { lat: -10.0, lon: -46.0, weight: 1.55 },
      { lat: -21.0, lon: -49.0, weight: 1.35 },
    ],
    popM: 216, gdpB: 2170,
  }, // Brazil
  90:  { capital: { lat: 5.85, lon: -55.20 },  seeds: [{ lat: 4.0, lon: -56.0, weight: 0.72 }], popM: 0.62, gdpB: 3.8 }, // Suriname
  91:  { capital: { lat: 6.80, lon: -58.16 },  seeds: [{ lat: 5.0, lon: -59.0, weight: 0.75 }], popM: 0.81, gdpB: 16.8 }, // Guyana
  92:  { capital: { lat: 4.92, lon: -52.31 },  seeds: [{ lat: 4.0, lon: -53.2, weight: 0.65 }], popM: 0.31, gdpB: 5.0 }, // French Guiana
  93:  { capital: { lat: -12.05, lon: -77.04 }, seeds: [{ lat: -10.0, lon: -75.5, weight: 1.2 }], popM: 34, gdpB: 267 }, // Peru
  94:  { capital: { lat: -0.18, lon: -78.47 }, seeds: [{ lat: -1.5, lon: -78.5, weight: 0.82 }], popM: 18, gdpB: 118 }, // Ecuador
  95:  { capital: { lat: -16.50, lon: -68.15 }, seeds: [{ lat: -16.5, lon: -64.5, weight: 1.15 }], popM: 12.4, gdpB: 45 }, // Bolivia
  96:  { capital: { lat: -34.60, lon: -58.38 }, seeds: [{ lat: -32.0, lon: -64.0, weight: 1.35 }, { lat: -44.0, lon: -68.0, weight: 1.25 }], popM: 46, gdpB: 640 }, // Argentina
  97:  { capital: { lat: -33.45, lon: -70.67 }, seeds: [{ lat: -27.0, lon: -70.2, weight: 0.85 }, { lat: -41.0, lon: -72.8, weight: 0.85 }], popM: 19.6, gdpB: 335 }, // Chile
  98:  { capital: { lat: -25.26, lon: -57.58 }, seeds: [{ lat: -23.4, lon: -58.4, weight: 0.92 }], popM: 6.8, gdpB: 43 }, // Paraguay
  99:  { capital: { lat: -34.90, lon: -56.16 }, seeds: [{ lat: -32.8, lon: -56.0, weight: 0.78 }], popM: 3.4, gdpB: 77 }, // Uruguay
  100: { capital: { lat: -25.75, lon: 28.23 }, seeds: [{ lat: -29.0, lon: 24.5, weight: 1.25 }], popM: 60.4, gdpB: 377 }, // South Africa
  101: { capital: { lat: -22.56, lon: 17.08 }, seeds: [{ lat: -22.0, lon: 17.5, weight: 1.15 }], popM: 2.6, gdpB: 12.4 }, // Namibia
  102: { capital: { lat: -24.63, lon: 25.91 }, seeds: [{ lat: -22.3, lon: 24.5, weight: 1.08 }], popM: 2.6, gdpB: 19.4 }, // Botswana
  103: { capital: { lat: -26.31, lon: 31.13 }, seeds: [{ lat: -26.5, lon: 31.5, weight: 0.5 }], popM: 1.2, gdpB: 4.8 },  // Eswatini
  104: { capital: { lat: -13.96, lon: 33.77 }, seeds: [{ lat: -13.2, lon: 34.0, weight: 0.75 }], popM: 20.9, gdpB: 14 }, // Malawi
  105: { capital: { lat: -17.83, lon: 31.05 }, seeds: [{ lat: -19.0, lon: 29.8, weight: 0.95 }], popM: 16.6, gdpB: 26 }, // Zimbabwe
  106: { capital: { lat: -4.44, lon: 15.27 },  seeds: [{ lat: -2.0, lon: 22.0, weight: 1.35 }, { lat: -6.0, lon: 25.5, weight: 1.2 }], popM: 102, gdpB: 66 }, // DRC
  107: { capital: { lat: -8.84, lon: 13.23 },  seeds: [{ lat: -12.3, lon: 17.5, weight: 1.2 }], popM: 36.6, gdpB: 84 }, // Angola
  108: { capital: { lat: -15.39, lon: 28.32 }, seeds: [{ lat: -13.5, lon: 27.8, weight: 1.05 }], popM: 20.5, gdpB: 28 }, // Zambia
  109: { capital: { lat: -6.16, lon: 35.75 },  seeds: [{ lat: -6.4, lon: 34.8, weight: 1.15 }], popM: 67, gdpB: 79 }, // Tanzania
  110: { capital: { lat: -1.94, lon: 30.06 },  seeds: [{ lat: -2.0, lon: 29.9, weight: 0.5 }], popM: 14, gdpB: 14 }, // Rwanda
  111: { capital: { lat: -3.36, lon: 29.36 },  seeds: [{ lat: -3.4, lon: 29.9, weight: 0.5 }], popM: 13.2, gdpB: 2.6 }, // Burundi
  113: { capital: { lat: 0.35, lon: 32.58 },   seeds: [{ lat: 1.3, lon: 32.4, weight: 0.8 }], popM: 48.5, gdpB: 49 }, // Uganda
  114: { capital: { lat: 36.81, lon: 10.18 },  seeds: [{ lat: 34.5, lon: 9.5, weight: 0.78 }], popM: 12.4, gdpB: 48 }, // Tunisia
  115: { capital: { lat: 34.02, lon: -6.84 },  seeds: [{ lat: 31.8, lon: -6.5, weight: 1.05 }], popM: 37.8, gdpB: 141 }, // Morocco
  117: { capital: { lat: 18.07, lon: -15.96 }, seeds: [{ lat: 20.5, lon: -10.5, weight: 1.15 }], popM: 4.8, gdpB: 10.6 }, // Mauritania
  119: { capital: { lat: 36.75, lon: 3.06 },   seeds: [{ lat: 29.0, lon: 2.5, weight: 1.35 }], popM: 45.6, gdpB: 239 }, // Algeria
  120: { capital: { lat: 32.89, lon: 13.19 },  seeds: [{ lat: 27.0, lon: 17.5, weight: 1.3 }], popM: 6.9, gdpB: 50 }, // Libya
  121: { capital: { lat: 13.51, lon: 2.13 },   seeds: [{ lat: 17.5, lon: 9.0, weight: 1.2 }], popM: 27, gdpB: 16.8 }, // Niger
  122: { capital: { lat: 12.13, lon: 15.06 },  seeds: [{ lat: 15.5, lon: 18.8, weight: 1.2 }], popM: 18.3, gdpB: 13 }, // Chad
  123: { capital: { lat: 15.50, lon: 32.56 },  seeds: [{ lat: 16.0, lon: 30.0, weight: 1.3 }], popM: 48, gdpB: 30 }, // Sudan
  124: { capital: { lat: 4.86, lon: 31.57 },   seeds: [{ lat: 7.2, lon: 30.2, weight: 1.05 }], popM: 11, gdpB: 7 }, // South Sudan
  125: { capital: { lat: 9.03, lon: 38.74 },   seeds: [{ lat: 9.0, lon: 39.5, weight: 1.18 }], popM: 126, gdpB: 163 }, // Ethiopia
  126: { capital: { lat: 15.32, lon: 38.93 },  seeds: [{ lat: 15.3, lon: 39.0, weight: 0.72 }], popM: 3.7, gdpB: 2.4 }, // Eritrea
  127: { capital: { lat: 2.05, lon: 45.32 },   seeds: [{ lat: 5.5, lon: 46.5, weight: 1.05 }], popM: 18.1, gdpB: 11.7 }, // Somalia
  128: { capital: { lat: 11.57, lon: 43.15 },  seeds: [{ lat: 11.8, lon: 42.6, weight: 0.5 }], popM: 1.1, gdpB: 4 }, // Djibouti
  129: { capital: { lat: -1.29, lon: 36.82 },  seeds: [{ lat: 0.5, lon: 37.9, weight: 1.05 }], popM: 55, gdpB: 107 }, // Kenya
  130: { capital: { lat: 4.39, lon: 18.56 },   seeds: [{ lat: 6.6, lon: 20.9, weight: 1.02 }], popM: 5.7, gdpB: 2.5 }, // CAR
  131: { capital: { lat: 0.42, lon: 9.47 },    seeds: [{ lat: -0.8, lon: 11.6, weight: 0.85 }], popM: 2.4, gdpB: 20 }, // Gabon
  132: { capital: { lat: -4.27, lon: 15.28 },  seeds: [{ lat: -0.8, lon: 15.4, weight: 0.9 }], popM: 6.1, gdpB: 15 }, // Rep Congo
  133: { capital: { lat: 3.85, lon: 11.50 },   seeds: [{ lat: 5.8, lon: 12.5, weight: 0.95 }], popM: 28.6, gdpB: 48 }, // Cameroon
  135: { capital: { lat: 9.08, lon: 7.40 },    seeds: [{ lat: 9.5, lon: 8.2, weight: 1.12 }], popM: 223, gdpB: 362 }, // Nigeria
  136: { capital: { lat: 6.13, lon: 1.22 },    seeds: [{ lat: 8.6, lon: 1.0, weight: 0.58 }], popM: 9.0, gdpB: 9.1 }, // Togo
  137: { capital: { lat: 6.50, lon: 2.63 },    seeds: [{ lat: 9.4, lon: 2.3, weight: 0.68 }], popM: 13.7, gdpB: 19.6 }, // Benin
  138: { capital: { lat: 9.64, lon: -13.58 },  seeds: [{ lat: 10.6, lon: -11.5, weight: 0.8 }], popM: 14.2, gdpB: 23.6 }, // Guinea
  139: { capital: { lat: 14.72, lon: -17.47 }, seeds: [{ lat: 14.5, lon: -14.6, weight: 0.8 }], popM: 17.7, gdpB: 31 }, // Senegal
  141: { capital: { lat: 8.47, lon: -13.23 },  seeds: [{ lat: 8.5, lon: -11.8, weight: 0.65 }], popM: 8.7, gdpB: 3.8 }, // Sierra Leone
  142: { capital: { lat: 6.83, lon: -5.29 },   seeds: [{ lat: 7.5, lon: -5.5, weight: 0.85 }], popM: 28.8, gdpB: 78 }, // Ivory Coast
  143: { capital: { lat: 12.37, lon: -1.52 },  seeds: [{ lat: 12.2, lon: -1.5, weight: 0.85 }], popM: 23.2, gdpB: 20 }, // Burkina Faso
  144: { capital: { lat: 5.60, lon: -0.19 },   seeds: [{ lat: 7.9, lon: -1.2, weight: 0.82 }], popM: 34, gdpB: 76 }, // Ghana
  145: { capital: { lat: 12.64, lon: -8.00 },  seeds: [{ lat: 17.2, lon: -3.5, weight: 1.2 }], popM: 23.3, gdpB: 20 }, // Mali
  146: { capital: { lat: -18.88, lon: 47.51 }, seeds: [{ lat: -19.0, lon: 46.7, weight: 1.1 }], popM: 30, gdpB: 16 }, // Madagascar
  147: { capital: { lat: 55.68, lon: 12.57 },  seeds: [{ lat: 56.1, lon: 9.8, weight: 0.7 }], popM: 5.9, gdpB: 404 }, // Denmark
  149: { capital: { lat: 64.15, lon: -21.94 }, seeds: [{ lat: 64.9, lon: -18.5, weight: 1.0 }], popM: 0.39, gdpB: 31 }, // Iceland
  150: { capital: { lat: 64.18, lon: -51.72 }, seeds: [{ lat: 69.0, lon: -42.0, weight: 1.5 }], popM: 0.06, gdpB: 3.2 }, // Greenland
  151: { capital: { lat: 23.11, lon: -82.37 }, seeds: [{ lat: 21.5, lon: -79.0, weight: 0.9 }], popM: 11.2, gdpB: 107 }, // Cuba
  152: { capital: { lat: 18.49, lon: -69.93 }, seeds: [{ lat: 18.9, lon: -70.3, weight: 0.72 }], popM: 11.3, gdpB: 121 }, // Dominican Rep / Dominica
  153: { capital: { lat: 18.59, lon: -72.31 }, seeds: [{ lat: 19.0, lon: -72.8, weight: 0.65 }], popM: 11.7, gdpB: 20 }, // Haiti
  154: { capital: { lat: 18.02, lon: -76.79 }, seeds: [{ lat: 18.1, lon: -77.3, weight: 0.6 }], popM: 2.8, gdpB: 19 }, // Jamaica
  155: { capital: { lat: 18.47, lon: -66.11 }, seeds: [{ lat: 18.2, lon: -66.5, weight: 0.55 }], popM: 3.2, gdpB: 117 }, // Puerto Rico
};

// Map remaining "Unnamed Country" slots cleanly to real geographic neighbors (e.g. Mozambique, New Zealand, Yemen, Oman, Slovakia, Western Sahara)
export const EXTRA_GEO_FALLBACKS: Record<number, { overrideName: string; geo: CountryGeoInfo }> = {
  10:  { overrideName: 'Slovakia',       geo: { capital: { lat: 48.15, lon: 17.11 }, seeds: [{ lat: 48.7, lon: 19.5, weight: 0.72 }], popM: 5.4, gdpB: 132 } },
  56:  { overrideName: 'Yemen',          geo: { capital: { lat: 15.37, lon: 44.19 }, seeds: [{ lat: 15.6, lon: 47.5, weight: 0.98 }], popM: 34, gdpB: 21 } },
  67:  { overrideName: 'New Zealand',    geo: { capital: { lat: -41.29, lon: 174.78 }, seeds: [{ lat: -42.0, lon: 172.5, weight: 1.05 }], popM: 5.2, gdpB: 253 } },
  75:  { overrideName: 'Nepal',          geo: { capital: { lat: 27.72, lon: 85.32 }, seeds: [{ lat: 28.2, lon: 84.1, weight: 0.72 }], popM: 30.9, gdpB: 41 } },
  112: { overrideName: 'Mozambique',     geo: { capital: { lat: -25.97, lon: 32.57 }, seeds: [{ lat: -17.0, lon: 36.5, weight: 1.08 }], popM: 33.8, gdpB: 20 } },
  134: { overrideName: 'Oman',           geo: { capital: { lat: 23.59, lon: 58.38 }, seeds: [{ lat: 21.0, lon: 56.5, weight: 0.92 }], popM: 4.6, gdpB: 108 } },
  140: { overrideName: 'Western Sahara', geo: { capital: { lat: 27.15, lon: -13.20 }, seeds: [{ lat: 24.5, lon: -13.5, weight: 0.9 }], popM: 0.6, gdpB: 1.0 } },
};
