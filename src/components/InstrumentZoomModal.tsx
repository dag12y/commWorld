import React, { useMemo, useState } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { computeSpectrum } from '../engine/fft';
import { selectActiveSimulationSnapshot, useCommStore } from '../store/useCommStore';
import { SpectrumCanvas } from './charts/SpectrumCanvas';
import { WaveformCanvas } from './charts/WaveformCanvas';

export const InstrumentZoomModal: React.FC = () => {
  const state = useCommStore();
  const { instrumentZoomType, setInstrumentZoomType, theme } = state;
  const { tx, session, waveforms } = selectActiveSimulationSnapshot(state);

  const [zoomFactor, setZoomFactor] = useState(1);
  const [panRatio, setPanRatio] = useState(0);
  const [ampScale, setAmpScale] = useState(1);
  const [cursorFrac, setCursorFrac] = useState<number | null>(null);
  const [lockedFrac, setLockedFrac] = useState<number | null>(null);

  const dark = theme === 'dark';

  const msgSpec = useMemo(
    () => computeSpectrum(session.preview.conditioned, session.processingSampleRate),
    [session.preview.conditioned, session.processingSampleRate]
  );
  const modSpec = useMemo(
    () => computeSpectrum(session.preview.modulated, session.processingSampleRate),
    [session.preview.modulated, session.processingSampleRate]
  );

  if (instrumentZoomType === 'none') return null;

  const p = session.preview;
  const totalPts = p.timeAxisMs.length;
  const viewPts = Math.max(32, Math.floor(totalPts / zoomFactor));
  const maxStart = Math.max(0, totalPts - viewPts);
  const startIdx = Math.min(maxStart, Math.floor(panRatio * maxStart));
  const endIdx = Math.min(totalPts, startIdx + viewPts);

  const slicedX = p.timeAxisMs.slice(startIdx, endIdx);
  const scaleArr = (arr: number[]) =>
    arr.slice(startIdx, endIdx).map((v) => v * ampScale);

  const readCursor = (frac: number | null) => {
    if (frac === null || slicedX.length === 0) return null;
    const idx = Math.max(0, Math.min(slicedX.length - 1, Math.round(frac * (slicedX.length - 1))));
    const gIdx = startIdx + idx;
    return {
      tMs: p.timeAxisMs[gIdx],
      cond: p.conditioned[gIdx],
      mod: p.modulated[gIdx],
      rec: p.reconstructed[gIdx],
      err: p.error[gIdx],
    };
  };

  const cA = readCursor(cursorFrac);
  const cB = readCursor(lockedFrac);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 md:p-8">
      <div className="w-full max-w-4xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              {instrumentZoomType === 'oscilloscope' && 'Precision Signal Oscilloscope'}
              {instrumentZoomType === 'spectrum' && 'High-Resolution Spectrum Analyzer'}
              {instrumentZoomType === 'comparison' && 'Time-Aligned Audio Error Analyzer'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx.isDigital ? tx.digitalModulation : tx.modulation} · Hover to inspect cursor values, click waveform to lock Marker B
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
              {(
                [
                  ['oscilloscope', 'Oscilloscope'],
                  ['spectrum', 'Spectrum'],
                  ['comparison', 'Error Compare'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setInstrumentZoomType(id)}
                  className={`px-2.5 py-1 font-semibold cursor-pointer ${
                    instrumentZoomType === id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setInstrumentZoomType('none')}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Scale, Zoom & Pan Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 whitespace-nowrap">Time/Freq Zoom:</span>
              <button
                onClick={() => setZoomFactor((z) => Math.max(1, z / 2))}
                className="p-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono font-semibold w-8 text-center">{zoomFactor}×</span>
              <button
                onClick={() => setZoomFactor((z) => Math.min(8, z * 2))}
                className="p-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500 whitespace-nowrap">Pan:</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={panRatio}
                disabled={zoomFactor === 1}
                onChange={(e) => setPanRatio(Number(e.target.value))}
                className="flex-1 accent-sky-600"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500 whitespace-nowrap">Vertical Scale:</span>
              <input
                type="range"
                min={0.5}
                max={2.5}
                step={0.1}
                value={ampScale}
                onChange={(e) => setAmpScale(Number(e.target.value))}
                className="flex-1 accent-sky-600"
              />
              <span className="font-mono w-9 text-right">{ampScale.toFixed(1)}×</span>
            </div>
          </div>

          {/* Instrument Plot */}
          {instrumentZoomType === 'spectrum' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SpectrumCanvas
                spectrum={msgSpec}
                maxDisplayFreqHz={Math.max(3000, Math.round(9000 / zoomFactor))}
                title="Baseband Conditioned Spectrum |M(f)|"
                accentColor="#10b981"
                height={260}
                dark={dark}
              />
              <SpectrumCanvas
                spectrum={modSpec}
                maxDisplayFreqHz={Math.max(4000, Math.round((waveforms.visualCarrierHz * 2.2) / zoomFactor))}
                title={`Passband Spectrum |S(f)| (Visual fc = ${(waveforms.visualCarrierHz / 1000).toFixed(1)} kHz)`}
                accentColor="#0284c7"
                height={260}
                dark={dark}
              />
            </div>
          ) : (
            <div
              className="relative cursor-crosshair"
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setCursorFrac(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
              }}
              onMouseLeave={() => setCursorFrac(null)}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setLockedFrac(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
              }}
            >
              <WaveformCanvas
                xAxis={slicedX}
                xUnit="ms"
                dark={dark}
                height={270}
                traces={
                  instrumentZoomType === 'oscilloscope'
                    ? [
                        { label: 'Message', data: scaleArr(p.conditioned), color: '#22c55e' },
                        { label: 'Modulated', data: scaleArr(p.modulated), color: '#0284c7' },
                        { label: 'Received', data: scaleArr(p.received), color: '#f97316', dashed: true },
                      ]
                    : [
                        { label: 'Original', data: scaleArr(p.conditioned), color: '#22c55e' },
                        { label: 'Recovered', data: scaleArr(p.reconstructed), color: '#14b8a6' },
                        { label: 'Error', data: scaleArr(p.error), color: '#ef4444', dashed: true },
                      ]
                }
              />
            </div>
          )}

          {/* Live Cursor Measurement Readout */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] flex flex-wrap items-center justify-between gap-4">
            {cA ? (
              <div className="flex flex-wrap gap-4">
                <span>Cursor A: t = {cA.tMs.toFixed(2)} ms</span>
                <span className="text-emerald-600 dark:text-emerald-400">m = {cA.cond.toFixed(3)}</span>
                <span className="text-sky-600 dark:text-sky-400">s = {cA.mod.toFixed(3)}</span>
                <span className="text-teal-600 dark:text-teal-400">m̂ = {cA.rec.toFixed(3)}</span>
                <span className="text-rose-600 dark:text-rose-400">e = {cA.err.toFixed(3)}</span>
              </div>
            ) : (
              <span className="text-slate-500">Move pointer over trace to inspect instantaneous values.</span>
            )}

            {cA && cB && (
              <div className="text-amber-700 dark:text-amber-300">
                Δt = {Math.abs(cA.tMs - cB.tMs).toFixed(2)} ms (
                {Math.abs(cA.tMs - cB.tMs) > 0.05
                  ? `${(1000 / Math.abs(cA.tMs - cB.tMs)).toFixed(0)} Hz`
                  : '—'}
                )
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
