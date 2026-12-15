import React from 'react';
import { Compass, Settings } from 'lucide-react';
import { TopSection, useCommStore } from '../store/useCommStore';

export const TopNavBar: React.FC = () => {
  const activeSection = useCommStore((s) => s.activeSection);
  const setActiveSection = useCommStore((s) => s.setActiveSection);
  const followSignalActive = useCommStore((s) => s.followSignalActive);
  const startFollowSignal = useCommStore((s) => s.startFollowSignal);
  const stopFollowSignal = useCommStore((s) => s.stopFollowSignal);

  const navItems: Array<{ id: TopSection; label: string }> = [
    { id: 'world', label: 'Explore World' },
    { id: 'chapters', label: 'Course Chapters' },
    { id: 'experiments', label: 'Experiments' },
    { id: 'compare', label: 'Compare Systems' },
    { id: 'lab', label: 'Engineering Lab' },
  ];

  const handleFollowClick = () => {
    if (followSignalActive) {
      stopFollowSignal();
    } else {
      startFollowSignal();
    }
  };

  return (
    <header className="h-13 w-full px-5 flex items-center justify-between gap-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 z-30 shrink-0">
      {/* Zone 1: Single text element wordmark */}
      <button
        onClick={() => setActiveSection('world')}
        className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
      >
        CommWorld
      </button>

      {/* Zone 2: 5 clean single-line text navigation links */}
      <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
        {navItems.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-sky-600 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Follow My Signal primary CTA + compact Settings icon */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={handleFollowClick}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            followSignalActive
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-sky-600 hover:bg-sky-700 text-white'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>{followSignalActive ? 'Following Signal' : 'Follow My Signal'}</span>
        </button>
        <button
          onClick={() => setActiveSection(activeSection === 'settings' ? 'world' : 'settings')}
          aria-label="Settings"
          title="Simulation & Graphics Settings"
          className={`p-2 rounded-lg border transition-colors cursor-pointer ${
            activeSection === 'settings'
              ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
