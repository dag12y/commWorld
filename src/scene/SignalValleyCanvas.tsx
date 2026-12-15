import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { evaluateLinkBudget } from '../engine/channel';
import { groundHeightAt } from '../engine/terrain';
import { DISTRICT_CAMERA_PRESETS, useCommStore } from '../store/useCommStore';
import { createValleyMaterials } from './materials';
import {
  CharacterHandles,
  createAmateurRadioStation,
  createAnalogTvStudio,
  createEngineeringLabBuilding,
  createMiniCar,
  createNeighborhoodHouse,
  createPortableRadioProp,
  createRadioStationFacility,
  createReceiverXrayRig,
  createSignalValleyTerrain,
  createStreetLight,
  createToyCharacter,
  tagInteractiveObject,
} from './models';
import {
  createRadiationPatternMesh,
  createWavefrontShellMaterial,
  updateCoverageHeatmapCanvas,
} from './signalVisuals';

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface WaveRingEntry {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  phaseOffset: number;
  txId: string;
}

export const SignalValleyCanvas: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredLabel, setHoveredLabel] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL detection from GPU renderer string (never user agent)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL rendering is unavailable in this browser context.');
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvasEl = renderer.domElement;
    canvasEl.style.display = 'block';
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    container.appendChild(canvasEl);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL context lost. Reload to restore 3D view.');
    };
    canvasEl.addEventListener('webglcontextlost', onContextLost);

    // 2. Scene, Camera, Environment, Fog, Lighting
    const scene = new THREE.Scene();
    const initialTheme = useCommStore.getState().theme;
    const daySky = new THREE.Color(0xd7ecff);
    const nightSky = new THREE.Color(0x0b1324);
    scene.background = initialTheme === 'dark' ? nightSky.clone() : daySky.clone();
    scene.fog = new THREE.FogExp2(
      initialTheme === 'dark' ? 0x0b1324 : 0xd7ecff,
      0.0046
    );

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 420);
    const overview = DISTRICT_CAMERA_PRESETS.overview;
    camera.position.set(...overview.position);

    const controls = new OrbitControls(camera, canvasEl);
    controls.target.set(...overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 3;
    controls.maxDistance = 135;
    controls.maxPolarAngle = Math.PI * 0.475;

    // 3-point lighting rig (warm key + cool hemisphere fill + rim)
    const hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x4d7c0f, 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4de, 1.55);
    sunLight.position.set(48, 68, 38);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.left = -65;
    sunLight.shadow.camera.right = 65;
    sunLight.shadow.camera.top = 65;
    sunLight.shadow.camera.bottom = -65;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 170;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rimLight.position.set(-45, 28, -42);
    scene.add(rimLight);

    // 3. Materials & Terrain
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const mats = createValleyMaterials(maxAniso, isSoftwareGl);
    const terrainMesh = createSignalValleyTerrain(mats);
    scene.add(terrainMesh);

    // 4. Curved Road Loop & Pedestrian Paths
    const roadCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-24, 0.08, -8),
        new THREE.Vector3(-2, 0.08, -11),
        new THREE.Vector3(24, 0.08, -6),
        new THREE.Vector3(28, 0.08, 16),
        new THREE.Vector3(8, 0.08, 29),
        new THREE.Vector3(-18, 0.08, 22),
        new THREE.Vector3(-28, 0.08, 6),
      ],
      true
    );
    // Ribbon road via Extrude / flat Tube flattened on Y
    const roadPoints = roadCurve.getPoints(96);
    const roadWidth = 3.2;
    const roadVerts: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];
    for (let i = 0; i < roadPoints.length; i++) {
      const p = roadPoints[i];
      const next = roadPoints[(i + 1) % roadPoints.length];
      const tang = _v1.subVectors(next, p).normalize();
      const side = _v2.set(-tang.z, 0, tang.x).multiplyScalar(roadWidth / 2);
      const yL = groundHeightAt(p.x - side.x, p.z - side.z) + 0.09;
      const yR = groundHeightAt(p.x + side.x, p.z + side.z) + 0.09;
      roadVerts.push(p.x - side.x, yL, p.z - side.z);
      roadVerts.push(p.x + side.x, yR, p.z + side.z);
      const u = i / (roadPoints.length - 1);
      roadUvs.push(u, 0, u, 1);
      if (i < roadPoints.length - 1) {
        const baseIdx = i * 2;
        roadIndices.push(baseIdx, baseIdx + 1, baseIdx + 2);
        roadIndices.push(baseIdx + 1, baseIdx + 3, baseIdx + 2);
      }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();
    const roadMesh = new THREE.Mesh(roadGeo, mats.roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Park pedestrian plaza circle
    const parkPlaza = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.4, 0.14, 28),
      mats.pathMat
    );
    parkPlaza.position.set(-4, groundHeightAt(-4, 20) + 0.05, 20);
    parkPlaza.receiveShadow = true;
    scene.add(parkPlaza);

    // 5. Districts & Interactive Communication Infrastructure
    const interactives: THREE.Object3D[] = [];

    // A. Radio Broadcasting Station (-26, -18)
    const radioFacility = createRadioStationFacility(mats);
    radioFacility.group.position.set(-26, groundHeightAt(-26, -18), -18);
    tagInteractiveObject(
      radioFacility.group,
      'tx-radio',
      'Signal Valley Broadcast Station (TX)',
      'tx'
    );
    scene.add(radioFacility.group);
    interactives.push(radioFacility.group);

    // B. Residential Neighborhood Houses
    const house1 = createNeighborhoodHouse({
      wallColor: 0xfef3c7,
      roofMat: mats.roofRedMat,
      hasRooftopAntenna: true,
      mats,
    });
    house1.group.position.set(-4, groundHeightAt(-4, -20), -20);
    scene.add(house1.group);

    const house2 = createNeighborhoodHouse({
      wallColor: 0xdbeafe,
      roofMat: mats.roofBlueMat,
      hasRooftopAntenna: true,
      hasInterior: true,
      mats,
    });
    house2.group.position.set(10, groundHeightAt(10, -22), -22);
    tagInteractiveObject(house2.group, 'rx-home', 'Maple Street Home Receiver (RX)', 'rx');
    if (house2.tvGroup) {
      tagInteractiveObject(house2.tvGroup, 'rx-tv', 'Living Room Analog TV (VSB Receiver)', 'rx');
    }
    scene.add(house2.group);
    interactives.push(house2.group);

    const house3 = createNeighborhoodHouse({
      wallColor: 0xdcfce7,
      roofMat: mats.roofAmberMat,
      hasRooftopAntenna: true,
      mats,
    });
    house3.group.position.set(22, groundHeightAt(22, -14), -14);
    house3.group.rotation.y = -0.35;
    scene.add(house3.group);

    // Moving Car with Car Radio
    const car = createMiniCar(0xef4444, mats);
    tagInteractiveObject(car.group, 'rx-car', 'Valley Cruiser Car Radio (RX)', 'rx');
    scene.add(car.group);
    interactives.push(car.group);

    // C. Community Park Portable Radio + Benches + People
    const parkRadio = createPortableRadioProp(0xf59e0b, mats);
    parkRadio.group.position.set(-4, groundHeightAt(-4, 20), 20);
    tagInteractiveObject(
      parkRadio.group,
      'rx-park',
      'Park Portable Radio (RX — Movable)',
      'rx'
    );
    scene.add(parkRadio.group);
    interactives.push(parkRadio.group);

    // Park benches
    for (let b = 0; b < 3; b++) {
      const ang = (b * Math.PI * 2) / 3 + 0.4;
      const bx = -4 + Math.cos(ang) * 5.8;
      const bz = 20 + Math.sin(ang) * 5.8;
      const benchGroup = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.7), mats.woodMat);
      seat.position.y = 0.52;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.5, 0.12), mats.woodMat);
      back.position.set(0, 0.85, -0.3);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.65), mats.darkSteelMat);
      legL.position.set(-0.85, 0.26, 0);
      const legR = legL.clone();
      legR.position.x = 0.85;
      benchGroup.add(seat, back, legL, legR);
      benchGroup.position.set(bx, groundHeightAt(bx, bz), bz);
      benchGroup.lookAt(-4, groundHeightAt(-4, 20), 20);
      scene.add(benchGroup);
    }

    // D. Mountain & Rural Cabin Receiver (43, -10) behind East Mountain Peak
    const ruralCabin = createNeighborhoodHouse({
      wallColor: 0xfde68a,
      roofMat: mats.woodMat,
      hasRooftopAntenna: true,
      mats,
    });
    ruralCabin.group.scale.setScalar(0.85);
    ruralCabin.group.position.set(43, groundHeightAt(43, -10), -10);
    ruralCabin.group.rotation.y = -0.7;
    tagInteractiveObject(
      ruralCabin.group,
      'rx-mountain',
      'Mountain Cabin Remote Receiver (RX)',
      'rx'
    );
    scene.add(ruralCabin.group);
    interactives.push(ruralCabin.group);

    // E. Amateur Radio HF Station (-34, 26) & Remote Amateur Operator (24, 34)
    const amateurStation = createAmateurRadioStation(mats);
    amateurStation.group.position.set(-34, groundHeightAt(-34, 26), 26);
    tagInteractiveObject(
      amateurStation.group,
      'tx-amateur',
      'Amateur Radio HF Station (SSB TX)',
      'tx'
    );
    scene.add(amateurStation.group);
    interactives.push(amateurStation.group);

    const remoteAmateurGroup = new THREE.Group();
    const remoteAmateurOp = createToyCharacter({
      shirtColor: 0x0ea5e9,
      pantsColor: 0x1e293b,
      hatColor: 0x059669,
      hasHeadphones: true,
      holdingItem: 'radio',
      mats,
    });
    const remoteWhip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.04, 3.0, 8),
      mats.brushedAlumMat
    );
    remoteWhip.position.set(0.75, 1.5, -0.35);
    const amateurRxRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.12, 24),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      })
    );
    amateurRxRing.rotation.x = -Math.PI / 2;
    amateurRxRing.position.y = 0.06;
    remoteAmateurGroup.add(remoteAmateurOp.group, remoteWhip, amateurRxRing);
    remoteAmateurGroup.position.set(24, groundHeightAt(24, 34), 34);
    tagInteractiveObject(
      remoteAmateurGroup,
      'rx-amateur',
      'Remote Amateur Radio Operator (SSB RX — Movable)',
      'rx'
    );
    scene.add(remoteAmateurGroup);
    interactives.push(remoteAmateurGroup);

    // F. Analog TV Broadcast Studio (32, 24)
    const tvStudio = createAnalogTvStudio(mats);
    tvStudio.group.position.set(32, groundHeightAt(32, 24), 24);
    tagInteractiveObject(
      tvStudio.group,
      'tx-tv',
      'Analog TV Broadcast Studio (VSB TX)',
      'tx'
    );
    scene.add(tvStudio.group);
    interactives.push(tvStudio.group);

    // G. Two-Way Radio Handheld Pair (-14, 24) & (-6, 30)
    const twowayTxChar = createToyCharacter({
      shirtColor: 0xec4899,
      pantsColor: 0x1e293b,
      hatColor: 0x0f172a,
      holdingItem: 'radio',
      mats,
    });
    twowayTxChar.group.position.set(-14, groundHeightAt(-14, 24), 24);
    twowayTxChar.group.rotation.y = 0.6;
    tagInteractiveObject(
      twowayTxChar.group,
      'tx-twoway',
      'Two-Way Transceiver A (FM/PM TX)',
      'tx'
    );
    scene.add(twowayTxChar.group);
    interactives.push(twowayTxChar.group);

    const twowayRxChar = createToyCharacter({
      shirtColor: 0x6366f1,
      pantsColor: 0x334155,
      hatColor: 0x0ea5e9,
      holdingItem: 'radio',
      mats,
    });
    const twowayRxRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 24),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      })
    );
    twowayRxRing.rotation.x = -Math.PI / 2;
    twowayRxRing.position.y = 0.06;
    twowayRxChar.group.add(twowayRxRing);
    twowayRxChar.group.position.set(-6, groundHeightAt(-6, 30), 30);
    twowayRxChar.group.rotation.y = -2.2;
    tagInteractiveObject(
      twowayRxChar.group,
      'rx-twoway',
      'Two-Way Transceiver B (RX — Movable)',
      'rx'
    );
    scene.add(twowayRxChar.group);
    interactives.push(twowayRxChar.group);

    // H. Engineering Laboratory (-16, 6) with DSB-SC Exciter ('tx-lab-dsb')
    const engLab = createEngineeringLabBuilding(mats);
    engLab.group.position.set(-16, groundHeightAt(-16, 6), 6);
    tagInteractiveObject(
      engLab.group,
      'engineering_lab',
      'Engineering Laboratory (Instruments & Circuits)',
      'building'
    );
    tagInteractiveObject(
      engLab.dsbExciterGroup,
      'tx-lab-dsb',
      'Analog Lab DSB-SC Bench Exciter (TX)',
      'tx'
    );
    scene.add(engLab.group);
    interactives.push(engLab.group);

    // Cozy Valley Streetlights along road curves
    const streetLampCoords: [number, number, number][] = [
      [-12, -12, 0.2],
      [6, -13, 0.0],
      [21, -7, -0.5],
      [14, 24, 2.4],
      [-20, 18, 1.2],
    ];
    for (const [lx, lz, rot] of streetLampCoords) {
      const lamp = createStreetLight(mats);
      lamp.position.set(lx, groundHeightAt(lx, lz), lz);
      lamp.rotation.y = rot;
      scene.add(lamp);
    }

    // 6. Living Animated Toy Citizens (walkers, park listeners, neighborhood residents)
    interface AnimatedCitizen {
      handles: CharacterHandles;
      mode: 'walk_circle' | 'idle_talk' | 'listen_radio' | 'sit';
      centerX: number;
      centerZ: number;
      radius: number;
      speed: number;
      phase: number;
    }

    const citizens: AnimatedCitizen[] = [];
    const citizenSpecs: Array<{
      shirt: number;
      pants: number;
      mode: AnimatedCitizen['mode'];
      cx: number;
      cz: number;
      r: number;
      spd: number;
      phase: number;
      holding?: 'radio' | 'phone' | 'none';
      hat?: number;
    }> = [
      { shirt: 0xef4444, pants: 0x1e3a8a, mode: 'walk_circle', cx: -4, cz: 20, r: 4.6, spd: 0.48, phase: 0, hat: 0xf59e0b },
      { shirt: 0x10b981, pants: 0x334155, mode: 'walk_circle', cx: -4, cz: 20, r: 5.1, spd: -0.42, phase: 2.2 },
      { shirt: 0xf59e0b, pants: 0x1e293b, mode: 'listen_radio', cx: -2.4, cz: 21.0, r: 0, spd: 0, phase: 0.5, holding: 'radio' },
      { shirt: 0x3b82f6, pants: 0x1e293b, mode: 'listen_radio', cx: -5.6, cz: 21.2, r: 0, spd: 0, phase: 1.7, hat: 0xef4444 },
      { shirt: 0xa855f7, pants: 0x334155, mode: 'listen_radio', cx: -4.2, cz: 18.2, r: 0, spd: 0, phase: 2.8 },
      { shirt: 0xec4899, pants: 0x312e81, mode: 'idle_talk', cx: 3.5, cz: -16.5, r: 0, spd: 0, phase: 1.1 },
      { shirt: 0x06b6d4, pants: 0x1e293b, mode: 'idle_talk', cx: 4.8, cz: -16.2, r: 0, spd: 0, phase: 3.8 },
      { shirt: 0x84cc16, pants: 0x1f2937, mode: 'idle_talk', cx: -14.5, cz: 11, r: 0, spd: 0, phase: 2.0 },
    ];

    for (const sp of citizenSpecs) {
      const ch = createToyCharacter({
        shirtColor: sp.shirt,
        pantsColor: sp.pants,
        hatColor: sp.hat,
        holdingItem: sp.holding ?? 'none',
        mats,
      });
      ch.group.position.set(sp.cx, groundHeightAt(sp.cx, sp.cz), sp.cz);
      scene.add(ch.group);
      citizens.push({
        handles: ch,
        mode: sp.mode,
        centerX: sp.cx,
        centerZ: sp.cz,
        radius: sp.r,
        speed: sp.spd,
        phase: sp.phase,
      });
    }

    // 7. Instanced Trees (>45) & Bushes (>40) for high performance
    const treePositions: Array<{ x: number; z: number; scale: number; rot: number }> = [];
    for (let i = 0; i < 64; i++) {
      const angle = i * 2.39996; // Golden angle scatter
      const rad = 14 + ((i * 7.3) % 52);
      const tx = Math.cos(angle) * rad;
      const tz = Math.sin(angle) * rad;
      // Avoid placing trees directly on buildings or central park plaza
      const nearStation = Math.hypot(tx + 26, tz + 18) < 9;
      const nearPlaza = Math.hypot(tx + 4, tz - 20) < 8.5;
      const nearLab = Math.hypot(tx + 16, tz - 6) < 7.5;
      const nearAmateur = Math.hypot(tx + 34, tz - 26) < 7.5;
      const nearTvStudio = Math.hypot(tx - 32, tz - 24) < 8.5;
      const nearRemoteAmateur = Math.hypot(tx - 24, tz - 34) < 5;
      const nearHouses = Math.hypot(tx - 6, tz + 19) < 15;
      if (
        nearStation ||
        nearPlaza ||
        nearLab ||
        nearAmateur ||
        nearTvStudio ||
        nearRemoteAmateur ||
        nearHouses
      ) {
        continue;
      }
      treePositions.push({
        x: tx,
        z: tz,
        scale: 0.85 + ((i * 17) % 10) * 0.035,
        rot: (i * 1.1) % (Math.PI * 2),
      });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.0, 8);
    trunkGeo.translate(0, 1.0, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.9 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    trunkInst.castShadow = !isSoftwareGl;

    const canopyGeo = new THREE.ConeGeometry(1.45, 3.2, 8);
    canopyGeo.translate(0, 3.2, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x3f9c4b, roughness: 0.78 });
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
    canopyInst.castShadow = !isSoftwareGl;

    treePositions.forEach((tp, idx) => {
      const y = groundHeightAt(tp.x, tp.z);
      _dummy.position.set(tp.x, y, tp.z);
      _dummy.rotation.set(0, tp.rot, 0);
      _dummy.scale.setScalar(tp.scale);
      _dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, _dummy.matrix);
      canopyInst.setMatrixAt(idx, _dummy.matrix);
      _color.setHSL(0.32 + (idx % 5) * 0.015, 0.52, 0.38 + (idx % 3) * 0.04);
      canopyInst.setColorAt(idx, _color);
    });
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    scene.add(trunkInst, canopyInst);

    // Instanced colorful flower bushes (>35)
    const bushGeo = new THREE.DodecahedronGeometry(0.55, 1);
    bushGeo.translate(0, 0.4, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const bushCount = 42;
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    const bushPalette = [0xf43f5e, 0xf59e0b, 0x3b82f6, 0xec4899, 0x22c55e];
    for (let i = 0; i < bushCount; i++) {
      const ang = (i / bushCount) * Math.PI * 2;
      const ringR = i < 16 ? 7.6 : 12 + (i % 7) * 5;
      const bx = (i < 16 ? -4 : 0) + Math.cos(ang) * ringR;
      const bz = (i < 16 ? 20 : 0) + Math.sin(ang) * ringR;
      _dummy.position.set(bx, groundHeightAt(bx, bz), bz);
      _dummy.scale.setScalar(0.85 + (i % 4) * 0.12);
      _dummy.rotation.set(0, i, 0);
      _dummy.updateMatrix();
      bushInst.setMatrixAt(i, _dummy.matrix);
      _color.setHex(bushPalette[i % bushPalette.length]);
      bushInst.setColorAt(i, _color);
    }
    bushInst.computeBoundingSphere();
    scene.add(bushInst);

    // Fluffy stylized drifting clouds
    const clouds: THREE.Group[] = [];
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
    });
    for (let c = 0; c < 6; c++) {
      const cg = new THREE.Group();
      for (let p = 0; p < 4; p++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(2.0 + (p % 2) * 0.9, 12, 10),
          cloudMat
        );
        puff.position.set((p - 1.5) * 1.9, (p % 2) * 0.55, (p % 3) * 0.5);
        puff.scale.y = 0.65;
        cg.add(puff);
      }
      cg.position.set(-55 + c * 22, 34 + (c % 3) * 3.5, -42 + (c % 4) * 24);
      scene.add(cg);
      clouds.push(cg);
    }

    // 8. Signal Propagation Visuals (Wavefronts, Radiation Patterns, Coverage Heatmap, LOS Ray, Selection Ring)
    const waveShellGeo = new THREE.SphereGeometry(1, 28, 18);
    const waveRings: WaveRingEntry[] = [];
    const txWaveColors: Record<string, number> = {
      'tx-radio': 0x0ea5e9,
      'tx-lab-dsb': 0x10b981,
      'tx-amateur': 0x8b5cf6,
      'tx-tv': 0xf59e0b,
      'tx-twoway': 0xec4899,
    };

    for (const txId of ['tx-radio', 'tx-lab-dsb', 'tx-amateur', 'tx-tv', 'tx-twoway']) {
      for (let r = 0; r < 3; r++) {
        const mat = createWavefrontShellMaterial(txWaveColors[txId]);
        const mesh = new THREE.Mesh(waveShellGeo, mat);
        mesh.renderOrder = 2;
        scene.add(mesh);
        waveRings.push({ mesh, mat, phaseOffset: r / 3, txId });
      }
    }

    const radPatternMesh = createRadiationPatternMesh(false);
    scene.add(radPatternMesh);

    // Ground Coverage Heatmap Canvas Plane
    const heatmapCanvas = document.createElement('canvas');
    heatmapCanvas.width = 48;
    heatmapCanvas.height = 48;
    const heatmapTex = new THREE.CanvasTexture(heatmapCanvas);
    heatmapTex.colorSpace = THREE.SRGBColorSpace;
    const heatmapGeo = new THREE.PlaneGeometry(136, 136, 36, 36);
    heatmapGeo.rotateX(-Math.PI / 2);
    // Drape heatmap subtly above terrain
    const hmPos = heatmapGeo.attributes.position;
    for (let i = 0; i < hmPos.count; i++) {
      hmPos.setY(i, groundHeightAt(hmPos.getX(i), hmPos.getZ(i)) + 0.25);
    }
    heatmapGeo.computeVertexNormals();
    const heatmapMesh = new THREE.Mesh(
      heatmapGeo,
      new THREE.MeshBasicMaterial({
        map: heatmapTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    heatmapMesh.visible = false;
    heatmapMesh.renderOrder = 1;
    scene.add(heatmapMesh);

    // Active Link Line-of-Sight Ray + Obstruction Marker
    const losLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0, 1, 0),
    ]);
    const losLineMat = new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.9 });
    const losLine = new THREE.Line(losLineGeo, losLineMat);
    scene.add(losLine);

    const obstructionMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshBasicMaterial({ color: 0xef4444, wireframe: true })
    );
    obstructionMarker.visible = false;
    scene.add(obstructionMarker);

    // Outdoor Signal Flow Packets traveling from active TX to active RX
    const outdoorPackets: Array<{ mesh: THREE.Mesh; phase: number }> = [];
    const outPacketGeo = new THREE.SphereGeometry(0.28, 10, 10);
    for (let i = 0; i < 8; i++) {
      const pm = new THREE.Mesh(
        outPacketGeo,
        new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
      );
      scene.add(pm);
      outdoorPackets.push({ mesh: pm, phase: i / 8 });
    }

    // 10-Stage Interactive Receiver X-Ray Exploded Architecture Rig
    const rxXrayRig = createReceiverXrayRig(mats);
    scene.add(rxXrayRig.group);
    interactives.push(rxXrayRig.group);

    // Distance Measurement Line & Markers
    const measureLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const measureLine = new THREE.Line(
      measureLineGeo,
      new THREE.LineBasicMaterial({ color: 0xf59e0b })
    );
    measureLine.visible = false;
    const measurePinA = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 1.4, 12),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 })
    );
    measurePinA.rotation.x = Math.PI;
    measurePinA.visible = false;
    const measurePinB = measurePinA.clone();
    scene.add(measureLine, measurePinA, measurePinB);

    // Selection Highlight Ring
    const selectionHalo = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 2.0, 32),
      new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    selectionHalo.rotation.x = -Math.PI / 2;
    scene.add(selectionHalo);

    // Pre-compile shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 9. Camera Preset Interpolation & Pointer Interaction
    let activeCamAnim: {
      pos: THREE.Vector3;
      target: THREE.Vector3;
    } | null = null;
    let lastCamRequest: ReturnType<typeof useCommStore.getState>['cameraPresetRequest'] = null;

    const cancelCamAnim = () => {
      activeCamAnim = null;
    };
    controls.addEventListener('start', cancelCamAnim);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    let pointerDownXY: [number, number] | null = null;
    let draggingRxId: string | null = null;
    let lastHoverCheck = 0;

    const updateNdc = (ev: PointerEvent) => {
      const rect = canvasEl.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownXY = [ev.clientX, ev.clientY];
      updateNdc(ev);
      const state = useCommStore.getState();

      if (state.activeTool === 'move_receiver') {
        raycaster.setFromCamera(pointerNdc, camera);
        raycaster.layers.set(1);
        const hits = raycaster.intersectObjects(interactives, true);
        if (hits.length > 0 && hits[0].object.userData.interactKind === 'rx') {
          const rxId = hits[0].object.userData.interactId as string;
          const rxObj = state.receivers.find((r) => r.id === rxId);
          if (rxObj?.movable) {
            draggingRxId = rxId;
            controls.enabled = false;
            state.selectObject(rxId);
          }
        }
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      updateNdc(ev);
      const state = useCommStore.getState();

      if (draggingRxId) {
        raycaster.setFromCamera(pointerNdc, camera);
        const hitPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
          state.moveReceiverPosition(draggingRxId, {
            x: hitPt.x,
            y: groundHeightAt(hitPt.x, hitPt.z),
            z: hitPt.z,
          });
        }
        return;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 55) return;
      lastHoverCheck = now;

      raycaster.setFromCamera(pointerNdc, camera);
      raycaster.layers.set(1);
      const hits = raycaster.intersectObjects(interactives, true);
      if (hits.length > 0) {
        const label = hits[0].object.userData.interactLabel as string | undefined;
        if (label) {
          canvasEl.style.cursor =
            state.activeTool === 'move_receiver' ? 'grab' : 'pointer';
          setHoveredLabel({ text: label, x: ev.clientX, y: ev.clientY });
          return;
        }
      }
      canvasEl.style.cursor = state.activeTool === 'measure' ? 'crosshair' : 'default';
      setHoveredLabel(null);
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (draggingRxId) {
        draggingRxId = null;
        controls.enabled = true;
        return;
      }

      if (!pointerDownXY) return;
      const moved = Math.hypot(
        ev.clientX - pointerDownXY[0],
        ev.clientY - pointerDownXY[1]
      );
      pointerDownXY = null;
      if (moved > 6) return;

      updateNdc(ev);
      const state = useCommStore.getState();

      if (state.activeTool === 'measure') {
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObject(terrainMesh, false);
        if (hits.length > 0) {
          const p = hits[0].point;
          state.addMeasurePoint({ x: p.x, y: p.y, z: p.z });
        }
        return;
      }

      raycaster.setFromCamera(pointerNdc, camera);
      raycaster.layers.set(1);
      const hits = raycaster.intersectObjects(interactives, true);
      if (hits.length > 0) {
        const id = hits[0].object.userData.interactId as string | undefined;
        if (id) {
          state.selectObject(id);
        }
      } else if (state.activeTool === 'move_receiver') {
        // Clicking ground while Move Receiver tool is active teleports movable selected receiver
        const rx = state.receivers.find((r) => r.id === state.selectedRxId);
        if (rx?.movable) {
          raycaster.setFromCamera(pointerNdc, camera);
          const hitsGround = raycaster.intersectObject(terrainMesh, false);
          if (hitsGround.length > 0) {
            const pt = hitsGround[0].point;
            state.moveReceiverPosition(rx.id, { x: pt.x, y: pt.y, z: pt.z });
          }
        }
      }
    };

    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerup', onPointerUp);

    // 10. Resize handler + ResizeObserver
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    // Track last heatmap & VSB signature so we only recompute when Tx/env changes
    let lastHeatmapSig = '';
    let lastVsbResultRef: unknown = null;
    let carProgress = 0.25;
    let lastCarStoreSync = 0;
    let lastTheme: string = initialTheme;
    let lastQuality: string = useCommStore.getState().graphicsQuality;

    // 11. Main Animation Loop with Software-WebGL Pacing
    const startTime = performance.now();
    let lastFrameTime = startTime;
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.25, (now - lastFrameTime) / 1000);
      const elapsed = (now - startTime) / 1000;
      lastFrameTime = now;
      const state = useCommStore.getState();

      // Sync theme background & fog
      if (state.theme !== lastTheme) {
        lastTheme = state.theme;
        const targetSky = state.theme === 'dark' ? nightSky : daySky;
        scene.background = targetSky.clone();
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.copy(targetSky);
        }
        hemiLight.intensity = state.theme === 'dark' ? 0.35 : 0.72;
        sunLight.intensity = state.theme === 'dark' ? 0.85 : 1.55;
      }

      // Sync graphics quality
      if (state.graphicsQuality !== lastQuality) {
        lastQuality = state.graphicsQuality;
        if (!isSoftwareGl) {
          const pr =
            state.graphicsQuality === 'low'
              ? 1
              : state.graphicsQuality === 'medium'
                ? Math.min(window.devicePixelRatio, 1.5)
                : Math.min(window.devicePixelRatio, 2);
          renderer.setPixelRatio(pr);
          renderer.shadowMap.enabled = state.graphicsQuality !== 'low';
        }
      }

      // Smooth damped camera preset transitions
      if (state.cameraPresetRequest && state.cameraPresetRequest !== lastCamRequest) {
        lastCamRequest = state.cameraPresetRequest;
        activeCamAnim = {
          pos: new THREE.Vector3(...state.cameraPresetRequest.position),
          target: new THREE.Vector3(...state.cameraPresetRequest.target),
        };
      }
      if (activeCamAnim && !state.followSignalPaused) {
        const k = 5.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, activeCamAnim.pos.x, k, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, activeCamAnim.pos.y, k, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, activeCamAnim.pos.z, k, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, activeCamAnim.target.x, k, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, activeCamAnim.target.y, k, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, activeCamAnim.target.z, k, dt);

        if (
          camera.position.distanceTo(activeCamAnim.pos) < 0.05 &&
          controls.target.distanceTo(activeCamAnim.target) < 0.05
        ) {
          camera.position.copy(activeCamAnim.pos);
          controls.target.copy(activeCamAnim.target);
          activeCamAnim = null;
        }
      }
      controls.update();

      // X-Ray & Enterable Room Cutaway Toggles
      const isXray = state.simMode === 'xray';
      const inStationRoom =
        state.activeRoom === 'studio_reception' ||
        state.activeRoom === 'studio_booth' ||
        state.activeRoom === 'control_room' ||
        state.activeRoom === 'tx_room';
      radioFacility.cutawayWalls.visible = !isXray && !inStationRoom;
      house2.cutawayShell.visible = !isXray && state.activeRoom !== 'living_room';
      engLab.cutawayWalls.visible = !isXray && state.activeRoom !== 'eng_lab';
      amateurStation.cutawayWalls.visible = !isXray && state.activeRoom !== 'amateur_station';
      tvStudio.cutawayWalls.visible = !isXray && state.activeRoom !== 'tv_studio';

      // Sync live VSB TV textures (Studio Source Monitor & Living Room Recovered TV)
      if (state.vsbVideoResult !== lastVsbResultRef) {
        lastVsbResultRef = state.vsbVideoResult;
        if (house2.tvScreenTexture) {
          const dst = house2.tvScreenTexture.image.data as Uint8Array;
          dst.set(state.vsbVideoResult.recoveredRgba);
          house2.tvScreenTexture.needsUpdate = true;
        }
        const stDst = tvStudio.studioMonitorTex.image.data as Uint8Array;
        stDst.set(state.vsbVideoResult.sourceRgba);
        tvStudio.studioMonitorTex.needsUpdate = true;
      }

      // Animate Radio Presenter, Audio Engineer, ON AIR sign, VU Bars, and Interior Cable Pulses
      const radioTx = state.transmitters.find((t) => t.id === 'tx-radio');
      const stationActive = Boolean(radioTx?.enabled);
      radioFacility.onAirSignMat.emissiveIntensity = stationActive
        ? state.micRecordingActive
          ? 1.5 + 1.0 * Math.sin(elapsed * 8)
          : 1.45
        : 0.08;

      if (stationActive || state.micRecordingActive) {
        radioFacility.presenter.headGroup.rotation.y = Math.sin(elapsed * 2.2) * 0.22;
        radioFacility.presenter.leftArm.rotation.x = -0.35 + Math.sin(elapsed * 4.5) * 0.25;
        radioFacility.presenter.rightArm.rotation.x = -0.45 + Math.cos(elapsed * 3.8) * 0.22;
        radioFacility.engineer.headGroup.rotation.y = Math.cos(elapsed * 1.6) * 0.18;
        radioFacility.engineer.rightArm.rotation.x = -0.5 + Math.sin(elapsed * 3.2) * 0.15;
        (radioFacility.beaconMesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
          0.6 + 1.2 * Math.max(0, Math.sin(elapsed * 4));
      } else {
        (radioFacility.beaconMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.05;
      }

      // Studio VU meter animation
      const activeBars = stationActive
        ? Math.floor(2 + 4 * Math.abs(Math.sin(elapsed * 5.2)))
        : 0;
      radioFacility.vuBars.forEach((bar, bIdx) => {
        (bar.material as THREE.MeshStandardMaterial).emissiveIntensity =
          bIdx < activeBars ? 1.1 : 0.1;
      });

      // Flowing interior coax cable pulses (studio mic -> mixer -> tx rack -> tower)
      for (const cp of radioFacility.cablePulses) {
        cp.mesh.visible = stationActive && state.signalViz.visible;
        if (cp.mesh.visible) {
          const u = (elapsed * 0.28 * state.signalViz.speed + cp.tOffset) % 1;
          radioFacility.cablePath.getPointAt(u, cp.mesh.position);
        }
      }

      // Animate Moving Car along road & sync its receiver coordinates with the store
      carProgress = (carProgress + dt * 0.018) % 1;
      const carPt = roadCurve.getPointAt(carProgress);
      const carAhead = roadCurve.getPointAt((carProgress + 0.01) % 1);
      const carY = groundHeightAt(carPt.x, carPt.z);
      car.group.position.set(carPt.x, carY, carPt.z);
      car.group.lookAt(carAhead.x, groundHeightAt(carAhead.x, carAhead.z), carAhead.z);
      for (const w of car.wheels) {
        w.rotation.x += dt * 4.2;
      }
      // Keep car receiver position updated in store
      const carRx = state.receivers.find((r) => r.id === 'rx-car');
      if (carRx) {
        carRx.position.x = carPt.x;
        carRx.position.y = carY;
        carRx.position.z = carPt.z;
        if (state.selectedRxId === 'rx-car' && elapsed - lastCarStoreSync > 0.25) {
          lastCarStoreSync = elapsed;
          state.moveReceiverPosition('rx-car', { x: carPt.x, y: carY, z: carPt.z });
        }
      }

      // Sync movable receiver props to store positions
      const parkRx = state.receivers.find((r) => r.id === 'rx-park');
      if (parkRx) {
        parkRadio.group.position.set(
          parkRx.position.x,
          groundHeightAt(parkRx.position.x, parkRx.position.z),
          parkRx.position.z
        );
      }
      const amateurRx = state.receivers.find((r) => r.id === 'rx-amateur');
      if (amateurRx) {
        remoteAmateurGroup.position.set(
          amateurRx.position.x,
          groundHeightAt(amateurRx.position.x, amateurRx.position.z),
          amateurRx.position.z
        );
      }
      const twowayRx = state.receivers.find((r) => r.id === 'rx-twoway');
      if (twowayRx) {
        twowayRxChar.group.position.set(
          twowayRx.position.x,
          groundHeightAt(twowayRx.position.x, twowayRx.position.z),
          twowayRx.position.z
        );
      }

      // Animate Amateur Station, TV Studio, Lab Engineer, & Two-Way Operators
      const amateurTx = state.transmitters.find((t) => t.id === 'tx-amateur');
      amateurStation.operator.headGroup.rotation.y = Math.sin(elapsed * 1.8) * 0.2;
      (amateurStation.beaconMesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
        amateurTx?.enabled ? 0.6 + 0.9 * Math.abs(Math.sin(elapsed * 3.5)) : 0.05;

      const tvTx = state.transmitters.find((t) => t.id === 'tx-tv');
      tvStudio.presenter.headGroup.rotation.y = Math.sin(elapsed * 2.0) * 0.18;
      tvStudio.presenter.rightArm.rotation.x = -0.3 + Math.sin(elapsed * 3.4) * 0.16;
      tvStudio.cameraOp.headGroup.rotation.x = Math.sin(elapsed * 1.4) * 0.08;
      (tvStudio.beaconMesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
        tvTx?.enabled ? 0.7 + 1.1 * Math.max(0, Math.sin(elapsed * 4.2)) : 0.05;

      engLab.engineer.headGroup.rotation.y = Math.cos(elapsed * 1.5) * 0.22;
      twowayTxChar.headGroup.rotation.y = Math.sin(elapsed * 2.2) * 0.16;
      twowayRxChar.headGroup.rotation.y = -Math.sin(elapsed * 2.2) * 0.16;

      // Animate Citizens (walking, gesturing, talking)
      for (const c of citizens) {
        if (c.mode === 'walk_circle') {
          const ang = elapsed * c.speed + c.phase;
          const x = c.centerX + Math.cos(ang) * c.radius;
          const z = c.centerZ + Math.sin(ang) * c.radius;
          const y = groundHeightAt(x, z);
          c.handles.group.position.set(x, y, z);
          const dirSign = c.speed >= 0 ? 1 : -1;
          c.handles.group.rotation.y = -ang + (dirSign > 0 ? 0 : Math.PI);
          const stride = Math.sin(elapsed * 6.5 + c.phase) * 0.45;
          c.handles.leftLeg.rotation.x = stride;
          c.handles.rightLeg.rotation.x = -stride;
          c.handles.leftArm.rotation.x = -stride * 0.7;
          c.handles.rightArm.rotation.x = stride * 0.7;
        } else if (c.mode === 'idle_talk') {
          c.handles.headGroup.rotation.y = Math.sin(elapsed * 1.4 + c.phase) * 0.25;
          c.handles.rightArm.rotation.x = -0.3 + Math.sin(elapsed * 3.1 + c.phase) * 0.25;
        } else if (c.mode === 'listen_radio') {
          c.handles.headGroup.rotation.z = Math.sin(elapsed * 2.5) * 0.08;
        }
      }

      // Animate Drifting Clouds
      for (let i = 0; i < clouds.length; i++) {
        clouds[i].position.x += dt * (0.65 + (i % 3) * 0.2);
        if (clouds[i].position.x > 85) clouds[i].position.x = -85;
      }

      // Update Signal Propagation Wavefronts
      const viz = state.signalViz;
      for (const wr of waveRings) {
        const tx = state.transmitters.find((t) => t.id === wr.txId);
        const active = viz.visible && Boolean(tx?.enabled);
        wr.mesh.visible = active;
        if (!active || !tx) continue;

        const phase = (elapsed * 0.32 * viz.speed + wr.phaseOffset) % 1;
        const maxRadius =
          tx.id === 'tx-radio'
            ? 44
            : tx.id === 'tx-tv'
              ? 38
              : tx.id === 'tx-amateur'
                ? 30
                : tx.id === 'tx-lab-dsb'
                  ? 18
                  : 12;
        const r = 1.6 + phase * maxRadius;
        const tipY = tx.position.y + Math.min(18, tx.antennaHeightM * 0.36);
        wr.mesh.position.set(tx.position.x, tipY, tx.position.z);
        wr.mesh.scale.set(r, r * 0.45, r);
        wr.mat.uniforms.uTime.value = elapsed;
        wr.mat.uniforms.uPhase.value = phase;
        wr.mat.uniforms.uIntensity.value = viz.intensity;
      }

      // Update Radiation Pattern Lobe Mesh for active transmitter
      const activeTx =
        state.transmitters.find((t) => t.id === state.selectedTxId) ?? state.transmitters[0];
      const showPat = viz.visible && viz.showRadiationPattern && Boolean(activeTx?.enabled);
      radPatternMesh.visible = showPat;
      if (showPat && activeTx) {
        radPatternMesh.position.set(
          activeTx.position.x,
          activeTx.position.y + Math.min(18, activeTx.antennaHeightM * 0.36),
          activeTx.position.z
        );
        radPatternMesh.rotation.y = activeTx.directional
          ? (-activeTx.azimuthDeg * Math.PI) / 180 + Math.PI / 2
          : elapsed * 0.2;
      }

      // Update Coverage Heatmap only when toggled on and parameters change
      heatmapMesh.visible = viz.showCoverageHeatmap;
      if (viz.showCoverageHeatmap) {
        const activeRx =
          state.receivers.find((r) => r.id === state.selectedRxId) ?? state.receivers[0];
        const sig = `${activeTx.id}|${activeTx.enabled}|${activeTx.carrierFreqMHz}|${activeTx.powerWatts}|${activeTx.antennaGainDBi}|${activeTx.modulation}|${state.channelEnv.obstaclesEnabled}|${state.channelEnv.extraNoiseDB}`;
        if (sig !== lastHeatmapSig) {
          lastHeatmapSig = sig;
          updateCoverageHeatmapCanvas(heatmapCanvas, activeTx, activeRx, state.channelEnv);
          heatmapTex.needsUpdate = true;
        }
      }

      // Update Receiver Status Rings & Active LOS Link Ray
      const activeRx =
        state.receivers.find((r) => r.id === state.selectedRxId) ?? state.receivers[0];
      const activeLink = evaluateLinkBudget(activeTx, activeRx, state.channelEnv);

      const statusHex = (st: string) =>
        st === 'clear'
          ? 0x10b981
          : st === 'noisy'
            ? 0xf59e0b
            : st === 'weak'
              ? 0xf97316
              : 0xef4444;

      if (parkRx) {
        const pLink = evaluateLinkBudget(activeTx, parkRx, state.channelEnv);
        (parkRadio.statusRing.material as THREE.MeshBasicMaterial).color.setHex(
          statusHex(pLink.status)
        );
      }
      if (amateurRx) {
        const amTx = state.transmitters.find((t) => t.id === 'tx-amateur') ?? activeTx;
        const amLink = evaluateLinkBudget(amTx, amateurRx, state.channelEnv);
        (amateurRxRing.material as THREE.MeshBasicMaterial).color.setHex(
          statusHex(amLink.status)
        );
      }
      if (twowayRx) {
        const twTx = state.transmitters.find((t) => t.id === 'tx-twoway') ?? activeTx;
        const twLink = evaluateLinkBudget(twTx, twowayRx, state.channelEnv);
        (twowayRxRing.material as THREE.MeshBasicMaterial).color.setHex(
          statusHex(twLink.status)
        );
      }

      // Active LOS ray
      losLine.visible = viz.showLosRay && activeTx.enabled;
      obstructionMarker.visible =
        viz.showLosRay && activeTx.enabled && !activeLink.lineOfSightClear;
      if (losLine.visible) {
        const txTip = _v1.set(
          activeTx.position.x,
          activeTx.position.y + activeTx.antennaHeightM * 0.36,
          activeTx.position.z
        );
        const rxTip = _v2.set(
          activeRx.position.x,
          activeRx.position.y + activeRx.antennaHeightM * 0.4 + 0.6,
          activeRx.position.z
        );
        const linePos = losLineGeo.attributes.position as THREE.BufferAttribute;
        linePos.setXYZ(0, txTip.x, txTip.y, txTip.z);
        linePos.setXYZ(1, rxTip.x, rxTip.y, rxTip.z);
        linePos.needsUpdate = true;
        losLineMat.color.setHex(activeLink.lineOfSightClear ? 0x10b981 : 0xef4444);

        if (!activeLink.lineOfSightClear) {
          obstructionMarker.position.copy(txTip).lerp(rxTip, 0.5);
          obstructionMarker.position.y =
            groundHeightAt(obstructionMarker.position.x, obstructionMarker.position.z) + 1.8;
          obstructionMarker.rotation.y = elapsed * 2.0;
        }
      }

      // Outdoor signal packets traveling from active TX to active RX
      const packetsVisible = viz.visible && activeTx.enabled;
      const packetColorHex =
        activeLink.status === 'clear'
          ? 0x06b6d4
          : activeLink.status === 'noisy'
            ? 0xf59e0b
            : 0xef4444;
      for (const op of outdoorPackets) {
        op.mesh.visible = packetsVisible;
        if (packetsVisible) {
          const u = (elapsed * 0.35 * viz.speed + op.phase) % 1;
          _v1.set(
            activeTx.position.x,
            activeTx.position.y + activeTx.antennaHeightM * 0.36,
            activeTx.position.z
          );
          _v2.set(
            activeRx.position.x,
            activeRx.position.y + activeRx.antennaHeightM * 0.4 + 0.6,
            activeRx.position.z
          );
          op.mesh.position.lerpVectors(_v1, _v2, u);
          op.mesh.position.y += Math.sin(u * Math.PI) * 3.2;
          (op.mesh.material as THREE.MeshBasicMaterial).color.setHex(packetColorHex);
        }
      }

      // 3D Receiver X-Ray Exploded View positioning above selected receiver
      rxXrayRig.group.visible = state.rxXrayOpen;
      if (state.rxXrayOpen) {
        rxXrayRig.group.position.set(
          activeRx.position.x,
          groundHeightAt(activeRx.position.x, activeRx.position.z) + 0.4,
          activeRx.position.z
        );
        rxXrayRig.updateLayout(state.rxExplodedFactor, state.selectedRxBlockId, elapsed);
      }

      // Distance Measurement Ruler
      const [mpA, mpB] = state.measurePoints;
      measurePinA.visible = Boolean(mpA);
      measurePinB.visible = Boolean(mpB);
      measureLine.visible = Boolean(mpA && mpB);
      if (mpA) {
        measurePinA.position.set(mpA.x, mpA.y + 0.85, mpA.z);
      }
      if (mpB) {
        measurePinB.position.set(mpB.x, mpB.y + 0.85, mpB.z);
      }
      if (mpA && mpB) {
        const mp = measureLineGeo.attributes.position as THREE.BufferAttribute;
        mp.setXYZ(0, mpA.x, mpA.y + 0.4, mpA.z);
        mp.setXYZ(1, mpB.x, mpB.y + 0.4, mpB.z);
        mp.needsUpdate = true;
      }

      // Selection Halo Placement
      const selTx = state.transmitters.find((t) => t.id === state.selectedObjectId);
      const selRx = state.receivers.find((r) => r.id === state.selectedObjectId);
      if (selTx) {
        selectionHalo.visible = true;
        selectionHalo.position.set(selTx.position.x, selTx.position.y + 0.12, selTx.position.z);
        selectionHalo.scale.setScalar(2.6 + Math.sin(elapsed * 3) * 0.12);
      } else if (selRx) {
        selectionHalo.visible = true;
        selectionHalo.position.set(
          selRx.position.x,
          groundHeightAt(selRx.position.x, selRx.position.z) + 0.12,
          selRx.position.z
        );
        selectionHalo.scale.setScalar(1.25 + Math.sin(elapsed * 3) * 0.08);
      } else if (state.selectedObjectId === 'engineering_lab') {
        selectionHalo.visible = true;
        selectionHalo.position.set(-16, groundHeightAt(-16, 6) + 0.12, 6);
        selectionHalo.scale.setScalar(3.2);
      } else {
        selectionHalo.visible = false;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('start', cancelCamAnim);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('resize', onResize);
      resizeObs.disconnect();

      controls.dispose();
      mats.dispose();
      envTex.dispose();
      heatmapTex.dispose();
      house2.tvScreenTexture?.dispose();
      tvStudio.studioMonitorTex.dispose();
      waveShellGeo.dispose();
      waveRings.forEach((w) => w.mat.dispose());
      outPacketGeo.dispose();
      outdoorPackets.forEach((p) => (p.mesh.material as THREE.Material).dispose());
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-8">
        <div className="max-w-md text-center space-y-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-xl p-6">
          <h2 className="text-lg font-semibold">3D Viewport Unavailable</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />
      {hoveredLabel && (
        <div
          className="pointer-events-none fixed z-30 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-900 text-white shadow-md whitespace-nowrap"
          style={{ left: hoveredLabel.x + 14, top: hoveredLabel.y - 10 }}
        >
          {hoveredLabel.text}
        </div>
      )}
    </div>
  );
};
