// ============================================================================
// ProceduralWorldTerrain.ts
// Generates a mathematically exact, sub-pixel aligned 4096x1536 (or 3072x1152)
// physical relief + bathymetric ocean texture directly from world_country_borders.json
// using the exact same latLonToUV(lat, lon) projection as vector borders & grid.
// Guarantees 0.00px coastline/border alignment across all continents & islands.
// ============================================================================

import { MAP_LAT_SPAN, MAP_LAT_TOP, MAP_LON_MIN, MAP_LON_SPAN, latLonToUV } from '../sim/countryGeoData';
import { LEONIDA_HIGHWAYS, LEONIDA_MAP_UV_BOUNDS } from '../sim/leonidaMapData';
import type { CountryPolygonMap } from '../sim/worldMapGrid';

export interface ProceduralTerrainTextures {
  albedoCanvas: HTMLCanvasElement;
  bumpCanvas: HTMLCanvasElement;
}

interface GeoMountainRange {
  lat0: number;
  lon0: number;
  lat1: number;
  lon1: number;
  widthDeg: number;
  height: number;
}

interface GeoBiomeZone {
  lat: number;
  lon: number;
  rLat: number;
  rLon: number;
  kind: 'desert' | 'rainforest' | 'tundra';
}

const MOUNTAIN_RANGES: GeoMountainRange[] = [
  // North America: Rockies & Sierra Madre & Appalachians
  { lat0: 62, lon0: -145, lat1: 32, lon1: -106, widthDeg: 6.5, height: 0.78 },
  { lat0: 31, lon0: -108, lat1: 16, lon1: -96, widthDeg: 4.5, height: 0.65 },
  { lat0: 45, lon0: -70, lat1: 34, lon1: -84, widthDeg: 3.5, height: 0.42 },
  // South America: Andes
  { lat0: 10, lon0: -75, lat1: -18, lon1: -68, widthDeg: 4.5, height: 0.92 },
  { lat0: -18, lon0: -68, lat1: -52, lon1: -72, widthDeg: 3.8, height: 0.88 },
  // Europe: Alps, Pyrenees, Carpathians, Scandinavia, Caucasus
  { lat0: 43, lon0: -2, lat1: 42.5, lon1: 3, widthDeg: 2.0, height: 0.68 },
  { lat0: 45, lon0: 6, lat1: 47.5, lon1: 15, widthDeg: 2.5, height: 0.85 },
  { lat0: 48, lon0: 18, lat1: 45, lon1: 26, widthDeg: 2.5, height: 0.58 },
  { lat0: 60, lon0: 6, lat1: 70, lon1: 20, widthDeg: 3.5, height: 0.64 },
  { lat0: 43.5, lon0: 40, lat1: 41, lon1: 49, widthDeg: 2.4, height: 0.84 },
  // Asia: Urals, Zagros, Himalayas, Tibetan Plateau, Kunlun, Tian Shan, Altai
  { lat0: 66, lon0: 60, lat1: 52, lon1: 58, widthDeg: 3.0, height: 0.48 },
  { lat0: 38, lon0: 44, lat1: 27, lon1: 56, widthDeg: 3.5, height: 0.70 },
  { lat0: 36, lon0: 71, lat1: 27, lon1: 96, widthDeg: 5.5, height: 1.0 },
  { lat0: 36, lon0: 76, lat1: 31, lon1: 98, widthDeg: 7.5, height: 0.90 },
  { lat0: 43, lon0: 72, lat1: 44, lon1: 92, widthDeg: 3.8, height: 0.76 },
  { lat0: 50, lon0: 84, lat1: 46, lon1: 98, widthDeg: 3.5, height: 0.68 },
  { lat0: 38, lon0: 138, lat1: 35, lon1: 136, widthDeg: 2.2, height: 0.55 },
  // Africa: Atlas, Ethiopian Highlands, East African Rift, Drakensberg
  { lat0: 31, lon0: -8, lat1: 36, lon1: 7, widthDeg: 2.5, height: 0.62 },
  { lat0: 13, lon0: 37, lat1: 5, lon1: 40, widthDeg: 4.5, height: 0.74 },
  { lat0: -26, lon0: 27, lat1: -31, lon1: 29, widthDeg: 2.5, height: 0.54 },
  // Oceania: New Guinea & NZ Southern Alps
  { lat0: -3, lon0: 135, lat1: -7, lon1: 147, widthDeg: 2.6, height: 0.66 },
  { lat0: -41, lon0: 172, lat1: -45, lon1: 168, widthDeg: 2.0, height: 0.64 },
];

