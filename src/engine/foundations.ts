import {
  AudioConditionerConfig,
  AudioSourceBuffer,
  PROCESSING_SAMPLE_RATE,
  ReceiverDspConfig,
  runEndToEndSignalSession,
  SignalSession,
} from './dspPipeline';
import { computeSpectrum } from './fft';
import {
  AnalogModulationScheme,
  ChannelEnvironmentConfig,
  ReceiverConfig,
  SpectrumResult,
  TransmitterConfig,
} from './types';

export interface HarmonicTerm {
  order: number;
  amplitude: number;
  phaseDeg: number;
}

export interface FourierCompositionResult {
  timeAxisMs: number[];
  signal: number[];
  harmonics: HarmonicTerm[];
  fundamentalHz: number;
  spectrum: SpectrumResult;
  totalRms: number;
}

/**
 * Chapter 1: Fourier Signal Composition & Spectral Analysis.
 * Builds a time-domain signal from selectable harmonic amplitudes/phases and computes exact FFT spectrum.
 */
export function buildFourierComposition(params: {
  fundamentalHz: number;
  harmonics: HarmonicTerm[];
  sampleRateHz?: number;
  numSamples?: number;
}): FourierCompositionResult {
  const fs = params.sampleRateHz ?? 8000;
  const n = params.numSamples ?? 512;
  const f0 = Math.max(50, params.fundamentalHz);
  const timeAxisMs = new Array<number>(n);
  const signal = new Array<number>(n);

  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    timeAxisMs[i] = Number((t * 1000).toFixed(3));
    let val = 0;
    for (const h of params.harmonics) {
      if (Math.abs(h.amplitude) > 1e-6) {
        val +=
          h.amplitude *
          Math.sin(2 * Math.PI * (h.order * f0) * t + (h.phaseDeg * Math.PI) / 180);
      }
    }
    signal[i] = val;
    sumSq += val * val;
  }

  return {
    timeAxisMs,
    signal,
    harmonics: params.harmonics,
    fundamentalHz: f0,
    spectrum: computeSpectrum(signal, fs, true),
    totalRms: Number(Math.sqrt(sumSq / Math.max(1, n)).toFixed(4)),
  };
}

export type NoiseProcessType =
  | 'gaussian_white'
  | 'gaussian_colored'
  | 'thermal_calibrated'
  | 'uniform_white';

export interface NoiseLabResult {
  processType: NoiseProcessType;
  sampleRateHz: number;
  timeAxisMs: number[];
  realization1: number[];
  realization2: number[];
  realization3: number[];
  lagAxisMs: number[];
  autocorrelation: number[];
  psd: SpectrumResult;
  histogramBins: number[];
  histogramCounts: number[];
  mean: number;
  variance: number;
  rms: number;
  theoryNote: string;
}

export function createLcgGaussian(seed: number): { gaussian: () => number; uniform: () => number } {
  let state = seed >>> 0 || 1;
  const uniform = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state + 1) / 4294967297;
  };
  const gaussian = () => {
    const u1 = Math.max(1e-7, uniform());
    const u2 = uniform();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
  return { gaussian, uniform };
}

/**
 * Chapter 1: Random Processes, Autocorrelation Rx(tau), Power Spectral Density Sx(f), and Noise Types.
 * Explicitly separates amplitude probability distribution (Gaussian vs. Uniform) from spectral shape
 * (White vs. Colored/Band-limited) so students understand they are orthogonal properties.
 */
