import { SpectrumResult } from './types';

/**
 * In-place Radix-2 Cooley-Tukey FFT.
 * Input arrays must have power-of-two length.
 */
export function fftRadix2(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  if (n <= 1 || (n & (n - 1)) !== 0) {
    throw new Error(`FFT length must be a power of 2, received ${n}`);
  }

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = re[i];
      const ti = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = tr;
      im[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  // Butterfly stages
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const angleStep = (-2 * Math.PI) / size;
    for (let i = 0; i < n; i += size) {
      for (let k = 0; k < half; k++) {
        const angle = angleStep * k;
        const wr = Math.cos(angle);
        const wi = Math.sin(angle);
        const idx1 = i + k;
        const idx2 = idx1 + half;
        const tr = wr * re[idx2] - wi * im[idx2];
        const ti = wr * im[idx2] + wi * re[idx2];
        re[idx2] = re[idx1] - tr;
        im[idx2] = im[idx1] - ti;
        re[idx1] += tr;
        im[idx1] += ti;
      }
    }
  }
}

export function ifftRadix2(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 0; i < n; i++) {
    im[i] = -im[i];
  }
  fftRadix2(re, im);
  for (let i = 0; i < n; i++) {
    re[i] /= n;
    im[i] = -im[i] / n;
  }
}

/**
 * Computes discrete Hilbert transform of a real signal via FFT
 * (90-degree phase shift for analytic / SSB signal synthesis).
 */
export function hilbertTransform(signal: number[]): number[] {
  const n = nextPowerOfTwo(signal.length);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < signal.length; i++) {
    re[i] = signal[i];
  }
  fftRadix2(re, im);

  // Multiply positive frequencies by -j, negative by +j
  for (let k = 1; k < n / 2; k++) {
    const r = re[k];
    const m = im[k];
    re[k] = m;
    im[k] = -r;
  }
  for (let k = n / 2 + 1; k < n; k++) {
    const r = re[k];
    const m = im[k];
    re[k] = -m;
    im[k] = r;
  }
  re[0] = 0;
  im[0] = 0;
  if (n >= 2) {
    re[n / 2] = 0;
    im[n / 2] = 0;
  }

  ifftRadix2(re, im);
  return Array.from(re.slice(0, signal.length));
}

export function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/**
 * Computes single-sided amplitude spectrum with Hann windowing.
 */
export function computeSpectrum(
  samples: number[],
  sampleRateHz: number,
  useHannWindow = true
): SpectrumResult {
  const n = nextPowerOfTwo(samples.length);
  const re = new Float64Array(n);
  const im = new Float64Array(n);

  const len = samples.length;
  let windowSum = 0;
  for (let i = 0; i < len; i++) {
    const w = useHannWindow
      ? 0.5 * (1 - Math.cos((2 * Math.PI * i) / Math.max(1, len - 1)))
      : 1;
    re[i] = samples[i] * w;
    windowSum += w;
  }

  fftRadix2(re, im);

  const half = n >> 1;
  const freqsHz: number[] = new Array(half);
  const magnitudesLinear: number[] = new Array(half);
  const magnitudesDB: number[] = new Array(half);

  const norm = windowSum > 0 ? windowSum : len;
  let peakFreqHz = 0;
  let peakMagnitudeDB = -120;

  for (let k = 0; k < half; k++) {
    const freq = (k * sampleRateHz) / n;
    const scale = k === 0 ? 1 / norm : 2 / norm;
    const mag = Math.hypot(re[k], im[k]) * scale;
    const db = 20 * Math.log10(Math.max(mag, 1e-6));
    freqsHz[k] = freq;
    magnitudesLinear[k] = mag;
    magnitudesDB[k] = db;

    if (k > 0 && db > peakMagnitudeDB) {
      peakMagnitudeDB = db;
      peakFreqHz = freq;
    }
  }

  return {
    freqsHz,
    magnitudesLinear,
    magnitudesDB,
    peakFreqHz,
    peakMagnitudeDB,
  };
}
