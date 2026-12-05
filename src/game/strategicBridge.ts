import { getRealFlagUrl } from '../data/flagAssets';
import { sampleBiomeKindAtLatLon } from '../render/ProceduralWorldTerrain';
import {
  latLonToUV,
  MAP_LAT_SPAN,
  MAP_LAT_TOP,
  MAP_LON_MIN,
  MAP_LON_SPAN,
  uvToWorldXZ,
  worldXZToUV,
} from '../sim/countryGeoData';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { BuildKind, CwIdeology, DivisionType, Vec3 } from '../sim/types';
import { GRID_COLS, GRID_ROWS, MAP_HALF_H, MAP_HALF_W, WORLD_HALF_H, WORLD_HALF_W } from './terrain';
import type {
  Faction,
  LinkedLandmarkSite,
  LinkedNavyUnit,
  LinkedTroopSpawn,
  SectorState,
  StrategicBattleContext,
  TacticalBattleOutcome,
  TacticalBiomeKind,
  TacticalLandmarkFlags,
} from './types';

function resolveIdeologyToWarnoFaction(
  engine: GrandStrategyEngine,
  countryId: number,
): Faction {
  const rec = engine.grid.getCountry(countryId);
  const ideology = engine.politics.getState(countryId).rulingIdeology;
  const name = rec?.name ?? '';
  if (
    ideology === CwIdeology.Communist ||
    /Russia|Soviet|USSR|Belarus|North Korea|China|Cuba/i.test(name)
  ) {
    return 'PACT';
  }
  return 'NATO';
}

function resolveSpecIdForGsDivision(divisionType: DivisionType, faction: Faction): string {
  if (faction === 'NATO') {
    switch (divisionType) {
      case DivisionType.HeavyTank:
        return 'nato_leo';
      case DivisionType.Tank:
        return 'nato_tnk';
      case DivisionType.Mechanized:
      case DivisionType.Motorized:
        return 'nato_ifv';
      case DivisionType.Paratroopers:
      case DivisionType.SpecialForces:
        return 'nato_rec';
      case DivisionType.Artillery:
      case DivisionType.RocketArtillery:
        return 'nato_art';
      case DivisionType.Heli:
        return 'nato_hel';
      case DivisionType.Infantry:
      default:
        return 'nato_inf';
    }
  }
  switch (divisionType) {
    case DivisionType.HeavyTank:
      return 'pact_t72';
    case DivisionType.Tank:
      return 'pact_tnk';
    case DivisionType.Mechanized:
    case DivisionType.Motorized:
      return 'pact_ifv';
    case DivisionType.Paratroopers:
    case DivisionType.SpecialForces:
      return 'pact_rec';
    case DivisionType.Artillery:
    case DivisionType.RocketArtillery:
      return 'pact_art';
    case DivisionType.Heli:
      return 'pact_hel';
    case DivisionType.Infantry:
    default:
      return 'pact_inf';
  }
}

export function getGsDivisionLabel(divisionType: DivisionType): string {
  switch (divisionType) {
    case DivisionType.HeavyTank:
      return 'Heavy Armor';
    case DivisionType.Tank:
      return 'Armor';
    case DivisionType.Mechanized:
      return 'Mech Inf';
    case DivisionType.Motorized:
      return 'Motorized';
    case DivisionType.Paratroopers:
      return 'Airborne';
    case DivisionType.SpecialForces:
      return 'SpecOps';
    case DivisionType.Artillery:
      return 'SPG / Art';
    case DivisionType.RocketArtillery:
      return 'MLRS';
    case DivisionType.Heli:
      return 'Attack Heli';
    case DivisionType.Infantry:
    default:
      return 'Infantry';
  }
}

