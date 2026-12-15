import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  DoorOpen,
  Layers,
  Mic,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  Volume2,
} from 'lucide-react';
import { computeOccupiedBandwidthKHz, wattsToDBm } from '../engine/channel';
import { AnalogModulationScheme, MessageSourceType } from '../engine/types';
import {
  ActiveRoomId,
  RX_XRAY_BLOCKS,
  selectActiveSimulationSnapshot,
  useCommStore,
} from '../store/useCommStore';
import { ReceiverComparisonPanel } from './ReceiverComparisonPanel';
import { VsbTvPanel } from './VsbTvPanel';

const STATUS_META: Record<string, { label: string; cls: string }> = {
  clear: {
    label: 'Clear Reception',
    cls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
  },
  noisy: {
    label: 'Noisy Signal',
    cls: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
  },
  weak: {
    label: 'Weak Signal',
    cls: 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/60 border-orange-200 dark:border-orange-800',
  },
  detuned: {
    label: 'Detuned (Off-Channel)',
    cls: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800',
  },
  lost: {
    label: 'Signal Lost',
    cls: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800',
  },
  offline: {
    label: 'Transmitter Off',
    cls: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
  },
};

export const DeviceInspector: React.FC = () => {
  const state = useCommStore();
  const {
    inspectorOpen,
    setInspectorOpen,
    selectedObjectId,
    transmitters,
    receivers,
    channelEnv,
    signalViz,
    activeRoom,
    enterRoom,
    exitBuilding,
    rxXrayOpen,
    openReceiverXray,
    closeReceiverXray,
    rxExplodedFactor,
    setRxExplodedFactor,
    selectedRxBlockId,
    selectRxBlock,
    audioSource,
    conditionerConfig,
    updateConditionerConfig,
    rxDspConfig,
    updateRxDspConfig,
    regenerateNoiseSeed,
    setStudioRecorderOpen,
    selectObject,
    updateTransmitter,
    updateReceiver,
    updateChannelEnv,
    updateSignalViz,
    simpleMode,
    setSimpleMode,
  } = state;

  const [eduOpen, setEduOpen] = useState(false);
  const [channelOpen, setChannelOpen] = useState(true);

  if (!inspectorOpen) {
    return (
      <button
        onClick={() => setInspectorOpen(true)}
        className="pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
      >
        <PanelRightOpen className="w-4 h-4" />
        <span>Inspector</span>
      </button>
    );
  }

  const { tx, rx, link, session } = selectActiveSimulationSnapshot(state);
  const isRxSelected = receivers.some((r) => r.id === selectedObjectId);
  const statusInfo = STATUS_META[link.status] ?? STATUS_META.clear;
  const activeRxBlock =
    RX_XRAY_BLOCKS.find((b) => b.id === selectedRxBlockId) ?? RX_XRAY_BLOCKS[6];

  const stationRooms: Array<{ id: ActiveRoomId; label: string }> = [
    { id: 'outside', label: 'Outside' },
    { id: 'studio_reception', label: 'Lobby' },
    { id: 'studio_booth', label: 'Booth' },
    { id: 'control_room', label: 'Control' },
    { id: 'tx_room', label: 'TX Room' },
  ];

  const enterableTxRoom: Record<string, { room: Exclude<ActiveRoomId, 'outside'>; label: string }> = {
    'tx-amateur': { room: 'amateur_station', label: 'Enter Amateur Shack' },
    'tx-tv': { room: 'tv_studio', label: 'Enter TV Studio' },
    'tx-lab-dsb': { room: 'eng_lab', label: 'Enter Engineering Lab' },
  };

  return (
    <aside className="pointer-events-auto w-88 max-w-[44vw] shrink-0 max-h-[calc(100dvh-8rem)] flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {isRxSelected ? 'Receiver Inspector' : 'Transmitter Inspector'}
          </div>
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-slate-100 truncate">
            {isRxSelected ? rx.name : tx.name}
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setSimpleMode(!simpleMode)}
            title="Toggle Simple vs Full Engineering Controls"
            className={`px-2 py-1 rounded-md text-[10px] font-semibold border cursor-pointer ${
              simpleMode
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {simpleMode ? 'Simple' : 'Engineering'}
          </button>
          <button
            onClick={() => setInspectorOpen(false)}
            title="Collapse inspector"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick Device Switcher Tabs */}
      <div className="px-3 pt-2.5 pb-2 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            onClick={() => selectObject(tx.id)}
            className={`py-1 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              !isRxSelected
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Transmitter
          </button>
          <button
            onClick={() => selectObject(rx.id)}
            className={`py-1 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              isRxSelected
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Receiver
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Select transmitter"
            value={tx.id}
            onChange={(e) => selectObject(e.target.value)}
            className="w-1/2 text-[11px] px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
          >
            {transmitters.map((t) => (
              <option key={t.id} value={t.id}>
                TX: {t.name.replace('Signal Valley ', '')}
              </option>
            ))}
          </select>
          <select
            aria-label="Select receiver"
            value={rx.id}
            onChange={(e) => selectObject(e.target.value)}
            className="w-1/2 text-[11px] px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
          >
            {receivers.map((r) => (
              <option key={r.id} value={r.id}>
                RX: {r.labelShort}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-4 overflow-y-auto thin-scroll text-xs">
        {!isRxSelected ? (
          /* TRANSMITTER CONTROLS (Strictly Analog Chapters 1-4) */
          <div className="space-y-3.5">
            {tx.id === 'tx-radio' ? (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="flex items-center gap-1">
                    <DoorOpen className="w-3.5 h-3.5 text-sky-600" />
                    <span>Enter Radio Station</span>
                  </span>
                  <button
                    onClick={() => updateTransmitter(tx.id, { enabled: !tx.enabled })}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                      tx.enabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {tx.enabled ? 'ON AIR' : 'OFF'}
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {stationRooms.map((rm) => (
                    <button
                      key={rm.id}
                      onClick={() => (rm.id === 'outside' ? exitBuilding() : enterRoom(rm.id))}
                      className={`py-1 rounded text-[10px] font-semibold border cursor-pointer ${
                        activeRoom === rm.id
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {rm.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                {enterableTxRoom[tx.id] && (
                  <button
                    onClick={() =>
                      activeRoom === enterableTxRoom[tx.id].room
                        ? exitBuilding()
                        : enterRoom(enterableTxRoom[tx.id].room)
                    }
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <DoorOpen className="w-3.5 h-3.5 text-sky-600" />
                    <span>
                      {activeRoom === enterableTxRoom[tx.id].room
                        ? 'Exit Facility'
                        : enterableTxRoom[tx.id].label}
                    </span>
                  </button>
                )}
                <button
                  onClick={() => updateTransmitter(tx.id, { enabled: !tx.enabled })}
                  className={`ml-auto px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    tx.enabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tx.enabled ? 'On Air' : 'Off'}
                </button>
              </div>
            )}

            {/* Analog Modulation Scheme Selector (Ch. 2 & Ch. 3) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Analog Modulation (Ch. 2–3)
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  <span title="Theoretical bandwidth for the reference tone. Use the spectrum to inspect an audio file.">
                    Nominal BW {computeOccupiedBandwidthKHz(tx)} kHz
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {(['AM', 'DSB-SC', 'SSB', 'VSB', 'FM', 'PM'] as AnalogModulationScheme[]).map(
                  (m) => (
                    <button
                      key={m}
                      onClick={() => updateTransmitter(tx.id, { modulation: m, isDigital: false })}
                      className={`py-1 rounded-md text-[10px] font-semibold border cursor-pointer ${
                        tx.modulation === m
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {m}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Carrier Frequency & Power */}
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-400">Carrier Frequency (fc)</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {tx.carrierFreqMHz.toFixed(2)} MHz
                </span>
              </div>
              <input
                type="range"
                min={0.54}
                max={108}
                step={0.01}
                aria-label="Carrier Frequency"
                value={tx.carrierFreqMHz}
                onChange={(e) =>
                  updateTransmitter(tx.id, { carrierFreqMHz: Number(e.target.value) })
                }
                className="w-full accent-sky-600"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-400">Transmit Power (Pt)</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {tx.powerWatts.toFixed(0)} W ({wattsToDBm(tx.powerWatts).toFixed(1)} dBm)
                </span>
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

            {!simpleMode && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Height</span>
                    <span className="font-mono tabular-nums">{tx.antennaHeightM} m</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={60}
                    step={1}
                    value={tx.antennaHeightM}
                    onChange={(e) =>
                      updateTransmitter(tx.id, { antennaHeightM: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Gain Gt</span>
                    <span className="font-mono tabular-nums">{tx.antennaGainDBi.toFixed(1)} dBi</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    step={0.5}
                    value={tx.antennaGainDBi}
                    onChange={(e) =>
                      updateTransmitter(tx.id, { antennaGainDBi: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
              </div>
            )}

            {/* Modulation-Specific Controls */}
            {tx.modulation === 'AM' && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Modulation Index (μ)</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        tx.modulationIndex > 1 ? 'text-rose-600 dark:text-rose-400' : ''
                      }`}
                    >
                      {tx.modulationIndex.toFixed(2)}{' '}
                      {tx.modulationIndex > 1 ? '(Overmodulated)' : ''}
                    </span>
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
                {!simpleMode && (
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600 dark:text-slate-400">Carrier Amplitude Ac</span>
                      <span className="font-mono">{(tx.carrierAmplitudeAc ?? 1).toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.1}
                      value={tx.carrierAmplitudeAc ?? 1}
                      onChange={(e) =>
                        updateTransmitter(tx.id, { carrierAmplitudeAc: Number(e.target.value) })
                      }
                      className="w-full accent-sky-600"
                    />
                  </div>
                )}
                <div className="grid grid-cols-3 gap-1 font-mono text-[10px] pt-1 border-t border-slate-200 dark:border-slate-800">
                  <div>Pc: {session.amPower.carrierPowerW} W</div>
                  <div>Psb: {session.amPower.sidebandPowerW} W</div>
                  <div className="text-sky-600 dark:text-sky-400 font-semibold">
                    η: {session.amPower.efficiencyPct}%
                  </div>
                </div>
              </div>
            )}

            {tx.modulation === 'SSB' && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">SSB Sideband Selected</span>
                <div className="flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
                  {(['USB', 'LSB'] as const).map((sb) => (
                    <button
                      key={sb}
                      onClick={() => updateTransmitter(tx.id, { ssbSideband: sb })}
                      className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        tx.ssbSideband === sb
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {sb}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tx.modulation === 'VSB' && (
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">
                      VSB Vestige Ratio (α_v)
                    </span>
                    <span className="font-mono font-semibold">
                      {Math.round((tx.vsbVestigeRatio ?? 0.25) * 100)}%
                    </span>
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
                {tx.id === 'tx-tv' && <VsbTvPanel compact />}
              </div>
            )}

            {tx.modulation === 'FM' && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">
                      Frequency Deviation (Δf)
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {tx.fmDeviationKHz} kHz (β=
                      {(tx.fmDeviationKHz / (tx.messageFreqHz / 1000)).toFixed(1)})
                    </span>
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
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-slate-600 dark:text-slate-400">
                    FM Pre-Emphasis Filter (τ = 75 μs)
                  </span>
                  <input
                    type="checkbox"
                    checked={tx.fmPreEmphasisEnabled}
                    onChange={(e) =>
                      updateTransmitter(tx.id, { fmPreEmphasisEnabled: e.target.checked })
                    }
                    className="accent-sky-600"
                  />
                </label>
              </div>
            )}

            {tx.modulation === 'PM' && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">
                    Phase Sensitivity (kp)
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {tx.pmSensitivityRad.toFixed(2)} rad
                  </span>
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

            {/* Studio Voice / Audio Source & Conditioner */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Audio Source &amp; Conditioner
                </span>
                <span className="font-mono text-[10px] text-slate-500 truncate max-w-[130px]">
                  {audioSource.label}
                </span>
              </div>

              <button
                onClick={() => setStudioRecorderOpen(true)}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Record Voice or Upload Audio</span>
              </button>

              <select
                value={tx.messageSource}
                onChange={(e) =>
                  updateTransmitter(tx.id, {
                    messageSource: e.target.value as MessageSourceType,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
              >
                <option value="voice_demo">Station Demo Chime</option>
                <option value="sine">Pure Sine Tone</option>
                <option value="square">Square Wave (Odd Harmonics)</option>
                <option value="triangle">Triangle Wave</option>
                <option value="composite">Composite 3-Tone Signal</option>
                <option value="audio_file">Uploaded Audio File</option>
                <option value="mic">Recorded Voice</option>
              </select>

              {!simpleMode && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-slate-500">Preamp Gain</span>
                        <span className="font-mono">{conditionerConfig.inputGain.toFixed(1)}×</span>
                      </div>
                      <input
                        type="range"
                        min={0.3}
                        max={2.0}
                        step={0.1}
                        value={conditionerConfig.inputGain}
                        onChange={(e) =>
                          updateConditionerConfig({ inputGain: Number(e.target.value) })
                        }
                        className="w-full accent-emerald-600"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-slate-500">Audio LPF</span>
                        <span className="font-mono">
                          {(conditionerConfig.lowPassHz / 1000).toFixed(1)}k
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1200}
                        max={8000}
                        step={200}
                        value={conditionerConfig.lowPassHz}
                        onChange={(e) =>
                          updateConditionerConfig({ lowPassHz: Number(e.target.value) })
                        }
                        className="w-full accent-emerald-600"
                      />
                    </div>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 flex justify-between">
                    <span>Peak: {session.conditionerStats.peak}</span>
                    <span>RMS: {session.conditionerStats.rms}</span>
                    <span>Clipped: {session.conditionerStats.clippedSamples}</span>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          /* RECEIVER CONTROLS, X-RAY ARCHITECTURE & AUDIO / TV OUTPUT */
          <div className="space-y-3.5">
            <div
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-between ${statusInfo.cls}`}
            >
              <span>{statusInfo.label}</span>
              <span className="font-mono tabular-nums">{link.snrPostDB.toFixed(1)} dB SNR</span>
            </div>

            <div className="flex gap-1.5">
              <button
                onClick={() => (rxXrayOpen ? closeReceiverXray() : openReceiverXray(rx.id))}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                  rxXrayOpen
                    ? 'bg-amber-500 text-white border-amber-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{rxXrayOpen ? 'Close Receiver X-Ray' : 'Open Receiver X-Ray'}</span>
              </button>
              {(rx.id === 'rx-home' || rx.id === 'rx-tv') && (
                <button
                  onClick={() =>
                    activeRoom === 'living_room' ? exitBuilding() : enterRoom('living_room')
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {activeRoom === 'living_room' ? 'Exit' : 'Enter Room'}
                </button>
              )}
            </div>

            {rx.id === 'rx-tv' && <VsbTvPanel compact />}

            {rxXrayOpen && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span>Receiver Exploded Architecture</span>
                  <span className="font-mono">{Math.round(rxExplodedFactor * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={rxExplodedFactor}
                  onChange={(e) => setRxExplodedFactor(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
                <div className="grid grid-cols-5 gap-1">
                  {RX_XRAY_BLOCKS.map((blk) => (
                    <button
                      key={blk.id}
                      onClick={() => selectRxBlock(blk.id)}
                      title={blk.name}
                      style={{
                        borderColor: selectedRxBlockId === blk.id ? blk.color : undefined,
                      }}
                      className={`py-1 rounded text-[10px] font-semibold border cursor-pointer ${
                        selectedRxBlockId === blk.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {blk.order}
                    </button>
                  ))}
                </div>
                <div className="text-[11px] space-y-1 pt-1">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {activeRxBlock.order}. {activeRxBlock.name}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{activeRxBlock.purpose}</p>
                  <div className="font-mono text-[10px] bg-white dark:bg-slate-900 px-2 py-1 rounded border border-slate-200 dark:border-slate-800">
                    {activeRxBlock.equation}
                  </div>
                </div>
              </div>
            )}

            {/* Tuned Frequency & Fine Tuning (±Hz) */}
            <div className="space-y-2">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">Tuned Frequency</span>
                  <button
                    onClick={() =>
                      updateReceiver(rx.id, {
                        tunedFreqMHz: tx.carrierFreqMHz,
                        fineTuningOffsetHz: 0,
                      })
                    }
                    className="text-[11px] font-semibold text-sky-600 hover:underline cursor-pointer"
                  >
                    Auto-Tune ({tx.carrierFreqMHz.toFixed(2)} MHz)
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0.54}
                    max={108}
                    step={0.01}
                    aria-label="Tuned Frequency"
                    value={rx.tunedFreqMHz}
                    onChange={(e) =>
                      updateReceiver(rx.id, { tunedFreqMHz: Number(e.target.value) })
                    }
                    className="flex-1 accent-sky-600"
                  />
                  <span className="font-mono font-semibold w-20 text-right tabular-nums">
                    {rx.tunedFreqMHz.toFixed(2)} MHz
                  </span>
                </div>
              </div>

              {(tx.modulation === 'SSB' || tx.modulation === 'DSB-SC' || !simpleMode) && (
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">
                      Fine Tuning Offset (SSB Pitch)
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {(rx.fineTuningOffsetHz ?? 0) > 0 ? '+' : ''}
                      {rx.fineTuningOffsetHz ?? 0} Hz
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1500}
                    max={1500}
                    step={25}
                    value={rx.fineTuningOffsetHz ?? 0}
                    onChange={(e) =>
                      updateReceiver(rx.id, { fineTuningOffsetHz: Number(e.target.value) })
                    }
                    className="w-full accent-violet-600"
                  />
                </div>
              )}
            </div>

            {/* Selectivity Bandwidth & Noise Figure */}
            {!simpleMode && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Bandwidth</span>
                    <span className="font-mono">{rx.bandwidthKHz} kHz</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={380}
                    step={5}
                    value={rx.bandwidthKHz}
                    onChange={(e) =>
                      updateReceiver(rx.id, { bandwidthKHz: Number(e.target.value) })
                    }
                    className="w-full accent-cyan-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Noise Fig</span>
                    <span className="font-mono">{rx.noiseFigureDB.toFixed(1)} dB</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={14}
                    step={0.5}
                    value={rx.noiseFigureDB}
                    onChange={(e) =>
                      updateReceiver(rx.id, { noiseFigureDB: Number(e.target.value) })
                    }
                    className="w-full accent-cyan-600"
                  />
                </div>
              </div>
            )}

            {/* Quantitative RF Link Budget Readouts */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">Distance</div>
                <div className="font-mono font-semibold tabular-nums">
                  {link.distanceKm.toFixed(2)} km ({link.distanceMeters.toFixed(0)} m)
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">Received Power (Pr)</div>
                <div className="font-mono font-semibold tabular-nums">
                  {link.rxPowerDBm.toFixed(1)} dBm
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">FSPL / Obstacles</div>
                <div className="font-mono font-semibold tabular-nums">
                  {link.fsplDB.toFixed(1)} / {link.obstacleLossDB.toFixed(1)} dB
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-500">Line of Sight</div>
                <div className="font-mono font-semibold">
                  {link.lineOfSightClear ? 'Clear LOS' : 'Blocked'}
                </div>
              </div>
            </div>

            {/* Modulation-Specific Detector Controls */}
            {tx.modulation === 'AM' && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">AM Detector</span>
                  <div className="flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <button
                      onClick={() => updateReceiver(rx.id, { amDetector: 'envelope' })}
                      className={`px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                        rx.amDetector === 'envelope'
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Envelope
                    </button>
                    <button
                      onClick={() => updateReceiver(rx.id, { amDetector: 'synchronous' })}
                      className={`px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                        rx.amDetector === 'synchronous'
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Coherent
                    </button>
                  </div>
                </div>
                {rx.amDetector === 'envelope' && !simpleMode && (
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600 dark:text-slate-400">
                        Envelope RC Time Constant
                      </span>
                      <span className="font-mono">
                        {rx.envelopeRcTimeConstantMs === 0
                          ? 'Ideal'
                          : `${rx.envelopeRcTimeConstantMs} ms`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={30}
                      step={2}
                      value={rx.envelopeRcTimeConstantMs}
                      onChange={(e) =>
                        updateReceiver(rx.id, {
                          envelopeRcTimeConstantMs: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-600"
                    />
                  </div>
                )}
              </div>
            )}

            {(tx.modulation === 'DSB-SC' ||
              tx.modulation === 'SSB' ||
              tx.modulation === 'VSB' ||
              (tx.modulation === 'AM' && rx.amDetector === 'synchronous')) && (
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">
                    Coherent LO Phase Error (φ)
                  </span>
                  <span className="font-mono">
                    {Math.round((rxDspConfig.loPhaseOffsetRad * 180) / Math.PI)}°
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.57}
                  step={0.05}
                  value={rxDspConfig.loPhaseOffsetRad}
                  onChange={(e) =>
                    updateRxDspConfig({ loPhaseOffsetRad: Number(e.target.value) })
                  }
                  className="w-full accent-violet-600"
                />
              </div>
            )}

            {tx.modulation === 'FM' && (
              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span className="text-slate-600 dark:text-slate-400">
                  FM De-Emphasis Filter (τ = 75 μs)
                </span>
                <input
                  type="checkbox"
                  checked={rx.deEmphasisEnabled}
                  onChange={(e) =>
                    updateReceiver(rx.id, { deEmphasisEnabled: e.target.checked })
                  }
                  className="accent-sky-600"
                />
              </label>
            )}

            {tx.modulation === 'PM' && (
              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span className="text-slate-600 dark:text-slate-400">
                  Educational PLL Phase Tracker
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
            )}

            {/* Volume */}
            <div className="flex items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <Volume2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="text-slate-500">Volume</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={rx.volume}
                onChange={(e) =>
                  updateReceiver(rx.id, { volume: Number(e.target.value) })
                }
                className="flex-1 accent-sky-600"
              />
              <span className="font-mono w-9 text-right tabular-nums">
                {Math.round(rx.volume * 100)}%
              </span>
            </div>

            {/* Real DSP Audio Comparison & WAV Export */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <ReceiverComparisonPanel compact />
            </div>
          </div>
        )}

        {/* Channel & Wave Visualization Controls */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setChannelOpen(!channelOpen)}
            className="w-full flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-sky-600" />
              <span>Channel, Interference &amp; Waves</span>
            </span>
            {channelOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>

          {channelOpen && (
            <div className="mt-2.5 space-y-2.5">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">Extra Channel Noise</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums">+{channelEnv.extraNoiseDB} dB</span>
                    <button
                      onClick={regenerateNoiseSeed}
                      className="text-[10px] text-sky-600 hover:underline cursor-pointer"
                    >
                      Re-seed
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  aria-label="Extra Channel Noise"
                  step={1}
                  value={channelEnv.extraNoiseDB}
                  onChange={(e) =>
                    updateChannelEnv({ extraNoiseDB: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Adjacent Interference</span>
                <input
                  type="checkbox"
                  checked={rxDspConfig.interferenceEnabled}
                  onChange={(e) =>
                    updateRxDspConfig({ interferenceEnabled: e.target.checked })
                  }
                  className="accent-rose-600"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Terrain Obstacles</span>
                <input
                  type="checkbox"
                  checked={channelEnv.obstaclesEnabled}
                  onChange={(e) =>
                    updateChannelEnv({ obstaclesEnabled: e.target.checked })
                  }
                  className="accent-sky-600"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">2-Ray Multipath</span>
                <input
                  type="checkbox"
                  checked={channelEnv.multipathEnabled}
                  onChange={(e) =>
                    updateChannelEnv({ multipathEnabled: e.target.checked })
                  }
                  className="accent-sky-600"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Antenna Pattern Lobes</span>
                <input
                  type="checkbox"
                  checked={signalViz.showRadiationPattern}
                  onChange={(e) =>
                    updateSignalViz({ showRadiationPattern: e.target.checked })
                  }
                  className="accent-sky-600"
                />
              </div>

              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                Wave animation is slowed for clarity; physical delay ({link.propagationDelayUs} μs) uses c ≈ 3×10⁸ m/s.
              </p>
            </div>
          )}
        </div>

        {/* Progressive Disclosure Educational Note */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setEduOpen(!eduOpen)}
            className="w-full flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span>How This Device Works</span>
            {eduOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          {eduOpen && (
            <div className="mt-2 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {isRxSelected ? (
                <>
                  <p>
                    <strong>Role:</strong> Captures incident EM waves, shifts tuned station frequency + fine offset down to baseband, filters adjacent noise, and recovers voice or TV frames.
                  </p>
                  <p className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 p-1.5 rounded">
                    Pr = Pt + Gt + Gr − FSPL − L_obs − L_tune
                  </p>
                </>
              ) : (
                <>
                  <p>
                    <strong>Role:</strong> Conditions studio audio or test patterns, modulates onto an RF carrier (AM/DSB-SC/SSB/VSB/FM/PM), and radiates from the district mast.
                  </p>
                  <p className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 p-1.5 rounded">
                    {tx.modulation === 'AM'
                      ? 's(t) = Ac[1 + μ m(t)]cos(2πfct)'
                      : tx.modulation === 'DSB-SC'
                        ? 's(t) = Ac m(t) cos(2πfct)'
                        : tx.modulation === 'SSB'
                          ? 's(t) = m(t)cos(ωct) ∓ m̂(t)sin(ωct)'
                          : tx.modulation === 'VSB'
                            ? 'H(-f) + H(+f) = 1 across vestige'
                            : tx.modulation === 'FM'
                              ? 's(t) = Ac cos(2πfct + 2πkf∫m(τ)dτ)'
                              : 's(t) = Ac cos(2πfct + kp m(t))'}
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
