import * as THREE from 'three';
import type { ResolvedRenderBudgets } from '../perf/hardwareProfile';
import {
  Faction,
  LinkedLandmarkSite,
  LinkedNavyUnit,
  StrategicBattleContext,
  TacticalBiomeKind,
  TacticalLandmarkFlags,
  TerrainSurface,
} from './types';

export const MAP_HALF_W = 700;
export const MAP_HALF_H = 480;
export const WORLD_HALF_W = 900;
export const WORLD_HALF_H = 660;
export const GRID_COLS = 42;
export const GRID_ROWS = 28;

export interface ForestZone {
  x: number;
  z: number;
  radius: number;
  density: number;
}

export interface BuildingFootprint {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
  kind: 'APARTMENT' | 'COTTAGE' | 'HANGAR' | 'TOWER' | 'CHURCH' | 'WAREHOUSE' | 'SILO' | 'BARN';
}

export interface RectZone {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  halfW: number;
}

export interface TacticalEnvironmentProfile {
  biome: TacticalBiomeKind;
  landmarks: TacticalLandmarkFlags;
  playerFaction: Faction;
  playerColorRgb: [number, number, number];
  enemyColorRgb: [number, number, number];
  isAtWar: boolean;
  playerAnchor: { x: number; z: number; yaw: number };
  enemyAnchor: { x: number; z: number; yaw: number };
  sunPhase: number;
  dayNightEnabled: boolean;
  playerHasPresence?: boolean;
  usaHasPresence?: boolean;
  localOwnerPresence?: StrategicBattleContext['localOwnerPresence'];
  linkedLandmarks?: LinkedLandmarkSite[];
  linkedNavies?: LinkedNavyUnit[];
  waterGrid?: number[];
  waterMaskCols?: number;
  waterMaskRows?: number;
  waterMask?: number[];
  biomeGrid?: TacticalBiomeKind[];
  sampledCountryIdGrid?: number[];
  linkedBorders?: StrategicBattleContext['linkedBorders'];
  manageNaviesExternally?: boolean;
}

export interface BattlefieldEnvironmentHandle {
  disposeTerrain: () => void;
  updateEnvironment: (
    dt: number,
    animTime: number,
    sunDir: THREE.Vector3,
    nightFactor: number,
    isPointScoutedFn?: (x: number, z: number) => boolean,
  ) => void;
}

const BASE_FOREST_ZONES: ForestZone[] = [
  { x: -575, z: -335, radius: 58, density: 62 },
  { x: -585, z: -20, radius: 52, density: 56 },
  { x: -565, z: 335, radius: 56, density: 60 },
  { x: -335, z: -95, radius: 44, density: 48 },
  { x: -325, z: 105, radius: 46, density: 50 },
  { x: -245, z: 345, radius: 48, density: 52 },
  { x: -165, z: -285, radius: 40, density: 44 },
  { x: -45, z: -320, radius: 48, density: 50 },
  { x: 18, z: -190, radius: 38, density: 42 },
  { x: 24, z: 185, radius: 42, density: 44 },
  { x: 175, z: -135, radius: 46, density: 48 },
  { x: 185, z: 135, radius: 44, density: 46 },
  { x: 180, z: -365, radius: 44, density: 46 },
  { x: 185, z: 355, radius: 48, density: 50 },
  { x: 315, z: -105, radius: 46, density: 50 },
  { x: 310, z: 75, radius: 44, density: 46 },
  { x: 365, z: -395, radius: 48, density: 50 },
  { x: 475, z: 55, radius: 50, density: 52 },
  { x: 565, z: -335, radius: 60, density: 64 },
  { x: 585, z: -55, radius: 52, density: 54 },
  { x: 560, z: 335, radius: 58, density: 62 },
];

const DENSE_FOREST_EXTRA_ZONES: ForestZone[] = [
  { x: -260, z: 10, radius: 56, density: 72 },
  { x: -115, z: -215, radius: 52, density: 68 },
  { x: -95, z: 215, radius: 54, density: 70 },
  { x: 235, z: -25, radius: 58, density: 76 },
  { x: 390, z: -12, radius: 54, density: 68 },
  { x: 505, z: 195, radius: 56, density: 70 },
  { x: -475, z: -110, radius: 54, density: 68 },
  { x: 45, z: 310, radius: 54, density: 68 },
];

export const FOREST_ZONES: ForestZone[] = BASE_FOREST_ZONES;

const DEFAULT_CITY_BUILDINGS: BuildingFootprint[] = [
  { x: -92, z: -24, halfW: 5.2, halfD: 3.6, height: 9.2, kind: 'APARTMENT' },
  { x: -74, z: -24, halfW: 4.8, halfD: 3.4, height: 8.0, kind: 'APARTMENT' },
  { x: -56, z: -24, halfW: 4.8, halfD: 3.4, height: 10.6, kind: 'APARTMENT' },
  { x: -92, z: 0, halfW: 5.0, halfD: 3.5, height: 8.6, kind: 'APARTMENT' },
  { x: -65, z: -1, halfW: 4.0, halfD: 5.4, height: 15.5, kind: 'CHURCH' },
  { x: -42, z: 1, halfW: 4.6, halfD: 3.4, height: 8.2, kind: 'APARTMENT' },
  { x: -90, z: 24, halfW: 5.0, halfD: 3.5, height: 9.6, kind: 'APARTMENT' },
  { x: -70, z: 24, halfW: 4.6, halfD: 3.4, height: 8.0, kind: 'APARTMENT' },
  { x: -46, z: 24, halfW: 4.8, halfD: 3.5, height: 8.8, kind: 'APARTMENT' },
];

const DEFAULT_AIRPORT_BUILDINGS: BuildingFootprint[] = [
  { x: -400, z: -232, halfW: 15.0, halfD: 10.5, height: 12.0, kind: 'HANGAR' },
  { x: -342, z: -232, halfW: 15.0, halfD: 10.5, height: 12.0, kind: 'HANGAR' },
  { x: -284, z: -232, halfW: 15.0, halfD: 10.5, height: 12.0, kind: 'HANGAR' },
  { x: -226, z: -232, halfW: 15.0, halfD: 10.5, height: 12.0, kind: 'HANGAR' },
  { x: -190, z: -252, halfW: 6.0, halfD: 6.0, height: 24.0, kind: 'TOWER' },
  { x: -442, z: -292, halfW: 5.5, halfD: 5.5, height: 11.0, kind: 'SILO' },
  { x: -442, z: -312, halfW: 5.5, halfD: 5.5, height: 11.0, kind: 'SILO' },
];

const DEFAULT_VILLAGE_BUILDINGS: BuildingFootprint[] = [
  { x: -446, z: 212, halfW: 3.6, halfD: 2.8, height: 5.0, kind: 'COTTAGE' },
  { x: -426, z: 212, halfW: 3.5, halfD: 2.7, height: 4.8, kind: 'COTTAGE' },
  { x: -446, z: 230, halfW: 4.6, halfD: 3.2, height: 5.6, kind: 'BARN' },
  { x: -424, z: 230, halfW: 3.5, halfD: 2.8, height: 5.0, kind: 'COTTAGE' },
  { x: -436, z: 221, halfW: 2.4, halfD: 2.4, height: 7.2, kind: 'SILO' },
  { x: 422, z: -209, halfW: 3.6, halfD: 2.8, height: 5.0, kind: 'COTTAGE' },
  { x: 444, z: -209, halfW: 3.5, halfD: 3.0, height: 10.5, kind: 'CHURCH' },
  { x: 422, z: -191, halfW: 4.6, halfD: 3.2, height: 5.6, kind: 'BARN' },
  { x: 444, z: -191, halfW: 3.6, halfD: 2.8, height: 4.8, kind: 'COTTAGE' },
  { x: 394, z: 240, halfW: 4.6, halfD: 3.2, height: 5.6, kind: 'BARN' },
  { x: 416, z: 240, halfW: 3.6, halfD: 2.8, height: 5.0, kind: 'COTTAGE' },
  { x: 396, z: 258, halfW: 3.5, halfD: 2.8, height: 4.8, kind: 'COTTAGE' },
  { x: 416, z: 258, halfW: 2.5, halfD: 2.5, height: 7.4, kind: 'SILO' },
];

const DEFAULT_NUCLEAR_BUILDINGS: BuildingFootprint[] = [
  { x: 274, z: -304, halfW: 15.0, halfD: 7.8, height: 10.5, kind: 'WAREHOUSE' },
  { x: 336, z: -304, halfW: 14.0, halfD: 7.5, height: 10.0, kind: 'WAREHOUSE' },
  { x: 282, z: -242, halfW: 6.0, halfD: 6.0, height: 16.0, kind: 'SILO' },
  { x: 318, z: -242, halfW: 6.0, halfD: 6.0, height: 16.0, kind: 'SILO' },
];

export const BUILDING_FOOTPRINTS: BuildingFootprint[] = [
  ...DEFAULT_CITY_BUILDINGS,
  ...DEFAULT_AIRPORT_BUILDINGS,
  ...DEFAULT_VILLAGE_BUILDINGS,
  ...DEFAULT_NUCLEAR_BUILDINGS,
];

// Active terrain state updated dynamically per zoomed GS theater (or standalone default)
let currentBiome: TacticalBiomeKind = 'plains';
let currentForestZones: ForestZone[] = BASE_FOREST_ZONES;
let currentBuildings: BuildingFootprint[] = BUILDING_FOOTPRINTS;
let currentAirfieldZones: RectZone[] = [{ x: -314, z: -280, halfW: 148, halfD: 68 }];
let currentUrbanZones: RectZone[] = [
  { x: -66, z: 0, halfW: 40, halfD: 34 },
  { x: -435, z: 222, halfW: 24, halfD: 20 },
  { x: 433, z: -199, halfW: 24, halfD: 20 },
  { x: 405, z: 250, halfW: 24, halfD: 20 },
];
let currentFlattenPads: Array<{ x: number; z: number; rad: number }> = [
  { x: -314, z: -280, rad: 140 },
  { x: 310, z: -270, rad: 92 },
  { x: -65, z: 0, rad: 54 },
];
let currentRoadSegments: RoadSegment[] = [];
let currentHasRiver = true;
let currentWaterGrid: number[] | null = null;
let currentWaterMask: number[] | null = null;
let currentWaterMaskCols = 0;
let currentWaterMaskRows = 0;
let currentBiomeGrid: TacticalBiomeKind[] | null = null;
let currentCountryIdGrid: number[] | null = null;
let currentLinkedBorders: StrategicBattleContext['linkedBorders'] | null = null;
let currentSeaRatio = 0;

let currentLandmarks: TacticalLandmarkFlags = {
  hasAirport: true,
  hasNuclearSite: true,
  hasCity: true,
  hasVillage: true,
  hasDockyard: false,
  hasCoastline: false,
  hasBorderLine: true,
  hasTroops: true,
  hasRepairCrew: true,
  hasPatrolPlanes: true,
  hasUsaBase: true,
};

export function getActiveForestZones(): ForestZone[] {
  return currentForestZones;
}

export function getActiveBuildingFootprints(): BuildingFootprint[] {
  return currentBuildings;
}

export function getActiveUrbanZones(): RectZone[] {
  return currentUrbanZones;
}

export function getActiveAirfieldZones(): RectZone[] {
  return currentAirfieldZones;
}

export function getActiveRoadSegments(): RoadSegment[] {
  return currentRoadSegments;
}

export function hasActiveRiver(): boolean {
  return currentHasRiver;
}

export const BRIDGE_ZS = [-265, 0, 115, 250] as const;

export function riverCenterX(z: number): number {
  return 105 + Math.sin(z * 0.0085) * 48;
}

