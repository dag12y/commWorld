import * as THREE from 'three';
import { RX_XRAY_BLOCKS } from '../store/useCommStore';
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
 * Builds an original LEGO-inspired stylized miniature character with expressive
 * eyes, smiling mouth arc, eyebrows, collar detail, and articulated limbs.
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

  // Waist belt + Torso + Shirt collar badge
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.34), mats.darkSteelMat);
  belt.position.y = 0.77;

  const torso = new THREE.Mesh(createRoundedBoxGeometry(0.72, 0.76, 0.36, 0.06), shirtMat);
  torso.position.y = 0.82;
  torso.castShadow = true;

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.38), mats.whiteTrimMat);
  collar.position.set(0, 1.48, 0.02);

  // Left & Right Arms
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

  // Head group (neck + rounded cylinder head + eyes + smile + hair/hat)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12), skinMat);
  neck.position.y = 0.05;

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.46, 18), skinMat);
  head.position.y = 0.32;
  head.castShadow = true;

  const headTopStud = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), skinMat);
  headTopStud.position.y = 0.58;

  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
  leftEye.position.set(-0.1, 0.36, 0.26);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
  rightEye.position.set(0.1, 0.36, 0.26);

  // Friendly smile arc
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.015, 6, 12, Math.PI),
    eyeMat
  );
  smile.position.set(0, 0.25, 0.265);
  smile.rotation.z = Math.PI;

  headGroup.add(neck, head, headTopStud, leftEye, rightEye, smile);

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
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.3), hatMat);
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
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12), mats.roofRedMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.31, 0.34, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.31;
    headGroup.add(band, cupL, cupR);
  }

  let propGroup: THREE.Group | undefined;
  if (holdingItem === 'radio') {
    propGroup = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.26, 0.16), mats.roofAmberMat);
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
    const phone = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.03), mats.darkSteelMat);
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
    collar,
    leftArm,
    rightArm,
    headGroup
  );

  return { group, leftLeg, rightLeg, leftArm, rightArm, headGroup, propGroup };
}

export interface RadioStationHandles {
  group: THREE.Group;
  cutawayWalls: THREE.Group;
  presenter: CharacterHandles;
  engineer: CharacterHandles;
  beaconMesh: THREE.Mesh;
  onAirSignMat: THREE.MeshStandardMaterial;
  vuBars: THREE.Mesh[];
  cablePulses: Array<{ mesh: THREE.Mesh; tOffset: number }>;
  cablePath: THREE.CatmullRomCurve3;
  towerTipY: number;
}

/**
 * Multi-room enterable Radio Broadcasting Complex:
 * - Reception lobby (front-left)
 * - Broadcast Studio Booth (back-left) with animated presenter & clickable mic ('studio_mic')
 * - Audio Control Room (center) with mixing console, oscilloscope & engineer ('studio_mixer')
 * - Transmitter Room (right) with oscillator/modulator/RF PA rack ('studio_tx_rack')
 * - Exterior coax feed + tall lattice antenna tower with fenced compound
 */
