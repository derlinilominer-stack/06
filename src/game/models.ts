import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RtsModelLod, ShaderQuality } from '../sim/types';
import { UnitSpec } from './types';

export interface UnitVisualRig {
  root: THREE.Group;
  turretPivot?: THREE.Group;
  barrelPivot?: THREE.Group;
  rotorPivot?: THREE.Group;
  tailRotorPivot?: THREE.Group;
  selectionRing: THREE.Mesh;
  proxyMesh: THREE.Mesh;
}

export interface UnitVisualOptions {
  castShadow?: boolean;
  lod?: RtsModelLod;
  shaderQuality?: ShaderQuality;
}

const _matCache = new Map<string, THREE.Material>();
const _geoCache = new Map<string, THREE.BufferGeometry>();

function getMat(key: string, factory: () => THREE.Material): THREE.Material {
  let m = _matCache.get(key);
  if (!m) {
    m = factory();
    _matCache.set(key, m);
  }
  return m;
}

function getGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = _geoCache.get(key);
  if (!g) {
    g = factory();
    _geoCache.set(key, g);
  }
  return g;
}

export function disposeUnitVisualCaches(): void {
  for (const g of _geoCache.values()) g.dispose();
  _geoCache.clear();
  for (const m of _matCache.values()) m.dispose();
  _matCache.clear();
}

const _tmpMatrix = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();

interface PartSpec {
  geo: THREE.BufferGeometry;
  color: number;
  px?: number;
  py?: number;
  pz?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

function bakeParts(parts: PartSpec[]): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (g.hasAttribute('uv')) g.deleteAttribute('uv');
    _tmpPos.set(p.px ?? 0, p.py ?? 0, p.pz ?? 0);
    _tmpEuler.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpScale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    _tmpMatrix.compose(_tmpPos, _tmpQuat, _tmpScale);
    g.applyMatrix4(_tmpMatrix);
    if (!g.hasAttribute('normal')) g.computeVertexNormals();

    const posAttr = g.getAttribute('position');
    const count = posAttr.count;
    const colors = new Float32Array(count * 3);
    _tmpColor.setHex(p.color);
    for (let c = 0; c < count; c++) {
      colors[c * 3] = _tmpColor.r;
      colors[c * 3 + 1] = _tmpColor.g;
      colors[c * 3 + 2] = _tmpColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    prepared.push(g);
  }
  const merged = mergeGeometries(prepared, false);
  for (let i = 0; i < prepared.length; i++) prepared[i].dispose();
  if (merged) {
    merged.computeBoundingSphere();
    return merged;
  }
  return new THREE.BoxGeometry(1, 1, 1);
}

