import React, { useMemo, useState } from 'react';
import { CheckCircle2, Play, X } from 'lucide-react';
import { GUIDED_EXPERIMENTS } from '../engine/experiments';
import { simulateSamplingAndPulse } from '../engine/sampling';
import { simulateDigitalChain } from '../engine/digital';
import { computeSpectrum } from '../engine/fft';
import {
  selectActiveSimulationSnapshot,
  useCommStore,
} from '../store/useCommStore';
import { WaveformCanvas } from './charts/WaveformCanvas';
import { SpectrumCanvas } from './charts/SpectrumCanvas';
import { ConstellationCanvas } from './charts/ConstellationCanvas';

export const SectionModalHost: React.FC = () => {
  const state = useCommStore();
  const {
    activeSection,
    setActiveSection,
    activeExperimentId,
    setActiveExperiment,
    applyExperimentPreset,
    completedExperiments,
    markExperimentCompleted,
    theme,
    setTheme,
    graphicsQuality,
    setGraphicsQuality,
    signalViz,
    updateSignalViz,
    samplingConfig,
    updateSamplingConfig,
  } = state;

  const [selectedAnswer, setSelectedAnswer] = useState<Record<string, number>>({});

  const { tx, rx, link, waveforms } = selectActiveSimulationSnapshot(state);
  const dark = theme === 'dark';

  const modSpec = useMemo(
    () => computeSpectrum(waveforms.modulated, waveforms.sampleRateHz),
    [waveforms.modulated, waveforms.sampleRateHz]
  );
  const samplingSim = useMemo(
    () =>
      simulateSamplingAndPulse({
        signalFreqHz: samplingConfig.signalFreqHz,
        sampleRateHz: samplingConfig.sampleRateHz,
        quantizationBits: samplingConfig.quantizationBits,
      }),
    [samplingConfig]
  );
  const digitalSim = useMemo(
    () =>
      simulateDigitalChain({
        scheme: tx.digitalModulation,
        bitSequence: tx.bitSequence,
        ebN0DB: Math.max(-2, Math.min(24, link.snrPreDB)),
        bitRateKbps: tx.bitRateKbps,
      }),
    [tx.digitalModulation, tx.bitSequence, tx.bitRateKbps, link.snrPreDB]
  );

  if (activeSection === 'world') return null;

  const activeExp =
    GUIDED_EXPERIMENTS.find((e) => e.id === activeExperimentId) ?? GUIDED_EXPERIMENTS[0];
  const chosenOpt = selectedAnswer[activeExp.id];

  return (
    <div className="fixed inset-0 top-13 z-40 flex items-center justify-center bg-slate-950/55 p-4 md:p-8">
      <div className="w-full max-w-5xl max-h-[86vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              {activeSection === 'experiments' && 'Guided University Experiments'}
              {activeSection === 'lab' && 'Signal Valley Engineering Laboratory'}
              {activeSection === 'guide' && 'Communication Systems Learning Guide'}
              {activeSection === 'settings' && 'Simulation & Graphics Settings'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeSection === 'experiments' &&
                `${completedExperiments.length} of ${GUIDED_EXPERIMENTS.length} experiments completed · Connected to live Signal Valley state`}
              {activeSection === 'lab' &&
                `Live Virtual Bench · Connected to ${tx.name} → ${rx.name}`}
              {activeSection === 'guide' &&
                'Progressive reference from fundamentals to modulation, link budgets, and digital constellations'}
              {activeSection === 'settings' &&
                'Appearance, rendering quality, and propagation visualization controls'}
            </p>
          </div>
          <button
            onClick={() => setActiveSection('world')}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto thin-scroll p-6">
          {activeSection === 'experiments' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Experiment List */}
              <div className="space-y-1.5">
                {GUIDED_EXPERIMENTS.map((exp) => {
                  const done = completedExperiments.includes(exp.id);
                  const active = exp.id === activeExp.id;
                  return (
                    <button
                      key={exp.id}
                      onClick={() => setActiveExperiment(exp.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                        active
                          ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-300 dark:border-sky-800 font-semibold text-sky-900 dark:text-sky-100'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="truncate">
                        {String(exp.number).padStart(2, '0')}. {exp.title}
                      </span>
                      {done && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Active Experiment Detail */}
              <div className="md:col-span-2 space-y-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-base font-display font-bold">
                    {activeExp.number}. {activeExp.title}
                  </h3>
                  <button
                    onClick={() => applyExperimentPreset(activeExp.id)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Load in 3D World</span>
                  </button>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Learning Objectives
                  </h4>
                  <ul className="list-disc pl-5 text-xs space-y-1 text-slate-700 dark:text-slate-300">
                    {activeExp.objectives.map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="font-semibold">Background Theory</div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeExp.theory}
                  </p>
                  <div className="font-mono bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800">
                    {activeExp.equation}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Procedure & Live Readout
                  </h4>
                  <ol className="list-decimal pl-5 text-xs space-y-1 text-slate-700 dark:text-slate-300">
                    {activeExp.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                  <div className="mt-2 p-2.5 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 font-mono text-[11px] flex flex-wrap gap-4">
                    <span>Current Mode: {tx.isDigital ? tx.digitalModulation : tx.modulation}</span>
                    <span>Pr: {link.rxPowerDBm} dBm</span>
                    <span>Post-SNR: {link.snrPostDB} dB</span>
                    <span>FSPL: {link.fsplDB} dB</span>
                  </div>
                </div>

                {/* Verification Question */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="text-xs font-semibold">{activeExp.question}</div>
                  <div className="space-y-1.5">
                    {activeExp.options.map((opt, idx) => {
                      const picked = chosenOpt === idx;
                      const isCorrect = idx === activeExp.correctOptionIndex;
                      return (
                        <button
                          key={opt}
                          onClick={() => {
                            setSelectedAnswer((prev) => ({ ...prev, [activeExp.id]: idx }));
                            if (isCorrect) markExperimentCompleted(activeExp.id);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                            picked
                              ? isCorrect
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-900 dark:text-emerald-100 font-semibold'
                                : 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-900 dark:text-rose-100'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {chosenOpt !== undefined && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                      <strong>Conclusion:</strong> {activeExp.conclusion}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeSection === 'lab' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Oscilloscope — Modulated vs Demodulated</span>
                    <span className="font-mono text-slate-500">
                      {tx.modulation} · {tx.messageFreqHz} Hz
                    </span>
                  </div>
                  <WaveformCanvas
                    xAxis={waveforms.timeAxisMs}
                    xUnit="ms"
                    dark={dark}
                    height={190}
                    traces={[
                      { label: 'Modulated', data: waveforms.modulated, color: '#f59e0b' },
                      { label: 'Demodulated', data: waveforms.demodulated, color: '#10b981' },
                    ]}
                  />
                </div>
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <SpectrumCanvas
                    spectrum={modSpec}
                    maxDisplayFreqHz={waveforms.visualCarrierHz * 2}
                    title="Spectrum Analyzer — Passband |S(f)|"
                    accentColor="#0284c7"
                    height={210}
                    dark={dark}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Sampling & PCM Quantization Bench</span>
                    <span className="font-mono">
                      fs={samplingConfig.sampleRateHz} Hz · {samplingConfig.quantizationBits}-bit
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label>
                      <span className="text-slate-500">fm (Hz)</span>
                      <input
                        type="number"
                        min={50}
                        max={800}
                        value={samplingConfig.signalFreqHz}
                        onChange={(e) =>
                          updateSamplingConfig({ signalFreqHz: Number(e.target.value) || 200 })
                        }
                        className="mt-1 w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    </label>
                    <label>
                      <span className="text-slate-500">fs (Hz)</span>
                      <input
                        type="number"
                        min={100}
                        max={3000}
                        value={samplingConfig.sampleRateHz}
                        onChange={(e) =>
                          updateSamplingConfig({ sampleRateHz: Number(e.target.value) || 1000 })
                        }
                        className="mt-1 w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    </label>
                    <label>
                      <span className="text-slate-500">Bits</span>
                      <input
                        type="number"
                        min={2}
                        max={12}
                        value={samplingConfig.quantizationBits}
                        onChange={(e) =>
                          updateSamplingConfig({ quantizationBits: Number(e.target.value) || 6 })
                        }
                        className="mt-1 w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    </label>
                  </div>
                  <WaveformCanvas
                    xAxis={samplingSim.continuousTimeMs}
                    xUnit="ms"
                    dark={dark}
                    height={165}
                    traces={[
                      { label: 'Input', data: samplingSim.continuousSignal, color: '#0284c7' },
                      { label: 'Sinc', data: samplingSim.reconstructedSignal, color: '#f59e0b', dashed: true },
                    ]}
                    samplePoints={{
                      x: samplingSim.sampleTimesMs,
                      y: samplingSim.quantizedValues,
                      color: '#10b981',
                    }}
                  />
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex gap-4 items-center">
                  <ConstellationCanvas points={digitalSim.constellation} size={190} dark={dark} />
                  <div className="text-xs space-y-2">
                    <div className="font-semibold">Digital Vector Signal Analyzer</div>
                    <div className="font-mono space-y-1 text-slate-600 dark:text-slate-300">
                      <div>Scheme: {digitalSim.scheme}</div>
                      <div>Eb/N0: {digitalSim.ebN0DB} dB</div>
                      <div>Symbol Rate: {digitalSim.symbolRateKbaud} kbaud</div>
                      <div>Measured BER: {digitalSim.measuredBer.toExponential(2)}</div>
                      <div>Theory BER: {digitalSim.theoreticalBer.toExponential(2)}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'guide' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs leading-relaxed">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-sm font-display font-bold">1. The Radio Signal Chain</h3>
                <p className="text-slate-600 dark:text-slate-300">
                  Every radio broadcast begins with a baseband message (voice, music, or test tone) that cannot efficiently radiate from practical antennas because its wavelength is kilometers long. Modulation shifts that message onto a high-frequency RF carrier, amplifies it, radiates it into the channel, and recovers it inside a tuned receiver.
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-sm font-display font-bold">2. AM vs FM Trade-offs</h3>
                <p className="text-slate-600 dark:text-slate-300">
                  Conventional AM keeps occupied bandwidth compact (2·fm) and supports inexpensive envelope detectors when μ ≤ 1, but amplitude noise directly corrupts the audio. FM keeps carrier amplitude constant and encodes information in instantaneous frequency, trading wider Carson bandwidth for strong noise immunity.
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-sm font-display font-bold">3. Free-Space Path Loss & Obstacles</h3>
                <p className="text-slate-600 dark:text-slate-300">
                  In Signal Valley, 1 world unit equals 50 meters (0.05 km). As receivers move away from the broadcast tower, received power falls by 6.02 dB per distance doubling via the Friis equation. Hills like East Mountain Peak block direct line-of-sight and add diffraction loss.
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-sm font-display font-bold">4. Sampling, PCM & Digital Constellations</h3>
                <p className="text-slate-600 dark:text-slate-300">
                  Modern cellular and satellite links digitize signals above the Nyquist rate (fs ≥ 2·fmax), quantize them into bits (SQNR ≈ 6.02b + 1.76 dB), and map bit groups onto I/Q constellations (BPSK, QPSK, 16-QAM) balancing throughput against bit error rate.
                </p>
              </div>
            </div>
          )}

          {activeSection === 'settings' && (
            <div className="max-w-xl space-y-5 text-xs">
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="font-semibold text-sm">Interface & Sky Theme</div>
                  <div className="text-slate-500">Switch Signal Valley between crisp daylight and night observatory mode</div>
                </div>
                <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <button
                    onClick={() => setTheme('light')}
                    className={`px-3 py-1.5 font-semibold cursor-pointer ${
                      theme === 'light' ? 'bg-sky-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Light
                  </button>
                  <button
                    onClick={() => setTheme('dark')}
                    className={`px-3 py-1.5 font-semibold cursor-pointer ${
                      theme === 'dark' ? 'bg-sky-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Dark
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="font-semibold text-sm">3D Graphics Quality</div>
                  <div className="text-slate-500">Adjust shadow maps and pixel density for laptop performance</div>
                </div>
                <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                  {(['low', 'medium', 'high'] as const).map((q) => (
                    <button
                      key={q}
                      onClick={() => setGraphicsQuality(q)}
                      className={`px-3 py-1.5 font-semibold capitalize cursor-pointer ${
                        graphicsQuality === q
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="font-semibold text-sm">Electromagnetic Wave Visualization</div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Wave Intensity</span>
                    <span className="font-mono">{Math.round(signalViz.intensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={signalViz.intensity}
                    onChange={(e) => updateSignalViz({ intensity: Number(e.target.value) })}
                    className="w-full accent-sky-600"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Show Line-of-Sight Ray</span>
                  <input
                    type="checkbox"
                    checked={signalViz.showLosRay}
                    onChange={(e) => updateSignalViz({ showLosRay: e.target.checked })}
                    className="accent-sky-600"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
