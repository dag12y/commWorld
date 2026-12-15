import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, EyeOff, Maximize2 } from 'lucide-react';
import { CIRCUIT_SCHEMATICS } from '../engine/circuits';
import { simulateDigitalChain } from '../engine/digital';
import { computeSpectrum } from '../engine/fft';
import { simulateSamplingAndPulse } from '../engine/sampling';
import { DigitalModulationScheme } from '../engine/types';
import {
  FOLLOW_SIGNAL_STAGES,
  selectActiveSimulationSnapshot,
  useCommStore,
} from '../store/useCommStore';
import { ConstellationCanvas } from './charts/ConstellationCanvas';
import { SpectrumCanvas } from './charts/SpectrumCanvas';
import { WaveformCanvas } from './charts/WaveformCanvas';

export const EngineeringDrawer: React.FC = () => {
  const state = useCommStore();
  const {
    drawerExpanded,
    setDrawerExpanded,
    drawerTab,
    setDrawerTab,
    drawerHeightPx,
    setDrawerHeightPx,
    theme,
    samplingConfig,
    updateSamplingConfig,
    updateTransmitter,
    zenMode,
    setZenMode,
    followStageIndex,
    setFollowStage,
    setInstrumentZoomType,
  } = state;

  const { tx, rx, link, session, waveforms } = selectActiveSimulationSnapshot(state);
  const dark = theme === 'dark';

  const [selectedCircuitId, setSelectedCircuitId] = useState<string>(CIRCUIT_SCHEMATICS[0].id);
  const [selectedComponentId, setSelectedComponentId] = useState<string>(
    CIRCUIT_SCHEMATICS[0].components[0].id
  );
  const [pulseView, setPulseView] = useState<'sampled' | 'pam' | 'pwm' | 'ppm'>('sampled');

  const msgSpectrum = useMemo(
    () => computeSpectrum(session.preview.conditioned, session.processingSampleRate),
    [session.preview.conditioned, session.processingSampleRate]
  );
  const modSpectrum = useMemo(
    () => computeSpectrum(session.preview.modulated, session.processingSampleRate),
    [session.preview.modulated, session.processingSampleRate]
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

  const activeCircuit =
    CIRCUIT_SCHEMATICS.find((c) => c.id === selectedCircuitId) ?? CIRCUIT_SCHEMATICS[0];
  const activeComp =
    activeCircuit.components.find((c) => c.id === selectedComponentId) ??
    activeCircuit.components[0];

  const handleResizeDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = drawerHeightPx;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(220, Math.min(520, startH + (startY - ev.clientY)));
      setDrawerHeightPx(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (zenMode) {
    return (
      <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 z-30">
        <button
          onClick={() => setZenMode(false)}
          className="px-4 py-2 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-sm text-xs font-semibold cursor-pointer"
        >
          Show Simulation HUD (H)
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Engineering analysis drawer"
      className="pointer-events-auto w-full max-w-[1160px] mx-auto rounded-t-2xl bg-white/95 dark:bg-slate-900/95 border border-b-0 border-slate-200 dark:border-slate-800 shadow-lg transition-transform duration-200"
    >
      {/* Top Resize Grip when expanded */}
      {drawerExpanded && (
        <div
          onMouseDown={handleResizeDrag}
          title="Drag to resize engineering drawer"
          className="h-2 w-full cursor-ns-resize flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-t-2xl"
        >
          <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
      )}

      {/* Collapsed / Header Strip */}
      <div className="px-4 py-2 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setDrawerExpanded(!drawerExpanded)}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-600 cursor-pointer whitespace-nowrap"
          >
            {drawerExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
            <span>Engineering Analyzer</span>
          </button>

          <span className="hidden sm:inline text-xs text-slate-400">·</span>
          <div className="hidden sm:flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 truncate">
            <span>
              {tx.isDigital ? tx.digitalModulation : tx.modulation} @ {tx.carrierFreqMHz.toFixed(2)} MHz
            </span>
            <span>·</span>
            <span>Pr {link.rxPowerDBm.toFixed(1)} dBm</span>
            <span>·</span>
            <span>Out-SNR {session.comparison.outputSnrDB.toFixed(1)} dB</span>
            <span>·</span>
            <span>Corr {session.comparison.correlation.toFixed(2)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {drawerExpanded && (
            <div className="hidden md:flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  ['waveforms', 'Waveforms'],
                  ['spectrum', 'Spectrum'],
                  ['sampling', 'Sampling & PCM'],
                  ['digital', 'Digital'],
                  ['circuits', 'Circuits (12)'],
                  ['equations', 'Link Budget'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setDrawerTab(id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    drawerTab === id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <button
            onClick={() =>
              setInstrumentZoomType(drawerTab === 'spectrum' ? 'spectrum' : 'oscilloscope')
            }
            title="Enlarge Instrument with Cursor Measurements"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setZenMode(true)}
            title="Hide HUD for full-screen world inspection (H)"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Expandable Body */}
      {drawerExpanded && (
        <div
          style={{ height: `${drawerHeightPx}px` }}
          className="p-4 overflow-y-auto thin-scroll"
        >
          {/* Mobile tab selector */}
          <div className="flex md:hidden gap-1 mb-3 overflow-x-auto pb-1">
            {(
              [
                ['waveforms', 'Waveforms'],
                ['spectrum', 'Spectrum'],
                ['sampling', 'Sampling & PCM'],
                ['digital', 'Digital'],
                ['circuits', 'Circuits'],
                ['equations', 'Link Budget'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setDrawerTab(id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                  drawerTab === id
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {drawerTab === 'waveforms' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-4">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    End-to-End SignalSession Waveforms ({tx.modulation})
                  </span>
                  <span className="font-mono text-slate-500">
                    {waveforms.overmodulated
                      ? 'Overmodulated (μ > 1) — Envelope inversion visible'
                      : `RMS Error: ${session.comparison.rmsError} · NMSE: ${session.comparison.nmse} · Delay: ${session.comparison.delayMs} ms`}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">
                  RX: {rx.name} ({rx.amDetector}, BW {rx.bandwidthKHz} kHz)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Conditioned m[n], Recovered m̂[n] & Error e[n]
                  </div>
                  <WaveformCanvas
                    xAxis={session.preview.timeAxisMs}
                    xUnit="ms"
                    dark={dark}
                    height={175}
                    traces={[
                      { label: 'Message', data: session.preview.conditioned, color: '#22c55e' },
                      { label: 'Recovered', data: session.preview.reconstructed, color: '#14b8a6' },
                      { label: 'Error', data: session.preview.error, color: '#f97316', dashed: true },
                    ]}
                  />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Carrier c(t), Modulated s(t) & Envelope
                  </div>
                  <WaveformCanvas
                    xAxis={session.preview.timeAxisMs}
                    xUnit="ms"
                    dark={dark}
                    height={175}
                    traces={[
                      { label: 'Carrier', data: session.preview.carrier, color: '#8b5cf6', dashed: true },
                      { label: 'Modulated', data: session.preview.modulated, color: '#0284c7' },
                      ...(tx.modulation === 'AM'
                        ? [{ label: 'Envelope', data: waveforms.envelopeUpper, color: '#ef4444', dashed: true }]
                        : []),
                    ]}
                  />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Channel r(t) vs Filtered r_f(t) ({link.snrPreDB.toFixed(1)} dB Pre-SNR)
                  </div>
                  <WaveformCanvas
                    xAxis={session.preview.timeAxisMs}
                    xUnit="ms"
                    dark={dark}
                    height={175}
                    traces={[
                      { label: 'Received', data: session.preview.received, color: '#f97316', dashed: true },
                      { label: 'Filtered', data: session.preview.filtered, color: '#06b6d4' },
                    ]}
                  />
                </div>
              </div>
            </div>
          )}

          {drawerTab === 'spectrum' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SpectrumCanvas
                spectrum={msgSpectrum}
                maxDisplayFreqHz={Math.max(4500, tx.messageFreqHz * 6)}
                title="Conditioned Baseband Spectrum |M(f)|"
                accentColor="#10b981"
                height={195}
                dark={dark}
              />
              <SpectrumCanvas
                spectrum={modSpectrum}
                maxDisplayFreqHz={session.visualCarrierHz * 2.2}
                title={`Passband Spectrum |S(f)| (Centered at visual carrier ${(session.visualCarrierHz / 1000).toFixed(1)} kHz)`}
                accentColor="#0284c7"
                height={195}
                dark={dark}
              />
            </div>
          )}

          {drawerTab === 'sampling' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="space-y-3 text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  Sampling, Aliasing & PCM Controls
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Input Signal Freq (fm)</span>
                    <span className="font-mono">{samplingConfig.signalFreqHz} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={600}
                    step={25}
                    value={samplingConfig.signalFreqHz}
                    onChange={(e) =>
                      updateSamplingConfig({ signalFreqHz: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Sampling Rate (fs)</span>
                    <span className="font-mono">{samplingConfig.sampleRateHz} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={2000}
                    step={50}
                    value={samplingConfig.sampleRateHz}
                    onChange={(e) =>
                      updateSamplingConfig({ sampleRateHz: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>PCM Quantization Bits (b)</span>
                    <span className="font-mono">
                      {samplingConfig.quantizationBits} bits ({Math.pow(2, samplingConfig.quantizationBits)} levels)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    step={1}
                    value={samplingConfig.quantizationBits}
                    onChange={(e) =>
                      updateSamplingConfig({ quantizationBits: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 font-mono text-[11px]">
                  <div>Nyquist Rate: {samplingSim.nyquistRateHz} Hz</div>
                  <div className={samplingSim.isAliased ? 'text-rose-600 font-semibold' : 'text-emerald-600 font-semibold'}>
                    {samplingSim.isAliased
                      ? `Aliasing Active! Alias = ${samplingSim.apparentAliasFreqHz} Hz`
                      : 'Nyquist Satisfied (No Aliasing)'}
                  </div>
                  <div>
                    PCM SQNR: {samplingSim.measuredSqnrDB} dB (Theory {samplingSim.theoreticalSqnrDB} dB)
                  </div>
                  <div>Bit Rate Rb: {samplingSim.bitRateKbps} kbps</div>
                </div>
              </div>

              <div className="lg:col-span-2 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    {pulseView === 'sampled'
                      ? 'Original vs Sampled & Sinc-Reconstructed Signal'
                      : `${pulseView.toUpperCase()} Pulse Modulation`}
                  </span>
                  <div className="flex gap-1">
                    {(['sampled', 'pam', 'pwm', 'ppm'] as const).map((pv) => (
                      <button
                        key={pv}
                        onClick={() => setPulseView(pv)}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase cursor-pointer ${
                          pulseView === pv
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {pv}
                      </button>
                    ))}
                  </div>
                </div>

                {pulseView === 'sampled' ? (
                  <WaveformCanvas
                    xAxis={samplingSim.continuousTimeMs}
                    xUnit="ms"
                    dark={dark}
                    height={190}
                    traces={[
                      { label: 'Original', data: samplingSim.continuousSignal, color: '#0284c7' },
                      { label: 'Reconstructed', data: samplingSim.reconstructedSignal, color: '#f59e0b', dashed: true },
                    ]}
                    samplePoints={{
                      x: samplingSim.sampleTimesMs,
                      y: samplingSim.quantizedValues,
                      color: '#10b981',
                    }}
                  />
                ) : (
                  <WaveformCanvas
                    xAxis={samplingSim.continuousTimeMs}
                    xUnit="ms"
                    dark={dark}
                    height={190}
                    traces={[
                      {
                        label: pulseView.toUpperCase(),
                        data:
                          pulseView === 'pam'
                            ? samplingSim.pamSignal
                            : pulseView === 'pwm'
                              ? samplingSim.pwmSignal
                              : samplingSim.ppmSignal,
                        color: '#0284c7',
                      },
                    ]}
                  />
                )}
              </div>
            </div>
          )}

          {drawerTab === 'digital' && (
            <div className="flex flex-col md:flex-row gap-4 items-start">
              <div className="space-y-2">
                <div className="text-xs font-semibold">I/Q Constellation ({digitalSim.scheme})</div>
                <ConstellationCanvas points={digitalSim.constellation} size={200} dark={dark} />
              </div>
              <div className="flex-1 w-full space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1">
                    {(['ASK', 'FSK', 'BPSK', 'QPSK', 'QAM16'] as DigitalModulationScheme[]).map(
                      (m) => (
                        <button
                          key={m}
                          onClick={() => updateTransmitter(tx.id, { digitalModulation: m })}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                            tx.digitalModulation === m
                              ? 'bg-violet-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {m === 'QAM16' ? '16-QAM' : m}
                        </button>
                      )
                    )}
                  </div>
                  <div className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    Eb/N0: {digitalSim.ebN0DB} dB · Measured BER: {digitalSim.measuredBer.toExponential(2)} · Theory BER: {digitalSim.theoreticalBer.toExponential(2)}
                  </div>
                </div>
                <WaveformCanvas
                  xAxis={digitalSim.timeAxisMs}
                  xUnit="ms"
                  dark={dark}
                  height={165}
                  traces={[
                    { label: 'Modulated', data: digitalSim.modulated, color: '#8b5cf6' },
                    { label: 'Received', data: digitalSim.received, color: '#0ea5e9', dashed: true },
                  ]}
                />
              </div>
            </div>
          )}

          {drawerTab === 'circuits' && (
            <div className="space-y-3">
              {/* Clickable 10-Stage Signal Chain Navigator */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {FOLLOW_SIGNAL_STAGES.map((st, i) => (
                  <React.Fragment key={st.index}>
                    <button
                      onClick={() => setFollowStage(st.index)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap border cursor-pointer ${
                        followStageIndex === st.index
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {st.index + 1}. {st.shortLabel}
                    </button>
                    {i < FOLLOW_SIGNAL_STAGES.length - 1 && (
                      <span className="text-slate-400 text-xs">→</span>
                    )}
                  </React.Fragment>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1 max-h-48 overflow-y-auto thin-scroll pr-1">
                  <div className="text-xs font-semibold mb-1">12 Communication Circuits</div>
                  {CIRCUIT_SCHEMATICS.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setSelectedCircuitId(c.id);
                        setSelectedComponentId(c.components[0].id);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                        c.id === activeCircuit.id
                          ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-300 dark:border-sky-800 text-sky-900 dark:text-sky-100 font-semibold'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div>{c.title}</div>
                      <div className="text-[10px] text-slate-500">{c.chainStage}</div>
                    </button>
                  ))}
                </div>

                <div className="md:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold">{activeCircuit.title}</h4>
                    <span className="text-[10px] text-slate-500">
                      {activeCircuit.analyticalNote}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    <strong>In:</strong> {activeCircuit.inputSignal} → <strong>Out:</strong> {activeCircuit.outputSignal}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeCircuit.components.map((comp, idx) => (
                      <React.Fragment key={comp.id}>
                        <button
                          onClick={() => setSelectedComponentId(comp.id)}
                          style={{ borderColor: comp.id === activeComp.id ? comp.color : undefined }}
                          className={`px-3 py-1.5 rounded-lg border-2 text-xs font-semibold cursor-pointer ${
                            comp.id === activeComp.id
                              ? 'bg-white dark:bg-slate-900 shadow-xs'
                              : 'bg-white/60 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {comp.name}
                        </button>
                        {idx < activeCircuit.components.length - 1 && (
                          <span className="text-slate-400">→</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {activeComp.name}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{activeComp.role}</p>
                    <div className="font-mono text-[11px] bg-white dark:bg-slate-900 px-2 py-1 rounded border border-slate-200 dark:border-slate-800 inline-block">
                      {activeComp.equation}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Real-world hardware: {activeComp.realWorldExample}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {drawerTab === 'equations' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 font-mono">
                <div className="font-sans font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Live Friis RF Link Budget ({tx.name} → {rx.labelShort})
                </div>
                <div>FSPL = 32.44 + 20·log10({tx.carrierFreqMHz}) + 20·log10({link.distanceKm}) = {link.fsplDB} dB</div>
                <div>Pt = {link.txPowerDBm} dBm, Gt = {tx.antennaGainDBi} dBi, Gr = {rx.antennaGainDBi} dBi</div>
                <div>Losses: Obstacles {link.obstacleLossDB} dB · Pointing {link.pointingLossDB} dB · Tuning {link.tuningLossDB} dB</div>
                <div className="font-semibold text-sky-700 dark:text-sky-300 pt-1">
                  Pr = {link.rxPowerDBm} dBm · Output SNR = {session.comparison.outputSnrDB} dB · NMSE = {session.comparison.nmse}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Mathematical Assumptions & Limitations
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  1 world unit = 50 m (0.05 km). Friis FSPL assumes far-field free space (MF AM ground-wave is not modeled). Terrain blockage uses a simplified heuristic knife-edge diffraction loss. Audio DSP runs in complex baseband at 24 kHz with proportional MHz detuning and alias-free FM deviation mapping.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