function sampleSeaWeight(x: number, z: number): number {
  if (
    currentWaterMask &&
    currentWaterMaskCols >= 4 &&
    currentWaterMaskRows >= 4 &&
    currentWaterMask.length === currentWaterMaskCols * currentWaterMaskRows
  ) {
    const fx = ((x + WORLD_HALF_W) / (WORLD_HALF_W * 2)) * currentWaterMaskCols - 0.5;
    const fz = ((z + WORLD_HALF_H) / (WORLD_HALF_H * 2)) * currentWaterMaskRows - 0.5;
    const c0 = THREE.MathUtils.clamp(Math.floor(fx), 0, currentWaterMaskCols - 1);
    const c1 = THREE.MathUtils.clamp(c0 + 1, 0, currentWaterMaskCols - 1);
    const r0 = THREE.MathUtils.clamp(Math.floor(fz), 0, currentWaterMaskRows - 1);
    const r1 = THREE.MathUtils.clamp(r0 + 1, 0, currentWaterMaskRows - 1);
    const tx = THREE.MathUtils.clamp(fx - c0, 0, 1);
    const tz = THREE.MathUtils.clamp(fz - r0, 0, 1);
    const v00 = currentWaterMask[r0 * currentWaterMaskCols + c0] ?? 0;
    const v10 = currentWaterMask[r0 * currentWaterMaskCols + c1] ?? 0;
    const v01 = currentWaterMask[r1 * currentWaterMaskCols + c0] ?? 0;
    const v11 = currentWaterMask[r1 * currentWaterMaskCols + c1] ?? 0;
    const top = v00 * (1 - tx) + v10 * tx;
    const bot = v01 * (1 - tx) + v11 * tx;
    return top * (1 - tz) + bot * tz;
  }
  if (!currentWaterGrid || currentWaterGrid.length !== GRID_COLS * GRID_ROWS) return 0;
  const fx = ((x + MAP_HALF_W) / (MAP_HALF_W * 2)) * GRID_COLS - 0.5;
  const fz = ((z + MAP_HALF_H) / (MAP_HALF_H * 2)) * GRID_ROWS - 0.5;
  const c0 = THREE.MathUtils.clamp(Math.floor(fx), 0, GRID_COLS - 1);
  const c1 = THREE.MathUtils.clamp(c0 + 1, 0, GRID_COLS - 1);
  const r0 = THREE.MathUtils.clamp(Math.floor(fz), 0, GRID_ROWS - 1);
  const r1 = THREE.MathUtils.clamp(r0 + 1, 0, GRID_ROWS - 1);
  const tx = THREE.MathUtils.clamp(fx - c0, 0, 1);
  const tz = THREE.MathUtils.clamp(fz - r0, 0, 1);
  const v00 = currentWaterGrid[r0 * GRID_COLS + c0] ?? 0;
  const v10 = currentWaterGrid[r0 * GRID_COLS + c1] ?? 0;
  const v01 = currentWaterGrid[r1 * GRID_COLS + c0] ?? 0;
  const v11 = currentWaterGrid[r1 * GRID_COLS + c1] ?? 0;
  const top = v00 * (1 - tx) + v10 * tx;
  const bot = v01 * (1 - tx) + v11 * tx;
  return top * (1 - tz) + bot * tz;
}

function sampleMountainWeight(x: number, z: number): number {
  if (!currentBiomeGrid || currentBiomeGrid.length !== GRID_COLS * GRID_ROWS) {
    return currentBiome === 'mountain' ? 1 : 0;
  }
  const fx = ((x + MAP_HALF_W) / (MAP_HALF_W * 2)) * GRID_COLS - 0.5;
  const fz = ((z + MAP_HALF_H) / (MAP_HALF_H * 2)) * GRID_ROWS - 0.5;
  const c0 = THREE.MathUtils.clamp(Math.floor(fx), 0, GRID_COLS - 1);
  const c1 = THREE.MathUtils.clamp(c0 + 1, 0, GRID_COLS - 1);
  const r0 = THREE.MathUtils.clamp(Math.floor(fz), 0, GRID_ROWS - 1);
  const r1 = THREE.MathUtils.clamp(r0 + 1, 0, GRID_ROWS - 1);
  const tx = THREE.MathUtils.clamp(fx - c0, 0, 1);
  const tz = THREE.MathUtils.clamp(fz - r0, 0, 1);
  const m00 = currentBiomeGrid[r0 * GRID_COLS + c0] === 'mountain' ? 1 : 0;
  const m10 = currentBiomeGrid[r0 * GRID_COLS + c1] === 'mountain' ? 1 : 0;
  const m01 = currentBiomeGrid[r1 * GRID_COLS + c0] === 'mountain' ? 1 : 0;
  const m11 = currentBiomeGrid[r1 * GRID_COLS + c1] === 'mountain' ? 1 : 0;
  const top = m00 * (1 - tx) + m10 * tx;
  const bot = m01 * (1 - tx) + m11 * tx;
  return top * (1 - tz) + bot * tz;
}

function sampleBiomeAtRts(x: number, z: number): TacticalBiomeKind {
  if (!currentBiomeGrid || currentBiomeGrid.length !== GRID_COLS * GRID_ROWS) {
    return currentBiome;
  }
  const c = THREE.MathUtils.clamp(Math.floor(((x + MAP_HALF_W) / (MAP_HALF_W * 2)) * GRID_COLS), 0, GRID_COLS - 1);
  const r = THREE.MathUtils.clamp(Math.floor(((z + MAP_HALF_H) / (MAP_HALF_H * 2)) * GRID_ROWS), 0, GRID_ROWS - 1);
  return currentBiomeGrid[r * GRID_COLS + c] ?? currentBiome;
}

export function isInSeaWater(x: number, z: number): boolean {
  if (!currentWaterMask && !currentWaterGrid) return false;
  return sampleSeaWeight(x, z) > 0.5;
}

export function isOnBridge(x: number, z: number): boolean {
  if (!currentHasRiver) return false;
  const rx = riverCenterX(z);
  if (Math.abs(x - rx) >= 24) return false;
  for (let i = 0; i < BRIDGE_ZS.length; i++) {
    const halfSpan = i === 1 ? 8.2 : 6.6;
    if (Math.abs(z - BRIDGE_ZS[i]) < halfSpan) return true;
  }
  return false;
}

export function isInRiverWater(x: number, z: number): boolean {
  if (isInSeaWater(x, z)) return true;
  if (!currentHasRiver) return false;
  if (isOnBridge(x, z)) return false;
  const rx = riverCenterX(z);
  return Math.abs(x - rx) < 13.5;
}

export function roadZAtX(x: number): number {
  if (x > 110) {
    return Math.sin((x - 110) * 0.008) * 24;
  }
  return 0;
}

export function isOnAirfield(x: number, z: number): boolean {
  for (let i = 0; i < currentAirfieldZones.length; i++) {
    const a = currentAirfieldZones[i];
    if (Math.abs(x - a.x) <= a.halfW && Math.abs(z - a.z) <= a.halfD) return true;
  }
  return false;
}

function distToSegment(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.001) return Math.hypot(px - x1, pz - z1);
  const t = THREE.MathUtils.clamp(((px - x1) * dx + (pz - z1) * dz) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

export function isOnRoad(x: number, z: number): boolean {
  if (isInSeaWater(x, z)) return false;
  if (currentRoadSegments.length > 0) {
    for (let i = 0; i < currentRoadSegments.length; i++) {
      const s = currentRoadSegments[i];
      if (distToSegment(x, z, s.x1, s.z1, s.x2, s.z2) <= s.halfW) return true;
    }
    return false;
  }
  if (Math.abs(z - roadZAtX(x)) < 7.2) return true;
  if (Math.abs(z + 265) < 5.6 && x > -480 && x < 530) return true;
  if (Math.abs(z - 115) < 5.2 && x > -190 && x < 210) return true;
  if (Math.abs(z - 250) < 5.5 && x > -510 && x < 510) return true;
  if (Math.abs(x + 76) < 6.0 && z > -272 && z < 258) return true;
  if (Math.abs(x + 178) < 5.0 && z > -270 && z < 254) return true;
  if (Math.abs(x + 436) < 5.2 && z > -270 && z < 260) return true;
  if (Math.abs(x - 430) < 5.2 && z > -270 && z < 260) return true;
  return false;
}

export function isInForest(x: number, z: number): boolean {
  if (isInSeaWater(x, z)) return false;
  for (let i = 0; i < currentForestZones.length; i++) {
    const f = currentForestZones[i];
    const dx = x - f.x;
    const dz = z - f.z;
    if (dx * dx + dz * dz <= f.radius * f.radius) return true;
  }
  return false;
}

export function isInUrbanArea(x: number, z: number): boolean {
  for (let i = 0; i < currentUrbanZones.length; i++) {
    const u = currentUrbanZones[i];
    if (Math.abs(x - u.x) <= u.halfW && Math.abs(z - u.z) <= u.halfD) return true;
  }
  return false;
}

export function groundHeightAt(x: number, z: number): number {
  const localMtn = sampleMountainWeight(x, z);
  const baseRelief =
    currentBiome === 'mountain' ? 1.45 : currentBiome === 'plains' ? 0.45 : currentBiome === 'desert' ? 0.65 : 0.88;
  const reliefScale = baseRelief + localMtn * 1.15;

  let h =
    (Math.sin(x * 0.0068) * Math.cos(z * 0.008) * 5.8 +
      Math.sin((x - z) * 0.0045) * 3.8 +
      Math.cos(x * 0.015 + z * 0.012) * 1.3) *
    reliefScale;

  if (localMtn > 0.05) {
    // True geographic GS mountain ridges at their projected locations
    const ridgeWave = Math.abs(Math.sin(x * 0.011 + z * 0.009) * 0.65 + Math.cos(x * 0.007 - z * 0.013) * 0.35);
    h += localMtn * (7.5 + ridgeWave * 19.5);
  } else if (!currentBiomeGrid) {
    const hillBoost = currentBiome === 'mountain' ? 1.45 : currentBiome === 'plains' ? 0.48 : 1.0;
    const nwHill = Math.hypot(x + 565, z + 385);
    if (nwHill < 190) h += Math.cos((nwHill / 190) * (Math.PI * 0.5)) * 18.0 * hillBoost;
    const seHill = Math.hypot(x - 565, z - 365);
    if (seHill < 195) h += Math.cos((seHill / 195) * (Math.PI * 0.5)) * 17.0 * hillBoost;
    const swHill = Math.hypot(x + 555, z - 380);
    if (swHill < 170) h += Math.cos((swHill / 170) * (Math.PI * 0.5)) * 13.5 * hillBoost;
    const neHill = Math.hypot(x - 560, z + 375);
    if (neHill < 180) h += Math.cos((neHill / 180) * (Math.PI * 0.5)) * 15.0 * hillBoost;
  }

  // Flatten pads for active cities, airfields, nuclear complexes, dockyards, and bases
  for (let i = 0; i < currentFlattenPads.length; i++) {
    const p = currentFlattenPads[i];
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.rad) {
      const t = THREE.MathUtils.smoothstep(d, p.rad * 0.52, p.rad);
      h = THREE.MathUtils.lerp(0.7, h, t);
    }
  }

  // Prevent inland terrain valleys from ever dipping under the sea plane (y = -1.3)
  const sea = currentWaterMask || currentWaterGrid ? sampleSeaWeight(x, z) : 0;
  if (sea <= 0.34) {
    h = Math.max(0.45, h);
  }

  // Real ocean / coastal drop from GS world sea mask
  if (sea > 0.16) {
    const seaCurve = THREE.MathUtils.smoothstep(sea, 0.16, 0.72);
    h = THREE.MathUtils.lerp(Math.max(0.45, h), -4.6, seaCurve);
  }

  if (currentHasRiver && sea <= 0.25) {
    const rx = riverCenterX(z);
    const rDist = Math.abs(x - rx);
    if (rDist < 42) {
      const bankT = THREE.MathUtils.smoothstep(rDist, 14, 42);
      const channelDepth = rDist < 12 ? -3.4 : THREE.MathUtils.lerp(-3.4, 0.45, (rDist - 12) / 30);
      h = THREE.MathUtils.lerp(channelDepth, h, bankT);
    }
    for (const bz of BRIDGE_ZS) {
      if (rDist < 42 && Math.abs(z - bz) < 16) {
        const roadBlend = THREE.MathUtils.smoothstep(Math.abs(z - bz), 6, 16);
        h = THREE.MathUtils.lerp(0.7, h, roadBlend);
      }
    }
  }

  return h;
}

export function getTerrainAt(
  x: number,
  z: number,
): { surface: TerrainSurface; speedMult: number; coverMult: number; stealthBonus: number } {
  if (isOnBridge(x, z)) {
    return { surface: 'BRIDGE', speedMult: 1.0, coverMult: 1.05, stealthBonus: 0 };
  }
  if (isInRiverWater(x, z)) {
    return { surface: 'WATER', speedMult: 0.25, coverMult: 1.25, stealthBonus: 0 };
  }
  if (isOnAirfield(x, z)) {
    return { surface: 'AIRFIELD', speedMult: 1.0, coverMult: 1.05, stealthBonus: 0 };
  }
  if (isOnRoad(x, z)) {
    return { surface: 'ROAD', speedMult: 1.0, coverMult: 1.05, stealthBonus: 0 };
  }
  if (isInUrbanArea(x, z)) {
    return { surface: 'URBAN', speedMult: 0.85, coverMult: 0.56, stealthBonus: 0.35 };
  }
  if (isInForest(x, z)) {
    return { surface: 'FOREST', speedMult: 0.72, coverMult: 0.65, stealthBonus: 0.42 };
  }
  return { surface: 'FIELD', speedMult: 0.92, coverMult: 1.0, stealthBonus: 0.04 };
}

export function resolveBuildingCollision(
  x: number,
  z: number,
  unitRadius: number,
): { x: number; z: number; hit: boolean } {
  let outX = x;
  let outZ = z;
  let hit = false;
  for (let i = 0; i < currentBuildings.length; i++) {
    const b = currentBuildings[i];
    const ex = b.halfW + unitRadius;
    const ez = b.halfD + unitRadius;
    const dx = outX - b.x;
    const dz = outZ - b.z;
    if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
      hit = true;
      const penX = ex - Math.abs(dx);
      const penZ = ez - Math.abs(dz);
      if (penX < penZ) {
        outX += dx >= 0 ? penX + 0.08 : -(penX + 0.08);
      } else {
        outZ += dz >= 0 ? penZ + 0.08 : -(penZ + 0.08);
      }
    }
  }
  return { x: outX, z: outZ, hit };
}