export function createRadioStationFacility(mats: ValleyMaterialLibrary): RadioStationHandles {
  const group = new THREE.Group();

  // Foundation plinth
  const base = new THREE.Mesh(createRoundedBoxGeometry(12.6, 0.5, 9.4, 0.22), mats.darkSteelMat);
  base.receiveShadow = true;
  group.add(base);

  // Room-coded interior floor tiles
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
  const studioFloor = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.14, 8.6), floorMat);
  studioFloor.position.y = 0.52;
  studioFloor.receiveShadow = true;
  group.add(studioFloor);

  const acousticRug = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.04, 3.6),
    new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.9 })
  );
  acousticRug.position.set(-2.9, 0.6, -1.6);
  group.add(acousticRug);

  // Back exterior wall (always visible for room framing)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.62,
    metalness: 0.05,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(12.0, 4.1, 0.35), wallMat);
  backWall.position.set(0, 2.55, -4.2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Low interior room dividers (always visible when inside)
  const divider1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 4.4), wallMat);
  divider1.position.set(-0.6, 1.65, -1.8);
  const divider2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 4.4), wallMat);
  divider2.position.set(2.0, 1.65, -1.8);
  const studioGlassPartition = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 3.4), mats.glassMat);
  studioGlassPartition.position.set(-0.6, 3.2, -1.8);
  group.add(divider1, divider2, studioGlassPartition);

  // 1. RECEPTION AREA (front-left)
  const recDesk = new THREE.Mesh(createRoundedBoxGeometry(2.4, 0.85, 0.95, 0.1), mats.woodMat);
  recDesk.position.set(-3.2, 0.58, 2.0);
  const recMonitor = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.45, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  recMonitor.position.set(-3.2, 1.65, 1.9);
  group.add(recDesk, recMonitor);

  // 2. BROADCAST STUDIO BOOTH (back-left: local x ≈ -2.6, z ≈ -1.6)
  const studioDesk = new THREE.Mesh(createRoundedBoxGeometry(2.8, 0.92, 1.2, 0.1), mats.woodMat);
  studioDesk.position.set(-2.8, 0.58, -1.0);
  studioDesk.castShadow = true;
  group.add(studioDesk);

  // Clickable Studio Microphone Group ('studio_mic')
  const micGroup = new THREE.Group();
  const micStand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.12, 0.45, 10),
    mats.darkSteelMat
  );
  micStand.position.set(-2.3, 1.72, -0.8);
  const micArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8),
    mats.brushedAlumMat
  );
  micArm.position.set(-2.55, 2.1, -0.85);
  micArm.rotation.z = 0.55;
  const micCapsule = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.3, metalness: 0.4 })
  );
  micCapsule.position.set(-2.82, 2.38, -0.9);
  const popFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.03, 14),
    mats.darkSteelMat
  );
  popFilter.rotation.x = Math.PI / 2;
  popFilter.position.set(-2.82, 2.38, -1.08);
  micGroup.add(micStand, micArm, micCapsule, popFilter);
  tagInteractiveObject(micGroup, 'studio_mic', 'Studio Microphone (Click to Record)', 'device');
  group.add(micGroup);

  // Animated Radio Presenter
  const presenter = createToyCharacter({
    shirtColor: 0x0284c7,
    pantsColor: 0x1e293b,
    hairColor: 0x7c2d12,
    hasHeadphones: true,
    mats,
  });
  presenter.group.position.set(-2.8, 0.6, -2.2);
  group.add(presenter.group);

  // VU Meter bar strip on studio back wall
  const vuBars: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const barMat = new THREE.MeshStandardMaterial({
      color: i < 4 ? 0x22c55e : i === 4 ? 0xf59e0b : 0xef4444,
      emissive: i < 4 ? 0x16a34a : i === 4 ? 0xd97706 : 0xdc2626,
      emissiveIntensity: 0.25,
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.35, 0.08), barMat);
    bar.position.set(-3.5 + i * 0.32, 3.0, -3.95);
    vuBars.push(bar);
    group.add(bar);
  }

  // 3. AUDIO CONTROL ROOM (center: local x ≈ 0.7, z ≈ -1.6)
  const controlGroup = new THREE.Group();
  const mixConsole = new THREE.Mesh(
    createRoundedBoxGeometry(2.1, 0.9, 1.15, 0.1),
    mats.darkSteelMat
  );
  mixConsole.position.set(0.7, 0.58, -1.2);
  const faderDeck = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.12, 0.65),
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.35 })
  );
  faderDeck.position.set(0.7, 1.52, -1.15);
  faderDeck.rotation.x = 0.18;

  const ctrlScope = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.7, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  ctrlScope.position.set(0.7, 2.25, -1.7);
  controlGroup.add(mixConsole, faderDeck, ctrlScope);
  tagInteractiveObject(
    controlGroup,
    'studio_mixer',
    'Audio Control Console & Conditioner',
    'device'
  );
  group.add(controlGroup);

  const engineer = createToyCharacter({
    shirtColor: 0x059669,
    pantsColor: 0x334155,
    hatColor: 0x0f172a,
    hasHeadphones: true,
    mats,
  });
  engineer.group.position.set(0.7, 0.6, -2.5);
  group.add(engineer.group);

  // 4. TRANSMITTER ROOM (right: local x ≈ 3.4, z ≈ -1.8)
  const txRackGroup = new THREE.Group();
  const rack = new THREE.Mesh(
    createRoundedBoxGeometry(2.7, 3.2, 1.35, 0.12),
    mats.darkSteelMat
  );
  rack.position.set(3.6, 0.58, -2.1);
  rack.castShadow = true;

  const oscPanel = new THREE.Mesh(
    new THREE.BoxGeometry(2.25, 0.6, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x8b5cf6, emissive: 0x6d28d9, emissiveIntensity: 0.45 })
  );
  oscPanel.position.set(3.6, 3.25, -1.38);

  const modPanel = new THREE.Mesh(
    new THREE.BoxGeometry(2.25, 0.68, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.5 })
  );
  modPanel.position.set(3.6, 2.42, -1.38);

  const ampPanel = new THREE.Mesh(
    new THREE.BoxGeometry(2.25, 0.78, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.5 })
  );
  ampPanel.position.set(3.6, 1.48, -1.38);

  txRackGroup.add(rack, oscPanel, modPanel, ampPanel);
  tagInteractiveObject(
    txRackGroup,
    'studio_tx_rack',
    'Transmitter Rack (Oscillator, Modulator, RF PA)',
    'device'
  );
  group.add(txRackGroup);

  // Transmission Coax Conduit & Interior Flowing Signal Pulses
  const cablePath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.5, 1.7, -0.9),
    new THREE.Vector3(0.7, 1.6, -1.1),
    new THREE.Vector3(3.6, 2.3, -1.6),
    new THREE.Vector3(4.5, 2.3, 0.8),
    new THREE.Vector3(4.5, 16.5, 0.8),
  ]);
  const cableGeo = new THREE.TubeGeometry(cablePath, 36, 0.065, 8, false);
  const cableMesh = new THREE.Mesh(cableGeo, mats.copperMat);
  group.add(cableMesh);

  const cablePulses: Array<{ mesh: THREE.Mesh; tOffset: number }> = [];
  const pulseGeo = new THREE.SphereGeometry(0.14, 10, 10);
  const pulseColors = [0x22c55e, 0x10b981, 0x0284c7, 0x38bdf8, 0x38bdf8];
  for (let i = 0; i < 6; i++) {
    const pm = new THREE.Mesh(
      pulseGeo,
      new THREE.MeshBasicMaterial({ color: pulseColors[i % pulseColors.length] })
    );
    group.add(pm);
    cablePulses.push({ mesh: pm, tOffset: i / 6 });
  }

  // Cutaway exterior shell (hidden when student enters studio or enables X-Ray)
  const cutawayWalls = new THREE.Group();
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.1, 8.8), wallMat);
  leftWall.position.set(-5.85, 2.55, 0);
  leftWall.castShadow = true;
  const rightWall = leftWall.clone();
  rightWall.position.x = 5.85;

  const frontWallBottom = new THREE.Mesh(new THREE.BoxGeometry(12.0, 1.35, 0.35), wallMat);
  frontWallBottom.position.set(0, 1.18, 4.2);
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 0.12), mats.glassMat);
  frontGlass.position.set(0, 2.9, 4.2);

  const roof = new THREE.Mesh(
    createRoundedBoxGeometry(12.8, 0.65, 9.6, 0.24),
    mats.roofRedMat
  );
  roof.position.y = 4.5;
  roof.castShadow = true;

  cutawayWalls.add(leftWall, rightWall, frontWallBottom, frontGlass, roof);
  group.add(cutawayWalls);

  // ON AIR illuminated sign mounted above studio front (always visible!)
  const onAirSignMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const onAirSign = new THREE.Mesh(createRoundedBoxGeometry(3.0, 0.72, 0.34, 0.1), onAirSignMat);
  onAirSign.position.set(0, 4.85, 4.35);
  group.add(onAirSign);

  // Tall Broadcast Lattice Tower (beside studio right corner)
  const towerGroup = new THREE.Group();
  towerGroup.position.set(4.5, 0.5, 0.8);
  const towerHeight = 14.8;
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

  for (let lvl = 1; lvl <= 5; lvl++) {
    const t = lvl / 6;
    const y = t * towerHeight;
    const w = THREE.MathUtils.lerp(legSpreadBottom, legSpreadTop, t) * 2;
    const ringMat = lvl % 2 === 1 ? mats.roofRedMat : mats.whiteTrimMat;
    const ring = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, w), ringMat);
    ring.position.y = y;
    towerGroup.add(ring);
  }

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.1, 3.6, 10),
    mats.brushedAlumMat
  );
  mast.position.y = towerHeight + 1.8;
  const dipole1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 2.3, 8),
    mats.copperMat
  );
  dipole1.rotation.z = Math.PI / 2;
  dipole1.position.y = towerHeight + 2.2;
  const dipole2 = dipole1.clone();
  dipole2.rotation.y = Math.PI / 2;
  dipole2.position.y = towerHeight + 1.3;

  const beaconMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 12, 12),
    mats.beaconRedMat.clone()
  );
  beaconMesh.position.y = towerHeight + 3.65;

  towerGroup.add(mast, dipole1, dipole2, beaconMesh);
  group.add(towerGroup);

  return {
    group,
    cutawayWalls,
    presenter,
    engineer,
    beaconMesh,
    onAirSignMat,
    vuBars,
    cablePulses,
    cablePath,
    towerTipY: towerHeight + 4.1,
  };
}

