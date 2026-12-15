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
  presetRxBandwidthKHz?: number;
  presetExtraNoiseDB?: number;
  presetObstaclesEnabled?: boolean;
  presetInterferenceEnabled?: boolean;
}

export const GUIDED_EXPERIMENTS: GuidedExperiment[] = [
  {
    id: 'exp-voice-end-to-end',
    number: 1,
    title: 'Transmit Your Own Voice End-to-End',
    district: 'radio_station',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Record your own voice or upload an audio clip inside the Broadcasting Studio.',
      'Follow the exact audio buffer through conditioning, modulation, channel noise, filtering, and demodulation.',
      'Compare original vs. recovered audio in the Community Park receiver speaker.',
    ],
    theory:
      'Speech contains frequencies roughly between 80 Hz and 4 kHz. A broadcast chain conditions this baseband waveform, impresses it onto a high-frequency carrier, radiates it through Signal Valley, and recovers an audible replica at the receiver.',
    equation: 'x[n] → m[n] → s[n] → r[n] = αs[n] + n[n] → m̂[n]',
    steps: [
      'Click "Follow My Signal" in the top bar or click the Studio Microphone to record a short voice message.',
      'Step through Audio Conditioning and Modulation (try FM or AM) and verify the ON AIR sign lights up.',
      'Advance to the Park Portable Radio speaker and play Original vs. Recovered audio to inspect output SNR and RMS error.',
    ],
    expectedObservation:
      'Your own voice is audibly recovered at the park radio, and any noise or overmodulation you introduce directly alters the recovered recording.',
    question: 'Why must speech be modulated onto an RF carrier before antenna radiation?',
    options: [
      'Audio wavelengths (km) require impractically huge antennas; shifting to MHz lets small antennas radiate efficiently',
      'Microphones can only output radio waves directly when muted',
      'Carriers eliminate all free-space path loss completely',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Every wireless link translates baseband speech onto a carrier matched to practical antenna dimensions and frequency allocations.',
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
  },
  {
    id: 'exp-am-overmod',
    number: 2,
    title: 'AM Modulation Index & Envelope Distortion',
    district: 'radio_station',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Compare under-modulation (μ < 1), full modulation (μ = 1), and overmodulation (μ > 1).',
      'Listen to recovered voice/tone using Envelope Detection vs. Coherent Synchronous Detection.',
    ],
    theory:
      'An envelope detector only tracks |1 + μ m(t)|. When μ > 1, [1 + μ m(t)] turns negative during message troughs, flipping carrier phase by 180° and folding the rectified envelope.',
    equation: 's(t) = Ac[1 + μ m(t)]cos(2πfct),   μ > 1 ⇒ Envelope Fold Distortion',
    steps: [
      'Load the preset (AM with μ = 1.55) and press Play Recovered Audio with Envelope Detection selected.',
      'Notice the harsh harmonic buzz and elevated RMS error in the Speaker comparison panel.',
      'Switch the receiver AM Detector to Synchronous (Coherent) and hear/measure the distortion disappear.',
    ],
    expectedObservation:
      'Envelope detection folds negative troughs and increases RMS error sharply when μ > 1, whereas coherent detection tracks carrier polarity cleanly.',
    question: 'Why does a diode envelope detector distort an overmodulated AM signal (μ > 1)?',
    options: [
      'It rectifies only magnitude |1 + μ m(t)| and cannot track 180° carrier phase reversals',
      'The transmitter shuts down above μ = 1',
      'Free-space path loss increases above μ = 1',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Conventional AM broadcast keeps μ ≤ 1 so inexpensive envelope radios avoid phase-reversal distortion; DSB-SC uses coherent detection instead.',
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
    presetRxBandwidthKHz: 160,
    presetExtraNoiseDB: 0,
    presetInterferenceEnabled: false,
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
      'Load the preset to switch Signal Valley Station to FM at 98.5 MHz with Δf = 25 kHz.',
      'Inspect the constant-amplitude FM waveform and Spectrum Analyzer.',
      'Raise Δf from 5 kHz to 65 kHz and watch Carson’s bandwidth and recovered clarity change.',
    ],
    expectedObservation:
      'Carrier cycles compress during message peaks and stretch during troughs while maintaining constant envelope amplitude.',
    question: 'For fm = 5 kHz and Δf = 25 kHz, what are β and Carson’s bandwidth BT?',
    options: [
      'β = 5 and BT = 60 kHz',
      'β = 0.2 and BT = 10 kHz',
      'β = 5 and BT = 30 kHz',
    ],
    correctOptionIndex: 0,
    conclusion:
      'FM trades larger RF bandwidth (Carson’s rule) for constant-envelope immunity against amplitude noise.',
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
    presetRxBandwidthKHz: 200,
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
      'Transmit the exact same message or voice recording using AM and FM under identical channel noise.',
      'Measure output SNR and listen to recovered audio in both modes.',
    ],
    theory:
      'Additive noise directly corrupts the amplitude envelope of AM. Wideband FM suppresses amplitude variations via limiting and gains a processing advantage proportional to β² above threshold.',
    equation: 'SNR_FM,out / SNR_AM,out ∝ 1.5 β² (above threshold)',
    steps: [
      'Load the preset (noisy channel +24 dB, AM mode) and play Recovered Audio to hear static.',
      'Note Output SNR and RMS error in the Speaker Comparison panel.',
      'Switch transmitter modulation to FM (Δf = 35 kHz) without changing power or distance and replay.',
    ],
    expectedObservation:
      'At moderate pre-detection SNR, wideband FM achieves substantially higher output SNR and cleaner speech than AM.',
    question: 'Why does wideband FM outperform AM under moderate additive noise?',
    options: [
      'Information resides in instantaneous frequency/zero-crossings rather than amplitude, yielding β² noise suppression',
      'FM waves suffer lower free-space path loss than AM at the same carrier frequency',
      'FM transmitters double radiated Watts automatically',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Wideband angle modulation exchanges occupied RF spectrum for strong post-detection SNR improvement.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 0.85,
      fmDeviationKHz: 35,
      carrierFreqMHz: 98.5,
      powerWatts: 50,
    },
    presetRxFreqMHz: 98.5,
    presetRxBandwidthKHz: 180,
    presetExtraNoiseDB: 24,
  },
  {
    id: 'exp-coverage-distance',
    number: 5,
    title: 'Distance, FSPL & Received Power',
    district: 'park',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Verify the inverse-square law (+6.02 dB path loss per distance doubling).',
      'Observe how receiver location in Signal Valley directly changes received power and audio clarity.',
    ],
    theory:
      'As electromagnetic wavefronts expand spherically, power flux density drops as 1/d². In decibels, Friis Free-Space Path Loss increases by 20 log10(2) ≈ 6.02 dB every time distance doubles.',
    equation: 'FSPL(dB) = 32.44 + 20 log10(fMHz) + 20 log10(dkm)',
    steps: [
      'Enable the Coverage Map overlay from the left toolbar.',
      'Use Move Receiver to drag the Park Portable Radio toward and away from the tower.',
      'Listen to how output SNR and recovered audio static shift with physical distance.',
    ],
    expectedObservation:
      'Doubling physical distance increases FSPL by ~6.02 dB and lowers received power Pr(dBm) proportionally.',
    question: 'At fixed carrier frequency and clear LOS, if a listener moves from 1 km to 4 km away, how much does FSPL increase?',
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
    id: 'exp-tuning-selectivity',
    number: 6,
    title: 'Receiver Tuning & Band-Pass Selectivity',
    district: 'neighborhood',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-home',
    objectives: [
      'Observe how the receiver local oscillator and IF filter select a station.',
      'Hear and measure distortion and attenuation when the radio is detuned.',
    ],
    theory:
      'A superheterodyne receiver translates the tuned frequency fc_rx to baseband/IF and passes it through a channel filter. Tuning away from fc_tx shifts the signal onto the filter skirt.',
    equation: 'Δf = f_tx − f_rx,   L_tune(dB) ≈ 10 log10(1 + (Δf / (B_rx / 2))⁴)',
    steps: [
      'Enter Maple Street Living Room or open Receiver X-Ray on the Home Radio (currently detuned to 98.9 MHz).',
      'Play Recovered Audio and observe weak, distorted output and high tuning loss.',
      'Click Auto-Tune (98.5 MHz) to center the signal inside the passband and replay.',
    ],
    expectedObservation:
      'Misaligned tuning shifts carrier energy into filter attenuation; exact tuning maximizes output SNR and minimizes RMS error.',
    question: 'Which receiver stage isolates the desired station from adjacent frequencies?',
    options: [
      'Channel-selectivity band-pass filter',
      'Loudspeaker cone',
      'Microphone preamplifier',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Accurate tuning places the modulated signal cleanly within the IF selectivity passband.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      carrierFreqMHz: 98.5,
    },
    presetRxFreqMHz: 98.9,
    presetRxBandwidthKHz: 150,
  },
  {
    id: 'exp-rx-bandwidth',
    number: 7,
    title: 'Receiver Bandwidth: Noise vs. Distortion',
    district: 'park',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Adjust receiver IF bandwidth B_rx across narrow, matched, and wide settings.',
      'Observe the fundamental trade-off between noise admission and message distortion.',
    ],
    theory:
      'A filter narrower than the signal bandwidth truncates high-frequency speech/sideband components causing muffled distortion; a filter much wider than needed admits extra thermal noise k·T·B and nearby interference.',
    equation: 'N_rx(dBm) = -174 + 10 log10(B_Hz) + NF',
    steps: [
      'Select the Park Radio (currently set to a very narrow 20 kHz bandwidth under FM).',
      'Play Recovered Audio and observe attenuated high frequencies / distortion.',
      'Widen Bandwidth toward 180 kHz to match FM Carson bandwidth, then test extreme 400 kHz under noise.',
    ],
    expectedObservation:
      'Matching receiver bandwidth to occupied signal bandwidth optimizes fidelity while bounding thermal noise power.',
    question: 'What happens if receiver bandwidth is made much narrower than the transmitted signal bandwidth?',
    options: [
      'Sidebands are clipped by the filter, distorting/muffling the recovered message',
      'Thermal noise increases dramatically',
      'Transmitter power doubles',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Optimal receiver bandwidth equals the signal occupied bandwidth—wide enough to pass sidebands, narrow enough to reject excess noise.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      fmDeviationKHz: 25,
      carrierFreqMHz: 98.5,
      powerWatts: 100,
    },
    presetRxFreqMHz: 98.5,
    presetRxBandwidthKHz: 20,
    presetExtraNoiseDB: 10,
  },
  {
    id: 'exp-obstacles-terrain',
    number: 8,
    title: 'Terrain Obstacles & Diffraction Loss',
    district: 'mountain',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-mountain',
    objectives: [
      'Inspect line-of-sight clearance across East Mountain Peak.',
      'Observe how heuristic terrain diffraction attenuates received signal strength.',
    ],
    theory:
      'When terrain ridges intersect the first Fresnel zone between transmitter and receiver, diffraction scatters energy away from the direct path. Note: Signal Valley uses a documented simplified knife-edge attenuation model.',
    equation: 'L_total = FSPL + L_obstacle(h_excess, Fresnel)',
    steps: [
      'Inspect the red Line-of-Sight ray crossing East Mountain Peak toward the Mountain Cabin.',
      'Play Recovered Audio and record Pr(dBm) and Obstacle Loss(dB).',
      'Toggle Terrain Obstacles off in Channel Settings or raise Broadcast Tower height to compare.',
    ],
    expectedObservation:
      'Blocking the direct path raises obstacle attenuation, lowering SNR and adding static to recovered speech.',
    question: 'Why are broadcast towers built atop tall hills or high lattice masts?',
    options: [
      'To maintain clear Line-of-Sight and Fresnel zone clearance over intervening terrain and buildings',
      'To eliminate thermal noise inside the receiver',
      'To slow down the speed of light',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Antenna elevation improves Fresnel clearance and dramatically reduces terrain diffraction loss.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 0.8,
      carrierFreqMHz: 98.5,
      powerWatts: 80,
    },
    presetRxFreqMHz: 98.5,
    presetObstaclesEnabled: true,
    presetExtraNoiseDB: 0,
  },
  {
    id: 'exp-interference',
    number: 9,
    title: 'Adjacent-Channel Interference & Selectivity',
    district: 'park',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Inject an adjacent interfering tone in the channel.',
      'Investigate how receiver selectivity bandwidth suppresses or admits adjacent interference.',
    ],
    theory:
      'When a strong adjacent interferer sits near the tuned channel, a wide receiver filter admits the interferer into the demodulator, producing audible heterodyne whistles or distortion.',
    equation: 'r(t) = s_desired(t) + A_int cos(2π f_int t) + n(t)',
    steps: [
      'Load the preset (Adjacent Interferer enabled at 2.4 kHz offset, wide 360 kHz RX bandwidth).',
      'Play Recovered Audio and inspect the corrupted waveform.',
      'Narrow Receiver Bandwidth down to ~60–90 kHz in the Receiver Inspector and hear the interferer drop away.',
    ],
    expectedObservation:
      'Narrowing receiver selectivity attenuates out-of-band interference while keeping the desired message intact.',
    question: 'How does narrowing a receiver channel filter reduce adjacent-station whistle?',
    options: [
      'Its steeper skirt roll-off attenuates energy outside the target channel passband before demodulation',
      'It turns off the transmitter',
      'It converts AM into FM',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Channel selectivity filters protect the demodulator from strong nearby transmitters sharing crowded spectrum.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'AM',
      modulationIndex: 0.75,
      carrierFreqMHz: 98.5,
      powerWatts: 120,
    },
    presetRxFreqMHz: 98.5,
    presetRxBandwidthKHz: 360,
    presetInterferenceEnabled: true,
    presetExtraNoiseDB: 0,
  },
  {
    id: 'exp-end-to-end-chain',
    number: 10,
    title: 'End-to-End Signal Chain & Error Analysis',
    district: 'radio_station',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Inspect every stage from microphone input to speaker error signal e[n].',
      'Verify time-aligned delay compensation, NMSE, correlation, and input vs. output SNR.',
    ],
    theory:
      'Comparing recovered speech against the original requires compensating for filter group delay τ before subtracting e[n] = m̂[n + τ] − m[n]. Uncompensated phase delay would falsely inflate error.',
    equation: 'NMSE = Σ|m̂[n+τ] − m[n]|² / Σ|m[n]|²,   SNR_out = −10 log10(NMSE)',
    steps: [
      'Click Follow My Signal and visit all 10 stages from Studio Booth to Park Radio Speaker.',
      'Open Receiver X-Ray on the Park Radio to inspect each of the 10 internal blocks.',
      'Open the Speaker Comparison panel and note Delay (ms), Correlation, Input SNR, and Output SNR.',
    ],
    expectedObservation:
      'Under clean FM/AM operation, correlation exceeds 0.90 and output SNR closely tracks clean audio reproduction.',
    question: 'Why must signals be aligned for processing group delay τ before computing RMS error?',
    options: [
      'Filters introduce causal phase shift; subtracting unaligned waveforms measures time shift instead of true distortion',
      'Group delay increases transmitter power',
      'Delays make FFT impossible',
    ],
    correctOptionIndex: 0,
    conclusion:
      'End-to-end communication engineering links time-aligned DSP measurements across every physical stage.',
    presetTxPatch: {
      enabled: true,
      isDigital: false,
      modulation: 'FM',
      fmDeviationKHz: 25,
      carrierFreqMHz: 98.5,
      powerWatts: 140,
    },
    presetRxFreqMHz: 98.5,
    presetRxBandwidthKHz: 180,
    presetExtraNoiseDB: 2,
    presetInterferenceEnabled: false,
  },
  {
    id: 'exp-fourier-analysis',
    number: 11,
    title: 'Fourier Analysis of Composite & Square Waves',
    district: 'engineering_lab',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Decompose square, triangular, and composite waveforms into harmonic sinusoids.',
      'Compare odd-harmonic decay between square (1/n) and triangle (1/n²) waves.',
    ],
    theory:
      'By Fourier’s theorem, any periodic signal is a sum of harmonically related sinusoids. A square wave contains odd harmonics weighted by 1/n, whereas a triangle wave decays faster as 1/n².',
    equation: 'x_sq(t) = (4/π) Σ [sin((2k+1)ω0 t) / (2k+1)]',
    steps: [
      'Load the preset (Square wave at 400 Hz) and open Engineering Drawer → Spectrum.',
      'Identify the fundamental at 400 Hz and odd harmonics at 1200 Hz, 2000 Hz, 2800 Hz.',
      'Switch source to Triangle and observe steeper harmonic roll-off.',
    ],
    expectedObservation:
      'Only odd multiples of the fundamental frequency appear for symmetric square and triangle waves.',
    question: 'Why does a triangle wave show weaker high-frequency harmonics than a square wave?',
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
    number: 12,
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
      'Open Engineering Drawer → Sampling & PCM.',
      'Set fm = 200 Hz and fs = 1000 Hz (above 400 Hz Nyquist).',
      'Lower fs to 300 Hz and watch the sinc-reconstructed curve fold into a 100 Hz alias.',
    ],
    expectedObservation:
      'Below fs = 400 Hz, reconstructed output oscillates at 100 Hz instead of the true 200 Hz input.',
    question: 'If a 200 Hz sine wave is sampled at 300 Hz, what apparent alias frequency is reconstructed?',
    options: ['100 Hz', '500 Hz', '200 Hz'],
    correctOptionIndex: 0,
    conclusion:
      'An anti-aliasing low-pass filter and fs ≥ 2 fmax are mandatory in every digital transceiver.',
    presetTxPatch: { enabled: true },
  },
  {
    id: 'exp-pcm-quantization',
    number: 13,
    title: 'PCM & Quantization Noise',
    district: 'engineering_lab',
    focusTxId: 'tx-radio',
    focusRxId: 'rx-park',
    objectives: [
      'Relate quantization bit depth b to levels L = 2^b and bit rate Rb = b·fs.',
      'Verify the +6.02 dB SQNR gain per added bit.',
    ],
    theory:
      'Pulse Code Modulation (PCM) maps continuous amplitudes to L = 2^b discrete levels, introducing quantization noise whose SQNR improves by ~6.02 dB per bit.',
    equation: 'SQNR(dB) ≈ 6.02 b + 1.76,   Rb = b · fs',
    steps: [
      'Open Engineering Drawer → Sampling & PCM.',
      'Set Bit Depth b = 3 bits (8 levels) and observe staircase quantization steps.',
      'Raise b to 8 bits and watch measured SQNR climb by ~30 dB.',
    ],
    expectedObservation:
      'Each added bit halves quantization step size and adds ~6.02 dB to SQNR.',
    question: 'Approximately how much does adding 2 bits of PCM resolution improve SQNR?',
    options: ['+12.04 dB', '+6.02 dB', '+3.01 dB'],
    correctOptionIndex: 0,
    conclusion:
      'High-fidelity audio (16-bit PCM) achieves ~98 dB dynamic range at higher bit rates.',
    presetTxPatch: { enabled: true },
  },
  {
    id: 'exp-digital-ber',
    number: 14,
    title: 'Digital Constellations & Bit Error Rate',
    district: 'digital_district',
    focusTxId: 'tx-cell',
    focusRxId: 'rx-mobile',
    objectives: [
      'Visualize I/Q symbol mapping across ASK, FSK, BPSK, QPSK, and 16-QAM.',
      'Compare measured Monte-Carlo BER against theoretical BER as Eb/N0 changes.',
    ],
    theory:
      'Digital modulation packs k = log2(M) bits per symbol onto orthogonal carriers. Under AWGN with unit symbol energy Es = 1, higher-order constellations pack points closer together, raising BER.',
    equation: 'Pb(BPSK/QPSK) = Q(√(2 Eb / N0)),   η = log2(M) bps/Hz',
    steps: [
      'Select the Digital Cellular Tower (1850 MHz) and Mobile Phone in the Digital District.',
      'Open Engineering Drawer → Digital to view the constellation and BER readouts.',
      'Switch between 16-QAM and BPSK under elevated channel noise to compare error rates.',
    ],
    expectedObservation:
      'At equal Eb/N0, BPSK keeps points separated across the decision boundary while 16-QAM suffers frequent symbol errors.',
    question: 'When cellular signal quality drops far from a tower, how does 4G/5G maintain reliability?',
    options: [
      'It steps modulation order down from 16-QAM/64-QAM toward QPSK or BPSK',
      'It increases constellation order to 256-QAM',
      'It disables receiver error correction',
    ],
    correctOptionIndex: 0,
    conclusion:
      'Adaptive modulation balances data rate against noise resilience across modern wireless networks.',
    presetTxPatch: {
      enabled: true,
      isDigital: true,
      digitalModulation: 'QAM16',
      bitRateKbps: 256,
    },
    presetRxFreqMHz: 1850,
    presetExtraNoiseDB: 14,
  },
];
