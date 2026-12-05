// ============================================================================
// WorldScene.ts — Three.js XZ Grand Strategy World Renderer
// 1:1 Mirror of StrategyCameraController.cs, ProvinceSelector.cs overlay,
// TroopUnit.cs composite visuals, Missile.cs parabolic arcs, and
// CombatBattleBubble.cs world-to-screen projection.
// ============================================================================

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  OPTIMIZATION_PRESETS,
  resolveRenderBudgets,
  type ResolvedRenderBudgets,
} from '../perf/hardwareProfile';
import { latLonToUV, uvToWorldXZ, WORLD_HEIGHT, WORLD_WIDTH } from '../sim/countryGeoData';
import type { GrandStrategyEngine } from '../sim/gameEngine';
import {
  AirUnitClass,
  BuildKind,
  CountryRecord,
  CwIdeology,
  DivisionType,
  FrontlineStance,
  IntelOpType,
  MapMode,
  NaturalDisasterFx,
  NavalMissionType,
  NavyFleetState,
  NuclearSubmarineUnit,
  PerformanceSettings,
  ShipClassType,
  TroopState,
  TroopUnitState,
  Vec3,
  WorldViewMode,
} from '../sim/types';
import { getIdeologyFlagUrl, getRealFlagUrl } from '../data/flagAssets';
import { generateAlignedWorldTerrain, generateLeonidaWorldTerrain } from './ProceduralWorldTerrain';
import { RTS_ZOOM_THRESHOLD, RtsDetailLayer, SurfaceOrientFn } from './RtsDetailLayer';

const GLOBE_RADIUS = 38;
const GLOBE_MAP_LAT_TOP_RAD = (74.5 * Math.PI) / 180;
const GLOBE_MAP_LAT_SPAN_RAD = (134.7 * Math.PI) / 180;
const GLOBE_MAP_LAT_BOT_RAD = GLOBE_MAP_LAT_TOP_RAD - GLOBE_MAP_LAT_SPAN_RAD;
const GLOBE_THETA_START = Math.PI / 2 - GLOBE_MAP_LAT_TOP_RAD;

export const PERFORMANCE_PRESETS: Record<PerformanceSettings['preset'], PerformanceSettings> = OPTIMIZATION_PRESETS;

export type UnitEra = 'ww1' | 'ww2' | 'cold_war' | 'modern';

export function resolveUnitEra(year: number, storyTheme?: string): UnitEra {
  if (storyTheme === 'seven_hour_war' || year >= 1995) return 'modern';
  if (year < 1928) return 'ww1';
  if (year < 1952) return 'ww2';
  return 'cold_war';
}

export interface PerfMetricsSnapshot {
  fps: number;
  frameMs: number;
  visible3dUnits: number;
  totalUnits: number;
}

export interface ProjectedBattleBubble {
  id: string;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  score: number;
}

export interface ProjectedCountryLabel {
  id: number;
  name: string;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  isPlayer: boolean;
  isSelected: boolean;
  isAtWar: boolean;
}

export type TrainEra = 'steam' | 'diesel' | 'modern' | 'combine_maglev';

export function resolveTrainEra(year: number, storyTheme?: string): TrainEra {
  if (storyTheme === 'seven_hour_war' || year >= 2030) return 'combine_maglev';
  if (year < 1935) return 'steam';
  if (year < 1975) return 'diesel';
  return 'modern';
}

export interface ProjectedDivisionCounter {
  id: string;
  troopIds: string[];
  ownerCountryId: number;
  countryName: string;
  colorRgb: [number, number, number];
  divisionType: DivisionType;
  isAtSea: boolean;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  count: number;
  isIntelUnknown?: boolean;
  healthPct: number;
  orgPct: number;
  isSelected: boolean;
  isPlayer: boolean;
  isEnemy: boolean;
  isAlly: boolean;
  isCombat: boolean;
  isAutoInvading: boolean;
  isGarrison: boolean;
}

export interface ProjectedCityLabel {
  id: string;
  name: string;
  countryId: number;
  isCapital: boolean;
  isPort: boolean;
  isPlayer: boolean;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
}

export interface ProjectedFacilityMarker {
  id: string;
  kind: 'ResearchLab' | 'ResearchFacility' | 'Spaceport' | 'Airbase' | 'Silo' | 'Dockyard';
  ownerCountryId: number;
  isPlayer: boolean;
  offsetY: number;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
}

export interface ProjectedRaidMarker {
  countryId: number;
  countryName: string;
  isAtWar: boolean;
  isSelected: boolean;
  cooldownDays: number;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
}

export interface ProjectedFleetMarker {
  id: string;
  name: string;
  ownerCountryId: number;
  countryName: string;
  colorRgb: [number, number, number];
  flagshipClass: ShipClassType;
  ships: number;
  mission: NavalMissionType;
  status: NavyFleetState['status'];
  hpPct: number;
  isPlayer: boolean;
  isEnemy: boolean;
  isSelected: boolean;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
}

export interface ScreenOverlayFrame {
  battles: ProjectedBattleBubble[];
  labels: ProjectedCountryLabel[];
  cities: ProjectedCityLabel[];
  facilities: ProjectedFacilityMarker[];
  raids: ProjectedRaidMarker[];
  fleets: ProjectedFleetMarker[];
  counters: ProjectedDivisionCounter[];
  selectionBox: { x0: number; y0: number; x1: number; y1: number } | null;
}

export function extractLandMaskFromImage(
  img: HTMLImageElement,
  gridW = 960,
  gridH = 360
): Uint8Array {
  const canvas = document.createElement('canvas');
  canvas.width = gridW;
  canvas.height = gridH;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, gridW, gridH);
  const data = ctx.getImageData(0, 0, gridW, gridH).data;
  const mask = new Uint8Array(gridW * gridH);
  for (let i = 0; i < gridW * gridH; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const sum = r + g + b;
    // Ocean in TerrainMap_ee29291a.png is blue-dominant (b > g and b > r); boreal forests have g >= b
    const isOcean = sum < 36 || (b > r + 10 && b >= g + 2 && sum < 255);
    mask[i] = isOcean ? 0 : 1;
  }
  // Fill single-pixel inland forest noise holes
  const smoothed = new Uint8Array(mask);
  for (let y = 1; y < gridH - 1; y++) {
    for (let x = 1; x < gridW - 1; x++) {
      const idx = y * gridW + x;
      if (mask[idx] === 0) {
        const landNbrs = mask[idx - 1] + mask[idx + 1] + mask[idx - gridW] + mask[idx + gridW];
        if (landNbrs >= 3) smoothed[idx] = 1;
      }
    }
  }
  return smoothed;
}

