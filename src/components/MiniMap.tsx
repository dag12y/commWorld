import React from 'react';
import { DistrictId } from '../engine/types';
import { useCommStore } from '../store/useCommStore';

const DISTRICT_MARKERS: Array<{ id: DistrictId; label: string; x: number; z: number; color: string }> = [
  { id: 'radio_station', label: 'Station', x: -26, z: -18, color: '#ef4444' },
  { id: 'neighborhood', label: 'Homes', x: 10, z: -20, color: '#3b82f6' },
  { id: 'park', label: 'Park', x: -4, z: 20, color: '#10b981' },
  { id: 'mountain', label: 'Mountain', x: 44, z: -10, color: '#64748b' },
  { id: 'digital_district', label: 'Cellular', x: -34, z: 28, color: '#8b5cf6' },
  { id: 'satellite_station', label: 'Sat Dish', x: 34, z: 34, color: '#f59e0b' },
  { id: 'engineering_lab', label: 'Lab', x: -16, z: 6, color: '#0ea5e9' },
];

export const MiniMap: React.FC = () => {
  const receivers = useCommStore((s) => s.receivers);
  const selectedRxId = useCommStore((s) => s.selectedRxId);
  const focusDistrict = useCommStore((s) => s.focusDistrict);
  const selectObject = useCommStore((s) => s.selectObject);

  const toPct = (v: number) => `${((v + 65) / 130) * 100}%`;

  return (
    <div className="pointer-events-auto w-44 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-sm p-2.5">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
          Signal Valley Map
        </span>
        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
          6.5 × 6.5 km
        </span>
      </div>
      <div className="relative w-full h-32 rounded-lg bg-emerald-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden">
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
            <span className="block text-[9px] font-medium text-slate-700 dark:text-slate-300 leading-none mt-0.5 whitespace-nowrap">
              {d.label}
            </span>
          </button>
        ))}

        {receivers.map((rx) => {
          const isSel = rx.id === selectedRxId;
          return (
            <button
              key={rx.id}
              title={rx.name}
              onClick={() => selectObject(rx.id)}
              style={{ left: toPct(rx.position.x), top: toPct(rx.position.z) }}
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
