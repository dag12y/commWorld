import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, EyeOff, Maximize2 } from 'lucide-react';
import { CIRCUIT_SCHEMATICS } from '../engine/circuits';
import { computeSpectrum } from '../engine/fft';
import {
  FOLLOW_SIGNAL_STAGES,
  selectActiveSimulationSnapshot,
  useCommStore,
} from '../store/useCommStore';
import { FoundationsLabPanel } from './FoundationsLabPanel';
import { VsbTvPanel } from './VsbTvPanel';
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
    zenMode,
    setZenMode,
    followStageIndex,
    setFollowStage,
    setInstrumentZoomType,
    updateReceiver,
  } = state;

  const { tx, rx, link, session, waveforms } = selectActiveSimulationSnapshot(state);
  const dark = theme === 'dark';

  const [selectedCircuitId, setSelectedCircuitId] = useState<string>(CIRCUIT_SCHEMATICS[0].id);
  const [selectedComponentId, setSelectedComponentId] = useState<string>(
    CIRCUIT_SCHEMATICS[0].components[0].id
  );

  const msgSpectrum = useMemo(
    () => computeSpectrum(session.preview.conditioned, session.processingSampleRate),
    [session.preview.conditioned, session.processingSampleRate]
  );
  const modSpectrum = useMemo(
    () => computeSpectrum(session.preview.modulated, session.processingSampleRate),
    [session.preview.modulated, session.processingSampleRate]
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
      const next = Math.max(220, Math.min(540, startH + (startY - ev.clientY)));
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
          className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm text-xs font-semibold cursor-pointer"
        >
          Show Simulation HUD (H)
        </button>
      </div>
    );
  }

  const tabs = [
    ['waveforms', 'Waveforms'],
    ['spectrum', 'Spectrum'],
    ['foundations', 'Foundations (Ch.1)'],
    ['tv_pll', 'VSB TV & PLL'],
    ['circuits', `Circuits (${CIRCUIT_SCHEMATICS.length})`],
    ['equations', 'Link Budget'],
  ] as const;

  return (
    <section
      aria-label="Engineering analysis drawer"
      className="pointer-events-auto w-full max-w-[1160px] mx-auto rounded-t-2xl bg-white dark:bg-slate-900 border border-b-0 border-slate-200 dark:border-slate-800 shadow-lg transition-transform duration-200"
    >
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
            {drawerExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            <span>Engineering Analyzer</span>
          </button>

          <span className="hidden sm:inline text-xs text-slate-400">·</span>
          <div className="hidden sm:flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 truncate">
            <span>
              {tx.modulation}
              {tx.modulation === 'SSB' ? ` (${tx.ssbSideband})` : ''} @ {tx.carrierFreqMHz.toFixed(2)} MHz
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
              {tabs.map(([id, label]) => (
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
            {tabs.map(([id, label]) => (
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
                    Conditioned m[n], Recovered m̂[n] &amp; Error e[n]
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
                    Carrier c(t), Modulated s(t) &amp; Envelope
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

          {drawerTab === 'foundations' && <FoundationsLabPanel />}

          {drawerTab === 'tv_pll' && (
            <div className="space-y-4">
              <VsbTvPanel compact={false} />

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    Chapter 3 Angle Modulation &amp; Educational PLL Scope ({tx.modulation})
                  </span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-slate-600 dark:text-slate-400">
                      Enable PM PLL Phase Tracker on {rx.labelShort}
                    </span>
                    <input
                      type="checkbox"
                      checked={rx.pmPllTrackingEnabled}
                      onChange={(e) =>
                        updateReceiver(rx.id, { pmPllTrackingEnabled: e.target.checked })
                      }
                      className="accent-sky-600"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 mb-1">
                      Instantaneous Frequency Deviation f_i(t) (Normalized)
                    </div>
                    <WaveformCanvas
                      xAxis={session.preview.timeAxisMs}
                      xUnit="ms"
                      dark={dark}
                      height={140}
                      traces={[
                        { label: 'Message m(t)', data: session.preview.conditioned, color: '#22c55e', dashed: true },
                        {
                          label: 'Δf_i(t) kHz/norm',
                          data: session.preview.instFreqHz.map((f) => Math.max(-2, Math.min(2, f / 3000))),
                          color: '#0284c7',
                        },
                      ]}
                    />
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 mb-1">
                      Instantaneous Phase θ(t) vs PLL Tracked Phase &amp; Error (rad)
                    </div>
                    <WaveformCanvas
                      xAxis={session.preview.timeAxisMs}
                      xUnit="ms"
                      dark={dark}
                      height={140}
                      traces={[
                        { label: 'θ(t)', data: session.preview.instPhaseRad, color: '#8b5cf6' },
                        { label: 'PLL Track', data: session.preview.pllTrackedPhaseRad, color: '#10b981', dashed: true },
                        { label: 'Phase Err', data: session.preview.pllPhaseErrorRad, color: '#f97316' },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {drawerTab === 'circuits' && (
            <div className="space-y-3">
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
                  <div className="text-xs font-semibold mb-1">
                    {CIRCUIT_SCHEMATICS.length} Analog Circuits (Ch. 1–4)
                  </div>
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
                      <div className="text-[10px] text-slate-500">
                        Ch. {c.chapter} · {c.chainStage}
                      </div>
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
                    <strong>In:</strong> {activeCircuit.inputSignal} → <strong>Out:</strong>{' '}
                    {activeCircuit.outputSignal}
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
                <div>
                  FSPL = 32.44 + 20·log10({tx.carrierFreqMHz}) + 20·log10({link.distanceKm}) ={' '}
                  {link.fsplDB} dB
                </div>
                <div>
                  Pt = {link.txPowerDBm} dBm, Gt = {tx.antennaGainDBi} dBi, Gr = {rx.antennaGainDBi}{' '}
                  dBi
                </div>
                <div>
                  Losses: Obstacles {link.obstacleLossDB} dB · Pointing {link.pointingLossDB} dB ·
                  Tuning {link.tuningLossDB} dB
                </div>
                <div className="font-semibold text-sky-700 dark:text-sky-300 pt-1">
                  Pr = {link.rxPowerDBm} dBm · Output SNR = {session.comparison.outputSnrDB} dB ·
                  NMSE = {session.comparison.nmse}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Mathematical Assumptions &amp; Educational Scope
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  1 world unit = 50 m (0.05 km). Friis FSPL models far-field propagation; terrain obstruction uses a simplified heuristic knife-edge loss. Complex baseband DSP runs at 24 kHz with educational 2nd-order PLL phase tracking for PM and 75 μs pre/de-emphasis for FM.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