export function simulateRandomProcessAndNoise(params: {
  processType: NoiseProcessType;
  stdDev: number;
  coloredCutoffRatio?: number; // 0.05..0.5 of Nyquist
  temperatureK?: number;
  seed?: number;
}): NoiseLabResult {
  const fs = 12000;
  const n = 512;
  const std = Math.max(0.05, Math.min(2.0, params.stdDev));
  const seed = params.seed ?? 417;

  const generateRealization = (s: number): number[] => {
    const { gaussian, uniform } = createLcgGaussian(s);
    const raw = new Array<number>(n);

    if (params.processType === 'uniform_white') {
      // Uniform [-sqrt(3)*std, +sqrt(3)*std] has same variance std^2
      const halfSpan = Math.sqrt(3) * std;
      for (let i = 0; i < n; i++) {
        raw[i] = (uniform() * 2 - 1) * halfSpan;
      }
      return raw;
    }

    // Thermal noise scales RMS relative to sqrt(T / 290 K)
    const tempScale =
      params.processType === 'thermal_calibrated'
        ? Math.sqrt(Math.max(50, params.temperatureK ?? 290) / 290)
        : 1.0;

    for (let i = 0; i < n; i++) {
      raw[i] = gaussian() * std * tempScale;
    }

    if (params.processType === 'gaussian_colored') {
      const alpha = Math.max(0.08, Math.min(0.85, params.coloredCutoffRatio ?? 0.2));
      const colored = new Array<number>(n);
      let y = 0;
      const gainNorm = Math.sqrt((2 - alpha) / alpha);
      for (let i = 0; i < n; i++) {
        y = (1 - alpha) * y + alpha * raw[i];
        colored[i] = y * gainNorm;
      }
      return colored;
    }

    return raw;
  };

  const r1 = generateRealization(seed);
  const r2 = generateRealization(seed + 101);
  const r3 = generateRealization(seed + 202);
  const timeAxisMs = Array.from({ length: n }, (_, i) => Number(((i / fs) * 1000).toFixed(2)));

  // Sample mean & variance on realization 1
  const mean = r1.reduce((a, b) => a + b, 0) / n;
  let varSum = 0;
  for (let i = 0; i < n; i++) {
    const d = r1[i] - mean;
    varSum += d * d;
  }
  const variance = varSum / n;
  const rms = Math.sqrt(variance);

  // Sample Autocorrelation Rx(tau) for lags -32..+32
  const maxLag = 32;
  const lagAxisMs: number[] = [];
  const autocorrelation: number[] = [];
  const rZero = Math.max(1e-8, varSum / n);
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < n; i++) {
      const j = i + lag;
      if (j >= 0 && j < n) {
        sum += (r1[i] - mean) * (r1[j] - mean);
        count++;
      }
    }
    lagAxisMs.push(Number(((lag / fs) * 1000).toFixed(2)));
    autocorrelation.push(Number((sum / Math.max(1, count) / rZero).toFixed(3)));
  }

  // PSD estimate via FFT magnitude
  const psd = computeSpectrum(r1, fs, true);

  // Amplitude histogram across [-3*std, +3*std] in 15 bins
  const numBins = 15;
  const bound = Math.max(0.5, std * 3.2);
  const histogramBins: number[] = [];
  const histogramCounts = new Array<number>(numBins).fill(0);
  for (let b = 0; b < numBins; b++) {
    const center = -bound + ((b + 0.5) / numBins) * (2 * bound);
    histogramBins.push(Number(center.toFixed(2)));
  }
  for (const val of r1) {
    const idx = Math.floor(((val + bound) / (2 * bound)) * numBins);
    if (idx >= 0 && idx < numBins) {
      histogramCounts[idx]++;
    }
  }

  const theoryNotes: Record<NoiseProcessType, string> = {
    gaussian_white:
      'Gaussian amplitude distribution (bell curve) AND flat White PSD across frequency. Its autocorrelation Rx(τ) approaches a narrow impulse at τ = 0.',
    gaussian_colored:
      'Still Gaussian in amplitude distribution, but low-pass filtered ("Colored") so PSD rolls off at high frequencies and Rx(τ) widens (samples are correlated).',
    thermal_calibrated:
      'Johnson-Nyquist thermal noise (Gaussian & white across RF bands) whose variance scales linearly with physical receiver temperature T in Kelvin.',
    uniform_white:
      'Uniform amplitude distribution bounded in [-√3σ, +√3σ] with flat White PSD — proving that "White" describes spectrum, whereas "Gaussian" describes amplitude.',
  };

  return {
    processType: params.processType,
    sampleRateHz: fs,
    timeAxisMs,
    realization1: r1,
    realization2: r2,
    realization3: r3,
    lagAxisMs,
    autocorrelation,
    psd,
    histogramBins,
    histogramCounts,
    mean: Number(mean.toFixed(4)),
    variance: Number(variance.toFixed(4)),
    rms: Number(rms.toFixed(4)),
    theoryNote: theoryNotes[params.processType],
  };
}

