import { hilbertTransform } from './fft';
import {
  AnalogModulationScheme,
  MessageSourceType,
  TransmitterConfig,
  WaveformBundle,
} from './types';

/**
 * Deterministic pseudo-random normal variate (Box-Muller with LCG seed)
 * so waveform graphs and tests remain reproducible while sounding realistic.
 */
function createSeededNoiseGenerator(seed = 1337): () => number {
  let state = seed >>> 0;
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
 * Generates normalized baseband message signal m(t) in [-1, 1] * amplitude.
 */
export function generateMessageSamples(
  source: MessageSourceType,
  freqHz: number,
  amplitude: number,
  sampleRateHz: number,
  numSamples: number,
  phaseOffset = 0,
  customBuffer?: number[]
): number[] {
  const out = new Array<number>(numSamples);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRateHz;
    const phase = 2 * Math.PI * freqHz * t + phaseOffset;
    let val = 0;

    switch (source) {
      case 'sine':
        val = Math.sin(phase);
        break;
      case 'square': {
        // Band-limited Fourier approximation (first 7 odd harmonics) for clean DSP behavior
        let s = 0;
        for (let k = 1; k <= 13; k += 2) {
          s += Math.sin(k * phase) / k;
        }
        val = (4 / Math.PI) * s;
        break;
      }
      case 'triangle': {
        let s = 0;
        for (let k = 0; k < 6; k++) {
          const n = 2 * k + 1;
          const sign = k % 2 === 0 ? 1 : -1;
          s += (sign * Math.sin(n * phase)) / (n * n);
        }
        val = (8 / (Math.PI * Math.PI)) * s;
        break;
      }
      case 'composite':
        val =
          0.55 * Math.sin(phase) +
          0.3 * Math.sin(2 * phase + 0.4) +
          0.15 * Math.sin(3 * phase - 0.6);
        break;
      case 'voice_demo':
        // Speech-like formant envelope + pitch harmonics
        val =
          0.5 * Math.sin(phase) +
          0.32 * Math.sin(2.1 * phase + 0.5) +
          0.18 * Math.sin(3.4 * phase);
        val *= 0.65 + 0.35 * Math.sin(2 * Math.PI * (freqHz * 0.15) * t);
        break;
      case 'audio_file':
      case 'mic':
        if (customBuffer && customBuffer.length > 0) {
          val = customBuffer[i % customBuffer.length];
        } else {
          val = Math.sin(phase);
        }
        break;
    }

    out[i] = Math.max(-1.25, Math.min(1.25, val * amplitude));
  }
  return out;
}

/**
 * Simple zero-phase 1-pole bidirectional low-pass filter for envelope/product detection.
 */
function lowPassFilter(signal: number[], cutoffNorm: number): number[] {
  const alpha = Math.min(0.98, Math.max(0.01, cutoffNorm));
  const fwd = new Array<number>(signal.length);
  fwd[0] = signal[0];
  for (let i = 1; i < signal.length; i++) {
    fwd[i] = fwd[i - 1] + alpha * (signal[i] - fwd[i - 1]);
  }
  const bwd = new Array<number>(signal.length);
  bwd[signal.length - 1] = fwd[signal.length - 1];
  for (let i = signal.length - 2; i >= 0; i--) {
    bwd[i] = bwd[i + 1] + alpha * (fwd[i] - bwd[i + 1]);
  }
  return bwd;
}

function removeDC(signal: number[]): number[] {
  const mean = signal.reduce((a, b) => a + b, 0) / Math.max(1, signal.length);
  return signal.map((v) => v - mean);
}

/**
 * Simulates the complete analog modulation -> AWGN channel -> demodulation chain.
 *
 * Uses a scaled visual carrier frequency `visualCarrierHz` so that time-domain
 * waveforms clearly show carrier cycles inside the message envelope without aliasing.
 * Physical RF frequencies (MHz) are handled identically in the link budget & spectrum center.
 */
