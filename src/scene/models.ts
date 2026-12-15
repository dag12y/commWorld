import * as THREE from 'three';
import { groundHeightAt } from '../engine/terrain';
import { ValleyMaterialLibrary } from './materials';

/**
 * Helper to tag an entire interactive object hierarchy for layer-1 raycasting.
 */
export function tagInteractiveObject(
  root: THREE.Object3D,
  objectId: string,
  label: string,
  kind: 'tx' | 'rx' | 'building' | 'device'
): void {
  root.userData.interactId = objectId;
  root.userData.interactLabel = label;
  root.userData.interactKind = kind;
  root.traverse((child) => {
    child.userData.interactId = objectId;
    child.userData.interactLabel = label;
    child.userData.interactKind = kind;
    child.layers.enable(1);
  });
}

export function createContactShadow(
  tex: THREE.CanvasTexture,
  radius: number,
  opacity = 0.42
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.03;
  return mesh;
}

/**
 * Creates a rounded architectural box via ExtrudeGeometry with bevels
 * so Signal Valley buildings have the soft, handcrafted miniature toy feel.
 */
export function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.28
): THREE.ExtrudeGeometry {
  const hw = width / 2 - radius;
  const hd = depth / 2 - radius;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd - radius);
  shape.lineTo(hw, -hd - radius);
  shape.quadraticCurveTo(hw + radius, -hd - radius, hw + radius, -hd);
  shape.lineTo(hw + radius, hd);
  shape.quadraticCurveTo(hw + radius, hd + radius, hw, hd + radius);
  shape.lineTo(-hw, hd + radius);
  shape.quadraticCurveTo(-hw - radius, hd + radius, -hw - radius, hd);
  shape.lineTo(-hw - radius, -hd);
  shape.quadraticCurveTo(-hw - radius, -hd - radius, -hw, -hd - radius);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, height - radius * 2),
    bevelEnabled: true,
    bevelThickness: radius,
    bevelSize: radius,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, radius, 0);
  return geo;
}

export interface CharacterHandles {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  propGroup?: THREE.Group;
}

/**
 * Builds an original LEGO-inspired stylized miniature character (8+ distinct parts,
 * bottom-center pivot, varied material roughness).
 */
