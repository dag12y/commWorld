import { create } from 'zustand';
import { evaluateLinkBudget } from '../engine/channel';
import { GUIDED_EXPERIMENTS } from '../engine/experiments';
import { simulateAnalogWaveformChain } from '../engine/signals';
import { groundHeightAt } from '../engine/terrain';
import {
  ChannelEnvironmentConfig,
  DistrictId,
  LinkBudgetResult,
  ReceiverConfig,
  TransmitterConfig,
  Vec3,
} from '../engine/types';

export type SimMode =
  | 'explore'
  | 'engineer'
  | 'experiment'
  | 'xray'
  | 'signal_vision'
  | 'analysis';

export type ToolbarTool =
  | 'select'
  | 'navigate'
  | 'move_receiver'
  | 'signal_vision'
  | 'coverage_map'
  | 'measure'
  | 'inspect';

export type TopSection = 'world' | 'experiments' | 'lab' | 'guide' | 'settings';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface SignalVizConfig {
  visible: boolean;
  intensity: number;
  speed: number;
  showRadiationPattern: boolean;
  showCoverageHeatmap: boolean;
  showLosRay: boolean;
}

export interface SamplingLabConfig {
  signalFreqHz: number;
  sampleRateHz: number;
  quantizationBits: number;
}

export interface CommStoreState {
  // World simulation entities
  transmitters: TransmitterConfig[];
  receivers: ReceiverConfig[];
  channelEnv: ChannelEnvironmentConfig;

  // Selection & camera focus
  selectedObjectId: string;
  selectedTxId: string;
  selectedRxId: string;
  cameraPresetRequest: {
    id: string;
    position: [number, number, number];
    target: [number, number, number];
    nonce: number;
  } | null;

  // Modes & navigation
  simMode: SimMode;
  activeTool: ToolbarTool;
  activeSection: TopSection;
  drawerExpanded: boolean;
  drawerHeightPx: number;
  drawerTab: 'waveforms' | 'spectrum' | 'sampling' | 'digital' | 'circuits' | 'equations';
  inspectorOpen: boolean;
  zenMode: boolean;

  // Visual settings
  theme: 'light' | 'dark';
  graphicsQuality: GraphicsQuality;
  signalViz: SignalVizConfig;

  // Audio state
  audioPlaying: boolean;
  audioListenMode: 'recovered' | 'transmitted';
  customAudioBuffer: number[] | undefined;
  audioStatusMessage: string | null;

  // Distance measurement tool
  measurePoints: [Vec3 | null, Vec3 | null];

  // Sampling lab state
  samplingConfig: SamplingLabConfig;

  // Guided experiments state
  activeExperimentId: string;
  completedExperiments: string[];

  // Actions
  setTheme: (theme: 'light' | 'dark') => void;
  setGraphicsQuality: (q: GraphicsQuality) => void;
  setSimMode: (mode: SimMode) => void;
  setActiveTool: (tool: ToolbarTool) => void;
  setActiveSection: (section: TopSection) => void;
  setDrawerExpanded: (expanded: boolean) => void;
  setDrawerHeightPx: (h: number) => void;
  setDrawerTab: (tab: CommStoreState['drawerTab']) => void;
  setInspectorOpen: (open: boolean) => void;
  setZenMode: (zen: boolean) => void;

  selectObject: (objectId: string) => void;
  focusDistrict: (district: DistrictId) => void;
  resetCamera: () => void;

  updateTransmitter: (txId: string, patch: Partial<TransmitterConfig>) => void;
  updateReceiver: (rxId: string, patch: Partial<ReceiverConfig>) => void;
  moveReceiverPosition: (rxId: string, pos: Vec3) => void;
  updateChannelEnv: (patch: Partial<ChannelEnvironmentConfig>) => void;
  updateSignalViz: (patch: Partial<SignalVizConfig>) => void;
  updateSamplingConfig: (patch: Partial<SamplingLabConfig>) => void;

  setAudioPlaying: (playing: boolean) => void;
  setAudioListenMode: (mode: 'recovered' | 'transmitted') => void;
  setCustomAudioBuffer: (buf: number[] | undefined) => void;
  setAudioStatusMessage: (msg: string | null) => void;

  addMeasurePoint: (pt: Vec3) => void;
  clearMeasurePoints: () => void;

  setActiveExperiment: (expId: string) => void;
  applyExperimentPreset: (expId: string) => void;
  markExperimentCompleted: (expId: string) => void;
}