export function getCountryShortCode(name: string): string {
  const trimmed = name.trim();
  if (/united states|\busa\b/i.test(trimmed)) return 'USA';
  if (/united kingdom|\buk\b|britain/i.test(trimmed)) return 'UK';
  if (/russia|soviet|ussr/i.test(trimmed)) return /soviet|ussr/i.test(trimmed) ? 'USSR' : 'RUS';
  if (/mexico/i.test(trimmed)) return 'MEX';
  if (/canada/i.test(trimmed)) return 'CAN';
  if (/china/i.test(trimmed)) return 'CHN';
  if (/germany/i.test(trimmed)) return 'GER';
  if (/france/i.test(trimmed)) return 'FRA';
  if (/ukraine/i.test(trimmed)) return 'UKR';
  if (/brazil/i.test(trimmed)) return 'BRA';
  if (/japan/i.test(trimmed)) return 'JPN';
  if (/india/i.test(trimmed)) return 'IND';
  if (/south korea/i.test(trimmed)) return 'KOR';
  if (/north korea/i.test(trimmed)) return 'PRK';
  if (/poland/i.test(trimmed)) return 'POL';
  if (/italy/i.test(trimmed)) return 'ITA';
  if (/spain/i.test(trimmed)) return 'ESP';
  if (/turkey|türkiye/i.test(trimmed)) return 'TUR';
  if (/israel/i.test(trimmed)) return 'ISR';
  if (/iran/i.test(trimmed)) return 'IRN';
  if (/taiwan/i.test(trimmed)) return 'TWN';
  const cleaned = trimmed.replace(/[^A-Za-z]/g, '').toUpperCase();
  return cleaned.slice(0, 3) || 'CMD';
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computePerimeterEdge(ax: number, az: number): { edgeX: number; edgeZ: number } {
  const normX = Math.abs(ax) / MAP_HALF_W;
  const normZ = Math.abs(az) / MAP_HALF_H;
  if (normZ >= normX && normZ > 0.05) {
    return {
      edgeX: clampVal(ax, -520, 520),
      edgeZ: az < 0 ? -MAP_HALF_H + 30 : MAP_HALF_H - 30,
    };
  }
  return {
    edgeX: ax < 0 ? -MAP_HALF_W + 35 : MAP_HALF_W - 35,
    edgeZ: clampVal(az, -400, 400),
  };
}

function sampleDominantBiome(
  engine: GrandStrategyEngine,
  worldPoint: Vec3,
  worldSpanX: number,
  worldSpanZ: number,
): TacticalBiomeKind {
  const isLeonida = engine.grid.mapPreset === 'leonida';
  const counts: Record<TacticalBiomeKind, number> = {
    forest: 0,
    plains: 0,
    desert: 0,
    tundra: 0,
    mountain: 0,
  };
  for (let gz = -2; gz <= 2; gz++) {
    for (let gx = -2; gx <= 2; gx++) {
      const wx = worldPoint.x + (gx / 4) * worldSpanX;
      const wz = worldPoint.z + (gz / 4) * worldSpanZ;
      const { u, v } = worldXZToUV(wx, wz);
      const lon = MAP_LON_MIN + u * MAP_LON_SPAN;
      const lat = MAP_LAT_TOP - v * MAP_LAT_SPAN;
      const raw = sampleBiomeKindAtLatLon(lat, lon, isLeonida);
      if (raw === 'forest' || raw === 'rainforest') counts.forest++;
      else if (raw === 'desert') counts.desert++;
      else if (raw === 'tundra') counts.tundra++;
      else if (raw === 'mountain') counts.mountain++;
      else counts.plains++;
    }
  }
  let best: TacticalBiomeKind = 'plains';
  let bestCount = -1;
  for (const k of ['forest', 'plains', 'desert', 'tundra', 'mountain'] as TacticalBiomeKind[]) {
    if (counts[k] > bestCount) {
      bestCount = counts[k];
      best = k;
    }
  }
  return best;
}

export const RTS_WATER_MASK_COLS = 135;
export const RTS_WATER_MASK_ROWS = 99;

export function sampleHighResWaterMask(
  isLandFn: (pt: Vec3) => boolean,
  worldPoint: Vec3,
  worldSpanX: number,
  worldSpanZ: number,
  cols = RTS_WATER_MASK_COLS,
  rows = RTS_WATER_MASK_ROWS,
): number[] {
  const fullSpanX = worldSpanX * (WORLD_HALF_W / MAP_HALF_W);
  const fullSpanZ = worldSpanZ * (WORLD_HALF_H / MAP_HALF_H);
  const mask = new Array<number>(cols * rows).fill(0);
  for (let r = 0; r < rows; r++) {
    const wz = worldPoint.z + ((r + 0.5) / rows - 0.5) * fullSpanZ;
    for (let c = 0; c < cols; c++) {
      const wx = worldPoint.x + ((c + 0.5) / cols - 0.5) * fullSpanX;
      mask[r * cols + c] = isLandFn({ x: wx, y: 0, z: wz }) ? 0 : 1;
    }
  }
  return mask;
}

export function extractLiveBorderSegments(
  getCidFn: (pt: Vec3) => number,
  areAtWarFn: (a: number, b: number) => boolean,
  playerCountryId: number,
  worldPoint: Vec3,
  worldSpanX: number,
  worldSpanZ: number,
  cols = 120,
  rows = 88,
): Array<{ x1: number; z1: number; x2: number; z2: number; isHostile: boolean }> {
  const fullSpanX = worldSpanX * (WORLD_HALF_W / MAP_HALF_W);
  const fullSpanZ = worldSpanZ * (WORLD_HALF_H / MAP_HALF_H);
  const cids = new Int32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const wz = worldPoint.z + ((r + 0.5) / rows - 0.5) * fullSpanZ;
    for (let c = 0; c < cols; c++) {
      const wx = worldPoint.x + ((c + 0.5) / cols - 0.5) * fullSpanX;
      cids[r * cols + c] = getCidFn({ x: wx, y: 0, z: wz });
    }
  }

  const cellW = (WORLD_HALF_W * 2) / cols;
  const cellH = (WORLD_HALF_H * 2) / rows;
  const toVertKey = (ix: number, iz: number) => `${ix},${iz}`;

  interface RawEdge {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    ka: string;
    kb: string;
    isHostile: boolean;
  }

  const pairBuckets = new Map<string, RawEdge[]>();
  const addEdge = (c1: number, c2: number, ix1: number, iz1: number, ix2: number, iz2: number) => {
    if (c1 < 0 || c2 < 0 || c1 === c2) return;
    const minC = c1 < c2 ? c1 : c2;
    const maxC = c1 < c2 ? c2 : c1;
    const pairKey = `${minC}:${maxC}`;
    const hostile =
      areAtWarFn(playerCountryId, c1) ||
      areAtWarFn(playerCountryId, c2) ||
      areAtWarFn(c1, c2);
    let arr = pairBuckets.get(pairKey);
    if (!arr) {
      arr = [];
      pairBuckets.set(pairKey, arr);
    }
    arr.push({
      ax: -WORLD_HALF_W + ix1 * cellW,
      az: -WORLD_HALF_H + iz1 * cellH,
      bx: -WORLD_HALF_W + ix2 * cellW,
      bz: -WORLD_HALF_H + iz2 * cellH,
      ka: toVertKey(ix1, iz1),
      kb: toVertKey(ix2, iz2),
      isHostile: hostile,
    });
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cur = cids[r * cols + c];
      if (c + 1 < cols) {
        const right = cids[r * cols + c + 1];
        if (cur !== right) addEdge(cur, right, c + 1, r, c + 1, r + 1);
      }
      if (r + 1 < rows) {
        const down = cids[(r + 1) * cols + c];
        if (cur !== down) addEdge(cur, down, c, r + 1, c + 1, r + 1);
      }
    }
  }

  const out: Array<{ x1: number; z1: number; x2: number; z2: number; isHostile: boolean }> = [];
  for (const edges of pairBuckets.values()) {
    const adj = new Map<string, number[]>();
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      let aList = adj.get(e.ka);
      if (!aList) {
        aList = [];
        adj.set(e.ka, aList);
      }
      aList.push(i);
      let bList = adj.get(e.kb);
      if (!bList) {
        bList = [];
        adj.set(e.kb, bList);
      }
      bList.push(i);
    }

    const used = new Uint8Array(edges.length);
    for (let i = 0; i < edges.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const first = edges[i];
      const poly: Array<{ x: number; z: number }> = [
        { x: first.ax, z: first.az },
        { x: first.bx, z: first.bz },
      ];
      let headKey = first.ka;
      let tailKey = first.kb;

      // Extend tail forward
      while (true) {
        const nextIdx = (adj.get(tailKey) ?? []).find((idx) => !used[idx]);
        if (nextIdx === undefined) break;
        used[nextIdx] = 1;
        const ne = edges[nextIdx];
        if (ne.ka === tailKey) {
          poly.push({ x: ne.bx, z: ne.bz });
          tailKey = ne.kb;
        } else {
          poly.push({ x: ne.ax, z: ne.az });
          tailKey = ne.ka;
        }
      }

      // Extend head backward
      while (true) {
        const prevIdx = (adj.get(headKey) ?? []).find((idx) => !used[idx]);
        if (prevIdx === undefined) break;
        used[prevIdx] = 1;
        const pe = edges[prevIdx];
        if (pe.kb === headKey) {
          poly.unshift({ x: pe.ax, z: pe.az });
          headKey = pe.ka;
        } else {
          poly.unshift({ x: pe.bx, z: pe.bz });
          headKey = pe.kb;
        }
      }

      // Smooth grid stair-steps cleanly while preserving junction endpoints
      let smoothed = poly;
      if (poly.length >= 3) {
        const pass: Array<{ x: number; z: number }> = [poly[0]];
        for (let k = 1; k < poly.length - 1; k++) {
          const prev = poly[k - 1];
          const cur = poly[k];
          const nxt = poly[k + 1];
          pass.push({
            x: prev.x * 0.25 + cur.x * 0.5 + nxt.x * 0.25,
            z: prev.z * 0.25 + cur.z * 0.5 + nxt.z * 0.25,
          });
        }
        pass.push(poly[poly.length - 1]);
        smoothed = pass;
      }

      for (let k = 0; k < smoothed.length - 1; k++) {
        out.push({
          x1: smoothed[k].x,
          z1: smoothed[k].z,
          x2: smoothed[k + 1].x,
          z2: smoothed[k + 1].z,
          isHostile: first.isHostile,
        });
        if (out.length >= 2400) return out;
      }
    }
  }
  return out;
}

