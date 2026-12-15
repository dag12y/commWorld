import { fftRadix2, ifftRadix2, nextPowerOfTwo } from './fft';
import { createLcgGaussian, simulateRandomProcessAndNoise } from './foundations';

export const range = <T>(length: number, value: (index: number) => T) =>
  Array.from({ length }, (_, index) => value(index));

export const mean = (samples: number[]) => samples.reduce((sum, sample) => sum + sample, 0) / samples.length;

export function pulseTransform(widthMs: number) {
  const count = 4096;
  const dt = 1 / count;
  const timeMs = range(count, (index) => (index - count / 2 + 0.5) * dt * 1000);
  const pulse = timeMs.map((time) => Number(Math.abs(time) < widthMs / 2));
  const width = pulse.reduce((sum, sample) => sum + sample, 0) * dt;
  const real = Float64Array.from(pulse);
  const imaginary = new Float64Array(count);
  fftRadix2(real, imaginary);
  const frequencies = range(901, (index) => index - 450);
  const transform = frequencies.map((f) => Math.hypot(real[(f + count) % count], imaginary[(f + count) % count]) * dt);
  const ideal = frequencies.map((f) => (f === 0 ? width : Math.abs(Math.sin(Math.PI * f * width) / (Math.PI * f))));
  const energyTime = pulse.reduce((sum, sample) => sum + sample ** 2, 0) * dt;
  // The sampled record lasts one second, so the full two-sided DFT has Δf = 1 Hz.
  const energyFrequency = real.reduce((sum, sample, index) => sum + (sample ** 2 + imaginary[index] ** 2) * dt ** 2, 0);
  return { timeMs, pulse, frequencies, transform, ideal, energyTime, energyFrequency, firstNullHz: 1 / width };
}

export function convolutionExample(inputWidth: number, responseWidth: number, exponential: boolean, shift: number) {
  const dt = 0.025;
  const origin = -40;
  const axis = range(80, (index) => (origin + index + 0.5) * dt);
  const input = axis.map((t) => Number(Math.abs(t) < inputWidth / 2));
  const response = axis.map((t) => exponential ? (t >= 0 ? Math.exp(-t / responseWidth) : 0) : Number(Math.abs(t) < responseWidth / 2));
  // Both inputs use midpoint samples. Their times add at each convolution index.
  const outputOrigin = 2 * origin + 1;
  const outputAxis = range(input.length + response.length - 1, (index) => (outputOrigin + index) * dt);
  const output = outputAxis.map((_, index) => input.reduce(
    (sum, sample, tap) => sum + sample * (response[index - tap] ?? 0), 0,
  ) * dt);
  const outputIndex = Math.round(shift / dt) - outputOrigin;
  const shiftedResponse = axis.map((_, tap) => response[outputIndex - tap] ?? 0);
  const overlap = input.map((sample, index) => sample * shiftedResponse[index]);

  const fftLength = nextPowerOfTwo(output.length);
  const xr = new Float64Array(fftLength);
  const xi = new Float64Array(fftLength);
  const hr = new Float64Array(fftLength);
  const hi = new Float64Array(fftLength);
  xr.set(input);
  hr.set(response);
  fftRadix2(xr, xi);
  fftRadix2(hr, hi);
  for (let k = 0; k < fftLength; k++) {
    const real = xr[k] * hr[k] - xi[k] * hi[k];
    xi[k] = xr[k] * hi[k] + xi[k] * hr[k];
    xr[k] = real;
  }
  ifftRadix2(xr, xi);
  const inverseProduct = output.map((_, index) => xr[index] * dt);
  const maxError = Math.max(...output.map((sample, index) => Math.abs(sample - inverseProduct[index])));
  return { axis, input, shiftedResponse, overlap, outputAxis, output, inverseProduct, maxError, outputIndex };
}

export type Distribution = 'bernoulli' | 'uniform' | 'gaussian';

// Standard normal CDF approximation, with absolute error below 8e-8.
function normalCdf(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const tail = Math.exp(-(x ** 2) / 2) / Math.sqrt(2 * Math.PI) * t *
    (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + 1.330274429 * t))));
  return x < 0 ? tail : 1 - tail;
}

