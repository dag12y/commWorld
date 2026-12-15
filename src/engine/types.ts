export type AnalogModulationScheme = 'AM' | 'DSB-SC' | 'SSB' | 'VSB' | 'FM' | 'PM';
export type SsbSideband = 'USB' | 'LSB';
export type DigitalModulationScheme = 'ASK' | 'FSK' | 'BPSK' | 'QPSK' | 'QAM16';
export type ModulationScheme = AnalogModulationScheme | DigitalModulationScheme;

export type MessageSourceType =
  | 'sine'
  | 'square'
  | 'triangle'
  | 'composite'
  | 'voice_demo'
  | 'audio_file'
  | 'mic';

export type DistrictId =
  | 'radio_station'
  | 'neighborhood'
  | 'park'
  | 'mountain'
  | 'engineering_lab'
  | 'amateur_station'
  | 'tv_station'
  | 'twoway_zone'
  | 'digital_district'
  | 'satellite_station';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TransmitterConfig {
  id: string;
  name: string;
  district: DistrictId;
  kind: 'broadcast' | 'amateur' | 'tv' | 'twoway' | 'lab' | 'cellular' | 'satellite';
  position: Vec3;
  antennaHeightM: number;
  enabled: boolean;
  carrierFreqMHz: number;
  powerWatts: number;
  antennaGainDBi: number;
  modulation: AnalogModulationScheme;
  digitalModulation: DigitalModulationScheme;
  isDigital: boolean;
  /** Modulation index mu for AM (0..2.0) */
  modulationIndex: number;
  /** Carrier amplitude factor Ac (normalized educational scaling 0.5..2.0) */
  carrierAmplitudeAc?: number;
  /** SSB sideband selector (Upper or Lower Sideband) */
  ssbSideband?: SsbSideband;
  /** VSB vestigial transition ratio as fraction of message bandwidth (0.05..0.50) */
  vsbVestigeRatio?: number;
  /** Frequency deviation deltaF in kHz for FM */
  fmDeviationKHz: number;
  /** Enable FM pre-emphasis high-frequency boost filter (tau = 75 us) */
  fmPreEmphasisEnabled?: boolean;
  /** Phase sensitivity kp in rad for PM */
  pmSensitivityRad: number;
  /** Baseband message frequency in Hz */
  messageFreqHz: number;
  /** Baseband message amplitude (normalized 0..1) */
  messageAmplitude: number;
  messageSource: MessageSourceType;
  /** Optional directional azimuth (deg) & beamwidth (deg) for Yagi / directional */
  directional: boolean;
  azimuthDeg: number;
  beamwidthDeg: number;
  /** Legacy fields preserved for internal engine compatibility */
  bitRateKbps: number;
  bitSequence: string;
}

export interface ReceiverConfig {
  id: string;
  name: string;
  district: DistrictId;
  kind:
    | 'portable_radio'
    | 'home_radio'
    | 'car_radio'
    | 'rural_radio'
    | 'amateur_transceiver'
    | 'tv_receiver'
    | 'twoway_handset'
    | 'mobile_phone'
    | 'ground_dish';
  position: Vec3;
  antennaHeightM: number;
  tunedFreqMHz: number;
  /** Fine baseband tuning offset in Hz (±2000 Hz) for SSB pitch-shift & coherent alignment */
  fineTuningOffsetHz?: number;
  antennaGainDBi: number;
  /** Receiver front-end bandwidth in kHz */
  bandwidthKHz: number;
  /** Noise figure in dB */
  noiseFigureDB: number;
  /** Demodulator mode for AM: 'envelope' (distorts on overmodulation) or 'synchronous' */
  amDetector: 'envelope' | 'synchronous';
  /** RC envelope follower decay time constant in ms (0.3..15 ms) */
  envelopeRcTimeConstantMs?: number;
  /** Enable FM de-emphasis filter matching TX pre-emphasis */
  deEmphasisEnabled?: boolean;
  /** Enable simplified educational PLL phase tracker for PM / carrier lock */
  pmPllTrackingEnabled?: boolean;
  movable: boolean;
  /** Volume 0..1 for Web Audio playback */
  volume: number;
  muted: boolean;
  labelShort: string;
}

