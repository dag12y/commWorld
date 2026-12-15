import { DistrictId, TransmitterConfig } from './types';

export interface GuidedExperiment {
  id: string;
  number: number;
  title: string;
  district: DistrictId;
  focusTxId: string;
  focusRxId: string;
  objectives: string[];
  theory: string;
  equation: string;
  steps: string[];
  expectedObservation: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
  conclusion: string;
  presetTxPatch: Partial<TransmitterConfig>;
  presetRxFreqMHz?: number;
  presetExtraNoiseDB?: number;
  presetObstaclesEnabled?: boolean;
}

export const GUIDED_EXPERIMENTS: GuidedExperiment[] = [
  {
    id: 'exp-am-basics',
    number: 1,
    title: 'Understanding Amplitude Modulation',
    district: 'radio_station',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Observe how a low-frequency baseband message shapes the high-frequency carrier envelope.',
      'Measure the upper and lower sidebands around the carrier in the frequency domain.',
    ],
    theory:
      'In conventional Amplitude Modulation (AM), the carrier amplitude varies linearly with the normalized baseband message m(t). The transmitted spectrum contains the carrier plus two symmetric sidebands separated by ±fm.',
    equation: 's(t) = Ac [1 + μ m(t)] cos(2π fc t),   BW = 2 fm',
    steps: [
      'Apply the Experiment 1 preset to set the Radio Station to AM with μ = 0.7 and fm = 500 Hz.',
      'Open the Engineering Drawer and inspect the Modulated Waveform and Frequency Spectrum.',
      'Increase μ from 0.3 to 0.9 and notice how the envelope modulation depth grows without clipping.',
    ],
    expectedObservation:
      'The time-domain envelope smoothly mirrors the 500 Hz sine wave, and sideband peaks appear symmetrically around the carrier.',
    question: 'What happens to the AM envelope depth and occupied bandwidth when μ increases from 0.4 to 0.8 (at constant fm)?',
    options: [
      'Envelope depth doubles while occupied bandwidth remains 2·fm',
      'Both envelope depth and occupied bandwidth double',
      'Carrier frequency shifts upward proportionally',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Increasing μ transfers more power into the sidebands (increasing modulation depth) without changing the AM bandwidth 2·fm.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 0.7,
      messageFreqHz: 500,
      messageSource: 'sine',
      carrierFreqMHz: 1.02,
      powerWatts: 120,
    },
    presetRxFreqMHz: 1.02,
    presetExtraNoiseDB: 0,
  },
  {
    id: 'exp-am-overmod',
    number: 2,
    title: 'AM Overmodulation & Envelope Distortion',
    district: 'radio_station',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Identify the physical threshold μ = 1 in conventional AM.',
      'Observe phase reversal and envelope detector distortion when μ > 1.',
    ],
    theory:
      'An envelope detector only tracks |1 + μ m(t)|. When μ > 1, the term [1 + μ m(t)] becomes negative during message troughs, flipping carrier phase by 180° and folding the rectified envelope.',
    equation: 'μ = max|m_scaled(t)| / Ac > 1  ⇒  1 + μ m(t) < 0 (Phase Reversal)',
    steps: [
      'Apply the preset (μ = 1.5) and look at the Modulated vs Demodulated traces in the Engineering Drawer.',
      'Click Play Audio to hear the harmonic buzz caused by envelope clipping.',
      'Switch the receiver detector from Envelope to Synchronous in the inspector to compare.',
    ],
    expectedObservation:
      'The envelope detector produces severely distorted positive-folded peaks whenever 1 + μ m(t) crosses zero, whereas a synchronous product detector recovers the clean sine wave.',
    question: 'Why does a simple diode envelope detector distort an overmodulated AM signal (μ > 1)?',
    options: [
      'It rectifies only magnitude |1 + μ m(t)| and cannot sense the 180° carrier phase reversal',
      'The antenna radiates all energy into higher harmonics',
      'Free-space path loss increases above μ = 1',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Conventional AM must maintain μ ≤ 1 for distortion-free envelope detection; DSB-SC avoids carrier waste but requires a coherent product detector.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 1.5,
      messageFreqHz: 450,
      messageSource: 'sine',
      carrierFreqMHz: 1.02,
    },
    presetRxFreqMHz: 1.02,
    presetExtraNoiseDB: 0,
  },
  {
    id: 'exp-fm-deviation',
    number: 3,
    title: 'FM Frequency Deviation & Carson’s Bandwidth',
    district: 'park',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Relate frequency deviation Δf and modulation index β = Δf / fm to the FM waveform.',
      'Calculate occupied RF bandwidth using Carson’s rule.',
    ],
    theory:
      'In Frequency Modulation (FM), envelope amplitude remains constant while instantaneous frequency varies as fc + kf m(t). Higher deviation Δf spreads power across more Bessel sidebands.',
    equation: 'β = Δf / fm,   BT ≈ 2(Δf + fm) = 2(β + 1)fm',
    steps: [
      'Apply the preset to switch Signal Valley Station to FM at 98.5 MHz with Δf = 25 kHz.',
      'Inspect the constant-amplitude FM waveform and compare it with AM.',
      'Raise Δf from 5 kHz to 75 kHz and watch Carson’s bandwidth expand.',
    ],
    expectedObservation:
      'Carrier cycles visibly compress during message peaks and stretch during troughs while keeping constant peak amplitude.',
    question: 'For fm = 5 kHz and Δf = 25 kHz, what are β and Carson’s bandwidth BT?',
    options: [
      'β = 5 and BT = 60 kHz',
      'β = 0.2 and BT = 10 kHz',
      'β = 5 and BT = 30 kHz',
    ],
    correctOptionIndex: 0,
    conclusion:
      'FM trades larger RF bandwidth (Carson’s rule) for constant envelope immunity against amplitude noise.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      fmDeviationKHz: 25,
      messageFreqHz: 5000,
      messageSource: 'sine',
      carrierFreqMHz: 98.5,
    },
    presetRxFreqMHz: 98.5,
    presetExtraNoiseDB: 0,
  },
  {
    id: 'exp-am-fm-noise',
    number: 4,
    title: 'Comparing AM and FM Under Channel Noise',
    district: 'park',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Compare post-demodulation SNR of AM and FM under identical channel noise.',
      'Observe wideband FM noise-improvement threshold.',
    ],
    theory:
      'Additive noise directly corrupts the amplitude envelope of AM. Wideband FM suppresses amplitude variations via limiting and gains a processing advantage proportional to β² above threshold.',
    equation: 'SNRFM,out / SNRAM,out ∝ 1.5 β² (above threshold)',
    steps: [
      'Apply the preset (high channel noise +28 dB, AM mode) and record Post-Detection SNR.',
      'Switch transmitter modulation to FM (Δf = 35 kHz) without changing power or distance.',
      'Listen to the recovered audio in both modes.',
    ],
    expectedObservation:
      'At moderate pre-detection SNR, wideband FM achieves significantly higher post-detection SNR and cleaner audio than AM.',
    question: 'Why does wideband FM outperform AM under moderate additive noise?',
    options: [
      'Information is carried in zero-crossings/frequency rather than amplitude, yielding β² noise suppression',
      'FM waves suffer lower free-space path loss than AM at the same frequency',
      'FM transmitters double their radiated Watts automatically',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Wideband angle modulation provides substantial SNR improvement above threshold at the cost of wider spectrum.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 0.8,
      fmDeviationKHz: 35,
      messageFreqHz: 1000,
      carrierFreqMHz: 98.5,
      powerWatts: 50,
    },
    presetRxFreqMHz: 98.5,
    presetExtraNoiseDB: 28,
  },
  {
    id: 'exp-coverage-distance',
    number: 5,
    title: 'Radio Coverage & Free-Space Path Loss',
    district: 'mountain',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Verify the inverse-square law (6.02 dB loss per distance doubling).',
      'Explore terrain shadowing behind East Mountain Peak.',
    ],
    theory:
      'As electromagnetic wavefronts expand spherically, power flux density drops as 1/d². In decibels, Friis Free-Space Path Loss increases by 20 log10(2) ≈ 6.02 dB every time distance doubles.',
    equation: 'FSPL(dB) = 32.44 + 20 log10(fMHz) + 20 log10(dkm)',
    steps: [
      'Turn on the Coverage Map overlay from the left toolbar.',
      'Use the Move Receiver tool to drag the Park Radio closer to and farther from the broadcast tower.',
      'Select the Mountain Cabin Radio behind East Mountain Peak and inspect obstacle attenuation.',
    ],
    expectedObservation:
      'Doubling physical distance increases FSPL by ~6.02 dB; placing East Mountain Peak along the path adds diffraction attenuation.',
    question: 'At a fixed carrier frequency, if a listener walks from 1 km to 4 km away (clear LOS), how much does FSPL increase?',
    options: ['+12.04 dB', '+6.02 dB', '+3.01 dB'],
    correctOptionIndex: 0,
    conclusion:
      'Quadrupling distance (two doublings) adds 2 × 6.02 = 12.04 dB of free-space path loss.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      carrierFreqMHz: 98.5,
      powerWatts: 80,
    },
    presetRxFreqMHz: 98.5,
    presetObstaclesEnabled: true,
  },
  {
    id: 'exp-gain-power',
    number: 6,
    title: 'Antenna Gain & Transmission Power',
    district: 'radio_station',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-mountain',
    objectives: [
      'Quantify the link-budget impact of doubling transmitter power (+3.01 dB).',
      'Observe how directional antenna gain overcomes terrain/distance losses.',
    ],
    theory:
      'Effective Isotropic Radiated Power (EIRP) equals Pt(dBm) + Gt(dBi). Doubling Watts adds 10 log10(2) ≈ 3.01 dB, while increasing antenna gain concentrates energy toward receivers.',
    equation: 'Pr(dBm) = Pt(dBm) + Gt(dBi) + Gr(dBi) − FSPL(dB) − Lobs(dB)',
    steps: [
      'Select the Mountain Cabin Radio and note its Received Power (dBm).',
      'Double transmitter power from 50 W to 100 W and verify the +3.01 dB increase.',
      'Increase transmitter antenna gain Gt by 6 dBi and observe the new reception status.',
    ],
    expectedObservation:
      'Every doubling of transmit power adds 3.01 dB at the receiver; antenna gain adds dB-for-dB along the main lobe.',
    question: 'If transmitter power increases from 25 W to 100 W (4×), how much does Pr(dBm) rise?',
    options: ['+6.02 dB', '+4.00 dB', '+12.04 dB'],
    correctOptionIndex: 0,
    conclusion:
      'A 4× increase in linear power corresponds to 10 log10(4) = 6.02 dB across the entire link budget.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      carrierFreqMHz: 98.5,
      powerWatts: 50,
      antennaGainDBi: 3,
    },
    presetRxFreqMHz: 98.5,
    presetObstaclesEnabled: true,
  },
  {
    id: 'exp-tuning-interference',
    number: 7,
    title: 'Receiver Tuning & Band-Pass Selectivity',
    district: 'neighborhood',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-home',
    objectives: [
      'Understand how an RF/IF band-pass filter selects a desired station.',
      'Observe attenuation and muffled audio when a receiver is detuned.',
    ],
    theory:
      'A superheterodyne receiver uses a narrow band-pass filter centered on the tuned frequency. Tuning away from the transmitter carrier introduces steep skirt attenuation.',
    equation: 'L_tune(dB) ≈ 10 log10(1 + (Δf / (B_rx / 2))⁴)',
    steps: [
      'Select the Neighborhood Home Radio and verify it is tuned to 98.5 MHz.',
      'Adjust the receiver tuned frequency slightly to 98.9 MHz and observe Tuning Loss.',
      'Restore tuning to 98.5 MHz to lock back onto the station cleanly.',
    ],
    expectedObservation:
      'Moving outside the receiver passband causes tuning loss to spike, dropping SNR and muffling recovered audio.',
    question: 'Which receiver stage rejects adjacent stations outside the desired channel bandwidth?',
    options: [
      'Band-pass selectivity filter (RF/IF filter)',
      'Speaker voice coil',
      'Diode rectifier',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Frequency-selective band-pass filtering isolates the target carrier before demodulation.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      carrierFreqMHz: 98.5,
    },
    presetRxFreqMHz: 98.9,
  },
  {
    id: 'exp-fourier-analysis',
    number: 8,
    title: 'Fourier Analysis of Composite & Square Waves',
    district: 'engineering_lab',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Decompose square, triangular, and composite waveforms into harmonic sinusoids.',
      'Compare odd-harmonic decay between square (1/n) and triangle (1/n²) waves.',
    ],
    theory:
      'By Fourier’s theorem, any periodic signal is a sum of harmonically related sinusoids. A square wave contains odd harmonics weighted by 1/n, whereas a triangle wave decays much faster as 1/n².',
    equation: 'x_sq(t) = (4/π) Σ [sin((2k+1)ω0 t) / (2k+1)]',
    steps: [
      'Apply the preset (Square wave message at 400 Hz) and open the Engineering Drawer Spectrum tab.',
      'Identify the fundamental at 400 Hz and odd harmonics at 1200 Hz, 2000 Hz, 2800 Hz.',
      'Switch message source to Triangle and observe the steeper harmonic roll-off.',
    ],
    expectedObservation:
      'Only odd multiples of the fundamental frequency appear for symmetric square and triangle waves.',
    question: 'Why does a triangle wave sound softer and show weaker high-frequency harmonics than a square wave?',
    options: [
      'Its Fourier harmonic amplitudes roll off as 1/n² instead of 1/n',
      'It contains only even harmonics',
      'It has zero fundamental energy',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Time-domain smoothness directly governs frequency-domain spectral decay.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 0.7,
      messageSource: 'square',
      messageFreqHz: 400,
    },
    presetRxFreqMHz: 98.5,
  },
  {
    id: 'exp-sampling-aliasing',
    number: 9,
    title: 'Sampling Theorem & Aliasing',
    district: 'engineering_lab',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Verify the Nyquist criterion fs ≥ 2 fm.',
      'Observe spectral folding (aliasing) when undersampling a sinusoid.',
    ],
    theory:
      'Sampling at rate fs creates spectral copies every ±k·fs. When fs < 2·fmax, adjacent replicas overlap and reconstruct a false lower-frequency alias.',
    equation: 'fs ≥ 2 fmax (Nyquist Rate),   f_alias = |fm − round(fm / fs) · fs|',
    steps: [
      'Open the Engineering Lab (or Bottom Drawer → Sampling & PCM tab).',
      'Set Signal Frequency fm = 200 Hz and Sample Rate fs = 1000 Hz (above 400 Hz Nyquist).',
      'Lower fs to 300 Hz and observe the reconstructed wave folding into a 100 Hz alias.',
    ],
    expectedObservation:
      'Below fs = 400 Hz, the sinc-reconstructed curve oscillates at 100 Hz instead of the true 200 Hz input.',
    question: 'If a 200 Hz sine wave is sampled at 300 Hz, what apparent alias frequency is reconstructed?',
    options: ['100 Hz', '500 Hz', '200 Hz'],
    correctOptionIndex: 0,
    conclusion:
      'An anti-aliasing low-pass filter before the sampler and fs ≥ 2 fmax are mandatory in every digital transceiver.',
    presetTxPatch: { enabled: true },
  },
  {
    id: 'exp-pcm-quantization',
    number: 10,
    title: 'PCM & Quantization Noise',
    district: 'engineering_lab',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Relate quantization bit depth b to quantization levels L = 2^b and bit rate.',
      'Verify the +6.02 dB SQNR improvement per added bit.',
    ],
    theory:
      'Pulse Code Modulation (PCM) maps continuous amplitudes to L = 2^b discrete levels, introducing uniform quantization noise whose Signal-to-Quantization-Noise Ratio grows by ~6.02 dB per bit.',
    equation: 'SQNR(dB) ≈ 6.02 b + 1.76,   Rb = b · fs',
    steps: [
      'Open the Engineering Lab → Sampling & PCM tab.',
      'Set Bit Depth b = 3 bits (8 levels) and inspect the staircase quantization error.',
      'Increase b to 8 bits and watch measured SQNR climb by ~30 dB.',
    ],
    expectedObservation:
      'Each extra bit halves the quantization step size and adds approximately 6.02 dB to SQNR.',
    question: 'Approximately how much does adding 2 bits of PCM resolution improve SQNR?',
    options: ['+12.04 dB', '+6.02 dB', '+3.01 dB'],
    correctOptionIndex: 0,
    conclusion:
      'High-fidelity digital audio (16-bit PCM) reaches ~98 dB dynamic range at the cost of higher bit rate Rb = b·fs.',
    presetTxPatch: { enabled: true },
  },
  {
    id: 'exp-digital-constellation',
    number: 11,
    title: 'Digital Modulation & Constellation Diagrams',
    district: 'digital_district',
    focusTxId: 'tx-cell',
    focusRxId: 'rx-mobile',
    objectives: [
      'Visualize I/Q symbol mapping for BPSK, QPSK, and 16-QAM.',
      'Understand the trade-off between bits per symbol and minimum Euclidean distance.',
    ],
    theory:
      'Digital modulation encodes k bits per symbol onto orthogonal In-phase (I) and Quadrature (Q) carriers. Packing 16 symbols (16-QAM) doubles spectral efficiency over QPSK but shrinks noise margin.',
    equation: 'η = log2(M) bps/Hz,   Rs = Rb / log2(M)',
    steps: [
      'Select the Digital Cellular Tower (1850 MHz) and Mobile Phone in the Digital District.',
      'Open the Engineering Drawer → Digital & Constellation tab.',
      'Switch between BPSK (1 bit/sym), QPSK (2 bits/sym), and 16-QAM (4 bits/sym).',
    ],
    expectedObservation:
      '16-QAM packs 16 distinct points onto the I/Q plane, leaving smaller decision regions than BPSK or QPSK.',
    question: 'How many bits per symbol does QPSK transmit compared to BPSK?',
    options: [
      '2 bits per symbol (twice the spectral efficiency)',
      '4 bits per symbol',
      '1 bit per symbol',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Higher-order QAM boosts data throughput when SNR is high, while BPSK/QPSK preserve reliability in poor channels.',
    presetTxPatch: {
      enabled: true,
      isDigital: true,
      digitalModulation: 'QPSK',
      bitRateKbps: 128,
    },
    presetRxFreqMHz: 1850,
    presetExtraNoiseDB: 0,
  },
  {
    id: 'exp-digital-ber',
    number: 12,
    title: 'Channel Noise & Bit Error Rate (BER)',
    district: 'digital_district',
    focusTxId: 'tx-cell',
    focusRxId: 'rx-mobile',
    objectives: [
      'Observe noisy constellation cloud dispersion as Eb/N0 drops.',
      'Compare measured Monte-Carlo BER against theoretical Q-function curves.',
    ],
    theory:
      'AWGN perturbs each received (I, Q) symbol with Gaussian variance σ² = N0/2. Whenever noise pushes a symbol across a decision boundary, a bit error occurs.',
    equation: 'Pb(BPSK/QPSK) = Q(√(2 Eb / N0))',
    steps: [
      'Apply the preset (16-QAM in the Digital District) and raise Channel Extra Noise.',
      'Watch constellation points cross the decision grid lines (highlighted in coral red).',
      'Switch from 16-QAM down to QPSK or BPSK and see how BER drops sharply.',
    ],
    expectedObservation:
      'Under low Eb/N0, 16-QAM suffers frequent symbol errors while BPSK remains robust.',
    question: 'In adaptive cellular networks (4G/5G), what happens when a user moves far from a tower and SNR falls?',
    options: [
      'The link steps down from 16-QAM/64-QAM to QPSK or BPSK to keep BER low',
      'The tower increases constellation order to 256-QAM',
      'The receiver switches to analog AM',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Modern wireless links continuously adapt modulation order to match instantaneous channel Eb/N0.',
    presetTxPatch: {
      enabled: true,
      isDigital: true,
      digitalModulation: 'QAM16',
      bitRateKbps: 256,
    },
    presetRxFreqMHz: 1850,
    presetExtraNoiseDB: 16,
  },
];
