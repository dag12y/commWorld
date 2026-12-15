import React, { useEffect, useRef } from 'react';
import { SpectrumResult } from '../../engine/types';

interface SpectrumCanvasProps {
  spectrum: SpectrumResult;
  maxDisplayFreqHz: number;
  title: string;
  accentColor?: string;
  height?: number;
  dark?: boolean;
}

export const SpectrumCanvas: React.FC<SpectrumCanvasProps> = ({
  spectrum,
  maxDisplayFreqHz,
  title,
  accentColor = '#0284c7',
  height = 170,
  dark = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 420;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const padL = 44;
    const padR = 14;
    const padT = 22;
    const padB = 24;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const minDB = -80;
    const maxDB = 5;

    ctx.strokeStyle = dark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const yy = padT + (g / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(width - padR, yy);
      ctx.stroke();
    }

    // Spectrum curve + filled area
    ctx.beginPath();
    let started = false;
    let lastPx = padL;
    for (let i = 0; i < spectrum.freqsHz.length; i++) {
      const f = spectrum.freqsHz[i];
      if (f > maxDisplayFreqHz) break;
      const px = padL + (f / Math.max(1, maxDisplayFreqHz)) * plotW;
      const db = Math.max(minDB, Math.min(maxDB, spectrum.magnitudesDB[i]));
      const py = padT + (1 - (db - minDB) / (maxDB - minDB)) * plotH;
      if (!started) {
        ctx.moveTo(px, padT + plotH);
        ctx.lineTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
      lastPx = px;
    }
    if (started) {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.lineTo(lastPx, padT + plotH);
      ctx.closePath();
      ctx.fillStyle = accentColor === '#0284c7' ? 'rgba(2,132,199,0.14)' : 'rgba(245,158,11,0.14)';
      ctx.fill();
    }

    // Title & Peak readout
    ctx.fillStyle = dark ? '#e2e8f0' : '#1e293b';
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, padL, 14);

    ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      `Peak: ${spectrum.peakFreqHz.toFixed(0)} Hz (${spectrum.peakMagnitudeDB.toFixed(1)} dB)`,
      width - padR,
      14
    );
    ctx.fillText('0 dB', padL - 6, padT + 8);
    ctx.fillText(`${minDB} dB`, padL - 6, padT + plotH);
    ctx.fillText(`${(maxDisplayFreqHz / 1000).toFixed(1)} kHz`, width - padR, height - 6);
    ctx.textAlign = 'left';
    ctx.fillText('0 Hz', padL, height - 6);
  }, [spectrum, maxDisplayFreqHz, title, accentColor, height, dark]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className="w-full block rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
    />
  );
};