export function hasLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  viewerIsAir = false,
  targetIsAir = false,
): boolean {
  if (viewerIsAir || targetIsAir) return true;
  const dist = Math.hypot(x2 - x1, z2 - z1);
  if (dist < 10) return true;
  const steps = Math.min(34, Math.max(6, Math.floor(dist / 10)));
  const h1 = groundHeightAt(x1, z1) + 2.5;
  const h2 = groundHeightAt(x2, z2) + 2.5;
  let forestSteps = 0;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const px = x1 + (x2 - x1) * t;
    const pz = z1 + (z2 - z1) * t;
    const rayY = h1 + (h2 - h1) * t;
    if (groundHeightAt(px, pz) > rayY + 2.2) return false;
    for (let i = 0; i < currentBuildings.length; i++) {
      const b = currentBuildings[i];
      if (Math.abs(px - b.x) < b.halfW && Math.abs(pz - b.z) < b.halfD) {
        return false;
      }
    }
    if (isInForest(px, pz)) {
      forestSteps++;
      if (forestSteps >= 4) return false;
    }
  }
  return true;
}

function buildBuildingsForLinkedLandmarks(landmarks: LinkedLandmarkSite[]): {
  buildings: BuildingFootprint[];
  urbanZones: RectZone[];
  airfieldZones: RectZone[];
  flattenPads: Array<{ x: number; z: number; rad: number }>;
} {
  const buildings: BuildingFootprint[] = [];
  const urbanZones: RectZone[] = [];
  const airfieldZones: RectZone[] = [];
  const flattenPads: Array<{ x: number; z: number; rad: number }> = [];

  for (const lm of landmarks) {
    const cx = THREE.MathUtils.clamp(lm.rtsX, -MAP_HALF_W + 90, MAP_HALF_W - 90);
    const cz = THREE.MathUtils.clamp(lm.rtsZ, -MAP_HALF_H + 80, MAP_HALF_H - 80);

    if (lm.kind === 'CITY') {
      const scale = lm.isCapital ? 1.05 : 0.85;
      urbanZones.push({ x: cx, z: cz, halfW: 36 * scale, halfD: 30 * scale });
      flattenPads.push({ x: cx, z: cz, rad: 48 * scale });
      const offsets: Array<[number, number, BuildingFootprint['kind'], number]> = [
        [-20, -16, 'APARTMENT', 8.5],
        [-3, -17, 'APARTMENT', 11.2],
        [16, -16, 'APARTMENT', 7.8],
        [-20, 0, 'APARTMENT', 9.2],
        [0, 0, 'CHURCH', 14.5],
        [18, 1, 'APARTMENT', 8.8],
        [-18, 16, 'APARTMENT', 8.0],
        [-2, 16, 'APARTMENT', 10.2],
        [16, 16, 'APARTMENT', 7.5],
      ];
      for (const [ox, oz, kind, h] of offsets) {
        const bx = cx + ox * scale;
        const bz = cz + oz * scale;
        if (isInSeaWater(bx, bz)) continue;
        buildings.push({
          x: bx,
          z: bz,
          halfW: kind === 'CHURCH' ? 3.8 : 4.8,
          halfD: kind === 'CHURCH' ? 5.0 : 3.5,
          height: h * (lm.isCapital ? 1.15 : 0.96),
          kind,
        });
      }
    } else if (lm.kind === 'VILLAGE') {
      urbanZones.push({ x: cx, z: cz, halfW: 23, halfD: 19 });
      flattenPads.push({ x: cx, z: cz, rad: 31 });
      const offsets: Array<[number, number, BuildingFootprint['kind'], number]> = [
        [-11, -8, 'COTTAGE', 4.8],
        [9, -8, 'BARN', 5.6],
        [-10, 9, 'COTTAGE', 5.0],
        [9, 9, 'COTTAGE', 4.6],
        [0, 1, 'SILO', 7.2],
      ];
      for (const [ox, oz, kind, h] of offsets) {
        const bx = cx + ox;
        const bz = cz + oz;
        if (isInSeaWater(bx, bz)) continue;
        buildings.push({
          x: bx,
          z: bz,
          halfW: kind === 'BARN' ? 4.4 : kind === 'SILO' ? 2.4 : 3.4,
          halfD: kind === 'BARN' ? 3.2 : kind === 'SILO' ? 2.4 : 2.7,
          height: h,
          kind,
        });
      }
    } else if (lm.kind === 'AIRPORT') {
      airfieldZones.push({ x: cx, z: cz, halfW: 132, halfD: 58 });
      flattenPads.push({ x: cx, z: cz, rad: 135 });
      const offsets: Array<[number, number, BuildingFootprint['kind'], number, number, number]> = [
        [-64, 34, 'HANGAR', 13.5, 9.5, 11.5],
        [-14, 34, 'HANGAR', 13.5, 9.5, 11.5],
        [36, 34, 'HANGAR', 13.5, 9.5, 11.5],
        [82, 22, 'TOWER', 5.8, 5.8, 24.0],
        [-94, -22, 'SILO', 5.2, 5.2, 10.5],
      ];
      for (const [ox, oz, kind, hw, hd, h] of offsets) {
        const bx = cx + ox;
        const bz = cz + oz;
        if (isInSeaWater(bx, bz)) continue;
        buildings.push({ x: bx, z: bz, halfW: hw, halfD: hd, height: h, kind });
      }
    } else if (lm.kind === 'NUCLEAR') {
      flattenPads.push({ x: cx, z: cz, rad: 88 });
      const offsets: Array<[number, number, BuildingFootprint['kind'], number, number, number]> = [
        [-32, -26, 'WAREHOUSE', 13.5, 7.2, 10.0],
        [28, -26, 'WAREHOUSE', 12.5, 7.0, 9.5],
        [-22, 24, 'SILO', 5.8, 5.8, 15.0],
        [18, 24, 'SILO', 5.8, 5.8, 15.0],
      ];
      for (const [ox, oz, kind, hw, hd, h] of offsets) {
        const bx = cx + ox;
        const bz = cz + oz;
        if (isInSeaWater(bx, bz)) continue;
        buildings.push({ x: bx, z: bz, halfW: hw, halfD: hd, height: h, kind });
      }
    } else if (lm.kind === 'DOCKYARD') {
      flattenPads.push({ x: cx, z: cz, rad: 78 });
      urbanZones.push({ x: cx, z: cz, halfW: 54, halfD: 46 });
      const offsets: Array<[number, number, BuildingFootprint['kind'], number, number, number]> = [
        [-24, -18, 'WAREHOUSE', 14.0, 7.5, 10.5],
        [24, -18, 'WAREHOUSE', 12.5, 7.0, 9.5],
        [-24, 18, 'SILO', 5.5, 5.5, 13.0],
      ];
      for (const [ox, oz, kind, hw, hd, h] of offsets) {
        buildings.push({ x: cx + ox, z: cz + oz, halfW: hw, halfD: hd, height: h, kind });
      }
    } else if (lm.kind === 'BASE') {
      flattenPads.push({ x: cx, z: cz, rad: 64 });
    }
  }

  return { buildings, urbanZones, airfieldZones, flattenPads };
}

function createWindowFacadeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8c3b6';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = 'rgba(40,42,46,0.14)';
    ctx.fillRect(0, y, 256, 3);
  }

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const wx = 8 + col * 31;
      const wy = 7 + row * 32;
      ctx.fillStyle = '#24313d';
      ctx.fillRect(wx, wy, 17, 19);
      ctx.fillStyle = (row + col) % 3 === 0 ? '#f6d27a' : '#3a4e5e';
      ctx.fillRect(wx + 2, wy + 2, 13, 15);
      ctx.fillStyle = '#edeae0';
      ctx.fillRect(wx - 1, wy + 19, 19, 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createGroundTexture(
  renderer: THREE.WebGLRenderer,
  profile: TacticalEnvironmentProfile,
  forestZones: ForestZone[],
  budgets?: ResolvedRenderBudgets,
): THREE.CanvasTexture {
  const w = budgets?.rtsGroundW ?? 1280;
  const h = budgets?.rtsGroundH ?? 960;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const toX = (wx: number) => ((wx + WORLD_HALF_W) / (WORLD_HALF_W * 2)) * w;
  const toY = (wz: number) => ((wz + WORLD_HALF_H) / (WORLD_HALF_H * 2)) * h;
  const sx = w / (WORLD_HALF_W * 2);
  const sy = h / (WORLD_HALF_H * 2);

  // Biome-accurate base ground color
  ctx.fillStyle =
    profile.biome === 'desert'
      ? '#b79762'
      : profile.biome === 'tundra'
        ? '#9aaab6'
        : profile.biome === 'mountain'
          ? '#575c55'
          : profile.biome === 'forest'
            ? '#384c28'
            : '#556e39';
  ctx.fillRect(0, 0, w, h);

  // Farmland / terrain patchwork
  const patchPalette =
    profile.biome === 'desert'
      ? ['#c4a46b', '#a88652', '#9b7b4b']
      : profile.biome === 'tundra'
        ? ['#aebec8', '#8393a0', '#70828f']
        : profile.biome === 'mountain'
          ? ['#61665e', '#4c524a', '#6b6d66']
          : ['#5e6d3d', '#7d7441', '#536539'];

  const fields = [
    { x: -690, z: -470, w: 210, h: 150, c: patchPalette[0] },
    { x: -690, z: -150, w: 195, h: 180, c: patchPalette[1] },
    { x: -690, z: 240, w: 205, h: 175, c: patchPalette[2] },
    { x: -450, z: -40, w: 210, h: 150, c: patchPalette[1] },
    { x: -370, z: 295, w: 225, h: 160, c: patchPalette[0] },
    { x: -190, z: -460, w: 220, h: 145, c: patchPalette[1] },
    { x: -165, z: 280, w: 220, h: 165, c: patchPalette[2] },
    { x: 185, z: -465, w: 210, h: 155, c: patchPalette[0] },
    { x: 420, z: -460, w: 240, h: 165, c: patchPalette[2] },
    { x: 205, z: 20, w: 185, h: 145, c: patchPalette[0] },
    { x: 430, z: 25, w: 240, h: 160, c: patchPalette[1] },
    { x: 225, z: 315, w: 245, h: 155, c: patchPalette[2] },
    { x: 495, z: 295, w: 210, h: 165, c: patchPalette[1] },
  ];
  for (const f of fields) {
    ctx.fillStyle = f.c;
    const fx = toX(f.x);
    const fy = toY(f.z);
    const fw = f.w * sx;
    const fh = f.h * sy;
    ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = 'rgba(28, 32, 18, 0.14)';
    ctx.lineWidth = 1;
    for (let y = fy + 4; y < fy + fh; y += 5) {
      ctx.beginPath();
      ctx.moveTo(fx, y);
      ctx.lineTo(fx + fw, y);
      ctx.stroke();
    }
  }

  const stippleCount =
    budgets?.rtsModelLod === 'ultra_low' ? 650 : budgets?.rtsModelLod === 'low' ? 2000 : 6000;
  for (let i = 0; i < stippleCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(26,36,16,0.1)' : 'rgba(168,178,112,0.08)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }

  // Per-cell GS Biomes & Smooth Bilinear Coastlines / Beaches / Seabed
  if (currentWaterMask || currentWaterGrid || currentBiomeGrid) {
    const step = budgets?.rtsModelLod === 'ultra_low' ? 6 : 3;
    for (let py = 0; py < h; py += step) {
      const wz = (py / h) * (WORLD_HALF_H * 2) - WORLD_HALF_H;
      for (let px = 0; px < w; px += step) {
        const wx = (px / w) * (WORLD_HALF_W * 2) - WORLD_HALF_W;
        const sea = currentWaterMask || currentWaterGrid ? sampleSeaWeight(wx, wz) : 0;
        if (sea > 0.68) {
          ctx.fillStyle = '#13364b';
          ctx.fillRect(px, py, step, step);
        } else if (sea > 0.5) {
          ctx.fillStyle = '#20596f';
          ctx.fillRect(px, py, step, step);
        } else if (sea > 0.36) {
          ctx.fillStyle = profile.biome === 'tundra' ? '#818c94' : '#c6b385';
          ctx.fillRect(px, py, step, step);
        } else if (currentBiomeGrid) {
          const b = sampleBiomeAtRts(wx, wz);
          if (b !== profile.biome) {
            ctx.fillStyle =
              b === 'desert'
                ? 'rgba(183, 151, 98, 0.72)'
                : b === 'tundra'
                  ? 'rgba(154, 170, 182, 0.74)'
                  : b === 'mountain'
                    ? 'rgba(92, 96, 88, 0.76)'
                    : b === 'forest'
                      ? 'rgba(46, 68, 34, 0.65)'
                      : 'rgba(85, 110, 57, 0.58)';
            ctx.fillRect(px, py, step, step);
          }
        }
      }
    }
  }

  // Real International Borders from GS Vector Polygons (or cell boundary fallback)
  if (currentLinkedBorders && currentLinkedBorders.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Outer dark casing
    ctx.strokeStyle = 'rgba(12, 16, 22, 0.78)';
    ctx.lineWidth = Math.max(2.4, 3.2 * sx);
    ctx.beginPath();
    for (const seg of currentLinkedBorders) {
      ctx.moveTo(toX(seg.x1), toY(seg.z1));
      ctx.lineTo(toX(seg.x2), toY(seg.z2));
    }
    ctx.stroke();

    // Neutral peaceful frontier dashed yellow/slate; active war frontier crimson
    ctx.setLineDash([7, 5]);
    for (const seg of currentLinkedBorders) {
      ctx.strokeStyle = seg.isHostile ? '#ef4444' : '#cbd5e1';
      ctx.lineWidth = seg.isHostile ? Math.max(1.8, 2.2 * sx) : Math.max(1.3, 1.6 * sx);
      ctx.beginPath();
      ctx.moveTo(toX(seg.x1), toY(seg.z1));
      ctx.lineTo(toX(seg.x2), toY(seg.z2));
      ctx.stroke();
    }
    ctx.restore();
  } else if (currentCountryIdGrid && currentCountryIdGrid.length === GRID_COLS * GRID_ROWS) {
    const cellW = (MAP_HALF_W * 2) / GRID_COLS;
    const cellH = (MAP_HALF_H * 2) / GRID_ROWS;
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const cid = currentCountryIdGrid[r * GRID_COLS + c];
        if (cid < 0) continue;
        const wx = -MAP_HALF_W + c * cellW;
        const wz = -MAP_HALF_H + r * cellH;
        if (c + 1 < GRID_COLS) {
          const rightCid = currentCountryIdGrid[r * GRID_COLS + c + 1];
          if (rightCid >= 0 && rightCid !== cid) {
            ctx.moveTo(toX(wx + cellW), toY(wz));
            ctx.lineTo(toX(wx + cellW), toY(wz + cellH));
          }
        }
        if (r + 1 < GRID_ROWS) {
          const downCid = currentCountryIdGrid[(r + 1) * GRID_COLS + c];
          if (downCid >= 0 && downCid !== cid) {
            ctx.moveTo(toX(wx), toY(wz + cellH));
            ctx.lineTo(toX(wx + cellW), toY(wz + cellH));
          }
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  // Forest moss / undergrowth floors
  for (const fz of forestZones) {
    const cx = toX(fz.x);
    const cy = toY(fz.z);
    const rad = fz.radius * sx;
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.12, cx, cy, rad * 1.15);
    grad.addColorStop(0, profile.biome === 'tundra' ? 'rgba(42, 54, 48, 0.78)' : 'rgba(28, 42, 18, 0.92)');
    grad.addColorStop(1, 'rgba(28, 42, 18, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 1.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dynamic vs Legacy Landmarks Painting
  if (profile.linkedLandmarks) {
    for (const lm of profile.linkedLandmarks) {
      const cx = THREE.MathUtils.clamp(lm.rtsX, -MAP_HALF_W + 90, MAP_HALF_W - 90);
      const cz = THREE.MathUtils.clamp(lm.rtsZ, -MAP_HALF_H + 80, MAP_HALF_H - 80);
      if (lm.kind === 'CITY') {
        const sc = lm.isCapital ? 1.05 : 0.85;
        ctx.fillStyle = '#5c605c';
        ctx.fillRect(toX(cx - 35 * sc), toY(cz - 29 * sc), 70 * sc * sx, 58 * sc * sy);
        // Town avenue crosshairs
        ctx.fillStyle = '#2e3236';
        ctx.fillRect(toX(cx - 35 * sc), toY(cz - 2.5 * sc), 70 * sc * sx, 5 * sc * sy);
        ctx.fillRect(toX(cx - 2.5 * sc), toY(cz - 29 * sc), 5 * sc * sx, 58 * sc * sy);
      } else if (lm.kind === 'VILLAGE') {
        ctx.fillStyle = '#6d675c';
        ctx.fillRect(toX(cx - 22), toY(cz - 18), 44 * sx, 36 * sy);
      } else if (lm.kind === 'NUCLEAR') {
        ctx.fillStyle = '#505456';
        ctx.fillRect(toX(cx - 64), toY(cz - 48), 128 * sx, 96 * sy);
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2;
        ctx.strokeRect(toX(cx - 58), toY(cz - 42), 116 * sx, 84 * sy);
      } else if (lm.kind === 'DOCKYARD') {
        ctx.fillStyle = '#5a6065';
        ctx.fillRect(toX(cx - 56), toY(cz - 46), 112 * sx, 92 * sy);
      } else if (lm.kind === 'AIRPORT') {
        ctx.fillStyle = '#56595c';
        ctx.fillRect(toX(cx - 134), toY(cz - 58), 268 * sx, 116 * sy);
        ctx.fillStyle = '#2b2f33';
        ctx.fillRect(toX(cx - 120), toY(cz - 24), 240 * sx, 26 * sy);
        ctx.fillStyle = '#383c40';
        ctx.fillRect(toX(cx - 110), toY(cz + 12), 220 * sx, 10 * sy);
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([9, 8]);
        ctx.beginPath();
        ctx.moveTo(toX(cx - 108), toY(cz - 11));
        ctx.lineTo(toX(cx + 108), toY(cz - 11));
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (lm.kind === 'BASE') {
        ctx.fillStyle = '#4c524b';
        ctx.fillRect(toX(cx - 38), toY(cz - 32), 76 * sx, 64 * sy);
      }
    }
  } else {
    if (profile.landmarks.hasCity) {
      ctx.fillStyle = '#5c605c';
      ctx.fillRect(toX(-104), toY(-33), 76 * sx, 66 * sy);
    }
    if (profile.landmarks.hasVillage) {
      ctx.fillStyle = '#6d675c';
      ctx.fillRect(toX(-458), toY(202), 46 * sx, 40 * sy);
      ctx.fillRect(toX(410), toY(-219), 46 * sx, 40 * sy);
      ctx.fillRect(toX(382), toY(230), 46 * sx, 40 * sy);
    }
    if (profile.landmarks.hasNuclearSite) {
      ctx.fillStyle = '#505456';
      ctx.fillRect(toX(242), toY(-324), 146 * sx, 106 * sy);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2;
      ctx.strokeRect(toX(248), toY(-318), 134 * sx, 94 * sy);
    }
    if (profile.landmarks.hasUsaBase) {
      ctx.fillStyle = '#4c524b';
      ctx.fillRect(toX(-538), toY(298), 88 * sx, 76 * sy);
    }
    if (profile.landmarks.hasAirport) {
      ctx.fillStyle = '#56595c';
      ctx.fillRect(toX(-462), toY(-348), 296 * sx, 136 * sy);
      ctx.fillStyle = '#2b2f33';
      ctx.fillRect(toX(-446), toY(-318), 260 * sx, 28 * sy);
      ctx.fillStyle = '#383c40';
      ctx.fillRect(toX(-438), toY(-276), 240 * sx, 11 * sy);
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([9, 8]);
      ctx.beginPath();
      ctx.moveTo(toX(-424), toY(-304));
      ctx.lineTo(toX(-208), toY(-304));
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // River banks (inland river only when no coastline replaces it)
  if (currentHasRiver) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = profile.biome === 'desert' ? '#987c52' : '#6e5e46';
    ctx.lineWidth = 34 * sx;
    ctx.beginPath();
    for (let wz = -WORLD_HALF_H; wz <= WORLD_HALF_H; wz += 10) {
      const wx = riverCenterX(wz);
      if (wz === -WORLD_HALF_H) ctx.moveTo(toX(wx), toY(wz));
      else ctx.lineTo(toX(wx), toY(wz));
    }
    ctx.stroke();
  }

  // Road network
  const drawRoad = (pts: [number, number][], widthM: number, color: string, dashed = false) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = widthM * sx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([px, pz], idx) => {
      if (idx === 0) ctx.moveTo(toX(px), toY(pz));
      else ctx.lineTo(toX(px), toY(pz));
    });
    ctx.stroke();
    if (dashed) {
      ctx.save();
      ctx.strokeStyle = '#e2dfd5';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      pts.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toX(px), toY(pz));
        else ctx.lineTo(toX(px), toY(pz));
      });
      ctx.stroke();
      ctx.restore();
    }
  };

  if (currentRoadSegments.length > 0) {
    for (const seg of currentRoadSegments) {
      drawRoad(
        [
          [seg.x1, seg.z1],
          [seg.x2, seg.z2],
        ],
        seg.halfW * 2,
        '#3d4043',
        true,
      );
    }
  } else {
    const mainHwy: [number, number][] = [];
    for (let wx = -WORLD_HALF_W; wx <= WORLD_HALF_W; wx += 20) {
      mainHwy.push([wx, roadZAtX(wx)]);
    }
    drawRoad(mainHwy, 13.5, '#34373a', true);
    drawRoad([[-480, -265], [530, -265]], 10.5, '#3c3f42', true);
    drawRoad([[-190, 115], [210, 115]], 9.6, '#424548', false);
    drawRoad([[-510, 250], [510, 250]], 10.2, '#404345', true);
    drawRoad([[-76, -272], [-76, 258]], 11.2, '#3d4043', false);
    drawRoad([[-178, -270], [-178, 254]], 9.2, '#474a4d', false);
    drawRoad([[-436, -270], [-436, 260]], 9.6, '#46494b', false);
    drawRoad([[430, -270], [430, 260]], 9.6, '#46494b', false);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (budgets?.vramTier === 'minimal') {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.anisotropy = 1;
  } else {
    tex.anisotropy = Math.min(budgets?.gsAnisotropy ?? 4, renderer.capabilities.getMaxAnisotropy());
  }
  return tex;
}

function buildSkyDome(sunDir: THREE.Vector3): { mesh: THREE.Mesh; geo: THREE.BufferGeometry; mat: THREE.ShaderMaterial } {
  const geo = new THREE.SphereGeometry(2350, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
      uHorizonColor: { value: new THREE.Color(0xe7c392) },
      uMidSkyColor: { value: new THREE.Color(0x95b2cb) },
      uZenithColor: { value: new THREE.Color(0x4f78a6) },
      uSunColor: { value: new THREE.Color(0xfff1c9) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uHorizonColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uZenithColor;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.24, h));
        col = mix(col, uZenithColor, smoothstep(0.22, 0.78, h));
        float sunDot = max(dot(dir, uSunDir), 0.0);
        col += uSunColor * pow(sunDot, 22.0) * 0.42;
        col += vec3(1.0, 0.96, 0.84) * smoothstep(0.9985, 0.9996, sunDot) * 1.1;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, geo, mat };
}

function buildCompositeBuilding(
  b: BuildingFootprint,
  wallTex: THREE.CanvasTexture,
  castShadow: boolean,
  nightGlowMat: THREE.Material,
  matCache?: Map<string, THREE.Material>,
  fastLambert = false,
): THREE.Group {
  const getSharedMat = (key: string, factory: () => THREE.Material): THREE.Material => {
    if (!matCache) return factory();
    let m = matCache.get(key);
    if (!m) {
      m = factory();
      matCache.set(key, m);
    }
    return m;
  };
  const mkSolid = (key: string, color: number, roughness = 0.85, metalness = 0.1) =>
    getSharedMat(`${key}_${fastLambert ? 'L' : 'P'}`, () =>
      fastLambert
        ? new THREE.MeshLambertMaterial({ color })
        : new THREE.MeshStandardMaterial({ color, roughness, metalness }),
    );
  const group = new THREE.Group();
  const baseY = groundHeightAt(b.x, b.z);
  group.position.set(b.x, baseY, b.z);

  const w = b.halfW * 2;
  const d = b.halfD * 2;

  if (b.kind === 'APARTMENT') {
    const facadeMat = getSharedMat(`apt_facade_${fastLambert ? 'L' : 'P'}`, () =>
      fastLambert
        ? new THREE.MeshLambertMaterial({ map: wallTex, color: 0xd9d2c4 })
        : new THREE.MeshStandardMaterial({
            map: wallTex,
            emissiveMap: wallTex,
            emissive: new THREE.Color(0xffc870),
            emissiveIntensity: 0.05,
            color: 0xd9d2c4,
            roughness: 0.84,
            metalness: 0.05,
          }),
    );
    const roofMat = mkSolid('apt_roof', 0x3b4045, 0.9, 0.05);
    const trimMat = mkSolid('apt_trim', 0x747b82, 0.65, 0.25);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, b.height, d), facadeMat);
    body.position.y = b.height / 2;
    body.castShadow = castShadow;
    body.receiveShadow = castShadow;
    if (!fastLambert) body.userData.isWindowEmissive = true;
    group.add(body);

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.8, d + 0.6), roofMat);
    parapet.position.y = b.height + 0.35;
    parapet.castShadow = castShadow;
    group.add(parapet);

    const hvac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.26, 1.4, d * 0.3), trimMat);
    hvac.position.set(w * 0.18, b.height + 1.0, -d * 0.14);
    hvac.castShadow = castShadow;
    group.add(hvac);
  } else if (b.kind === 'COTTAGE') {
    const plasterMat = mkSolid('cot_plaster', 0xe6decb, 0.88);
    const tileRoofMat = mkSolid('cot_roof', 0x8a422b, 0.78);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, b.height * 0.65, d), plasterMat);
    body.position.y = (b.height * 0.65) / 2;
    body.castShadow = castShadow;
    body.receiveShadow = castShadow;
    group.add(body);

    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 1.4, 0.2), nightGlowMat);
    win.position.set(0, b.height * 0.34, d * 0.5 + 0.08);
    group.add(win);

    const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.72, b.height * 0.55, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, tileRoofMat);
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = b.height * 0.65 + (b.height * 0.55) / 2;
    roof.castShadow = castShadow;
    group.add(roof);
  } else if (b.kind === 'HANGAR') {
    const steelMat = mkSolid('hgr_steel', 0x626b72, 0.52, 0.45);
    const trimMat = mkSolid('hgr_trim', 0x3b4248, 0.65, 0.35);
    const arch = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.5, w * 0.5, d, fastLambert ? 8 : 14, 1, false, 0, Math.PI),
      steelMat,
    );
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.scale.set(1, 0.68, 1);
    arch.position.y = b.height * 0.38;
    arch.castShadow = castShadow;
    arch.receiveShadow = castShadow;
    group.add(arch);

    const baseWalls = new THREE.Mesh(new THREE.BoxGeometry(w, b.height * 0.4, d), trimMat);
    baseWalls.position.y = b.height * 0.2;
    baseWalls.castShadow = castShadow;
    group.add(baseWalls);

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.78, b.height * 0.55, 0.45),
      mkSolid('hgr_door', 0x1b2126, 0.7),
    );
    door.position.set(0, b.height * 0.28, -d * 0.5 - 0.06);
    group.add(door);
  } else if (b.kind === 'TOWER') {
    const concMat = mkSolid('twr_conc', 0xc2bcb0, 0.82);
    const glassMat = getSharedMat(`twr_glass_${fastLambert ? 'L' : 'P'}`, () =>
      fastLambert
        ? new THREE.MeshLambertMaterial({ color: 0x223847 })
        : new THREE.MeshPhysicalMaterial({
            color: 0x223847,
            roughness: 0.1,
            metalness: 0.3,
            clearcoat: 1.0,
          }),
    );
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.0, b.height * 0.76, 8), concMat);
    shaft.position.y = (b.height * 0.76) / 2;
    shaft.castShadow = castShadow;
    group.add(shaft);

    const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.0, 4.0, 8), glassMat);
    cab.position.y = b.height * 0.76 + 2.0;
    cab.castShadow = castShadow;
    group.add(cab);

    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.5, 0.7, 8),
      mkSolid('twr_roof', 0x3b4248, 0.6, 0.5),
    );
    roof.position.y = b.height * 0.76 + 4.3;
    group.add(roof);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 6, 6),
      getSharedMat('twr_beacon', () => new THREE.MeshBasicMaterial({ color: 0xff4d4d })),
    );
    beacon.position.y = b.height * 0.76 + 5.6;
    group.add(beacon);
  } else if (b.kind === 'CHURCH') {
    const stoneMat = mkSolid('ch_stone', 0xd0c8b8, 0.86);
    const slateMat = mkSolid('ch_slate', 0x37424a, 0.62, 0.18);
    const nave = new THREE.Mesh(new THREE.BoxGeometry(w, 11.5, d), stoneMat);
    nave.position.y = 5.75;
    nave.castShadow = castShadow;
    nave.receiveShadow = castShadow;
    group.add(nave);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, 20.0, w * 0.54), stoneMat);
    tower.position.set(0, 10.0, -d * 0.25);
    tower.castShadow = castShadow;
    group.add(tower);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.38, 10.0, 4), slateMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, 20.0 + 5.0, -d * 0.25);
    spire.castShadow = castShadow;
    group.add(spire);
  } else if (b.kind === 'WAREHOUSE') {
    const wallMat = mkSolid('wh_wall', 0x6a7278, 0.7, 0.28);
    const roofMat = mkSolid('wh_roof', 0x424a50, 0.55, 0.42);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, b.height, d), wallMat);
    body.position.y = b.height / 2;
    body.castShadow = castShadow;
    body.receiveShadow = castShadow;
    group.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.85, d + 0.6), roofMat);
    roof.position.y = b.height + 0.4;
    group.add(roof);
  } else if (b.kind === 'SILO') {
    const metalMat = mkSolid('sl_metal', 0xa6b0b4, 0.34, 0.68);
    const segs = fastLambert ? 10 : 16;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(b.halfW * 0.86, b.halfW * 0.86, b.height, segs), metalMat);
    tank.position.y = b.height / 2;
    tank.castShadow = castShadow;
    tank.receiveShadow = castShadow;
    group.add(tank);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(b.halfW * 0.86, segs, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      metalMat,
    );
    dome.position.y = b.height;
    group.add(dome);
  } else {
    const timberMat = mkSolid('bn_timber', 0x7e4832, 0.86);
    const roofMat = mkSolid('bn_roof', 0x4a3e38, 0.8);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, b.height * 0.75, d), timberMat);
    body.position.y = (b.height * 0.75) / 2;
    body.castShadow = castShadow;
    body.receiveShadow = castShadow;
    group.add(body);
    const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.74, b.height * 0.48, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = b.height * 0.75 + (b.height * 0.48) / 2;
    group.add(roof);
  }

  return group;
}

