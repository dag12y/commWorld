import { create } from 'zustand';
import {
  AudioConditionerConfig,
  AudioSourceBuffer,
  PROCESSING_SAMPLE_RATE,
  ReceiverDspConfig,
  runEndToEndSignalSession,
  SignalSession,
  synthesizeSourceBuffer,
} from '../engine/dspPipeline';
import { GUIDED_EXPERIMENTS } from '../engine/experiments';
import { computeOccupiedBandwidthKHz, evaluateLinkBudget } from '../engine/channel';
import { groundHeightAt } from '../engine/terrain';
import {
  ChannelEnvironmentConfig,
  DistrictId,
  LinkBudgetResult,
  ReceiverConfig,
  TransmitterConfig,
  Vec3,
  WaveformBundle,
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
export type ActiveRoomId =
  | 'outside'
  | 'studio_reception'
  | 'studio_booth'
  | 'control_room'
  | 'tx_room'
  | 'living_room';

export type PlaybackTrackType = 'original' | 'conditioned' | 'recovered';
export type InstrumentZoomType = 'none' | 'oscilloscope' | 'spectrum' | 'comparison';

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

export interface RxXrayBlockSpec {
  id: string;
  order: number;
  name: string;
  purpose: string;
  inputLabel: string;
  outputLabel: string;
  equation: string;
  color: string;
  dspNote: string;
}

export const RX_XRAY_BLOCKS: RxXrayBlockSpec[] = [
  {
    id: 'antenna',
    order: 1,
    name: 'Receiving Antenna',
    purpose: 'Captures incident electromagnetic wave energy across Signal Valley with antenna gain Gr.',
    inputLabel: 'Electromagnetic Wave E(r, t)',
    outputLabel: 'Induced RF Voltage v_ant(t)',
    equation: 'Pr(dBm) = Pt + Gt + Gr − FSPL − L_obs',
    color: '#0ea5e9',
    dspNote: 'Feeds Friis link budget + channel attenuation directly into complex baseband SignalSession.',
  },
  {
    id: 'rf_frontend',
    order: 2,
    name: 'RF Front-End (LNA)',
    purpose: 'Amplifies microvolt antenna signals while adding minimal receiver thermal noise (Noise Figure NF).',
    inputLabel: 'Weak Induced RF Signal',
    outputLabel: 'Low-Noise Amplified RF',
    equation: 'N_rx = k·T·B·F  (NF = 10 log10 F)',
    color: '#22c55e',
    dspNote: 'Receiver noise figure sets the SNR noise floor calibrated in ChannelProcessor.',
  },
  {
    id: 'tuner',
    order: 3,
    name: 'Station Tuner',
    purpose: 'Shifts the selected carrier frequency fc_rx down toward zero intermediate frequency.',
    inputLabel: 'Broadband RF Spectrum',
    outputLabel: 'Frequency-Shifted Signal',
    equation: 'Δf = f_tx − f_rx + Δf_LO',
    color: '#8b5cf6',
    dspNote: 'Complex frequency shift exp(-j 2π Δf t) rotates off-channel stations outside passband.',
  },
  {
    id: 'channel_filter',
    order: 4,
    name: 'Channel-Selectivity Filter',
    purpose: 'Band-pass selectivity filter passing desired bandwidth B_rx while rejecting adjacent interference.',
    inputLabel: 'Shifted Desired + Interference',
    outputLabel: 'Channel-Isolated Signal',
    equation: 'H(f) = 1 / (1 + j(f / fc))²  (Biquad Selectivity)',
    color: '#06b6d4',
    dspNote: 'Too narrow cuts message fidelity; too wide admits adjacent channel interference and noise.',
  },
  {
    id: 'mixer_lo',
    order: 5,
    name: 'Mixer & Local Oscillator',
    purpose: 'Multiplies incoming RF with a local oscillator for coherent frequency translation.',
    inputLabel: 'RF Signal & Local Oscillator',
    outputLabel: 'I/Q Intermediate Signal',
    equation: 'v_IF(t) = r_f(t) · exp(-j(ω_LO t + θ_LO))',
    color: '#a855f7',
    dspNote: 'Adjustable LO phase & frequency offset directly demonstrate coherent mismatch attenuation.',
  },
  {
    id: 'if_stage',
    order: 6,
    name: 'Intermediate-Frequency Stage',
    purpose: 'Provides stable gain and fixed selectivity before detection in superheterodyne architecture.',
    inputLabel: 'Mixed I/Q Signal',
    outputLabel: 'Conditioned IF Envelope / Phase',
    equation: 'G_IF · r_IF(t)',
    color: '#3b82f6',
    dspNote: 'Mathematically modeled via equivalent complex baseband filtering at 24 kHz.',
  },
  {
    id: 'demodulator',
    order: 7,
    name: 'Demodulator',
    purpose: 'Extracts the baseband message from amplitude (AM/DSB/SSB) or instantaneous phase/frequency (FM/PM).',
    inputLabel: 'Filtered Complex Baseband',
    outputLabel: 'Raw Demodulated Message m̂_raw(t)',
    equation: 'AM Env: |r|−DC | FM: (1/2πkf)·arg(r[n]r*[n−1])',
    color: '#f59e0b',
    dspNote: 'Envelope detector distorts on AM μ > 1; coherent & quadrature discriminators recover cleanly.',
  },
  {
    id: 'audio_filter',
    order: 8,
    name: 'Audio Reconstruction Filter',
    purpose: 'Low-pass filters out residual carrier harmonics and supersonic hiss above the voice band.',
    inputLabel: 'Raw Demodulated Signal',
    outputLabel: 'Smoothed Baseband Audio',
    equation: 'fc_audio ≤ 7.5 kHz Butterworth LPF',
    color: '#10b981',
    dspNote: 'Produces the reconstructed baseband buffer sent to the audio output stage.',
  },
  {
    id: 'audio_amp',
    order: 9,
    name: 'Audio Amplifier',
    purpose: 'Scales recovered voltage to speaker drive levels according to receiver volume and mute state.',
    inputLabel: 'Filtered Audio Voltage',
    outputLabel: 'Speaker Drive Current',
    equation: 'v_spk(t) = G_vol · m̂(t)',
    color: '#14b8a6',
    dspNote: 'Optional playback loudness normalization prevents quiet signals from hiding distortion experiments.',
  },
  {
    id: 'speaker',
    order: 10,
    name: 'Loudspeaker Output',
    purpose: 'Converts the reconstructed electrical audio buffer into audible acoustic waves in Signal Valley.',
    inputLabel: 'Reconstructed Audio Buffer',
    outputLabel: 'Audible Acoustic Speech / Tone',
    equation: 'SNR_out = ||m_ref||² / ||m̂_aligned − m_ref||²',
    color: '#0d9488',
    dspNote: 'Plays exact calculated reconstructedAudio via Web Audio BufferSource (never original audio).',
  },
];

export interface FollowSignalStageMeta {
  index: number;
  title: string;
  shortLabel: string;
  description: string;
  equation: string;
  room: ActiveRoomId;
  signalColor: string;
  inputTag: string;
  outputTag: string;
}

export const FOLLOW_SIGNAL_STAGES: FollowSignalStageMeta[] = [
  {
    index: 0,
    title: 'Record or Upload Voice',
    shortLabel: 'Source',
    description: 'Every transmission begins in the studio booth where acoustic voice or test tones become a sampled digital waveform.',
    equation: 'x[n] = m(n / fs),  fs = 24,000 Hz',
    room: 'studio_booth',
    signalColor: '#22c55e',
    inputTag: 'Acoustic Voice / File',
    outputTag: 'Raw PCM Buffer x[n]',
  },
  {
    index: 1,
    title: 'Audio Conditioning',
    shortLabel: 'Condition',
    description: 'In the Audio Control Room, pre-emphasis, DC high-pass, and voice band-limiting protect the modulator from overdriving.',
    equation: 'm(t) = Gain · LPF{ HPF{ x(t) } }',
    room: 'control_room',
    signalColor: '#10b981',
    inputTag: 'Raw Input x[n]',
    outputTag: 'Conditioned Message m[n]',
  },
  {
    index: 2,
    title: 'Carrier Generation',
    shortLabel: 'Carrier',
    description: 'A precision synthesizer in the Transmitter Room generates a steady high-frequency sinusoidal carrier capable of radiating.',
    equation: 'c(t) = cos(2π fc t)',
    room: 'tx_room',
    signalColor: '#8b5cf6',
    inputTag: 'Crystal Reference',
    outputTag: 'RF Carrier c(t)',
  },
  {
    index: 3,
    title: 'Modulation',
    shortLabel: 'Modulate',
    description: 'The conditioned message shapes the carrier amplitude (AM/DSB/SSB) or instantaneous frequency/phase (FM/PM).',
    equation: 'AM: [1 + μm(t)]cos(ωct) | FM: cos(ωct + 2πkf∫m dτ)',
    room: 'tx_room',
    signalColor: '#0284c7',
    inputTag: 'Message m[n] + Carrier',
    outputTag: 'Modulated I/Q s[n]',
  },
  {
    index: 4,
    title: 'RF Power Amplification',
    shortLabel: 'RF Amp',
    description: 'The RF power amplifier boosts the modulated signal to broadcast Watts Pt before feeding the coaxial transmission line.',
    equation: 'Pt(dBm) = 10 log10(Pt_W · 1000)',
    room: 'tx_room',
    signalColor: '#0ea5e9',
    inputTag: 'Low-Level Modulated RF',
    outputTag: 'High-Power Broadcast RF',
  },
  {
    index: 5,
    title: 'Tower Antenna Transmission',
    shortLabel: 'Antenna',
    description: 'Currents surging up the Signal Valley lattice tower launch propagating electromagnetic waves across the valley.',
    equation: 'EIRP(dBm) = Pt(dBm) + Gt(dBi)',
    room: 'outside',
    signalColor: '#38bdf8',
    inputTag: 'Coax Transmission Line',
    outputTag: 'Radiated EM Wavefront',
  },
  {
    index: 6,
    title: 'Communication Channel',
    shortLabel: 'Channel',
    description: 'Across Signal Valley, free-space distance (FSPL), mountain obstacles, multipath echoes, and AWGN noise degrade the signal.',
    equation: 'r(t) = α s(t) + n(t) + i(t),  FSPL = 32.44 + 20log10(f·d)',
    room: 'outside',
    signalColor: '#f97316',
    inputTag: 'Transmitted Wave s[n]',
    outputTag: 'Noisy Channel Signal r[n]',
  },
  {
    index: 7,
    title: 'Receiver Antenna & Tuning',
    shortLabel: 'Receive',
    description: 'The selected radio captures the weakened wave, tunes its local oscillator to fc_rx, and isolates the channel passband.',
    equation: 'r_f[n] = BPF{ r[n] · exp(-j 2π Δf n/fs) }',
    room: 'outside',
    signalColor: '#06b6d4',
    inputTag: 'Noisy RF Spectrum',
    outputTag: 'Filtered Channel r_f[n]',
  },
  {
    index: 8,
    title: 'Demodulation',
    shortLabel: 'Demodulate',
    description: 'The receiver detector recovers baseband variations via envelope rectification, coherent mixing, or FM phase discrimination.',
    equation: 'm̂_raw[n] = Demod{ r_f[n] }',
    room: 'outside',
    signalColor: '#f59e0b',
    inputTag: 'Filtered Signal r_f[n]',
    outputTag: 'Demodulated Waveform',
  },
  {
    index: 9,
    title: 'Audio Reconstruction & Speaker',
    shortLabel: 'Speaker',
    description: 'Audio low-pass filtering removes residual carrier artifacts and drives the loudspeaker with your real recovered voice!',
    equation: 'e[n] = m̂[n + τ] − m[n],  SNR_out(dB)',
    room: 'outside',
    signalColor: '#14b8a6',
    inputTag: 'Demodulated Baseband',
    outputTag: 'Recovered Voice Audio',
  },
];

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
    volume: 0.72,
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
    volume: 0.65,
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
    volume: 0.6,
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
    volume: 0.68,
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
    volume: 0.55,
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
    volume: 0.55,
    muted: false,
    labelShort: 'Sat Dish',
  },
];

