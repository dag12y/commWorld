import React from 'react';
import {
  Compass,
  Eye,
  Layers,
  MousePointer,
  Move,
  Radio,
  RotateCcw,
  Ruler,
} from 'lucide-react';
import { ToolbarTool, useCommStore } from '../store/useCommStore';

export const LeftToolbar: React.FC = () => {
  const activeTool = useCommStore((s) => s.activeTool);
  const setActiveTool = useCommStore((s) => s.setActiveTool);
  const signalViz = useCommStore((s) => s.signalViz);
  const simMode = useCommStore((s) => s.simMode);
  const setSimMode = useCommStore((s) => s.setSimMode);
  const resetCamera = useCommStore((s) => s.resetCamera);
  const setInspectorOpen = useCommStore((s) => s.setInspectorOpen);

  const tools: Array<{
    id: ToolbarTool | 'reset';
    label: string;
    icon: React.ReactNode;
    isActive?: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'select',
      label: 'Select Object',
      icon: <MousePointer className="w-4 h-4" />,
      isActive: activeTool === 'select',
      onClick: () => setActiveTool('select'),
    },
    {
      id: 'navigate',
      label: 'Navigate World (Orbit / Pan)',
      icon: <Compass className="w-4 h-4" />,
      isActive: activeTool === 'navigate',
      onClick: () => setActiveTool('navigate'),
    },
    {
      id: 'move_receiver',
      label: 'Move Receiver (Drag or Click Ground)',
      icon: <Move className="w-4 h-4" />,
      isActive: activeTool === 'move_receiver',
      onClick: () => setActiveTool('move_receiver'),
    },
    {
      id: 'signal_vision',
      label: 'Toggle Signal Wave Visualization',
      icon: <Radio className="w-4 h-4" />,
      isActive: signalViz.visible,
      onClick: () => setActiveTool('signal_vision'),
    },
    {
      id: 'coverage_map',
      label: 'Toggle RF Coverage Heatmap',
      icon: <Layers className="w-4 h-4" />,
      isActive: signalViz.showCoverageHeatmap,
      onClick: () => setActiveTool('coverage_map'),
    },
    {
      id: 'measure',
      label: 'Measure Physical Distance & FSPL',
      icon: <Ruler className="w-4 h-4" />,
      isActive: activeTool === 'measure',
      onClick: () => setActiveTool('measure'),
    },
    {
      id: 'inspect',
      label: 'X-Ray Cutaway & Device Inspector',
      icon: <Eye className="w-4 h-4" />,
      isActive: simMode === 'xray',
      onClick: () => {
        setSimMode(simMode === 'xray' ? 'explore' : 'xray');
        setInspectorOpen(true);
      },
    },
    {
      id: 'reset',
      label: 'Reset Camera Overview',
      icon: <RotateCcw className="w-4 h-4" />,
      isActive: false,
      onClick: () => resetCamera(),
    },
  ];

  return (
    <aside
      aria-label="World tools"
      className="pointer-events-auto flex flex-col gap-1 p-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-sm"
    >
      {tools.map((t) => (
        <button
          key={t.id}
          title={t.label}
          aria-label={t.label}
          onClick={t.onClick}
          className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            t.isActive
              ? 'bg-sky-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {t.icon}
        </button>
      ))}
    </aside>
  );
};
