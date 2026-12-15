import React, { useEffect, useRef, useState } from 'react';
import { Tv, Upload } from 'lucide-react';
import { rgbaToGrayscaleFrame, VsbTestPatternId } from '../engine/vsbVideo';
import { useCommStore } from '../store/useCommStore';
import { WaveformCanvas } from './charts/WaveformCanvas';

interface VsbTvPanelProps {
  compact?: boolean;
}

const PATTERNS: Array<{ id: VsbTestPatternId; label: string }> = [
  { id: 'station_card', label: 'Station Card' },
  { id: 'smpte_bars', label: 'Bars' },
  { id: 'circle_target', label: 'Target' },
  { id: 'checker_resolution', label: 'Checker' },
];

export const VsbTvPanel: React.FC<VsbTvPanelProps> = ({ compact = false }) => {
  const vsbVideoResult = useCommStore((s) => s.vsbVideoResult);
  const vsbPattern = useCommStore((s) => s.vsbPattern);
  const vsbCustomFrame = useCommStore((s) => s.vsbCustomFrame);
  const setVsbPattern = useCommStore((s) => s.setVsbPattern);
  const setVsbCustomFrame = useCommStore((s) => s.setVsbCustomFrame);
  const transmitters = useCommStore((s) => s.transmitters);
  const updateTransmitter = useCommStore((s) => s.updateTransmitter);
  const channelEnv = useCommStore((s) => s.channelEnv);
  const updateChannelEnv = useCommStore((s) => s.updateChannelEnv);
  const theme = useCommStore((s) => s.theme);
  const tvRx = useCommStore((s) => s.receivers.find((r) => r.id === 'rx-tv'));
  const [uploadError, setUploadError] = useState('');

  const srcCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const tvTx = transmitters.find((t) => t.id === 'tx-tv') ?? transmitters[0];
  const dark = theme === 'dark';

  useEffect(() => {
    const drawRgba = (canvas: HTMLCanvasElement | null, rgba: Uint8ClampedArray) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const imgData = new ImageData(
        new Uint8ClampedArray(rgba),
        vsbVideoResult.width,
        vsbVideoResult.height
      );
      ctx.putImageData(imgData, 0, 0);
    };
    drawRgba(srcCanvasRef.current, vsbVideoResult.sourceRgba);
    drawRgba(recCanvasRef.current, vsbVideoResult.recoveredRgba);
  }, [vsbVideoResult]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadError('');
    const reader = new FileReader();
    const showError = () => setUploadError('Could not open this image. Try a PNG or JPEG file.');
    reader.onerror = showError;
    reader.onload = () => {
      const img = new Image();
      img.onerror = showError;
      img.onload = () => {
        const off = document.createElement('canvas');
        off.width = 64;
        off.height = 48;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 64, 48);
        const data = ctx.getImageData(0, 0, 64, 48);
        setVsbCustomFrame(rgbaToGrayscaleFrame(data.data, 64, 48, 64, 48));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const scanX = Array.from({ length: vsbVideoResult.scanlineOriginal.length }, (_, i) => i);

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
          <Tv className="w-3.5 h-3.5 text-amber-600" />
          <span>Analog TV (VSB) Picture Link</span>
        </span>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
          PSNR {vsbVideoResult.psnrDB.toFixed(1)} dB · MSE {vsbVideoResult.mse.toFixed(4)}
        </span>
      </div>

      {/* Studio Source vs Living Room Recovered TV Frames */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="text-[10px] font-medium text-slate-500">TX Studio Frame (64×48)</div>
          <canvas
            ref={srcCanvasRef}
            width={vsbVideoResult.width}
            height={vsbVideoResult.height}
            className="w-full aspect-[4/3] rounded bg-slate-900 border border-slate-300 dark:border-slate-700"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>
        <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="text-[10px] font-medium text-slate-500">
            RX Living Room TV ({vsbVideoResult.snrPreDB.toFixed(1)} dB SNR)
          </div>
          <canvas
            ref={recCanvasRef}
            width={vsbVideoResult.width}
            height={vsbVideoResult.height}
            className="w-full aspect-[4/3] rounded bg-slate-900 border border-slate-300 dark:border-slate-700"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <button
          onClick={() => updateTransmitter(tvTx.id, { enabled: !tvTx.enabled })}
          aria-pressed={tvTx.enabled}
          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
        >
          {tvTx.enabled ? 'Take TV Off Air' : 'Broadcast TV Picture'}
        </button>
        <span role="status">{tvTx.enabled ? 'TV transmitter on air' : 'TV transmitter off air'}</span>
        {tvRx && <span className="font-mono">RX {tvRx.tunedFreqMHz.toFixed(2)} MHz</span>}
      </div>

      {/* Pattern Presets & Custom Image Upload */}
      <div className="flex flex-wrap items-center gap-1.5">
        {PATTERNS.map((p) => (
          <button
            key={p.id}
            onClick={() => setVsbPattern(p.id)}
            className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
              !vsbCustomFrame && vsbPattern === p.id
                ? 'bg-amber-600 text-white border-amber-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {p.label}
          </button>
        ))}
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Upload className="w-3 h-3" />
          <span>Upload Image</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          className="hidden"
        />
      </div>

      {uploadError && <p role="alert" className="text-rose-600">{uploadError}</p>}

      {/* VSB Vestige Ratio & Ghosting Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-slate-600 dark:text-slate-400">VSB Vestigial Roll-off (α_v)</span>
            <span className="font-mono font-semibold">
              {Math.round((tvTx.vsbVestigeRatio ?? 0.25) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.05}
            max={0.5}
            step={0.05}
            value={tvTx.vsbVestigeRatio ?? 0.25}
            onChange={(e) =>
              updateTransmitter(tvTx.id, { vsbVestigeRatio: Number(e.target.value) })
            }
            className="w-full accent-amber-600"
          />
        </div>
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-slate-600 dark:text-slate-400">
            Multipath Ghost Echo (4 px shift)
          </span>
          <input
            type="checkbox"
            checked={channelEnv.multipathEnabled}
            onChange={(e) => updateChannelEnv({ multipathEnabled: e.target.checked })}
            className="accent-amber-600"
          />
        </label>
      </div>

      {!compact && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="text-[11px] font-medium text-slate-500 mb-1">
              1D Video Scanline (Row 24: Original vs Recovered)
            </div>
            <WaveformCanvas
              xAxis={scanX}
              xUnit="px"
              dark={dark}
              height={145}
              traces={[
                { label: 'Source', data: vsbVideoResult.scanlineOriginal, color: '#22c55e' },
                { label: 'Recovered', data: vsbVideoResult.scanlineRecovered, color: '#f59e0b' },
              ]}
            />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 mb-1">
              Asymmetric VSB Filter H(f) (Nyquist Vestige Symmetry)
            </div>
            <WaveformCanvas
              xAxis={vsbVideoResult.vsbFreqMaskFreqs}
              xUnit="f/W"
              dark={dark}
              height={145}
              traces={[
                { label: '|H_VSB(f)|', data: vsbVideoResult.vsbFreqMaskMag, color: '#0284c7' },
              ]}
            />
          </div>
        </div>
      )}
    </div>
  );
};
