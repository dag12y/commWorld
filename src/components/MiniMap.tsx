import React from 'react';
import { DistrictId } from '../engine/types';
import { useCommStore } from '../store/useCommStore';

const DISTRICT_MARKERS: Array<{ id: DistrictId; label: string; x: number; z: number; color: string }> = [
  { id: 'radio_station', label: 'AM/FM', x: -26, z: -18, color: '#ef4444' },
  { id: 'neighborhood', label: 'Homes/TV', x: 10, z: -20, color: '#3b82f6' },
  { id: 'park', label: 'Park', x: -4, z: 20, color: '#10b981' },
  { id: 'mountain', label: 'Mountain', x: 44, z: -10, color: '#64748b' },
  { id: 'amateur_station', label: 'Amateur', x: -34, z: 26, color: '#8b5cf6' },
  { id: 'tv_station', label: 'TV Studio', x: 32, z: 24, color: '#f59e0b' },
  { id: 'twoway_zone', label: 'Two-Way', x: -14, z: 24, color: '#ec4899' },
  { id: 'engineering_lab', label: 'Lab', x: -16, z: 6, color: '#0ea5e9' },
];

export const MiniMap: React.FC = () => {
  const transmitters = useCommStore((s) => s.transmitters);
  const receivers = useCommStore((s) => s.receivers);
  const selectedTxId = useCommStore((s) => s.selectedTxId);
  const selectedRxId = useCommStore((s) => s.selectedRxId);
  const focusDistrict = useCommStore((s) => s.focusDistrict);
  const selectObject = useCommStore((s) => s.selectObject);

  const tx = transmitters.find((t) => t.id === selectedTxId) ?? transmitters[0];
  const rx = receivers.find((r) => r.id === selectedRxId) ?? receivers[0];

  const toNorm = (v: number) => ((v + 65) / 130) * 100;
  const toPct = (v: number) => `${toNorm(v)}%`;

  return (
    <div className="pointer-events-auto w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-2.5">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
          Signal Valley Map
        </span>
        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
          6.5 × 6.5 km
        </span>
      </div>
      <div className="relative w-full h-32 rounded-lg bg-emerald-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
          <line
            x1={toNorm(tx.position.x)}
            y1={toNorm(tx.position.z)}
            x2={toNorm(rx.position.x)}
            y2={toNorm(rx.position.z)}
            stroke="#0284c7"
            strokeWidth="1.4"
            strokeDasharray="3 2"
            opacity="0.8"
          />
        </svg>

        {DISTRICT_MARKERS.map((d) => (
          <button
            key={d.id}
            title={`Fly to ${d.label}`}
            onClick={() => focusDistrict(d.id)}
            style={{ left: toPct(d.x), top: toPct(d.z) }}
            className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer"
          >
            <span
              className="block w-2.5 h-2.5 rounded-sm border border-white dark:border-slate-900 shadow-sm"
              style={{ backgroundColor: d.color }}
            />
            <span className="block text-[8px] font-medium text-slate-700 dark:text-slate-300 leading-none mt-0.5 whitespace-nowrap">
              {d.label}
            </span>
          </button>
        ))}

        {receivers.map((r) => {
          const isSel = r.id === selectedRxId;
          return (
            <button
              key={r.id}
              title={r.name}
              onClick={() => selectObject(r.id)}
              style={{ left: toPct(r.position.x), top: toPct(r.position.z) }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer ${
                isSel
                  ? 'w-3 h-3 bg-sky-500 ring-2 ring-sky-300'
                  : 'w-1.5 h-1.5 bg-slate-600 dark:bg-slate-300'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};