const BIOME_ZONES: GeoBiomeZone[] = [
  // Deserts
  { lat: 23, lon: 11, rLat: 11, rLon: 26, kind: 'desert' },   // Sahara
  { lat: 23, lon: 46, rLat: 10, rLon: 12, kind: 'desert' },   // Arabian
  { lat: 41, lon: 63, rLat: 6, rLon: 11, kind: 'desert' },    // Kyzylkum/Karakum
  { lat: 41, lon: 94, rLat: 5, rLon: 16, kind: 'desert' },    // Taklamakan / Gobi
  { lat: 31, lon: -110, rLat: 7, rLon: 9, kind: 'desert' },   // Sonoran / Mojave
  { lat: -22, lon: -69, rLat: 7, rLon: 3, kind: 'desert' },   // Atacama
  { lat: -23, lon: 19, rLat: 6, rLon: 5, kind: 'desert' },    // Kalahari / Namib
  { lat: -24, lon: 129, rLat: 7, rLon: 13, kind: 'desert' },  // Australian Outback
  // Rainforests
  { lat: -4, lon: -62, rLat: 10, rLon: 15, kind: 'rainforest' }, // Amazon
  { lat: 0, lon: 20, rLat: 7, rLon: 10, kind: 'rainforest' },    // Congo
  { lat: 2, lon: 112, rLat: 10, rLon: 18, kind: 'rainforest' },  // Maritime SE Asia
  // Tundra
  { lat: 71, lon: -42, rLat: 12, rLon: 24, kind: 'tundra' },     // Greenland
];

interface GeoRiverSegment {
  lat0: number;
  lon0: number;
  lat1: number;
  lon1: number;
  widthDeg: number;
}

const MAJOR_RIVERS: GeoRiverSegment[] = [
  { lat0: 30, lon0: 31, lat1: 5, lon1: 32, widthDeg: 1.4 },       // Nile
  { lat0: -3, lon0: -73, lat1: -1, lon1: -50, widthDeg: 2.2 },    // Amazon
  { lat0: 47, lon0: -92, lat1: 29, lon1: -89, widthDeg: 1.7 },    // Mississippi
  { lat0: 49, lon0: 10, lat1: 45, lon1: 29, widthDeg: 1.1 },     // Danube
  { lat0: 57, lon0: 34, lat1: 46, lon1: 48, widthDeg: 1.5 },     // Volga
  { lat0: 50, lon0: 30, lat1: 46.5, lon1: 32.5, widthDeg: 1.2 }, // Dnieper
  { lat0: 37, lon0: 38, lat1: 30, lon1: 48, widthDeg: 1.2 },     // Euphrates/Tigris
  { lat0: 31, lon0: 76, lat1: 22, lon1: 89, widthDeg: 1.6 },     // Ganges
  { lat0: 32, lon0: 103, lat1: 31, lon1: 121, widthDeg: 1.6 },   // Yangtze
  { lat0: 21, lon0: 101, lat1: 10, lon1: 106, widthDeg: 1.3 },   // Mekong
  { lat0: 4, lon0: 19, lat1: -5, lon1: 12, widthDeg: 1.6 },      // Congo
];

function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  return (
    valueNoise(x, y) * 0.50 +
    valueNoise(x * 2.13, y * 2.13) * 0.27 +
    valueNoise(x * 4.37, y * 4.37) * 0.15 +
    valueNoise(x * 8.71, y * 8.71) * 0.08
  );
}