export const DISTRICT_CAMERA_PRESETS: Record<
  DistrictId | 'overview',
  { position: [number, number, number]; target: [number, number, number]; label: string }
> = {
  overview: { position: [56, 48, 62], target: [0, 2, 2], label: 'Signal Valley Overview' },
  radio_station: { position: [-10, 14, -1], target: [-26, 3.5, -18], label: 'Radio Station' },
  neighborhood: { position: [28, 22, -2], target: [10, 3, -18], label: 'Neighborhood' },
  park: { position: [10, 12, 33], target: [-4, 1.5, 20], label: 'Community Park' },
  mountain: { position: [70, 26, 14], target: [44, 5, -11], label: 'Mountain & Rural' },
  digital_district: { position: [-14, 19, 44], target: [-34, 4, 27], label: 'Digital District' },
  satellite_station: { position: [54, 24, 54], target: [30, 5, 33], label: 'Satellite Station' },
  engineering_lab: { position: [-2, 14, 20], target: [-16, 2.5, 6], label: 'Engineering Lab' },
};

const STATION_BASE_Y = groundHeightAt(-26, -18);
const HOUSE2_BASE_Y = groundHeightAt(10, -22);

export const ROOM_CAMERA_PRESETS: Record<
  Exclude<ActiveRoomId, 'outside'>,
  { position: [number, number, number]; target: [number, number, number]; label: string }