export class WorldScene {
  public readonly worldView: WorldViewMode;
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly globeSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), GLOBE_RADIUS);

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private terrainMat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
  private readonly scratchCanvas: HTMLCanvasElement;
  private readonly scratchCtx: CanvasRenderingContext2D;
  private readonly staticBaseCanvas: HTMLCanvasElement;
  private readonly staticBaseCtx: CanvasRenderingContext2D;
  private readonly overlayCanvas: HTMLCanvasElement;
  private readonly overlayCtx: CanvasRenderingContext2D;
  private readonly overlayTexture: THREE.CanvasTexture;
  private readonly overlayMesh: THREE.Mesh;
  private readonly dayNightTexture: THREE.CanvasTexture;
  private readonly dayNightMat: THREE.MeshBasicMaterial;
  private readonly dayNightMesh: THREE.Mesh;
  private dayNightPhase = 0;
  private readonly cloudTexture: THREE.CanvasTexture;
  private readonly cloudMat: THREE.MeshBasicMaterial;
  private readonly cloudMesh: THREE.InstancedMesh;
  private readonly clouds: Array<{ x: number; y: number; z: number; sx: number; sz: number; speed: number; rot: number }> = [];
  private readonly cloudDummyPos = new THREE.Vector3();
  private readonly cloudDummyScale = new THREE.Vector3();
  private readonly cloudDummyQuat = new THREE.Quaternion();
  private readonly cloudSpinQuat = new THREE.Quaternion();
  private readonly cloudUpAxis = new THREE.Vector3(0, 1, 0);
  private readonly cloudMatrix = new THREE.Matrix4();
  private readonly waterGridGroup = new THREE.Group();
  private readonly rtsLayer: RtsDetailLayer;
  private readonly rtsSpinQuat = new THREE.Quaternion();
  private localNightFactor = 0;
  private localTwilightFactor = 0;
  private readonly daySunColor = new THREE.Color('#fff3de');
  private readonly dawnSunColor = new THREE.Color('#ff9b54');
  private readonly nightSunColor = new THREE.Color('#6d94e8');
  private readonly baseHemiDayColor = new THREE.Color('#bfd9ff');
  private readonly baseHemiNightColor = new THREE.Color('#3b5998');
  private readonly baseBgDayColor = new THREE.Color('#07101c');
  private readonly baseBgNightColor = new THREE.Color('#040914');

  private readonly unitMeshes = new Map<
    string,
    {
      group: THREE.Group;
      bodyGroup: THREE.Group;
      divisionType: DivisionType;
      isAtSea: boolean;
      eraKey: UnitEra;
      selRing: THREE.Mesh;
      rotor?: THREE.Object3D;
      tailRotor?: THREE.Object3D;
      phaseOffset: number;
    }
  >();
  private readonly buildingMeshes = new Map<
    string,
    { group: THREE.Group; radar?: THREE.Object3D; ring?: THREE.Mesh; rtsDetail?: THREE.Group }
  >();
  private readonly fleetMeshes = new Map<string, { group: THREE.Group; selRing: THREE.Mesh; flagshipClass: ShipClassType; phaseOffset: number }>();
  private readonly cityMeshes = new Map<string, { group: THREE.Group; ownerId: number; rtsDetail?: THREE.Group }>();
  private readonly trainMeshes = new Map<string, THREE.Group>();
  private readonly subMeshes = new Map<string, { group: THREE.Group; selRing: THREE.Mesh }>();
  private readonly bomberMeshes = new Map<string, THREE.Group>();
  private readonly radMeshes = new Map<string, THREE.Group>();
  private readonly launchMeshes = new Map<string, THREE.Group>();
  private readonly satMeshes = new Map<string, THREE.Group>();
  private readonly missileVisuals = new Map<string, { group: THREE.Group; line: THREE.Line }>();
  private readonly airVisuals = new Map<string, THREE.Group>();
  private readonly explosionMeshes = new Map<string, THREE.Group>();
  private readonly disasterMeshes = new Map<string, THREE.Group>();
  private readonly wayLinesGroup = new THREE.Group();
  private readonly frontlineGroup = new THREE.Group();
  private readonly warfrontFxGroup = new THREE.Group();
  private readonly railwaysGroup = new THREE.Group();
  private readonly borderLinesGroup = new THREE.Group();
  private readonly highlightBordersGroup = new THREE.Group();
  private builtBorderScenarioSig = '';
  private builtHighlightBorderSig = '';
  private builtRailSig = '';
  private builtTrainEraKey = '';
  private builtUnitEraKey = '';
  private readonly flagImageCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();
  private readonly curvedLabelCountryIds = new Set<number>();

  // Shared 3D military/city/building asset geometries & materials (zero per-entity allocation)
  private readonly sharedRes = new WeakSet<object>();
  private readonly sharedGeoCache = new Map<string, THREE.BufferGeometry>();
  private readonly sharedMatCache = new Map<string, THREE.Material>();
  private sharedUnitAssets: {
    geos: Record<string, THREE.BufferGeometry>;
    mats: Record<string, THREE.Material>;
    shadowTex: THREE.CanvasTexture;
    countryAccentMats: Map<number, THREE.MeshStandardMaterial>;
  } | null = null;
  private combatFxPool: Array<{
    spark: THREE.Mesh;
    sparkMat: THREE.MeshBasicMaterial;
    smoke: THREE.Mesh;
    smokeMat: THREE.MeshBasicMaterial;
    arcPos: Float32Array;
    arcGeo: THREE.BufferGeometry;
    arcLine: THREE.Line;
    shell: THREE.Mesh;
  }> | null = null;
  private readonly combatTroopById = new Map<string, TroopUnitState>();
  private readonly combatSeenPairs = new Set<string>();
  private readonly aliveIdScratch = new Set<string>();

  private readonly scratchProjVec = new THREE.Vector3();
  private readonly scratchGlobePos = new THREE.Vector3();
  private readonly scratchGlobeNext = new THREE.Vector3();
  private readonly scratchNormal = new THREE.Vector3();
  private readonly scratchEast = new THREE.Vector3();
  private readonly scratchSouth = new THREE.Vector3();
  private readonly scratchTangent = new THREE.Vector3();
  private readonly scratchBasisMat = new THREE.Matrix4();
  private readonly scratchNdc = new THREE.Vector2();
  private readonly scratchHit = new THREE.Vector3();
  private lastOverlayEmitMs = 0;
  private lastOverlayEmitHeight = 56;
  private lastOverlayEmitTargetX = -4;
  private lastOverlayEmitTargetZ = -14;
  private lastOverlayRedrawMs = 0;
  private lastOverlayStaticControlSig = '';
  private lastProjectedReactSig = '';
  private readonly domOverlayStyleCache = new Map<string, { vis: string; tx: string }>();
  private animClockSec = 0;

  // Performance Optimization State & Telemetry
  private perf: PerformanceSettings = { ...OPTIMIZATION_PRESETS.balanced };
  private budgets!: ResolvedRenderBudgets;
  private maxTextureSize = 2048;
  private envTex: THREE.Texture | null = null;
  private terrainMeshRef: THREE.Mesh | null = null;
  private lastWaylinesCheckMs = 0;
  private lastWaylinesSig = '';
  private lastFrontlineCheckMs = 0;
  private lastFrontlineSig = '';
  private staticBaseSignature = '';
  private scratchImageData: ImageData | null = null;
  private readonly overlayColorLut = new Map<number, [number, number, number, number]>();
  private readonly dockyardWaterPosCache = new Map<string, Vec3>();
  private fpsSamples: number[] = [];
  private lastPerfEmitMs = 0;
  private lastRenderedPerfMs = performance.now();
  private lastVisible3dUnits = 0;

  // Camera target on XZ ground plane (Flat) & spherical orbit (Globe)
  public camTarget = new THREE.Vector3(-4, 0, -14); // Centered gracefully over North Atlantic / Europe / Americas
  public camHeight = 56;
  private camLon = 0.08;
  private camLat = 0.44;
  private camDistance = 94;
  private targetCamTarget = new THREE.Vector3(-4, 0, -14);
  private targetCamHeight = 56;
  private targetCamLon = 0.08;
  private targetCamLat = 0.44;
  private targetCamDistance = 94;
  private lastSyncedRtsMode = false;
  public isTitleMode = true;
  private titleTime = 0;

  // Input state (including Android multi-touch gestures)
  private readonly keysDown = new Set<string>();
  private isPanning = false;
  private panButton = -1;
  private lastMouse = { x: 0, y: 0 };
  private dragStart = { x: 0, y: 0 };
  private isBoxSelecting = false;
  private selectionBox: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private isPaintingConference = false;
  private isPaintingTerritory = false;
  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartCamVal = 56;
  private pinchPrevMid: { x: number; y: number } | null = null;
  private isTouchPanning = false;
  private touchActionMode: 'auto' | 'pan' | 'order' = 'auto';
  private mouseViewportPos: { x: number; y: number } | null = null;

  // Zero-lag 60fps DOM overlay anchor registry (avoids React re-render lag on fast camera pan)
  private domOverlayRoot: HTMLElement | null = null;
  private viewportW = 1;
  private viewportH = 1;
  private readonly overlayAnchors = new Map<
    string,
    { worldX: number; worldY: number; worldZ: number; offsetY: number; isCenter: boolean; troopRef?: TroopUnitState }
  >();
  private baseTerrainTex: THREE.Texture | null = null;
  private bumpTerrainTex: THREE.Texture | null = null;
  private initialTerrainImage: HTMLImageElement | undefined;
  private currentQualityKey = '';

  // Overlay cache invalidation key
  private lastOverlaySignature = '';
  private rafId = 0;
  private lastFrameMs = performance.now();
  private isSoftwareGl = false;
  private isDisposed = false;
  private suspended = false;
  private deepZoomFired = false;
  private zoomingInIntent = false;

  public onOverlayUpdate: ((frame: ScreenOverlayFrame) => void) | null = null;
  public onCountryClicked: ((countryId: number | null) => void) | null = null;
  public onStateDirty: (() => void) | null = null;
  public onPerfMetrics: ((metrics: PerfMetricsSnapshot) => void) | null = null;
  public onDeepZoomEnterTactical: ((worldPos: Vec3) => void) | null = null;
  public onPlayerCityClicked: ((cityId: string) => void) | null = null;

  constructor(
    container: HTMLElement,
    private readonly engine: GrandStrategyEngine,
    terrainImage?: HTMLImageElement,
    initialPerf?: PerformanceSettings,
    worldView: WorldViewMode = 'flat'
  ) {
    this.worldView = worldView;
    this.container = container;
    this.initialTerrainImage = terrainImage;
    if (initialPerf) this.perf = { ...initialPerf };

    this.scene = new THREE.Scene();
    this.baseBgDayColor.set(
      worldView === 'globe' ? '#040913' : engine.grid.mapPreset === 'leonida' ? '#2c66a5' : '#07101c'
    );
    this.scene.background = this.baseBgDayColor.clone();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.viewportW = w;
    this.viewportH = h;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 450);

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.perf.preset !== 'potato' && this.perf.preset !== 'super_fps',
      powerPreference: 'high-performance',
    });
    // Detect software GL (SwiftShader / llvmpipe) to ensure crisp frame pacing
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      const baseRenderer = String(gl.getParameter(gl.RENDERER) ?? '');
      this.isSoftwareGl = /SwiftShader|llvmpipe|Software|Angle.*SwiftShader/i.test(`${unmasked} ${baseRenderer}`);
    } catch {
      this.isSoftwareGl = false;
    }

    const maxTex = this.renderer.capabilities?.maxTextureSize ?? 2048;
    this.maxTextureSize = maxTex;
    this.budgets = resolveRenderBudgets(this.perf, maxTex, this.isSoftwareGl, window.devicePixelRatio || 1);
    this.engine.setSimScalingMode(this.budgets.simScaling);

    this.renderer.setPixelRatio(this.budgets.pixelRatio);
    this.renderer.setSize(w, h);
    this.renderer.toneMapping =
      this.budgets.shaderQuality === 'fast_lambert' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    // PMREM Environment + Key/Fill Lights (skip expensive cubemap IBL on minimal/low VRAM & software GL)
    if (this.budgets.gsPmremEnabled) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmrem.dispose();
    }

    this.hemiLight = new THREE.HemisphereLight('#bfd9ff', '#1a2433', this.budgets.gsPmremEnabled ? 0.85 : 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2dd', this.budgets.gsPmremEnabled ? 1.35 : 1.55);
    this.sunLight.position.set(45, 95, 35);
    this.scene.add(this.sunLight);

    this.currentQualityKey = `${this.budgets.vramTier}:${this.budgets.shaderQuality}`;

    // Terrain Plane (240 x 90 on XZ) — Hardware-budgeted canvas resolution & mipmaps
    let baseTex: THREE.Texture;
    let bumpTex: THREE.Texture | null = null;
    if (this.engine.grid.countryPolygons) {
      const terrainW = this.budgets.gsTerrainW;
      const terrainH = this.budgets.gsTerrainH;
      const proc =
        this.engine.grid.mapPreset === 'leonida'
          ? generateLeonidaWorldTerrain(this.engine.grid.countryPolygons, terrainW, terrainH, terrainImage)
          : generateAlignedWorldTerrain(this.engine.grid.countryPolygons, terrainW, terrainH);
      baseTex = new THREE.CanvasTexture(proc.albedoCanvas);
      if (this.budgets.vramTier === 'minimal') {
        baseTex.generateMipmaps = false;
        baseTex.minFilter = THREE.LinearFilter;
      }
      if (this.budgets.gsBumpEnabled) {
        bumpTex = new THREE.CanvasTexture(proc.bumpCanvas);
        bumpTex.anisotropy = this.budgets.gsAnisotropy;
      }
      if (this.engine.grid.mapPreset === 'leonida' && !terrainImage) {
        const leoImg = new Image();
        leoImg.crossOrigin = 'anonymous';
        leoImg.onload = () => {
          if (this.isDisposed || !this.engine.grid.countryPolygons) return;
          this.initialTerrainImage = leoImg;
          const refreshed = generateLeonidaWorldTerrain(
            this.engine.grid.countryPolygons,
            this.budgets.gsTerrainW,
            this.budgets.gsTerrainH,
            leoImg
          );
          const nextTex = new THREE.CanvasTexture(refreshed.albedoCanvas);
          nextTex.colorSpace = THREE.SRGBColorSpace;
          nextTex.anisotropy = this.budgets.gsAnisotropy;
          if (this.budgets.vramTier === 'minimal') {
            nextTex.generateMipmaps = false;
            nextTex.minFilter = THREE.LinearFilter;
          }
          this.baseTerrainTex?.dispose();
          this.baseTerrainTex = nextTex;
          this.terrainMat.map = nextTex;
          this.terrainMat.needsUpdate = true;
        };
        leoImg.src = '/assets/leonida_map_clean.jpg';
      }
    } else if (terrainImage) {
      baseTex = new THREE.Texture(terrainImage);
      baseTex.needsUpdate = true;
    } else {
      baseTex = this.createFallbackTerrainTexture();
    }
    baseTex.colorSpace = THREE.SRGBColorSpace;
    baseTex.anisotropy = this.budgets.gsAnisotropy;
    this.baseTerrainTex = baseTex;
    this.bumpTerrainTex = bumpTex;

    this.terrainMat = (this.budgets.shaderQuality === 'fast_lambert'
      ? new THREE.MeshLambertMaterial({ map: baseTex })
      : new THREE.MeshStandardMaterial({
          map: baseTex,
          ...(bumpTex ? { bumpMap: bumpTex, bumpScale: 0.44 } : {}),
          roughness: 0.84,
          metalness: 0.06,
        })) as THREE.MeshStandardMaterial;
    if (this.worldView === 'globe') {
      const segW = this.budgets.gsGlobeSegW;
      const segH = this.budgets.gsGlobeSegH;
      const coreGeo = new THREE.SphereGeometry(GLOBE_RADIUS - 0.08, Math.max(32, Math.round(segW * 0.6)), Math.max(20, Math.round(segH * 0.6)));
      const coreMat =
        this.budgets.shaderQuality === 'fast_lambert'
          ? new THREE.MeshLambertMaterial({ color: '#091b30' })
          : new THREE.MeshStandardMaterial({ color: '#091b30', roughness: 0.88, metalness: 0.06 });
      this.scene.add(new THREE.Mesh(coreGeo, coreMat));

      const terrainGeo = new THREE.SphereGeometry(
        GLOBE_RADIUS,
        segW,
        segH,
        -Math.PI / 2,
        Math.PI * 2,
        GLOBE_THETA_START,
        GLOBE_MAP_LAT_SPAN_RAD
      );
      this.terrainMeshRef = new THREE.Mesh(terrainGeo, this.terrainMat);
      this.scene.add(this.terrainMeshRef);

      const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS + 0.55, Math.max(24, Math.round(segW * 0.45)), Math.max(16, Math.round(segH * 0.45)));
      const atmoMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.1,
        depthWrite: false,
      });
      this.scene.add(new THREE.Mesh(atmoGeo, atmoMat));
    } else {
      const terrainGeo = new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_HEIGHT);
      const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
      terrainMesh.rotation.x = -Math.PI / 2;
      terrainMesh.position.y = 0;
      this.terrainMeshRef = terrainMesh;
      this.scene.add(terrainMesh);
    }

    // Subtle cartographic lat/lon graticule grid
    this.buildWaterGraticuleGrid();
    this.waterGridGroup.visible = this.perf.showWaterGrid;
    this.scene.add(this.waterGridGroup);

    // Political Territory / Border / Alliance / Build-Mode Overlay Plane or Sphere
    this.scratchCanvas = document.createElement('canvas');
    this.scratchCanvas.width = engine.grid.gridW;
    this.scratchCanvas.height = engine.grid.gridH;
    this.scratchCtx = this.scratchCanvas.getContext('2d')!;

    const texW = this.budgets.gsOverlayW;
    const texH = this.budgets.gsOverlayH;

    this.staticBaseCanvas = document.createElement('canvas');
    this.staticBaseCanvas.width = texW;
    this.staticBaseCanvas.height = texH;
    this.staticBaseCtx = this.staticBaseCanvas.getContext('2d')!;

    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.width = texW;
    this.overlayCanvas.height = texH;
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;
    this.overlayTexture = new THREE.CanvasTexture(this.overlayCanvas);
    this.overlayTexture.colorSpace = THREE.SRGBColorSpace;
    this.overlayTexture.anisotropy = Math.min(4, this.budgets.gsAnisotropy);
    this.overlayTexture.magFilter = THREE.LinearFilter;
    this.overlayTexture.minFilter = THREE.LinearFilter;
    this.overlayTexture.generateMipmaps = false;

    const overlayMat = new THREE.MeshBasicMaterial({
      map: this.overlayTexture,
      transparent: true,
      depthWrite: false,
      opacity: this.engine.grid.mapPreset === 'leonida' ? 0.68 : 0.86,
    });
    if (this.worldView === 'globe') {
      this.overlayMesh = new THREE.Mesh(
        new THREE.SphereGeometry(
          GLOBE_RADIUS + 0.03,
          this.budgets.gsGlobeSegW,
          this.budgets.gsGlobeSegH,
          -Math.PI / 2,
          Math.PI * 2,
          GLOBE_THETA_START,
          GLOBE_MAP_LAT_SPAN_RAD
        ),
        overlayMat
      );
    } else {
      this.overlayMesh = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_HEIGHT), overlayMat);
      this.overlayMesh.rotation.x = -Math.PI / 2;
      this.overlayMesh.position.y = 0.03;
    }
    this.scene.add(this.overlayMesh);

    // Day / Night Terminator Band (smooth wall-clock solar progression, legible at night)
    this.dayNightTexture = this.createDayNightTerminatorTexture();
    if (this.engine.grid.mapPreset === 'leonida') {
      this.dayNightTexture.repeat.set(0.26, 1);
    }
    this.dayNightMat = new THREE.MeshBasicMaterial({
      map: this.dayNightTexture,
      transparent: true,
      depthWrite: false,
      opacity: 1,
    });
    if (this.worldView === 'globe') {
      this.dayNightMesh = new THREE.Mesh(
        new THREE.SphereGeometry(
          GLOBE_RADIUS + 0.036,
          96,
          56,
          -Math.PI / 2,
          Math.PI * 2,
          GLOBE_THETA_START,
          GLOBE_MAP_LAT_SPAN_RAD
        ),
        this.dayNightMat
      );
    } else {
      this.dayNightMesh = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_HEIGHT), this.dayNightMat);
      this.dayNightMesh.rotation.x = -Math.PI / 2;
      this.dayNightMesh.position.y = 0.036;
    }
    this.dayNightMesh.renderOrder = 2;
    this.dayNightMesh.visible = this.perf.showDayNight !== false;
    this.scene.add(this.dayNightMesh);

    // Sparse, Soft, Zoom-Fading Ambient Cloud Layer (unobtrusive overviews, clears when zoomed in)
    this.cloudTexture = this.createSoftCloudTexture();
    const cloudGeo = new THREE.PlaneGeometry(1, 1);
    cloudGeo.rotateX(-Math.PI / 2);
    this.cloudMat = new THREE.MeshBasicMaterial({
      map: this.cloudTexture,
      color: '#f8fafc',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cloudCount = 24;
    this.cloudMesh = new THREE.InstancedMesh(cloudGeo, this.cloudMat, cloudCount);
    this.cloudMesh.frustumCulled = false;
    this.cloudMesh.renderOrder = 6;
    this.initCloudInstances(cloudCount);
    this.cloudMesh.visible = this.perf.showClouds !== false;
    this.scene.add(this.cloudMesh);

    this.scene.add(this.borderLinesGroup);
    this.scene.add(this.highlightBordersGroup);
    this.scene.add(this.railwaysGroup);
    this.scene.add(this.frontlineGroup);
    this.scene.add(this.warfrontFxGroup);
    this.scene.add(this.wayLinesGroup);

    this.rtsLayer = new RtsDetailLayer(this.isSoftwareGl, this.budgets);
    this.scene.add(this.rtsLayer.rootGroup);

    this.bindEvents();
    this.redrawOverlayIfNeeded();
    this.updateCameraTransform();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.startLoop();
  }

  private worldToScene(wx: number, wy: number, wz: number, out: THREE.Vector3): THREE.Vector3 {
    if (this.worldView === 'flat') {
      return out.set(wx, wy, wz);
    }
    const r = GLOBE_RADIUS + wy * 0.85;
    const u = wx / WORLD_WIDTH + 0.5;
    const v = wz / WORLD_HEIGHT + 0.5;
    const lon = (u - 0.5) * Math.PI * 2;
    const lat = GLOBE_MAP_LAT_TOP_RAD - v * GLOBE_MAP_LAT_SPAN_RAD;
    const cosLat = Math.cos(lat);
    return out.set(r * cosLat * Math.sin(lon), r * Math.sin(lat), r * cosLat * Math.cos(lon));
  }

  private isScenePointFrontFacing(scenePt: THREE.Vector3): boolean {
    if (this.worldView === 'flat') return true;
    this.scratchNormal.copy(scenePt).normalize();
    this.scratchTangent.copy(this.camera.position).sub(scenePt);
    return this.scratchNormal.dot(this.scratchTangent) > 0.05;
  }

  private orientObjectOnSurface(obj: THREE.Object3D, wx: number, wy: number, wz: number): void {
    this.worldToScene(wx, wy, wz, obj.position);
    if (this.worldView === 'flat') {
      obj.quaternion.identity();
      return;
    }
    const u = wx / WORLD_WIDTH + 0.5;
    const lon = (u - 0.5) * Math.PI * 2;
    this.scratchNormal.copy(obj.position).normalize();
    this.scratchEast.set(Math.cos(lon), 0, -Math.sin(lon)).normalize();
    this.scratchSouth.crossVectors(this.scratchEast, this.scratchNormal).normalize();
    this.scratchBasisMat.makeBasis(this.scratchEast, this.scratchNormal, this.scratchSouth);
    obj.quaternion.setFromRotationMatrix(this.scratchBasisMat);
  }

  private orientRtsSurfacePoint: SurfaceOrientFn = (wx, wy, wz, outPos, outQuat, yaw = 0) => {
    this.worldToScene(wx, wy, wz, outPos);
    if (this.worldView === 'flat') {
      outQuat.setFromAxisAngle(this.cloudUpAxis, yaw);
      return;
    }
    const u = wx / WORLD_WIDTH + 0.5;
    const lon = (u - 0.5) * Math.PI * 2;
    this.scratchNormal.copy(outPos).normalize();
    this.scratchEast.set(Math.cos(lon), 0, -Math.sin(lon)).normalize();
    this.scratchSouth.crossVectors(this.scratchEast, this.scratchNormal).normalize();
    this.scratchBasisMat.makeBasis(this.scratchEast, this.scratchNormal, this.scratchSouth);
    outQuat.setFromRotationMatrix(this.scratchBasisMat);
    if (yaw !== 0) {
      this.rtsSpinQuat.setFromAxisAngle(this.cloudUpAxis, yaw);
      outQuat.multiply(this.rtsSpinQuat);
    }
  };

  private pushSubdividedWorldSegment(
    positions: number[],
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number
  ): void {
    if (this.worldView === 'flat') {
      positions.push(x0, y0, z0, x1, y1, z1);
      return;
    }
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.min(24, Math.ceil(dist / 2.2)));
    let px = 0;
    let py = 0;
    let pz = 0;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      this.worldToScene(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, this.scratchGlobePos);
      if (s > 0) {
        positions.push(px, py, pz, this.scratchGlobePos.x, this.scratchGlobePos.y, this.scratchGlobePos.z);
      }
      px = this.scratchGlobePos.x;
      py = this.scratchGlobePos.y;
      pz = this.scratchGlobePos.z;
    }
  }

  private buildWaterGraticuleGrid(): void {
    const pts: THREE.Vector3[] = [];
    const halfW = WORLD_WIDTH / 2;
    const halfH = WORLD_HEIGHT / 2;
    if (this.worldView === 'globe') {
      for (let x = -100; x <= 100; x += 20) {
        for (let z = -halfH; z < halfH; z += 4.5) {
          const zNext = Math.min(halfH, z + 4.5);
          pts.push(
            this.worldToScene(x, 0.015, z, new THREE.Vector3()),
            this.worldToScene(x, 0.015, zNext, new THREE.Vector3())
          );
        }
      }
      for (let z = -30; z <= 30; z += 15) {
        for (let x = -halfW; x < halfW; x += 5) {
          const xNext = Math.min(halfW, x + 5);
          pts.push(
            this.worldToScene(x, 0.015, z, new THREE.Vector3()),
            this.worldToScene(xNext, 0.015, z, new THREE.Vector3())
          );
        }
      }
    } else {
      for (let x = -100; x <= 100; x += 20) {
        pts.push(new THREE.Vector3(x, 0.015, -halfH), new THREE.Vector3(x, 0.015, halfH));
      }
      for (let z = -30; z <= 30; z += 15) {
        pts.push(new THREE.Vector3(-halfW, 0.015, z), new THREE.Vector3(halfW, 0.015, z));
      }
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: '#1e3a5f', transparent: true, opacity: 0.25 });
    this.waterGridGroup.add(new THREE.LineSegments(geo, mat));
  }

  public applyPerformanceSettings(next: PerformanceSettings): void {
    const glowChanged = this.perf.showBorderGlow !== next.showBorderGlow;
    const mapVisualChanged =
      this.perf.showMapFlags !== next.showMapFlags || this.perf.showCurvedLabels !== next.showCurvedLabels;
    this.perf = { ...next };
    const prevBudgets = this.budgets;
    this.budgets = resolveRenderBudgets(this.perf, this.maxTextureSize, this.isSoftwareGl, window.devicePixelRatio || 1);
    this.rtsLayer.setBudgets(this.budgets);
    this.engine.setSimScalingMode(this.budgets.simScaling);

    const nextQualityKey = `${this.budgets.vramTier}:${this.budgets.shaderQuality}`;
    const qualityChanged = nextQualityKey !== this.currentQualityKey;
    const shaderChanged = prevBudgets?.shaderQuality !== this.budgets.shaderQuality;

    this.waterGridGroup.visible = this.perf.showWaterGrid;
    this.dayNightMesh.visible = this.perf.showDayNight !== false;
    this.cloudMesh.visible = this.perf.showClouds !== false;
    if (this.perf.showDayNight === false) {
      this.sunLight.position.set(45, 95, 35);
      this.sunLight.color.set('#fff2dd');
      this.sunLight.intensity = this.budgets.gsPmremEnabled ? 1.35 : 1.55;
      this.hemiLight.intensity = this.budgets.gsPmremEnabled ? 0.85 : 1.15;
    }

    this.renderer.toneMapping =
      this.budgets.shaderQuality === 'fast_lambert' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(this.budgets.pixelRatio);
    this.handleResize();

    if (this.budgets.gsPmremEnabled && !this.envTex) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmrem.dispose();
    } else if (!this.budgets.gsPmremEnabled && this.envTex) {
      this.scene.environment = null;
      this.envTex.dispose();
      this.envTex = null;
    }

    if (qualityChanged) {
      this.currentQualityKey = nextQualityKey;
      const texW = this.budgets.gsOverlayW;
      const texH = this.budgets.gsOverlayH;
      if (this.staticBaseCanvas.width !== texW || this.staticBaseCanvas.height !== texH) {
        this.staticBaseCanvas.width = texW;
        this.staticBaseCanvas.height = texH;
        this.overlayCanvas.width = texW;
        this.overlayCanvas.height = texH;
        this.overlayTexture.anisotropy = Math.min(4, this.budgets.gsAnisotropy);
        this.overlayTexture.needsUpdate = true;
      }
      if (this.engine.grid.countryPolygons) {
        const terrainW = this.budgets.gsTerrainW;
        const terrainH = this.budgets.gsTerrainH;
        const proc =
          this.engine.grid.mapPreset === 'leonida'
            ? generateLeonidaWorldTerrain(this.engine.grid.countryPolygons, terrainW, terrainH, this.initialTerrainImage)
            : generateAlignedWorldTerrain(this.engine.grid.countryPolygons, terrainW, terrainH);
        const nextBase = new THREE.CanvasTexture(proc.albedoCanvas);
        nextBase.colorSpace = THREE.SRGBColorSpace;
        nextBase.anisotropy = this.budgets.gsAnisotropy;
        if (this.budgets.vramTier === 'minimal') {
          nextBase.generateMipmaps = false;
          nextBase.minFilter = THREE.LinearFilter;
        }
        this.baseTerrainTex?.dispose();
        this.baseTerrainTex = nextBase;

        if (this.budgets.gsBumpEnabled) {
          const nextBump = new THREE.CanvasTexture(proc.bumpCanvas);
          nextBump.anisotropy = this.budgets.gsAnisotropy;
          this.bumpTerrainTex?.dispose();
          this.bumpTerrainTex = nextBump;
        } else {
          this.bumpTerrainTex?.dispose();
          this.bumpTerrainTex = null;
        }

        const nextTerrainMat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial =
          this.budgets.shaderQuality === 'fast_lambert'
            ? new THREE.MeshLambertMaterial({ map: nextBase })
            : new THREE.MeshStandardMaterial({
                map: nextBase,
                ...(this.bumpTerrainTex ? { bumpMap: this.bumpTerrainTex, bumpScale: 0.44 } : {}),
                roughness: 0.84,
                metalness: 0.06,
              });
        this.terrainMat.dispose();
        this.terrainMat = nextTerrainMat;
        if (this.terrainMeshRef) {
          this.terrainMeshRef.material = nextTerrainMat;
        }
      }
    }

    if (shaderChanged && this.sharedUnitAssets) {
      // Rebuild shared unit materials using Lambert/PBR on next sync
      for (const m of Object.values(this.sharedUnitAssets.mats)) m.dispose();
      for (const m of this.sharedUnitAssets.countryAccentMats.values()) m.dispose();
      this.sharedUnitAssets = null;
      for (const entry of this.unitMeshes.values()) {
        this.scene.remove(entry.group);
      }
      this.unitMeshes.clear();
    }
    if (shaderChanged || qualityChanged) {
      for (const entry of this.buildingMeshes.values()) {
        this.scene.remove(entry.group);
      }
      this.buildingMeshes.clear();
      for (const entry of this.cityMeshes.values()) {
        this.scene.remove(entry.group);
      }
      this.cityMeshes.clear();
    }

    if (glowChanged || mapVisualChanged || qualityChanged) {
      this.staticBaseSignature = '';
      this.lastOverlaySignature = '';
      this.lastProjectedReactSig = '';
    }
  }

  private createDayNightTerminatorTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 1;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0.0, 'rgba(8, 16, 40, 0.34)');
    grad.addColorStop(0.28, 'rgba(8, 16, 40, 0.34)');
    grad.addColorStop(0.35, 'rgba(255, 152, 86, 0.08)');
    grad.addColorStop(0.4, 'rgba(255, 224, 168, 0.0)');
    grad.addColorStop(0.7, 'rgba(255, 224, 168, 0.0)');
    grad.addColorStop(0.75, 'rgba(255, 142, 74, 0.09)');
    grad.addColorStop(0.82, 'rgba(10, 18, 44, 0.34)');
    grad.addColorStop(1.0, 'rgba(8, 16, 40, 0.34)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 1);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  private createSoftCloudTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 128);
    const puffs = [
      { x: 128, y: 64, rx: 78, ry: 40, a: 0.48 },
      { x: 86, y: 68, rx: 56, ry: 32, a: 0.42 },
      { x: 170, y: 66, rx: 54, ry: 30, a: 0.42 },
      { x: 112, y: 48, rx: 46, ry: 28, a: 0.38 },
      { x: 148, y: 50, rx: 44, ry: 26, a: 0.36 },
      { x: 64, y: 74, rx: 38, ry: 22, a: 0.25 },
      { x: 192, y: 74, rx: 36, ry: 20, a: 0.24 },
    ];
    for (const p of puffs) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, p.ry / p.rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.rx);
      g.addColorStop(0, `rgba(255, 255, 255, ${p.a})`);
      g.addColorStop(0.55, `rgba(241, 247, 255, ${(p.a * 0.45).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  private initCloudInstances(count: number): void {
    const isLeonida = this.engine.grid.mapPreset === 'leonida';
    const xSpan = isLeonida ? 66 : 228;
    const zSpan = isLeonida ? 62 : 76;
    for (let i = 0; i < count; i++) {
      // Deterministic golden-ratio distribution so clouds never clump into an ugly grid
      const hx = ((i * 0.6180339887) % 1) - 0.5;
      const hz = (((i * 0.3819660113 + 0.17) % 1) - 0.5);
      const sizeRand = (i * 0.754877) % 1;
      const w = isLeonida ? 3.4 + sizeRand * 3.2 : 6.2 + sizeRand * 6.5;
      const h = w * (0.48 + ((i * 0.29) % 0.16));
      this.clouds.push({
        x: hx * xSpan,
        y: (isLeonida ? 2.1 : 2.6) + (i % 5) * 0.22,
        z: hz * zSpan,
        sx: w,
        sz: h,
        speed: (isLeonida ? 0.45 : 0.72) + (i % 4) * 0.18,
        rot: ((i * 1.13) % Math.PI) - Math.PI * 0.5,
      });
    }
    this.updateCloudMatrices(0);
  }

  private updateCloudMatrices(dt: number): void {
    if (this.perf.showClouds === false) {
      this.cloudMesh.visible = false;
      return;
    }
    // Fade clouds smoothly as player zooms in so close-up units & borders stay 100% unobstructed
    const zoomFade = Math.max(0, Math.min(1, (this.camHeight - 14) / 14));
    const maxOpacity = this.engine.grid.mapPreset === 'leonida' ? 0.14 : 0.17;
    const effOpacity = maxOpacity * zoomFade;
    if (effOpacity < 0.01) {
      this.cloudMesh.visible = false;
      return;
    }
    this.cloudMesh.visible = true;
    this.cloudMat.opacity = effOpacity;

    const isLeonida = this.engine.grid.mapPreset === 'leonida';
    const halfSpanX = isLeonida ? 36 : 122;

    for (let i = 0; i < this.clouds.length; i++) {
      const cl = this.clouds[i];
      cl.x += cl.speed * dt;
      if (cl.x > halfSpanX) cl.x = -halfSpanX;

      if (this.worldView === 'globe') {
        this.worldToScene(cl.x, cl.y, cl.z, this.cloudDummyPos);
        this.scratchNormal.copy(this.cloudDummyPos).normalize();
        this.cloudDummyQuat.setFromUnitVectors(this.cloudUpAxis, this.scratchNormal);
        this.cloudSpinQuat.setFromAxisAngle(this.cloudUpAxis, cl.rot);
        this.cloudDummyQuat.multiply(this.cloudSpinQuat);
        this.cloudDummyScale.set(cl.sx * 0.34, 1, cl.sz * 0.34);
      } else {
        this.cloudDummyPos.set(cl.x, cl.y, cl.z);
        this.cloudDummyQuat.setFromAxisAngle(this.cloudUpAxis, cl.rot);
        this.cloudDummyScale.set(cl.sx, 1, cl.sz);
      }
      this.cloudMatrix.compose(this.cloudDummyPos, this.cloudDummyQuat, this.cloudDummyScale);
      this.cloudMesh.setMatrixAt(i, this.cloudMatrix);
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
  }

  private updateAtmosphere(rawDt: number): void {
    const dayNightOn = this.perf.showDayNight !== false;
    this.dayNightMesh.visible = dayNightOn;
    const cityGlassMat = this.sharedMatCache.get('cityGlass') as THREE.MeshStandardMaterial | undefined;
    const cottageGlowMat = this.sharedMatCache.get('cottageGlowMat') as THREE.MeshStandardMaterial | undefined;
    const siloBeaconMat = this.sharedMatCache.get('siloBeaconMat') as THREE.MeshStandardMaterial | undefined;
    const runwayLightMat = this.sharedMatCache.get('runwayLightMat') as THREE.MeshStandardMaterial | undefined;
    const atcGlassMat = this.sharedMatCache.get('atcGlassMat') as THREE.MeshStandardMaterial | undefined;

    if (dayNightOn) {
      // Smooth wall-clock solar progression (~96s full cycle, immune to 5x game speed strobing)
      this.dayNightPhase = (this.dayNightPhase + rawDt * 0.065) % (Math.PI * 2);
      const norm = this.dayNightPhase / (Math.PI * 2);
      this.dayNightTexture.offset.x = norm;

      // Exact local solar UV at the camera target matching dayNightTexture stops
      const isLeonida = this.engine.grid.mapPreset === 'leonida';
      const repeatX = isLeonida && this.worldView === 'flat' ? 0.26 : 1;
      const camU = Math.max(0, Math.min(1, this.camTarget.x / WORLD_WIDTH + 0.5));
      const texU = (((camU * repeatX + norm) % 1) + 1) % 1;

      let localNight = 0;
      let localTwilight = 0;
      if (texU < 0.28 || texU >= 0.82) {
        localNight = 1;
      } else if (texU < 0.35) {
        const k = (texU - 0.28) / 0.07;
        localNight = 1 - k * 0.65;
        localTwilight = k;
      } else if (texU < 0.40) {
        const k = (texU - 0.35) / 0.05;
        localNight = 0.35 * (1 - k);
        localTwilight = 1 - k;
      } else if (texU <= 0.70) {
        localNight = 0;
        localTwilight = 0;
      } else if (texU <= 0.75) {
        const k = (texU - 0.70) / 0.05;
        localNight = k * 0.35;
        localTwilight = k;
      } else {
        const k = (texU - 0.75) / 0.07;
        localNight = 0.35 + k * 0.65;
        localTwilight = 1 - k;
      }
      this.localNightFactor = localNight;
      this.localTwilightFactor = localTwilight;

      if (this.worldView === 'globe') {
        const sunLon = -this.dayNightPhase;
        this.sunLight.position.set(Math.sin(sunLon) * 140, 26, Math.cos(sunLon) * 140);
        this.sunLight.color.copy(this.daySunColor).lerp(this.dawnSunColor, localTwilight * 0.6).lerp(this.nightSunColor, localNight * 0.4);
        this.sunLight.intensity = (this.isSoftwareGl ? 1.55 : 1.42) * (1 - localNight * 0.32);
        this.hemiLight.color.copy(this.baseHemiDayColor).lerp(this.baseHemiNightColor, localNight * 0.55);
        this.hemiLight.intensity = (this.isSoftwareGl ? 1.05 : 0.82) * (1 - localNight * 0.24);
      } else {
        const az = this.dayNightPhase;
        this.sunLight.position.set(Math.sin(az) * 75, 88, 30 + Math.cos(az) * 22);
        const rtsAtmosphereWeight = this.isTitleMode ? 0.2 : 0.35 + 0.65 * Math.max(0, Math.min(1, (24 - this.camHeight) / 14));
        const effNight = localNight * rtsAtmosphereWeight;
        const effTwilight = localTwilight * rtsAtmosphereWeight;

        this.sunLight.color
          .copy(this.daySunColor)
          .lerp(this.dawnSunColor, effTwilight * 0.78)
          .lerp(this.nightSunColor, effNight * 0.72);
        this.sunLight.intensity = (this.isSoftwareGl ? 1.5 : 1.38) * (1 - effNight * 0.42);
        this.hemiLight.color.copy(this.baseHemiDayColor).lerp(this.baseHemiNightColor, effNight * 0.72);
        this.hemiLight.intensity = (this.isSoftwareGl ? 1.12 : 0.86) * (1 - effNight * 0.34);

        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.copy(this.baseBgDayColor).lerp(this.baseBgNightColor, effNight * 0.65);
        }
      }

      if (cityGlassMat) {
        cityGlassMat.emissive.set('#fbbf24');
        cityGlassMat.emissiveIntensity = 0.26 + localNight * 1.15 + localTwilight * 0.45;
      }
      if (cottageGlowMat) {
        cottageGlowMat.emissiveIntensity = 0.22 + localNight * 1.35 + localTwilight * 0.55;
      }
      if (runwayLightMat) {
        runwayLightMat.emissiveIntensity = 0.55 + localNight * 1.55;
      }
      if (atcGlassMat) {
        atcGlassMat.emissiveIntensity = 0.55 + localNight * 1.1;
      }
      if (siloBeaconMat) {
        siloBeaconMat.emissiveIntensity = 0.7 + (0.5 + 0.5 * Math.sin(this.animClockSec * 4.2)) * (0.65 + localNight * 1.1);
      }
      this.cloudMat.color.set('#edf4ff').lerp(this.nightSunColor, localNight * 0.38);
    } else {
      this.localNightFactor = 0;
      this.localTwilightFactor = 0;
      this.sunLight.color.copy(this.daySunColor);
      this.sunLight.intensity = this.isSoftwareGl ? 1.55 : 1.35;
      this.hemiLight.color.copy(this.baseHemiDayColor);
      this.hemiLight.intensity = this.isSoftwareGl ? 1.15 : 0.85;
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.baseBgDayColor);
      }
      if (cityGlassMat) {
        cityGlassMat.emissive.set('#1e3a8a');
        cityGlassMat.emissiveIntensity = 0.25;
      }
      if (cottageGlowMat) cottageGlowMat.emissiveIntensity = 0.25;
      if (runwayLightMat) runwayLightMat.emissiveIntensity = 0.5;
      if (atcGlassMat) atcGlassMat.emissiveIntensity = 0.5;
      if (siloBeaconMat) siloBeaconMat.emissiveIntensity = 0.85;
      this.cloudMat.color.set('#f8fafc');
    }

    this.updateCloudMatrices(rawDt);
  }

  private createFallbackTerrainTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0e1d30';
    ctx.fillRect(0, 0, 256, 96);
    return new THREE.CanvasTexture(c);
  }

  public getCurrentAltitude(): number {
    return this.worldView === 'globe' ? this.camDistance - GLOBE_RADIUS : this.camHeight;
  }

  public setSuspended(suspend: boolean): void {
    if (this.suspended === suspend) return;
    this.suspended = suspend;
    if (suspend) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.keysDown.clear();
      this.isPanning = false;
      this.isTouchPanning = false;
      this.isBoxSelecting = false;
      this.selectionBox = null;
      this.activePointers.clear();
    } else {
      this.lastFrameMs = performance.now();
      this.lastRenderedPerfMs = 0;
      this.handleResize();
      this.updateCameraTransform();
      this.redrawOverlayIfNeeded(this.lastFrameMs);
      this.syncEntities(0.016, this.lastFrameMs);
      this.renderer.render(this.scene, this.camera);
      this.emitScreenOverlays(this.lastFrameMs);
      this.syncDomOverlaysEveryFrame();
      if (!this.isDisposed) {
        this.startLoop();
      }
    }
  }

  private evaluateDeepZoom(isZoomingIn: boolean): void {
    if (this.isTitleMode || !this.engine.hasPickedCountry || this.suspended) return;
    const alt = this.getCurrentAltitude();
    if (alt > 3.6) {
      this.deepZoomFired = false;
    }
    if (alt <= 2.45 && isZoomingIn && !this.deepZoomFired) {
      this.deepZoomFired = true;
      this.zoomingInIntent = false;
      this.onDeepZoomEnterTactical?.({ x: this.camTarget.x, y: 0, z: this.camTarget.z });
    }
  }

  public focusOnWorldPoint(p: Vec3, height = 34, immediate = false): void {
    this.zoomingInIntent = false;
    if (this.worldView === 'globe') {
      const u = p.x / WORLD_WIDTH + 0.5;
      const v = p.z / WORLD_HEIGHT + 0.5;
      this.targetCamLon = (u - 0.5) * Math.PI * 2;
      this.targetCamLat = Math.max(-1.05, Math.min(1.22, GLOBE_MAP_LAT_TOP_RAD - v * GLOBE_MAP_LAT_SPAN_RAD));
      this.targetCamDistance = Math.max(GLOBE_RADIUS + 1.8, Math.min(142, GLOBE_RADIUS + height * 0.92));
      if (immediate) {
        this.camLon = this.targetCamLon;
        this.camLat = this.targetCamLat;
        this.camDistance = this.targetCamDistance;
        this.updateCameraTransform();
      }
      this.evaluateDeepZoom(false);
      return;
    }
    this.targetCamTarget.set(
      Math.max(-118, Math.min(118, p.x)),
      0,
      Math.max(-44, Math.min(44, p.z))
    );
    this.targetCamHeight = Math.max(1.8, Math.min(95, height));
    if (immediate) {
      this.camTarget.copy(this.targetCamTarget);
      this.camHeight = this.targetCamHeight;
      this.updateCameraTransform();
    }
    this.evaluateDeepZoom(false);
  }

  public zoomByFactor(factor: number): void {
    if (this.suspended) return;
    this.zoomingInIntent = factor < 1;
    if (this.worldView === 'globe') {
      const alt = this.targetCamDistance - GLOBE_RADIUS;
      const nextAlt = Math.max(1.8, Math.min(108, alt * factor));
      this.targetCamDistance = GLOBE_RADIUS + nextAlt;
    } else {
      this.targetCamHeight = Math.max(1.8, Math.min(102, this.targetCamHeight * factor));
    }
    this.evaluateDeepZoom(factor < 1);
  }

  public setRtsMode(enabled: boolean): void {
    if (enabled) {
      if (!this.isTitleMode && this.engine.hasPickedCountry && !this.suspended && this.onDeepZoomEnterTactical) {
        this.deepZoomFired = true;
        this.zoomingInIntent = false;
        this.onDeepZoomEnterTactical({ x: this.camTarget.x, y: 0, z: this.camTarget.z });
        return;
      }
      if (this.worldView === 'globe') {
        this.targetCamDistance = GLOBE_RADIUS + 9.5;
      } else {
        this.targetCamHeight = 9.5;
      }
    } else {
      this.deepZoomFired = false;
      this.zoomingInIntent = false;
      if (this.worldView === 'globe') {
        this.targetCamDistance = GLOBE_RADIUS + 38.0;
      } else {
        this.targetCamHeight = 38.0;
      }
    }
  }

  public isRtsModeActive(): boolean {
    return this.engine.isRtsMode;
  }

  public setTouchActionMode(mode: 'auto' | 'pan' | 'order'): void {
    this.touchActionMode = mode;
  }

  public getTouchActionMode(): 'auto' | 'pan' | 'order' {
    return this.touchActionMode;
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    el.addEventListener('contextmenu', this.handleContextMenu);
    el.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);
    el.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('mouseleave', this.handleWindowBlur);
  }

  private handleWindowBlur = () => {
    this.mouseViewportPos = null;
    this.keysDown.clear();
  };

  private disposeObjectTree(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.geometry && !this.sharedRes.has(m.geometry)) m.geometry.dispose();
      if (m.material) {
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => {
            if (!this.sharedRes.has(mat)) mat.dispose();
          });
        } else if (!this.sharedRes.has(m.material)) {
          m.material.dispose();
        }
      }
    });
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.rafId);
    const el = this.renderer.domElement;
    el.removeEventListener('contextmenu', this.handleContextMenu);
    el.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
    el.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('mouseleave', this.handleWindowBlur);

    this.clearGroupDisposing(this.wayLinesGroup);
    this.clearGroupDisposing(this.frontlineGroup);
    this.clearGroupDisposing(this.warfrontFxGroup);
    this.clearGroupDisposing(this.railwaysGroup);
    this.clearGroupDisposing(this.borderLinesGroup);
    this.clearGroupDisposing(this.highlightBordersGroup);
    this.clearGroupDisposing(this.waterGridGroup);
    for (const vis of this.missileVisuals.values()) {
      this.disposeObjectTree(vis.group);
      this.disposeObjectTree(vis.line);
    }
    for (const g of this.airVisuals.values()) this.disposeObjectTree(g);
    for (const g of this.explosionMeshes.values()) this.disposeObjectTree(g);
    for (const g of this.disasterMeshes.values()) this.disposeObjectTree(g);
    for (const b of this.buildingMeshes.values()) this.disposeObjectTree(b.group);
    for (const f of this.fleetMeshes.values()) this.disposeObjectTree(f.group);
    for (const c of this.cityMeshes.values()) this.disposeObjectTree(c.group);
    for (const t of this.trainMeshes.values()) this.disposeObjectTree(t);
    for (const s of this.subMeshes.values()) this.disposeObjectTree(s.group);
    for (const bw of this.bomberMeshes.values()) this.disposeObjectTree(bw);
    for (const r of this.radMeshes.values()) this.disposeObjectTree(r);
    for (const l of this.launchMeshes.values()) this.disposeObjectTree(l);
    for (const sat of this.satMeshes.values()) this.disposeObjectTree(sat);
    if (this.sharedUnitAssets) {
      Object.values(this.sharedUnitAssets.geos).forEach((g) => g.dispose());
      Object.values(this.sharedUnitAssets.mats).forEach((m) => m.dispose());
      this.sharedUnitAssets.countryAccentMats.forEach((m) => m.dispose());
      this.sharedUnitAssets.shadowTex.dispose();
      this.sharedUnitAssets = null;
    }
    this.sharedGeoCache.forEach((g) => g.dispose());
    this.sharedGeoCache.clear();
    this.sharedMatCache.forEach((m) => m.dispose());
    this.sharedMatCache.clear();
    this.combatFxPool = null;
    this.overlayTexture.dispose();
    this.dayNightMesh.geometry.dispose();
    this.dayNightMat.dispose();
    this.dayNightTexture.dispose();
    this.cloudMesh.geometry.dispose();
    this.cloudMat.dispose();
    this.cloudTexture.dispose();
    this.baseTerrainTex?.dispose();
    this.bumpTerrainTex?.dispose();
    this.rtsLayer.dispose();
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }

  public registerDomOverlayRoot(el: HTMLElement | null): void {
    this.domOverlayRoot = el;
    this.syncDomOverlaysEveryFrame();
  }

  private clearGroupDisposing(grp: THREE.Group): void {
    while (grp.children.length > 0) {
      const ch = grp.children[0];
      grp.remove(ch);
      this.disposeObjectTree(ch);
    }
  }

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.viewportW = w;
    this.viewportH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const basePr = Math.min(window.devicePixelRatio || 1, this.isSoftwareGl ? 1 : 2);
    this.renderer.setPixelRatio(Math.max(0.5, basePr * this.perf.resolutionScale));
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.keysDown.add(e.key.toLowerCase());
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysDown.delete(e.key.toLowerCase());
  };

  private handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    this.zoomByFactor(factor);
  };

  private screenToWorldXZ(clientX: number, clientY: number): Vec3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.scratchNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.scratchNdc, this.camera);
    if (this.worldView === 'globe') {
      if (this.raycaster.ray.intersectSphere(this.globeSphere, this.scratchHit)) {
        const r = Math.max(1, this.scratchHit.length());
        const lat = Math.max(
          GLOBE_MAP_LAT_BOT_RAD + 0.002,
          Math.min(GLOBE_MAP_LAT_TOP_RAD - 0.002, Math.asin(Math.max(-1, Math.min(1, this.scratchHit.y / r))))
        );
        const lon = Math.atan2(this.scratchHit.x, this.scratchHit.z);
        const u = lon / (Math.PI * 2) + 0.5;
        const v = (GLOBE_MAP_LAT_TOP_RAD - lat) / GLOBE_MAP_LAT_SPAN_RAD;
        return { x: (u - 0.5) * WORLD_WIDTH, y: 0, z: (v - 0.5) * WORLD_HEIGHT };
      }
      return null;
    }
    if (this.raycaster.ray.intersectPlane(this.groundPlane, this.scratchHit)) {
      return { x: this.scratchHit.x, y: 0, z: this.scratchHit.z };
    }
    return null;
  }

  private handlePointerCancel = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.pinchPrevMid = null;
      this.pinchStartDist = 0;
    }
    if (this.activePointers.size === 0) {
      this.isTouchPanning = false;
      this.isPanning = false;
      this.isBoxSelecting = false;
      this.selectionBox = null;
    }
  };

  private panCameraByDelta(dx: number, dy: number): void {
    if (this.worldView === 'globe') {
      const angScale = Math.max(0.00045, (this.camDistance - GLOBE_RADIUS) * 0.000045);
      this.camLon -= dx * angScale;
      if (this.camLon > Math.PI) this.camLon -= Math.PI * 2;
      if (this.camLon < -Math.PI) this.camLon += Math.PI * 2;
      this.camLat = Math.max(-1.08, Math.min(1.24, this.camLat + dy * angScale));
      this.targetCamLon = this.camLon;
      this.targetCamLat = this.camLat;
    } else {
      const scale = Math.max(0.004, this.camHeight * 0.0018);
      this.camTarget.x = Math.max(-118, Math.min(118, this.camTarget.x - dx * scale));
      this.camTarget.z = Math.max(-44, Math.min(44, this.camTarget.z - dy * scale));
      this.targetCamTarget.x = this.camTarget.x;
      this.targetCamTarget.z = this.camTarget.z;
    }
    this.updateCameraTransform();
    this.syncDomOverlaysEveryFrame();
  }

  private handlePointerDown = (e: PointerEvent) => {
    if (this.isTitleMode) return;
    if (e.pointerType === 'touch' || this.perf.androidMode) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size >= 2) {
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        this.pinchStartCamVal = this.worldView === 'globe' ? this.camDistance - GLOBE_RADIUS : this.camHeight;
        this.pinchPrevMid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
        this.isBoxSelecting = false;
        this.selectionBox = null;
        this.isTouchPanning = true;
        return;
      }
    }

    this.lastMouse = { x: e.clientX, y: e.clientY };
    this.dragStart = { x: e.clientX, y: e.clientY };

    if (e.button === 1 || e.button === 2) {
      this.isPanning = true;
      this.panButton = e.button;
      return;
    }

    if (e.button === 0) {
      // Sandbox Territory Brush
      if (this.engine.activeTerritoryBrushCountryId !== null) {
        this.isPaintingTerritory = true;
        const wp = this.screenToWorldXZ(e.clientX, e.clientY);
        if (wp) {
          this.engine.applySandboxAction({
            kind: 'paintTerritoryPixel',
            countryId: this.engine.activeTerritoryBrushCountryId,
            pos: wp,
            radius: this.engine.territoryBrushRadius,
          });
          this.onStateDirty?.();
        }
        return;
      }

      // Conference DrawZone brush
      if (this.engine.activeConference?.mode === 'DrawZone') {
        this.isPaintingConference = true;
        const wp = this.screenToWorldXZ(e.clientX, e.clientY);
        if (wp) {
          this.engine.paintConferenceBrush(wp, 4);
          this.onStateDirty?.();
        }
        return;
      }

      if (this.perf.androidMode && (e.pointerType === 'touch' || this.touchActionMode === 'pan')) {
        if (this.touchActionMode === 'pan' || this.touchActionMode === 'auto') {
          this.isTouchPanning = true;
          return;
        }
      }

      this.isBoxSelecting = true;
      const rect = this.renderer.domElement.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      this.selectionBox = { x0: lx, y0: ly, x1: lx, y1: ly };
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') {
      this.mouseViewportPos = { x: e.clientX, y: e.clientY };
    } else {
      this.mouseViewportPos = null;
    }
    if (this.isTitleMode) return;

    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size >= 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const mid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
        if (this.pinchStartDist > 0) {
          const ratio = this.pinchStartDist / dist;
          this.zoomingInIntent = ratio < 1;
          const nextAlt = Math.max(1.8, Math.min(102, this.pinchStartCamVal * ratio));
          if (this.worldView === 'globe') {
            this.camDistance = GLOBE_RADIUS + nextAlt;
            this.targetCamDistance = this.camDistance;
          } else {
            this.camHeight = nextAlt;
            this.targetCamHeight = nextAlt;
          }
          this.evaluateDeepZoom(ratio < 1);
        }
        if (this.pinchPrevMid) {
          this.panCameraByDelta(mid.x - this.pinchPrevMid.x, mid.y - this.pinchPrevMid.y);
        } else {
          this.updateCameraTransform();
          this.syncDomOverlaysEveryFrame();
        }
        this.pinchPrevMid = mid;
        return;
      }
    }

    if (this.isTouchPanning) {
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.panCameraByDelta(dx, dy);
      return;
    }

    if (this.isPanning) {
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.panCameraByDelta(dx, dy);
      return;
    }

    if (this.isPaintingTerritory && this.engine.activeTerritoryBrushCountryId !== null) {
      const wp = this.screenToWorldXZ(e.clientX, e.clientY);
      if (wp) {
        this.engine.applySandboxAction({
          kind: 'paintTerritoryPixel',
          countryId: this.engine.activeTerritoryBrushCountryId,
          pos: wp,
          radius: this.engine.territoryBrushRadius,
        });
        this.onStateDirty?.();
      }
      return;
    }

    if (this.isPaintingConference) {
      const wp = this.screenToWorldXZ(e.clientX, e.clientY);
      if (wp) {
        this.engine.paintConferenceBrush(wp, 4);
        this.onStateDirty?.();
      }
      return;
    }

    if (this.isBoxSelecting && this.selectionBox) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.selectionBox.x1 = e.clientX - rect.left;
      this.selectionBox.y1 = e.clientY - rect.top;
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.pinchPrevMid = null;
      this.pinchStartDist = 0;
    }
    if (this.isTitleMode) return;

    if (this.isTouchPanning) {
      const moved = Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y);
      this.isTouchPanning = false;
      if (moved >= 10 || this.touchActionMode === 'pan') {
        return;
      }
      // Short touch tap falls through to selection / order logic
      const wp = this.screenToWorldXZ(e.clientX, e.clientY);
      if (!wp) return;
      if (this.touchActionMode === 'order') {
        if (this.engine.selectedFleetId) {
          this.engine.moveFleet(this.engine.selectedFleetId, wp);
        } else if (this.engine.selectedSubId && this.engine.nav.isWaterWorldPoint(wp)) {
          this.engine.moveNuclearSubmarine(this.engine.selectedSubId, wp);
        } else {
          this.engine.orderSelectedTroopsTo(wp);
        }
        this.onStateDirty?.();
        return;
      }
      // Re-run normal left click flow by continuing below
      this.isBoxSelecting = true;
    }

    if (this.isPanning && e.button === this.panButton) {
      const moved = Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y);
      this.isPanning = false;
      this.panButton = -1;

      // Short right-click = cancel targeting/build/plan/brush OR order selected fleet/sub/troops to target point
      if (e.button === 2 && moved < 6) {
        if (
          this.engine.activeBuildMode !== BuildKind.None ||
          this.engine.nuclearTargetingActive ||
          this.engine.airStrikeTargetingActive ||
          this.engine.kineticTargetingActive ||
          this.engine.planTargetingMode !== null ||
          this.engine.activeTerritoryBrushCountryId !== null ||
          this.engine.subPatrolTargetingId !== null ||
          this.engine.fleetMoveTargetingId !== null
        ) {
          this.engine.activeBuildMode = BuildKind.None;
          this.engine.nuclearTargetingActive = false;
          this.engine.airStrikeTargetingActive = false;
          this.engine.kineticTargetingActive = false;
          this.engine.planTargetingMode = null;
          this.engine.activeTerritoryBrushCountryId = null;
          this.engine.subPatrolTargetingId = null;
          this.engine.fleetMoveTargetingId = null;
          this.onStateDirty?.();
          return;
        }
        const wp = this.screenToWorldXZ(e.clientX, e.clientY);
        if (wp) {
          if (this.engine.selectedFleetId) {
            this.engine.moveFleet(this.engine.selectedFleetId, wp);
          } else if (this.engine.selectedSubId && this.engine.nav.isWaterWorldPoint(wp)) {
            this.engine.moveNuclearSubmarine(this.engine.selectedSubId, wp);
          } else {
            this.engine.orderSelectedTroopsTo(wp);
          }
          this.onStateDirty?.();
        }
      }
      return;
    }

    if (this.isPaintingTerritory) {
      this.isPaintingTerritory = false;
      return;
    }

    if (this.isPaintingConference) {
      this.isPaintingConference = false;
      return;
    }

    if (this.isBoxSelecting && e.button === 0) {
      this.isBoxSelecting = false;
      const box = this.selectionBox;
      this.selectionBox = null;
      const moved = Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y);

      if (moved >= 10 && box) {
        this.applyDragBoxSelection(box);
        return;
      }

      // Single Left Click
      const wp = this.screenToWorldXZ(e.clientX, e.clientY);
      if (!wp) return;

      if (this.perf.androidMode && this.touchActionMode === 'order') {
        if (this.engine.selectedFleetId) {
          this.engine.moveFleet(this.engine.selectedFleetId, wp);
        } else if (this.engine.selectedSubId && this.engine.nav.isWaterWorldPoint(wp)) {
          this.engine.moveNuclearSubmarine(this.engine.selectedSubId, wp);
        } else {
          this.engine.orderSelectedTroopsTo(wp);
        }
        this.onStateDirty?.();
        return;
      }

      if (this.engine.fleetMoveTargetingId) {
        this.engine.moveFleet(this.engine.fleetMoveTargetingId, wp);
        this.engine.fleetMoveTargetingId = null;
        this.onStateDirty?.();
        return;
      }

      if (this.engine.subPatrolTargetingId) {
        this.engine.moveNuclearSubmarine(this.engine.subPatrolTargetingId, wp);
        this.engine.subPatrolTargetingId = null;
        this.onStateDirty?.();
        return;
      }

      if (this.engine.planTargetingMode) {
        const mode = this.engine.planTargetingMode;
        if (mode.kind === 'defense') {
          this.engine.assignDefenseLine(wp, mode.groupId ?? undefined);
        } else {
          this.engine.assignOffensiveLine(wp, mode.groupId ?? undefined);
        }
        this.onStateDirty?.();
        return;
      }

      if (this.engine.awaitingTerritoryDrop) {
        this.engine.playerClaimBlankSpot(wp);
        this.onStateDirty?.();
        return;
      }

      if (this.engine.kineticTargetingActive) {
        this.engine.dropKineticRod(wp);
        this.onStateDirty?.();
        return;
      }

      if (this.engine.activeBuildMode !== BuildKind.None) {
        this.engine.placeBuilding(this.engine.activeBuildMode, wp);
        this.onStateDirty?.();
        return;
      }

      if (this.engine.nuclearTargetingActive) {
        if (this.engine.activeNuclearPlatform === 'SSBN' && this.engine.selectedSubId) {
          this.engine.launchSubmarineSLBM(this.engine.selectedSubId, wp);
        } else {
          this.engine.launchNuclearStrike(wp);
        }
        this.onStateDirty?.();
        return;
      }

      if (this.engine.airStrikeTargetingActive) {
        this.engine.launchAirStrike(wp);
        this.onStateDirty?.();
        return;
      }

      // Check nearest player Naval Fleet click
      let clickedFleet: NavyFleetState | null = null;
      let bestFleetDist = 1.45;
      for (const fl of this.engine.fleets) {
        if (fl.ownerCountryId !== this.engine.playerCountryId) continue;
        const d = Math.hypot(fl.position.x - wp.x, fl.position.z - wp.z);
        if (d < bestFleetDist) {
          bestFleetDist = d;
          clickedFleet = fl;
        }
      }
      if (clickedFleet) {
        this.engine.selectedFleetId = clickedFleet.id;
        this.engine.selectedSubId = null;
        this.engine.selectTroopIds([], false);
        this.engine.showToast(`${clickedFleet.name} (${clickedFleet.ships} vessels) selected — Right-click sea to steam.`);
        this.onStateDirty?.();
        return;
      }

      // Check nearest player SSBN submarine click
      let clickedSub: NuclearSubmarineUnit | null = null;
      let bestSubDist = 1.25;
      for (const s of this.engine.nuclearSubs) {
        if (s.ownerCountryId !== this.engine.playerCountryId) continue;
        const d = Math.hypot(s.position.x - wp.x, s.position.z - wp.z);
        if (d < bestSubDist) {
          bestSubDist = d;
          clickedSub = s;
        }
      }
      if (clickedSub) {
        this.engine.selectedSubId = clickedSub.id;
        this.engine.selectedFleetId = null;
        this.engine.selectTroopIds([], false);
        this.engine.showToast(`SSBN ${clickedSub.name} (${clickedSub.missilesReady} SLBM) selected — Right-click ocean to patrol.`);
        this.onStateDirty?.();
        return;
      }

      // Check nearest player unit near click first
      let clickedUnit: TroopUnitState | null = null;
      let bestDist = 1.45;
      for (const u of this.engine.troops) {
        if (u.ownerCountryId !== this.engine.playerCountryId) continue;
        const d = Math.hypot(u.position.x - wp.x, u.position.z - wp.z);
        if (d < bestDist) {
          bestDist = d;
          clickedUnit = u;
        }
      }
      if (clickedUnit) {
        this.engine.selectedSubId = null;
        this.engine.selectedFleetId = null;
        this.engine.selectTroopIds([clickedUnit.id], e.shiftKey);
        this.onStateDirty?.();
        return;
      }

      // Check player-owned City click to open Detailed 3D City & Sims Mode
      if (this.engine.hasPickedCountry && !e.shiftKey && this.onPlayerCityClicked) {
        let bestCityId: string | null = null;
        let bestCityDist = 0.85;
        for (const ct of this.engine.cities) {
          if (ct.countryId !== this.engine.playerCountryId) continue;
          const d = Math.hypot(ct.position.x - wp.x, ct.position.z - wp.z);
          if (d < bestCityDist) {
            bestCityDist = d;
            bestCityId = ct.id;
          }
        }
        if (bestCityId) {
          this.onPlayerCityClicked(bestCityId);
          this.onStateDirty?.();
          return;
        }
      }

      // Otherwise pick country under cursor
      this.engine.selectedSubId = null;
      this.engine.selectedFleetId = null;
      const cid = this.engine.grid.getCountryIdAtWorldPoint(wp);
      if (cid >= 0) {
        this.engine.selectedCountryId = cid;
        this.onCountryClicked?.(cid);
      } else {
        this.engine.selectTroopIds([], false);
        this.onCountryClicked?.(null);
      }
      this.onStateDirty?.();
    }
  };

  private applyDragBoxSelection(box: { x0: number; y0: number; x1: number; y1: number }): void {
    const minX = Math.min(box.x0, box.x1);
    const maxX = Math.max(box.x0, box.x1);
    const minY = Math.min(box.y0, box.y1);
    const maxY = Math.max(box.y0, box.y1);
    const rect = this.renderer.domElement.getBoundingClientRect();
    const picked: string[] = [];

    for (const u of this.engine.troops) {
      if (u.ownerCountryId !== this.engine.playerCountryId) continue;
      this.worldToScene(u.position.x, 0.35, u.position.z, this.scratchGlobePos);
      if (!this.isScenePointFrontFacing(this.scratchGlobePos)) continue;
      this.scratchProjVec.copy(this.scratchGlobePos).project(this.camera);
      if (this.scratchProjVec.z > 1) continue;
      const sx = ((this.scratchProjVec.x + 1) * 0.5) * rect.width;
      const sy = ((1 - this.scratchProjVec.y) * 0.5) * rect.height;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
        picked.push(u.id);
      }
    }
    this.engine.selectTroopIds(picked, false);
    this.onStateDirty?.();
  }

  private updateCameraTransform(): void {
    if (this.worldView === 'globe') {
      const alt = Math.max(1.8, this.camDistance - GLOBE_RADIUS);
      const t = Math.max(0, Math.min(1, (22 - alt) / (22 - 1.8)));
      const s = t * t * (3 - 2 * t);
      const sinLat = Math.sin(this.camLat);
      const cosLat = Math.cos(this.camLat);
      const sinLon = Math.sin(this.camLon);
      const cosLon = Math.cos(this.camLon);
      const nx = cosLat * sinLon;
      const ny = sinLat;
      const nz = cosLat * cosLon;
      const northX = -sinLat * sinLon;
      const northY = cosLat;
      const northZ = -sinLat * cosLon;
      const southOffset = alt * s * 1.15;
      const camR = GLOBE_RADIUS + alt;

      this.camera.position.set(
        nx * camR - northX * southOffset,
        ny * camR - northY * southOffset,
        nz * camR - northZ * southOffset
      );
      if (s > 0.001) {
        const lookFwd = s * 1.75;
        this.camera.lookAt(
          nx * GLOBE_RADIUS + northX * lookFwd,
          ny * GLOBE_RADIUS + northY * lookFwd,
          nz * GLOBE_RADIUS + northZ * lookFwd
        );
      } else {
        this.camera.lookAt(0, 0, 0);
      }
      this.camHeight = alt * 0.96;
      const u = this.camLon / (Math.PI * 2) + 0.5;
      const v = (GLOBE_MAP_LAT_TOP_RAD - this.camLat) / GLOBE_MAP_LAT_SPAN_RAD;
      this.camTarget.set((u - 0.5) * WORLD_WIDTH, 0, (v - 0.5) * WORLD_HEIGHT);
      return;
    }

    // Smooth tactical close-up camera pitch without warping FOV (constant 42deg prevents radial edge drift while zooming)
    const t = Math.max(0, Math.min(1, (22 - this.camHeight) / (22 - 1.8)));
    const s = t * t * (3 - 2 * t);
    if (Math.abs(42 - this.camera.fov) > 0.02) {
      this.camera.fov = 42;
      this.camera.updateProjectionMatrix();
    }
    const zRatio = 0.42 + s * 0.92;
    const zBack = this.camHeight * zRatio;
    const lookAhead = s * 1.15;
    this.camera.position.set(this.camTarget.x, this.camHeight, this.camTarget.z + zBack);
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z - lookAhead);
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.isDisposed || this.suspended) return;

      const baseMinInterval = this.perf.maxFps > 0 ? 1000 / this.perf.maxFps : 0;
      const minInterval = this.isSoftwareGl ? Math.max(baseMinInterval, 48) : baseMinInterval;
      if (minInterval > 0) {
        if (now - this.lastRenderedPerfMs < minInterval - 1.5) {
          this.rafId = requestAnimationFrame(tick);
          return;
        }
        this.lastRenderedPerfMs = now;
      }

      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;

      if (this.isTitleMode) {
        this.titleTime += rawDt;
        if (this.worldView === 'globe') {
          this.camLon = (this.camLon + rawDt * 0.14) % (Math.PI * 2);
          this.camLat = 0.36;
          this.camDistance = 96;
          this.targetCamLon = this.camLon;
          this.targetCamLat = this.camLat;
          this.targetCamDistance = this.camDistance;
        } else {
          this.camTarget.x = Math.sin(this.titleTime * 0.08) * 32;
          this.camTarget.z = -8 + Math.cos(this.titleTime * 0.06) * 8;
          this.camHeight = 52;
          this.targetCamTarget.copy(this.camTarget);
          this.targetCamHeight = 52;
        }
        this.updateCameraTransform();
      } else {
        // Unscaled WASD / Arrow + HOI4 Screen-Edge cursor camera panning (works while paused)
        let px = 0;
        let pz = 0;
        if (this.keysDown.has('w') || this.keysDown.has('arrowup')) pz -= 1;
        if (this.keysDown.has('s') || this.keysDown.has('arrowdown')) pz += 1;
        if (this.keysDown.has('a') || this.keysDown.has('arrowleft')) px -= 1;
        if (this.keysDown.has('d') || this.keysDown.has('arrowright')) px += 1;

        if (
          this.perf.edgeScrollEnabled !== false &&
          !this.perf.androidMode &&
          !this.isPanning &&
          !this.isBoxSelecting &&
          !this.isPaintingTerritory &&
          !this.isPaintingConference &&
          this.mouseViewportPos
        ) {
          const edgeMargin = 16;
          const vw = window.innerWidth || this.viewportW;
          const vh = window.innerHeight || this.viewportH;
          if (this.mouseViewportPos.x <= edgeMargin) px -= 0.92;
          else if (this.mouseViewportPos.x >= vw - edgeMargin) px += 0.92;
          if (this.mouseViewportPos.y <= edgeMargin) pz -= 0.92;
          else if (this.mouseViewportPos.y >= vh - edgeMargin) pz += 0.92;
          px = Math.max(-1, Math.min(1, px));
          pz = Math.max(-1, Math.min(1, pz));
        }

        let cameraMoved = false;
        if (px !== 0 || pz !== 0) {
          if (this.worldView === 'globe') {
            const angSpeed = Math.max(0.08, (this.camDistance - GLOBE_RADIUS) * 0.015);
            this.camLon += px * angSpeed * rawDt;
            if (this.camLon > Math.PI) this.camLon -= Math.PI * 2;
            if (this.camLon < -Math.PI) this.camLon += Math.PI * 2;
            this.camLat = Math.max(-1.08, Math.min(1.24, this.camLat - pz * angSpeed * rawDt));
            this.targetCamLon = this.camLon;
            this.targetCamLat = this.camLat;
          } else {
            const panSpeed = Math.max(3.2, this.camHeight * 0.95);
            this.camTarget.x = Math.max(-118, Math.min(118, this.camTarget.x + px * panSpeed * rawDt));
            this.camTarget.z = Math.max(-44, Math.min(44, this.camTarget.z + pz * panSpeed * rawDt));
            this.targetCamTarget.x = this.camTarget.x;
            this.targetCamTarget.z = this.camTarget.z;
          }
          cameraMoved = true;
        }

        // Smooth frame-rate-independent damped zoom & theater jump animation
        if (this.worldView === 'globe') {
          if (
            Math.abs(this.camDistance - this.targetCamDistance) > 0.01 ||
            Math.abs(this.camLon - this.targetCamLon) > 0.0005 ||
            Math.abs(this.camLat - this.targetCamLat) > 0.0005
          ) {
            this.camDistance = THREE.MathUtils.damp(this.camDistance, this.targetCamDistance, 8.5, rawDt);
            this.camLon = THREE.MathUtils.damp(this.camLon, this.targetCamLon, 7.5, rawDt);
            this.camLat = THREE.MathUtils.damp(this.camLat, this.targetCamLat, 7.5, rawDt);
            cameraMoved = true;
          }
        } else {
          if (
            Math.abs(this.camHeight - this.targetCamHeight) > 0.01 ||
            Math.abs(this.camTarget.x - this.targetCamTarget.x) > 0.01 ||
            Math.abs(this.camTarget.z - this.targetCamTarget.z) > 0.01
          ) {
            this.camHeight = THREE.MathUtils.damp(this.camHeight, this.targetCamHeight, 8.5, rawDt);
            this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, this.targetCamTarget.x, 7.5, rawDt);
            this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, this.targetCamTarget.z, 7.5, rawDt);
            cameraMoved = true;
          }
        }

        if (cameraMoved) {
          this.updateCameraTransform();
          this.evaluateDeepZoom(this.zoomingInIntent);
        }
      }

      const nextRts = !this.isTitleMode && this.camHeight <= RTS_ZOOM_THRESHOLD;
      if (nextRts !== this.engine.isRtsMode || nextRts !== this.lastSyncedRtsMode) {
        this.engine.isRtsMode = nextRts;
        this.lastSyncedRtsMode = nextRts;
        this.onStateDirty?.();
      }

      const t0 = performance.now();
      this.animClockSec += rawDt;
      this.updateAtmosphere(rawDt);
      this.engine.step(rawDt);
      this.redrawOverlayIfNeeded(now);
      this.syncEntities(rawDt, now);
      this.renderer.render(this.scene, this.camera);
      this.emitScreenOverlays(now);
      this.syncDomOverlaysEveryFrame();
      const frameMs = performance.now() - t0;

      if (this.onPerfMetrics) {
        this.fpsSamples.push(1 / rawDt);
        if (this.fpsSamples.length > 24) this.fpsSamples.shift();
        if (now - this.lastPerfEmitMs >= 450) {
          this.lastPerfEmitMs = now;
          const avgFps = Math.round(
            this.fpsSamples.reduce((a, b) => a + b, 0) / Math.max(1, this.fpsSamples.length)
          );
          this.onPerfMetrics({
            fps: avgFps,
            frameMs: Number(frameMs.toFixed(1)),
            visible3dUnits: this.lastVisible3dUnits,
            totalUnits: this.engine.troops.length,
          });
        }
      }

      if (!this.isDisposed && !this.suspended) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    if (!this.isDisposed && !this.suspended) {
      this.rafId = requestAnimationFrame(tick);
    }
  }

  private getCountryOverlayColor(cid: number): [number, number, number, number] {
    const rec = this.engine.grid.getCountry(cid);
    let r = rec?.colorRgb[0] ?? 120;
    let g = rec?.colorRgb[1] ?? 120;
    let b = rec?.colorRgb[2] ?? 120;
    const baseAlpha = this.engine.grid.mapPreset === 'leonida' ? 58 : 84;
    let a = rec?.isOccupationZone ? 168 : rec?.isNatoMandate ? 196 : rec?.isUnForce ? 185 : baseAlpha;

    if (this.engine.mapMode === MapMode.Alliances) {
      const al = this.engine.alliances.getAllianceOf(cid);
      if (al) {
        r = al.colorRgb[0];
        g = al.colorRgb[1];
        b = al.colorRgb[2];
        a = 124;
      } else {
        r = 75;
        g = 82;
        b = 94;
        a = 76;
      }
    } else if (this.engine.mapMode === MapMode.Wars) {
      if (cid === this.engine.playerCountryId) {
        r = 46;
        g = 185;
        b = 120;
        a = 132;
      } else if (this.engine.isHostileTo(this.engine.playerCountryId, cid)) {
        r = 225;
        g = 54;
        b = 54;
        a = 138;
      } else if (this.engine.alliances.areAllied(this.engine.playerCountryId, cid)) {
        r = 56;
        g = 135;
        b = 240;
        a = 124;
      } else {
        r = 65;
        g = 72;
        b = 82;
        a = 72;
      }
    } else if (this.engine.mapMode === MapMode.Ideology) {
      const pol = this.engine.politics.states.get(cid);
      const idl = pol?.rulingIdeology ?? CwIdeology.Neutrality;
      if (idl === CwIdeology.Democratic) {
        r = 56;
        g = 130;
        b = 246;
      } else if (idl === CwIdeology.Communist) {
        r = 214;
        g = 48;
        b = 54;
      } else if (idl === CwIdeology.Fascist) {
        r = 166;
        g = 96;
        b = 44;
      } else if (idl === CwIdeology.Monarchist) {
        r = 158;
        g = 86;
        b = 236;
      } else {
        r = 128;
        g = 140;
        b = 156;
      }
      a = 122;
    } else if (this.engine.mapMode === MapMode.Resources) {
      const ext = this.engine.resources.getExtracted(cid, this.engine.buildings);
      const totalRes = ext.steel + ext.oil * 1.4 + ext.tungsten * 1.2 + ext.aluminum + ext.rubber * 1.3;
      const ratio = Math.min(1, totalRes / 160);
      if (ext.oil >= 26) {
        r = Math.round(180 + ratio * 70);
        g = Math.round(135 + ratio * 65);
        b = 42;
      } else {
        r = Math.round(45 + ratio * 35);
        g = Math.round(90 + ratio * 135);
        b = Math.round(95 + ratio * 90);
      }
      a = 120;
    } else if (this.engine.mapMode === MapMode.Supply) {
      let supSum = 0;
      let supCnt = 0;
      for (let i = 0; i < this.engine.troops.length; i++) {
        const u = this.engine.troops[i];
        if (u.ownerCountryId === cid) {
          supSum += u.supplyStatus;
          supCnt++;
        }
      }
      const avgSup = supCnt > 0 ? supSum / supCnt : 0.92;
      if (avgSup >= 0.88) {
        r = 38;
        g = 186;
        b = 112;
      } else if (avgSup >= 0.75) {
        r = 234;
        g = 164;
        b = 42;
      } else {
        r = 220;
        g = 58;
        b = 58;
      }
      a = 118;
    }

    if (cid === this.engine.selectedCountryId) {
      r = Math.min(255, r + 28);
      g = Math.min(255, g + 28);
      b = Math.min(255, b + 28);
      a = Math.max(a, 114);
    }
    return [r, g, b, a];
  }

  private buildCountryLineSegmentsGeometry(countryIds: number[], yHeight: number): THREE.BufferGeometry | null {
    const polyMap = this.engine.grid.countryPolygons;
    if (!polyMap) return null;
    const positions: number[] = [];

    for (const cid of countryIds) {
      const polys = polyMap[String(cid)];
      if (!polys) continue;
      for (const poly of polys) {
        for (const ring of poly) {
          if (ring.length < 2) continue;
          let prevLon = 0;
          let prevU = 0;
          let prevV = 0;
          let prevX = 0;
          let prevZ = 0;

          for (let k = 0; k < ring.length; k++) {
            const [lon, lat] = ring[k];
            const uv = latLonToUV(lat, lon);
            const xz = uvToWorldXZ(uv.u, uv.v);

            if (k > 0) {
              const crossesDateline = Math.abs(lon - prevLon) > 180 || Math.abs(uv.u - prevU) > 0.4;
              if (!crossesDateline && !this.engine.grid.isInternalMergedSeamUV(prevU, prevV, uv.u, uv.v, cid)) {
                this.pushSubdividedWorldSegment(positions, prevX, yHeight, prevZ, xz.x, yHeight, xz.z);
              }
            }

            prevLon = lon;
            prevU = uv.u;
            prevV = uv.v;
            prevX = xz.x;
            prevZ = xz.z;
          }
        }
      }
    }

    if (positions.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return geo;
  }

  private rebuildStaticVectorBorders(): void {
    const sig = `${this.engine.scenarioId}|${this.engine.grid.blankWorld}|${this.engine.grid.countryPolygons ? 'poly' : 'grid'}`;
    if (sig === this.builtBorderScenarioSig) return;
    this.builtBorderScenarioSig = sig;
    this.clearGroupDisposing(this.borderLinesGroup);

    if (this.engine.grid.blankWorld) return;

    const allIds = this.engine.grid
      .getAllCountries()
      .filter((c) => c.pixelCount > 0 && !c.isCivilWarFaction && !c.isOccupationZone && !c.isNatoMandate && !c.isUnForce)
      .map((c) => c.id);
    const geo = this.buildCountryLineSegmentsGeometry(allIds, 0.045);
    if (!geo) return;
    const mat = new THREE.LineBasicMaterial({
      color: '#070b12',
      transparent: true,
      opacity: 0.92,
    });
    this.borderLinesGroup.add(new THREE.LineSegments(geo, mat));
  }

  private rebuildHighlightVectorBorders(): void {
    const warSig = Array.from(this.engine.diplomacy.activeWars).join(',');
    const sig = `${this.engine.scenarioId}|${this.engine.grid.blankWorld}|${this.engine.hasPickedCountry}|${this.engine.playerCountryId}|${this.engine.selectedCountryId}|${this.engine.activeBuildMode}|${warSig}`;
    if (sig === this.builtHighlightBorderSig) return;
    this.builtHighlightBorderSig = sig;
    this.clearGroupDisposing(this.highlightBordersGroup);

    if (!this.engine.grid.countryPolygons || this.engine.grid.blankWorld) return;

    // 1. Player Sovereignty Outline
    if (this.engine.hasPickedCountry && this.engine.playerCountryId >= 0) {
      const pl = this.engine.grid.getCountry(this.engine.playerCountryId);
      if (pl && pl.pixelCount > 0 && !pl.isCivilWarFaction && !pl.isOccupationZone && !pl.isNatoMandate && !pl.isUnForce) {
        const g = this.buildCountryLineSegmentsGeometry([pl.id], 0.056);
        if (g) {
          this.highlightBordersGroup.add(
            new THREE.LineSegments(
              g,
              new THREE.LineBasicMaterial({
                color: this.engine.activeBuildMode !== BuildKind.None ? '#4ade80' : '#34d399',
                transparent: true,
                opacity: this.engine.activeBuildMode !== BuildKind.None ? 0.96 : 0.72,
              })
            )
          );
        }
      }
    }

    // 2. Active War Participants
    const warIds = new Set<number>();
    for (const warKey of this.engine.diplomacy.activeWars) {
      const [aStr, bStr] = warKey.split(':');
      const aId = Number(aStr);
      const bId = Number(bStr);
      if (!Number.isNaN(aId)) warIds.add(aId);
      if (!Number.isNaN(bId)) warIds.add(bId);
    }
    if (warIds.size > 0) {
      const validWarIds = Array.from(warIds).filter((id) => {
        const r = this.engine.grid.getCountry(id);
        return Boolean(r && r.pixelCount > 0 && !r.isCivilWarFaction && !r.isOccupationZone && !r.isNatoMandate && !r.isUnForce);
      });
      const g = this.buildCountryLineSegmentsGeometry(validWarIds, 0.062);
      if (g) {
        this.highlightBordersGroup.add(
          new THREE.LineSegments(
            g,
            new THREE.LineBasicMaterial({ color: '#f87171', transparent: true, opacity: 0.92 })
          )
        );
      }
    }

    // 3. Selected Country Bright Amber Vector Border
    const selId = this.engine.selectedCountryId;
    if (selId !== null && selId >= 0) {
      const sel = this.engine.grid.getCountry(selId);
      if (sel && sel.pixelCount > 0 && !sel.isCivilWarFaction && !sel.isOccupationZone && !sel.isNatoMandate && !sel.isUnForce) {
        const g = this.buildCountryLineSegmentsGeometry([sel.id], 0.072);
        if (g) {
          this.highlightBordersGroup.add(
            new THREE.LineSegments(
              g,
              new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.98 })
            )
          );
        }
      }
    }
  }

  private traceCountryPolysPath(
    ctx: CanvasRenderingContext2D,
    countryId: number,
    ow: number,
    oh: number,
    skipMergedInternal: boolean
  ): boolean {
    const polyMap = this.engine.grid.countryPolygons;
    if (!polyMap) return false;
    const polys = polyMap[String(countryId)];
    if (!polys) return false;
    ctx.beginPath();

    for (const poly of polys) {
      for (const ring of poly) {
        if (ring.length < 2) continue;
        let penDown = false;
        let prevPx = 0;
        let prevPy = 0;
        let prevLon = 0;
        let prevU = 0;
        let prevV = 0;

        for (let k = 0; k < ring.length; k++) {
          const [lon, lat] = ring[k];
          const uv = latLonToUV(lat, lon);
          const px = uv.u * ow;
          const py = uv.v * oh;

          if (k > 0) {
            if (Math.abs(lon - prevLon) > 180 || Math.abs(px - prevPx) > ow * 0.4) {
              penDown = false;
            } else {
              const isSeam =
                skipMergedInternal &&
                this.engine.grid.isInternalMergedSeamUV(prevU, prevV, uv.u, uv.v, countryId);

              if (!isSeam) {
                if (!penDown) {
                  ctx.moveTo(prevPx, prevPy);
                  penDown = true;
                }
                ctx.lineTo(px, py);
              } else {
                penDown = false;
              }
            }
          }

          prevPx = px;
          prevPy = py;
          prevLon = lon;
          prevU = uv.u;
          prevV = uv.v;
        }
      }
    }
    return true;
  }

  private redrawOverlayIfNeeded(nowMs = performance.now()): void {
    this.rebuildStaticVectorBorders();
    this.rebuildHighlightVectorBorders();

    const confPx = this.engine.activeConference?.selectedPixelIndices.length ?? 0;
    const warSig = Array.from(this.engine.diplomacy.activeWars).join(',');
    const extraModeSig =
      this.engine.mapMode === MapMode.Ideology
        ? Array.from(this.engine.politics.states.values())
            .map((s) => `${s.countryId}:${s.rulingIdeology}`)
            .join(',')
        : this.engine.mapMode === MapMode.Resources || this.engine.mapMode === MapMode.Supply
          ? `${this.engine.buildings.length}:${Math.floor(this.engine.totalDays)}`
          : '';
    const isBlankWorld = this.engine.grid.blankWorld;
    const showFlags = Boolean(this.perf.showMapFlags);
    const showCurvedLabels = this.perf.showCurvedLabels !== false;
    const controlSig = `${this.engine.mapMode}|${isBlankWorld}|${this.engine.selectedCountryId}|${this.engine.playerCountryId}|${this.engine.activeBuildMode}|${warSig}|${confPx}|${this.perf.showBorderGlow}|${showFlags}|${showCurvedLabels}|${this.perf.preset}|${extraModeSig}`;
    const sig = `${this.engine.grid.ownershipVersion}|${controlSig}`;
    if (sig === this.lastOverlaySignature) return;

    // Throttle pure war-pixel incremental repaints while keeping invasion painting responsive
    const controlChanged = controlSig !== this.lastOverlayStaticControlSig;
    const minPaintGapMs = Math.max(this.perf.overlayThrottleMs || 80, this.isSoftwareGl ? 280 : 65);
    if (!controlChanged && nowMs - this.lastOverlayRedrawMs < minPaintGapMs) {
      return;
    }
    this.lastOverlaySignature = sig;
    this.lastOverlayStaticControlSig = controlSig;
    this.lastOverlayRedrawMs = nowMs;

    const w = this.engine.grid.gridW;
    const h = this.engine.grid.gridH;
    const ow = this.overlayCanvas.width;
    const oh = this.overlayCanvas.height;
    const octx = this.overlayCtx;
    const owners = this.engine.grid.owners;
    const baseOwners = this.engine.grid.baseOwners;
    const borders = this.engine.grid.borderMask;
    const polyMap = this.engine.grid.countryPolygons;
    const hasPolys = Boolean(polyMap);
    const confSet =
      this.engine.activeConference?.mode === 'DrawZone'
        ? new Set(this.engine.activeConference.selectedPixelIndices)
        : null;

    // Cache full-world vector fills, optional flags, anti-aliased multi-pass coastlines & curved country text
    const staticSig = `${this.engine.scenarioId}|${isBlankWorld}|${this.engine.mapMode}|${this.perf.showBorderGlow}|${showFlags}|${showCurvedLabels}|${this.perf.preset}|${ow}|${extraModeSig}`;
    if (staticSig !== this.staticBaseSignature) {
      this.staticBaseSignature = staticSig;
      const sctx = this.staticBaseCtx;
      sctx.clearRect(0, 0, ow, oh);
      this.curvedLabelCountryIds.clear();

      if (polyMap) {
        const resScale = ow / 2560;
        const isSuperMax = this.perf.preset === 'super_max';
        const isLeonida = this.engine.grid.mapPreset === 'leonida';

        for (const c of this.engine.grid.getAllCountries()) {
          if (c.isCivilWarFaction || c.isOccupationZone || c.isNatoMandate || c.isUnForce) continue;
          if (!isBlankWorld && c.pixelCount <= 0) continue;
          const polys = polyMap[String(c.id)];
          if (!polys) continue;
          if (isBlankWorld) {
            sctx.fillStyle = 'rgba(38, 49, 64, 0.88)';
          } else {
            const [r, g, b, a] = this.getCountryOverlayColor(c.id);
            sctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
          }
          sctx.beginPath();
          for (const poly of polys) {
            for (const ring of poly) {
              if (ring.length < 3) continue;
              let prevLon = ring[0][0];
              let prevPx = latLonToUV(ring[0][1], ring[0][0]).u * ow;
              let subpathOpen = false;
              for (let k = 0; k < ring.length; k++) {
                const [lon, lat] = ring[k];
                const uv = latLonToUV(lat, lon);
                const px = uv.u * ow;
                const py = uv.v * oh;
                const jump = k > 0 && (Math.abs(lon - prevLon) > 180 || Math.abs(px - prevPx) > ow * 0.4);
                if (jump && subpathOpen) {
                  sctx.closePath();
                  subpathOpen = false;
                }
                if (!subpathOpen) {
                  sctx.moveTo(px, py);
                  subpathOpen = true;
                } else {
                  sctx.lineTo(px, py);
                }
                prevLon = lon;
                prevPx = px;
              }
              if (subpathOpen) sctx.closePath();
            }
          }
          sctx.fill('evenodd');
        }

        // Optional Country Flag Map Overlay clipped cleanly to country boundaries
        if (showFlags && !isBlankWorld) {
          for (const c of this.engine.grid.getAllCountries()) {
            if (c.pixelCount <= 0 || c.isCivilWarFaction || c.isOccupationZone || c.isNatoMandate || c.isUnForce) continue;
            const flagImg = this.getOrRequestCountryFlagImage(c);
            if (!flagImg) continue;
            const polys = polyMap[String(c.id)];
            if (!polys || polys.length === 0) continue;
            const primaryBbox = this.computePrimaryRingPixelBbox(polys, ow, oh);
            if (!primaryBbox || primaryBbox.w < 6 || primaryBbox.h < 4) continue;

            sctx.save();
            if (this.traceCountryPolysPath(sctx, c.id, ow, oh, false)) {
              sctx.clip('evenodd');
              sctx.globalAlpha = 0.78;
              sctx.drawImage(flagImg, primaryBbox.x, primaryBbox.y, primaryBbox.w, primaryBbox.h);
            }
            sctx.restore();
          }
        }

        if (!isBlankWorld) {
          sctx.save();
          sctx.lineJoin = 'round';
          sctx.lineCap = 'round';
          // Pass 1: Soft outer border casing for anti-aliased crispness
          sctx.strokeStyle = isLeonida ? 'rgba(12, 24, 42, 0.44)' : 'rgba(15, 23, 42, 0.34)';
          sctx.lineWidth = (isLeonida ? 3.2 : isSuperMax ? 2.15 : 1.7) * resScale;
          for (const c of this.engine.grid.getAllCountries()) {
            if (c.pixelCount <= 0 || c.isCivilWarFaction || c.isOccupationZone || c.isNatoMandate || c.isUnForce) continue;
            if (this.traceCountryPolysPath(sctx, c.id, ow, oh, true)) {
              sctx.stroke();
            }
          }
          // Pass 2: Sharp primary frontier ink line
          sctx.strokeStyle = isLeonida ? 'rgba(6, 12, 22, 0.92)' : 'rgba(8, 12, 20, 0.88)';
          sctx.lineWidth = (isLeonida ? 1.85 : isSuperMax ? 1.25 : 0.98) * resScale;
          for (const c of this.engine.grid.getAllCountries()) {
            if (c.pixelCount <= 0 || c.isCivilWarFaction || c.isOccupationZone || c.isNatoMandate || c.isUnForce) continue;
            if (this.traceCountryPolysPath(sctx, c.id, ow, oh, true)) {
              sctx.stroke();
            }
          }
          sctx.restore();

          // Curved / Twisted Cartographic Country Names directly baked on map texture
          if (showCurvedLabels) {
            this.renderCurvedCountryLabels(sctx, polyMap, ow, oh, resScale, isLeonida);
          }
        }
      }
    }

    octx.clearRect(0, 0, ow, oh);
    octx.drawImage(this.staticBaseCanvas, 0, 0);

    // Precompute country color LUT once per redraw instead of 614,400 Map lookups
    const colorLut = this.overlayColorLut;
    colorLut.clear();
    const dynamicFactionSet = new Set<number>();
    const occZoneSet = new Set<number>();
    const natoMandateSet = new Set<number>();
    const unForceSet = new Set<number>();
    const allCountries = this.engine.grid.getAllCountries();
    let anyWarShift = isBlankWorld;
    for (let ci = 0; ci < allCountries.length; ci++) {
      const c = allCountries[ci];
      colorLut.set(c.id, this.getCountryOverlayColor(c.id));
      if (c.isOccupationZone) occZoneSet.add(c.id);
      if (c.isNatoMandate) natoMandateSet.add(c.id);
      if (c.isUnForce) unForceSet.add(c.id);
      if (c.isCivilWarFaction || c.isOccupationZone || c.isNatoMandate || c.isUnForce) {
        dynamicFactionSet.add(c.id);
        if (c.pixelCount > 0) anyWarShift = true;
      } else if (c.pixelCount !== c.initialPixelCount) {
        anyWarShift = true;
      }
    }

    // 2. Dynamic pixel overlay ONLY for war-occupied/NATO-occ/NATO-mandate/UN/civil-war/DrawZone pixels or no-poly fallback
    if (!hasPolys || anyWarShift || (confSet && confSet.size > 0)) {
      if (!this.scratchImageData || this.scratchImageData.width !== w || this.scratchImageData.height !== h) {
        this.scratchImageData = this.scratchCtx.createImageData(w, h);
      }
      const data = this.scratchImageData.data;
      data.fill(0);
      let anyDynamicPixel = false;
      const totalPx = w * h;

      for (let i = 0; i < totalPx; i++) {
        const cid = owners[i];
        if (cid < 0) continue;
        const isConf = confSet !== null && confSet.has(i);
        const isWarOccupied = cid !== baseOwners[i] || dynamicFactionSet.has(cid);
        if (hasPolys && !isConf && !isWarOccupied) continue;

        anyDynamicPixel = true;
        const rgba = colorLut.get(cid) ?? [148, 163, 184, 150];
        let r = rgba[0];
        let g = rgba[1];
        let b = rgba[2];
        let a = rgba[3];
        if (isConf) {
          r = 52;
          g = 211;
          b = 153;
          a = 215;
        } else if (isWarOccupied) {
          const x = i % w;
          const y = (i - x) / w;
          const isOccZone = occZoneSet.has(cid);
          const isNatoMandate = natoMandateSet.has(cid);
          const isUnForce = unForceSet.has(cid);

          const isBlankBorder =
            isBlankWorld &&
            (x === 0 ||
              owners[i - 1] !== cid ||
              x === w - 1 ||
              owners[i + 1] !== cid ||
              y === 0 ||
              owners[i - w] !== cid ||
              y === h - 1 ||
              owners[i + w] !== cid);

          if (hasPolys && (borders[i] === 1 || isBlankBorder)) {
            let hostileBorder = false;
            if (x > 0 && owners[i - 1] >= 0 && this.engine.isHostileTo(cid, owners[i - 1])) hostileBorder = true;
            else if (x < w - 1 && owners[i + 1] >= 0 && this.engine.isHostileTo(cid, owners[i + 1])) hostileBorder = true;
            else if (y > 0 && owners[i - w] >= 0 && this.engine.isHostileTo(cid, owners[i - w])) hostileBorder = true;
            else if (y < h - 1 && owners[i + w] >= 0 && this.engine.isHostileTo(cid, owners[i + w])) hostileBorder = true;
            if (hostileBorder) {
              r = 251;
              g = 72;
              b = 64;
              a = 235;
            } else if (isBlankWorld) {
              if (cid === this.engine.selectedCountryId) {
                r = 251;
                g = 191;
                b = 36;
                a = 240;
              } else if (cid === this.engine.playerCountryId) {
                r = 52;
                g = 211;
                b = 153;
                a = 240;
              } else {
                r = Math.max(12, Math.round(r * 0.45));
                g = Math.max(12, Math.round(g * 0.45));
                b = Math.max(12, Math.round(b * 0.45));
                a = 235;
              }
            }
          } else if (isOccZone) {
            // Bold NATO cobalt diagonal occupation stripes
            if (((x + y) & 3) < 2) {
              r = 56;
              g = 142;
              b = 248;
              a = 220;
            } else {
              r = 20;
              g = 54;
              b = 108;
              a = 175;
            }
          } else if (isNatoMandate) {
            // Solid NATO mandate national tint replacing old regime underlayer
            a = 202;
            if (borders[i] === 1) {
              r = 147;
              g = 197;
              b = 253;
              a = 232;
            }
          } else if (isUnForce) {
            a = ((x + y) & 3) === 0 ? 228 : 185;
            if (((x + y) & 3) === 0) {
              r = 125;
              g = 211;
              b = 252;
            }
          } else if (!isBlankWorld && cid !== baseOwners[i] && ((x + y) & 3) === 0) {
            r = Math.max(12, Math.round(r * 0.58));
            g = Math.max(12, Math.round(g * 0.58));
            b = Math.max(12, Math.round(b * 0.58));
            a = Math.min(220, a + 62);
          } else if (!isBlankWorld && cid !== baseOwners[i]) {
            a = Math.max(a, 168);
          } else if (isBlankWorld) {
            a = 204;
          }
        }

        const off = i * 4;
        data[off] = r;
        data[off + 1] = g;
        data[off + 2] = b;
        data[off + 3] = a;
      }

      if (anyDynamicPixel) {
        this.scratchCtx.putImageData(this.scratchImageData, 0, 0);
        octx.imageSmoothingEnabled = true;
        octx.drawImage(this.scratchCanvas, 0, 0, ow, oh);
      }
    }

    this.overlayTexture.needsUpdate = true;
  }

  private stanceColorHex(stance: FrontlineStance, isAttacking: boolean): string {
    if (isAttacking || stance === 'Blitz') return '#ef4444';
    if (stance === 'Aggressive') return '#f59e0b';
    if (stance === 'Hold') return '#22d3ee';
    return '#34d399';
  }

  // ============================================================================
  // 3D Composite Meshes Sync + Viewport Culling + Unit LOD + Frontline Ribbons
  // ============================================================================
  private getSharedGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.sharedGeoCache.get(key);
    if (!g) {
      g = factory();
      this.sharedRes.add(g);
      this.sharedGeoCache.set(key, g);
    }
    return g;
  }

  private getSharedMat<T extends THREE.Material>(key: string, factory: () => T): T {
    const useLambert = this.budgets?.shaderQuality === 'fast_lambert';
    const scopedKey = useLambert ? `lam:${key}` : key;
    let m = this.sharedMatCache.get(scopedKey) as T | undefined;
    if (!m) {
      m = factory();
      if (useLambert && m instanceof THREE.MeshStandardMaterial) {
        const lam = new THREE.MeshLambertMaterial({
          color: m.color,
          emissive: m.emissive,
          emissiveIntensity: m.emissiveIntensity,
          transparent: m.transparent,
          opacity: m.opacity,
          side: m.side,
        });
        m.dispose();
        m = lam as unknown as T;
      }
      this.sharedRes.add(m);
      this.sharedMatCache.set(scopedKey, m);
    }
    return m;
  }

  private isWorldPointInView(
    wx: number,
    wz: number,
    minVisX: number,
    maxVisX: number,
    minVisZ: number,
    maxVisZ: number
  ): boolean {
    if (this.worldView === 'globe') {
      return this.isScenePointFrontFacing(this.worldToScene(wx, 0.2, wz, this.scratchGlobePos));
    }
    return wx >= minVisX && wx <= maxVisX && wz >= minVisZ && wz <= maxVisZ;
  }

  private pruneStaleEntries<T>(
    map: Map<string, T>,
    alive: Set<string>,
    getObj: (entry: T) => THREE.Object3D,
    disposeTree = true
  ): void {
    if (map.size === 0 || map.size === alive.size) {
      // Fast check when sizes match or map is empty
      let allMatch = true;
      for (const k of map.keys()) {
        if (!alive.has(k)) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) return;
    }
    for (const [id, entry] of map) {
      if (!alive.has(id)) {
        const obj = getObj(entry);
        this.scene.remove(obj);
        if (disposeTree) this.disposeObjectTree(obj);
        map.delete(id);
      }
    }
  }

  private syncEntities(dt: number, nowMs: number): void {
    // Compute asymmetric visible world XZ bounds so tilted view never clips buildings/cities before leaving frustum
    const tiltPad = this.camHeight < 22 ? 1 + ((22 - this.camHeight) / 18.8) * 1.15 : 1;
    const halfH = this.camHeight * 0.78 * tiltPad + 14;
    const halfW = halfH * this.camera.aspect * 1.28 + 16;
    const minVisX = this.camTarget.x - halfW;
    const maxVisX = this.camTarget.x + halfW;
    const minVisZ = this.camTarget.z - halfH * 1.34 - 8;
    const maxVisZ = this.camTarget.z + halfH * 1.12 + 8;
    const show3dUnits = this.camHeight <= this.perf.unitLodHeight;
    const entityScale = this.worldView === 'globe' ? 0.78 : 1.0;

    // 1. Troops
    const alive = this.aliveIdScratch;
    alive.clear();
    let visible3dCount = 0;
    const activeYear = this.engine.customYearOverride ?? this.engine.scenario.year;
    const activeUnitEra = resolveUnitEra(activeYear, this.engine.customModConfig?.storyTheme);
    this.builtUnitEraKey = activeUnitEra;

    for (let i = 0; i < this.engine.troops.length; i++) {
      const u = this.engine.troops[i];
      if (!u.revealedToPlayer && !this.isTitleMode) continue;
      alive.add(u.id);
      let entry = this.unitMeshes.get(u.id);
      if (
        !entry ||
        entry.isAtSea !== u.isAtSea ||
        entry.divisionType !== u.divisionType ||
        entry.eraKey !== activeUnitEra
      ) {
        if (entry) this.scene.remove(entry.group);
        entry = this.createTroopMesh(u, activeUnitEra);
        entry.group.scale.setScalar(entityScale);
        this.unitMeshes.set(u.id, entry);
        this.scene.add(entry.group);
      }

      const inView = this.isWorldPointInView(u.position.x, u.position.z, minVisX, maxVisX, minVisZ, maxVisZ);
      const under3dBudget = visible3dCount < this.budgets.gsMaxDetailed3dUnits || u.isSelected;
      const shouldShow = inView && under3dBudget && (show3dUnits || u.isSelected);
      entry.group.visible = shouldShow;
      if (!shouldShow) continue;

      visible3dCount++;
      this.orientObjectOnSurface(entry.group, u.position.x, 0.03, u.position.z);
      entry.bodyGroup.rotation.y = u.rotationY;
      entry.selRing.visible = u.isSelected;

      // Zero-allocation movement & combat animations (rotor spin, naval roll, recoil pulse, march cadence)
      if (entry.rotor) entry.rotor.rotation.y += dt * 18;
      if (entry.tailRotor) entry.tailRotor.rotation.x += dt * 26;
      const tAnim = this.animClockSec + entry.phaseOffset;
      if (u.isAtSea) {
        entry.bodyGroup.position.y = Math.sin(tAnim * 2.6) * 0.032;
        entry.bodyGroup.position.z = 0;
        entry.bodyGroup.rotation.z = Math.sin(tAnim * 1.9) * 0.04;
        entry.bodyGroup.rotation.x = Math.cos(tAnim * 1.5) * 0.025;
      } else if (u.divisionType === DivisionType.Heli) {
        entry.bodyGroup.position.y = Math.sin(tAnim * 3.1) * 0.045;
        entry.bodyGroup.position.z = 0;
        entry.bodyGroup.rotation.x = u.state === TroopState.Moving ? 0.14 : u.state === TroopState.Combat ? 0.08 : 0;
        entry.bodyGroup.rotation.z = Math.sin(tAnim * 2.2) * 0.035;
      } else if (u.state === TroopState.Moving) {
        const fast =
          u.divisionType === DivisionType.Motorized ||
          u.divisionType === DivisionType.Mechanized ||
          u.divisionType === DivisionType.Paratroopers ||
          u.divisionType === DivisionType.SpecialForces;
        const stride = tAnim * (fast ? 9.4 : 7.4);
        entry.bodyGroup.position.y = Math.abs(Math.sin(stride)) * 0.04;
        entry.bodyGroup.position.z = 0;
        entry.bodyGroup.rotation.z = Math.sin(stride) * 0.048;
        entry.bodyGroup.rotation.x = fast ? 0.045 : 0;
      } else if (u.state === TroopState.Combat) {
        const isArtillery =
          u.divisionType === DivisionType.Artillery ||
          u.divisionType === DivisionType.RocketArtillery ||
          u.divisionType === DivisionType.HeavyTank ||
          u.divisionType === DivisionType.Tank;
        if (isArtillery) {
          const kick = Math.pow(Math.max(0, Math.sin(tAnim * 5.2)), 6);
          entry.bodyGroup.position.y = kick * 0.025;
          entry.bodyGroup.position.z = -kick * 0.06;
          entry.bodyGroup.rotation.x = -kick * 0.09;
          entry.bodyGroup.rotation.z = 0;
        } else {
          entry.bodyGroup.position.y = Math.abs(Math.sin(tAnim * 9.5)) * 0.022;
          entry.bodyGroup.position.z = 0;
          entry.bodyGroup.rotation.x = Math.sin(tAnim * 11.0) * 0.04;
          entry.bodyGroup.rotation.z = Math.cos(tAnim * 7.5) * 0.028;
        }
      } else {
        entry.bodyGroup.position.y = 0;
        entry.bodyGroup.position.z = 0;
        entry.bodyGroup.rotation.x = 0;
        entry.bodyGroup.rotation.z = 0;
      }
    }
    this.lastVisible3dUnits = visible3dCount;
    this.pruneStaleEntries(this.unitMeshes, alive, (e) => e.group, false);

    // 2. Waypoint Lines for selected units (cached + properly disposed on rebuild)
    if (nowMs - this.lastWaylinesCheckMs >= 110) {
      this.lastWaylinesCheckMs = nowMs;
      let wSig = '';
      for (let i = 0; i < this.engine.troops.length; i++) {
        const u = this.engine.troops[i];
        if (u.isSelected && u.waypoints.length > u.waypointIndex) {
          wSig += `${u.id}:${u.waypointIndex}:${u.position.x.toFixed(1)},${u.position.z.toFixed(1)}|`;
        }
      }
      if (wSig !== this.lastWaylinesSig) {
        this.lastWaylinesSig = wSig;
        this.clearGroupDisposing(this.wayLinesGroup);
        if (wSig.length > 0) {
          for (let i = 0; i < this.engine.troops.length; i++) {
            const u = this.engine.troops[i];
            if (u.isSelected && u.waypoints.length > u.waypointIndex) {
              const segPos: number[] = [];
              let prevX = u.position.x;
              let prevZ = u.position.z;
              for (let wi = u.waypointIndex; wi < u.waypoints.length; wi++) {
                const wp = u.waypoints[wi];
                this.pushSubdividedWorldSegment(segPos, prevX, 0.16, prevZ, wp.x, 0.16, wp.z);
                prevX = wp.x;
                prevZ = wp.z;
              }
              if (segPos.length >= 6) {
                const geo = new THREE.BufferGeometry();
                geo.setAttribute('position', new THREE.Float32BufferAttribute(segPos, 3));
                const mat = new THREE.LineBasicMaterial({
                  color: u.isAutoInvading ? '#f97316' : u.isGuardingBorder ? '#34d399' : '#38bdf8',
                });
                this.wayLinesGroup.add(new THREE.LineSegments(geo, mat));
              }
            }
          }
        }
      }
    }

    // 2B. Frontline Battle Plan Border Lines (throttled check)
    if (nowMs - this.lastFrontlineCheckMs >= 140) {
      this.lastFrontlineCheckMs = nowMs;
      const overlays = this.engine.getBorderFrontlineOverlays();
      let flSig = '';
      for (let i = 0; i < overlays.length; i++) {
        const o = overlays[i];
        flSig += `${o.id}:${o.kind}:${o.stance}:${o.isAttacking}:${o.points.length}:${Math.round(o.points[0]?.x ?? 0)}:${Math.round(o.arrowTarget?.x ?? 0)}|`;
      }
      if (flSig !== this.lastFrontlineSig) {
        this.lastFrontlineSig = flSig;
        this.clearGroupDisposing(this.frontlineGroup);
        for (const ov of overlays) {
          if (ov.points.length < 2) continue;
          const hex =
            ov.kind === 'defense'
              ? '#22d3ee'
              : ov.kind === 'offense'
                ? ov.isAttacking
                  ? '#ef4444'
                  : '#f59e0b'
                : this.stanceColorHex(ov.stance, ov.isAttacking);

          const lineSegs: number[] = [];
          for (let i = 0; i < ov.points.length - 1; i++) {
            const p0 = ov.points[i];
            const p1 = ov.points[i + 1];
            this.pushSubdividedWorldSegment(lineSegs, p0.x, 0.14, p0.z, p1.x, 0.14, p1.z);
          }
          if (lineSegs.length >= 6) {
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(lineSegs, 3));
            const mat = new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.95 });
            this.frontlineGroup.add(new THREE.LineSegments(geo, mat));
          }

          if (ov.kind === 'defense') {
            const tickPos: number[] = [];
            for (let i = 0; i < ov.points.length - 1; i++) {
              const p0 = ov.points[i];
              const p1 = ov.points[i + 1];
              const dx = p1.x - p0.x;
              const dz = p1.z - p0.z;
              const l = Math.hypot(dx, dz);
              if (l < 0.05) continue;
              const nx = (-dz / l) * 0.38;
              const nz = (dx / l) * 0.38;
              const mx = (p0.x + p1.x) * 0.5;
              const mz = (p0.z + p1.z) * 0.5;
              this.pushSubdividedWorldSegment(
                tickPos,
                mx - nx * 0.35,
                0.14,
                mz - nz * 0.35,
                mx + nx,
                0.14,
                mz + nz
              );
            }
            if (tickPos.length >= 6) {
              const tGeo = new THREE.BufferGeometry();
              tGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPos, 3));
              this.frontlineGroup.add(
                new THREE.LineSegments(
                  tGeo,
                  new THREE.LineBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.85 })
                )
              );
            }
          }

          if (ov.kind === 'offense' && ov.arrowTarget) {
            const mid = ov.points[Math.floor(ov.points.length * 0.5)];
            const tgt = ov.arrowTarget;
            const dx = tgt.x - mid.x;
            const dz = tgt.z - mid.z;
            const len = Math.hypot(dx, dz);
            if (len > 0.4) {
              const ux = dx / len;
              const uz = dz / len;
              const px = -uz;
              const pz = ux;
              const headLen = Math.min(1.3, len * 0.35);
              const headW = headLen * 0.55;
              const shaftPos: number[] = [];
              this.pushSubdividedWorldSegment(shaftPos, mid.x, 0.18, mid.z, tgt.x, 0.18, tgt.z);
              this.pushSubdividedWorldSegment(
                shaftPos,
                tgt.x,
                0.18,
                tgt.z,
                tgt.x - ux * headLen + px * headW,
                0.18,
                tgt.z - uz * headLen + pz * headW
              );
              this.pushSubdividedWorldSegment(
                shaftPos,
                tgt.x,
                0.18,
                tgt.z,
                tgt.x - ux * headLen - px * headW,
                0.18,
                tgt.z - uz * headLen - pz * headW
              );
              const sGeo = new THREE.BufferGeometry();
              sGeo.setAttribute('position', new THREE.Float32BufferAttribute(shaftPos, 3));
              this.frontlineGroup.add(
                new THREE.LineSegments(
                  sGeo,
                  new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.96 })
                )
              );
            }
          }

          if (ov.unitPositions.length > 0) {
            const anchorPos: number[] = [];
            for (let i = 0; i < ov.unitPositions.length; i++) {
              const up = ov.unitPositions[i];
              const fp = ov.points[Math.floor((i / Math.max(1, ov.unitPositions.length)) * ov.points.length)];
              if (fp) {
                this.pushSubdividedWorldSegment(anchorPos, up.x, 0.10, up.z, fp.x, 0.14, fp.z);
              }
            }
            if (anchorPos.length >= 6) {
              const aGeo = new THREE.BufferGeometry();
              aGeo.setAttribute('position', new THREE.Float32BufferAttribute(anchorPos, 3));
              this.frontlineGroup.add(
                new THREE.LineSegments(
                  aGeo,
                  new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.32 })
                )
              );
            }
          }
        }
      }
    }

    // 3. Buildings (keep visible across zoom; trim only minor non-player economic blocks on ultra-low far zoom)
    const rtsDetailBlend = this.isTitleMode ? 0 : Math.max(0, Math.min(1, (20 - this.camHeight) / 7));
    const lowDetailBudget = this.budgets.vramTier === 'minimal' || this.budgets.rtsModelLod === 'ultra_low';
    alive.clear();
    for (let i = 0; i < this.engine.buildings.length; i++) {
      const b = this.engine.buildings[i];
      const isPlayerOrAlly =
        b.ownerCountryId === this.engine.playerCountryId ||
        this.engine.alliances.areAllied(this.engine.playerCountryId, b.ownerCountryId);
      if (
        !isPlayerOrAlly &&
        this.engine.fogOfWarEnabled &&
        !this.engine.intel.isCountryRevealedTo(this.engine.playerCountryId, b.ownerCountryId) &&
        !this.engine.isWorldPointScoutedByPlayer(b.position) &&
        !this.isTitleMode
      ) {
        continue;
      }
      alive.add(b.id);
      let entry = this.buildingMeshes.get(b.id);
      if (!entry) {
        entry = this.createBuildingMesh(b.kind, b.ownerCountryId);
        entry.group.scale.setScalar(entityScale);
        this.buildingMeshes.set(b.id, entry);
        this.scene.add(entry.group);
      }
      const isMinorEconomic =
        b.kind === BuildKind.Bank ||
        b.kind === BuildKind.CivFactory ||
        b.kind === BuildKind.Infrastructure ||
        b.kind === BuildKind.SyntheticRefinery;
      const farSkipMinor = lowDetailBudget && this.camHeight > 66 && isMinorEconomic && b.ownerCountryId !== this.engine.playerCountryId;
      const bInView = !farSkipMinor && this.isWorldPointInView(b.position.x, b.position.z, minVisX, maxVisX, minVisZ, maxVisZ);
      entry.group.visible = bInView;
      if (!bInView) continue;

      this.orientObjectOnSurface(entry.group, b.position.x, 0.05, b.position.z);
      if (entry.radar && (!lowDetailBudget || this.camHeight <= 48)) entry.radar.rotation.y += dt * 1.4;
      if (entry.rtsDetail) {
        entry.rtsDetail.visible = !lowDetailBudget && rtsDetailBlend > 0.02;
        if (entry.rtsDetail.visible) {
          entry.rtsDetail.scale.setScalar(0.35 + 0.65 * rtsDetailBlend);
        }
      }
      if (entry.ring) {
        entry.ring.visible =
          b.ownerCountryId === this.engine.playerCountryId &&
          ((b.kind === BuildKind.ADF && this.engine.activeBuildMode === BuildKind.ADF) ||
            (b.kind === BuildKind.Radar && this.engine.activeBuildMode === BuildKind.Radar));
      }
    }
    this.pruneStaleEntries(this.buildingMeshes, alive, (e) => e.group);

    // 4. Fleets & Warship Class Silhouettes
    alive.clear();
    const playerIdForNavy = this.engine.playerCountryId;
    const navySatIntel = this.engine.spaceProgram.getCountryBonuses(playerIdForNavy).intelRangeBonus;
    for (let i = 0; i < this.engine.fleets.length; i++) {
      const f = this.engine.fleets[i];
      const isPlayerOrAlly =
        f.ownerCountryId === playerIdForNavy || this.engine.alliances.areAllied(playerIdForNavy, f.ownerCountryId);
      let nearPlayerFleet = false;
      if (!isPlayerOrAlly && this.engine.fogOfWarEnabled && !this.isTitleMode && navySatIntel < 24) {
        for (let j = 0; j < this.engine.fleets.length; j++) {
          const pf = this.engine.fleets[j];
          if (
            pf.ownerCountryId === playerIdForNavy &&
            Math.hypot(pf.position.x - f.position.x, pf.position.z - f.position.z) <= 13.0
          ) {
            nearPlayerFleet = true;
            break;
          }
        }
      }
      const revealed =
        isPlayerOrAlly ||
        !this.engine.fogOfWarEnabled ||
        this.isTitleMode ||
        navySatIntel >= 24 ||
        this.engine.intel.isCountryRevealedTo(playerIdForNavy, f.ownerCountryId) ||
        nearPlayerFleet;
      if (!revealed) continue;
      alive.add(f.id);
      let entry = this.fleetMeshes.get(f.id);
      if (entry && entry.flagshipClass !== f.flagshipClass) {
        this.scene.remove(entry.group);
        this.disposeObjectTree(entry.group);
        this.fleetMeshes.delete(f.id);
        entry = undefined;
      }
      if (!entry) {
        entry = this.createFleetClassMesh(f.flagshipClass, f.ownerCountryId, f.id);
        entry.group.scale.setScalar(entityScale);
        this.fleetMeshes.set(f.id, entry);
        this.scene.add(entry.group);
      }
      const inView = this.isWorldPointInView(f.position.x, f.position.z, minVisX, maxVisX, minVisZ, maxVisZ);
      entry.group.visible = inView;
      if (!inView) continue;
      const bob = Math.sin(this.animClockSec * 2.1 + entry.phaseOffset) * 0.015;
      this.orientObjectOnSurface(entry.group, f.position.x, 0.06 + bob, f.position.z);
      if (f.target) {
        entry.group.rotateY(Math.atan2(f.target.x - f.position.x, f.target.z - f.position.z));
      }
      entry.selRing.visible = this.engine.selectedFleetId === f.id;
    }
    this.pruneStaleEntries(this.fleetMeshes, alive, (e) => e.group);

    // 5. Missiles (Parabolic Arc + Warhead)
    alive.clear();
    for (let i = 0; i < this.engine.missiles.length; i++) {
      const m = this.engine.missiles[i];
      alive.add(m.id);
      let vis = this.missileVisuals.get(m.id);
      const arcHeight = Math.max(8, Math.hypot(m.target.x - m.origin.x, m.target.z - m.origin.z) * 0.28);
      if (!vis) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          this.getSharedGeo('missileCone', () => new THREE.ConeGeometry(0.24, 0.95, 8)),
          this.getSharedMat(
            'missileMat',
            () => new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#ef4444', emissiveIntensity: 0.9 })
          )
        );
        body.rotation.x = Math.PI / 2;
        g.add(body);
        const arcPts: THREE.Vector3[] = [];
        for (let s = 0; s <= 24; s++) {
          const t = s / 24;
          const wx = m.origin.x + (m.target.x - m.origin.x) * t;
          const wy = 4 * arcHeight * t * (1 - t) + 0.3;
          const wz = m.origin.z + (m.target.z - m.origin.z) * t;
          arcPts.push(this.worldToScene(wx, wy, wz, new THREE.Vector3()));
        }
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(arcPts),
          this.getSharedMat(
            'missileArcMat',
            () => new THREE.LineBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.78 })
          )
        );
        this.scene.add(g);
        this.scene.add(line);
        vis = { group: g, line };
        this.missileVisuals.set(m.id, vis);
      }
      const t = Math.min(1, m.progress);
      const px = m.origin.x + (m.target.x - m.origin.x) * t;
      const py = 4 * arcHeight * t * (1 - t) + 0.3;
      const pz = m.origin.z + (m.target.z - m.origin.z) * t;
      this.worldToScene(px, py, pz, vis.group.position);
      const nt = Math.min(1, t + 0.02);
      this.worldToScene(
        m.origin.x + (m.target.x - m.origin.x) * nt,
        4 * arcHeight * nt * (1 - nt) + 0.3,
        m.origin.z + (m.target.z - m.origin.z) * nt,
        this.scratchGlobeNext
      );
      if (this.worldView === 'globe') {
        vis.group.up.copy(vis.group.position).normalize();
      } else {
        vis.group.up.set(0, 1, 0);
      }
      vis.group.lookAt(this.scratchGlobeNext);
    }
    if (this.missileVisuals.size > 0) {
      for (const [id, vis] of this.missileVisuals) {
        if (!alive.has(id)) {
          this.scene.remove(vis.group);
          this.scene.remove(vis.line);
          this.disposeObjectTree(vis.group);
          this.disposeObjectTree(vis.line);
          this.missileVisuals.delete(id);
        }
      }
    }

    // 6. Air Sorties (Fighter, CAS, Bomber, ReconDrone)
    alive.clear();
    for (let i = 0; i < this.engine.airStrikes.length; i++) {
      const a = this.engine.airStrikes[i];
      alive.add(a.id);
      let g = this.airVisuals.get(a.id);
      if (!g) {
        g = this.createAircraftSortieMesh(a.airUnitClass ?? 'CAS', a.ownerCountryId);
        g.scale.setScalar(entityScale);
        this.airVisuals.set(a.id, g);
        this.scene.add(g);
      }
      const t = Math.min(1, a.progress);
      const ax = a.origin.x + (a.target.x - a.origin.x) * t;
      const az = a.origin.z + (a.target.z - a.origin.z) * t;
      const alt = a.airUnitClass === 'ReconDrone' ? 5.1 : a.airUnitClass === 'Bomber' ? 4.8 : 4.1;
      this.worldToScene(ax, alt, az, g.position);
      this.worldToScene(a.target.x, alt, a.target.z, this.scratchGlobeNext);
      if (this.worldView === 'globe') {
        g.up.copy(g.position).normalize();
      } else {
        g.up.set(0, 1, 0);
      }
      g.lookAt(this.scratchGlobeNext);
      g.rotateZ(Math.sin(this.animClockSec * 2.4 + i) * 0.14);
    }
    this.pruneStaleEntries(this.airVisuals, alive, (g) => g);

    // 7. Explosions
    alive.clear();
    for (let i = 0; i < this.engine.explosions.length; i++) {
      const ex = this.engine.explosions[i];
      alive.add(ex.id);
      let g = this.explosionMeshes.get(ex.id);
      if (!g) {
        g = new THREE.Group();
        const core = new THREE.Mesh(
          this.getSharedGeo('expCore', () => new THREE.SphereGeometry(1, 14, 12)),
          new THREE.MeshBasicMaterial({ color: ex.isNuclear ? '#fb923c' : '#facc15', transparent: true, opacity: 0.88 })
        );
        const ring = new THREE.Mesh(
          this.getSharedGeo('expRing', () => new THREE.RingGeometry(0.9, 1.3, 24)),
          new THREE.MeshBasicMaterial({ color: '#fef08a', side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
        );
        ring.rotation.x = -Math.PI / 2;
        g.add(core, ring);
        this.orientObjectOnSurface(g, ex.position.x, 0.35, ex.position.z);
        this.explosionMeshes.set(ex.id, g);
        this.scene.add(g);
      }
      const p = ex.age / ex.duration;
      const scale = (ex.isNuclear ? 5.2 : 2.1) * Math.sin(Math.min(1, p * 1.1) * Math.PI * 0.65) * entityScale;
      g.scale.setScalar(Math.max(0.2, scale));
      const opacity = Math.max(0, 1 - p);
      for (let c = 0; c < g.children.length; c++) {
        const m = (g.children[c] as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.opacity = opacity;
      }
    }
    this.pruneStaleEntries(this.explosionMeshes, alive, (g) => g);

    // 8. World Capitals & Major Cities Skylines + RTS Close-up Neighborhoods & Villages
    const showCities = this.camHeight <= 96 || this.isTitleMode;
    alive.clear();
    for (let i = 0; i < this.engine.cities.length; i++) {
      const ct = this.engine.cities[i];
      if (!ct.isCapital && this.camHeight > (lowDetailBudget ? 36 : 56)) continue;
      alive.add(ct.id);
      let cEntry = this.cityMeshes.get(ct.id);
      if (!cEntry) {
        const created = this.createCityMesh(ct.isCapital, ct.populationM, ct.countryId);
        created.group.scale.setScalar(entityScale);
        cEntry = { group: created.group, ownerId: ct.countryId, rtsDetail: created.rtsDetail };
        this.cityMeshes.set(ct.id, cEntry);
        this.scene.add(created.group);
      }
      const inView = showCities && this.isWorldPointInView(ct.position.x, ct.position.z, minVisX, maxVisX, minVisZ, maxVisZ);
      cEntry.group.visible = inView;
      if (inView) {
        this.orientObjectOnSurface(cEntry.group, ct.position.x, 0.035, ct.position.z);
        if (cEntry.rtsDetail) {
          const cityScouted =
            !this.engine.fogOfWarEnabled ||
            ct.countryId === this.engine.playerCountryId ||
            this.engine.alliances.areAllied(this.engine.playerCountryId, ct.countryId) ||
            this.engine.isWorldPointScoutedByPlayer(ct.position) ||
            this.isTitleMode;
          cEntry.rtsDetail.visible = !lowDetailBudget && rtsDetailBlend > 0.02 && cityScouted;
          if (cEntry.rtsDetail.visible) {
            cEntry.rtsDetail.scale.setScalar(0.35 + 0.65 * rtsDetailBlend);
          }
        }
      }
    }
    this.pruneStaleEntries(this.cityMeshes, alive, (c) => c.group);

    // 9. Trunk Railways & Moving Trains
    let railSig = '';
    for (let i = 0; i < this.engine.railwayLinks.length; i++) {
      const r = this.engine.railwayLinks[i];
      railSig += `${r.id}:${r.level}|`;
    }
    if (railSig !== this.builtRailSig) {
      this.builtRailSig = railSig;
      this.clearGroupDisposing(this.railwaysGroup);
      if (this.engine.railwayLinks.length > 0) {
        const trackPos: number[] = [];
        for (let i = 0; i < this.engine.railwayLinks.length; i++) {
          const r = this.engine.railwayLinks[i];
          for (let j = 0; j < r.points.length - 1; j++) {
            const p0 = r.points[j];
            const p1 = r.points[j + 1];
            this.pushSubdividedWorldSegment(trackPos, p0.x, 0.045, p0.z, p1.x, 0.045, p1.z);
          }
        }
        if (trackPos.length >= 6) {
          const tGeo = new THREE.BufferGeometry();
          tGeo.setAttribute('position', new THREE.Float32BufferAttribute(trackPos, 3));
          this.railwaysGroup.add(
            new THREE.LineSegments(
              tGeo,
              new THREE.LineBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.62 })
            )
          );
        }
      }
    }

    const showTrains = !this.isTitleMode && this.camHeight <= 46;
    const activeTrainEra = resolveTrainEra(activeYear, this.engine.customModConfig?.storyTheme);
    if (activeTrainEra !== this.builtTrainEraKey) {
      for (const tr of this.trainMeshes.values()) {
        this.scene.remove(tr);
        this.disposeObjectTree(tr);
      }
      this.trainMeshes.clear();
      this.builtTrainEraKey = activeTrainEra;
    }
    alive.clear();
    if (showTrains) {
      for (let i = 0; i < this.engine.railwayLinks.length; i++) {
        const r = this.engine.railwayLinks[i];
        if (r.points.length < 2) continue;
        const mid = r.points[Math.floor(r.points.length * 0.5)];
        if (!this.isWorldPointInView(mid.x, mid.z, minVisX, maxVisX, minVisZ, maxVisZ)) continue;
        alive.add(r.id);
        let tr = this.trainMeshes.get(r.id);
        if (!tr) {
          tr = this.createTrainMesh(activeTrainEra);
          tr.scale.setScalar(entityScale);
          this.trainMeshes.set(r.id, tr);
          this.scene.add(tr);
        }
        const ping = r.trainPhase < 0.5 ? r.trainPhase * 2 : (1 - r.trainPhase) * 2;
        const fIdx = ping * (r.points.length - 1);
        const i0 = Math.min(r.points.length - 2, Math.floor(fIdx));
        const frac = fIdx - i0;
        const a = r.points[i0];
        const b = r.points[i0 + 1];
        const tx = a.x + (b.x - a.x) * frac;
        const tz = a.z + (b.z - a.z) * frac;
        tr.visible = true;
        this.orientObjectOnSurface(tr, tx, 0.06, tz);
        tr.rotateY(Math.atan2(b.x - a.x, b.z - a.z) + (r.trainPhase >= 0.5 ? Math.PI : 0));
      }
    }
    this.pruneStaleEntries(this.trainMeshes, alive, (t) => t);

    // 10. Nuclear Triad: SSBN Submarines & Strategic Bombers + Fallout Zones
    const playerId = this.engine.playerCountryId;
    const satIntelBonus = this.engine.spaceProgram.getCountryBonuses(playerId).intelRangeBonus;
    alive.clear();
    for (let i = 0; i < this.engine.nuclearSubs.length; i++) {
      const s = this.engine.nuclearSubs[i];
      const visible =
        s.ownerCountryId === playerId ||
        !this.engine.fogOfWarEnabled ||
        this.isTitleMode ||
        s.detectedDays > 0 ||
        satIntelBonus >= 28;
      if (!visible) continue;
      alive.add(s.id);
      let sEntry = this.subMeshes.get(s.id);
      if (!sEntry) {
        sEntry = this.createSubmarineMesh(s.ownerCountryId);
        sEntry.group.scale.setScalar(entityScale);
        this.subMeshes.set(s.id, sEntry);
        this.scene.add(sEntry.group);
      }
      const inView = this.isWorldPointInView(s.position.x, s.position.z, minVisX, maxVisX, minVisZ, maxVisZ);
      sEntry.group.visible = inView;
      if (!inView) continue;
      this.orientObjectOnSurface(sEntry.group, s.position.x, 0.05 + Math.sin(s.patrolPhase) * 0.015, s.position.z);
      if (s.target) {
        sEntry.group.rotateY(Math.atan2(s.target.x - s.position.x, s.target.z - s.position.z));
      }
      sEntry.selRing.visible = this.engine.selectedSubId === s.id;
    }
    this.pruneStaleEntries(this.subMeshes, alive, (s) => s.group);

    alive.clear();
    for (let i = 0; i < this.engine.nuclearBombers.length; i++) {
      const bw = this.engine.nuclearBombers[i];
      const visible =
        bw.ownerCountryId === playerId ||
        bw.alertStatus === 'Sortie' ||
        !this.engine.fogOfWarEnabled ||
        this.isTitleMode;
      if (!visible) continue;
      alive.add(bw.id);
      let bg = this.bomberMeshes.get(bw.id);
      if (!bg) {
        bg = this.createBomberMesh(bw.ownerCountryId);
        bg.scale.setScalar(entityScale);
        this.bomberMeshes.set(bw.id, bg);
        this.scene.add(bg);
      }
      const inView = this.isWorldPointInView(bw.position.x, bw.position.z, minVisX, maxVisX, minVisZ, maxVisZ);
      bg.visible = inView && (bw.alertStatus === 'Sortie' || this.camHeight <= 48);
      if (!bg.visible) continue;
      const alt = bw.alertStatus === 'Sortie' ? 2.6 : 0.22;
      this.orientObjectOnSurface(bg, bw.position.x, alt, bw.position.z);
      if (bw.target) {
        bg.rotateY(Math.atan2(bw.target.x - bw.position.x, bw.target.z - bw.position.z));
      }
    }
    this.pruneStaleEntries(this.bomberMeshes, alive, (bg) => bg);

    alive.clear();
    for (let i = 0; i < this.engine.radiationZones.length; i++) {
      const rz = this.engine.radiationZones[i];
      alive.add(rz.id);
      let rg = this.radMeshes.get(rz.id);
      if (!rg) {
        rg = new THREE.Group();
        const disc = new THREE.Mesh(
          this.getSharedGeo('radDisc', () => new THREE.CircleGeometry(1, 24)),
          this.getSharedMat(
            'radDiscMat',
            () => new THREE.MeshBasicMaterial({ color: '#84cc16', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
          )
        );
        disc.rotation.x = -Math.PI / 2;
        disc.scale.setScalar(rz.radius * entityScale);
        const rim = new THREE.Mesh(
          this.getSharedGeo('radRim', () => new THREE.RingGeometry(0.88, 1, 24)),
          this.getSharedMat(
            'radRimMat',
            () => new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
          )
        );
        rim.rotation.x = -Math.PI / 2;
        rim.scale.setScalar(rz.radius * entityScale);
        rg.add(disc, rim);
        this.orientObjectOnSurface(rg, rz.position.x, 0.042, rz.position.z);
        this.radMeshes.set(rz.id, rg);
        this.scene.add(rg);
      }
      rg.rotateY(dt * 0.45);
    }
    this.pruneStaleEntries(this.radMeshes, alive, (rg) => rg);

    // 11. Space Program: Ascending Rockets & Orbiting Satellites
    alive.clear();
    for (let i = 0; i < this.engine.spaceLaunches.length; i++) {
      const sl = this.engine.spaceLaunches[i];
      alive.add(sl.id);
      let lg = this.launchMeshes.get(sl.id);
      if (!lg) {
        lg = this.createRocketMesh();
        lg.scale.setScalar(entityScale);
        this.launchMeshes.set(sl.id, lg);
        this.scene.add(lg);
      }
      const p = Math.min(1, sl.progress);
      const yAlt = 0.25 + p * p * 14.5;
      this.orientObjectOnSurface(lg, sl.origin.x + p * 2.4, yAlt, sl.origin.z - p * 1.2);
      lg.rotateZ(-p * 0.35);
    }
    this.pruneStaleEntries(this.launchMeshes, alive, (lg) => lg);

    alive.clear();
    for (let i = 0; i < this.engine.spaceProgram.satellites.length; i++) {
      const sat = this.engine.spaceProgram.satellites[i];
      if (sat.ownerCountryId !== playerId && this.engine.fogOfWarEnabled && !this.isTitleMode) continue;
      alive.add(sat.id);
      let sg = this.satMeshes.get(sat.id);
      if (!sg) {
        sg = this.createSatelliteMesh(sat.kind === 'orbital_station');
        this.satMeshes.set(sat.id, sg);
        this.scene.add(sg);
      }
      if (this.worldView === 'globe') {
        const orbR = GLOBE_RADIUS + (sat.kind === 'orbital_station' ? 5.6 : 7.0);
        const lon = sat.orbitPhase;
        const lat = Math.sin(sat.orbitPhase * 2 + sat.orbitInclination) * 0.85;
        const cosLat = Math.cos(lat);
        sg.position.set(orbR * cosLat * Math.sin(lon), orbR * Math.sin(lat), orbR * cosLat * Math.cos(lon));
        sg.lookAt(0, 0, 0);
        sg.rotateY(this.animClockSec * 0.8);
      } else {
        const orbX = (sat.orbitPhase / (Math.PI * 2)) * 220 - 110;
        const orbZ = Math.sin(sat.orbitPhase * 2 + sat.orbitInclination) * 34;
        sg.position.set(orbX, sat.kind === 'orbital_station' ? 8.2 : 9.8, orbZ);
        sg.rotation.y += dt * 0.8;
      }
    }
    this.pruneStaleEntries(this.satMeshes, alive, (sg) => sg);

    // 12. Rare Natural Disasters FX
    alive.clear();
    const disasters = this.engine.naturalDisasters ?? [];
    for (let i = 0; i < disasters.length; i++) {
      const dis = disasters[i];
      alive.add(dis.id);
      let dg = this.disasterMeshes.get(dis.id);
      if (!dg) {
        dg = this.createDisasterFxMesh(dis);
        this.disasterMeshes.set(dis.id, dg);
        this.scene.add(dg);
      }
      const p = Math.max(0, Math.min(1, dis.age / Math.max(1, dis.duration)));
      const fade = p < 0.15 ? p / 0.15 : p > 0.8 ? Math.max(0, (1 - p) / 0.2) : 1;
      const alt = dis.kind === 'Hurricane' ? 2.6 : dis.kind === 'SolarFlare' ? 5.8 : 0.12;
      this.orientObjectOnSurface(dg, dis.position.x, alt, dis.position.z);
      const pulseScale =
        dis.kind === 'Earthquake' || dis.kind === 'Tsunami'
          ? (0.65 + (dis.age % 2.4) * 0.45) * dis.radius * 0.28 * entityScale
          : Math.max(0.8, dis.radius * 0.26) * entityScale;
      dg.scale.setScalar(pulseScale);
      if (dis.kind === 'Hurricane') {
        dg.rotateY(this.animClockSec * 2.8);
      } else if (dis.kind === 'SolarFlare') {
        dg.rotateY(this.animClockSec * 0.75);
      }
      dg.traverse((child) => {
        const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial | undefined;
        if (m && 'opacity' in m && m.transparent) {
          m.opacity = 0.72 * fade;
        }
      });
    }
    this.pruneStaleEntries(this.disasterMeshes, alive, (dg) => dg);

    // 13. Warfront FX: Pooled Artillery Tracer Arcs, Muzzle Sparks & Combat Smoke (zero per-frame allocations)
    this.updateWarfrontCombatFx(minVisX, maxVisX, minVisZ, maxVisZ);

    // 14. RTS Close-Up Biome Forests, Plains & Patrol Planes, Border Installations, Repair Crew, USA Base & Fog of War
    this.rtsLayer.update(
      this.engine,
      this.camTarget,
      this.camHeight,
      this.localNightFactor,
      this.animClockSec,
      nowMs,
      this.isTitleMode,
      this.orientRtsSurfacePoint
    );
  }

  private ensureCombatFxPool() {
    if (this.combatFxPool) return this.combatFxPool;
    const sparkGeo = this.getSharedGeo('fxSparkRing', () => new THREE.RingGeometry(0.18, 0.28, 14));
    const smokeGeo = this.getSharedGeo('fxSmokeSphere', () => new THREE.SphereGeometry(0.14, 7, 6));
    const shellGeo = this.getSharedGeo('fxShellSphere', () => new THREE.SphereGeometry(0.065, 6, 6));
    const shellMat = this.getSharedMat('fxShellMat', () => new THREE.MeshBasicMaterial({ color: '#fde047' }));
    const arcMat = this.getSharedMat(
      'fxArcMat',
      () => new THREE.LineBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.44 })
    );

    const pool: NonNullable<WorldScene['combatFxPool']> = [];
    const maxSlots = 22;
    for (let i = 0; i < maxSlots; i++) {
      const sparkMat = new THREE.MeshBasicMaterial({
        color: '#fb923c',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      spark.visible = false;

      const smokeMat = new THREE.MeshBasicMaterial({
        color: '#334155',
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const smoke = new THREE.Mesh(smokeGeo, smokeMat);
      smoke.visible = false;

      const arcPos = new Float32Array(11 * 3);
      const arcGeo = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(arcPos, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      arcGeo.setAttribute('position', attr);
      const arcLine = new THREE.Line(arcGeo, arcMat);
      arcLine.visible = false;
      arcLine.frustumCulled = false;

      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.visible = false;

      this.warfrontFxGroup.add(spark, smoke, arcLine, shell);
      pool.push({ spark, sparkMat, smoke, smokeMat, arcPos, arcGeo, arcLine, shell });
    }
    this.combatFxPool = pool;
    return pool;
  }

  private updateWarfrontCombatFx(minVisX: number, maxVisX: number, minVisZ: number, maxVisZ: number): void {
    const pool = this.ensureCombatFxPool();
    if (this.camHeight > 78) {
      for (let i = 0; i < pool.length; i++) {
        const slot = pool[i];
        slot.spark.visible = false;
        slot.smoke.visible = false;
        slot.arcLine.visible = false;
        slot.shell.visible = false;
      }
      return;
    }

    const byId = this.combatTroopById;
    byId.clear();
    const troops = this.engine.troops;
    for (let i = 0; i < troops.length; i++) {
      byId.set(troops[i].id, troops[i]);
    }

    const seenPairs = this.combatSeenPairs;
    seenPairs.clear();
    let fxCount = 0;
    const maxFx = this.perf.preset === 'super_fps' ? 8 : 22;
    const entityScale = this.worldView === 'globe' ? 0.78 : 1.0;

    for (let i = 0; i < troops.length && fxCount < maxFx; i++) {
      const a = troops[i];
      if (a.state !== TroopState.Combat || !a.currentEnemyTargetId) continue;
      if (!a.revealedToPlayer && !this.isTitleMode) continue;
      if (!this.isWorldPointInView(a.position.x, a.position.z, minVisX, maxVisX, minVisZ, maxVisZ)) continue;
      const b = byId.get(a.currentEnemyTargetId);
      if (!b) continue;

      const pairKey = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const slot = pool[fxCount];
      fxCount++;

      const mx = (a.position.x + b.position.x) * 0.5;
      const mz = (a.position.z + b.position.z) * 0.5;
      const pulse = (this.animClockSec * 1.9 + fxCount * 0.37) % 1;

      slot.spark.visible = true;
      this.orientObjectOnSurface(slot.spark, mx, 0.055, mz);
      slot.spark.rotateX(-Math.PI / 2);
      slot.spark.scale.setScalar((1 + pulse * 1.55) * entityScale);
      slot.sparkMat.color.setHex(pulse < 0.45 ? 0xfb923c : 0xef4444);
      slot.sparkMat.opacity = (1 - pulse) * 0.72;

      const smokeLift = (this.animClockSec * 0.55 + fxCount * 0.29) % 1;
      slot.smoke.visible = true;
      this.worldToScene(
        mx + Math.sin(fxCount) * 0.12,
        0.16 + smokeLift * 0.65,
        mz + Math.cos(fxCount) * 0.12,
        slot.smoke.position
      );
      slot.smoke.scale.setScalar((0.95 + smokeLift * 1.1) * entityScale);
      slot.smokeMat.opacity = (1 - smokeLift) * 0.36;

      const dist = Math.hypot(b.position.x - a.position.x, b.position.z - a.position.z);
      if (dist > 0.25 && dist < 12) {
        const arcH = Math.min(1.6, 0.35 + dist * 0.25);
        for (let s = 0; s <= 10; s++) {
          const t = s / 10;
          this.worldToScene(
            a.position.x + (b.position.x - a.position.x) * t,
            0.2 + 4 * arcH * t * (1 - t),
            a.position.z + (b.position.z - a.position.z) * t,
            this.scratchGlobePos
          );
          const base = s * 3;
          slot.arcPos[base] = this.scratchGlobePos.x;
          slot.arcPos[base + 1] = this.scratchGlobePos.y;
          slot.arcPos[base + 2] = this.scratchGlobePos.z;
        }
        (slot.arcGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        slot.arcLine.visible = true;

        const shellT = pulse;
        slot.shell.visible = true;
        slot.shell.scale.setScalar(entityScale);
        this.worldToScene(
          a.position.x + (b.position.x - a.position.x) * shellT,
          0.2 + 4 * arcH * shellT * (1 - shellT),
          a.position.z + (b.position.z - a.position.z) * shellT,
          slot.shell.position
        );
      } else {
        slot.arcLine.visible = false;
        slot.shell.visible = false;
      }
    }

    for (let i = fxCount; i < pool.length; i++) {
      const slot = pool[i];
      slot.spark.visible = false;
      slot.smoke.visible = false;
      slot.arcLine.visible = false;
      slot.shell.visible = false;
    }
  }

  private ensureUnitAssets() {
    if (this.sharedUnitAssets) return this.sharedUnitAssets;

    // Radial soft ground contact shadow texture
    const sc = document.createElement('canvas');
    sc.width = 64;
    sc.height = 64;
    const sctx = sc.getContext('2d')!;
    const grad = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 64, 64);
    const shadowTex = new THREE.CanvasTexture(sc);

    // Custom Extrude / Lathe geometries for realistic matte military silhouettes
    // 1. ACH / Kevlar Tactical Helmet (Lathe)
    const helmetPts = [
      new THREE.Vector2(0.0, 0.085),
      new THREE.Vector2(0.052, 0.08),
      new THREE.Vector2(0.082, 0.05),
      new THREE.Vector2(0.088, 0.014),
      new THREE.Vector2(0.095, 0.0),
    ];
    const helmetGeo = new THREE.LatheGeometry(helmetPts, 14);

    // 2. Tank Track Pod & Side Skirt Profile
    const trackShape = new THREE.Shape();
    trackShape.moveTo(-0.48, 0.0);
    trackShape.lineTo(0.48, 0.0);
    trackShape.lineTo(0.54, 0.13);
    trackShape.lineTo(0.46, 0.18);
    trackShape.lineTo(-0.46, 0.18);
    trackShape.lineTo(-0.53, 0.11);
    trackShape.closePath();
    const tankTrackGeo = new THREE.ExtrudeGeometry(trackShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    tankTrackGeo.rotateY(Math.PI / 2);
    tankTrackGeo.center();

    // 3. Low-Profile MBT Glacis Hull
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.48, 0.05);
    hullShape.lineTo(0.38, 0.05);
    hullShape.lineTo(0.55, 0.14);
    hullShape.lineTo(0.26, 0.21);
    hullShape.lineTo(-0.46, 0.21);
    hullShape.closePath();
    const tankHullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    tankHullGeo.rotateY(Math.PI / 2);
    tankHullGeo.center();

    // 4. Composite Wedge MBT Turret (Leopard 2 / Abrams arrowhead silhouette)
    const turretShape = new THREE.Shape();
    turretShape.moveTo(-0.16, -0.26);
    turretShape.lineTo(0.16, -0.26);
    turretShape.lineTo(0.21, 0.02);
    turretShape.lineTo(0.09, 0.25);
    turretShape.lineTo(-0.09, 0.25);
    turretShape.lineTo(-0.21, 0.02);
    turretShape.closePath();
    const tankTurretGeo = new THREE.ExtrudeGeometry(turretShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    tankTurretGeo.rotateX(Math.PI / 2);
    tankTurretGeo.center();

    // 5. 8x8 Armored IFV Ballistic Hull (Boxer / Stryker silhouette)
    const ifvShape = new THREE.Shape();
    ifvShape.moveTo(-0.46, 0.07);
    ifvShape.lineTo(0.42, 0.07);
    ifvShape.lineTo(0.54, 0.17);
    ifvShape.lineTo(0.32, 0.28);
    ifvShape.lineTo(-0.44, 0.28);
    ifvShape.lineTo(-0.48, 0.18);
    ifvShape.closePath();
    const ifvHullGeo = new THREE.ExtrudeGeometry(ifvShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    ifvHullGeo.rotateY(Math.PI / 2);
    ifvHullGeo.center();

    // 6. Sleek Attack Gunship Fuselage (AH-64 Apache silhouette)
    const heliShape = new THREE.Shape();
    heliShape.moveTo(-0.40, 0.04);
    heliShape.lineTo(0.32, 0.02);
    heliShape.lineTo(0.52, 0.08);
    heliShape.lineTo(0.34, 0.18);
    heliShape.lineTo(0.06, 0.24);
    heliShape.lineTo(-0.28, 0.22);
    heliShape.lineTo(-0.48, 0.14);
    heliShape.closePath();
    const heliFuseGeo = new THREE.ExtrudeGeometry(heliShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    heliFuseGeo.rotateY(Math.PI / 2);
    heliFuseGeo.center();

    // 7. Stealth Guided-Missile Destroyer Hull
    const shipPlan = new THREE.Shape();
    shipPlan.moveTo(0, 0.78); // Bow (+Z)
    shipPlan.quadraticCurveTo(0.20, 0.38, 0.20, -0.58);
    shipPlan.lineTo(0.15, -0.74);
    shipPlan.lineTo(-0.15, -0.74);
    shipPlan.lineTo(-0.20, -0.58);
    shipPlan.quadraticCurveTo(-0.20, 0.38, 0, 0.78);
    const shipHullGeo = new THREE.ExtrudeGeometry(shipPlan, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    shipHullGeo.rotateX(Math.PI / 2);
    shipHullGeo.center();

    // 8. Slim Field Howitzer Shield
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-0.22, 0);
    shieldShape.lineTo(0.22, 0);
    shieldShape.lineTo(0.18, 0.20);
    shieldShape.lineTo(-0.18, 0.20);
    shieldShape.closePath();
    const artShieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
    });
    artShieldGeo.center();

    const geos: Record<string, THREE.BufferGeometry> = {
      shadow: new THREE.CircleGeometry(0.30, 18),
      selRing: new THREE.RingGeometry(0.26, 0.33, 28),
      nationTrim: new THREE.RingGeometry(0.20, 0.25, 22),
      helmet: helmetGeo,
      head: new THREE.SphereGeometry(0.064, 10, 8),
      torso: new THREE.BoxGeometry(0.16, 0.22, 0.11),
      pack: new THREE.BoxGeometry(0.12, 0.17, 0.07),
      leg: new THREE.CapsuleGeometry(0.036, 0.14, 4, 6),
      arm: new THREE.CapsuleGeometry(0.028, 0.12, 4, 6),
      rifleBody: new THREE.BoxGeometry(0.026, 0.042, 0.34),
      rifleBarrel: new THREE.CylinderGeometry(0.008, 0.010, 0.22, 6),

      tankTrack: tankTrackGeo,
      tankHull: tankHullGeo,
      tankTurret: tankTurretGeo,
      tankWheel: new THREE.CylinderGeometry(0.052, 0.052, 0.12, 10),
      tankBarrel: new THREE.CylinderGeometry(0.018, 0.024, 0.68, 10),
      tankEvac: new THREE.CylinderGeometry(0.032, 0.032, 0.11, 10),
      tankCupola: new THREE.CylinderGeometry(0.052, 0.060, 0.045, 10),
      tankStencil: new THREE.BoxGeometry(0.018, 0.045, 0.14),

      artWheel: new THREE.CylinderGeometry(0.14, 0.14, 0.055, 14),
      artHub: new THREE.CylinderGeometry(0.055, 0.055, 0.07, 10),
      artAxle: new THREE.CylinderGeometry(0.024, 0.024, 0.54, 8),
      artTrail: new THREE.BoxGeometry(0.045, 0.040, 0.60),
      artShield: artShieldGeo,
      artBreech: new THREE.BoxGeometry(0.09, 0.09, 0.18),
      artBarrel: new THREE.CylinderGeometry(0.020, 0.030, 0.86, 10),
      artMuzzle: new THREE.CylinderGeometry(0.036, 0.036, 0.07, 10),

      ifvHull: ifvHullGeo,
      ifvWheel: new THREE.CylinderGeometry(0.088, 0.088, 0.065, 12),
      ifvVisor: new THREE.BoxGeometry(0.24, 0.04, 0.04),
      ifvTurret: new THREE.BoxGeometry(0.18, 0.09, 0.22),
      ifvGun: new THREE.CylinderGeometry(0.014, 0.018, 0.34, 8),

      heliFuse: heliFuseGeo,
      heliCanopy: new THREE.BoxGeometry(0.13, 0.09, 0.30),
      heliSensor: new THREE.SphereGeometry(0.042, 8, 8),
      heliWing: new THREE.BoxGeometry(0.68, 0.026, 0.13),
      heliPod: new THREE.CylinderGeometry(0.042, 0.042, 0.22, 8),
      heliTail: new THREE.BoxGeometry(0.06, 0.065, 0.52),
      heliFin: new THREE.BoxGeometry(0.022, 0.16, 0.11),
      heliSkid: new THREE.CylinderGeometry(0.012, 0.012, 0.50, 6),
      heliMast: new THREE.CylinderGeometry(0.028, 0.036, 0.10, 8),
      heliBlade: new THREE.BoxGeometry(1.12, 0.014, 0.042),
      heliTailRotor: new THREE.BoxGeometry(0.016, 0.22, 0.028),

      shipHull: shipHullGeo,
      shipBridge: new THREE.BoxGeometry(0.20, 0.18, 0.34),
      shipUpper: new THREE.BoxGeometry(0.14, 0.12, 0.18),
      shipWindows: new THREE.BoxGeometry(0.21, 0.038, 0.05),
      shipFunnel: new THREE.CylinderGeometry(0.038, 0.048, 0.15, 8),
      shipMast: new THREE.CylinderGeometry(0.012, 0.022, 0.28, 6),
      shipTurret: new THREE.BoxGeometry(0.09, 0.065, 0.11),
      shipGun: new THREE.CylinderGeometry(0.011, 0.013, 0.20, 6),
    };

    const useFastLambert = this.budgets.shaderQuality === 'fast_lambert';
    const makeMat = (opts: { color: string; roughness?: number; metalness?: number }): THREE.Material =>
      useFastLambert
        ? new THREE.MeshLambertMaterial({ color: opts.color })
        : new THREE.MeshStandardMaterial({
            color: opts.color,
            roughness: opts.roughness ?? 0.78,
            metalness: opts.metalness ?? 0.12,
          });

    const mats: Record<string, THREE.Material> = {
      shadow: new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.68, depthWrite: false }),
      selRing: new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide, transparent: true, opacity: 0.90 }),
      oliveArmor: makeMat({ color: '#3d4636', roughness: 0.78, metalness: 0.22 }),
      hullSlate: makeMat({ color: '#373e44', roughness: 0.72, metalness: 0.30 }),
      oliveFabric: makeMat({ color: '#454d3c', roughness: 0.92, metalness: 0.02 }),
      tacticalGear: makeMat({ color: '#2b3029', roughness: 0.86, metalness: 0.08 }),
      khakiCanvas: makeMat({ color: '#585341', roughness: 0.90, metalness: 0.03 }),
      darkSteel: makeMat({ color: '#22272e', roughness: 0.44, metalness: 0.68 }),
      gunmetal: makeMat({ color: '#171a1f', roughness: 0.36, metalness: 0.76 }),
      rubber: makeMat({ color: '#131518', roughness: 0.94, metalness: 0.02 }),
      boots: makeMat({ color: '#1f1916', roughness: 0.85, metalness: 0.05 }),
      darkFace: makeMat({ color: '#26211e', roughness: 0.82, metalness: 0.04 }),
      glass: makeMat({ color: '#0f2230', roughness: 0.14, metalness: 0.45 }),
      heliBody: makeMat({ color: '#2f3831', roughness: 0.56, metalness: 0.40 }),
      rotorMat: makeMat({ color: '#191d22', roughness: 0.46, metalness: 0.62 }),
      shipHull: makeMat({ color: '#56616e', roughness: 0.62, metalness: 0.28 }),
      shipKeel: makeMat({ color: '#6b2222', roughness: 0.74, metalness: 0.16 }),
      shipBridge: makeMat({ color: '#64707d', roughness: 0.56, metalness: 0.26 }),
    };

    this.sharedUnitAssets = { geos, mats, shadowTex, countryAccentMats: new Map() };
    return this.sharedUnitAssets;
  }

  private getCountryAccentMat(countryId: number): THREE.MeshStandardMaterial {
    const assets = this.ensureUnitAssets();
    let mat = assets.countryAccentMats.get(countryId);
    if (!mat) {
      const rec = this.engine.grid.getCountry(countryId);
      const col = rec
        ? new THREE.Color(rec.colorRgb[0] / 255, rec.colorRgb[1] / 255, rec.colorRgb[2] / 255).lerp(
            new THREE.Color('#2a313b'),
            0.35
          )
        : new THREE.Color('#64748b');
      mat = (this.budgets.shaderQuality === 'fast_lambert'
        ? new THREE.MeshLambertMaterial({ color: col })
        : new THREE.MeshStandardMaterial({ color: col, roughness: 0.68, metalness: 0.18 })) as THREE.MeshStandardMaterial;
      assets.countryAccentMats.set(countryId, mat);
    }
    return mat;
  }

  private createTroopMesh(u: TroopUnitState, era: UnitEra = 'modern'): {
    group: THREE.Group;
    bodyGroup: THREE.Group;
    divisionType: DivisionType;
    isAtSea: boolean;
    eraKey: UnitEra;
    selRing: THREE.Mesh;
    rotor?: THREE.Object3D;
    tailRotor?: THREE.Object3D;
    phaseOffset: number;
  } {
    const assets = this.ensureUnitAssets();
    const { geos, mats } = assets;
    const accentMat = this.getCountryAccentMat(u.ownerCountryId);

    const group = new THREE.Group();
    const shadowDisc = new THREE.Mesh(geos.shadow, mats.shadow);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.01;
    group.add(shadowDisc);

    // Subtle national ground rim for instant friend/foe readability without neon toy blocks
    const nationRim = new THREE.Mesh(geos.nationTrim, accentMat);
    nationRim.rotation.x = -Math.PI / 2;
    nationRim.position.y = 0.014;
    group.add(nationRim);

    const selRing = new THREE.Mesh(geos.selRing, mats.selRing);
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.02;
    selRing.visible = u.isSelected;
    group.add(selRing);

    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);
    const phaseOffset = (u.id.charCodeAt(u.id.length - 1) || 0) * 0.7;

    if (u.isAtSea) {
      const ship = this.createNavalMesh(u.ownerCountryId, 0.48);
      bodyGroup.add(ship);
      return { group, bodyGroup, divisionType: u.divisionType, isAtSea: true, eraKey: era, selRing, phaseOffset };
    }

    let rotor: THREE.Object3D | undefined;
    let tailRotor: THREE.Object3D | undefined;
    const eraArmorMat =
      era === 'ww1' ? mats.khakiCanvas : era === 'ww2' ? mats.oliveFabric : era === 'cold_war' ? mats.heliBody : mats.oliveArmor;
    const eraUniformMat =
      era === 'ww1' ? mats.khakiCanvas : era === 'ww2' ? mats.oliveFabric : mats.tacticalGear;

    if (u.divisionType === DivisionType.Tank || u.divisionType === DivisionType.HeavyTank) {
      const isHeavy = u.divisionType === DivisionType.HeavyTank;
      const trackSpread = isHeavy ? 0.28 : 0.24;
      const leftPod = new THREE.Mesh(geos.tankTrack, mats.darkSteel);
      leftPod.position.set(-trackSpread, 0.10, 0);
      if (isHeavy) leftPod.scale.set(1.25, 1.15, 1.18);
      const rightPod = new THREE.Mesh(geos.tankTrack, mats.darkSteel);
      rightPod.position.set(trackSpread, 0.10, 0);
      if (isHeavy) rightPod.scale.set(1.25, 1.15, 1.18);
      bodyGroup.add(leftPod, rightPod);

      for (const sx of [-trackSpread - 0.01, trackSpread + 0.01]) {
        for (const wz of [-0.36, -0.18, 0.0, 0.18, 0.36]) {
          const wh = new THREE.Mesh(geos.tankWheel, mats.rubber);
          wh.rotation.z = Math.PI / 2;
          wh.position.set(sx, 0.065, wz);
          bodyGroup.add(wh);
        }
      }

      const hull = new THREE.Mesh(geos.tankHull, eraArmorMat);
      hull.position.set(0, 0.17, 0.02);
      if (isHeavy) hull.scale.set(1.22, 1.15, 1.14);
      const turret = new THREE.Mesh(geos.tankTurret, eraArmorMat);
      turret.position.set(0, isHeavy ? 0.34 : 0.31, era === 'ww1' ? 0.04 : 0.01);
      if (isHeavy) turret.scale.set(1.24, 1.2, 1.24);
      else if (era === 'ww1') turret.scale.set(0.8, 0.9, 0.72);
      const cupola = new THREE.Mesh(geos.tankCupola, mats.darkSteel);
      cupola.position.set(-0.07, isHeavy ? 0.43 : 0.39, -0.05);

      const barrel = new THREE.Mesh(geos.tankBarrel, mats.gunmetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, isHeavy ? 0.345 : 0.315, isHeavy ? 0.64 : era === 'ww1' ? 0.36 : 0.54);
      if (isHeavy) barrel.scale.set(1.35, 1.28, 1.35);
      else if (era === 'ww1') barrel.scale.set(0.85, 0.55, 0.85);
      const evac = new THREE.Mesh(geos.tankEvac, mats.darkSteel);
      evac.rotation.x = Math.PI / 2;
      evac.position.set(0, isHeavy ? 0.345 : 0.315, isHeavy ? 0.50 : 0.44);

      const stencilL = new THREE.Mesh(geos.tankStencil, accentMat);
      stencilL.position.set(-0.22, 0.31, -0.04);
      const stencilR = new THREE.Mesh(geos.tankStencil, accentMat);
      stencilR.position.set(0.22, 0.31, -0.04);

      bodyGroup.add(hull, turret, cupola, barrel, evac, stencilL, stencilR);
      bodyGroup.scale.setScalar(isHeavy ? 0.56 : 0.50);
    } else if (u.divisionType === DivisionType.Heli) {
      // AH-64 Style Gunship
      const hover = new THREE.Group();
      hover.position.y = 0.44;
      bodyGroup.add(hover);

      const fuse = new THREE.Mesh(geos.heliFuse, mats.heliBody);
      const canopy = new THREE.Mesh(geos.heliCanopy, mats.glass);
      canopy.position.set(0, 0.10, 0.13);
      const sensor = new THREE.Mesh(geos.heliSensor, mats.darkSteel);
      sensor.position.set(0, 0.06, 0.50);
      const wing = new THREE.Mesh(geos.heliWing, mats.heliBody);
      wing.position.set(0, 0.01, 0.04);

      const podL = new THREE.Mesh(geos.heliPod, mats.darkSteel);
      podL.rotation.x = Math.PI / 2;
      podL.position.set(-0.29, -0.02, 0.05);
      const podR = new THREE.Mesh(geos.heliPod, mats.darkSteel);
      podR.rotation.x = Math.PI / 2;
      podR.position.set(0.29, -0.02, 0.05);

      const tail = new THREE.Mesh(geos.heliTail, mats.heliBody);
      tail.position.set(0, 0.05, -0.49);
      const fin = new THREE.Mesh(geos.heliFin, accentMat);
      fin.position.set(0, 0.12, -0.71);

      const skidL = new THREE.Mesh(geos.heliSkid, mats.darkSteel);
      skidL.rotation.x = Math.PI / 2;
      skidL.position.set(-0.12, -0.15, 0.04);
      const skidR = new THREE.Mesh(geos.heliSkid, mats.darkSteel);
      skidR.rotation.x = Math.PI / 2;
      skidR.position.set(0.12, -0.15, 0.04);

      const mast = new THREE.Mesh(geos.heliMast, mats.darkSteel);
      mast.position.set(0, 0.18, 0.0);

      const rGrp = new THREE.Group();
      rGrp.position.set(0, 0.24, 0.0);
      const b1 = new THREE.Mesh(geos.heliBlade, mats.rotorMat);
      const b2 = new THREE.Mesh(geos.heliBlade, mats.rotorMat);
      b2.rotation.y = Math.PI / 2;
      rGrp.add(b1, b2);
      rotor = rGrp;

      const tGrp = new THREE.Group();
      tGrp.position.set(0.04, 0.14, -0.72);
      const tb1 = new THREE.Mesh(geos.heliTailRotor, mats.rotorMat);
      tGrp.add(tb1);
      tailRotor = tGrp;

      hover.add(fuse, canopy, sensor, wing, podL, podR, tail, fin, skidL, skidR, mast, rGrp, tGrp);
      bodyGroup.scale.setScalar(0.48);
    } else if (u.divisionType === DivisionType.RocketArtillery) {
      // 6x6 MLRS / Katyusha / HIMARS Mobile Rocket Launcher
      const chassis = new THREE.Mesh(geos.ifvHull, eraArmorMat);
      chassis.scale.set(0.92, 0.72, 1.05);
      chassis.position.set(0, 0.17, 0);
      bodyGroup.add(chassis);
      for (const sx of [-0.18, 0.18]) {
        for (const wz of [-0.30, 0.02, 0.30]) {
          const wheel = new THREE.Mesh(geos.ifvWheel, mats.rubber);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(sx, 0.09, wz);
          bodyGroup.add(wheel);
        }
      }
      const cabVisor = new THREE.Mesh(geos.ifvVisor, mats.glass);
      cabVisor.position.set(0, 0.27, 0.35);
      const pod = new THREE.Mesh(
        this.getSharedGeo('mlrsPod', () => new THREE.BoxGeometry(0.28, 0.20, 0.48)),
        mats.hullSlate
      );
      pod.position.set(0, 0.38, -0.10);
      pod.rotation.x = -0.48;
      const warheadTip = new THREE.Mesh(
        this.getSharedGeo('mlrsTips', () => new THREE.BoxGeometry(0.24, 0.14, 0.04)),
        accentMat
      );
      warheadTip.position.set(0, 0.49, 0.10);
      warheadTip.rotation.x = -0.48;
      bodyGroup.add(cabVisor, pod, warheadTip);
      bodyGroup.scale.setScalar(0.51);
    } else if (u.divisionType === DivisionType.Artillery) {
      // Slim 155mm M777-style Field Howitzer
      const axle = new THREE.Mesh(geos.artAxle, mats.darkSteel);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(0, 0.14, 0.08);

      for (const sx of [-0.26, 0.26]) {
        const tire = new THREE.Mesh(geos.artWheel, mats.rubber);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(sx, 0.14, 0.08);
        const hub = new THREE.Mesh(geos.artHub, eraArmorMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(sx, 0.14, 0.08);
        bodyGroup.add(tire, hub);
      }

      for (const [sx, yaw] of [
        [-0.16, -0.34],
        [0.16, 0.34],
      ] as const) {
        const trail = new THREE.Mesh(geos.artTrail, eraArmorMat);
        trail.position.set(sx, 0.05, -0.22);
        trail.rotation.y = yaw;
        bodyGroup.add(trail);
      }

      const shield = new THREE.Mesh(geos.artShield, eraArmorMat);
      shield.position.set(0, 0.24, 0.14);
      shield.rotation.x = -0.18;

      const gunAssembly = new THREE.Group();
      gunAssembly.position.set(0, 0.22, 0.08);
      gunAssembly.rotation.x = -0.44;
      const breech = new THREE.Mesh(geos.artBreech, mats.darkSteel);
      breech.position.set(0, 0, -0.05);
      const barrel = new THREE.Mesh(geos.artBarrel, mats.gunmetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0, 0.40);
      const muzzle = new THREE.Mesh(geos.artMuzzle, mats.darkSteel);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(0, 0, 0.82);
      gunAssembly.add(breech, barrel, muzzle);

      bodyGroup.add(axle, shield, gunAssembly);
      bodyGroup.scale.setScalar(0.49);
    } else if (u.divisionType === DivisionType.Motorized || u.divisionType === DivisionType.Mechanized) {
      const isMech = u.divisionType === DivisionType.Mechanized;
      const hull = new THREE.Mesh(geos.ifvHull, eraArmorMat);
      hull.position.set(0, 0.20, 0);
      bodyGroup.add(hull);

      if (isMech) {
        const leftTrack = new THREE.Mesh(geos.tankTrack, mats.darkSteel);
        leftTrack.scale.set(0.85, 0.85, 0.92);
        leftTrack.position.set(-0.20, 0.09, 0);
        const rightTrack = new THREE.Mesh(geos.tankTrack, mats.darkSteel);
        rightTrack.scale.set(0.85, 0.85, 0.92);
        rightTrack.position.set(0.20, 0.09, 0);
        const atgm = new THREE.Mesh(geos.heliPod, mats.gunmetal);
        atgm.rotation.x = Math.PI / 2;
        atgm.position.set(0.14, 0.39, -0.04);
        bodyGroup.add(leftTrack, rightTrack, atgm);
      } else {
        for (const sx of [-0.19, 0.19]) {
          for (const wz of [-0.34, -0.12, 0.11, 0.33]) {
            const wheel = new THREE.Mesh(geos.ifvWheel, mats.rubber);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(sx, 0.09, wz);
            bodyGroup.add(wheel);
          }
        }
      }

      const visor = new THREE.Mesh(geos.ifvVisor, mats.glass);
      visor.position.set(0, 0.29, 0.35);
      const turret = new THREE.Mesh(geos.ifvTurret, mats.hullSlate);
      turret.position.set(0, 0.37, -0.04);
      const gun = new THREE.Mesh(geos.ifvGun, mats.gunmetal);
      gun.rotation.x = Math.PI / 2;
      gun.position.set(0, 0.38, 0.19);
      const stencilL = new THREE.Mesh(geos.tankStencil, accentMat);
      stencilL.position.set(-0.18, 0.25, -0.12);
      const stencilR = new THREE.Mesh(geos.tankStencil, accentMat);
      stencilR.position.set(0.18, 0.25, -0.12);

      bodyGroup.add(visor, turret, gun, stencilL, stencilR);
      bodyGroup.scale.setScalar(0.50);
    } else {
      const isPara = u.divisionType === DivisionType.Paratroopers;
      const isSpecOps = u.divisionType === DivisionType.SpecialForces;
      const soldierSuitMat = isSpecOps ? mats.hullSlate : eraUniformMat;
      const helmetMat = isPara ? accentMat : isSpecOps ? mats.darkSteel : eraArmorMat;
      const placements: Array<{ x: number; z: number; yaw: number }> = [
        { x: 0.0, z: 0.16, yaw: 0.04 },
        { x: -0.18, z: -0.09, yaw: 0.16 },
        { x: 0.18, z: -0.11, yaw: -0.18 },
      ];
      for (const p of placements) {
        const soldier = new THREE.Group();
        soldier.position.set(p.x, 0, p.z);
        soldier.rotation.y = p.yaw;

        const legL = new THREE.Mesh(geos.leg, soldierSuitMat);
        legL.position.set(-0.045, 0.12, 0);
        const legR = new THREE.Mesh(geos.leg, soldierSuitMat);
        legR.position.set(0.045, 0.12, 0.025);
        const torso = new THREE.Mesh(geos.torso, isSpecOps ? mats.darkSteel : mats.tacticalGear);
        torso.position.set(0, 0.30, 0);
        const pack = new THREE.Mesh(geos.pack, isPara ? mats.oliveFabric : mats.khakiCanvas);
        if (isPara) pack.scale.set(1.25, 1.35, 1.35);
        pack.position.set(0, 0.31, -0.075);
        const head = new THREE.Mesh(geos.head, mats.darkFace);
        head.position.set(0, 0.45, 0);
        const helmet = new THREE.Mesh(geos.helmet, helmetMat);
        helmet.position.set(0, 0.46, 0);
        if (isSpecOps) {
          const nvg = new THREE.Mesh(geos.ifvVisor, mats.glass);
          nvg.scale.set(0.45, 0.7, 0.8);
          nvg.position.set(0, 0.47, 0.065);
          soldier.add(nvg);
        }

        const armR = new THREE.Mesh(geos.arm, soldierSuitMat);
        armR.rotation.x = Math.PI * 0.38;
        armR.position.set(0.09, 0.31, 0.06);

        const rifle = new THREE.Group();
        rifle.position.set(0.045, 0.30, 0.11);
        rifle.rotation.y = -0.26;
        rifle.rotation.x = 0.06;
        const rBody = new THREE.Mesh(geos.rifleBody, mats.darkSteel);
        const rBarrel = new THREE.Mesh(geos.rifleBarrel, mats.gunmetal);
        rBarrel.rotation.x = Math.PI / 2;
        rBarrel.position.set(0, 0.008, 0.22);
        rifle.add(rBody, rBarrel);

        soldier.add(legL, legR, torso, pack, head, helmet, armR, rifle);
        bodyGroup.add(soldier);
      }
      bodyGroup.scale.setScalar(0.48);
    }

    return { group, bodyGroup, divisionType: u.divisionType, isAtSea: false, eraKey: era, selRing, rotor, tailRotor, phaseOffset };
  }

  private createAircraftSortieMesh(airClass: AirUnitClass, ownerCountryId: number): THREE.Group {
    const g = new THREE.Group();
    const accentMat = this.getCountryAccentMat(ownerCountryId);
    const airframeMat = this.getSharedMat(
      'airFuseMat',
      () => new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.6, roughness: 0.3 })
    );
    const darkMat = this.getSharedMat(
      'airWingMat',
      () => new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.5, roughness: 0.38 })
    );

    if (airClass === 'Bomber') {
      const wing = new THREE.Mesh(
        this.getSharedGeo('bomberFlyingWing', () => new THREE.BoxGeometry(1.75, 0.06, 0.55)),
        darkMat
      );
      const fuse = new THREE.Mesh(
        this.getSharedGeo('bomberFuse', () => new THREE.ConeGeometry(0.24, 1.15, 6)),
        airframeMat
      );
      fuse.rotation.x = Math.PI / 2;
      const tail = new THREE.Mesh(
        this.getSharedGeo('bomberTail', () => new THREE.BoxGeometry(0.06, 0.24, 0.24)),
        accentMat
      );
      tail.position.set(0, 0.14, -0.35);
      g.add(wing, fuse, tail);
    } else if (airClass === 'ReconDrone') {
      const fuse = new THREE.Mesh(
        this.getSharedGeo('droneFuse', () => new THREE.CylinderGeometry(0.05, 0.09, 0.9, 8)),
        airframeMat
      );
      fuse.rotation.x = Math.PI / 2;
      const wing = new THREE.Mesh(
        this.getSharedGeo('droneWing', () => new THREE.BoxGeometry(1.65, 0.03, 0.14)),
        airframeMat
      );
      const pod = new THREE.Mesh(
        this.getSharedGeo('droneCam', () => new THREE.SphereGeometry(0.06, 8, 6)),
        accentMat
      );
      pod.position.set(0, -0.08, 0.24);
      g.add(fuse, wing, pod);
    } else if (airClass === 'Fighter') {
      const fuse = new THREE.Mesh(
        this.getSharedGeo('fighterFuse', () => new THREE.ConeGeometry(0.16, 0.98, 6)),
        airframeMat
      );
      fuse.rotation.x = Math.PI / 2;
      const delta = new THREE.Mesh(
        this.getSharedGeo('fighterDelta', () => new THREE.BoxGeometry(0.95, 0.04, 0.42)),
        darkMat
      );
      delta.position.z = -0.10;
      const finL = new THREE.Mesh(
        this.getSharedGeo('fighterFin', () => new THREE.BoxGeometry(0.04, 0.20, 0.20)),
        accentMat
      );
      finL.position.set(-0.14, 0.11, -0.34);
      const finR = finL.clone();
      finR.position.x = 0.14;
      g.add(fuse, delta, finL, finR);
    } else {
      // CAS gunship (A-10 / Su-25 silhouette)
      const fuse = new THREE.Mesh(
        this.getSharedGeo('airFuse', () => new THREE.ConeGeometry(0.20, 0.92, 6)),
        airframeMat
      );
      fuse.rotation.x = Math.PI / 2;
      const wings = new THREE.Mesh(
        this.getSharedGeo('airWing', () => new THREE.BoxGeometry(1.22, 0.06, 0.30)),
        darkMat
      );
      const podL = new THREE.Mesh(
        this.getSharedGeo('casPod', () => new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8)),
        accentMat
      );
      podL.rotation.x = Math.PI / 2;
      podL.position.set(-0.34, -0.05, 0.02);
      const podR = podL.clone();
      podR.position.x = 0.34;
      g.add(fuse, wings, podL, podR);
    }
    return g;
  }

  private createDisasterFxMesh(dis: NaturalDisasterFx): THREE.Group {
    const g = new THREE.Group();
    if (dis.kind === 'Hurricane') {
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(
          this.getSharedGeo(`hurrRing_${i}`, () => new THREE.RingGeometry(0.35 + i * 0.36, 0.52 + i * 0.36, 20, 1, 0, Math.PI * 1.45)),
          new THREE.MeshBasicMaterial({ color: i === 0 ? '#e0f2fe' : '#93c5fd', side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.rotation.z = i * 1.2;
        ring.position.y = (2 - i) * 0.25;
        g.add(ring);
      }
    } else if (dis.kind === 'Volcano') {
      const cone = new THREE.Mesh(
        this.getSharedGeo('volcCone', () => new THREE.ConeGeometry(0.65, 0.75, 10)),
        new THREE.MeshBasicMaterial({ color: '#44403c', transparent: true, opacity: 0.85 })
      );
      cone.position.y = 0.38;
      const lava = new THREE.Mesh(
        this.getSharedGeo('volcLava', () => new THREE.SphereGeometry(0.28, 10, 8)),
        new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.9 })
      );
      lava.position.y = 0.80;
      g.add(cone, lava);
    } else if (dis.kind === 'Tsunami') {
      for (let i = 0; i < 2; i++) {
        const arc = new THREE.Mesh(
          this.getSharedGeo(`tsunamiArc_${i}`, () => new THREE.RingGeometry(0.6 + i * 0.45, 0.88 + i * 0.45, 22)),
          new THREE.MeshBasicMaterial({ color: i === 0 ? '#67e8f9' : '#e0f2fe', side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false })
        );
        arc.rotation.x = -Math.PI / 2;
        g.add(arc);
      }
    } else if (dis.kind === 'SolarFlare') {
      const aurora = new THREE.Mesh(
        this.getSharedGeo('solarAurora', () => new THREE.RingGeometry(0.95, 1.45, 28)),
        new THREE.MeshBasicMaterial({ color: '#a855f7', side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false })
      );
      aurora.rotation.x = -Math.PI / 2;
      g.add(aurora);
    } else {
      // Earthquake
      const ringA = new THREE.Mesh(
        this.getSharedGeo('quakeRingA', () => new THREE.RingGeometry(0.55, 0.80, 18)),
        new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false })
      );
      ringA.rotation.x = -Math.PI / 2;
      const ringB = new THREE.Mesh(
        this.getSharedGeo('quakeRingB', () => new THREE.RingGeometry(1.05, 1.24, 18)),
        new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false })
      );
      ringB.rotation.x = -Math.PI / 2;
      g.add(ringA, ringB);
    }
    return g;
  }

  private getOrRequestCountryFlagImage(c: CountryRecord): HTMLImageElement | null {
    const ideology = this.engine.politics.getState(c.id).rulingIdeology;
    const url =
      getRealFlagUrl(c.name, {
        isRoguePmc: c.isRoguePmc,
        pmcHostCountryId: c.pmcHostCountryId,
      }) ?? getIdeologyFlagUrl(ideology);
    if (!url) return null;
    const cached = this.flagImageCache.get(url);
    if (cached && cached !== 'loading' && cached !== 'error') {
      return cached;
    }
    if (!cached) {
      this.flagImageCache.set(url, 'loading');
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (this.isDisposed) return;
        this.flagImageCache.set(url, img);
        this.staticBaseSignature = '';
        this.lastOverlaySignature = '';
      };
      img.onerror = () => {
        this.flagImageCache.set(url, 'error');
      };
      img.src = url;
    }
    return null;
  }

  private computePrimaryRingPixelBbox(
    polys: number[][][][],
    ow: number,
    oh: number
  ): { x: number; y: number; w: number; h: number } | null {
    let bestArea = -1;
    let bestBox: { x: number; y: number; w: number; h: number } | null = null;
    for (const poly of polys) {
      const outer = poly[0];
      if (!outer || outer.length < 3) continue;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let prevLon = outer[0][0];
      let skipDateline = false;
      for (let i = 0; i < outer.length; i++) {
        const [lon, lat] = outer[i];
        if (i > 0 && Math.abs(lon - prevLon) > 180) {
          skipDateline = true;
          break;
        }
        prevLon = lon;
        const uv = latLonToUV(lat, lon);
        const px = uv.u * ow;
        const py = uv.v * oh;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      if (skipDateline) continue;
      const bw = maxX - minX;
      const bh = maxY - minY;
      const area = bw * bh;
      if (area > bestArea) {
        bestArea = area;
        bestBox = { x: minX, y: minY, w: bw, h: bh };
      }
    }
    return bestBox;
  }

  private renderCurvedCountryLabels(
    sctx: CanvasRenderingContext2D,
    polyMap: Record<string, number[][][][]>,
    ow: number,
    oh: number,
    resScale: number,
    isLeonida: boolean
  ): void {
    const minPxThreshold = isLeonida ? 10 : 32;
    sctx.save();
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';

    for (const c of this.engine.grid.getAllCountries()) {
      if (c.pixelCount < minPxThreshold || c.isCivilWarFaction || c.isOccupationZone || c.isNatoMandate || c.isUnForce) {
        continue;
      }
      const polys = polyMap[String(c.id)];
      if (!polys || polys.length === 0) continue;

      // Pick primary non-dateline polygon by bounding area
      let bestPts: Array<{ x: number; y: number }> | null = null;
      let bestArea = -1;
      let bestMinX = 0;
      let bestMaxX = 0;
      let bestMinY = 0;
      let bestMaxY = 0;

      for (const poly of polys) {
        const outer = poly[0];
        if (!outer || outer.length < 3) continue;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let prevLon = outer[0][0];
        let wraps = false;
        const pts: Array<{ x: number; y: number }> = [];
        for (let i = 0; i < outer.length; i++) {
          const [lon, lat] = outer[i];
          if (i > 0 && Math.abs(lon - prevLon) > 180) {
            wraps = true;
            break;
          }
          prevLon = lon;
          const uv = latLonToUV(lat, lon);
          const x = uv.u * ow;
          const y = uv.v * oh;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          pts.push({ x, y });
        }
        if (wraps) continue;
        const area = (maxX - minX) * (maxY - minY);
        if (area > bestArea) {
          bestArea = area;
          bestPts = pts;
          bestMinX = minX;
          bestMaxX = maxX;
          bestMinY = minY;
          bestMaxY = maxY;
        }
      }

      if (!bestPts || bestMaxX - bestMinX < 18 * resScale || bestMaxY - bestMinY < 10 * resScale) {
        continue;
      }

      // Compute centroid & covariance principal axis
      let cx = 0;
      let cy = 0;
      for (let i = 0; i < bestPts.length; i++) {
        cx += bestPts[i].x;
        cy += bestPts[i].y;
      }
      cx /= bestPts.length;
      cy /= bestPts.length;

      let cxx = 0;
      let cyy = 0;
      let cxy = 0;
      for (let i = 0; i < bestPts.length; i++) {
        const dx = bestPts[i].x - cx;
        const dy = bestPts[i].y - cy;
        cxx += dx * dx;
        cyy += dy * dy;
        cxy += dx * dy;
      }
      let angle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
      while (angle > Math.PI / 2) angle -= Math.PI;
      while (angle <= -Math.PI / 2) angle += Math.PI;
      angle = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, angle));

      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const nx = -uy;
      const ny = ux;

      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      let midVSum = 0;
      let midVCnt = 0;
      for (let i = 0; i < bestPts.length; i++) {
        const dx = bestPts[i].x - cx;
        const dy = bestPts[i].y - cy;
        const pu = dx * ux + dy * uy;
        const pv = dx * nx + dy * ny;
        if (pu < minU) minU = pu;
        if (pu > maxU) maxU = pu;
        if (pv < minV) minV = pv;
        if (pv > maxV) maxV = pv;
        if (Math.abs(pu) < (bestMaxX - bestMinX) * 0.25) {
          midVSum += pv;
          midVCnt++;
        }
      }

      const spanU = maxU - minU;
      const spanV = maxV - minV;
      if (spanU < 16 * resScale) continue;

      const chordHalf = Math.min(spanU * 0.36, Math.max(spanU * 0.32, spanV * 1.3));
      const p0x = cx - ux * chordHalf;
      const p0y = cy - uy * chordHalf;
      const p2x = cx + ux * chordHalf;
      const p2y = cy + uy * chordHalf;

      // Subtle cartographic bow curving toward the country's interior bend
      const midBias = midVCnt > 0 ? midVSum / midVCnt : 0;
      const bow = Math.max(-chordHalf * 0.28, Math.min(chordHalf * 0.28, midBias * 0.55 - chordHalf * 0.1));
      const ctrlX = cx + nx * bow;
      const ctrlY = cy + ny * bow;

      const labelText = c.name.toUpperCase();
      const approxArcLen = chordHalf * 2.05;
      let fontSize = Math.max(8 * resScale, Math.min(34 * resScale, spanV * 0.36, approxArcLen / Math.max(3, labelText.length * 0.72)));
      sctx.font = `700 ${fontSize.toFixed(1)}px Georgia, "Times New Roman", serif`;
      const measuredW = sctx.measureText(labelText).width;
      if (measuredW > approxArcLen * 0.86) {
        fontSize *= (approxArcLen * 0.86) / Math.max(1, measuredW);
      }
      if (fontSize < 6.5 * resScale) continue;

      sctx.font = `700 ${fontSize.toFixed(1)}px Georgia, "Times New Roman", serif`;
      const charWidths: number[] = [];
      let totalAdvance = 0;
      const letterSpacing = fontSize * 0.14;
      for (let ci = 0; ci < labelText.length; ci++) {
        const cw = sctx.measureText(labelText[ci]).width + letterSpacing;
        charWidths.push(cw);
        totalAdvance += cw;
      }

      const startFrac = Math.max(0.06, 0.5 - (totalAdvance / Math.max(1, approxArcLen)) * 0.5);
      let cursorFrac = startFrac;
      sctx.lineWidth = Math.max(1.4, fontSize * 0.16);
      sctx.strokeStyle = 'rgba(6, 10, 18, 0.78)';
      sctx.fillStyle = c.id === this.engine.playerCountryId ? 'rgba(236, 253, 245, 0.94)' : 'rgba(248, 250, 252, 0.88)';

      for (let ci = 0; ci < labelText.length; ci++) {
        const ch = labelText[ci];
        const halfAdv = charWidths[ci] * 0.5 / Math.max(1, approxArcLen);
        const t = Math.max(0.02, Math.min(0.98, cursorFrac + halfAdv));
        cursorFrac += charWidths[ci] / Math.max(1, approxArcLen);

        const omt = 1 - t;
        const bx = omt * omt * p0x + 2 * omt * t * ctrlX + t * t * p2x;
        const by = omt * omt * p0y + 2 * omt * t * ctrlY + t * t * p2y;
        const dxdt = 2 * omt * (ctrlX - p0x) + 2 * t * (p2x - ctrlX);
        const dydt = 2 * omt * (ctrlY - p0y) + 2 * t * (p2y - ctrlY);
        const charAngle = Math.atan2(dydt, dxdt);

        sctx.save();
        sctx.translate(bx, by);
        sctx.rotate(charAngle);
        sctx.strokeText(ch, 0, 0);
        sctx.fillText(ch, 0, 0);
        sctx.restore();
      }
      this.curvedLabelCountryIds.add(c.id);
    }

    sctx.restore();
  }

  private createFleetClassMesh(
    shipClass: ShipClassType,
    ownerCountryId: number,
    fleetId: string
  ): { group: THREE.Group; selRing: THREE.Mesh; flagshipClass: ShipClassType; phaseOffset: number } {
    const assets = this.ensureUnitAssets();
    const { geos, mats } = assets;
    const accentMat = this.getCountryAccentMat(ownerCountryId);
    const group = new THREE.Group();

    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.56, 26),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.015;
    selRing.visible = false;
    group.add(selRing);

    const hullBody = new THREE.Group();
    if (shipClass === 'Carrier') {
      // Supercarrier CVN silhouette: broad flight deck + painted runway + starboard island + parked jets
      const lowerHull = new THREE.Mesh(geos.shipHull, mats.shipHull);
      lowerHull.scale.set(1.35, 0.85, 1.15);
      lowerHull.position.y = 0.09;
      const deckMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72, metalness: 0.2 });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 1.38), deckMat);
      deck.position.set(0, 0.21, 0);
      const runway = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.01, 1.18),
        new THREE.MeshBasicMaterial({ color: '#cbd5e1' })
      );
      runway.position.set(-0.04, 0.236, 0);
      runway.rotation.y = 0.08;
      const island = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.20, 0.24), mats.shipBridge);
      island.position.set(0.17, 0.31, -0.08);
      const radar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.10), accentMat);
      radar.position.set(0.17, 0.44, -0.08);
      const mast = new THREE.Mesh(geos.shipMast, mats.darkSteel);
      mast.position.set(0.17, 0.52, -0.06);
      hullBody.add(lowerHull, deck, runway, island, radar, mast);
      hullBody.scale.setScalar(0.86);
    } else if (shipClass === 'Cruiser') {
      const hull = this.createNavalMesh(ownerCountryId, 0.76);
      const aftTurret = new THREE.Mesh(geos.shipTurret, mats.shipBridge);
      aftTurret.position.set(0, 0.18, -0.34);
      const aftGun = new THREE.Mesh(geos.shipGun, mats.gunmetal);
      aftGun.rotation.x = Math.PI / 2;
      aftGun.position.set(0, 0.19, -0.45);
      hull.add(aftTurret, aftGun);
      hullBody.add(hull);
    } else if (shipClass === 'AttackSub') {
      const subHull = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.072, 0.52, 6, 10),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.62 })
      );
      subHull.rotation.x = Math.PI / 2;
      subHull.position.y = 0.04;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.14), accentMat);
      sail.position.set(0, 0.13, 0.09);
      hullBody.add(subHull, sail);
      hullBody.scale.setScalar(0.88);
    } else if (shipClass === 'Frigate') {
      hullBody.add(this.createNavalMesh(ownerCountryId, 0.58));
    } else {
      // Destroyer
      hullBody.add(this.createNavalMesh(ownerCountryId, 0.68));
    }

    group.add(hullBody);
    const phaseOffset = (fleetId.charCodeAt(fleetId.length - 1) || 0) * 0.6;
    return { group, selRing, flagshipClass: shipClass, phaseOffset };
  }

  private createNavalMesh(ownerCountryId: number, scale = 0.56): THREE.Group {
    const assets = this.ensureUnitAssets();
    const { geos, mats } = assets;
    const accentMat = this.getCountryAccentMat(ownerCountryId);

    const g = new THREE.Group();
    const keel = new THREE.Mesh(geos.shipHull, mats.shipKeel);
    keel.scale.set(0.96, 0.45, 0.96);
    keel.position.y = 0.03;

    const hull = new THREE.Mesh(geos.shipHull, mats.shipHull);
    hull.position.y = 0.11;

    const bridge = new THREE.Mesh(geos.shipBridge, mats.shipBridge);
    bridge.position.set(0, 0.26, -0.08);

    const upper = new THREE.Mesh(geos.shipUpper, accentMat);
    upper.position.set(0, 0.38, -0.05);

    const windows = new THREE.Mesh(geos.shipWindows, mats.glass);
    windows.position.set(0, 0.31, 0.06);

    const funnel = new THREE.Mesh(geos.shipFunnel, mats.darkSteel);
    funnel.position.set(0, 0.37, -0.24);

    const mast = new THREE.Mesh(geos.shipMast, mats.darkSteel);
    mast.position.set(0, 0.52, -0.04);

    const turret = new THREE.Mesh(geos.shipTurret, mats.shipBridge);
    turret.position.set(0, 0.21, 0.32);
    const gun = new THREE.Mesh(geos.shipGun, mats.gunmetal);
    gun.rotation.x = Math.PI / 2;
    gun.position.set(0, 0.22, 0.44);

    g.add(keel, hull, bridge, upper, windows, funnel, mast, turret, gun);
    g.scale.setScalar(scale);
    return g;
  }

  private createBuildingMesh(
    kind: BuildKind,
    ownerCountryId: number
  ): { group: THREE.Group; radar?: THREE.Object3D; ring?: THREE.Mesh; rtsDetail?: THREE.Group } {
    const g = new THREE.Group();
    const concrete = this.getSharedMat('bldConcrete', () => new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72 }));
    const darkAsphalt = this.getSharedMat('bldAsphalt', () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 }));
    const steelMat = this.getSharedMat('bldSteel', () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.68 }));
    const whitePaint = this.getSharedMat('bldWhitePaint', () => new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.5 }));
    const teamMat = this.getCountryAccentMat(ownerCountryId);
    this.sharedRes.add(teamMat);

    if (kind === BuildKind.Silo) {
      const berm = new THREE.Mesh(this.getSharedGeo('siloBerm', () => new THREE.CylinderGeometry(0.46, 0.58, 0.07, 16)), concrete);
      berm.position.y = 0.035;
      const collar = new THREE.Mesh(this.getSharedGeo('siloCollar', () => new THREE.CylinderGeometry(0.28, 0.31, 0.09, 14)), steelMat);
      collar.position.y = 0.09;
      const shaft = new THREE.Mesh(
        this.getSharedGeo('siloShaft', () => new THREE.CylinderGeometry(0.21, 0.21, 0.095, 14)),
        this.getSharedMat('siloShaftMat', () => new THREE.MeshStandardMaterial({ color: '#090d14', roughness: 0.9 }))
      );
      shaft.position.y = 0.095;
      const blastDoor = new THREE.Mesh(this.getSharedGeo('siloDoor', () => new THREE.BoxGeometry(0.32, 0.04, 0.24)), steelMat);
      blastDoor.position.set(-0.22, 0.11, 0);
      const hazardRim = new THREE.Mesh(
        this.getSharedGeo('siloHazard', () => new THREE.RingGeometry(0.30, 0.34, 18)),
        this.getSharedMat('siloHazardMat', () => new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide }))
      );
      hazardRim.rotation.x = -Math.PI / 2;
      hazardRim.position.y = 0.10;
      const mast = new THREE.Mesh(this.getSharedGeo('siloMast', () => new THREE.CylinderGeometry(0.015, 0.022, 0.28, 6)), steelMat);
      mast.position.set(0.32, 0.16, -0.18);

      // RTS close-up nuclear launch complex detail
      const rtsDetail = new THREE.Group();
      rtsDetail.visible = false;
      const apron = new THREE.Mesh(this.getSharedGeo('siloRtsApron', () => new THREE.BoxGeometry(1.45, 0.025, 1.28)), concrete);
      apron.position.y = 0.012;
      const warhead = new THREE.Mesh(
        this.getSharedGeo('siloIcbmTip', () => new THREE.ConeGeometry(0.075, 0.22, 10)),
        this.getSharedMat('siloIcbmMat', () => new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.45, roughness: 0.35 }))
      );
      warhead.position.set(0, 0.16, 0);
      const bunker = new THREE.Mesh(this.getSharedGeo('siloCmdBunker', () => new THREE.BoxGeometry(0.34, 0.12, 0.26)), concrete);
      bunker.position.set(0.45, 0.06, 0.28);
      const coolingVent = new THREE.Mesh(this.getSharedGeo('siloVent', () => new THREE.CylinderGeometry(0.08, 0.10, 0.16, 10)), steelMat);
      coolingVent.position.set(-0.46, 0.08, -0.28);
      const beaconMat = this.getSharedMat(
        'siloBeaconMat',
        () => new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.15, roughness: 0.2 })
      );
      const beaconGeo = this.getSharedGeo('siloBeaconGeo', () => new THREE.SphereGeometry(0.032, 8, 6));
      for (const [bx, bz] of [
        [-0.62, -0.52],
        [0.62, -0.52],
        [-0.62, 0.52],
        [0.62, 0.52],
      ]) {
        const post = new THREE.Mesh(this.getSharedGeo('siloPostGeo', () => new THREE.CylinderGeometry(0.012, 0.014, 0.12, 6)), steelMat);
        post.position.set(bx, 0.06, bz);
        const lamp = new THREE.Mesh(beaconGeo, beaconMat);
        lamp.position.set(bx, 0.13, bz);
        rtsDetail.add(post, lamp);
      }
      rtsDetail.add(apron, warhead, bunker, coolingVent);

      g.add(berm, collar, shaft, blastDoor, hazardRim, mast, rtsDetail);
      return { group: g, rtsDetail };
    }
    if (kind === BuildKind.Spaceport) {
      const pad = new THREE.Mesh(this.getSharedGeo('spPad', () => new THREE.BoxGeometry(0.82, 0.08, 0.68)), concrete);
      pad.position.y = 0.04;
      const gantry = new THREE.Mesh(
        this.getSharedGeo('spGantry', () => new THREE.BoxGeometry(0.14, 0.64, 0.14)),
        this.getSharedMat('spGantryMat', () => new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55, metalness: 0.3 }))
      );
      gantry.position.set(-0.18, 0.36, 0);
      const booster = new THREE.Mesh(
        this.getSharedGeo('spBooster', () => new THREE.CylinderGeometry(0.06, 0.075, 0.52, 10)),
        this.getSharedMat('spBoosterMat', () => new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35, metalness: 0.25 }))
      );
      booster.position.set(0.04, 0.34, 0);
      const fairing = new THREE.Mesh(this.getSharedGeo('spFairing', () => new THREE.ConeGeometry(0.06, 0.14, 10)), teamMat);
      fairing.position.set(0.04, 0.67, 0);

      const rtsDetail = new THREE.Group();
      rtsDetail.visible = false;
      const blastTrench = new THREE.Mesh(this.getSharedGeo('spTrench', () => new THREE.BoxGeometry(1.32, 0.02, 1.08)), darkAsphalt);
      blastTrench.position.y = 0.01;
      const loxTank = new THREE.Mesh(this.getSharedGeo('spLox', () => new THREE.SphereGeometry(0.11, 10, 8)), whitePaint);
      loxTank.position.set(0.48, 0.11, -0.30);
      const vab = new THREE.Mesh(this.getSharedGeo('spVab', () => new THREE.BoxGeometry(0.28, 0.24, 0.32)), concrete);
      vab.position.set(-0.50, 0.12, 0.30);
      rtsDetail.add(blastTrench, loxTank, vab);

      g.add(pad, gantry, booster, fairing, rtsDetail);
      return { group: g, rtsDetail };
    }
    if (kind === BuildKind.Railway) {
      const depot = new THREE.Mesh(this.getSharedGeo('railDepot', () => new THREE.BoxGeometry(0.42, 0.14, 0.24)), concrete);
      depot.position.y = 0.07;
      const roof = new THREE.Mesh(this.getSharedGeo('railRoof', () => new THREE.BoxGeometry(0.46, 0.04, 0.28)), teamMat);
      roof.position.y = 0.16;
      g.add(depot, roof);
      return { group: g };
    }
    if (kind === BuildKind.Airbase) {
      const strip = new THREE.Mesh(this.getSharedGeo('airStrip', () => new THREE.BoxGeometry(1.1, 0.08, 0.42)), darkAsphalt);
      strip.position.y = 0.04;
      const hangar = new THREE.Mesh(this.getSharedGeo('airHangar', () => new THREE.BoxGeometry(0.45, 0.28, 0.34)), teamMat);
      hangar.position.set(-0.22, 0.22, 0.25);
      const dish = new THREE.Mesh(
        this.getSharedGeo('airDish', () => new THREE.BoxGeometry(0.28, 0.14, 0.08)),
        this.getSharedMat('airDishMat', () => new THREE.MeshStandardMaterial({ color: '#38bdf8' }))
      );
      dish.position.set(0.32, 0.35, -0.2);

      // RTS close-up Airport / Airbase detail: markings, ATC tower, fuel tanks, parked jets & runway beacons
      const rtsDetail = new THREE.Group();
      rtsDetail.visible = false;
      const tarmac = new THREE.Mesh(this.getSharedGeo('airApron', () => new THREE.BoxGeometry(1.85, 0.025, 1.12)), concrete);
      tarmac.position.y = 0.012;
      const mainRunway = new THREE.Mesh(this.getSharedGeo('airMainRw', () => new THREE.BoxGeometry(1.76, 0.032, 0.34)), darkAsphalt);
      mainRunway.position.set(0, 0.022, -0.18);
      rtsDetail.add(tarmac, mainRunway);

      const stripeGeo = this.getSharedGeo('airRwStripe', () => new THREE.BoxGeometry(0.14, 0.012, 0.035));
      for (const sx of [-0.66, -0.36, -0.06, 0.24, 0.54]) {
        const dash = new THREE.Mesh(stripeGeo, whitePaint);
        dash.position.set(sx, 0.042, -0.18);
        rtsDetail.add(dash);
      }

      // Air Traffic Control Tower
      const towerStem = new THREE.Mesh(this.getSharedGeo('atcStem', () => new THREE.CylinderGeometry(0.055, 0.08, 0.42, 8)), concrete);
      towerStem.position.set(0.56, 0.21, 0.22);
      const atcCabMat = this.getSharedMat(
        'atcGlassMat',
        () => new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#0891b2', emissiveIntensity: 0.9, roughness: 0.2 })
      );
      const towerCab = new THREE.Mesh(this.getSharedGeo('atcCab', () => new THREE.CylinderGeometry(0.11, 0.075, 0.11, 8)), atcCabMat);
      towerCab.position.set(0.56, 0.45, 0.22);
      const hangar2 = new THREE.Mesh(this.getSharedGeo('airHangar2', () => new THREE.BoxGeometry(0.38, 0.22, 0.28)), steelMat);
      hangar2.position.set(-0.62, 0.12, 0.26);
      const fuelTank = new THREE.Mesh(this.getSharedGeo('airFuelTank', () => new THREE.CylinderGeometry(0.075, 0.075, 0.18, 10)), whitePaint);
      fuelTank.rotation.z = Math.PI / 2;
      fuelTank.position.set(0.24, 0.09, 0.38);
      rtsDetail.add(towerStem, towerCab, hangar2, fuelTank);

      // Parked fighter jets on tarmac apron
      const jetFuseGeo = this.getSharedGeo('parkedJetFuse', () => new THREE.ConeGeometry(0.045, 0.26, 6));
      const jetWingGeo = this.getSharedGeo('parkedJetWing', () => new THREE.BoxGeometry(0.24, 0.015, 0.09));
      for (const jx of [0.06, 0.32]) {
        const jet = new THREE.Group();
        jet.position.set(jx, 0.055, 0.22);
        jet.rotation.y = 0.25;
        const jf = new THREE.Mesh(jetFuseGeo, whitePaint);
        jf.rotation.x = Math.PI / 2;
        const jw = new THREE.Mesh(jetWingGeo, steelMat);
        jw.position.z = -0.02;
        jet.add(jf, jw);
        rtsDetail.add(jet);
      }

      // Runway night edge beacons
      const rwLightMat = this.getSharedMat(
        'runwayLightMat',
        () => new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 1.0, roughness: 0.2 })
      );
      const rwLightGeo = this.getSharedGeo('rwLightGeo', () => new THREE.SphereGeometry(0.022, 6, 5));
      for (const lx of [-0.74, -0.24, 0.26, 0.74]) {
        for (const lz of [-0.36, 0.0]) {
          const bulb = new THREE.Mesh(rwLightGeo, rwLightMat);
          bulb.position.set(lx, 0.048, lz);
          rtsDetail.add(bulb);
        }
      }

      g.add(strip, hangar, dish, rtsDetail);
      return { group: g, radar: dish, rtsDetail };
    }
    if (kind === BuildKind.ADF) {
      const base = new THREE.Mesh(this.getSharedGeo('adfBase', () => new THREE.CylinderGeometry(0.38, 0.46, 0.24, 8)), concrete);
      base.position.y = 0.12;
      const dish = new THREE.Mesh(
        this.getSharedGeo('adfDish', () => new THREE.ConeGeometry(0.26, 0.34, 8)),
        this.getSharedMat('adfDishMat', () => new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#0891b2' }))
      );
      dish.position.y = 0.42;
      const ring = new THREE.Mesh(
        this.getSharedGeo('adfRing', () => new THREE.RingGeometry(10.8, 11.1, 48)),
        this.getSharedMat(
          'adfRingMat',
          () => new THREE.MeshBasicMaterial({ color: '#22d3ee', side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
        )
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      ring.visible = false;
      g.add(base, dish, ring);
      return { group: g, radar: dish, ring };
    }
    if (kind === BuildKind.Bank) {
      const plinth = new THREE.Mesh(this.getSharedGeo('bankPlinth', () => new THREE.BoxGeometry(0.76, 0.12, 0.62)), concrete);
      plinth.position.y = 0.06;
      const hall = new THREE.Mesh(
        this.getSharedGeo('bankHall', () => new THREE.BoxGeometry(0.62, 0.32, 0.48)),
        this.getSharedMat('bankHallMat', () => new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.45, roughness: 0.35 }))
      );
      hall.position.y = 0.28;
      g.add(plinth, hall);
      return { group: g };
    }
    if (kind === BuildKind.CivFactory) {
      const hall = new THREE.Mesh(this.getSharedGeo('civHall', () => new THREE.BoxGeometry(0.74, 0.28, 0.52)), concrete);
      hall.position.y = 0.14;
      const roof = new THREE.Mesh(
        this.getSharedGeo('civRoof', () => new THREE.BoxGeometry(0.76, 0.06, 0.54)),
        this.getSharedMat('civRoofMat', () => new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 }))
      );
      roof.position.y = 0.30;
      const stack = new THREE.Mesh(this.getSharedGeo('civStack', () => new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8)), concrete);
      stack.position.set(0.24, 0.35, -0.14);
      g.add(hall, roof, stack);
      return { group: g };
    }
    if (kind === BuildKind.MilFactory) {
      const bay = new THREE.Mesh(
        this.getSharedGeo('milBay', () => new THREE.BoxGeometry(0.78, 0.26, 0.56)),
        this.getSharedMat('milBayMat', () => new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 }))
      );
      bay.position.y = 0.13;
      const roof = new THREE.Mesh(
        this.getSharedGeo('milRoof', () => new THREE.BoxGeometry(0.68, 0.10, 0.42)),
        this.getSharedMat('milRoofMat', () => new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.45 }))
      );
      roof.position.y = 0.30;
      g.add(bay, roof);
      return { group: g };
    }
    if (kind === BuildKind.Dockyard) {
      const pier = new THREE.Mesh(this.getSharedGeo('dockPier', () => new THREE.BoxGeometry(0.86, 0.12, 0.34)), concrete);
      pier.position.y = 0.06;
      const crane = new THREE.Mesh(
        this.getSharedGeo('dockCrane', () => new THREE.BoxGeometry(0.14, 0.46, 0.14)),
        this.getSharedMat('dockCraneMat', () => new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4 }))
      );
      crane.position.set(-0.22, 0.28, 0);
      g.add(pier, crane);
      return { group: g };
    }
    if (kind === BuildKind.SyntheticRefinery) {
      const pad = new THREE.Mesh(this.getSharedGeo('synPad', () => new THREE.BoxGeometry(0.72, 0.10, 0.56)), concrete);
      pad.position.y = 0.05;
      const tankGeo = this.getSharedGeo('synTank', () => new THREE.CylinderGeometry(0.16, 0.16, 0.32, 12));
      const tankMat = this.getSharedMat('synTankMat', () => new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.4 }));
      const tankA = new THREE.Mesh(tankGeo, tankMat);
      tankA.position.set(-0.18, 0.22, 0);
      const tankB = new THREE.Mesh(tankGeo, tankMat);
      tankB.position.set(0.18, 0.22, 0);
      g.add(pad, tankA, tankB);
      return { group: g };
    }
    if (kind === BuildKind.Infrastructure) {
      const rail = new THREE.Mesh(this.getSharedGeo('infRail', () => new THREE.BoxGeometry(0.92, 0.08, 0.28)), concrete);
      rail.position.y = 0.04;
      const depot = new THREE.Mesh(this.getSharedGeo('infDepot', () => new THREE.BoxGeometry(0.32, 0.20, 0.34)), teamMat);
      depot.position.set(0, 0.16, 0);
      g.add(rail, depot);
      return { group: g };
    }
    if (kind === BuildKind.Bunker) {
      const fort = new THREE.Mesh(
        this.getSharedGeo('bunkFort', () => new THREE.CylinderGeometry(0.38, 0.52, 0.24, 6)),
        this.getSharedMat('bunkFortMat', () => new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 }))
      );
      fort.position.y = 0.12;
      const slit = new THREE.Mesh(
        this.getSharedGeo('bunkSlit', () => new THREE.BoxGeometry(0.42, 0.06, 0.42)),
        this.getSharedMat('bunkSlitMat', () => new THREE.MeshStandardMaterial({ color: '#0f172a' }))
      );
      slit.position.y = 0.22;
      g.add(fort, slit);
      return { group: g };
    }
    if (kind === BuildKind.Turret) {
      const plinth = new THREE.Mesh(
        this.getSharedGeo('turretPlinth', () => new THREE.CylinderGeometry(0.36, 0.46, 0.14, 8)),
        concrete
      );
      plinth.position.y = 0.07;
      const turretHead = new THREE.Group();
      turretHead.position.y = 0.18;
      const housing = new THREE.Mesh(
        this.getSharedGeo('turretHouse', () => new THREE.BoxGeometry(0.28, 0.14, 0.34)),
        steelMat
      );
      const barrelGeo = this.getSharedGeo('turretBarrel', () => new THREE.CylinderGeometry(0.025, 0.032, 0.42, 8));
      const barrelMat = this.getSharedMat(
        'turretBarrelMat',
        () => new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.78 })
      );
      const barrelL = new THREE.Mesh(barrelGeo, barrelMat);
      barrelL.rotation.x = Math.PI / 2;
      barrelL.position.set(-0.07, 0.02, 0.28);
      const barrelR = new THREE.Mesh(barrelGeo, barrelMat);
      barrelR.rotation.x = Math.PI / 2;
      barrelR.position.set(0.07, 0.02, 0.28);
      const optics = new THREE.Mesh(
        this.getSharedGeo('turretOptics', () => new THREE.BoxGeometry(0.12, 0.06, 0.08)),
        this.getSharedMat('turretOpticMat', () => new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.7 }))
      );
      optics.position.set(0, 0.09, 0.06);
      turretHead.add(housing, barrelL, barrelR, optics);
      g.add(plinth, turretHead);
      return { group: g, radar: turretHead };
    }
    if (kind === BuildKind.Radar) {
      const base = new THREE.Mesh(
        this.getSharedGeo('radBase', () => new THREE.BoxGeometry(0.46, 0.10, 0.46)),
        concrete
      );
      base.position.y = 0.05;
      const tower = new THREE.Mesh(
        this.getSharedGeo('radTower', () => new THREE.CylinderGeometry(0.07, 0.16, 0.44, 6)),
        steelMat
      );
      tower.position.y = 0.32;
      const dishRotor = new THREE.Group();
      dishRotor.position.y = 0.56;
      const dish = new THREE.Mesh(
        this.getSharedGeo('radDish', () => new THREE.BoxGeometry(0.38, 0.18, 0.06)),
        this.getSharedMat(
          'radDishMat',
          () => new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.45, metalness: 0.55, roughness: 0.3 })
        )
      );
      const beacon = new THREE.Mesh(
        this.getSharedGeo('radBeacon', () => new THREE.SphereGeometry(0.045, 8, 6)),
        this.getSharedMat('radBeaconMat', () => new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 0.9 }))
      );
      beacon.position.y = 0.12;
      dishRotor.add(dish, beacon);
      const ring = new THREE.Mesh(
        this.getSharedGeo('radarRing16', () => new THREE.RingGeometry(15.75, 16.05, 56)),
        this.getSharedMat(
          'radarRingMat',
          () => new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide, transparent: true, opacity: 0.35 })
        )
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      ring.visible = false;
      g.add(base, tower, dishRotor, ring);
      return { group: g, radar: dishRotor, ring };
    }
    const labPlinth = new THREE.Mesh(this.getSharedGeo('labPlinth', () => new THREE.BoxGeometry(0.68, 0.08, 0.58)), concrete);
    labPlinth.position.y = 0.04;
    const dome = new THREE.Mesh(
      this.getSharedGeo('labDome', () => new THREE.SphereGeometry(0.28, 12, 10)),
      this.getSharedMat('labDomeMat', () => new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25, metalness: 0.15 }))
    );
    dome.position.set(-0.08, 0.22, 0);
    const techBand = new THREE.Mesh(
      this.getSharedGeo('labBand', () => new THREE.CylinderGeometry(0.30, 0.30, 0.05, 14)),
      this.getSharedMat('labBandMat', () => new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#0891b2', emissiveIntensity: 0.55 }))
    );
    techBand.position.set(-0.08, 0.14, 0);
    const spire = new THREE.Mesh(this.getSharedGeo('labSpire', () => new THREE.CylinderGeometry(0.03, 0.05, 0.44, 8)), teamMat);
    spire.position.set(0.24, 0.30, 0);
    const labDish = new THREE.Mesh(
      this.getSharedGeo('labDish', () => new THREE.ConeGeometry(0.14, 0.14, 10)),
      this.getSharedMat('labDishMat', () => new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.4 }))
    );
    labDish.position.set(0.24, 0.52, 0);
    labDish.rotation.x = 0.45;
    g.add(labPlinth, dome, techBand, spire, labDish);
    return { group: g, radar: labDish };
  }

  private createCityMesh(
    isCapital: boolean,
    popM: number,
    ownerId: number
  ): { group: THREE.Group; rtsDetail: THREE.Group } {
    const g = new THREE.Group();
    const concrete = this.getSharedMat(
      'cityConcrete',
      () => new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.62, metalness: 0.18 })
    );
    const asphaltMat = this.getSharedMat(
      'cityAsphalt',
      () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85, metalness: 0.05 })
    );
    const glassMat = this.getSharedMat(
      'cityGlass',
      () =>
        new THREE.MeshStandardMaterial({
          color: '#93c5fd',
          roughness: 0.25,
          metalness: 0.55,
          emissive: '#1e3a8a',
          emissiveIntensity: 0.25,
        })
    );
    const villageWallMat = this.getSharedMat(
      'villageWallMat',
      () => new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.78 })
    );
    const villageRoofMat = this.getSharedMat(
      'villageRoofMat',
      () => new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.72 })
    );
    const cottageGlowMat = this.getSharedMat(
      'cottageGlowMat',
      () =>
        new THREE.MeshStandardMaterial({
          color: '#fde68a',
          emissive: '#f59e0b',
          emissiveIntensity: 0.4,
          roughness: 0.35,
        })
    );
    const plazaGeo = this.getSharedGeo('cityPlaza', () => new THREE.CylinderGeometry(0.28, 0.32, 0.04, 8));
    const unitBoxGeo = this.getSharedGeo('cityBox', () => new THREE.BoxGeometry(1, 1, 1));
    const cottageRoofGeo = this.getSharedGeo('villageRoofCone', () => new THREE.ConeGeometry(0.082, 0.065, 4));

    const lowDetailBudget = this.budgets.vramTier === 'minimal' || this.budgets.rtsModelLod === 'ultra_low';
    const s = isCapital ? 1.15 : Math.min(1.1, 0.75 + popM * 0.025);
    const plaza = new THREE.Mesh(plazaGeo, concrete);
    plaza.scale.set(s, 1, s);
    plaza.position.y = 0.02;
    g.add(plaza);

    const blocks = lowDetailBudget
      ? [
          { x: 0, z: 0, w: 0.14, h: isCapital ? 0.34 : 0.24, mat: glassMat },
          { x: 0.11, z: -0.06, w: 0.10, h: 0.18, mat: concrete },
        ]
      : [
          { x: 0, z: 0, w: 0.12, h: isCapital ? 0.34 : 0.24, mat: glassMat },
          { x: -0.13, z: 0.08, w: 0.09, h: 0.16, mat: concrete },
          { x: 0.12, z: -0.07, w: 0.10, h: 0.19, mat: glassMat },
          { x: 0.09, z: 0.11, w: 0.08, h: 0.12, mat: concrete },
        ];
    for (const b of blocks) {
      const m = new THREE.Mesh(unitBoxGeo, b.mat);
      m.scale.set(b.w * s, b.h * s, b.w * s);
      m.position.set(b.x * s, 0.04 + (b.h * s) / 2, b.z * s);
      g.add(m);
    }

    // RTS Close-up Metropolitan Streets + Surrounding Village Cottages (omitted on minimal/ultra-low budgets)
    const rtsDetail = new THREE.Group();
    rtsDetail.visible = false;
    if (!lowDetailBudget) {
      const roadX = new THREE.Mesh(this.getSharedGeo('cityRoadX', () => new THREE.BoxGeometry(1.18, 0.015, 0.07)), asphaltMat);
      roadX.position.y = 0.01;
      const roadZ = new THREE.Mesh(this.getSharedGeo('cityRoadZ', () => new THREE.BoxGeometry(0.07, 0.015, 1.18)), asphaltMat);
      roadZ.position.y = 0.01;
      rtsDetail.add(roadX, roadZ);

      const outerTowers = [
        { x: -0.22, z: -0.18, w: 0.09, h: 0.18 },
        { x: 0.23, z: 0.18, w: 0.085, h: 0.20 },
        { x: -0.21, z: 0.22, w: 0.075, h: 0.13 },
      ];
      for (const ot of outerTowers) {
        const tm = new THREE.Mesh(unitBoxGeo, glassMat);
        tm.scale.set(ot.w * s, ot.h * s, ot.w * s);
        tm.position.set(ot.x * s, 0.02 + (ot.h * s) / 2, ot.z * s);
        rtsDetail.add(tm);
      }

      // Satellite village ring of pitched-roof cottages around the urban core
      const villageOffsets: Array<[number, number, number]> = [
        [-0.44, -0.32, 0.3],
        [-0.50, 0.14, 1.1],
        [-0.36, 0.44, 0.7],
        [0.44, -0.34, -0.4],
        [0.48, 0.10, 0.8],
        [0.34, 0.45, -1.2],
        [0.08, -0.48, 0.15],
        [-0.12, 0.48, -0.6],
      ];
      for (const [vx, vz, yaw] of villageOffsets) {
        const house = new THREE.Group();
        house.position.set(vx * s, 0.01, vz * s);
        house.rotation.y = yaw;
        const body = new THREE.Mesh(unitBoxGeo, villageWallMat);
        body.scale.set(0.095, 0.065, 0.085);
        body.position.y = 0.032;
        const roof = new THREE.Mesh(cottageRoofGeo, villageRoofMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 0.092;
        const win = new THREE.Mesh(unitBoxGeo, cottageGlowMat);
        win.scale.set(0.055, 0.026, 0.092);
        win.position.y = 0.035;
        house.add(body, roof, win);
        rtsDetail.add(house);
      }
      g.add(rtsDetail);
    }

    if (isCapital) {
      const crownGeo = this.getSharedGeo('cityCrown', () => new THREE.OctahedronGeometry(0.085, 0));
      const crownMat = this.getSharedMat(`cityCrown:${ownerId}`, () => {
        const rec = this.engine.grid.getCountry(ownerId);
        const capCol = rec
          ? new THREE.Color(rec.colorRgb[0] / 255, rec.colorRgb[1] / 255, rec.colorRgb[2] / 255)
          : new THREE.Color('#fbbf24');
        return new THREE.MeshStandardMaterial({
          color: '#fbbf24',
          emissive: capCol,
          emissiveIntensity: 0.45,
          metalness: 0.55,
          roughness: 0.25,
        });
      });
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.y = 0.46 * s;
      g.add(crown);
    }
    return { group: g, rtsDetail };
  }

  private createTrainMesh(era: TrainEra = 'modern'): THREE.Group {
    const g = new THREE.Group();
    if (era === 'steam') {
      const iron = this.getSharedMat('trainSteamIron', () => new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.52, metalness: 0.72 }));
      const brass = this.getSharedMat('trainSteamBrass', () => new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.32, metalness: 0.85 }));
      const coal = this.getSharedMat('trainSteamCoal', () => new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.9, metalness: 0.1 }));

      const boiler = new THREE.Mesh(this.getSharedGeo('stBoiler', () => new THREE.CylinderGeometry(0.036, 0.036, 0.14, 10)), iron);
      boiler.rotation.x = Math.PI / 2;
      boiler.position.set(0, 0.044, 0.04);

      const stack = new THREE.Mesh(this.getSharedGeo('stStack', () => new THREE.CylinderGeometry(0.015, 0.02, 0.055, 8)), brass);
      stack.position.set(0, 0.082, 0.085);

      const cab = new THREE.Mesh(this.getSharedGeo('stCab', () => new THREE.BoxGeometry(0.082, 0.082, 0.065)), iron);
      cab.position.set(0, 0.05, -0.055);

      const tender = new THREE.Mesh(this.getSharedGeo('stTender', () => new THREE.BoxGeometry(0.074, 0.058, 0.10)), coal);
      tender.position.set(0, 0.038, -0.155);

      g.add(boiler, stack, cab, tender);
      return g;
    }

    if (era === 'diesel') {
      const hull = this.getSharedMat('trainDieselHull', () => new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.58 }));
      const stripe = this.getSharedMat('trainDieselStripe', () => new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.38, metalness: 0.25 }));
      const box = this.getSharedMat('trainDieselBox', () => new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65, metalness: 0.3 }));

      const loco = new THREE.Mesh(this.getSharedGeo('dsLoco', () => new THREE.BoxGeometry(0.084, 0.072, 0.17)), hull);
      loco.position.set(0, 0.042, 0.05);

      const band = new THREE.Mesh(this.getSharedGeo('dsBand', () => new THREE.BoxGeometry(0.088, 0.022, 0.165)), stripe);
      band.position.set(0, 0.046, 0.05);

      const exhaust = new THREE.Mesh(this.getSharedGeo('dsExhaust', () => new THREE.BoxGeometry(0.032, 0.026, 0.04)), hull);
      exhaust.position.set(0, 0.086, 0.02);

      const freight = new THREE.Mesh(this.getSharedGeo('dsFreight', () => new THREE.BoxGeometry(0.076, 0.062, 0.13)), box);
      freight.position.set(0, 0.036, -0.13);

      g.add(loco, band, exhaust, freight);
      return g;
    }

    if (era === 'combine_maglev') {
      const armor = this.getSharedMat('trainCombineArmor', () => new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.28, metalness: 0.85 }));
      const energy = this.getSharedMat(
        'trainCombineEnergy',
        () => new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#06b6d4', emissiveIntensity: 0.95, roughness: 0.2 })
      );

      const spine = new THREE.Mesh(this.getSharedGeo('cbSpine', () => new THREE.BoxGeometry(0.095, 0.075, 0.24)), armor);
      spine.position.set(0, 0.055, 0);

      const prow = new THREE.Mesh(this.getSharedGeo('cbProw', () => new THREE.ConeGeometry(0.052, 0.09, 6)), armor);
      prow.rotation.x = Math.PI / 2;
      prow.position.set(0, 0.055, 0.15);

      const core = new THREE.Mesh(this.getSharedGeo('cbCore', () => new THREE.BoxGeometry(0.102, 0.022, 0.21)), energy);
      core.position.set(0, 0.058, 0);

      const fin = new THREE.Mesh(this.getSharedGeo('cbFin', () => new THREE.BoxGeometry(0.135, 0.014, 0.12)), armor);
      fin.position.set(0, 0.032, -0.02);

      g.add(spine, prow, core, fin);
      return g;
    }

    // Modern high-speed / electric locomotive
    const body = this.getSharedMat('trainModBody', () => new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.26, metalness: 0.42 }));
    const accent = this.getSharedMat('trainModAccent', () => new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0369a1', emissiveIntensity: 0.3, roughness: 0.3 }));
    const roof = this.getSharedMat('trainModRoof', () => new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.68 }));

    const hull = new THREE.Mesh(this.getSharedGeo('mdHull', () => new THREE.BoxGeometry(0.078, 0.062, 0.19)), body);
    hull.position.set(0, 0.038, 0);

    const nose = new THREE.Mesh(this.getSharedGeo('mdNose', () => new THREE.ConeGeometry(0.042, 0.08, 8)), body);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.034, 0.13);

    const visor = new THREE.Mesh(this.getSharedGeo('mdVisor', () => new THREE.BoxGeometry(0.082, 0.018, 0.19)), accent);
    visor.position.set(0, 0.044, 0);

    const panto = new THREE.Mesh(this.getSharedGeo('mdPanto', () => new THREE.BoxGeometry(0.044, 0.016, 0.038)), roof);
    panto.position.set(0, 0.076, -0.04);

    g.add(hull, nose, visor, panto);
    return g;
  }

  private createSubmarineMesh(ownerCountryId: number): { group: THREE.Group; selRing: THREE.Mesh } {
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.45, metalness: 0.58 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.55, metalness: 0.4 });
    const accent = this.getCountryAccentMat(ownerCountryId);

    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.62, 6, 12), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.position.y = 0.05;

    const missileDeck = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.30), deckMat);
    missileDeck.position.set(0, 0.11, -0.05);

    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.15), accent);
    sail.position.set(0, 0.16, 0.12);

    const planes = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.015, 0.05), hullMat);
    planes.position.set(0, 0.17, 0.14);

    const wakeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.48, 24),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    wakeRing.rotation.x = -Math.PI / 2;
    wakeRing.position.y = 0.01;

    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.50, 0.58, 28),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.015;
    selRing.visible = false;

    g.add(hull, missileDeck, sail, planes, wakeRing, selRing);
    return { group: g, selRing };
  }

  private createBomberMesh(ownerCountryId: number): THREE.Group {
    const g = new THREE.Group();
    const stealthMat = new THREE.MeshStandardMaterial({ color: '#1f242c', roughness: 0.42, metalness: 0.52 });
    const accent = this.getCountryAccentMat(ownerCountryId);

    const fuse = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.65, 6), stealthMat);
    fuse.rotation.x = Math.PI / 2;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.22), stealthMat);
    wing.position.z = -0.05;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.16), accent);
    fin.position.set(0, 0.08, -0.26);
    g.add(fuse, wing, fin);
    return g;
  }

  private createRocketMesh(): THREE.Group {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.10, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.25 })
    );
    core.position.y = 0.42;
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35 })
    );
    nose.position.y = 0.96;
    const plume = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.42, 8),
      new THREE.MeshBasicMaterial({ color: '#fb923c' })
    );
    plume.rotation.x = Math.PI;
    plume.position.y = -0.20;
    g.add(core, nose, plume);
    return g;
  }

  private createSatelliteMesh(isStation: boolean): THREE.Group {
    const g = new THREE.Group();
    const s = isStation ? 1.55 : 1.0;
    const bus = new THREE.Mesh(
      new THREE.BoxGeometry(0.16 * s, 0.14 * s, 0.22 * s),
      new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.72, roughness: 0.25 })
    );
    const solar = new THREE.Mesh(
      new THREE.BoxGeometry(0.75 * s, 0.02, 0.16 * s),
      new THREE.MeshStandardMaterial({ color: '#0284c7', metalness: 0.55, roughness: 0.2, emissive: '#0369a1', emissiveIntensity: 0.35 })
    );
    g.add(bus, solar);
    return g;
  }

  private syncDomOverlaysEveryFrame(): void {
    const root = this.domOverlayRoot;
    if (!root || this.viewportW <= 1 || this.viewportH <= 1) return;
    const children = root.children;
    for (let i = 0; i < children.length; i++) {
      const el = children[i] as HTMLElement;
      const oid = el.dataset.oid;
      if (!oid) continue;
      const anchor = this.overlayAnchors.get(oid);
      let vis = 'hidden';
      let tx = '';
      if (anchor) {
        const wx = anchor.troopRef ? anchor.troopRef.position.x : anchor.worldX;
        const wz = anchor.troopRef ? anchor.troopRef.position.z : anchor.worldZ;
        this.worldToScene(wx, anchor.worldY, wz, this.scratchGlobePos);
        if (this.isScenePointFrontFacing(this.scratchGlobePos)) {
          this.scratchProjVec.copy(this.scratchGlobePos).project(this.camera);
          if (this.scratchProjVec.z >= -1 && this.scratchProjVec.z <= 1) {
            const sx = (this.scratchProjVec.x + 1) * 0.5 * this.viewportW;
            const sy = (1 - this.scratchProjVec.y) * 0.5 * this.viewportH + anchor.offsetY;
            vis = 'visible';
            tx = anchor.isCenter
              ? `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`
              : `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, 0)`;
          }
        }
      }
      const cached = this.domOverlayStyleCache.get(oid);
      if (!cached || cached.vis !== vis) {
        el.style.visibility = vis;
      }
      if (vis === 'visible' && (!cached || cached.tx !== tx)) {
        el.style.transform = tx;
      }
      if (!cached) {
        this.domOverlayStyleCache.set(oid, { vis, tx });
      } else {
        cached.vis = vis;
        if (tx) cached.tx = tx;
      }
    }
  }

  private projectWorldOverlayPoint(
    wx: number,
    wy: number,
    wz: number
  ): { sx: number; sy: number } | null {
    this.worldToScene(wx, wy, wz, this.scratchGlobePos);
    if (!this.isScenePointFrontFacing(this.scratchGlobePos)) return null;
    this.scratchProjVec.copy(this.scratchGlobePos).project(this.camera);
    if (this.scratchProjVec.z < -1 || this.scratchProjVec.z > 1) return null;
    return {
      sx: (this.scratchProjVec.x + 1) * 0.5 * this.viewportW,
      sy: (1 - this.scratchProjVec.y) * 0.5 * this.viewportH,
    };
  }

  private emitScreenOverlays(nowMs: number): void {
    if (!this.onOverlayUpdate) return;
    const zoomShifted =
      Math.abs(this.camHeight - this.lastOverlayEmitHeight) > Math.max(0.7, this.camHeight * 0.055);
    const panShifted =
      Math.hypot(this.camTarget.x - this.lastOverlayEmitTargetX, this.camTarget.z - this.lastOverlayEmitTargetZ) >
      Math.max(1.2, this.camHeight * 0.22);
    if (!zoomShifted && !panShifted && nowMs - this.lastOverlayEmitMs < this.perf.overlayThrottleMs) return;
    this.lastOverlayEmitMs = nowMs;
    this.lastOverlayEmitHeight = this.camHeight;
    this.lastOverlayEmitTargetX = this.camTarget.x;
    this.lastOverlayEmitTargetZ = this.camTarget.z;

    const w = this.viewportW;
    const h = this.viewportH;
    const battles: ProjectedBattleBubble[] = [];
    const seenPairs = this.combatSeenPairs;
    seenPairs.clear();
    this.overlayAnchors.clear();

    for (let i = 0; i < this.engine.troops.length; i++) {
      const u = this.engine.troops[i];
      if (u.state !== TroopState.Combat || !u.currentEnemyTargetId) continue;
      if (!u.revealedToPlayer && !this.isTitleMode) continue;
      const pairKey = u.id < u.currentEnemyTargetId ? `${u.id}:${u.currentEnemyTargetId}` : `${u.currentEnemyTargetId}:${u.id}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const pt = this.projectWorldOverlayPoint(u.position.x, 1.0, u.position.z);
      if (pt) {
        battles.push({
          id: pairKey,
          x: pt.sx,
          y: pt.sy,
          worldX: u.position.x,
          worldY: 1.0,
          worldZ: u.position.z,
          score: u.battleAdvantage,
        });
        this.overlayAnchors.set(`b:${pairKey}`, {
          worldX: u.position.x,
          worldY: 1.0,
          worldZ: u.position.z,
          offsetY: 0,
          isCenter: true,
        });
      }
    }

    // Country labels: show major countries, active war/selected countries, and NATO/UN zones
    // When curved map labels are rendered onto the map texture, omit duplicate flat DOM labels for those countries
    const labels: ProjectedCountryLabel[] = [];
    const minPixelsForZoom = this.camHeight > 68 ? 480 : this.camHeight > 40 ? 150 : 28;
    const curvedActive =
      this.perf.showCurvedLabels !== false &&
      Boolean(this.engine.grid.countryPolygons) &&
      !this.engine.grid.blankWorld;
    const countries = this.engine.grid.getAllCountries();
    for (let i = 0; i < countries.length; i++) {
      const c = countries[i];
      if (c.pixelCount <= 0) continue;
      if (curvedActive && this.curvedLabelCountryIds.has(c.id)) continue;
      const isPlayer = c.id === this.engine.playerCountryId;
      const isSelected = c.id === this.engine.selectedCountryId;
      const isAtWar = this.engine.isHostileTo(this.engine.playerCountryId, c.id);
      const isSpecialMandate = Boolean(
        (c.isOccupationZone || c.isNatoMandate || c.isUnForce) && c.pixelCount >= 18 && this.camHeight <= 84
      );
      if (!isPlayer && !isSelected && !isAtWar && !isSpecialMandate && c.pixelCount < minPixelsForZoom) continue;

      const pt = this.projectWorldOverlayPoint(c.capitalWorld.x, 0.3, c.capitalWorld.z);
      if (!pt) continue;
      if (pt.sx < 20 || pt.sx > w - 20 || pt.sy < 40 || pt.sy > h - 30) continue;
      labels.push({
        id: c.id,
        name: c.name,
        x: pt.sx,
        y: pt.sy,
        worldX: c.capitalWorld.x,
        worldY: 0.3,
        worldZ: c.capitalWorld.z,
        isPlayer,
        isSelected,
        isAtWar,
      });
      this.overlayAnchors.set(`l:${c.id}`, {
        worldX: c.capitalWorld.x,
        worldY: 0.3,
        worldZ: c.capitalWorld.z,
        offsetY: 0,
        isCenter: true,
      });
    }

    // HOI4 On-Map Division Counters (smart proximity clustering per country)
    const counters: Array<ProjectedDivisionCounter & { _leadUnit?: TroopUnitState }> = [];
    if (!this.isTitleMode && this.engine.hasPickedCountry) {
      const mergeRadiusSq = (this.camHeight > 60 ? 40 : this.camHeight > 36 ? 30 : 20) ** 2;
      const playerId = this.engine.playerCountryId;

      for (let i = 0; i < this.engine.troops.length; i++) {
        const u = this.engine.troops[i];
        if (!u.revealedToPlayer) continue;
        const pt = this.projectWorldOverlayPoint(u.position.x, 0.04, u.position.z);
        if (!pt) continue;
        const { sx, sy } = pt;
        if (sx < -30 || sx > w + 30 || sy < -30 || sy > h + 30) continue;

        const healthPct = Math.max(0, Math.min(100, (u.health / Math.max(1, u.maxHealth)) * 100));
        const orgPct = Math.max(0, Math.min(100, (u.organization / 75) * 100));

        let merged = false;
        for (let j = 0; j < counters.length; j++) {
          const c = counters[j];
          if (c.ownerCountryId !== u.ownerCountryId) continue;
          const dx = c.x - sx;
          const dy = c.y - sy;
          if (dx * dx + dy * dy <= mergeRadiusSq) {
            const n = c.count + 1;
            c.x = (c.x * c.count + sx) / n;
            c.y = (c.y * c.count + sy) / n;
            c.worldX = (c.worldX * c.count + u.position.x) / n;
            c.worldZ = (c.worldZ * c.count + u.position.z) / n;
            c.healthPct = (c.healthPct * c.count + healthPct) / n;
            c.orgPct = (c.orgPct * c.count + orgPct) / n;
            c.count = n;
            c.troopIds.push(u.id);
            if (!c.isPlayer && !c.isAlly && u.detailedIntelToPlayer === false) c.isIntelUnknown = true;
            if (u.isSelected) c.isSelected = true;
            if (u.state === TroopState.Combat) c.isCombat = true;
            if (u.isAutoInvading) c.isAutoInvading = true;
            if (u.isGuardingBorder) c.isGarrison = true;
            if (u.divisionType === DivisionType.Tank) c.divisionType = DivisionType.Tank;
            merged = true;
            break;
          }
        }
        if (merged) continue;

        const owner = this.engine.grid.getCountry(u.ownerCountryId);
        const isPlayer = u.ownerCountryId === playerId;
        const isEnemy = !isPlayer && this.engine.isHostileTo(playerId, u.ownerCountryId);
        const isAlly = !isPlayer && !isEnemy && this.engine.alliances.areAllied(playerId, u.ownerCountryId);

        counters.push({
          id: u.id,
          troopIds: [u.id],
          ownerCountryId: u.ownerCountryId,
          countryName: owner?.name ?? 'Unknown',
          colorRgb: owner?.colorRgb ?? [148, 163, 184],
          divisionType: u.divisionType,
          isAtSea: u.isAtSea,
          x: sx,
          y: sy,
          worldX: u.position.x,
          worldY: 0.04,
          worldZ: u.position.z,
          count: 1,
          isIntelUnknown: !isPlayer && !isAlly && u.detailedIntelToPlayer === false,
          healthPct,
          orgPct,
          isSelected: u.isSelected,
          isPlayer,
          isEnemy,
          isAlly,
          isCombat: u.state === TroopState.Combat,
          isAutoInvading: u.isAutoInvading,
          isGarrison: u.isGuardingBorder,
          _leadUnit: u,
        });
      }

      for (let i = 0; i < counters.length; i++) {
        const c = counters[i];
        this.overlayAnchors.set(`c:${c.id}`, {
          worldX: c.worldX,
          worldY: c.worldY,
          worldZ: c.worldZ,
          offsetY: 8,
          isCenter: false,
          troopRef: c.count === 1 ? c._leadUnit : undefined,
        });
      }
    }

    // World Cities & National Capitals
    const cities: ProjectedCityLabel[] = [];
    if (!this.isTitleMode && this.engine.hasPickedCountry && this.camHeight <= 86) {
      for (let i = 0; i < this.engine.cities.length; i++) {
        const ct = this.engine.cities[i];
        const isOwned = ct.countryId === this.engine.playerCountryId;
        const showMajor = this.camHeight <= (isOwned ? 68 : 44);
        if (!ct.isCapital && !showMajor) continue;
        if (
          ct.isCapital &&
          this.camHeight > 60 &&
          !isOwned &&
          ct.countryId !== this.engine.selectedCountryId &&
          ct.victoryPoints < 12
        ) {
          continue;
        }
        const pt = this.projectWorldOverlayPoint(ct.position.x, 0.05, ct.position.z);
        if (!pt) continue;
        if (pt.sx < 24 || pt.sx > w - 24 || pt.sy < 52 || pt.sy > h - 36) continue;
        cities.push({
          id: ct.id,
          name: ct.name,
          countryId: ct.countryId,
          isCapital: ct.isCapital,
          isPort: ct.isPort,
          isPlayer: ct.countryId === this.engine.playerCountryId,
          x: pt.sx,
          y: pt.sy,
          worldX: ct.position.x,
          worldY: 0.05,
          worldZ: ct.position.z,
        });
        this.overlayAnchors.set(`ct:${ct.id}`, {
          worldX: ct.position.x,
          worldY: 0.05,
          worldZ: ct.position.z,
          offsetY: -6,
          isCenter: true,
        });
        if (cities.length >= 44) break;
      }
    }

    // Strategic Facilities On-Map Icon Markers (anchored flush to ground footprint so zero diagonal drift occurs while zooming)
    const facilities: ProjectedFacilityMarker[] = [];
    if (!this.isTitleMode && this.engine.hasPickedCountry && this.camHeight <= 118) {
      const fPlayerId = this.engine.playerCountryId;
      for (let i = 0; i < this.engine.buildings.length; i++) {
        const b = this.engine.buildings[i];
        if (
          b.kind !== BuildKind.ResearchLab &&
          b.kind !== BuildKind.ResearchFacility &&
          b.kind !== BuildKind.Spaceport &&
          b.kind !== BuildKind.Airbase &&
          b.kind !== BuildKind.Silo &&
          b.kind !== BuildKind.Dockyard
        ) {
          continue;
        }
        const isPlayer = b.ownerCountryId === fPlayerId;
        if (
          !isPlayer &&
          this.camHeight > 84 &&
          b.kind !== BuildKind.Silo &&
          b.kind !== BuildKind.Spaceport
        ) {
          continue;
        }
        const isAllied = isPlayer || this.engine.alliances.areAllied(fPlayerId, b.ownerCountryId);
        const visible =
          isAllied ||
          !this.engine.fogOfWarEnabled ||
          this.engine.intel.isCountryRevealedTo(fPlayerId, b.ownerCountryId) ||
          this.engine.isWorldPointScoutedByPlayer(b.position);
        if (!visible) continue;

        let markerPos = b.position;
        let markerY = 0.08;
        let offsetY = -4;
        if (b.kind === BuildKind.Dockyard) {
          let cachedWater = this.dockyardWaterPosCache.get(b.id);
          if (!cachedWater) {
            cachedWater = this.engine.grid.findNearestCoastalWaterWorld(b.position);
            this.dockyardWaterPosCache.set(b.id, cachedWater);
          }
          markerPos = cachedWater;
          markerY = 0.06;
          offsetY = 0;
        }

        const pt = this.projectWorldOverlayPoint(markerPos.x, markerY, markerPos.z);
        if (!pt) continue;
        if (pt.sx < 14 || pt.sx > w - 14 || pt.sy < 44 || pt.sy > h - 20) continue;
        facilities.push({
          id: b.id,
          kind: b.kind,
          ownerCountryId: b.ownerCountryId,
          isPlayer,
          offsetY,
          x: pt.sx,
          y: pt.sy,
          worldX: markerPos.x,
          worldY: markerY,
          worldZ: markerPos.z,
        });
        this.overlayAnchors.set(`f:${b.id}`, {
          worldX: markerPos.x,
          worldY: markerY,
          worldZ: markerPos.z,
          offsetY,
          isCenter: true,
        });
        if (facilities.length >= 96) break;
      }
    }

    // Covert Command Raid Icons over active war enemies & inspected rival HQs
    const raids: ProjectedRaidMarker[] = [];
    if (!this.isTitleMode && this.engine.hasPickedCountry && this.camHeight <= 76) {
      const rPlayerId = this.engine.playerCountryId;
      const seenRaidIds = new Set<number>();
      for (let i = 0; i < countries.length && raids.length < 24; i++) {
        const c = countries[i];
        if (c.id === rPlayerId || c.pixelCount <= 0) continue;
        const isAtWar = this.engine.isHostileTo(rPlayerId, c.id);
        const isSelected = c.id === this.engine.selectedCountryId;
        const isNearInspect = this.camHeight <= 44 && c.pixelCount >= 120;
        if (!isAtWar && !isSelected && !isNearInspect) continue;
        if (seenRaidIds.has(c.id)) continue;
        seenRaidIds.add(c.id);

        const pt = this.projectWorldOverlayPoint(c.capitalWorld.x, 0.3, c.capitalWorld.z);
        if (!pt) continue;
        if (pt.sx < 22 || pt.sx > w - 22 || pt.sy < 50 || pt.sy > h - 36) continue;
        const cooldownDays = Math.ceil(this.engine.intel.getCooldown(rPlayerId, c.id, IntelOpType.RaidMilitaryHQ));
        raids.push({
          countryId: c.id,
          countryName: c.name,
          isAtWar,
          isSelected,
          cooldownDays,
          x: pt.sx,
          y: pt.sy,
          worldX: c.capitalWorld.x,
          worldY: 0.3,
          worldZ: c.capitalWorld.z,
        });
        this.overlayAnchors.set(`r:${c.id}`, {
          worldX: c.capitalWorld.x,
          worldY: 0.3,
          worldZ: c.capitalWorld.z,
          offsetY: 18,
          isCenter: true,
        });
      }
    }

    // Active Naval Fleets On-Map Badges
    const fleets: ProjectedFleetMarker[] = [];
    if (!this.isTitleMode && this.engine.hasPickedCountry) {
      const nPlayerId = this.engine.playerCountryId;
      for (let i = 0; i < this.engine.fleets.length; i++) {
        const f = this.engine.fleets[i];
        if (!this.fleetMeshes.has(f.id)) continue;
        const pt = this.projectWorldOverlayPoint(f.position.x, 0.16, f.position.z);
        if (!pt) continue;
        if (pt.sx < 18 || pt.sx > w - 18 || pt.sy < 48 || pt.sy > h - 24) continue;
        const owner = this.engine.grid.getCountry(f.ownerCountryId);
        fleets.push({
          id: f.id,
          name: f.name,
          ownerCountryId: f.ownerCountryId,
          countryName: owner?.name ?? 'Fleet',
          colorRgb: owner?.colorRgb ?? [148, 163, 184],
          flagshipClass: f.flagshipClass,
          ships: f.ships,
          mission: f.mission,
          status: f.status,
          hpPct: Math.max(5, Math.min(100, Math.round((f.hp / Math.max(1, f.maxHp)) * 100))),
          isPlayer: f.ownerCountryId === nPlayerId,
          isEnemy: f.ownerCountryId !== nPlayerId && this.engine.isHostileTo(nPlayerId, f.ownerCountryId),
          isSelected: this.engine.selectedFleetId === f.id,
          x: pt.sx,
          y: pt.sy,
          worldX: f.position.x,
          worldY: 0.16,
          worldZ: f.position.z,
        });
        this.overlayAnchors.set(`n:${f.id}`, {
          worldX: f.position.x,
          worldY: 0.16,
          worldZ: f.position.z,
          offsetY: 11,
          isCenter: false,
        });
      }
    }

    // Structural diff signature so panning/zooming only updates DOM transforms (60fps) without hammering React
    let sig = `s:${this.selectionBox ? 1 : 0}|`;
    for (let i = 0; i < battles.length; i++) sig += `b${battles[i].id}:${battles[i].score},`;
    sig += '|';
    for (let i = 0; i < labels.length; i++) {
      const l = labels[i];
      sig += `l${l.id}:${l.isPlayer ? 1 : 0}${l.isSelected ? 1 : 0}${l.isAtWar ? 1 : 0},`;
    }
    sig += '|';
    for (let i = 0; i < cities.length; i++) sig += `t${cities[i].id}:${cities[i].isPlayer ? 1 : 0},`;
    sig += '|';
    for (let i = 0; i < facilities.length; i++) sig += `f${facilities[i].id},`;
    sig += '|';
    for (let i = 0; i < raids.length; i++) {
      const r = raids[i];
      sig += `r${r.countryId}:${r.cooldownDays}:${r.isAtWar ? 1 : 0}${r.isSelected ? 1 : 0},`;
    }
    sig += '|';
    for (let i = 0; i < fleets.length; i++) {
      const f = fleets[i];
      sig += `n${f.id}:${f.ships}:${f.hpPct}:${f.isSelected ? 1 : 0},`;
    }
    sig += '|';
    for (let i = 0; i < counters.length; i++) {
      const c = counters[i];
      sig += `c${c.id}:${c.count}:${c.isIntelUnknown ? 1 : 0}:${Math.round(c.healthPct / 10)}:${Math.round(c.orgPct / 10)}:${c.isSelected ? 1 : 0}${c.isCombat ? 1 : 0},`;
    }

    if (this.selectionBox !== null || sig !== this.lastProjectedReactSig) {
      this.lastProjectedReactSig = sig;
      this.domOverlayStyleCache.clear();
      this.onOverlayUpdate({
        battles,
        labels,
        cities,
        facilities,
        raids,
        fleets,
        counters,
        selectionBox: this.selectionBox,
      });
    }
  }
}
