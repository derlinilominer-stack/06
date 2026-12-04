// ============================================================================
// worldMapGrid.ts — 1:1 Mirror of ProvinceSelector.cs & Territory Grid
// Owns the 2D territory grid (gridW x gridH), pixel ownership overrides,
// Voronoi land assignment, territory capture painting, coastal detection,
// civil war Voronoi-warp split, reunification, and conference annexation.
// ============================================================================

import {
  COUNTRY_GEO,
  EXTRA_GEO_FALLBACKS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  latLonToUV,
  uvToWorldXZ,
  worldXZToUV,
} from './countryGeoData';
import { LEONIDA_GEO, LEONIDA_POLYGONS, LEONIDA_RAW_COUNTRIES } from './leonidaMapData';
import { splitFranceFor1940Armistice } from './polygonUtils';
import type { CountryRecord, MapPresetId, RawCountryJsonEntry, Vec3 } from './types';

export type CountryPolygonMap = Record<string, number[][][][]>;

export interface WorldMapGridConfig {
  gridW?: number;
  gridH?: number;
  mapPreset?: MapPresetId;
  landMask?: Uint8Array; // 1 = land, 0 = ocean
  countryPolygons?: CountryPolygonMap;
  territoryMergers?: Array<{ sourceId: number; targetId: number }>;
  countryNames?: Record<number, string>;
  countryColors?: Record<number, [number, number, number]>;
  blankWorld?: boolean;
  split1940France?: boolean;
}

export class WorldMapGrid {
  public readonly gridW: number;
  public readonly gridH: number;
  public readonly blankWorld: boolean;
  public readonly preMergeOwners: Int32Array;
  public readonly baseOwners: Int32Array;
  public readonly owners: Int32Array;
  public readonly landMask: Uint8Array;
  public readonly borderMask: Uint8Array;
  public readonly countryPolygons?: CountryPolygonMap;
  private readonly preMergePolygons?: CountryPolygonMap;
  public ownershipVersion = 1;
  public structuralVersion = 1;

  private cachesDirty = false;
  private readonly frontierCache = new Map<string, { linePoints: Vec3[]; stagingPoints: Vec3[]; hasSharedLandBorder: boolean }>();
  private readonly mergedTargetIds = new Set<number>();
  private readonly countriesById = new Map<number, CountryRecord>();
  private readonly orderedCountries: CountryRecord[] = [];
  private readonly countryPixelsCache = new Map<number, number[]>(); // packed pixel indices
  private readonly neighborCountriesCache = new Map<number, Set<number>>();
  private readonly coastalCountries = new Set<number>();
  private readonly preWarSnapshot = new Map<number, Int32Array>();

  public readonly mapPreset: MapPresetId;

  constructor(rawCountries: RawCountryJsonEntry[], config: WorldMapGridConfig = {}) {
    this.mapPreset = config.mapPreset ?? 'earth';
    this.gridW = config.gridW ?? 640;
    this.gridH = config.gridH ?? 240; // Exact 8:3 aspect ratio matching 5632 x 2112!
    this.blankWorld = Boolean(config.blankWorld);
    const total = this.gridW * this.gridH;
    this.preMergeOwners = new Int32Array(total);
    this.baseOwners = new Int32Array(total);
    this.owners = new Int32Array(total);
    this.borderMask = new Uint8Array(total);

    const activeRawCountries =
      this.mapPreset === 'leonida'
        ? LEONIDA_RAW_COUNTRIES
        : config.split1940France && !this.blankWorld && !rawCountries.some((c) => c.id === 156)
          ? [
              ...rawCountries,
              {
                id: 156,
                name: 'Vichy France',
                color: { x: 104 / 255, y: 134 / 255, z: 178 / 255 },
                developmentScore: 66,
              },
            ]
          : rawCountries;
    const baseActivePolygons = this.mapPreset === 'leonida' ? LEONIDA_POLYGONS : config.countryPolygons;

    // Clone/merge polygons if scenario merges territories so vector borders stay 100% crisp
    if (baseActivePolygons) {
      const preMerge: CountryPolygonMap = {};
      for (const [k, v] of Object.entries(baseActivePolygons)) {
        preMerge[k] = v.slice();
      }
      if (config.split1940France && !this.blankWorld && this.mapPreset !== 'leonida' && preMerge['4']) {
        const split = splitFranceFor1940Armistice(preMerge['4']);
        if (split.occupiedPolys.length > 0 && split.vichyPolys.length > 0) {
          preMerge['157'] = split.occupiedPolys;
          preMerge['156'] = split.vichyPolys;
          preMerge['4'] = split.freePolys;
        }
      }
      this.preMergePolygons = preMerge;

      const merged: CountryPolygonMap = {};
      for (const [k, v] of Object.entries(preMerge)) {
        merged[k] = v.slice();
      }
      if (!this.blankWorld) {
        if (merged['157'] && merged['157'].length > 0) {
          merged['0'] = [...(merged['0'] ?? []), ...merged['157']];
          delete merged['157'];
          this.mergedTargetIds.add(0);
        }
        if (config.territoryMergers && config.territoryMergers.length > 0) {
          for (const m of config.territoryMergers) {
            const srcPolys = merged[String(m.sourceId)];
            if (srcPolys && srcPolys.length > 0) {
              merged[String(m.targetId)] = [...(merged[String(m.targetId)] ?? []), ...srcPolys];
              delete merged[String(m.sourceId)];
            }
          }
        }
      }
      this.countryPolygons = merged;
    }

    this.landMask =
      this.mapPreset === 'leonida'
        ? WorldMapGrid.buildLandMaskFromPolygons(this.gridW, this.gridH, LEONIDA_POLYGONS)
        : config.landMask && config.landMask.length === total
          ? config.landMask
          : WorldMapGrid.buildAnalyticalLandMask(this.gridW, this.gridH);

    this.initCountries(activeRawCountries, config);
    this.rasterizeTerritories();
    if (!this.blankWorld && config.territoryMergers && config.territoryMergers.length > 0) {
      for (const m of config.territoryMergers) {
        this.mergedTargetIds.add(m.targetId);
      }
      this.applyTerritoryMergers(config.territoryMergers);
    }
    this.rebuildCaches();
  }

