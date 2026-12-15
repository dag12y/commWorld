import { buildVsbComplexBaseband } from './dspPipeline';
import { fftRadix2, ifftRadix2, nextPowerOfTwo } from './fft';

export type VsbTestPatternId = 'smpte_bars' | 'circle_target' | 'checker_resolution' | 'station_card';

export interface VsbVideoResult {
  width: number;
  height: number;
  sourceRgba: Uint8ClampedArray;
  recoveredRgba: Uint8ClampedArray;
  psnrDB: number;
  mse: number;
  vestigeRatio: number;
  snrPreDB: number;
  scanlineSampleRateHz: number;
  /** Preview of one horizontal scanline before & after VSB channel */
  scanlineOriginal: number[];
  scanlineRecovered: number[];
  /** Asymmetric VSB magnitude mask preview across baseband [-fs/2, +fs/2] */
  vsbFreqMaskFreqs: number[];
  vsbFreqMaskMag: number[];
}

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
 * Generates deterministic 64x48 grayscale television test patterns in [0, 1].
 */
export function generateGrayscaleTestPattern(
  pattern: VsbTestPatternId,
  width = 64,
  height = 48
): Float32Array {
  const frame = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    const ny = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      let lum = 0.5;

      if (pattern === 'smpte_bars') {
        if (ny < 0.72) {
          const bar = Math.min(6, Math.floor(nx * 7));
          lum = 1 - bar / 6.5;
        } else {
          // Bottom calibration ramp & pluge step
          lum = nx < 0.65 ? nx / 0.65 : ((Math.floor(nx * 20) % 2) * 0.8 + 0.1);
        }
      } else if (pattern === 'circle_target') {
        const dx = (x - width / 2) / (height / 2);
        const dy = (y - height / 2) / (height / 2);
        const r = Math.hypot(dx, dy);
        if (Math.abs(dx) < 0.04 || Math.abs(dy) < 0.04) {
          lum = 0.95;
        } else if (Math.abs(r - 0.85) < 0.06 || Math.abs(r - 0.45) < 0.05) {
          lum = 0.92;
        } else {
          lum = 0.15 + 0.65 * Math.max(0, 1 - r * 0.8);
        }
        // Horizontal grid ticks
        if (x % 8 === 0 && y % 8 === 0) lum = 1.0;
      } else if (pattern === 'checker_resolution') {
        const block = Math.max(2, Math.floor(2 + nx * 6));
        const cx = Math.floor(x / block);
        const cy = Math.floor(y / block);
        lum = (cx + cy) % 2 === 0 ? 0.92 : 0.1;
      } else {
        // 'station_card' — Signal Valley TV 60Hz Monoscope Style
        const border = x < 3 || x >= width - 3 || y < 3 || y >= height - 3;
        const innerBox = x >= 10 && x < width - 10 && y >= 10 && y < height - 10;
        const stripe = Math.floor(y / 4) % 2 === 0 ? 0.25 : 0.18;
        if (border) {
          lum = 0.9;
        } else if (innerBox) {
          const cx = (x - width / 2) / 14;
          const cy = (y - height / 2) / 10;
          const ring = Math.hypot(cx, cy);
          if (ring < 0.35) lum = 0.95;
          else if (ring < 0.75) lum = 0.5 + 0.4 * Math.sin(cx * 6);
          else lum = 0.22 + 0.5 * (x / width);
        } else {
          lum = stripe;
        }
      }

      frame[y * width + x] = Math.max(0, Math.min(1, lum));
    }
  }

  return frame;
}

/**
 * Serializes a 2D grayscale frame into a zero-centered 1D analog video baseband waveform.
 */
export function encodeFrameTo1DVideoSignal(frame: Float32Array): Float32Array {
  const signal = new Float32Array(frame.length);
  for (let i = 0; i < frame.length; i++) {
    // Map [0, 1] luminance to zero-mean [-0.9, +0.9] baseband video voltage
    signal[i] = (frame[i] - 0.5) * 1.8;
  }
  return signal;
}

/**
 * Converts grayscale [0, 1] buffer into RGBA ImageData pixel buffer.
 */
export function grayscaleToRgba(
  frame: Float32Array,
  width: number,
  height: number
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const v = Math.max(0, Math.min(255, Math.round(frame[i] * 255)));
    rgba[i * 4] = v;
    rgba[i * 4 + 1] = v;
    rgba[i * 4 + 2] = v;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

/**
 * Downscales an arbitrary RGBA ImageData to width x height normalized grayscale luminance.
 */
export function rgbaToGrayscaleFrame(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW = 64,
  dstH = 48
): Float32Array {
  const out = new Float32Array(dstW * dstH);
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / dstH) * srcH));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / dstW) * srcW));
      const idx = (sy * srcW + sx) * 4;
      const lum = (0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]) / 255;
      out[y * dstW + x] = lum;
    }
  }
  return out;
}

/**
 * Transmits a 2D grayscale image end-to-end through a real VSB analog communication link:
 * 2D Frame -> 1D Scanline Signal -> Asymmetric VSB Vestigial Filter -> AWGN Channel
 * -> Coherent VSB Demodulator -> Optional Ghost/Multipath & Low-Pass Bandwidth Filtering -> 2D Frame.
 */
