import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, RotateCcw, Square, Upload, Volume2, Waves, X } from 'lucide-react';
import { commAudioEngine } from '../audio/CommAudioEngine';
import {
  AudioSourceBuffer,
  PROCESSING_SAMPLE_RATE,
  synthesizeSourceBuffer,
} from '../engine/dspPipeline';
import { MessageSourceType } from '../engine/types';
import { useCommStore } from '../store/useCommStore';

export const StudioMicRecorder: React.FC = () => {
  const studioRecorderOpen = useCommStore((s) => s.studioRecorderOpen);
  const setStudioRecorderOpen = useCommStore((s) => s.setStudioRecorderOpen);
  const audioSource = useCommStore((s) => s.audioSource);
  const setAudioSource = useCommStore((s) => s.setAudioSource);
  const updateAudioSourceTrim = useCommStore((s) => s.updateAudioSourceTrim);
  const micRecordingActive = useCommStore((s) => s.micRecordingActive);
  const setMicRecordingActive = useCommStore((s) => s.setMicRecordingActive);
  const transmitters = useCommStore((s) => s.transmitters);
  const selectedTxId = useCommStore((s) => s.selectedTxId);
  const updateTransmitter = useCommStore((s) => s.updateTransmitter);

  const [tab, setTab] = useState<'mic' | 'upload' | 'synth'>('mic');
  const [micError, setMicError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [vuLevel, setVuLevel] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [pendingBuffer, setPendingBuffer] = useState<AudioSourceBuffer | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const meterScratch = useRef(new Float32Array(256));

  const tx = transmitters.find((t) => t.id === selectedTxId) ?? transmitters[0];

  // Live waveform + VU meter animation loop while recording or previewing
  useEffect(() => {
    if (!studioRecorderOpen) return;
    let raf = 0;
    const draw = () => {
      const { active, rms } = commAudioEngine.readLiveMeter(meterScratch.current);
      if (micRecordingActive) {
        setElapsedSec(commAudioEngine.getRecordingElapsedSec());
      }
      if (active) {
        setVuLevel(rms);
      } else {
        setVuLevel(0);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, w, h);

          // Center line
          ctx.strokeStyle = 'rgba(148,163,184,0.25)';
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          ctx.strokeStyle = micRecordingActive ? '#22c55e' : '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();

          if (active) {
            const buf = meterScratch.current;
            for (let i = 0; i < buf.length; i++) {
              const x = (i / (buf.length - 1)) * w;
              const y = h / 2 - buf[i] * (h * 0.42);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
          } else {
            // Static overview of pending or active audioSource
            const buf = (pendingBuffer ?? audioSource).samples;
            const stride = Math.max(1, Math.floor(buf.length / w));
            for (let x = 0; x < w; x++) {
              const idx = Math.min(buf.length - 1, x * stride);
              const y = h / 2 - buf[idx] * (h * 0.42);
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
          }
          ctx.stroke();
        }
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [studioRecorderOpen, micRecordingActive, pendingBuffer, audioSource]);

  if (!studioRecorderOpen) return null;

  const activeClip = pendingBuffer ?? audioSource;

  const handleStartMic = async () => {
    setMicError(null);
    commAudioEngine.stop();
    setPreviewPlaying(false);
    const res = await commAudioEngine.startMicRecording();
    if (!res.ok) {
      setMicError(res.error ?? 'Microphone unavailable.');
      return;
    }
    setMicRecordingActive(true);
    setElapsedSec(0);
  };

  const handleStopMic = async () => {
    const recorded = await commAudioEngine.stopMicRecording();
    setMicRecordingActive(false);
    if (recorded) {
      setPendingBuffer(recorded);
      setAudioSource(recorded);
    } else {
      setMicError('Recording was too short or empty. Try speaking closer to the mic.');
    }
  };

  const handleCancelMic = () => {
    commAudioEngine.cancelMicRecording();
    setMicRecordingActive(false);
    setElapsedSec(0);
  };

  const handlePreviewPlay = () => {
    if (previewPlaying) {
      commAudioEngine.stop();
      setPreviewPlaying(false);
      return;
    }
    const startIdx = Math.floor(activeClip.trimStartSec * activeClip.sampleRate);
    const endIdx = Math.floor(activeClip.trimEndSec * activeClip.sampleRate);
    const slice = activeClip.samples.subarray(startIdx, Math.max(startIdx + 16, endIdx));
    commAudioEngine.setVolume(0.85, false);
    commAudioEngine.playBuffer(slice, activeClip.sampleRate, 0, false, () => {
      setPreviewPlaying(false);
    });
    setPreviewPlaying(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);
    try {
      const decoded = await commAudioEngine.loadAudioFile(file);
      setPendingBuffer(decoded);
      setAudioSource(decoded);
    } catch {
      setFileError('Could not decode audio file. Please upload a valid WAV, MP3, OGG, or M4A.');
    }
  };

  const handleSelectSynth = (srcType: MessageSourceType) => {
    const synth = synthesizeSourceBuffer(
      srcType,
      tx.messageFreqHz,
      tx.messageAmplitude,
      2.4,
      PROCESSING_SAMPLE_RATE
    );
    setPendingBuffer(synth);
    setAudioSource(synth);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Broadcast Studio Audio Source
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Record voice, upload an audio file, or synthesize a reference tone for transmission
            </p>
          </div>
          <button
            onClick={() => {
              if (micRecordingActive) handleCancelMic();
              commAudioEngine.stop();
              setPreviewPlaying(false);
              setStudioRecorderOpen(false);
            }}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source Tabs */}
        <div className="px-5 pt-3 flex gap-1 border-b border-slate-200 dark:border-slate-800">
          {(
            [
              ['mic', 'Record My Voice', Mic],
              ['upload', 'Upload Audio File', Upload],
              ['synth', 'Test Signal', Waves],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === id
                  ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Shared Live Oscilloscope & VU Meter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span>Active Clip: {activeClip.label}</span>
              <span>
                {micRecordingActive
                  ? `REC ${elapsedSec.toFixed(1)}s / 12.0s`
                  : `${activeClip.durationSec.toFixed(2)}s @ ${activeClip.sampleRate} Hz`}
              </span>
            </div>
            <canvas
              ref={canvasRef}
              width={520}
              height={110}
              className="w-full h-24 rounded-xl border border-slate-200 dark:border-slate-800"
            />
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-slate-500 w-14">VU Meter</span>
              <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${Math.round(vuLevel * 100)}%` }}
                  className={`h-full transition-all duration-75 ${
                    vuLevel > 0.85
                      ? 'bg-rose-500'
                      : vuLevel > 0.55
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                />
              </div>
              <span className="font-mono text-[11px] w-10 text-right tabular-nums">
                {Math.round(vuLevel * 100)}%
              </span>
            </div>
          </div>

          {tab === 'mic' && (
            <div className="space-y-3">
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Click <strong>Start Recording</strong> and speak into your microphone (for example:
                <em> &ldquo;Hello, this is Signal Valley Radio. Welcome to CommWorld.&rdquo;</em>).
                Audio stays strictly inside your browser.
              </p>

              {micError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200">
                  {micError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {!micRecordingActive ? (
                  <button
                    onClick={handleStartMic}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{pendingBuffer?.sourceType === 'mic' ? 'Re-Record Voice' : 'Start Recording'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={handleStopMic}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>Stop Recording</span>
                    </button>
                    <button
                      onClick={handleCancelMic}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  </>
                )}

                {!micRecordingActive && (
                  <button
                    onClick={handlePreviewPlay}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                  >
                    {previewPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause Original</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Play Original</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.wav,.mp3,.ogg,.m4a"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose Audio File (WAV / MP3 / OGG / M4A)</span>
                </button>
                <button
                  onClick={handlePreviewPlay}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  {previewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{previewPlaying ? 'Pause' : 'Preview Trim'}</span>
                </button>
              </div>

              {fileError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200">
                  {fileError}
                </div>
              )}

              {/* Segment Trim Controls */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-500">Trim Start</span>
                    <span className="font-mono">{audioSource.trimStartSec.toFixed(2)} s</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.1, audioSource.durationSec - 0.2)}
                    step={0.05}
                    value={audioSource.trimStartSec}
                    onChange={(e) =>
                      updateAudioSourceTrim(Number(e.target.value), audioSource.trimEndSec)
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-500">Trim End</span>
                    <span className="font-mono">{audioSource.trimEndSec.toFixed(2)} s</span>
                  </div>
                  <input
                    type="range"
                    min={Math.min(audioSource.durationSec, audioSource.trimStartSec + 0.2)}
                    max={audioSource.durationSec}
                    step={0.05}
                    value={audioSource.trimEndSec}
                    onChange={(e) =>
                      updateAudioSourceTrim(audioSource.trimStartSec, Number(e.target.value))
                    }
                    className="w-full accent-sky-600"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'synth' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['voice_demo', 'Station Chime'],
                    ['sine', 'Pure Sine'],
                    ['square', 'Square Wave'],
                    ['triangle', 'Triangle Wave'],
                    ['composite', 'Multi-Tone'],
                  ] as const
                ).map(([type, label]) => (
                  <button
                    key={type}
                    onClick={() => handleSelectSynth(type)}
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                      audioSource.sourceType === type
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-500">Tone Frequency (fm)</span>
                  <span className="font-mono">{tx.messageFreqHz} Hz</span>
                </div>
                <input
                  type="range"
                  min={150}
                  max={4000}
                  step={50}
                  value={tx.messageFreqHz}
                  onChange={(e) =>
                    updateTransmitter(tx.id, { messageFreqHz: Number(e.target.value) })
                  }
                  className="w-full accent-sky-600"
                />
              </div>
              <button
                onClick={handlePreviewPlay}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{previewPlaying ? 'Stop Tone Preview' : 'Preview Tone'}</span>
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
              Connected directly to SignalSession ({PROCESSING_SAMPLE_RATE / 1000} kHz baseband)
            </span>
            <button
              onClick={() => {
                commAudioEngine.stop();
                setPreviewPlaying(false);
                setStudioRecorderOpen(false);
              }}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              Done & Transmit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
