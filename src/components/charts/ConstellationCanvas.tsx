import React, { useEffect, useRef } from 'react';
import { ConstellationPoint } from '../../engine/types';

interface ConstellationCanvasProps {
  points: ConstellationPoint[];
  size?: number;
  dark?: boolean;
}

export const ConstellationCanvas: React.FC<ConstellationCanvasProps> = ({
  points,
  size = 210,
  dark = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const pad = 22;
    const span = size - pad * 2;
    const mapCoord = (v: number) => pad + ((v + 1.6) / 3.2) * span;

    // Axes
    ctx.strokeStyle = dark ? 'rgba(148,163,184,0.28)' : 'rgba(15,23,42,0.18)';
    ctx.lineWidth = 1;
    const mid = mapCoord(0);
    ctx.beginPath();
    ctx.moveTo(pad, mid);
    ctx.lineTo(size - pad, mid);
    ctx.moveTo(mid, pad);
    ctx.lineTo(mid, size - pad);
    ctx.stroke();

    // Unit circle reference
    ctx.strokeStyle = dark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.09)';
    ctx.beginPath();
    ctx.arc(mid, mid, span / 3.2, 0, Math.PI * 2);
    ctx.stroke();

    // Received noisy samples
    for (const pt of points) {
      ctx.fillStyle = pt.error ? 'rgba(239,68,68,0.75)' : 'rgba(14,165,233,0.65)';
      ctx.beginPath();
      ctx.arc(mapCoord(pt.i), mapCoord(-pt.q), 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ideal constellation targets
    const seen = new Set<string>();
    for (const pt of points) {
      const key = `${pt.idealI},${pt.idealQ}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const px = mapCoord(pt.idealI);
      const py = mapCoord(-pt.idealQ);
      ctx.strokeStyle = dark ? '#f8fafc' : '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.fillText('I (In-Phase)', size - 78, mid - 5);
    ctx.fillText('Q', mid + 5, pad + 8);
  }, [points, size, dark]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${size}px`, height: `${size}px` }}
      className="block rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0"
    />
  );
};
