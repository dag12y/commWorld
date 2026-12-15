import * as THREE from 'three';

/**
 * Procedural texture & PBR material factory for Signal Valley.
 * Zero external image URLs — all textures are generated on HTML5 canvases
 * with proper SRGBColorSpace and anisotropic filtering.
 */
export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5bb85d';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle dappled miniature lawn flecks
  for (let i = 0; i < 900; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 23421.631) % 1;
    const px = Math.abs(x) * 256;
    const py = Math.abs(y) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(134, 219, 114, 0.25)' : 'rgba(56, 134, 62, 0.2)';
    ctx.fillRect(px, py, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Warm stylized asphalt
  ctx.fillStyle = '#3f4756';
  ctx.fillRect(0, 0, 256, 128);

  // Sidewalks / curbs
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 12);
  ctx.fillRect(0, 116, 256, 12);

  // Dashed yellow centerline
  ctx.fillStyle = '#fbbf24';
  for (let x = 8; x < 256; x += 44) {
    ctx.fillRect(x, 61, 24, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(18, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ValleyMaterialLibrary {
  grassTex: THREE.CanvasTexture;
  roadTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  roadMat: THREE.MeshStandardMaterial;
  pathMat: THREE.MeshStandardMaterial;
  whiteTrimMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  brushedAlumMat: THREE.MeshStandardMaterial;
  copperMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  woodMat: THREE.MeshStandardMaterial;
  roofRedMat: THREE.MeshStandardMaterial;
  roofBlueMat: THREE.MeshStandardMaterial;
  roofAmberMat: THREE.MeshStandardMaterial;
  beaconRedMat: THREE.MeshStandardMaterial;
  ledGreenMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createValleyMaterials(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): ValleyMaterialLibrary {
  const grassTex = createGrassTexture(maxAnisotropy);
  const roadTex = createRoadTexture(maxAnisotropy);
  const contactShadowTex = createContactShadowTexture();

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.85,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const pathMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc8,
    roughness: 0.92,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.48,
    metalness: 0.05,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.72,
  });

  const brushedAlumMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.24,
    metalness: 0.88,
  });

  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.25,
    metalness: 0.9,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbfe6ff,
    roughness: 0.12,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.65,
    transparent: true,
    opacity: isSoftwareGl ? 0.45 : 0.88,
    ior: 1.5,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xa16236,
    roughness: 0.82,
    metalness: 0.02,
  });

  const roofRedMat = new THREE.MeshStandardMaterial({
    color: 0xd9534f,
    roughness: 0.62,
    metalness: 0.06,
  });

  const roofBlueMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.55,
    metalness: 0.08,
  });

  const roofAmberMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.58,
    metalness: 0.06,
  });

  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
  });

  const ledGreenMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.1,
  });

  const allMaterials = [
    roadMat,
    pathMat,
    whiteTrimMat,
    darkSteelMat,
    brushedAlumMat,
    copperMat,
    glassMat,
    woodMat,
    roofRedMat,
    roofBlueMat,
    roofAmberMat,
    beaconRedMat,
    ledGreenMat,
  ];

  return {
    grassTex,
    roadTex,
    contactShadowTex,
    roadMat,
    pathMat,
    whiteTrimMat,
    darkSteelMat,
    brushedAlumMat,
    copperMat,
    glassMat,
    woodMat,
    roofRedMat,
    roofBlueMat,
    roofAmberMat,
    beaconRedMat,
    ledGreenMat,
    dispose: () => {
      grassTex.dispose();
      roadTex.dispose();
      contactShadowTex.dispose();
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