/**
 * Builds a colorful miniature neighborhood house with optional enterable
 * living room interior (sofa, table, Home Radio, seated listener).
 */
export function createNeighborhoodHouse(options: {
  wallColor: number;
  roofMat: THREE.Material;
  hasRooftopAntenna: boolean;
  hasInterior?: boolean;
  mats: ValleyMaterialLibrary;
}): {
  group: THREE.Group;
  cutawayShell: THREE.Group;
  tvGroup?: THREE.Group;
  tvScreenTexture?: THREE.DataTexture;
} {
  const { wallColor, roofMat, hasRooftopAntenna, hasInterior = false, mats } = options;
  const group = new THREE.Group();
  const cutawayShell = new THREE.Group();
  let tvGroup: THREE.Group | undefined;
  let tvScreenTexture: THREE.DataTexture | undefined;

  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    roughness: 0.68,
    metalness: 0.04,
  });

  if (hasInterior) {
    // Openable architectural house shell + cozy living room interior
    const floor = new THREE.Mesh(createRoundedBoxGeometry(5.2, 0.3, 4.6, 0.14), mats.woodMat);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.9, 0.25), wallMat);
    backWall.position.set(0, 1.6, -2.15);
    backWall.castShadow = true;

    // Sofa + coffee table + indoor Home Radio + listener
    const sofa = new THREE.Mesh(
      createRoundedBoxGeometry(2.0, 0.75, 0.9, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.7 })
    );
    sofa.position.set(-1.1, 0.3, -1.1);
    const table = new THREE.Mesh(createRoundedBoxGeometry(1.1, 0.5, 0.8, 0.08), mats.woodMat);
    table.position.set(0.35, 0.3, -0.3);
    const indoorRadio = createPortableRadioProp(0xf59e0b, mats);
    indoorRadio.group.scale.setScalar(0.52);
    indoorRadio.group.position.set(0.35, 0.82, -0.3);
    const resident = createToyCharacter({
      shirtColor: 0xec4899,
      pantsColor: 0x1e293b,
      holdingItem: 'none',
      mats,
    });
    resident.group.position.set(-1.05, 0.35, -0.45);

    // Living Room Analog TV Console (VSB Receiver: rx-tv)
    tvGroup = new THREE.Group();
    tvGroup.position.set(1.55, 0.3, -1.45);
    tvGroup.rotation.y = -0.38;

    const tvStand = new THREE.Mesh(createRoundedBoxGeometry(1.3, 0.55, 0.75, 0.08), mats.woodMat);
    tvStand.position.y = 0.0;
    const tvCabinet = new THREE.Mesh(
      createRoundedBoxGeometry(1.15, 0.88, 0.62, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.2 })
    );
    tvCabinet.position.y = 0.58;
    tvCabinet.castShadow = true;

    const initialRgba = new Uint8Array(64 * 48 * 4);
    for (let i = 0; i < 64 * 48; i++) {
      initialRgba[i * 4] = 180;
      initialRgba[i * 4 + 1] = 200;
      initialRgba[i * 4 + 2] = 220;
      initialRgba[i * 4 + 3] = 255;
    }
    tvScreenTexture = new THREE.DataTexture(initialRgba, 64, 48, THREE.RGBAFormat);
    tvScreenTexture.flipY = true;
    tvScreenTexture.magFilter = THREE.LinearFilter;
    tvScreenTexture.needsUpdate = true;

    const tvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.88, 0.66),
      new THREE.MeshBasicMaterial({ map: tvScreenTexture })
    );
    tvScreen.position.set(0, 1.02, 0.32);

    const rabbitEarL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.02, 0.52, 6),
      mats.brushedAlumMat
    );
    rabbitEarL.position.set(-0.18, 1.66, 0);
    rabbitEarL.rotation.z = 0.38;
    const rabbitEarR = rabbitEarL.clone();
    rabbitEarR.position.x = 0.18;
    rabbitEarR.rotation.z = -0.38;

    tvGroup.add(tvStand, tvCabinet, tvScreen, rabbitEarL, rabbitEarR);

    group.add(floor, backWall, sofa, table, indoorRadio.group, resident.group, tvGroup);

    // Exterior shell (walls & roof hidden when inside living room)
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.9, 0.25), wallMat);
    frontWall.position.set(0, 1.6, 2.15);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.9, 4.5), wallMat);
    sideL.position.set(-2.45, 1.6, 0);
    const sideR = sideL.clone();
    sideR.position.x = 2.45;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.1, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.15;
    roof.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.6, 0.14), mats.woodMat);
    door.position.set(-1.0, 0.85, 2.32);
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.14), mats.glassMat);
    win1.position.set(1.0, 1.65, 2.32);
    cutawayShell.add(frontWall, sideL, sideR, roof, door, win1);
    group.add(cutawayShell);
  } else {
    const body = new THREE.Mesh(createRoundedBoxGeometry(5.2, 3.1, 4.6, 0.2), wallMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.1, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.15;
    roof.castShadow = true;
    group.add(roof);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.6, 0.14), mats.woodMat);
    door.position.set(-1.0, 0.85, 2.32);
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.14), mats.glassMat);
    win1.position.set(1.0, 1.65, 2.32);
    const win2 = win1.clone();
    win2.position.set(0, 1.65, -2.32);
    group.add(door, win1, win2);
  }

  const porch = new THREE.Mesh(createRoundedBoxGeometry(5.6, 0.25, 1.1, 0.08), mats.whiteTrimMat);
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
    cutawayShell.add(pole, bar);
    if (!hasInterior) {
      group.add(pole, bar);
    }
  }

  return { group, cutawayShell, tvGroup, tvScreenTexture };
}

