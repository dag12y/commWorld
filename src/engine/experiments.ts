import { DistrictId, TransmitterConfig } from './types';

export interface GuidedExperiment {
  id: string;
  number: number;
  chapter: 1 | 2 | 3 | 4;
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
  presetRxFineOffsetHz?: number;
  presetRxBandwidthKHz?: number;
  presetAmDetector?: 'envelope' | 'synchronous';
  presetExtraNoiseDB?: number;
  presetObstaclesEnabled?: boolean;
  presetInterferenceEnabled?: boolean;
  openLabTab?: 'waveforms' | 'spectrum' | 'foundations' | 'tv_pll' | 'circuits' | 'equations';
}

export const GUIDED_EXPERIMENTS: GuidedExperiment[] = [
  // CHAPTER 1 — Foundations, Signals, Fourier, Random Processes & Noise
  {
    id: 'exp-voice-end-to-end',
    number: 1,
    chapter: 1,
    title: 'Ch 1 · Communication System Elements & Voice Chain',
    district: 'radio_station',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Trace the 5 foundational blocks: Information Source, Transmitter, Channel, Receiver, and Destination.',
      'Record your own voice or upload audio inside the Broadcast Booth and recover it at the Park Radio.',
    ],
    theory:
      'Every analog communication system converts an information message m(t) into a signal s(t) suited for channel propagation, transmits it over a noisy medium r(t) = αs(t) + n(t), and extracts an estimate m̂(t) at the destination.',
    equation: 'm(t) [Source] → s(t) [TX] → r(t) = αs(t) + n(t) [Channel] → m̂(t) [RX]',
    steps: [
      'Click "Follow My Signal" or open the Studio Microphone to record a short speech clip.',
      'Step through Audio Conditioning, Modulation, Tower Antenna, and Channel Noise across Signal Valley.',
      'Play Original vs. Recovered audio at the Park Portable Radio speaker and inspect delay & correlation.',
    ],
    expectedObservation:
      'Your real voice buffer flows through every DSP stage and changes immediately whenever channel noise or detuning changes.',
    question: 'Why must baseband speech (~0.1–4 kHz) be modulated onto an RF carrier for radio broadcast?',
    options: [
      'Efficient antenna sizes scale with wavelength λ = c/f; MHz carriers allow compact practical antennas and channel sharing',
      'Microphones can only radiate electromagnetic waves above 1 GHz',
      'Modulation eliminates all thermal noise in the receiver',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Carrier modulation enables practical antenna dimensions, frequency-division multiplexing, and noise/bandwidth trade-offs.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      fmDeviationKHz: 25,
      carrierFreqMHz: 98.5,
      powerWatts: 120,
    },
    presetRxFreqMHz: 98.5,
    presetRxBandwidthKHz: 180,
    presetExtraNoiseDB: 0,
    presetObstaclesEnabled: true,
    presetInterferenceEnabled: false,
    openLabTab: 'waveforms',
  },
  {
    id: 'exp-fourier-analysis',
    number: 2,
    chapter: 1,
    title: 'Ch 1 · Fourier Synthesis & Frequency-Domain Spectra',
    district: 'engineering_lab',
    focusTxId: 'tx-lab-dsb',
    focusRxId: 'rx-park',
    objectives: [
      'Build composite periodic signals from harmonics and observe how odd-harmonic roll-off governs square vs. triangle spectra.',
      'Compare time-domain waveforms directly with single-sided FFT spectra.',
    ],
    theory:
      'Fourier analysis decomposes periodic waveforms into harmonically related sinusoids. A square wave decays slowly as 1/n, whereas a continuous triangle wave decays rapidly as 1/n², concentrating energy in lower harmonics.',
    equation: 'x_sq(t) = (4/π) Σ [sin((2k+1)ω0 t) / (2k+1)],   |X_tri(n)| ∝ 1/n²',
    steps: [
      'Load this preset and open the Engineering Drawer → Foundations / Spectrum tabs.',
      'Observe the fundamental peak and odd harmonics (3·f0, 5·f0, 7·f0) in |M(f)|.',
      'Experiment with custom harmonic sliders in the Chapter 1 Fourier Builder.',
    ],
    expectedObservation:
      'Discontinuous edges in square waves require strong high-frequency harmonics; smoother waves occupy narrower baseband bandwidth.',
    question: 'Why does a triangle wave exhibit weaker high-frequency harmonics than a square wave?',
    options: [
      'Its waveform is continuous (no step jumps), so Fourier coefficients roll off faster as 1/n² instead of 1/n',
      'It contains only even harmonics',
      'It has zero fundamental component',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Time-domain smoothness determines spectral compactness—a foundational principle for analog channel bandwidth.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 0.7,
      messageSource: 'square',
      messageFreqHz: 400,
    },
    presetRxFreqMHz: 14.2,
    openLabTab: 'foundations',
  },
  {
    id: 'exp-noise-random-process',
    number: 3,
    chapter: 1,
    title: 'Ch 1 · Random Processes, Autocorrelation, PSD & Noise Types',
    district: 'engineering_lab',
    focusTxId: 'tx-lab-dsb',
    focusRxId: 'rx-park',
    objectives: [
      'Inspect multiple realizations of a random process and compute sample autocorrelation Rx(τ) and PSD Sx(f).',
      'Distinguish amplitude probability distribution (Gaussian vs. Uniform) from spectral color (White vs. Colored) and Thermal noise.',
    ],
    theory:
      'White noise has a flat power spectral density Sx(f) = N0/2 and an impulsive autocorrelation Rx(τ) = σ²δ(τ), meaning distinct samples are uncorrelated. Filtering white noise creates Colored noise with widened Rx(τ)—yet its amplitude remains Gaussian!',
    equation: 'Sx(f) = F{ Rx(τ) } (Wiener-Khinchin),   N_thermal = k_B · T · B',
    steps: [
      'Open Engineering Drawer → Foundations and select the Noise & Random Processes bench.',
      'Switch between "Gaussian + White", "Gaussian + Colored (LPF)", "Uniform + White", and "Thermal (T in K)".',
      'Compare the amplitude histogram, autocorrelation width Rx(τ), and PSD flatness Sx(f).',
    ],
    expectedObservation:
      'Gaussian White has a flat PSD and impulse Rx(τ); Colored Gaussian keeps a bell histogram while narrowing PSD and widening Rx(τ).',
    question: 'Are "Gaussian noise" and "White noise" mutually exclusive categories?',
    options: [
      'No—"Gaussian" describes amplitude probability density, while "White" describes a flat power spectral density across frequency',
      'Yes—Gaussian noise can never have a flat frequency spectrum',
      'Yes—White noise always has zero variance',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Thermal receiver noise in communication channels is simultaneously Gaussian in amplitude and White across practical RF bandwidths (AWGN).',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'DSB-SC',
      carrierFreqMHz: 14.2,
    },
    presetRxFreqMHz: 14.2,
    presetExtraNoiseDB: 14,
    openLabTab: 'foundations',
  },

  // CHAPTER 2 — Amplitude Modulation (AM, DSB-SC, SSB, VSB)
  {
    id: 'exp-am-overmod',
    number: 4,
    chapter: 2,
    title: 'Ch 2 · Conventional AM, Power Efficiency & Overmodulation',
    district: 'radio_station',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Observe carrier power Pc vs. sideband power Psb and efficiency η = μ²/(2 + μ²) for conventional AM.',
      'Compare Envelope Detection vs. Coherent Synchronous Detection when μ > 1 (overmodulation).',
    ],
    theory:
      'Conventional AM transmits a strong unmodulated carrier so low-cost envelope detectors work cleanly for μ ≤ 1, at the cost of ≤ 33.3% sinusoidal power efficiency. Above μ = 1, [1 + μm(t)] reverses sign and diode rectification folds the waveform.',
    equation: 's(t) = Ac[1 + μ m(t)]cos(ωct),   η = Psb / Ptotal = μ² / (2 + μ²)',
    steps: [
      'Load this preset (AM with μ = 1.55) and play Recovered Audio with Envelope Detection selected.',
      'Notice the harsh harmonic distortion and high RMS error, then adjust RC time constant to inspect diagonal clipping.',
      'Switch AM Detector to Synchronous (Coherent) and hear clean recovery immediately.',
    ],
    expectedObservation:
      'Envelope detection distorts sharply when μ > 1, whereas synchronous coherent detection tracks sign reversals cleanly.',
    question: 'At μ = 1.0 with a pure sinusoidal tone, what fraction of conventional AM power actually carries information in the sidebands?',
    options: [
      '33.3% in the two sidebands (66.7% is spent in the unmodulated carrier)',
      '100% in the sidebands',
      '50% in the carrier and 50% in one sideband',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Conventional AM sacrifices power efficiency to simplify millions of low-cost broadcast receivers.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 1.55,
      messageFreqHz: 450,
      carrierFreqMHz: 1.02,
      powerWatts: 120,
    },
    presetRxFreqMHz: 1.02,
    presetRxBandwidthKHz: 60,
    presetAmDetector: 'envelope',
    presetExtraNoiseDB: 0,
    openLabTab: 'waveforms',
  },
  {
    id: 'exp-dsb-sc',
    number: 5,
    chapter: 2,
    title: 'Ch 2 · DSB-SC Carrier Suppression & Coherent Phase Error',
    district: 'engineering_lab',
    focusTxId: 'tx-lab-dsb',
    focusRxId: 'rx-park',
    objectives: [
      'Verify carrier suppression in DSB-SC (0% carrier waste, 100% sideband efficiency).',
      'Observe how Receiver Local Oscillator phase offset θ_LO attenuates recovered speech by cos(θ_LO).',
    ],
    theory:
      'Double-Sideband Suppressed Carrier removes the DC carrier term, putting 100% of power into the sidebands fc ± fm. Because its envelope flips polarity on zero crossings, coherent product detection with a phase-locked LO is mandatory.',
    equation: 's(t) = m(t)cos(ωct),   m̂(t) = ½ m(t) cos(θ_LO)',
    steps: [
      'Load this preset to inspect DSB-SC from the Analog Lab Bench.',
      'Notice the figure-8 phase-reversing envelope and zero carrier spike in the Spectrum Analyzer.',
      'Sweep Receiver LO Phase Offset from 0° toward 90° and listen to the quadrature null.',
    ],
    expectedObservation:
      'At θ_LO = 90°, recovered amplitude collapses to zero (quadrature null effect).',
    question: 'What happens to a DSB-SC signal if demodulated by a simple diode envelope detector?',
    options: [
      'It produces severe distortion equal to full-wave rectification |m(t)| because carrier phase inversions are lost',
      'It recovers m(t) without any distortion',
      'It automatically converts DSB-SC into FM',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Suppressing the carrier saves ≥ 66.7% power but requires coherent carrier synchronization at the receiver.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'DSB-SC',
      messageSource: 'voice_demo',
      carrierFreqMHz: 14.2,
      powerWatts: 90,
    },
    presetRxFreqMHz: 14.2,
    presetRxBandwidthKHz: 45,
    presetExtraNoiseDB: 0,
    openLabTab: 'waveforms',
  },
  {
    id: 'exp-ssb-usb-lsb',
    number: 6,
    chapter: 2,
    title: 'Ch 2 · Single Sideband (USB/LSB) & Fine-Tuning Pitch Shift',
    district: 'amateur_station',
    focusTxId: 'tx-amateur',
    focusRxId: 'rx-amateur',
    objectives: [
      'Compare Upper Sideband (USB) and Lower Sideband (LSB) spectrum conservation (BW = fm, half of DSB-SC).',
      'Adjust Receiver Fine Tuning (±Hz) to hear authentic "Donald Duck" SSB pitch-shift distortion.',
    ],
    theory:
      'SSB transmits only one sideband using Hilbert quadrature cancellation: s(t) = m(t)cos(ωct) ∓ m̂_H(t)sin(ωct). Because there is no carrier reference, even a small LO frequency mismatch Δf shifts every voice harmonic linearly by Δf Hz.',
    equation: 's_SSB(t) = m(t)cos(ωct) ∓ m̂_H(t)sin(ωct),   B_SSB = fm',
    steps: [
      'Fly to the Amateur Radio Station and load SSB (USB) at 14.20 MHz.',
      'Toggle between USB and LSB and inspect the Spectrum Analyzer and I/Q Hilbert components.',
      'Slide Receiver Fine Tuning Offset to +350 Hz or -350 Hz and play Recovered Audio to hear SSB frequency-shift voice distortion.',
    ],
    expectedObservation:
      'SSB halves occupied RF bandwidth compared to AM/DSB-SC, and ±300 Hz mistuning shifts audio pitch unnaturally.',
    question: 'Why does a ±300 Hz tuning error on an SSB radio distort human speech into a "Donald Duck" sound?',
    options: [
      'Without a carrier reference, mixing shifts every baseband harmonic linearly by ±300 Hz, breaking harmonic integer ratios',
      'It doubles the transmitter power',
      'It flips the antenna polarization',
    ],
    correctOptionIndex: 0,
    conclusion:
      'SSB delivers maximum analog spectral efficiency (B = fm) at the price of tight receiver frequency stability.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'SSB',
      ssbSideband: 'USB',
      carrierFreqMHz: 14.2,
      powerWatts: 100,
    },
    presetRxFreqMHz: 14.2,
    presetRxFineOffsetHz: 0,
    presetRxBandwidthKHz: 28,
    presetExtraNoiseDB: 0,
    openLabTab: 'spectrum',
  },
  {
    id: 'exp-vsb-tv',
    number: 7,
    chapter: 2,
    title: 'Ch 2 · Vestigial Sideband (VSB) & Analog Television Broadcast',
    district: 'tv_station',
    focusTxId: 'tx-tv',
    focusRxId: 'rx-tv',
    objectives: [
      'Transmit an actual grayscale television test pattern through an asymmetric VSB vestigial filter and AWGN channel.',
      'Observe how vestige width, noise, multipath ghosting, and RX bandwidth alter the reconstructed TV picture and PSNR.',
    ],
    theory:
      'Video signals extend down to DC and very low frame/line frequencies, making brick-wall SSB filtering impractical. VSB transmits one full sideband plus a small odd-symmetric vestige of the other so H(fc − f) + H(fc + f) = const, enabling distortionless coherent detection.',
    equation: 'B_VSB = fm (1 + v_vestige),   H(fc − f) + H(fc + f) = 2',
    steps: [
      'Load this preset and open Engineering Drawer → VSB TV & PLL (or inspect the Living Room TV inside Maple Street House).',
      'Switch test patterns (SMPTE Bars, Circle Target, Resolution Checker) or upload your own image.',
      'Adjust Vestigial Filter Width, Channel Noise, and 2-Ray Multipath to observe snow static, TV ghosting, and PSNR changes.',
    ],
    expectedObservation:
      'The reconstructed living-room TV image is computed from the actual VSB-modulated, channel-corrupted, and demodulated 1D video waveform.',
    question: 'Why did analog broadcast television adopt VSB instead of pure SSB?',
    options: [
      'Video contains crucial low-frequency/DC luminance components that cannot be cleanly separated by a sharp SSB filter without phase distortion',
      'VSB uses less bandwidth than SSB',
      'TV antennas cannot receive SSB waves',
    ],
    correctOptionIndex: 0,
    conclusion:
      'VSB compromises gracefully between DSB bandwidth and SSB realizability for broadband video signals.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'VSB',
      vsbVestigeRatio: 0.25,
      carrierFreqMHz: 67.25,
      powerWatts: 180,
    },
    presetRxFreqMHz: 67.25,
    presetRxBandwidthKHz: 140,
    presetExtraNoiseDB: 6,
    openLabTab: 'tv_pll',
  },

  // CHAPTER 3 — Angle Modulation (FM & PM)
  {
    id: 'exp-fm-deviation',
    number: 8,
    chapter: 3,
    title: 'Ch 3 · FM Deviation, β Index & Carson’s Bandwidth Rule',
    district: 'park',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Relate frequency sensitivity / deviation Δf and modulation index β = Δf / fm to instantaneous frequency fi(t).',
      'Calculate occupied RF bandwidth via Carson’s Rule BT = 2(Δf + fm) and inspect Bessel sideband spreading.',
    ],
    theory:
      'In FM, envelope amplitude stays constant while instantaneous frequency varies linearly with the message: fi(t) = fc + kf m(t). Raising β spreads sideband power across wider RF spectrum.',
    equation: 'β = Δf / fm,   BT ≈ 2(Δf + fm) = 2(β + 1)fm',
    steps: [
      'Load FM at 98.5 MHz (Δf = 25 kHz, fm = 5000 Hz → β = 5).',
      'Inspect the constant-amplitude FM waveform, Instantaneous Frequency plot, and Spectrum Analyzer.',
      'Compare narrowband FM (Δf = 4 kHz) against wideband FM (Δf = 65 kHz).',
    ],
    expectedObservation:
      'Carrier cycles visibly compress on positive peaks and expand on troughs while envelope amplitude remains flat.',
    question: 'For fm = 5 kHz and peak frequency deviation Δf = 25 kHz, what are β and Carson’s bandwidth BT?',
    options: [
      'β = 5 and BT = 60 kHz',
      'β = 0.2 and BT = 10 kHz',
      'β = 5 and BT = 30 kHz',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Carson’s rule captures ~98%+ of FM signal power and scales receiver IF bandwidth requirements.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      fmDeviationKHz: 25,
      messageFreqHz: 5000,
      messageSource: 'sine',
      carrierFreqMHz: 98.5,
      powerWatts: 120,
    },
    presetRxFreqMHz: 98.5,
    presetRxBandwidthKHz: 200,
    presetExtraNoiseDB: 0,
    openLabTab: 'spectrum',
  },
  {
    id: 'exp-fm-preemphasis',
    number: 9,
    chapter: 3,
    title: 'Ch 3 · FM Discriminator & Pre-Emphasis / De-Emphasis',
    district: 'radio_station',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-home',
    objectives: [
      'Understand why FM discriminator output noise PSD grows parabolically as f².',
      'Hear and measure high-frequency hiss suppression when TX Pre-Emphasis + RX De-Emphasis (τ = 75 μs) are enabled.',
    ],
    theory:
      'Because an FM discriminator differentiates phase, flat white channel noise becomes triangular voltage noise (PSD ∝ f²) at high audio frequencies. Pre-emphasizing speech highs before modulation and de-emphasizing at the receiver restores flat audio while suppressing high-frequency hiss.',
    equation: 'S_n,FM(f) ∝ f²,   H_pre(f)·H_de(f) = 1',
    steps: [
      'Load this noisy FM channel (+22 dB noise) with Pre-Emphasis initially off.',
      'Play Recovered Audio and note high-frequency hiss & Output SNR.',
      'Enable FM Pre-Emphasis (TX) + De-Emphasis (RX) in the Device Inspector and compare clarity.',
    ],
    expectedObservation:
      'Enabling the matched pre-emphasis / de-emphasis pair lowers high-frequency hiss and improves post-detection SNR.',
    question: 'Why does FM broadcast apply Pre-Emphasis at the transmitter and De-Emphasis at the receiver?',
    options: [
      'FM demodulator noise rises as f² at high audio frequencies; de-emphasis attenuates that high-frequency noise while pre-emphasis keeps signal flat',
      'To convert FM into conventional AM',
      'To eliminate free-space path loss',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Pre-emphasis and de-emphasis give commercial FM an extra ~3.5+ dB effective audio SNR boost.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      fmDeviationKHz: 25,
      fmPreEmphasisEnabled: true,
      messageSource: 'voice_demo',
      carrierFreqMHz: 98.5,
      powerWatts: 90,
    },
    presetRxFreqMHz: 98.5,
    presetRxBandwidthKHz: 180,
    presetExtraNoiseDB: 22,
    openLabTab: 'waveforms',
  },
  {
    id: 'exp-pm-pll',
    number: 10,
    chapter: 3,
    title: 'Ch 3 · Phase Modulation (PM), FM vs. PM & PLL Tracking',
    district: 'twoway_zone',
    focusTxId: 'tx-twoway',
    focusRxId: 'rx-twoway',
    objectives: [
      'Contrast PM (phase proportional to m(t), frequency proportional to dm/dt) with FM (frequency proportional to m(t)).',
      'Inspect a simplified educational Phase-Locked Loop (PLL) tracking carrier phase and phase error e_φ(t).',
    ],
    theory:
      'FM and PM are dual forms of angle modulation: PM sets θ(t) = kp m(t) so instantaneous frequency tracks the derivative dm/dt; FM integrates m(t) so fi(t) tracks m(t) directly. A PLL uses a phase detector, loop filter, and VCO to track phase changes continuously.',
    equation: 's_PM(t) = Ac cos(ωct + kp m(t)),   fi_PM(t) = fc + (kp/2π) dm/dt',
    steps: [
      'Fly to the Two-Way Radio Area and load PM mode with a triangle/square message.',
      'Open Engineering Drawer → VSB TV & PLL to inspect instantaneous phase, instantaneous frequency, and PLL phase error.',
      'Toggle PLL Tracking on the receiver and switch between PM and FM to see why PM frequency spikes on sharp edges.',
    ],
    expectedObservation:
      'For a triangle/square message, PM produces frequency spikes at waveform corners (derivative of m(t)), whereas FM frequency mirrors m(t) directly.',
    question: 'If the message m(t) is a square wave, what does the instantaneous frequency fi(t) of a PM signal look like?',
    options: [
      'Sharp impulses/spikes at the square-wave transitions (proportional to dm/dt), zero between transitions',
      'A flat constant frequency at all times',
      'An identical square wave',
    ],
    correctOptionIndex: 0,
    conclusion:
      'PM and FM differ by differentiation/integration of the modulating waveform—explaining why PM phase-steps require bounded kp.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'PM',
      pmSensitivityRad: 1.4,
      messageSource: 'triangle',
      messageFreqHz: 400,
      carrierFreqMHz: 46.5,
      powerWatts: 15,
    },
    presetRxFreqMHz: 46.5,
    presetRxBandwidthKHz: 80,
    presetExtraNoiseDB: 4,
    openLabTab: 'tv_pll',
  },

  // CHAPTER 4 — Noise Performance, Selectivity, Link Budgets & System Comparison
  {
    id: 'exp-am-fm-noise',
    number: 11,
    chapter: 4,
    title: 'Ch 4 · Noise Effects & FM vs. AM Trade-off Comparison',
    district: 'park',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Compare AM, DSB-SC, SSB, VSB, FM, and PM on the exact same voice clip and channel conditions.',
      'Verify FM β² noise suppression above threshold and bandwidth-vs-SNR trade-offs.',
    ],
    theory:
      'At equal transmitted power and moderate input SNR above threshold, wideband FM suppresses amplitude noise via limiting and achieves output SNR advantage proportional to β², trading larger RF bandwidth (Carson’s rule) for fidelity.',
    equation: 'SNR_FM,out / SNR_AM,out ∝ 1.5 β²  (above FM threshold)',
    steps: [
      'Load this noisy preset (+24 dB noise) and open "Compare Systems" from the top navigation bar.',
      'Set Side A = AM and Side B = FM under Equal Transmitted Power.',
      'Play Audio A vs. Audio B and compare Bandwidth, Efficiency η, and Output SNR.',
    ],
    expectedObservation:
      'Wideband FM delivers markedly higher Output SNR and cleaner speech than AM at the expense of wider RF bandwidth.',
    question: 'Which analog scheme achieves the highest spectral efficiency (smallest RF bandwidth) for voice communication?',
    options: [
      'SSB (Single Sideband), occupying B ≈ fm',
      'Wideband FM, occupying 2(Δf + fm)',
      'Conventional AM, occupying 2fm with wasted carrier power',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Communication engineering balances Power, Bandwidth, Output SNR, and Receiver Complexity across every real-world deployment.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 0.85,
      fmDeviationKHz: 35,
      carrierFreqMHz: 98.5,
      powerWatts: 60,
    },
    presetRxFreqMHz: 98.5,
    presetRxBandwidthKHz: 180,
    presetExtraNoiseDB: 24,
    openLabTab: 'waveforms',
  },
  {
    id: 'exp-coverage-distance',
    number: 12,
    chapter: 4,
    title: 'Ch 4 · Distance, Terrain Obstacles, Selectivity & Link Budget',
    district: 'mountain',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-mountain',
    objectives: [
      'Measure how Free-Space Path Loss (+6.02 dB per doubling) and terrain diffraction degrade pre-detection SNR.',
      'Balance receiver selectivity bandwidth against adjacent interference and message clipping.',
    ],
    theory:
      'Input SNR before demodulation is governed by Pr(dBm) − N_rx(dBm), where Pr drops with FSPL and obstacle blockage and N_rx grows with receiver bandwidth k·T·B. Too narrow a filter clips sidebands; too wide admits thermal noise and interferers.',
    equation: 'Pr = Pt + Gt + Gr − FSPL − L_obs − L_tune,   N_rx = −174 + 10 log10(B_Hz) + NF',
    steps: [
      'Inspect the blocked Line-of-Sight ray crossing East Mountain Peak toward the Mountain Cabin.',
      'Play Recovered Audio and note FSPL, Obstacle Loss, and Pre/Post SNR.',
      'Try raising Broadcast Tower Height or toggling Terrain Obstacles, then test receiver bandwidth & adjacent interference.',
    ],
    expectedObservation:
      'Clear Line-of-Sight and matched receiver bandwidth maximize link margin and prevent FM threshold collapse.',
    question: 'If distance doubles in free space at fixed carrier frequency, how much does Free-Space Path Loss increase?',
    options: ['+6.02 dB', '+3.01 dB', '+12.04 dB'],
    correctOptionIndex: 0,
    conclusion:
      'Every doubling of free-space distance reduces received power by 4× (−6.02 dB).',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      fmDeviationKHz: 25,
      carrierFreqMHz: 98.5,
      powerWatts: 80,
    },
    presetRxFreqMHz: 98.5,
    presetRxBandwidthKHz: 180,
    presetObstaclesEnabled: true,
    presetExtraNoiseDB: 0,
    openLabTab: 'equations',
  },
];
