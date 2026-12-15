import assert from 'node:assert/strict';
import {
  computeFSPLdB,
  computeOccupiedBandwidthKHz,
  computeThermalNoiseFloorDBm,
  evaluateLinkBudget,
  wattsToDBm,
} from '../channel';
import { simulateDigitalChain, theoreticalDigitalBer } from '../digital';
import { computeSpectrum, hilbertTransform } from '../fft';
import { simulateSamplingAndPulse } from '../sampling';
import { simulateAnalogWaveformChain } from '../signals';
import { ChannelEnvironmentConfig, ReceiverConfig, TransmitterConfig } from '../types';

function approxEqual(actual: number, expected: number, tol: number, msg: string) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

const baseTx: TransmitterConfig = {
  id: 'tx-radio',
  name: 'Signal Valley FM/AM Station',
  district: 'radio_station',
  kind: 'broadcast',
  position: { x: -26, y: 0, z: -18 },
  antennaHeightM: 35,
  enabled: true,
  carrierFreqMHz: 98.5,
  powerWatts: 100,
  antennaGainDBi: 4,
  modulation: 'AM',
  digitalModulation: 'QPSK',
  isDigital: false,
  modulationIndex: 0.7,
  fmDeviationKHz: 25,
  pmSensitivityRad: 1.5,
  messageFreqHz: 500,
  messageAmplitude: 1.0,
  messageSource: 'sine',
  directional: false,
  azimuthDeg: 0,
  beamwidthDeg: 60,
  bitRateKbps: 64,
  bitSequence: '1011010011010010',
};

const baseRx: ReceiverConfig = {
  id: 'rx-park',
  name: 'Park Portable Radio',
  district: 'park',
  kind: 'portable_radio',
  position: { x: -5, y: 0, z: 22 },
  antennaHeightM: 1.5,
  tunedFreqMHz: 98.5,
  antennaGainDBi: 0,
  bandwidthKHz: 150,
  noiseFigureDB: 5,
  amDetector: 'envelope',
  movable: true,
  volume: 0.6,
  muted: false,
  labelShort: 'Park Radio',
};

const clearEnv: ChannelEnvironmentConfig = {
  extraNoiseDB: 0,
  obstaclesEnabled: false,
  multipathEnabled: false,
  temperatureK: 290,
};

console.log('Running CommWorld Mathematical Engine Verification Suite...');

// 1. Free-Space Path Loss: Doubling distance increases FSPL by ~6.02 dB
{
  const fspl1 = computeFSPLdB(100, 1.0);
  const fspl2 = computeFSPLdB(100, 2.0);
  approxEqual(fspl2 - fspl1, 6.0206, 0.01, 'FSPL doubling distance must add 6.02 dB');

  // Known reference value: 100 MHz at 1 km => 32.44 + 40 + 0 = 72.44 dB
  approxEqual(fspl1, 72.44, 0.01, 'FSPL reference 100 MHz @ 1 km');
  console.log('✓ Test 1 passed: FSPL doubling (+6.02 dB) & exact Friis reference');
}

// 2. Power doubling increases dBm by ~3.01 dB
{
  const p1 = wattsToDBm(100);
  const p2 = wattsToDBm(200);
  approxEqual(p2 - p1, 3.0103, 0.01, 'Doubling Tx power must add 3.01 dB');
  console.log('✓ Test 2 passed: Power unit conversion (+3.01 dB on doubling)');
}

// 3. Thermal noise floor at 290K, 1 kHz, NF=0 dB should be ~ -143.98 dBm
{
  const nFloor = computeThermalNoiseFloorDBm(1, 290, 0, 0);
  approxEqual(nFloor, -143.98, 0.05, 'Thermal noise floor @ 290K, 1 kHz');
  console.log('✓ Test 3 passed: Thermal noise floor physics');
}

// 4. AM modulation & overmodulation detection + envelope distortion
{
  const normalAm = simulateAnalogWaveformChain({ ...baseTx, modulation: 'AM', modulationIndex: 0.7 }, 30, 'envelope');
  assert.equal(normalAm.overmodulated, false, 'mu=0.7 should not be overmodulated');
  approxEqual(normalAm.modulationIndexEffective, 0.7, 0.02, 'Effective AM modulation index');

  const overAm = simulateAnalogWaveformChain({ ...baseTx, modulation: 'AM', modulationIndex: 1.5 }, 30, 'envelope');
  assert.equal(overAm.overmodulated, true, 'mu=1.5 must flag overmodulation');
  assert.ok(overAm.envelopeUpper.some((v) => v < 0), 'Envelope 1 + mu*m(t) must go negative when mu > 1');
  console.log('✓ Test 4 passed: Conventional AM & overmodulation behavior');
}

