import { evaluatePathObstructions } from './terrain';
import {
  ChannelEnvironmentConfig,
  LinkBudgetResult,
  ReceiverConfig,
  TransmitterConfig,
} from './types';

/**
 * Documented conversion between miniature 3D Signal Valley coordinates and physical RF distance.
 * 1 world unit = 50 meters = 0.05 kilometers.
 * Across Signal Valley (~140 units wide), radio links span 0.2 km to ~5.5 km.
 *
 * Propagation Model Assumptions & Limitations:
 * - Free-Space Path Loss (FSPL) uses the exact far-field Friis equation for d >= 5 m.
 * - For medium-frequency (MF, 0.54–1.6 MHz) AM broadcasting, free-space loss is used as
 *   a simplified educational approximation and does not model MF ground-wave or ionospheric skywave.
 * - Terrain & building blockage uses a simplified educational obstacle attenuation heuristic
 *   along the direct 3D ray rather than full electromagnetic knife-edge Fresnel-Kirchhoff diffraction.
 */
export const WORLD_UNIT_TO_METERS = 50;
export const WORLD_UNIT_TO_KM = 0.05;
export const SPEED_OF_LIGHT_M_PER_US = 299.792458; // m / us

/**
 * Converts Watts to dBm: P(dBm) = 10*log10(P_W * 1000).
 */
export function wattsToDBm(watts: number): number {
  return 10 * Math.log10(Math.max(watts, 1e-12) * 1000);
}

export function dBmToWatts(dBm: number): number {
  return Math.pow(10, dBm / 10) / 1000;
}

/**
 * Exact Friis Free-Space Path Loss formula:
 * FSPL(dB) = 32.44 + 20*log10(f_MHz) + 20*log10(d_km)
 * Uses d_min = 0.005 km (5 meters) to remain in the far-field safe region.
 */
export function computeFSPLdB(freqMHz: number, distanceKm: number): number {
  const safeFreq = Math.max(0.1, freqMHz);
  const safeDist = Math.max(0.005, distanceKm);
  return 32.44 + 20 * Math.log10(safeFreq) + 20 * Math.log10(safeDist);
}

/**
 * Thermal noise floor in dBm:
 * N(dBm) = 10*log10(k_B * T * B * 1000) + NF(dB)
 * At T = 290 K, 10*log10(k_B*T*1000) = -173.98 dBm/Hz.
 */
export function computeThermalNoiseFloorDBm(
  bandwidthKHz: number,
  temperatureK = 290,
  noiseFigureDB = 5,
  extraNoiseDB = 0
): number {
  const kB = 1.380649e-23;
  const bwHz = Math.max(100, bandwidthKHz * 1000);
  const thermalWatts = kB * temperatureK * bwHz;
  const thermalDBm = 10 * Math.log10(thermalWatts * 1000);
  return thermalDBm + noiseFigureDB + extraNoiseDB;
}

/**
 * Computes occupied RF transmission bandwidth in kHz based on modulation scheme.
 */
export function computeOccupiedBandwidthKHz(tx: TransmitterConfig): number {
  if (tx.isDigital) {
    const bitsPerSym =
      tx.digitalModulation === 'QPSK' ? 2 : tx.digitalModulation === 'QAM16' ? 4 : 1;
    const symRateKHz = tx.bitRateKbps / bitsPerSym;
    if (tx.digitalModulation === 'FSK') {
      return Number((2 * symRateKHz + 2 * tx.fmDeviationKHz * 0.25).toFixed(2));
    }
    return Number((1.35 * symRateKHz).toFixed(2));
  }

  const fmKHz = tx.messageFreqHz / 1000;
  switch (tx.modulation) {
    case 'AM':
    case 'DSB-SC':
      return Number((2 * fmKHz).toFixed(2));
    case 'SSB':
      return Number(fmKHz.toFixed(2));
    case 'FM':
      // Carson's rule: B_T = 2 * (delta_f + f_m)
      return Number((2 * (tx.fmDeviationKHz + fmKHz)).toFixed(2));
    case 'PM': {
      const betaPM = tx.pmSensitivityRad * tx.messageAmplitude;
      return Number((2 * (betaPM + 1) * fmKHz).toFixed(2));
    }
  }
}

/**
 * Directional antenna pattern gain penalty (simplified main-lobe cosine-squared model).
 */
export function computePointingLossDB(
  tx: TransmitterConfig,
  rx: ReceiverConfig
): number {
  if (!tx.directional) return 0;
  const dx = rx.position.x - tx.position.x;
  const dz = rx.position.z - tx.position.z;
  const angleToRxDeg = (Math.atan2(dz, dx) * 180) / Math.PI;
  let diff = Math.abs(angleToRxDeg - tx.azimuthDeg) % 360;
  if (diff > 180) diff = 360 - diff;

  const halfBeam = Math.max(5, tx.beamwidthDeg / 2);
  if (diff <= halfBeam) {
    const norm = diff / halfBeam;
    return Number((3.01 * norm * norm).toFixed(2)); // 3 dB at half-power beamwidth
  }
  const sidelobeLoss = 3.01 + Math.min(26, ((diff - halfBeam) / halfBeam) * 12);
  return Number(sidelobeLoss.toFixed(2));
}

/**
 * Receiver front-end band-pass filter selectivity attenuation when tuned off-frequency.
 */
export function computeTuningLossDB(
  txFreqMHz: number,
  rxTunedFreqMHz: number,
  rxBandwidthKHz: number
): number {
  const deltaKHz = Math.abs(txFreqMHz - rxTunedFreqMHz) * 1000;
  const halfBw = Math.max(10, rxBandwidthKHz / 2);
  if (deltaKHz <= halfBw * 0.4) return 0;
  // 2nd-order tuned resonator skirt
  const qRatio = deltaKHz / halfBw;
  return Number(Math.min(60, 10 * Math.log10(1 + Math.pow(qRatio, 4))).toFixed(2));
}