export function simulateVsbTvTransmission(params: {
  sourceFrame: Float32Array;
  width?: number;
  height?: number;
  vestigeRatio: number;
  snrPreDB: number;
  rxBandwidthKHz: number;
  pictureLocked?: boolean;
  multipathEnabled?: boolean;
  noiseSeed?: number;
}): VsbVideoResult {
  const width = params.width ?? 64;
  const height = params.height ?? 48;
  const vestigeRatio = Math.max(0.05, Math.min(0.5, params.vestigeRatio));
  const scanFs = 24000;

  const baseSignal = encodeFrameTo1DVideoSignal(params.sourceFrame);
  const n = baseSignal.length;

  // Build VSB complex baseband with vestigial transition scaled by vestigeRatio
  const vestigeCutoffHz = Math.max(120, scanFs * 0.45 * vestigeRatio);
  const { txI, txQ } = buildVsbComplexBaseband(baseSignal, scanFs, vestigeCutoffHz);

  // Channel power & AWGN noise calibrated to pre-detection SNR
  let sigPow = 0;
  for (let i = 0; i < n; i++) sigPow += txI[i] * txI[i] + txQ[i] * txQ[i];
  sigPow /= Math.max(1, n);

  const pictureLocked = params.pictureLocked ?? true;
  const snrLin = Math.pow(10, Math.max(-30, Math.min(55, params.snrPreDB)) / 10);
  const noiseStdPerDim = Math.sqrt((Math.max(1e-4, sigPow) / snrLin) * 0.5);
  const randNormal = createSeededGaussian(params.noiseSeed ?? 2026);

  const rxI = new Float32Array(n);
  const rxQ = new Float32Array(n);
  const ghostShift = 4; // 4-pixel analog TV ghost if multipath enabled
  for (let i = 0; i < n; i++) {
    let si = txI[i];
    let sq = txQ[i];
    if (params.multipathEnabled && i >= ghostShift) {
      si = 0.85 * si + 0.32 * txI[i - ghostShift];
      sq = 0.85 * sq + 0.32 * txQ[i - ghostShift];
    }
    const noiseI = randNormal();
    const noiseQ = randNormal();
    rxI[i] = pictureLocked ? si + noiseI * noiseStdPerDim : noiseI * 0.65;
    rxQ[i] = pictureLocked ? sq + noiseQ * noiseStdPerDim : noiseQ * 0.65;
  }

  // Receiver IF selectivity low-pass effect in scanline FFT domain if rxBandwidthKHz < 160
  const nFft = nextPowerOfTwo(n);
  const fRe = new Float64Array(nFft);
  const fIm = new Float64Array(nFft);
  for (let i = 0; i < n; i++) {
    fRe[i] = rxI[i];
    fIm[i] = rxQ[i];
  }
  fftRadix2(fRe, fIm);

  const normCutoff = Math.max(0.18, Math.min(1.0, params.rxBandwidthKHz / 160));
  const maxBin = (nFft / 2) * normCutoff;
  for (let k = 0; k < nFft; k++) {
    const distFromDc = k <= nFft / 2 ? k : nFft - k;
    if (distFromDc > maxBin) {
      const roll = Math.exp(-Math.pow((distFromDc - maxBin) / Math.max(8, maxBin * 0.25), 2));
      fRe[k] *= roll;
      fIm[k] *= roll;
    }
  }
  ifftRadix2(fRe, fIm);

  // Coherent VSB demodulator: extract real part Re{r_f} and map back to [0, 1] luminance
  const recoveredFrame = new Float32Array(width * height);
  let mseSum = 0;
  for (let i = 0; i < width * height; i++) {
    const lumRec = Math.max(0, Math.min(1, fRe[i] / 1.8 + 0.5));
    recoveredFrame[i] = lumRec;
    const diff = lumRec - params.sourceFrame[i];
    mseSum += diff * diff;
  }
  const mse = mseSum / Math.max(1, width * height);
  const psnrDB = mse > 1e-7 ? 10 * Math.log10(1 / mse) : 55;

  // Extract middle horizontal scanline (row = height/2)
  const midRow = Math.floor(height / 2);
  const scanlineOriginal: number[] = [];
  const scanlineRecovered: number[] = [];
  for (let x = 0; x < width; x++) {
    const idx = midRow * width + x;
    scanlineOriginal.push(Number(params.sourceFrame[idx].toFixed(3)));
    scanlineRecovered.push(Number(recoveredFrame[idx].toFixed(3)));
  }

  // Compute asymmetric VSB filter magnitude preview curve across [-1, +1] normalized bandwidth
  const vsbFreqMaskFreqs: number[] = [];
  const vsbFreqMaskMag: number[] = [];
  for (let i = -32; i <= 32; i++) {
    const fNorm = i / 32;
    vsbFreqMaskFreqs.push(Number(fNorm.toFixed(2)));
    let mag = 0.5;
    if (fNorm >= vestigeRatio) mag = 1.0;
    else if (fNorm <= -vestigeRatio) mag = 0.0;
    else mag = 0.5 + 0.5 * Math.sin((Math.PI * fNorm) / (2 * vestigeRatio));
    vsbFreqMaskMag.push(Number(mag.toFixed(3)));
  }

  return {
    width,
    height,
    sourceRgba: grayscaleToRgba(params.sourceFrame, width, height),
    recoveredRgba: grayscaleToRgba(recoveredFrame, width, height),
    psnrDB: Number(psnrDB.toFixed(2)),
    mse: Number(mse.toFixed(5)),
    vestigeRatio,
    snrPreDB: params.snrPreDB,
    scanlineSampleRateHz: scanFs,
    scanlineOriginal,
    scanlineRecovered,
    vsbFreqMaskFreqs,
    vsbFreqMaskMag,
  };
}
