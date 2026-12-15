import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { WaveformCanvas, type SignalTrace } from '../charts/WaveformCanvas';

export const PRIMARY = '#60f2d0';
export const SECONDARY = '#fcb673';
export const TERTIARY = '#a9a4ff';

export function Slider({ label, value, min, max, step, unit = '', onChange }: {
  label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (value: number) => void;
}) {
  return <label className="course-slider">
    <span>{label}<output>{value}{unit}</output></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(event.currentTarget.valueAsNumber)} />
  </label>;
}

export function Choices<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void;
}) {
  return <fieldset className="course-choices">
    <legend>{label}</legend>
    <div>{options.map(([id, name]) => <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>)}</div>
  </fieldset>;
}

export function Plot({ title, unit, axis, traces, limits, points }: {
  title: string; unit: string; axis: number[]; traces: SignalTrace[]; limits?: [number, number];
  points?: { x: number[]; y: number[]; color: string };
}) {
  return <figure className="course-plot" aria-label={title}>
    <figcaption>{title}</figcaption>
    <WaveformCanvas xAxis={axis} xUnit={unit} traces={traces} yRange={limits} samplePoints={points} height={188} dark />
    {traces.length > 0 && <div className="course-legend">{traces.map(({ label, color }) =>
      <span key={label}><i style={{ backgroundColor: color }} />{label}</span>,
    )}</div>}
  </figure>;
}

export function LabGrid({ controls, children }: { controls: ReactNode; children: ReactNode }) {
  return <div className="course-lab-grid"><div className="course-controls">{controls}</div><div className="course-results">{children}</div></div>;
}

export function Prediction({ question, answer }: { question: string; answer: string }) {
  return <details className="course-prediction">
    <summary>{question}</summary>
    <p>{answer}</p>
  </details>;
}

export function DrawArea({ label, draw, className }: {
  label: string; draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void; className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const layout = () => {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      draw(ctx, width, height);
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [draw]);
  return <canvas className={className ?? 'course-drawing'} role="img" aria-label={label} ref={ref} />;
}