export function createToyCharacter(options: {
  shirtColor: number;
  pantsColor: number;
  skinColor?: number;
  hairColor?: number;
  hatColor?: number;
  hasHeadphones?: boolean;
  holdingItem?: 'radio' | 'phone' | 'mic' | 'none';
  mats: ValleyMaterialLibrary;
}): CharacterHandles {
  const {
    shirtColor,
    pantsColor,
    skinColor = 0xffd27d,
    hairColor = 0x3b2f2f,
    hatColor,
    hasHeadphones = false,
    holdingItem = 'none',
    mats,
  } = options;

  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.42,
    metalness: 0.04,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtColor,
    roughness: 0.65,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsColor,
    roughness: 0.72,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: 0.78,
    metalness: 0.02,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.2,
    metalness: 0.1,
  });

  // Left & Right Legs (pivoted at hip y = 0.72)
  const legGeo = new THREE.BoxGeometry(0.28, 0.66, 0.3);
  const footGeo = new THREE.BoxGeometry(0.3, 0.14, 0.42);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.17, 0.72, 0);
  const lLegMesh = new THREE.Mesh(legGeo, pantsMat);
  lLegMesh.position.y = -0.33;
  lLegMesh.castShadow = true;
  const lFoot = new THREE.Mesh(footGeo, mats.darkSteelMat);
  lFoot.position.set(0, -0.65, 0.06);
  leftLeg.add(lLegMesh, lFoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.17, 0.72, 0);
  const rLegMesh = new THREE.Mesh(legGeo, pantsMat);
  rLegMesh.position.y = -0.33;
  rLegMesh.castShadow = true;
  const rFoot = new THREE.Mesh(footGeo, mats.darkSteelMat);
  rFoot.position.set(0, -0.65, 0.06);
  rightLeg.add(rLegMesh, rFoot);

  // Waist belt
  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.14, 0.34),
    mats.darkSteelMat
  );
  belt.position.y = 0.77;

  // Tapered blocky torso
  const torso = new THREE.Mesh(
    createRoundedBoxGeometry(0.72, 0.76, 0.36, 0.06),
    shirtMat
  );
  torso.position.y = 0.82;
  torso.castShadow = true;

  // Left & Right Arms (pivoted at shoulder y = 1.46)
  const armGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.56, 10);
  const handGeo = new THREE.TorusGeometry(0.09, 0.035, 8, 12, Math.PI * 1.45);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.46, 1.46, 0);
  const lArmMesh = new THREE.Mesh(armGeo, shirtMat);
  lArmMesh.position.y = -0.24;
  lArmMesh.castShadow = true;
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.set(0, -0.54, 0.04);
  lHand.rotation.y = Math.PI / 2;
  leftArm.add(lArmMesh, lHand);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.46, 1.46, 0);
  const rArmMesh = new THREE.Mesh(armGeo, shirtMat);
  rArmMesh.position.y = -0.24;
  rArmMesh.castShadow = true;
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.set(0, -0.54, 0.04);
  rHand.rotation.y = Math.PI / 2;
  rightArm.add(rArmMesh, rHand);

  // Head group (neck + rounded cylinder head + eyes + hair/hat)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12),
    skinMat
  );
  neck.position.y = 0.05;

  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.46, 18),
    skinMat
  );
  head.position.y = 0.32;
  head.castShadow = true;

  const headTopStud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14),
    skinMat
  );
  headTopStud.position.y = 0.58;

  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
  leftEye.position.set(-0.1, 0.35, 0.26);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
  rightEye.position.set(0.1, 0.35, 0.26);

  headGroup.add(neck, head, headTopStud, leftEye, rightEye);

  if (hatColor !== undefined) {
    const hatMat = new THREE.MeshStandardMaterial({
      color: hatColor,
      roughness: 0.55,
      metalness: 0.05,
    });
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      hatMat
    );
    capDome.position.y = 0.5;
    const capBrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.05, 0.3),
      hatMat
    );
    capBrim.position.set(0, 0.5, 0.22);
    headGroup.add(capDome, capBrim);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.305, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.position.y = 0.48;
    headGroup.add(hair);
  }

  if (hasHeadphones) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.035, 8, 16, Math.PI),
      mats.darkSteelMat
    );
    band.position.y = 0.44;
    const cupL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12),
      mats.roofRedMat
    );
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.31, 0.34, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.31;
    headGroup.add(band, cupL, cupR);
  }

  let propGroup: THREE.Group | undefined;
  if (holdingItem === 'radio') {
    propGroup = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.26, 0.16),
      mats.roofAmberMat
    );
    const speaker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.17, 12),
      mats.darkSteelMat
    );
    speaker.rotation.x = Math.PI / 2;
    speaker.position.set(-0.08, 0, 0);
    const ant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.015, 0.36, 8),
      mats.brushedAlumMat
    );
    ant.position.set(0.15, 0.26, 0);
    propGroup.add(box, speaker, ant);
    propGroup.position.set(0.05, -0.52, 0.22);
    rightArm.add(propGroup);
    rightArm.rotation.x = -0.65;
  } else if (holdingItem === 'phone') {
    propGroup = new THREE.Group();
    const phone = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.26, 0.03),
      mats.darkSteelMat
    );
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    screen.position.z = 0.018;
    propGroup.add(phone, screen);
    propGroup.position.set(0, -0.5, 0.18);
    propGroup.rotation.x = -0.5;
    rightArm.add(propGroup);
    rightArm.rotation.x = -0.85;
  }

  group.add(
    createContactShadow(mats.contactShadowTex, 0.55, 0.35),
    leftLeg,
    rightLeg,
    belt,
    torso,
    leftArm,
    rightArm,
    headGroup
  );

  return { group, leftLeg, rightLeg, leftArm, rightArm, headGroup, propGroup };
}

