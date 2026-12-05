import * as THREE from 'three';
import { OPTIMIZATION_PRESETS, ResolvedRenderBudgets, resolveRenderBudgets } from '../perf/hardwareProfile';
import type { PerformanceSettings } from '../sim/types';
import type { CitizenProfile, SimsActionId } from './cityTypes';

export interface SimsStationInfo {
  actionId: SimsActionId;
  label: string;
  spotX: number;
  spotZ: number;
  faceYaw: number;
}

export interface HouseSimsCallbacks {
  onSelectStation?: (station: SimsStationInfo | null) => void;
  onReachStation: (actionId: SimsActionId, stationLabel: string) => void;
  onZoomOutToCity: () => void;
}

interface CitizenRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  shirtMat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
}

const FLOOR_MIN_X = -6.0;
const FLOOR_MAX_X = 6.0;
const FLOOR_MIN_Z = -4.6;
const FLOOR_MAX_Z = 4.6;

export const HOUSE_STATIONS: SimsStationInfo[] = [
  {
    actionId: 'cook_meal',
    label: 'Kitchen Stove & Dining (Cook & Eat)',
    spotX: -3.2,
    spotZ: -3.1,
    faceYaw: Math.PI,
  },
  {
    actionId: 'snack',
    label: 'Refrigerator (Quick Snack)',
    spotX: -5.0,
    spotZ: -3.0,
    faceYaw: Math.PI,
  },
  {
    actionId: 'watch_tv',
    label: 'Living Room Sofa & TV',
    spotX: 2.3,
    spotZ: -2.0,
    faceYaw: Math.PI,
  },
  {
    actionId: 'sleep',
    label: 'Queen Bed (Rest & Sleep)',
    spotX: 3.1,
    spotZ: 2.6,
    faceYaw: Math.PI / 2,
  },
  {
    actionId: 'shower',
    label: 'Bathroom Walk-In Shower',
    spotX: -4.2,
    spotZ: 2.6,
    faceYaw: -Math.PI / 2,
  },
  {
    actionId: 'study_work',
    label: 'Home Computer Desk (Work / Study)',
    spotX: 0.1,
    spotZ: 3.1,
    faceYaw: 0,
  },
  {
    actionId: 'phone_chat',
    label: 'Living Room Lounge (Call Friends)',
    spotX: -0.4,
    spotZ: -0.2,
    faceYaw: 0.4,
  },
];