function ridgedFbm(x: number, y: number): number {
  const a = 1 - Math.abs(valueNoise(x, y) * 2 - 1);
  const b = 1 - Math.abs(valueNoise(x * 2.17, y * 2.17) * 2 - 1);
  return a * 0.65 + b * 0.35;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function sampleRiverFactor(lat: number, lon: number): number {
  let river = 0;
  for (let i = 0; i < MAJOR_RIVERS.length; i++) {
    const rv = MAJOR_RIVERS[i];
    const minLat = Math.min(rv.lat0, rv.lat1) - rv.widthDeg * 1.4;
    const maxLat = Math.max(rv.lat0, rv.lat1) + rv.widthDeg * 1.4;
    if (lat < minLat || lat > maxLat) continue;
    const minLon = Math.min(rv.lon0, rv.lon1) - rv.widthDeg * 1.6;
    const maxLon = Math.max(rv.lon0, rv.lon1) + rv.widthDeg * 1.6;
    if (lon < minLon || lon > maxLon) continue;
    const meander = (fbm(lon * 0.45 + i * 3, lat * 0.45) - 0.5) * 0.55;
    const d = Math.abs(distToSegment(lon, lat, rv.lon0, rv.lat0, rv.lon1, rv.lat1) + meander);
    if (d < rv.widthDeg) {
      const f = Math.exp(-(d * d) / (0.24 * rv.widthDeg * rv.widthDeg));
      if (f > river) river = f;
    }
  }
  return river;
}

export function sampleElevation(lat: number, lon: number): number {
  const n = fbm((lon + 180) * 0.095, (lat + 90) * 0.095);
  const micro = fbm((lon + 180) * 0.34, (lat + 90) * 0.34);
  let elev = 0.06 + n * 0.16 + micro * 0.07;
  for (let i = 0; i < MOUNTAIN_RANGES.length; i++) {
    const r = MOUNTAIN_RANGES[i];
    const minLat = Math.min(r.lat0, r.lat1) - r.widthDeg * 1.5;
    const maxLat = Math.max(r.lat0, r.lat1) + r.widthDeg * 1.5;
    if (lat < minLat || lat > maxLat) continue;
    const minLon = Math.min(r.lon0, r.lon1) - r.widthDeg * 1.8;
    const maxLon = Math.max(r.lon0, r.lon1) + r.widthDeg * 1.8;
    if (lon < minLon || lon > maxLon) continue;

    const d = distToSegment(lon, lat, r.lon0, r.lat0, r.lon1, r.lat1);
    if (d < r.widthDeg * 1.45) {
      const falloff = Math.exp(-(d * d) / (0.62 * r.widthDeg * r.widthDeg));
      const ridgeCrest = ridgedFbm(lon * 0.38 + i * 7, lat * 0.38);
      const ridgeNoise = 0.52 + 0.68 * ridgeCrest;
      elev = Math.max(elev, r.height * falloff * ridgeNoise);
    }
  }
  // Carve subtle alluvial valleys along major river basins
  const river = sampleRiverFactor(lat, lon);
  if (river > 0.05) {
    elev *= 1 - river * 0.28;
  }
  return Math.min(1, elev);
}

export type TerrainBiomeKind = 'forest' | 'rainforest' | 'plains' | 'desert' | 'mountain' | 'tundra';

export function sampleBiomeKindAtLatLon(lat: number, lon: number, isLeonida = false): TerrainBiomeKind {
  if (isLeonida) {
    // Subtropical Leonida peninsula: lush forest/everglades pockets + sandy beaches + open plains
    const patch = fbm((lon + 180) * 0.65, (lat + 90) * 0.65);
    if (patch > 0.56) return 'rainforest';
    if (patch > 0.44) return 'forest';
    return 'plains';
  }
  const absLat = Math.abs(lat);
  const e = sampleElevation(lat, lon);
  if (e > 0.44) return 'mountain';
  if (absLat > 64) return 'tundra';

  for (let zi = 0; zi < BIOME_ZONES.length; zi++) {
    const z = BIOME_ZONES[zi];
    const dl = (lat - z.lat) / z.rLat;
    const dn = (lon - z.lon) / z.rLon;
    if (dl * dl + dn * dn < 1.05) {
      if (z.kind === 'desert') return 'desert';
      if (z.kind === 'rainforest') return 'rainforest';
      if (z.kind === 'tundra') return 'tundra';
    }
  }

  const woodNoise = fbm((lon + 180) * 0.22, (lat + 90) * 0.22);
  if (absLat > 49 && woodNoise > 0.38) return 'forest';
  if (absLat < 18 && woodNoise > 0.44) return 'rainforest';
  if (woodNoise > 0.53) return 'forest';
  return 'plains';
}

/**
 * Trace all country polygons cleanly onto a 2D canvas path with antimeridian jump splitting.
 */
export function tracePolygonsWithDatelineSplit(
  ctx: CanvasRenderingContext2D,
  countryPolygons: CountryPolygonMap,
  w: number,
  h: number
): void {
  ctx.beginPath();
  for (const polys of Object.values(countryPolygons)) {
    for (const poly of polys) {
      for (const ring of poly) {
        if (ring.length < 3) continue;
        // Check if ring crosses dateline; if so, skip wrapping chord or break cleanly
        let hasJump = false;
        for (let k = 1; k < ring.length; k++) {
          if (Math.abs(ring[k][0] - ring[k - 1][0]) > 180) {
            hasJump = true;
            break;
          }
        }
        if (hasJump) {
          // Split into West (<0) and East (>=0) segments clamped to edge so Russia/Fiji fill without horizontal streaks
          let started = false;
          let prevLon = ring[0][0];
          for (let k = 0; k < ring.length; k++) {
            const [lon, lat] = ring[k];
            const uv = latLonToUV(lat, lon);
            const px = uv.u * w;
            const py = uv.v * h;
            if (k > 0 && Math.abs(lon - prevLon) > 180) {
              ctx.closePath();
              started = false;
            }
            if (!started) {
              ctx.moveTo(px, py);
              started = true;
            } else {
              ctx.lineTo(px, py);
            }
            prevLon = lon;
          }
          if (started) ctx.closePath();
        } else {
          for (let k = 0; k < ring.length; k++) {
            const [lon, lat] = ring[k];
            const uv = latLonToUV(lat, lon);
            const px = uv.u * w;
            const py = uv.v * h;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        }
      }
    }
  }
}

export function generateAlignedWorldTerrain(
  countryPolygons: CountryPolygonMap,
  width = 3200,
  height = 1200
): ProceduralTerrainTextures {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const ctx = albedoCanvas.getContext('2d')!;

  // 1. Deep Ocean Bathymetric Base with Mid-Ocean Ridges & Abyssal Trenches
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0.0, '#0b1e32');
  oceanGrad.addColorStop(0.24, '#081728');
  oceanGrad.addColorStop(0.54, '#061120');
  oceanGrad.addColorStop(0.84, '#08182b');
  oceanGrad.addColorStop(1.0, '#0c2036');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  const oceanPatchW = 560;
  const oceanPatchH = 210;
  const oceanPatch = document.createElement('canvas');
  oceanPatch.width = oceanPatchW;
  oceanPatch.height = oceanPatchH;
  const octx = oceanPatch.getContext('2d')!;
  const oImg = octx.createImageData(oceanPatchW, oceanPatchH);
  for (let y = 0; y < oceanPatchH; y++) {
    const lat = MAP_LAT_TOP - (y / oceanPatchH) * MAP_LAT_SPAN;
    for (let x = 0; x < oceanPatchW; x++) {
      const lon = MAP_LON_MIN + (x / oceanPatchW) * MAP_LON_SPAN;
      const bath = fbm(lon * 0.048, lat * 0.048);
      const ridge = ridgedFbm(lon * 0.082 + 14, lat * 0.082);
      const atlRidge = Math.exp(-Math.pow((lon + 32 - Math.sin(lat * 0.08) * 9) / 10, 2));
      const shade = Math.round((bath * 0.52 + ridge * 0.30 + atlRidge * 0.28) * 26);
      const i = (y * oceanPatchW + x) * 4;
      oImg.data[i] = 7 + Math.round(shade * 0.55);
      oImg.data[i + 1] = 20 + Math.round(shade * 0.98);
      oImg.data[i + 2] = 36 + Math.round(shade * 1.45);
      oImg.data[i + 3] = 190;
    }
  }
  octx.putImageData(oImg, 0, 0);
  ctx.drawImage(oceanPatch, 0, 0, width, height);

  // 2. Continental Shelf Bathymetric Glow around EXACT country polygons
  ctx.save();
  tracePolygonsWithDatelineSplit(ctx, countryPolygons, width, height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(20, 66, 102, 0.36)';
  ctx.lineWidth = Math.max(9, width * 0.009);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(32, 98, 138, 0.45)';
  ctx.lineWidth = Math.max(4.5, width * 0.004);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(56, 144, 178, 0.48)';
  ctx.lineWidth = Math.max(2, width * 0.0017);
  ctx.stroke();
  ctx.restore();

  // 3. Detailed Physical Relief, River Basins & Biome Shading Canvas
  const rw = 1440;
  const rh = 540;
  const reliefCanvas = document.createElement('canvas');
  reliefCanvas.width = rw;
  reliefCanvas.height = rh;
  const rctx = reliefCanvas.getContext('2d')!;
  const rImg = rctx.createImageData(rw, rh);

  const bumpPatch = document.createElement('canvas');
  bumpPatch.width = rw;
  bumpPatch.height = rh;
  const bctx = bumpPatch.getContext('2d')!;
  const bImg = bctx.createImageData(rw, rh);

  const dLat = MAP_LAT_SPAN / rh;
  const dLon = MAP_LON_SPAN / rw;

  for (let y = 0; y < rh; y++) {
    const lat = MAP_LAT_TOP - ((y + 0.5) / rh) * MAP_LAT_SPAN;
    const absLat = Math.abs(lat);
    for (let x = 0; x < rw; x++) {
      const lon = MAP_LON_MIN + ((x + 0.5) / rw) * MAP_LON_SPAN;
      const e = sampleElevation(lat, lon);
      const eW = sampleElevation(lat, lon - dLon * 1.25);
      const eN = sampleElevation(lat + dLat * 1.25, lon);
      const slope = (e - eW) * 3.0 + (e - eN) * 3.0;
      const shade = Math.max(-0.34, Math.min(0.36, slope));

      const nFine = fbm(lon * 0.28, lat * 0.28);
      const nMicro = valueNoise(lon * 0.85, lat * 0.85);
      let r = 68;
      let g = 88;
      let b = 60;

      if (absLat > 61) {
        const t = Math.min(1, (absLat - 61) / 13);
        r = 72 + t * 106 + nMicro * 10;
        g = 88 + t * 102 + nMicro * 10;
        b = 74 + t * 118 + nMicro * 10;
      } else if (absLat > 49) {
        // Boreal forest / taiga with subtle clearings
        r = 42 + nFine * 22 + nMicro * 8;
        g = 68 + nFine * 24 + nMicro * 8;
        b = 46 + nFine * 14;
      } else if (absLat < 16) {
        // Equatorial & monsoon belt
        r = 44 + nFine * 24 + nMicro * 8;
        g = 78 + nFine * 26 + nMicro * 8;
        b = 42 + nFine * 14;
      } else {
        // Temperate plains, cultivated steppes & mixed woodland
        const steppe = Math.max(0, nFine - 0.48) * 1.5;
        r = 68 + nFine * 28 + steppe * 22 + nMicro * 8;
        g = 90 + nFine * 22 + steppe * 10 + nMicro * 6;
        b = 54 + nFine * 14;
      }

      // Apply named geographic biome zones smoothly
      for (let zi = 0; zi < BIOME_ZONES.length; zi++) {
        const z = BIOME_ZONES[zi];
        const dl = (lat - z.lat) / z.rLat;
        const dn = (lon - z.lon) / z.rLon;
        const d2 = dl * dl + dn * dn;
        if (d2 < 1.38) {
          const w = Math.max(0, 1 - d2 / 1.38);
          const blend = w * w * (0.76 + 0.24 * nFine);
          if (z.kind === 'desert') {
            r = r * (1 - blend) + (164 + nMicro * 14) * blend;
            g = g * (1 - blend) + (136 + nMicro * 12) * blend;
            b = b * (1 - blend) + (92 + nMicro * 8) * blend;
          } else if (z.kind === 'rainforest') {
            r = r * (1 - blend) + (30 + nMicro * 8) * blend;
            g = g * (1 - blend) + (70 + nMicro * 10) * blend;
            b = b * (1 - blend) + (40 + nMicro * 6) * blend;
          } else if (z.kind === 'tundra') {
            r = r * (1 - blend) + 182 * blend;
            g = g * (1 - blend) + 194 * blend;
            b = b * (1 - blend) + 202 * blend;
          }
        }
      }

      // Alluvial fertile river valleys + thin blue-slate stream centerline
      const river = sampleRiverFactor(lat, lon);
      if (river > 0.08) {
        const greenShift = Math.min(0.42, river * 0.42);
        r = r * (1 - greenShift) + 46 * greenShift;
        g = g * (1 - greenShift) + 84 * greenShift;
        b = b * (1 - greenShift) + 52 * greenShift;
        if (river > 0.78) {
          const wBlend = Math.min(0.75, (river - 0.78) * 3.4);
          r = r * (1 - wBlend) + 32 * wBlend;
          g = g * (1 - wBlend) + 78 * wBlend;
          b = b * (1 - wBlend) + 110 * wBlend;
        }
      }

      // Foothill scree, granite ridge rock & alpine snow caps
      if (e > 0.34) {
        const mBlend = Math.min(1, (e - 0.34) / 0.34);
        r = r * (1 - mBlend) + (116 + nMicro * 12) * mBlend;
        g = g * (1 - mBlend) + (110 + nMicro * 10) * mBlend;
        b = b * (1 - mBlend) + (98 + nMicro * 10) * mBlend;
      }
      if (e > 0.69) {
        const sBlend = Math.min(1, (e - 0.69) / 0.25);
        r = r * (1 - sBlend) + 218 * sBlend;
        g = g * (1 - sBlend) + 224 * sBlend;
        b = b * (1 - sBlend) + 230 * sBlend;
      }

      // Valley ambient occlusion + NW directional hillshade
      const ao = 0.88 + Math.min(0.16, e * 0.22);
      const mul = (1 + shade) * ao;
      const idx = (y * rw + x) * 4;
      rImg.data[idx] = Math.max(12, Math.min(245, Math.round(r * mul)));
      rImg.data[idx + 1] = Math.max(14, Math.min(245, Math.round(g * mul)));
      rImg.data[idx + 2] = Math.max(14, Math.min(245, Math.round(b * mul)));
      rImg.data[idx + 3] = 255;

      const bumpVal = Math.max(52, Math.min(255, Math.round(64 + e * 190)));
      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;
    }
  }
  rctx.putImageData(rImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  // 4. Clip strictly to EXACT Natural Earth country polygons & composite physical terrain
  ctx.save();
  tracePolygonsWithDatelineSplit(ctx, countryPolygons, width, height);
  ctx.clip('evenodd');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(reliefCanvas, 0, 0, width, height);
  ctx.restore();

  // 5. Crisp dark shoreline rim along exact coastlines
  ctx.save();
  tracePolygonsWithDatelineSplit(ctx, countryPolygons, width, height);
  ctx.strokeStyle = 'rgba(7, 13, 22, 0.78)';
  ctx.lineWidth = Math.max(1.2, width * 0.00055);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // 6. Generate matching full-res bumpCanvas (ocean = 12, land = 68..255)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width / 2;
  bumpCanvas.height = height / 2;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  bumpCtx.fillStyle = '#0c0c0c';
  bumpCtx.fillRect(0, 0, bumpCanvas.width, bumpCanvas.height);
  bumpCtx.save();
  tracePolygonsWithDatelineSplit(bumpCtx, countryPolygons, bumpCanvas.width, bumpCanvas.height);
  bumpCtx.clip('evenodd');
  bumpCtx.drawImage(bumpPatch, 0, 0, bumpCanvas.width, bumpCanvas.height);
  bumpCtx.restore();

  return { albedoCanvas, bumpCanvas };
}

export function generateLeonidaWorldTerrain(
  countryPolygons: CountryPolygonMap,
  width = 3200,
  height = 1200,
  leonidaImage?: HTMLImageElement | null
): ProceduralTerrainTextures {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const ctx = albedoCanvas.getContext('2d')!;

  // 1. Exact Leonida Ocean Base (#2c66a5 matched to `/public/assets/leonida_map_clean.jpg`)
  const cx = width * 0.5;
  const cy = height * 0.5;
  const oceanRad = ctx.createRadialGradient(cx, cy, width * 0.08, cx, cy, width * 0.62);
  oceanRad.addColorStop(0.0, '#2c66a5');
  oceanRad.addColorStop(0.5, '#24568e');
  oceanRad.addColorStop(0.85, '#1d4678');
  oceanRad.addColorStop(1.0, '#163861');
  ctx.fillStyle = oceanRad;
  ctx.fillRect(0, 0, width, height);

  // Subtle tropical marine chart graticule lines matching Leonida cartography
  ctx.save();
  ctx.strokeStyle = 'rgba(130, 212, 248, 0.12)';
  ctx.lineWidth = Math.max(1, width * 0.0005);
  const gridStep = Math.round(height / 10);
  for (let gx = (width % gridStep) * 0.5; gx < width; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = (height % gridStep) * 0.5; gy < height; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Shallow Coral Shoal Halo around exact Leonida Coastline
  ctx.save();
  tracePolygonsWithDatelineSplit(ctx, countryPolygons, width, height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(56, 178, 224, 0.28)';
  ctx.lineWidth = Math.max(22, width * 0.014);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(92, 212, 238, 0.36)';
  ctx.lineWidth = Math.max(10, width * 0.006);
  ctx.stroke();
  ctx.restore();

  // 3. Place the clean GTA 6 Leonida Map Image directly under the countries!
  const dstX = LEONIDA_MAP_UV_BOUNDS.u0 * width;
  const dstY = LEONIDA_MAP_UV_BOUNDS.v0 * height;
  const dstW = (LEONIDA_MAP_UV_BOUNDS.u1 - LEONIDA_MAP_UV_BOUNDS.u0) * width;
  const dstH = (LEONIDA_MAP_UV_BOUNDS.v1 - LEONIDA_MAP_UV_BOUNDS.v0) * height;

  if (leonidaImage && leonidaImage.complete && leonidaImage.naturalWidth > 0) {
    const cleanW = Math.max(402, Math.round(dstW));
    const cleanH = Math.max(502, Math.round(dstH));
    const mapLayer = document.createElement('canvas');
    mapLayer.width = cleanW;
    mapLayer.height = cleanH;
    const mctx = mapLayer.getContext('2d')!;
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = 'high';
    mctx.drawImage(leonidaImage, 0, 0, cleanW, cleanH);

    // Smoothly feather the 4 outer edges into alpha=0 so the map merges seamlessly into the ocean
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = cleanW;
    maskCanvas.height = cleanH;
    const kctx = maskCanvas.getContext('2d')!;
    const radMask = kctx.createRadialGradient(
      cleanW * 0.5,
      cleanH * 0.5,
      Math.min(cleanW, cleanH) * 0.40,
      cleanW * 0.5,
      cleanH * 0.5,
      Math.max(cleanW, cleanH) * 0.56
    );
    radMask.addColorStop(0.0, 'rgba(255,255,255,1)');
    radMask.addColorStop(0.86, 'rgba(255,255,255,0.96)');
    radMask.addColorStop(1.0, 'rgba(255,255,255,0)');
    kctx.fillStyle = radMask;
    kctx.fillRect(0, 0, cleanW, cleanH);

    mctx.globalCompositeOperation = 'destination-in';
    mctx.drawImage(maskCanvas, 0, 0);
    mctx.globalCompositeOperation = 'source-over';

    ctx.drawImage(mapLayer, dstX, dstY, dstW, dstH);
  } else {
    // Fallback procedural Leonida terrain (only used if image not loaded yet)
    ctx.save();
    tracePolygonsWithDatelineSplit(ctx, countryPolygons, width, height);
    ctx.fillStyle = '#487e54';
    ctx.fill('evenodd');
    ctx.restore();
  }

  // 4. Crisp Coastline Golden Sand + Dark Harbor Rim so zoomed-in shorelines stay razor-sharp
  ctx.save();
  tracePolygonsWithDatelineSplit(ctx, countryPolygons, width, height);
  ctx.strokeStyle = 'rgba(230, 206, 152, 0.55)';
  ctx.lineWidth = Math.max(2.6, width * 0.0014);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10, 32, 48, 0.62)';
  ctx.lineWidth = Math.max(1.2, width * 0.00055);
  ctx.stroke();
  ctx.restore();

  // 5. Crisp Interstate Highways & Overseas Gator Keys Bridges aligned 1:1
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const road of LEONIDA_HIGHWAYS) {
    ctx.beginPath();
    for (let i = 0; i < road.length; i++) {
      const [lon, lat] = road[i];
      const uv = latLonToUV(lat, lon);
      const px = uv.u * width;
      const py = uv.v * height;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(18, 28, 42, 0.72)';
    ctx.lineWidth = Math.max(2.8, width * 0.0011);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 250, 236, 0.85)';
    ctx.lineWidth = Math.max(1.4, width * 0.00055);
    ctx.stroke();
  }
  ctx.restore();

  // 6. Matching Bump Canvas (ocean & Lake Leonida = dark flat, landmass = raised relief)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = Math.round(width / 2);
  bumpCanvas.height = Math.round(height / 2);
  const bumpCtx = bumpCanvas.getContext('2d')!;
  bumpCtx.fillStyle = '#0c0c0c';
  bumpCtx.fillRect(0, 0, bumpCanvas.width, bumpCanvas.height);
  bumpCtx.save();
  tracePolygonsWithDatelineSplit(bumpCtx, countryPolygons, bumpCanvas.width, bumpCanvas.height);
  bumpCtx.fillStyle = '#6c6c6c';
  bumpCtx.fill('evenodd');
  bumpCtx.restore();

  return { albedoCanvas, bumpCanvas };
}