/**
 * Stylized miniature car with rounded cabin, 4 wheels, headlights, and whip antenna.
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

  const chassis = new THREE.Mesh(createRoundedBoxGeometry(1.7, 0.65, 3.2, 0.18), paintMat);
  chassis.position.y = 0.28;
  chassis.castShadow = true;

  const cabin = new THREE.Mesh(createRoundedBoxGeometry(1.42, 0.65, 1.75, 0.2), mats.glassMat);
  cabin.position.set(0, 0.86, -0.15);
  cabin.castShadow = true;

  const roof = new THREE.Mesh(createRoundedBoxGeometry(1.38, 0.16, 1.65, 0.06), paintMat);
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
 * Interactive Portable Radio with physical tuning dial, volume knob,
 * power indicator LED, twin speaker grilles, telescopic antenna, and status ring.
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

  const body = new THREE.Mesh(createRoundedBoxGeometry(1.5, 0.88, 0.58, 0.12), bodyMat);
  body.position.y = 0.05;
  body.castShadow = true;

  const speakerL = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.62, 14),
    mats.darkSteelMat
  );
  speakerL.rotation.x = Math.PI / 2;
  speakerL.position.set(-0.4, 0.46, 0);

  const speakerR = speakerL.clone();
  speakerR.position.x = 0.4;

  const dial = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.2, 0.62),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  dial.position.set(0, 0.64, 0);

  // Physical Tuning & Volume Knobs
  const tuneKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12),
    mats.brushedAlumMat
  );
  tuneKnob.rotation.x = Math.PI / 2;
  tuneKnob.position.set(-0.1, 0.32, 0.31);

  const volKnob = tuneKnob.clone();
  volKnob.position.x = 0.1;

  const powerLed = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), mats.ledGreenMat);
  powerLed.position.set(0.28, 0.78, 0.29);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.045, 8, 16, Math.PI),
    mats.brushedAlumMat
  );
  handle.position.set(0, 0.92, 0);

  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.028, 1.45, 8),
    mats.brushedAlumMat
  );
  antenna.position.set(0.6, 1.54, -0.1);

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

  group.add(
    body,
    speakerL,
    speakerR,
    dial,
    tuneKnob,
    volKnob,
    powerLed,
    handle,
    antenna,
    statusRing
  );
  return { group, statusRing };
}

/**
 * 3D Interactive 10-Stage Receiver X-Ray Exploded Architecture Rig.
 * Positioned dynamically above whichever receiver is open in X-Ray mode.
 */