const INITIAL_TRANSMITTERS: TransmitterConfig[] = [
  {
    id: 'tx-radio',
    name: 'Signal Valley Broadcast Station',
    district: 'radio_station',
    kind: 'broadcast',
    position: { x: -26, y: groundHeightAt(-26, -18), z: -18 },
    antennaHeightM: 36,
    enabled: true,
    carrierFreqMHz: 98.5,
    powerWatts: 120,
    antennaGainDBi: 4.0,
    modulation: 'FM',
    digitalModulation: 'QPSK',
    isDigital: false,
    modulationIndex: 0.75,
    fmDeviationKHz: 25,
    pmSensitivityRad: 1.5,
    messageFreqHz: 500,
    messageAmplitude: 1.0,
    messageSource: 'voice_demo',
    directional: false,
    azimuthDeg: 0,
    beamwidthDeg: 360,
    bitRateKbps: 64,
    bitSequence: '1011010011010010',
  },
  {
    id: 'tx-cell',
    name: 'Digital District Cellular Tower',
    district: 'digital_district',
    kind: 'cellular',
    position: { x: -34, y: groundHeightAt(-34, 28), z: 28 },
    antennaHeightM: 28,
    enabled: true,
    carrierFreqMHz: 1850,
    powerWatts: 25,
    antennaGainDBi: 8.0,
    modulation: 'FM',
    digitalModulation: 'QPSK',
    isDigital: true,
    modulationIndex: 0.8,
    fmDeviationKHz: 20,
    pmSensitivityRad: 1.2,
    messageFreqHz: 1000,
    messageAmplitude: 1.0,
    messageSource: 'sine',
    directional: false,
    azimuthDeg: 0,
    beamwidthDeg: 360,
    bitRateKbps: 128,
    bitSequence: '1101001010110110',
  },
  {
    id: 'tx-sat',
    name: 'Satellite Ground Uplink Dish',
    district: 'satellite_station',
    kind: 'satellite',
    position: { x: 34, y: groundHeightAt(34, 34), z: 34 },
    antennaHeightM: 12,
    enabled: true,
    carrierFreqMHz: 1420,
    powerWatts: 60,
    antennaGainDBi: 18.0,
    modulation: 'PM',
    digitalModulation: 'BPSK',
    isDigital: true,
    modulationIndex: 0.8,
    fmDeviationKHz: 30,
    pmSensitivityRad: 1.4,
    messageFreqHz: 1200,
    messageAmplitude: 1.0,
    messageSource: 'sine',
    directional: true,
    azimuthDeg: -135,
    beamwidthDeg: 32,
    bitRateKbps: 256,
    bitSequence: '1010110011100101',
  },
];

