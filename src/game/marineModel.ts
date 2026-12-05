import * as THREE from 'three';

export interface MarineRig {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  weaponPivot: THREE.Group;
}

export function buildMarineThirdPersonRig(useFastLambert = false): MarineRig {
  const root = new THREE.Group();
  const makeMat = (color: number, roughness = 0.72) =>
    useFastLambert
      ? new THREE.MeshLambertMaterial({ color })
      : new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.15 });

  const bduMat = makeMat(0x2f4332, 0.85);
  const vestMat = makeMat(0x222923, 0.75);
  const skinMat = makeMat(0xdcb492, 0.65);
  const helmetMat = makeMat(0x3a4738, 0.55);
  const gunMat = makeMat(0x1f2428, 0.42);
  const bootMat = makeMat(0x1b1917, 0.9);

  const legGeo = new THREE.BoxGeometry(0.32, 0.85, 0.34);
  const leftLeg = new THREE.Mesh(legGeo, bduMat);
  leftLeg.position.set(-0.2, 0.45, 0);
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, bduMat);
  rightLeg.position.set(0.2, 0.45, 0);
  root.add(rightLeg);

  const bootGeo = new THREE.BoxGeometry(0.34, 0.22, 0.42);
  const bootL = new THREE.Mesh(bootGeo, bootMat);
  bootL.position.set(0, -0.36, 0.04);
  leftLeg.add(bootL);
  const bootR = new THREE.Mesh(bootGeo, bootMat);
  bootR.position.set(0, -0.36, 0.04);
  rightLeg.add(bootR);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.95, 0.44), vestMat);
  torso.position.set(0, 1.32, 0);
  root.add(torso);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.65, 0.26), bduMat);
  pack.position.set(0, 1.35, -0.32);
  root.add(pack);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), skinMat);
  head.position.set(0, 2.02, 0);
  root.add(head);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), helmetMat);
  helmet.position.set(0, 2.07, 0);
  root.add(helmet);

  const armGeo = new THREE.BoxGeometry(0.24, 0.72, 0.24);
  const leftArm = new THREE.Mesh(armGeo, bduMat);
  leftArm.position.set(-0.5, 1.36, 0.14);
  leftArm.rotation.x = -0.55;
  root.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, bduMat);
  rightArm.position.set(0.5, 1.36, 0.16);
  rightArm.rotation.x = -0.75;
  root.add(rightArm);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.28, 1.42, 0.36);
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 1.15), gunMat);
  receiver.position.set(0, 0, 0.35);
  weaponPivot.add(receiver);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.65, 6), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, 1.1);
  weaponPivot.add(barrel);
  root.add(weaponPivot);

  return { root, leftLeg, rightLeg, leftArm, rightArm, weaponPivot };
}

export function disposeMarineRig(rig: MarineRig) {
  rig.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
      else mesh.material.dispose();
    }
  });
}

export function resolveShipDeckBounds(
  flagshipClass: 'Frigate' | 'Destroyer' | 'Cruiser' | 'Carrier' | 'AttackSub' | 'SSBN',
  isSubmarine: boolean,
): { deckHalfW: number; deckHalfLen: number; deckY: number } {
  if (isSubmarine) {
    return { deckHalfW: 1.5, deckHalfLen: 10.5, deckY: 1.5 };
  }
  const scale =
    flagshipClass === 'Carrier'
      ? 1.55
      : flagshipClass === 'Cruiser'
        ? 1.25
        : flagshipClass === 'Destroyer'
          ? 1.05
          : 0.88;
  const len = 32 * scale;
  const beam = (flagshipClass === 'Carrier' ? 9.5 : 5.4) * scale;
  return {
    deckHalfW: beam * 0.42,
    deckHalfLen: len * 0.43,
    deckY: 3.35 * scale,
  };
}
