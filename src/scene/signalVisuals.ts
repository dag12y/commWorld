import * as THREE from 'three';
import { evaluateLinkBudget } from '../engine/channel';
import { groundHeightAt } from '../engine/terrain';
import {
  ChannelEnvironmentConfig,
  ReceiverConfig,
  TransmitterConfig,
} from '../engine/types';

/**
 * Custom GLSL ShaderMaterial for illustrative expanding electromagnetic wavefronts.
 * Note: Animation velocity is intentionally slowed to human viewing speed and is
 * decoupled from physical speed-of-light propagation calculations.
 */
export function createWavefrontShellMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: 0 },
      uIntensity: { value: 0.85 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPhase;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec2 vUv;

      void main() {
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(1.0 - abs(dot(viewDir, vNormal)), 2.2);
        // Subtle carrier ripple along elevation bands
        float ripple = 0.72 + 0.28 * sin(vUv.y * 28.0 - uTime * 6.0);
        float fade = (1.0 - uPhase);
        float alpha = fade * fade * (0.18 + 0.55 * fresnel) * ripple * uIntensity;
        gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.72));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Creates a dipole toroidal radiation pattern mesh (LatheGeometry from r = sin^2(theta))
 * or directional cone for directional antennas.
 */
export function createRadiationPatternMesh(directional: boolean): THREE.Mesh {
  let geo: THREE.BufferGeometry;
  if (directional) {
    geo = new THREE.ConeGeometry(9.5, 28, 24, 1, true);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, 14);
  } else {
    const pts: THREE.Vector2[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * Math.PI;
      const gain = Math.pow(Math.sin(theta), 1.6);
      const r = gain * 16;
      const y = Math.cos(theta) * gain * 7.5;
      pts.push(new THREE.Vector2(r, y));
    }
    geo = new THREE.LatheGeometry(pts, 32);
  }

  const mat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    wireframe: true,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
}

/**
 * Computes a ground-hugging RF coverage heatmap texture directly from
 * the shared math engine (`evaluateLinkBudget`) across a 36x36 grid of Signal Valley.
 */
export function updateCoverageHeatmapCanvas(
  canvas: HTMLCanvasElement,
  tx: TransmitterConfig,
  rxSample: ReceiverConfig,
  env: ChannelEnvironmentConfig
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const size = canvas.width;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  if (!tx.enabled) {
    ctx.clearRect(0, 0, size, size);
    return;
  }

  const worldHalf = 68;
  const probeRx: ReceiverConfig = {
    ...rxSample,
    tunedFreqMHz: tx.carrierFreqMHz,
    antennaHeightM: 2.0,
    antennaGainDBi: 0,
  };

  for (let py = 0; py < size; py++) {
    const wz = ((py / (size - 1)) * 2 - 1) * worldHalf;
    for (let px = 0; px < size; px++) {
      const wx = ((px / (size - 1)) * 2 - 1) * worldHalf;
      probeRx.position = { x: wx, y: groundHeightAt(wx, wz), z: wz };
      const link = evaluateLinkBudget(tx, probeRx, env);

      // Map SNR (0..38 dB) to clean accessible green -> amber -> coral -> transparent
      const snr = link.snrPostDB;
      let r = 16;
      let g = 185;
      let b = 129;
      let a = 145;

      if (snr >= 26) {
        r = 16;
        g = 185;
        b = 129;
        a = 135;
      } else if (snr >= 14) {
        const t = (snr - 14) / 12;
        r = Math.round(245 - t * 229);
        g = Math.round(158 + t * 27);
        b = Math.round(11 + t * 118);
        a = 120;
      } else if (snr >= 3) {
        const t = (snr - 3) / 11;
        r = Math.round(239 + t * 6);
        g = Math.round(68 + t * 90);
        b = Math.round(68 - t * 57);
        a = 105;
      } else {
        r = 220;
        g = 38;
        b = 38;
        a = 45;
      }

      const idx = (py * size + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  ctx.putImageData(img, 0, 0);
}
