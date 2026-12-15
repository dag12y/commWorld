import React, { useEffect, useRef, useState } from 'react';

export interface SignalTrace {
  label: string;
  data: number[];
  color: string;
  dashed?: boolean;
}

interface WaveformCanvasProps {
  xAxis: number[];
  xUnit: string;
  traces: SignalTrace[];
  yRange?: [number, number];
  height?: number;
  dark?: boolean;
  samplePoints?: { x: number[]; y: number[]; color: string };
}

export const WaveformCanvas: React.FC<WaveformCanvasProps> = ({
  xAxis,
  xUnit,
  traces,
  yRange,
  height = 170,
  dark = false,
  samplePoints,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [width, setWidth] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => setWidth(canvas.clientWidth));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !width || xAxis.length < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const padL = 42;
    const padR = 14;
    const padT = 14;
    const padB = 24;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    // Determine Y scale
    let minY = yRange ? yRange[0] : -1.5;
    let maxY = yRange ? yRange[1] : 1.5;
    if (!yRange) {
      let peak = 0.5;
      for (const tr of traces) {
        for (const v of tr.data) {
          if (Math.abs(v) > peak) peak = Math.abs(v);
        }
      }
      minY = -peak * 1.15;
      maxY = peak * 1.15;
    }

    const xMin = xAxis[0];
    const xMax = xAxis[xAxis.length - 1];
    const mapX = (xVal: number) =>
      padL + ((xVal - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
    const mapY = (yVal: number) =>
      padT + (1 - (yVal - minY) / Math.max(1e-6, maxY - minY)) * plotH;

    // Gridlines
    ctx.strokeStyle = dark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const yy = padT + (g / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(width - padR, yy);
      ctx.stroke();
    }

    // Zero baseline
    if (minY < 0 && maxY > 0) {
      const y0 = mapY(0);
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.22)';
      ctx.beginPath();
      ctx.moveTo(padL, y0);
      ctx.lineTo(width - padR, y0);
      ctx.stroke();
    }

    // Traces
    for (const tr of traces) {
      if (tr.data.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = tr.dashed ? 1.5 : 1.85;
      if (tr.dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      const n = Math.min(tr.data.length, xAxis.length);
      for (let i = 0; i < n; i++) {
        const px = mapX(xAxis[i]);
        const py = Math.max(padT, Math.min(padT + plotH, mapY(tr.data[i])));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Optional discrete sample stems
    if (samplePoints) {
      ctx.fillStyle = samplePoints.color;
      ctx.strokeStyle = samplePoints.color;
      ctx.lineWidth = 1.2;
      const y0 = mapY(0);
      for (let i = 0; i < samplePoints.x.length; i++) {
        const px = mapX(samplePoints.x[i]);
        const py = mapY(samplePoints.y[i]);
        ctx.beginPath();
        ctx.moveTo(px, y0);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Axis labels
    ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    const precision = Math.max(1, Math.min(4, Math.ceil(-Math.log10(maxY - minY)) + 1));
    ctx.fillText(maxY.toFixed(precision), padL - 6, padT + 8);
    ctx.fillText(minY.toFixed(precision), padL - 6, padT + plotH);

    ctx.textAlign = 'left';
    ctx.fillText(`${xMin.toFixed(1)} ${xUnit}`, padL, height - 6);
    ctx.textAlign = 'right';
    ctx.fillText(`${xMax.toFixed(2)} ${xUnit}`, width - padR, height - 6);
  }, [xAxis, xUnit, traces, yRange, height, dark, samplePoints, width]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className="w-full block rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
    />
  );
};
