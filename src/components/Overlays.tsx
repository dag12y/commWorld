import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Play,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import { commAudioEngine } from '../audio/CommAudioEngine';
import { GUIDED_EXPERIMENTS } from '../engine/experiments';
import { computeSpectrum } from '../engine/fft';
import { ComparisonFairMode, runAnalogSystemComparison } from '../engine/foundations';
import { AnalogModulationScheme } from '../engine/types';
import {
  selectActiveSimulationSnapshot,
  useCommStore,
} from '../store/useCommStore';
import { FoundationsLabPanel } from './FoundationsLabPanel';
import { VsbTvPanel } from './VsbTvPanel';
import { SpectrumCanvas } from './charts/SpectrumCanvas';
import { WaveformCanvas } from './charts/WaveformCanvas';

const ANALOG_SCHEMES: AnalogModulationScheme[] = ['AM', 'DSB-SC', 'SSB', 'VSB', 'FM', 'PM'];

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
    startFollowSignal,
    theme,
    setTheme,
    graphicsQuality,
    setGraphicsQuality,
    signalViz,
    updateSignalViz,
    compareConfig,
    updateCompareConfig,
    selectedChapterFilter,
    setSelectedChapterFilter,
    selectObject,
    focusDistrict,
    enterRoom,
    updateTransmitter,
    updateReceiver,
    setDrawerTab,
    conditionerConfig,
    channelEnv,
    rxDspConfig,
    audioSource,
    noiseSeed,
  } = state;

  const [selectedAnswer, setSelectedAnswer] = useState<Record<string, number>>({});
  const [chapterFilterAll, setChapterFilterAll] = useState(true);

  const { tx, rx, link, session, waveforms } = selectActiveSimulationSnapshot(state);
  const dark = theme === 'dark';

  const modSpec = useMemo(
    () => computeSpectrum(session.preview.modulated, session.processingSampleRate),
    [session.preview.modulated, session.processingSampleRate]
  );

  const compareResult = useMemo(() => {
    if (activeSection !== 'compare') return null;
    return runAnalogSystemComparison({
      schemeA: compareConfig.schemeA,
      schemeB: compareConfig.schemeB,
      fairMode: compareConfig.fairMode,
      source: audioSource,
      conditioner: conditionerConfig,
      baseTx: tx,
      baseRx: rx,
      env: channelEnv,
      rxDsp: rxDspConfig,
      noiseSeed,
    });
  }, [
    activeSection,
    compareConfig,
    audioSource,
    conditionerConfig,
    tx,
    rx,
    channelEnv,
    rxDspConfig,
    noiseSeed,
  ]);

  if (activeSection === 'world') return null;

  const visibleExperiments = chapterFilterAll
    ? GUIDED_EXPERIMENTS
    : GUIDED_EXPERIMENTS.filter((e) => e.chapter === selectedChapterFilter);

  const activeExp =
    GUIDED_EXPERIMENTS.find((e) => e.id === activeExperimentId) ?? GUIDED_EXPERIMENTS[0];
  const chosenOpt = selectedAnswer[activeExp.id];

  const openBroadcastStation = (modulation: 'AM' | 'FM') => {
    const carrierFreqMHz = modulation === 'AM' ? 1 : 98.5;
    setActiveSection('world');
    enterRoom('studio_booth');
    const { selectedTxId, selectedRxId } = useCommStore.getState();
    updateTransmitter(selectedTxId, { modulation, carrierFreqMHz });
    updateReceiver(selectedRxId, { tunedFreqMHz: carrierFreqMHz, fineTuningOffsetHz: 0 });
  };

  const handleBlockJump = (block: 'source' | 'tx' | 'channel' | 'rx' | 'dest') => {
    setActiveSection('world');
    if (block === 'source') {
      selectObject('tx-radio');
      enterRoom('studio_booth');
    } else if (block === 'tx') {
      selectObject('tx-radio');
      enterRoom('tx_room');
    } else if (block === 'channel') {
      focusDistrict('mountain');
    } else if (block === 'rx') {
      selectObject('rx-park');
      focusDistrict('park');
    } else {
      selectObject('rx-home');
      enterRoom('living_room');
    }
  };

  return (
    <div className="fixed inset-0 top-13 z-40 flex items-center justify-center bg-slate-950/60 p-4 md:p-8">
      <div className="w-full max-w-5xl max-h-[86vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              {activeSection === 'chapters' &&
                'ECEG-3174 · Analog Communication Systems (Chapters 1–4)'}
              {activeSection === 'experiments' && 'Guided Course Experiments (Chapters 1–4)'}
              {activeSection === 'compare' && 'Chapter 4 · Fair System A/B Comparison'}
              {activeSection === 'lab' && 'Signal Valley Engineering Laboratory'}
              {activeSection === 'settings' && 'Simulation & Graphics Settings'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeSection === 'chapters' &&
                'Click any block or chapter station to jump straight into Signal Valley 3D or an interactive bench'}
              {activeSection === 'experiments' &&
                `${completedExperiments.length} of ${GUIDED_EXPERIMENTS.length} experiments completed · Connected to live SignalSession`}
              {activeSection === 'compare' &&
                `Identical source (${audioSource.label}), distance (${link.distanceKm.toFixed(2)} km), and AWGN noise`}
              {activeSection === 'lab' &&
                `Live Virtual Bench · Connected to ${tx.name} → ${rx.name}`}
              {activeSection === 'settings' &&
                'Appearance, rendering quality, and electromagnetic wave visualization'}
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
          {activeSection === 'chapters' && (
            <div className="space-y-6 text-xs">
              {/* Chapter 1 Interactive 5-Block Diagram */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-display font-bold text-slate-900 dark:text-white">
                    Chapter 1 · Interactive Communication System Model (Click to Fly to 3D Stage)
                  </span>
                  <button
                    onClick={() => {
                      setActiveSection('world');
                      startFollowSignal();
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 text-white font-semibold cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Launch 10-Stage Guided Tour</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(
                    [
                      ['source', '1. Info Source', 'Studio Booth Mic / Frame'],
                      ['tx', '2. Transmitter', 'Modulator & RF PA'],
                      ['channel', '3. Channel', 'FSPL, Obstacles & AWGN'],
                      ['rx', '4. Receiver', 'Tuner, BPF & Detector'],
                      ['dest', '5. Destination', 'Home Speaker / TV CRT'],
                    ] as const
                  ).map(([id, title, sub]) => (
                    <button
                      key={id}
                      onClick={() => handleBlockJump(id)}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 text-left space-y-1 cursor-pointer transition-colors"
                    >
                      <div className="font-semibold text-sky-700 dark:text-sky-400 flex items-center justify-between">
                        <span>{title}</span>
                        <ArrowRight className="w-3 h-3" />
                      </div>
                      <div className="text-[11px] text-slate-500">{sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Chapters 1-4 Syllabus Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-display font-bold">
                      Chapter 1 · Signals, Spectra &amp; Random Processes
                    </h3>
                    <span className="font-mono text-[11px] text-slate-500">Engineering Lab</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    Fourier signal synthesis, time vs. frequency domains, ensemble realizations, autocorrelation R_x(τ), PSD S_x(f), and Gaussian vs. White noise distinctions.
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setActiveSection('world');
                        setDrawerTab('foundations');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold cursor-pointer"
                    >
                      Open Foundations Lab
                    </button>
                    <button
                      onClick={() => {
                        setActiveSection('world');
                        enterRoom('eng_lab');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Enter 3D Lab
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-display font-bold">
                      Chapter 2 · Amplitude Modulation (AM, DSB-SC, SSB, VSB)
                    </h3>
                    <span className="font-mono text-[11px] text-slate-500">Stations &amp; TV</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    Carrier efficiency η, overmodulation envelope distortion, RC diagonal clipping, synchronous quadrature null, USB/LSB fine-tuning pitch shift, and VSB analog TV picture recovery.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => openBroadcastStation('AM')}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold cursor-pointer"
                    >
                      AM Radio Studio
                    </button>
                    <button
                      onClick={() => {
                        setActiveSection('world');
                        enterRoom('eng_lab');
                        setDrawerTab('spectrum');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      DSB-SC Bench
                    </button>
                    <button
                      onClick={() => {
                        setActiveSection('world');
                        selectObject('tx-amateur');
                        enterRoom('amateur_station');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold cursor-pointer"
                    >
                      Amateur SSB Shack
                    </button>
                    <button
                      onClick={() => {
                        setActiveSection('world');
                        setDrawerTab('tv_pll');
                        enterRoom('tv_studio');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      VSB TV Studio
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-display font-bold">
                      Chapter 3 · Angle Modulation (FM &amp; PM)
                    </h3>
                    <span className="font-mono text-[11px] text-slate-500">FM &amp; Two-Way</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    Frequency deviation Δf, modulation index β, Carson’s rule bandwidth, pre-emphasis / de-emphasis (75 μs), PM sensitivity kp, and educational PLL phase tracking.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => openBroadcastStation('FM')}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold cursor-pointer"
                    >
                      FM Radio Studio
                    </button>
                    <button
                      onClick={() => {
                        setActiveSection('world');
                        selectObject('tx-twoway');
                        focusDistrict('twoway_zone');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold cursor-pointer"
                    >
                      Two-Way Zone (PM)
                    </button>
                    <button
                      onClick={() => {
                        setActiveSection('world');
                        setDrawerTab('tv_pll');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Open PLL Scope
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-display font-bold">
                      Chapter 4 · Noise Effects &amp; Analog System Trade-offs
                    </h3>
                    <span className="font-mono text-[11px] text-slate-500">Compare Systems</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    Input vs. post-detection SNR across AM, DSB-SC, SSB, VSB, FM, and PM, FM capture/noise-quieting trade-offs against bandwidth, and terrain/distance coverage limits.
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setActiveSection('compare')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      Open Fair A/B Comparison
                    </button>
                    <button
                      onClick={() => {
                        setChapterFilterAll(false);
                        setSelectedChapterFilter(4);
                        setActiveSection('experiments');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Ch. 4 Experiments
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'experiments' && (
            <div className="space-y-4">
              {/* Chapter Filter Bar */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  onClick={() => setChapterFilterAll(true)}
                  className={`px-3 py-1 rounded-lg font-semibold border cursor-pointer ${
                    chapterFilterAll
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  All Chapters ({GUIDED_EXPERIMENTS.length})
                </button>
                {([1, 2, 3, 4] as const).map((ch) => (
                  <button
                    key={ch}
                    onClick={() => {
                      setChapterFilterAll(false);
                      setSelectedChapterFilter(ch);
                    }}
                    className={`px-3 py-1 rounded-lg font-semibold border cursor-pointer ${
                      !chapterFilterAll && selectedChapterFilter === ch
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Chapter {ch}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-1.5">
                  {visibleExperiments.map((exp) => {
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
                          <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                            Ch.{exp.chapter}
                          </span>
                          {String(exp.number).padStart(2, '0')}. {exp.title}
                        </span>
                        {done && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Active Experiment Detail */}
                <div className="md:col-span-2 space-y-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400 font-semibold">
                        Chapter {activeExp.chapter}
                      </div>
                      <h3 className="text-base font-display font-bold">
                        {activeExp.number}. {activeExp.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      {activeExp.number === 1 && (
                        <button
                          onClick={() => {
                            applyExperimentPreset(activeExp.id);
                            startFollowSignal();
                          }}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Follow My Signal</span>
                        </button>
                      )}
                      <button
                        onClick={() => applyExperimentPreset(activeExp.id)}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Load in 3D World</span>
                      </button>
                    </div>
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
                      Procedure &amp; Live Measurements
                    </h4>
                    <ol className="list-decimal pl-5 text-xs space-y-1 text-slate-700 dark:text-slate-300">
                      {activeExp.steps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                    <div className="mt-2 p-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 font-mono text-[11px] flex flex-wrap gap-4">
                      <span>Mode: {tx.modulation}</span>
                      <span>Pr: {link.rxPowerDBm} dBm</span>
                      <span>Out-SNR: {session.comparison.outputSnrDB} dB</span>
                      <span>RMS Err: {session.comparison.rmsError}</span>
                      <span>Corr: {session.comparison.correlation}</span>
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
            </div>
          )}

          {activeSection === 'compare' && compareResult && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">System A</span>
                  <select
                    value={compareConfig.schemeA}
                    onChange={(e) =>
                      updateCompareConfig({ schemeA: e.target.value as AnalogModulationScheme })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                  >
                    {ANALOG_SCHEMES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">System B</span>
                  <select
                    value={compareConfig.schemeB}
                    onChange={(e) =>
                      updateCompareConfig({ schemeB: e.target.value as AnalogModulationScheme })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                  >
                    {ANALOG_SCHEMES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Fairness Baseline</span>
                  </span>
                  <select
                    value={compareConfig.fairMode}
                    onChange={(e) =>
                      updateCompareConfig({ fairMode: e.target.value as ComparisonFairMode })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="equal_tx_power">Equal Transmitted Power (Pt = {tx.powerWatts} W)</option>
                    <option value="equal_input_snr">Equal Pre-Detection Input SNR</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    ['A', compareResult.sideA, '#0284c7'],
                    ['B', compareResult.sideB, '#10b981'],
                  ] as const
                ).map(([tag, side, color]) => (
                  <div
                    key={tag}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-sm"
                          style={{ backgroundColor: color }}
                        />
                        <h3 className="text-sm font-display font-bold">
                          System {tag}: {side.scheme}
                        </h3>
                      </div>
                      <button
                        onClick={() => {
                          commAudioEngine.setVolume(rx.volume, false);
                          commAudioEngine.playBuffer(
                            side.session.reconstructedAudio,
                            side.session.processingSampleRate,
                            0,
                            false
                          );
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-semibold cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Play {side.scheme}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-slate-500">Bandwidth</div>
                        <div className="font-semibold">{side.occupiedBandwidthKHz} kHz</div>
                      </div>
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-slate-500">Power Eff. η</div>
                        <div className="font-semibold">{side.powerEfficiencyPct}%</div>
                      </div>
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-slate-500">Pre-SNR</div>
                        <div className="font-semibold">{side.snrPreDB.toFixed(1)} dB</div>
                      </div>
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-slate-500">Output SNR</div>
                        <div className="font-semibold text-sky-600 dark:text-sky-400">
                          {side.outputSnrDB.toFixed(1)} dB
                        </div>
                      </div>
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-slate-500">RMS Error</div>
                        <div className="font-semibold">{side.rmsError.toFixed(3)}</div>
                      </div>
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-slate-500">Correlation</div>
                        <div className="font-semibold">{side.correlation.toFixed(2)}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">
                  Recovered Audio Overlay ({compareResult.sideA.scheme} vs {compareResult.sideB.scheme})
                </div>
                <WaveformCanvas
                  xAxis={compareResult.sideA.session.preview.timeAxisMs}
                  xUnit="ms"
                  dark={dark}
                  height={175}
                  traces={[
                    {
                      label: 'Original m[n]',
                      data: compareResult.sideA.session.preview.conditioned,
                      color: '#64748b',
                      dashed: true,
                    },
                    {
                      label: `A (${compareResult.sideA.scheme})`,
                      data: compareResult.sideA.session.preview.reconstructed,
                      color: '#0284c7',
                    },
                    {
                      label: `B (${compareResult.sideB.scheme})`,
                      data: compareResult.sideB.session.preview.reconstructed,
                      color: '#10b981',
                    },
                  ]}
                />
              </div>
            </div>
          )}

          {activeSection === 'lab' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Oscilloscope — Conditioned vs Recovered</span>
                    <span className="font-mono text-slate-500">
                      {tx.modulation} · {session.comparison.outputSnrDB} dB Out-SNR
                    </span>
                  </div>
                  <WaveformCanvas
                    xAxis={session.preview.timeAxisMs}
                    xUnit="ms"
                    dark={dark}
                    height={190}
                    traces={[
                      { label: 'Conditioned', data: session.preview.conditioned, color: '#22c55e' },
                      { label: 'Recovered', data: session.preview.reconstructed, color: '#14b8a6' },
                      { label: 'Error', data: session.preview.error, color: '#f97316', dashed: true },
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

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <FoundationsLabPanel />
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <VsbTvPanel compact={false} />
              </div>
            </div>
          )}

          {activeSection === 'settings' && (
            <div className="max-w-xl space-y-5 text-xs">
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="font-semibold text-sm">Interface &amp; Sky Theme</div>
                  <div className="text-slate-500">
                    Switch Signal Valley between crisp daylight and night observatory mode
                  </div>
                </div>
                <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <button
                    onClick={() => setTheme('light')}
                    className={`px-3 py-1.5 font-semibold cursor-pointer ${
                      theme === 'light'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Light
                  </button>
                  <button
                    onClick={() => setTheme('dark')}
                    className={`px-3 py-1.5 font-semibold cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Dark
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="font-semibold text-sm">3D Graphics Quality</div>
                  <div className="text-slate-500">
                    Adjust shadow maps and pixel density for laptop performance
                  </div>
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
                <div className="font-semibold text-sm flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-sky-600" />
                  <span>Electromagnetic Wave Visualization</span>
                </div>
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
