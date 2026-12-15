import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Mic,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  Upload,
  Volume2,
} from 'lucide-react';
import { commAudioEngine } from '../audio/CommAudioEngine';
import {
  computeOccupiedBandwidthKHz,
  evaluateLinkBudget,
  wattsToDBm,
} from '../engine/channel';
import {
  AnalogModulationScheme,
  DigitalModulationScheme,
  MessageSourceType,
} from '../engine/types';
import { useCommStore } from '../store/useCommStore';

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
  const inspectorOpen = useCommStore((s) => s.inspectorOpen);
  const setInspectorOpen = useCommStore((s) => s.setInspectorOpen);
  const selectedObjectId = useCommStore((s) => s.selectedObjectId);
  const transmitters = useCommStore((s) => s.transmitters);
  const receivers = useCommStore((s) => s.receivers);
  const selectedTxId = useCommStore((s) => s.selectedTxId);
  const selectedRxId = useCommStore((s) => s.selectedRxId);
  const channelEnv = useCommStore((s) => s.channelEnv);
  const signalViz = useCommStore((s) => s.signalViz);
  const simMode = useCommStore((s) => s.simMode);
  const audioPlaying = useCommStore((s) => s.audioPlaying);
  const audioListenMode = useCommStore((s) => s.audioListenMode);
  const audioStatusMessage = useCommStore((s) => s.audioStatusMessage);

  const selectObject = useCommStore((s) => s.selectObject);
  const updateTransmitter = useCommStore((s) => s.updateTransmitter);
  const updateReceiver = useCommStore((s) => s.updateReceiver);
  const updateChannelEnv = useCommStore((s) => s.updateChannelEnv);
  const updateSignalViz = useCommStore((s) => s.updateSignalViz);
  const setSimMode = useCommStore((s) => s.setSimMode);
  const setAudioPlaying = useCommStore((s) => s.setAudioPlaying);
  const setAudioListenMode = useCommStore((s) => s.setAudioListenMode);
  const setCustomAudioBuffer = useCommStore((s) => s.setCustomAudioBuffer);
  const setAudioStatusMessage = useCommStore((s) => s.setAudioStatusMessage);

  const [eduOpen, setEduOpen] = useState(false);
  const [channelOpen, setChannelOpen] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!inspectorOpen) {
    return (
      <button
        onClick={() => setInspectorOpen(true)}
        className="pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
      >
        <PanelRightOpen className="w-4 h-4" />
        <span>Inspector</span>
      </button>
    );
  }

  const tx = transmitters.find((t) => t.id === selectedTxId) ?? transmitters[0];
  const rx = receivers.find((r) => r.id === selectedRxId) ?? receivers[0];
  const isRxSelected = receivers.some((r) => r.id === selectedObjectId);
  const link = evaluateLinkBudget(tx, rx, channelEnv);
  const statusInfo = STATUS_META[link.status] ?? STATUS_META.clear;

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const samples = await commAudioEngine.loadAudioFile(file);
      setCustomAudioBuffer(samples);
      updateTransmitter(tx.id, { messageSource: 'audio_file' });
      setAudioStatusMessage(`Loaded audio file: ${file.name}`);
      if (!audioPlaying) {
        commAudioEngine.start({ ...tx, messageSource: 'audio_file' });
        setAudioPlaying(true);
      }
    } catch {
      setAudioStatusMessage('Could not decode audio file.');
    }
  };

  const handleEnableMic = async () => {
    const ok = await commAudioEngine.enableMicrophone();
    if (ok) {
      updateTransmitter(tx.id, { messageSource: 'mic' });
      setAudioStatusMessage('Microphone connected to baseband modulator.');
      if (!audioPlaying) {
        commAudioEngine.start({ ...tx, messageSource: 'mic' });
        setAudioPlaying(true);
      }
    } else {
      setAudioStatusMessage('Microphone permission denied or unavailable.');
    }
  };

  return (
    <aside className="pointer-events-auto w-80 max-h-[calc(100vh-8rem)] flex flex-col rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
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
        <button
          onClick={() => setInspectorOpen(false)}
          title="Collapse inspector"
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <PanelRightClose className="w-4 h-4" />
        </button>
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
          /* TRANSMITTER CONTROLS */
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Broadcast Status
              </span>
              <div className="flex items-center gap-2">
                {tx.id === 'tx-radio' && (
                  <button
                    onClick={() => setSimMode(simMode === 'xray' ? 'explore' : 'xray')}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                      simMode === 'xray'
                        ? 'bg-amber-500 text-white border-amber-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {simMode === 'xray' ? 'Exit Cutaway' : 'Studio Cutaway'}
                  </button>
                )}
                <button
                  onClick={() => updateTransmitter(tx.id, { enabled: !tx.enabled })}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    tx.enabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tx.enabled ? 'On Air' : 'Off'}
                </button>
              </div>
            </div>

            {/* Signal Domain: Analog vs Digital */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Transmission Mode</span>
                <div className="flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <button
                    onClick={() => updateTransmitter(tx.id, { isDigital: false })}
                    className={`px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                      !tx.isDigital
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Analog
                  </button>
                  <button
                    onClick={() => updateTransmitter(tx.id, { isDigital: true })}
                    className={`px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                      tx.isDigital
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Digital
                  </button>
                </div>
              </div>

              {!tx.isDigital ? (
                <div className="grid grid-cols-5 gap-1">
                  {(['AM', 'DSB-SC', 'SSB', 'FM', 'PM'] as AnalogModulationScheme[]).map(
                    (m) => (
                      <button
                        key={m}
                        onClick={() => updateTransmitter(tx.id, { modulation: m })}
                        className={`py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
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
              ) : (
                <div className="grid grid-cols-5 gap-1">
                  {(['ASK', 'FSK', 'BPSK', 'QPSK', 'QAM16'] as DigitalModulationScheme[]).map(
                    (m) => (
                      <button
                        key={m}
                        onClick={() => updateTransmitter(tx.id, { digitalModulation: m })}
                        className={`py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                          tx.digitalModulation === m
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {m === 'QAM16' ? '16QAM' : m}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            {/* Carrier Frequency */}
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-400">Carrier Frequency (fc)</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {tx.carrierFreqMHz.toFixed(2)} MHz
                </span>
              </div>
              <input
                type="range"
                min={tx.kind === 'broadcast' ? 0.54 : tx.kind === 'cellular' ? 700 : 1200}
                max={tx.kind === 'broadcast' ? 108 : tx.kind === 'cellular' ? 2600 : 2400}
                step={tx.kind === 'broadcast' ? 0.1 : 10}
                value={tx.carrierFreqMHz}
                onChange={(e) =>
                  updateTransmitter(tx.id, { carrierFreqMHz: Number(e.target.value) })
                }
                className="w-full accent-sky-600"
              />
            </div>

            {/* Power (W -> dBm) */}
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

            {/* Antenna Height & Gain */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">Height</span>
                  <span className="font-mono tabular-nums">{tx.antennaHeightM} m</span>
                </div>
                <input
                  type="range"
                  min={5}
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
                  max={24}
                  step={0.5}
                  value={tx.antennaGainDBi}
                  onChange={(e) =>
                    updateTransmitter(tx.id, { antennaGainDBi: Number(e.target.value) })
                  }
                  className="w-full accent-sky-600"
                />
              </div>
            </div>

            {/* Modulation-specific parameters */}
            {!tx.isDigital && tx.modulation === 'AM' && (
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">
                    Modulation Index (μ)
                  </span>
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
            )}

            {!tx.isDigital && tx.modulation === 'FM' && (
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">
                    Frequency Deviation (Δf)
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {tx.fmDeviationKHz} kHz (β={(tx.fmDeviationKHz / (tx.messageFreqHz / 1000)).toFixed(1)})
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
            )}

            {!tx.isDigital && tx.modulation === 'PM' && (
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">Phase Sensitivity (kp)</span>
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

            {/* Baseband Audio / Message Source */}
            {!tx.isDigital ? (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Audio / Message Source
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    BW {computeOccupiedBandwidthKHz(tx)} kHz
                  </span>
                </div>
                <select
                  value={tx.messageSource}
                  onChange={(e) =>
                    updateTransmitter(tx.id, {
                      messageSource: e.target.value as MessageSourceType,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                >
                  <option value="voice_demo">Station Demo Jingle</option>
                  <option value="sine">Pure Sine Tone</option>
                  <option value="square">Square Wave (Odd Harmonics)</option>
                  <option value="triangle">Triangle Wave</option>
                  <option value="composite">Composite 3-Tone Signal</option>
                  <option value="audio_file">Uploaded Audio File</option>
                  <option value="mic">Live Microphone Input</option>
                </select>

                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioUpload}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Audio</span>
                  </button>
                  <button
                    onClick={handleEnableMic}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Use Mic</span>
                  </button>
                </div>

                {audioStatusMessage && (
                  <p className="text-[11px] text-sky-700 dark:text-sky-300">
                    {audioStatusMessage}
                  </p>
                )}

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">
                      Message Freq (fm)
                    </span>
                    <span className="font-mono tabular-nums">{tx.messageFreqHz} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={5000}
                    step={50}
                    value={tx.messageFreqHz}
                    onChange={(e) =>
                      updateTransmitter(tx.id, { messageFreqHz: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
              </div>
            ) : (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Bit Rate (Rb)</span>
                  <span className="font-mono tabular-nums">{tx.bitRateKbps} kbps</span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={512}
                  step={16}
                  value={tx.bitRateKbps}
                  onChange={(e) =>
                    updateTransmitter(tx.id, { bitRateKbps: Number(e.target.value) })
                  }
                  className="w-full accent-violet-600"
                />
                <label className="block">
                  <span className="text-slate-600 dark:text-slate-400">Binary Data Stream</span>
                  <input
                    type="text"
                    value={tx.bitSequence}
                    onChange={(e) =>
                      updateTransmitter(tx.id, { bitSequence: e.target.value })
                    }
                    className="mt-1 w-full px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]"
                  />
                </label>
              </div>
            )}
          </div>
        ) : (
          /* RECEIVER CONTROLS & LIVE LINK MEASUREMENTS */
          <div className="space-y-3.5">
            <div className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-between ${statusInfo.cls}`}>
              <span>{statusInfo.label}</span>
              <span className="font-mono tabular-nums">{link.snrPostDB.toFixed(1)} dB SNR</span>
            </div>

            {/* Tuned Frequency */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-400">Tuned Frequency</span>
                <button
                  onClick={() => updateReceiver(rx.id, { tunedFreqMHz: tx.carrierFreqMHz })}
                  className="text-[11px] font-semibold text-sky-600 hover:underline cursor-pointer"
                >
                  Auto-Tune ({tx.carrierFreqMHz.toFixed(2)} MHz)
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={tx.carrierFreqMHz > 500 ? tx.carrierFreqMHz - 50 : 0.54}
                  max={tx.carrierFreqMHz > 500 ? tx.carrierFreqMHz + 50 : 108}
                  step={tx.carrierFreqMHz > 500 ? 1 : 0.1}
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

            {/* Quantitative RF Link Budget Readouts */}
            <div className="grid grid-cols-2 gap-2 pt-1">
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

            {!link.lineOfSightClear && link.obstructingFeatures.length > 0 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Obstructed by: {link.obstructingFeatures.join(', ')}
              </p>
            )}

            {/* AM Detector Selector & Audio Controls */}
            {!tx.isDigital && tx.modulation === 'AM' && (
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
                    Synchronous
                  </button>
                </div>
              </div>
            )}

            {/* Audio Listen Comparison */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-sky-600" />
                  <span>Audio Monitor</span>
                </span>
                <div className="flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <button
                    onClick={() => setAudioListenMode('recovered')}
                    className={`px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                      audioListenMode === 'recovered'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Recovered
                  </button>
                  <button
                    onClick={() => setAudioListenMode('transmitted')}
                    className={`px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                      audioListenMode === 'transmitted'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Transmitted
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-500 w-12">Volume</span>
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
            </div>
          </div>
        )}

        {/* Channel & Wave Visualization Controls (always accessible) */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setChannelOpen(!channelOpen)}
            className="w-full flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-sky-600" />
              <span>Channel & Signal Vision</span>
            </span>
            {channelOpen ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>

          {channelOpen && (
            <div className="mt-2.5 space-y-2.5">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">Extra Channel Noise</span>
                  <span className="font-mono tabular-nums">+{channelEnv.extraNoiseDB} dB</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={channelEnv.extraNoiseDB}
                  onChange={(e) =>
                    updateChannelEnv({ extraNoiseDB: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500"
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

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">Wave Speed / Opacity</span>
                  <span className="font-mono tabular-nums">
                    {signalViz.speed.toFixed(1)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.1}
                  value={signalViz.speed}
                  onChange={(e) =>
                    updateSignalViz({ speed: Number(e.target.value) })
                  }
                  className="w-full accent-sky-600"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                  Wave animation is slowed for clarity; physical delay ({link.propagationDelayUs} μs) uses c ≈ 3×10⁸ m/s.
                </p>
              </div>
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
            {eduOpen ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>
          {eduOpen && (
            <div className="mt-2 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {isRxSelected ? (
                <>
                  <p>
                    <strong>Role:</strong> Captures incident electromagnetic fields with antenna gain Gr, isolates the tuned channel via a band-pass filter, and recovers baseband audio or symbols.
                  </p>
                  <p className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 p-1.5 rounded">
                    Pr = Pt + Gt + Gr − FSPL − L_obs − L_tune
                  </p>
                  <p>
                    <strong>Real life:</strong> Portable FM/AM radios, car tuners, cellular handsets, and satellite ground dishes.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    <strong>Role:</strong> Modulates the baseband message onto a high-frequency carrier, amplifies power to Pt, and radiates energy into Signal Valley.
                  </p>
                  <p className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 p-1.5 rounded">
                    {tx.modulation === 'AM'
                      ? 's(t) = Ac[1 + μm(t)]cos(2πfct)'
                      : 's(t) = Ac cos(2πfct + 2πkf∫m(τ)dτ)'}
                  </p>
                  <p>
                    <strong>Real life:</strong> Regional FM/AM broadcast towers, 4G/5G cellular base stations, and telemetry uplinks.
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