const INITIAL_RECEIVERS: ReceiverConfig[] = [
  {
    id: 'rx-park',
    name: 'Community Park Portable Radio',
    district: 'park',
    kind: 'portable_radio',
    position: { x: -4, y: groundHeightAt(-4, 20), z: 20 },
    antennaHeightM: 1.5,
    tunedFreqMHz: 98.5,
    antennaGainDBi: 0,
    bandwidthKHz: 180,
    noiseFigureDB: 5,
    amDetector: 'envelope',
    movable: true,
    volume: 0.65,
    muted: false,
    labelShort: 'Park Radio',
  },
  {
    id: 'rx-home',
    name: 'Maple Street Home Receiver',
    district: 'neighborhood',
    kind: 'home_radio',
    position: { x: 10, y: groundHeightAt(10, -22), z: -22 },
    antennaHeightM: 6.0,
    tunedFreqMHz: 98.5,
    antennaGainDBi: 2.5,
    bandwidthKHz: 180,
    noiseFigureDB: 4.5,
    amDetector: 'envelope',
    movable: false,
    volume: 0.6,
    muted: false,
    labelShort: 'Home Radio',
  },
  {
    id: 'rx-car',
    name: 'Valley Cruiser Car Radio',
    district: 'neighborhood',
    kind: 'car_radio',
    position: { x: 2, y: groundHeightAt(2, 0), z: 0 },
    antennaHeightM: 1.8,
    tunedFreqMHz: 98.5,
    antennaGainDBi: 1.0,
    bandwidthKHz: 180,
    noiseFigureDB: 5.5,
    amDetector: 'envelope',
    movable: false,
    volume: 0.55,
    muted: false,
    labelShort: 'Car Radio',
  },
  {
    id: 'rx-mountain',
    name: 'Mountain Cabin Remote Receiver',
    district: 'mountain',
    kind: 'rural_radio',
    position: { x: 43, y: groundHeightAt(43, -10), z: -10 },
    antennaHeightM: 4.0,
    tunedFreqMHz: 98.5,
    antennaGainDBi: 2.0,
    bandwidthKHz: 180,
    noiseFigureDB: 5.0,
    amDetector: 'envelope',
    movable: true,
    volume: 0.65,
    muted: false,
    labelShort: 'Rural Radio',
  },
  {
    id: 'rx-mobile',
    name: 'Digital District Mobile Handset',
    district: 'digital_district',
    kind: 'mobile_phone',
    position: { x: -24, y: groundHeightAt(-24, 24), z: 24 },
    antennaHeightM: 1.5,
    tunedFreqMHz: 1850,
    antennaGainDBi: 0,
    bandwidthKHz: 350,
    noiseFigureDB: 6,
    amDetector: 'synchronous',
    movable: true,
    volume: 0.5,
    muted: false,
    labelShort: 'Mobile Phone',
  },
  {
    id: 'rx-sat-dish',
    name: 'Telemetry Relay Dish',
    district: 'satellite_station',
    kind: 'ground_dish',
    position: { x: 20, y: groundHeightAt(20, 32), z: 32 },
    antennaHeightM: 5.0,
    tunedFreqMHz: 1420,
    antennaGainDBi: 14,
    bandwidthKHz: 400,
    noiseFigureDB: 3.0,
    amDetector: 'synchronous',
    movable: false,
    volume: 0.5,
    muted: false,
    labelShort: 'Sat Dish',
  },
];

export const DISTRICT_CAMERA_PRESETS: Record<
  DistrictId | 'overview',
  { position: [number, number, number]; target: [number, number, number]; label: string }
> = {
  overview: { position: [56, 48, 62], target: [0, 2, 2], label: 'Signal Valley Overview' },
  radio_station: { position: [-4, 18, 2], target: [-26, 4, -18], label: 'Radio Station' },
  neighborhood: { position: [28, 22, -2], target: [10, 3, -18], label: 'Neighborhood' },
  park: { position: [14, 15, 36], target: [-4, 2, 20], label: 'Community Park' },
  mountain: { position: [72, 28, 14], target: [45, 5, -12], label: 'Mountain & Rural' },
  digital_district: { position: [-14, 19, 44], target: [-34, 4, 27], label: 'Digital District' },
  satellite_station: { position: [54, 24, 54], target: [30, 5, 33], label: 'Satellite Station' },
  engineering_lab: { position: [2, 16, 22], target: [-16, 3, 6], label: 'Engineering Lab' },
};