function buildStaticParkedJet(x: number, z: number, yaw: number, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, groundHeightAt(x, z), z);
  g.rotation.y = yaw;
  const airframeMat = new THREE.MeshStandardMaterial({ color: 0x7a838a, roughness: 0.42, metalness: 0.55 });
  const canopyMat = new THREE.MeshPhysicalMaterial({ color: 0x1a2c38, roughness: 0.1, clearcoat: 1.0 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x26292c, roughness: 0.7, metalness: 0.4 });
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.88, 11.5, 10), airframeMat);
  fuse.rotation.x = Math.PI / 2;
  fuse.position.y = 1.65;
  fuse.castShadow = castShadow;
  g.add(fuse);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.8, 10), darkMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.65, 7.1);
  g.add(nose);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 2.2);
  wingShape.lineTo(5.4, -2.0);
  wingShape.lineTo(5.4, -3.2);
  wingShape.lineTo(0, -2.2);
  wingShape.lineTo(-5.4, -3.2);
  wingShape.lineTo(-5.4, -2.0);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
  });
  wingGeo.rotateX(Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, airframeMat);
  wings.position.set(0, 1.6, 0);
  wings.castShadow = castShadow;
  g.add(wings);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 2.8), canopyMat);
  canopy.position.set(0, 2.3, 3.2);
  g.add(canopy);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.5, 2.0), airframeMat);
  fin.position.set(0, 2.85, -4.4);
  g.add(fin);
  return g;
}

function buildNuclearCompound(x: number, z: number, castShadow: boolean): {
  group: THREE.Group;
  beaconMat: THREE.MeshBasicMaterial;
} {
  const g = new THREE.Group();
  g.position.set(x, groundHeightAt(x, z), z);

  const concMat = new THREE.MeshStandardMaterial({ color: 0x808589, roughness: 0.85 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x31363b, roughness: 0.5, metalness: 0.6 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(36, 0.8, 32), concMat);
  pad.position.y = 0.3;
  pad.receiveShadow = true;
  g.add(pad);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 9.2, 2.4, 8), concMat);
  collar.position.set(-4, 1.4, 0);
  collar.castShadow = castShadow;
  g.add(collar);

  const blastDoor = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 0.6, 8), darkMetal);
  blastDoor.position.set(-4, 2.55, 0);
  g.add(blastDoor);

  for (const offset of [
    [13, -8],
    [13, 8],
  ]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 6.8, 22, 14), concMat);
    tower.position.set(offset[0], 11, offset[1]);
    tower.castShadow = castShadow;
    g.add(tower);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.35, 6, 14), hazardMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(offset[0], 22, offset[1]);
    g.add(rim);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 16, 6), darkMetal);
  mast.position.set(-14, 8, -11);
  g.add(mast);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 10), beaconMat);
  beacon.position.set(-14, 16.4, -11);
  g.add(beacon);

  return { group: g, beaconMat };
}

function buildDockyardHarbor(x: number, z: number, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, Math.max(-0.3, groundHeightAt(x, z)), z);

  const concMat = new THREE.MeshStandardMaterial({ color: 0x767d84, roughness: 0.85 });
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.5 });
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.45 });

  // Extending concrete harbor piers
  for (const pz of [-16, 16]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(58, 2.2, 8.5), concMat);
    pier.position.set(12, 0.2, pz);
    pier.castShadow = castShadow;
    pier.receiveShadow = true;
    g.add(pier);

    // Gantry crane tower
    const leg = new THREE.Mesh(new THREE.BoxGeometry(2.2, 16, 2.2), craneMat);
    leg.position.set(18, 8.5, pz);
    leg.castShadow = castShadow;
    g.add(leg);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 1.6), craneMat);
    boom.position.set(24, 15.8, pz);
    boom.castShadow = castShadow;
    g.add(boom);
  }

  // Moored coastal patrol vessel at pier
  const boat = new THREE.Mesh(new THREE.BoxGeometry(24, 2.8, 5.2), hullMat);
  boat.position.set(16, -0.2, 0);
  boat.castShadow = castShadow;
  g.add(boat);

  return g;
}

export function buildWarshipGroup(navy: LinkedNavyUnit, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  g.position.set(navy.rtsX, -1.1, navy.rtsZ);
  g.rotation.y = navy.yaw;

  const isPlayer = navy.side === 'PLAYER';
  const hullMat = new THREE.MeshStandardMaterial({
    color: navy.isSubmarine ? 0x1e252d : isPlayer ? 0x4a5b6e : 0x5c4749,
    roughness: 0.52,
    metalness: 0.55,
  });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x2b323a, roughness: 0.72 });
  const wakeMat = new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.45 });

  if (navy.isSubmarine) {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(2.4, 22, 6, 10), hullMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.2;
    g.add(body);
    const sail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.6, 5.2), hullMat);
    sail.position.set(0, 2.4, 2);
    sail.castShadow = castShadow;
    g.add(sail);
  } else {
    const scale =
      navy.flagshipClass === 'Carrier'
        ? 1.55
        : navy.flagshipClass === 'Cruiser'
          ? 1.25
          : navy.flagshipClass === 'Destroyer'
            ? 1.05
            : 0.88;
    const len = 32 * scale;
    const beam = (navy.flagshipClass === 'Carrier' ? 9.5 : 5.4) * scale;

    const hull = new THREE.Mesh(new THREE.BoxGeometry(beam, 3.8 * scale, len), hullMat);
    hull.position.y = 1.1 * scale;
    hull.castShadow = castShadow;
    hull.receiveShadow = true;
    g.add(hull);

    const bow = new THREE.Mesh(new THREE.ConeGeometry(beam * 0.52, 9 * scale, 4), hullMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1, 0.7, 1);
    bow.position.set(0, 1.1 * scale, len * 0.5 + 3.2 * scale);
    g.add(bow);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.94, 0.45, len * 0.95), deckMat);
    deck.position.y = 3.1 * scale;
    g.add(deck);

    const island = new THREE.Mesh(
      new THREE.BoxGeometry(beam * 0.44, 5.4 * scale, len * 0.28),
      hullMat,
    );
    island.position.set(navy.flagshipClass === 'Carrier' ? beam * 0.26 : 0, 5.5 * scale, -len * 0.08);
    island.castShadow = castShadow;
    g.add(island);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, 6.2 * scale, 6), deckMat);
    mast.position.set(island.position.x, 9.2 * scale, island.position.z);
    g.add(mast);

    const wake = new THREE.Mesh(new THREE.PlaneGeometry(beam * 1.15, len * 0.65), wakeMat);
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, -0.05, -len * 0.75);
    g.add(wake);
  }

  return g;
}

function buildArmyInstallation(
  x: number,
  z: number,
  yaw: number,
  colorRgb: [number, number, number],
  labelKind: 'PLAYER' | 'AI' | 'USA',
  castShadow: boolean,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, groundHeightAt(x, z), z);
  g.rotation.y = yaw;

  const nationHex = new THREE.Color(colorRgb[0] / 255, colorRgb[1] / 255, colorRgb[2] / 255);
  const sandbagMat = new THREE.MeshStandardMaterial({ color: 0x9b8967, roughness: 0.92 });
  const tentMat = new THREE.MeshStandardMaterial({
    color: labelKind === 'USA' ? 0x4b583e : labelKind === 'PLAYER' ? 0x3d4d35 : 0x514738,
    roughness: 0.85,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x4b5359, roughness: 0.45, metalness: 0.6 });
  const flagMat = new THREE.MeshBasicMaterial({
    color: labelKind === 'USA' ? 0x2563eb : nationHex,
    side: THREE.DoubleSide,
  });

  for (const [bx, bz, bw, bd] of [
    [0, -11, 20, 1.8],
    [0, 11, 20, 1.8],
    [-10, 0, 1.8, 22],
    [10, 0, 1.8, 22],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, 2.0, bd), sandbagMat);
    wall.position.set(bx, 1.0, bz);
    wall.castShadow = castShadow;
    wall.receiveShadow = true;
    g.add(wall);
  }

  const bunker = new THREE.Mesh(new THREE.BoxGeometry(9.5, 4.2, 7.2), tentMat);
  bunker.position.set(-2.5, 2.1, -2.5);
  bunker.castShadow = castShadow;
  bunker.receiveShadow = true;
  g.add(bunker);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 9.5, 6), metalMat);
  mast.position.set(4.5, 4.75, -3.5);
  g.add(mast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2.0, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), metalMat);
  dish.position.set(4.5, 9.2, -3.5);
  dish.rotation.x = Math.PI * 0.72;
  g.add(dish);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 11, 6), metalMat);
  pole.position.set(5.5, 5.5, 5.5);
  g.add(pole);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.12), flagMat);
  banner.position.set(7.6, 9.6, 5.5);
  g.add(banner);

  if (labelKind === 'USA') {
    const redStripe = new THREE.Mesh(
      new THREE.BoxGeometry(4.25, 0.65, 0.16),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    redStripe.position.set(7.6, 8.9, 5.5);
    g.add(redStripe);

    const heliPad = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 0.25, 16),
      new THREE.MeshStandardMaterial({ color: 0x3b4044, roughness: 0.8 }),
    );
    heliPad.position.set(22, 0.15, 0);
    g.add(heliPad);

    const hBar = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 0.3, 1.1),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    hBar.position.set(22, 0.3, 0);
    g.add(hBar);
  }

  return g;
}

