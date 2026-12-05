import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import type { PerformanceSettings } from '../sim/types';
import {
  OPTIMIZATION_PRESETS,
  ResolvedRenderBudgets,
  resolveRenderBudgets,
} from '../perf/hardwareProfile';
import { tacticalAudio } from './audio';
import { buildMarineThirdPersonRig, disposeMarineRig, MarineRig, resolveShipDeckBounds } from './marineModel';
import { createUnitVisual, disposeUnitVisualCaches, UnitVisualRig } from './models';
import {
  BattlefieldEnvironmentHandle,
  BRIDGE_ZS,
  buildBattlefieldEnvironment,
  buildWarshipGroup,
  getTerrainAt,
  groundHeightAt,
  hasLineOfSight,
  isInRiverWater,
  isInSeaWater,
  isOnBridge,
  MAP_HALF_H,
  MAP_HALF_W,
  resolveBuildingCollision,
  riverCenterX,
  TacticalEnvironmentProfile,
} from './terrain';
import {
  ActiveCursorMode,
  CohesionState,
  Faction,
  FastLabelPosition,
  GamePhase,
  HudSnapshot,
  LinkedNavyUnit,
  MinimapBlip,
  OrderType,
  RtsTouchMode,
  SectorState,
  StrategicBattleContext,
  TacticalBattleOutcome,
  TerrainSurface,
  UnitHudSummary,
  UnitSpec,
  WeaponSpec,
  WorldLabel,
} from './types';
import { resolveSingleTouchTapAction } from './rtsTouchUtils';
import { getDeckForFaction, getUnitSpec } from './unitsCatalog';

const GRID_COLS = 42;
const GRID_ROWS = 28;

interface SimUnit {
  uid: string;
  spec: UnitSpec;
  faction: Faction;
  x: number;
  y: number;
  z: number;
  hullYaw: number;
  turretYaw: number;
  hp: number;
  morale: number;
  ammo: number;
  order: OrderType;
  targetX: number;
  targetZ: number;
  targetUnitId: string | null;
  holdFire: boolean;
  primaryCooldown: number;
  secondaryCooldown: number;
  smokeCooldown: number;
  recoil: number;
  revealedTimer: number;
  spottedByPlayer: boolean;
  spottedByAi: boolean;
  supplyCut: boolean;
  kills: number;
  cover: TerrainSurface;
  salvoRemaining: number;
  salvoTimer: number;
  salvoTargetX: number;
  salvoTargetZ: number;
  visual: UnitVisualRig;
  gsTroopId?: string;
  isNeutralForeign?: boolean;
  countryId?: number;
  countryName?: string;
  countryShortCode?: string;
  colorRgb?: [number, number, number];
  gsDivisionLabel?: string;
}

interface SimShip {
  uid: string;
  data: LinkedNavyUnit;
  faction: Faction;
  side: 'PLAYER' | 'ENEMY' | 'NEUTRAL';
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  speed: number;
  range: number;
  targetX: number;
  targetZ: number;
  hasMoveOrder: boolean;
  primaryCooldown: number;
  secondaryCooldown: number;
  inCombatTimer: number;
  revealedTimer: number;
  phase: number;
  deckHalfW: number;
  deckHalfLen: number;
  deckY: number;
  group: THREE.Group;
  proxyMesh: THREE.Mesh;
  selectionRing: THREE.Mesh;
}

interface Projectile {
  index: number;
  active: boolean;
  shooterId: string | null;
  faction: Faction;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  sx: number;
  sy: number;
  sz: number;
  targetX: number;
  targetZ: number;
  targetUnitId: string | null;
  targetShipId?: string | null;
  weapon: WeaponSpec;
  isGuided: boolean;
  isIndirect: boolean;
  life: number;
  maxLife: number;
  colorHex: number;
}

interface Particle {
  index: number;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  colorHex: number;
}

interface SmokeCloud {
  x: number;
  z: number;
  radius: number;
  life: number;
  group: THREE.Group;
}

const INITIAL_SECTORS: Omit<SectorState, 'contesting'>[] = [
  {
    id: 'AIRBASE',
    name: 'Airbase',
    subtitle: 'Fliegerhorst Neustadt',
    kind: 'AIRPORT',
    x: -315,
    z: -280,
    radius: 75,
    owner: 'NATO',
    captureProgress: 100,
    incomeRate: 1.35,
    vpValue: 1.3,
  },
  {
    id: 'KALTENBACH',
    name: 'Kaltenbach',
    subtitle: 'West Village',
    kind: 'VILLAGE',
    x: -436,
    z: 220,
    radius: 56,
    owner: 'NATO',
    captureProgress: 100,
    incomeRate: 1.0,
    vpValue: 1.0,
  },
  {
    id: 'NEUSTADT',
    name: 'Neustadt',
    subtitle: 'City Center',
    kind: 'CITY',
    x: -65,
    z: 0,
    radius: 76,
    owner: 'NEUTRAL',
    captureProgress: 0,
    incomeRate: 1.5,
    vpValue: 1.5,
  },
  {
    id: 'BRIDGE',
    name: 'Autobahn Bridge',
    subtitle: 'Central River Crossing',
    kind: 'BRIDGE',
    x: 105,
    z: 0,
    radius: 46,
    owner: 'NEUTRAL',
    captureProgress: 0,
    incomeRate: 1.15,
    vpValue: 1.15,
  },
  {
    id: 'DEPOT',
    name: 'Rail Yard',
    subtitle: 'North Logistics Hub',
    kind: 'DEPOT',
    x: 310,
    z: -270,
    radius: 62,
    owner: 'NEUTRAL',
    captureProgress: 0,
    incomeRate: 1.25,
    vpValue: 1.2,
  },
  {
    id: 'BERGDORF',
    name: 'Bergdorf',
    subtitle: 'Southeast Hamlet',
    kind: 'VILLAGE',
    x: 405,
    z: 250,
    radius: 56,
    owner: 'NEUTRAL',
    captureProgress: 0,
    incomeRate: 1.05,
    vpValue: 1.05,
  },
  {
    id: 'EICHENFELD',
    name: 'Eichenfeld',
    subtitle: 'Northeast Ridge',
    kind: 'VILLAGE',
    x: 432,
    z: -200,
    radius: 56,
    owner: 'PACT',
    captureProgress: -100,
    incomeRate: 1.0,
    vpValue: 1.0,
  },
];

const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3Up = new THREE.Vector3(0, 1, 0);
const _instMat4 = new THREE.Matrix4();
const _instQuat = new THREE.Quaternion();
const _instPos = new THREE.Vector3();
const _instScale = new THREE.Vector3();
const _instColor = new THREE.Color();
const _mouseNdc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function getCohesion(morale: number): CohesionState {
  if (morale >= 65) return 'STEADY';
  if (morale >= 35) return 'SHAKEN';
  if (morale >= 15) return 'PINNED';
  return 'ROUTED';
}

