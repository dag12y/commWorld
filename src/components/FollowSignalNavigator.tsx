import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { AnalogModulationScheme } from '../engine/types';
import {
  FOLLOW_SIGNAL_STAGES,
  selectActiveSimulationSnapshot,
  useCommStore,
} from '../store/useCommStore';
import { VsbTvPanel } from './VsbTvPanel';
import { ReceiverComparisonPanel } from './ReceiverComparisonPanel';
import { WaveformCanvas } from './charts/WaveformCanvas';

export const FollowSignalNavigator: React.FC = () => {
  const state = useCommStore();
  const {
    followSignalActive,
    followSignalPaused,
    followStageIndex,
    lastAffectedFromStage,
    setFollowStage,
    nextFollowStage,
    prevFollowStage,
    toggleFollowPause,
    replayFollowStage,
    stopFollowSignal,
    setStudioRecorderOpen,
    setInstrumentZoomType,
    conditionerConfig,
    updateConditionerConfig,
    updateTransmitter,
    updateReceiver,
    updateChannelEnv,
    updateRxDspConfig,
    channelEnv,
    rxDspConfig,
    audioSource,
    theme,
  } = state;

  if (!followSignalActive) return null;

  const defaultStage = FOLLOW_SIGNAL_STAGES[followStageIndex];
  const { tx, rx, link, session } = selectActiveSimulationSnapshot(state);
  const dark = theme === 'dark';
  const isTv = tx.id === 'tx-tv' && tx.modulation === 'VSB';
  const isPictureStage = isTv && (followStageIndex === 0 || followStageIndex === 9);
  const stage = isPictureStage
    ? followStageIndex === 0
      ? { ...defaultStage, title: 'Choose a Television Picture', description: 'The TV studio scans the image into a luminance waveform for the VSB transmitter.', inputTag: 'Studio image', outputTag: 'Video scanlines', equation: 'm[n] ∝ luminance[n]' }
      : { ...defaultStage, title: 'Reconstruct the Television Picture', description: 'The living-room television reconstructs the picture from the received scanlines.', inputTag: 'Demodulated scanlines', outputTag: 'Recovered picture', equation: 'PSNR = 10 log₁₀(1 / MSE)' }
    : defaultStage;
  const coherentDetector = tx.modulation === 'DSB-SC' || tx.modulation === 'SSB' ||
    tx.modulation === 'VSB' || (tx.modulation === 'AM' && rx.amDetector === 'synchronous');
  const detectorLabel = {
    AM: coherentDetector ? 'Coherent Product Detector' : 'Envelope Detector',
    'DSB-SC': 'Coherent Product Detector',
    SSB: 'Coherent Product Detector',
    VSB: 'Coherent VSB Detector',
    FM: 'Quadrature Frequency Discriminator',
    PM: rx.pmPllTrackingEnabled ? 'PLL Phase Detector' : 'Direct Phase Detector',
  }[tx.modulation as AnalogModulationScheme];

  // Pick stage-accurate input & output traces directly from SignalSession.preview
  const stageTraces = (() => {
    const p = session.preview;
    switch (followStageIndex) {
      case 0:
        return [{ label: 'Input Source x[n]', data: p.original, color: '#22c55e' }];
      case 1:
        return [
          { label: 'Raw x[n]', data: p.original, color: '#94a3b8', dashed: true },
          { label: 'Conditioned m[n]', data: p.conditioned, color: '#10b981' },
        ];
      case 2:
        return [{ label: 'Carrier c(t)', data: p.carrier, color: '#8b5cf6' }];
      case 3:
      case 4:
      case 5:
        return [
          { label: 'Message m[n]', data: p.conditioned, color: '#22c55e', dashed: true },
          { label: 'Modulated s(t)', data: p.modulated, color: '#0284c7' },
        ];
      case 6:
        return [
          { label: 'Transmitted s(t)', data: p.modulated, color: '#0284c7', dashed: true },
          { label: 'Received r(t)', data: p.received, color: '#f97316' },
        ];
      case 7:
        return [
          { label: 'Received r(t)', data: p.received, color: '#94a3b8', dashed: true },
          { label: 'Filtered r_f(t)', data: p.filtered, color: '#06b6d4' },
        ];
      case 8:
        return [
          { label: 'Conditioned m[n]', data: p.conditioned, color: '#22c55e', dashed: true },
          { label: 'Demodulated', data: p.demodulated, color: '#f59e0b' },
        ];
      default:
        return [
          { label: 'Original m[n]', data: p.conditioned, color: '#22c55e', dashed: true },
          { label: 'Recovered m̂[n]', data: p.reconstructed, color: '#14b8a6' },
          { label: 'Error e[n]', data: p.error, color: '#f97316' },
        ];
    }
  })();

  return (
    <div className="pointer-events-none flex flex-col gap-2 max-w-md w-full">
      {/* Persistent 10-Stage Signal Chain Navigator */}
      <div className="pointer-events-auto rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-md p-2">
        <div className="flex items-center justify-between gap-2 px-1 mb-1.5">
          <span className="text-[11px] font-display font-bold text-slate-900 dark:text-slate-100">
            Follow My Signal · Stage {followStageIndex + 1} / {FOLLOW_SIGNAL_STAGES.length}
          </span>
          <button
            onClick={stopFollowSignal}
            title="Exit Follow My Signal"
            className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {FOLLOW_SIGNAL_STAGES.map((st) => {
            const active = st.index === followStageIndex;
            const affected =
              lastAffectedFromStage !== null && st.index >= lastAffectedFromStage && !active;
            return (
              <button
                key={st.index}
                onClick={() => setFollowStage(st.index)}
                title={`${st.index + 1}. ${st.title}`}
                style={{
                  borderColor: active ? st.signalColor : undefined,
                  backgroundColor: active ? st.signalColor : undefined,
                }}
                className={`px-1.5 py-1 rounded text-[10px] font-semibold truncate border cursor-pointer transition-colors ${
                  active
                    ? 'text-white'
                    : affected
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {st.index + 1}. {st.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stage Documentary Card */}
      <div className="pointer-events-auto max-h-[calc(100dvh-17rem)] overflow-y-auto rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-lg p-3.5 space-y-2.5 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: stage.signalColor }}
            >
              {stage.inputTag} → {stage.outputTag}
            </div>
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {followStageIndex + 1}. {stage.title}
            </h3>
          </div>
          {!isPictureStage && <button
            onClick={() => setInstrumentZoomType('oscilloscope')}
            title="Enlarge Scope & Cursor Measurements"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>}
        </div>

        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
          {stage.description}
        </p>

        <div className="font-mono text-[10px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-300">
          {stage.equation}
        </div>

        {/* Real Stage Input/Output Waveform */}
        {followStageIndex < 9 && !isPictureStage && (
          <WaveformCanvas
            xAxis={session.preview.timeAxisMs}
            xUnit="ms"
            dark={dark}
            height={110}
            traces={stageTraces}
          />
        )}

        {/* Contextual Stage Equipment Controls */}
        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
          {isPictureStage && <VsbTvPanel compact />}
          {followStageIndex === 0 && !isTv && (
            <div className="flex items-center justify-between gap-2">
              <div className="truncate">
                <span className="text-slate-500">Source:</span>{' '}
                <strong>{audioSource.label}</strong>
              </div>
              <button
                onClick={() => setStudioRecorderOpen(true)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer shrink-0"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Record / Upload</span>
              </button>
            </div>
          )}

          {followStageIndex === 1 && (
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span>Preamp Gain: {conditionerConfig.inputGain.toFixed(2)}×</span>
                <span className="font-mono text-slate-500">
                  Clipped: {session.conditionerStats.clippedSamples}
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={2.0}
                step={0.05}
                value={conditionerConfig.inputGain}
                onChange={(e) =>
                  updateConditionerConfig({ inputGain: Number(e.target.value) })
                }
                className="w-full accent-emerald-600"
              />
              <div className="flex justify-between">
                <span>LPF Cutoff: {conditionerConfig.lowPassHz} Hz</span>
                <span>HPF: {conditionerConfig.highPassHz} Hz</span>
              </div>
              <input
                type="range"
                min={1000}
                max={8000}
                step={250}
                value={conditionerConfig.lowPassHz}
                onChange={(e) =>
                  updateConditionerConfig({ lowPassHz: Number(e.target.value) })
                }
                className="w-full accent-emerald-600"
              />
            </div>
          )}

          {followStageIndex === 2 && (
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Carrier Frequency (fc)</span>
                <span className="font-mono font-semibold">{tx.carrierFreqMHz.toFixed(2)} MHz</span>
              </div>
              <input
                type="range"
                min={0.54}
                max={108}
                step={0.1}
                value={tx.carrierFreqMHz}
                onChange={(e) =>
                  updateTransmitter(tx.id, { carrierFreqMHz: Number(e.target.value) })
                }
                className="w-full accent-violet-600"
              />
            </div>
          )}

          {followStageIndex === 3 && (
            <div className="space-y-2">
              <div className="grid grid-cols-6 gap-1">
                {(['AM', 'DSB-SC', 'SSB', 'VSB', 'FM', 'PM'] as AnalogModulationScheme[]).map(
                  (m) => (
                    <button
                      key={m}
                      onClick={() => updateTransmitter(tx.id, { modulation: m, isDigital: false })}
                      className={`py-1 rounded text-[10px] font-semibold border cursor-pointer ${
                        tx.modulation === m
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {m}
                    </button>
                  )
                )}
              </div>
              {tx.modulation === 'AM' && (
                <div>
                  <div className="flex justify-between">
                    <span>AM Mod Index (μ)</span>
                    <span className="font-mono">{tx.modulationIndex.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.8}
                    step={0.05}
                    value={tx.modulationIndex}
                    onChange={(e) =>
                      updateTransmitter(tx.id, { modulationIndex: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
              )}
              {tx.modulation === 'SSB' && (
                <div className="flex items-center justify-between">
                  <span>Sideband Filter</span>
                  <div className="flex gap-1">
                    {(['USB', 'LSB'] as const).map((sb) => (
                      <button
                        key={sb}
                        onClick={() => updateTransmitter(tx.id, { ssbSideband: sb })}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                          tx.ssbSideband === sb
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {sb}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {tx.modulation === 'VSB' && (
                <div>
                  <div className="flex justify-between">
                    <span>VSB Vestige Ratio</span>
                    <span className="font-mono">{Math.round((tx.vsbVestigeRatio ?? 0.25) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.5}
                    step={0.05}
                    value={tx.vsbVestigeRatio ?? 0.25}
                    onChange={(e) =>
                      updateTransmitter(tx.id, { vsbVestigeRatio: Number(e.target.value) })
                    }
                    className="w-full accent-amber-600"
                  />
                </div>
              )}
              {tx.modulation === 'FM' && (
                <div>
                  <div className="flex justify-between">
                    <span>FM Deviation (Δf)</span>
                    <span className="font-mono">{tx.fmDeviationKHz} kHz</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={75}
                    step={1}
                    value={tx.fmDeviationKHz}
                    onChange={(e) =>
                      updateTransmitter(tx.id, { fmDeviationKHz: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
              )}
              {tx.modulation === 'PM' && (
                <div>
                  <div className="flex justify-between">
                    <span>PM Sensitivity (kp)</span>
                    <span className="font-mono">{tx.pmSensitivityRad.toFixed(2)} rad</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={3.14}
                    step={0.05}
                    value={tx.pmSensitivityRad}
                    onChange={(e) =>
                      updateTransmitter(tx.id, { pmSensitivityRad: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
              )}
            </div>
          )}

          {followStageIndex === 4 && (
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>RF Amplifier Power (Pt)</span>
                <span className="font-mono">{tx.powerWatts} W ({link.txPowerDBm} dBm)</span>
              </div>
              <input
                type="range"
                min={5}
                max={300}
                step={5}
                value={tx.powerWatts}
                onChange={(e) =>
                  updateTransmitter(tx.id, { powerWatts: Number(e.target.value) })
                }
                className="w-full accent-sky-600"
              />
            </div>
          )}

          {followStageIndex === 5 && (
            <div className="flex items-center justify-between">
              <span>Station Status ({tx.antennaHeightM} m mast, {tx.antennaGainDBi} dBi)</span>
              <button
                onClick={() => updateTransmitter(tx.id, { enabled: !tx.enabled })}
                className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                  tx.enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              >
                {tx.enabled ? 'ON AIR' : 'OFF'}
              </button>
            </div>
          )}

          {followStageIndex === 6 && (
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span>Channel Noise: +{channelEnv.extraNoiseDB} dB</span>
                <span className="font-mono">Pre-SNR: {link.snrPreDB.toFixed(1)} dB</span>
              </div>
              <input
                type="range"
                min={0}
                max={120}
                aria-label="Channel Noise"
                step={1}
                value={channelEnv.extraNoiseDB}
                onChange={(e) =>
                  updateChannelEnv({ extraNoiseDB: Number(e.target.value) })
                }
                className="w-full accent-orange-500"
              />
              <div className="flex items-center justify-between text-[11px]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={channelEnv.obstaclesEnabled}
                    onChange={(e) => updateChannelEnv({ obstaclesEnabled: e.target.checked })}
                  />
                  <span>Terrain Obstacles</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rxDspConfig.interferenceEnabled}
                    onChange={(e) =>
                      updateRxDspConfig({ interferenceEnabled: e.target.checked })
                    }
                  />
                  <span>Interference</span>
                </label>
              </div>
            </div>
          )}

          {followStageIndex === 7 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span>RX Tuned: {rx.tunedFreqMHz.toFixed(2)} MHz</span>
                <button
                  onClick={() =>
                    updateReceiver(rx.id, {
                      tunedFreqMHz: tx.carrierFreqMHz,
                      fineTuningOffsetHz: 0,
                    })
                  }
                  className="text-sky-600 font-semibold hover:underline cursor-pointer"
                >
                  Auto-Tune ({tx.carrierFreqMHz.toFixed(2)})
                </button>
              </div>
              <input
                type="range"
                min={Math.max(0.54, tx.carrierFreqMHz - 10)}
                max={Math.min(108, tx.carrierFreqMHz + 10)}
                step={0.01}
                aria-label="Tuned Frequency"
                value={rx.tunedFreqMHz}
                onChange={(e) =>
                  updateReceiver(rx.id, { tunedFreqMHz: Number(e.target.value) })
                }
                className="w-full accent-cyan-600"
              />
              <div className="flex justify-between">
                <span>Fine Tune Offset: {rx.fineTuningOffsetHz ?? 0} Hz</span>
                <span>IF BW: {rx.bandwidthKHz} kHz</span>
              </div>
              <input
                type="range"
                min={-1200}
                max={1200}
                step={50}
                value={rx.fineTuningOffsetHz ?? 0}
                onChange={(e) =>
                  updateReceiver(rx.id, { fineTuningOffsetHz: Number(e.target.value) })
                }
                className="w-full accent-violet-600"
              />
            </div>
          )}

          {followStageIndex === 8 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span>{detectorLabel}</span>
                {tx.modulation === 'AM' && (
                  <div className="flex gap-1">
                    {(['envelope', 'synchronous'] as const).map((det) => (
                      <button
                        key={det}
                        onClick={() => updateReceiver(rx.id, { amDetector: det })}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                          rx.amDetector === det
                            ? 'bg-amber-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {det === 'envelope' ? 'Envelope' : 'Coherent'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {coherentDetector && !isTv && (
                <label className="block">
                  <span className="flex justify-between">
                    <span>LO Phase Error: {(rxDspConfig.loPhaseOffsetRad * (180 / Math.PI)).toFixed(0)}°</span>
                    <span className="font-mono">Corr: {session.comparison.correlation.toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    aria-label="LO Phase Error"
                    min={0}
                    max={Math.PI / 2}
                    step="any"
                    value={rxDspConfig.loPhaseOffsetRad}
                    onChange={(e) => updateRxDspConfig({ loPhaseOffsetRad: Number(e.target.value) })}
                    className="w-full accent-amber-600"
                  />
                </label>
              )}
              {tx.modulation === 'FM' && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={rx.deEmphasisEnabled ?? false}
                    onChange={(e) => updateReceiver(rx.id, { deEmphasisEnabled: e.target.checked })}
                  />
                  75 μs de-emphasis
                </label>
              )}
              {tx.modulation === 'PM' && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={rx.pmPllTrackingEnabled ?? false}
                    onChange={(e) => updateReceiver(rx.id, { pmPllTrackingEnabled: e.target.checked })}
                  />
                  PLL phase tracking
                </label>
              )}
            </div>
          )}

          {followStageIndex === 9 && !isTv && <ReceiverComparisonPanel compact={false} />}
        </div>

        {/* Journey Navigation Controls */}
        <div className="flex items-center justify-between gap-1.5 pt-1">
          <button
            disabled={followStageIndex === 0}
            onClick={prevFollowStage}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 font-semibold cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              onClick={toggleFollowPause}
              title={followSignalPaused ? 'Resume camera transition' : 'Pause camera transition'}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {followSignalPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={replayFollowStage}
              title="Replay camera stage"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {followStageIndex < FOLLOW_SIGNAL_STAGES.length - 1 ? (
            <button
              onClick={nextFollowStage}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold cursor-pointer"
            >
              <span>Next Stage</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={stopFollowSignal}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              Finish Journey
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