/**
 * Computes full RF link budget between a transmitter and receiver in Signal Valley.
 */
export function evaluateLinkBudget(
  tx: TransmitterConfig,
  rx: ReceiverConfig,
  env: ChannelEnvironmentConfig
): LinkBudgetResult {
  const txTip = {
    x: tx.position.x,
    y: tx.position.y + tx.antennaHeightM * 0.25,
    z: tx.position.z,
  };
  const rxTip = {
    x: rx.position.x,
    y: rx.position.y + rx.antennaHeightM * 0.25,
    z: rx.position.z,
  };

  const worldDist = Math.hypot(
    rxTip.x - txTip.x,
    rxTip.y - txTip.y,
    rxTip.z - txTip.z
  );
  const distanceMeters = Math.max(5, worldDist * WORLD_UNIT_TO_METERS);
  const distanceKm = distanceMeters / 1000;

  const txPowerDBm = wattsToDBm(tx.powerWatts);
  const fsplDB = computeFSPLdB(tx.carrierFreqMHz, distanceKm);
  const obstruction = evaluatePathObstructions(
    txTip,
    rxTip,
    tx.carrierFreqMHz,
    env.obstaclesEnabled
  );
  const pointingLossDB = computePointingLossDB(tx, rx);
  const tuningLossDB = computeTuningLossDB(
    tx.carrierFreqMHz,
    rx.tunedFreqMHz,
    rx.bandwidthKHz
  );

  // Simplified 2-ray ground reflection multipath notch/boost (educational model)
  let multipathDeltaDB = 0;
  if (env.multipathEnabled) {
    const wavelengthM = 299.792458 / Math.max(0.1, tx.carrierFreqMHz);
    const deltaPath = (2 * tx.antennaHeightM * rx.antennaHeightM) / distanceMeters;
    const phase = (2 * Math.PI * deltaPath) / wavelengthM;
    multipathDeltaDB = Number((3.5 * Math.cos(phase)).toFixed(2));
  }

  const rxPowerDBm =
    txPowerDBm +
    tx.antennaGainDBi +
    rx.antennaGainDBi -
    fsplDB -
    obstruction.obstacleLossDB -
    pointingLossDB -
    tuningLossDB +
    multipathDeltaDB;

  const occupiedBandwidthKHz = computeOccupiedBandwidthKHz(tx);
  const effectiveNoiseBwKHz = Math.max(
    1,
    Math.min(rx.bandwidthKHz, Math.max(occupiedBandwidthKHz, 12))
  );
  const noiseFloorDBm = computeThermalNoiseFloorDBm(
    effectiveNoiseBwKHz,
    env.temperatureK,
    rx.noiseFigureDB,
    env.extraNoiseDB
  );

  const snrPreDB = rxPowerDBm - noiseFloorDBm;

  // Post-demodulation SNR gain / threshold behavior
  let snrPostDB = snrPreDB;
  if (!tx.isDigital) {
    if (tx.modulation === 'FM') {
      const fmKHz = Math.max(0.1, tx.messageFreqHz / 1000);
      const beta = tx.fmDeviationKHz / fmKHz;
      // Wideband FM processing gain above ~10 dB threshold, rapid cliff below threshold
      if (snrPreDB >= 10) {
        snrPostDB = snrPreDB + 10 * Math.log10(Math.max(1, 1.5 * beta * beta));
      } else {
        snrPostDB = snrPreDB - (10 - snrPreDB) * 0.9;
      }
    } else if (tx.modulation === 'AM') {
      // Envelope detector efficiency: mu^2 / (2 + mu^2)
      const mu = Math.min(1, tx.modulationIndex);
      const efficiencyGainDB = 10 * Math.log10((mu * mu) / (2 + mu * mu));
      snrPostDB = snrPreDB + efficiencyGainDB;
    }
  }

  const overmodulated = !tx.isDigital && tx.modulation === 'AM' && tx.modulationIndex > 1.0;

  let status: LinkBudgetResult['status'] = 'clear';
  if (!tx.enabled) {
    status = 'offline';
  } else if (tuningLossDB > 12) {
    status = 'detuned';
  } else if (snrPostDB < 3) {
    status = 'lost';
  } else if (snrPostDB < 14) {
    status = 'weak';
  } else if (snrPostDB < 26) {
    status = 'noisy';
  }

  return {
    transmitterId: tx.id,
    receiverId: rx.id,
    worldDistanceUnits: Number(worldDist.toFixed(2)),
    distanceMeters: Number(distanceMeters.toFixed(1)),
    distanceKm: Number(distanceKm.toFixed(3)),
    fsplDB: Number(fsplDB.toFixed(2)),
    obstacleLossDB: obstruction.obstacleLossDB,
    pointingLossDB,
    tuningLossDB,
    multipathDeltaDB,
    txPowerDBm: Number(txPowerDBm.toFixed(2)),
    rxPowerDBm: Number(rxPowerDBm.toFixed(2)),
    noiseFloorDBm: Number(noiseFloorDBm.toFixed(2)),
    snrPreDB: Number(snrPreDB.toFixed(2)),
    snrPostDB: Number(snrPostDB.toFixed(2)),
    lineOfSightClear: obstruction.lineOfSightClear,
    fresnelClearanceRatio: obstruction.fresnelClearanceRatio,
    obstructingFeatures: obstruction.obstructingFeatures,
    occupiedBandwidthKHz,
    propagationDelayUs: Number((distanceMeters / SPEED_OF_LIGHT_M_PER_US).toFixed(3)),
    status,
    overmodulated,
  };
}