/**
 * Builds the Radio Broadcasting Station with an interactive cutaway exterior
 * and a detailed studio interior (presenter, microphone, audio mixer, modulator,
 * power amplifier, and tall lattice antenna tower).
 */
export function createRadioStationFacility(mats: ValleyMaterialLibrary): {
  group: THREE.Group;
  cutawayWalls: THREE.Group;
  presenter: CharacterHandles;
  beaconMesh: THREE.Mesh;
  towerTipY: number;
} {
  const group = new THREE.Group();

  // Foundation plinth
  const base = new THREE.Mesh(
    createRoundedBoxGeometry(10.4, 0.5, 8.4, 0.2),
    mats.darkSteelMat
  );
  base.receiveShadow = true;
  group.add(base);

  // Interior studio floor
  const studioFloor = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.15, 7.6),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 })
  );
  studioFloor.position.y = 0.52;
  studioFloor.receiveShadow = true;
  group.add(studioFloor);

  // Back wall (always visible)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.65,
    metalness: 0.05,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(9.8, 4.0, 0.35), wallMat);
  backWall.position.set(0, 2.5, -3.7);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Studio interior equipment (visible through large window or cutaway)
  const desk = new THREE.Mesh(
    createRoundedBoxGeometry(3.4, 1.0, 1.4, 0.12),
    mats.woodMat
  );
  desk.position.set(-1.4, 0.6, -0.8);
  desk.castShadow = true;
  group.add(desk);

  // Audio Mixer on desk
  const mixer = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.22, 0.7),
    mats.darkSteelMat
  );
  mixer.position.set(-1.3, 1.7, -0.55);
  mixer.rotation.x = 0.2;
  const faderStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.04, 0.3),
    mats.ledGreenMat
  );
  faderStrip.position.set(-1.3, 1.83, -0.55);
  group.add(mixer, faderStrip);

  // Boom microphone
  const micArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8),
    mats.brushedAlumMat
  );
  micArm.position.set(-2.2, 2.0, -0.6);
  micArm.rotation.z = -0.5;
  const micHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    mats.darkSteelMat
  );
  micHead.position.set(-1.85, 2.42, -0.6);
  group.add(micArm, micHead);

  // Animated Radio Presenter behind desk
  const presenter = createToyCharacter({
    shirtColor: 0x0284c7,
    pantsColor: 0x1e293b,
    hairColor: 0x7c2d12,
    hasHeadphones: true,
    mats,
  });
  presenter.group.position.set(-1.4, 0.6, -1.9);
  group.add(presenter.group);

  // Transmitter Rack: Signal Generator, Modulator, Power Amplifier
  const rack = new THREE.Mesh(
    createRoundedBoxGeometry(2.6, 3.1, 1.3, 0.12),
    mats.darkSteelMat
  );
  rack.position.set(2.4, 0.6, -1.9);
  rack.castShadow = true;
  group.add(rack);

  const modPanel = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.7, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.45 })
  );
  modPanel.position.set(2.4, 2.8, -1.2);

  const ampPanel = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.8, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.45 })
  );
  ampPanel.position.set(2.4, 1.7, -1.2);
  group.add(modPanel, ampPanel);

  // Cutaway exterior shell (front wall, side walls, roof, studio window, "ON AIR" sign)
  const cutawayWalls = new THREE.Group();
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.0, 7.8), wallMat);
  leftWall.position.set(-4.75, 2.5, 0);
  leftWall.castShadow = true;
  const rightWall = leftWall.clone();
  rightWall.position.x = 4.75;

  const frontWallBottom = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.3, 0.35), wallMat);
  frontWallBottom.position.set(0, 1.15, 3.7);
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(7.8, 2.2, 0.12), mats.glassMat);
  frontGlass.position.set(0, 2.8, 3.7);

  const roof = new THREE.Mesh(
    createRoundedBoxGeometry(10.6, 0.65, 8.6, 0.24),
    mats.roofRedMat
  );
  roof.position.y = 4.4;
  roof.castShadow = true;

  const onAirSign = new THREE.Mesh(
    createRoundedBoxGeometry(2.8, 0.75, 0.35, 0.1),
    mats.beaconRedMat
  );
  onAirSign.position.set(0, 4.9, 3.9);

  cutawayWalls.add(leftWall, rightWall, frontWallBottom, frontGlass, roof, onAirSign);
  group.add(cutawayWalls);

  // Tall Broadcast Lattice Tower (always visible beside studio)
  const towerGroup = new THREE.Group();
  towerGroup.position.set(3.4, 0.5, 0.6);
  const towerHeight = 14.5;
  const legSpreadBottom = 1.15;
  const legSpreadTop = 0.32;

  const legOffsets = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of legOffsets) {
    const start = new THREE.Vector3(sx * legSpreadBottom, 0, sz * legSpreadBottom);
    const end = new THREE.Vector3(sx * legSpreadTop, towerHeight, sz * legSpreadTop);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, len, 8),
      mats.whiteTrimMat
    );
    strut.position.copy(start).addScaledVector(dir, 0.5);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    strut.castShadow = true;
    towerGroup.add(strut);
  }

  // Horizontal red/white aviation rings
  for (let lvl = 1; lvl <= 5; lvl++) {
    const t = lvl / 6;
    const y = t * towerHeight;
    const w = THREE.MathUtils.lerp(legSpreadBottom, legSpreadTop, t) * 2;
    const ringMat = lvl % 2 === 1 ? mats.roofRedMat : mats.whiteTrimMat;
    const ring = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, w), ringMat);
    ring.position.y = y;
    towerGroup.add(ring);
  }

  // Top radiating mast & dipole crossbars
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.1, 3.6, 10),
    mats.brushedAlumMat
  );
  mast.position.y = towerHeight + 1.8;
  const dipole1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 2.2, 8),
    mats.copperMat
  );
  dipole1.rotation.z = Math.PI / 2;
  dipole1.position.y = towerHeight + 2.2;
  const dipole2 = dipole1.clone();
  dipole2.rotation.y = Math.PI / 2;
  dipole2.position.y = towerHeight + 1.3;

  const beaconMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 12),
    mats.beaconRedMat.clone()
  );
  beaconMesh.position.y = towerHeight + 3.65;

  towerGroup.add(mast, dipole1, dipole2, beaconMesh);
  group.add(towerGroup);

  return {
    group,
    cutawayWalls,
    presenter,
    beaconMesh,
    towerTipY: towerHeight + 4.1,
  };
}