function buildBorderRepairCrew(x: number, z: number, castShadow: boolean): {
  group: THREE.Group;
  sparkMesh: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
  engineers: THREE.Group[];
} {
  const g = new THREE.Group();
  g.position.set(x, groundHeightAt(x, z), z);

  const concMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
  const truckMat = new THREE.MeshStandardMaterial({ color: 0x4b5a3c, roughness: 0.72 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.45 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  for (const bz of [-8, 8]) {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 5.5), concMat);
    barrier.position.set(0, 0.9, bz);
    barrier.castShadow = castShadow;
    g.add(barrier);
  }

  const truckBody = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.8, 3.1), truckMat);
  truckBody.position.set(-4.5, 1.7, 0);
  truckBody.castShadow = castShadow;
  g.add(truckBody);

  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), beaconMat);
  strobe.position.set(-2.0, 3.4, 0);
  g.add(strobe);

  const engineers: THREE.Group[] = [];
  for (const [ex, ez, rot] of [
    [-0.4, -2.5, 0.4],
    [0.8, 2.2, -0.6],
  ]) {
    const man = new THREE.Group();
    man.position.set(ex, 0, ez);
    man.rotation.y = rot;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.5, 8), vestMat);
    torso.position.y = 1.25;
    man.add(torso);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 }),
    );
    head.position.y = 2.25;
    man.add(head);
    g.add(man);
    engineers.push(man);
  }

  const sparkMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.65, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff3a0 }),
  );
  sparkMesh.position.set(0.1, 1.5, -1.6);
  g.add(sparkMesh);

  return { group: g, sparkMesh, beaconMat, engineers };
}

function buildBridge(x: number, z: number, width: number, length: number, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8d8f88, roughness: 0.86, metalness: 0.06 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x323539, roughness: 0.9 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x596066, roughness: 0.45, metalness: 0.6 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(length, 1.35, width), concreteMat);
  deck.position.y = 0.05;
  deck.receiveShadow = true;
  deck.castShadow = castShadow;
  g.add(deck);

  const roadTop = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, width - 1.6), asphaltMat);
  roadTop.position.y = 0.74;
  roadTop.receiveShadow = true;
  g.add(roadTop);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 1.0, 0.45), railMat);
    rail.position.set(0, 1.15, side * (width * 0.5 - 0.35));
    g.add(rail);
  }

  for (const px of [-length * 0.28, length * 0.28]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.5, width * 0.82), concreteMat);
    pier.position.set(px, -2.6, 0);
    g.add(pier);
  }

  return g;
}

const DEFAULT_PROFILE: TacticalEnvironmentProfile = {
  biome: 'plains',
  landmarks: {
    hasAirport: true,
    hasNuclearSite: true,
    hasCity: true,
    hasVillage: true,
    hasDockyard: false,
    hasCoastline: false,
    hasBorderLine: true,
    hasTroops: true,
    hasRepairCrew: true,
    hasPatrolPlanes: true,
    hasUsaBase: true,
  },
  playerFaction: 'NATO',
  playerColorRgb: [56, 189, 248],
  enemyColorRgb: [239, 68, 68],
  isAtWar: true,
  playerAnchor: { x: -340, z: 0, yaw: Math.PI * 0.5 },
  enemyAnchor: { x: 340, z: 0, yaw: -Math.PI * 0.5 },
  sunPhase: 0.36,
  dayNightEnabled: true,
  playerHasPresence: true,
  usaHasPresence: true,
};

