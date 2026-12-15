import { Vec3 } from './types';

/**
 * Shared terrain & obstacle model for Signal Valley.
 * Both the 3D scene builder and the RF channel propagation solver
 * consume this exact mathematical geometry so line-of-sight and
 * elevation results match the visible world 1:1.
 */

export interface HillFeature {
  name: string;
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface BuildingObstacle {
  name: string;
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  height: number;
  attenuationDB: number;
}

export const VALLEY_HILLS: HillFeature[] = [
  { name: 'North Pine Ridge', x: -38, z: -46, radius: 22, height: 8.5 },
  { name: 'East Mountain Peak', x: 52, z: -28, radius: 26, height: 14.0 },
  { name: 'Copper Canyon Butte', x: 48, z: 8, radius: 19, height: 9.8 },
  { name: 'South Lookout Knoll', x: 18, z: 48, radius: 18, height: 6.2 },
  { name: 'West Orchard Rise', x: -54, z: 8, radius: 20, height: 7.4 },
];

export const VALLEY_BUILDINGS: BuildingObstacle[] = [
  { name: 'Radio Station Studio', x: -26, z: -18, halfWidth: 5.2, halfDepth: 4.2, height: 5.5, attenuationDB: 6.0 },
  { name: 'Neighborhood House 1', x: -4, z: -20, halfWidth: 3.0, halfDepth: 2.8, height: 4.2, attenuationDB: 4.5 },
  { name: 'Neighborhood House 2', x: 10, z: -22, halfWidth: 3.2, halfDepth: 2.8, height: 4.6, attenuationDB: 4.5 },
  { name: 'Neighborhood House 3', x: 22, z: -14, halfWidth: 3.0, halfDepth: 3.0, height: 4.2, attenuationDB: 4.5 },
  { name: 'Engineering Lab', x: -16, z: 6, halfWidth: 4.6, halfDepth: 3.8, height: 5.2, attenuationDB: 5.5 },
  { name: 'Amateur Radio Station', x: -34, z: 26, halfWidth: 3.6, halfDepth: 3.0, height: 4.5, attenuationDB: 4.5 },
  { name: 'Analog TV Studio', x: 32, z: 24, halfWidth: 4.4, halfDepth: 3.6, height: 5.4, attenuationDB: 5.5 },
  { name: 'Rural Cabin', x: 42, z: -10, halfWidth: 2.8, halfDepth: 2.4, height: 3.6, attenuationDB: 3.5 },
];

/**
 * Returns deterministic ground elevation (in world units) at (x, z).
 * Flat in the central Signal Valley town basin, smoothly rising into rolling hills
 * toward the mountain district and outer valley rim.
 */
export function groundHeightAt(x: number, z: number): number {
  let h = 0;

  for (const hill of VALLEY_HILLS) {
    const dx = x - hill.x;
    const dz = z - hill.z;
    const d2 = dx * dx + dz * dz;
    const r2 = hill.radius * hill.radius;
    if (d2 < r2) {
      const t = 1 - d2 / r2;
      // Smooth bell profile (t^2 * (3 - 2t))
      h += hill.height * t * t;
    }
  }

  // Gentle outer rim elevation beyond radius 62 to frame the valley naturally
  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter > 60) {
    const rim = (distFromCenter - 60) / 35;
    h += Math.min(18, rim * rim * 7.5);
  }

  return h;
}

/**
 * Computes terrain + building intersection along the 3D ray from `from` to `to`.
 * Returns whether LOS is clear, worst terrain/obstacle intrusion, and attenuation in dB.
 */
export function evaluatePathObstructions(
  from: Vec3,
  to: Vec3,
  carrierFreqMHz: number,
  obstaclesEnabled: boolean
): {
  lineOfSightClear: boolean;
  obstacleLossDB: number;
  fresnelClearanceRatio: number;
  obstructingFeatures: string[];
} {
  if (!obstaclesEnabled) {
    return {
      lineOfSightClear: true,
      obstacleLossDB: 0,
      fresnelClearanceRatio: 1,
      obstructingFeatures: [],
    };
  }

  const samples = 48;
  const distUnits = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const distMeters = Math.max(10, distUnits * 50); // 1 unit = 50 m
  const wavelengthM = 299.792458 / Math.max(0.1, carrierFreqMHz);

  let worstIntrusionUnits = 0;
  let minFresnelRatio = 2.0;
  let buildingLossDB = 0;
  const obstructingSet = new Set<string>();

  for (let i = 1; i < samples; i++) {
    const u = i / samples;
    const px = from.x + (to.x - from.x) * u;
    const py = from.y + (to.y - from.y) * u;
    const pz = from.z + (to.z - from.z) * u;

    const d1 = u * distMeters;
    const d2 = (1 - u) * distMeters;
    const fresnelRadiusM = Math.sqrt((wavelengthM * d1 * d2) / distMeters);
    const fresnelRadiusUnits = Math.min(4.0, fresnelRadiusM / 50);

    const terrainY = groundHeightAt(px, pz);
    const clearanceUnits = py - terrainY;
    const ratio = fresnelRadiusUnits > 0.01 ? clearanceUnits / fresnelRadiusUnits : 1.0;
    if (ratio < minFresnelRatio) {
      minFresnelRatio = ratio;
    }

    if (clearanceUnits < 0) {
      const intrusion = -clearanceUnits;
      if (intrusion > worstIntrusionUnits) {
        worstIntrusionUnits = intrusion;
      }
      // Identify nearest hill
      for (const hill of VALLEY_HILLS) {
        if (Math.hypot(px - hill.x, pz - hill.z) < hill.radius) {
          obstructingSet.add(hill.name);
        }
      }
      if (obstructingSet.size === 0) {
        obstructingSet.add('Valley Ridge');
      }
    }

    // Check building footprints (skip buildings right at transmitter or receiver origin)
    if (u > 0.08 && u < 0.92) {
      for (const b of VALLEY_BUILDINGS) {
        if (
          Math.abs(px - b.x) <= b.halfWidth &&
          Math.abs(pz - b.z) <= b.halfDepth &&
          py <= groundHeightAt(b.x, b.z) + b.height
        ) {
          if (!obstructingSet.has(b.name)) {
            obstructingSet.add(b.name);
            buildingLossDB += b.attenuationDB;
          }
        }
      }
    }
  }

  // Simplified educational knife-edge diffraction / terrain blockage loss
  // Scales smoothly with intrusion depth and frequency band (VHF/UHF attenuates more than MF)
  let terrainLossDB = 0;
  if (worstIntrusionUnits > 0) {
    const freqFactor = Math.min(1.6, Math.max(0.65, Math.log10(Math.max(1, carrierFreqMHz)) * 0.55));
    terrainLossDB = Math.min(34, (6 + worstIntrusionUnits * 2.8) * freqFactor);
  } else if (minFresnelRatio < 0.6) {
    // Partial Fresnel zone grazing loss (up to ~6 dB)
    terrainLossDB = (0.6 - Math.max(0, minFresnelRatio)) * 10;
  }

  const totalLoss = Number((terrainLossDB + Math.min(18, buildingLossDB)).toFixed(2));
  return {
    lineOfSightClear: worstIntrusionUnits <= 0 && buildingLossDB === 0,
    obstacleLossDB: totalLoss,
    fresnelClearanceRatio: Number(minFresnelRatio.toFixed(2)),
    obstructingFeatures: Array.from(obstructingSet),
  };
}