/**
 * Builds a colorful miniature neighborhood house with pitched roof, windows,
 * front porch, balcony, and rooftop Yagi/dipole TV-FM antenna.
 */
export function createNeighborhoodHouse(options: {
  wallColor: number;
  roofMat: THREE.Material;
  hasRooftopAntenna: boolean;
  mats: ValleyMaterialLibrary;
}): THREE.Group {
  const { wallColor, roofMat, hasRooftopAntenna, mats } = options;
  const group = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    roughness: 0.68,
    metalness: 0.04,
  });

  const body = new THREE.Mesh(createRoundedBoxGeometry(5.2, 3.1, 4.6, 0.2), wallMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Pitched roof (4-sided prism / cone rotated 45 deg)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.1, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.15;
  roof.castShadow = true;
  group.add(roof);

  // Door & Windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.6, 0.14), mats.woodMat);
  door.position.set(-1.0, 0.85, 2.32);
  const win1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.14), mats.glassMat);
  win1.position.set(1.0, 1.65, 2.32);
  const win2 = win1.clone();
  win2.position.set(0, 1.65, -2.32);
  group.add(door, win1, win2);

  // Front balcony deck
  const porch = new THREE.Mesh(
    createRoundedBoxGeometry(5.6, 0.25, 1.1, 0.08),
    mats.whiteTrimMat
  );
  porch.position.set(0, 0.05, 2.7);
  group.add(porch);

  if (hasRooftopAntenna) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 2.0, 8),
      mats.brushedAlumMat
    );
    pole.position.set(1.2, 4.9, 0);
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8),
      mats.copperMat
    );
    bar.rotation.z = Math.PI / 2;
    bar.position.set(1.2, 5.7, 0);
    group.add(pole, bar);
  }

  return group;
}