function createExtrudedTankHullGeo(
  length: number,
  width: number,
  height: number,
  beveled: boolean,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hl = length * 0.5;
  shape.moveTo(-hl * 0.92, 0.28);
  shape.lineTo(hl * 0.82, 0.28);
  shape.lineTo(hl, 0.62);
  shape.lineTo(hl * 0.56, height);
  shape.lineTo(-hl * 0.72, height);
  shape.lineTo(-hl * 0.98, height * 0.82);
  shape.lineTo(-hl * 0.98, 0.42);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: beveled,
    bevelThickness: beveled ? 0.08 : 0,
    bevelSize: beveled ? 0.07 : 0,
    bevelSegments: beveled ? 1 : 0,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function createNatoTurretGeo(
  w: number,
  h: number,
  l: number,
  beveled: boolean,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = w * 0.5;
  const hl = l * 0.5;
  shape.moveTo(-hw * 0.78, -hl);
  shape.lineTo(hw * 0.78, -hl);
  shape.lineTo(hw, -hl * 0.15);
  shape.lineTo(hw * 0.65, hl * 0.85);
  shape.lineTo(hw * 0.26, hl);
  shape.lineTo(-hw * 0.26, hl);
  shape.lineTo(-hw * 0.65, hl * 0.85);
  shape.lineTo(-hw, -hl * 0.15);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: beveled,
    bevelThickness: beveled ? 0.09 : 0,
    bevelSize: beveled ? 0.08 : 0,
    bevelSegments: beveled ? 1 : 0,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createHeliFuselageGeo(beveled: boolean): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-3.2, 0.25);
  shape.lineTo(2.4, 0.0);
  shape.lineTo(3.6, 0.48);
  shape.lineTo(2.9, 1.05);
  shape.lineTo(1.2, 1.65);
  shape.lineTo(-1.4, 1.55);
  shape.lineTo(-3.2, 0.85);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.35,
    bevelEnabled: beveled,
    bevelThickness: beveled ? 0.12 : 0,
    bevelSize: beveled ? 0.1 : 0,
    bevelSegments: beveled ? 1 : 0,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.675, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

export function createUnitVisual(
  spec: UnitSpec,
  castShadowOrOpts: boolean | UnitVisualOptions,
): UnitVisualRig {
  const opts: UnitVisualOptions =
    typeof castShadowOrOpts === 'boolean' ? { castShadow: castShadowOrOpts } : castShadowOrOpts;
  const lod: RtsModelLod = opts.lod ?? 'standard';
  const shaderQuality: ShaderQuality = opts.shaderQuality ?? 'pbr';
  const castShadow = Boolean(opts.castShadow) && lod !== 'ultra_low';
  const beveled = lod === 'standard';
  const cylSegs = lod === 'ultra_low' ? 5 : lod === 'low' ? 7 : 10;

  const root = new THREE.Group();
  const isNato = spec.faction === 'NATO';

  const armorHex = isNato ? (spec.nationCode === 'FRG' ? 0x525d42 : 0x62674c) : 0x3f4e33;
  const darkTrimHex = isNato ? 0x383e31 : 0x2c3624;
  const factionHex = isNato ? 0x38bdf8 : 0xef4444;
  const trackHex = 0x1e2022;
  const gunHex = 0x2e343b;
  const canvasHex = isNato ? 0x8f8569 : 0x6c6e53;
  const glassHex = 0x1b3446;
  const headlightHex = 0xfff3c4;

  // Shared single vertex-colored material per shader quality (dramatically reduces shader binds + draw calls)
  const unitBodyMat = getMat(`unit_vcol_${shaderQuality}`, () =>
    shaderQuality === 'fast_lambert'
      ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.68,
          metalness: 0.24,
        }),
  );

  let turretPivot: THREE.Group | undefined;
  let barrelPivot: THREE.Group | undefined;
  let rotorPivot: THREE.Group | undefined;
  let tailRotorPivot: THREE.Group | undefined;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const variantKey = `${spec.category}_${spec.faction}_${spec.nationCode}_${spec.isHelicopter ? 'H' : ''}${spec.isInfantry ? 'I' : ''}${spec.isSupply ? 'S' : ''}${spec.isCommand ? 'C' : ''}${spec.isArtillery ? 'A' : ''}${spec.hasSmoke ? 'K' : ''}_${lod}`;

  if (spec.isHelicopter) {
    bodyGroup.position.y = 14.2;

    const heliBodyGeo = getGeo(`heli_body_${variantKey}`, () => {
      const fuseBase = createHeliFuselageGeo(beveled);
      const parts: PartSpec[] = [
        { geo: fuseBase, color: armorHex },
        { geo: new THREE.BoxGeometry(1.06, 0.72, 2.75), color: glassHex, px: 0, py: 1.38, pz: 1.35, rx: 0.14 },
        {
          geo: new THREE.SphereGeometry(0.38, cylSegs, Math.max(4, cylSegs - 2)),
          color: gunHex,
          px: 0,
          py: 0.75,
          pz: 3.65,
        },
        { geo: new THREE.CylinderGeometry(0.06, 0.08, 1.5, 5), color: gunHex, px: 0, py: 0.12, pz: 2.7, rx: Math.PI / 2 },
        { geo: new THREE.BoxGeometry(5.4, 0.18, 1.15), color: darkTrimHex, px: 0, py: 0.65, pz: 0.15 },
        { geo: new THREE.CylinderGeometry(0.22, 0.42, 4.4, cylSegs), color: armorHex, px: 0, py: 0.75, pz: -5.0, rx: Math.PI / 2 },
        { geo: new THREE.BoxGeometry(2.3, 0.12, 0.65), color: darkTrimHex, px: 0, py: 0.78, pz: -6.8 },
        { geo: new THREE.BoxGeometry(0.18, 1.65, 0.95), color: armorHex, px: 0, py: 1.5, pz: -6.95, rx: -0.25 },
      ];
      for (const side of [-1, 1]) {
        parts.push(
          { geo: new THREE.CylinderGeometry(0.36, 0.42, 2.3, cylSegs), color: darkTrimHex, px: side * 0.78, py: 1.35, pz: -0.5, rx: Math.PI / 2 },
          { geo: new THREE.CylinderGeometry(0.28, 0.28, 1.55, cylSegs), color: gunHex, px: side * 1.75, py: 0.4, pz: 0.2, rx: Math.PI / 2 },
          { geo: new THREE.BoxGeometry(0.36, 0.28, 1.5), color: factionHex, px: side * 2.45, py: 0.44, pz: 0.2 },
        );
      }
      const baked = bakeParts(parts);
      fuseBase.dispose();
      parts.forEach((p, idx) => idx > 0 && p.geo.dispose());
      return baked;
    });

    const heliMesh = new THREE.Mesh(heliBodyGeo, unitBodyMat);
    heliMesh.castShadow = castShadow;
    bodyGroup.add(heliMesh);

    rotorPivot = new THREE.Group();
    rotorPivot.position.set(0, 1.95, 0.05);
    const bladeCount = isNato ? 4 : 5;
    const rotorGeo = getGeo(`heli_rotor_${bladeCount}_${lod}`, () => {
      const parts: PartSpec[] = [
        { geo: new THREE.CylinderGeometry(0.24, 0.28, 0.55, 6), color: gunHex },
      ];
      for (let i = 0; i < bladeCount; i++) {
        const ang = (i / bladeCount) * Math.PI * 2;
        parts.push({
          geo: new THREE.BoxGeometry(0.26, 0.04, 5.1),
          color: trackHex,
          px: Math.sin(ang) * 2.55,
          pz: Math.cos(ang) * 2.55,
          ry: ang,
        });
      }
      const baked = bakeParts(parts);
      parts.forEach((p) => p.geo.dispose());
      return baked;
    });
    rotorPivot.add(new THREE.Mesh(rotorGeo, unitBodyMat));

    if (lod !== 'ultra_low') {
      const blurGeo = getGeo('heli_blur_disc', () => new THREE.RingGeometry(0.8, 5.1, 20));
      const blurMat = getMat('rotor_blur', () =>
        new THREE.MeshBasicMaterial({
          color: 0x94a3b8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
        }),
      );
      const blurDisc = new THREE.Mesh(blurGeo, blurMat);
      blurDisc.rotation.x = -Math.PI / 2;
      rotorPivot.add(blurDisc);
    }
    bodyGroup.add(rotorPivot);

    tailRotorPivot = new THREE.Group();
    tailRotorPivot.position.set(0.28, 1.95, -7.2);
    const tailGeo = getGeo('heli_tail_rotor', () => {
      const p1 = new THREE.BoxGeometry(0.04, 1.45, 0.16);
      const p2 = new THREE.BoxGeometry(0.04, 1.45, 0.16);
      const baked = bakeParts([
        { geo: p1, color: trackHex },
        { geo: p2, color: trackHex, rx: Math.PI / 2 },
      ]);
      p1.dispose();
      p2.dispose();
      return baked;
    });
    tailRotorPivot.add(new THREE.Mesh(tailGeo, unitBodyMat));
    bodyGroup.add(tailRotorPivot);
  } else if (spec.isInfantry) {
    const infGeo = getGeo(`inf_${variantKey}`, () => {
      const offsets: [number, number, boolean][] =
        lod === 'ultra_low'
          ? [
              [0, 1.0, false],
              [-0.9, -0.5, true],
              [0.9, -0.5, false],
            ]
          : [
              [0, 1.15, false],
              [-1.05, -0.25, true],
              [1.05, -0.25, false],
              [0, -1.25, false],
            ];
      const parts: PartSpec[] = [];
      const legGeo = new THREE.CylinderGeometry(0.1, 0.11, 0.72, 5);
      const torsoGeo = new THREE.BoxGeometry(0.48, 0.56, 0.3);
      const packGeo = new THREE.BoxGeometry(0.36, 0.44, 0.2);
      const helmetGeo = new THREE.SphereGeometry(0.22, lod === 'ultra_low' ? 5 : 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.65);
      const rifleGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.88, 5);
      const atGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.35, 5);

      for (const [ox, oz, hasLauncher] of offsets) {
        if (lod !== 'ultra_low') {
          parts.push(
            { geo: legGeo, color: darkTrimHex, px: ox - 0.12, py: 0.36, pz: oz },
            { geo: legGeo, color: darkTrimHex, px: ox + 0.12, py: 0.36, pz: oz },
            { geo: packGeo, color: canvasHex, px: ox, py: 1.0, pz: oz - 0.24 },
          );
          parts.push({ geo: torsoGeo, color: armorHex, px: ox, py: 0.98, pz: oz });
        } else {
          parts.push({ geo: torsoGeo, color: armorHex, px: ox, py: 0.82, pz: oz, sy: 1.45 });
        }
        parts.push(
          { geo: helmetGeo, color: darkTrimHex, px: ox, py: 1.44, pz: oz },
          {
            geo: hasLauncher ? atGeo : rifleGeo,
            color: gunHex,
            px: ox + 0.24,
            py: hasLauncher ? 1.24 : 1.02,
            pz: oz + 0.28,
            rx: Math.PI / 2,
          },
        );
      }
      const baked = bakeParts(parts);
      legGeo.dispose();
      torsoGeo.dispose();
      packGeo.dispose();
      helmetGeo.dispose();
      rifleGeo.dispose();
      atGeo.dispose();
      return baked;
    });
    const infMesh = new THREE.Mesh(infGeo, unitBodyMat);
    infMesh.castShadow = castShadow;
    bodyGroup.add(infMesh);
  } else if (spec.isSupply) {
    const supplyGeo = getGeo(`sup_${variantKey}`, () => {
      const parts: PartSpec[] = [
        { geo: new THREE.BoxGeometry(2.2, 0.55, 5.4), color: trackHex, py: 0.68 },
        { geo: new THREE.BoxGeometry(2.2, 1.28, 1.65), color: armorHex, py: 1.52, pz: 1.75 },
        { geo: new THREE.BoxGeometry(1.9, 0.52, 0.12), color: glassHex, py: 1.75, pz: 2.55 },
        { geo: new THREE.BoxGeometry(2.3, 1.48, 3.25), color: canvasHex, py: 1.7, pz: -0.95 },
      ];
      const tireGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.36, cylSegs);
      const hubGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.4, Math.max(5, cylSegs - 2));
      for (const wz of [1.9, -0.4, -1.85]) {
        for (const side of [-1, 1]) {
          parts.push({ geo: tireGeo, color: trackHex, px: side * 1.14, py: 0.5, pz: wz, rz: Math.PI / 2 });
          if (lod !== 'ultra_low') {
            parts.push({ geo: hubGeo, color: darkTrimHex, px: side * 1.14, py: 0.5, pz: wz, rz: Math.PI / 2 });
          }
        }
      }
      if (lod !== 'ultra_low') {
        const hlGeo = new THREE.BoxGeometry(0.24, 0.16, 0.08);
        parts.push(
          { geo: hlGeo, color: headlightHex, px: -0.68, py: 1.05, pz: 2.6 },
          { geo: hlGeo, color: headlightHex, px: 0.68, py: 1.05, pz: 2.6 },
        );
      }
      const baked = bakeParts(parts);
      parts.forEach((p) => p.geo.dispose());
      return baked;
    });
    const mesh = new THREE.Mesh(supplyGeo, unitBodyMat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = lod === 'standard';
    bodyGroup.add(mesh);
  } else if (spec.isCommand) {
    const cmdGeo = getGeo(`cmd_${variantKey}`, () => {
      const hullBase = createExtrudedTankHullGeo(5.3, 2.55, 1.2, beveled);
      const parts: PartSpec[] = [
        { geo: hullBase, color: armorHex },
        { geo: new THREE.BoxGeometry(2.25, 0.72, 2.9), color: darkTrimHex, py: 1.54, pz: -0.55 },
        { geo: new THREE.CylinderGeometry(0.32, 0.32, 0.18, 6), color: factionHex, py: 1.98, pz: -0.55 },
      ];
      const trackGeo = new THREE.BoxGeometry(0.46, 0.78, 4.9);
      const skirtGeo = new THREE.BoxGeometry(0.14, 0.48, 4.8);
      const antGeo = new THREE.CylinderGeometry(0.025, 0.04, 3.0, 4);
      for (const side of [-1, 1]) {
        parts.push(
          { geo: trackGeo, color: trackHex, px: side * 1.24, py: 0.39 },
          { geo: skirtGeo, color: darkTrimHex, px: side * 1.48, py: 0.66 },
          { geo: antGeo, color: gunHex, px: side * 0.82, py: 3.1, pz: -1.75 },
        );
      }
      const baked = bakeParts(parts);
      hullBase.dispose();
      parts.forEach((p, idx) => idx > 0 && p.geo.dispose());
      return baked;
    });
    const mesh = new THREE.Mesh(cmdGeo, unitBodyMat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = lod === 'standard';
    bodyGroup.add(mesh);
  } else {
    // SCULPTED MBT / IFV / RECON / ARTILLERY (merged hull + merged turret + merged barrel = 3 draw calls!)
    const isTank = spec.category === 'TNK';
    const isArt = Boolean(spec.isArtillery);
    const isWheeledRecon = spec.category === 'REC' && spec.faction === 'PACT';

    const hullW = isTank ? 3.2 : isArt ? 2.95 : 2.55;
    const hullH = isTank ? 1.08 : isArt ? 1.15 : 0.96;
    const hullL = isTank ? 6.4 : isArt ? 6.0 : 5.1;

    const hullGeo = getGeo(`veh_hull_${variantKey}`, () => {
      const hullBase = createExtrudedTankHullGeo(hullL, hullW * 0.82, hullH, beveled);
      const parts: PartSpec[] = [{ geo: hullBase, color: armorHex }];

      if (!isNato && isTank && lod !== 'ultra_low') {
        const eraGeo = new THREE.BoxGeometry(0.42, 0.16, 0.32);
        for (let i = -2; i <= 2; i++) {
          parts.push({ geo: eraGeo, color: darkTrimHex, px: i * 0.48, py: 0.92, pz: hullL * 0.36, rx: 0.48 });
        }
      }

      if (lod !== 'ultra_low') {
        const hlGeo = new THREE.BoxGeometry(0.24, 0.16, 0.1);
        parts.push(
          { geo: hlGeo, color: headlightHex, px: -hullW * 0.36, py: hullH * 0.85, pz: hullL * 0.44 },
          { geo: hlGeo, color: headlightHex, px: hullW * 0.36, py: hullH * 0.85, pz: hullL * 0.44 },
        );
      }

      if (isWheeledRecon) {
        const tireGeo = new THREE.CylinderGeometry(0.54, 0.54, 0.36, cylSegs);
        const hubGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.4, Math.max(5, cylSegs - 2));
        for (const wz of [1.65, -1.65]) {
          for (const side of [-1, 1]) {
            parts.push({ geo: tireGeo, color: trackHex, px: side * (hullW * 0.48), py: 0.54, pz: wz, rz: Math.PI / 2 });
            if (lod !== 'ultra_low') {
              parts.push({ geo: hubGeo, color: darkTrimHex, px: side * (hullW * 0.48), py: 0.54, pz: wz, rz: Math.PI / 2 });
            }
          }
        }
      } else {
        const beltGeo = new THREE.BoxGeometry(0.52, 0.82, hullL * 0.94);
        const skirtGeo = new THREE.BoxGeometry(0.14, 0.46, hullL * 0.92);
        const wheelCount = lod === 'ultra_low' ? 0 : isTank ? 6 : 5;
        const rwGeo = wheelCount > 0 ? new THREE.CylinderGeometry(0.32, 0.32, 0.56, Math.max(6, cylSegs - 2)) : null;
        for (const side of [-1, 1]) {
          parts.push(
            { geo: beltGeo, color: trackHex, px: side * (hullW * 0.45), py: 0.41 },
            { geo: skirtGeo, color: darkTrimHex, px: side * (hullW * 0.52), py: 0.72 },
          );
          if (rwGeo) {
            for (let wIdx = 0; wIdx < wheelCount; wIdx++) {
              const wz = THREE.MathUtils.lerp(-hullL * 0.38, hullL * 0.38, wIdx / (wheelCount - 1));
              parts.push({ geo: rwGeo, color: darkTrimHex, px: side * (hullW * 0.45), py: 0.33, pz: wz, rz: Math.PI / 2 });
            }
          }
        }
      }

      if (isArt) {
        const spadeGeo = new THREE.BoxGeometry(0.6, 0.75, 0.35);
        parts.push(
          { geo: spadeGeo, color: gunHex, px: -0.95, py: 0.5, pz: -hullL * 0.52 },
          { geo: spadeGeo, color: gunHex, px: 0.95, py: 0.5, pz: -hullL * 0.52 },
        );
      } else if (!isNato && isTank && lod !== 'ultra_low') {
        const drumGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.85, 6);
        parts.push(
          { geo: drumGeo, color: darkTrimHex, px: -0.65, py: 1.18, pz: -hullL * 0.46, rz: Math.PI / 2 },
          { geo: drumGeo, color: darkTrimHex, px: 0.65, py: 1.18, pz: -hullL * 0.46, rz: Math.PI / 2 },
        );
      }

      const baked = bakeParts(parts);
      hullBase.dispose();
      parts.forEach((p, idx) => idx > 0 && p.geo.dispose());
      return baked;
    });

    const hullMesh = new THREE.Mesh(hullGeo, unitBodyMat);
    hullMesh.castShadow = castShadow;
    hullMesh.receiveShadow = lod === 'standard';
    bodyGroup.add(hullMesh);

    turretPivot = new THREE.Group();
    turretPivot.position.set(0, hullH + 0.02, isArt ? -0.85 : 0.18);
    bodyGroup.add(turretPivot);

    const turW = isTank ? 2.55 : isArt ? 2.45 : 1.65;
    const turH = isTank ? 0.86 : isArt ? 1.25 : 0.72;
    const turL = isTank ? 3.55 : isArt ? 3.1 : 2.25;

    const turretGeo = getGeo(`veh_turret_${variantKey}`, () => {
      const parts: PartSpec[] = [];
      let baseTurGeo: THREE.BufferGeometry;
      if (!isNato && isTank) {
        baseTurGeo = new THREE.CylinderGeometry(turW * 0.44, turW * 0.54, turH, cylSegs);
        parts.push({ geo: baseTurGeo, color: armorHex, py: turH * 0.5, sz: 1.18 });
        if (lod !== 'ultra_low') {
          const eraGeo = new THREE.BoxGeometry(0.42, 0.44, 0.24);
          for (const ang of [-0.65, -0.32, 0.32, 0.65]) {
            parts.push({
              geo: eraGeo,
              color: darkTrimHex,
              px: Math.sin(ang) * turW * 0.52,
              py: turH * 0.48,
              pz: Math.cos(ang) * turL * 0.44,
              ry: ang,
            });
          }
        }
      } else {
        baseTurGeo = createNatoTurretGeo(turW, turH, turL, beveled);
        parts.push({ geo: baseTurGeo, color: armorHex });
      }

      parts.push(
        { geo: new THREE.CylinderGeometry(0.36, 0.42, 0.28, 6), color: darkTrimHex, px: -turW * 0.24, py: turH + 0.14, pz: -0.2 },
      );
      if (lod !== 'ultra_low') {
        parts.push({ geo: new THREE.BoxGeometry(0.38, 0.32, 0.42), color: gunHex, px: turW * 0.26, py: turH + 0.16, pz: turL * 0.18 });
        if (spec.hasSmoke) {
          const bankGeo = new THREE.BoxGeometry(0.2, 0.26, 0.38);
          parts.push(
            { geo: bankGeo, color: gunHex, px: -turW * 0.52, py: turH * 0.55, pz: turL * 0.18, ry: -0.35 },
            { geo: bankGeo, color: gunHex, px: turW * 0.52, py: turH * 0.55, pz: turL * 0.18, ry: 0.35 },
          );
        }
      }
      if (spec.category === 'IFV' || spec.category === 'REC') {
        parts.push({ geo: new THREE.BoxGeometry(0.44, 0.38, 1.25), color: gunHex, px: turW * 0.64, py: turH * 0.62, pz: 0.1 });
      }
      const baked = bakeParts(parts);
      baseTurGeo.dispose();
      parts.forEach((p, idx) => idx > 0 && p.geo.dispose());
      return baked;
    });

    const turretMesh = new THREE.Mesh(turretGeo, unitBodyMat);
    turretMesh.castShadow = castShadow;
    turretMesh.receiveShadow = lod === 'standard';
    turretPivot.add(turretMesh);

    barrelPivot = new THREE.Group();
    barrelPivot.position.set(0, turH * 0.52, turL * 0.48);
    if (isArt) barrelPivot.rotation.x = -0.44;
    turretPivot.add(barrelPivot);

    const barrelLen = isTank ? 4.45 : isArt ? 4.8 : 2.35;
    const barrelRad = isTank ? 0.115 : isArt ? 0.135 : 0.06;
    const barrelGeo = getGeo(`veh_barrel_${spec.category}_${spec.faction}_${lod}`, () => {
      const parts: PartSpec[] = [
        { geo: new THREE.BoxGeometry(0.68, 0.48, 0.45), color: darkTrimHex },
        {
          geo: new THREE.CylinderGeometry(barrelRad * 0.86, barrelRad * 1.05, barrelLen, Math.max(5, cylSegs - 2)),
          color: gunHex,
          pz: barrelLen * 0.5,
          rx: Math.PI / 2,
        },
      ];
      if ((isTank || isArt) && lod !== 'ultra_low') {
        parts.push(
          {
            geo: new THREE.CylinderGeometry(barrelRad * 1.5, barrelRad * 1.5, 0.72, 6),
            color: armorHex,
            pz: barrelLen * 0.46,
            rx: Math.PI / 2,
          },
          {
            geo: new THREE.CylinderGeometry(barrelRad * 1.4, barrelRad * 1.2, 0.34, 6),
            color: gunHex,
            pz: barrelLen - 0.12,
            rx: Math.PI / 2,
          },
        );
      }
      const baked = bakeParts(parts);
      parts.forEach((p) => p.geo.dispose());
      return baked;
    });
    const barrelMesh = new THREE.Mesh(barrelGeo, unitBodyMat);
    barrelMesh.castShadow = castShadow;
    barrelPivot.add(barrelMesh);
  }

  // Shared Ground Selection Ring (cached per radius & faction)
  const ringRad = spec.isHelicopter ? 3.8 : spec.isInfantry ? 2.6 : 3.5;
  const ringGeo = getGeo(`sel_ring_${ringRad}`, () => {
    const g = new THREE.RingGeometry(ringRad - 0.34, ringRad, 24);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const ringMat = getMat(`sel_ring_mat_${spec.faction}`, () =>
    new THREE.MeshBasicMaterial({
      color: factionHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const selectionRing = new THREE.Mesh(ringGeo, ringMat);
  selectionRing.position.y = 0.22;
  selectionRing.visible = false;
  root.add(selectionRing);

  // Shared Layer-1 Raycast Proxy
  const proxyKey = spec.isInfantry ? 'inf' : 'veh';
  const proxyGeo = getGeo(`proxy_${proxyKey}`, () =>
    new THREE.BoxGeometry(
      spec.isInfantry ? 3.8 : 4.6,
      spec.isHelicopter ? 3.4 : 3.2,
      spec.isInfantry ? 3.8 : 6.4,
    ),
  );
  const proxyMat = getMat('proxy_mat', () => new THREE.MeshBasicMaterial({ visible: false }));
  const proxyMesh = new THREE.Mesh(proxyGeo, proxyMat);
  proxyMesh.position.y = spec.isHelicopter ? 14.2 : 1.6;
  proxyMesh.layers.set(1);
  root.add(proxyMesh);

  return {
    root,
    turretPivot,
    barrelPivot,
    rotorPivot,
    tailRotorPivot,
    selectionRing,
    proxyMesh,
  };
}
