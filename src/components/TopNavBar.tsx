import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { commAudioEngine } from '../audio/CommAudioEngine';
import { TopSection, useCommStore } from '../store/useCommStore';

export const TopNavBar: React.FC = () => {
  const activeSection = useCommStore((s) => s.activeSection);
  const setActiveSection = useCommStore((s) => s.setActiveSection);
  const audioPlaying = useCommStore((s) => s.audioPlaying);
  const setAudioPlaying = useCommStore((s) => s.setAudioPlaying);
  const transmitters = useCommStore((s) => s.transmitters);
  const selectedTxId = useCommStore((s) => s.selectedTxId);

  const navItems: Array<{ id: TopSection; label: string }> = [
    { id: 'world', label: 'Explore' },
    { id: 'experiments', label: 'Experiments' },
    { id: 'lab', label: 'Engineering Lab' },
    { id: 'guide', label: 'Learning Guide' },
    { id: 'settings', label: 'Settings' },
  ];

  const handleToggleAudio = () => {
    const tx = transmitters.find((t) => t.id === selectedTxId) ?? transmitters[0];
    if (audioPlaying) {
      commAudioEngine.stop();
      setAudioPlaying(false);
    } else {
      commAudioEngine.start(tx);
      setAudioPlaying(true);
    }
  };

  return (
    <header className="h-13 w-full px-5 flex items-center justify-between gap-8 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 z-30 shrink-0">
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

      {/* Zone 3: 1 primary action */}
      <div className="flex items-center shrink-0">
        <button
          onClick={handleToggleAudio}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            audioPlaying
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-sky-600 hover:bg-sky-700 text-white'
          }`}
        >
          {audioPlaying ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span>{audioPlaying ? 'Audio On' : 'Play Audio'}</span>
        </button>
      </div>
    </header>
  );
};