export function simulateAnalogWaveformChain(
  tx: TransmitterConfig,
  snrPreDB: number,
  amDetector: 'envelope' | 'synchronous' = 'envelope',
  numSamples = 512,
  customMessageBuffer?: number[]
): WaveformBundle {
  const fm = Math.max(50, tx.messageFreqHz);
  // Capture 3 full cycles of the fundamental message
  const durationSec = 3 / fm;
  const sampleRateHz = numSamples / durationSec;

  // Visual carrier frequency chosen at ~16x message frequency (well below Nyquist = numSamples/6)
  const visualCarrierHz = fm * 16;

  const message = generateMessageSamples(
    tx.messageSource,
    fm,
    tx.messageAmplitude,
    sampleRateHz,
    numSamples,
    0,
    customMessageBuffer
  );

  const timeAxisMs = new Array<number>(numSamples);
  const carrier = new Array<number>(numSamples);
  const modulated = new Array<number>(numSamples);
  const envelopeUpper = new Array<number>(numSamples);

  const scheme: AnalogModulationScheme = tx.modulation;
  const mu = tx.modulationIndex;
  const fmBeta = (tx.fmDeviationKHz * 1000) / fm;
  // Scale visual FM deviation so cycles visibly compress/expand without aliasing
  const visualBeta = Math.min(5.0, Math.max(0.2, fmBeta * 0.45));
  const kp = tx.pmSensitivityRad;

  let hilbertM: number[] | null = null;
  if (scheme === 'SSB') {
    hilbertM = hilbertTransform(message);
  }

  let integralM = 0;
  const dt = 1 / sampleRateHz;

  for (let i = 0; i < numSamples; i++) {
    const t = i * dt;
    timeAxisMs[i] = Number((t * 1000).toFixed(4));
    const wcT = 2 * Math.PI * visualCarrierHz * t;
    carrier[i] = Math.cos(wcT);

    if (scheme === 'AM') {
      const env = 1 + mu * message[i];
      envelopeUpper[i] = env;
      modulated[i] = env * carrier[i];
    } else if (scheme === 'DSB-SC') {
      envelopeUpper[i] = Math.abs(message[i]);
      modulated[i] = message[i] * carrier[i];
    } else if (scheme === 'SSB') {
      const mh = hilbertM ? hilbertM[i] : 0;
      envelopeUpper[i] = Math.hypot(message[i], mh);
      modulated[i] = message[i] * Math.cos(wcT) - mh * Math.sin(wcT);
    } else if (scheme === 'FM') {
      integralM += message[i] * fm * dt;
      envelopeUpper[i] = 1;
      modulated[i] = Math.cos(wcT + 2 * Math.PI * visualBeta * integralM);
    } else {
      // PM
      envelopeUpper[i] = 1;
      modulated[i] = Math.cos(wcT + kp * message[i]);
    }
  }

  // Add Additive White Gaussian Noise calibrated to pre-detection SNR
  const sigPower =
    modulated.reduce((acc, v) => acc + v * v, 0) / Math.max(1, numSamples);
  const snrLinear = Math.pow(10, Math.max(-12, Math.min(60, snrPreDB)) / 10);
  const noiseStd = tx.enabled ? Math.sqrt(sigPower / snrLinear) : 0.25;
  const randNormal = createSeededNoiseGenerator(42);

  const received = new Array<number>(numSamples);
  for (let i = 0; i < numSamples; i++) {
    received[i] = (tx.enabled ? modulated[i] : 0) + randNormal() * noiseStd;
  }

  // Demodulation
  let demodulated = new Array<number>(numSamples).fill(0);
  if (tx.enabled) {
    if (scheme === 'AM' && amDetector === 'envelope') {
      // Half-wave rectification + low-pass RC filter -> faithfully shows clipping/inversion when mu > 1!
      const rectified = received.map((v) => (v > 0 ? v : 0));
      const smoothed = lowPassFilter(rectified, 0.14);
      const dcRemoved = removeDC(smoothed);
      const scale = Math.PI / Math.max(0.05, mu);
      demodulated = dcRemoved.map((v) => v * scale);
    } else if (scheme === 'AM' || scheme === 'DSB-SC' || scheme === 'SSB') {
      // Coherent product detector: multiply by local carrier & LPF
      const mixed = received.map((v, i) => 2 * v * Math.cos(2 * Math.PI * visualCarrierHz * i * dt));
      const filtered = lowPassFilter(mixed, 0.12);
      demodulated = scheme === 'AM'
        ? removeDC(filtered).map((v) => v / Math.max(0.05, mu))
        : filtered;
    } else if (scheme === 'FM') {
      // Quadrature I/Q FM discriminator (phase derivative of analytic baseband)
      const iComp = received.map((v, i) => v * Math.cos(2 * Math.PI * visualCarrierHz * i * dt));
      const qComp = received.map((v, i) => -v * Math.sin(2 * Math.PI * visualCarrierHz * i * dt));
      const iLP = lowPassFilter(iComp, 0.22);
      const qLP = lowPassFilter(qComp, 0.22);
      const rawFreq = new Array<number>(numSamples).fill(0);
      for (let i = 1; i < numSamples; i++) {
        const cross = iLP[i - 1] * qLP[i] - qLP[i - 1] * iLP[i];
        const magSq = iLP[i] * iLP[i] + qLP[i] * qLP[i] + 1e-4;
        rawFreq[i] = cross / magSq;
      }
      rawFreq[0] = rawFreq[1];
      const normScale = 1 / Math.max(0.05, 2 * Math.PI * visualBeta * fm * dt);
      demodulated = lowPassFilter(rawFreq, 0.28).map((v) =>
        Math.max(-1.6, Math.min(1.6, v * normScale))
      );
    } else {
      // PM quadrature phase detector
      const iComp = received.map((v, i) => v * Math.cos(2 * Math.PI * visualCarrierHz * i * dt));
      const qComp = received.map((v, i) => -v * Math.sin(2 * Math.PI * visualCarrierHz * i * dt));
      const iLP = lowPassFilter(iComp, 0.2);
      const qLP = lowPassFilter(qComp, 0.2);
      demodulated = iLP.map((iv, i) => Math.atan2(qLP[i], iv) / Math.max(0.1, kp));
    }
  }

  const peakM = Math.max(1e-6, ...message.map(Math.abs));
  const modulationIndexEffective =
    scheme === 'AM' ? mu * peakM : scheme === 'FM' ? fmBeta : kp * peakM;

  const carsonBandwidthKHz =
    scheme === 'FM'
      ? Number((2 * (tx.fmDeviationKHz + fm / 1000)).toFixed(2))
      : scheme === 'SSB'
        ? Number((fm / 1000).toFixed(2))
        : Number(((2 * fm) / 1000).toFixed(2));

  return {
    timeAxisMs,
    message,
    carrier,
    modulated,
    received,
    demodulated,
    envelopeUpper,
    sampleRateHz,
    visualCarrierHz,
    overmodulated: scheme === 'AM' && modulationIndexEffective > 1.0,
    modulationIndexEffective: Number(modulationIndexEffective.toFixed(3)),
    fmBeta: Number(fmBeta.toFixed(3)),
    carsonBandwidthKHz,
  };
}