export interface ChannelEnvironmentConfig {
  /** Extra environmental / atmospheric / man-made noise in dB */
  extraNoiseDB: number;
  /** Enable terrain and building obstacle attenuation */
  obstaclesEnabled: boolean;
  /** Enable simplified 2-ray multipath fading model */
  multipathEnabled: boolean;
  /** Temperature in Kelvin (standard 290 K) */
  temperatureK: number;
}

export interface AmPowerBreakdown {
  carrierPowerW: number;
  sidebandPowerW: number;
  totalTxPowerW: number;
  efficiencyPct: number;
  carrierSavedPct: number;
}

export interface LinkBudgetResult {
  transmitterId: string;
  receiverId: string;
  worldDistanceUnits: number;
  distanceMeters: number;
  distanceKm: number;
  /** Free-Space Path Loss in dB via Friis model */
  fsplDB: number;
  /** Simplified obstacle & terrain diffraction loss in dB */
  obstacleLossDB: number;
  /** Directional antenna off-boresight pointing loss in dB */
  pointingLossDB: number;
  /** Receiver IF filter detuning loss in dB */
  tuningLossDB: number;
  /** Multipath fading delta in dB (0 if disabled) */
  multipathDeltaDB: number;
  /** Transmit power in dBm */
  txPowerDBm: number;
  /** Received signal power in dBm */
  rxPowerDBm: number;
  /** Thermal + extra channel noise power in dBm */
  noiseFloorDBm: number;
  /** Pre-detection Carrier-to-Noise Ratio in dB */
  snrPreDB: number;
  /** Post-demodulation output SNR in dB */
  snrPostDB: number;
  /** True if direct 3D ray clears terrain & building obstacles */
  lineOfSightClear: boolean;
  /** First Fresnel zone clearance ratio at worst obstruction */
  fresnelClearanceRatio: number;
  /** Names of obstacles intersecting the path */
  obstructingFeatures: string[];
  /** Transmission bandwidth in kHz (Carson's rule for FM, 2*fm for AM, etc.) */
  occupiedBandwidthKHz: number;
  /** Propagation delay in microseconds */
  propagationDelayUs: number;
  /** Qualitative reception classification paired with SNR thresholds */
  status: 'offline' | 'clear' | 'noisy' | 'weak' | 'lost' | 'detuned';
  /** True if AM modulation index > 1 */
  overmodulated: boolean;
}

export interface WaveformBundle {
  timeAxisMs: number[];
  message: number[];
  carrier: number[];
  modulated: number[];
  received: number[];
  demodulated: number[];
  envelopeUpper: number[];
  sampleRateHz: number;
  visualCarrierHz: number;
  overmodulated: boolean;
  modulationIndexEffective: number;
  fmBeta: number;
  carsonBandwidthKHz: number;
}

export interface SpectrumResult {
  freqsHz: number[];
  magnitudesLinear: number[];
  magnitudesDB: number[];
  peakFreqHz: number;
  peakMagnitudeDB: number;
}

export interface SamplingSimulationResult {
  continuousTimeMs: number[];
  continuousSignal: number[];
  sampleTimesMs: number[];
  sampledValues: number[];
  quantizedValues: number[];
  reconstructedSignal: number[];
  pamSignal: number[];
  pwmSignal: number[];
  ppmSignal: number[];
  nyquistRateHz: number;
  isAliased: boolean;
  apparentAliasFreqHz: number;
  theoreticalSqnrDB: number;
  measuredSqnrDB: number;
  quantizationBits: number;
  bitRateKbps: number;
}

export interface ConstellationPoint {
  i: number;
  q: number;
  idealI: number;
  idealQ: number;
  symbolIndex: number;
  bits: string;
  error: boolean;
}

export interface DigitalSimulationResult {
  scheme: DigitalModulationScheme;
  bits: number[];
  symbolsPerBit: number;
  timeAxisMs: number[];
  basebandI: number[];
  basebandQ: number[];
  modulated: number[];
  received: number[];
  constellation: ConstellationPoint[];
  ebN0DB: number;
  theoreticalBer: number;
  measuredBer: number;
  symbolRateKbaud: number;
  spectralEfficiencyBpsHz: number;
}