/**
 * Builds a stylized miniature car with rounded cabin, 4 wheels, headlights,
 * and a whip antenna for the moving car radio receiver.
 */
export function createMiniCar(
  bodyColor: number,
  mats: ValleyMaterialLibrary
): { group: THREE.Group; wheels: THREE.Mesh[] } {
  const group = new THREE.Group();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.32,
    metalness: 0.25,
    clearcoat: 0.7,
    clearcoatRoughness: 0.2,
  });

  const chassis = new THREE.Mesh(
    createRoundedBoxGeometry(1.7, 0.65, 3.2, 0.18),
    paintMat
  );
  chassis.position.y = 0.28;
  chassis.castShadow = true;

  const cabin = new THREE.Mesh(
    createRoundedBoxGeometry(1.42, 0.65, 1.75, 0.2),
    mats.glassMat
  );
  cabin.position.set(0, 0.86, -0.15);
  cabin.castShadow = true;

  const roof = new THREE.Mesh(
    createRoundedBoxGeometry(1.38, 0.16, 1.65, 0.06),
    paintMat
  );
  roof.position.set(0, 1.46, -0.15);

  const whip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.02, 0.85, 6),
    mats.brushedAlumMat
  );
  whip.position.set(0.45, 1.88, -0.75);

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelPos: [number, number, number][] = [
    [-0.86, 0.32, 0.95],
    [0.86, 0.32, 0.95],
    [-0.86, 0.32, -0.95],
    [0.86, 0.32, -0.95],
  ];
  for (const [wx, wy, wz] of wheelPos) {
    const w = new THREE.Mesh(wheelGeo, mats.darkSteelMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    wheels.push(w);
    group.add(w);
  }

  // Headlights
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const hlL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), hlMat);
  hlL.position.set(-0.52, 0.56, 1.6);
  const hlR = hlL.clone();
  hlR.position.x = 0.52;

  group.add(
    createContactShadow(mats.contactShadowTex, 1.7, 0.4),
    chassis,
    cabin,
    roof,
    whip,
    hlL,
    hlR
  );
  return { group, wheels };
}

/**
 * Interactive Portable Radio / Boombox model with reception indicator ring.
 */
export function createPortableRadioProp(
  color: number,
  mats: ValleyMaterialLibrary
): { group: THREE.Group; statusRing: THREE.Mesh } {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.42,
    metalness: 0.15,
  });

  const body = new THREE.Mesh(createRoundedBoxGeometry(1.4, 0.82, 0.56, 0.12), bodyMat);
  body.position.y = 0.05;
  body.castShadow = true;

  const speakerL = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.6, 14),
    mats.darkSteelMat
  );
  speakerL.rotation.x = Math.PI / 2;
  speakerL.position.set(-0.36, 0.46, 0);

  const speakerR = speakerL.clone();
  speakerR.position.x = 0.36;

  const dial = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.22, 0.6),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  dial.position.set(0, 0.55, 0);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.35, 0.045, 8, 16, Math.PI),
    mats.brushedAlumMat
  );
  handle.position.set(0, 0.86, 0);

  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.028, 1.35, 8),
    mats.brushedAlumMat
  );
  antenna.position.set(0.55, 1.48, -0.1);

  const statusRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.2, 28),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    })
  );
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.y = 0.06;

  group.add(body, speakerL, speakerR, dial, handle, antenna, statusRing);
  return { group, statusRing };
}

