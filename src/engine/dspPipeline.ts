import { evaluateLinkBudget } from './channel';
import {
  ChannelEnvironmentConfig,
  LinkBudgetResult,
  MessageSourceType,
  ReceiverConfig,
  TransmitterConfig,
} from './types';

export interface AudioSourceBuffer {
  id: string;
  label: string;
  sourceType: MessageSourceType;
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
}

export interface AudioConditionerConfig {
  inputGain: number;
  highPassHz: number;
  lowPassHz: number;
  normalize: boolean;
}

export interface ReceiverDspConfig {
  loPhaseOffsetRad: number;
  loFreqOffsetHz: number;
  interferenceEnabled: boolean;
  interferenceFreqHz: number;
  interferenceLevelDB: number;
  playbackNormalize: boolean;
}

export interface ConditionerMeasurements {
  peak: number;
  rms: number;
  clippedSamples: number;
  sampleRate: number;
  durationSec: number;
  bandwidthHz: number;
}

export interface ComparisonMetrics {
  inputSnrDB: number;
  outputSnrDB: number;
  rmsError: number;
  nmse: number;
  correlation: number;
  groupDelaySamples: number;
  delayMs: number;
}

export interface SignalSession {
  sessionId: string;
  noiseSeed: number;
  processingSampleRate: number;
  durationSec: number;
  rawTrimmedSamples: Float32Array;
  conditionedMessage: Float32Array;
  conditionerStats: ConditionerMeasurements;
  txComplexI: Float32Array;
  txComplexQ: Float32Array;
  rxComplexI: Float32Array;
  rxComplexQ: Float32Array;
  filteredI: Float32Array;
  filteredQ: Float32Array;
  demodulatedRaw: Float32Array;
  reconstructedAudio: Float32Array;
  reconstructedRawGain: Float32Array;
  errorSignal: Float32Array;
  linkBudget: LinkBudgetResult;
  comparison: ComparisonMetrics;
  effectiveFmDeviationHz: number;
  visualCarrierHz: number;
  preview: {
    timeAxisMs: number[];
    original: number[];
    conditioned: number[];
    carrier: number[];
    modulated: number[];
    received: number[];
    filtered: number[];
    demodulated: number[];
    reconstructed: number[];
    error: number[];
  };
}

export const PROCESSING_SAMPLE_RATE = 24000;
export const MAX_SESSION_SECONDS = 12;

function createSeededGaussian(seed: number): () => number {
  let state = seed >>> 0 || 1;
  const nextUniform = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state + 1) / 4294967297;
  };
  return () => {
    const u1 = Math.max(1e-7, nextUniform());
    const u2 = nextUniform();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
}

/**
 * Generates an AudioSourceBuffer from built-in synthesized sources.
 */
export function synthesizeSourceBuffer(
  sourceType: MessageSourceType,
  freqHz: number,
  amplitude: number,
  durationSec = 2.5,
  sampleRate = PROCESSING_SAMPLE_RATE
): AudioSourceBuffer {
  const numSamples = Math.max(256, Math.floor(durationSec * sampleRate));
  const samples = new Float32Array(numSamples);

  if (sourceType === 'voice_demo') {
    // Rich formant-modulated warm station chime + speech-cadence envelope
    const notes = [392.0, 493.88, 587.33, 659.25, 587.33, 493.88];
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const step = Math.floor(t / 0.36) % notes.length;
      const f = notes[step];
      const env = Math.sin(Math.min(1, ((t % 0.36) / 0.04)) * (Math.PI / 2)) *
        Math.exp(-((t % 0.36) * 2.1));
      const val =
        (0.55 * Math.sin(2 * Math.PI * f * t) +
          0.28 * Math.sin(2 * Math.PI * 2 * f * t + 0.4) +
          0.14 * Math.sin(2 * Math.PI * 3 * f * t)) *
        (0.35 + 0.65 * env);
      samples[i] = val * amplitude;
    }
  } else {
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const phase = 2 * Math.PI * freqHz * t;
      let val = 0;
      if (sourceType === 'sine') {
        val = Math.sin(phase);
      } else if (sourceType === 'square') {
        let s = 0;
        for (let k = 1; k <= 13; k += 2) s += Math.sin(k * phase) / k;
        val = (4 / Math.PI) * s;
      } else if (sourceType === 'triangle') {
        let s = 0;
        for (let k = 0; k < 6; k++) {
          const n = 2 * k + 1;
          s += ((k % 2 === 0 ? 1 : -1) * Math.sin(n * phase)) / (n * n);
        }
        val = (8 / (Math.PI * Math.PI)) * s;
      } else {
        // composite multi-tone
        val =
          0.55 * Math.sin(phase) +
          0.3 * Math.sin(2 * phase + 0.3) +
          0.15 * Math.sin(3 * phase - 0.5);
      }
      samples[i] = val * amplitude;
    }
  }

  return {
    id: `synth-${sourceType}-${freqHz}`,
    label:
      sourceType === 'voice_demo'
        ? 'Signal Valley Station Chime'
        : `${sourceType.charAt(0).toUpperCase() + sourceType.slice(1)} (${freqHz} Hz)`,
    sourceType,
    samples,
    sampleRate,
    durationSec: numSamples / sampleRate,
    trimStartSec: 0,
    trimEndSec: numSamples / sampleRate,
  };
}