// 5. FM frequency deviation, beta, and Carson's rule bandwidth
{
  const fmTx: TransmitterConfig = { ...baseTx, modulation: 'FM', fmDeviationKHz: 25, messageFreqHz: 5000 };
  const bw = computeOccupiedBandwidthKHz(fmTx);
  approxEqual(bw, 60, 0.01, 'Carson rule 2*(25 + 5) = 60 kHz');
  const fmWave = simulateAnalogWaveformChain(fmTx, 25);
  approxEqual(fmWave.fmBeta, 5.0, 0.01, 'FM modulation index beta = 25k / 5k = 5');
  console.log('✓ Test 5 passed: FM modulation index beta & Carson bandwidth');
}

// 6. FFT Spectrum peak detection & Hilbert transform orthogonality
{
  const wave = simulateAnalogWaveformChain({ ...baseTx, modulation: 'AM', messageFreqHz: 500, modulationIndex: 0.6 }, 45);
  const msgSpec = computeSpectrum(wave.message, wave.sampleRateHz);
  approxEqual(msgSpec.peakFreqHz, 500, 45, 'Message FFT peak should match 500 Hz');

  const modSpec = computeSpectrum(wave.modulated, wave.sampleRateHz);
  approxEqual(modSpec.peakFreqHz, wave.visualCarrierHz, 120, 'AM modulated spectrum peak at carrier');

  const hilb = hilbertTransform(wave.message);
  const dot = wave.message.reduce((acc, v, i) => acc + v * hilb[i], 0);
  approxEqual(dot / wave.message.length, 0, 0.08, 'Hilbert transform should be nearly orthogonal to m(t)');
  console.log('✓ Test 6 passed: FFT spectral peak & Hilbert transform orthogonality');
}

// 7. Sampling theorem & aliasing below Nyquist rate
{
  const cleanSample = simulateSamplingAndPulse({
    signalFreqHz: 200,
    sampleRateHz: 1000,
    quantizationBits: 6,
  });
  assert.equal(cleanSample.isAliased, false, '1000 Hz sampling of 200 Hz signal is above Nyquist');
  approxEqual(cleanSample.theoreticalSqnrDB, 6.02 * 6 + 1.76, 0.02, 'PCM SQNR formula');

  const aliased = simulateSamplingAndPulse({
    signalFreqHz: 200,
    sampleRateHz: 300,
    quantizationBits: 6,
  });
  assert.equal(aliased.isAliased, true, '300 Hz sampling of 200 Hz signal (< 400 Hz Nyquist) must alias');
  approxEqual(aliased.apparentAliasFreqHz, 100, 0.1, 'Alias frequency |200 - 300| = 100 Hz');
  console.log('✓ Test 7 passed: Nyquist sampling, aliasing & PCM SQNR');
}

// 8. Digital modulation BER decreases monotonically with Eb/N0 & BPSK beats 16-QAM
{
  const lowSnr = simulateDigitalChain({
    scheme: 'BPSK',
    bitSequence: '1011001110001010',
    ebN0DB: 2,
    bitRateKbps: 64,
  });
  const highSnr = simulateDigitalChain({
    scheme: 'BPSK',
    bitSequence: '1011001110001010',
    ebN0DB: 10,
    bitRateKbps: 64,
  });
  assert.ok(highSnr.theoreticalBer < lowSnr.theoreticalBer, 'Theoretical BER must drop with higher Eb/N0');
  assert.ok(highSnr.measuredBer <= lowSnr.measuredBer, 'Measured BER must drop with higher Eb/N0');
  assert.ok(
    theoreticalDigitalBer('BPSK', 8) < theoreticalDigitalBer('QAM16', 8),
    'BPSK must have lower BER than 16-QAM at equal Eb/N0'
  );
  console.log('✓ Test 8 passed: Digital modulation BER & Eb/N0 scaling');
}

// 9. Link budget consistency: moving receiver farther away lowers Pr and detuning adds filter loss
{
  const nearLink = evaluateLinkBudget(baseTx, baseRx, clearEnv);
  const farRx = { ...baseRx, position: { x: 45, y: 0, z: 45 } };
  const farLink = evaluateLinkBudget(baseTx, farRx, clearEnv);
  assert.ok(farLink.rxPowerDBm < nearLink.rxPowerDBm, 'Farther receiver must get lower Rx power');

  const detunedRx = { ...baseRx, tunedFreqMHz: 104.3 };
  const detunedLink = evaluateLinkBudget(baseTx, detunedRx, clearEnv);
  assert.equal(detunedLink.status, 'detuned', 'Off-frequency receiver must classify as detuned');
  assert.ok(detunedLink.tuningLossDB > 20, 'Off-frequency receiver must suffer band-pass tuning loss');
  console.log('✓ Test 9 passed: End-to-end link budget distance & tuning consistency');
}

console.log('ALL 9 VERIFICATION TESTS PASSED.');