export function buildStrategicBattleContext(
  engine: GrandStrategyEngine,
  worldPoint: Vec3,
  dayNightEnabled = true,
): StrategicBattleContext {
  const playerCountry = engine.getPlayerCountry();
  const playerCountryId = playerCountry?.id ?? engine.playerCountryId;
  const playerCountryName = playerCountry?.name ?? 'Player Command';
  const playerColorRgb: [number, number, number] = playerCountry?.colorRgb ?? [56, 189, 248];
  const playerFaction = resolveIdeologyToWarnoFaction(engine, playerCountryId);
  const enemyFaction: Faction = playerFaction === 'NATO' ? 'PACT' : 'NATO';
  const playerSign = playerFaction === 'NATO' ? 1 : -1;
  const enemySign = -playerSign;

  // Sampling window in Grand Strategy world units matching 1400x960 (1.4583 aspect)
  const worldSpanX = 11.2;
  const worldSpanZ = 7.68;

  const projectX = (gsX: number) =>
    clampVal(((gsX - worldPoint.x) / worldSpanX) * (MAP_HALF_W * 2), -MAP_HALF_W + 34, MAP_HALF_W - 34);
  const projectZ = (gsZ: number) =>
    clampVal(((gsZ - worldPoint.z) / worldSpanZ) * (MAP_HALF_H * 2), -MAP_HALF_H + 34, MAP_HALF_H - 34);

  // 1. Sample 42x28 territory IDs, Fog-of-War status, per-cell Biomes & Sea/Water coastline grid
  const sampledCids = new Int32Array(GRID_COLS * GRID_ROWS);
  const scoutedGrid = new Array<number>(GRID_COLS * GRID_ROWS).fill(1);
  const waterGrid = new Array<number>(GRID_COLS * GRID_ROWS).fill(0);
  const biomeGrid = new Array<TacticalBiomeKind>(GRID_COLS * GRID_ROWS).fill('plains');
  const warCountryCounts = new Map<number, number>();
  const ownerCountryCounts = new Map<number, number>();
  const ownerCentroidSum = new Map<number, { sx: number; sz: number; count: number }>();

  const cellW = (MAP_HALF_W * 2) / GRID_COLS;
  const cellH = (MAP_HALF_H * 2) / GRID_ROWS;
  const isLeonida = engine.grid.mapPreset === 'leonida';
  let waterCells = 0;
  let usaTerritoryCells = 0;

  for (let r = 0; r < GRID_ROWS; r++) {
    const wz = worldPoint.z + ((r + 0.5) / GRID_ROWS - 0.5) * worldSpanZ;
    const rtsZ = -MAP_HALF_H + (r + 0.5) * cellH;
    for (let c = 0; c < GRID_COLS; c++) {
      const wx = worldPoint.x + ((c + 0.5) / GRID_COLS - 0.5) * worldSpanX;
      const rtsX = -MAP_HALF_W + (c + 0.5) * cellW;
      const pt = { x: wx, y: 0, z: wz };
      const cid = engine.grid.getCountryIdAtWorldPoint(pt);
      const isLand = engine.grid.isLandAtWorldPoint(pt);
      const idx = r * GRID_COLS + c;
      sampledCids[idx] = cid;
      scoutedGrid[idx] = engine.isWorldPointScoutedByPlayer(pt) ? 1 : 0;

      const { u: bu, v: bv } = worldXZToUV(wx, wz);
      const bLon = MAP_LON_MIN + bu * MAP_LON_SPAN;
      const bLat = MAP_LAT_TOP - bv * MAP_LAT_SPAN;
      const rawBiome = sampleBiomeKindAtLatLon(bLat, bLon, isLeonida);
      biomeGrid[idx] =
        rawBiome === 'forest' || rawBiome === 'rainforest'
          ? 'forest'
          : rawBiome === 'desert'
            ? 'desert'
            : rawBiome === 'tundra'
              ? 'tundra'
              : rawBiome === 'mountain'
                ? 'mountain'
                : 'plains';

      if (!isLand) {
        waterGrid[idx] = 1;
        waterCells++;
      }

      if (cid >= 0) {
        if (cid === 77) usaTerritoryCells++;
        ownerCountryCounts.set(cid, (ownerCountryCounts.get(cid) ?? 0) + 1);
        const cur = ownerCentroidSum.get(cid) ?? { sx: 0, sz: 0, count: 0 };
        cur.sx += rtsX;
        cur.sz += rtsZ;
        cur.count += 1;
        ownerCentroidSum.set(cid, cur);

        if (
          cid !== playerCountryId &&
          engine.diplomacy.areEffectivelyAtWar(playerCountryId, cid, engine.alliances)
        ) {
          warCountryCounts.set(cid, (warCountryCounts.get(cid) ?? 0) + 1);
        }
      }
    }
  }

  const landCells = GRID_COLS * GRID_ROWS - waterCells;
  const hasCoastline = waterCells > 0 && landCells > 0;
  const isFullyUnscouted = !scoutedGrid.some((v) => v === 1);

  // Detect border crossing inside window (2+ distinct countries meeting)
  const hasBorderLine = ownerCountryCounts.size >= 2;

  // Primary location owner under crosshair
  let locationOwnerId = engine.grid.getCountryIdAtWorldPoint(worldPoint);
  if (locationOwnerId < 0 && ownerCountryCounts.size > 0) {
    let bestC = -1;
    let bestN = 0;
    for (const [cid, cnt] of ownerCountryCounts) {
      if (cnt > bestN) {
        bestN = cnt;
        bestC = cid;
      }
    }
    locationOwnerId = bestC;
  }
  const locationOwner = locationOwnerId >= 0 ? engine.grid.getCountry(locationOwnerId) : undefined;

  // 2. Project exact nearby GS troops 1:1 into RTS theater coordinates
  const halfDiagWorldX = worldSpanX * 0.65;
  const halfDiagWorldZ = worldSpanZ * 0.65;
  let playerDivs = 0;
  let enemyDivs = 0;
  let usaDivsInTheater = 0;
  let nearestWarEnemyId: number | null = null;
  let nearestWarEnemyDist = Infinity;
  let nearestEnemyTroopWorld: Vec3 | null = null;
  let hasTanks = false;
  let hasHeli = false;

  const linkedTroops: LinkedTroopSpawn[] = [];
  const usedOccupiedSpots: Array<{ x: number; z: number }> = [];

  for (const t of engine.troops) {
    if (t.health <= 0) continue;
    const dx = t.position.x - worldPoint.x;
    const dz = t.position.z - worldPoint.z;
    if (Math.abs(dx) > halfDiagWorldX || Math.abs(dz) > halfDiagWorldZ) continue;

    const isPlayerOrAlly =
      t.ownerCountryId === playerCountryId ||
      engine.alliances.areAllied(playerCountryId, t.ownerCountryId);
    const isWarEnemy =
      !isPlayerOrAlly &&
      engine.diplomacy.areEffectivelyAtWar(playerCountryId, t.ownerCountryId, engine.alliances);

    if (t.ownerCountryId === 77) usaDivsInTheater++;

    const side: LinkedTroopSpawn['side'] = isPlayerOrAlly
      ? 'PLAYER'
      : isWarEnemy
        ? 'ENEMY'
        : 'NEUTRAL';

    if (side === 'PLAYER') {
      playerDivs++;
      if (t.divisionType === DivisionType.Tank || t.divisionType === DivisionType.HeavyTank) hasTanks = true;
      if (t.divisionType === DivisionType.Heli) hasHeli = true;
    } else if (side === 'ENEMY') {
      enemyDivs++;
      const d = Math.hypot(dx, dz);
      if (d < nearestWarEnemyDist) {
        nearestWarEnemyDist = d;
        nearestWarEnemyId = t.ownerCountryId;
        nearestEnemyTroopWorld = t.position;
      }
    }

    let rtsX = projectX(t.position.x);
    let rtsZ = projectZ(t.position.z);

    // Nudge stacked GS divisions slightly so RTS formations don't overlap on the exact pixel
    for (let attempt = 0; attempt < 6; attempt++) {
      const collides = usedOccupiedSpots.some((s) => Math.hypot(s.x - rtsX, s.z - rtsZ) < 16);
      if (!collides) break;
      const ang = (attempt * 1.15) + usedOccupiedSpots.length * 0.7;
      rtsX = clampVal(rtsX + Math.cos(ang) * 18, -MAP_HALF_W + 34, MAP_HALF_W - 34);
      rtsZ = clampVal(rtsZ + Math.sin(ang) * 18, -MAP_HALF_H + 34, MAP_HALF_H - 34);
    }
    usedOccupiedSpots.push({ x: rtsX, z: rtsZ });

    const ownerRec = engine.grid.getCountry(t.ownerCountryId);
    const unitFaction: Faction =
      side === 'PLAYER'
        ? playerFaction
        : side === 'ENEMY'
          ? enemyFaction
          : resolveIdeologyToWarnoFaction(engine, t.ownerCountryId);

    linkedTroops.push({
      gsTroopId: t.id,
      specId: resolveSpecIdForGsDivision(t.divisionType, unitFaction),
      side,
      countryId: t.ownerCountryId,
      countryName: ownerRec?.name ?? 'Allied Force',
      countryShortCode: getCountryShortCode(ownerRec?.name ?? 'DIV'),
      colorRgb: ownerRec?.colorRgb ?? [148, 163, 184],
      gsDivisionLabel: getGsDivisionLabel(t.divisionType),
      rtsX,
      rtsZ,
      yaw: t.rotationY,
      hpRatio: clampVal(t.health / Math.max(1, t.maxHealth || 100), 0.15, 1),
      orgRatio: clampVal((t.organization ?? 60) / 100, 0.15, 1),
    });
  }

  // Pick enemy from sampled war border pixels if no war troop was closer
  if (warCountryCounts.size > 0 && nearestWarEnemyId === null) {
    let bestCnt = 0;
    for (const [cid, cnt] of warCountryCounts) {
      if (cnt > bestCnt) {
        bestCnt = cnt;
        nearestWarEnemyId = cid;
      }
    }
  }

  const isAtWar = nearestWarEnemyId !== null;
  const enemyCountry =
    isAtWar && nearestWarEnemyId !== null
      ? engine.grid.getCountry(nearestWarEnemyId)
      : undefined;
  const enemyCountryName = enemyCountry?.name ?? '';
  const enemyColorRgb: [number, number, number] = enemyCountry?.colorRgb ?? [239, 68, 68];

  // 3. Project nearby GS Cities, Airbases, Nuclear Silos, Dockyards & Forts 1:1 into RTS coordinates
  const linkedLandmarks: LinkedLandmarkSite[] = [];
  let hasAirportBuilding = false;
  let hasNuclearBuilding = false;
  let hasDockyardBuilding = false;
  let hasCityLandmark = false;
  let hasVillageLandmark = false;
  let playerBuildingsInTheater = 0;
  let usaBuildingsInTheater = 0;

  const isInsideTheater = (pos: Vec3, pad = 1.08) =>
    Math.abs(pos.x - worldPoint.x) <= worldSpanX * 0.5 * pad &&
    Math.abs(pos.z - worldPoint.z) <= worldSpanZ * 0.5 * pad;

  const resolveLandmarkFaction = (ownerId: number): Faction | 'NEUTRAL' => {
    if (ownerId === playerCountryId || engine.alliances.areAllied(playerCountryId, ownerId)) {
      return playerFaction;
    }
    if (isAtWar && engine.diplomacy.areEffectivelyAtWar(playerCountryId, ownerId, engine.alliances)) {
      return enemyFaction;
    }
    return 'NEUTRAL';
  };

  for (const city of engine.cities) {
    if (!isInsideTheater(city.position, 1.15)) continue;
    const isMajor = city.isCapital || city.populationM >= 1.1;
    const kind: LinkedLandmarkSite['kind'] = isMajor ? 'CITY' : 'VILLAGE';
    if (kind === 'CITY') hasCityLandmark = true;
    else hasVillageLandmark = true;

    const ownerRec = engine.grid.getCountry(city.countryId);
    linkedLandmarks.push({
      id: `city_${city.id}`,
      kind,
      name: city.name,
      rtsX: projectX(city.position.x),
      rtsZ: projectZ(city.position.z),
      radius: isMajor ? (city.isCapital ? 48 : 40) : 30,
      ownerCountryId: city.countryId,
      ownerShortCode: getCountryShortCode(ownerRec?.name ?? 'CITY'),
      faction: resolveLandmarkFaction(city.countryId),
      colorRgb: ownerRec?.colorRgb ?? [148, 163, 184],
      isCapital: city.isCapital,
      cityId: city.id,
    });
  }

  for (const b of engine.buildings) {
    if (!isInsideTheater(b.position, 1.18)) continue;
    const ownerRec = engine.grid.getCountry(b.ownerCountryId);
    const ownerShort = getCountryShortCode(ownerRec?.name ?? 'BASE');
    if (b.ownerCountryId === playerCountryId || engine.alliances.areAllied(playerCountryId, b.ownerCountryId)) {
      playerBuildingsInTheater++;
    }
    if (b.ownerCountryId === 77) usaBuildingsInTheater++;

    if (b.kind === BuildKind.Airbase) {
      hasAirportBuilding = true;
      linkedLandmarks.push({
        id: `b_${b.id}`,
        kind: 'AIRPORT',
        name: `${ownerShort} Airbase`,
        rtsX: projectX(b.position.x),
        rtsZ: projectZ(b.position.z),
        radius: 76,
        ownerCountryId: b.ownerCountryId,
        ownerShortCode: ownerShort,
        faction: resolveLandmarkFaction(b.ownerCountryId),
        colorRgb: ownerRec?.colorRgb ?? [148, 163, 184],
        buildingLevel: b.level,
      });
    } else if (b.kind === BuildKind.Silo || b.kind === BuildKind.Spaceport) {
      hasNuclearBuilding = true;
      linkedLandmarks.push({
        id: `b_${b.id}`,
        kind: 'NUCLEAR',
        name: b.kind === BuildKind.Spaceport ? `${ownerShort} Spaceport` : `${ownerShort} Missile Silo`,
        rtsX: projectX(b.position.x),
        rtsZ: projectZ(b.position.z),
        radius: 64,
        ownerCountryId: b.ownerCountryId,
        ownerShortCode: ownerShort,
        faction: resolveLandmarkFaction(b.ownerCountryId),
        colorRgb: ownerRec?.colorRgb ?? [148, 163, 184],
        buildingLevel: b.level,
      });
    } else if (b.kind === BuildKind.Dockyard) {
      hasDockyardBuilding = true;
      linkedLandmarks.push({
        id: `b_${b.id}`,
        kind: 'DOCKYARD',
        name: `${ownerShort} Naval Base`,
        rtsX: projectX(b.position.x),
        rtsZ: projectZ(b.position.z),
        radius: 64,
        ownerCountryId: b.ownerCountryId,
        ownerShortCode: ownerShort,
        faction: resolveLandmarkFaction(b.ownerCountryId),
        colorRgb: ownerRec?.colorRgb ?? [148, 163, 184],
        buildingLevel: b.level,
      });
    } else if (b.kind === BuildKind.Bunker || b.kind === BuildKind.Radar || b.kind === BuildKind.ADF) {
      linkedLandmarks.push({
        id: `b_${b.id}`,
        kind: 'BASE',
        name: `${ownerShort} ${b.kind}`,
        rtsX: projectX(b.position.x),
        rtsZ: projectZ(b.position.z),
        radius: 48,
        ownerCountryId: b.ownerCountryId,
        ownerShortCode: ownerShort,
        faction: resolveLandmarkFaction(b.ownerCountryId),
        colorRgb: ownerRec?.colorRgb ?? [148, 163, 184],
        buildingLevel: b.level,
        isUsaInstallation: b.ownerCountryId === 77,
      });
    }
  }

  // 4. Project GS Naval Fleets & Submarines 1:1 into RTS sea lanes
  const linkedNavies: LinkedNavyUnit[] = [];
  for (const fl of engine.fleets) {
    if (fl.hp <= 0 || fl.ships <= 0) continue;
    if (!isInsideTheater(fl.position, 1.25)) continue;
    const isPlayerOrAlly =
      fl.ownerCountryId === playerCountryId ||
      engine.alliances.areAllied(playerCountryId, fl.ownerCountryId);
    const isWarEnemy =
      !isPlayerOrAlly &&
      engine.diplomacy.areEffectivelyAtWar(playerCountryId, fl.ownerCountryId, engine.alliances);
    const yaw = fl.target
      ? Math.atan2(fl.target.x - fl.position.x, fl.target.z - fl.position.z)
      : 0.3;
    linkedNavies.push({
      id: fl.id,
      name: fl.name,
      flagshipClass: fl.flagshipClass,
      shipCount: fl.ships,
      side: isPlayerOrAlly ? 'PLAYER' : isWarEnemy ? 'ENEMY' : 'NEUTRAL',
      countryId: fl.ownerCountryId,
      rtsX: projectX(fl.position.x),
      rtsZ: projectZ(fl.position.z),
      yaw,
      hpRatio: clampVal(fl.hp / Math.max(1, fl.maxHp), 0.1, 1),
      isSubmarine: fl.flagshipClass === 'AttackSub',
    });
  }
  for (const sub of engine.nuclearSubs) {
    if (!isInsideTheater(sub.position, 1.25)) continue;
    const isPlayerOrAlly =
      sub.ownerCountryId === playerCountryId ||
      engine.alliances.areAllied(playerCountryId, sub.ownerCountryId);
    const isWarEnemy =
      !isPlayerOrAlly &&
      engine.diplomacy.areEffectivelyAtWar(playerCountryId, sub.ownerCountryId, engine.alliances);
    // Un-detected foreign submerged SSBN stays invisible unless scouted or allied
    if (!isPlayerOrAlly && sub.detectedDays <= 0 && sub.stealthSubmerged) continue;
    const yaw = sub.target
      ? Math.atan2(sub.target.x - sub.position.x, sub.target.z - sub.position.z)
      : sub.patrolPhase;
    linkedNavies.push({
      id: sub.id,
      name: sub.name,
      flagshipClass: 'SSBN',
      shipCount: 1,
      side: isPlayerOrAlly ? 'PLAYER' : isWarEnemy ? 'ENEMY' : 'NEUTRAL',
      countryId: sub.ownerCountryId,
      rtsX: projectX(sub.position.x),
      rtsZ: projectZ(sub.position.z),
      yaw,
      hpRatio: 1,
      isSubmarine: true,
    });
  }

  const dominantBiome = sampleDominantBiome(engine, worldPoint, worldSpanX, worldSpanZ);

  // Strict presence checks: USA & Player bases ONLY appear where they actually own land, fight, or hold forces!
  const pCountInitial =
    ownerCentroidSum.get(playerCountryId)?.count ?? 0;
  const playerHasPresence =
    pCountInitial > 0 || playerDivs > 0 || playerBuildingsInTheater > 0 || isAtWar;

  const permanentUsaPos = engine.getPermanentUsaBasePosition();
  const permanentUsaInTheater =
    engine.grid.mapPreset === 'leonida'
      ? Math.abs(permanentUsaPos.x - worldPoint.x) <= worldSpanX * 0.55 &&
        Math.abs(permanentUsaPos.z - worldPoint.z) <= worldSpanZ * 0.55
      : usaTerritoryCells > 0;
  const usaHasPresence =
    permanentUsaInTheater || usaDivsInTheater > 0 || usaBuildingsInTheater > 0;

  if (usaHasPresence && !linkedLandmarks.some((l) => l.id === 'USA_BASE')) {
    const usaInside =
      Math.abs(permanentUsaPos.x - worldPoint.x) <= worldSpanX * 0.52 &&
      Math.abs(permanentUsaPos.z - worldPoint.z) <= worldSpanZ * 0.52;
    const usaCentroid = ownerCentroidSum.get(77);
    const ux = usaInside
      ? projectX(permanentUsaPos.x)
      : usaCentroid && usaCentroid.count > 0
        ? clampVal(usaCentroid.sx / usaCentroid.count, -MAP_HALF_W + 75, MAP_HALF_W - 75)
        : -380;
    const uz = usaInside
      ? projectZ(permanentUsaPos.z)
      : usaCentroid && usaCentroid.count > 0
        ? clampVal(usaCentroid.sz / usaCentroid.count, -MAP_HALF_H + 75, MAP_HALF_H - 75)
        : 220;

    linkedLandmarks.push({
      id: 'USA_BASE',
      kind: 'BASE',
      name: engine.grid.mapPreset === 'leonida' ? 'Joint US Task Base' : 'US Garrison HQ',
      rtsX: ux,
      rtsZ: uz,
      radius: 52,
      ownerCountryId: 77,
      ownerShortCode: 'USA',
      faction: playerCountryId === 77 ? playerFaction : resolveIdeologyToWarnoFaction(engine, 77),
      colorRgb: engine.grid.getCountry(77)?.colorRgb ?? [37, 99, 235],
      isUsaInstallation: true,
    });
  }

  const landmarks: TacticalLandmarkFlags = {
    hasAirport: hasAirportBuilding,
    hasNuclearSite: hasNuclearBuilding,
    hasCity: hasCityLandmark,
    hasVillage: hasVillageLandmark,
    hasDockyard: hasDockyardBuilding,
    hasCoastline: hasCoastline || linkedNavies.length > 0,
    hasBorderLine,
    hasTroops: linkedTroops.length > 0 || isAtWar,
    hasRepairCrew: hasBorderLine && (playerHasPresence || isAtWar || !isFullyUnscouted),
    hasPatrolPlanes: hasAirportBuilding || (isAtWar && !isFullyUnscouted),
    hasUsaBase: usaHasPresence,
  };

  // 5. Convert sampled territory IDs into RTS territory grid (+1 NATO-slot, -1 PACT-slot, 0 NEUTRAL)
  const sampledTerritoryGrid = new Array<number>(GRID_COLS * GRID_ROWS).fill(0);
  let pSumX = 0;
  let pSumZ = 0;
  let pCount = 0;
  let eSumX = 0;
  let eSumZ = 0;
  let eCount = 0;

  for (let r = 0; r < GRID_ROWS; r++) {
    const rtsZ = -MAP_HALF_H + (r + 0.5) * cellH;
    for (let c = 0; c < GRID_COLS; c++) {
      const rtsX = -MAP_HALF_W + (c + 0.5) * cellW;
      const idx = r * GRID_COLS + c;
      const cid = sampledCids[idx];
      if (cid < 0) continue;
      if (cid === playerCountryId || engine.alliances.areAllied(playerCountryId, cid)) {
        sampledTerritoryGrid[idx] = playerSign;
        pSumX += rtsX;
        pSumZ += rtsZ;
        pCount++;
      } else if (
        isAtWar &&
        (cid === nearestWarEnemyId ||
          engine.diplomacy.areEffectivelyAtWar(playerCountryId, cid, engine.alliances))
      ) {
        sampledTerritoryGrid[idx] = enemySign;
        eSumX += rtsX;
        eSumZ += rtsZ;
        eCount++;
      }
    }
  }

  // Foreign non-hostile local owner (e.g., Ukraine when USA inspects Ukraine)
  let localOwnerPresence: StrategicBattleContext['localOwnerPresence'] = null;
  if (
    locationOwner &&
    locationOwner.id !== playerCountryId &&
    !engine.alliances.areAllied(playerCountryId, locationOwner.id) &&
    !isAtWar
  ) {
    const lc = ownerCentroidSum.get(locationOwner.id);
    const lx = lc && lc.count > 0 ? clampVal(lc.sx / lc.count, -420, 420) : 0;
    const lz = lc && lc.count > 0 ? clampVal(lc.sz / lc.count, -280, 280) : 0;
    localOwnerPresence = {
      countryId: locationOwner.id,
      shortCode: getCountryShortCode(locationOwner.name),
      colorRgb: locationOwner.colorRgb,
      faction: resolveIdeologyToWarnoFaction(engine, locationOwner.id),
      anchorX: lx,
      anchorZ: lz,
      yaw: 0.4,
    };
  }

  // 6. Determine true geographical spawn anchors & facings
  let px = pCount > 0 ? pSumX / pCount : 0;
  let pz = pCount > 0 ? pSumZ / pCount : 0;
  let ex = eCount > 0 ? eSumX / eCount : 0;
  let ez = eCount > 0 ? eSumZ / eCount : 0;

  if (isAtWar) {
    if (eCount === 0 && nearestEnemyTroopWorld) {
      ex = projectX(nearestEnemyTroopWorld.x);
      ez = projectZ(nearestEnemyTroopWorld.z);
    } else if (eCount === 0 && enemyCountry) {
      ex = projectX(enemyCountry.capitalWorld.x);
      ez = projectZ(enemyCountry.capitalWorld.z);
    }
    if (pCount === 0 && playerCountry) {
      px = projectX(playerCountry.capitalWorld.x);
      pz = projectZ(playerCountry.capitalWorld.z);
    }

    const dx = ex - px;
    const dz = ez - pz;
    const dist = Math.hypot(dx, dz);
    if (dist < 40) {
      px = -320;
      pz = 0;
      ex = 320;
      ez = 0;
    } else if (dist < 420) {
      const ux = dx / dist;
      const uz = dz / dist;
      const midX = (px + ex) * 0.5;
      const midZ = (pz + ez) * 0.5;
      px = midX - ux * 240;
      pz = midZ - uz * 240;
      ex = midX + ux * 240;
      ez = midZ + uz * 240;
    }
  } else {
    if (pCount === 0 && linkedTroops.length > 0) {
      const firstFriendly = linkedTroops.find((lt) => lt.side === 'PLAYER');
      if (firstFriendly) {
        px = firstFriendly.rtsX;
        pz = firstFriendly.rtsZ;
      }
    }
    ex = -px;
    ez = -pz;
    if (Math.hypot(ex - px, ez - pz) < 120) {
      ex = 280;
      ez = -40;
    }
  }

  px = clampVal(px, -460, 460);
  pz = clampVal(pz, -310, 310);
  ex = clampVal(ex, -460, 460);
  ez = clampVal(ez, -310, 310);

  const playerYaw = Math.atan2(ex - px, ez - pz);
  const enemyYaw = Math.atan2(px - ex, pz - ez);
  const pEdge = computePerimeterEdge(px, pz);
  const eEdge = computePerimeterEdge(ex, ez);

  // 7. Build tactical Sectors strictly from real projected GS landmarks (no phantom sectors!)
  const localSectors: Omit<SectorState, 'contesting'>[] = linkedLandmarks.map((lm) => {
    const c = clampVal(Math.floor((lm.rtsX + MAP_HALF_W) / cellW), 0, GRID_COLS - 1);
    const r = clampVal(Math.floor((lm.rtsZ + MAP_HALF_H) / cellH), 0, GRID_ROWS - 1);
    const cellVal = sampledTerritoryGrid[r * GRID_COLS + c];

    let owner: SectorState['owner'] = 'NEUTRAL';
    let captureProgress = 0;
    if (cellVal === playerSign || lm.faction === playerFaction) {
      owner = playerFaction;
      captureProgress = playerFaction === 'NATO' ? 100 : -100;
    } else if (isAtWar && (cellVal === enemySign || lm.faction === enemyFaction)) {
      owner = enemyFaction;
      captureProgress = enemyFaction === 'NATO' ? 100 : -100;
    }

    const incomeRate =
      lm.kind === 'CITY'
        ? 1.5
        : lm.kind === 'AIRPORT'
          ? 1.35
          : lm.kind === 'NUCLEAR'
            ? 1.3
            : lm.kind === 'DOCKYARD'
              ? 1.25
              : 1.0;

    const ownerRec = engine.grid.getCountry(lm.ownerCountryId);
    return {
      id: lm.id,
      name: lm.name,
      subtitle: lm.ownerShortCode,
      kind: lm.kind,
      x: lm.rtsX,
      z: lm.rtsZ,
      radius: lm.radius,
      owner,
      captureProgress,
      incomeRate,
      vpValue: incomeRate,
      ownerCountryId: lm.ownerCountryId,
      ownerCountryName: ownerRec?.name ?? lm.ownerShortCode,
      ownerShortCode: lm.ownerShortCode,
      colorRgb: lm.colorRgb,
      cityId: lm.cityId,
    };
  });

  // Nearest city for overall header title
  let nearestCityName: string | null = null;
  let bestOverallCityDist = 15;
  for (const city of engine.cities) {
    const d = Math.hypot(city.position.x - worldPoint.x, city.position.z - worldPoint.z);
    if (d < bestOverallCityDist) {
      bestOverallCityDist = d;
      nearestCityName = city.name;
    }
  }

  const regionOwnerLabel = (locationOwner?.name ?? (isAtWar ? enemyCountryName : waterCells >= GRID_COLS * GRID_ROWS * 0.7 ? 'International Waters' : playerCountryName)).toUpperCase();
  const sectorTitle = isFullyUnscouted
    ? `UNSCOUTED SECTOR — ${regionOwnerLabel}`
    : nearestCityName
      ? `${nearestCityName.toUpperCase()} — ${regionOwnerLabel}`
      : `${regionOwnerLabel} (${hasCoastline ? 'COASTAL ' : ''}${dominantBiome.toUpperCase()})`;

  const subtitle = isFullyUnscouted
    ? `Full Fog of War • Deploy Recon or Satellite Intel in GS Mode`
    : isAtWar
      ? `${playerCountryName} (${playerDivs} Divs${hasTanks ? ' • Armor' : ''}${hasHeli ? ' • Air' : ''}) vs ${enemyCountryName} (${enemyDivs} Divs)`
      : `${regionOwnerLabel} Sector (${linkedTroops.length} GS Divs${linkedNavies.length > 0 ? ` • ${linkedNavies.length} Naval` : ''} • Add troops in GS Mode)`;

  const playerCpBonus = Math.min(450, playerDivs * 75);
  const enemyCpBonus = isAtWar ? Math.min(450, enemyDivs * 75) : 0;

  // Sample high-resolution sea/coast mask covering full WORLD_HALF_W/H extent
  const waterMask = sampleHighResWaterMask(
    (pt) => engine.grid.isLandAtWorldPoint(pt),
    worldPoint,
    worldSpanX,
    worldSpanZ,
  );

  // Extract live smoothed international frontiers directly from GS grid ownership (works in every scenario & war)
  const linkedBorders = extractLiveBorderSegments(
    (pt) => engine.grid.getCountryIdAtWorldPoint(pt),
    (a, b) => a >= 0 && b >= 0 && engine.diplomacy.areEffectivelyAtWar(a, b, engine.alliances),
    playerCountryId,
    worldPoint,
    worldSpanX,
    worldSpanZ,
  );

  // Compute local solar phase from GS totalDays & worldPoint longitude
  const { u } = worldXZToUV(worldPoint.x, worldPoint.z);
  const lon = MAP_LON_MIN + u * MAP_LON_SPAN;
  const rawPhase = ((engine.totalDays * 0.25) + lon / 360 + 10) % 1;
  const sunPhase = dayNightEnabled ? rawPhase : 0.36;

  return {
    sectorTitle,
    sectorSubtitle: subtitle,
    worldPoint: { x: worldPoint.x, y: 0, z: worldPoint.z },
    isAtWar,
    playerCountryId,
    playerCountryName,
    playerShortCode: getCountryShortCode(playerCountryName),
    playerColorRgb,
    playerFlagUrl: getRealFlagUrl(playerCountryName),
    enemyCountryId: isAtWar ? nearestWarEnemyId : null,
    enemyCountryName,
    enemyShortCode: isAtWar ? getCountryShortCode(enemyCountryName) : '',
    enemyColorRgb,
    enemyFlagUrl: enemyCountry ? getRealFlagUrl(enemyCountry.name) : null,
    playerFaction,
    playerCpBonus,
    enemyCpBonus,
    playerDivisionCount: playerDivs,
    enemyDivisionCount: isAtWar ? enemyDivs : 0,
    playerHasPresence,
    usaHasPresence,
    localOwnerPresence,
    isFullyUnscouted,
    sampledTerritoryGrid,
    sampledCountryIdGrid: Array.from(sampledCids),
    scoutedGrid,
    waterGrid,
    waterMaskCols: RTS_WATER_MASK_COLS,
    waterMaskRows: RTS_WATER_MASK_ROWS,
    waterMask,
    biomeGrid,
    linkedBorders,
    dominantBiome,
    landmarks,
    linkedTroops,
    linkedLandmarks,
    linkedNavies,
    sunPhase,
    dayNightEnabled,
    gsDateLabel: engine.getFormattedDate(),
    gsTotalDays: engine.totalDays,
    allowTacticalReinforce: isAtWar,
    playerSpawnAnchor: { x: px, z: pz, yaw: playerYaw, edgeX: pEdge.edgeX, edgeZ: pEdge.edgeZ },
    enemySpawnAnchor: { x: ex, z: ez, yaw: enemyYaw, edgeX: eEdge.edgeX, edgeZ: eEdge.edgeZ },
    localSectors,
    worldSpanX,
    worldSpanZ,
  };
}