/**
 * Resamples audio with simple box anti-aliasing when downsampling.
 */
export function resampleAudio(
  input: Float32Array,
  srcRate: number,
  dstRate: number
): Float32Array {
  if (srcRate === dstRate || input.length === 0) {
    return new Float32Array(input);
  }
  const ratio = srcRate / dstRate;
  const outLen = Math.max(16, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);

  if (ratio > 1.2) {
    const winHalf = Math.max(1, Math.floor(ratio * 0.5));
    for (let i = 0; i < outLen; i++) {
      const center = Math.floor(i * ratio);
      const start = Math.max(0, center - winHalf);
      const end = Math.min(input.length - 1, center + winHalf);
      let sum = 0;
      for (let k = start; k <= end; k++) sum += input[k];
      out[i] = sum / (end - start + 1);
    }
  } else {
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = input[Math.min(input.length - 1, idx)];
      const b = input[Math.min(input.length - 1, idx + 1)];
      out[i] = a + (b - a) * frac;
    }
  }
  return out;
}

/**
 * 2nd-order Biquad filter (real or complex I/Q).
 */
function applyBiquadLowPass(
  signal: Float32Array,
  cutoffHz: number,
  sampleRate: number
): Float32Array {
  const fc = Math.max(40, Math.min(sampleRate * 0.45, cutoffHz));
  const w0 = (2 * Math.PI * fc) / sampleRate;
  const cosW = Math.cos(w0);
  const alpha = Math.sin(w0) / Math.SQRT2;
  const a0 = 1 + alpha;
  const b0 = ((1 - cosW) / 2) / a0;
  const b1 = (1 - cosW) / a0;
  const b2 = b0;
  const a1 = (-2 * cosW) / a0;
  const a2 = (1 - alpha) / a0;

  const out = new Float32Array(signal.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < signal.length; i++) {
    const x0 = signal[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

function applyOnePoleHighPass(
  signal: Float32Array,
  cutoffHz: number,
  sampleRate: number
): Float32Array {
  if (cutoffHz <= 1) return new Float32Array(signal);
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  const out = new Float32Array(signal.length);
  let prevY = 0;
  let prevX = signal[0] ?? 0;
  for (let i = 0; i < signal.length; i++) {
    const x = signal[i];
    const y = alpha * (prevY + x - prevX);
    out[i] = y;
    prevY = y;
    prevX = x;
  }
  return out;
}

/**
 * 63-tap Blackman-windowed FIR Hilbert transformer for real-time O(N) SSB generation.
 */
function buildHilbertKernel(halfLen = 31): Float32Array {
  const len = halfLen * 2 + 1;
  const h = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const n = i - halfLen;
    if (n === 0 || n % 2 === 0) {
      h[i] = 0;
    } else {
      const w =
        0.42 -
        0.5 * Math.cos((2 * Math.PI * i) / (len - 1)) +
        0.08 * Math.cos((4 * Math.PI * i) / (len - 1));
      h[i] = (2 / (Math.PI * n)) * w;
    }
  }
  return h;
}

const HILBERT_KERNEL = buildHilbertKernel(31);

function firHilbert(signal: Float32Array): Float32Array {
  const half = 31;
  const out = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i++) {
    let acc = 0;
    for (let k = -half; k <= half; k += 2) {
      const idx = i - k;
      if (idx >= 0 && idx < signal.length) {
        acc += signal[idx] * HILBERT_KERNEL[k + half];
      }
    }
    out[i] = acc;
  }
  return out;
}

/**
 * Stage 1: MessageConditioner
 */
export function conditionMessageSignal(
  rawSamples: Float32Array,
  sampleRate: number,
  cfg: AudioConditionerConfig
): { conditioned: Float32Array; stats: ConditionerMeasurements } {
  const gained = new Float32Array(rawSamples.length);
  for (let i = 0; i < rawSamples.length; i++) {
    gained[i] = rawSamples[i] * cfg.inputGain;
  }
  const hp = applyOnePoleHighPass(gained, cfg.highPassHz, sampleRate);
  const lp = applyBiquadLowPass(hp, cfg.lowPassHz, sampleRate);

  let peak = 0;
  let sumSq = 0;
  let clippedSamples = 0;
  for (let i = 0; i < lp.length; i++) {
    const a = Math.abs(lp[i]);
    if (a > peak) peak = a;
    if (a > 1.0) clippedSamples++;
    sumSq += lp[i] * lp[i];
  }

  const conditioned = new Float32Array(lp.length);
  const scale = cfg.normalize && peak > 1e-6 ? 1 / peak : 1;
  for (let i = 0; i < lp.length; i++) {
    conditioned[i] = Math.max(-1.25, Math.min(1.25, lp[i] * scale));
  }

  let finalPeak = 0;
  let finalSq = 0;
  for (let i = 0; i < conditioned.length; i++) {
    const a = Math.abs(conditioned[i]);
    if (a > finalPeak) finalPeak = a;
    finalSq += conditioned[i] * conditioned[i];
  }

  return {
    conditioned,
    stats: {
      peak: Number(finalPeak.toFixed(4)),
      rms: Number(Math.sqrt(finalSq / Math.max(1, conditioned.length)).toFixed(4)),
      clippedSamples,
      sampleRate,
      durationSec: Number((conditioned.length / sampleRate).toFixed(3)),
      bandwidthHz: Math.max(100, cfg.lowPassHz - cfg.highPassHz),
    },
  };
}

/**
 * Runs the complete end-to-end complex baseband SignalSession pipeline:
 * Source -> Conditioner -> Modulator -> Channel -> Receiver Filter -> Demodulator -> Reconstruction.
 */
export function runEndToEndSignalSession(params: {
  source: AudioSourceBuffer;
  conditioner: AudioConditionerConfig;
  tx: TransmitterConfig;
  rx: ReceiverConfig;
  env: ChannelEnvironmentConfig;
  rxDsp: ReceiverDspConfig;
  noiseSeed?: number;
  sessionId?: string;
}): SignalSession {
  const { source, conditioner, tx, rx, env, rxDsp } = params;
  const noiseSeed = params.noiseSeed ?? 1337;
  const fs = PROCESSING_SAMPLE_RATE;

  // Trim & resample source to bounded processing sample rate
  const startIdx = Math.max(0, Math.floor(source.trimStartSec * source.sampleRate));
  const endIdx = Math.min(
    source.samples.length,
    Math.max(startIdx + 16, Math.floor(source.trimEndSec * source.sampleRate))
  );
  const maxSrcSamples = Math.floor(MAX_SESSION_SECONDS * source.sampleRate);
  const boundedEnd = Math.min(endIdx, startIdx + maxSrcSamples);
  const trimmed = source.samples.subarray(startIdx, boundedEnd);
  const rawTrimmedSamples = resampleAudio(trimmed, source.sampleRate, fs);
  const n = rawTrimmedSamples.length;

  // 1. Message Conditioner
  const { conditioned: conditionedMessage, stats: conditionerStats } =
    conditionMessageSignal(rawTrimmedSamples, fs, conditioner);

  // 2. Complex Baseband Modulator
  const txComplexI = new Float32Array(n);
  const txComplexQ = new Float32Array(n);

  // Baseband FM deviation mapped proportionally into alias-free audio baseband (< 0.35 * fs)
  const effectiveFmDeviationHz = Math.min(
    fs * 0.35,
    Math.max(300, tx.fmDeviationKHz * 95)
  );

  if (!tx.enabled) {
    // Transmitter off: zero radiated RF envelope
  } else if (tx.modulation === 'AM') {
    for (let i = 0; i < n; i++) {
      txComplexI[i] = 1 + tx.modulationIndex * conditionedMessage[i];
      txComplexQ[i] = 0;
    }
  } else if (tx.modulation === 'DSB-SC') {
    for (let i = 0; i < n; i++) {
      txComplexI[i] = conditionedMessage[i];
      txComplexQ[i] = 0;
    }
  } else if (tx.modulation === 'SSB') {
    const hilb = firHilbert(conditionedMessage);
    for (let i = 0; i < n; i++) {
      txComplexI[i] = conditionedMessage[i];
      txComplexQ[i] = hilb[i]; // USB analytic signal
    }
  } else if (tx.modulation === 'FM') {
    let phase = 0;
    const stepScale = (2 * Math.PI * effectiveFmDeviationHz) / fs;
    for (let i = 0; i < n; i++) {
      phase += stepScale * conditionedMessage[i];
      txComplexI[i] = Math.cos(phase);
      txComplexQ[i] = Math.sin(phase);
    }
  } else {
    // PM
    for (let i = 0; i < n; i++) {
      const ph = tx.pmSensitivityRad * conditionedMessage[i];
      txComplexI[i] = Math.cos(ph);
      txComplexQ[i] = Math.sin(ph);
    }
  }

  // 3. Channel Processor (Physical Link Budget + Complex AWGN + Optional Multipath & Interference)
  const linkBudget = evaluateLinkBudget(tx, rx, env);
  let txPower = 0;
  for (let i = 0; i < n; i++) {
    txPower += txComplexI[i] * txComplexI[i] + txComplexQ[i] * txComplexQ[i];
  }
  txPower /= Math.max(1, n);

  const snrPreLinear = Math.pow(10, Math.max(-15, Math.min(60, linkBudget.snrPreDB)) / 10);
  // Calibrate noise variance against signal power and pre-detection SNR
  const activeSigPower = tx.enabled ? Math.max(1e-4, txPower) : 0.25;
  const noisePowerTotal = activeSigPower / snrPreLinear;
  const noiseStdPerDim = Math.sqrt(noisePowerTotal * 0.5);
  const randNormal = createSeededGaussian(noiseSeed);

  const rxComplexI = new Float32Array(n);
  const rxComplexQ = new Float32Array(n);
  const multipathDelaySamples = Math.round(0.003 * fs); // 3 ms echo if multipath enabled
  const intAmp = rxDsp.interferenceEnabled
    ? Math.sqrt(activeSigPower) * Math.pow(10, rxDsp.interferenceLevelDB / 20)
    : 0;

  for (let i = 0; i < n; i++) {
    let sigI = txComplexI[i];
    let sigQ = txComplexQ[i];
    if (env.multipathEnabled && i >= multipathDelaySamples) {
      sigI = 0.82 * sigI + 0.35 * txComplexI[i - multipathDelaySamples];
      sigQ = 0.82 * sigQ + 0.35 * txComplexQ[i - multipathDelaySamples];
    }
    if (intAmp > 0) {
      const intPhase = (2 * Math.PI * rxDsp.interferenceFreqHz * i) / fs;
      sigI += intAmp * Math.cos(intPhase);
      sigQ += intAmp * Math.sin(intPhase);
    }
    rxComplexI[i] = sigI + randNormal() * noiseStdPerDim;
    rxComplexQ[i] = sigQ + randNormal() * noiseStdPerDim;
  }

  // 4. Receiver Tuning Frequency Shift & IF Channel-Selectivity Filter
  // Map MHz tuning error into complex baseband shift so detuning slides outside filter passband
  const freqErrorHz = (tx.carrierFreqMHz - rx.tunedFreqMHz) * 1e6 + rxDsp.loFreqOffsetHz;
  // Scale MHz error gently so ±0.2 MHz shows clear skirt attenuation
  const shiftedI = new Float32Array(n);
  const shiftedQ = new Float32Array(n);
  const effectiveShiftHz = Math.max(-fs * 0.48, Math.min(fs * 0.48, freqErrorHz * 0.04));

  for (let i = 0; i < n; i++) {
    const theta = (2 * Math.PI * effectiveShiftHz * i) / fs + rxDsp.loPhaseOffsetRad;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    shiftedI[i] = rxComplexI[i] * c + rxComplexQ[i] * s;
    shiftedQ[i] = rxComplexQ[i] * c - rxComplexI[i] * s;
  }

  // Receiver channel low-pass filter cutoff = half of receiver bandwidth (scaled cleanly to audio/FM range)
  const filterCutoffHz = Math.max(250, Math.min(fs * 0.44, rx.bandwidthKHz * 42));
  const filteredI = applyBiquadLowPass(shiftedI, filterCutoffHz, fs);
  const filteredQ = applyBiquadLowPass(shiftedQ, filterCutoffHz, fs);

  // 5. Demodulator
  const demodulatedRaw = new Float32Array(n);
  if (tx.enabled) {
    if (tx.modulation === 'AM' && rx.amDetector === 'envelope') {
      // Actual complex envelope magnitude |r_f[n]| -> exhibits authentic overmodulation distortion when mu > 1!
      const envMag = new Float32Array(n);
      let mean = 0;
      for (let i = 0; i < n; i++) {
        const mag = Math.hypot(filteredI[i], filteredQ[i]);
        envMag[i] = mag;
        mean += mag;
      }
      mean /= Math.max(1, n);
      const invMu = 1 / Math.max(0.05, tx.modulationIndex);
      for (let i = 0; i < n; i++) {
        demodulatedRaw[i] = (envMag[i] - mean) * invMu;
      }
    } else if (tx.modulation === 'AM' || tx.modulation === 'DSB-SC' || tx.modulation === 'SSB') {
      let mean = 0;
      for (let i = 0; i < n; i++) mean += filteredI[i];
      mean /= Math.max(1, n);
      const invScale = tx.modulation === 'AM' ? 1 / Math.max(0.05, tx.modulationIndex) : 1;
      for (let i = 0; i < n; i++) {
        demodulatedRaw[i] =
          (tx.modulation === 'AM' ? filteredI[i] - mean : filteredI[i]) * invScale;
      }
    } else if (tx.modulation === 'FM') {
      // Quadrature phase-difference discriminator: arg(r[n] * conj(r[n-1]))
      const invGain = fs / (2 * Math.PI * effectiveFmDeviationHz);
      for (let i = 1; i < n; i++) {
        const cross = filteredI[i - 1] * filteredQ[i] - filteredQ[i - 1] * filteredI[i];
        const dot = filteredI[i - 1] * filteredI[i] + filteredQ[i - 1] * filteredQ[i];
        demodulatedRaw[i] = Math.atan2(cross, dot) * invGain;
      }
      demodulatedRaw[0] = demodulatedRaw[1] ?? 0;
    } else {
      // PM phase unwrapping demodulator
      let prevPhase = Math.atan2(filteredQ[0] ?? 0, filteredI[0] ?? 1);
      let unwrapped = prevPhase;
      const invKp = 1 / Math.max(0.05, tx.pmSensitivityRad);
      for (let i = 0; i < n; i++) {
        const ph = Math.atan2(filteredQ[i], filteredI[i]);
        let d = ph - prevPhase;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        unwrapped += d;
        prevPhase = ph;
        demodulatedRaw[i] = unwrapped * invKp;
      }
      // Remove any slow DC drift
      const mean = demodulatedRaw.reduce((a, b) => a + b, 0) / Math.max(1, n);
      for (let i = 0; i < n; i++) demodulatedRaw[i] -= mean;
    }
  }

  // 6. Audio Reconstruction Filter & Optional Playback Normalization
  const reconLP = applyBiquadLowPass(
    demodulatedRaw,
    Math.min(conditioner.lowPassHz, 7500),
    fs
  );
  const reconstructedRawGain = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    reconstructedRawGain[i] = Math.max(-1.5, Math.min(1.5, reconLP[i]));
  }

  const reconstructedAudio = new Float32Array(reconstructedRawGain);
  if (rxDsp.playbackNormalize) {
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.abs(reconstructedAudio[i]);
      if (a > peak) peak = a;
    }
    if (peak > 1e-4) {
      const normScale = Math.min(4, 0.9 / peak);
      for (let i = 0; i < n; i++) reconstructedAudio[i] *= normScale;
    }
  }

  // 7. Time-Aligned Reconstruction Comparison Metrics (using unnormalized reconstructedRawGain!)
  const maxLag = Math.min(96, Math.floor(n / 6));
  let bestLag = 0;
  let bestCorr = -Infinity;
  for (let lag = 0; lag <= maxLag; lag++) {
    let dot = 0;
    const len = n - lag;
    const step = Math.max(1, Math.floor(len / 512));
    for (let i = 0; i < len; i += step) {
      dot += conditionedMessage[i] * reconstructedRawGain[i + lag];
    }
    if (dot > bestCorr) {
      bestCorr = dot;
      bestLag = lag;
    }
  }

  const alignedLen = Math.max(1, n - bestLag);
  const errorSignal = new Float32Array(n);
  let refPow = 0;
  let errPow = 0;
  let rxPow = 0;
  let crossDot = 0;

  for (let i = 0; i < alignedLen; i++) {
    const ref = conditionedMessage[i];
    const rec = reconstructedRawGain[i + bestLag];
    const err = rec - ref;
    errorSignal[i] = err;
    refPow += ref * ref;
    errPow += err * err;
    rxPow += rec * rec;
    crossDot += ref * rec;
  }

  const rmsError = Math.sqrt(errPow / alignedLen);
  const nmse = refPow > 1e-8 ? errPow / refPow : 1;
  const correlation =
    refPow > 1e-8 && rxPow > 1e-8 ? crossDot / Math.sqrt(refPow * rxPow) : 0;
  const outputSnrDB =
    errPow > 1e-9 && refPow > 1e-9
      ? 10 * Math.log10(refPow / errPow)
      : tx.enabled
        ? 45
        : -40;

  // 8. Build compact 512-point visual preview slice (from steady middle segment or beginning)
  const previewCount = 512;
  const windowSamples = Math.min(n, Math.round(0.025 * fs)); // 25 ms inspection window
  const offset = n > windowSamples * 2 ? Math.floor(n * 0.2) : 0;
  const visualCarrierHz = 3600; // Illustrative scaled carrier for time-domain plot clarity

  const timeAxisMs: number[] = [];
  const original: number[] = [];
  const conditioned: number[] = [];
  const carrier: number[] = [];
  const modulated: number[] = [];
  const received: number[] = [];
  const filtered: number[] = [];
  const demodulated: number[] = [];
  const reconstructed: number[] = [];
  const error: number[] = [];

  for (let p = 0; p < previewCount; p++) {
    const idx = Math.min(n - 1, offset + Math.floor((p / (previewCount - 1)) * (windowSamples - 1)));
    const tSec = idx / fs;
    const wcT = 2 * Math.PI * visualCarrierHz * tSec;
    const cosW = Math.cos(wcT);
    const sinW = Math.sin(wcT);

    timeAxisMs.push(Number(((tSec - offset / fs) * 1000).toFixed(3)));
    original.push(rawTrimmedSamples[idx]);
    conditioned.push(conditionedMessage[idx]);
    carrier.push(cosW);
    modulated.push(txComplexI[idx] * cosW - txComplexQ[idx] * sinW);
    received.push(rxComplexI[idx] * cosW - rxComplexQ[idx] * sinW);
    filtered.push(filteredI[idx] * cosW - filteredQ[idx] * sinW);
    demodulated.push(demodulatedRaw[idx]);
    reconstructed.push(reconstructedRawGain[idx]);
    error.push(errorSignal[idx]);
  }

  return {
    sessionId: params.sessionId ?? `sess-${Date.now()}`,
    noiseSeed,
    processingSampleRate: fs,
    durationSec: Number((n / fs).toFixed(3)),
    rawTrimmedSamples,
    conditionedMessage,
    conditionerStats,
    txComplexI,
    txComplexQ,
    rxComplexI,
    rxComplexQ,
    filteredI,
    filteredQ,
    demodulatedRaw,
    reconstructedAudio,
    reconstructedRawGain,
    errorSignal,
    linkBudget,
    comparison: {
      inputSnrDB: linkBudget.snrPreDB,
      outputSnrDB: Number(outputSnrDB.toFixed(2)),
      rmsError: Number(rmsError.toFixed(4)),
      nmse: Number(nmse.toFixed(4)),
      correlation: Number(correlation.toFixed(4)),
      groupDelaySamples: bestLag,
      delayMs: Number(((bestLag / fs) * 1000).toFixed(2)),
    },
    effectiveFmDeviationHz,
    visualCarrierHz,
    preview: {
      timeAxisMs,
      original,
      conditioned,
      carrier,
      modulated,
      received,
      filtered,
      demodulated,
      reconstructed,
      error,
    },
  };
}
