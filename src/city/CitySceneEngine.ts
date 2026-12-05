import * as THREE from 'three';
import { ResolvedRenderBudgets, resolveRenderBudgets, OPTIMIZATION_PRESETS } from '../perf/hardwareProfile';
import type { PerformanceSettings } from '../sim/types';
import { CityBuildingType, CityPlot, CitySaveState } from './cityTypes';

interface CarEntity {
  group: THREE.Group;
  axis: 'x' | 'z';
  dir: 1 | -1;
  laneCoord: number;
  progress: number;
  speed: number;
}

export interface CitySceneCallbacks {
  onSelectPlot: (plotId: number | null) => void;
  onZoomIntoHouse: (plotId: number) => void;
  onZoomOutToWorld: () => void;
}

const ROAD_COORDS = [-28, 0, 28];

export class CitySceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private callbacks: CitySceneCallbacks;
  private budgets: ResolvedRenderBudgets;
  private isSoftwareGl: boolean;
  private cityState: CitySaveState;

  private buildingsGroup = new THREE.Group();
  private carsGroup = new THREE.Group();
  private selectionRing: THREE.Mesh;
  private hoverRing: THREE.Mesh;
  private plotPickers: THREE.Mesh[] = [];
  private plotGroupMap = new Map<number, THREE.Group>();
  private cars: CarEntity[] = [];

  private camTarget = new THREE.Vector3(0, 0, 0);
  private camYaw = 0.65;
  private camPitch = 0.72;
  private camDist = 112;
  private selectedPlotId: number | null = null;
  private hoveredPlotId: number | null = null;

  private isPanning = false;
  private isOrbiting = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointer = { x: 0, y: 0 };
  private keysHeld = new Set<string>();
  private raycaster = new THREE.Raycaster();
  private mouseNdc = new THREE.Vector2();
  private frameId = 0;
  private lastTime = performance.now();
  private destroyed = false;
  private sharedResources: Array<{ dispose: () => void }> = [];

  constructor(
    container: HTMLElement,
    initialState: CitySaveState,
    callbacks: CitySceneCallbacks,
    perfSettings?: PerformanceSettings,
  ) {
    this.container = container;
    this.cityState = initialState;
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
    this.scene.background = new THREE.Color(0x9bc4e2);
    this.scene.fog = new THREE.FogExp2(0xb7d5ea, 0.0022);

    this.camera = new THREE.PerspectiveCamera(45, w / h, 1, 900);

    const hemi = new THREE.HemisphereLight(0xdff1ff, 0x4b5842, 0.95);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d1, 2.0);
    sun.position.set(85, 130, 65);
    sun.castShadow = this.budgets.rtsShadowsEnabled;
    sun.shadow.mapSize.set(this.budgets.rtsShadowMapSize, this.budgets.rtsShadowMapSize);
    sun.shadow.camera.left = -95;
    sun.shadow.camera.right = 95;
    sun.shadow.camera.top = 95;
    sun.shadow.camera.bottom = -95;
    this.scene.add(sun);

    this.buildCityBaseGrid();
    this.scene.add(this.buildingsGroup);
    this.scene.add(this.carsGroup);

    const ringGeo = new THREE.RingGeometry(10.2, 11.4, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const selMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
    this.selectionRing = new THREE.Mesh(ringGeo, selMat);
    this.selectionRing.position.y = 0.28;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    const hovMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.75 });
    this.hoverRing = new THREE.Mesh(ringGeo, hovMat);
    this.hoverRing.position.y = 0.24;
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);
    this.sharedResources.push(ringGeo, selMat, hovMat);

    this.rebuildPlotsAndTraffic(initialState);
    this.bindEvents();
    this.startLoop();
  }

  private mkMat(color: number, metalness = 0.1, roughness = 0.8): THREE.Material {
    const m =
      this.budgets.shaderQuality === 'fast_lambert'
        ? new THREE.MeshLambertMaterial({ color })
        : new THREE.MeshStandardMaterial({ color, metalness, roughness });
    this.sharedResources.push(m);
    return m;
  }

  private buildCityBaseGrid() {
    // Grass & suburban earth base
    const groundGeo = new THREE.PlaneGeometry(240, 240);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = this.mkMat(0x527a44, 0, 0.95);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = this.budgets.rtsShadowsEnabled;
    this.scene.add(ground);
    this.sharedResources.push(groundGeo);

    // Urban concrete slab
    const urbanGeo = new THREE.BoxGeometry(126, 0.2, 126);
    const urbanMat = this.mkMat(0x9ca3af, 0.05, 0.9);
    const urban = new THREE.Mesh(urbanGeo, urbanMat);
    urban.position.y = 0.02;
    urban.receiveShadow = this.budgets.rtsShadowsEnabled;
    this.scene.add(urban);
    this.sharedResources.push(urbanGeo);

    // 2-lane Asphalt Avenues (horizontal & vertical grid at -28, 0, +28 plus outer ring -56, +56)
    const roadMat = this.mkMat(0x282d35, 0.05, 0.85);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
    this.sharedResources.push(stripeMat, crossMat);

    const allCoords = [-56, ...ROAD_COORDS, 56];
    const roadHGeo = new THREE.BoxGeometry(124, 0.08, 7.6);
    const roadVGeo = new THREE.BoxGeometry(7.6, 0.08, 124);
    const stripeHGeo = new THREE.BoxGeometry(3.2, 0.09, 0.25);
    const stripeVGeo = new THREE.BoxGeometry(0.25, 0.09, 3.2);
    this.sharedResources.push(roadHGeo, roadVGeo, stripeHGeo, stripeVGeo);

    for (const c of allCoords) {
      const rh = new THREE.Mesh(roadHGeo, roadMat);
      rh.position.set(0, 0.13, c);
      rh.receiveShadow = this.budgets.rtsShadowsEnabled;
      this.scene.add(rh);

      const rv = new THREE.Mesh(roadVGeo, roadMat);
      rv.position.set(c, 0.135, 0);
      rv.receiveShadow = this.budgets.rtsShadowsEnabled;
      this.scene.add(rv);

      for (let t = -52; t <= 52; t += 8) {
        const sh = new THREE.Mesh(stripeHGeo, stripeMat);
        sh.position.set(t, 0.16, c);
        this.scene.add(sh);

        const sv = new THREE.Mesh(stripeVGeo, stripeMat);
        sv.position.set(c, 0.16, t);
        this.scene.add(sv);
      }
    }

    // Perimeter trees & streetlamps (instanced where high density for zero-lag)
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 4.2, 6);
    const bulbGeo = new THREE.SphereGeometry(0.32, 6, 6);
    const poleMat = this.mkMat(0x334155, 0.4, 0.5);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.sharedResources.push(poleGeo, bulbGeo, bulbMat);

    for (const r of ROAD_COORDS) {
      for (const c of ROAD_COORDS) {
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(c + 4.4, 2.2, r + 4.4);
        this.scene.add(pole);
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(c + 4.4, 4.3, r + 4.4);
        this.scene.add(bulb);
      }
    }

    // Interactive invisible plot pads + visual concrete pads
    const padGeo = new THREE.BoxGeometry(19.5, 0.18, 19.5);
    const padMat = this.mkMat(0x78828e, 0.05, 0.9);
    const pickGeo = new THREE.BoxGeometry(20.5, 8.0, 20.5);
    const pickMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedResources.push(padGeo, pickGeo, pickMat);

    const offsets = [-42, -14, 14, 42];
    let pid = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const x = offsets[c];
        const z = offsets[r];
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.set(x, 0.14, z);
        pad.receiveShadow = this.budgets.rtsShadowsEnabled;
        this.scene.add(pad);

        const picker = new THREE.Mesh(pickGeo, pickMat);
        picker.position.set(x, 4.0, z);
        picker.userData.plotId = pid;
        this.scene.add(picker);
        this.plotPickers.push(picker);
        pid++;
      }
    }
  }

  public rebuildPlotsAndTraffic(nextState: CitySaveState) {
    this.cityState = nextState;

    // Clear old building meshes cleanly
    while (this.buildingsGroup.children.length > 0) {
      const child = this.buildingsGroup.children[0];
      this.buildingsGroup.remove(child);
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    }
    this.plotGroupMap.clear();

    for (const plot of nextState.plots) {
      const g = this.buildPlotVisual(plot);
      g.position.set(plot.x, 0.22, plot.z);
      this.buildingsGroup.add(g);
      this.plotGroupMap.set(plot.id, g);
    }

    const builtCount = nextState.plots.filter((p) => p.building !== null).length;
    const desiredCars = Math.min(22, 6 + builtCount);
    if (this.cars.length !== desiredCars) {
      this.rebuildTraffic(desiredCars);
    }
  }

  private buildPlotVisual(plot: CityPlot): THREE.Group {
    const g = new THREE.Group();
    const mkLocal = (color: number, roughness = 0.78) =>
      this.budgets.shaderQuality === 'fast_lambert'
        ? new THREE.MeshLambertMaterial({ color })
        : new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.12 });

    const bType = plot.building;
    if (!bType) {
      const border = new THREE.Mesh(
        new THREE.BoxGeometry(16.5, 0.08, 16.5),
        mkLocal(0x64748b, 0.9),
      );
      g.add(border);
      return g;
    }

    const lvlScale = 1 + (plot.level - 1) * 0.22;
    const cast = this.budgets.rtsShadowsEnabled;

    if (bType === 'house') {
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(18, 0.1, 18), mkLocal(0x4d7c3f, 0.92));
      g.add(lawn);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.2, 7.2), mkLocal(0xf1e6d2));
      wall.position.set(0, 2.1, 0);
      wall.castShadow = cast;
      g.add(wall);
      const roofGeo = new THREE.ConeGeometry(6.6, 3.2, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeo, mkLocal(0x9a3412));
      roof.position.set(0, 5.7, 0);
      roof.scale.set(1.05, 1, 0.92);
      roof.castShadow = cast;
      g.add(roof);
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.2), mkLocal(0x78350f));
      door.position.set(0, 1.1, 3.65);
      g.add(door);
      const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.2), winMat);
      w1.position.set(-2.3, 2.2, 3.65);
      g.add(w1);
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.2), winMat);
      w2.position.set(2.3, 2.2, 3.65);
      g.add(w2);
      const tree = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4.0, 6), mkLocal(0x15803d));
      tree.position.set(-6.0, 2.2, -5.0);
      g.add(tree);
    } else if (bType === 'apartment') {
      const h = 14.5 * lvlScale;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(12, h, 10.5), mkLocal(0xcbd5e1));
      tower.position.y = h / 2;
      tower.castShadow = cast;
      g.add(tower);
      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.8, 11.1), mkLocal(0x475569));
      roofTrim.position.y = h + 0.4;
      g.add(roofTrim);
      const glassMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
      for (let y = 3; y < h - 1; y += 3.5) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.2, 8.6), glassMat);
        band.position.y = y;
        g.add(band);
      }
    } else if (bType === 'school') {
      const yard = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.12, 18.5), mkLocal(0x65a30d, 0.9));
      g.add(yard);
      // Main two-wing brick school building + bell tower
      const mainHall = new THREE.Mesh(new THREE.BoxGeometry(14.0, 5.4, 6.2), mkLocal(0xc2593f));
      mainHall.position.set(0, 2.7, -3.5);
      mainHall.castShadow = cast;
      g.add(mainHall);
      const leftWing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 4.6, 6.5), mkLocal(0xb45309));
      leftWing.position.set(-5.2, 2.3, 1.8);
      leftWing.castShadow = cast;
      g.add(leftWing);
      const bellTower = new THREE.Mesh(new THREE.BoxGeometry(2.8, 9.2, 2.8), mkLocal(0xfef3c7));
      bellTower.position.set(0, 4.6, -3.5);
      bellTower.castShadow = cast;
      g.add(bellTower);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.6, 4), mkLocal(0x334155));
      spire.rotation.y = Math.PI / 4;
      spire.position.set(0, 10.4, -3.5);
      g.add(spire);
      // Basketball court + yellow school bus parked cleanly
      const court = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 4.8), mkLocal(0x475569));
      court.position.set(2.5, 0.08, 4.4);
      g.add(court);
      const bus = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.5, 1.7), mkLocal(0xfacc15));
      bus.position.set(3.2, 0.9, 7.6);
      g.add(bus);
    } else if (bType === 'hospital') {
      const main = new THREE.Mesh(new THREE.BoxGeometry(13.5, 10.5 * lvlScale, 11), mkLocal(0xf8fafc));
      main.position.y = (10.5 * lvlScale) / 2;
      main.castShadow = cast;
      g.add(main);
      const crossMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 1.0), crossMat);
      c1.position.set(0, 10.6 * lvlScale, 0);
      g.add(c1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.3, 3.4), crossMat);
      c2.position.set(0, 10.6 * lvlScale, 0);
      g.add(c2);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.8, 3.2), mkLocal(0x38bdf8));
      canopy.position.set(0, 1.4, 6.2);
      g.add(canopy);
    } else if (bType === 'university') {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(15, 7.2 * lvlScale, 12), mkLocal(0xede9d5));
      hall.position.y = (7.2 * lvlScale) / 2;
      hall.castShadow = cast;
      g.add(hall);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mkLocal(0x0ea5e9));
      dome.position.y = 7.2 * lvlScale;
      g.add(dome);
    } else if (bType === 'market') {
      const mall = new THREE.Mesh(new THREE.BoxGeometry(14.5, 6.5 * lvlScale, 12.5), mkLocal(0x38bdf8));
      mall.position.y = (6.5 * lvlScale) / 2;
      mall.castShadow = cast;
      g.add(mall);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(8, 1.5, 0.4), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
      sign.position.set(0, 4.5, 6.4);
      g.add(sign);
    } else if (bType === 'factory') {
      const shed = new THREE.Mesh(new THREE.BoxGeometry(15, 6.2, 12), mkLocal(0x64748b));
      shed.position.y = 3.1;
      shed.castShadow = cast;
      g.add(shed);
      for (const sx of [-4, 1, 5]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.9, 12 * lvlScale, 8), mkLocal(0x334155));
        stack.position.set(sx, 6 * lvlScale, -3);
        stack.castShadow = cast;
        g.add(stack);
      }
    } else if (bType === 'power_plant') {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.8, 11), mkLocal(0x94a3b8));
      hall.position.set(-3, 2.9, 0);
      g.add(hall);
      for (const tz of [-4, 4]) {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.3, 12.5 * lvlScale, 12), mkLocal(0xe2e8f0));
        tower.position.set(4.2, 6.25 * lvlScale, tz);
        tower.castShadow = cast;
        g.add(tower);
      }
    } else if (bType === 'police_fire') {
      const hq = new THREE.Mesh(new THREE.BoxGeometry(13.5, 6.0 * lvlScale, 11), mkLocal(0x1d4ed8));
      hq.position.y = 3.0 * lvlScale;
      hq.castShadow = cast;
      g.add(hq);
      const garage = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.8, 4.5), mkLocal(0xdc2626));
      garage.position.set(3.2, 1.9, 5.2);
      g.add(garage);
    } else if (bType === 'park') {
      const turf = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.14, 18.5), mkLocal(0x22c55e, 0.9));
      g.add(turf);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.8, 14), mkLocal(0xcbd5e1));
      basin.position.y = 0.45;
      g.add(basin);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.85, 14), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      water.position.y = 0.48;
      g.add(water);
      const treeMat = mkLocal(0x15803d);
      for (const [tx, tz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) {
        const t = new THREE.Mesh(new THREE.ConeGeometry(1.7, 4.4, 7), treeMat);
        t.position.set(tx, 2.3, tz);
        g.add(t);
      }
    } else if (bType === 'transit_hub') {
      const concourse = new THREE.Mesh(new THREE.BoxGeometry(15, 4.2, 13), mkLocal(0x7c3aed));
      concourse.position.y = 2.1;
      g.add(concourse);
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 14, 10, 1, false, 0, Math.PI), mkLocal(0xddd6fe));
      arch.rotation.z = Math.PI / 2;
      arch.position.y = 4.0;
      g.add(arch);
    }

    return g;
  }

  private rebuildTraffic(carCount: number) {
    while (this.carsGroup.children.length > 0) {
      const child = this.carsGroup.children[0];
      this.carsGroup.remove(child);
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    }
    this.cars = [];

    const palette = [0xef4444, 0x3b82f6, 0xfacc15, 0x10b981, 0xf8fafc, 0xf97316, 0x64748b];
    const roadOptions = [-56, -28, 0, 28, 56];

    for (let i = 0; i < carCount; i++) {
      const isBus = i % 7 === 2;
      const bodyGeo = new THREE.BoxGeometry(isBus ? 1.7 : 1.3, isBus ? 1.4 : 0.78, isBus ? 4.4 : 2.7);
      const cabGeo = new THREE.BoxGeometry(1.15, 0.55, 1.35);
      const col = isBus ? 0xfacc15 : palette[i % palette.length];
      const mat = new THREE.MeshLambertMaterial({ color: col });
      const winMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

      const carGroup = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, mat);
      body.position.y = isBus ? 0.8 : 0.5;
      carGroup.add(body);
      if (!isBus) {
        const cab = new THREE.Mesh(cabGeo, winMat);
        cab.position.set(0, 1.0, -0.1);
        carGroup.add(cab);
      } else {
        cabGeo.dispose();
        winMat.dispose();
      }
      this.carsGroup.add(carGroup);

      const axis: 'x' | 'z' = i % 2 === 0 ? 'x' : 'z';
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const roadCenter = roadOptions[(i * 3) % roadOptions.length];
      const laneCoord = roadCenter + (dir === 1 ? 1.8 : -1.8);
      this.cars.push({
        group: carGroup,
        axis,
        dir,
        laneCoord,
        progress: ((i * 23) % 120) - 60,
        speed: isBus ? 11 : 14 + (i % 5) * 2.5,
      });
    }
  }

  public selectPlot(plotId: number | null) {
    this.selectedPlotId = plotId;
    if (plotId === null) {
      this.selectionRing.visible = false;
    } else {
      const plot = this.cityState.plots.find((p) => p.id === plotId);
      if (plot) {
        this.selectionRing.position.set(plot.x, 0.28, plot.z);
        this.selectionRing.visible = true;
      }
    }
  }

  public focusPlot(plotId: number) {
    this.selectPlot(plotId);
    const plot = this.cityState.plots.find((p) => p.id === plotId);
    if (plot) {
      this.camTarget.set(plot.x, 0, plot.z);
    }
  }

  public zoomByFactor(factor: number) {
    const next = this.camDist * factor;
    if (factor > 1 && next >= 176) {
      this.callbacks.onZoomOutToWorld();
      return;
    }
    if (factor < 1 && next <= 28) {
      const candidate =
        this.cityState.plots.find(
          (p) => p.id === (this.hoveredPlotId ?? this.selectedPlotId) && this.isEnterableResidence(p.building),
        ) ?? this.findClosestEnterablePlot();
      if (candidate) {
        this.callbacks.onZoomIntoHouse(candidate.id);
        return;
      }
    }
    this.camDist = THREE.MathUtils.clamp(next, 24, 185);
  }

  private pickPlotAt(clientX: number, clientY: number): CityPlot | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.plotPickers, false);
    if (hits.length > 0) {
      const pid = hits[0].object.userData.plotId as number;
      return this.cityState.plots.find((p) => p.id === pid) ?? null;
    }
    return null;
  }

  private isEnterableResidence(b: CityBuildingType | null): boolean {
    return b === 'house' || b === 'apartment';
  }

  private findClosestEnterablePlot(): CityPlot | null {
    let best: CityPlot | null = null;
    let bestD = Infinity;
    for (const p of this.cityState.plots) {
      if (!this.isEnterableResidence(p.building)) continue;
      const d = Math.hypot(p.x - this.camTarget.x, p.z - this.camTarget.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return bestD <= 32 ? best : null;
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
      } else {
        this.isPanning = true;
      }
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastPointer = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.isOrbiting) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        this.camYaw -= dx * 0.006;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, 0.35, 1.32);
        return;
      }
      if (this.isPanning) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
        if (dist > 6) {
          const factor = this.camDist * 0.0022;
          const fx = -Math.sin(this.camYaw);
          const fz = -Math.cos(this.camYaw);
          const rx = Math.cos(this.camYaw);
          const rz = -Math.sin(this.camYaw);
          this.camTarget.x = THREE.MathUtils.clamp(this.camTarget.x - (rx * dx - fx * dy) * factor, -65, 65);
          this.camTarget.z = THREE.MathUtils.clamp(this.camTarget.z - (rz * dx - fz * dy) * factor, -65, 65);
        }
        return;
      }

      const hovered = this.pickPlotAt(e.clientX, e.clientY);
      this.hoveredPlotId = hovered?.id ?? null;
      if (hovered) {
        this.hoverRing.position.set(hovered.x, 0.24, hovered.z);
        this.hoverRing.visible = true;
      } else {
        this.hoverRing.visible = false;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.isOrbiting = false;
      this.isPanning = false;
      if (e.button === 0 && moved < 6) {
        const picked = this.pickPlotAt(e.clientX, e.clientY);
        this.selectPlot(picked?.id ?? null);
        this.callbacks.onSelectPlot(picked?.id ?? null);
        if (picked) {
          this.camTarget.set(picked.x, 0, picked.z);
        }
      }
    };

    const onDblClick = (e: MouseEvent) => {
      const picked = this.pickPlotAt(e.clientX, e.clientY);
      if (picked && this.isEnterableResidence(picked.building)) {
        this.callbacks.onZoomIntoHouse(picked.id);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY > 0 && this.camDist >= 175) {
        this.callbacks.onZoomOutToWorld();
        return;
      }
      if (e.deltaY < 0 && this.camDist <= 28) {
        // Check hovered or selected or closest house
        const candidate =
          this.cityState.plots.find((p) => p.id === (this.hoveredPlotId ?? this.selectedPlotId) && this.isEnterableResidence(p.building)) ??
          this.findClosestEnterablePlot();
        if (candidate) {
          this.callbacks.onZoomIntoHouse(candidate.id);
          return;
        }
      }
      this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.08, 24, 185);
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    el.addEventListener('contextmenu', onContext);
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    el.addEventListener('dblclick', onDblClick);
    el.addEventListener('wheel', onWheel, { passive: false });

    this.unbindEvents = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      el.removeEventListener('contextmenu', onContext);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('dblclick', onDblClick);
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

      // Keyboard WASD camera pan & Q/E orbit
      const panSpd = this.camDist * 0.65 * dt;
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const rx = Math.cos(this.camYaw);
      const rz = -Math.sin(this.camYaw);
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
        this.camTarget.x += fx * panSpd;
        this.camTarget.z += fz * panSpd;
      }
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
        this.camTarget.x -= fx * panSpd;
        this.camTarget.z -= fz * panSpd;
      }
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
        this.camTarget.x -= rx * panSpd;
        this.camTarget.z -= rz * panSpd;
      }
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
        this.camTarget.x += rx * panSpd;
        this.camTarget.z += rz * panSpd;
      }
      if (this.keysHeld.has('KeyQ')) this.camYaw += 1.4 * dt;
      if (this.keysHeld.has('KeyE')) this.camYaw -= 1.4 * dt;
      this.camTarget.x = THREE.MathUtils.clamp(this.camTarget.x, -65, 65);
      this.camTarget.z = THREE.MathUtils.clamp(this.camTarget.z, -65, 65);

      const hDist = Math.cos(this.camPitch) * this.camDist;
      const vDist = Math.sin(this.camPitch) * this.camDist;
      this.camera.position.set(
        this.camTarget.x + Math.sin(this.camYaw) * hDist,
        vDist,
        this.camTarget.z + Math.cos(this.camYaw) * hDist,
      );
      this.camera.lookAt(this.camTarget.x, 1.5, this.camTarget.z);

      // Animate city road traffic smoothly
      for (const car of this.cars) {
        car.progress += car.speed * car.dir * dt;
        if (car.progress > 60) car.progress = -60;
        if (car.progress < -60) car.progress = 60;
        if (car.axis === 'x') {
          car.group.position.set(car.progress, 0.16, car.laneCoord);
          car.group.rotation.y = car.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          car.group.position.set(car.laneCoord, 0.16, car.progress);
          car.group.rotation.y = car.dir === 1 ? 0 : Math.PI;
        }
      }

      this.renderer.render(this.scene, this.camera);
      this.frameId = requestAnimationFrame(tick);
    };
    this.frameId = requestAnimationFrame(tick);
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    this.unbindEvents();

    while (this.buildingsGroup.children.length > 0) {
      const child = this.buildingsGroup.children[0];
      this.buildingsGroup.remove(child);
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    }
    while (this.carsGroup.children.length > 0) {
      const child = this.carsGroup.children[0];
      this.carsGroup.remove(child);
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    }
    for (const res of this.sharedResources) res.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