/**
 * Builds the Digital District Cellular Base Station Tower & Tech Hub.
 */
export function createCellularTower(mats: ValleyMaterialLibrary): THREE.Group {
  const group = new THREE.Group();

  const shelter = new THREE.Mesh(
    createRoundedBoxGeometry(4.8, 3.0, 4.2, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.1 })
  );
  shelter.position.set(-3.2, 0, 0);
  shelter.castShadow = true;
  group.add(shelter);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.42, 13.5, 12),
    mats.brushedAlumMat
  );
  mast.position.set(0, 6.75, 0);
  mast.castShadow = true;
  group.add(mast);

  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 0.9, 0.35, 12),
    mats.darkSteelMat
  );
  platform.position.y = 12.2;
  group.add(platform);

  // 3-sector cellular panel antennas
  const panelGeo = new THREE.BoxGeometry(0.45, 1.85, 0.22);
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const panel = new THREE.Mesh(panelGeo, mats.whiteTrimMat);
    panel.position.set(Math.cos(angle) * 1.05, 12.7, Math.sin(angle) * 1.05);
    panel.rotation.y = -angle + Math.PI / 2;
    panel.castShadow = true;
    group.add(panel);
  }

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), mats.ledGreenMat);
  beacon.position.y = 13.85;
  group.add(beacon);

  return group;
}

/**
 * Builds the Satellite Ground Station with rotatable parabolic dish (LatheGeometry)
 * and the illustrative orbiting satellite above Signal Valley.
 */
export function createSatelliteGroundStation(mats: ValleyMaterialLibrary): {
  group: THREE.Group;
  dishPivot: THREE.Group;
} {
  const group = new THREE.Group();

  const controlRoom = new THREE.Mesh(
    createRoundedBoxGeometry(4.4, 2.5, 3.6, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 })
  );
  controlRoom.position.set(3.4, 0, 1.5);
  controlRoom.castShadow = true;
  group.add(controlRoom);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 1.25, 2.8, 16),
    mats.darkSteelMat
  );
  pedestal.position.y = 1.4;
  pedestal.castShadow = true;
  group.add(pedestal);

  const dishPivot = new THREE.Group();
  dishPivot.position.y = 2.95;

  // Parabolic dish via LatheGeometry
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const r = (i / 12) * 2.3;
    const y = 0.28 * r * r;
    pts.push(new THREE.Vector2(r, y));
  }
  const dishGeo = new THREE.LatheGeometry(pts, 28);
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.35,
    side: THREE.DoubleSide,
  });
  const dishMesh = new THREE.Mesh(dishGeo, dishMat);
  dishMesh.rotation.x = Math.PI / 4;
  dishMesh.castShadow = true;

  const feedHorn = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.55, 12),
    mats.copperMat
  );
  feedHorn.position.set(0, 1.55, 1.55);
  feedHorn.rotation.x = -Math.PI * 0.75;

  const boom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 1.9, 8),
    mats.darkSteelMat
  );
  boom.position.set(0, 0.85, 0.85);
  boom.rotation.x = Math.PI / 4;

  dishPivot.add(dishMesh, feedHorn, boom);
  group.add(dishPivot);

  return { group, dishPivot };
}