function loadCompletedExperiments(): string[] {
  try {
    const raw = localStorage.getItem('commworld_completed_exps');
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export const useCommStore = create<CommStoreState>((set, get) => ({
  transmitters: INITIAL_TRANSMITTERS,
  receivers: INITIAL_RECEIVERS,
  channelEnv: {
    extraNoiseDB: 0,
    obstaclesEnabled: true,
    multipathEnabled: false,
    temperatureK: 290,
  },

  selectedObjectId: 'tx-radio',
  selectedTxId: 'tx-radio',
  selectedRxId: 'rx-park',
  cameraPresetRequest: null,

  simMode: 'explore',
  activeTool: 'select',
  activeSection: 'world',
  drawerExpanded: false,
  drawerHeightPx: 300,
  drawerTab: 'waveforms',
  inspectorOpen: true,
  zenMode: false,

  theme: 'light',
  graphicsQuality: 'high',
  signalViz: {
    visible: true,
    intensity: 0.85,
    speed: 1.0,
    showRadiationPattern: false,
    showCoverageHeatmap: false,
    showLosRay: true,
  },

  audioPlaying: false,
  audioListenMode: 'recovered',
  customAudioBuffer: undefined,
  audioStatusMessage: null,

  measurePoints: [null, null],

  samplingConfig: {
    signalFreqHz: 200,
    sampleRateHz: 1000,
    quantizationBits: 6,
  },

  activeExperimentId: GUIDED_EXPERIMENTS[0].id,
  completedExperiments: loadCompletedExperiments(),

  setTheme: (theme) => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    set({ theme });
  },

  setGraphicsQuality: (graphicsQuality) => set({ graphicsQuality }),

  setSimMode: (simMode) => {
    set((state) => ({
      simMode,
      signalViz: {
        ...state.signalViz,
        visible: simMode === 'signal_vision' ? true : state.signalViz.visible,
        showRadiationPattern:
          simMode === 'signal_vision' ? true : state.signalViz.showRadiationPattern,
      },
      drawerExpanded: simMode === 'analysis' ? true : state.drawerExpanded,
      activeSection: simMode === 'experiment' ? 'experiments' : state.activeSection,
    }));
  },

  setActiveTool: (activeTool) => {
    set((state) => ({
      activeTool,
      signalViz: {
        ...state.signalViz,
        visible: activeTool === 'signal_vision' ? !state.signalViz.visible : state.signalViz.visible,
        showCoverageHeatmap:
          activeTool === 'coverage_map'
            ? !state.signalViz.showCoverageHeatmap
            : state.signalViz.showCoverageHeatmap,
      },
      measurePoints: activeTool === 'measure' ? [null, null] : state.measurePoints,
    }));
  },

  setActiveSection: (activeSection) => set({ activeSection }),
  setDrawerExpanded: (drawerExpanded) => set({ drawerExpanded }),
  setDrawerHeightPx: (drawerHeightPx) => set({ drawerHeightPx }),
  setDrawerTab: (drawerTab) => set({ drawerTab, drawerExpanded: true }),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
  setZenMode: (zenMode) => set({ zenMode }),

  selectObject: (objectId) => {
    const state = get();
    const tx = state.transmitters.find((t) => t.id === objectId);
    const rx = state.receivers.find((r) => r.id === objectId);

    if (tx) {
      set({
        selectedObjectId: objectId,
        selectedTxId: tx.id,
        inspectorOpen: true,
        cameraPresetRequest: {
          id: tx.id,
          position: [tx.position.x + 18, tx.position.y + 15, tx.position.z + 20],
          target: [tx.position.x, tx.position.y + 3, tx.position.z],
          nonce: Date.now(),
        },
      });
      return;
    }

    if (rx) {
      // Automatically associate the nearest or frequency-matched transmitter for inspector display
      const matchedTx =
        state.transmitters.find(
          (t) => Math.abs(t.carrierFreqMHz - rx.tunedFreqMHz) < 5
        ) || state.selectedTxId;
      const resolvedTxId = typeof matchedTx === 'string' ? matchedTx : matchedTx.id;

      set({
        selectedObjectId: objectId,
        selectedRxId: rx.id,
        selectedTxId: resolvedTxId,
        inspectorOpen: true,
        cameraPresetRequest: {
          id: rx.id,
          position: [rx.position.x + 13, rx.position.y + 11, rx.position.z + 15],
          target: [rx.position.x, rx.position.y + 1.5, rx.position.z],
          nonce: Date.now(),
        },
      });
      return;
    }

    if (objectId === 'engineering_lab') {
      set({
        selectedObjectId: 'engineering_lab',
        activeSection: 'lab',
        inspectorOpen: true,
      });
      return;
    }

    set({ selectedObjectId: objectId, inspectorOpen: true });
  },

  focusDistrict: (district) => {
    const preset = DISTRICT_CAMERA_PRESETS[district];
    set({
      cameraPresetRequest: {
        id: district,
        position: preset.position,
        target: preset.target,
        nonce: Date.now(),
      },
    });
  },

  resetCamera: () => {
    const preset = DISTRICT_CAMERA_PRESETS.overview;
    set({
      cameraPresetRequest: {
        id: 'overview',
        position: preset.position,
        target: preset.target,
        nonce: Date.now(),
      },
    });
  },

  updateTransmitter: (txId, patch) => {
    set((state) => ({
      transmitters: state.transmitters.map((t) => (t.id === txId ? { ...t, ...patch } : t)),
    }));
  },

  updateReceiver: (rxId, patch) => {
    set((state) => ({
      receivers: state.receivers.map((r) => (r.id === rxId ? { ...r, ...patch } : r)),
    }));
  },

  moveReceiverPosition: (rxId, pos) => {
    const clampedX = Math.max(-62, Math.min(62, pos.x));
    const clampedZ = Math.max(-62, Math.min(62, pos.z));
    const y = groundHeightAt(clampedX, clampedZ);
    set((state) => ({
      receivers: state.receivers.map((r) =>
        r.id === rxId ? { ...r, position: { x: clampedX, y, z: clampedZ } } : r
      ),
    }));
  },

  updateChannelEnv: (patch) => {
    set((state) => ({ channelEnv: { ...state.channelEnv, ...patch } }));
  },

  updateSignalViz: (patch) => {
    set((state) => ({ signalViz: { ...state.signalViz, ...patch } }));
  },

  updateSamplingConfig: (patch) => {
    set((state) => ({ samplingConfig: { ...state.samplingConfig, ...patch } }));
  },

  setAudioPlaying: (audioPlaying) => set({ audioPlaying }),
  setAudioListenMode: (audioListenMode) => set({ audioListenMode }),
  setCustomAudioBuffer: (customAudioBuffer) => set({ customAudioBuffer }),
  setAudioStatusMessage: (audioStatusMessage) => set({ audioStatusMessage }),

  addMeasurePoint: (pt) => {
    set((state) => {
      const [p0, p1] = state.measurePoints;
      if (!p0 || (p0 && p1)) {
        return { measurePoints: [pt, null] };
      }
      return { measurePoints: [p0, pt] };
    });
  },

  clearMeasurePoints: () => set({ measurePoints: [null, null] }),

  setActiveExperiment: (activeExperimentId) => set({ activeExperimentId }),

  applyExperimentPreset: (expId) => {
    const exp = GUIDED_EXPERIMENTS.find((e) => e.id === expId);
    if (!exp) return;

    set((state) => ({
      activeExperimentId: expId,
      selectedTxId: exp.focusTxId,
      selectedRxId: exp.focusRxId,
      selectedObjectId: exp.focusRxId,
      transmitters: state.transmitters.map((t) =>
        t.id === exp.focusTxId ? { ...t, ...exp.presetTxPatch } : t
      ),
      receivers: state.receivers.map((r) =>
        r.id === exp.focusRxId && exp.presetRxFreqMHz !== undefined
          ? { ...r, tunedFreqMHz: exp.presetRxFreqMHz }
          : r
      ),
      channelEnv: {
        ...state.channelEnv,
        extraNoiseDB:
          exp.presetExtraNoiseDB !== undefined
            ? exp.presetExtraNoiseDB
            : state.channelEnv.extraNoiseDB,
        obstaclesEnabled:
          exp.presetObstaclesEnabled !== undefined
            ? exp.presetObstaclesEnabled
            : state.channelEnv.obstaclesEnabled,
      },
      drawerTab:
        exp.id === 'exp-sampling-aliasing' || exp.id === 'exp-pcm-quantization'
          ? 'sampling'
          : exp.id === 'exp-digital-constellation' || exp.id === 'exp-digital-ber'
            ? 'digital'
            : exp.id === 'exp-fourier-analysis'
              ? 'spectrum'
              : 'waveforms',
      drawerExpanded: true,
      activeSection: 'world',
      cameraPresetRequest: {
        id: exp.district,
        ...DISTRICT_CAMERA_PRESETS[exp.district],
        nonce: Date.now(),
      },
    }));
  },

  markExperimentCompleted: (expId) => {
    set((state) => {
      if (state.completedExperiments.includes(expId)) return state;
      const next = [...state.completedExperiments, expId];
      try {
        localStorage.setItem('commworld_completed_exps', JSON.stringify(next));
      } catch {
        // ignore
      }
      return { completedExperiments: next };
    });
  },
}));

/**
 * Selector helper: computes the active LinkBudgetResult & WaveformBundle
 * from the unified simulation state so every panel & 3D indicator stays 100% consistent.
 */
export function selectActiveSimulationSnapshot(state: CommStoreState): {
  tx: TransmitterConfig;
  rx: ReceiverConfig;
  link: LinkBudgetResult;
  waveforms: ReturnType<typeof simulateAnalogWaveformChain>;
} {
  const tx =
    state.transmitters.find((t) => t.id === state.selectedTxId) ?? state.transmitters[0];
  const rx =
    state.receivers.find((r) => r.id === state.selectedRxId) ?? state.receivers[0];
  const link = evaluateLinkBudget(tx, rx, state.channelEnv);
  const waveforms = simulateAnalogWaveformChain(
    tx,
    link.snrPreDB,
    rx.amDetector,
    512,
    state.customAudioBuffer
  );
  return { tx, rx, link, waveforms };
}