  /**
   * Build exact 640x240 land/ocean mask directly from Natural Earth polygons so
   * coastal detection, Dockyards, and sea navigation match visible terrain 1:1.
   */
  public static buildLandMaskFromPolygons(
    w: number,
    h: number,
    countryPolygons: CountryPolygonMap
  ): Uint8Array {
    const mask = new Uint8Array(w * h);
    for (const polys of Object.values(countryPolygons)) {
      for (const poly of polys) {
        if (poly.length === 0) continue;
        const pxRings: Array<Array<[number, number]>> = [];
        let minY = h - 1;
        let maxY = 0;
        for (const ring of poly) {
          if (ring.length < 3) continue;
          const proj: Array<[number, number]> = [];
          let crossesDateline = false;
          for (let i = 0; i < ring.length; i++) {
            const [lon, lat] = ring[i];
            if (i > 0 && Math.abs(lon - ring[i - 1][0]) > 180) {
              crossesDateline = true;
            }
            const uv = latLonToUV(lat, lon);
            const px = uv.u * w;
            const py = uv.v * h;
            proj.push([px, py]);
            if (py < minY) minY = Math.max(0, Math.floor(py));
            if (py > maxY) maxY = Math.min(h - 1, Math.ceil(py));
          }
          if (!crossesDateline) {
            pxRings.push(proj);
          }
        }
        if (pxRings.length === 0) continue;
        for (let y = minY; y <= maxY; y++) {
          const sy = y + 0.5;
          const nodesX: number[] = [];
          for (const ring of pxRings) {
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
              const [xi, yi] = ring[i];
              const [xj, yj] = ring[j];
              if ((yi <= sy && yj > sy) || (yj <= sy && yi > sy)) {
                nodesX.push(xi + ((sy - yi) / (yj - yi)) * (xj - xi));
              }
            }
          }
          if (nodesX.length < 2) continue;
          nodesX.sort((a, b) => a - b);
          for (let k = 0; k + 1 < nodesX.length; k += 2) {
            const xStart = Math.max(0, Math.floor(nodesX[k]));
            const xEnd = Math.min(w - 1, Math.floor(nodesX[k + 1]));
            for (let x = xStart; x <= xEnd; x++) {
              mask[y * w + x] = 1;
            }
          }
        }
      }
    }
    return mask;
  }

  // Fallback land mask for pure Node tests without DOM image decoding
  public static buildAnalyticalLandMask(w: number, h: number): Uint8Array {
    const mask = new Uint8Array(w * h);
    // Use broad continental ellipses so unit tests have realistic land + oceans
    const blobs: Array<{ lat: number; lon: number; rLat: number; rLon: number }> = [
      // North America
      { lat: 55, lon: -108, rLat: 16, rLon: 36 },
      { lat: 40, lon: -98, rLat: 13, rLon: 24 },
      { lat: 22, lon: -101, rLat: 9, rLon: 8 },
      // Greenland
      { lat: 70, lon: -42, rLat: 8, rLon: 16 },
      // South America
      { lat: -8, lon: -60, rLat: 16, rLon: 18 },
      { lat: -28, lon: -63, rLat: 16, rLon: 9 },
      // Europe
      { lat: 49, lon: 12, rLat: 11, rLon: 16 },
      { lat: 62, lon: 18, rLat: 8, rLon: 11 },
      { lat: 54, lon: -3, rLat: 5, rLon: 4 },
      // Africa
      { lat: 21, lon: 12, rLat: 15, rLon: 24 },
      { lat: -8, lon: 24, rLat: 18, rLon: 13 },
      { lat: -26, lon: 24, rLat: 10, rLon: 8 },
      { lat: -19, lon: 47, rLat: 6, rLon: 3 },
      // Asia
      { lat: 57, lon: 88, rLat: 16, rLon: 62 },
      { lat: 34, lon: 92, rLat: 16, rLon: 34 },
      { lat: 22, lon: 79, rLat: 13, rLon: 9 },
      { lat: 25, lon: 46, rLat: 11, rLon: 12 },
      { lat: 37, lon: 139, rLat: 6, rLon: 4 },
      // Australia
      { lat: -25, lon: 134, rLat: 11, rLon: 18 },
    ];
    for (let y = 0; y < h; y++) {
      const v = y / h;
      const lat = 74.5 - v * 134.7;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const lon = -180 + u * 360;
        let land = 0;
        for (let i = 0; i < blobs.length; i++) {
          const b = blobs[i];
          const dl = (lat - b.lat) / b.rLat;
          const dn = (lon - b.lon) / b.rLon;
          if (dl * dl + dn * dn <= 1.0) {
            land = 1;
            break;
          }
        }
        mask[y * w + x] = land;
      }
    }
    return mask;
  }

  private initCountries(rawCountries: RawCountryJsonEntry[], config: WorldMapGridConfig): void {
    for (const raw of rawCountries) {
      const extra = EXTRA_GEO_FALLBACKS[raw.id];
      const vichyGeo =
        raw.id === 156
          ? { capital: { lat: 46.12, lon: 3.42 }, seeds: [{ lat: 45.75, lon: 4.83, weight: 1.0 }], popM: 18, gdpB: 95 }
          : undefined;
      const geo = this.mapPreset === 'leonida'
        ? LEONIDA_GEO[raw.id]
        : (COUNTRY_GEO[raw.id] ?? extra?.geo ?? vichyGeo);
      if (!geo) continue;

      let name = raw.name === 'Unnamed Country' && extra ? extra.overrideName : raw.name;
      if (config.countryNames && config.countryNames[raw.id]) {
        name = config.countryNames[raw.id];
      }
      // Rich tactical palette derived from country JSON or scenario historical override
      const overrideColor = config.countryColors?.[raw.id];
      const r = overrideColor ? overrideColor[0] : Math.min(245, Math.max(40, Math.round(raw.color.x * 255)));
      const g = overrideColor ? overrideColor[1] : Math.min(245, Math.max(40, Math.round(raw.color.y * 255)));
      const b = overrideColor ? overrideColor[2] : Math.min(245, Math.max(40, Math.round(raw.color.z * 255)));
      const pSrc = raw.provinces && raw.provinces.length > 0 ? raw.provinces[0] : raw.color;
      const pr = Math.min(255, Math.max(0, Math.round(pSrc.x * 255)));
      const pg = Math.min(255, Math.max(0, Math.round(pSrc.y * 255)));
      const pb = Math.min(255, Math.max(0, Math.round(pSrc.z * 255)));
      const capXZ = uvToWorldXZ(latLonToUV(geo.capital.lat, geo.capital.lon).u, latLonToUV(geo.capital.lat, geo.capital.lon).v);

      const rec: CountryRecord = {
        id: raw.id,
        name,
        colorRgb: [r, g, b],
        provinceRgb: [pr, pg, pb],
        capitalWorld: { x: capXZ.x, y: 0, z: capXZ.z },
        pixelCount: 0,
        initialPixelCount: 0,
        isCoastal: false,
        population: Math.round((geo.popM ?? 15) * 1_000_000),
        gdpBillions: geo.gdpB ?? 120,
        treasury: Math.round((geo.gdpB ?? 120) * 1_500_000 + 250_000_000),
        civilianFactories: Math.max(4, Math.min(60, Math.round(Math.sqrt(geo.gdpB ?? 100) * 1.1))),
        developmentScore: raw.developmentScore ?? Math.min(100, Math.round(Math.sqrt(geo.gdpB ?? 80) * 2.1)),
        puppetMasterId: null,
      };
      this.countriesById.set(rec.id, rec);
      this.orderedCountries.push(rec);
    }
  }

  private applyTerritoryMergers(mergers: Array<{ sourceId: number; targetId: number }>): void {
    const remap = new Map<number, number>();
    for (const m of mergers) {
      remap.set(m.sourceId, m.targetId);
    }
    for (let i = 0; i < this.owners.length; i++) {
      const cur = this.owners[i];
      const next = remap.get(cur);
      if (next !== undefined) {
        this.owners[i] = next;
        this.baseOwners[i] = next;
      }
    }
    for (const m of mergers) {
      const src = this.countriesById.get(m.sourceId);
      const tgt = this.countriesById.get(m.targetId);
      if (src && tgt) {
        tgt.population += Math.round(src.population * 0.72);
        tgt.gdpBillions += Math.round(src.gdpBillions * 0.65);
        tgt.treasury += Math.round(src.treasury * 0.5);
        tgt.civilianFactories = Math.min(90, tgt.civilianFactories + Math.max(1, Math.round(src.civilianFactories * 0.5)));
        src.population = 0;
        src.gdpBillions = 0;
        src.treasury = 0;
        src.civilianFactories = 0;
      }
    }
  }

  private rasterizeTerritories(): void {
    const total = this.gridW * this.gridH;
    this.preMergeOwners.fill(-1);
    this.baseOwners.fill(-1);
    this.owners.fill(-1);

    if (this.blankWorld) {
      // Territory.io blank start: populate landMask from polygons if available, leave all land unclaimed (-1)
      if (this.countryPolygons) {
        const mask = WorldMapGrid.buildLandMaskFromPolygons(this.gridW, this.gridH, this.countryPolygons);
        for (let i = 0; i < total; i++) {
          if (mask[i] === 1) this.landMask[i] = 1;
        }
      }
      return;
    }

    // 1. If real Natural Earth border polygons are available, scanline-fill them accurately!
    if (this.countryPolygons) {
      const w = this.gridW;
      const h = this.gridH;
      const fillPolyListInto = (polys: number[][][][], assignFn: (idx: number) => void): void => {
        for (const poly of polys) {
          if (poly.length === 0) continue;
          const pxRings: Array<Array<[number, number]>> = [];
          let minY = h - 1;
          let maxY = 0;

          for (const ring of poly) {
            if (ring.length < 3) continue;
            const proj: Array<[number, number]> = [];
            let crossesDateline = false;
            for (let i = 0; i < ring.length; i++) {
              const [lon, lat] = ring[i];
              if (i > 0 && Math.abs(lon - ring[i - 1][0]) > 180) {
                crossesDateline = true;
              }
              const uv = latLonToUV(lat, lon);
              const px = uv.u * w;
              const py = uv.v * h;
              proj.push([px, py]);
              if (py < minY) minY = Math.max(0, Math.floor(py));
              if (py > maxY) maxY = Math.min(h - 1, Math.ceil(py));
            }
            if (!crossesDateline) {
              pxRings.push(proj);
            }
          }
          if (pxRings.length === 0) continue;

          for (let y = minY; y <= maxY; y++) {
            const sy = y + 0.5;
            const nodesX: number[] = [];
            for (const ring of pxRings) {
              for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const [xi, yi] = ring[i];
                const [xj, yj] = ring[j];
                if ((yi <= sy && yj > sy) || (yj <= sy && yi > sy)) {
                  const ix = xi + ((sy - yi) / (yj - yi)) * (xj - xi);
                  nodesX.push(ix);
                }
              }
            }
            if (nodesX.length < 2) continue;
            nodesX.sort((a, b) => a - b);
            for (let k = 0; k + 1 < nodesX.length; k += 2) {
              const xStart = Math.max(0, Math.floor(nodesX[k]));
              const xEnd = Math.min(w - 1, Math.floor(nodesX[k + 1]));
              for (let x = xStart; x <= xEnd; x++) {
                assignFn(y * w + x);
              }
            }
          }
        }
      };

      // Populate preMergeOwners from UNMERGED polygons first so USSR/Empire internal borders stay cleanly traceable
      const preSource = this.preMergePolygons ?? this.countryPolygons;
      for (const [idStr, polys] of Object.entries(preSource)) {
        const preId = Number(idStr);
        if (!Number.isFinite(preId) || !polys) continue;
        fillPolyListInto(polys, (idx) => {
          this.landMask[idx] = 1;
          this.preMergeOwners[idx] = preId;
        });
      }

      // Now populate sovereign baseOwners & owners from merged polygons
      for (const c of this.orderedCountries) {
        const polys = this.countryPolygons[String(c.id)];
        if (!polys) continue;
        fillPolyListInto(polys, (idx) => {
          this.landMask[idx] = 1;
          if (this.preMergeOwners[idx] < 0) this.preMergeOwners[idx] = c.id;
          this.baseOwners[idx] = c.id;
          this.owners[idx] = c.id;
        });
      }
    } else {
      // Fallback Voronoi rasterizer when polygons are not supplied (e.g. Node unit tests without border JSON)
      interface FlatSeed { id: number; u: number; v: number; invW2: number; }
      const seeds: FlatSeed[] = [];
      for (const c of this.orderedCountries) {
        const geo = COUNTRY_GEO[c.id] ?? EXTRA_GEO_FALLBACKS[c.id]?.geo;
        if (!geo) continue;
        for (const s of geo.seeds) {
          const uv = latLonToUV(s.lat, s.lon);
          const w = s.weight ?? 1.0;
          seeds.push({ id: c.id, u: uv.u, v: uv.v, invW2: 1 / (w * w) });
        }
      }

      for (let y = 0; y < this.gridH; y++) {
        const v = (y + 0.5) / this.gridH;
        for (let x = 0; x < this.gridW; x++) {
          const idx = y * this.gridW + x;
          if (this.landMask[idx] === 0) continue;
          const u = (x + 0.5) / this.gridW;
          let bestId = -1;
          let bestScore = Infinity;
          for (let i = 0; i < seeds.length; i++) {
            const s = seeds[i];
            let du = Math.abs(u - s.u);
            if (du > 0.5) du = 1 - du;
            const dv = v - s.v;
            const d2 = (du * du * 2.667 * 2.667 + dv * dv) * s.invW2;
            if (d2 < bestScore) {
              bestScore = d2;
              bestId = s.id;
            }
          }
          this.preMergeOwners[idx] = bestId;
          this.baseOwners[idx] = bestId;
          this.owners[idx] = bestId;
        }
      }
    }

    // Ensure every country has at least a small cluster around its capital
    for (const c of this.orderedCountries) {
      let count = 0;
      for (let i = 0; i < total; i++) {
        if (this.owners[i] === c.id) count++;
      }
      if (count === 0) {
        const { px, py } = this.worldToPixel(c.capitalWorld);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const x = Math.max(0, Math.min(this.gridW - 1, px + dx));
            const y = Math.max(0, Math.min(this.gridH - 1, py + dy));
            const idx = y * this.gridW + x;
            this.landMask[idx] = 1;
            this.preMergeOwners[idx] = c.id;
            this.baseOwners[idx] = c.id;
            this.owners[idx] = c.id;
          }
        }
      }
    }
  }

  public rebuildCachesIfDirty(): void {
    if (this.cachesDirty) {
      this.rebuildCaches();
    }
  }

  public rebuildCaches(): void {
    this.cachesDirty = false;
    this.frontierCache.clear();
    this.countryPixelsCache.clear();
    this.neighborCountriesCache.clear();
    this.coastalCountries.clear();

    for (const c of this.countriesById.values()) {
      c.pixelCount = 0;
      c.isCoastal = false;
    }

    const w = this.gridW;
    const h = this.gridH;
    this.borderMask.fill(0);

    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        const idx = rowOff + x;
        const owner = this.owners[idx];
        if (owner < 0) continue;

        let arr = this.countryPixelsCache.get(owner);
        if (!arr) {
          arr = [];
          this.countryPixelsCache.set(owner, arr);
        }
        arr.push(idx);

        const rec = this.countriesById.get(owner);
        if (rec) rec.pixelCount++;

        // 4-neighbor border & coast check
        const left = x > 0 ? this.owners[idx - 1] : -1;
        const right = x < w - 1 ? this.owners[idx + 1] : -1;
        const up = y > 0 ? this.owners[idx - w] : -1;
        const down = y < h - 1 ? this.owners[idx + w] : -1;

        if (left === -1 || right === -1 || up === -1 || down === -1) {
          this.coastalCountries.add(owner);
          if (rec) rec.isCoastal = true;
        }
        if (left !== owner || right !== owner || up !== owner || down !== owner) {
          this.borderMask[idx] = 1;
          let nbrs = this.neighborCountriesCache.get(owner);
          if (!nbrs) {
            nbrs = new Set<number>();
            this.neighborCountriesCache.set(owner, nbrs);
          }
          if (left >= 0 && left !== owner) nbrs.add(left);
          if (right >= 0 && right !== owner) nbrs.add(right);
          if (up >= 0 && up !== owner) nbrs.add(up);
          if (down >= 0 && down !== owner) nbrs.add(down);
        }
      }
    }

    for (const c of this.countriesById.values()) {
      if (c.initialPixelCount === 0 && c.pixelCount > 0) {
        c.initialPixelCount = c.pixelCount;
      }
      // Recenter capital onto owned pixel centroid if original pixel isn't owned anymore or during init
      const pxArr = this.countryPixelsCache.get(c.id);
      if (pxArr && pxArr.length > 0) {
        const capPx = this.worldToPixel(c.capitalWorld);
        if (this.getCountryIdAtPixel(capPx.px, capPx.py) !== c.id) {
          const midIdx = pxArr[Math.floor(pxArr.length / 2)];
          c.capitalWorld = this.pixelToWorld(midIdx % w, Math.floor(midIdx / w));
        }
      }
    }
    this.ownershipVersion++;
    this.structuralVersion++;
  }

  public getTerrainDefenseMultiplierAt(pos: Vec3): number {
    const { u, v } = worldXZToUV(pos.x, pos.z);
    const lat = 74.5 - v * 134.7;
    const lon = -180 + u * 360;
    // Major mountain ranges (Himalayas/Tibet, Alps/Caucasus, Rockies, Andes)
    if (
      (lat > 26 && lat < 44 && lon > 68 && lon < 105) ||
      (lat < -5 && lat > -45 && lon > -75 && lon < -64) ||
      (lat > 44 && lat < 48 && lon > 5 && lon < 16) ||
      (lat > 34 && lat < 58 && lon > -130 && lon < -105)
    ) {
      return 1.24;
    }
    // Arid deserts
    if (
      Math.abs(lat) >= 14 &&
      Math.abs(lat) <= 32 &&
      ((lon > -16 && lon < 62) || (lon > 114 && lon < 145) || (lon > -118 && lon < -102))
    ) {
      return 1.04;
    }
    // Boreal / tropical forest belts
    if (Math.abs(lat) > 52 || (Math.abs(lat) < 10 && ((lon > -74 && lon < -48) || (lon > 10 && lon < 30)))) {
      return 1.10;
    }
    return 1.0;
  }

  public getLandNeighbors(countryId: number): number[] {
    return Array.from(this.neighborCountriesCache.get(countryId) ?? []);
  }

  public getNeighborsMap(): ReadonlyMap<number, Set<number>> {
    return this.neighborCountriesCache;
  }

  public getCountry(id: number): CountryRecord | undefined {
    return this.countriesById.get(id);
  }

  public getAllCountries(): CountryRecord[] {
    return this.orderedCountries;
  }

  public registerDynamicCountry(rec: CountryRecord): void {
    if (!this.countriesById.has(rec.id)) {
      this.countriesById.set(rec.id, rec);
      this.orderedCountries.push(rec);
    }
  }

  public worldToPixel(pos: Vec3): { px: number; py: number } {
    const { u, v } = worldXZToUV(pos.x, pos.z);
    const px = Math.max(0, Math.min(this.gridW - 1, Math.floor(u * this.gridW)));
    const py = Math.max(0, Math.min(this.gridH - 1, Math.floor(v * this.gridH)));
    return { px, py };
  }

  public pixelToWorld(px: number, py: number): Vec3 {
    const u = (px + 0.5) / this.gridW;
    const v = (py + 0.5) / this.gridH;
    const xz = uvToWorldXZ(u, v);
    return { x: xz.x, y: 0, z: xz.z };
  }

  public getCountryIdAtPixel(px: number, py: number): number {
    if (px < 0 || px >= this.gridW || py < 0 || py >= this.gridH) return -1;
    return this.owners[py * this.gridW + px];
  }

  public getCountryIdAtWorldPoint(pos: Vec3): number {
    if (pos.x < -WORLD_WIDTH * 0.5 || pos.x > WORLD_WIDTH * 0.5 || pos.z < -WORLD_HEIGHT * 0.5 || pos.z > WORLD_HEIGHT * 0.5) {
      return -1;
    }
    const { px, py } = this.worldToPixel(pos);
    return this.getCountryIdAtPixel(px, py);
  }

  public isLandAtWorldPoint(pos: Vec3): boolean {
    if (pos.x < -WORLD_WIDTH * 0.5 || pos.x > WORLD_WIDTH * 0.5 || pos.z < -WORLD_HEIGHT * 0.5 || pos.z > WORLD_HEIGHT * 0.5) {
      return false;
    }
    const { px, py } = this.worldToPixel(pos);
    return this.landMask[py * this.gridW + px] === 1;
  }

  public isInternalMergedSeamUV(u0: number, v0: number, u1: number, v1: number, sovereignId: number): boolean {
    if (!this.mergedTargetIds.has(sovereignId)) return false;
    const w = this.gridW;
    const h = this.gridH;
    const dx = (u1 - u0) * w;
    const dy = (v1 - v0) * h;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) return false;

    const ux = -dy / len;
    const uy = dx / len;
    const tSamples = [0.5, 0.25, 0.75];
    const dSamples = [1.5, 2.75];

    for (let ti = 0; ti < tSamples.length; ti++) {
      const t = tSamples[ti];
      const mx = (u0 + (u1 - u0) * t) * w;
      const my = (v0 + (v1 - v0) * t) * h;
      for (let di = 0; di < dSamples.length; di++) {
        const d = dSamples[di];
        const px1 = Math.max(0, Math.min(w - 1, Math.round(mx + ux * d)));
        const py1 = Math.max(0, Math.min(h - 1, Math.round(my + uy * d)));
        const px2 = Math.max(0, Math.min(w - 1, Math.round(mx - ux * d)));
        const py2 = Math.max(0, Math.min(h - 1, Math.round(my - uy * d)));

        const i1 = py1 * w + px1;
        const i2 = py2 * w + px2;
        if (this.baseOwners[i1] !== sovereignId || this.baseOwners[i2] !== sovereignId) continue;
        const pre1 = this.preMergeOwners[i1];
        const pre2 = this.preMergeOwners[i2];
        if (pre1 >= 0 && pre2 >= 0 && pre1 !== pre2) return true;
      }
    }
    return false;
  }

  public getCountryPixels(countryId: number): number[] {
    this.rebuildCachesIfDirty();
    return this.countryPixelsCache.get(countryId) ?? [];
  }

  public isCoastal(countryId: number): boolean {
    return this.coastalCountries.has(countryId);
  }

  /**
   * Finds the nearest coastal ocean pixel to a world point (e.g. placing a Dockyard's
   * naval port icon directly on adjacent water rather than inland).
   */
  public findNearestCoastalWaterWorld(pos: Vec3, maxRadiusPx = 64): Vec3 {
    const { px, py } = this.worldToPixel(pos);
    const w = this.gridW;
    const h = this.gridH;
    if (this.landMask[py * w + px] === 0) {
      return { x: pos.x, y: 0, z: pos.z };
    }
    let bestPx = -1;
    let bestPy = -1;
    let bestD2 = Infinity;
    for (let r = 1; r <= maxRadiusPx; r++) {
      for (let dy = -r; dy <= r; dy++) {
        const y = py + dy;
        if (y < 0 || y >= h) continue;
        const row = y * w;
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const x = (px + dx + w) % w;
          if (this.landMask[row + x] === 0) {
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestPx = x;
              bestPy = y;
            }
          }
        }
      }
      if (bestPx >= 0) break;
    }
    if (bestPx >= 0) {
      const waterPt = this.pixelToWorld(bestPx, bestPy);
      // Slightly nudge outward toward open water if the nudged point remains over water
      const ox = waterPt.x - pos.x;
      const oz = waterPt.z - pos.z;
      const len = Math.hypot(ox, oz);
      if (len > 0.01) {
        const nudged = {
          x: waterPt.x + (ox / len) * 0.25,
          y: 0,
          z: waterPt.z + (oz / len) * 0.25,
        };
        const np = this.worldToPixel(nudged);
        if (this.landMask[np.py * w + np.px] === 0) {
          return nudged;
        }
      }
      return waterPt;
    }
    return { x: pos.x, y: 0, z: pos.z };
  }

  public findCoastalLandSpot(countryId: number): Vec3 | null {
    this.rebuildCachesIfDirty();
    const pixels = this.countryPixelsCache.get(countryId);
    const rec = this.countriesById.get(countryId);
    if (!pixels || pixels.length === 0) return null;
    const w = this.gridW;
    const h = this.gridH;
    const cap = rec?.capitalWorld ?? this.pixelToWorld(pixels[0] % w, Math.floor(pixels[0] / w));
    let bestWorld: Vec3 | null = null;
    let bestDistSq = Infinity;
    const stride = pixels.length > 2500 ? Math.floor(pixels.length / 2500) : 1;

    for (let i = 0; i < pixels.length; i += stride) {
      const idx = pixels[i];
      const px = idx % w;
      const py = (idx - px) / w;
      let touchesWater = false;
      for (let dy = -1; dy <= 1 && !touchesWater; dy++) {
        const ny = py + dy;
        if (ny < 0 || ny >= h) continue;
        const row = ny * w;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = (px + dx + w) % w;
          if (this.landMask[row + nx] === 0) {
            touchesWater = true;
            break;
          }
        }
      }
      if (!touchesWater) continue;
      const wp = this.pixelToWorld(px, py);
      const d2 = (wp.x - cap.x) ** 2 + (wp.z - cap.z) ** 2;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestWorld = wp;
      }
    }
    return bestWorld;
  }

  public getRandomWorldPointInCountry(countryId: number, rng: () => number = Math.random): Vec3 | null {
    this.rebuildCachesIfDirty();
    const pixels = this.countryPixelsCache.get(countryId);
    if (!pixels || pixels.length === 0) return null;
    const idx = pixels[Math.floor(rng() * pixels.length)];
    return this.pixelToWorld(idx % this.gridW, Math.floor(idx / this.gridW));
  }

  public getCountryCentroidWorld(countryId: number): Vec3 | null {
    this.rebuildCachesIfDirty();
    const rec = this.countriesById.get(countryId);
    const pixels = this.countryPixelsCache.get(countryId);
    if (!pixels || pixels.length === 0) return rec ? rec.capitalWorld : null;
    let sx = 0;
    let sy = 0;
    const stride = Math.max(1, Math.floor(pixels.length / 80));
    let n = 0;
    for (let i = 0; i < pixels.length; i += stride) {
      const idx = pixels[i];
      sx += idx % this.gridW;
      sy += Math.floor(idx / this.gridW);
      n++;
    }
    return this.pixelToWorld(Math.round(sx / n), Math.round(sy / n));
  }

  // Paint territory captured by an advancing division, including swept corridors & pocket filling
  public paintInvasionTerritory(
    worldPos: Vec3,
    newOwnerId: number,
    brushRadiusPx: number,
    allowedVictims: (victimId: number) => boolean,
    resolveNewOwner?: (victimId: number) => number
  ): boolean {
    return this.paintInvasionCorridor(
      worldPos,
      worldPos,
      newOwnerId,
      brushRadiusPx,
      allowedVictims,
      resolveNewOwner
    );
  }

  public paintInvasionCorridor(
    fromWorldPos: Vec3,
    toWorldPos: Vec3,
    newOwnerId: number,
    brushRadiusPx: number,
    allowedVictims: (victimId: number) => boolean,
    resolveNewOwner?: (victimId: number) => number
  ): boolean {
    const p0 = this.worldToPixel(fromWorldPos);
    const p1 = this.worldToPixel(toWorldPos);
    const dxLine = p1.px - p0.px;
    const dzLine = p1.py - p0.py;
    const distPx = Math.hypot(dxLine, dzLine);
    const stepPx = Math.max(1, Math.floor(brushRadiusPx * 0.55));
    const steps = Math.max(1, Math.ceil(distPx / stepPx));

    let changed = false;
    const r = Math.max(2, Math.round(brushRadiusPx));
    const r2 = r * r;
    const w = this.gridW;
    const h = this.gridH;

    let minDirtyX = w - 1;
    let maxDirtyX = 0;
    let minDirtyY = h - 1;
    let maxDirtyY = 0;
    const touchedTargets = new Set<number>();

    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 1 : s / steps;
      const cx = Math.round(p0.px + dxLine * t);
      const cy = Math.round(p0.py + dzLine * t);

      for (let dy = -r; dy <= r; dy++) {
        const y = cy + dy;
        if (y < 0 || y >= h) continue;
        const row = y * w;
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const x = cx + dx;
          if (x < 0 || x >= w) continue;
          const idx = row + x;
          const cur = this.owners[idx];
          if (this.landMask[idx] === 0) continue;
          if (cur < 0 && (!this.blankWorld || !allowedVictims(-1))) continue;
          if (cur >= 0 && !allowedVictims(cur)) continue;

          const targetOwner = resolveNewOwner ? resolveNewOwner(cur) : newOwnerId;
          if (targetOwner < 0 || cur === targetOwner) continue;

          const targetRec = this.countriesById.get(targetOwner);
          const curRec = cur >= 0 ? this.countriesById.get(cur) : undefined;
          this.owners[idx] = targetOwner;
          if (curRec && curRec.pixelCount > 0) curRec.pixelCount--;
          if (targetRec) targetRec.pixelCount++;
          touchedTargets.add(targetOwner);
          if (x < minDirtyX) minDirtyX = x;
          if (x > maxDirtyX) maxDirtyX = x;
          if (y < minDirtyY) minDirtyY = y;
          if (y > maxDirtyY) maxDirtyY = y;
          changed = true;
        }
      }
    }

    // Smooth isolated 1px hostile pockets trapped inside the newly captured swath
    if (changed && touchedTargets.size > 0) {
      const fillOwner = resolveNewOwner ? Array.from(touchedTargets)[0] : newOwnerId;
      const fillRec = this.countriesById.get(fillOwner);
      const pad = 2;
      const xStart = Math.max(1, minDirtyX - pad);
      const xEnd = Math.min(w - 2, maxDirtyX + pad);
      const yStart = Math.max(1, minDirtyY - pad);
      const yEnd = Math.min(h - 2, maxDirtyY + pad);

      for (let y = yStart; y <= yEnd; y++) {
        const row = y * w;
        for (let x = xStart; x <= xEnd; x++) {
          const idx = row + x;
          const cur = this.owners[idx];
          if (this.landMask[idx] === 0) continue;
          if (cur < 0 && (!this.blankWorld || !allowedVictims(-1))) continue;
          if (cur === fillOwner || (cur >= 0 && !allowedVictims(cur))) continue;
          let friendlyNbrs = 0;
          if (this.owners[idx - 1] === fillOwner) friendlyNbrs++;
          if (this.owners[idx + 1] === fillOwner) friendlyNbrs++;
          if (this.owners[idx - w] === fillOwner) friendlyNbrs++;
          if (this.owners[idx + w] === fillOwner) friendlyNbrs++;
          if (friendlyNbrs >= 3) {
            const curRec = cur >= 0 ? this.countriesById.get(cur) : undefined;
            this.owners[idx] = fillOwner;
            if (curRec && curRec.pixelCount > 0) curRec.pixelCount--;
            if (fillRec) fillRec.pixelCount++;
          }
        }
      }
    }

    if (changed) {
      this.cachesDirty = true;
      this.ownershipVersion++;
      const xStart = Math.max(0, minDirtyX - 1);
      const xEnd = Math.min(w - 1, maxDirtyX + 1);
      const yStart = Math.max(0, minDirtyY - 1);
      const yEnd = Math.min(h - 1, maxDirtyY + 1);
      for (const ownerId of touchedTargets) {
        let newNbrs = this.neighborCountriesCache.get(ownerId);
        for (let y = yStart; y <= yEnd; y++) {
          const row = y * w;
          for (let x = xStart; x <= xEnd; x++) {
            const nbr = this.owners[row + x];
            if (nbr >= 0 && nbr !== ownerId) {
              if (!newNbrs) {
                newNbrs = new Set<number>();
                this.neighborCountriesCache.set(ownerId, newNbrs);
              }
              if (!newNbrs.has(nbr)) {
                newNbrs.add(nbr);
                let rev = this.neighborCountriesCache.get(nbr);
                if (!rev) {
                  rev = new Set<number>();
                  this.neighborCountriesCache.set(nbr, rev);
                }
                rev.add(ownerId);
                this.structuralVersion++;
              }
            }
          }
        }
      }
    }
    return changed;
  }

  public snapshotBeforeWar(countryId: number): void {
    if (!this.preWarSnapshot.has(countryId)) {
      this.preWarSnapshot.set(countryId, new Int32Array(this.owners));
    }
  }

  public getPreWarSnapshot(countryId: number): Int32Array | null {
    return this.preWarSnapshot.get(countryId) ?? null;
  }

  public fullyAnnexCountry(defeatedId: number, conquerorId: number): number {
    let transferred = 0;
    for (let i = 0; i < this.owners.length; i++) {
      if (this.owners[i] === defeatedId) {
        this.owners[i] = conquerorId;
        transferred++;
      }
    }
    if (transferred > 0) this.rebuildCaches();
    return transferred;
  }

  public transferPixelIndices(indices: number[], newOwnerId: number): number {
    let transferred = 0;
    for (const idx of indices) {
      if (idx >= 0 && idx < this.owners.length && this.landMask[idx] === 1) {
        this.owners[idx] = newOwnerId;
        transferred++;
      }
    }
    if (transferred > 0) this.rebuildCaches();
    return transferred;
  }

  public claimStartingCircle(countryId: number, worldPos: Vec3, radiusPx = 5): number {
    const rec = this.countriesById.get(countryId);
    if (!rec) return 0;
    const { px, py } = this.worldToPixel(worldPos);
    const w = this.gridW;
    const h = this.gridH;
    const r = Math.max(2, Math.round(radiusPx));
    const r2 = r * r;
    let claimed = 0;
    for (let dy = -r; dy <= r; dy++) {
      const y = py + dy;
      if (y < 0 || y >= h) continue;
      const row = y * w;
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = (px + dx + w) % w;
        const idx = row + x;
        if (this.landMask[idx] === 1 && this.owners[idx] === -1) {
          this.owners[idx] = countryId;
          claimed++;
        }
      }
    }
    if (claimed > 0) {
      rec.capitalWorld = { ...worldPos, y: 0 };
      this.rebuildCaches();
      rec.initialPixelCount = Math.max(rec.initialPixelCount, rec.pixelCount);
    }
    return claimed;
  }

  public expandIntoUnclaimed(countryId: number, maxPixels: number): number {
    const rec = this.countriesById.get(countryId);
    const owned = this.getCountryPixels(countryId);
    if (!rec || owned.length === 0 || maxPixels <= 0) return 0;

    const w = this.gridW;
    const h = this.gridH;
    const frontier: number[] = [];
    const seen = new Set<number>();

    for (let i = 0; i < owned.length; i++) {
      const idx = owned[i];
      const x = idx % w;
      const y = (idx - x) / w;
      const nbrs = [
        y * w + ((x + 1) % w),
        y * w + ((x - 1 + w) % w),
        y > 0 ? idx - w : -1,
        y < h - 1 ? idx + w : -1,
      ];
      for (const n of nbrs) {
        if (n >= 0 && !seen.has(n) && this.landMask[n] === 1 && this.owners[n] === -1) {
          seen.add(n);
          frontier.push(n);
        }
      }
    }

    if (frontier.length === 0) return 0;

    let claimed = 0;
    let cursor = 0;
    while (cursor < frontier.length && claimed < maxPixels) {
      const idx = frontier[cursor++];
      if (this.owners[idx] !== -1 || this.landMask[idx] !== 1) continue;
      this.owners[idx] = countryId;
      rec.pixelCount++;
      claimed++;

      if (claimed < maxPixels) {
        const x = idx % w;
        const y = (idx - x) / w;
        const nextNbrs = [
          y * w + ((x + 1) % w),
          y * w + ((x - 1 + w) % w),
          y > 0 ? idx - w : -1,
          y < h - 1 ? idx + w : -1,
        ];
        for (const n of nextNbrs) {
          if (n >= 0 && !seen.has(n) && this.landMask[n] === 1 && this.owners[n] === -1) {
            seen.add(n);
            frontier.push(n);
          }
        }
      }
    }

    if (claimed > 0) {
      this.cachesDirty = true;
      this.ownershipVersion++;
      rec.initialPixelCount = Math.max(rec.initialPixelCount, rec.pixelCount);
    }
    return claimed;
  }

  // Deterministic pseudo-2D value noise for organic civil war Voronoi border splits
  private static hashNoise2D(ix: number, iy: number, seed: number): number {
    const h = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
    return h - Math.floor(h);
  }

  private static fbm2D(x: number, y: number, seed: number, octaves = 3): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      const fx = x * freq;
      const fy = y * freq;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = fx - ix;
      const ty = fy - iy;
      const ux = tx * tx * (3 - 2 * tx);
      const uy = ty * ty * (3 - 2 * ty);
      const a = WorldMapGrid.hashNoise2D(ix, iy, seed + o * 19);
      const b = WorldMapGrid.hashNoise2D(ix + 1, iy, seed + o * 19);
      const c = WorldMapGrid.hashNoise2D(ix, iy + 1, seed + o * 19);
      const d = WorldMapGrid.hashNoise2D(ix + 1, iy + 1, seed + o * 19);
      const v = a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
      sum += v * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }

  // Split a country's territory into loyalists + rebel factions using noise-warped Voronoi
  public splitTerritoryForCivilWar(
    countryId: number,
    factions: Array<{ factionId: number; weight: number }>
  ): Map<number, number> {
    const pixels = this.getCountryPixels(countryId);
    const counts = new Map<number, number>();
    if (pixels.length === 0 || factions.length < 2) return counts;

    // Pick spaced-apart seed pixels inside the country
    const seeds: Array<{ factionId: number; px: number; py: number; weight: number }> = [];
    const stride = Math.max(1, Math.floor(pixels.length / (factions.length + 1)));
    for (let i = 0; i < factions.length; i++) {
      const pIdx = pixels[Math.min(pixels.length - 1, Math.floor((i + 0.5) * stride))];
      seeds.push({
        factionId: factions[i].factionId,
        px: pIdx % this.gridW,
        py: Math.floor(pIdx / this.gridW),
        weight: Math.max(5, factions[i].weight),
      });
    }

    const totalWeight = seeds.reduce((a, b) => a + b.weight, 0);
    const warpFreq = 0.08;
    const warpAmp = 6.5;

    for (const pIdx of pixels) {
      const px = pIdx % this.gridW;
      const py = Math.floor(pIdx / this.gridW);
      const wx = px + (WorldMapGrid.fbm2D(px * warpFreq, py * warpFreq, countryId + 11) - 0.5) * warpAmp;
      const wy = py + (WorldMapGrid.fbm2D(px * warpFreq, py * warpFreq, countryId + 53) - 0.5) * warpAmp;

      let bestFaction = seeds[0].factionId;
      let bestScore = Infinity;
      for (const s of seeds) {
        const dx = wx - s.px;
        const dy = wy - s.py;
        const shareScale = Math.sqrt(s.weight / totalWeight);
        const score = (dx * dx + dy * dy) / Math.max(0.08, shareScale * shareScale);
        if (score < bestScore) {
          bestScore = score;
          bestFaction = s.factionId;
        }
      }
      this.owners[pIdx] = bestFaction;
      counts.set(bestFaction, (counts.get(bestFaction) ?? 0) + 1);
    }

    this.rebuildCaches();
    return counts;
  }

  public reunifyTerritory(loserFactionIds: number[], winnerCountryId: number): number {
    const loserSet = new Set(loserFactionIds);
    let moved = 0;
    for (let i = 0; i < this.owners.length; i++) {
      if (loserSet.has(this.owners[i])) {
        this.owners[i] = winnerCountryId;
        moved++;
      }
    }
    if (moved > 0) this.rebuildCaches();
    return moved;
  }

  /**
   * Extracts an ordered chain of border points along countryA's frontier.
   * - targetCountryId >= 0: shared land frontier with that neighbor.
   * - targetCountryId === -2: all foreign land borders of countryA.
   * Falls back to coastal staging points toward targetCountryId if separated by ocean.
   */
  public getOrderedFrontierPoints(
    countryA: number,
    targetCountryId: number,
    desiredSlots = 16
  ): { linePoints: Vec3[]; stagingPoints: Vec3[]; hasSharedLandBorder: boolean } {
    const cacheKey = `${countryA}:${targetCountryId}:${desiredSlots}`;
    const cached = this.frontierCache.get(cacheKey);
    if (cached) return cached;

    const pixelsA = this.getCountryPixels(countryA);
    if (pixelsA.length === 0) {
      return { linePoints: [], stagingPoints: [], hasSharedLandBorder: false };
    }

    const w = this.gridW;
    const h = this.gridH;
    const rawFrontier: Array<{ x: number; y: number; wp: Vec3 }> = [];

    for (let i = 0; i < pixelsA.length; i++) {
      const idx = pixelsA[i];
      if (this.borderMask[idx] === 0) continue;
      const x = idx % w;
      const y = (idx - x) / w;
      const left = x > 0 ? this.owners[idx - 1] : -1;
      const right = x < w - 1 ? this.owners[idx + 1] : -1;
      const up = y > 0 ? this.owners[idx - w] : -1;
      const down = y < h - 1 ? this.owners[idx + w] : -1;

      const matchesTarget = (nbr: number) => {
        if (nbr < 0 || nbr === countryA) return false;
        return targetCountryId >= 0 ? nbr === targetCountryId : true;
      };

      if (matchesTarget(left) || matchesTarget(right) || matchesTarget(up) || matchesTarget(down)) {
        rawFrontier.push({ x, y, wp: this.pixelToWorld(x, y) });
      }
    }

    // If separated by sea (e.g. USA -> France or UK -> Germany), pick coastal embarkation points facing target!
    const hasSharedLandBorder = rawFrontier.length > 0;
    if (!hasSharedLandBorder) {
      const coastalPts: Array<{ wp: Vec3; distToTarget: number }> = [];
      const targetRec = targetCountryId >= 0 ? this.getCountry(targetCountryId) : null;
      const tx = targetRec?.capitalWorld.x ?? 0;
      const tz = targetRec?.capitalWorld.z ?? 0;

      for (let i = 0; i < pixelsA.length; i++) {
        const idx = pixelsA[i];
        if (this.borderMask[idx] === 0) continue;
        const x = idx % w;
        const y = (idx - x) / w;
        const left = x > 0 ? this.owners[idx - 1] : -1;
        const right = x < w - 1 ? this.owners[idx + 1] : -1;
        const up = y > 0 ? this.owners[idx - w] : -1;
        const down = y < h - 1 ? this.owners[idx + w] : -1;
        if (left === -1 || right === -1 || up === -1 || down === -1) {
          const wp = this.pixelToWorld(x, y);
          coastalPts.push({ wp, distToTarget: Math.hypot(wp.x - tx, wp.z - tz) });
        }
      }

      if (coastalPts.length === 0) {
        const cap = this.getCountry(countryA)?.capitalWorld;
        const res = {
          linePoints: cap ? [cap] : [],
          stagingPoints: cap ? [cap] : [],
          hasSharedLandBorder: false,
        };
        this.frontierCache.set(cacheKey, res);
        return res;
      }

      coastalPts.sort((a, b) => a.distToTarget - b.distToTarget);
      const topCoast = coastalPts.slice(0, Math.min(coastalPts.length, Math.max(desiredSlots * 3, 24)));
      const linePoints: Vec3[] = [];
      const stride = Math.max(1, Math.floor(topCoast.length / Math.max(1, desiredSlots)));
      for (let i = 0; i < topCoast.length && linePoints.length < desiredSlots; i += stride) {
        linePoints.push(topCoast[i].wp);
      }
      const res = { linePoints, stagingPoints: linePoints, hasSharedLandBorder: false };
      this.frontierCache.set(cacheKey, res);
      return res;
    }

    // Subsample large frontiers to <= 260 points before nearest-neighbor sweep to keep O(N^2) negligible
    const remaining: Array<{ x: number; y: number; wp: Vec3 }> = [];
    if (rawFrontier.length > 260) {
      const step = rawFrontier.length / 260;
      for (let f = 0; f < rawFrontier.length; f += step) {
        remaining.push(rawFrontier[Math.floor(f)]);
      }
    } else {
      for (let i = 0; i < rawFrontier.length; i++) remaining.push(rawFrontier[i]);
    }

    // Pick northernmost-westernmost point to start clean sweep
    remaining.sort((a, b) => a.x + a.y - (b.x + b.y));
    const ordered: Vec3[] = [];
    let cur = remaining.shift()!;
    ordered.push(cur.wp);

    while (remaining.length > 0 && ordered.length < 260) {
      let bestIdx = 0;
      let bestD2 = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        const dx = cand.wp.x - cur.wp.x;
        const dz = cand.wp.z - cur.wp.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
      const next = remaining[bestIdx];
      remaining[bestIdx] = remaining[remaining.length - 1];
      remaining.pop();
      ordered.push(next.wp);
      cur = next;
    }

    // Sample evenly along ordered frontier for clean army deployment & crisp line drawing
    const lineCount = Math.min(ordered.length, Math.max(12, desiredSlots * 2));
    const linePoints: Vec3[] = [];
    for (let i = 0; i < lineCount; i++) {
      const idx = Math.min(ordered.length - 1, Math.floor((i / Math.max(1, lineCount - 1)) * (ordered.length - 1)));
      linePoints.push(ordered[idx]);
    }

    const stagingPoints: Vec3[] = [];
    const count = Math.max(1, desiredSlots);
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : (i + 0.5) / count;
      const idx = Math.min(ordered.length - 1, Math.floor(t * ordered.length));
      stagingPoints.push(ordered[idx]);
    }

    const res = { linePoints, stagingPoints, hasSharedLandBorder: true };
    this.frontierCache.set(cacheKey, res);
    return res;
  }

  public getBorderPointsBetween(countryA: number, countryB: number, maxPoints = 24): Vec3[] {
    return this.getOrderedFrontierPoints(countryA, countryB, maxPoints).stagingPoints;
  }

  /**
   * Sandbox Territory Brush: paints land pixels around a world point to target country.
   */
  public paintTerritoryBrush(countryId: number, pos: Vec3, radiusPx = 3): number {
    const { px, py } = this.worldToPixel(pos);
    const r2 = radiusPx * radiusPx;
    let changed = 0;
    for (let dy = -radiusPx; dy <= radiusPx; dy++) {
      const y = py + dy;
      if (y < 0 || y >= this.gridH) continue;
      for (let dx = -radiusPx; dx <= radiusPx; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = px + dx;
        if (x < 0 || x >= this.gridW) continue;
        const idx = y * this.gridW + x;
        if (this.landMask[idx] === 1 && this.owners[idx] !== countryId) {
          this.owners[idx] = countryId;
          changed++;
        }
      }
    }
    if (changed > 0) this.rebuildCaches();
    return changed;
  }
}