> = {
  studio_reception: {
    position: [-29.5, STATION_BASE_Y + 5.2, -10.8],
    target: [-29.2, STATION_BASE_Y + 1.4, -15.5],
    label: 'Station Reception Lobby',
  },
  studio_booth: {
    position: [-27.6, STATION_BASE_Y + 4.3, -13.2],
    target: [-27.6, STATION_BASE_Y + 1.8, -19.2],
    label: 'Broadcast Booth & Mic',
  },
  control_room: {
    position: [-25.8, STATION_BASE_Y + 4.4, -12.6],
    target: [-25.8, STATION_BASE_Y + 1.6, -18.8],
    label: 'Audio Control Room',
  },
  tx_room: {
    position: [-22.4, STATION_BASE_Y + 4.5, -12.5],
    target: [-23.1, STATION_BASE_Y + 1.9, -19.2],
    label: 'Transmitter Room',
  },
  living_room: {
    position: [10.0, HOUSE2_BASE_Y + 4.6, -15.6],
    target: [10.0, HOUSE2_BASE_Y + 1.2, -22.0],
    label: 'Maple Street Living Room',
  },
};

function loadCompletedExperiments(): string[] {
  try {
    const raw = localStorage.getItem('commworld_completed_exps');
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

const INITIAL_AUDIO_SOURCE = synthesizeSourceBuffer(
  'voice_demo',
  500,
  1.0,
  2.4,
  PROCESSING_SAMPLE_RATE
);

const INITIAL_CONDITIONER: AudioConditionerConfig = {
  inputGain: 1.0,
  highPassHz: 80,
  lowPassHz: 6000,
  normalize: false,
};

const INITIAL_RX_DSP: ReceiverDspConfig = {
  loPhaseOffsetRad: 0,
  loFreqOffsetHz: 0,
  interferenceEnabled: false,
  interferenceFreqHz: 2400,
  interferenceLevelDB: -10,
  playbackNormalize: false,
};

const INITIAL_CHANNEL_ENV: ChannelEnvironmentConfig = {
  extraNoiseDB: 0,
  obstaclesEnabled: true,
  multipathEnabled: false,
  temperatureK: 290,
};

function computeSessionFrom(params: {
  transmitters: TransmitterConfig[];
  receivers: ReceiverConfig[];
  selectedTxId: string;
  selectedRxId: string;
  channelEnv: ChannelEnvironmentConfig;
  audioSource: AudioSourceBuffer;
  conditionerConfig: AudioConditionerConfig;
  rxDspConfig: ReceiverDspConfig;
  noiseSeed: number;
}): SignalSession {
  const tx =
    params.transmitters.find((t) => t.id === params.selectedTxId) ?? params.transmitters[0];
  const rx =
    params.receivers.find((r) => r.id === params.selectedRxId) ?? params.receivers[0];

  return runEndToEndSignalSession({
    source: params.audioSource,
    conditioner: params.conditionerConfig,
    tx,
    rx,
    env: params.channelEnv,
    rxDsp: params.rxDspConfig,
    noiseSeed: params.noiseSeed,
  });
}

const INITIAL_SESSION = computeSessionFrom({
  transmitters: INITIAL_TRANSMITTERS,
  receivers: INITIAL_RECEIVERS,
  selectedTxId: 'tx-radio',
  selectedRxId: 'rx-park',
  channelEnv: INITIAL_CHANNEL_ENV,
  audioSource: INITIAL_AUDIO_SOURCE,
  conditionerConfig: INITIAL_CONDITIONER,
  rxDspConfig: INITIAL_RX_DSP,
  noiseSeed: 1337,
});

export interface CommStoreState {
  // World simulation entities
  transmitters: TransmitterConfig[];
  receivers: ReceiverConfig[];
  channelEnv: ChannelEnvironmentConfig;

  // Shared End-to-End DSP Session state
  audioSource: AudioSourceBuffer;
  conditionerConfig: AudioConditionerConfig;
  rxDspConfig: ReceiverDspConfig;
  noiseSeed: number;
  signalSession: SignalSession;
  lastAffectedFromStage: number | null;

  // Selection, Enterable Interiors, Receiver X-Ray & Camera focus
  selectedObjectId: string;
  selectedTxId: string;
  selectedRxId: string;
  activeRoom: ActiveRoomId;
  rxXrayOpen: boolean;
  rxExplodedFactor: number;
  selectedRxBlockId: string;
  cameraPresetRequest: {
    id: string;
    position: [number, number, number];
    target: [number, number, number];
    nonce: number;
  } | null;

  // Follow My Signal guided documentary journey
  followSignalActive: boolean;
  followSignalPaused: boolean;
  followStageIndex: number;
  completedFollowStages: number[];

  // Modes & navigation
  simMode: SimMode;
  activeTool: ToolbarTool;
  activeSection: TopSection;
  drawerExpanded: boolean;
  drawerHeightPx: number;
  drawerTab: 'waveforms' | 'spectrum' | 'sampling' | 'digital' | 'circuits' | 'equations';
  inspectorOpen: boolean;
  zenMode: boolean;
  studioRecorderOpen: boolean;
  instrumentZoomType: InstrumentZoomType;

  // Visual settings
  theme: 'light' | 'dark';
  graphicsQuality: GraphicsQuality;
  signalViz: SignalVizConfig;

  // Audio playback & recording state
  playbackTrack: PlaybackTrackType;
  playbackPlaying: boolean;
  playbackLoop: boolean;
  playbackPositionSec: number;
  micRecordingActive: boolean;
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
  setStudioRecorderOpen: (open: boolean) => void;
  setInstrumentZoomType: (t: InstrumentZoomType) => void;

  selectObject: (objectId: string) => void;
  focusDistrict: (district: DistrictId) => void;
  resetCamera: () => void;
  enterRoom: (room: Exclude<ActiveRoomId, 'outside'>) => void;
  exitBuilding: () => void;
  openReceiverXray: (rxId?: string) => void;
  closeReceiverXray: () => void;
  setRxExplodedFactor: (factor: number) => void;
  selectRxBlock: (blockId: string) => void;

  startFollowSignal: () => void;
  setFollowStage: (idx: number) => void;
  nextFollowStage: () => void;
  prevFollowStage: () => void;
  toggleFollowPause: () => void;
  replayFollowStage: () => void;
  stopFollowSignal: () => void;

  setAudioSource: (source: AudioSourceBuffer) => void;
  updateAudioSourceTrim: (trimStartSec: number, trimEndSec: number) => void;
  updateConditionerConfig: (patch: Partial<AudioConditionerConfig>) => void;
  updateRxDspConfig: (patch: Partial<ReceiverDspConfig>) => void;
  regenerateNoiseSeed: () => void;

  updateTransmitter: (txId: string, patch: Partial<TransmitterConfig>) => void;
  updateReceiver: (rxId: string, patch: Partial<ReceiverConfig>) => void;
  moveReceiverPosition: (rxId: string, pos: Vec3) => void;
  updateChannelEnv: (patch: Partial<ChannelEnvironmentConfig>) => void;
  updateSignalViz: (patch: Partial<SignalVizConfig>) => void;
  updateSamplingConfig: (patch: Partial<SamplingLabConfig>) => void;

  setPlaybackTrack: (track: PlaybackTrackType) => void;
  setPlaybackPlaying: (playing: boolean) => void;
  setPlaybackLoop: (loop: boolean) => void;
  setPlaybackPositionSec: (sec: number) => void;
  setMicRecordingActive: (active: boolean) => void;
  setAudioStatusMessage: (msg: string | null) => void;

  addMeasurePoint: (pt: Vec3) => void;
  clearMeasurePoints: () => void;

  setActiveExperiment: (expId: string) => void;
  applyExperimentPreset: (expId: string) => void;
  markExperimentCompleted: (expId: string) => void;
}

function getCameraForFollowStage(
  stageIdx: number,
  state: Pick<CommStoreState, 'transmitters' | 'receivers' | 'selectedTxId' | 'selectedRxId'>
): { position: [number, number, number]; target: [number, number, number] } {
  const tx = state.transmitters.find((t) => t.id === state.selectedTxId) ?? state.transmitters[0];
  const rx = state.receivers.find((r) => r.id === state.selectedRxId) ?? state.receivers[0];

  switch (stageIdx) {
    case 0:
      return ROOM_CAMERA_PRESETS.studio_booth;
    case 1:
      return ROOM_CAMERA_PRESETS.control_room;
    case 2:
    case 3:
    case 4:
      return ROOM_CAMERA_PRESETS.tx_room;
    case 5:
      return {
        position: [tx.position.x + 16, tx.position.y + 18, tx.position.z + 18],
        target: [tx.position.x + 3.4, tx.position.y + 11, tx.position.z + 0.6],
      };
    case 6: {
      const mx = (tx.position.x + rx.position.x) * 0.5;
      const mz = (tx.position.z + rx.position.z) * 0.5;
      return {
        position: [mx + 22, 24, mz + 24],
        target: [mx, 5, mz],
      };
    }
    case 7:
    case 8:
    case 9:
      return {
        position: [rx.position.x + 5.8, rx.position.y + 4.8, rx.position.z + 7.2],
        target: [rx.position.x, rx.position.y + 1.8, rx.position.z],
      };
    default:
      return DISTRICT_CAMERA_PRESETS.overview;
  }
}

export const useCommStore = create<CommStoreState>((set, get) => ({
  transmitters: INITIAL_TRANSMITTERS,
  receivers: INITIAL_RECEIVERS,
  channelEnv: INITIAL_CHANNEL_ENV,

  audioSource: INITIAL_AUDIO_SOURCE,
  conditionerConfig: INITIAL_CONDITIONER,
  rxDspConfig: INITIAL_RX_DSP,
  noiseSeed: 1337,
  signalSession: INITIAL_SESSION,
  lastAffectedFromStage: null,

  selectedObjectId: 'tx-radio',
  selectedTxId: 'tx-radio',
  selectedRxId: 'rx-park',
  activeRoom: 'outside',
  rxXrayOpen: false,
  rxExplodedFactor: 0.72,
  selectedRxBlockId: 'demodulator',
  cameraPresetRequest: null,

  followSignalActive: false,
  followSignalPaused: false,
  followStageIndex: 0,
  completedFollowStages: [],

  simMode: 'explore',
  activeTool: 'select',
  activeSection: 'world',
  drawerExpanded: false,
  drawerHeightPx: 300,
  drawerTab: 'waveforms',
  inspectorOpen: true,
  zenMode: false,
  studioRecorderOpen: false,
  instrumentZoomType: 'none',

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

  playbackTrack: 'recovered',
  playbackPlaying: false,
  playbackLoop: false,
  playbackPositionSec: 0,
  micRecordingActive: false,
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
    if (typeof document !== 'undefined') {
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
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
      rxXrayOpen: simMode === 'xray' && state.receivers.some((r) => r.id === state.selectedObjectId) ? true : state.rxXrayOpen,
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
  setStudioRecorderOpen: (studioRecorderOpen) => set({ studioRecorderOpen }),
  setInstrumentZoomType: (instrumentZoomType) => set({ instrumentZoomType }),

  selectObject: (objectId) => {
    const state = get();

    // Direct clicks on studio interior equipment
    if (objectId === 'studio_mic') {
      set({
        selectedObjectId: 'tx-radio',
        selectedTxId: 'tx-radio',
        activeRoom: 'studio_booth',
        studioRecorderOpen: true,
        inspectorOpen: true,
        cameraPresetRequest: {
          id: 'studio_booth',
          ...ROOM_CAMERA_PRESETS.studio_booth,
          nonce: Date.now(),
        },
      });
      return;
    }
    if (objectId === 'studio_mixer') {
      set({
        selectedObjectId: 'tx-radio',
        selectedTxId: 'tx-radio',
        activeRoom: 'control_room',
        inspectorOpen: true,
        cameraPresetRequest: {
          id: 'control_room',
          ...ROOM_CAMERA_PRESETS.control_room,
          nonce: Date.now(),
        },
      });
      return;
    }
    if (objectId === 'studio_tx_rack') {
      set({
        selectedObjectId: 'tx-radio',
        selectedTxId: 'tx-radio',
        activeRoom: 'tx_room',
        inspectorOpen: true,
        cameraPresetRequest: {
          id: 'tx_room',
          ...ROOM_CAMERA_PRESETS.tx_room,
          nonce: Date.now(),
        },
      });
      return;
    }

    // Direct clicks on 3D Receiver X-Ray components
    if (objectId.startsWith('rx_block:')) {
      const blockId = objectId.slice('rx_block:'.length);
      set({
        selectedRxBlockId: blockId,
        rxXrayOpen: true,
        inspectorOpen: true,
      });
      return;
    }

    const tx = state.transmitters.find((t) => t.id === objectId);
    const rx = state.receivers.find((r) => r.id === objectId);

    if (tx) {
      const nextSession = computeSessionFrom({
        ...state,
        selectedTxId: tx.id,
      });
      set({
        selectedObjectId: objectId,
        selectedTxId: tx.id,
        signalSession: nextSession,
        inspectorOpen: true,
        cameraPresetRequest: {
          id: tx.id,
          position: [tx.position.x + 17, tx.position.y + 13, tx.position.z + 18],
          target: [tx.position.x, tx.position.y + 3, tx.position.z],
          nonce: Date.now(),
        },
      });
      return;
    }

    if (rx) {
      const matchedTx =
        state.transmitters.find((t) => Math.abs(t.carrierFreqMHz - rx.tunedFreqMHz) < 5) ||
        state.selectedTxId;
      const resolvedTxId = typeof matchedTx === 'string' ? matchedTx : matchedTx.id;
      const nextSession = computeSessionFrom({
        ...state,
        selectedTxId: resolvedTxId,
        selectedRxId: rx.id,
      });

      set({
        selectedObjectId: objectId,
        selectedRxId: rx.id,
        selectedTxId: resolvedTxId,
        signalSession: nextSession,
        inspectorOpen: true,
        cameraPresetRequest: {
          id: rx.id,
          position: [rx.position.x + 9.5, rx.position.y + 7.5, rx.position.z + 11],
          target: [rx.position.x, rx.position.y + 1.4, rx.position.z],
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
      activeRoom: 'outside',
      rxXrayOpen: false,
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
      activeRoom: 'outside',
      rxXrayOpen: false,
      cameraPresetRequest: {
        id: 'overview',
        position: preset.position,
        target: preset.target,
        nonce: Date.now(),
      },
    });
  },

  enterRoom: (room) => {
    const preset = ROOM_CAMERA_PRESETS[room];
    set({
      activeRoom: room,
      rxXrayOpen: false,
      selectedObjectId: room === 'living_room' ? 'rx-home' : 'tx-radio',
      selectedTxId: 'tx-radio',
      ...(room === 'living_room' ? { selectedRxId: 'rx-home' } : {}),
      inspectorOpen: true,
      cameraPresetRequest: {
        id: room,
        position: preset.position,
        target: preset.target,
        nonce: Date.now(),
      },
    });
  },

  exitBuilding: () => {
    const state = get();
    const isHome = state.activeRoom === 'living_room';
    const preset = isHome
      ? DISTRICT_CAMERA_PRESETS.neighborhood
      : DISTRICT_CAMERA_PRESETS.radio_station;
    set({
      activeRoom: 'outside',
      cameraPresetRequest: {
        id: 'exit_building',
        position: preset.position,
        target: preset.target,
        nonce: Date.now(),
      },
    });
  },

  openReceiverXray: (rxId) => {
    const state = get();
    const resolvedRxId = rxId ?? state.selectedRxId;
    const rx = state.receivers.find((r) => r.id === resolvedRxId) ?? state.receivers[0];
    set({
      selectedRxId: rx.id,
      selectedObjectId: rx.id,
      activeRoom: 'outside',
      rxXrayOpen: true,
      inspectorOpen: true,
      cameraPresetRequest: {
        id: `xray-${rx.id}`,
        position: [rx.position.x + 4.8, rx.position.y + 4.4, rx.position.z + 6.8],
        target: [rx.position.x, rx.position.y + 2.4, rx.position.z],
        nonce: Date.now(),
      },
    });
  },

  closeReceiverXray: () => set({ rxXrayOpen: false }),
  setRxExplodedFactor: (rxExplodedFactor) => set({ rxExplodedFactor }),
  selectRxBlock: (selectedRxBlockId) => set({ selectedRxBlockId }),

  startFollowSignal: () => {
    const state = get();
    const cam = getCameraForFollowStage(0, state);
    set({
      followSignalActive: true,
      followSignalPaused: false,
      followStageIndex: 0,
      completedFollowStages: [0],
      activeSection: 'world',
      activeRoom: FOLLOW_SIGNAL_STAGES[0].room,
      rxXrayOpen: false,
      selectedTxId: 'tx-radio',
      selectedObjectId: 'tx-radio',
      cameraPresetRequest: {
        id: 'follow-0',
        ...cam,
        nonce: Date.now(),
      },
    });
  },

  setFollowStage: (idx) => {
    const clamped = Math.max(0, Math.min(FOLLOW_SIGNAL_STAGES.length - 1, idx));
    const state = get();
    const stage = FOLLOW_SIGNAL_STAGES[clamped];
    const cam = getCameraForFollowStage(clamped, state);
    const completed = state.completedFollowStages.includes(clamped)
      ? state.completedFollowStages
      : [...state.completedFollowStages, clamped];

    const isRxStage = clamped >= 7;
    const nextRxBlock =
      clamped === 7 ? 'channel_filter' : clamped === 8 ? 'demodulator' : 'speaker';

    set({
      followSignalActive: true,
      followSignalPaused: false,
      followStageIndex: clamped,
      completedFollowStages: completed,
      activeRoom: stage.room,
      rxXrayOpen: isRxStage,
      selectedRxBlockId: isRxStage ? nextRxBlock : state.selectedRxBlockId,
      selectedObjectId: isRxStage ? state.selectedRxId : 'tx-radio',
      cameraPresetRequest: {
        id: `follow-${clamped}`,
        ...cam,
        nonce: Date.now(),
      },
    });
  },

  nextFollowStage: () => {
    const state = get();
    if (state.followStageIndex < FOLLOW_SIGNAL_STAGES.length - 1) {
      state.setFollowStage(state.followStageIndex + 1);
    }
  },

  prevFollowStage: () => {
    const state = get();
    if (state.followStageIndex > 0) {
      state.setFollowStage(state.followStageIndex - 1);
    }
  },

  toggleFollowPause: () => {
    set((state) => ({ followSignalPaused: !state.followSignalPaused }));
  },

  replayFollowStage: () => {
    const state = get();
    state.setFollowStage(state.followStageIndex);
  },

  stopFollowSignal: () => {
    const preset = DISTRICT_CAMERA_PRESETS.overview;
    set({
      followSignalActive: false,
      followSignalPaused: false,
      activeRoom: 'outside',
      rxXrayOpen: false,
      cameraPresetRequest: {
        id: 'follow-exit',
        ...preset,
        nonce: Date.now(),
      },
    });
  },

  setAudioSource: (audioSource) => {
    set((state) => {
      const nextTx = state.transmitters.map((t) =>
        t.id === state.selectedTxId ? { ...t, messageSource: audioSource.sourceType } : t
      );
      const signalSession = computeSessionFrom({
        ...state,
        transmitters: nextTx,
        audioSource,
      });
      return {
        transmitters: nextTx,
        audioSource,
        signalSession,
        playbackPositionSec: 0,
        lastAffectedFromStage: 0,
      };
    });
  },

  updateAudioSourceTrim: (trimStartSec, trimEndSec) => {
    set((state) => {
      const dur = state.audioSource.durationSec;
      const start = Math.max(0, Math.min(dur - 0.1, trimStartSec));
      const end = Math.max(start + 0.1, Math.min(dur, trimEndSec));
      const nextSource = { ...state.audioSource, trimStartSec: start, trimEndSec: end };
      const signalSession = computeSessionFrom({
        ...state,
        audioSource: nextSource,
      });
      return {
        audioSource: nextSource,
        signalSession,
        playbackPositionSec: 0,
        lastAffectedFromStage: 0,
      };
    });
  },

  updateConditionerConfig: (patch) => {
    set((state) => {
      const conditionerConfig = { ...state.conditionerConfig, ...patch };
      const signalSession = computeSessionFrom({
        ...state,
        conditionerConfig,
      });
      return {
        conditionerConfig,
        signalSession,
        lastAffectedFromStage: 1,
      };
    });
  },

  updateRxDspConfig: (patch) => {
    set((state) => {
      const rxDspConfig = { ...state.rxDspConfig, ...patch };
      const signalSession = computeSessionFrom({
        ...state,
        rxDspConfig,
      });
      return {
        rxDspConfig,
        signalSession,
        lastAffectedFromStage: 7,
      };
    });
  },

  regenerateNoiseSeed: () => {
    set((state) => {
      const noiseSeed = (state.noiseSeed * 1664525 + 1013904223) >>> 0;
      const signalSession = computeSessionFrom({
        ...state,
        noiseSeed,
      });
      return { noiseSeed, signalSession, lastAffectedFromStage: 6 };
    });
  },

  updateTransmitter: (txId, patch) => {
    set((state) => {
      const nextTx = state.transmitters.map((t) => (t.id === txId ? { ...t, ...patch } : t));
      const targetTx = nextTx.find((t) => t.id === txId) ?? nextTx[0];

      // Refresh synthesized AudioSourceBuffer only when switching to or adjusting a generated source
      let nextSource = state.audioSource;
      const isSynth =
        targetTx.messageSource !== 'mic' && targetTx.messageSource !== 'audio_file';
      if (
        isSynth &&
        (patch.messageSource !== undefined ||
          patch.messageFreqHz !== undefined ||
          patch.messageAmplitude !== undefined)
      ) {
        nextSource = synthesizeSourceBuffer(
          targetTx.messageSource,
          targetTx.messageFreqHz,
          targetTx.messageAmplitude,
          2.4,
          PROCESSING_SAMPLE_RATE
        );
      }

      const signalSession = computeSessionFrom({
        ...state,
        transmitters: nextTx,
        audioSource: nextSource,
      });

      const affected =
        patch.messageSource !== undefined || patch.messageFreqHz !== undefined
          ? 0
          : patch.carrierFreqMHz !== undefined
            ? 2
            : patch.powerWatts !== undefined || patch.antennaGainDBi !== undefined
              ? 4
              : 3;

      return {
        transmitters: nextTx,
        audioSource: nextSource,
        signalSession,
        lastAffectedFromStage: affected,
      };
    });
  },

  updateReceiver: (rxId, patch) => {
    set((state) => {
      const nextRx = state.receivers.map((r) => (r.id === rxId ? { ...r, ...patch } : r));
      const signalSession = computeSessionFrom({
        ...state,
        receivers: nextRx,
      });
      const affected =
        patch.amDetector !== undefined ? 8 : patch.volume !== undefined ? 9 : 7;
      return {
        receivers: nextRx,
        signalSession,
        lastAffectedFromStage: affected,
      };
    });
  },

  moveReceiverPosition: (rxId, pos) => {
    const clampedX = Math.max(-62, Math.min(62, pos.x));
    const clampedZ = Math.max(-62, Math.min(62, pos.z));
    const y = groundHeightAt(clampedX, clampedZ);
    set((state) => {
      const nextRx = state.receivers.map((r) =>
        r.id === rxId ? { ...r, position: { x: clampedX, y, z: clampedZ } } : r
      );
      const signalSession = computeSessionFrom({
        ...state,
        receivers: nextRx,
      });
      return {
        receivers: nextRx,
        signalSession,
        lastAffectedFromStage: 6,
      };
    });
  },

  updateChannelEnv: (patch) => {
    set((state) => {
      const channelEnv = { ...state.channelEnv, ...patch };
      const signalSession = computeSessionFrom({
        ...state,
        channelEnv,
      });
      return {
        channelEnv,
        signalSession,
        lastAffectedFromStage: 6,
      };
    });
  },

  updateSignalViz: (patch) => {
    set((state) => ({ signalViz: { ...state.signalViz, ...patch } }));
  },

  updateSamplingConfig: (patch) => {
    set((state) => ({ samplingConfig: { ...state.samplingConfig, ...patch } }));
  },

  setPlaybackTrack: (playbackTrack) => set({ playbackTrack }),
  setPlaybackPlaying: (playbackPlaying) => set({ playbackPlaying }),
  setPlaybackLoop: (playbackLoop) => set({ playbackLoop }),
  setPlaybackPositionSec: (playbackPositionSec) => set({ playbackPositionSec }),
  setMicRecordingActive: (micRecordingActive) => set({ micRecordingActive }),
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

    set((state) => {
      const nextTx = state.transmitters.map((t) =>
        t.id === exp.focusTxId ? { ...t, ...exp.presetTxPatch } : t
      );
      const nextRx = state.receivers.map((r) =>
        r.id === exp.focusRxId
          ? {
              ...r,
              ...(exp.presetRxFreqMHz !== undefined
                ? { tunedFreqMHz: exp.presetRxFreqMHz }
                : {}),
              ...(exp.presetRxBandwidthKHz !== undefined
                ? { bandwidthKHz: exp.presetRxBandwidthKHz }
                : {}),
            }
          : r
      );
      const nextEnv: ChannelEnvironmentConfig = {
        ...state.channelEnv,
        extraNoiseDB:
          exp.presetExtraNoiseDB !== undefined
            ? exp.presetExtraNoiseDB
            : state.channelEnv.extraNoiseDB,
        obstaclesEnabled:
          exp.presetObstaclesEnabled !== undefined
            ? exp.presetObstaclesEnabled
            : state.channelEnv.obstaclesEnabled,
      };
      const nextRxDsp: ReceiverDspConfig = {
        ...state.rxDspConfig,
        interferenceEnabled:
          exp.presetInterferenceEnabled !== undefined
            ? exp.presetInterferenceEnabled
            : false,
      };

      const targetTx = nextTx.find((t) => t.id === exp.focusTxId) ?? nextTx[0];
      let nextSource = state.audioSource;
      if (
        targetTx.messageSource !== 'mic' &&
        targetTx.messageSource !== 'audio_file'
      ) {
        nextSource = synthesizeSourceBuffer(
          targetTx.messageSource,
          targetTx.messageFreqHz,
          targetTx.messageAmplitude,
          2.4,
          PROCESSING_SAMPLE_RATE
        );
      }

      const signalSession = computeSessionFrom({
        ...state,
        transmitters: nextTx,
        receivers: nextRx,
        selectedTxId: exp.focusTxId,
        selectedRxId: exp.focusRxId,
        channelEnv: nextEnv,
        rxDspConfig: nextRxDsp,
        audioSource: nextSource,
      });

      return {
        activeExperimentId: expId,
        selectedTxId: exp.focusTxId,
        selectedRxId: exp.focusRxId,
        selectedObjectId: exp.focusRxId,
        transmitters: nextTx,
        receivers: nextRx,
        channelEnv: nextEnv,
        rxDspConfig: nextRxDsp,
        audioSource: nextSource,
        signalSession,
        activeRoom: 'outside',
        rxXrayOpen: false,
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
      };
    });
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
 * Selector helper: exposes the active TX, RX, LinkBudgetResult, shared SignalSession,
 * and compatible WaveformBundle derived directly from `session.preview`.
 */
export function selectActiveSimulationSnapshot(state: CommStoreState): {
  tx: TransmitterConfig;
  rx: ReceiverConfig;
  link: LinkBudgetResult;
  session: SignalSession;
  waveforms: WaveformBundle;
} {
  const tx =
    state.transmitters.find((t) => t.id === state.selectedTxId) ?? state.transmitters[0];
  const rx =
    state.receivers.find((r) => r.id === state.selectedRxId) ?? state.receivers[0];
  const session = state.signalSession;
  const link = session.linkBudget ?? evaluateLinkBudget(tx, rx, state.channelEnv);

  const envelopeUpper = session.preview.conditioned.map(
    (m) => 1 + tx.modulationIndex * m
  );

  const waveforms: WaveformBundle = {
    timeAxisMs: session.preview.timeAxisMs,
    message: session.preview.conditioned,
    carrier: session.preview.carrier,
    modulated: session.preview.modulated,
    received: session.preview.received,
    demodulated: session.preview.reconstructed,
    envelopeUpper,
    sampleRateHz: session.processingSampleRate,
    visualCarrierHz: session.visualCarrierHz,
    overmodulated: tx.modulation === 'AM' && tx.modulationIndex > 1.0,
    modulationIndexEffective: Number(tx.modulationIndex.toFixed(2)),
    fmBeta: Number((tx.fmDeviationKHz / Math.max(0.1, tx.messageFreqHz / 1000)).toFixed(2)),
    carsonBandwidthKHz: computeOccupiedBandwidthKHz(tx),
  };

  return { tx, rx, link, session, waveforms };
}
