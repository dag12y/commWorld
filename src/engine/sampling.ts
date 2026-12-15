import { SamplingSimulationResult } from './types';

/**
 * Simulates sampling, Nyquist theorem / aliasing, pulse modulation (PAM/PWM/PPM),
 * and PCM uniform quantization with theoretical & measured SQNR.
 */
export function simulateSamplingAndPulse(params: {
  signalFreqHz: number;
  sampleRateHz: number;
  quantizationBits: number;
  amplitude?: number;
  durationSec?: number;
}): SamplingSimulationResult {
  const signalFreqHz = Math.max(10, params.signalFreqHz);
  const sampleRateHz = Math.max(20, params.sampleRateHz);
  const quantizationBits = Math.max(2, Math.min(12, Math.round(params.quantizationBits)));
  const amplitude = params.amplitude ?? 1.0;
  const durationSec = params.durationSec ?? 3 / signalFreqHz;

  const contCount = 360;
  const continuousTimeMs = new Array<number>(contCount);
  const continuousSignal = new Array<number>(contCount);
  const pamSignal = new Array<number>(contCount).fill(0);
  const pwmSignal = new Array<number>(contCount).fill(0);
  const ppmSignal = new Array<number>(contCount).fill(0);

  for (let i = 0; i < contCount; i++) {
    const t = (i / (contCount - 1)) * durationSec;
    continuousTimeMs[i] = Number((t * 1000).toFixed(4));
    continuousSignal[i] = amplitude * Math.sin(2 * Math.PI * signalFreqHz * t);
  }

  const ts = 1 / sampleRateHz;
  const numSamples = Math.max(2, Math.floor(durationSec * sampleRateHz) + 1);
  const sampleTimesMs = new Array<number>(numSamples);
  const sampledValues = new Array<number>(numSamples);
  const quantizedValues = new Array<number>(numSamples);

  const levels = Math.pow(2, quantizationBits);
  const minVal = -amplitude;
  const maxVal = amplitude;
  const step = (maxVal - minVal) / (levels - 1);

  let sigPower = 0;
  let quantErrPower = 0;

  for (let k = 0; k < numSamples; k++) {
    const t = k * ts;
    const val = amplitude * Math.sin(2 * Math.PI * signalFreqHz * t);
    sampleTimesMs[k] = Number((t * 1000).toFixed(4));
    sampledValues[k] = val;

    const qIdx = Math.max(0, Math.min(levels - 1, Math.round((val - minVal) / step)));
    const qVal = minVal + qIdx * step;
    quantizedValues[k] = qVal;

    sigPower += val * val;
    const err = val - qVal;
    quantErrPower += err * err;
  }

  // Band-limited sinc interpolation from sampled points
  const reconstructedSignal = new Array<number>(contCount);
  for (let i = 0; i < contCount; i++) {
    const t = (i / (contCount - 1)) * durationSec;
    let acc = 0;
    for (let k = 0; k < numSamples; k++) {
      const x = (t - k * ts) * sampleRateHz;
      const sinc = Math.abs(x) < 1e-6 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      acc += sampledValues[k] * sinc;
    }
    reconstructedSignal[i] = acc;

    // Pulse modulation waveforms over each sample period Ts
    const k = Math.min(numSamples - 1, Math.floor(t / ts));
    const frac = (t - k * ts) / ts; // 0..1 within sample interval
    const normVal = Math.max(0, Math.min(1, (sampledValues[k] / amplitude + 1) * 0.5));

    // PAM (flat-top pulse covering first 35% of period)
    pamSignal[i] = frac < 0.35 ? sampledValues[k] : 0;

    // PWM (duty cycle proportional to normalized sample amplitude: 15%..85%)
    const duty = 0.15 + 0.7 * normVal;
    pwmSignal[i] = frac < duty ? 1 : 0;

    // PPM (narrow pulse positioned at offset proportional to amplitude)
    const pulseStart = 0.1 + 0.7 * normVal;
    ppmSignal[i] = frac >= pulseStart && frac < pulseStart + 0.12 ? 1 : 0;
  }

  const nyquistRateHz = 2 * signalFreqHz;
  const isAliased = sampleRateHz < nyquistRateHz;
  const apparentAliasFreqHz = Number(
    Math.abs(signalFreqHz - Math.round(signalFreqHz / sampleRateHz) * sampleRateHz).toFixed(2)
  );

  const theoreticalSqnrDB = Number((6.02 * quantizationBits + 1.76).toFixed(2));
  const measuredSqnrDB =
    quantErrPower > 1e-12
      ? Number((10 * Math.log10(sigPower / quantErrPower)).toFixed(2))
      : theoreticalSqnrDB;

  return {
    continuousTimeMs,
    continuousSignal,
    sampleTimesMs,
    sampledValues,
    quantizedValues,
    reconstructedSignal,
    pamSignal,
    pwmSignal,
    ppmSignal,
    nyquistRateHz,
    isAliased,
    apparentAliasFreqHz,
    theoreticalSqnrDB,
    measuredSqnrDB,
    quantizationBits,
    bitRateKbps: Number(((sampleRateHz * quantizationBits) / 1000).toFixed(2)),
  };
}