export function applyTacticalOutcomeToGrandStrategy(
  engine: GrandStrategyEngine,
  outcome: TacticalBattleOutcome,
): string | null {
  const { ctx } = outcome;
  const landDelta = outcome.playerLandPct - outcome.enemyLandPct;
  const playerWon =
    outcome.phase === 'VICTORY' ||
    (outcome.phase !== 'DEFEAT' &&
      (landDelta >= 6 ||
        outcome.sectorsOwnedByPlayer > outcome.sectorsOwnedByEnemy ||
        outcome.enemyDestroyed > outcome.unitsLost + 2));

  // Sync exact 1:1 casualties & surviving positions back to linked GS divisions (both peacetime & war)
  const syncedTroopIds = new Set<string>();
  if (outcome.linkedUnitOutcomes && outcome.linkedUnitOutcomes.length > 0) {
    for (const luo of outcome.linkedUnitOutcomes) {
      const troop = engine.troops.find((t) => t.id === luo.gsTroopId);
      if (!troop) continue;
      syncedTroopIds.add(troop.id);
      if (!luo.surviving) {
        troop.health = Math.max(8, troop.health * 0.42);
        troop.organization = Math.max(6, troop.organization - 24);
      } else {
        const targetHp = Math.max(15, (troop.maxHealth || 100) * luo.hpRatio);
        troop.health = Math.min(troop.health, targetHp);
        if (ctx.isAtWar && playerWon && troop.ownerCountryId === ctx.playerCountryId) {
          troop.organization = Math.min(100, troop.organization + 12);
          troop.experience = Math.min(100, (troop.experience ?? 0) + 12);
        }
        // Shift GS position subtly to match tactical displacement if valid land
        const newGsX = ctx.worldPoint.x + (luo.finalRtsX / (MAP_HALF_W * 2)) * ctx.worldSpanX;
        const newGsZ = ctx.worldPoint.z + (luo.finalRtsZ / (MAP_HALF_H * 2)) * ctx.worldSpanZ;
        const candidatePos = { x: newGsX, y: troop.position.y, z: newGsZ };
        if (engine.grid.isLandAtWorldPoint(candidatePos)) {
          const cid = engine.grid.getCountryIdAtWorldPoint(candidatePos);
          if (
            cid === troop.ownerCountryId ||
            engine.alliances.areAllied(troop.ownerCountryId, cid) ||
            (ctx.isAtWar && playerWon && engine.diplomacy.areEffectivelyAtWar(troop.ownerCountryId, cid, engine.alliances))
          ) {
            troop.position.x = candidatePos.x;
            troop.position.z = candidatePos.z;
          }
        }
      }
    }
  }

  if (!ctx.isAtWar || ctx.enemyCountryId === null) {
    return null;
  }

  const THEATER_RADIUS = 16;
  let touchedFriendly = 0;
  let touchedEnemy = 0;

  for (const t of engine.troops) {
    if (syncedTroopIds.has(t.id)) {
      if (t.ownerCountryId === ctx.playerCountryId || engine.alliances.areAllied(ctx.playerCountryId, t.ownerCountryId)) {
        touchedFriendly++;
      } else {
        touchedEnemy++;
      }
      continue;
    }
    const d = Math.hypot(t.position.x - ctx.worldPoint.x, t.position.z - ctx.worldPoint.z);
    if (d > THEATER_RADIUS) continue;

    if (
      t.ownerCountryId === ctx.playerCountryId ||
      engine.alliances.areAllied(ctx.playerCountryId, t.ownerCountryId)
    ) {
      touchedFriendly++;
      const lossPenalty = Math.min(28, outcome.unitsLost * 2.2);
      if (playerWon) {
        t.organization = Math.min(100, t.organization + 14);
        t.health = Math.max(18, t.health - lossPenalty * 0.45);
        t.experience = Math.min(100, (t.experience ?? 0) + 12);
      } else {
        t.health = Math.max(12, t.health - lossPenalty);
        t.organization = Math.max(8, t.organization - 15);
      }
    } else if (
      t.ownerCountryId === ctx.enemyCountryId ||
      engine.diplomacy.areEffectivelyAtWar(ctx.playerCountryId, t.ownerCountryId, engine.alliances)
    ) {
      touchedEnemy++;
      const dmg = Math.min(48, outcome.enemyDestroyed * 4.2 + (playerWon ? 18 : 4));
      t.health = Math.max(8, t.health - dmg);
      t.organization = Math.max(5, t.organization - (playerWon ? 24 : 8));
    }
  }

  let painted = false;
  if (
    playerWon &&
    engine.diplomacy.areEffectivelyAtWar(ctx.playerCountryId, ctx.enemyCountryId, engine.alliances)
  ) {
    const brushPx = outcome.phase === 'VICTORY' ? 6 : 4;
    painted = engine.grid.paintInvasionTerritory(
      ctx.worldPoint,
      ctx.playerCountryId,
      brushPx,
      (victimId) =>
        victimId === ctx.enemyCountryId ||
        engine.diplomacy.areEffectivelyAtWar(ctx.playerCountryId, victimId, engine.alliances),
    );
  }

  const ppReward = playerWon ? 16 : 5;
  const prevPp = engine.focus.politicalPower.get(ctx.playerCountryId) ?? 0;
  engine.focus.politicalPower.set(ctx.playerCountryId, prevPp + ppReward);

  const summary = playerWon
    ? `Tactical Victory at ${ctx.sectorTitle}: ${outcome.enemyDestroyed} enemy destroyed${painted ? ' • Frontline advanced' : ''} (+${ppReward} PP)`
    : `Tactical Engagement at ${ctx.sectorTitle}: ${outcome.enemyDestroyed} enemy / ${outcome.unitsLost} friendly casualties (${touchedFriendly}/${touchedEnemy} divs)`;

  engine.showToast(summary);
  return summary;
}