export class WarnoEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private fxaaPass: ShaderPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private isSoftwareGl: boolean;
  private maxTextureSize = 4096;
  private perfSettings: PerformanceSettings;
  private budgets: ResolvedRenderBudgets;
  private envProfile?: TacticalEnvironmentProfile;
  private envTex: THREE.Texture | null = null;
  private envGroup: THREE.Group;
  private envHandle: BattlefieldEnvironmentHandle;
  private sunDirVec = new THREE.Vector3(-420, 260, 240);
  private sunPhase = 0.36;
  private dayNightEnabled = true;
  private animTime = 0;

  private frameId = 0;
  private lastPerfTime = performance.now();
  private lastFrameRenderTime = 0;
  private hudEmitAccum = 0;
  private territorySyncAccum = 0;
  private fogSyncAccum = 0;
  private spottingAccum = 0;
  private destroyed = false;

  // Game State
  private phase: GamePhase = 'TITLE';
  private paused = false;
  private speed: 1 | 2 = 1;
  private playerFaction: Faction = 'NATO';
  private natoScore = 0;
  private pactScore = 0;
  private readonly targetScore = 1500;
  private matchTime = 0;

  private playerCp = 650;
  private aiCp = 650;
  private playerIncomePerMin = 280;
  private aiThinkTimer = 2.0;
  private battleAlert: string | null = null;
  private battleAlertTimer = 0;

  private stats = {
    unitsDeployed: 0,
    enemyDestroyed: 0,
    unitsLost: 0,
  };

  // Grand-Strategy Continuous Territory Grid & RTS Fog of War Grid
  private territoryFloat = new Float32Array(GRID_COLS * GRID_ROWS); // -100..+100
  private territoryGrid = new Int8Array(GRID_COLS * GRID_ROWS); // -1, 0, +1
  private fogFloat = new Float32Array(GRID_COLS * GRID_ROWS).fill(1); // 0 = fog, 1 = scouted
  private fogUint = new Uint8Array(GRID_COLS * GRID_ROWS).fill(1);
  private fogCoveragePct = 0;
  private natoSuppliedCells = new Uint8Array(GRID_COLS * GRID_ROWS);
  private pactSuppliedCells = new Uint8Array(GRID_COLS * GRID_ROWS);
  private natoLandPct = 30;
  private pactLandPct = 30;
  private territoryTex: THREE.DataTexture;
  private territoryTexData = new Uint8Array(GRID_COLS * GRID_ROWS * 4);
  private territoryMesh: THREE.Mesh;
  private territoryMat!: THREE.ShaderMaterial;
  private fogTex: THREE.DataTexture;
  private fogTexData = new Uint8Array(GRID_COLS * GRID_ROWS * 4);
  private fogMesh: THREE.Mesh;
  private fogMat!: THREE.ShaderMaterial;
  private natoTintRgb: [number, number, number] = [56, 189, 248];
  private pactTintRgb: [number, number, number] = [239, 68, 68];

  private unitAvailability: Record<string, number> = {};
  private units: SimUnit[] = [];
  private unitById = new Map<string, SimUnit>();
  private unitUidCounter = 1;
  private selectedUnitIds = new Set<string>();
  private ships: SimShip[] = [];
  private shipById = new Map<string, SimShip>();
  private selectedShipId: string | null = null;
  private tps: {
    active: boolean;
    mode: 'VEHICLE' | 'HELICOPTER' | 'INFANTRY' | 'MARINE_DECK' | 'WARSHIP_HELM';
    entityId: string;
    entityType: 'UNIT' | 'SHIP';
    aimYaw: number;
    aimPitch: number;
    camDist: number;
    heliAlt: number;
    marineLocalX: number;
    marineLocalZ: number;
    marineLocalY: number;
    marineVelY: number;
    marineYaw: number;
    marineWalkPhase: number;
    marineAmmo: number;
    marineCooldown: number;
    marineRig: MarineRig | null;
    speedKph: number;
    touchMoveX: number;
    touchMoveZ: number;
    touchTurnX: number;
    touchAscend: number;
    touchFiring: boolean;
  } | null = null;
  private readonly spatialCellSize = 55;
  private readonly spatialCols = Math.ceil((MAP_HALF_W * 2) / 55) + 2;
  private readonly spatialRows = Math.ceil((MAP_HALF_H * 2) / 55) + 2;
  private unitSpatialGrid: SimUnit[][] = [];
  private sectors: SectorState[] = [];
  private sectorMeshes: {
    ring: THREE.Mesh;
    fill: THREE.Mesh;
    ringMat: THREE.MeshBasicMaterial;
    fillMat: THREE.MeshBasicMaterial;
  }[] = [];

  private projectileInstMesh!: THREE.InstancedMesh;
  private particleInstMesh!: THREE.InstancedMesh;
  private smokeGeo = new THREE.DodecahedronGeometry(4.2, 0);
  private smokeMat = new THREE.MeshLambertMaterial({
    color: 0xd6dbe0,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private smokeClouds: SmokeCloud[] = [];

  private orderLinesMesh: THREE.LineSegments;
  private orderLinesGeo: THREE.BufferGeometry;
  private deployMarker: THREE.Mesh;
  private losRingMesh: THREE.Mesh;
  private supplyRingsGroup: THREE.Group;

  // Camera state
  private camTarget = new THREE.Vector3(-65, 0, 0);
  private camYaw = 0;
  private camDistance = 175;
  private camPitch = 0.82;
  private titleOrbitAngle = 0.35;
  private diveTargetDistance: number | null = null;

  // Input state
  private keysHeld = new Set<string>();
  private activeDeploySpecId: string | null = null;
  private cursorMode: ActiveCursorMode = 'DEFAULT';
  private losPreviewActive = false;

  private isDraggingBox = false;
  private boxStart = { x: 0, y: 0 };
  private isPanningDrag = false;
  private lastPointer = { x: 0, y: 0 };
  private hoverWorldPos = new THREE.Vector3();

  private raycaster = new THREE.Raycaster();
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onSelectionBox: (rect: { x: number; y: number; w: number; h: number } | null) => void;
  private onSyncWorldLabels?: (items: FastLabelPosition[]) => void;
  private onRequestExitToStrategic?: (outcome: TacticalBattleOutcome) => void;
  private onOpenOwnedCity?: (cityId: string) => void;
  private strategicCtx: StrategicBattleContext | null = null;
  private exitRequested = false;
  private isZoomingOut = false;
  private zoomOutProgress = 0;
  private pinchPrevDist: number | null = null;
  private touchPanLast: { x: number; y: number } | null = null;
  private touchMode: RtsTouchMode = 'select';
  private activeTouchStart: { x: number; y: number; moved: boolean; boxDragging: boolean } | null = null;
  private touchPinchCancelled = false;
  private fastLabelScratch: FastLabelPosition[] = [];

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onSelectionBox: (rect: { x: number; y: number; w: number; h: number } | null) => void,
    onSyncWorldLabels?: (items: FastLabelPosition[]) => void,
    onRequestExitToStrategic?: (outcome: TacticalBattleOutcome) => void,
    initialPerfSettings?: PerformanceSettings,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onSelectionBox = onSelectionBox;
    this.onSyncWorldLabels = onSyncWorldLabels;
    this.onRequestExitToStrategic = onRequestExitToStrategic;

    const totalSpatialCells = this.spatialCols * this.spatialRows;
    this.unitSpatialGrid = Array.from({ length: totalSpatialCells }, () => []);

    const glProbe = (() => {
      try {
        const canvas = document.createElement('canvas');
        const gl2 = canvas.getContext('webgl2');
        const gl = gl2 || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
        if (!gl || !('getParameter' in gl)) {
          return { software: true, maxTex: 2048 };
        }
        const wgl = gl as WebGLRenderingContext;
        const maxTex = Number(wgl.getParameter(wgl.MAX_TEXTURE_SIZE)) || 2048;
        const ext = wgl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : wgl.RENDERER;
        const gpu = String(wgl.getParameter(param) ?? '');
        wgl.getExtension('WEBGL_lose_context')?.loseContext();
        return {
          software: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
          maxTex,
        };
      } catch {
        return { software: true, maxTex: 2048 };
      }
    })();

    this.isSoftwareGl = glProbe.software;
    this.maxTextureSize = glProbe.maxTex;
    this.perfSettings = initialPerfSettings
      ? { ...initialPerfSettings }
      : { ...(this.isSoftwareGl ? OPTIMIZATION_PRESETS.potato : OPTIMIZATION_PRESETS.balanced) };
    this.budgets = resolveRenderBudgets(
      this.perfSettings,
      this.maxTextureSize,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
    );

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.budgets.effectivePreset !== 'potato' && this.budgets.effectivePreset !== 'super_fps',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping =
      this.budgets.shaderQuality === 'fast_lambert' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(Math.min(this.budgets.pixelRatio, this.budgets.rtsDprCap));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = this.budgets.rtsShadowsEnabled;
    this.renderer.shadowMap.type =
      this.budgets.effectivePreset === 'balanced' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Golden-Hour Daylight Atmosphere
    this.scene = new THREE.Scene();
    const goldenSky = new THREE.Color(0xe7c392);
    this.scene.background = goldenSky;
    this.scene.fog = new THREE.FogExp2(0xe7c392, 0.00046);

    this.camera = new THREE.PerspectiveCamera(46, w / h, 2.0, 3600);

    if (this.budgets.rtsPmremEnabled) {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmremGenerator.dispose();
    }

    // Warm Golden-Hour Low-Angle Sun + Cool Sky Fill + Rim
    const hemi = new THREE.HemisphereLight(0xa3c4e2, 0x40472f, 0.88);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const sunDir = this.sunDirVec.clone();
    const sun = new THREE.DirectionalLight(0xffcf8b, 2.45);
    sun.position.copy(sunDir);
    sun.castShadow = this.budgets.rtsShadowsEnabled;
    sun.shadow.mapSize.width = this.budgets.rtsShadowMapSize;
    sun.shadow.mapSize.height = this.budgets.rtsShadowMapSize;
    sun.shadow.camera.near = 30;
    sun.shadow.camera.far = 920;
    const d = 215;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    const rim = new THREE.DirectionalLight(0x96b8d8, 0.58);
    rim.position.set(420, 140, -320);
    this.scene.add(rim);
    this.rimLight = rim;

    // Post-Processing EffectComposer (UnrealBloom + OutputPass + FXAA) only when budget allows
    if (this.budgets.rtsBloomEnabled) {
      this.initPostProcessing(w, h);
    }

    // Build Biome & Landmark Theater inside dedicated envGroup for clean GS rebuilds
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);
    this.envHandle = buildBattlefieldEnvironment(
      this.envGroup as unknown as THREE.Scene,
      this.renderer,
      sunDir,
      this.isSoftwareGl,
      undefined,
      this.budgets,
    );

    // Ground-Hugging Crisp Grand-Strategy Frontline Territory Shader
    this.territoryTex = new THREE.DataTexture(
      this.territoryTexData,
      GRID_COLS,
      GRID_ROWS,
      THREE.RGBAFormat,
    );
    this.territoryTex.magFilter = THREE.LinearFilter;
    this.territoryTex.minFilter = THREE.LinearFilter;
    this.territoryTex.needsUpdate = true;

    const terrSegX = this.budgets.rtsModelLod === 'ultra_low' ? 42 : 84;
    const terrSegZ = this.budgets.rtsModelLod === 'ultra_low' ? 28 : 56;
    const terrGeo = new THREE.PlaneGeometry(MAP_HALF_W * 2, MAP_HALF_H * 2, terrSegX, terrSegZ);
    terrGeo.rotateX(-Math.PI / 2);
    const tPos = terrGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vz = tPos.getZ(i);
      tPos.setY(i, groundHeightAt(vx, vz) + 0.52);
    }
    terrGeo.computeVertexNormals();
    const terrMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: {
        uMap: { value: this.territoryTex },
        uTexel: { value: new THREE.Vector2(1 / GRID_COLS, 1 / GRID_ROWS) },
        uNatoCol: { value: new THREE.Color(0.22, 0.74, 0.97) },
        uPactCol: { value: new THREE.Color(0.94, 0.27, 0.27) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec2 uTexel;
        uniform vec3 uNatoCol;
        uniform vec3 uPactCol;
        varying vec2 vUv;

        float decodeOwner(vec4 s) {
          return s.b - s.r;
        }

        void main() {
          vec4 c = texture2D(uMap, vUv);
          float o = decodeOwner(c);
          float oL = decodeOwner(texture2D(uMap, vUv - vec2(uTexel.x * 0.45, 0.0)));
          float oR = decodeOwner(texture2D(uMap, vUv + vec2(uTexel.x * 0.45, 0.0)));
          float oD = decodeOwner(texture2D(uMap, vUv - vec2(0.0, uTexel.y * 0.45)));
          float oU = decodeOwner(texture2D(uMap, vUv + vec2(0.0, uTexel.y * 0.45)));

          float grad = abs(oR - oL) + abs(oU - oD);
          float border = smoothstep(0.16, 0.65, grad);

          vec3 tintCol = o >= 0.0 ? uNatoCol : uPactCol;

          float fillAlpha = clamp(abs(o) * 0.105, 0.0, 0.12);
          float borderAlpha = border * 0.68;
          float outAlpha = max(fillAlpha, borderAlpha);
          if (outAlpha < 0.008) discard;
          gl_FragColor = vec4(tintCol, outAlpha);
        }
      `,
    });
    this.territoryMat = terrMat;
    this.territoryMesh = new THREE.Mesh(terrGeo, terrMat);
    this.scene.add(this.territoryMesh);

    // Volumetric Drifting RTS Fog of War Layer for Unscouted Sectors
    this.fogTex = new THREE.DataTexture(this.fogTexData, GRID_COLS, GRID_ROWS, THREE.RGBAFormat);
    this.fogTex.magFilter = THREE.LinearFilter;
    this.fogTex.minFilter = THREE.LinearFilter;
    this.fogTex.needsUpdate = true;

    const fogSegX = this.budgets.rtsModelLod === 'ultra_low' ? 32 : 64;
    const fogSegZ = this.budgets.rtsModelLod === 'ultra_low' ? 22 : 44;
    const fogGeo = new THREE.PlaneGeometry(MAP_HALF_W * 2, MAP_HALF_H * 2, fogSegX, fogSegZ);
    fogGeo.rotateX(-Math.PI / 2);
    const fPos = fogGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const vx = fPos.getX(i);
      const vz = fPos.getZ(i);
      fPos.setY(i, groundHeightAt(vx, vz) + 28.0);
    }
    this.fogMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uFogMap: { value: this.fogTex },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uFogMap;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float scouted = texture2D(uFogMap, vUv).r;
          float hidden = clamp(1.0 - scouted, 0.0, 1.0);
          if (hidden < 0.03) discard;
          float mistA = sin(vUv.x * 28.0 + uTime * 0.45) * cos(vUv.y * 22.0 - uTime * 0.32);
          float mistB = sin((vUv.x + vUv.y) * 44.0 - uTime * 0.65);
          float swirl = 0.5 + 0.5 * (mistA * 0.6 + mistB * 0.4);
          vec3 col = mix(vec3(0.03, 0.05, 0.09), vec3(0.11, 0.16, 0.23), swirl * 0.8);
          float alpha = hidden * (0.94 + swirl * 0.05);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.fogMesh = new THREE.Mesh(fogGeo, this.fogMat);
    this.fogMesh.renderOrder = 4;
    this.scene.add(this.fogMesh);
    this.syncFogTexture();

    this.sectors = INITIAL_SECTORS.map((s) => ({ ...s, contesting: 'NONE' }));
    this.initSectorVisuals();

    // Order Line Segments
    this.orderLinesGeo = new THREE.BufferGeometry();
    this.orderLinesGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2048 * 3), 3));
    this.orderLinesGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(2048 * 3), 3));
    this.orderLinesMesh = new THREE.LineSegments(
      this.orderLinesGeo,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 }),
    );
    this.orderLinesMesh.frustumCulled = false;
    this.scene.add(this.orderLinesMesh);

    const depGeo = new THREE.RingGeometry(3.2, 4.1, 32);
    depGeo.rotateX(-Math.PI / 2);
    this.deployMarker = new THREE.Mesh(
      depGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    this.deployMarker.visible = false;
    this.scene.add(this.deployMarker);

    const losGeo = new THREE.RingGeometry(74, 75.8, 48);
    losGeo.rotateX(-Math.PI / 2);
    this.losRingMesh = new THREE.Mesh(
      losGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    );
    this.losRingMesh.visible = false;
    this.scene.add(this.losRingMesh);

    this.supplyRingsGroup = new THREE.Group();
    this.scene.add(this.supplyRingsGroup);

    // InstancedMesh Projectile Pool (1 draw call total for up to 110 tracers)
    const maxProjectiles = 110;
    const projGeo = new THREE.BoxGeometry(0.32, 0.32, 1.55);
    const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.projectileInstMesh = new THREE.InstancedMesh(projGeo, projMat, maxProjectiles);
    this.projectileInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.projectileInstMesh.frustumCulled = false;
    this.projectileInstMesh.count = 0;
    this.scene.add(this.projectileInstMesh);
    for (let i = 0; i < maxProjectiles; i++) {
      this.projectiles.push({
        index: i,
        active: false,
        shooterId: null,
        faction: 'NATO',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        sx: 1,
        sy: 1,
        sz: 1,
        targetX: 0,
        targetZ: 0,
        targetUnitId: null,
        weapon: getUnitSpec('nato_tnk')!.primaryWeapon!,
        isGuided: false,
        isIndirect: false,
        life: 0,
        maxLife: 1,
        colorHex: 0xffe066,
      });
    }

    // InstancedMesh Particle Pool (1 draw call total for up to 180 bursts/smoke puffs)
    const maxParticles = 180;
    const partGeo = new THREE.DodecahedronGeometry(0.75, 0);
    const partMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.particleInstMesh = new THREE.InstancedMesh(partGeo, partMat, maxParticles);
    this.particleInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInstMesh.frustumCulled = false;
    this.particleInstMesh.count = 0;
    this.scene.add(this.particleInstMesh);
    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({
        index: i,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 1,
        endScale: 3,
        colorHex: 0xff9f43,
      });
    }

    this.setupMatch('NATO', true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private initPostProcessing(w: number, h: number) {
    if (this.composer) return;
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.32, 0.9);
    composer.addPass(bloomPass);

    composer.addPass(new OutputPass());

    const fxaaPass = new ShaderPass(FXAAShader);
    const pr = this.renderer.getPixelRatio();
    fxaaPass.material.uniforms['resolution'].value.set(1 / (w * pr), 1 / (h * pr));
    composer.addPass(fxaaPass);

    this.composer = composer;
    this.bloomPass = bloomPass;
    this.fxaaPass = fxaaPass;
  }

  public applyPerformanceSettings(next: PerformanceSettings) {
    const prevBudgets = this.budgets;
    this.perfSettings = { ...next };
    this.budgets = resolveRenderBudgets(
      this.perfSettings,
      this.maxTextureSize,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
    );

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(this.budgets.pixelRatio, this.budgets.rtsDprCap));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = this.budgets.rtsShadowsEnabled;
    this.renderer.toneMapping =
      this.budgets.shaderQuality === 'fast_lambert' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.sunLight.castShadow = this.budgets.rtsShadowsEnabled;

    if (this.budgets.rtsPmremEnabled && !this.envTex) {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmremGenerator.dispose();
    } else if (!this.budgets.rtsPmremEnabled && this.envTex) {
      this.scene.environment = null;
      this.envTex.dispose();
      this.envTex = null;
    }

    if (this.budgets.rtsBloomEnabled) {
      this.initPostProcessing(w, h);
      this.composer?.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
      if (this.fxaaPass) {
        const pr = this.renderer.getPixelRatio();
        this.fxaaPass.material.uniforms['resolution'].value.set(1 / (w * pr), 1 / (h * pr));
      }
    } else if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
      this.fxaaPass = null;
    }

    const envChanged =
      prevBudgets.vramTier !== this.budgets.vramTier ||
      prevBudgets.shaderQuality !== this.budgets.shaderQuality ||
      prevBudgets.rtsModelLod !== this.budgets.rtsModelLod ||
      prevBudgets.rtsShadowsEnabled !== this.budgets.rtsShadowsEnabled;

    if (envChanged) {
      this.rebuildEnvironment(this.envProfile);
    }

    const unitVisualChanged =
      prevBudgets.rtsModelLod !== this.budgets.rtsModelLod ||
      prevBudgets.shaderQuality !== this.budgets.shaderQuality ||
      prevBudgets.rtsShadowsEnabled !== this.budgets.rtsShadowsEnabled;

    if (unitVisualChanged) {
      for (const u of this.units) {
        const wasVisible = u.visual.root.visible;
        const isSelected = this.selectedUnitIds.has(u.uid);
        this.scene.remove(u.visual.root);
        const visual = createUnitVisual(u.spec, {
          castShadow: this.budgets.rtsShadowsEnabled,
          lod: this.budgets.rtsModelLod,
          shaderQuality: this.budgets.shaderQuality,
        });
        visual.root.position.set(u.x, u.y, u.z);
        visual.root.rotation.y = u.hullYaw;
        visual.root.visible = wasVisible;
        visual.selectionRing.visible = isSelected;
        visual.proxyMesh.userData.unitUid = u.uid;
        if (visual.turretPivot) visual.turretPivot.rotation.y = u.turretYaw - u.hullYaw;
        this.scene.add(visual.root);
        u.visual = visual;
      }
    }
  }

  private initSectorVisuals() {
    for (const vis of this.sectorMeshes) {
      this.scene.remove(vis.ring);
      this.scene.remove(vis.fill);
      vis.ring.geometry.dispose();
      vis.fill.geometry.dispose();
      vis.ringMat.dispose();
      vis.fillMat.dispose();
    }
    this.sectorMeshes = [];

    for (const sec of this.sectors) {
      const ringGeo = new THREE.RingGeometry(sec.radius - 1.0, sec.radius, 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(sec.x, groundHeightAt(sec.x, sec.z) + 0.55, sec.z);
      this.scene.add(ring);

      const fillGeo = new THREE.CircleGeometry(sec.radius - 1.0, 48);
      fillGeo.rotateX(-Math.PI / 2);
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const fill = new THREE.Mesh(fillGeo, fillMat);
      fill.position.set(sec.x, groundHeightAt(sec.x, sec.z) + 0.5, sec.z);
      this.scene.add(fill);

      this.sectorMeshes.push({ ring, fill, ringMat, fillMat });
    }
  }

  private liftCountryTint(rgb: [number, number, number]): [number, number, number] {
    // Keep territory hues vivid & legible on sunlit terrain
    const maxC = Math.max(rgb[0], rgb[1], rgb[2], 1);
    const boost = maxC < 155 ? 155 / maxC : 1.0;
    return [
      Math.min(255, Math.round(rgb[0] * boost)),
      Math.min(255, Math.round(rgb[1] * boost)),
      Math.min(255, Math.round(rgb[2] * boost)),
    ];
  }

  public startBattle(faction: Faction) {
    this.strategicCtx = null;
    this.exitRequested = false;
    this.diveTargetDistance = null;
    this.natoTintRgb = [56, 189, 248];
    this.pactTintRgb = [239, 68, 68];
    this.territoryMat.uniforms.uNatoCol.value.setRGB(0.22, 0.74, 0.97);
    this.territoryMat.uniforms.uPactCol.value.setRGB(0.94, 0.27, 0.27);
    this.phase = 'PLAYING';
    this.paused = false;
    this.speed = 1;
    this.setupMatch(faction, false);
    this.camTarget.set(faction === 'NATO' ? -310 : 310, 0, 0);
    this.camYaw = faction === 'NATO' ? 0 : Math.PI;
    this.camDistance = 175;
    this.camPitch = 0.82;
    tacticalAudio.playDeploy();
    this.emitHud();
  }

  private rebuildEnvironment(profile?: TacticalEnvironmentProfile) {
    this.envProfile = profile;
    this.envHandle.disposeTerrain();
    while (this.envGroup.children.length > 0) {
      this.envGroup.remove(this.envGroup.children[0]);
    }
    this.envHandle = buildBattlefieldEnvironment(
      this.envGroup as unknown as THREE.Scene,
      this.renderer,
      this.sunDirVec,
      this.isSoftwareGl,
      profile,
      this.budgets,
    );
    // Refit territory & fog shaders to updated biome elevation profile
    const tPos = this.territoryMesh.geometry.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      tPos.setY(i, groundHeightAt(tPos.getX(i), tPos.getZ(i)) + 0.52);
    }
    tPos.needsUpdate = true;
    const fPos = this.fogMesh.geometry.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      fPos.setY(i, groundHeightAt(fPos.getX(i), fPos.getZ(i)) + 28.0);
    }
    fPos.needsUpdate = true;
  }

  public setOnOpenOwnedCity(cb?: (cityId: string) => void) {
    this.onOpenOwnedCity = cb;
  }

  public triggerOpenOwnedCity(cityId: string) {
    this.onOpenOwnedCity?.(cityId);
  }

  private clearShips() {
    for (const s of this.ships) {
      this.scene.remove(s.group);
      s.proxyMesh.geometry.dispose();
      (s.proxyMesh.material as THREE.Material).dispose();
      s.selectionRing.geometry.dispose();
      (s.selectionRing.material as THREE.Material).dispose();
    }
    this.ships = [];
    this.shipById.clear();
    this.selectedShipId = null;
  }

  public startStrategicBattle(ctx: StrategicBattleContext) {
    this.exitThirdPerson(true);
    this.clearShips();
    this.phase = 'PLAYING';
    this.paused = false;
    this.speed = 1;
    this.exitRequested = false;
    this.isZoomingOut = false;
    this.zoomOutProgress = 0;
    this.strategicCtx = ctx;
    this.playerFaction = ctx.playerFaction;
    this.sunPhase = ctx.sunPhase ?? 0.36;
    this.dayNightEnabled = ctx.dayNightEnabled !== false;
    this.natoScore = 0;
    this.pactScore = 0;
    this.matchTime = 0;
    this.playerCp = 700 + ctx.playerCpBonus;
    this.aiCp = 700 + ctx.enemyCpBonus;
    this.aiThinkTimer = 2.0;
    this.battleAlert = null;
    this.battleAlertTimer = 0;
    this.stats = { unitsDeployed: 0, enemyDestroyed: 0, unitsLost: 0 };
    this.activeDeploySpecId = null;
    this.cursorMode = 'DEFAULT';
    this.selectedUnitIds.clear();

    for (const u of this.units) this.scene.remove(u.visual.root);
    this.units = [];
    this.unitById.clear();
    for (const sc of this.smokeClouds) this.scene.remove(sc.group);
    this.smokeClouds = [];
    for (const p of this.projectiles) p.active = false;
    this.projectileInstMesh.count = 0;
    for (const pt of this.particles) pt.active = false;
    this.particleInstMesh.count = 0;

    // Rebuild 3D battlefield tailored 1:1 to exact zoomed GS biome, landmarks, coasts, navies, borders & presence
    this.gsDaysOffset = 0;
    this.rebuildEnvironment({
      biome: ctx.dominantBiome,
      landmarks: ctx.landmarks,
      playerFaction: ctx.playerFaction,
      playerColorRgb: ctx.playerColorRgb,
      enemyColorRgb: ctx.enemyColorRgb,
      isAtWar: ctx.isAtWar,
      playerAnchor: ctx.playerSpawnAnchor,
      enemyAnchor: ctx.enemySpawnAnchor,
      sunPhase: this.sunPhase,
      dayNightEnabled: this.dayNightEnabled,
      playerHasPresence: ctx.playerHasPresence,
      usaHasPresence: ctx.usaHasPresence,
      localOwnerPresence: ctx.localOwnerPresence,
      linkedLandmarks: ctx.linkedLandmarks,
      linkedNavies: ctx.linkedNavies,
      waterGrid: ctx.waterGrid,
      waterMaskCols: ctx.waterMaskCols,
      waterMaskRows: ctx.waterMaskRows,
      waterMask: ctx.waterMask,
      manageNaviesExternally: true,
      biomeGrid: ctx.biomeGrid,
      sampledCountryIdGrid: ctx.sampledCountryIdGrid,
      linkedBorders: ctx.linkedBorders,
    });

    // Spawn live selectable/combatant warships from GS linkedNavies
    ctx.linkedNavies.forEach((nv, idx) => {
      const shipGroup = buildWarshipGroup(nv, !this.isSoftwareGl);
      const bounds = resolveShipDeckBounds(nv.flagshipClass, nv.isSubmarine);
      const ringGeo = new THREE.RingGeometry(bounds.deckHalfLen + 2.2, bounds.deckHalfLen + 3.6, 36);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: nv.side === 'PLAYER' ? 0x38bdf8 : nv.side === 'ENEMY' ? 0xef4444 : 0xeab308,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const selectionRing = new THREE.Mesh(ringGeo, ringMat);
      selectionRing.position.set(0, 0.4, 0);
      selectionRing.visible = false;
      shipGroup.add(selectionRing);

      const proxyGeo = new THREE.BoxGeometry(bounds.deckHalfW * 3.0, 12, bounds.deckHalfLen * 2.4);
      const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
      const proxyMesh = new THREE.Mesh(proxyGeo, proxyMat);
      proxyMesh.position.set(0, 4.5, 0);
      proxyMesh.layers.set(1);
      proxyMesh.userData.shipUid = nv.id;
      shipGroup.add(proxyMesh);

      this.scene.add(shipGroup);

      const enemyFaction: Faction = ctx.playerFaction === 'NATO' ? 'PACT' : 'NATO';
      const faction: Faction = nv.side === 'ENEMY' ? enemyFaction : ctx.playerFaction;
      const baseHp =
        nv.flagshipClass === 'Carrier'
          ? 1800
          : nv.flagshipClass === 'Cruiser'
            ? 1250
            : nv.flagshipClass === 'Destroyer'
              ? 920
              : nv.flagshipClass === 'SSBN'
                ? 820
                : nv.flagshipClass === 'AttackSub'
                  ? 560
                  : 680;
      const maxHp = Math.round(baseHp * (0.7 + nv.shipCount * 0.3));
      const ship: SimShip = {
        uid: nv.id,
        data: nv,
        faction,
        side: nv.side,
        x: nv.rtsX,
        y: -1.1,
        z: nv.rtsZ,
        yaw: nv.yaw,
        hp: Math.max(50, Math.round(maxHp * nv.hpRatio)),
        maxHp,
        ammo: 48,
        maxAmmo: 48,
        speed: nv.isSubmarine ? 13 : nv.flagshipClass === 'Frigate' || nv.flagshipClass === 'Destroyer' ? 16 : 12.5,
        range: nv.flagshipClass === 'Carrier' ? 250 : nv.flagshipClass === 'Cruiser' ? 215 : 180,
        targetX: nv.rtsX,
        targetZ: nv.rtsZ,
        hasMoveOrder: false,
        primaryCooldown: 0.8 + (idx % 3) * 0.3,
        secondaryCooldown: 1.2,
        inCombatTimer: 0,
        revealedTimer: 0,
        phase: idx * 1.3,
        deckHalfW: bounds.deckHalfW,
        deckHalfLen: bounds.deckHalfLen,
        deckY: bounds.deckY,
        group: shipGroup,
        proxyMesh,
        selectionRing,
      };
      this.ships.push(ship);
      this.shipById.set(ship.uid, ship);
      if (ship.side === 'PLAYER') {
        this.revealFogAround(ship.x, ship.z, 210);
      }
    });

    // Apply real player & enemy country colors to terrain shader & minimap
    const pTint = this.liftCountryTint(ctx.playerColorRgb);
    const eTint = this.liftCountryTint(ctx.enemyColorRgb);
    if (ctx.playerFaction === 'NATO') {
      this.natoTintRgb = pTint;
      this.pactTintRgb = eTint;
    } else {
      this.natoTintRgb = eTint;
      this.pactTintRgb = pTint;
    }
    this.territoryMat.uniforms.uNatoCol.value.setRGB(
      this.natoTintRgb[0] / 255,
      this.natoTintRgb[1] / 255,
      this.natoTintRgb[2] / 255,
    );
    this.territoryMat.uniforms.uPactCol.value.setRGB(
      this.pactTintRgb[0] / 255,
      this.pactTintRgb[1] / 255,
      this.pactTintRgb[2] / 255,
    );

    // Load regional sectors, territory borders & RTS Fog of War grid BEFORE spawning units
    this.sectors = ctx.localSectors.map((s) => ({ ...s, contesting: 'NONE' }));
    this.initSectorVisuals();

    for (let i = 0; i < GRID_COLS * GRID_ROWS; i++) {
      const val = ctx.sampledTerritoryGrid[i] ?? 0;
      this.territoryGrid[i] = val;
      this.territoryFloat[i] = val * 100;
      this.fogFloat[i] = ctx.scoutedGrid?.[i] ?? 1;
    }
    this.syncTerritoryTextureAndSupply();
    this.syncFogTexture();
    this.updateSectorColors();

    this.unitAvailability = {};
    for (const spec of getDeckForFaction(ctx.playerFaction)) {
      this.unitAvailability[spec.id] = spec.maxAvailability;
    }

    const spawnRelative = (
      specId: string,
      anchor: { x: number; z: number; yaw: number },
      fwd: number,
      right: number,
      selectIt: boolean,
      advanceDist = 0,
    ) => {
      const fx = Math.sin(anchor.yaw);
      const fz = Math.cos(anchor.yaw);
      const rx = Math.cos(anchor.yaw);
      const rz = -Math.sin(anchor.yaw);
      let sx = THREE.MathUtils.clamp(anchor.x + fx * fwd + rx * right, -MAP_HALF_W + 40, MAP_HALF_W - 40);
      let sz = THREE.MathUtils.clamp(anchor.z + fz * fwd + rz * right, -MAP_HALF_H + 40, MAP_HALF_H - 40);
      if (isInSeaWater(sx, sz) && !getUnitSpec(specId)?.isHelicopter) {
        sx = anchor.x;
        sz = anchor.z;
      }
      const tx = THREE.MathUtils.clamp(sx + fx * advanceDist, -MAP_HALF_W + 45, MAP_HALF_W - 45);
      const tz = THREE.MathUtils.clamp(sz + fz * advanceDist, -MAP_HALF_H + 45, MAP_HALF_H - 45);
      this.spawnUnit(
        specId,
        sx,
        sz,
        anchor.yaw,
        selectIt,
        advanceDist > 0 ? tx : undefined,
        advanceDist > 0 ? tz : undefined,
      );
    };

    // 1. Spawn exact 1:1 GS linked divisions at their projected coordinates
    let firstPlayerUnit: SimUnit | null = null;
    let spawnedLinkedPlayer = 0;
    let spawnedLinkedEnemy = 0;
    for (const lt of ctx.linkedTroops) {
      const unitSpec = getUnitSpec(lt.specId);
      if (!unitSpec) continue;
      let sx = lt.rtsX;
      let sz = lt.rtsZ;
      if (!unitSpec.isHelicopter && isInSeaWater(sx, sz)) {
        // Clamp amphibious/embarked ground division safely onto nearest land or skip ocean-only transport
        sx = THREE.MathUtils.clamp(ctx.playerHasPresence ? ctx.playerSpawnAnchor.x : sx, -MAP_HALF_W + 45, MAP_HALF_W - 45);
        sz = THREE.MathUtils.clamp(ctx.playerHasPresence ? ctx.playerSpawnAnchor.z : sz, -MAP_HALF_H + 45, MAP_HALF_H - 45);
      }
      const u = this.spawnUnit(lt.specId, sx, sz, lt.yaw, false);
      if (!u) continue;
      u.gsTroopId = lt.gsTroopId;
      u.countryId = lt.countryId;
      u.countryName = lt.countryName;
      u.countryShortCode = lt.countryShortCode;
      u.colorRgb = lt.colorRgb;
      u.gsDivisionLabel = lt.gsDivisionLabel;
      u.hp = Math.max(10, Math.round(unitSpec.maxHp * lt.hpRatio));
      u.morale = Math.max(25, Math.round(100 * lt.orgRatio));
      if (lt.side === 'NEUTRAL') {
        u.isNeutralForeign = true;
        u.spottedByPlayer = this.isPointScouted(u.x, u.z);
        u.visual.root.visible = u.spottedByPlayer;
      } else if (lt.side === 'PLAYER') {
        spawnedLinkedPlayer++;
        this.revealFogAround(u.x, u.z, u.spec.optics * 1.1);
        if (!firstPlayerUnit) {
          firstPlayerUnit = u;
          this.selectedUnitIds.add(u.uid);
          u.visual.selectionRing.visible = true;
        }
      } else if (lt.side === 'ENEMY') {
        spawnedLinkedEnemy++;
        u.spottedByPlayer = this.isPointScouted(u.x, u.z);
        u.visual.root.visible = u.spottedByPlayer;
      }
    }

    const pCmd = ctx.playerFaction === 'NATO' ? 'nato_cmd' : 'pact_cmd';
    const pSup = ctx.playerFaction === 'NATO' ? 'nato_sup' : 'pact_sup';
    const pInf = ctx.playerFaction === 'NATO' ? 'nato_inf' : 'pact_inf';
    const pRec = ctx.playerFaction === 'NATO' ? 'nato_rec' : 'pact_rec';
    const pIfv = ctx.playerFaction === 'NATO' ? 'nato_ifv' : 'pact_ifv';
    const pTnk = ctx.playerFaction === 'NATO' ? 'nato_tnk' : 'pact_tnk';

    const pA = ctx.playerSpawnAnchor;
    if (ctx.isAtWar) {
      // Wartime battle HQ & support column + tactical vanguard (supplementing linked GS divisions)
      if (!isInSeaWater(pA.x, pA.z)) {
        spawnRelative(pCmd, pA, -30, -28, !firstPlayerUnit);
        spawnRelative(pSup, pA, -48, 36, false);
        if (spawnedLinkedPlayer === 0) {
          spawnRelative(pTnk, pA, 15, -18, false, 115);
          spawnRelative(pIfv, pA, 20, 26, false, 120);
          spawnRelative(pInf, pA, 32, -52, false, 100);
          spawnRelative(pRec, pA, 45, 58, false, 145);
        }
      }

      const eCmd = ctx.playerFaction === 'NATO' ? 'pact_cmd' : 'nato_cmd';
      const eSup = ctx.playerFaction === 'NATO' ? 'pact_sup' : 'nato_sup';
      const eInf = ctx.playerFaction === 'NATO' ? 'pact_inf' : 'nato_inf';
      const eRec = ctx.playerFaction === 'NATO' ? 'pact_rec' : 'nato_rec';
      const eIfv = ctx.playerFaction === 'NATO' ? 'pact_ifv' : 'nato_ifv';
      const eTnk = ctx.playerFaction === 'NATO' ? 'pact_t72' : 'nato_leo';

      const eA = ctx.enemySpawnAnchor;
      if (!isInSeaWater(eA.x, eA.z)) {
        spawnRelative(eCmd, eA, -30, 28, false);
        spawnRelative(eSup, eA, -48, -36, false);
        if (spawnedLinkedEnemy === 0) {
          spawnRelative(eTnk, eA, 15, 22, false, 115);
          spawnRelative(eIfv, eA, 20, -28, false, 115);
          spawnRelative(eInf, eA, 30, 52, false, 95);
          spawnRelative(eRec, eA, 42, -58, false, 140);
        }
      }
    } else if (ctx.playerHasPresence && spawnedLinkedPlayer === 0 && !isInSeaWater(pA.x, pA.z)) {
      // Friendly territory peacetime garrison (ONLY if player actually owns land here!)
      spawnRelative(pCmd, pA, -18, -18, !firstPlayerUnit);
      spawnRelative(pInf, pA, 16, 22, false);
    }

    this.syncFogTexture();
    this.updateSectorColors();

    // Focus camera on player forces if present, else theater center (so unscouted foreign countries show Full Fog cleanly)
    const camX = firstPlayerUnit
      ? firstPlayerUnit.x
      : ctx.playerHasPresence && !isInSeaWater(pA.x, pA.z)
        ? pA.x
        : 0;
    const camZ = firstPlayerUnit
      ? firstPlayerUnit.z
      : ctx.playerHasPresence && !isInSeaWater(pA.x, pA.z)
        ? pA.z
        : 0;

    this.camTarget.set(camX, 0, camZ);
    this.camYaw = ctx.playerHasPresence ? pA.yaw + Math.PI : 0;
    this.camDistance = 420;
    this.diveTargetDistance = 165;
    this.camPitch = 1.24;
    this.updateDayNightAtmosphere(0);
    tacticalAudio.playDeploy();
    this.emitHud();
  }

  public requestExitToStrategic() {
    if (!this.strategicCtx || !this.onRequestExitToStrategic || this.exitRequested || this.isZoomingOut) return;
    this.isZoomingOut = true;
    this.zoomOutProgress = 0;
    this.diveTargetDistance = null;
  }

  private finalizeExitToStrategic() {
    if (!this.strategicCtx || !this.onRequestExitToStrategic || this.exitRequested) return;
    this.exitRequested = true;
    const playerLandPct =
      this.playerFaction === 'NATO' ? this.natoLandPct : this.pactLandPct;
    const enemyLandPct =
      this.playerFaction === 'NATO' ? this.pactLandPct : this.natoLandPct;
    const enemyFaction: Faction = this.playerFaction === 'NATO' ? 'PACT' : 'NATO';
    const sectorsOwnedByPlayer = this.sectors.filter(
      (s) => s.owner === this.playerFaction,
    ).length;
    const sectorsOwnedByEnemy = this.sectors.filter(
      (s) => s.owner === enemyFaction,
    ).length;

    const linkedUnitOutcomes: TacticalBattleOutcome['linkedUnitOutcomes'] = [];
    const aliveIds = new Set<string>();
    for (const u of this.units) {
      if (!u.gsTroopId) continue;
      aliveIds.add(u.gsTroopId);
      linkedUnitOutcomes.push({
        gsTroopId: u.gsTroopId,
        hpRatio: Math.max(0.1, u.hp / u.spec.maxHp),
        surviving: u.hp > 0,
        finalRtsX: u.x,
        finalRtsZ: u.z,
      });
    }
    for (const lt of this.strategicCtx.linkedTroops) {
      if (!aliveIds.has(lt.gsTroopId)) {
        linkedUnitOutcomes.push({
          gsTroopId: lt.gsTroopId,
          hpRatio: 0,
          surviving: false,
          finalRtsX: lt.rtsX,
          finalRtsZ: lt.rtsZ,
        });
      }
    }

    const outcome: TacticalBattleOutcome = {
      ctx: this.strategicCtx,
      playerFaction: this.playerFaction,
      playerLandPct,
      enemyLandPct,
      natoScore: Math.floor(this.natoScore),
      pactScore: Math.floor(this.pactScore),
      enemyDestroyed: this.stats.enemyDestroyed,
      unitsLost: this.stats.unitsLost,
      sectorsOwnedByPlayer,
      sectorsOwnedByEnemy,
      phase: this.phase,
      linkedUnitOutcomes,
    };
    this.onRequestExitToStrategic(outcome);
  }

  public returnToTitle() {
    this.strategicCtx = null;
    this.exitRequested = false;
    this.diveTargetDistance = null;
    this.phase = 'TITLE';
    this.paused = false;
    this.setupMatch('NATO', true);
    this.emitHud();
  }

  private setupMatch(faction: Faction, isTitleBackdrop: boolean) {
    this.exitThirdPerson(true);
    this.clearShips();
    this.playerFaction = faction;
    this.natoScore = 0;
    this.pactScore = 0;
    this.matchTime = 0;
    this.playerCp = 700;
    this.aiCp = 700;
    this.aiThinkTimer = 1.6;
    this.battleAlert = null;
    this.battleAlertTimer = 0;
    this.stats = { unitsDeployed: 0, enemyDestroyed: 0, unitsLost: 0 };
    this.activeDeploySpecId = null;
    this.cursorMode = 'DEFAULT';
    this.selectedUnitIds.clear();

    for (const u of this.units) this.scene.remove(u.visual.root);
    this.units = [];
    this.unitById.clear();

    for (const sc of this.smokeClouds) this.scene.remove(sc.group);
    this.smokeClouds = [];

    for (const p of this.projectiles) p.active = false;
    this.projectileInstMesh.count = 0;
    for (const pt of this.particles) pt.active = false;
    this.particleInstMesh.count = 0;

    this.sectors = INITIAL_SECTORS.map((s) => ({ ...s, contesting: 'NONE' }));
    this.initSectorVisuals();
    this.updateSectorColors();

    // Initialize Grand-Strategy Territory Grid (42 x 28 across 1400x960m)
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const idx = r * GRID_COLS + c;
        if (c < 13) {
          this.territoryFloat[idx] = 100;
          this.territoryGrid[idx] = 1;
        } else if (c >= 29) {
          this.territoryFloat[idx] = -100;
          this.territoryGrid[idx] = -1;
        } else {
          this.territoryFloat[idx] = 0;
          this.territoryGrid[idx] = 0;
        }
      }
    }
    this.syncTerritoryTextureAndSupply();

    this.unitAvailability = {};
    for (const spec of getDeckForFaction(faction)) {
      this.unitAvailability[spec.id] = spec.maxAvailability;
    }

    // Starting Battlegroups across Fliegerhorst Airbase, Neustadt City & Rural Villages
    // NATO West
    this.spawnUnit('nato_cmd', -345, -270, 0, !isTitleBackdrop && faction === 'NATO', -315, -280);
    this.spawnUnit('nato_cmd', -455, 220, 0, false, -436, 220);
    this.spawnUnit('nato_tnk', -355, -14, 0, false, -195, -12);
    this.spawnUnit('nato_leo', -370, 26, 0, false, -198, 22);
    this.spawnUnit('nato_ifv', -365, -56, 0, false, -185, -62);
    this.spawnUnit('nato_rec', -330, -185, 0, false, -145, -135);
    this.spawnUnit('nato_inf', -342, 58, 0, false, -125, 48);
    this.spawnUnit('nato_sup', -395, 4, 0, false);

    // PACT East
    this.spawnUnit('pact_cmd', 465, -200, Math.PI, !isTitleBackdrop && faction === 'PACT', 432, -200);
    this.spawnUnit('pact_cmd', 360, -250, Math.PI, false, 310, -270);
    this.spawnUnit('pact_tnk', 385, 10, Math.PI, false, 185, 8);
    this.spawnUnit('pact_t72', 398, -42, Math.PI, false, 195, -45);
    this.spawnUnit('pact_ifv', 392, 58, Math.PI, false, 190, 56);
    this.spawnUnit('pact_rec', 350, -145, Math.PI, false, 155, -110);
    this.spawnUnit('pact_inf', 370, 195, Math.PI, false, 285, 240);
    this.spawnUnit('pact_sup', 425, 8, Math.PI, false);

    if (isTitleBackdrop) {
      this.spawnUnit('nato_hel', -260, -110, 0.25, false, -70, -20);
      this.spawnUnit('pact_hel', 250, 95, Math.PI - 0.25, false, 80, 20);
      this.spawnUnit('nato_tnk', -210, 0, 0, false, -85, 0);
      this.spawnUnit('pact_tnk', 210, 0, Math.PI, false, 85, 0);
    }
  }

  private spawnUnit(
    specId: string,
    x: number,
    z: number,
    yaw: number,
    selectOnSpawn = false,
    moveTargetX?: number,
    moveTargetZ?: number,
  ): SimUnit | null {
    const spec = getUnitSpec(specId);
    if (!spec) return null;

    let spawnX = x;
    let spawnZ = z;
    if (!spec.isHelicopter) {
      const col = resolveBuildingCollision(spawnX, spawnZ, spec.isInfantry ? 1.4 : 2.6);
      spawnX = col.x;
      spawnZ = col.z;
    }

    const visual = createUnitVisual(spec, {
      castShadow: this.budgets.rtsShadowsEnabled,
      lod: this.budgets.rtsModelLod,
      shaderQuality: this.budgets.shaderQuality,
    });
    const y = groundHeightAt(spawnX, spawnZ);
    visual.root.position.set(spawnX, y, spawnZ);
    visual.root.rotation.y = yaw;
    this.scene.add(visual.root);

    const uid = `u_${this.unitUidCounter++}`;
    visual.proxyMesh.userData.unitUid = uid;

    const ctx = this.strategicCtx;
    const isPlayerUnit = spec.faction === this.playerFaction;
    const unit: SimUnit = {
      uid,
      spec,
      faction: spec.faction,
      x: spawnX,
      y,
      z: spawnZ,
      hullYaw: yaw,
      turretYaw: yaw,
      hp: spec.maxHp,
      morale: 100,
      ammo: spec.maxAmmo,
      order: moveTargetX !== undefined ? 'ATTACK_MOVE' : 'IDLE',
      targetX: moveTargetX ?? spawnX,
      targetZ: moveTargetZ ?? spawnZ,
      targetUnitId: null,
      holdFire: false,
      primaryCooldown: 0.4,
      secondaryCooldown: 0.8,
      smokeCooldown: 0,
      recoil: 0,
      revealedTimer: 0,
      spottedByPlayer: spec.faction === this.playerFaction,
      spottedByAi: spec.faction !== this.playerFaction,
      supplyCut: false,
      kills: 0,
      cover: getTerrainAt(spawnX, spawnZ).surface,
      salvoRemaining: 0,
      salvoTimer: 0,
      salvoTargetX: 0,
      salvoTargetZ: 0,
      visual,
      countryId: ctx
        ? isPlayerUnit
          ? ctx.playerCountryId
          : (ctx.enemyCountryId ?? undefined)
        : undefined,
      countryName: ctx
        ? isPlayerUnit
          ? ctx.playerCountryName
          : ctx.enemyCountryName
        : undefined,
      countryShortCode: ctx
        ? isPlayerUnit
          ? ctx.playerShortCode
          : ctx.enemyShortCode
        : undefined,
      colorRgb: ctx
        ? isPlayerUnit
          ? ctx.playerColorRgb
          : ctx.enemyColorRgb
        : undefined,
    };

    this.units.push(unit);
    this.unitById.set(uid, unit);
    if (selectOnSpawn) {
      this.selectedUnitIds.add(uid);
      visual.selectionRing.visible = true;
    }
    return unit;
  }

  // ============== PUBLIC HUD ACTIONS ==============

  public selectDeployCard(specId: string | null) {
    if (this.phase !== 'PLAYING') return;
    if (!specId || this.activeDeploySpecId === specId) {
      this.activeDeploySpecId = null;
      this.cursorMode = 'DEFAULT';
      this.deployMarker.visible = false;
      this.emitHud();
      return;
    }
    const spec = getUnitSpec(specId);
    if (!spec) return;
    if ((this.unitAvailability[specId] ?? 0) <= 0) {
      this.triggerAlert(`${spec.shortName} reserves exhausted`);
      return;
    }
    if (this.playerCp < spec.cost) {
      this.triggerAlert(`Need ${spec.cost} CP for ${spec.shortName}`);
      return;
    }
    this.activeDeploySpecId = specId;
    this.cursorMode = 'DEPLOY';
    this.emitHud();
  }

  public setCursorMode(mode: ActiveCursorMode) {
    if (this.phase !== 'PLAYING') return;
    this.activeDeploySpecId = null;
    this.deployMarker.visible = false;
    this.cursorMode = this.cursorMode === mode ? 'DEFAULT' : mode;
    this.emitHud();
  }

  public togglePause() {
    if (this.phase !== 'PLAYING') return;
    this.paused = !this.paused;
    this.emitHud();
  }

  public setSpeed(speed: 1 | 2) {
    this.speed = speed;
    this.emitHud();
  }

  public toggleMute() {
    tacticalAudio.setMuted(!tacticalAudio.isMuted());
    this.emitHud();
  }

  public toggleLosPreview() {
    this.losPreviewActive = !this.losPreviewActive;
    this.emitHud();
  }

  public selectUnitById(uid: string, additive = false) {
    if (!additive) this.clearSelection();
    const u = this.units.find((unit) => unit.uid === uid && unit.faction === this.playerFaction);
    if (u) {
      this.selectedUnitIds.add(u.uid);
      u.visual.selectionRing.visible = true;
      tacticalAudio.playOrderAck();
      this.emitHud();
    }
  }

  public triggerSmokeForSelected() {
    let popped = false;
    for (const u of this.units) {
      if (!this.selectedUnitIds.has(u.uid)) continue;
      if (u.spec.hasSmoke && u.smokeCooldown <= 0) {
        this.deploySmokeAt(u.x, u.z);
        u.smokeCooldown = 26;
        popped = true;
      }
    }
    if (popped) {
      tacticalAudio.playOrderAck();
      this.emitHud();
    }
  }

  public toggleHoldFireSelected() {
    let changed = false;
    for (const u of this.units) {
      if (this.selectedUnitIds.has(u.uid)) {
        u.holdFire = !u.holdFire;
        changed = true;
      }
    }
    if (changed) {
      tacticalAudio.playOrderAck();
      this.emitHud();
    }
  }

  public stopSelectedUnits() {
    for (const u of this.units) {
      if (this.selectedUnitIds.has(u.uid)) {
        u.order = 'IDLE';
        u.targetUnitId = null;
        u.targetX = u.x;
        u.targetZ = u.z;
      }
    }
    tacticalAudio.playOrderAck();
    this.emitHud();
  }

  public jumpCameraTo(x: number, z: number) {
    this.camTarget.x = THREE.MathUtils.clamp(x, -MAP_HALF_W, MAP_HALF_W);
    this.camTarget.z = THREE.MathUtils.clamp(z, -MAP_HALF_H, MAP_HALF_H);
  }

  public setTouchMode(mode: RtsTouchMode) {
    this.touchMode = mode;
    this.isDraggingBox = false;
    this.activeTouchStart = null;
    this.onSelectionBox(null);
    this.emitHud();
  }

  public zoomByFactor(factor: number) {
    if (this.phase !== 'PLAYING' || this.isZoomingOut) return;
    this.diveTargetDistance = null;
    if (this.strategicCtx && factor > 1 && this.camDistance >= 420) {
      this.requestExitToStrategic();
      return;
    }
    this.camDistance = THREE.MathUtils.clamp(this.camDistance * factor, 26, 450);
    const t = (this.camDistance - 26) / (450 - 26);
    this.camPitch = THREE.MathUtils.lerp(0.48, 1.12, t);
    this.emitHud();
  }

  public selectAllPlayerUnits() {
    if (this.phase !== 'PLAYING') return;
    this.clearSelection();
    let count = 0;
    for (const u of this.units) {
      if (u.faction === this.playerFaction && !u.isNeutralForeign) {
        this.selectedUnitIds.add(u.uid);
        u.visual.selectionRing.visible = true;
        count++;
      }
    }
    if (count > 0) tacticalAudio.playOrderAck();
    this.emitHud();
  }

  public selectShipById(shipId: string) {
    const s = this.shipById.get(shipId);
    if (!s || s.hp <= 0) return;
    this.clearSelection();
    this.selectedShipId = s.uid;
    s.selectionRing.visible = true;
    tacticalAudio.playOrderAck();
    this.emitHud();
  }

  public enterThirdPerson(targetUnitOrShipId?: string): boolean {
    if (this.phase !== 'PLAYING') return false;
    if (this.tps?.active) return true;

    let ship: SimShip | undefined;
    let unit: SimUnit | undefined;

    if (targetUnitOrShipId) {
      unit = this.units.find((u) => u.uid === targetUnitOrShipId && u.faction === this.playerFaction && !u.isNeutralForeign && u.hp > 0);
      if (!unit) {
        ship = this.ships.find((s) => s.uid === targetUnitOrShipId && s.side === 'PLAYER' && s.hp > 0);
      }
    } else {
      if (this.selectedUnitIds.size === 1) {
        const onlyId = Array.from(this.selectedUnitIds)[0];
        unit = this.units.find((u) => u.uid === onlyId && u.faction === this.playerFaction && !u.isNeutralForeign && u.hp > 0);
      }
      if (!unit && this.selectedShipId) {
        ship = this.ships.find((s) => s.uid === this.selectedShipId && s.side === 'PLAYER' && s.hp > 0);
      }
    }

    if (unit) {
      const mode: 'VEHICLE' | 'HELICOPTER' | 'INFANTRY' = unit.spec.isHelicopter
        ? 'HELICOPTER'
        : unit.spec.isInfantry
          ? 'INFANTRY'
          : 'VEHICLE';
      this.clearSelection();
      this.selectedUnitIds.add(unit.uid);
      unit.visual.selectionRing.visible = true;
      unit.order = 'IDLE';
      unit.targetUnitId = null;
      this.tps = {
        active: true,
        mode,
        entityId: unit.uid,
        entityType: 'UNIT',
        aimYaw: unit.turretYaw || unit.hullYaw,
        aimPitch: -0.06,
        camDist: mode === 'INFANTRY' ? 9 : mode === 'HELICOPTER' ? 18 : 13,
        heliAlt: 13.8,
        marineLocalX: 0,
        marineLocalZ: 0,
        marineLocalY: 0,
        marineVelY: 0,
        marineYaw: 0,
        marineWalkPhase: 0,
        marineAmmo: 40,
        marineCooldown: 0,
        marineRig: null,
        speedKph: 0,
        touchMoveX: 0,
        touchMoveZ: 0,
        touchTurnX: 0,
        touchAscend: 0,
        touchFiring: false,
      };
      this.diveTargetDistance = null;
      this.paused = false;
      tacticalAudio.playOrderAck();
      this.emitHud();
      return true;
    }

    if (ship) {
      this.clearSelection();
      this.selectedShipId = ship.uid;
      ship.selectionRing.visible = true;
      const marineRig = buildMarineThirdPersonRig(this.budgets.shaderQuality === 'fast_lambert');
      marineRig.root.position.set(0, ship.deckY, ship.deckHalfLen * 0.42);
      ship.group.add(marineRig.root);
      this.tps = {
        active: true,
        mode: 'MARINE_DECK',
        entityId: ship.uid,
        entityType: 'SHIP',
        aimYaw: ship.yaw,
        aimPitch: -0.05,
        camDist: 10.5,
        heliAlt: 0,
        marineLocalX: 0,
        marineLocalZ: ship.deckHalfLen * 0.42,
        marineLocalY: 0,
        marineVelY: 0,
        marineYaw: 0,
        marineWalkPhase: 0,
        marineAmmo: 60,
        marineCooldown: 0,
        marineRig,
        speedKph: 0,
        touchMoveX: 0,
        touchMoveZ: 0,
        touchTurnX: 0,
        touchAscend: 0,
        touchFiring: false,
      };
      this.diveTargetDistance = null;
      this.paused = false;
      tacticalAudio.playOrderAck();
      this.emitHud();
      return true;
    }
    return false;
  }

  public exitThirdPerson(silent = false) {
    if (!this.tps) return;
    if (this.tps.marineRig) {
      this.tps.marineRig.root.parent?.remove(this.tps.marineRig.root);
      disposeMarineRig(this.tps.marineRig);
      this.tps.marineRig = null;
    }
    const entityId = this.tps.entityId;
    const entityType = this.tps.entityType;
    this.tps = null;
    if (!silent) {
      if (entityType === 'UNIT') {
        const u = this.unitById.get(entityId);
        if (u) this.camTarget.set(u.x, u.y, u.z);
      } else {
        const s = this.shipById.get(entityId);
        if (s) this.camTarget.set(s.x, 0, s.z);
      }
      this.camDistance = 54;
      this.camPitch = 0.56;
      this.emitHud();
    }
  }

  public toggleWarshipStation() {
    if (!this.tps || this.tps.entityType !== 'SHIP') return;
    if (this.tps.mode === 'MARINE_DECK') {
      this.tps.mode = 'WARSHIP_HELM';
      this.tps.camDist = 26;
      this.tps.aimPitch = -0.14;
      if (this.tps.marineRig) this.tps.marineRig.root.visible = false;
    } else {
      this.tps.mode = 'MARINE_DECK';
      this.tps.camDist = 10.5;
      this.tps.aimPitch = -0.05;
      if (this.tps.marineRig) this.tps.marineRig.root.visible = true;
    }
    tacticalAudio.playOrderAck();
    this.emitHud();
  }

  public setThirdPersonTouchInput(
    moveX: number,
    moveZ: number,
    turnX: number,
    ascend: number,
    firing: boolean,
  ) {
    if (!this.tps) return;
    this.tps.touchMoveX = moveX;
    this.tps.touchMoveZ = moveZ;
    this.tps.touchTurnX = turnX;
    this.tps.touchAscend = ascend;
    this.tps.touchFiring = firing;
  }

  public fireThirdPersonPrimary() {
    this.fireThirdPersonWeapon(false);
  }

  public fireThirdPersonSecondary() {
    this.fireThirdPersonWeapon(true);
  }

  public clearUnitSelection() {
    this.clearSelection();
    this.emitHud();
  }

  private clearSelection() {
    for (const u of this.units) u.visual.selectionRing.visible = false;
    this.selectedUnitIds.clear();
    for (const s of this.ships) s.selectionRing.visible = false;
    this.selectedShipId = null;
  }

  private triggerAlert(msg: string) {
    this.battleAlert = msg;
    this.battleAlertTimer = 3.2;
    this.emitHud();
  }

  // ============== SIMULATION LOOP ==============

  private startLoop() {
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();

      // Adaptive maxFps pacing (e.g. 30 FPS thermal/GPU saver on Galaxy A06 & Potato PCs)
      if (!this.isSoftwareGl && this.perfSettings.maxFps > 0 && this.lastFrameRenderTime > 0) {
        const minFrameMs = 1000 / this.perfSettings.maxFps;
        if (now - this.lastFrameRenderTime < minFrameMs * 0.9) {
          this.frameId = requestAnimationFrame(tick);
          return;
        }
      }
      this.lastFrameRenderTime = now;

      const rawDt = (now - this.lastPerfTime) / 1000;
      this.lastPerfTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.animTime += dt;
      this.fogMat.uniforms.uTime.value = this.animTime;
      this.updateDayNightAtmosphere(dt);
      this.updateCamera(dt);
      this.camera.updateMatrixWorld(true);
      this.syncWorldLabels();

      if (this.phase === 'TITLE') {
        this.titleOrbitAngle += dt * 0.06;
        this.updateSimulation(dt);
      } else if (this.phase === 'PLAYING' && !this.paused && !this.isZoomingOut) {
        this.updateSimulation(dt * this.speed);
      }

      this.updateOrderLines();
      this.updateSupplyRings();
      this.updateLosRing();

      if (this.composer && this.budgets.rtsBloomEnabled) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.12) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      const waitMs = this.perfSettings.maxFps > 0 ? Math.max(20, Math.round(1000 / this.perfSettings.maxFps)) : 45;
      this.frameId = window.setTimeout(cb, waitMs);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateCamera(dt: number) {
    if (this.phase === 'TITLE') {
      const r = 295;
      this.camera.position.set(
        -65 + Math.cos(this.titleOrbitAngle) * r,
        125 + Math.sin(this.titleOrbitAngle * 0.6) * 16,
        -20 + Math.sin(this.titleOrbitAngle) * r * 0.72,
      );
      this.camera.lookAt(-65, 2, -20);
      this.sunLight.position.set(-65 - 280, 195, -20 + 160);
      this.sunLight.target.position.set(-65, 0, -20);
      this.sunLight.target.updateMatrixWorld();
      return;
    }

    if (this.tps?.active) {
      let anchorX = this.camTarget.x;
      let anchorY = this.camTarget.y;
      let anchorZ = this.camTarget.z;
      let lookAheadY = 1.6;
      if (this.tps.entityType === 'UNIT') {
        const u = this.unitById.get(this.tps.entityId);
        if (!u || u.hp <= 0) {
          this.exitThirdPerson();
          return;
        }
        anchorX = u.x;
        anchorZ = u.z;
        anchorY = u.y + (this.tps.mode === 'HELICOPTER' ? this.tps.heliAlt : this.tps.mode === 'INFANTRY' ? 1.8 : 2.3);
        lookAheadY = anchorY - (this.tps.mode === 'HELICOPTER' ? 1.2 : 0.3);
      } else {
        const s = this.shipById.get(this.tps.entityId);
        if (!s || s.hp <= 0) {
          this.exitThirdPerson();
          return;
        }
        if (this.tps.mode === 'MARINE_DECK') {
          const sinY = Math.sin(s.yaw);
          const cosY = Math.cos(s.yaw);
          anchorX = s.x + this.tps.marineLocalZ * sinY + this.tps.marineLocalX * cosY;
          anchorZ = s.z + this.tps.marineLocalZ * cosY - this.tps.marineLocalX * sinY;
          anchorY = s.y + s.deckY + this.tps.marineLocalY + 2.2;
          lookAheadY = anchorY - 0.1;
        } else {
          anchorX = s.x;
          anchorZ = s.z;
          anchorY = s.y + s.deckY + 4.5;
          lookAheadY = anchorY - 0.5;
        }
      }

      const dist = this.tps.camDist;
      const elevOffset = Math.sin(-this.tps.aimPitch) * dist + (this.tps.mode === 'WARSHIP_HELM' ? 7.5 : 3.1);
      const horizBack = Math.cos(this.tps.aimPitch) * dist;
      const desiredCamX = anchorX - Math.sin(this.tps.aimYaw) * horizBack;
      const desiredCamZ = anchorZ - Math.cos(this.tps.aimYaw) * horizBack;
      const groundAtCam = groundHeightAt(desiredCamX, desiredCamZ);
      const desiredCamY = Math.max(groundAtCam + 1.8, anchorY + elevOffset);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredCamX, 18, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredCamY, 18, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredCamZ, 18, dt);

      const lookX = anchorX + Math.sin(this.tps.aimYaw) * 28;
      const lookZ = anchorZ + Math.cos(this.tps.aimYaw) * 28;
      const lookY = lookAheadY + Math.sin(this.tps.aimPitch) * 24;
      this.camTarget.set(anchorX, anchorY, anchorZ);
      this.camera.lookAt(lookX, lookY, lookZ);

      this.sunLight.position.set(
        anchorX + this.sunDirVec.x,
        Math.max(95, Math.abs(this.sunDirVec.y)),
        anchorZ + this.sunDirVec.z,
      );
      this.sunLight.target.position.set(anchorX, anchorY, anchorZ);
      this.sunLight.target.updateMatrixWorld();
      return;
    }

    const panSpeed = (110 + this.camDistance * 1.15) * dt;
    const forwardX = -Math.sin(this.camYaw);
    const forwardZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
      this.camTarget.x += forwardX * panSpeed;
      this.camTarget.z += forwardZ * panSpeed;
    }
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
      this.camTarget.x -= forwardX * panSpeed;
      this.camTarget.z -= forwardZ * panSpeed;
    }
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
      this.camTarget.x -= rightX * panSpeed;
      this.camTarget.z -= rightZ * panSpeed;
    }
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
      this.camTarget.x += rightX * panSpeed;
      this.camTarget.z += rightZ * panSpeed;
    }
    if (this.keysHeld.has('KeyQ')) this.camYaw += 1.45 * dt;
    if (this.keysHeld.has('KeyE')) this.camYaw -= 1.45 * dt;

    if (this.isZoomingOut) {
      this.zoomOutProgress = Math.min(1, this.zoomOutProgress + dt / 0.28);
      this.camDistance = THREE.MathUtils.damp(this.camDistance, 520, 10, dt);
      this.camPitch = THREE.MathUtils.lerp(this.camPitch, 1.32, Math.min(1, dt * 8));
      if (this.zoomOutProgress >= 1) {
        this.finalizeExitToStrategic();
      }
    } else if (this.diveTargetDistance !== null) {
      this.camDistance = THREE.MathUtils.damp(this.camDistance, this.diveTargetDistance, 6.2, dt);
      const t = THREE.MathUtils.clamp((this.camDistance - 26) / (450 - 26), 0, 1);
      this.camPitch = THREE.MathUtils.lerp(0.48, 1.15, t);
      if (Math.abs(this.camDistance - this.diveTargetDistance) < 1.2) {
        this.diveTargetDistance = null;
      }
    }

    this.camTarget.x = THREE.MathUtils.clamp(this.camTarget.x, -MAP_HALF_W, MAP_HALF_W);
    this.camTarget.z = THREE.MathUtils.clamp(this.camTarget.z, -MAP_HALF_H, MAP_HALF_H);
    const groundY = groundHeightAt(this.camTarget.x, this.camTarget.z);
    this.camTarget.y = THREE.MathUtils.damp(this.camTarget.y, groundY, 8, dt);

    const horizDist = Math.cos(this.camPitch) * this.camDistance;
    const vertDist = Math.sin(this.camPitch) * this.camDistance;
    const desiredX = this.camTarget.x + Math.sin(this.camYaw) * horizDist;
    const desiredZ = this.camTarget.z + Math.cos(this.camYaw) * horizDist;
    const desiredY = this.camTarget.y + vertDist;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 16, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 16, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 16, dt);
    this.camera.lookAt(this.camTarget);

    // Keep shadow sun frustum synced with local solar direction & camera target
    this.sunLight.position.set(
      this.camTarget.x + this.sunDirVec.x,
      Math.max(95, Math.abs(this.sunDirVec.y)),
      this.camTarget.z + this.sunDirVec.z,
    );
    this.sunLight.target.position.copy(this.camTarget);
    this.sunLight.target.updateMatrixWorld();
  }

  private gsDaysOffset = 0;

  private updateDayNightAtmosphere(dt: number) {
    if (this.dayNightEnabled && this.phase === 'PLAYING' && !this.paused) {
      this.sunPhase += dt * 0.0042;
      if (this.sunPhase >= 1) {
        this.gsDaysOffset += Math.floor(this.sunPhase);
        this.sunPhase %= 1;
      }
    }
    const sunAngle = this.sunPhase * Math.PI * 2;
    const elev = Math.sin(sunAngle); // +1 noon, -1 midnight
    const azim = Math.cos(sunAngle);
    this.sunDirVec.set(azim * 460, Math.max(55, elev * 340), 210);

    const nightFactor = THREE.MathUtils.clamp((-elev + 0.14) / 0.44, 0, 1);
    const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(elev) / 0.35, 0, 1) * (1 - nightFactor * 0.6);

    if (nightFactor > 0.55) {
      this.sunLight.color.setHex(0x8bb4e8);
      this.sunLight.intensity = 0.58;
      this.hemiLight.color.setHex(0x3a527a);
      this.hemiLight.groundColor.setHex(0x161d24);
      this.hemiLight.intensity = 0.45;
      this.rimLight.intensity = 0.25;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0x10192b);
        this.scene.fog.density = 0.00058;
      }
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(0x0b1220);
      }
    } else if (sunsetFactor > 0.25) {
      this.sunLight.color.setHex(0xffb46b);
      this.sunLight.intensity = THREE.MathUtils.lerp(2.2, 1.35, nightFactor);
      this.hemiLight.color.setHex(0x9fb8d8);
      this.hemiLight.groundColor.setHex(0x3b3526);
      this.hemiLight.intensity = 0.78;
      this.rimLight.intensity = 0.48;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0xd99e72);
        this.scene.fog.density = 0.00048;
      }
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(0xd99e72);
      }
    } else {
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 2.45;
      this.hemiLight.color.setHex(0xa3c4e2);
      this.hemiLight.groundColor.setHex(0x40472f);
      this.hemiLight.intensity = 0.92;
      this.rimLight.intensity = 0.58;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0xcfe0ef);
        this.scene.fog.density = 0.00042;
      }
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(0xcfe0ef);
      }
    }

    this.envHandle.updateEnvironment(
      dt,
      this.animTime,
      this.sunDirVec,
      nightFactor,
      this.strategicCtx ? (x, z) => this.isPointScouted(x, z) : undefined,
    );
  }

  private isPointScouted(x: number, z: number): boolean {
    if (!this.strategicCtx) return true;
    const cellW = (MAP_HALF_W * 2) / GRID_COLS;
    const cellH = (MAP_HALF_H * 2) / GRID_ROWS;
    const c = THREE.MathUtils.clamp(Math.floor((x + MAP_HALF_W) / cellW), 0, GRID_COLS - 1);
    const r = THREE.MathUtils.clamp(Math.floor((z + MAP_HALF_H) / cellH), 0, GRID_ROWS - 1);
    return this.fogFloat[r * GRID_COLS + c] >= 0.4;
  }

  private revealFogAround(x: number, z: number, radius: number) {
    const cellW = (MAP_HALF_W * 2) / GRID_COLS;
    const cellH = (MAP_HALF_H * 2) / GRID_ROWS;
    const minC = Math.max(0, Math.floor((x - radius + MAP_HALF_W) / cellW));
    const maxC = Math.min(GRID_COLS - 1, Math.floor((x + radius + MAP_HALF_W) / cellW));
    const minR = Math.max(0, Math.floor((z - radius + MAP_HALF_H) / cellH));
    const maxR = Math.min(GRID_ROWS - 1, Math.floor((z + radius + MAP_HALF_H) / cellH));
    for (let r = minR; r <= maxR; r++) {
      const cz = -MAP_HALF_H + (r + 0.5) * cellH;
      for (let c = minC; c <= maxC; c++) {
        const cx = -MAP_HALF_W + (c + 0.5) * cellW;
        if (Math.hypot(cx - x, cz - z) <= radius) {
          this.fogFloat[r * GRID_COLS + c] = 1;
        }
      }
    }
  }

  private syncFogTexture() {
    let fogged = 0;
    const total = GRID_COLS * GRID_ROWS;
    for (let r = 0; r < GRID_ROWS; r++) {
      const texRow = GRID_ROWS - 1 - r;
      for (let c = 0; c < GRID_COLS; c++) {
        const i = r * GRID_COLS + c;
        const sc = this.fogFloat[i];
        this.fogUint[i] = sc >= 0.4 ? 1 : 0;
        if (sc < 0.4) fogged++;
        const vByte = Math.round(THREE.MathUtils.clamp(sc, 0, 1) * 255);
        const ti = (texRow * GRID_COLS + c) * 4;
        this.fogTexData[ti] = vByte;
        this.fogTexData[ti + 1] = vByte;
        this.fogTexData[ti + 2] = vByte;
        this.fogTexData[ti + 3] = 255;
      }
    }
    this.fogCoveragePct = Math.round((fogged / total) * 100);
    this.fogTex.needsUpdate = true;
  }

  private updateTerritoryGrid(dt: number) {
    const cellW = (MAP_HALF_W * 2) / GRID_COLS;
    const cellH = (MAP_HALF_H * 2) / GRID_ROWS;

    // Ground units project frontline land capture (only active combatants, not neutral foreign peacetime garrisons)
    for (const u of this.units) {
      if (u.hp <= 0 || u.spec.isHelicopter || u.isNeutralForeign) continue;
      const radius = u.spec.isCommand ? 105 : u.spec.isSupply ? 48 : 74;
      const power = (u.spec.isCommand ? 85 : 44) * (u.faction === 'NATO' ? 1 : -1) * dt;

      const minC = Math.max(0, Math.floor((u.x - radius + MAP_HALF_W) / cellW));
      const maxC = Math.min(GRID_COLS - 1, Math.floor((u.x + radius + MAP_HALF_W) / cellW));
      const minR = Math.max(0, Math.floor((u.z - radius + MAP_HALF_H) / cellH));
      const maxR = Math.min(GRID_ROWS - 1, Math.floor((u.z + radius + MAP_HALF_H) / cellH));

      for (let r = minR; r <= maxR; r++) {
        const cz = -MAP_HALF_H + (r + 0.5) * cellH;
        for (let c = minC; c <= maxC; c++) {
          const cx = -MAP_HALF_W + (c + 0.5) * cellW;
          const d = Math.hypot(cx - u.x, cz - u.z);
          if (d <= radius) {
            const idx = r * GRID_COLS + c;
            const falloff = 1 - (d / radius) * 0.45;
            this.territoryFloat[idx] = THREE.MathUtils.clamp(
              this.territoryFloat[idx] + power * falloff,
              -100,
              100,
            );
          }
        }
      }
    }

    // Owned Strategic Hubs anchor their local grid cells
    for (const sec of this.sectors) {
      if (sec.owner === 'NEUTRAL') continue;
      const col = Math.floor((sec.x + MAP_HALF_W) / cellW);
      const row = Math.floor((sec.z + MAP_HALF_H) / cellH);
      const val = (sec.owner === 'NATO' ? 28 : -28) * dt;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = row + dr;
          const cc = col + dc;
          if (rr >= 0 && rr < GRID_ROWS && cc >= 0 && cc < GRID_COLS) {
            const idx = rr * GRID_COLS + cc;
            this.territoryFloat[idx] = THREE.MathUtils.clamp(
              this.territoryFloat[idx] + val,
              -100,
              100,
            );
          }
        }
      }
    }

    this.territorySyncAccum += dt;
    if (this.territorySyncAccum >= 0.45) {
      this.territorySyncAccum = 0;
      this.syncTerritoryTextureAndSupply();
    }
  }

  private syncTerritoryTextureAndSupply() {
    let natoCount = 0;
    let pactCount = 0;
    const total = GRID_COLS * GRID_ROWS;

    for (let r = 0; r < GRID_ROWS; r++) {
      const texRow = GRID_ROWS - 1 - r;
      for (let c = 0; c < GRID_COLS; c++) {
        const i = r * GRID_COLS + c;
        const v = this.territoryFloat[i];
        if (v >= 28) {
          this.territoryGrid[i] = 1;
          natoCount++;
        } else if (v <= -28) {
          this.territoryGrid[i] = -1;
          pactCount++;
        } else {
          this.territoryGrid[i] = 0;
        }

        // Paint DataTexture RGBA (row-flipped to match PlaneGeometry UV orientation)
        const ti = (texRow * GRID_COLS + c) * 4;
        if (this.territoryGrid[i] === 1) {
          this.territoryTexData[ti] = 0;
          this.territoryTexData[ti + 1] = 0;
          this.territoryTexData[ti + 2] = 255;
          this.territoryTexData[ti + 3] = 255;
        } else if (this.territoryGrid[i] === -1) {
          this.territoryTexData[ti] = 255;
          this.territoryTexData[ti + 1] = 0;
          this.territoryTexData[ti + 2] = 0;
          this.territoryTexData[ti + 3] = 255;
        } else {
          this.territoryTexData[ti] = 0;
          this.territoryTexData[ti + 1] = 0;
          this.territoryTexData[ti + 2] = 0;
          this.territoryTexData[ti + 3] = 0;
        }
      }
    }

    this.natoLandPct = Math.round((natoCount / total) * 100);
    this.pactLandPct = Math.round((pactCount / total) * 100);
    this.territoryTex.needsUpdate = true;

    // BFS Supply-Line Connectivity from all outer map edges owned by each side (supports E-W, N-S, and diagonal borders)
    this.natoSuppliedCells.fill(0);
    this.pactSuppliedCells.fill(0);

    const runSupplyBfs = (factionSign: 1 | -1, outArr: Uint8Array) => {
      const queue: number[] = [];
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          if (r !== 0 && r !== GRID_ROWS - 1 && c !== 0 && c !== GRID_COLS - 1) continue;
          const idx = r * GRID_COLS + c;
          if (this.territoryGrid[idx] === factionSign) {
            outArr[idx] = 1;
            queue.push(idx);
          }
        }
      }
      // Fallback if territory sits strictly inside map (seed owned sectors)
      if (queue.length === 0) {
        const cw = (MAP_HALF_W * 2) / GRID_COLS;
        const ch = (MAP_HALF_H * 2) / GRID_ROWS;
        for (const sec of this.sectors) {
          if ((sec.owner === 'NATO' ? 1 : sec.owner === 'PACT' ? -1 : 0) !== factionSign) continue;
          const cc = THREE.MathUtils.clamp(Math.floor((sec.x + MAP_HALF_W) / cw), 0, GRID_COLS - 1);
          const rr = THREE.MathUtils.clamp(Math.floor((sec.z + MAP_HALF_H) / ch), 0, GRID_ROWS - 1);
          const idx = rr * GRID_COLS + cc;
          if (outArr[idx] === 0) {
            outArr[idx] = 1;
            queue.push(idx);
          }
        }
      }

      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        const r = Math.floor(cur / GRID_COLS);
        const c = cur % GRID_COLS;
        const neighbors = [
          r > 0 ? cur - GRID_COLS : -1,
          r < GRID_ROWS - 1 ? cur + GRID_COLS : -1,
          c > 0 ? cur - 1 : -1,
          c < GRID_COLS - 1 ? cur + 1 : -1,
        ];
        for (const nb of neighbors) {
          if (nb >= 0 && outArr[nb] === 0 && this.territoryGrid[nb] === factionSign) {
            outArr[nb] = 1;
            queue.push(nb);
          }
        }
      }
    };

    runSupplyBfs(1, this.natoSuppliedCells);
    runSupplyBfs(-1, this.pactSuppliedCells);
  }

  private updateSimulation(dt: number) {
    this.matchTime += dt;
    if (this.battleAlertTimer > 0) {
      this.battleAlertTimer -= dt;
      if (this.battleAlertTimer <= 0) this.battleAlert = null;
    }

    // 1. Strategic Hubs + Grand-Strategy Territory Grid
    this.updateTerritoryGrid(dt);

    let playerSectorIncome = 0;
    let aiSectorIncome = 0;
    let natoSectorsCount = 0;
    let pactSectorsCount = 0;

    for (let i = 0; i < this.sectors.length; i++) {
      const sec = this.sectors[i];
      let natoCmd = 0;
      let pactCmd = 0;
      let natoCombat = 0;
      let pactCombat = 0;

      for (const u of this.units) {
        if (u.hp <= 0 || u.spec.isHelicopter) continue;
        const d = Math.hypot(u.x - sec.x, u.z - sec.z);
        if (d <= sec.radius) {
          if (u.spec.isCommand) {
            if (u.faction === 'NATO') natoCmd++;
            else pactCmd++;
          } else if (!u.spec.isSupply) {
            if (u.faction === 'NATO') natoCombat++;
            else pactCombat++;
          }
        }
      }

      let deltaCap = 0;
      if (natoCmd > 0 && pactCmd === 0) {
        deltaCap = 24 * dt;
        sec.contesting = 'NATO';
      } else if (pactCmd > 0 && natoCmd === 0) {
        deltaCap = -24 * dt;
        sec.contesting = 'PACT';
      } else if (natoCmd > 0 && pactCmd > 0) {
        sec.contesting = 'CONTESTED';
      } else if (natoCombat > 0 && pactCombat === 0 && sec.owner !== 'NATO') {
        deltaCap = 9 * dt;
        sec.contesting = 'NATO';
      } else if (pactCombat > 0 && natoCombat === 0 && sec.owner !== 'PACT') {
        deltaCap = -9 * dt;
        sec.contesting = 'PACT';
      } else if (natoCombat > 0 && pactCombat > 0) {
        sec.contesting = 'CONTESTED';
      } else {
        sec.contesting = 'NONE';
      }

      if (deltaCap !== 0) {
        const prevOwner = sec.owner;
        sec.captureProgress = THREE.MathUtils.clamp(sec.captureProgress + deltaCap, -100, 100);
        if (sec.captureProgress >= 100) sec.owner = 'NATO';
        else if (sec.captureProgress <= -100) sec.owner = 'PACT';
        else if (Math.abs(sec.captureProgress) < 25) sec.owner = 'NEUTRAL';

        if (prevOwner !== sec.owner && this.phase === 'PLAYING') {
          if (sec.owner === this.playerFaction) {
            this.triggerAlert(`${sec.name.toUpperCase()} secured — Frontline advancing`);
            tacticalAudio.playSectorFlip(true);
          } else if (sec.owner !== 'NEUTRAL') {
            this.triggerAlert(`${sec.name.toUpperCase()} captured by enemy`);
            tacticalAudio.playSectorFlip(false);
          }
        }
      }

      if (sec.owner === 'NATO') {
        natoSectorsCount++;
        if (this.playerFaction === 'NATO') playerSectorIncome += sec.incomeRate;
        else aiSectorIncome += sec.incomeRate;
      } else if (sec.owner === 'PACT') {
        pactSectorsCount++;
        if (this.playerFaction === 'PACT') playerSectorIncome += sec.incomeRate;
        else aiSectorIncome += sec.incomeRate;
      }
    }
    this.updateSectorColors();

    // CP Income scales with BOTH Strategic Hubs & Grand-Strategy Land %!
    const playerLandBonus = (this.playerFaction === 'NATO' ? this.natoLandPct : this.pactLandPct) * 0.04;
    const aiLandBonus = (this.playerFaction === 'NATO' ? this.pactLandPct : this.natoLandPct) * 0.04;
    const playerRatePerSec = 4.5 + playerSectorIncome * 2.1 + playerLandBonus;
    const aiRatePerSec = 4.5 + aiSectorIncome * 2.1 + aiLandBonus;
    this.playerCp = Math.min(2500, this.playerCp + playerRatePerSec * dt);
    this.aiCp = Math.min(2500, this.aiCp + aiRatePerSec * dt);
    this.playerIncomePerMin = Math.round(playerRatePerSec * 60);

    // Victory Points tick ONLY during active war (skip during peacetime garrison mode)
    const isPeacetime = Boolean(this.strategicCtx && !this.strategicCtx.isAtWar);
    if (this.phase === 'PLAYING' && !isPeacetime) {
      if (natoSectorsCount > pactSectorsCount) {
        this.natoScore += (natoSectorsCount - pactSectorsCount) * 2.2 * dt;
      } else if (pactSectorsCount > natoSectorsCount) {
        this.pactScore += (pactSectorsCount - natoSectorsCount) * 2.2 * dt;
      }
      if (this.natoLandPct > this.pactLandPct + 8) this.natoScore += 1.4 * dt;
      else if (this.pactLandPct > this.natoLandPct + 8) this.pactScore += 1.4 * dt;

      if (this.natoScore >= this.targetScore || this.pactScore >= this.targetScore) {
        const natoWon = this.natoScore >= this.pactScore;
        this.phase =
          (natoWon && this.playerFaction === 'NATO') || (!natoWon && this.playerFaction === 'PACT')
            ? 'VICTORY'
            : 'DEFEAT';
        this.emitHud();
        return;
      }
    }

    // 2. Smoke Clouds decay
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const sc = this.smokeClouds[i];
      sc.life -= dt;
      sc.group.rotation.y += dt * 0.25;
      if (sc.life <= 0) {
        this.scene.remove(sc.group);
        this.smokeClouds.splice(i, 1);
      }
    }

    // 3. Rebuild zero-GC spatial hash & run throttled Spotting / LOS
    this.rebuildUnitSpatialGrid();
    this.spottingAccum += dt;
    if (this.spottingAccum >= 0.12) {
      this.spottingAccum = 0;
      this.updateSpotting();
    }

    // 3b. Direct Third-Person Control Step (Ground Vehicles, Helicopters, Infantry, Warship Marine & Helm)
    if (this.tps?.active) {
      this.updateThirdPersonControl(dt);
    }

    // 4. Units Update (Supply-Line Check, Morale, Solid Collision Movement, Combat)
    const cellW = (MAP_HALF_W * 2) / GRID_COLS;
    const cellH = (MAP_HALF_H * 2) / GRID_ROWS;

    for (const u of this.units) {
      if (u.hp <= 0) continue;
      const isTpsControlled = this.tps?.active && this.tps.entityType === 'UNIT' && this.tps.entityId === u.uid;

      u.primaryCooldown = Math.max(0, u.primaryCooldown - dt);
      u.secondaryCooldown = Math.max(0, u.secondaryCooldown - dt);
      u.smokeCooldown = Math.max(0, u.smokeCooldown - dt);
      u.revealedTimer = Math.max(0, u.revealedTimer - dt);
      u.recoil = THREE.MathUtils.damp(u.recoil, 0, 16, dt);

      if (u.visual.rotorPivot) u.visual.rotorPivot.rotation.y += dt * 28;
      if (u.visual.tailRotorPivot) u.visual.tailRotorPivot.rotation.x += dt * 34;

      // Supply-Line Cutoff Check
      const col = THREE.MathUtils.clamp(Math.floor((u.x + MAP_HALF_W) / cellW), 0, GRID_COLS - 1);
      const row = THREE.MathUtils.clamp(Math.floor((u.z + MAP_HALF_H) / cellH), 0, GRID_ROWS - 1);
      const gIdx = row * GRID_COLS + col;
      if (u.spec.isHelicopter) {
        u.supplyCut = false;
      } else if (u.faction === 'NATO') {
        u.supplyCut = this.territoryGrid[gIdx] === -1 || (this.territoryGrid[gIdx] === 1 && this.natoSuppliedCells[gIdx] === 0);
      } else {
        u.supplyCut = this.territoryGrid[gIdx] === 1 || (this.territoryGrid[gIdx] === -1 && this.pactSuppliedCells[gIdx] === 0);
      }

      // Command morale boost via spatial grid (2-cell radius = ~110m)
      let nearCmd = false;
      const uc = this.spatialCol(u.x);
      const ur = this.spatialRow(u.z);
      for (let rr = Math.max(0, ur - 2); rr <= Math.min(this.spatialRows - 1, ur + 2) && !nearCmd; rr++) {
        for (let cc = Math.max(0, uc - 2); cc <= Math.min(this.spatialCols - 1, uc + 2) && !nearCmd; cc++) {
          const bucket = this.unitSpatialGrid[rr * this.spatialCols + cc];
          for (let k = 0; k < bucket.length; k++) {
            const other = bucket[k];
            if (other.faction === u.faction && other.spec.isCommand && other.hp > 0) {
              const dx = other.x - u.x;
              const dz = other.z - u.z;
              if (dx * dx + dz * dz < 68 * 68) {
                nearCmd = true;
                break;
              }
            }
          }
        }
      }
      const supplyFactor = u.supplyCut ? 0.35 : 1.0;
      u.morale = Math.min(100, u.morale + (nearCmd ? 11.5 : 5.0) * supplyFactor * dt);
      const cohesion = getCohesion(u.morale);

      // Supply Truck Aura via spatial grid (1-cell radius = ~55m)
      if (u.spec.isSupply && u.ammo > 0) {
        for (let rr = Math.max(0, ur - 1); rr <= Math.min(this.spatialRows - 1, ur + 1); rr++) {
          for (let cc = Math.max(0, uc - 1); cc <= Math.min(this.spatialCols - 1, uc + 1); cc++) {
            const bucket = this.unitSpatialGrid[rr * this.spatialCols + cc];
            for (let k = 0; k < bucket.length; k++) {
              const ally = bucket[k];
              if (ally.faction !== u.faction || ally.uid === u.uid || ally.hp <= 0) continue;
              const dx = ally.x - u.x;
              const dz = ally.z - u.z;
              if (dx * dx + dz * dz <= 44 * 44) {
                if (ally.hp < ally.spec.maxHp) {
                  ally.hp = Math.min(ally.spec.maxHp, ally.hp + 13 * dt);
                  u.ammo = Math.max(0, u.ammo - 1.1 * dt);
                }
                if (ally.ammo < ally.spec.maxAmmo) {
                  const need = Math.min(4.5 * dt, ally.spec.maxAmmo - ally.ammo, u.ammo);
                  ally.ammo += need;
                  u.ammo -= need;
                }
              }
            }
          }
        }
      }

      if (!isTpsControlled) {
        if (cohesion === 'ROUTED' && u.order !== 'REVERSE') {
          const homeX = this.strategicCtx
            ? u.faction === this.playerFaction
              ? this.strategicCtx.playerSpawnAnchor.edgeX
              : this.strategicCtx.enemySpawnAnchor.edgeX
            : u.faction === 'NATO'
              ? -640
              : 640;
          const homeZ = this.strategicCtx
            ? u.faction === this.playerFaction
              ? this.strategicCtx.playerSpawnAnchor.edgeZ
              : this.strategicCtx.enemySpawnAnchor.edgeZ
            : u.z;
          this.moveUnitToward(u, homeX, homeZ, dt, 1.1, false);
        } else {
          this.updateUnitMovement(u, cohesion, dt);
        }
      }

      // Solid Building & Ground Unit Separation
      if (!u.spec.isHelicopter) {
        const unitRad = u.spec.isInfantry ? 1.4 : u.spec.category === 'TNK' ? 2.8 : 2.3;
        const colRes = resolveBuildingCollision(u.x, u.z, unitRad);
        u.x = colRes.x;
        u.z = colRes.z;
      }

      const terr = getTerrainAt(u.x, u.z);
      u.cover = terr.surface;
      u.y = groundHeightAt(u.x, u.z);
      const extraHeliY = isTpsControlled && u.spec.isHelicopter ? (this.tps!.heliAlt - 13.8) : 0;
      u.visual.root.position.set(u.x, u.y + extraHeliY, u.z);
      u.visual.root.rotation.y = u.hullYaw;
      if (u.visual.barrelPivot) {
        u.visual.barrelPivot.position.z = (u.spec.category === 'TNK' ? 1.7 : 1.15) - u.recoil;
      }

      if (this.phase === 'TITLE' || (u.faction === this.playerFaction && !u.isNeutralForeign)) {
        u.visual.root.visible = true;
      } else {
        u.visual.root.visible = u.spottedByPlayer || u.revealedTimer > 0;
      }

      if (!isTpsControlled && cohesion !== 'ROUTED' && !u.isNeutralForeign) {
        this.updateUnitCombat(u, cohesion, dt);
      }
    }

    // 4b. Live Naval Fleets & Coastal Combat Update
    this.updateShips(dt);

    // Soft Ground Unit-to-Unit Separation via Spatial Hash (O(N) even on 300+ unit battles)
    for (let i = 0; i < this.units.length; i++) {
      const a = this.units[i];
      if (a.hp <= 0 || a.spec.isHelicopter) continue;
      const ac = this.spatialCol(a.x);
      const ar = this.spatialRow(a.z);
      for (let rr = Math.max(0, ar - 1); rr <= Math.min(this.spatialRows - 1, ar + 1); rr++) {
        for (let cc = Math.max(0, ac - 1); cc <= Math.min(this.spatialCols - 1, ac + 1); cc++) {
          const bucket = this.unitSpatialGrid[rr * this.spatialCols + cc];
          for (let k = 0; k < bucket.length; k++) {
            const b = bucket[k];
            if (b === a || b.hp <= 0 || b.spec.isHelicopter || b.uid <= a.uid) continue;
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const minDist = a.spec.isInfantry && b.spec.isInfantry ? 3.2 : 5.4;
            const distSq = dx * dx + dz * dz;
            if (distSq > 0.0001 && distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq);
              const push = (minDist - dist) * 0.35;
              const nx = dx / dist;
              const nz = dz / dist;
              a.x -= nx * push;
              a.z -= nz * push;
              b.x += nx * push;
              b.z += nz * push;
            }
          }
        }
      }
    }

    // 5. Cleanup dead units
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.hp <= 0) {
        this.spawnExplosion(u.x, u.y + (u.spec.isHelicopter ? 12.5 : 1.6), u.z, true);
        tacticalAudio.playExplosion(true);
        this.scene.remove(u.visual.root);
        this.selectedUnitIds.delete(u.uid);
        this.unitById.delete(u.uid);
        if (this.phase === 'PLAYING') {
          if (u.faction === this.playerFaction) this.stats.unitsLost++;
          else this.stats.enemyDestroyed++;
        }
        this.units.splice(i, 1);
      }
    }

    this.updateProjectiles(dt);
    this.updateParticles(dt);

    if (
      (this.phase === 'PLAYING' || this.phase === 'TITLE') &&
      (!this.strategicCtx || this.strategicCtx.isAtWar)
    ) {
      this.aiThinkTimer -= dt;
      if (this.aiThinkTimer <= 0) {
        this.aiThinkTimer = this.phase === 'TITLE' ? 4.2 : 3.2;
        this.runAiCommander();
      }
    }
  }

  private spatialCol(x: number): number {
    return THREE.MathUtils.clamp(Math.floor((x + MAP_HALF_W) / this.spatialCellSize) + 1, 0, this.spatialCols - 1);
  }

  private spatialRow(z: number): number {
    return THREE.MathUtils.clamp(Math.floor((z + MAP_HALF_H) / this.spatialCellSize) + 1, 0, this.spatialRows - 1);
  }

  private rebuildUnitSpatialGrid() {
    for (let i = 0; i < this.unitSpatialGrid.length; i++) {
      this.unitSpatialGrid[i].length = 0;
    }
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.hp <= 0) continue;
      const c = this.spatialCol(u.x);
      const r = this.spatialRow(u.z);
      this.unitSpatialGrid[r * this.spatialCols + c].push(u);
    }
  }

  private updateSpotting() {
    let anyRevealed = false;
    for (const u of this.units) {
      if (u.isNeutralForeign) {
        u.spottedByPlayer = this.isPointScouted(u.x, u.z);
        u.spottedByAi = false;
        continue;
      }
      u.spottedByPlayer = u.faction === this.playerFaction;
      u.spottedByAi = u.faction !== this.playerFaction;
      if (u.hp > 0 && u.faction === this.playerFaction && this.strategicCtx) {
        this.revealFogAround(u.x, u.z, u.spec.optics * 1.1);
        anyRevealed = true;
      }
    }

    for (const target of this.units) {
      if (target.hp <= 0 || target.isNeutralForeign) continue;
      const targetTerrain = getTerrainAt(target.x, target.z);
      const totalStealth = Math.min(0.88, target.spec.stealth * 0.5 + targetTerrain.stealthBonus);
      const scoutedAtTarget = this.isPointScouted(target.x, target.z);

      const tc = this.spatialCol(target.x);
      const tr = this.spatialRow(target.z);
      const cellSpan = 3; // 3*55 = 165m covers max unit optics cleanly
      let spotted = false;

      for (let rr = Math.max(0, tr - cellSpan); rr <= Math.min(this.spatialRows - 1, tr + cellSpan) && !spotted; rr++) {
        for (let cc = Math.max(0, tc - cellSpan); cc <= Math.min(this.spatialCols - 1, tc + cellSpan) && !spotted; cc++) {
          const bucket = this.unitSpatialGrid[rr * this.spatialCols + cc];
          for (let k = 0; k < bucket.length; k++) {
            const viewer = bucket[k];
            if (viewer.hp <= 0 || viewer.isNeutralForeign || viewer.faction === target.faction) continue;
            const dx = target.x - viewer.x;
            const dz = target.z - viewer.z;
            const maxSpotDist =
              target.revealedTimer > 0
                ? viewer.spec.optics * 1.45
                : viewer.spec.optics * (1 - totalStealth * 0.55);

            if (dx * dx + dz * dz <= maxSpotDist * maxSpotDist) {
              if (
                !this.isBlockedBySmoke(viewer.x, viewer.z, target.x, target.z) &&
                hasLineOfSight(
                  viewer.x,
                  viewer.z,
                  target.x,
                  target.z,
                  Boolean(viewer.spec.isHelicopter),
                  Boolean(target.spec.isHelicopter),
                )
              ) {
                if (viewer.faction === this.playerFaction) {
                  target.spottedByPlayer = true;
                  this.revealFogAround(target.x, target.z, 35);
                } else {
                  target.spottedByAi = true;
                }
                spotted = true;
                break;
              }
            }
          }
        }
      }

      if (target.faction !== this.playerFaction && !scoutedAtTarget && !target.spottedByPlayer) {
        target.revealedTimer = 0;
      }
    }

    if (anyRevealed) {
      this.fogSyncAccum += 0.12;
      if (this.fogSyncAccum >= 0.25) {
        this.fogSyncAccum = 0;
        this.syncFogTexture();
      }
    }
  }

  private isBlockedBySmoke(x1: number, z1: number, x2: number, z2: number): boolean {
    for (const sc of this.smokeClouds) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 0.01) continue;
      const t = THREE.MathUtils.clamp(((sc.x - x1) * dx + (sc.z - z1) * dz) / lenSq, 0, 1);
      const cx = x1 + t * dx;
      const cz = z1 + t * dz;
      if (Math.hypot(cx - sc.x, cz - sc.z) <= sc.radius) return true;
    }
    return false;
  }

  private updateUnitMovement(u: SimUnit, cohesion: CohesionState, dt: number) {
    if (u.order === 'IDLE' || u.order === 'FIRE_POS') return;

    let destX = u.targetX;
    let destZ = u.targetZ;

    if (u.order === 'ATTACK_TARGET' && u.targetUnitId) {
      const tgt = this.unitById.get(u.targetUnitId);
      if (!tgt || tgt.hp <= 0) {
        u.order = 'IDLE';
        u.targetUnitId = null;
        return;
      }
      const dist = Math.hypot(tgt.x - u.x, tgt.z - u.z);
      const maxRange = u.spec.primaryWeapon?.range ?? 55;
      if (dist <= maxRange * 0.85 && this.canHitTarget(u, tgt)) {
        return;
      }
      destX = tgt.x;
      destZ = tgt.z;
    }

    if (u.order === 'ATTACK_MOVE') {
      const enemy = this.findBestTarget(u);
      if (enemy) return;
    }

    const speedMod = cohesion === 'PINNED' ? 0.5 : cohesion === 'SHAKEN' ? 0.85 : 1.0;
    const isReverse = u.order === 'REVERSE';
    const isFast = u.order === 'FAST_MOVE';
    const arrived = this.moveUnitToward(u, destX, destZ, dt, speedMod * (isFast ? 1.15 : 1.0), isReverse);
    if (arrived) u.order = 'IDLE';
  }

  private moveUnitToward(
    u: SimUnit,
    destX: number,
    destZ: number,
    dt: number,
    mult: number,
    isReverse: boolean,
  ): boolean {
    const dx = destX - u.x;
    const dz = destZ - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.2) return true;

    const terr = getTerrainAt(u.x, u.z);
    let surfaceMult =
      terr.surface === 'ROAD' || terr.surface === 'BRIDGE' || terr.surface === 'AIRFIELD'
        ? u.spec.roadMult
        : terr.speedMult;
    if (u.spec.isHelicopter) surfaceMult = 1.0;

    let stepAngle = Math.atan2(dx, dz);
    const stepSpeed = u.spec.speed * surfaceMult * mult * (isReverse ? 0.6 : 1.0);
    const candX = u.x + Math.sin(stepAngle) * stepSpeed * dt;
    const candZ = u.z + Math.cos(stepAngle) * stepSpeed * dt;

    // River bridge routing for ground forces
    if (!u.spec.isHelicopter && isInRiverWater(candX, candZ) && !isOnBridge(candX, candZ)) {
      let bestBz = 0;
      let bestD = Infinity;
      for (const bz of BRIDGE_ZS) {
        const bd = Math.abs(u.z - bz);
        if (bd < bestD) {
          bestD = bd;
          bestBz = bz;
        }
      }
      const bx = riverCenterX(bestBz);
      stepAngle = Math.atan2(bx - u.x, bestBz - u.z);
    }

    const nextX = THREE.MathUtils.clamp(
      u.x + Math.sin(stepAngle) * stepSpeed * dt,
      -MAP_HALF_W + 4,
      MAP_HALF_W - 4,
    );
    const nextZ = THREE.MathUtils.clamp(
      u.z + Math.cos(stepAngle) * stepSpeed * dt,
      -MAP_HALF_H + 4,
      MAP_HALF_H - 4,
    );

    if (!u.spec.isHelicopter) {
      if (isInSeaWater(nextX, nextZ)) {
        return true;
      }
      const unitRad = u.spec.isInfantry ? 1.4 : u.spec.category === 'TNK' ? 2.8 : 2.3;
      const col = resolveBuildingCollision(nextX, nextZ, unitRad);
      u.x = col.x;
      u.z = col.z;
    } else {
      u.x = nextX;
      u.z = nextZ;
    }

    const desiredYaw = isReverse ? stepAngle + Math.PI : stepAngle;
    u.hullYaw = lerpAngle(u.hullYaw, desiredYaw, Math.min(1, dt * 6.5));
    if (!u.targetUnitId) {
      u.turretYaw = lerpAngle(u.turretYaw, desiredYaw, Math.min(1, dt * 4.5));
    }
    return false;
  }

  private findBestTarget(u: SimUnit): SimUnit | null {
    if (u.holdFire || u.ammo <= 0 || u.spec.isArtillery) return null;
    const maxR = Math.max(u.spec.primaryWeapon?.range ?? 0, u.spec.secondaryWeapon?.range ?? 0);
    if (maxR <= 0) return null;
    const maxRSq = maxR * maxR;
    const span = Math.ceil(maxR / this.spatialCellSize) + 1;
    const uc = this.spatialCol(u.x);
    const ur = this.spatialRow(u.z);
    let best: SimUnit | null = null;
    let bestScore = -1;

    for (let rr = Math.max(0, ur - span); rr <= Math.min(this.spatialRows - 1, ur + span); rr++) {
      for (let cc = Math.max(0, uc - span); cc <= Math.min(this.spatialCols - 1, uc + span); cc++) {
        const bucket = this.unitSpatialGrid[rr * this.spatialCols + cc];
        for (let k = 0; k < bucket.length; k++) {
          const enemy = bucket[k];
          if (enemy.faction === u.faction || enemy.hp <= 0 || enemy.isNeutralForeign) continue;
          const isSpotted =
            this.phase === 'TITLE' ||
            (u.faction === this.playerFaction ? enemy.spottedByPlayer : enemy.spottedByAi);
          if (!isSpotted) continue;

          const dx = enemy.x - u.x;
          const dz = enemy.z - u.z;
          const distSq = dx * dx + dz * dz;
          if (distSq > maxRSq) continue;
          if (!this.canHitTarget(u, enemy)) continue;

          const dist = Math.sqrt(distSq);
          const score = 240 - dist + (enemy.spec.isCommand ? 45 : 0) + (enemy.spec.category === 'TNK' ? 22 : 0);
          if (score > bestScore) {
            bestScore = score;
            best = enemy;
          }
        }
      }
    }
    return best;
  }

  private canHitTarget(u: SimUnit, target: SimUnit): boolean {
    if (this.isBlockedBySmoke(u.x, u.z, target.x, target.z)) return false;
    return hasLineOfSight(
      u.x,
      u.z,
      target.x,
      target.z,
      Boolean(u.spec.isHelicopter),
      Boolean(target.spec.isHelicopter),
    );
  }

  private updateUnitCombat(u: SimUnit, cohesion: CohesionState, dt: number) {
    if (u.spec.isArtillery) {
      if (u.salvoRemaining > 0) {
        u.salvoTimer -= dt;
        if (u.salvoTimer <= 0 && u.ammo >= 1) {
          u.salvoRemaining--;
          u.salvoTimer = 0.72;
          u.ammo = Math.max(0, u.ammo - 1);
          const spreadX = (Math.random() - 0.5) * 16;
          const spreadZ = (Math.random() - 0.5) * 16;
          this.fireProjectile(u, null, u.salvoTargetX + spreadX, u.salvoTargetZ + spreadZ, u.spec.primaryWeapon!);
          if (u.salvoRemaining === 0 && u.order === 'FIRE_POS') u.order = 'IDLE';
        }
        return;
      }

      if (u.order === 'FIRE_POS' && u.primaryCooldown <= 0 && u.ammo >= 3 && u.spec.primaryWeapon) {
        const dist = Math.hypot(u.targetX - u.x, u.targetZ - u.z);
        if (dist <= u.spec.primaryWeapon.range && dist >= 32) {
          u.turretYaw = Math.atan2(u.targetX - u.x, u.targetZ - u.z);
          if (u.visual.turretPivot) u.visual.turretPivot.rotation.y = u.turretYaw - u.hullYaw;
          u.salvoRemaining = u.spec.primaryWeapon.salvoCount ?? 3;
          u.salvoTimer = 0.05;
          u.salvoTargetX = u.targetX;
          u.salvoTargetZ = u.targetZ;
          u.primaryCooldown = u.spec.primaryWeapon.reloadTime;
        }
      }
      return;
    }

    if (u.holdFire || u.ammo <= 0) return;

    let target: SimUnit | null = null;
    if (u.targetUnitId) {
      const explicit = this.unitById.get(u.targetUnitId);
      if (explicit && explicit.hp > 0 && this.canHitTarget(u, explicit)) target = explicit;
    }
    if (!target) target = this.findBestTarget(u);
    if (!target) return;

    const dist = Math.hypot(target.x - u.x, target.z - u.z);
    const aimAngle = Math.atan2(target.x - u.x, target.z - u.z);
    u.turretYaw = lerpAngle(u.turretYaw, aimAngle, Math.min(1, dt * 8));
    if (u.visual.turretPivot) u.visual.turretPivot.rotation.y = u.turretYaw - u.hullYaw;

    const reloadMult = cohesion === 'PINNED' ? 2.1 : cohesion === 'SHAKEN' ? 1.35 : 1.0;
    const w1 = u.spec.primaryWeapon;
    const w2 = u.spec.secondaryWeapon;

    const tryFire = (w: WeaponSpec, isPrimary: boolean) => {
      const cd = isPrimary ? u.primaryCooldown : u.secondaryCooldown;
      if (cd > 0 || dist > w.range) return false;
      if (target!.spec.isHelicopter && !w.canTargetHeli) return false;
      if (!target!.spec.isHelicopter && w.canTargetGround === false) return false;
      const ammoNeed = w.ammoCost ?? 1;
      if (u.ammo < ammoNeed) return false;

      u.ammo -= ammoNeed;
      if (isPrimary) u.primaryCooldown = w.reloadTime * reloadMult;
      else u.secondaryCooldown = w.reloadTime * reloadMult;

      this.fireProjectile(u, target!, target!.x, target!.z, w);
      return true;
    };

    if (w2 && target.spec.armorFront >= 3 && w2.ap >= 12) {
      if (!tryFire(w2, false) && w1) tryFire(w1, true);
    } else {
      if (w1) tryFire(w1, true);
      if (w2) tryFire(w2, false);
    }
  }

  private updateThirdPersonControl(dt: number) {
    const tps = this.tps;
    if (!tps || !tps.active) return;

    const turnKey =
      (this.keysHeld.has('KeyQ') ? 1 : 0) - (this.keysHeld.has('KeyE') ? 1 : 0) - tps.touchTurnX;
    if (tps.mode !== 'MARINE_DECK') {
      tps.aimYaw += turnKey * 1.9 * dt;
    } else if (Math.abs(turnKey) > 0.01) {
      tps.aimYaw += turnKey * 1.9 * dt;
    }

    const fwdIn =
      (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0) -
      (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : 0) +
      tps.touchMoveZ;
    const rightIn =
      (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0) -
      (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0) +
      tps.touchMoveX;

    if (tps.entityType === 'UNIT') {
      const u = this.unitById.get(tps.entityId);
      if (!u || u.hp <= 0) {
        this.exitThirdPerson();
        return;
      }

      const sinA = Math.sin(tps.aimYaw);
      const cosA = Math.cos(tps.aimYaw);
      const terr = getTerrainAt(u.x, u.z);
      const baseSpd =
        u.spec.speed *
        (u.spec.isHelicopter ? 1.3 : terr.surface === 'ROAD' || terr.surface === 'BRIDGE' ? u.spec.roadMult : terr.speedMult);

      if (tps.mode === 'HELICOPTER') {
        const asc =
          (this.keysHeld.has('KeyR') || this.keysHeld.has('Space') ? 1 : 0) -
          (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight') ? 1 : 0) +
          tps.touchAscend;
        tps.heliAlt = THREE.MathUtils.clamp(tps.heliAlt + asc * 16 * dt, 7.5, 48);

        const moveX = sinA * fwdIn - cosA * rightIn;
        const moveZ = cosA * fwdIn + sinA * rightIn;
        const mag = Math.hypot(moveX, moveZ);
        if (mag > 0.05) {
          const nx = moveX / Math.max(1, mag);
          const nz = moveZ / Math.max(1, mag);
          u.x = THREE.MathUtils.clamp(u.x + nx * baseSpd * dt, -MAP_HALF_W + 6, MAP_HALF_W - 6);
          u.z = THREE.MathUtils.clamp(u.z + nz * baseSpd * dt, -MAP_HALF_H + 6, MAP_HALF_H - 6);
          tps.speedKph = Math.round(baseSpd * 3.8);
        } else {
          tps.speedKph = 0;
        }
        u.hullYaw = lerpAngle(u.hullYaw, tps.aimYaw, Math.min(1, dt * 7));
        u.turretYaw = tps.aimYaw;
      } else {
        const throttle = THREE.MathUtils.clamp(fwdIn, -0.7, 1.0);
        const steer = THREE.MathUtils.clamp(rightIn, -1, 1);
        if (tps.mode === 'VEHICLE') {
          u.hullYaw -= steer * 2.1 * dt * (throttle < -0.1 ? -1 : 1);
          const spd = throttle * baseSpd;
          const candX = THREE.MathUtils.clamp(u.x + Math.sin(u.hullYaw) * spd * dt, -MAP_HALF_W + 5, MAP_HALF_W - 5);
          const candZ = THREE.MathUtils.clamp(u.z + Math.cos(u.hullYaw) * spd * dt, -MAP_HALF_H + 5, MAP_HALF_H - 5);
          if (!isInSeaWater(candX, candZ) && (!isInRiverWater(candX, candZ) || isOnBridge(candX, candZ))) {
            u.x = candX;
            u.z = candZ;
          }
          tps.speedKph = Math.round(Math.abs(spd) * 3.1);
          u.turretYaw = lerpAngle(u.turretYaw, tps.aimYaw, Math.min(1, dt * 8));
          if (u.visual.turretPivot) u.visual.turretPivot.rotation.y = u.turretYaw - u.hullYaw;
        } else {
          const moveX = sinA * fwdIn - cosA * rightIn;
          const moveZ = cosA * fwdIn + sinA * rightIn;
          const mag = Math.hypot(moveX, moveZ);
          if (mag > 0.05) {
            const nx = moveX / Math.max(1, mag);
            const nz = moveZ / Math.max(1, mag);
            const candX = THREE.MathUtils.clamp(u.x + nx * baseSpd * dt, -MAP_HALF_W + 5, MAP_HALF_W - 5);
            const candZ = THREE.MathUtils.clamp(u.z + nz * baseSpd * dt, -MAP_HALF_H + 5, MAP_HALF_H - 5);
            if (!isInSeaWater(candX, candZ) && (!isInRiverWater(candX, candZ) || isOnBridge(candX, candZ))) {
              u.x = candX;
              u.z = candZ;
            }
            u.hullYaw = lerpAngle(u.hullYaw, Math.atan2(nx, nz), Math.min(1, dt * 10));
            tps.speedKph = Math.round(baseSpd * 1.9);
          } else {
            u.hullYaw = lerpAngle(u.hullYaw, tps.aimYaw, Math.min(1, dt * 7));
            tps.speedKph = 0;
          }
          u.turretYaw = tps.aimYaw;
        }
      }
      this.revealFogAround(u.x, u.z, u.spec.optics * 1.15);
      if (tps.touchFiring) this.fireThirdPersonWeapon(false);
    } else {
      const s = this.shipById.get(tps.entityId);
      if (!s || s.hp <= 0) {
        this.exitThirdPerson();
        return;
      }
      if (tps.mode === 'MARINE_DECK') {
        tps.marineCooldown = Math.max(0, tps.marineCooldown - dt);
        const relYaw = tps.aimYaw - s.yaw;
        const sinR = Math.sin(relYaw);
        const cosR = Math.cos(relYaw);
        const lxVel = sinR * fwdIn - cosR * rightIn;
        const lzVel = cosR * fwdIn + sinR * rightIn;
        const mag = Math.hypot(lxVel, lzVel);
        const walkSpeed = 7.5;
        if (mag > 0.05) {
          tps.marineLocalX = THREE.MathUtils.clamp(
            tps.marineLocalX + (lxVel / Math.max(1, mag)) * walkSpeed * dt,
            -s.deckHalfW,
            s.deckHalfW,
          );
          tps.marineLocalZ = THREE.MathUtils.clamp(
            tps.marineLocalZ + (lzVel / Math.max(1, mag)) * walkSpeed * dt,
            -s.deckHalfLen,
            s.deckHalfLen,
          );
          tps.marineYaw = Math.atan2(lxVel, lzVel);
          tps.marineWalkPhase += dt * 11;
          tps.speedKph = 14;
        } else {
          tps.marineYaw = relYaw;
          tps.speedKph = 0;
        }
        if ((this.keysHeld.has('Space') || tps.touchAscend > 0.3) && tps.marineLocalY <= 0.01) {
          tps.marineVelY = 6.2;
        }
        tps.marineVelY -= 16 * dt;
        tps.marineLocalY = Math.max(0, tps.marineLocalY + tps.marineVelY * dt);
        if (tps.marineLocalY <= 0) tps.marineVelY = 0;

        if (tps.marineRig) {
          tps.marineRig.root.position.set(tps.marineLocalX, s.deckY + tps.marineLocalY, tps.marineLocalZ);
          tps.marineRig.root.rotation.y = tps.marineYaw;
          const swing = mag > 0.05 ? Math.sin(tps.marineWalkPhase) * 0.55 : 0;
          tps.marineRig.leftLeg.rotation.x = swing;
          tps.marineRig.rightLeg.rotation.x = -swing;
        }
        if (tps.touchFiring) this.fireThirdPersonWeapon(false);
      } else {
        // WARSHIP_HELM: steer entire warship over ocean & bombard enemies
        const throttle = THREE.MathUtils.clamp(fwdIn, -0.5, 1.0);
        const steer = THREE.MathUtils.clamp(rightIn, -1, 1);
        s.yaw -= steer * 0.65 * dt * (throttle < -0.05 ? -1 : 1);
        const candX = THREE.MathUtils.clamp(s.x + Math.sin(s.yaw) * throttle * s.speed * dt, -MAP_HALF_W + 18, MAP_HALF_W - 18);
        const candZ = THREE.MathUtils.clamp(s.z + Math.cos(s.yaw) * throttle * s.speed * dt, -MAP_HALF_H + 18, MAP_HALF_H - 18);
        if (isInSeaWater(candX, candZ)) {
          s.x = candX;
          s.z = candZ;
        }
        s.hasMoveOrder = false;
        tps.speedKph = Math.round(Math.abs(throttle) * s.speed * 2.2);
        if (tps.touchFiring) this.fireThirdPersonWeapon(false);
      }
      this.revealFogAround(s.x, s.z, 220);
    }
  }

  private fireThirdPersonWeapon(useSecondary: boolean) {
    const tps = this.tps;
    if (!tps || !tps.active || this.phase !== 'PLAYING') return;

    const dirX = Math.sin(tps.aimYaw) * Math.cos(tps.aimPitch);
    const dirY = Math.sin(tps.aimPitch);
    const dirZ = Math.cos(tps.aimYaw) * Math.cos(tps.aimPitch);

    if (tps.entityType === 'UNIT') {
      const u = this.unitById.get(tps.entityId);
      if (!u || u.hp <= 0 || u.ammo <= 0) return;
      const w = (useSecondary && u.spec.secondaryWeapon) ? u.spec.secondaryWeapon : u.spec.primaryWeapon ?? u.spec.secondaryWeapon;
      if (!w) return;
      const isPrimary = w === u.spec.primaryWeapon;
      if ((isPrimary ? u.primaryCooldown : u.secondaryCooldown) > 0) return;
      const cost = w.ammoCost ?? 1;
      if (u.ammo < cost) return;
      u.ammo -= cost;
      if (isPrimary) u.primaryCooldown = Math.max(0.22, w.reloadTime * 0.65);
      else u.secondaryCooldown = Math.max(0.35, w.reloadTime * 0.75);

      const aimDist = Math.min(w.range * 0.92, 130);
      const tx = THREE.MathUtils.clamp(u.x + dirX * aimDist, -MAP_HALF_W + 4, MAP_HALF_W - 4);
      const tz = THREE.MathUtils.clamp(u.z + dirZ * aimDist, -MAP_HALF_H + 4, MAP_HALF_H - 4);
      let snapUnit: SimUnit | null = null;
      let snapShip: SimShip | null = null;
      let bestScore = 18;
      for (const e of this.units) {
        if (e.faction === u.faction || e.hp <= 0 || e.isNeutralForeign) continue;
        const d = Math.hypot(e.x - tx, e.z - tz);
        if (d < bestScore) {
          bestScore = d;
          snapUnit = e;
        }
      }
      if (!snapUnit) {
        for (const es of this.ships) {
          if (es.side === 'PLAYER' || es.side === 'NEUTRAL' || es.hp <= 0) continue;
          const d = Math.hypot(es.x - tx, es.z - tz);
          if (d < 24) {
            snapShip = es;
            break;
          }
        }
      }
      u.turretYaw = tps.aimYaw;
      this.fireProjectile(
        u,
        snapUnit,
        snapUnit ? snapUnit.x : snapShip ? snapShip.x : tx,
        snapUnit ? snapUnit.z : snapShip ? snapShip.z : tz,
        w,
        snapShip?.uid ?? null,
      );
      this.emitHud();
      return;
    }

    const s = this.shipById.get(tps.entityId);
    if (!s || s.hp <= 0) return;

    if (tps.mode === 'MARINE_DECK') {
      if (tps.marineCooldown > 0 || tps.marineAmmo <= 0) return;
      tps.marineAmmo--;
      tps.marineCooldown = useSecondary ? 1.4 : 0.24;
      const marineWeapon: WeaponSpec = useSecondary
        ? {
            name: 'AT-4 Shipboard Rocket',
            range: 145,
            damage: 65,
            ap: 14,
            suppression: 24,
            reloadTime: 1.4,
            projectileSpeed: 120,
            splashRadius: 6,
            canTargetGround: true,
            canTargetHeli: true,
          }
        : {
            name: 'M16A2 / SAW Burst',
            range: 95,
            damage: 18,
            ap: 2,
            suppression: 12,
            reloadTime: 0.24,
            projectileSpeed: 170,
            splashRadius: 1.5,
            canTargetGround: true,
            canTargetHeli: true,
          };

      const sinY = Math.sin(s.yaw);
      const cosY = Math.cos(s.yaw);
      const mx = s.x + tps.marineLocalZ * sinY + tps.marineLocalX * cosY;
      const mz = s.z + tps.marineLocalZ * cosY - tps.marineLocalX * sinY;
      const my = s.y + s.deckY + tps.marineLocalY + 1.5;
      const aimDist = Math.min(marineWeapon.range, 110);
      const tx = mx + dirX * aimDist;
      const tz = mz + dirZ * aimDist;
      const ty = my + dirY * aimDist;
      this.spawnRawProjectile(
        s.uid,
        s.faction,
        mx,
        my,
        mz,
        tx,
        ty,
        tz,
        null,
        null,
        marineWeapon,
        0xfde047,
      );
      s.inCombatTimer = Math.max(s.inCombatTimer, 4.0);
    } else {
      if (s.primaryCooldown > 0 || s.ammo <= 0) return;
      s.ammo--;
      s.primaryCooldown = useSecondary ? 1.8 : 1.15;
      const deckWeapon: WeaponSpec = useSecondary
        ? {
            name: 'Harpoon / AShM Salvo',
            range: 240,
            damage: 145,
            ap: 22,
            suppression: 42,
            reloadTime: 1.8,
            projectileSpeed: 105,
            splashRadius: 12,
            isGuided: true,
            canTargetGround: true,
            canTargetHeli: false,
          }
        : {
            name: '127mm Naval Deck Gun',
            range: 210,
            damage: 95,
            ap: 18,
            suppression: 38,
            reloadTime: 1.15,
            projectileSpeed: 140,
            splashRadius: 10,
            isIndirect: true,
            canTargetGround: true,
            canTargetHeli: true,
          };
      const aimDist = Math.min(deckWeapon.range * 0.9, 175);
      const tx = THREE.MathUtils.clamp(s.x + dirX * aimDist, -MAP_HALF_W + 4, MAP_HALF_W - 4);
      const tz = THREE.MathUtils.clamp(s.z + dirZ * aimDist, -MAP_HALF_H + 4, MAP_HALF_H - 4);
      let snapShip: SimShip | null = null;
      let snapUnit: SimUnit | null = null;
      for (const es of this.ships) {
        if (es.side === 'PLAYER' || es.side === 'NEUTRAL' || es.hp <= 0) continue;
        if (Math.hypot(es.x - tx, es.z - tz) < 34) {
          snapShip = es;
          break;
        }
      }
      if (!snapShip) {
        for (const eu of this.units) {
          if (eu.faction === s.faction || eu.hp <= 0 || eu.isNeutralForeign) continue;
          if (Math.hypot(eu.x - tx, eu.z - tz) < 26) {
            snapUnit = eu;
            break;
          }
        }
      }
      this.spawnRawProjectile(
        s.uid,
        s.faction,
        s.x + Math.sin(s.yaw) * 7,
        s.y + s.deckY + 2.5,
        s.z + Math.cos(s.yaw) * 7,
        snapShip ? snapShip.x : snapUnit ? snapUnit.x : tx,
        snapShip ? snapShip.y + 3 : snapUnit ? snapUnit.y + 1.5 : groundHeightAt(tx, tz) + 0.8,
        snapShip ? snapShip.z : snapUnit ? snapUnit.z : tz,
        snapUnit?.uid ?? null,
        snapShip?.uid ?? null,
        deckWeapon,
        0x60a5fa,
      );
      s.inCombatTimer = 5.5;
      tacticalAudio.playCannon(true);
    }
    this.emitHud();
  }

  private updateShips(dt: number) {
    const navalWeapon: WeaponSpec = {
      name: 'Naval 127mm / Missile Battery',
      range: 215,
      damage: 78,
      ap: 16,
      suppression: 32,
      reloadTime: 2.6,
      projectileSpeed: 118,
      splashRadius: 9,
      isIndirect: true,
      canTargetGround: true,
      canTargetHeli: false,
    };

    for (let i = this.ships.length - 1; i >= 0; i--) {
      const s = this.ships[i];
      if (s.hp <= 0) {
        this.spawnExplosion(s.x, s.y + 3.5, s.z, true);
        tacticalAudio.playExplosion(true);
        if (this.tps?.active && this.tps.entityType === 'SHIP' && this.tps.entityId === s.uid) {
          this.exitThirdPerson();
        }
        this.scene.remove(s.group);
        s.proxyMesh.geometry.dispose();
        (s.proxyMesh.material as THREE.Material).dispose();
        s.selectionRing.geometry.dispose();
        (s.selectionRing.material as THREE.Material).dispose();
        this.shipById.delete(s.uid);
        if (this.selectedShipId === s.uid) this.selectedShipId = null;
        this.ships.splice(i, 1);
        continue;
      }

      s.primaryCooldown = Math.max(0, s.primaryCooldown - dt);
      s.secondaryCooldown = Math.max(0, s.secondaryCooldown - dt);
      s.inCombatTimer = Math.max(0, s.inCombatTimer - dt);
      s.revealedTimer = Math.max(0, s.revealedTimer - dt);

      const helmControlled =
        this.tps?.active &&
        this.tps.entityType === 'SHIP' &&
        this.tps.entityId === s.uid &&
        this.tps.mode === 'WARSHIP_HELM';

      if (!helmControlled && s.hasMoveOrder) {
        const dx = s.targetX - s.x;
        const dz = s.targetZ - s.z;
        const d = Math.hypot(dx, dz);
        if (d < 8) {
          s.hasMoveOrder = false;
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          s.yaw = lerpAngle(s.yaw, desiredYaw, Math.min(1, dt * 1.4));
          const candX = THREE.MathUtils.clamp(s.x + (dx / d) * s.speed * dt, -MAP_HALF_W + 18, MAP_HALF_W - 18);
          const candZ = THREE.MathUtils.clamp(s.z + (dz / d) * s.speed * dt, -MAP_HALF_H + 18, MAP_HALF_H - 18);
          if (isInSeaWater(candX, candZ)) {
            s.x = candX;
            s.z = candZ;
          } else {
            s.hasMoveOrder = false;
          }
        }
      }

      s.y = -1.1 + Math.sin(this.animTime * 1.8 + s.phase) * 0.35;
      s.group.position.set(s.x, s.y, s.z);
      s.group.rotation.y = s.yaw;

      const scouted = s.side === 'PLAYER' || this.isPointScouted(s.x, s.z) || s.revealedTimer > 0;
      s.group.visible = scouted;
      if (s.side === 'PLAYER') {
        this.revealFogAround(s.x, s.z, 210);
      }

      if (s.side === 'NEUTRAL' || helmControlled || (this.strategicCtx && !this.strategicCtx.isAtWar)) continue;

      if (s.primaryCooldown <= 0 && s.ammo > 0) {
        let tgtShip: SimShip | null = null;
        let bestDist = s.range;
        for (const other of this.ships) {
          if (other.hp <= 0 || other.side === 'NEUTRAL' || other.side === s.side) continue;
          const d = Math.hypot(other.x - s.x, other.z - s.z);
          if (d < bestDist) {
            bestDist = d;
            tgtShip = other;
          }
        }
        let tgtUnit: SimUnit | null = null;
        if (!tgtShip) {
          let bestUDist = s.range * 0.85;
          for (const u of this.units) {
            if (u.hp <= 0 || u.isNeutralForeign || u.faction === s.faction || u.spec.isHelicopter) continue;
            const d = Math.hypot(u.x - s.x, u.z - s.z);
            if (d < bestUDist) {
              bestUDist = d;
              tgtUnit = u;
            }
          }
        }

        if (tgtShip || tgtUnit) {
          s.primaryCooldown = navalWeapon.reloadTime;
          s.ammo--;
          s.inCombatTimer = 5.5;
          if (tgtShip) {
            tgtShip.inCombatTimer = Math.max(tgtShip.inCombatTimer, 5.5);
            tgtShip.revealedTimer = 5.0;
          }
          const tx = tgtShip ? tgtShip.x : tgtUnit!.x;
          const ty = tgtShip ? tgtShip.y + 3.0 : tgtUnit!.y + 1.2;
          const tz = tgtShip ? tgtShip.z : tgtUnit!.z;
          this.spawnRawProjectile(
            s.uid,
            s.faction,
            s.x,
            s.y + s.deckY + 2.4,
            s.z,
            tx,
            ty,
            tz,
            tgtUnit?.uid ?? null,
            tgtShip?.uid ?? null,
            navalWeapon,
            s.side === 'PLAYER' ? 0x60a5fa : 0xf87171,
          );
          tacticalAudio.playCannon(true);
        }
      }
    }
  }

  private spawnRawProjectile(
    shooterId: string | null,
    faction: Faction,
    sx: number,
    sy: number,
    sz: number,
    tx: number,
    ty: number,
    tz: number,
    targetUnitId: string | null,
    targetShipId: string | null,
    weapon: WeaponSpec,
    colorHex: number,
  ) {
    const cap = Math.min(this.projectiles.length, this.budgets.rtsMaxProjectiles);
    let slot: Projectile | null = null;
    for (let i = 0; i < cap; i++) {
      if (!this.projectiles[i].active) {
        slot = this.projectiles[i];
        break;
      }
    }
    if (!slot) return;

    const dx = tx - sx;
    const dz = tz - sz;
    const dist = Math.max(1, Math.hypot(dx, dz));
    const flightTime = dist / weapon.projectileSpeed;

    slot.active = true;
    slot.shooterId = shooterId;
    slot.faction = faction;
    slot.x = sx;
    slot.y = sy;
    slot.z = sz;
    slot.targetX = tx;
    slot.targetZ = tz;
    slot.targetUnitId = targetUnitId;
    slot.targetShipId = targetShipId;
    slot.weapon = weapon;
    slot.isGuided = Boolean(weapon.isGuided);
    slot.isIndirect = Boolean(weapon.isIndirect);
    slot.life = 0;
    slot.maxLife = Math.max(0.15, flightTime * (weapon.isIndirect ? 1.4 : 1.05));

    if (weapon.isIndirect) {
      const arcTime = slot.maxLife;
      slot.vx = dx / arcTime;
      slot.vz = dz / arcTime;
      slot.vy = (ty - sy + 0.5 * 52 * arcTime * arcTime) / arcTime;
    } else {
      slot.vx = (dx / dist) * weapon.projectileSpeed;
      slot.vy = (ty - sy) / Math.max(0.08, flightTime);
      slot.vz = (dz / dist) * weapon.projectileSpeed;
    }

    slot.colorHex = colorHex;
    slot.sx = weapon.isGuided ? 1.6 : 1.1;
    slot.sy = weapon.isGuided ? 1.6 : 1.1;
    slot.sz = weapon.isIndirect ? 2.4 : 1.5;
    this.spawnMuzzleFlash(sx, sy, sz);
  }

  private fireProjectile(
    shooter: SimUnit,
    target: SimUnit | null,
    tx: number,
    tz: number,
    weapon: WeaponSpec,
    targetShipId: string | null = null,
  ) {
    const cap = Math.min(this.projectiles.length, this.budgets.rtsMaxProjectiles);
    let slot: Projectile | null = null;
    for (let i = 0; i < cap; i++) {
      if (!this.projectiles[i].active) {
        slot = this.projectiles[i];
        break;
      }
    }
    if (!slot) return;

    shooter.revealedTimer = 3.5;
    shooter.recoil = 0.6;

    const startY = shooter.y + (shooter.spec.isHelicopter ? 13.8 : 2.1);
    const destY = groundHeightAt(tx, tz) + (target?.spec.isHelicopter ? 13.8 : 1.2);
    const dx = tx - shooter.x;
    const dz = tz - shooter.z;
    const dist = Math.max(1, Math.hypot(dx, dz));
    const flightTime = dist / weapon.projectileSpeed;

    slot.active = true;
    slot.shooterId = shooter.uid;
    slot.faction = shooter.faction;
    slot.x = shooter.x + Math.sin(shooter.turretYaw) * 2.4;
    slot.y = startY;
    slot.z = shooter.z + Math.cos(shooter.turretYaw) * 2.4;
    slot.targetX = tx;
    slot.targetZ = tz;
    slot.targetUnitId = target ? target.uid : null;
    slot.targetShipId = targetShipId;
    slot.weapon = weapon;
    slot.isGuided = Boolean(weapon.isGuided);
    slot.isIndirect = Boolean(weapon.isIndirect);
    slot.life = 0;
    slot.maxLife = Math.max(0.15, flightTime * (weapon.isIndirect ? 1.45 : 1.05));

    if (weapon.isIndirect) {
      const arcTime = slot.maxLife;
      slot.vx = dx / arcTime;
      slot.vz = dz / arcTime;
      slot.vy = (destY - startY + 0.5 * 52 * arcTime * arcTime) / arcTime;
    } else {
      slot.vx = (dx / dist) * weapon.projectileSpeed;
      slot.vy = (destY - startY) / Math.max(0.08, flightTime);
      slot.vz = (dz / dist) * weapon.projectileSpeed;
    }

    slot.colorHex = weapon.isGuided ? 0xfff3a0 : shooter.faction === 'NATO' ? 0x8be2ff : 0xff9a9a;
    slot.sx = weapon.isGuided ? 1.6 : 1.1;
    slot.sy = weapon.isGuided ? 1.6 : 1.1;
    slot.sz = weapon.isIndirect ? 2.4 : 1.5;

    this.spawnMuzzleFlash(slot.x, slot.y, slot.z);
    if (this.phase === 'PLAYING') {
      if (weapon.isGuided) tacticalAudio.playAtgmLaunch();
      else if (weapon.damage >= 40) tacticalAudio.playCannon(true);
      else tacticalAudio.playCannon(false);
    }
  }

  private updateProjectiles(dt: number) {
    let instCount = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      p.life += dt;

      if (p.isGuided && p.targetUnitId) {
        const tgt = this.unitById.get(p.targetUnitId);
        if (tgt && tgt.hp > 0) {
          const ty = tgt.y + (tgt.spec.isHelicopter ? 13.8 : 1.3);
          _v3A.set(tgt.x - p.x, ty - p.y, tgt.z - p.z).normalize();
          p.vx = _v3A.x * p.weapon.projectileSpeed;
          p.vy = _v3A.y * p.weapon.projectileSpeed;
          p.vz = _v3A.z * p.weapon.projectileSpeed;
          p.targetX = tgt.x;
          p.targetZ = tgt.z;
        }
      } else if (p.isGuided && p.targetShipId) {
        const ts = this.shipById.get(p.targetShipId);
        if (ts && ts.hp > 0) {
          const ty = ts.y + 3.0;
          _v3A.set(ts.x - p.x, ty - p.y, ts.z - p.z).normalize();
          p.vx = _v3A.x * p.weapon.projectileSpeed;
          p.vy = _v3A.y * p.weapon.projectileSpeed;
          p.vz = _v3A.z * p.weapon.projectileSpeed;
          p.targetX = ts.x;
          p.targetZ = ts.z;
        }
      }

      if (p.isIndirect) p.vy -= 52 * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const groundY = groundHeightAt(p.x, p.z);
      let hitTarget = false;
      if (p.targetUnitId) {
        const t = this.unitById.get(p.targetUnitId);
        if (t && t.hp > 0) {
          const ty = t.y + (t.spec.isHelicopter ? 13.8 : 1.3);
          const dx = t.x - p.x;
          const dy = ty - p.y;
          const dz = t.z - p.z;
          hitTarget = dx * dx + dy * dy + dz * dz < 2.8 * 2.8;
        }
      } else if (p.targetShipId) {
        const ts = this.shipById.get(p.targetShipId);
        if (ts && ts.hp > 0) {
          const dx = ts.x - p.x;
          const dy = ts.y + 3.0 - p.y;
          const dz = ts.z - p.z;
          hitTarget = dx * dx + dy * dy + dz * dz < 8.0 * 8.0;
        }
      }

      if (hitTarget || p.life >= p.maxLife || p.y <= groundY) {
        this.resolveProjectileImpact(p);
        p.active = false;
        continue;
      }

      _instPos.set(p.x, p.y, p.z);
      _v3A.set(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      _instMat4.lookAt(_v3A, _instPos, _v3Up);
      _instQuat.setFromRotationMatrix(_instMat4);
      _instScale.set(p.sx, p.sy, p.sz);
      _instMat4.compose(_instPos, _instQuat, _instScale);
      this.projectileInstMesh.setMatrixAt(instCount, _instMat4);
      _instColor.setHex(p.colorHex);
      this.projectileInstMesh.setColorAt(instCount, _instColor);
      instCount++;
    }

    this.projectileInstMesh.count = instCount;
    if (instCount > 0) {
      this.projectileInstMesh.instanceMatrix.needsUpdate = true;
      if (this.projectileInstMesh.instanceColor) this.projectileInstMesh.instanceColor.needsUpdate = true;
    }
  }

  private resolveProjectileImpact(p: Projectile) {
    const impactX = p.x;
    const impactZ = p.z;
    const impactY = Math.max(groundHeightAt(impactX, impactZ) + 0.5, p.y);
    const isHeavy = p.weapon.isIndirect || p.weapon.damage >= 45;

    this.spawnExplosion(impactX, impactY, impactZ, isHeavy);
    if (p.weapon.isIndirect && this.phase === 'PLAYING') tacticalAudio.playExplosion(true);

    // Damage any enemy ships caught in impact or targeted
    for (const s of this.ships) {
      if (s.hp <= 0 || s.side === 'NEUTRAL' || s.uid === p.shooterId || s.faction === p.faction) continue;
      const dx = s.x - impactX;
      const dz = s.z - impactZ;
      const hitRad = Math.max(s.deckHalfLen + 4, p.weapon.splashRadius + 8);
      if (dx * dx + dz * dz <= hitRad * hitRad) {
        s.hp -= p.weapon.damage;
        s.inCombatTimer = 6.0;
        s.revealedTimer = 6.0;
      }
    }

    if (p.weapon.splashRadius > 0.5) {
      const rSq = p.weapon.splashRadius * p.weapon.splashRadius;
      const ic = this.spatialCol(impactX);
      const ir = this.spatialRow(impactZ);
      const span = Math.ceil(p.weapon.splashRadius / this.spatialCellSize) + 1;
      for (let rr = Math.max(0, ir - span); rr <= Math.min(this.spatialRows - 1, ir + span); rr++) {
        for (let cc = Math.max(0, ic - span); cc <= Math.min(this.spatialCols - 1, ic + span); cc++) {
          const bucket = this.unitSpatialGrid[rr * this.spatialCols + cc];
          for (let k = 0; k < bucket.length; k++) {
            const u = bucket[k];
            if (u.hp <= 0 || (u.spec.isHelicopter && !p.weapon.canTargetHeli)) continue;
            const dx = u.x - impactX;
            const dz = u.z - impactZ;
            const dSq = dx * dx + dz * dz;
            if (dSq <= rSq) {
              const d = Math.sqrt(dSq);
              const falloff = 1 - (d / p.weapon.splashRadius) * 0.65;
              const terr = getTerrainAt(u.x, u.z);
              const armorFactor =
                p.weapon.ap >= u.spec.armorSide ? 1.0 : Math.max(0.25, p.weapon.ap / u.spec.armorSide);
              const dmg = p.weapon.damage * falloff * armorFactor * terr.coverMult;
              const wasAlive = u.hp > 0;
              u.hp -= dmg;
              u.morale = Math.max(0, u.morale - p.weapon.suppression * falloff * terr.coverMult);
              if (wasAlive && u.hp <= 0 && p.shooterId) {
                const killer = this.unitById.get(p.shooterId);
                if (killer) killer.kills++;
              }
            }
          }
        }
      }
      return;
    }

    if (p.targetUnitId) {
      const target = this.unitById.get(p.targetUnitId);
      if (target && target.hp > 0) {
        const terr = getTerrainAt(target.x, target.z);
        const incomingAngle = Math.atan2(p.vx, p.vz) + Math.PI;
        const facingDot = Math.cos(incomingAngle - target.hullYaw);
        const armor =
          facingDot > 0.45
            ? target.spec.armorFront
            : facingDot > -0.45
              ? target.spec.armorSide
              : target.spec.armorRear;

        const penRatio = Math.min(1.35, Math.max(0.14, p.weapon.ap / Math.max(1, armor)));
        const dmg = p.weapon.damage * penRatio * terr.coverMult;
        const wasAlive = target.hp > 0;
        target.hp -= dmg;
        target.morale = Math.max(0, target.morale - p.weapon.suppression * terr.coverMult);
        if (wasAlive && target.hp <= 0 && p.shooterId) {
          const killer = this.unitById.get(p.shooterId);
          if (killer) killer.kills++;
        }
      }
    }
  }

  private spawnMuzzleFlash(x: number, y: number, z: number) {
    const cap = Math.min(this.particles.length, this.budgets.rtsMaxParticles);
    for (let i = 0; i < cap; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = 0;
        p.vy = 1.5;
        p.vz = 0;
        p.life = 0;
        p.maxLife = 0.16;
        p.startScale = 0.9;
        p.endScale = 2.3;
        p.colorHex = 0xfff099;
        return;
      }
    }
  }

  private spawnExplosion(x: number, y: number, z: number, large: boolean) {
    const cap = Math.min(this.particles.length, this.budgets.rtsMaxParticles);
    const count = large ? (this.budgets.rtsModelLod === 'ultra_low' ? 5 : 9) : 3;
    let spawned = 0;
    for (let i = 0; i < cap && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 1.8;
      p.y = y + Math.random() * 0.9;
      p.z = z + (Math.random() - 0.5) * 1.8;
      p.vx = (Math.random() - 0.5) * (large ? 11 : 5);
      p.vy = 3.5 + Math.random() * (large ? 10 : 4.5);
      p.vz = (Math.random() - 0.5) * (large ? 11 : 5);
      p.life = 0;
      p.maxLife = large ? 0.92 : 0.42;
      p.startScale = large ? 1.6 : 0.65;
      p.endScale = large ? 5.2 : 1.9;
      p.colorHex = spawned % 2 === 0 ? 0xff8a2b : 0x4b5563;
      spawned++;
    }
  }

  private updateParticles(dt: number) {
    let instCount = 0;
    _instQuat.identity();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 6.5 * dt;
      const fadeEnvelope = t < 0.7 ? 1 : Math.max(0.05, (1 - t) / 0.3);
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, t) * fadeEnvelope;
      _instPos.set(p.x, p.y, p.z);
      _instScale.set(sc, sc, sc);
      _instMat4.compose(_instPos, _instQuat, _instScale);
      this.particleInstMesh.setMatrixAt(instCount, _instMat4);
      _instColor.setHex(p.colorHex);
      this.particleInstMesh.setColorAt(instCount, _instColor);
      instCount++;
    }

    this.particleInstMesh.count = instCount;
    if (instCount > 0) {
      this.particleInstMesh.instanceMatrix.needsUpdate = true;
      if (this.particleInstMesh.instanceColor) this.particleInstMesh.instanceColor.needsUpdate = true;
    }
  }

  private deploySmokeAt(x: number, z: number) {
    const group = new THREE.Group();
    const y = groundHeightAt(x, z);
    group.position.set(x, y, z);
    const puffCount = this.budgets.rtsModelLod === 'ultra_low' ? 4 : 6;
    for (let i = 0; i < puffCount; i++) {
      const ang = (i / puffCount) * Math.PI * 2;
      const puff = new THREE.Mesh(this.smokeGeo, this.smokeMat);
      puff.position.set(Math.cos(ang) * 5.0, 2.8 + (i % 2), Math.sin(ang) * 5.0);
      group.add(puff);
    }
    this.scene.add(group);
    this.smokeClouds.push({ x, z, radius: 15, life: 13, group });
  }

  // ============== AI COMMANDER ==============

  private runAiCommander() {
    const aiFaction: Faction = this.playerFaction === 'NATO' ? 'PACT' : 'NATO';
    const deck = getDeckForFaction(aiFaction);
    const aiUnits = this.units.filter((u) => u.faction === aiFaction && u.hp > 0);
    const enemyUnits = this.units.filter((u) => u.faction !== aiFaction && u.hp > 0);

    const aiCmdCount = aiUnits.filter((u) => u.spec.isCommand).length;
    const aiArtCount = aiUnits.filter((u) => u.spec.isArtillery).length;
    const aiHeliCount = aiUnits.filter((u) => u.spec.isHelicopter).length;

    let desiredSpec: UnitSpec | undefined;
    if (aiCmdCount < 2) {
      desiredSpec = deck.find((d) => d.isCommand);
    } else if (aiUnits.length < 22) {
      const roll = Math.random();
      if (roll < 0.34) desiredSpec = deck.find((d) => d.category === 'TNK');
      else if (roll < 0.56) desiredSpec = deck.find((d) => d.category === 'IFV');
      else if (roll < 0.74) desiredSpec = deck.find((d) => d.category === 'INF');
      else if (roll < 0.85) desiredSpec = deck.find((d) => d.category === 'REC');
      else if (roll < 0.93 && aiHeliCount < 2) desiredSpec = deck.find((d) => d.category === 'HEL');
      else if (aiArtCount < 2) desiredSpec = deck.find((d) => d.category === 'ART');
    }

    if (desiredSpec && this.aiCp >= desiredSpec.cost) {
      this.aiCp -= desiredSpec.cost;
      const eA = this.strategicCtx?.enemySpawnAnchor;
      const spawnX = eA
        ? THREE.MathUtils.clamp(eA.edgeX + (Math.random() - 0.5) * 140, -MAP_HALF_W + 30, MAP_HALF_W - 30)
        : aiFaction === 'NATO'
          ? -660
          : 660;
      const spawnZ = eA
        ? THREE.MathUtils.clamp(eA.edgeZ + (Math.random() - 0.5) * 120, -MAP_HALF_H + 30, MAP_HALF_H - 30)
        : (Math.random() - 0.5) * 740;
      const targetSec =
        this.sectors.find((s) => s.owner !== aiFaction) ??
        this.sectors[Math.floor(Math.random() * this.sectors.length)];
      const yaw = eA ? eA.yaw : aiFaction === 'NATO' ? 0 : Math.PI;
      this.spawnUnit(
        desiredSpec.id,
        spawnX,
        spawnZ,
        yaw,
        false,
        targetSec.x + (Math.random() - 0.5) * 28,
        targetSec.z + (Math.random() - 0.5) * 28,
      );
    }

    for (const u of aiUnits) {
      if (u.spec.isArtillery) {
        if (u.order === 'IDLE' && u.primaryCooldown <= 0 && u.ammo >= 3) {
          const spotted = enemyUnits.filter((e) => e.spottedByAi && !e.spec.isHelicopter);
          if (spotted.length > 0) {
            const pick = spotted[Math.floor(Math.random() * spotted.length)];
            u.order = 'FIRE_POS';
            u.targetX = pick.x;
            u.targetZ = pick.z;
          }
        }
        continue;
      }

      if (u.order === 'IDLE') {
        if (u.spec.isSupply) {
          const needy = aiUnits.find((a) => !a.spec.isSupply && a.ammo < a.spec.maxAmmo * 0.5);
          if (needy) {
            u.order = 'MOVE';
            u.targetX = needy.x + (aiFaction === 'NATO' ? -10 : 10);
            u.targetZ = needy.z;
          }
          continue;
        }

        const unheld = this.sectors.filter((s) => s.owner !== aiFaction);
        if (unheld.length > 0) {
          const pick = unheld[Math.floor(Math.random() * unheld.length)];
          u.order = u.spec.isCommand ? 'MOVE' : 'ATTACK_MOVE';
          u.targetX = pick.x + (Math.random() - 0.5) * 18;
          u.targetZ = pick.z + (Math.random() - 0.5) * 18;
        }
      }
    }
  }

  // ============== OVERLAY GEOMETRY UPDATES ==============

  private updateSectorColors() {
    const natoHex =
      (this.natoTintRgb[0] << 16) | (this.natoTintRgb[1] << 8) | this.natoTintRgb[2];
    const pactHex =
      (this.pactTintRgb[0] << 16) | (this.pactTintRgb[1] << 8) | this.pactTintRgb[2];
    for (let i = 0; i < this.sectors.length; i++) {
      const sec = this.sectors[i];
      const vis = this.sectorMeshes[i];
      if (!vis) continue;
      const scouted = sec.owner === this.playerFaction || this.isPointScouted(sec.x, sec.z);
      vis.ring.visible = scouted;
      vis.fill.visible = scouted;
      const color =
        sec.owner === 'NATO' ? natoHex : sec.owner === 'PACT' ? pactHex : 0xeab308;
      vis.ringMat.color.setHex(color);
      vis.fillMat.color.setHex(color);
      vis.fillMat.opacity = sec.contesting === 'CONTESTED' ? 0.16 : 0.07;
    }
  }

  private updateOrderLines() {
    const posArr = this.orderLinesGeo.attributes.position.array as Float32Array;
    const colArr = this.orderLinesGeo.attributes.color.array as Float32Array;
    let idx = 0;

    for (const u of this.units) {
      if (!this.selectedUnitIds.has(u.uid) || u.order === 'IDLE') continue;
      if (idx >= 2040) break;

      let tx = u.targetX;
      let tz = u.targetZ;
      if (u.order === 'ATTACK_TARGET' && u.targetUnitId) {
        const tgt = this.unitById.get(u.targetUnitId);
        if (tgt) {
          tx = tgt.x;
          tz = tgt.z;
        }
      }

      const ty = groundHeightAt(tx, tz) + 0.6;
      const uy = u.y + (u.spec.isHelicopter ? 13.8 : 0.7);

      posArr[idx * 3] = u.x;
      posArr[idx * 3 + 1] = uy;
      posArr[idx * 3 + 2] = u.z;
      posArr[(idx + 1) * 3] = tx;
      posArr[(idx + 1) * 3 + 1] = ty;
      posArr[(idx + 1) * 3 + 2] = tz;

      const c =
        u.order === 'ATTACK_TARGET' || u.order === 'FIRE_POS'
          ? [0.95, 0.28, 0.28]
          : u.order === 'FAST_MOVE'
            ? [0.98, 0.8, 0.15]
            : u.order === 'ATTACK_MOVE'
              ? [0.98, 0.48, 0.2]
              : [0.22, 0.74, 0.97];

      colArr[idx * 3] = c[0];
      colArr[idx * 3 + 1] = c[1];
      colArr[idx * 3 + 2] = c[2];
      colArr[(idx + 1) * 3] = c[0];
      colArr[(idx + 1) * 3 + 1] = c[1];
      colArr[(idx + 1) * 3 + 2] = c[2];
      idx += 2;
    }

    this.orderLinesGeo.setDrawRange(0, idx);
    this.orderLinesGeo.attributes.position.needsUpdate = true;
    this.orderLinesGeo.attributes.color.needsUpdate = true;
  }

  private updateSupplyRings() {
    while (this.supplyRingsGroup.children.length > 0) {
      const child = this.supplyRingsGroup.children[0] as THREE.Mesh;
      this.supplyRingsGroup.remove(child);
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    }

    for (const u of this.units) {
      if (u.spec.isSupply && u.faction === this.playerFaction && this.selectedUnitIds.has(u.uid)) {
        const g = new THREE.RingGeometry(43.2, 44.4, 48);
        g.rotateX(-Math.PI / 2);
        const m = new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(g, m);
        ring.position.set(u.x, u.y + 0.45, u.z);
        this.supplyRingsGroup.add(ring);
      }
    }
  }

  private updateLosRing() {
    if (!this.losPreviewActive || this.phase !== 'PLAYING') {
      this.losRingMesh.visible = false;
      return;
    }
    const firstSel = this.units.find((u) => this.selectedUnitIds.has(u.uid));
    if (firstSel) {
      this.losRingMesh.visible = true;
      this.losRingMesh.scale.setScalar(firstSel.spec.optics / 75);
      this.losRingMesh.position.set(firstSel.x, firstSel.y + 0.55, firstSel.z);
    } else {
      this.losRingMesh.visible = true;
      this.losRingMesh.scale.setScalar(1);
      this.losRingMesh.position.set(
        this.hoverWorldPos.x,
        groundHeightAt(this.hoverWorldPos.x, this.hoverWorldPos.z) + 0.55,
        this.hoverWorldPos.z,
      );
    }
  }

  // ============== INPUT & RAYCASTING ==============

  private screenToGround(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_mouseNdc, this.camera);
    const out = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(_groundPlane, out);
    return hit ? out : null;
  }

  private pickUnitAtScreen(clientX: number, clientY: number): SimUnit | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_mouseNdc, this.camera);
    this.raycaster.layers.set(1);
    const proxies = this.units.filter((u) => u.visual.root.visible).map((u) => u.visual.proxyMesh);
    const hits = this.raycaster.intersectObjects(proxies, false);
    this.raycaster.layers.set(0);
    if (hits.length > 0) {
      const uid = hits[0].object.userData.unitUid as string;
      return this.unitById.get(uid) ?? null;
    }
    return null;
  }

  private pickShipAtScreen(clientX: number, clientY: number): SimShip | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_mouseNdc, this.camera);
    this.raycaster.layers.set(1);
    const proxies = this.ships.filter((s) => s.group.visible && s.hp > 0).map((s) => s.proxyMesh);
    const hits = this.raycaster.intersectObjects(proxies, false);
    this.raycaster.layers.set(0);
    if (hits.length > 0) {
      const uid = hits[0].object.userData.shipUid as string;
      return this.shipById.get(uid) ?? null;
    }
    return null;
  }

  private bindEvents() {
    const el = this.renderer.domElement;

    const onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      if (this.composer) this.composer.setSize(w, h);
      if (this.bloomPass) this.bloomPass.resolution.set(w, h);
      if (this.fxaaPass) {
        const pr = this.renderer.getPixelRatio();
        this.fxaaPass.material.uniforms['resolution'].value.set(1 / (w * pr), 1 / (h * pr));
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      this.keysHeld.add(e.code);
      if (this.phase !== 'PLAYING') return;

      if (this.tps?.active) {
        if (e.code === 'Escape' || e.code === 'KeyV') {
          e.preventDefault();
          this.exitThirdPerson();
        } else if (e.code === 'KeyE' && this.tps.entityType === 'SHIP') {
          e.preventDefault();
          this.toggleWarshipStation();
        } else if (e.code === 'Space' && this.tps.mode !== 'MARINE_DECK' && this.tps.mode !== 'HELICOPTER') {
          e.preventDefault();
          this.fireThirdPersonWeapon(false);
        } else if (e.code === 'KeyF') {
          e.preventDefault();
          this.fireThirdPersonWeapon(true);
        }
        return;
      }

      if (e.code === 'KeyV') {
        e.preventDefault();
        this.enterThirdPerson();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.togglePause();
      } else if (e.code === 'KeyA' && !e.ctrlKey && !e.metaKey) {
        this.setCursorMode('ATTACK_MOVE');
      } else if (e.code === 'KeyF') {
        this.setCursorMode('FAST_MOVE');
      } else if (e.code === 'KeyR') {
        this.setCursorMode('REVERSE');
      } else if (e.code === 'KeyG') {
        this.setCursorMode('FIRE_POS');
      } else if (e.code === 'KeyX') {
        this.triggerSmokeForSelected();
      } else if (e.code === 'KeyC') {
        this.losPreviewActive = true;
        this.emitHud();
      } else if (e.code === 'Escape') {
        this.activeDeploySpecId = null;
        this.cursorMode = 'DEFAULT';
        this.deployMarker.visible = false;
        this.emitHud();
      } else if (e.code.startsWith('Digit')) {
        const num = Number(e.code.replace('Digit', ''));
        if (num >= 1 && num <= 9) {
          const deck = getDeckForFaction(this.playerFaction);
          const spec = deck[num - 1];
          if (spec) this.selectDeployCard(spec.id);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keysHeld.delete(e.code);
      if (e.code === 'KeyC') {
        this.losPreviewActive = false;
        this.emitHud();
      }
    };

    const onBlur = () => {
      this.keysHeld.clear();
      this.isDraggingBox = false;
      this.isPanningDrag = false;
      this.onSelectionBox(null);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (this.phase !== 'PLAYING') return;

      if (this.tps?.active) {
        if (e.button === 0) {
          this.isPanningDrag = true;
          this.lastPointer = { x: e.clientX, y: e.clientY };
          this.boxStart = { x: e.clientX, y: e.clientY };
        } else if (e.button === 2) {
          this.fireThirdPersonWeapon(true);
        }
        return;
      }

      if (e.button === 1 || (e.button === 0 && e.altKey)) {
        this.isPanningDrag = true;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        return;
      }

      if (e.button === 0) {
        const groundPt = this.screenToGround(e.clientX, e.clientY);

        if (this.cursorMode === 'DEPLOY' && this.activeDeploySpecId && groundPt) {
          this.handleDeployClick(groundPt.x, groundPt.z);
          return;
        }

        if (this.cursorMode !== 'DEFAULT' && groundPt) {
          this.issueOrderAt(groundPt.x, groundPt.z, this.cursorMode);
          this.cursorMode = 'DEFAULT';
          this.emitHud();
          return;
        }

        this.isDraggingBox = true;
        this.boxStart = { x: e.clientX, y: e.clientY };
        this.lastPointer = { x: e.clientX, y: e.clientY };
      }

      if (e.button === 2) {
        if (this.cursorMode !== 'DEFAULT') {
          this.cursorMode = 'DEFAULT';
          this.activeDeploySpecId = null;
          this.deployMarker.visible = false;
          this.emitHud();
          return;
        }
        const clickedEnemy = this.pickUnitAtScreen(e.clientX, e.clientY);
        if (clickedEnemy && clickedEnemy.faction !== this.playerFaction) {
          this.issueAttackTargetOrder(clickedEnemy);
          return;
        }
        const groundPt = this.screenToGround(e.clientX, e.clientY);
        if (groundPt) {
          if (this.selectedShipId) {
            const ship = this.shipById.get(this.selectedShipId);
            if (ship && ship.side === 'PLAYER' && isInSeaWater(groundPt.x, groundPt.z)) {
              ship.targetX = THREE.MathUtils.clamp(groundPt.x, -MAP_HALF_W + 18, MAP_HALF_W - 18);
              ship.targetZ = THREE.MathUtils.clamp(groundPt.z, -MAP_HALF_H + 18, MAP_HALF_H - 18);
              ship.hasMoveOrder = true;
              tacticalAudio.playOrderAck();
              this.emitHud();
              return;
            }
          }
          this.issueOrderAt(groundPt.x, groundPt.z, e.shiftKey ? 'ATTACK_MOVE' : 'DEFAULT');
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (this.phase !== 'PLAYING') return;

      if (this.tps?.active && this.isPanningDrag) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        this.tps.aimYaw -= dx * 0.0055;
        this.tps.aimPitch = THREE.MathUtils.clamp(this.tps.aimPitch - dy * 0.0045, -0.55, 0.35);
        return;
      }

      if (this.isPanningDrag) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        if (e.shiftKey) {
          this.camYaw -= dx * 0.006;
        } else {
          const factor = this.camDistance * 0.0018;
          const fx = -Math.sin(this.camYaw);
          const fz = -Math.cos(this.camYaw);
          const rx = Math.cos(this.camYaw);
          const rz = -Math.sin(this.camYaw);
          this.camTarget.x -= (rx * dx - fx * dy) * factor;
          this.camTarget.z -= (rz * dx - fz * dy) * factor;
        }
        return;
      }

      if (this.isDraggingBox) {
        const minX = Math.min(this.boxStart.x, e.clientX);
        const minY = Math.min(this.boxStart.y, e.clientY);
        const w = Math.abs(e.clientX - this.boxStart.x);
        const h = Math.abs(e.clientY - this.boxStart.y);
        if (w > 5 || h > 5) {
          this.onSelectionBox({ x: minX, y: minY, w, h });
        }
        return;
      }

      const pt = this.screenToGround(e.clientX, e.clientY);
      if (pt) {
        this.hoverWorldPos.copy(pt);
        if (this.cursorMode === 'DEPLOY') {
          this.deployMarker.visible = true;
          this.deployMarker.position.set(pt.x, groundHeightAt(pt.x, pt.z) + 0.5, pt.z);
        } else {
          this.deployMarker.visible = false;
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (this.tps?.active) {
        const moved = Math.hypot(e.clientX - this.boxStart.x, e.clientY - this.boxStart.y);
        if (this.isPanningDrag) this.isPanningDrag = false;
        if (e.button === 0 && moved < 6) {
          this.fireThirdPersonWeapon(false);
        }
        return;
      }
      if (this.isPanningDrag) this.isPanningDrag = false;
      if (this.isDraggingBox && e.button === 0) {
        this.isDraggingBox = false;
        this.onSelectionBox(null);

        const w = Math.abs(e.clientX - this.boxStart.x);
        const h = Math.abs(e.clientY - this.boxStart.y);
        if (w < 6 && h < 6) {
          const picked = this.pickUnitAtScreen(e.clientX, e.clientY);
          const pickedShip = !picked ? this.pickShipAtScreen(e.clientX, e.clientY) : null;
          if (!e.shiftKey) this.clearSelection();
          if (picked && picked.faction === this.playerFaction && !picked.isNeutralForeign) {
            this.selectedUnitIds.add(picked.uid);
            picked.visual.selectionRing.visible = true;
            tacticalAudio.playOrderAck();
          } else if (pickedShip) {
            this.selectedShipId = pickedShip.uid;
            pickedShip.selectionRing.visible = true;
            tacticalAudio.playOrderAck();
          }
        } else {
          const minX = Math.min(this.boxStart.x, e.clientX);
          const maxX = Math.max(this.boxStart.x, e.clientX);
          const minY = Math.min(this.boxStart.y, e.clientY);
          const maxY = Math.max(this.boxStart.y, e.clientY);
          if (!e.shiftKey) this.clearSelection();
          const rect = el.getBoundingClientRect();
          let anyPicked = false;
          for (const u of this.units) {
            if (u.faction !== this.playerFaction || u.isNeutralForeign) continue;
            _v3B.set(u.x, u.y + (u.spec.isHelicopter ? 13.8 : 1.1), u.z).project(this.camera);
            const sx = ((_v3B.x + 1) / 2) * rect.width + rect.left;
            const sy = ((-_v3B.y + 1) / 2) * rect.height + rect.top;
            if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
              this.selectedUnitIds.add(u.uid);
              u.visual.selectionRing.visible = true;
              anyPicked = true;
            }
          }
          if (anyPicked) tacticalAudio.playOrderAck();
        }
        this.emitHud();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (this.phase !== 'PLAYING' || this.isZoomingOut) return;
      e.preventDefault();
      this.diveTargetDistance = null;
      if (this.tps?.active) {
        if (e.deltaY > 0 && this.tps.camDist >= 29) {
          this.exitThirdPerson();
          return;
        }
        this.tps.camDist = THREE.MathUtils.clamp(this.tps.camDist + e.deltaY * 0.025, 5, 32);
        return;
      }
      if (e.deltaY < 0 && this.camDistance <= 27) {
        if (this.enterThirdPerson()) return;
      }
      if (this.strategicCtx && e.deltaY > 0 && this.camDistance >= 425) {
        this.requestExitToStrategic();
        return;
      }
      this.camDistance = THREE.MathUtils.clamp(this.camDistance + e.deltaY * 0.2, 26, 450);
      const t = (this.camDistance - 26) / (450 - 26);
      this.camPitch = THREE.MathUtils.lerp(0.48, 1.12, t);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (this.phase !== 'PLAYING') return;
      if (e.touches.length >= 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        this.pinchPrevDist = Math.hypot(dx, dy);
        this.touchPanLast = null;
        this.activeTouchStart = null;
        this.touchPinchCancelled = true;
        this.onSelectionBox(null);
      } else if (e.touches.length === 1) {
        this.pinchPrevDist = null;
        this.touchPinchCancelled = false;
        const t0 = e.touches[0];
        this.touchPanLast = { x: t0.clientX, y: t0.clientY };
        const shouldBox = this.touchMode === 'select' && this.cursorMode === 'DEFAULT';
        this.activeTouchStart = {
          x: t0.clientX,
          y: t0.clientY,
          moved: false,
          boxDragging: shouldBox,
        };
        if (shouldBox) {
          this.boxStart = { x: t0.clientX, y: t0.clientY };
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (this.phase !== 'PLAYING' || this.isZoomingOut) return;
      if (e.touches.length === 2 && this.pinchPrevDist !== null) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const curDist = Math.hypot(dx, dy);
        const delta = this.pinchPrevDist - curDist;
        this.pinchPrevDist = curDist;
        this.diveTargetDistance = null;
        if (this.strategicCtx && delta > 6 && this.camDistance >= 420) {
          this.requestExitToStrategic();
          return;
        }
        this.camDistance = THREE.MathUtils.clamp(this.camDistance + delta * 1.15, 26, 450);
        const t = (this.camDistance - 26) / (450 - 26);
        this.camPitch = THREE.MathUtils.lerp(0.48, 1.12, t);
      } else if (e.touches.length === 1 && !this.touchPinchCancelled && this.activeTouchStart) {
        const t0 = e.touches[0];
        const totalDist = Math.hypot(t0.clientX - this.activeTouchStart.x, t0.clientY - this.activeTouchStart.y);
        if (totalDist > 8) {
          this.activeTouchStart.moved = true;
        }

        if (this.activeTouchStart.boxDragging) {
          if (this.activeTouchStart.moved) {
            e.preventDefault();
            const minX = Math.min(this.boxStart.x, t0.clientX);
            const minY = Math.min(this.boxStart.y, t0.clientY);
            const w = Math.abs(t0.clientX - this.boxStart.x);
            const h = Math.abs(t0.clientY - this.boxStart.y);
            this.onSelectionBox({ x: minX, y: minY, w, h });
          }
        } else if (this.touchPanLast && this.activeTouchStart.moved) {
          e.preventDefault();
          const dx = t0.clientX - this.touchPanLast.x;
          const dy = t0.clientY - this.touchPanLast.y;
          const factor = this.camDistance * 0.0018;
          const fx = -Math.sin(this.camYaw);
          const fz = -Math.cos(this.camYaw);
          const rx = Math.cos(this.camYaw);
          const rz = -Math.sin(this.camYaw);
          this.camTarget.x -= (rx * dx - fx * dy) * factor;
          this.camTarget.z -= (rz * dx - fz * dy) * factor;
        }
        this.touchPanLast = { x: t0.clientX, y: t0.clientY };
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        this.pinchPrevDist = null;
        this.touchPanLast = null;
        if (this.activeTouchStart && !this.touchPinchCancelled) {
          const st = this.activeTouchStart;
          const ct = e.changedTouches[0];
          this.onSelectionBox(null);
          if (ct) {
            if (st.boxDragging && st.moved) {
              const minX = Math.min(this.boxStart.x, ct.clientX);
              const maxX = Math.max(this.boxStart.x, ct.clientX);
              const minY = Math.min(this.boxStart.y, ct.clientY);
              const maxY = Math.max(this.boxStart.y, ct.clientY);
              this.clearSelection();
              const rect = el.getBoundingClientRect();
              let anyPicked = false;
              for (const u of this.units) {
                if (u.faction !== this.playerFaction || u.isNeutralForeign) continue;
                _v3B.set(u.x, u.y + (u.spec.isHelicopter ? 13.8 : 1.1), u.z).project(this.camera);
                const sx = ((_v3B.x + 1) / 2) * rect.width + rect.left;
                const sy = ((-_v3B.y + 1) / 2) * rect.height + rect.top;
                if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
                  this.selectedUnitIds.add(u.uid);
                  u.visual.selectionRing.visible = true;
                  anyPicked = true;
                }
              }
              if (anyPicked) tacticalAudio.playOrderAck();
              this.emitHud();
            } else if (!st.moved) {
              const picked = this.pickUnitAtScreen(ct.clientX, ct.clientY);
              const hitFriendly = Boolean(
                picked && picked.faction === this.playerFaction && !picked.isNeutralForeign,
              );
              const hitEnemy = Boolean(picked && picked.faction !== this.playerFaction);
              const groundPt = this.screenToGround(ct.clientX, ct.clientY);
              const action = resolveSingleTouchTapAction({
                touchMode: this.touchMode,
                cursorMode: this.cursorMode,
                hasDeploySpec: Boolean(this.activeDeploySpecId),
                hasSelectedUnits: this.selectedUnitIds.size > 0,
                hitFriendlyUnit: hitFriendly,
                hitEnemyUnit: hitEnemy,
              });

              if (action === 'DEPLOY' && groundPt) {
                this.handleDeployClick(groundPt.x, groundPt.z);
              } else if (action === 'CURSOR_ORDER' && groundPt) {
                this.issueOrderAt(groundPt.x, groundPt.z, this.cursorMode);
                this.cursorMode = 'DEFAULT';
                this.emitHud();
              } else if (action === 'SELECT_UNIT' && picked) {
                this.clearSelection();
                this.selectedUnitIds.add(picked.uid);
                picked.visual.selectionRing.visible = true;
                tacticalAudio.playOrderAck();
                this.emitHud();
              } else if (action === 'ATTACK_UNIT' && picked) {
                this.issueAttackTargetOrder(picked);
                this.emitHud();
              } else if (action === 'MOVE_ORDER' && groundPt) {
                this.issueOrderAt(groundPt.x, groundPt.z, 'DEFAULT');
                this.emitHud();
              } else if (action === 'ATTACK_MOVE_ORDER' && groundPt) {
                this.issueOrderAt(groundPt.x, groundPt.z, 'ATTACK_MOVE');
                this.emitHud();
              } else {
                this.clearSelection();
                this.emitHud();
              }
            }
          }
        } else {
          this.onSelectionBox(null);
        }
        this.activeTouchStart = null;
        this.touchPinchCancelled = false;
      }
    };

    const onContextLost = (e: Event) => e.preventDefault();

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    el.addEventListener('contextmenu', onContextMenu);
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('webglcontextlost', onContextLost);

    this.unbindEvents = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      el.removeEventListener('contextmenu', onContextMenu);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('webglcontextlost', onContextLost);
    };
  }

  private unbindEvents: () => void = () => {};

  private handleDeployClick(destX: number, destZ: number) {
    if (!this.activeDeploySpecId) return;
    if (this.strategicCtx && !this.strategicCtx.allowTacticalReinforce) {
      this.triggerAlert('Adding troops is disabled in RTS Mode — return to GS Mode.');
      this.activeDeploySpecId = null;
      this.cursorMode = 'DEFAULT';
      this.deployMarker.visible = false;
      this.emitHud();
      return;
    }
    const spec = getUnitSpec(this.activeDeploySpecId);
    if (!spec) return;
    if ((this.unitAvailability[spec.id] ?? 0) <= 0 || this.playerCp < spec.cost) return;

    this.playerCp -= spec.cost;
    this.unitAvailability[spec.id] -= 1;
    this.stats.unitsDeployed += 1;

    // If player owns the Airbase and deploys a Helicopter, launch straight from the Airbase!
    const airbase = this.sectors.find((s) => s.id === 'AIRBASE');
    const spawnAtAirbase = Boolean(spec.isHelicopter && airbase?.owner === this.playerFaction);

    const pA = this.strategicCtx?.playerSpawnAnchor;
    let spawnX = this.playerFaction === 'NATO' ? -665 : 665;
    let spawnZ = THREE.MathUtils.clamp(destZ, -430, 430);
    let yaw = this.playerFaction === 'NATO' ? 0 : Math.PI;

    if (spawnAtAirbase) {
      spawnX = airbase!.x;
      spawnZ = airbase!.z;
      yaw = pA ? pA.yaw : yaw;
    } else if (pA) {
      spawnX = Math.abs(pA.edgeX) >= MAP_HALF_W - 45 ? pA.edgeX : THREE.MathUtils.clamp(destX, -580, 580);
      spawnZ = Math.abs(pA.edgeZ) >= MAP_HALF_H - 40 ? pA.edgeZ : THREE.MathUtils.clamp(destZ, -420, 420);
      yaw = pA.yaw;
    }

    this.clearSelection();
    const u = this.spawnUnit(spec.id, spawnX, spawnZ, yaw, true, destX, destZ);
    if (u && spec.isArtillery) {
      u.order = 'MOVE';
      u.targetX = THREE.MathUtils.clamp(destX, -MAP_HALF_W + 20, MAP_HALF_W - 20);
      u.targetZ = THREE.MathUtils.clamp(destZ, -MAP_HALF_H + 20, MAP_HALF_H - 20);
    }

    tacticalAudio.playDeploy();

    if ((this.unitAvailability[spec.id] ?? 0) <= 0 || this.playerCp < spec.cost) {
      this.activeDeploySpecId = null;
      this.cursorMode = 'DEFAULT';
      this.deployMarker.visible = false;
    }
    this.emitHud();
  }

  private issueOrderAt(tx: number, tz: number, mode: ActiveCursorMode) {
    const selected = this.units.filter((u) => this.selectedUnitIds.has(u.uid));
    if (selected.length === 0) return;

    const clampedX = THREE.MathUtils.clamp(tx, -MAP_HALF_W + 5, MAP_HALF_W - 5);
    const clampedZ = THREE.MathUtils.clamp(tz, -MAP_HALF_H + 5, MAP_HALF_H - 5);

    const cols = Math.ceil(Math.sqrt(selected.length));
    selected.forEach((u, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const offX = (col - (cols - 1) / 2) * 10;
      const offZ = (row - (Math.ceil(selected.length / cols) - 1) / 2) * 10;

      if (mode === 'FIRE_POS' && u.spec.isArtillery) {
        u.order = 'FIRE_POS';
        u.targetX = clampedX + offX * 0.5;
        u.targetZ = clampedZ + offZ * 0.5;
        u.targetUnitId = null;
      } else if (mode === 'FAST_MOVE') {
        u.order = 'FAST_MOVE';
        u.targetX = clampedX + offX;
        u.targetZ = clampedZ + offZ;
        u.targetUnitId = null;
      } else if (mode === 'REVERSE') {
        u.order = 'REVERSE';
        u.targetX = clampedX + offX;
        u.targetZ = clampedZ + offZ;
        u.targetUnitId = null;
      } else if (mode === 'ATTACK_MOVE') {
        u.order = 'ATTACK_MOVE';
        u.targetX = clampedX + offX;
        u.targetZ = clampedZ + offZ;
        u.targetUnitId = null;
      } else {
        u.order = 'MOVE';
        u.targetX = clampedX + offX;
        u.targetZ = clampedZ + offZ;
        u.targetUnitId = null;
      }
    });

    tacticalAudio.playOrderAck();
    this.emitHud();
  }

  private issueAttackTargetOrder(enemy: SimUnit) {
    let any = false;
    for (const u of this.units) {
      if (!this.selectedUnitIds.has(u.uid)) continue;
      if (u.spec.isArtillery) {
        u.order = 'FIRE_POS';
        u.targetX = enemy.x;
        u.targetZ = enemy.z;
      } else {
        u.order = 'ATTACK_TARGET';
        u.targetUnitId = enemy.uid;
      }
      any = true;
    }
    if (any) {
      tacticalAudio.playOrderAck();
      this.emitHud();
    }
  }

  // ============== 60 FPS LABEL POSITION SYNC & HUD EMISSION ==============

  private syncWorldLabels() {
    if (!this.onSyncWorldLabels || this.phase !== 'PLAYING') return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    let count = 0;

    for (const sec of this.sectors) {
      const scouted = sec.owner === this.playerFaction || this.isPointScouted(sec.x, sec.z);
      _v3A.set(sec.x, groundHeightAt(sec.x, sec.z) + 8.0, sec.z).project(this.camera);
      const visible = scouted && _v3A.z < 1 && _v3A.z > -1;
      const sx = ((_v3A.x + 1) / 2) * w;
      const sy = ((-_v3A.y + 1) / 2) * h;
      let item = this.fastLabelScratch[count];
      if (!item) {
        item = { id: '', screenX: 0, screenY: 0, visible: false, kind: 'SECTOR' };
        this.fastLabelScratch[count] = item;
      }
      item.id = `sec_${sec.id}`;
      item.screenX = sx;
      item.screenY = sy;
      item.visible = visible;
      item.kind = 'SECTOR';
      count++;
    }

    for (const u of this.units) {
      const isVisibleToPlayer =
        (u.faction === this.playerFaction && !u.isNeutralForeign) ||
        u.spottedByPlayer ||
        u.revealedTimer > 0;
      if (!isVisibleToPlayer) continue;
      _v3A
        .set(u.x, u.y + (u.spec.isHelicopter ? 17.2 : 4.8), u.z)
        .project(this.camera);
      const sx = ((_v3A.x + 1) / 2) * w;
      const sy = ((-_v3A.y + 1) / 2) * h;
      const visible =
        _v3A.z < 1 && _v3A.z > -1 && sx > -80 && sx < w + 80 && sy > -80 && sy < h + 80;
      let item = this.fastLabelScratch[count];
      if (!item) {
        item = { id: '', screenX: 0, screenY: 0, visible: false, kind: 'UNIT' };
        this.fastLabelScratch[count] = item;
      }
      item.id = u.uid;
      item.screenX = sx;
      item.screenY = sy;
      item.visible = visible;
      item.kind = 'UNIT';
      count++;
    }

    for (const s of this.ships) {
      if (!s.group.visible) continue;
      _v3A.set(s.x, s.y + s.deckY + 6.5, s.z).project(this.camera);
      const sx = ((_v3A.x + 1) / 2) * w;
      const sy = ((-_v3A.y + 1) / 2) * h;
      const visible =
        _v3A.z < 1 && _v3A.z > -1 && sx > -100 && sx < w + 100 && sy > -100 && sy < h + 100;
      let item = this.fastLabelScratch[count];
      if (!item) {
        item = { id: '', screenX: 0, screenY: 0, visible: false, kind: 'NAVY' };
        this.fastLabelScratch[count] = item;
      }
      item.id = `ship_${s.uid}`;
      item.screenX = sx;
      item.screenY = sy;
      item.visible = visible;
      item.kind = 'NAVY';
      count++;
    }

    this.fastLabelScratch.length = count;
    this.onSyncWorldLabels(this.fastLabelScratch);
  }

  private emitHud() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    const selectedUnits: UnitHudSummary[] = [];
    const minimapBlips: MinimapBlip[] = [];
    const worldLabels: WorldLabel[] = [];

    for (const sec of this.sectors) {
      const scouted = sec.owner === this.playerFaction || this.isPointScouted(sec.x, sec.z);
      _v3A.set(sec.x, groundHeightAt(sec.x, sec.z) + 8.0, sec.z).project(this.camera);
      const visible = scouted && _v3A.z < 1 && _v3A.z > -1;
      worldLabels.push({
        id: `sec_${sec.id}`,
        screenX: ((_v3A.x + 1) / 2) * w,
        screenY: ((-_v3A.y + 1) / 2) * h,
        visible,
        kind: 'SECTOR',
        title: sec.name.toUpperCase(),
        sub: sec.subtitle,
        faction: sec.owner,
        ownerCountryId: sec.ownerCountryId,
        ownerCountryName: sec.ownerCountryName,
        ownerShortCode: sec.ownerShortCode,
        colorRgb: sec.colorRgb,
      });
    }

    for (const u of this.units) {
      const isSelected = this.selectedUnitIds.has(u.uid);
      const isVisibleToPlayer =
        (u.faction === this.playerFaction && !u.isNeutralForeign) ||
        u.spottedByPlayer ||
        u.revealedTimer > 0;

      if (isVisibleToPlayer) {
        minimapBlips.push({
          x: u.x,
          z: u.z,
          faction: u.isNeutralForeign ? 'NEUTRAL' : u.faction,
          category: u.spec.category,
          selected: isSelected,
          countryId: u.countryId,
          colorRgb: u.colorRgb,
        });

        if (this.phase === 'PLAYING') {
          _v3A
            .set(u.x, u.y + (u.spec.isHelicopter ? 17.2 : 4.6), u.z)
            .project(this.camera);
          const sx = ((_v3A.x + 1) / 2) * w;
          const sy = ((-_v3A.y + 1) / 2) * h;
          const inScreen =
            _v3A.z < 1 && _v3A.z > -1 && sx > -40 && sx < w + 40 && sy > -40 && sy < h + 40;
          if (inScreen) {
            worldLabels.push({
              id: u.uid,
              screenX: sx,
              screenY: sy,
              visible: true,
              kind: 'UNIT',
              title: u.countryShortCode ? `${u.countryShortCode} ${u.spec.shortName}` : u.spec.shortName,
              faction: u.isNeutralForeign ? 'NEUTRAL' : u.faction,
              hpRatio: Math.max(0, u.hp / u.spec.maxHp),
              moraleRatio: u.morale / 100,
              category: u.spec.category,
              selected: isSelected,
              isCommand: Boolean(u.spec.isCommand),
              supplyCut: u.supplyCut,
              countryId: u.countryId,
              countryName: u.countryName,
              countryShortCode: u.countryShortCode,
              colorRgb: u.colorRgb,
              gsDivisionLabel: u.gsDivisionLabel,
              isNeutralForeign: u.isNeutralForeign,
            });
          }
        }
      }

      if (isSelected) {
        selectedUnits.push({
          uid: u.uid,
          specId: u.spec.id,
          name: u.spec.name,
          shortName: u.spec.shortName,
          category: u.spec.category,
          faction: u.faction,
          hp: Math.ceil(u.hp),
          maxHp: u.spec.maxHp,
          morale: Math.round(u.morale),
          cohesion: getCohesion(u.morale),
          ammo: Math.floor(u.ammo),
          maxAmmo: u.spec.maxAmmo,
          cover: u.cover,
          order: u.order,
          holdFire: u.holdFire,
          smokeCooldown: Math.ceil(u.smokeCooldown),
          hasSmoke: Boolean(u.spec.hasSmoke),
          isArtillery: Boolean(u.spec.isArtillery),
          isCommand: Boolean(u.spec.isCommand),
          isSupply: Boolean(u.spec.isSupply),
          isHelicopter: Boolean(u.spec.isHelicopter),
          supplyCut: u.supplyCut,
          kills: u.kills,
          x: u.x,
          z: u.z,
          countryId: u.countryId,
          countryName: u.countryName,
          countryShortCode: u.countryShortCode,
          colorRgb: u.colorRgb,
          gsDivisionLabel: u.gsDivisionLabel,
        });
      }
    }

    let selectedNavySummary: HudSnapshot['selectedNavySummary'] = null;
    for (const s of this.ships) {
      if (s.hp <= 0 || !s.group.visible) continue;
      const isSelected = this.selectedShipId === s.uid;
      minimapBlips.push({
        x: s.x,
        z: s.z,
        faction: s.side === 'NEUTRAL' ? 'NEUTRAL' : s.faction,
        category: 'REC',
        selected: isSelected,
        countryId: s.data.countryId,
      });
      if (this.phase === 'PLAYING') {
        _v3A.set(s.x, s.y + s.deckY + 6.5, s.z).project(this.camera);
        const sx = ((_v3A.x + 1) / 2) * w;
        const sy = ((-_v3A.y + 1) / 2) * h;
        const inScreen =
          _v3A.z < 1 && _v3A.z > -1 && sx > -100 && sx < w + 100 && sy > -100 && sy < h + 100;
        if (inScreen) {
          worldLabels.push({
            id: `ship_${s.uid}`,
            screenX: sx,
            screenY: sy,
            visible: true,
            kind: 'NAVY',
            title: s.data.name,
            sub: `${s.data.flagshipClass} ×${s.data.shipCount}`,
            faction: s.side === 'NEUTRAL' ? 'NEUTRAL' : s.faction,
            hpRatio: Math.max(0, s.hp / s.maxHp),
            selected: isSelected,
            inCombat: s.inCombatTimer > 0,
            isSubmarine: s.data.isSubmarine,
            shipCount: s.data.shipCount,
            countryId: s.data.countryId,
          });
        }
      }
      if (isSelected) {
        selectedNavySummary = {
          id: s.uid,
          name: s.data.name,
          flagshipClass: s.data.flagshipClass,
          shipCount: s.data.shipCount,
          hp: Math.ceil(s.hp),
          maxHp: s.maxHp,
          side: s.side,
          inCombat: s.inCombatTimer > 0,
          isSubmarine: s.data.isSubmarine,
          x: s.x,
          z: s.z,
        };
      }
    }

    let thirdPerson: HudSnapshot['thirdPerson'] = null;
    if (this.tps?.active) {
      if (this.tps.entityType === 'UNIT') {
        const u = this.unitById.get(this.tps.entityId);
        if (u && u.hp > 0) {
          thirdPerson = {
            active: true,
            mode: this.tps.mode,
            entityId: u.uid,
            entityName: u.spec.name,
            hp: Math.ceil(u.hp),
            maxHp: u.spec.maxHp,
            ammo: Math.floor(u.ammo),
            maxAmmo: u.spec.maxAmmo,
            altitude: this.tps.mode === 'HELICOPTER' ? Math.round(this.tps.heliAlt * 10) / 10 : undefined,
            speedKph: this.tps.speedKph,
            weaponCooldownRatio: u.spec.primaryWeapon
              ? THREE.MathUtils.clamp(u.primaryCooldown / Math.max(0.2, u.spec.primaryWeapon.reloadTime), 0, 1)
              : 0,
          };
        }
      } else {
        const s = this.shipById.get(this.tps.entityId);
        if (s && s.hp > 0) {
          thirdPerson = {
            active: true,
            mode: this.tps.mode,
            entityId: s.uid,
            entityName:
              this.tps.mode === 'MARINE_DECK' ? `USMC Marine · ${s.data.name}` : `${s.data.name} (${s.data.flagshipClass})`,
            hp: Math.ceil(s.hp),
            maxHp: s.maxHp,
            ammo: this.tps.mode === 'MARINE_DECK' ? this.tps.marineAmmo : s.ammo,
            maxAmmo: this.tps.mode === 'MARINE_DECK' ? 60 : s.maxAmmo,
            speedKph: this.tps.speedKph,
            weaponCooldownRatio:
              this.tps.mode === 'MARINE_DECK'
                ? THREE.MathUtils.clamp(this.tps.marineCooldown / 1.4, 0, 1)
                : THREE.MathUtils.clamp(s.primaryCooldown / 1.8, 0, 1),
            canManDeckGun: true,
            inCombat: s.inCombatTimer > 0,
          };
        }
      }
    }

    let gsDateLabel = this.strategicCtx?.gsDateLabel;
    if (gsDateLabel && this.gsDaysOffset > 0) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(gsDateLabel);
      if (m) {
        const dtMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + this.gsDaysOffset);
        gsDateLabel = new Date(dtMs).toISOString().slice(0, 10);
      }
    }

    this.onHudUpdate({
      phase: this.phase,
      paused: this.paused,
      speed: this.speed,
      playerFaction: this.playerFaction,
      natoScore: Math.floor(this.natoScore),
      pactScore: Math.floor(this.pactScore),
      targetScore: this.targetScore,
      natoLandPct: this.natoLandPct,
      pactLandPct: this.pactLandPct,
      territoryGrid: new Int8Array(this.territoryGrid),
      fogGrid: new Uint8Array(this.fogUint),
      gridCols: GRID_COLS,
      gridRows: GRID_ROWS,
      matchTime: Math.floor(this.matchTime),
      commandPoints: Math.floor(this.playerCp),
      cpIncomePerMin: this.playerIncomePerMin,
      sectors: this.sectors.map((s) => ({ ...s })),
      selectedUnits,
      unitCounts: { ...this.unitAvailability },
      activeDeploySpecId: this.activeDeploySpecId,
      cursorMode: this.cursorMode,
      losPreviewActive: this.losPreviewActive,
      muted: tacticalAudio.isMuted(),
      minimapBlips,
      cameraRect: {
        x: this.camTarget.x,
        z: this.camTarget.z,
        w: this.camDistance * 1.15,
        h: this.camDistance * 0.72,
      },
      worldLabels,
      stats: { ...this.stats },
      battleAlert: this.battleAlert,
      strategicContext: this.strategicCtx,
      camDistance: Math.round(this.camDistance),
      zoomOutEscapeProgress: this.zoomOutProgress,
      localSolarHour: Math.round(((this.sunPhase * 24 + 6) % 24) * 10) / 10,
      gsDateLabel,
      biomeLabel: this.strategicCtx?.dominantBiome?.toUpperCase() ?? 'PLAINS',
      fogCoveragePct: this.fogCoveragePct,
      touchMode: this.touchMode,
      selectedNavySummary,
      thirdPerson,
    });
  }

  public dispose() {
    this.destroyed = true;
    this.exitThirdPerson(true);
    this.clearShips();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.envHandle.disposeTerrain();
    this.territoryTex.dispose();
    this.territoryMesh.geometry.dispose();
    (this.territoryMesh.material as THREE.Material).dispose();
    this.fogTex.dispose();
    this.fogMesh.geometry.dispose();
    this.fogMat.dispose();
    this.projectileInstMesh.geometry.dispose();
    (this.projectileInstMesh.material as THREE.Material).dispose();
    this.particleInstMesh.geometry.dispose();
    (this.particleInstMesh.material as THREE.Material).dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    if (this.envTex) {
      this.envTex.dispose();
      this.envTex = null;
    }
    disposeUnitVisualCaches();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