export function distributionExample(kind: Distribution, parameter: number, seed: number) {
  const random = createLcgGaussian(seed);
  const discrete = kind === 'bernoulli';
  const uniform = kind === 'uniform';
  const expectedMean = discrete ? parameter : 0;
  const expectedVariance = discrete ? parameter * (1 - parameter) : uniform ? parameter ** 2 / 3 : parameter ** 2;
  const samples = range(2048, () => discrete ? Number(random.uniform() < parameter) :
    uniform ? (2 * random.uniform() - 1) * parameter : random.gaussian() * parameter);
  const sampleMean = mean(samples);
  const sampleVariance = mean(samples.map((sample) => (sample - sampleMean) ** 2));
  const bound = parameter * (uniform ? 1.25 : 4);
  const bins = discrete ? [0, 1] : range(41, (index) => (index - 20) * (bound / 20));
  const binWidth = bound / 20;
  const theory = discrete ? [1 - parameter, parameter] : bins.map((x) =>
    uniform ? (Math.abs(x) <= parameter ? 1 / (2 * parameter) : 0) :
      Math.exp(-((x / parameter) ** 2) / 2) / (parameter * Math.sqrt(2 * Math.PI)));
  const empirical = bins.map((x) => discrete ?
    samples.filter((sample) => sample === x).length / samples.length :
    samples.filter((sample) => sample >= x - binWidth / 2 && sample < x + binWidth / 2).length / (samples.length * binWidth));
  const cdfAxis = discrete ? [-0.5, -0.0001, 0, 0.9999, 1, 1.5] : bins;
  const cdf = cdfAxis.map((x) => discrete ? (x < 0 ? 0 : x < 1 ? 1 - parameter : 1) :
    uniform ? Math.max(0, Math.min(1, (x + parameter) / (2 * parameter))) : normalCdf(x / parameter));
  const empiricalCdf = cdfAxis.map((x) => samples.filter((sample) => sample <= x).length / samples.length);
  return { discrete, bins, theory, empirical, cdfAxis, cdf, empiricalCdf, sampleMean, sampleVariance, expectedMean, expectedVariance };
}

export type CourseProcess = 'gaussian_white' | 'gaussian_colored' | 'constant';

export function processExample(type: CourseProcess, sigma: number, seed: number) {
  const sampleRate = 12000;
  const count = 256;
  const records = Array.from({ length: 9 }, (_, index) => {
    const recordSeed = seed + index * 101;
    if (type === 'constant') return new Array<number>(count).fill(createLcgGaussian(recordSeed).gaussian() * sigma);
    const result = simulateRandomProcessAndNoise({ processType: type, stdDev: sigma, seed: recordSeed });
    // Omit the transient from the colored-noise generator.
    return result.realization1.slice(-count);
  });
  const realizations = records.slice(0, 3);
  const ensembleAverage = range(count, (index) => mean(records.map((record) => record[index])));
  const lags = range(65, (index) => index - 32);
  const correlation = lags.map((lag) => {
    const offset = Math.abs(lag);
    return mean(records.map((record) => mean(record.slice(offset).map((sample, index) => sample * record[index]))));
  });
  const psd = range(count / 2 + 1, () => 0);
  for (const record of records) {
    const real = Float64Array.from(record);
    const imaginary = new Float64Array(count);
    fftRadix2(real, imaginary);
    psd.forEach((_, bin) => {
      const factor = bin === 0 || bin === count / 2 ? 1 : 2;
      psd[bin] += factor * (real[bin] ** 2 + imaginary[bin] ** 2) / (records.length * sampleRate * count);
    });
  }
  return {
    timeMs: range(count, (i) => i * 1000 / sampleRate), realizations, ensembleAverage,
    timeAverage: mean(records[0]), ensembleAtZero: ensembleAverage[0],
    lagsMs: lags.map((lag) => lag * 1000 / sampleRate), correlation,
    frequencies: psd.map((_, bin) => bin * sampleRate / count), psd,
  };
}
