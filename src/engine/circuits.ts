export interface CircuitComponentInfo {
  id: string;
  name: string;
  role: string;
  equation: string;
  realWorldExample: string;
  color: string;
}

export interface CircuitSchematic {
  id: string;
  title: string;
  category: 'Modulator' | 'Demodulator' | 'RF Stage';
  summary: string;
  analyticalNote: string;
  components: CircuitComponentInfo[];
}

export const CIRCUIT_SCHEMATICS: CircuitSchematic[] = [
  {
    id: 'am-modulator',
    title: 'Conventional AM Modulator',
    category: 'Modulator',
    summary: 'Adds DC bias to the baseband message and multiplies it with the carrier oscillator.',
    analyticalNote: 'Analytical behavioral block diagram (not a transient SPICE circuit solver).',
    components: [
      {
        id: 'dc-sum',
        name: 'DC Offset Summer',
        role: 'Adds carrier reference level +1 to normalized message μ·m(t) so envelope stays positive when μ ≤ 1.',
        equation: 'v_env(t) = Ac [1 + μ m(t)]',
        realWorldExample: 'AM broadcast transmitter pre-driver stage.',
        color: '#0ea5e9',
      },
      {
        id: 'lo',
        name: 'Carrier Oscillator',
        role: 'Generates stable high-frequency sinusoidal carrier cos(2π fc t).',
        equation: 'c(t) = cos(2π fc t)',
        realWorldExample: 'Crystal / PLL frequency synthesizer.',
        color: '#6366f1',
      },
      {
        id: 'gilbert-mixer',
        name: 'Analog Multiplier',
        role: 'Multiplies biased message by carrier to translate baseband energy to fc ± fm.',
        equation: 's(t) = v_env(t) · c(t)',
        realWorldExample: 'Gilbert cell balanced multiplier IC.',
        color: '#f59e0b',
      },
    ],
  },
  {
    id: 'envelope-detector',
    title: 'AM Envelope Detector',
    category: 'Demodulator',
    summary: 'Extracts the upper envelope using a rectifier diode and RC low-pass filter without requiring carrier phase lock.',
    analyticalNote: 'Analytical behavioral block diagram; envelope clipping faithfully modeled in math engine for μ > 1.',
    components: [
      {
        id: 'diode',
        name: 'Schottky Rectifier Diode',
        role: 'Passes only positive half-cycles of the incoming RF waveform.',
        equation: 'v_rect(t) = max(0, r(t))',
        realWorldExample: 'Classic crystal/pocket AM radio detector.',
        color: '#ef4444',
      },
      {
        id: 'rc-lpf',
        name: 'RC Low-Pass Filter',
        role: 'Smooths out carrier ripple while tracking the slower baseband message envelope (1/fc ≪ RC ≪ 1/fm).',
        equation: 'fc⁻¹ ≪ RC ≪ fm⁻¹',
        realWorldExample: 'RC smoothing network + DC blocking capacitor.',
        color: '#10b981',
      },
      {
        id: 'dc-block',
        name: 'DC Blocking Capacitor',
        role: 'Removes the +1 DC carrier pedestal so only zero-mean audio reaches the speaker.',
        equation: 'm̂(t) = LP{v_rect(t)} − DC',
        realWorldExample: 'Audio coupling capacitor.',
        color: '#0284c7',
      },
    ],
  },
  {
    id: 'product-detector',
    title: 'Coherent Product Detector (DSB-SC / SSB / AM)',
    category: 'Demodulator',
    summary: 'Multiplies the received RF signal with a synchronized local oscillator and low-pass filters out the 2·fc term.',
    analyticalNote: 'Analytical coherent mixing representation.',
    components: [
      {
        id: 'prod-mixer',
        name: 'RF/IF Product Mixer',
        role: 'Shifts modulated sidebands back to baseband and doubles-frequency image at 2fc.',
        equation: 'r(t)·cos(2π fc t) = ½ m(t) + ½ m(t)cos(4π fc t)',
        realWorldExample: 'SSB amateur radio & DSB-SC receiver demodulator.',
        color: '#8b5cf6',
      },
      {
        id: 'sync-lo',
        name: 'Phase-Locked Local Oscillator',
        role: 'Synthesizes local carrier coherent in frequency and phase with the transmitter.',
        equation: 'v_LO(t) = 2 cos(2π fc t + θ)',
        realWorldExample: 'Costas loop carrier recovery.',
        color: '#0ea5e9',
      },
      {
        id: 'prod-lpf',
        name: 'Baseband Low-Pass Filter',
        role: 'Rejects the 2fc sum component and out-of-band noise.',
        equation: 'H(f) = 1 for |f| ≤ fm',
        realWorldExample: 'Active Butterworth audio filter.',
        color: '#10b981',
      },
    ],
  },
  {
    id: 'fm-discriminator',
    title: 'FM Quadrature Discriminator & PLL',
    category: 'Demodulator',
    summary: 'Converts instantaneous frequency deviations into proportional baseband voltage while limiting amplitude noise.',
    analyticalNote: 'Analytical behavioral representation of limiter + I/Q phase-differentiator / PLL.',
    components: [
      {
        id: 'bpf',
        name: 'IF Band-Pass Filter',
        role: 'Isolates the desired channel (Carson bandwidth) and suppresses adjacent stations.',
        equation: 'BT = 2(Δf + fm)',
        realWorldExample: '10.7 MHz ceramic IF filter in FM radios.',
        color: '#0284c7',
      },
      {
        id: 'limiter',
        name: 'Hard Amplitude Limiter',
        role: 'Clips amplitude noise spikes so only zero-crossing / frequency variations remain.',
        equation: 'v_lim(t) = A_lim · sgn(r(t))',
        realWorldExample: 'FM IF limiting amplifier chain.',
        color: '#f59e0b',
      },
      {
        id: 'pll-disc',
        name: 'Phase-Locked Loop / Differentiator',
        role: 'Tracks instantaneous phase derivative dφ/dt ∝ m(t) to recover clean audio.',
        equation: 'v_out(t) ∝ (1 / 2π kf) · dθ(t)/dt',
        realWorldExample: 'FM stereo broadcast IC & satellite telemetry tracking.',
        color: '#10b981',
      },
    ],
  },
];