export interface ReceiverXrayRig {
  group: THREE.Group;
  blockEntries: Array<{
    id: string;
    mesh: THREE.Mesh;
    halo: THREE.Mesh;
    baseIndex: number;
  }>;
  flowPulses: Array<{ mesh: THREE.Mesh; phase: number }>;
  updateLayout: (explodedFactor: number, selectedBlockId: string, elapsed: number) => void;
}

export function createReceiverXrayRig(mats: ValleyMaterialLibrary): ReceiverXrayRig {
  const group = new THREE.Group();
  group.visible = false;

  const blockEntries: ReceiverXrayRig['blockEntries'] = [];
  const spineGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 8);
  spineGeo.rotateZ(Math.PI / 2);
  const spineMesh = new THREE.Mesh(spineGeo, mats.brushedAlumMat);
  spineMesh.position.y = 2.6;
  group.add(spineMesh);

  for (let i = 0; i < RX_XRAY_BLOCKS.length; i++) {
    const spec = RX_XRAY_BLOCKS[i];
    const col = new THREE.Color(spec.color);
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.25,
      roughness: 0.32,
      metalness: 0.25,
    });
    const mesh = new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.7, 0.56, 0.07), mat);
    mesh.castShadow = true;
    tagInteractiveObject(mesh, `rx_block:${spec.id}`, `${spec.order}. ${spec.name}`, 'device');

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.48, 24),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.1;
    halo.visible = false;
    mesh.add(halo);

    group.add(mesh);
    blockEntries.push({ id: spec.id, mesh, halo, baseIndex: i });
  }

  const flowPulses: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const pGeo = new THREE.SphereGeometry(0.09, 10, 10);
  for (let i = 0; i < 6; i++) {
    const pm = new THREE.Mesh(
      pGeo,
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x06b6d4 : 0x14b8a6 })
    );
    group.add(pm);
    flowPulses.push({ mesh: pm, phase: i / 6 });
  }

  const updateLayout = (explodedFactor: number, selectedBlockId: string, elapsed: number) => {
    const spacing = 0.48 + explodedFactor * 0.65;
    const totalW = (blockEntries.length - 1) * spacing;
    spineMesh.scale.set(1, Math.max(0.5, totalW), 1);

    for (const entry of blockEntries) {
      const t = entry.baseIndex / (blockEntries.length - 1);
      const x = (t - 0.5) * totalW;
      const arcY = 2.6 + Math.sin(t * Math.PI) * (0.45 * explodedFactor);
      const selected = entry.id === selectedBlockId;
      entry.mesh.position.set(x, arcY + (selected ? 0.25 : 0), 0);
      entry.mesh.scale.setScalar(selected ? 1.18 : 1.0);
      entry.halo.visible = selected;
      const mat = entry.mesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = selected ? 0.72 : 0.22;
    }

    for (const fp of flowPulses) {
      const u = (elapsed * 0.42 + fp.phase) % 1;
      const x = (u - 0.5) * totalW;
      const y = 2.6 + Math.sin(u * Math.PI) * (0.45 * explodedFactor) + 0.35;
      fp.mesh.position.set(x, y, 0.32);
    }
  };

  return { group, blockEntries, flowPulses, updateLayout };
}

