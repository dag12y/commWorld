import React, { useEffect, useState } from 'react';
import { Download, Maximize2, Pause, Play, Repeat, Square } from 'lucide-react';
import { commAudioEngine } from '../audio/CommAudioEngine';
import { encodeFloat32ToWavBlob } from '../audio/wavEncoder';
import { PlaybackTrackType, useCommStore } from '../store/useCommStore';
import { WaveformCanvas } from './charts/WaveformCanvas';

interface ReceiverComparisonPanelProps {
  compact?: boolean;
}

export const ReceiverComparisonPanel: React.FC<ReceiverComparisonPanelProps> = ({
  compact = false,
}) => {
  const session = useCommStore((s) => s.signalSession);
  const receivers = useCommStore((s) => s.receivers);
  const selectedRxId = useCommStore((s) => s.selectedRxId);
  const rxDspConfig = useCommStore((s) => s.rxDspConfig);
  const updateRxDspConfig = useCommStore((s) => s.updateRxDspConfig);
  const playbackTrack = useCommStore((s) => s.playbackTrack);
  const setPlaybackTrack = useCommStore((s) => s.setPlaybackTrack);
  const playbackPlaying = useCommStore((s) => s.playbackPlaying);
  const setPlaybackPlaying = useCommStore((s) => s.setPlaybackPlaying);
  const playbackLoop = useCommStore((s) => s.playbackLoop);
  const setPlaybackLoop = useCommStore((s) => s.setPlaybackLoop);
  const setInstrumentZoomType = useCommStore((s) => s.setInstrumentZoomType);
  const theme = useCommStore((s) => s.theme);

  const [posSec, setPosSec] = useState(0);
  const rx = receivers.find((r) => r.id === selectedRxId) ?? receivers[0];

  const getTrackBuffer = (track: PlaybackTrackType): Float32Array => {
    if (track === 'original') return session.rawTrimmedSamples;
    if (track === 'conditioned') return session.conditionedMessage;
    return session.reconstructedAudio;
  };

  useEffect(() => {
    commAudioEngine.setVolume(rx.volume, rx.muted);
  }, [rx.volume, rx.muted]);

  // Poll playhead position when playing
  useEffect(() => {
    if (!playbackPlaying) return;
    const id = window.setInterval(() => {
      setPosSec(commAudioEngine.getPlaybackPositionSec());
      if (!commAudioEngine.getIsPlaying()) {
        setPlaybackPlaying(false);
      }
    }, 80);
    return () => window.clearInterval(id);
  }, [playbackPlaying, setPlaybackPlaying]);

  const startTrackPlayback = (track: PlaybackTrackType, offset = 0) => {
    const buf = getTrackBuffer(track);
    setPlaybackTrack(track);
    commAudioEngine.setVolume(rx.volume, rx.muted);
    commAudioEngine.playBuffer(
      buf,
      session.processingSampleRate,
      offset,
      playbackLoop,
      () => {
        setPlaybackPlaying(false);
        setPosSec(0);
      }
    );
    setPlaybackPlaying(true);
  };

  const handleTogglePlay = () => {
    if (playbackPlaying) {
      const pausedAt = commAudioEngine.pause();
      setPosSec(pausedAt);
      setPlaybackPlaying(false);
    } else {
      startTrackPlayback(playbackTrack, posSec);
    }
  };

  const handleStop = () => {
    commAudioEngine.stop();
    setPosSec(0);
    setPlaybackPlaying(false);
  };

  const handleSeek = (nextSec: number) => {
    setPosSec(nextSec);
    if (playbackPlaying) {
      startTrackPlayback(playbackTrack, nextSec);
    }
  };

  const handleDownloadWav = () => {
    const blob = encodeFloat32ToWavBlob(
      session.reconstructedAudio,
      session.processingSampleRate
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `commworld_recovered_${session.linkBudget.receiverId}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const m = session.comparison;

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-800 dark:text-slate-100">
          Speaker Audio Comparison
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setInstrumentZoomType('comparison')}
            title="Enlarge & Measure Comparison"
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleDownloadWav}
            title="Download Recovered WAV"
            className="flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>WAV</span>
          </button>
        </div>
      </div>

      {/* A/B Track Selector */}
      <div className="grid grid-cols-3 gap-1">
        {(
          [
            ['original', 'Original'],
            ['conditioned', 'Conditioned'],
            ['recovered', 'Recovered'],
          ] as const
        ).map(([track, label]) => (
          <button
            key={track}
            onClick={() => {
              setPlaybackTrack(track);
              if (playbackPlaying) startTrackPlayback(track, 0);
            }}
            className={`py-1 px-1.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
              playbackTrack === track
                ? track === 'recovered'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-emerald-600 text-white border-emerald-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Play / Pause / Stop / Loop / Seek */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleTogglePlay}
          className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-semibold cursor-pointer"
        >
          {playbackPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>{playbackPlaying ? 'Pause' : `Play ${playbackTrack}`}</span>
        </button>
        <button
          onClick={handleStop}
          title="Stop playback"
          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          onClick={() => setPlaybackLoop(!playbackLoop)}
          title="Loop audio"
          className={`p-1.5 rounded-md border cursor-pointer ${
            playbackLoop
              ? 'bg-sky-100 dark:bg-sky-900/60 border-sky-400 text-sky-700 dark:text-sky-200'
              : 'border-slate-200 dark:border-slate-700 text-slate-500'
          }`}
        >
          <Repeat className="w-3 h-3" />
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(0.1, session.durationSec)}
          step={0.05}
          value={Math.min(posSec, session.durationSec)}
          onChange={(e) => handleSeek(Number(e.target.value))}
          className="flex-1 accent-sky-600"
        />
        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
          {posSec.toFixed(1)}/{session.durationSec.toFixed(1)}s
        </span>
      </div>

      {/* Optional Playback Normalization Toggle */}
      <label className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
        <span title="Optional speaker loudness boost only; error metrics always measure unnormalized output">
          Loudness Normalize Playback
        </span>
        <input
          type="checkbox"
          checked={rxDspConfig.playbackNormalize}
          onChange={(e) => updateRxDspConfig({ playbackNormalize: e.target.checked })}
          className="accent-teal-600"
        />
      </label>

      {/* Time-aligned Comparison Metrics */}
      <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
        <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div className="text-slate-500">In / Out SNR</div>
          <div className="font-semibold tabular-nums">
            {m.inputSnrDB.toFixed(1)} / {m.outputSnrDB.toFixed(1)} dB
          </div>
        </div>
        <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div className="text-slate-500">RMS Error</div>
          <div className="font-semibold tabular-nums">{m.rmsError.toFixed(3)}</div>
        </div>
        <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div className="text-slate-500">Corr / Delay</div>
          <div className="font-semibold tabular-nums">
            {m.correlation.toFixed(2)} · {m.delayMs.toFixed(1)}ms
          </div>
        </div>
      </div>

      {!compact && (
        <div>
          <div className="text-[10px] font-medium text-slate-500 mb-1">
            Original vs. Recovered & Error e[n] (delay-aligned)
          </div>
          <WaveformCanvas
            xAxis={session.preview.timeAxisMs}
            xUnit="ms"
            dark={theme === 'dark'}
            height={115}
            traces={[
              { label: 'Original', data: session.preview.conditioned, color: '#22c55e' },
              { label: 'Recovered', data: session.preview.reconstructed, color: '#14b8a6' },
              { label: 'Error', data: session.preview.error, color: '#f97316', dashed: true },
            ]}
          />
        </div>
      )}
    </div>
  );
};
