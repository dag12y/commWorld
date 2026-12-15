import assert from 'node:assert/strict';
import { encodeFloat32ToWavBlob } from '../../audio/wavEncoder';
import {
  computeFSPLdB,
  computeOccupiedBandwidthKHz,
  computeThermalNoiseFloorDBm,
  evaluateLinkBudget,
  wattsToDBm,
} from '../channel';
import { simulateDigitalChain, theoreticalDigitalBer } from '../digital';
import { AM_CARRIER_HZ, AM_LESSONS, AM_LESSON_IDS, AM_MESSAGE_HZ, runCourseAm, runCourseTv } from '../courseAm';
import { convolutionExample, distributionExample, processExample, pulseTransform } from '../courseFoundations';
import { buildFourierComposition } from '../foundations';
import {
  AudioConditionerConfig,
  PROCESSING_SAMPLE_RATE,
  ReceiverDspConfig,
  runEndToEndSignalSession,
  synthesizeSourceBuffer,
} from '../dspPipeline';
import { computeSpectrum, hilbertTransform } from '../fft';
import { simulateSamplingAndPulse } from '../sampling';
import { simulateAnalogWaveformChain } from '../signals';
import { useCommStore } from '../../store/useCommStore';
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

const defaultCond: AudioConditionerConfig = {
  inputGain: 1.0,
  highPassHz: 20,
  lowPassHz: 6000,
  normalize: false,
};

const defaultRxDsp: ReceiverDspConfig = {
  loPhaseOffsetRad: 0,
  loFreqOffsetHz: 0,
  interferenceEnabled: false,
  interferenceFreqHz: 2400,
  interferenceLevelDB: -10,
  playbackNormalize: false,
};

console.log('Running CommWorld Mathematical & DSP Pipeline Verification Suite...');