/**
 * Amateur Radio HF Station (tx-amateur) — enterable shack with SSB transceiver,
 * desk mic, animated operator, and rooftop Yagi/dipole mast.
 */
export function createAmateurRadioStation(mats: ValleyMaterialLibrary): {
  group: THREE.Group;
  cutawayWalls: THREE.Group;
  operator: CharacterHandles;
  beaconMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(
    createRoundedBoxGeometry(7.6, 0.45, 6.2, 0.16),
    mats.darkSteelMat
  );
  plinth.receiveShadow = true;
  group.add(plinth);

  const woodFloor = new THREE.Mesh(
    new THREE.BoxGeometry(7.0, 0.12, 5.6),
    mats.woodMat
  );
  woodFloor.position.y = 0.48;
  group.add(woodFloor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.2, 0.28), wallMat);
  backWall.position.set(0, 2.05, -2.75);
  backWall.castShadow = true;
  group.add(backWall);

  // QSL / Band Map on back wall
  const mapBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.25, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5 })
  );
  mapBoard.position.set(0, 2.35, -2.56);
  group.add(mapBoard);

  // Shack Operating Desk + HF SSB Transceiver + Desk Mic
  const desk = new THREE.Mesh(createRoundedBoxGeometry(3.8, 0.85, 1.3, 0.1), mats.woodMat);
  desk.position.set(0, 0.54, -1.2);
  const rigBody = new THREE.Mesh(
    createRoundedBoxGeometry(1.5, 0.68, 0.82, 0.08),
    mats.darkSteelMat
  );
  rigBody.position.set(-0.4, 1.38, -1.25);
  const rigDial = new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 0.3),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  rigDial.position.set(-0.5, 1.72, -0.83);
  const vfoKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.14, 14),
    mats.brushedAlumMat
  );
  vfoKnob.rotation.x = Math.PI / 2;
  vfoKnob.position.set(0.08, 1.68, -0.82);

  const deskMic = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.1, 0.45, 10),
    mats.brushedAlumMat
  );
  deskMic.position.set(0.95, 1.6, -1.05);
  group.add(desk, rigBody, rigDial, vfoKnob, deskMic);

  const operator = createToyCharacter({
    shirtColor: 0x0d9488,
    pantsColor: 0x1e293b,
    hatColor: 0xf59e0b,
    hasHeadphones: true,
    mats,
  });
  operator.group.position.set(0.2, 0.54, -0.15);
  operator.group.rotation.y = Math.PI;
  group.add(operator.group);

  // Cutaway shell
  const cutawayWalls = new THREE.Group();
  const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 5.8), wallMat);
  leftW.position.set(-3.45, 2.05, 0);
  const rightW = leftW.clone();
  rightW.position.x = 3.45;
  const frontBottom = new THREE.Mesh(new THREE.BoxGeometry(7.0, 1.0, 0.28), wallMat);
  frontBottom.position.set(0, 0.95, 2.75);
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 0.12), mats.glassMat);
  frontGlass.position.set(0, 2.35, 2.75);
  const roof = new THREE.Mesh(
    createRoundedBoxGeometry(7.8, 0.5, 6.4, 0.2),
    mats.roofAmberMat
  );
  roof.position.y = 3.65;
  roof.castShadow = true;
  cutawayWalls.add(leftW, rightW, frontBottom, frontGlass, roof);
  group.add(cutawayWalls);

  // Exterior HF Mast & Horizontal Beam (always visible!)
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.16, 8.2, 10),
    mats.brushedAlumMat
  );
  mast.position.set(2.8, 4.1, -1.8);
  mast.castShadow = true;
  const boom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 3.4, 8),
    mats.copperMat
  );
  boom.rotation.z = Math.PI / 2;
  boom.position.set(2.8, 7.6, -1.8);
  const crossEl1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 2.6, 8),
    mats.brushedAlumMat
  );
  crossEl1.rotation.x = Math.PI / 2;
  crossEl1.position.set(1.5, 7.6, -1.8);
  const crossEl2 = crossEl1.clone();
  crossEl2.position.x = 4.1;
  const beaconMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    mats.ledGreenMat.clone()
  );
  beaconMesh.position.set(2.8, 8.35, -1.8);
  group.add(mast, boom, crossEl1, crossEl2, beaconMesh);

  return { group, cutawayWalls, operator, beaconMesh };
}

