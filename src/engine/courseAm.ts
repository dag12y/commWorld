import { PROCESSING_SAMPLE_RATE, runEndToEndSignalSession } from './dspPipeline';
import { computeSpectrum } from './fft';
import type { ReceiverConfig, SsbSideband, TransmitterConfig } from './types';
import { generateGrayscaleTestPattern, simulateVsbTvTransmission } from './vsbVideo';
import { mean, range } from './courseFoundations';

export const AM_LESSONS = {
  am: {
    scheme: 'AM', title: 'Conventional AM', station: 'Broadcast radio', experiment: 'exp-am-overmod',
    observation: 'Switch from envelope to synchronous detection and compare the recovered sound.',
  },
  'dsb-sc': {
    scheme: 'DSB-SC', title: 'DSB-SC', station: 'Engineering lab', experiment: 'exp-dsb-sc',
    observation: 'Increase the local oscillator phase error toward 90° and listen for the recovered level to drop.',
  },
  ssb: {
    scheme: 'SSB', title: 'SSB', station: 'Amateur radio', experiment: 'exp-ssb-usb-lsb',
    observation: 'Change receiver fine tuning and listen for the frequency shift in the recovered audio.',
  },
  vsb: {
    scheme: 'VSB', title: 'VSB', station: 'TV studio and living-room TV', experiment: 'exp-vsb-tv',
    observation: 'Narrow the receiver bandwidth and look for a loss of detail in the recovered picture.',
  },
} as const;

export type AmLessonId = keyof typeof AM_LESSONS;
export const AM_LESSON_IDS = Object.keys(AM_LESSONS) as AmLessonId[];

export function parseAmLesson(value: string | null): AmLessonId | undefined {
  return AM_LESSON_IDS.find((id) => id === value);
}

export const AM_CARRIER_HZ = 6000;
export const AM_MESSAGE_HZ = 1500;

export interface CourseAmSettings {
  lesson: AmLessonId;
  index: number;
  detector: ReceiverConfig['amDetector'];
  phaseDeg: number;
  sideband: SsbSideband;
  fineOffsetHz: number;
  vestige: number;
  receiverBandwidth: number;
}

export function runCourseAm(settings: CourseAmSettings) {
  const { lesson, index, detector, phaseDeg, sideband, fineOffsetHz, vestige, receiverBandwidth } = settings;
  const fs = PROCESSING_SAMPLE_RATE;
  const duration = 4096 / fs;
  const samples = Float32Array.from(range(4096, (i) => {
    const primary = Math.sin(2 * Math.PI * AM_MESSAGE_HZ * i / fs);
    return lesson === 'vsb' ? 0.55 * primary + 0.4 * Math.sin(2 * Math.PI * 93.75 * i / fs) : primary;
  }));
  const tx: TransmitterConfig = {
    id: 'course-tx', name: 'Lab transmitter', district: 'engineering_lab', kind: 'lab',
    position: { x: 0, y: 0, z: 0 }, antennaHeightM: 5, enabled: true,
    carrierFreqMHz: 1, powerWatts: 100, antennaGainDBi: 1,
    modulation: AM_LESSONS[lesson].scheme, digitalModulation: 'ASK', isDigital: false,
    modulationIndex: index, ssbSideband: sideband, vsbVestigeRatio: vestige,
    fmDeviationKHz: 0, pmSensitivityRad: 0,
    messageFreqHz: AM_MESSAGE_HZ, messageAmplitude: 1, messageSource: 'sine',
    directional: false, azimuthDeg: 0, beamwidthDeg: 360, bitRateKbps: 1, bitSequence: '',
  };
  const rx: ReceiverConfig = {
    id: 'course-rx', name: 'Lab receiver', district: 'engineering_lab', kind: 'portable_radio',
    position: { x: 1, y: 0, z: 0 }, antennaHeightM: 5, tunedFreqMHz: tx.carrierFreqMHz,
    antennaGainDBi: 0, bandwidthKHz: lesson === 'vsb' ? receiverBandwidth : 160, noiseFigureDB: 2,
    amDetector: detector, movable: false, volume: 1, muted: false, labelShort: 'RX',
  };
  const session = runEndToEndSignalSession({
    source: {
      id: 'course-tone', label: 'Worked tone', sourceType: 'sine', samples, sampleRate: fs,
      durationSec: duration, trimStartSec: 0, trimEndSec: duration,
    },
    conditioner: { inputGain: 1, highPassHz: 5, lowPassHz: 9000, normalize: false },
    tx, rx,
    env: { extraNoiseDB: 0, obstaclesEnabled: false, multipathEnabled: false, temperatureK: 290 },
    rxDsp: {
      loPhaseOffsetRad: lesson === 'dsb-sc' ? phaseDeg * Math.PI / 180 : 0,
      loFreqOffsetHz: lesson === 'ssb' ? fineOffsetHz : 0,
      interferenceEnabled: false, interferenceFreqHz: 0, interferenceLevelDB: 0, playbackNormalize: false,
    },
  });

  // Translate the shared complex baseband into a visible real passband at 6 kHz.
  const first = 512;
  const length = 2048;
  const passband = range(length, (i) => {
    const phase = 2 * Math.PI * AM_CARRIER_HZ * (first + i) / fs;
    return session.txComplexI[first + i] * Math.cos(phase) - session.txComplexQ[first + i] * Math.sin(phase);
  });
  const original = Array.from(session.conditionedMessage.slice(first, first + length));
  const recovered = Array.from(session.demodulatedRaw.slice(first, first + length));
  const spectrum = computeSpectrum(passband, fs, false);
  return {
    timeMs: range(length, (i) => i * 1000 / fs), passband, original, recovered, spectrum,
    recoveredRms: Math.sqrt(mean(recovered.map((sample) => sample ** 2))),
    recoveredPeakHz: computeSpectrum(recovered, fs).peakFreqHz,
    bandwidth: AM_MESSAGE_HZ * (lesson === 'ssb' ? 1 : lesson === 'vsb' ? 1 + 1.15 * vestige : 2),
  };
}

export function runCourseTv(vestige: number, receiverBandwidth: number) {
  return simulateVsbTvTransmission({
    sourceFrame: generateGrayscaleTestPattern('checker_resolution'),
    vestigeRatio: vestige, rxBandwidthKHz: receiverBandwidth, snrPreDB: 50,
  });
}