export type ComparisonFairMode = 'equal_tx_power' | 'equal_input_snr';

export interface SystemComparisonSide {
  scheme: AnalogModulationScheme;
  session: SignalSession;
  occupiedBandwidthKHz: number;
  powerEfficiencyPct: number;
  snrPreDB: number;
  outputSnrDB: number;
  rmsError: number;
  correlation: number;
}

export interface SystemComparisonResult {
  fairMode: ComparisonFairMode;
  sideA: SystemComparisonSide;
  sideB: SystemComparisonSide;
}

/**
 * Chapter 4: Fair A/B Comparison across any two analog communication systems
 * using identical source audio, distance, and channel noise.
 * - 'equal_tx_power': Equal radiated transmitter power Pt (Watts) and physical RX bandwidth matching each signal.
 * - 'equal_input_snr': Holds pre-detection input SNR constant by matching effective noise bandwidth / noise level.
 */
export function runAnalogSystemComparison(params: {
  schemeA: AnalogModulationScheme;
  schemeB: AnalogModulationScheme;
  fairMode: ComparisonFairMode;
  source: AudioSourceBuffer;
  conditioner: AudioConditionerConfig;
  baseTx: TransmitterConfig;
  baseRx: ReceiverConfig;
  env: ChannelEnvironmentConfig;
  rxDsp: ReceiverDspConfig;
  noiseSeed?: number;
}): SystemComparisonResult {
  const buildSide = (scheme: AnalogModulationScheme, rxBwAdjust = false): SystemComparisonSide => {
    const tx: TransmitterConfig = {
      ...params.baseTx,
      enabled: true,
      isDigital: false,
      modulation: scheme,
      ssbSideband: params.baseTx.ssbSideband ?? 'USB',
      vsbVestigeRatio: params.baseTx.vsbVestigeRatio ?? 0.25,
    };

    const matchedBwKHz =
      scheme === 'FM' || scheme === 'PM'
        ? Math.max(80, Math.min(250, 2 * (tx.fmDeviationKHz + tx.messageFreqHz / 1000) + 20))
        : scheme === 'SSB'
          ? 24
          : scheme === 'VSB'
            ? 32
            : 40;

    const rx: ReceiverConfig = {
      ...params.baseRx,
      tunedFreqMHz: tx.carrierFreqMHz,
      amDetector: scheme === 'AM' ? params.baseRx.amDetector : 'synchronous',
      bandwidthKHz: rxBwAdjust ? 120 : matchedBwKHz,
    };

    const session = runEndToEndSignalSession({
      source: params.source,
      conditioner: params.conditioner,
      tx,
      rx,
      env: params.env,
      rxDsp: params.rxDsp,
      noiseSeed: params.noiseSeed ?? 1337,
    });

    return {
      scheme,
      session,
      occupiedBandwidthKHz: session.linkBudget.occupiedBandwidthKHz,
      powerEfficiencyPct: session.amPower.efficiencyPct,
      snrPreDB: session.linkBudget.snrPreDB,
      outputSnrDB: session.comparison.outputSnrDB,
      rmsError: session.comparison.rmsError,
      correlation: session.comparison.correlation,
    };
  };

  const forceSameInputBw = params.fairMode === 'equal_input_snr';
  return {
    fairMode: params.fairMode,
    sideA: buildSide(params.schemeA, forceSameInputBw),
    sideB: buildSide(params.schemeB, forceSameInputBw),
  };
}

export function createDefaultFourierHarmonics(): HarmonicTerm[] {
  return [
    { order: 1, amplitude: 1.0, phaseDeg: 0 },
    { order: 2, amplitude: 0.0, phaseDeg: 0 },
    { order: 3, amplitude: 0.33, phaseDeg: 0 },
    { order: 5, amplitude: 0.2, phaseDeg: 0 },
    { order: 7, amplitude: 0.14, phaseDeg: 0 },
  ];
}