/**
 * Analog Television Broadcast Studio (tx-tv) — enterable VSB TV studio with
 * presenter, camera operator, TV camera on tripod, live studio monitor texture,
 * VSB exciter rack, and rooftop VHF TV broadcast mast.
 */
export function createAnalogTvStudio(mats: ValleyMaterialLibrary): {
  group: THREE.Group;
  cutawayWalls: THREE.Group;
  presenter: CharacterHandles;
  cameraOp: CharacterHandles;
  studioMonitorTex: THREE.DataTexture;
  beaconMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(
    createRoundedBoxGeometry(9.6, 0.45, 7.6, 0.18),
    mats.darkSteelMat
  );
  plinth.receiveShadow = true;
  group.add(plinth);

  const stageFloor = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.12, 6.8),
    new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.72 })
  );
  stageFloor.position.y = 0.48;
  group.add(stageFloor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.58 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(9.0, 3.8, 0.3), wallMat);
  backWall.position.set(0, 2.35, -3.4);
  backWall.castShadow = true;
  group.add(backWall);

  // Live Studio Program Monitor showing source test pattern
  const studioRgba = new Uint8Array(64 * 48 * 4);
  for (let i = 0; i < 64 * 48; i++) {
    studioRgba[i * 4] = 200;
    studioRgba[i * 4 + 1] = 200;
    studioRgba[i * 4 + 2] = 200;
    studioRgba[i * 4 + 3] = 255;
  }
  const studioMonitorTex = new THREE.DataTexture(studioRgba, 64, 48, THREE.RGBAFormat);
  studioMonitorTex.flipY = true;
  studioMonitorTex.magFilter = THREE.LinearFilter;
  studioMonitorTex.needsUpdate = true;

  const monitorFrame = new THREE.Mesh(
    createRoundedBoxGeometry(2.3, 1.75, 0.18, 0.08),
    mats.darkSteelMat
  );
  monitorFrame.position.set(-1.3, 1.55, -3.15);
  const monitorScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.42),
    new THREE.MeshBasicMaterial({ map: studioMonitorTex })
  );
  monitorScreen.position.set(-1.3, 2.42, -3.04);
  group.add(monitorFrame, monitorScreen);

  // Anchor Desk + Presenter
  const anchorDesk = new THREE.Mesh(
    createRoundedBoxGeometry(2.3, 0.9, 1.0, 0.1),
    mats.roofBlueMat
  );
  anchorDesk.position.set(-1.3, 0.54, -1.35);
  const presenter = createToyCharacter({
    shirtColor: 0xe11d48,
    pantsColor: 0x0f172a,
    hairColor: 0x1e293b,
    mats,
  });
  presenter.group.position.set(-1.3, 0.54, -2.2);
  group.add(anchorDesk, presenter.group);

  // TV Camera on Tripod + Camera Operator
  const tripod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.35, 1.45, 8),
    mats.darkSteelMat
  );
  tripod.position.set(-1.0, 1.25, 1.05);
  const camBody = new THREE.Mesh(
    createRoundedBoxGeometry(0.65, 0.52, 0.95, 0.08),
    mats.darkSteelMat
  );
  camBody.position.set(-1.0, 1.98, 1.05);
  const camLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 0.45, 12),
    mats.brushedAlumMat
  );
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(-1.0, 2.22, 0.42);
  group.add(tripod, camBody, camLens);

  const cameraOp = createToyCharacter({
    shirtColor: 0x0284c7,
    pantsColor: 0x334155,
    hatColor: 0x1e293b,
    hasHeadphones: true,
    mats,
  });
  cameraOp.group.position.set(-1.0, 0.54, 1.95);
  cameraOp.group.rotation.y = Math.PI;
  group.add(cameraOp.group);

  // VSB Filter & Analog TV Exciter Rack (right side of studio)
  const vsbRack = new THREE.Mesh(
    createRoundedBoxGeometry(2.1, 2.8, 1.15, 0.1),
    mats.darkSteelMat
  );
  vsbRack.position.set(2.6, 0.54, -2.0);
  const vsbScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.72),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b })
  );
  vsbScreen.position.set(2.6, 2.35, -1.4);
  group.add(vsbRack, vsbScreen);

  // Cutaway Walls
  const cutawayWalls = new THREE.Group();
  const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.8, 7.0), wallMat);
  leftW.position.set(-4.45, 2.35, 0);
  const rightW = leftW.clone();
  rightW.position.x = 4.45;
  const frontB = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.1, 0.3), wallMat);
  frontB.position.set(0, 1.0, 3.4);
  const frontG = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.1, 0.12), mats.glassMat);
  frontG.position.set(0, 2.6, 3.4);
  const roof = new THREE.Mesh(
    createRoundedBoxGeometry(9.8, 0.55, 7.8, 0.22),
    mats.roofBlueMat
  );
  roof.position.y = 4.25;
  roof.castShadow = true;
  cutawayWalls.add(leftW, rightW, frontB, frontG, roof);
  group.add(cutawayWalls);

  // Exterior VHF TV Broadcast Mast
  const tvMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.24, 11.4, 10),
    mats.whiteTrimMat
  );
  tvMast.position.set(3.4, 5.7, -2.0);
  tvMast.castShadow = true;
  const batwing1 = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.55, 0.12),
    mats.copperMat
  );
  batwing1.position.set(3.4, 10.2, -2.0);
  const batwing2 = batwing1.clone();
  batwing2.rotation.y = Math.PI / 2;
  batwing2.position.y = 9.4;
  const beaconMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    mats.beaconRedMat.clone()
  );
  beaconMesh.position.set(3.4, 11.6, -2.0);
  group.add(tvMast, batwing1, batwing2, beaconMesh);

  return { group, cutawayWalls, presenter, cameraOp, studioMonitorTex, beaconMesh };
}