export class HouseSimsEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private callbacks: HouseSimsCallbacks;
  private budgets: ResolvedRenderBudgets;
  private isSoftwareGl: boolean;

  private sharedResources: Array<{ dispose: () => void }> = [];
  private stationPickers: THREE.Mesh[] = [];
  private floorMesh!: THREE.Mesh;
  private tvScreenMesh!: THREE.Mesh;
  private stoveGlowMesh!: THREE.Mesh;
  private foodPlateGroup!: THREE.Group;
  private targetRing!: THREE.Mesh;
  private citizenRig!: CitizenRig;

  private simX = -0.3;
  private simZ = 0.2;
  private simYaw = 0;
  private walkPhase = 0;
  private activeActionTimer = 0;
  private activeActionKind: SimsActionId | null = null;
  private moveGoal: { x: number; z: number; station?: SimsStationInfo } | null = null;

  private camYaw = 0.42;
  private camPitch = 0.62;
  private camDist = 14.5;
  private zoomOutThresholdAccumulator = 0;

  private keysHeld = new Set<string>();
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private isOrbiting = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointer = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private mouseNdc = new THREE.Vector2();
  private frameId = 0;
  private lastTime = performance.now();
  private destroyed = false;

  constructor(
    container: HTMLElement,
    citizen: CitizenProfile,
    callbacks: HouseSimsCallbacks,
    perfSettings?: PerformanceSettings,
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const glProbe = (() => {
      try {
        const c = document.createElement('canvas');
        const g = c.getContext('webgl2') || c.getContext('webgl');
        if (!g) return { software: true, maxTex: 2048 };
        const wgl = g as WebGLRenderingContext;
        const maxTex = Number(wgl.getParameter(wgl.MAX_TEXTURE_SIZE)) || 2048;
        const ext = wgl.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(wgl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : wgl.RENDERER) ?? '');
        wgl.getExtension('WEBGL_lose_context')?.loseContext();
        return { software: /SwiftShader|llvmpipe|softpipe|Software/i.test(gpu), maxTex };
      } catch {
        return { software: true, maxTex: 2048 };
      }
    })();

    this.isSoftwareGl = glProbe.software;
    this.budgets = resolveRenderBudgets(
      perfSettings ?? (this.isSoftwareGl ? OPTIMIZATION_PRESETS.potato : OPTIMIZATION_PRESETS.balanced),
      glProbe.maxTex,
      this.isSoftwareGl,
      window.devicePixelRatio || 1,
    );

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.budgets.effectivePreset !== 'potato',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(this.budgets.pixelRatio, this.budgets.rtsDprCap));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = this.budgets.rtsShadowsEnabled;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x161c28);
    this.scene.fog = new THREE.FogExp2(0x161c28, 0.008);

    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.2, 220);

    const hemi = new THREE.HemisphereLight(0xfff1dc, 0x3b4252, 1.15);
    this.scene.add(hemi);

    const warmSun = new THREE.DirectionalLight(0xffe7c2, 1.7);
    warmSun.position.set(10, 16, 10);
    warmSun.castShadow = this.budgets.rtsShadowsEnabled;
    warmSun.shadow.mapSize.set(this.budgets.rtsShadowMapSize, this.budgets.rtsShadowMapSize);
    warmSun.shadow.camera.left = -11;
    warmSun.shadow.camera.right = 11;
    warmSun.shadow.camera.top = 11;
    warmSun.shadow.camera.bottom = -11;
    this.scene.add(warmSun);

    const kitchenFill = new THREE.PointLight(0xffd29d, 0.75, 18);
    kitchenFill.position.set(-2.5, 4.2, -1.5);
    this.scene.add(kitchenFill);

    this.buildHouseInterior();
    this.citizenRig = this.buildCitizenRig(citizen);
    this.citizenRig.root.position.set(this.simX, 0, this.simZ);
    this.scene.add(this.citizenRig.root);

    const ringGeo = new THREE.RingGeometry(0.32, 0.44, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    this.targetRing = new THREE.Mesh(ringGeo, ringMat);
    this.targetRing.position.y = 0.05;
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);
    this.sharedResources.push(ringGeo, ringMat);

    this.bindEvents();
    this.startLoop();
  }

  private mkMat(color: number, roughness = 0.78, metalness = 0.08): THREE.Material {
    const m =
      this.budgets.shaderQuality === 'fast_lambert'
        ? new THREE.MeshLambertMaterial({ color })
        : new THREE.MeshStandardMaterial({ color, roughness, metalness });
    this.sharedResources.push(m);
    return m;
  }

  private addBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true,
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    this.sharedResources.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow && this.budgets.rtsShadowsEnabled;
    mesh.receiveShadow = this.budgets.rtsShadowsEnabled;
    parent.add(mesh);
    return mesh;
  }

  private registerPicker(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    station: SimsStationInfo,
  ) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedResources.push(geo, mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.userData.station = station;
    this.scene.add(m);
    this.stationPickers.push(m);
  }

  private buildHouseInterior() {
    const root = new THREE.Group();
    this.scene.add(root);

    // Exterior lawn & porch foundation outside house walls
    const yardGeo = new THREE.PlaneGeometry(42, 34);
    yardGeo.rotateX(-Math.PI / 2);
    const yard = new THREE.Mesh(yardGeo, this.mkMat(0x365934, 0.95, 0));
    yard.position.y = -0.08;
    yard.receiveShadow = this.budgets.rtsShadowsEnabled;
    root.add(yard);
    this.sharedResources.push(yardGeo);

    // Warm Oak Hardwood Floor (interactive click-to-walk target)
    const floorGeo = new THREE.BoxGeometry(13.6, 0.14, 10.6);
    this.sharedResources.push(floorGeo);
    this.floorMesh = new THREE.Mesh(floorGeo, this.mkMat(0x9b6b43, 0.72, 0.05));
    this.floorMesh.position.set(0, -0.05, 0);
    this.floorMesh.receiveShadow = this.budgets.rtsShadowsEnabled;
    root.add(this.floorMesh);

    // Kitchen Ceramic Tile Patch
    this.addBox(root, 5.2, 0.02, 4.4, -3.9, 0.025, -2.9, this.mkMat(0xd6d3d1, 0.55, 0.05), false);
    // Bathroom Ceramic Tile Patch
    this.addBox(root, 4.4, 0.02, 4.1, -4.3, 0.025, 2.9, this.mkMat(0xcfe8ee, 0.4, 0.08), false);
    // Living Room Woven Rug
    this.addBox(root, 4.4, 0.025, 3.0, 2.2, 0.028, -2.5, this.mkMat(0x883b3b, 0.95, 0), false);

    // Cutaway Perimeter Walls (Back + Left + Right + Low Front Sill)
    const wallMat = this.mkMat(0xe7dfd1, 0.85, 0);
    const trimMat = this.mkMat(0xf8fafc, 0.7, 0);
    this.addBox(root, 13.8, 3.4, 0.24, 0, 1.7, -5.25, wallMat);
    this.addBox(root, 0.24, 3.4, 10.6, -6.78, 1.7, 0, wallMat);
    this.addBox(root, 0.24, 3.4, 10.6, 6.78, 1.7, 0, wallMat);
    // Bathroom partial partition wall
    this.addBox(root, 0.2, 2.6, 3.4, -2.1, 1.3, 3.4, wallMat);
    // Low front cutaway wall so camera sees inside clearly
    this.addBox(root, 13.8, 0.42, 0.22, 0, 0.21, 5.22, trimMat);

    // Picture Window on Back Wall (Living room view)
    this.addBox(root, 3.2, 1.7, 0.14, 2.2, 1.9, -5.12, trimMat, false);
    this.addBox(root, 2.9, 1.4, 0.16, 2.2, 1.9, -5.1, this.mkMat(0x7dd3fc, 0.1, 0.4), false);

    // 1. KITCHEN (Fridge + Stove + Counter + Dining Table & Plate)
    const cabinetMat = this.mkMat(0xd9c7ad, 0.72, 0.06);
    const counterMat = this.mkMat(0x334155, 0.35, 0.2);
    const steelMat = this.mkMat(0xcbd5e1, 0.28, 0.65);

    // Fridge
    this.addBox(root, 1.05, 2.35, 0.95, -5.85, 1.18, -4.55, steelMat);
    this.addBox(root, 0.06, 0.6, 0.06, -5.3, 1.55, -4.05, this.mkMat(0x475569, 0.3, 0.8), false);
    this.registerPicker(1.3, 2.5, 1.3, -5.85, 1.2, -4.5, HOUSE_STATIONS[1]);

    // Counter & Stove
    this.addBox(root, 3.6, 0.95, 0.9, -3.4, 0.48, -4.6, cabinetMat);
    this.addBox(root, 3.66, 0.08, 0.96, -3.4, 0.98, -4.6, counterMat);
    // Stove range + frying pan + burner glow
    this.addBox(root, 0.95, 0.97, 0.92, -3.2, 0.49, -4.58, steelMat);
    const burnerMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    this.sharedResources.push(burnerMat);
    this.stoveGlowMesh = this.addBox(root, 0.48, 0.04, 0.48, -3.2, 1.02, -4.58, burnerMat, false);
    this.registerPicker(2.4, 1.6, 1.4, -3.3, 0.8, -4.4, HOUSE_STATIONS[0]);

    // Dining Table & Chairs + Plate of food
    const oakMat = this.mkMat(0x7c4a26, 0.65, 0.05);
    this.addBox(root, 1.85, 0.08, 1.1, -2.5, 0.82, -2.2, oakMat);
    this.addBox(root, 0.1, 0.8, 0.1, -3.3, 0.4, -2.65, oakMat);
    this.addBox(root, 0.1, 0.8, 0.1, -1.7, 0.4, -2.65, oakMat);
    this.addBox(root, 0.1, 0.8, 0.1, -3.3, 0.4, -1.75, oakMat);
    this.addBox(root, 0.1, 0.8, 0.1, -1.7, 0.4, -1.75, oakMat);
    // Chairs
    this.addBox(root, 0.48, 0.46, 0.48, -2.5, 0.23, -1.35, oakMat);
    this.addBox(root, 0.48, 0.95, 0.08, -2.5, 0.48, -1.12, oakMat);
    this.addBox(root, 0.48, 0.46, 0.48, -2.5, 0.23, -3.05, oakMat);
    this.addBox(root, 0.48, 0.95, 0.08, -2.5, 0.48, -3.28, oakMat);

    // Food Plate Group on Dining Table (visible especially when cooking/eating)
    this.foodPlateGroup = new THREE.Group();
    this.foodPlateGroup.position.set(-2.5, 0.88, -2.2);
    const plateGeo = new THREE.CylinderGeometry(0.24, 0.2, 0.04, 14);
    const roastGeo = new THREE.SphereGeometry(0.12, 10, 8);
    this.sharedResources.push(plateGeo, roastGeo);
    const plate = new THREE.Mesh(plateGeo, this.mkMat(0xf8fafc, 0.2, 0.1));
    const meal = new THREE.Mesh(roastGeo, this.mkMat(0xd97706, 0.6, 0.05));
    meal.position.y = 0.06;
    meal.scale.set(1.2, 0.65, 1.0);
    this.foodPlateGroup.add(plate, meal);
    root.add(this.foodPlateGroup);
    this.registerPicker(2.0, 1.3, 1.8, -2.5, 0.7, -2.2, HOUSE_STATIONS[0]);

    // 2. LIVING ROOM (Sofa + Coffee Table + TV Console + Animated TV + Bookshelf)
    const sofaMat = this.mkMat(0x3b668c, 0.88, 0.03);
    this.addBox(root, 2.8, 0.44, 0.95, 2.3, 0.24, -1.5, sofaMat);
    this.addBox(root, 2.8, 0.85, 0.24, 2.3, 0.55, -1.1, sofaMat);
    this.addBox(root, 0.25, 0.65, 0.95, 0.98, 0.42, -1.5, sofaMat);
    this.addBox(root, 0.25, 0.65, 0.95, 3.62, 0.42, -1.5, sofaMat);
    // Coffee Table
    this.addBox(root, 1.6, 0.36, 0.85, 2.3, 0.18, -2.85, oakMat);
    // TV Console & Screen
    this.addBox(root, 2.4, 0.55, 0.55, 2.3, 0.28, -4.65, this.mkMat(0x27272a, 0.5, 0.3));
    this.addBox(root, 2.1, 1.25, 0.12, 2.3, 1.25, -4.75, this.mkMat(0x0f172a, 0.2, 0.5));
    const tvScreenMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.sharedResources.push(tvScreenMat);
    this.tvScreenMesh = this.addBox(root, 1.92, 1.06, 0.04, 2.3, 1.25, -4.67, tvScreenMat, false);
    this.registerPicker(3.0, 1.6, 2.2, 2.3, 0.8, -2.2, HOUSE_STATIONS[2]);

    // Bookshelf
    this.addBox(root, 1.4, 2.2, 0.52, 5.45, 1.1, -4.8, oakMat);
    this.addBox(root, 1.1, 0.28, 0.36, 5.45, 0.7, -4.75, this.mkMat(0xdc2626, 0.8, 0));
    this.addBox(root, 1.1, 0.28, 0.36, 5.45, 1.25, -4.75, this.mkMat(0x2563eb, 0.8, 0));
    this.addBox(root, 1.1, 0.28, 0.36, 5.45, 1.8, -4.75, this.mkMat(0x16a34a, 0.8, 0));

    // 3. BEDROOM (Bed + Pillows + Blanket + Nightstand & Lamp)
    this.addBox(root, 2.3, 0.45, 2.0, 4.9, 0.24, 2.8, oakMat);
    this.addBox(root, 2.2, 0.28, 1.9, 4.9, 0.52, 2.8, this.mkMat(0xe2e8f0, 0.85, 0));
    this.addBox(root, 1.6, 0.31, 1.92, 4.6, 0.54, 2.8, this.mkMat(0x2563eb, 0.85, 0));
    this.addBox(root, 0.45, 0.16, 0.72, 5.75, 0.7, 2.32, this.mkMat(0xffffff, 0.9, 0));
    this.addBox(root, 0.45, 0.16, 0.72, 5.75, 0.7, 3.28, this.mkMat(0xffffff, 0.9, 0));
    // Nightstand + Lamp
    this.addBox(root, 0.65, 0.58, 0.65, 5.65, 0.29, 1.2, oakMat);
    const shadeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.sharedResources.push(shadeMat);
    this.addBox(root, 0.36, 0.36, 0.36, 5.65, 0.82, 1.2, shadeMat, false);
    this.registerPicker(2.6, 1.2, 2.4, 4.8, 0.6, 2.8, HOUSE_STATIONS[3]);

    // 4. BATHROOM (Shower enclosure + Vanity Sink)
    const porcelainMat = this.mkMat(0xf8fafc, 0.25, 0.1);
    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.38,
    });
    this.sharedResources.push(glassMat);
    this.addBox(root, 1.5, 0.14, 1.5, -5.75, 0.07, 3.85, porcelainMat);
    this.addBox(root, 1.5, 2.2, 0.06, -5.75, 1.15, 3.1, glassMat, false);
    this.addBox(root, 0.06, 2.2, 1.5, -5.0, 1.15, 3.85, glassMat, false);
    this.addBox(root, 0.25, 0.1, 0.25, -6.3, 2.1, 3.85, steelMat);
    // Vanity Sink
    this.addBox(root, 1.2, 0.85, 0.65, -3.5, 0.42, 4.65, cabinetMat);
    this.addBox(root, 0.65, 0.14, 0.45, -3.5, 0.88, 4.65, porcelainMat);
    this.registerPicker(2.2, 2.2, 2.2, -5.4, 1.1, 3.6, HOUSE_STATIONS[4]);

    // 5. STUDY / HOME OFFICE DESK
    this.addBox(root, 2.0, 0.08, 0.9, 0.1, 0.8, 4.4, oakMat);
    this.addBox(root, 0.1, 0.8, 0.8, -0.8, 0.4, 4.4, oakMat);
    this.addBox(root, 0.1, 0.8, 0.8, 1.0, 0.4, 4.4, oakMat);
    this.addBox(root, 1.1, 0.65, 0.08, 0.1, 1.25, 4.65, this.mkMat(0x0f172a, 0.3, 0.4));
    const monMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    this.sharedResources.push(monMat);
    this.addBox(root, 1.0, 0.56, 0.04, 0.1, 1.25, 4.59, monMat, false);
    this.registerPicker(2.1, 1.6, 1.6, 0.1, 0.8, 4.0, HOUSE_STATIONS[5]);

    // Potted Houseplant accent
    this.addBox(root, 0.55, 0.55, 0.55, 5.9, 0.28, -1.8, this.mkMat(0xb45309, 0.8, 0));
    this.addBox(root, 0.85, 0.95, 0.85, 5.9, 1.05, -1.8, this.mkMat(0x15803d, 0.85, 0));
  }

  private buildCitizenRig(citizen: CitizenProfile): CitizenRig {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const mk = (hex: number) => {
      const mat =
        this.budgets.shaderQuality === 'fast_lambert'
          ? new THREE.MeshLambertMaterial({ color: hex })
          : new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72, metalness: 0.05 });
      this.sharedResources.push(mat);
      return mat;
    };

    const shirtMat = mk(citizen.shirtColor) as THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
    const pantsMat = mk(citizen.pantsColor) as THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
    const skinMat = mk(0xf1c27d);
    const hairMat = mk(citizen.age >= 58 ? 0xcbd5e1 : 0x271911);
    const shoeMat = mk(0x111827);

    // Torso
    const torsoGeo = new THREE.BoxGeometry(0.46, 0.62, 0.26);
    this.sharedResources.push(torsoGeo);
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.position.y = 1.05;
    torso.castShadow = this.budgets.rtsShadowsEnabled;
    bodyPivot.add(torso);

    // Head + Hair
    const headGeo = new THREE.BoxGeometry(0.32, 0.34, 0.32);
    const hairGeo = new THREE.BoxGeometry(0.35, 0.13, 0.35);
    this.sharedResources.push(headGeo, hairGeo);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.56;
    head.castShadow = this.budgets.rtsShadowsEnabled;
    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.position.set(0, 1.72, -0.01);
    bodyPivot.add(head, hair);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.14, 0.54, 0.16);
    armGeo.translate(0, -0.24, 0);
    this.sharedResources.push(armGeo);

    const leftArm = new THREE.Mesh(armGeo, shirtMat);
    leftArm.position.set(-0.31, 1.32, 0);
    const rightArm = new THREE.Mesh(armGeo, shirtMat);
    rightArm.position.set(0.31, 1.32, 0);
    bodyPivot.add(leftArm, rightArm);

    // Legs + Shoes
    const legGeo = new THREE.BoxGeometry(0.18, 0.68, 0.2);
    legGeo.translate(0, -0.34, 0);
    const shoeGeo = new THREE.BoxGeometry(0.19, 0.1, 0.28);
    this.sharedResources.push(legGeo, shoeGeo);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.12, 0.74, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
    const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
    leftShoe.position.set(0, -0.68, 0.04);
    leftLeg.add(leftLegMesh, leftShoe);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.12, 0.74, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
    const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rightShoe.position.set(0, -0.68, 0.04);
    rightLeg.add(rightLegMesh, rightShoe);

    bodyPivot.add(leftLeg, rightLeg);

    return {
      root,
      bodyPivot,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      shirtMat,
      pantsMat,
    };
  }

  public setCitizenProfile(citizen: CitizenProfile) {
    this.citizenRig.shirtMat.color.setHex(citizen.shirtColor);
    this.citizenRig.pantsMat.color.setHex(citizen.pantsColor);
  }

  public setTouchInput(mx: number, mz: number) {
    this.touchMoveX = mx;
    this.touchMoveZ = mz;
  }

  public zoomByFactor(factor: number) {
    const next = this.camDist * factor;
    if (factor > 1 && next >= 22.8) {
      this.callbacks.onZoomOutToCity();
      return;
    }
    this.camDist = THREE.MathUtils.clamp(next, 5.5, 22.5);
  }

  public walkToStation(actionId: SimsActionId) {
    const station = HOUSE_STATIONS.find((s) => s.actionId === actionId);
    if (!station) return;
    this.moveGoal = { x: station.spotX, z: station.spotZ, station };
    this.targetRing.position.set(station.spotX, 0.05, station.spotZ);
    this.targetRing.visible = true;
    this.callbacks.onSelectStation?.(station);
  }

  private bindEvents() {
    const el = this.renderer.domElement;

    const onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    const onKeyDown = (e: KeyboardEvent) => this.keysHeld.add(e.code);
    const onKeyUp = (e: KeyboardEvent) => this.keysHeld.delete(e.code);
    const onContext = (e: MouseEvent) => e.preventDefault();

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2 || e.button === 1 || e.altKey) {
        this.isOrbiting = true;
      }
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastPointer = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!this.isOrbiting) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.camYaw -= dx * 0.007;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, 0.25, 1.25);
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.isOrbiting = false;
      if (e.button === 0 && moved < 6) {
        const rect = el.getBoundingClientRect();
        this.mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.mouseNdc, this.camera);

        const stationHits = this.raycaster.intersectObjects(this.stationPickers, false);
        if (stationHits.length > 0) {
          const st = stationHits[0].object.userData.station as SimsStationInfo | undefined;
          if (st) {
            this.walkToStation(st.actionId);
            return;
          }
        }

        const floorHits = this.raycaster.intersectObject(this.floorMesh, false);
        if (floorHits.length > 0) {
          const pt = floorHits[0].point;
          const gx = THREE.MathUtils.clamp(pt.x, FLOOR_MIN_X, FLOOR_MAX_X);
          const gz = THREE.MathUtils.clamp(pt.z, FLOOR_MIN_Z, FLOOR_MAX_Z);
          this.moveGoal = { x: gx, z: gz };
          this.targetRing.position.set(gx, 0.05, gz);
          this.targetRing.visible = true;
          this.callbacks.onSelectStation?.(null);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY > 0 && this.camDist >= 21.5) {
        this.zoomOutThresholdAccumulator += e.deltaY;
        if (this.zoomOutThresholdAccumulator >= 80) {
          this.callbacks.onZoomOutToCity();
        }
        return;
      }
      this.zoomOutThresholdAccumulator = 0;
      this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.015, 5.5, 22.5);
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    el.addEventListener('contextmenu', onContext);
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    el.addEventListener('wheel', onWheel, { passive: false });

    this.unbindEvents = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      el.removeEventListener('contextmenu', onContext);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('wheel', onWheel);
    };
  }

  private unbindEvents: () => void = () => {};

  private startLoop() {
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;

      if (this.keysHeld.has('KeyQ')) this.camYaw += 1.5 * dt;
      if (this.keysHeld.has('KeyE')) this.camYaw -= 1.5 * dt;

      // Manual movement overrides auto-walk goal
      let moveRight = this.touchMoveX;
      let moveFwd = this.touchMoveZ;
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) moveFwd += 1;
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) moveFwd -= 1;
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) moveRight -= 1;
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) moveRight += 1;

      let moving = false;
      const speed = 3.6;

      if (Math.abs(moveRight) > 0.05 || Math.abs(moveFwd) > 0.05) {
        this.moveGoal = null;
        this.targetRing.visible = false;
        this.activeActionTimer = 0;

        const fx = -Math.sin(this.camYaw);
        const fz = -Math.cos(this.camYaw);
        const rx = Math.cos(this.camYaw);
        const rz = -Math.sin(this.camYaw);
        let vx = fx * moveFwd + rx * moveRight;
        let vz = fz * moveFwd + rz * moveRight;
        const len = Math.hypot(vx, vz) || 1;
        vx /= len;
        vz /= len;

        this.simX = THREE.MathUtils.clamp(this.simX + vx * speed * dt, FLOOR_MIN_X, FLOOR_MAX_X);
        this.simZ = THREE.MathUtils.clamp(this.simZ + vz * speed * dt, FLOOR_MIN_Z, FLOOR_MAX_Z);
        this.simYaw = Math.atan2(vx, vz);
        moving = true;
      } else if (this.moveGoal) {
        const dx = this.moveGoal.x - this.simX;
        const dz = this.moveGoal.z - this.simZ;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.16) {
          this.simX = this.moveGoal.x;
          this.simZ = this.moveGoal.z;
          const reached = this.moveGoal.station;
          this.moveGoal = null;
          this.targetRing.visible = false;
          if (reached) {
            this.simYaw = reached.faceYaw;
            this.activeActionKind = reached.actionId;
            this.activeActionTimer = 1.6;
            this.callbacks.onReachStation(reached.actionId, reached.label);
          }
        } else {
          const step = Math.min(dist, speed * dt);
          this.simX += (dx / dist) * step;
          this.simZ += (dz / dist) * step;
          this.simYaw = Math.atan2(dx, dz);
          moving = true;
        }
      }

      // Animate Citizen limbs
      this.citizenRig.root.position.set(this.simX, 0, this.simZ);
      this.citizenRig.root.rotation.y = this.simYaw;

      if (moving) {
        this.walkPhase += dt * 11;
        const swing = Math.sin(this.walkPhase) * 0.65;
        this.citizenRig.leftLeg.rotation.x = swing;
        this.citizenRig.rightLeg.rotation.x = -swing;
        this.citizenRig.leftArm.rotation.x = -swing * 0.8;
        this.citizenRig.rightArm.rotation.x = swing * 0.8;
        this.citizenRig.bodyPivot.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.05;
      } else if (this.activeActionTimer > 0) {
        this.activeActionTimer = Math.max(0, this.activeActionTimer - dt);
        const pulse = Math.sin(now * 0.012);
        this.citizenRig.leftLeg.rotation.x = 0;
        this.citizenRig.rightLeg.rotation.x = 0;
        if (this.activeActionKind === 'cook_meal' || this.activeActionKind === 'snack') {
          this.citizenRig.rightArm.rotation.x = -0.9 + pulse * 0.35;
          this.citizenRig.leftArm.rotation.x = -0.5;
        } else if (this.activeActionKind === 'sleep') {
          this.citizenRig.bodyPivot.position.y = -0.15;
        } else {
          this.citizenRig.rightArm.rotation.x = -0.6 + pulse * 0.25;
          this.citizenRig.leftArm.rotation.x = -0.6 - pulse * 0.25;
        }
      } else {
        this.citizenRig.leftLeg.rotation.x *= 0.82;
        this.citizenRig.rightLeg.rotation.x *= 0.82;
        this.citizenRig.leftArm.rotation.x *= 0.82;
        this.citizenRig.rightArm.rotation.x *= 0.82;
        this.citizenRig.bodyPivot.position.y *= 0.82;
      }

      // Subtle living-room TV flicker & stove warmth
      const tvMat = this.tvScreenMesh.material as THREE.MeshBasicMaterial;
      const huePulse = Math.sin(now * 0.004) * 0.5 + 0.5;
      tvMat.color.setRGB(0.18 + huePulse * 0.25, 0.55 + (1 - huePulse) * 0.3, 0.92);

      const stoveMat = this.stoveGlowMesh.material as THREE.MeshBasicMaterial;
      const cookGlow = this.activeActionKind === 'cook_meal' && this.activeActionTimer > 0 ? 1 : 0.38;
      stoveMat.color.setRGB(0.98 * cookGlow, 0.42 * cookGlow, 0.08 * cookGlow);
      this.foodPlateGroup.scale.setScalar(
        this.activeActionKind === 'cook_meal' && this.activeActionTimer > 0 ? 1.25 : 1.0,
      );

      // Update orbit camera centered around citizen & room center
      const focusX = this.simX * 0.45;
      const focusZ = this.simZ * 0.45;
      const hDist = Math.cos(this.camPitch) * this.camDist;
      const vDist = Math.sin(this.camPitch) * this.camDist;
      this.camera.position.set(
        focusX + Math.sin(this.camYaw) * hDist,
        Math.max(2.1, vDist + 1.0),
        focusZ + Math.cos(this.camYaw) * hDist,
      );
      this.camera.lookAt(focusX, 1.05, focusZ);

      this.renderer.render(this.scene, this.camera);
      this.frameId = requestAnimationFrame(tick);
    };
    this.frameId = requestAnimationFrame(tick);
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    this.unbindEvents();
    for (const res of this.sharedResources) res.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
