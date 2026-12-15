import React, { useMemo, useState } from 'react';
import {
  buildFourierComposition,
  NoiseProcessType,
  simulateRandomProcessAndNoise,
} from '../engine/foundations';
import { useCommStore } from '../store/useCommStore';
import { SpectrumCanvas } from './charts/SpectrumCanvas';
import { WaveformCanvas } from './charts/WaveformCanvas';

export const FoundationsLabPanel: React.FC = () => {
  const fourierConfig = useCommStore((s) => s.fourierConfig);
  const updateFourierConfig = useCommStore((s) => s.updateFourierConfig);
  const noiseLabConfig = useCommStore((s) => s.noiseLabConfig);
  const updateNoiseLabConfig = useCommStore((s) => s.updateNoiseLabConfig);
  const channelEnv = useCommStore((s) => s.channelEnv);
  const updateChannelEnv = useCommStore((s) => s.updateChannelEnv);
  const theme = useCommStore((s) => s.theme);

  const [subTab, setSubTab] = useState<'fourier' | 'noise'>('fourier');
  const dark = theme === 'dark';

  const fourierRes = useMemo(
    () =>
      buildFourierComposition({
        fundamentalHz: fourierConfig.fundamentalHz,
        harmonics: fourierConfig.harmonics,
        sampleRateHz: 12000,
        numSamples: 512,
      }),
    [fourierConfig]
  );

  const noiseRes = useMemo(
    () =>
      simulateRandomProcessAndNoise({
        processType: noiseLabConfig.processType,
        stdDev: noiseLabConfig.stdDev,
        coloredCutoffRatio: noiseLabConfig.coloredCutoffRatio,
        temperatureK: channelEnv.temperatureK,
        seed: noiseLabConfig.seed,
      }),
    [noiseLabConfig, channelEnv.temperatureK]
  );

  const applyPreset = (preset: 'sine' | 'square' | 'triangle' | 'sawtooth') => {
    const orders = [1, 2, 3, 5, 7];
    const next = orders.map((order) => {
      if (preset === 'sine') {
        return { order, amplitude: order === 1 ? 1 : 0, phaseDeg: 0 };
      }
      if (preset === 'square') {
        return { order, amplitude: order % 2 === 1 ? Number((1 / order).toFixed(2)) : 0, phaseDeg: 0 };
      }
      if (preset === 'triangle') {
        const amp = order % 2 === 1 ? Number((1 / (order * order)).toFixed(2)) : 0;
        const phase = order === 3 || order === 7 ? 180 : 0;
        return { order, amplitude: amp, phaseDeg: phase };
      }
      return {
        order,
        amplitude: Number((1 / order).toFixed(2)),
        phaseDeg: order % 2 === 0 ? 180 : 0,
      };
    });
    updateFourierConfig({ harmonics: next });
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
          <button
            onClick={() => setSubTab('fourier')}
            className={`px-3 py-1 font-semibold cursor-pointer ${
              subTab === 'fourier'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Fourier Synthesis &amp; Spectrum
          </button>
          <button
            onClick={() => setSubTab('noise')}
            className={`px-3 py-1 font-semibold cursor-pointer ${
              subTab === 'noise'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Random Processes, R_x(τ), PSD &amp; Noise
          </button>
        </div>

        <span className="font-mono text-[11px] text-slate-500">
          ECEG-3174 Chapter 1 Foundations
        </span>
      </div>

      {subTab === 'fourier' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Harmonic Presets</span>
              <span className="font-mono text-[11px] text-slate-500">RMS {fourierRes.totalRms}</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(['sine', 'square', 'triangle', 'sawtooth'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => applyPreset(p)}
                  className="py-1 px-1.5 rounded border border-slate-200 dark:border-slate-700 capitalize font-medium hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span>Fundamental f₀</span>
                <span className="font-mono font-semibold">{fourierConfig.fundamentalHz} Hz</span>
              </div>
              <input
                type="range"
                min={100}
                max={800}
                step={25}
                value={fourierConfig.fundamentalHz}
                onChange={(e) =>
                  updateFourierConfig({ fundamentalHz: Number(e.target.value) })
                }
                className="w-full accent-sky-600"
              />
            </div>

            <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
              {fourierConfig.harmonics.map((h, idx) => (
                <div key={h.order} className="flex items-center gap-2">
                  <span className="font-mono w-10 text-slate-500">n={h.order}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={h.amplitude}
                    onChange={(e) => {
                      const next = [...fourierConfig.harmonics];
                      next[idx] = { ...h, amplitude: Number(e.target.value) };
                      updateFourierConfig({ harmonics: next });
                    }}
                    className="flex-1 accent-emerald-600"
                  />
                  <span className="font-mono w-9 text-right">{h.amplitude.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] font-medium text-slate-500 mb-1">
                Time-Domain Sum x(t) = Σ A_n sin(2π n f₀ t + θ_n)
              </div>
              <WaveformCanvas
                xAxis={fourierRes.timeAxisMs.slice(0, 160)}
                xUnit="ms"
                dark={dark}
                height={180}
                traces={[
                  {
                    label: 'x(t)',
                    data: fourierRes.signal.slice(0, 160),
                    color: '#0284c7',
                  },
                ]}
              />
            </div>
            <div>
              <SpectrumCanvas
                spectrum={fourierRes.spectrum}
                maxDisplayFreqHz={Math.max(3000, fourierConfig.fundamentalHz * 8)}
                title="Magnitude Spectrum |X(f)|"
                accentColor="#10b981"
                height={180}
                dark={dark}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">Process / Noise Model</span>
              <select
                value={noiseLabConfig.processType}
                onChange={(e) =>
                  updateNoiseLabConfig({ processType: e.target.value as NoiseProcessType })
                }
                className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="gaussian_white">Gaussian + White PSD</option>
                <option value="gaussian_colored">Gaussian + Colored (Band-Limited)</option>
                <option value="thermal_calibrated">Thermal Noise (k·T·B Calibrated)</option>
                <option value="uniform_white">Uniform Amplitude + White PSD</option>
              </select>
            </label>

            <div>
              <div className="flex justify-between mb-1">
                <span>Noise Std Dev (σ)</span>
                <span className="font-mono">{noiseLabConfig.stdDev.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1.5}
                step={0.05}
                value={noiseLabConfig.stdDev}
                onChange={(e) => updateNoiseLabConfig({ stdDev: Number(e.target.value) })}
                className="w-full accent-orange-500"
              />
            </div>

            {noiseLabConfig.processType === 'gaussian_colored' ? (
              <div>
                <div className="flex justify-between mb-1">
                  <span>LPF Correlation</span>
                  <span className="font-mono">{noiseLabConfig.coloredCutoffRatio.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.08}
                  max={0.85}
                  step={0.05}
                  value={noiseLabConfig.coloredCutoffRatio}
                  onChange={(e) =>
                    updateNoiseLabConfig({ coloredCutoffRatio: Number(e.target.value) })
                  }
                  className="w-full accent-violet-600"
                />
              </div>
            ) : noiseLabConfig.processType === 'thermal_calibrated' ? (
              <div>
                <div className="flex justify-between mb-1">
                  <span>Receiver Temp T</span>
                  <span className="font-mono">{channelEnv.temperatureK} K</span>
                </div>
                <input
                  type="range"
                  min={75}
                  max={900}
                  step={15}
                  value={channelEnv.temperatureK}
                  onChange={(e) =>
                    updateChannelEnv({ temperatureK: Number(e.target.value) })
                  }
                  className="w-full accent-rose-600"
                />
              </div>
            ) : (
              <div className="font-mono text-[11px] flex flex-col justify-center">
                <span>Mean: {noiseRes.mean} · Var: {noiseRes.variance}</span>
                <span>RMS: {noiseRes.rms}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                {noiseRes.theoryNote}
              </p>
              <button
                onClick={() => updateNoiseLabConfig({ seed: noiseLabConfig.seed + 17 })}
                className="px-2.5 py-1.5 rounded bg-sky-600 text-white font-semibold shrink-0 cursor-pointer"
              >
                New Ensemble
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <div className="text-[11px] font-medium text-slate-500 mb-1">
                Ensemble Realizations (3 Sample Paths)
              </div>
              <WaveformCanvas
                xAxis={noiseRes.timeAxisMs.slice(0, 120)}
                xUnit="ms"
                dark={dark}
                height={145}
                traces={[
                  { label: 'ω₁', data: noiseRes.realization1.slice(0, 120), color: '#0284c7' },
                  { label: 'ω₂', data: noiseRes.realization2.slice(0, 120), color: '#10b981', dashed: true },
                ]}
              />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 mb-1">
                Autocorrelation R_x(τ) / R_x(0)
              </div>
              <WaveformCanvas
                xAxis={noiseRes.lagAxisMs}
                xUnit="ms"
                dark={dark}
                height={145}
                traces={[
                  { label: 'R_x(τ)', data: noiseRes.autocorrelation, color: '#8b5cf6' },
                ]}
              />
            </div>
            <div>
              <SpectrumCanvas
                spectrum={noiseRes.psd}
                maxDisplayFreqHz={6000}
                title="Power Spectral Density S_x(f)"
                accentColor="#f59e0b"
                height={145}
                dark={dark}
              />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 mb-1">
                Amplitude Distribution Histogram
              </div>
              <WaveformCanvas
                xAxis={noiseRes.histogramBins}
                xUnit="V"
                dark={dark}
                height={145}
                traces={[
                  { label: 'Counts', data: noiseRes.histogramCounts, color: '#ec4899' },
                ]}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