export function createOrbitingSatellite(mats: ValleyMaterialLibrary): THREE.Group {
  const sat = new THREE.Group();

  const bus = new THREE.Mesh(
    createRoundedBoxGeometry(1.8, 1.6, 1.8, 0.16),
    mats.copperMat
  );

  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.2,
    metalness: 0.65,
  });
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 1.4), solarMat);
  wingL.position.x = -3.2;
  const wingR = wingL.clone();
  wingR.position.x = 3.2;

  const dish = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 0.45, 16, 1, true),
    mats.brushedAlumMat
  );
  dish.position.y = -1.0;

  sat.add(bus, wingL, wingR, dish);
  return sat;
}

/**
 * Builds the Engineering Laboratory building with cutaway interior instruments
 * (oscilloscope, spectrum analyzer, function generator).
 */
export function createEngineeringLabBuilding(mats: ValleyMaterialLibrary): {
  group: THREE.Group;
  cutawayWalls: THREE.Group;
} {
  const group = new THREE.Group();

  const floor = new THREE.Mesh(
    createRoundedBoxGeometry(9.0, 0.45, 7.2, 0.18),
    mats.darkSteelMat
  );
  group.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.55,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.8, 0.32), wallMat);
  backWall.position.set(0, 2.3, -3.3);
  backWall.castShadow = true;
  group.add(backWall);

  // Interior Lab Bench + Oscilloscope + Spectrum Analyzer
  const bench = new THREE.Mesh(createRoundedBoxGeometry(5.8, 0.9, 1.5, 0.1), mats.woodMat);
  bench.position.set(0, 0.45, -1.6);
  group.add(bench);

  const scopeBody = new THREE.Mesh(
    createRoundedBoxGeometry(1.5, 0.95, 0.9, 0.08),
    mats.brushedAlumMat
  );
  scopeBody.position.set(-1.6, 1.35, -1.6);
  const scopeScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.6),
    new THREE.MeshBasicMaterial({ color: 0x10b981 })
  );
  scopeScreen.position.set(-1.6, 1.85, -1.12);

  const specBody = scopeBody.clone();
  specBody.position.set(0.5, 1.35, -1.6);
  const specScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.6),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
  );
  specScreen.position.set(0.5, 1.85, -1.12);

  const funcGen = new THREE.Mesh(
    createRoundedBoxGeometry(1.2, 0.7, 0.85, 0.08),
    mats.roofAmberMat
  );
  funcGen.position.set(2.2, 1.35, -1.6);
  group.add(scopeBody, scopeScreen, specBody, specScreen, funcGen);

  const cutawayWalls = new THREE.Group();
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 0.14), mats.glassMat);
  frontGlass.position.set(0, 2.4, 3.25);
  const frontBase = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.1, 0.3), wallMat);
  frontBase.position.set(0, 0.95, 3.25);
  const roof = new THREE.Mesh(
    createRoundedBoxGeometry(9.4, 0.55, 7.6, 0.22),
    mats.roofBlueMat
  );
  roof.position.y = 4.2;
  roof.castShadow = true;

  cutawayWalls.add(frontGlass, frontBase, roof);
  group.add(cutawayWalls);

  return { group, cutawayWalls };
}

/**
 * Builds the continuous Signal Valley terrain surface from `groundHeightAt(x, z)`
 * with smooth vertex colors transitioning from lush park grass to alpine slate.
 */
export function createSignalValleyTerrain(mats: ValleyMaterialLibrary): THREE.Mesh {
  const size = 180;
  const segs = 120;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grassCol = new THREE.Color(0x6ac46b);
  const meadowCol = new THREE.Color(0x88d472);
  const rockCol = new THREE.Color(0x8b95a5);
  const peakCol = new THREE.Color(0xe2e8f0);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    if (y < 1.8) {
      tmp.copy(grassCol).lerp(meadowCol, Math.min(1, y / 1.8));
    } else if (y < 7.5) {
      tmp.copy(meadowCol).lerp(rockCol, (y - 1.8) / 5.7);
    } else {
      tmp.copy(rockCol).lerp(peakCol, Math.min(1, (y - 7.5) / 7.0));
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: mats.grassTex,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
