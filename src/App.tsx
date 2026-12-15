import { useEffect, type ReactNode } from 'react';
import { Maximize2, Pause, Play, Square } from 'lucide-react';
import { commAudioEngine } from './audio/CommAudioEngine';
import { DeviceInspector } from './components/DeviceInspector';
import { EngineeringDrawer } from './components/EngineeringDrawer';
import { FollowSignalNavigator } from './components/FollowSignalNavigator';
import { InstrumentZoomModal } from './components/InstrumentZoomModal';
import { LeftToolbar } from './components/LeftToolbar';
import { MiniMap } from './components/MiniMap';
import { SectionModalHost } from './components/Overlays';
import { StudioMicRecorder } from './components/StudioMicRecorder';
import { TopNavBar } from './components/TopNavBar';
import { computeFSPLdB, WORLD_UNIT_TO_KM } from './engine/channel';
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

export default function App({ courseBar }: { courseBar?: ReactNode }) {
  const simMode = useCommStore((s) => s.simMode);
  const setSimMode = useCommStore((s) => s.setSimMode);
  const zenMode = useCommStore((s) => s.zenMode);
  const setZenMode = useCommStore((s) => s.setZenMode);
  const activeTool = useCommStore((s) => s.activeTool);
  const measurePoints = useCommStore((s) => s.measurePoints);
  const clearMeasurePoints = useCommStore((s) => s.clearMeasurePoints);

  const transmitters = useCommStore((s) => s.transmitters);
  const receivers = useCommStore((s) => s.receivers);
  const selectedTxId = useCommStore((s) => s.selectedTxId);
  const selectedRxId = useCommStore((s) => s.selectedRxId);
  const selectedObjectId = useCommStore((s) => s.selectedObjectId);
  const activeRoom = useCommStore((s) => s.activeRoom);
  const enterRoom = useCommStore((s) => s.enterRoom);
  const exitBuilding = useCommStore((s) => s.exitBuilding);
  const followSignalActive = useCommStore((s) => s.followSignalActive);

  const audioSource = useCommStore((s) => s.audioSource);
  const signalSession = useCommStore((s) => s.signalSession);
  const playbackTrack = useCommStore((s) => s.playbackTrack);
  const setPlaybackTrack = useCommStore((s) => s.setPlaybackTrack);
  const playbackPlaying = useCommStore((s) => s.playbackPlaying);
  const setPlaybackPlaying = useCommStore((s) => s.setPlaybackPlaying);
  const playbackLoop = useCommStore((s) => s.playbackLoop);

  const rx = receivers.find((r) => r.id === selectedRxId) ?? receivers[0];

  // Keep Web Audio output volume & live DSP buffer synchronized
  useEffect(() => {
    commAudioEngine.setVolume(rx.volume, rx.muted);
  }, [rx.volume, rx.muted]);

  // Restart recovered buffer automatically when user changes DSP params during active loop playback
  useEffect(() => {
    if (!playbackPlaying || playbackTrack !== 'recovered') return;
    commAudioEngine.playBuffer(
      signalSession.reconstructedAudio,
      signalSession.processingSampleRate,
      commAudioEngine.getPlaybackPositionSec(),
      playbackLoop,
      () => setPlaybackPlaying(false)
    );
  }, [signalSession, playbackPlaying, playbackTrack, playbackLoop, setPlaybackPlaying]);

  // Keyboard shortcuts (H = toggle HUD, Escape = close modal / exit room)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setZenMode(!useCommStore.getState().zenMode);
      } else if (e.key === 'Escape') {
        const st = useCommStore.getState();
        if (st.instrumentZoomType !== 'none') {
          st.setInstrumentZoomType('none');
        } else if (st.studioRecorderOpen) {
          st.setStudioRecorderOpen(false);
        } else if (st.activeSection !== 'world') {
          st.setActiveSection('world');
        } else if (st.followSignalActive) {
          st.stopFollowSignal();
        } else if (st.rxXrayOpen) {
          st.closeReceiverXray();
        } else if (st.activeRoom !== 'outside') {
          st.exitBuilding();
        }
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

  const enterableSelection: Record<
    string,
    { room: Parameters<typeof enterRoom>[0]; label: string }
  > = {
    'tx-radio': { room: 'studio_booth', label: 'Enter Radio Station' },
    'tx-amateur': { room: 'amateur_station', label: 'Enter Amateur Shack' },
    'tx-tv': { room: 'tv_studio', label: 'Enter TV Studio' },
    'tx-lab-dsb': { room: 'eng_lab', label: 'Enter Engineering Lab' },
    engineering_lab: { room: 'eng_lab', label: 'Enter Engineering Lab' },
    'rx-home': { room: 'living_room', label: 'Enter Living Room' },
    'rx-tv': { room: 'living_room', label: 'Enter Living Room' },
  };
  const enterPrompt = activeRoom === 'outside' ? enterableSelection[selectedObjectId] : undefined;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  const toggleMiniPlayer = () => {
    if (playbackPlaying) {
      commAudioEngine.pause();
      setPlaybackPlaying(false);
    } else {
      const buf =
        playbackTrack === 'original'
          ? signalSession.rawTrimmedSamples
          : playbackTrack === 'conditioned'
            ? signalSession.conditionedMessage
            : signalSession.reconstructedAudio;
      commAudioEngine.setVolume(rx.volume, rx.muted);
      commAudioEngine.playBuffer(
        buf,
        signalSession.processingSampleRate,
        0,
        playbackLoop,
        () => setPlaybackPlaying(false)
      );
      setPlaybackPlaying(true);
    }
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      {courseBar}
      <TopNavBar />

      <main className="relative flex-1 w-full overflow-hidden">
        {/* Stable 3D WebGL Viewport */}
        <SignalValleyCanvas />

        {/* Floating Non-Obstructing HUD */}
        {!zenMode && (
          <div className="pointer-events-none absolute inset-0 p-3">
            {/* Top Row: Left Rail + Mode Bar + Follow My Signal + Right Inspector */}
            <div className="flex items-start justify-between gap-3">
              {/* Left Rail & Mode Bar & Guided Journey */}
              <div className="flex min-w-0 items-start gap-2.5">
                <LeftToolbar />

                <div className="flex min-w-0 flex-col gap-2">
                  {/* Simulation Modes & Compact Session Audio Mini-Player */}
                  <div className="flex flex-wrap items-center gap-2">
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

                    {/* Persistent Compact Session Audio Mini-Player */}
                    <div className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-sm text-xs">
                      <button
                        onClick={toggleMiniPlayer}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
                      >
                        {playbackPlaying ? (
                          <Pause className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                        <span>{playbackPlaying ? 'Pause' : 'Listen'}</span>
                      </button>
                      {playbackPlaying && (
                        <button
                          onClick={() => {
                            commAudioEngine.stop();
                            setPlaybackPlaying(false);
                          }}
                          title="Stop audio"
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Square className="w-3 h-3" />
                        </button>
                      )}
                      <select
                        aria-label="Audio track comparison"
                        value={playbackTrack}
                        onChange={(e) =>
                          setPlaybackTrack(
                            e.target.value as 'original' | 'conditioned' | 'recovered'
                          )
                        }
                        className="text-[11px] bg-transparent font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <option value="recovered">Recovered</option>
                        <option value="original">Original</option>
                        <option value="conditioned">Conditioned</option>
                      </select>
                      <span className="hidden lg:inline text-[11px] text-slate-500 truncate max-w-[140px]">
                        {audioSource.label}
                      </span>
                    </div>

                    {activeRoom !== 'outside' ? (
                      <button
                        onClick={exitBuilding}
                        className="pointer-events-auto px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold shadow-sm cursor-pointer"
                      >
                        Exit Room
                      </button>
                    ) : (
                      enterPrompt && (
                        <button
                          onClick={() => enterRoom(enterPrompt.room)}
                          className="pointer-events-auto px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
                        >
                          {enterPrompt.label}
                        </button>
                      )
                    )}
                  </div>

                  {/* Follow My Signal 10-Stage Interactive Navigator */}
                  {followSignalActive && <FollowSignalNavigator />}

                  {/* Active Tool Context Helper */}
                  {activeTool === 'move_receiver' && (
                    <div className="pointer-events-auto px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium shadow-sm max-w-xs">
                      Drag a movable receiver (Park Radio, Rural Radio, Amateur RX, or Two-Way RX) or click ground to reposition it.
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
            <div className="absolute inset-x-3 bottom-3 flex items-end gap-3">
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

        {/* Modal Workspaces */}
        <SectionModalHost />
        <StudioMicRecorder />
        <InstrumentZoomModal />
      </main>
    </div>
  );
}
