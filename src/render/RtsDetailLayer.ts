// ============================================================================
// RtsDetailLayer.ts
// Procedural zoomed-in 3D RTS tactical world layer:
//  - Biome-aware instanced forests (pine + deciduous) & open plains + village hamlets
//  - Regional reconnaissance/patrol aircraft cruising over open plains
//  - Active border Player FOB & opposing AI Outpost installations
//  - Animated border engineer / repair crew with welding sparks
//  - Permanent USA Strategic Military Installation (always present)
//  - RTS Fog of War drifting volumetric mist over unscouted foreign land
// ============================================================================

import * as THREE from 'three';
import type { ResolvedRenderBudgets } from '../perf/hardwareProfile';
import { MAP_LAT_SPAN, MAP_LAT_TOP, MAP_LON_MIN, MAP_LON_SPAN, worldXZToUV } from '../sim/countryGeoData';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import { sampleBiomeKindAtLatLon } from './ProceduralWorldTerrain';

export const RTS_ZOOM_THRESHOLD = 20.0;
const RTS_FADE_START_HEIGHT = 23.0;
const RTS_FADE_END_HEIGHT = 12.0;

function hashCell(ix: number, iz: number, salt: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + salt * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export type SurfaceOrientFn = (
  wx: number,
  wy: number,
  wz: number,
  outPos: THREE.Vector3,
  outQuat: THREE.Quaternion,
  yaw?: number
) => void;

interface BorderPairSite {
  key: string;
  xA: number;
  zA: number;
  countryA: number;
  xB: number;
  zB: number;
  countryB: number;
  midX: number;
  midZ: number;
  angleAB: number;
  hasRepairCrew: boolean;
}

interface BorderSiteGroup {
  root: THREE.Group;
  fobA: THREE.Group;
  fobB: THREE.Group;
  repairCrew?: {
    root: THREE.Group;
    arm: THREE.Object3D;
    spark: THREE.Mesh;
    sparkMat: THREE.MeshBasicMaterial;
    phase: number;
  };
}

export class RtsDetailLayer {
  public readonly rootGroup = new THREE.Group();

  // Instanced biome props
  private readonly maxTrees = 520;
  private budgetMaxTrees = 520;
  private readonly trunkMesh: THREE.InstancedMesh;
  private readonly canopyMesh: THREE.InstancedMesh;
  private readonly maxGrass = 480;
  private budgetMaxGrass = 480;
  private readonly grassMesh: THREE.InstancedMesh;
  private readonly maxCottages = 140;
  private budgetMaxCottages = 140;
  private readonly cottageBodyMesh: THREE.InstancedMesh;
  private readonly cottageRoofMesh: THREE.InstancedMesh;

  // Instanced RTS Fog of War mist over unscouted land
  private readonly maxFogPuffs = 340;
  private budgetMaxFogPuffs = 340;
  private readonly fogMat: THREE.MeshBasicMaterial;
  private readonly fogMesh: THREE.InstancedMesh;
  private readonly fogTiles: Array<{ wx: number; wz: number; scale: number; speed: number; phase: number; y: number }> = [];
  private activeFogCount = 0;
  private isLowLod = false;

  // Dynamic border installations + repair crews
  private readonly borderSites = new Map<string, BorderSiteGroup>();
  private readonly bordersGroup = new THREE.Group();

  // Permanent USA Military Installation (always present)
  private readonly usaBaseGroup: THREE.Group;
  private readonly usaHeliRotor: THREE.Object3D;
  private readonly usaBeaconMat: THREE.MeshStandardMaterial;

  // Regional patrol planes over open plains in RTS mode
  private readonly plainsPlanes: Array<{ group: THREE.Group; offsetPhase: number; radiusX: number; radiusZ: number; speed: number }> = [];
  private readonly planesGroup = new THREE.Group();

  // Shared lights/emissive materials adjusted by day/night
  private readonly lampGlowMat: THREE.MeshStandardMaterial;
  private readonly windowGlowMat: THREE.MeshStandardMaterial;
  private readonly concreteMat: THREE.MeshStandardMaterial;
  private readonly steelMat: THREE.MeshStandardMaterial;
  private readonly oliveMat: THREE.MeshStandardMaterial;
  private readonly sandbagMat: THREE.MeshStandardMaterial;
  private readonly darkMat: THREE.MeshStandardMaterial;

  // Reusable scratch math (zero per-frame allocations)
  private readonly sPos = new THREE.Vector3();
  private readonly sQuat = new THREE.Quaternion();
  private readonly sScale = new THREE.Vector3();
  private readonly sMat4 = new THREE.Matrix4();
  private readonly sColor = new THREE.Color();
  private readonly sUp = new THREE.Vector3(0, 1, 0);
  private readonly sSpinQuat = new THREE.Quaternion();

  private lastScanKey = '';
  private lastFogScanKey = '';
  private lastBorderScanMs = -9999;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(private readonly isSoftwareGl: boolean, initialBudgets?: ResolvedRenderBudgets) {
    if (initialBudgets) this.setBudgets(initialBudgets);
    this.concreteMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.78 });
    this.steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.65 });
    this.oliveMat = new THREE.MeshStandardMaterial({ color: '#4d6b3c', roughness: 0.74 });
    this.sandbagMat = new THREE.MeshStandardMaterial({ color: '#a89674', roughness: 0.88 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
    this.lampGlowMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.4,
      roughness: 0.3,
    });
    this.windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    this.usaBeaconMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    this.disposables.push(
      this.concreteMat,
      this.steelMat,
      this.oliveMat,
      this.sandbagMat,
      this.darkMat,
      this.lampGlowMat,
      this.windowGlowMat,
      this.usaBeaconMat
    );

    // 1. Forest Trunks & Canopies (InstancedMesh)
    const trunkGeo = new THREE.CylinderGeometry(0.018, 0.028, 0.14, 5);
    trunkGeo.translate(0, 0.07, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 });
    this.trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, this.maxTrees);
    this.trunkMesh.frustumCulled = false;
    this.trunkMesh.count = 0;

    const canopyGeo = new THREE.ConeGeometry(0.095, 0.24, 6);
    canopyGeo.translate(0, 0.21, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82 });
    this.canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, this.maxTrees);
    this.canopyMesh.frustumCulled = false;
    this.canopyMesh.count = 0;
    this.disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);

    // 2. Open Plains Grass / Crop Scrub (InstancedMesh)
    const grassGeo = new THREE.BoxGeometry(0.09, 0.035, 0.09);
    grassGeo.translate(0, 0.018, 0);
    const grassMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 });
    this.grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, this.maxGrass);
    this.grassMesh.frustumCulled = false;
    this.grassMesh.count = 0;
    this.disposables.push(grassGeo, grassMat);

    // 3. Rural Countryside Village Cottages (InstancedMesh)
    const cotBodyGeo = new THREE.BoxGeometry(0.11, 0.075, 0.095);
    cotBodyGeo.translate(0, 0.038, 0);
    const cotBodyMat = new THREE.MeshStandardMaterial({ color: '#e2dcd0', roughness: 0.78 });
    this.cottageBodyMesh = new THREE.InstancedMesh(cotBodyGeo, cotBodyMat, this.maxCottages);
    this.cottageBodyMesh.frustumCulled = false;
    this.cottageBodyMesh.count = 0;

    const cotRoofGeo = new THREE.ConeGeometry(0.09, 0.07, 4);
    cotRoofGeo.rotateY(Math.PI / 4);
    cotRoofGeo.translate(0, 0.11, 0);
    const cotRoofMat = new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.72 });
    this.cottageRoofMesh = new THREE.InstancedMesh(cotRoofGeo, cotRoofMat, this.maxCottages);
    this.cottageRoofMesh.frustumCulled = false;
    this.cottageRoofMesh.count = 0;
    this.disposables.push(cotBodyGeo, cotBodyMat, cotRoofGeo, cotRoofMat);

    // 4. RTS Fog of War Mist Texture + InstancedMesh
    const fogTex = this.createFogPuffTexture();
    const fogGeo = new THREE.PlaneGeometry(1, 1);
    fogGeo.rotateX(-Math.PI / 2);
    this.fogMat = new THREE.MeshBasicMaterial({
      map: fogTex,
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.fogMesh = new THREE.InstancedMesh(fogGeo, this.fogMat, this.maxFogPuffs);
    this.fogMesh.frustumCulled = false;
    this.fogMesh.renderOrder = 8;
    this.fogMesh.count = 0;
    this.disposables.push(fogTex, fogGeo, this.fogMat);

    // 5. Permanent USA Joint Installation
    const usaBuilt = this.buildUsaBaseGroup();
    this.usaBaseGroup = usaBuilt.group;
    this.usaHeliRotor = usaBuilt.rotor;

    // 6. Regional Plains Patrol Planes
    this.buildPlainsPlanes();

    this.rootGroup.add(
      this.trunkMesh,
      this.canopyMesh,
      this.grassMesh,
      this.cottageBodyMesh,
      this.cottageRoofMesh,
      this.bordersGroup,
      this.usaBaseGroup,
      this.planesGroup,
      this.fogMesh
    );
    this.rootGroup.visible = false;
  }

  public setBudgets(budgets: ResolvedRenderBudgets): void {
    this.budgetMaxTrees = Math.min(this.maxTrees, budgets.rtsMaxTrees);
    this.budgetMaxGrass = Math.min(this.maxGrass, budgets.rtsMaxGrass);
    this.budgetMaxCottages = Math.min(this.maxCottages, budgets.rtsModelLod === 'ultra_low' ? 40 : budgets.rtsModelLod === 'low' ? 80 : this.maxCottages);
    this.budgetMaxFogPuffs = Math.min(this.maxFogPuffs, budgets.rtsModelLod === 'ultra_low' ? 85 : budgets.rtsModelLod === 'low' ? 170 : this.maxFogPuffs);
    this.isLowLod = budgets.rtsModelLod === 'ultra_low' || budgets.rtsModelLod === 'low';
    this.planesGroup.visible = budgets.effectivePreset !== 'potato';
    this.lastScanKey = '';
    this.lastFogScanKey = '';
  }

  private createFogPuffTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 128);
    const blobs = [
      { x: 64, y: 64, r: 58, a: 0.72 },
      { x: 42, y: 54, r: 36, a: 0.56 },
      { x: 86, y: 70, r: 34, a: 0.54 },
      { x: 58, y: 84, r: 32, a: 0.48 },
    ];
    for (const b of blobs) {
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      g.addColorStop(0, `rgba(226, 232, 240, ${b.a})`);
      g.addColorStop(0.55, `rgba(148, 163, 184, ${(b.a * 0.55).toFixed(2)})`);
      g.addColorStop(1, 'rgba(148, 163, 184, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  private buildUsaBaseGroup(): { group: THREE.Group; rotor: THREE.Object3D } {
    const g = new THREE.Group();
    const padGeo = new THREE.BoxGeometry(1.65, 0.03, 1.32);
    const pad = new THREE.Mesh(padGeo, this.concreteMat);
    pad.position.y = 0.015;

    const hqGeo = new THREE.BoxGeometry(0.52, 0.16, 0.44);
    const hq = new THREE.Mesh(hqGeo, this.steelMat);
    hq.position.set(-0.34, 0.095, -0.18);

    const roofStarGeo = new THREE.BoxGeometry(0.32, 0.03, 0.26);
    const roofStarMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.45 });
    const roofStar = new THREE.Mesh(roofStarGeo, roofStarMat);
    roofStar.position.set(-0.34, 0.19, -0.18);

    const domeGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const domeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35 });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.set(0.36, 0.11, -0.34);

    // Helipad + parked Blackhawk
    const heliPadGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.02, 16);
    const heliPad = new THREE.Mesh(heliPadGeo, this.darkMat);
    heliPad.position.set(0.34, 0.035, 0.22);

    const heliBodyGeo = new THREE.BoxGeometry(0.12, 0.09, 0.28);
    const heliBody = new THREE.Mesh(heliBodyGeo, this.oliveMat);
    heliBody.position.set(0.34, 0.09, 0.22);
    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(0.34, 0.15, 0.22);
    const bladeGeo = new THREE.BoxGeometry(0.36, 0.012, 0.032);
    const blade1 = new THREE.Mesh(bladeGeo, this.darkMat);
    const blade2 = new THREE.Mesh(bladeGeo, this.darkMat);
    blade2.rotation.y = Math.PI / 2;
    rotorGroup.add(blade1, blade2);

    // Flagpole with Stars & Stripes banner colors (blue canton + red/white stripe)
    const poleGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.56, 6);
    const pole = new THREE.Mesh(poleGeo, domeMat);
    pole.position.set(-0.62, 0.28, 0.38);
    const cantonGeo = new THREE.BoxGeometry(0.11, 0.07, 0.015);
    const canton = new THREE.Mesh(cantonGeo, roofStarMat);
    canton.position.set(-0.56, 0.52, 0.38);
    const stripesGeo = new THREE.BoxGeometry(0.18, 0.07, 0.015);
    const stripesMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });
    const stripes = new THREE.Mesh(stripesGeo, stripesMat);
    stripes.position.set(-0.46, 0.50, 0.38);

    // Perimeter floodlight & beacon
    const beaconGeo = new THREE.SphereGeometry(0.032, 8, 6);
    const beacon = new THREE.Mesh(beaconGeo, this.usaBeaconMat);
    beacon.position.set(0.36, 0.24, -0.34);

    const lampPostGeo = new THREE.CylinderGeometry(0.01, 0.012, 0.24, 6);
    const lampBulbGeo = new THREE.BoxGeometry(0.05, 0.025, 0.04);
    for (const [lx, lz] of [
      [-0.72, -0.52],
      [0.72, 0.52],
    ]) {
      const lp = new THREE.Mesh(lampPostGeo, this.steelMat);
      lp.position.set(lx, 0.12, lz);
      const lb = new THREE.Mesh(lampBulbGeo, this.lampGlowMat);
      lb.position.set(lx, 0.24, lz);
      g.add(lp, lb);
    }

    g.add(pad, hq, roofStar, dome, heliPad, heliBody, rotorGroup, pole, canton, stripes, beacon);
    this.disposables.push(
      padGeo,
      hqGeo,
      roofStarGeo,
      roofStarMat,
      domeGeo,
      domeMat,
      heliPadGeo,
      heliBodyGeo,
      bladeGeo,
      poleGeo,
      cantonGeo,
      stripesGeo,
      stripesMat,
      beaconGeo,
      lampPostGeo,
      lampBulbGeo
    );
    return { group: g, rotor: rotorGroup };
  }

  private buildPlainsPlanes(): void {
    const fuseGeo = new THREE.ConeGeometry(0.06, 0.38, 6);
    fuseGeo.rotateX(Math.PI / 2);
    const wingGeo = new THREE.BoxGeometry(0.46, 0.015, 0.11);
    const tailGeo = new THREE.BoxGeometry(0.018, 0.09, 0.08);
    const planeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.45, roughness: 0.32 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.4 });
    this.disposables.push(fuseGeo, wingGeo, tailGeo, planeMat, accentMat);

    const planeCount = this.isSoftwareGl ? 2 : 3;
    for (let i = 0; i < planeCount; i++) {
      const g = new THREE.Group();
      const fuse = new THREE.Mesh(fuseGeo, planeMat);
      const wing = new THREE.Mesh(wingGeo, planeMat);
      const tail = new THREE.Mesh(tailGeo, accentMat);
      tail.position.set(0, 0.05, -0.14);
      const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), this.lampGlowMat);
      strobe.position.set(0, 0.095, -0.14);
      this.disposables.push(strobe.geometry);
      g.add(fuse, wing, tail, strobe);
      this.planesGroup.add(g);
      this.plainsPlanes.push({
        group: g,
        offsetPhase: i * 2.15,
        radiusX: 5.5 + i * 2.4,
        radiusZ: 3.8 + i * 1.9,
        speed: 0.28 + i * 0.07,
      });
    }
  }

  private createArmyOutpostMesh(countryColor: [number, number, number], isPlayerSide: boolean): THREE.Group {
    const g = new THREE.Group();
    const flagCol = new THREE.Color(countryColor[0] / 255, countryColor[1] / 255, countryColor[2] / 255);
    const bannerMat = new THREE.MeshStandardMaterial({ color: flagCol, roughness: 0.5 });
    this.disposables.push(bannerMat);

    const padGeo = new THREE.BoxGeometry(0.74, 0.02, 0.56);
    const pad = new THREE.Mesh(padGeo, this.concreteMat);
    pad.position.y = 0.01;

    // Sandbag perimeter facing +Z (border direction)
    const wallGeo = new THREE.BoxGeometry(0.68, 0.075, 0.075);
    const wall = new THREE.Mesh(wallGeo, this.sandbagMat);
    wall.position.set(0, 0.048, 0.22);

    // Command tent / fortified bunker
    const tentGeo = new THREE.BoxGeometry(0.28, 0.12, 0.22);
    const tent = new THREE.Mesh(tentGeo, isPlayerSide ? this.oliveMat : this.steelMat);
    tent.position.set(-0.14, 0.075, -0.06);

    // Watchtower / Comm mast + night floodlight
    const mastGeo = new THREE.CylinderGeometry(0.014, 0.022, 0.28, 6);
    const mast = new THREE.Mesh(mastGeo, this.steelMat);
    mast.position.set(0.20, 0.14, -0.10);

    const lampGeo = new THREE.SphereGeometry(0.024, 6, 5);
    const lamp = new THREE.Mesh(lampGeo, this.lampGlowMat);
    lamp.position.set(0.20, 0.28, -0.10);

    // Parked military truck / APC
    const apcGeo = new THREE.BoxGeometry(0.12, 0.07, 0.20);
    const apc = new THREE.Mesh(apcGeo, isPlayerSide ? this.oliveMat : this.darkMat);
    apc.position.set(0.18, 0.05, 0.07);

    // Country banner
    const poleGeo = new THREE.CylinderGeometry(0.008, 0.01, 0.30, 5);
    const pole = new THREE.Mesh(poleGeo, this.steelMat);
    pole.position.set(-0.28, 0.15, 0.12);
    const flagGeo = new THREE.BoxGeometry(0.12, 0.07, 0.012);
    const flag = new THREE.Mesh(flagGeo, bannerMat);
    flag.position.set(-0.22, 0.26, 0.12);

    g.add(pad, wall, tent, mast, lamp, apc, pole, flag);
    this.disposables.push(padGeo, wallGeo, tentGeo, mastGeo, lampGeo, apcGeo, poleGeo, flagGeo);
    return g;
  }

  private createRepairCrewMesh(): BorderSiteGroup['repairCrew'] {
    const root = new THREE.Group();
    const vestMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.6 });
    const hatMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 });
    const sparkMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 });
    this.disposables.push(vestMat, hatMat, sparkMat);

    // Damaged border barricade being repaired
    const postGeo = new THREE.BoxGeometry(0.28, 0.07, 0.045);
    const post = new THREE.Mesh(postGeo, this.steelMat);
    post.position.set(0, 0.035, 0.08);

    // Articulated engineer figure
    const legGeo = new THREE.BoxGeometry(0.032, 0.08, 0.032);
    const legL = new THREE.Mesh(legGeo, this.darkMat);
    legL.position.set(-0.025, 0.04, -0.05);
    const legR = new THREE.Mesh(legGeo, this.darkMat);
    legR.position.set(0.025, 0.04, -0.04);

    const torsoGeo = new THREE.BoxGeometry(0.08, 0.095, 0.05);
    const torso = new THREE.Mesh(torsoGeo, vestMat);
    torso.position.set(0, 0.125, -0.05);

    const headGeo = new THREE.SphereGeometry(0.03, 7, 6);
    const head = new THREE.Mesh(headGeo, hatMat);
    head.position.set(0, 0.195, -0.05);

    const armPivot = new THREE.Group();
    armPivot.position.set(0.05, 0.15, -0.04);
    const armGeo = new THREE.BoxGeometry(0.024, 0.024, 0.09);
    const arm = new THREE.Mesh(armGeo, vestMat);
    arm.position.set(0, 0, 0.045);
    const wrenchGeo = new THREE.BoxGeometry(0.016, 0.016, 0.07);
    const wrench = new THREE.Mesh(wrenchGeo, this.concreteMat);
    wrench.position.set(0, 0, 0.095);
    armPivot.add(arm, wrench);

    const sparkGeo = new THREE.SphereGeometry(0.034, 6, 5);
    const spark = new THREE.Mesh(sparkGeo, sparkMat);
    spark.position.set(0.05, 0.08, 0.06);

    root.add(post, legL, legR, torso, head, armPivot, spark);
    this.disposables.push(postGeo, legGeo, torsoGeo, headGeo, armGeo, wrenchGeo, sparkGeo);
    return { root, arm: armPivot, spark, sparkMat, phase: Math.random() * Math.PI * 2 };
  }

  public update(
    engine: GrandStrategyEngine,
    camTarget: THREE.Vector3,
    camHeight: number,
    localNightFactor: number,
    animClockSec: number,
    nowMs: number,
    isTitleMode: boolean,
    orientFn: SurfaceOrientFn
  ): void {
    const rtsBlend = isTitleMode
      ? 0
      : Math.max(0, Math.min(1, (RTS_FADE_START_HEIGHT - camHeight) / (RTS_FADE_START_HEIGHT - RTS_FADE_END_HEIGHT)));

    this.rootGroup.visible = rtsBlend > 0.015;
    if (!this.rootGroup.visible) return;

    // 1. Update Day/Night reactive RTS emissives
    const nightBoost = 0.25 + localNightFactor * 1.35;
    this.lampGlowMat.emissiveIntensity = nightBoost;
    this.windowGlowMat.emissiveIntensity = 0.2 + localNightFactor * 1.15;
    this.usaBeaconMat.emissiveIntensity = 0.65 + (0.5 + 0.5 * Math.sin(animClockSec * 4.5)) * (0.4 + localNightFactor * 0.9);
    if (localNightFactor > 0.45) {
      this.fogMat.color.setRGB(0.05, 0.08, 0.13);
      this.fogMat.opacity = 0.94 * rtsBlend;
    } else {
      this.fogMat.color.setRGB(0.14, 0.19, 0.27);
      this.fogMat.opacity = 0.92 * rtsBlend;
    }

    // 2. USA Strategic Military Installation (strictly inside USA territory when scouted)
    const isLeonida = engine.grid.mapPreset === 'leonida';
    const usaPos = engine.getPermanentUsaBasePosition();
    const usaExists = isLeonida || (engine.grid.getCountry(77)?.pixelCount ?? 0) > 0;
    const usaInCloseRange = Math.hypot(usaPos.x - camTarget.x, usaPos.z - camTarget.z) <= 32;
    const usaScouted = !engine.fogOfWarEnabled || engine.isWorldPointScoutedByPlayer(usaPos);
    this.usaBaseGroup.visible = usaExists && usaInCloseRange && usaScouted;
    if (this.usaBaseGroup.visible) {
      orientFn(usaPos.x, 0.038, usaPos.z, this.sPos, this.sQuat, 0.22);
      this.usaBaseGroup.position.copy(this.sPos);
      this.usaBaseGroup.quaternion.copy(this.sQuat);
      this.usaBaseGroup.scale.setScalar(0.55 + 0.45 * rtsBlend);
      this.usaHeliRotor.rotation.y = animClockSec * 14.0;
    }

    // 3. Recompute Biome Forests, Plains Grass & Rural Villages when camera sector changes
    const tileStep = 1.45;
    const snapX = Math.round(camTarget.x / tileStep);
    const snapZ = Math.round(camTarget.z / tileStep);
    const scanKey = `${snapX}:${snapZ}:${Math.round(rtsBlend * 10)}:${engine.fogOfWarEnabled ? 1 : 0}:${Math.floor(engine.totalDays * 0.25)}:${engine.buildings.length}`;
    if (scanKey !== this.lastScanKey) {
      this.lastScanKey = scanKey;
      this.rebuildBiomeInstances(engine, snapX, snapZ, tileStep, rtsBlend, isLeonida, orientFn);
    }

    // 4. Regional Plains Patrol Planes cruising smoothly in RTS view
    let plainsVisibleCount = 0;
    for (let i = 0; i < this.plainsPlanes.length; i++) {
      const pl = this.plainsPlanes[i];
      const ang = animClockSec * pl.speed + pl.offsetPhase;
      const px = camTarget.x + Math.cos(ang) * pl.radiusX;
      const pz = camTarget.z + Math.sin(ang * 0.85) * pl.radiusZ;
      const vx = -Math.sin(ang) * pl.radiusX * pl.speed;
      const vz = Math.cos(ang * 0.85) * pl.radiusZ * pl.speed * 0.85;
      const yaw = Math.atan2(vx, vz);

      // Show overhead aircraft when over scouted plains / open land
      const pt = { x: px, y: 0, z: pz };
      const scouted = engine.isWorldPointScoutedByPlayer(pt);
      pl.group.visible = scouted && rtsBlend > 0.22;
      if (pl.group.visible) {
        plainsVisibleCount++;
        orientFn(px, 1.35 + (i % 2) * 0.28, pz, this.sPos, this.sQuat, yaw);
        pl.group.position.copy(this.sPos);
        pl.group.quaternion.copy(this.sQuat);
        pl.group.scale.setScalar(rtsBlend);
      }
    }
    this.planesGroup.visible = plainsVisibleCount > 0;

    // 5. Border Player & AI Army Installations + Animated Border Repair Crew (throttled scan)
    if (nowMs - this.lastBorderScanMs > 450) {
      this.lastBorderScanMs = nowMs;
      this.syncBorderInstallations(engine, camTarget, orientFn);
    }
    for (const site of this.borderSites.values()) {
      site.root.scale.setScalar(0.35 + 0.65 * rtsBlend);
      if (site.repairCrew) {
        const t = animClockSec * 4.5 + site.repairCrew.phase;
        site.repairCrew.arm.rotation.x = -0.35 + Math.sin(t * 2.2) * 0.45;
        const sparkOn = Math.sin(t * 5.0) > 0.35;
        site.repairCrew.spark.visible = sparkOn;
        if (sparkOn) {
          site.repairCrew.spark.scale.setScalar(0.7 + 0.6 * Math.abs(Math.sin(t * 9.0)));
        }
      }
    }

    // 6. RTS Fog of War drifting volumetric shroud over unscouted foreign land
    const fogStep = 2.4;
    const fogSnapX = Math.round(camTarget.x / fogStep);
    const fogSnapZ = Math.round(camTarget.z / fogStep);
    const fogKey = `${fogSnapX}:${fogSnapZ}:${engine.fogOfWarEnabled ? 1 : 0}:${engine.fogIntensity}:${Math.floor(engine.totalDays)}:${engine.intel.entries.size}:${engine.reconSectors.length}`;
    if (fogKey !== this.lastFogScanKey) {
      this.lastFogScanKey = fogKey;
      this.rebuildFogTiles(engine, fogSnapX, fogSnapZ, fogStep);
    }
    if (this.activeFogCount > 0 && engine.fogOfWarEnabled && !isTitleMode) {
      this.fogMesh.visible = true;
      const count = Math.min(this.activeFogCount, this.budgetMaxFogPuffs);
      this.fogMesh.count = count;
      for (let i = 0; i < count; i++) {
        const ft = this.fogTiles[i];
        const driftX = Math.sin(animClockSec * ft.speed + ft.phase) * 0.45;
        const driftZ = Math.cos(animClockSec * ft.speed * 0.78 + ft.phase) * 0.32;
        orientFn(ft.wx + driftX, ft.y, ft.wz + driftZ, this.sPos, this.sQuat, ft.phase);
        this.sScale.set(ft.scale * rtsBlend, 1, ft.scale * rtsBlend);
        this.sMat4.compose(this.sPos, this.sQuat, this.sScale);
        this.fogMesh.setMatrixAt(i, this.sMat4);
      }
      this.fogMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.fogMesh.visible = false;
      this.fogMesh.count = 0;
    }
  }

  private rebuildBiomeInstances(
    engine: GrandStrategyEngine,
    snapX: number,
    snapZ: number,
    tileStep: number,
    rtsBlend: number,
    isLeonida: boolean,
    orientFn: SurfaceOrientFn
  ): void {
    const radius = this.isSoftwareGl || this.isLowLod ? 6 : 8;
    const minTileX = (snapX - radius) * tileStep - 1.5;
    const maxTileX = (snapX + radius) * tileStep + 1.5;
    const minTileZ = (snapZ - radius) * tileStep - 1.5;
    const maxTileZ = (snapZ + radius) * tileStep + 1.5;

    const nearCityPos: Array<{ x: number; z: number }> = [];
    for (let ci = 0; ci < engine.cities.length; ci++) {
      const p = engine.cities[ci].position;
      if (p.x >= minTileX && p.x <= maxTileX && p.z >= minTileZ && p.z <= maxTileZ) {
        nearCityPos.push(p);
      }
    }
    const nearBuildingPos: Array<{ x: number; z: number }> = [];
    for (let bi = 0; bi < engine.buildings.length; bi++) {
      const p = engine.buildings[bi].position;
      if (p.x >= minTileX && p.x <= maxTileX && p.z >= minTileZ && p.z <= maxTileZ) {
        nearBuildingPos.push(p);
      }
    }

    let treeIdx = 0;
    let grassIdx = 0;
    let cotIdx = 0;

    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const ix = snapX + dx;
        const iz = snapZ + dz;
        const cx = ix * tileStep;
        const cz = iz * tileStep;
        const pt = { x: cx, y: 0, z: cz };

        if (!engine.grid.isLandAtWorldPoint(pt)) continue;
        if (!engine.isWorldPointScoutedByPlayer(pt)) continue;

        // Avoid cluttering right on top of cities/airports/silos
        let nearFacility = false;
        for (let ci = 0; ci < nearCityPos.length; ci++) {
          const c = nearCityPos[ci];
          const ddx = c.x - cx;
          const ddz = c.z - cz;
          if (ddx * ddx + ddz * ddz < 0.72) {
            nearFacility = true;
            break;
          }
        }
        if (!nearFacility) {
          for (let bi = 0; bi < nearBuildingPos.length; bi++) {
            const b = nearBuildingPos[bi];
            const ddx = b.x - cx;
            const ddz = b.z - cz;
            if (ddx * ddx + ddz * ddz < 0.95) {
              nearFacility = true;
              break;
            }
          }
        }
        if (nearFacility) continue;

        const { u, v } = worldXZToUV(cx, cz);
        const lat = MAP_LAT_TOP - v * MAP_LAT_SPAN;
        const lon = MAP_LON_MIN + u * MAP_LON_SPAN;
        const biome = sampleBiomeKindAtLatLon(lat, lon, isLeonida);
        const h0 = hashCell(ix, iz, 1);

        if (biome === 'forest' || biome === 'rainforest') {
          const treeCount = this.isSoftwareGl || this.isLowLod ? 2 : 3;
          for (let k = 0; k < treeCount && treeIdx < this.budgetMaxTrees; k++) {
            const ox = (hashCell(ix, iz, 10 + k) - 0.5) * tileStep * 0.82;
            const oz = (hashCell(ix, iz, 30 + k) - 0.5) * tileStep * 0.82;
            const tx = cx + ox;
            const tz = cz + oz;
            const sc = (0.72 + hashCell(ix, iz, 50 + k) * 0.65) * rtsBlend;
            orientFn(tx, 0.02, tz, this.sPos, this.sQuat, hashCell(ix, iz, 70 + k) * Math.PI * 2);
            this.sScale.set(sc, sc, sc);
            this.sMat4.compose(this.sPos, this.sQuat, this.sScale);
            this.trunkMesh.setMatrixAt(treeIdx, this.sMat4);
            this.canopyMesh.setMatrixAt(treeIdx, this.sMat4);
            if (biome === 'rainforest') {
              this.sColor.setRGB(0.11 + h0 * 0.06, 0.36 + h0 * 0.10, 0.16);
            } else {
              this.sColor.setRGB(0.16 + h0 * 0.08, 0.42 + h0 * 0.12, 0.21);
            }
            this.canopyMesh.setColorAt(treeIdx, this.sColor);
            treeIdx++;
          }
        } else if (biome === 'plains') {
          const tuftCount = this.isSoftwareGl || this.isLowLod ? 1 : 3;
          for (let k = 0; k < tuftCount && grassIdx < this.budgetMaxGrass; k++) {
            const ox = (hashCell(ix, iz, 90 + k) - 0.5) * tileStep * 0.85;
            const oz = (hashCell(ix, iz, 110 + k) - 0.5) * tileStep * 0.85;
            const sc = (0.75 + hashCell(ix, iz, 130 + k) * 0.7) * rtsBlend;
            orientFn(cx + ox, 0.02, cz + oz, this.sPos, this.sQuat, hashCell(ix, iz, 150 + k) * Math.PI);
            this.sScale.set(sc * 1.4, sc, sc * 1.4);
            this.sMat4.compose(this.sPos, this.sQuat, this.sScale);
            this.grassMesh.setMatrixAt(grassIdx, this.sMat4);
            this.sColor.setRGB(0.32 + h0 * 0.14, 0.52 + h0 * 0.12, 0.24);
            this.grassMesh.setColorAt(grassIdx, this.sColor);
            grassIdx++;
          }
          // Rural village hamlets scattered occasionally across temperate plains
          if (h0 > 0.83 && cotIdx + 2 < this.budgetMaxCottages) {
            for (let vIdx = 0; vIdx < 3; vIdx++) {
              const vx = cx + (hashCell(ix, iz, 200 + vIdx) - 0.5) * 0.55;
              const vz = cz + (hashCell(ix, iz, 220 + vIdx) - 0.5) * 0.55;
              const sc = (0.85 + hashCell(ix, iz, 240 + vIdx) * 0.35) * rtsBlend;
              orientFn(vx, 0.02, vz, this.sPos, this.sQuat, hashCell(ix, iz, 260 + vIdx) * Math.PI * 2);
              this.sScale.set(sc, sc, sc);
              this.sMat4.compose(this.sPos, this.sQuat, this.sScale);
              this.cottageBodyMesh.setMatrixAt(cotIdx, this.sMat4);
              this.cottageRoofMesh.setMatrixAt(cotIdx, this.sMat4);
              cotIdx++;
            }
          }
        }
      }
    }

    this.trunkMesh.count = treeIdx;
    this.canopyMesh.count = treeIdx;
    this.trunkMesh.instanceMatrix.needsUpdate = true;
    this.canopyMesh.instanceMatrix.needsUpdate = true;
    if (this.canopyMesh.instanceColor) this.canopyMesh.instanceColor.needsUpdate = true;

    this.grassMesh.count = grassIdx;
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;

    this.cottageBodyMesh.count = cotIdx;
    this.cottageRoofMesh.count = cotIdx;
    this.cottageBodyMesh.instanceMatrix.needsUpdate = true;
    this.cottageRoofMesh.instanceMatrix.needsUpdate = true;
  }

  private syncBorderInstallations(
    engine: GrandStrategyEngine,
    camTarget: THREE.Vector3,
    orientFn: SurfaceOrientFn
  ): void {
    const grid = engine.grid;
    const { px: cx, py: cy } = grid.worldToPixel({ x: camTarget.x, y: 0, z: camTarget.z });
    const searchR = 38;
    const minPx = Math.max(2, cx - searchR);
    const maxPx = Math.min(grid.gridW - 3, cx + searchR);
    const minPy = Math.max(2, cy - searchR);
    const maxPy = Math.min(grid.gridH - 3, cy + searchR);

    const foundSites: BorderPairSite[] = [];
    const playerId = engine.playerCountryId;

    for (let py = minPy; py <= maxPy; py += 5) {
      for (let px = minPx; px <= maxPx; px += 5) {
        const idx = py * grid.gridW + px;
        if (grid.borderMask[idx] !== 1) continue;
        const cA = grid.owners[idx];
        if (cA < 0) continue;
        // Check 2-pixel jump across border to find opposing sovereign nation
        let cB = -1;
        let oppPx = px;
        let oppPy = py;
        const offsets: Array<[number, number]> = [
          [2, 0],
          [-2, 0],
          [0, 2],
          [0, -2],
        ];
        for (const [ox, oy] of offsets) {
          const nb = grid.getCountryIdAtPixel(px + ox, py + oy);
          if (nb >= 0 && nb !== cA) {
            cB = nb;
            oppPx = px + ox;
            oppPy = py + oy;
            break;
          }
        }
        if (cB < 0) continue;

        const wA = grid.pixelToWorld(px, py);
        const wB = grid.pixelToWorld(oppPx, oppPy);
        const midX = (wA.x + wB.x) * 0.5;
        const midZ = (wA.z + wB.z) * 0.5;

        // Deduplicate closely spaced border sites
        let tooClose = false;
        for (let i = 0; i < foundSites.length; i++) {
          const s = foundSites[i];
          const d2 = (s.midX - midX) ** 2 + (s.midZ - midZ) ** 2;
          if (d2 < 24.0) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        // Always orient Side A as player if player is part of the border
        const swap = cB === playerId;
        const countryA = swap ? cB : cA;
        const countryB = swap ? cA : cB;
        const posA = swap ? wB : wA;
        const posB = swap ? wA : wB;
        const dx = posB.x - posA.x;
        const dz = posB.z - posA.z;
        const len = Math.max(0.05, Math.hypot(dx, dz));
        const ux = dx / len;
        const uz = dz / len;
        const angleAB = Math.atan2(ux, uz);

        const siteKey = `${Math.round(midX * 2)}:${Math.round(midZ * 2)}:${countryA}:${countryB}`;
        foundSites.push({
          key: siteKey,
          xA: midX - ux * 0.72,
          zA: midZ - uz * 0.72,
          countryA,
          xB: midX + ux * 0.72,
          zB: midZ + uz * 0.72,
          countryB,
          midX,
          midZ,
          angleAB,
          hasRepairCrew: hashCell(Math.round(midX), Math.round(midZ), 41) > 0.35,
        });
        if (foundSites.length >= 6) break;
      }
      if (foundSites.length >= 6) break;
    }

    const activeKeys = new Set(foundSites.map((s) => s.key));
    for (const [k, existing] of this.borderSites.entries()) {
      if (!activeKeys.has(k)) {
        this.bordersGroup.remove(existing.root);
        this.borderSites.delete(k);
      }
    }

    for (const site of foundSites) {
      let entry = this.borderSites.get(site.key);
      if (!entry) {
        const recA = grid.getCountry(site.countryA);
        const recB = grid.getCountry(site.countryB);
        const root = new THREE.Group();
        const fobA = this.createArmyOutpostMesh(recA?.colorRgb ?? [34, 197, 94], site.countryA === playerId);
        const fobB = this.createArmyOutpostMesh(recB?.colorRgb ?? [239, 68, 68], site.countryB === playerId);
        root.add(fobA, fobB);

        let repairCrew: BorderSiteGroup['repairCrew'];
        if (site.hasRepairCrew) {
          const createdCrew = this.createRepairCrewMesh();
          if (createdCrew) {
            repairCrew = createdCrew;
            root.add(createdCrew.root);
          }
        }

        entry = { root, fobA, fobB, repairCrew };
        this.borderSites.set(site.key, entry);
        this.bordersGroup.add(root);
      }

      const scoutA = engine.isWorldPointScoutedByPlayer({ x: site.xA, y: 0, z: site.zA });
      const scoutB = engine.isWorldPointScoutedByPlayer({ x: site.xB, y: 0, z: site.zB });
      entry.fobA.visible = scoutA;
      entry.fobB.visible = scoutB;
      if (scoutA) {
        orientFn(site.xA, 0.03, site.zA, this.sPos, this.sQuat, site.angleAB);
        entry.fobA.position.copy(this.sPos);
        entry.fobA.quaternion.copy(this.sQuat);
      }
      if (scoutB) {
        orientFn(site.xB, 0.03, site.zB, this.sPos, this.sQuat, site.angleAB + Math.PI);
        entry.fobB.position.copy(this.sPos);
        entry.fobB.quaternion.copy(this.sQuat);
      }
      if (entry.repairCrew) {
        const showCrew = scoutA || scoutB;
        entry.repairCrew.root.visible = showCrew;
        if (showCrew) {
          orientFn(site.midX, 0.03, site.midZ, this.sPos, this.sQuat, site.angleAB + Math.PI * 0.5);
          entry.repairCrew.root.position.copy(this.sPos);
          entry.repairCrew.root.quaternion.copy(this.sQuat);
        }
      }
    }
  }

  private rebuildFogTiles(
    engine: GrandStrategyEngine,
    snapX: number,
    snapZ: number,
    fogStep: number
  ): void {
    this.activeFogCount = 0;
    if (!engine.fogOfWarEnabled || !engine.hasPickedCountry) return;

    const r = 6;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const ix = snapX + dx;
        const iz = snapZ + dz;
        const wx = ix * fogStep;
        const wz = iz * fogStep;
        const pt = { x: wx, y: 0, z: wz };
        if (engine.isWorldPointScoutedByPlayer(pt)) continue;

        // Emit 2 overlapping dense fog puffs per unscouted tile for full tactical shroud
        for (let layer = 0; layer < 2 && this.activeFogCount < this.maxFogPuffs; layer++) {
          const idx = this.activeFogCount++;
          const slot = this.fogTiles[idx] ?? { wx: 0, wz: 0, scale: 4.4, speed: 0.4, phase: 0, y: 0.35 };
          slot.wx = wx + (hashCell(ix, iz, 300 + layer) - 0.5) * 0.9;
          slot.wz = wz + (hashCell(ix, iz, 320 + layer) - 0.5) * 0.9;
          slot.scale = fogStep * (1.85 + hashCell(ix, iz, 340 + layer) * 0.75);
          slot.speed = 0.25 + hashCell(ix, iz, 360 + layer) * 0.22;
          slot.phase = hashCell(ix, iz, 380 + layer) * Math.PI * 2;
          slot.y = 0.32 + layer * 0.16;
          this.fogTiles[idx] = slot;
        }
      }
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
  }
}