// 1. Free-Space Path Loss: Doubling distance increases FSPL by ~6.02 dB
{
  const fspl1 = computeFSPLdB(100, 1.0);
  const fspl2 = computeFSPLdB(100, 2.0);
  approxEqual(fspl2 - fspl1, 6.0206, 0.01, 'FSPL doubling distance must add 6.02 dB');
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

// 10. End-to-end audio round-trip recovery across AM, DSB-SC, SSB, FM, and PM
{
  const src = synthesizeSourceBuffer('sine', 440, 0.9, 0.6, PROCESSING_SAMPLE_RATE);
  const schemes: Array<{ mod: TransmitterConfig['modulation']; det: ReceiverConfig['amDetector'] }> = [
    { mod: 'AM', det: 'envelope' },
    { mod: 'AM', det: 'synchronous' },
    { mod: 'DSB-SC', det: 'synchronous' },
    { mod: 'SSB', det: 'synchronous' },
    { mod: 'FM', det: 'envelope' },
    { mod: 'PM', det: 'envelope' },
  ];

  for (const { mod, det } of schemes) {
    const sess = runEndToEndSignalSession({
      source: src,
      conditioner: defaultCond,
      tx: { ...baseTx, modulation: mod, powerWatts: 250 },
      rx: { ...baseRx, amDetector: det, bandwidthKHz: 200 },
      env: clearEnv,
      rxDsp: defaultRxDsp,
      noiseSeed: 42,
    });
    assert.equal(sess.processingSampleRate, PROCESSING_SAMPLE_RATE);
    approxEqual(sess.durationSec, 0.6, 0.02, `${mod} duration preserved`);
    assert.ok(
      sess.comparison.correlation > 0.9,
      `${mod} (${det}) round-trip correlation should exceed 0.90, got ${sess.comparison.correlation}`
    );
  }
  console.log('✓ Test 10 passed: Audio round-trip recovery across AM, DSB-SC, SSB, FM, PM');
}

// 11. AM overmodulation in SignalSession: Envelope detector distorts while Coherent recovers
{
  const src = synthesizeSourceBuffer('sine', 350, 1.0, 0.5, PROCESSING_SAMPLE_RATE);
  const overTx: TransmitterConfig = { ...baseTx, modulation: 'AM', modulationIndex: 1.6, powerWatts: 250 };
  const envSess = runEndToEndSignalSession({
    source: src,
    conditioner: defaultCond,
    tx: overTx,
    rx: { ...baseRx, amDetector: 'envelope' },
    env: clearEnv,
    rxDsp: defaultRxDsp,
    noiseSeed: 7,
  });
  const cohSess = runEndToEndSignalSession({
    source: src,
    conditioner: defaultCond,
    tx: overTx,
    rx: { ...baseRx, amDetector: 'synchronous' },
    env: clearEnv,
    rxDsp: defaultRxDsp,
    noiseSeed: 7,
  });
  assert.ok(
    envSess.comparison.rmsError > cohSess.comparison.rmsError * 2.0,
    `Overmodulated envelope RMS error (${envSess.comparison.rmsError}) must greatly exceed coherent (${cohSess.comparison.rmsError})`
  );
  assert.ok(
    cohSess.comparison.correlation > 0.95,
    `Coherent detector must cleanly recover overmodulated AM, got corr=${cohSess.comparison.correlation}`
  );
  console.log('✓ Test 11 passed: AM overmodulation envelope distortion vs coherent recovery');
}

// 12. DSB-SC carrier suppression & SSB sideband suppression in complex baseband
{
  const src = synthesizeSourceBuffer('sine', 600, 0.85, 0.4, PROCESSING_SAMPLE_RATE);
  const dsbSess = runEndToEndSignalSession({
    source: src,
    conditioner: defaultCond,
    tx: { ...baseTx, modulation: 'DSB-SC' },
    rx: baseRx,
    env: clearEnv,
    rxDsp: defaultRxDsp,
  });
  const meanI =
    dsbSess.txComplexI.reduce((acc, v) => acc + v, 0) / dsbSess.txComplexI.length;
  approxEqual(meanI, 0, 0.03, 'DSB-SC must have zero DC carrier residual');

  const ssbSess = runEndToEndSignalSession({
    source: src,
    conditioner: defaultCond,
    tx: { ...baseTx, modulation: 'SSB' },
    rx: baseRx,
    env: clearEnv,
    rxDsp: defaultRxDsp,
  });
  // Analytic USB signal has nonzero quadrature Hilbert component orthogonal to I
  let iqDot = 0;
  let qEnergy = 0;
  for (let i = 100; i < ssbSess.txComplexI.length - 100; i++) {
    iqDot += ssbSess.txComplexI[i] * ssbSess.txComplexQ[i];
    qEnergy += ssbSess.txComplexQ[i] * ssbSess.txComplexQ[i];
  }
  assert.ok(qEnergy > 50, 'SSB quadrature Hilbert component must carry energy');
  approxEqual(iqDot / qEnergy, 0, 0.05, 'SSB I & Q components must be Hilbert-orthogonal');
  console.log('✓ Test 12 passed: DSB-SC carrier suppression & SSB Hilbert quadrature verification');
}

// 13. Receiver detuning, selectivity bandwidth & interference rejection
{
  const src = synthesizeSourceBuffer('sine', 450, 0.9, 0.5, PROCESSING_SAMPLE_RATE);
  const tuned = runEndToEndSignalSession({
    source: src,
    conditioner: defaultCond,
    tx: { ...baseTx, modulation: 'AM', powerWatts: 200 },
    rx: { ...baseRx, tunedFreqMHz: 98.5, bandwidthKHz: 150 },
    env: clearEnv,
    rxDsp: defaultRxDsp,
  });
  const detuned = runEndToEndSignalSession({
    source: src,
    conditioner: defaultCond,
    tx: { ...baseTx, modulation: 'AM', powerWatts: 200 },
    rx: { ...baseRx, tunedFreqMHz: 99.8, bandwidthKHz: 150 },
    env: clearEnv,
    rxDsp: defaultRxDsp,
  });
  assert.ok(
    detuned.comparison.rmsError > tuned.comparison.rmsError,
    'Detuned receiver must have worse RMS reconstruction error'
  );
  assert.ok(
    detuned.linkBudget.tuningLossDB > tuned.linkBudget.tuningLossDB,
    'Detuned receiver must register higher tuning loss'
  );
  console.log('✓ Test 13 passed: Receiver detuning attenuation & filter selectivity');
}

// 14. End-to-end causality & reproducible seeded Gaussian noise
{
  const srcA = synthesizeSourceBuffer('sine', 400, 0.85, 0.4, PROCESSING_SAMPLE_RATE);
  const srcB = synthesizeSourceBuffer('square', 700, 0.85, 0.4, PROCESSING_SAMPLE_RATE);

  const sessA1 = runEndToEndSignalSession({
    source: srcA,
    conditioner: defaultCond,
    tx: baseTx,
    rx: baseRx,
    env: { ...clearEnv, extraNoiseDB: 12 },
    rxDsp: defaultRxDsp,
    noiseSeed: 9001,
  });
  const sessA2 = runEndToEndSignalSession({
    source: srcA,
    conditioner: defaultCond,
    tx: baseTx,
    rx: baseRx,
    env: { ...clearEnv, extraNoiseDB: 12 },
    rxDsp: defaultRxDsp,
    noiseSeed: 9001,
  });
  const sessB = runEndToEndSignalSession({
    source: srcB,
    conditioner: defaultCond,
    tx: baseTx,
    rx: baseRx,
    env: { ...clearEnv, extraNoiseDB: 12 },
    rxDsp: defaultRxDsp,
    noiseSeed: 9002,
  });

  // Identical noiseSeed produces bit-exact rxComplexI
  assert.equal(sessA1.rxComplexI[50], sessA2.rxComplexI[50], 'Reproducible noise seed must match');
  assert.notEqual(sessA1.reconstructedAudio[120], sessB.reconstructedAudio[120], 'Changing input must mutate reconstructed output');
  assert.notEqual(sessA1.reconstructedAudio[120], sessA1.conditionedMessage[120], 'Reconstructed buffer must not merely echo original buffer');
  console.log('✓ Test 14 passed: End-to-end DSP causality & reproducible seeded noise');
}

// 15. Digital constellation energy normalization & Eb/N0 consistency across ASK, FSK, BPSK, QPSK, 16-QAM
{
  const schemes: Array<'ASK' | 'FSK' | 'BPSK' | 'QPSK' | 'QAM16'> = ['ASK', 'FSK', 'BPSK', 'QPSK', 'QAM16'];
  for (const scheme of schemes) {
    const resLow = simulateDigitalChain({
      scheme,
      bitSequence: '1011010011010010',
      ebN0DB: 3,
      bitRateKbps: 128,
    });
    const resHigh = simulateDigitalChain({
      scheme,
      bitSequence: '1011010011010010',
      ebN0DB: 11,
      bitRateKbps: 128,
    });
    // Check average ideal symbol energy Es = 1 per symbol
    const meanIdealEs =
      resHigh.constellation.reduce(
        (acc, p) => acc + p.idealI * p.idealI + p.idealQ * p.idealQ,
        0
      ) / resHigh.constellation.length;
    approxEqual(meanIdealEs, 1.0, 0.35, `${scheme} normalized average symbol energy ~1`);
    assert.ok(
      resHigh.theoreticalBer < resLow.theoreticalBer,
      `${scheme} theoretical BER must decrease at higher Eb/N0`
    );
  }
  console.log('✓ Test 15 passed: Digital unit-energy normalization & BER scaling (ASK/FSK/BPSK/QPSK/16QAM)');
}

// 16. WAV export binary header & payload size integrity
{
  const samples = new Float32Array([0, 0.5, -0.5, 0.25]);
  const blob = encodeFloat32ToWavBlob(samples, 24000);
  assert.equal(blob.type, 'audio/wav');
  assert.equal(blob.size, 44 + samples.length * 2, 'WAV blob size must equal 44-byte header + 16-bit PCM payload');
  console.log('✓ Test 16 passed: 16-bit PCM WAV export header & byte length');
}

// 17. Enterable Studio Rooms & Living Room transitions
{
  const store = useCommStore.getState();
  store.enterRoom('studio_booth');
  assert.equal(useCommStore.getState().activeRoom, 'studio_booth');
  assert.equal(useCommStore.getState().selectedTxId, 'tx-radio');

  store.selectObject('studio_mixer');
  assert.equal(useCommStore.getState().activeRoom, 'control_room');

  store.selectObject('studio_mic');
  assert.equal(useCommStore.getState().activeRoom, 'studio_booth');
  assert.equal(useCommStore.getState().studioRecorderOpen, true);

  store.enterRoom('living_room');
  assert.equal(useCommStore.getState().activeRoom, 'living_room');
  assert.equal(useCommStore.getState().selectedRxId, 'rx-home');

  store.exitBuilding();
  assert.equal(useCommStore.getState().activeRoom, 'outside');
  store.setStudioRecorderOpen(false);
  console.log('✓ Test 17 passed: Enterable Studio & Living Room navigation');
}

// 18. Follow My Signal 10-stage guided flow & automatic camera/X-Ray transitions
{
  const store = useCommStore.getState();
  store.startFollowSignal();
  assert.equal(useCommStore.getState().followSignalActive, true);
  assert.equal(useCommStore.getState().followStageIndex, 0);
  assert.equal(useCommStore.getState().activeRoom, 'studio_booth');

  store.nextFollowStage();
  assert.equal(useCommStore.getState().followStageIndex, 1);
  assert.equal(useCommStore.getState().activeRoom, 'control_room');

  store.setFollowStage(7);
  assert.equal(useCommStore.getState().followStageIndex, 7);
  assert.equal(useCommStore.getState().activeRoom, 'living_room');
  assert.equal(useCommStore.getState().rxXrayOpen, true);
  assert.equal(useCommStore.getState().selectedRxBlockId, 'channel_filter');

  store.nextFollowStage();
  assert.equal(useCommStore.getState().selectedRxBlockId, 'demodulator');

  store.prevFollowStage();
  assert.equal(useCommStore.getState().followStageIndex, 7);

  store.stopFollowSignal();
  assert.equal(useCommStore.getState().followSignalActive, false);
  assert.equal(useCommStore.getState().rxXrayOpen, false);
  store.enterRoom('tv_studio');
  store.startFollowSignal();
  assert.equal(useCommStore.getState().activeRoom, 'tv_studio');
  assert.equal(useCommStore.getState().signalSession.linkBudget.transmitterId, 'tx-tv');
  store.setFollowStage(9);
  assert.equal(useCommStore.getState().activeRoom, 'living_room');
  assert.equal(useCommStore.getState().selectedObjectId, 'rx-tv');
  assert.equal(useCommStore.getState().rxXrayOpen, false);
  store.stopFollowSignal();
  store.enterRoom('living_room');
  assert.equal(useCommStore.getState().selectedRxId, 'rx-tv');
  store.selectObject('rx-home');
  store.enterRoom('living_room');
  store.exitBuilding();

  console.log('✓ Test 18 passed: Follow My Signal 10-stage guided workflow');
}

// 19. Receiver X-Ray mode, exploded factor & clickable block selection
{
  const store = useCommStore.getState();
  store.openReceiverXray('rx-park');
  assert.equal(useCommStore.getState().rxXrayOpen, true);
  assert.equal(useCommStore.getState().selectedRxId, 'rx-park');

  store.setRxExplodedFactor(0.95);
  assert.equal(useCommStore.getState().rxExplodedFactor, 0.95);

  store.selectObject('rx_block:rf_frontend');
  assert.equal(useCommStore.getState().selectedRxBlockId, 'rf_frontend');

  store.closeReceiverXray();
  assert.equal(useCommStore.getState().rxXrayOpen, false);
  console.log('✓ Test 19 passed: Receiver X-Ray exploded view & block inspection');
}

// 20. Audio upload/trim & broadcast on/off causality on shared SignalSession
{
  const store = useCommStore.getState();
  const customSamples = synthesizeSourceBuffer('sine', 660, 0.9, 0.8, PROCESSING_SAMPLE_RATE);
  store.setAudioSource({
    ...customSamples,
    sourceType: 'audio_file',
    label: 'Test Voice File',
  });
  const afterUpload = useCommStore.getState().signalSession;
  assert.equal(useCommStore.getState().audioSource.label, 'Test Voice File');
  assert.equal(useCommStore.getState().lastAffectedFromStage, 0);

  store.updateAudioSourceTrim(0.1, 0.6);
  const afterTrim = useCommStore.getState().signalSession;
  assert.ok(afterTrim.durationSec < afterUpload.durationSec, 'Trimming must shorten SignalSession buffer');

  // Turning off broadcast station must collapse recovered correlation / drop Rx link
  store.updateTransmitter('tx-radio', { enabled: false });
  const offSession = useCommStore.getState().signalSession;
  assert.equal(offSession.linkBudget.status, 'offline');
  assert.ok(offSession.comparison.outputSnrDB < 5, 'Disabled TX must collapse output SNR');

  // Re-enable broadcast station
  store.updateTransmitter('tx-radio', { enabled: true });
  assert.equal(useCommStore.getState().signalSession.linkBudget.status, 'clear');
  console.log('✓ Test 20 passed: Audio source trim & TX broadcast causality on SignalSession');
}

// 21. Guided Experiments preset application & completion tracking
{
  const store = useCommStore.getState();
  store.applyExperimentPreset('exp-am-overmod');
  const expState = useCommStore.getState();
  const radioTx = expState.transmitters.find((t) => t.id === 'tx-radio');
  assert.equal(expState.activeExperimentId, 'exp-am-overmod');
  assert.equal(radioTx?.modulation, 'AM');
  assert.ok((radioTx?.modulationIndex ?? 0) > 1, 'Overmodulation preset must set mu > 1');
  assert.ok(
    expState.signalSession.comparison.rmsError > 0.05,
    'Overmodulated envelope detector must introduce distortion error'
  );

  store.markExperimentCompleted('exp-am-overmod');
  assert.ok(useCommStore.getState().completedExperiments.includes('exp-am-overmod'));
  console.log('✓ Test 21 passed: Guided experiment presets & completion tracking');
}

// 22. Worked foundation examples exposed by iSimulations
{
  const convolution = convolutionExample(0.5, 0.5, false, 0);
  approxEqual(convolution.output[convolution.outputIndex], 0.5, 1e-10, 'Sampled rectangular overlap at zero shift');
  const halfway = convolution.outputIndex + 10;
  approxEqual(convolution.output[halfway], 0.25, 1e-10, 'Triangular output falls linearly with shift');
  assert.ok(convolution.maxError < 1e-12, 'Direct and frequency-domain convolution must agree');
  assert.equal(convolution.output[0], 0);

  const pulse = pulseTransform(20);
  approxEqual(pulse.energyTime, 0.02, 1 / 4096, 'Pulse energy equals its sampled width');
  approxEqual(pulse.energyFrequency, pulse.energyTime, 1e-12, 'Parseval equality');
  approxEqual(pulse.firstNullHz, 50, 0.4, 'Sinc first null');
  const series = buildFourierComposition({
    fundamentalHz: 128, sampleRateHz: 16384, numSamples: 512,
    harmonics: [{ order: 1, amplitude: 4 / Math.PI, phaseDeg: 0 }],
  });
  approxEqual(series.signal[32], 4 / Math.PI, 1e-12, 'First harmonic of the square wave at a quarter period');

  const bernoulli = distributionExample('bernoulli', 0.3, 417);
  approxEqual(bernoulli.expectedVariance, 0.21, 1e-12, 'Bernoulli theoretical variance');
  approxEqual(bernoulli.sampleMean, 0.3, 0.035, 'Seeded Bernoulli sample mean');
  approxEqual(bernoulli.sampleVariance, 0.21, 0.025, 'Seeded Bernoulli sample variance');

  const white = processExample('gaussian_white', 1, 418);
  const colored = processExample('gaussian_colored', 1, 418);
  const constant = processExample('constant', 1, 418);
  approxEqual(white.correlation[32], 1, 0.12, 'White-noise power at zero lag');
  assert.ok(Math.abs(white.correlation[33]) < 0.1, 'White-noise autocorrelation drops at nonzero lag');
  assert.ok(colored.correlation[33] > 0.5, 'Colored-noise samples are correlated');
  assert.ok(constant.psd[0] > 0 && Math.max(...constant.psd.slice(1)) < 1e-15, 'A random constant has spectral power only at DC');
  console.log('✓ Test 22 passed: worked foundation labs');
}

// 23. Shared DSP results and station mapping for the four AM lessons
{
  const settings = {
    lesson: 'am', index: 1.55, detector: 'envelope', phaseDeg: 0,
    sideband: 'USB', fineOffsetHz: 0, vestige: 0.25, receiverBandwidth: 160,
  } as const;
  const envelope = runCourseAm(settings);
  const coherent = runCourseAm({ ...settings, detector: 'synchronous' });
  const dsb = runCourseAm({ ...settings, lesson: 'dsb-sc' });
  const nullPhase = runCourseAm({ ...settings, lesson: 'dsb-sc', phaseDeg: 90 });
  const usb = runCourseAm({ ...settings, lesson: 'ssb', fineOffsetHz: 250 });
  const lsb = runCourseAm({ ...settings, lesson: 'ssb', sideband: 'LSB', fineOffsetHz: 250 });
  assert.ok(envelope.recoveredRms < coherent.recoveredRms * 0.85, 'Envelope folds and reduces recovered RMS above μ=1');
  assert.ok(nullPhase.recoveredRms < dsb.recoveredRms * 0.01, 'At 90 degrees coherent DSB-SC recovery approaches zero');
  const dbAt = (result: ReturnType<typeof runCourseAm>, frequency: number) =>
    result.spectrum.magnitudesDB[result.spectrum.freqsHz.indexOf(frequency)];
  const low = AM_CARRIER_HZ - AM_MESSAGE_HZ;
  const high = AM_CARRIER_HZ + AM_MESSAGE_HZ;
  assert.ok(dbAt(dsb, low) - dbAt(dsb, AM_CARRIER_HZ) > 45, 'DSB-SC suppresses the carrier');
  assert.ok(dbAt(usb, high) - dbAt(usb, low) > 45, 'USB suppresses the lower sideband');
  assert.ok(dbAt(lsb, low) - dbAt(lsb, high) > 45, 'LSB suppresses the upper sideband');
  approxEqual(usb.recoveredPeakHz, AM_MESSAGE_HZ - 250, 12, 'USB shifts down with higher LO frequency');
  approxEqual(lsb.recoveredPeakHz, AM_MESSAGE_HZ + 250, 12, 'LSB shifts up with higher LO frequency');

  const tvWide = runCourseTv(0.25, 160);
  const tvNarrow = runCourseTv(0.25, 20);
  assert.ok(tvWide.psnrDB > 45, 'Known TV pattern recovers at wide bandwidth and high SNR');
  assert.ok(tvNarrow.psnrDB < tvWide.psnrDB - 15, 'Narrowing TV bandwidth removes picture detail');

  for (const lesson of AM_LESSON_IDS) {
    const store = useCommStore.getState();
    const { scheme, experiment } = AM_LESSONS[lesson];
    store.applyExperimentPreset(experiment);
    store.startFollowSignal();
    const world = useCommStore.getState();
    assert.equal(world.transmitters.find((tx) => tx.id === world.selectedTxId)?.modulation, scheme);
    assert.equal(world.activeExperimentId, experiment);
    assert.equal(world.followStageIndex, 0);
    store.setFollowStage(9);
    assert.equal(useCommStore.getState().selectedObjectId, world.selectedRxId);
    store.stopFollowSignal();
  }
  console.log('✓ Test 23 passed: AM bench results, recovered TV and all four world presets');
}

console.log('ALL 23 VERIFICATION TESTS PASSED.');
