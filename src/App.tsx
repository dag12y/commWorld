import { useEffect } from 'react';
import { Maximize2 } from 'lucide-react';
import { commAudioEngine } from './audio/CommAudioEngine';
import { DeviceInspector } from './components/DeviceInspector';
import { EngineeringDrawer } from './components/EngineeringDrawer';
import { LeftToolbar } from './components/LeftToolbar';
import { MiniMap } from './components/MiniMap';
import { SectionModalHost } from './components/Overlays';
import { TopNavBar } from './components/TopNavBar';
import { computeFSPLdB, evaluateLinkBudget, WORLD_UNIT_TO_KM } from './engine/channel';
import { SignalValleyCanvas } from './scene/SignalValleyCanvas';
import { SimMode, useCommStore } from './store/useCommStore';

const SIM_MODES: Array<{ id: SimMode; label: string }> = [
  { id: 'explore', label: 'Explore' },
  { id: 'engineer', label: 'Engineer' },
  { id: 'experiment', label: 'Experiment' },
  { id: 'xray', label: 'X-Ray' },
  { id: 'signal_vision', label: 'Signal Vision' },
  { id: 'analysis', label: 'Analysis' },
];

export default function App() {
  const simMode = useCommStore((s) => s.simMode);
  const setSimMode = useCommStore((s) => s.setSimMode);
  const zenMode = useCommStore((s) => s.zenMode);
  const setZenMode = useCommStore((s) => s.setZenMode);
  const activeTool = useCommStore((s) => s.activeTool);
  const measurePoints = useCommStore((s) => s.measurePoints);
  const clearMeasurePoints = useCommStore((s) => s.clearMeasurePoints);

  const audioPlaying = useCommStore((s) => s.audioPlaying);
  const audioListenMode = useCommStore((s) => s.audioListenMode);
  const transmitters = useCommStore((s) => s.transmitters);
  const receivers = useCommStore((s) => s.receivers);
  const selectedTxId = useCommStore((s) => s.selectedTxId);
  const selectedRxId = useCommStore((s) => s.selectedRxId);
  const channelEnv = useCommStore((s) => s.channelEnv);

  // Sync Web Audio DSP continuously (including moving car radio distance changes)
  useEffect(() => {
    commAudioEngine.setListenMode(audioListenMode);
    if (!audioPlaying) return;

    const syncNow = () => {
      const st = useCommStore.getState();
      const tx = st.transmitters.find((t) => t.id === st.selectedTxId) ?? st.transmitters[0];
      const rx = st.receivers.find((r) => r.id === st.selectedRxId) ?? st.receivers[0];
      const link = evaluateLinkBudget(tx, rx, st.channelEnv);
      commAudioEngine.syncWithSimulation(tx, link, rx.volume, rx.muted);
    };

    syncNow();
    const timer = window.setInterval(syncNow, 150);
    return () => window.clearInterval(timer);
  }, [audioPlaying, audioListenMode, transmitters, receivers, selectedTxId, selectedRxId, channelEnv]);

  // Keyboard shortcuts (H = toggle HUD, Escape = clear measure / close modal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setZenMode(!useCommStore.getState().zenMode);
      } else if (e.key === 'Escape') {
        useCommStore.getState().setActiveSection('world');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setZenMode]);

  const tx = transmitters.find((t) => t.id === selectedTxId) ?? transmitters[0];
  const [mA, mB] = measurePoints;
  const measuredDistUnits =
    mA && mB ? Math.hypot(mB.x - mA.x, mB.y - mA.y, mB.z - mA.z) : null;
  const measuredKm = measuredDistUnits !== null ? measuredDistUnits * WORLD_UNIT_TO_KM : null;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      <TopNavBar />

      <main className="relative flex-1 w-full overflow-hidden">
        {/* Stable 3D WebGL Viewport */}
        <SignalValleyCanvas />

        {/* Floating Non-Obstructing HUD */}
        {!zenMode && (
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
            {/* Top Row: Mode Switcher + Right Inspector */}
            <div className="flex items-start justify-between gap-3">
              {/* Left Rail & Mode Bar */}
              <div className="flex items-start gap-2.5">
                <LeftToolbar />

                <div className="flex flex-col gap-2">
                  {/* Simulation Modes */}
                  <div className="pointer-events-auto hidden sm:flex items-center gap-0.5 p-1 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-sm">
                    {SIM_MODES.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setSimMode(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          simMode === m.id
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                    <button
                      onClick={toggleFullscreen}
                      title="Toggle Fullscreen"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Active Tool Context Helper */}
                  {activeTool === 'move_receiver' && (
                    <div className="pointer-events-auto px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium shadow-sm max-w-xs">
                      Drag a movable receiver (Park Radio or Mobile Phone) or click anywhere on the ground to reposition it.
                    </div>
                  )}

                  {activeTool === 'measure' && (
                    <div className="pointer-events-auto px-3 py-2 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-sm text-xs space-y-1">
                      <div className="font-semibold">Distance & FSPL Ruler</div>
                      {measuredKm !== null ? (
                        <div className="font-mono text-[11px] space-y-0.5">
                          <div>
                            Distance: {measuredKm.toFixed(3)} km ({(measuredKm * 1000).toFixed(0)} m)
                          </div>
                          <div>
                            FSPL @ {tx.carrierFreqMHz} MHz: {computeFSPLdB(tx.carrierFreqMHz, measuredKm).toFixed(2)} dB
                          </div>
                          <button
                            onClick={clearMeasurePoints}
                            className="text-sky-600 font-sans font-semibold hover:underline cursor-pointer"
                          >
                            Clear Pins
                          </button>
                        </div>
                      ) : (
                        <div className="text-slate-500">
                          {mA ? 'Click second terrain point.' : 'Click two terrain points in Signal Valley.'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Contextual Inspector */}
              <DeviceInspector />
            </div>

            {/* Bottom Row: Minimap + Expandable Engineering Drawer */}
            <div className="flex items-end gap-3">
              <div className="hidden lg:block shrink-0">
                <MiniMap />
              </div>
              <div className="flex-1 min-w-0">
                <EngineeringDrawer />
              </div>
            </div>
          </div>
        )}

        {zenMode && <EngineeringDrawer />}

        {/* Modal Workspaces (Experiments, Engineering Lab, Learning Guide, Settings) */}
        <SectionModalHost />
      </main>
    </div>
  );
}