export function buildBattlefieldEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  sunDir: THREE.Vector3,
  isSoftwareGl = false,
  profile: TacticalEnvironmentProfile = DEFAULT_PROFILE,
  budgets?: ResolvedRenderBudgets,
): BattlefieldEnvironmentHandle {
  const disposables: { dispose: () => void }[] = [];
  const useFastLambert = budgets?.shaderQuality === 'fast_lambert' || isSoftwareGl;
  const allowShadows = budgets ? budgets.rtsShadowsEnabled : !isSoftwareGl;
  const bldgMatCache = new Map<string, THREE.Material>();

  currentBiome = profile.biome;
  currentLandmarks = profile.landmarks;
  currentWaterGrid = profile.waterGrid && profile.waterGrid.length === GRID_COLS * GRID_ROWS ? profile.waterGrid : null;
  currentWaterMaskCols = profile.waterMaskCols ?? 0;
  currentWaterMaskRows = profile.waterMaskRows ?? 0;
  currentWaterMask =
    profile.waterMask &&
    currentWaterMaskCols > 0 &&
    currentWaterMaskRows > 0 &&
    profile.waterMask.length === currentWaterMaskCols * currentWaterMaskRows
      ? profile.waterMask
      : null;
  currentBiomeGrid = profile.biomeGrid && profile.biomeGrid.length === GRID_COLS * GRID_ROWS ? profile.biomeGrid : null;
  currentCountryIdGrid =
    profile.sampledCountryIdGrid && profile.sampledCountryIdGrid.length === GRID_COLS * GRID_ROWS
      ? profile.sampledCountryIdGrid
      : null;
  currentLinkedBorders = profile.linkedBorders ?? null;
  const activeMask = currentWaterMask ?? currentWaterGrid;
  currentSeaRatio = activeMask
    ? activeMask.reduce((acc, v) => acc + (v === 1 ? 1 : 0), 0) / activeMask.length
    : 0;
  // In GS-linked coastal theaters, let the real sea coastline define water instead of drawing an arbitrary N-S river
  currentHasRiver = !profile.linkedLandmarks || (!profile.landmarks.hasCoastline && currentSeaRatio < 0.06);

  if (currentBiomeGrid) {
    const derivedForests: ForestZone[] = [];
    const cellW = (MAP_HALF_W * 2) / GRID_COLS;
    const cellH = (MAP_HALF_H * 2) / GRID_ROWS;
    // Stride across GS biomeGrid to form real clustered woods strictly on forest cells
    for (let r = 1; r < GRID_ROWS - 1; r += 3) {
      for (let c = 1; c < GRID_COLS - 1; c += 3) {
        const idx = r * GRID_COLS + c;
        if (currentBiomeGrid[idx] !== 'forest') continue;
        if (currentWaterGrid && currentWaterGrid[idx] === 1) continue;
        const fx = -MAP_HALF_W + (c + 0.5) * cellW + Math.sin(r * 7.1 + c * 3.3) * 14;
        const fz = -MAP_HALF_H + (r + 0.5) * cellH + Math.cos(r * 4.7 + c * 5.9) * 14;
        if (isInSeaWater(fx, fz)) continue;
        derivedForests.push({ x: fx, z: fz, radius: 46, density: 58 });
      }
    }
    if (derivedForests.length > 0) {
      currentForestZones = derivedForests.slice(0, 28);
    } else if (profile.biome === 'desert') {
      currentForestZones = BASE_FOREST_ZONES.filter((fz, idx) => idx % 5 === 0 && !isInSeaWater(fz.x, fz.z));
    } else {
      currentForestZones = BASE_FOREST_ZONES.filter((fz, idx) => idx % 3 === 0 && !isInSeaWater(fz.x, fz.z));
    }
  } else {
    currentForestZones =
      profile.biome === 'forest'
        ? [...BASE_FOREST_ZONES, ...DENSE_FOREST_EXTRA_ZONES]
        : profile.biome === 'desert'
          ? BASE_FOREST_ZONES.filter((_, idx) => idx % 3 === 0)
          : profile.biome === 'plains'
            ? BASE_FOREST_ZONES.filter((_, idx) => idx % 2 === 0)
            : BASE_FOREST_ZONES;
  }

  if (profile.linkedLandmarks) {
    const built = buildBuildingsForLinkedLandmarks(profile.linkedLandmarks);
    currentBuildings = built.buildings;
    currentUrbanZones = built.urbanZones;
    currentAirfieldZones = built.airfieldZones;
    currentFlattenPads = built.flattenPads;

    // Connect nearby land landmarks with Minimum Spanning Tree highway segments (avoiding sea water crossings)
    const roadSegs: RoadSegment[] = [];
    const anchors = profile.linkedLandmarks
      .filter((lm) => !isInSeaWater(lm.rtsX, lm.rtsZ))
      .slice(0, 12);
    if (anchors.length >= 2) {
      const visited = new Uint8Array(anchors.length);
      visited[0] = 1;
      for (let edgeCount = 0; edgeCount < anchors.length - 1; edgeCount++) {
        let bestI = -1;
        let bestJ = -1;
        let bestCost = Infinity;
        for (let i = 0; i < anchors.length; i++) {
          if (!visited[i]) continue;
          for (let j = 0; j < anchors.length; j++) {
            if (visited[j]) continue;
            const d = Math.hypot(anchors[j].rtsX - anchors[i].rtsX, anchors[j].rtsZ - anchors[i].rtsZ);
            const midX = (anchors[i].rtsX + anchors[j].rtsX) * 0.5;
            const midZ = (anchors[i].rtsZ + anchors[j].rtsZ) * 0.5;
            const crossesSea =
              isInSeaWater(midX, midZ) ||
              isInSeaWater((anchors[i].rtsX + midX) * 0.5, (anchors[i].rtsZ + midZ) * 0.5) ||
              isInSeaWater((anchors[j].rtsX + midX) * 0.5, (anchors[j].rtsZ + midZ) * 0.5);
            const cost = crossesSea ? d * 4.5 + 1200 : d;
            if (cost < bestCost) {
              bestCost = cost;
              bestI = i;
              bestJ = j;
            }
          }
        }
        if (bestI >= 0 && bestJ >= 0) {
          visited[bestJ] = 1;
          if (bestCost < 1200) {
            roadSegs.push({
              x1: anchors[bestI].rtsX,
              z1: anchors[bestI].rtsZ,
              x2: anchors[bestJ].rtsX,
              z2: anchors[bestJ].rtsZ,
              halfW: 5.5,
            });
          }
        }
      }
    } else if (currentSeaRatio < 0.85) {
      roadSegs.push({ x1: -620, z1: 0, x2: 620, z2: 0, halfW: 6.2 });
    }
    currentRoadSegments = roadSegs;
  } else {
    const activeBuildings: BuildingFootprint[] = [];
    if (profile.landmarks.hasCity) activeBuildings.push(...DEFAULT_CITY_BUILDINGS);
    if (profile.landmarks.hasAirport) activeBuildings.push(...DEFAULT_AIRPORT_BUILDINGS);
    if (profile.landmarks.hasVillage) activeBuildings.push(...DEFAULT_VILLAGE_BUILDINGS);
    if (profile.landmarks.hasNuclearSite) activeBuildings.push(...DEFAULT_NUCLEAR_BUILDINGS);
    currentBuildings = activeBuildings;
    currentAirfieldZones = profile.landmarks.hasAirport ? [{ x: -314, z: -280, halfW: 148, halfD: 68 }] : [];
    currentUrbanZones = [
      ...(profile.landmarks.hasCity ? [{ x: -66, z: 0, halfW: 110, halfD: 136 }] : []),
      ...(profile.landmarks.hasVillage
        ? [
            { x: -435, z: 222, halfW: 49, halfD: 48 },
            { x: 439, z: -199, halfW: 51, halfD: 47 },
            { x: 411, z: 250, halfW: 51, halfD: 46 },
          ]
        : []),
    ];
    currentFlattenPads = [
      ...(profile.landmarks.hasCity ? [{ x: -65, z: 0, rad: 140 }] : []),
      ...(profile.landmarks.hasAirport ? [{ x: -314, z: -280, rad: 140 }] : []),
      ...(profile.landmarks.hasNuclearSite ? [{ x: 310, z: -270, rad: 92 }] : []),
      ...(profile.landmarks.hasUsaBase ? [{ x: -495, z: 335, rad: 68 }] : []),
    ];
    currentRoadSegments = [];
  }

  // 0. Atmospheric Sky Dome
  const sky = buildSkyDome(sunDir);
  scene.add(sky.mesh);
  disposables.push(sky.geo, sky.mat);

  // 1. Displaced Biome-Accurate & Coastal Ground Terrain Mesh
  const segX = budgets?.rtsModelLod === 'ultra_low' ? 72 : budgets?.rtsModelLod === 'low' ? 112 : 160;
  const segZ = budgets?.rtsModelLod === 'ultra_low' ? 54 : budgets?.rtsModelLod === 'low' ? 84 : 120;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_HALF_W * 2, WORLD_HALF_H * 2, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();

  const groundTex = createGroundTexture(renderer, profile, currentForestZones, budgets);
  const terrainMat = useFastLambert
    ? new THREE.MeshLambertMaterial({ map: groundTex })
    : new THREE.MeshStandardMaterial({
        map: groundTex,
        roughness: 0.94,
        metalness: 0.02,
      });
  const groundMesh = new THREE.Mesh(terrainGeo, terrainMat);
  groundMesh.receiveShadow = allowShadows;
  scene.add(groundMesh);
  disposables.push(terrainGeo, groundTex, terrainMat);

  // 2. Real Ocean / Coastal Water Plane + Optional Inland River Channel
  const waterMat = useFastLambert
    ? new THREE.MeshLambertMaterial({
        color: 0x22536b,
        transparent: true,
        opacity: 0.9,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0x22536b,
        roughness: 0.14,
        metalness: 0.18,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
        transparent: true,
        opacity: 0.92,
      });
  if ((currentWaterMask || currentWaterGrid) && currentSeaRatio > 0.002) {
    const seaGeo = new THREE.PlaneGeometry(WORLD_HALF_W * 2, WORLD_HALF_H * 2, 1, 1);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMesh = new THREE.Mesh(seaGeo, waterMat);
    seaMesh.position.y = -1.3;
    seaMesh.receiveShadow = allowShadows;
    scene.add(seaMesh);
    disposables.push(seaGeo);
  }
  if (currentHasRiver) {
    const waterGeo = new THREE.PlaneGeometry(92, WORLD_HALF_H * 2, 1, 128);
    waterGeo.rotateX(-Math.PI / 2);
    const wPos = waterGeo.attributes.position;
    for (let i = 0; i < wPos.count; i++) {
      const lx = wPos.getX(i);
      const lz = wPos.getZ(i);
      wPos.setX(i, lx + riverCenterX(lz));
    }
    waterGeo.computeVertexNormals();
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -1.25;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);
    disposables.push(waterGeo);

    for (let i = 0; i < BRIDGE_ZS.length; i++) {
      const bz = BRIDGE_ZS[i];
      const bw = i === 1 ? 14.4 : 11.4;
      scene.add(buildBridge(riverCenterX(bz), bz, bw, 44, !isSoftwareGl));
    }
  }
  disposables.push(waterMat);

  // 3. Projected GS Landmarks (Airports, Nuclear Silos, Naval Dockyards) OR Standalone Skirmish Defaults
  const runwayLightMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  disposables.push(runwayLightMat);

  const nuclearBeacons: THREE.MeshBasicMaterial[] = [];
  const gatedSites: Array<{ obj: THREE.Object3D; x: number; z: number; alwaysVisible: boolean }> = [];

  if (profile.linkedLandmarks) {
    for (const lm of profile.linkedLandmarks) {
      const cx = THREE.MathUtils.clamp(lm.rtsX, -MAP_HALF_W + 90, MAP_HALF_W - 90);
      const cz = THREE.MathUtils.clamp(lm.rtsZ, -MAP_HALF_H + 80, MAP_HALF_H - 80);

      if (lm.kind === 'AIRPORT' && !isInSeaWater(cx, cz)) {
        const group = new THREE.Group();
        const lightGeo = new THREE.SphereGeometry(0.45, 6, 6);
        const rwyLights = new THREE.InstancedMesh(lightGeo, runwayLightMat, 24);
        const rDummy = new THREE.Object3D();
        let lIdx = 0;
        for (let lx = cx - 115; lx <= cx + 115; lx += 22) {
          for (const lz of [cz - 24, cz + 2]) {
            if (lIdx < 24) {
              rDummy.position.set(lx, groundHeightAt(lx, lz) + 0.45, lz);
              rDummy.updateMatrix();
              rwyLights.setMatrixAt(lIdx++, rDummy.matrix);
            }
          }
        }
        rwyLights.count = lIdx;
        rwyLights.instanceMatrix.needsUpdate = true;
        rwyLights.computeBoundingSphere();
        group.add(rwyLights);
        group.add(buildStaticParkedJet(cx - 56, cz + 15, 0.25, !isSoftwareGl));
        group.add(buildStaticParkedJet(cx + 8, cz + 15, 0.18, !isSoftwareGl));
        disposables.push(lightGeo);
        scene.add(group);
        gatedSites.push({ obj: group, x: cx, z: cz, alwaysVisible: lm.faction === profile.playerFaction });
      } else if (lm.kind === 'NUCLEAR' && !isInSeaWater(cx, cz)) {
        const nuc = buildNuclearCompound(cx, cz, !isSoftwareGl);
        scene.add(nuc.group);
        nuclearBeacons.push(nuc.beaconMat);
        disposables.push(nuc.beaconMat);
        gatedSites.push({ obj: nuc.group, x: cx, z: cz, alwaysVisible: lm.faction === profile.playerFaction });
      } else if (lm.kind === 'DOCKYARD') {
        const dock = buildDockyardHarbor(cx, cz, !isSoftwareGl);
        scene.add(dock);
        gatedSites.push({ obj: dock, x: cx, z: cz, alwaysVisible: lm.faction === profile.playerFaction });
      } else if (lm.kind === 'BASE' && !lm.isUsaInstallation && !isInSeaWater(cx, cz)) {
        const baseMesh = buildArmyInstallation(
          cx,
          cz,
          0.35,
          lm.colorRgb,
          lm.faction === profile.playerFaction ? 'PLAYER' : 'AI',
          !isSoftwareGl,
        );
        scene.add(baseMesh);
        gatedSites.push({ obj: baseMesh, x: cx, z: cz, alwaysVisible: lm.faction === profile.playerFaction });
      }
    }
  } else {
    if (profile.landmarks.hasAirport) {
      const lightGeo = new THREE.SphereGeometry(0.5, 6, 6);
      const rwyLights = new THREE.InstancedMesh(lightGeo, runwayLightMat, 44);
      const rDummy = new THREE.Object3D();
      let lIdx = 0;
      for (let lx = -444; lx <= -190; lx += 24) {
        for (const lz of [-319, -289]) {
          if (lIdx < 44) {
            rDummy.position.set(lx, groundHeightAt(lx, lz) + 0.45, lz);
            rDummy.updateMatrix();
            rwyLights.setMatrixAt(lIdx++, rDummy.matrix);
          }
        }
      }
      rwyLights.count = lIdx;
      rwyLights.instanceMatrix.needsUpdate = true;
      rwyLights.computeBoundingSphere();
      scene.add(rwyLights);
      disposables.push(lightGeo);

      scene.add(buildStaticParkedJet(-400, -256, 0.28, !isSoftwareGl));
      scene.add(buildStaticParkedJet(-342, -256, 0.18, !isSoftwareGl));
      scene.add(buildStaticParkedJet(-284, -256, 0.22, !isSoftwareGl));
    }

    if (profile.landmarks.hasNuclearSite) {
      const nuc = buildNuclearCompound(310, -270, !isSoftwareGl);
      scene.add(nuc.group);
      nuclearBeacons.push(nuc.beaconMat);
      disposables.push(nuc.beaconMat);
    }
  }

  // 4. Projected GS Naval Fleets & Submarines in Sea Lanes (skipped here when WarnoEngine manages live SimShips)
  const navyHandles: Array<{ group: THREE.Group; baseY: number; phase: number; x: number; z: number; isPlayer: boolean }> = [];
  if (profile.linkedNavies && !profile.manageNaviesExternally) {
    profile.linkedNavies.forEach((nv, idx) => {
      const shipGroup = buildWarshipGroup(nv, !isSoftwareGl);
      scene.add(shipGroup);
      navyHandles.push({
        group: shipGroup,
        baseY: -1.1,
        phase: idx * 1.3,
        x: nv.rtsX,
        z: nv.rtsZ,
        isPlayer: nv.side === 'PLAYER',
      });
    });
  }

  // 5. Army Installations — strictly gated by actual ownership/presence! (NO phantom US base in Ukraine!)
  if (profile.playerHasPresence !== false) {
    const playerFobX = THREE.MathUtils.clamp(profile.playerAnchor.x * 0.72, -520, 520);
    const playerFobZ = THREE.MathUtils.clamp(profile.playerAnchor.z * 0.72, -360, 360);
    if (!isInSeaWater(playerFobX, playerFobZ)) {
      scene.add(
        buildArmyInstallation(
          playerFobX,
          playerFobZ,
          profile.playerAnchor.yaw,
          profile.playerColorRgb,
          'PLAYER',
          !isSoftwareGl,
        ),
      );
    }
  }

  if (profile.isAtWar) {
    const enemyFobX = THREE.MathUtils.clamp(profile.enemyAnchor.x * 0.72, -520, 520);
    const enemyFobZ = THREE.MathUtils.clamp(profile.enemyAnchor.z * 0.72, -360, 360);
    if (!isInSeaWater(enemyFobX, enemyFobZ)) {
      const enemyFob = buildArmyInstallation(
        enemyFobX,
        enemyFobZ,
        profile.enemyAnchor.yaw,
        profile.enemyColorRgb,
        'AI',
        !isSoftwareGl,
      );
      scene.add(enemyFob);
      gatedSites.push({ obj: enemyFob, x: enemyFobX, z: enemyFobZ, alwaysVisible: false });
    }
  } else if (profile.localOwnerPresence && !isInSeaWater(profile.localOwnerPresence.anchorX, profile.localOwnerPresence.anchorZ)) {
    const loc = profile.localOwnerPresence;
    const localFob = buildArmyInstallation(
      loc.anchorX,
      loc.anchorZ,
      loc.yaw,
      loc.colorRgb,
      'AI',
      !isSoftwareGl,
    );
    scene.add(localFob);
    gatedSites.push({ obj: localFob, x: loc.anchorX, z: loc.anchorZ, alwaysVisible: false });
  }

  if (profile.usaHasPresence === true) {
    const usaLm = profile.linkedLandmarks?.find((l) => l.isUsaInstallation);
    const ux = usaLm ? usaLm.rtsX : -495;
    const uz = usaLm ? usaLm.rtsZ : 335;
    if (!isInSeaWater(ux, uz)) {
      const usaMesh = buildArmyInstallation(ux, uz, 0.35, [37, 99, 235], 'USA', !isSoftwareGl);
      scene.add(usaMesh);
      gatedSites.push({
        obj: usaMesh,
        x: ux,
        z: uz,
        alwaysVisible: usaLm ? usaLm.faction === profile.playerFaction : true,
      });
    }
  }

  // 6. Border Repair Crew (only when border is present & scouted / active)
  let repairCrew: ReturnType<typeof buildBorderRepairCrew> | null = null;
  if (profile.landmarks.hasRepairCrew && currentSeaRatio < 0.7) {
    const rx = currentHasRiver ? riverCenterX(18) - 24 : 18;
    const rz = 18;
    if (!isInSeaWater(rx, rz)) {
      repairCrew = buildBorderRepairCrew(rx, rz, !isSoftwareGl);
      scene.add(repairCrew.group);
      disposables.push(repairCrew.beaconMat);
      gatedSites.push({ obj: repairCrew.group, x: rx, z: rz, alwaysVisible: false });
    }
  }

  // 7. Cities, Villages, Towers, Barns & Silos
  const wallTex = createWindowFacadeTexture();
  const nightGlowMat = useFastLambert
    ? new THREE.MeshBasicMaterial({ color: 0xffd27a })
    : new THREE.MeshStandardMaterial({
        color: 0xffd27a,
        emissive: 0xffb347,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      });
  disposables.push(wallTex, nightGlowMat);

  const windowBuildings: THREE.Mesh[] = [];
  for (const b of currentBuildings) {
    const comp = buildCompositeBuilding(b, wallTex, allowShadows, nightGlowMat, bldgMatCache, useFastLambert);
    if (!useFastLambert) {
      comp.traverse((obj) => {
        if ((obj as THREE.Mesh).userData?.isWindowEmissive) {
          windowBuildings.push(obj as THREE.Mesh);
        }
      });
    }
    scene.add(comp);
  }

  // 8. Biome Multi-Tiered Pine & Oak Forests (Instanced & Hardware-Scaled)
  let totalTrees = 0;
  for (const f of currentForestZones) totalTrees += f.density;
  totalTrees = Math.max(12, Math.min(totalTrees, budgets?.rtsMaxTrees ?? totalTrees));

  const treeSegs = budgets?.rtsModelLod === 'ultra_low' ? 5 : 8;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.52, 4.4, treeSegs);
  trunkGeo.translate(0, 2.2, 0);
  const trunkMat = useFastLambert
    ? new THREE.MeshLambertMaterial({ color: 0x4b3828 })
    : new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.95 });

  const pineBotGeo = new THREE.ConeGeometry(2.8, 4.3, treeSegs);
  pineBotGeo.translate(0, 4.3, 0);
  const pineMidGeo = new THREE.ConeGeometry(2.2, 4.0, treeSegs);
  pineMidGeo.translate(0, 6.6, 0);
  const pineTopGeo = new THREE.ConeGeometry(1.45, 3.6, treeSegs);
  pineTopGeo.translate(0, 8.8, 0);
  const pineMat = useFastLambert
    ? new THREE.MeshLambertMaterial({ color: 0xffffff })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, flatShading: true });

  const oakDetail = budgets?.rtsModelLod === 'ultra_low' ? 0 : 1;
  const oakMainGeo = new THREE.IcosahedronGeometry(2.35, oakDetail);
  oakMainGeo.translate(0, 5.6, 0);
  const oakSideGeo = new THREE.IcosahedronGeometry(1.6, oakDetail);
  oakSideGeo.translate(1.35, 4.8, 0.55);
  const oakTopGeo = new THREE.IcosahedronGeometry(1.55, oakDetail);
  oakTopGeo.translate(-0.85, 6.7, -0.5);
  const oakMat = useFastLambert
    ? new THREE.MeshLambertMaterial({ color: 0xffffff })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true });

  const pineMax = Math.max(4, Math.ceil(totalTrees * 0.62));
  const oakMax = Math.max(4, totalTrees - pineMax);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, totalTrees);
  const pineBotInst = new THREE.InstancedMesh(pineBotGeo, pineMat, pineMax);
  const pineMidInst = new THREE.InstancedMesh(pineMidGeo, pineMat, pineMax);
  const pineTopInst = new THREE.InstancedMesh(pineTopGeo, pineMat, pineMax);
  const oakMainInst = new THREE.InstancedMesh(oakMainGeo, oakMat, oakMax);
  const oakSideInst = new THREE.InstancedMesh(oakSideGeo, oakMat, oakMax);
  const oakTopInst = new THREE.InstancedMesh(oakTopGeo, oakMat, oakMax);

  for (const m of [
    trunkInst,
    pineBotInst,
    pineMidInst,
    pineTopInst,
    oakMainInst,
    oakSideInst,
    oakTopInst,
  ]) {
    m.castShadow = allowShadows;
    m.receiveShadow = allowShadows;
  }

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const tintBright = new THREE.Color();
  let tIdx = 0;
  let pIdx = 0;
  let oIdx = 0;
  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (const fz of currentForestZones) {
    for (let i = 0; i < fz.density; i++) {
      if (tIdx >= totalTrees) break;
      const ang = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * fz.radius;
      const tx = fz.x + Math.cos(ang) * dist;
      const tz = fz.z + Math.sin(ang) * dist;
      if (
        isInSeaWater(tx, tz) ||
        isOnRoad(tx, tz) ||
        isInRiverWater(tx, tz) ||
        isOnAirfield(tx, tz) ||
        isInUrbanArea(tx, tz)
      ) {
        continue;
      }

      const ty = groundHeightAt(tx, tz);
      if (ty < -0.1) continue;
      const scale = 0.88 + rand() * 0.45;
      dummy.position.set(tx, ty, tz);
      dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
      dummy.scale.set(scale, scale * (0.9 + rand() * 0.25), scale);
      dummy.updateMatrix();

      trunkInst.setMatrixAt(tIdx++, dummy.matrix);
      if (tIdx % 3 !== 0 && pIdx < pineMax) {
        pineBotInst.setMatrixAt(pIdx, dummy.matrix);
        pineMidInst.setMatrixAt(pIdx, dummy.matrix);
        pineTopInst.setMatrixAt(pIdx, dummy.matrix);
        if (profile.biome === 'tundra') {
          tint.setHSL(0.38, 0.22, 0.25 + rand() * 0.14);
        } else {
          tint.setHSL(0.28 + rand() * 0.04, 0.36 + rand() * 0.1, 0.21 + rand() * 0.08);
        }
        tintBright.copy(tint).offsetHSL(0.01, 0.04, 0.05);
        pineBotInst.setColorAt(pIdx, tint);
        pineMidInst.setColorAt(pIdx, tint);
        pineTopInst.setColorAt(pIdx, tintBright);
        pIdx++;
      } else if (oIdx < oakMax) {
        oakMainInst.setMatrixAt(oIdx, dummy.matrix);
        oakSideInst.setMatrixAt(oIdx, dummy.matrix);
        oakTopInst.setMatrixAt(oIdx, dummy.matrix);
        if (profile.biome === 'desert') {
          tint.setHSL(0.18 + rand() * 0.05, 0.32, 0.28 + rand() * 0.08);
        } else {
          tint.setHSL(0.22 + rand() * 0.09, 0.38 + rand() * 0.12, 0.27 + rand() * 0.09);
        }
        tintBright.copy(tint).offsetHSL(-0.02, 0.05, 0.06);
        oakMainInst.setColorAt(oIdx, tint);
        oakSideInst.setColorAt(oIdx, tint);
        oakTopInst.setColorAt(oIdx, tintBright);
        oIdx++;
      }
    }
  }

  trunkInst.count = tIdx;
  pineBotInst.count = pIdx;
  pineMidInst.count = pIdx;
  pineTopInst.count = pIdx;
  oakMainInst.count = oIdx;
  oakSideInst.count = oIdx;
  oakTopInst.count = oIdx;

  for (const m of [
    trunkInst,
    pineBotInst,
    pineMidInst,
    pineTopInst,
    oakMainInst,
    oakSideInst,
    oakTopInst,
  ]) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    scene.add(m);
  }

  // 9. Countryside Field Boulders & Coastal Rocks
  const maxRocks = budgets?.rtsMaxRocks ?? 90;
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
  const rockMat = useFastLambert
    ? new THREE.MeshLambertMaterial({ color: profile.biome === 'desert' ? 0x9b825d : 0x777974 })
    : new THREE.MeshStandardMaterial({
        color: profile.biome === 'desert' ? 0x9b825d : 0x777974,
        roughness: 0.92,
        flatShading: true,
      });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, maxRocks));
  let rIdx = 0;
  for (let i = 0; i < maxRocks; i++) {
    const rx = (rand() - 0.5) * (MAP_HALF_W * 1.9);
    const rz = (rand() - 0.5) * (MAP_HALF_H * 1.9);
    if (isInSeaWater(rx, rz) || isOnRoad(rx, rz) || isOnAirfield(rx, rz) || isInUrbanArea(rx, rz)) continue;
    const ry = groundHeightAt(rx, rz);
    if (ry < -0.1) continue;
    dummy.position.set(rx, ry + 0.15, rz);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    const rs = 0.65 + rand() * 1.1;
    dummy.scale.set(rs * 1.3, rs * 0.7, rs);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rIdx++, dummy.matrix);
  }
  rockInst.count = rIdx;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // 10. Patrolling Aircraft over Scouted Airfields / Active Theaters
  const patrolPlanes: Array<{ group: THREE.Group; cx: number; cz: number; rx: number; rz: number; alt: number; speed: number; phase: number }> = [];
  if (profile.landmarks.hasPatrolPlanes && budgets?.rtsModelLod !== 'ultra_low') {
    const airAnchor = currentAirfieldZones[0] ?? { x: -120, z: -60 };
    const planeCount = profile.landmarks.hasAirport ? 3 : 1;
    for (let i = 0; i < planeCount; i++) {
      const plane = buildStaticParkedJet(0, 0, 0, false);
      plane.scale.setScalar(0.85);
      scene.add(plane);
      patrolPlanes.push({
        group: plane,
        cx: airAnchor.x + i * 75,
        cz: airAnchor.z + i * 45,
        rx: 220 + i * 50,
        rz: 150 + i * 35,
        alt: 64 + i * 11,
        speed: 0.19 + i * 0.04,
        phase: i * 2.1,
      });
    }
  }

  // 11. Subtle Non-Obtrusive High-Altitude Drifting Clouds
  const maxClouds = budgets?.rtsMaxCloudPuffs ?? 12;
  const cloudGeo = new THREE.SphereGeometry(1, 8, 6);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const cloudPuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; y: number; speed: number }> = [];
  for (let i = 0; i < maxClouds; i++) {
    const puff = new THREE.Mesh(cloudGeo, cloudMat);
    const bx = ((i % 4) - 1.5) * 340 + (rand() - 0.5) * 90;
    const bz = (Math.floor(i / 4) - 1) * 290 + (rand() - 0.5) * 80;
    const y = 152 + (i % 3) * 16;
    puff.scale.set(44 + rand() * 28, 7 + rand() * 3, 28 + rand() * 18);
    puff.position.set(bx, y, bz);
    scene.add(puff);
    cloudPuffs.push({ mesh: puff, baseX: bx, baseZ: bz, y, speed: 6 + rand() * 5 });
  }

  disposables.push(
    trunkGeo,
    trunkMat,
    pineBotGeo,
    pineMidGeo,
    pineTopGeo,
    pineMat,
    oakMainGeo,
    oakSideGeo,
    oakTopGeo,
    oakMat,
    rockGeo,
    rockMat,
    cloudGeo,
    cloudMat,
  );
  for (const m of bldgMatCache.values()) disposables.push(m);

  return {
    disposeTerrain: () => {
      for (const d of disposables) d.dispose();
      bldgMatCache.clear();
    },
    updateEnvironment: (
      _dt: number,
      animTime: number,
      curSunDir: THREE.Vector3,
      nightFactor: number,
      isPointScoutedFn?: (x: number, z: number) => boolean,
    ) => {
      sky.mat.uniforms.uSunDir.value.copy(curSunDir).normalize();
      if (nightFactor > 0.55) {
        sky.mat.uniforms.uHorizonColor.value.setHex(0x162238);
        sky.mat.uniforms.uMidSkyColor.value.setHex(0x0c1424);
        sky.mat.uniforms.uZenithColor.value.setHex(0x04070f);
        sky.mat.uniforms.uSunColor.value.setHex(0x93c5fd);
      } else if (nightFactor > 0.18) {
        sky.mat.uniforms.uHorizonColor.value.setHex(0xe08d58);
        sky.mat.uniforms.uMidSkyColor.value.setHex(0x6d7aa1);
        sky.mat.uniforms.uZenithColor.value.setHex(0x233863);
        sky.mat.uniforms.uSunColor.value.setHex(0xffb86b);
      } else {
        sky.mat.uniforms.uHorizonColor.value.setHex(0xd6e6f2);
        sky.mat.uniforms.uMidSkyColor.value.setHex(0x8bb6db);
        sky.mat.uniforms.uZenithColor.value.setHex(0x3b6ea5);
        sky.mat.uniforms.uSunColor.value.setHex(0xfff4d6);
      }

      if (!useFastLambert && 'emissiveIntensity' in nightGlowMat) {
        const winEmissive = THREE.MathUtils.lerp(0.05, 0.95, nightFactor);
        (nightGlowMat as THREE.MeshStandardMaterial).emissiveIntensity = THREE.MathUtils.lerp(0.15, 1.5, nightFactor);
        for (const wb of windowBuildings) {
          const mat = wb.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = winEmissive;
        }
      }

      for (const bMat of nuclearBeacons) {
        const pulse = Math.sin(animTime * 4.5) > 0 ? 1.0 : 0.28;
        bMat.color.setRGB(1.0 * pulse, 0.18 * pulse, 0.15 * pulse);
      }

      // Fog-of-War visibility gating on non-player installations, repair crews, and naval ships
      if (isPointScoutedFn) {
        for (const site of gatedSites) {
          site.obj.visible = site.alwaysVisible || isPointScoutedFn(site.x, site.z);
        }
        for (const nv of navyHandles) {
          nv.group.visible = nv.isPlayer || isPointScoutedFn(nv.x, nv.z);
          nv.group.position.y = nv.baseY + Math.sin(animTime * 1.8 + nv.phase) * 0.35;
        }
      } else {
        for (const nv of navyHandles) {
          nv.group.position.y = nv.baseY + Math.sin(animTime * 1.8 + nv.phase) * 0.35;
        }
      }

      if (repairCrew) {
        const blink = Math.sin(animTime * 6.0) > 0.1 ? 1.0 : 0.25;
        repairCrew.beaconMat.color.setRGB(1.0 * blink, 0.72 * blink, 0.12 * blink);
        const sparkFlash = Math.sin(animTime * 29.0) * Math.cos(animTime * 17.0) > 0.25;
        repairCrew.sparkMesh.visible = sparkFlash;
        repairCrew.sparkMesh.scale.setScalar(sparkFlash ? 0.8 + ((animTime * 7) % 0.6) : 0.1);
        repairCrew.engineers.forEach((eng, idx) => {
          eng.rotation.x = Math.sin(animTime * 3.4 + idx * 1.4) * 0.12;
        });
      }

      for (const pl of patrolPlanes) {
        const a = animTime * pl.speed + pl.phase;
        const px = pl.cx + Math.cos(a) * pl.rx;
        const pz = pl.cz + Math.sin(a) * pl.rz;
        const dx = -Math.sin(a) * pl.rx;
        const dz = Math.cos(a) * pl.rz;
        pl.group.visible = !isPointScoutedFn || isPointScoutedFn(px, pz);
        pl.group.position.set(px, pl.alt + Math.sin(animTime * 1.4 + pl.phase) * 1.8, pz);
        pl.group.rotation.y = Math.atan2(dx, dz);
        pl.group.rotation.z = -0.18;
      }

      cloudMat.opacity = THREE.MathUtils.lerp(0.3, 0.14, nightFactor);
      for (const c of cloudPuffs) {
        const wx = ((c.baseX + animTime * c.speed + 900) % 1800) - 900;
        c.mesh.position.set(wx, c.y, c.baseZ);
      }
    },
  };
}