/**
 * Stylized street lamp for Signal Valley sidewalks.
 */
export function createStreetLight(mats: ValleyMaterialLibrary): THREE.Group {
  const lamp = new THREE.Group();
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.12, 3.8, 8),
    mats.darkSteelMat
  );
  post.position.y = 1.9;
  post.castShadow = true;
  const arm = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.1, 0.1),
    mats.darkSteelMat
  );
  arm.position.set(0.38, 3.75, 0);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  bulb.position.set(0.75, 3.62, 0);
  lamp.add(post, arm, bulb);
  return lamp;
}

/**
 * Engineering Laboratory building with cutaway interior instruments, animated
 * lab engineer, and DSB-SC balanced modulator bench exciter.
 */
export function createEngineeringLabBuilding(mats: ValleyMaterialLibrary): {
  group: THREE.Group;
  cutawayWalls: THREE.Group;
  engineer: CharacterHandles;
  dsbExciterGroup: THREE.Group;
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

  // Clickable DSB-SC Balanced Modulator Bench Exciter ('tx-lab-dsb')
  const dsbExciterGroup = new THREE.Group();
  const funcGen = new THREE.Mesh(
    createRoundedBoxGeometry(1.4, 0.85, 0.9, 0.08),
    mats.roofAmberMat
  );
  funcGen.position.set(2.3, 1.35, -1.6);
  const labMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.09, 4.6, 8),
    mats.copperMat
  );
  labMast.position.set(3.4, 4.6, -1.6);
  dsbExciterGroup.add(funcGen, labMast);

  const engineer = createToyCharacter({
    shirtColor: 0x0284c7,
    pantsColor: 0x1e293b,
    hatColor: 0x10b981,
    mats,
  });
  engineer.group.position.set(0.5, 0.45, -0.15);
  engineer.group.rotation.y = Math.PI;

  group.add(scopeBody, scopeScreen, specBody, specScreen, dsbExciterGroup, engineer.group);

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

  return { group, cutawayWalls, engineer, dsbExciterGroup };
}

/**
 * Signal Valley terrain surface from `groundHeightAt(x, z)`.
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
