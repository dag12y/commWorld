import { LinkBudgetResult, MessageSourceType, TransmitterConfig } from '../engine/types';

/**
 * Web Audio API baseband DSP simulator for CommWorld.
 * Models baseband audio generation (tones, jingle, uploaded file, or microphone),
 * AM overmodulation envelope-clipping distortion, receiver detuning bandpass filtering,
 * and calibrated AWGN channel static based on the live link budget SNR.
 *
 * Audio starts strictly on explicit user gesture.
 */
export class CommAudioEngine {
  private ctx: AudioContext | null = null;
  private isPlaying = false;
  private listenMode: 'recovered' | 'transmitted' = 'recovered';

  private masterGain: GainNode | null = null;
  private signalGain: GainNode | null = null;
  private noiseGain: GainNode | null = null;
  private rxFilter: BiquadFilterNode | null = null;
  private shaper: WaveShaperNode | null = null;

  private osc: OscillatorNode | null = null;
  private jingleTimer: number | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private customBuffer: AudioBuffer | null = null;
  private customSource: AudioBufferSourceNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;

  private currentSourceType: MessageSourceType = 'sine';
  private jingleStep = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildGraph(): void {
    const ctx = this.ensureContext();
    if (this.masterGain) return;

    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = this.makeLinearCurve();

    this.rxFilter = ctx.createBiquadFilter();
    this.rxFilter.type = 'lowpass';
    this.rxFilter.frequency.value = 5000;
    this.rxFilter.Q.value = 0.7;

    this.signalGain = ctx.createGain();
    this.signalGain.gain.value = 0.25;

    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0.0;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.45;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;

    this.shaper.connect(this.rxFilter);
    this.rxFilter.connect(this.signalGain);
    this.signalGain.connect(this.masterGain);
    this.noiseGain.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Create looping white noise buffer
    const bufLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseSource = ctx.createBufferSource();
    this.noiseSource.buffer = noiseBuf;
    this.noiseSource.loop = true;
    this.noiseSource.connect(this.noiseGain);
    this.noiseSource.start();
  }

  private makeLinearCurve(): Float32Array<ArrayBuffer> {
    const n = 256;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    for (let i = 0; i < n; i++) {
      curve[i] = (i / (n - 1)) * 2 - 1;
    }
    return curve;
  }

  /**
   * Simulates envelope-detector distortion when conventional AM modulation index mu > 1.
   * Negative portions of [1 + mu*m(t)] get rectified/folded, creating harmonic distortion.
   */
  private makeOvermodulationCurve(mu: number): Float32Array<ArrayBuffer> {
    const n = 256;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    const threshold = 1 / Math.max(1.01, mu);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      if (x < -threshold) {
        // Folded/clipped envelope inversion
        curve[i] = Math.abs(x + threshold) * 0.85 - threshold;
      } else {
        curve[i] = x;
      }
    }
    return curve;
  }

  public start(tx: TransmitterConfig): void {
    this.buildGraph();
    this.isPlaying = true;
    this.configureSource(tx);
  }

  public stop(): void {
    this.isPlaying = false;
    this.stopCurrentSource();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
  }

  public getPlaying(): boolean {
    return this.isPlaying;
  }

  public setListenMode(mode: 'recovered' | 'transmitted'): void {
    this.listenMode = mode;
  }

  public getListenMode(): 'recovered' | 'transmitted' {
    return this.listenMode;
  }

  private stopCurrentSource(): void {
    if (this.osc) {
      try {
        this.osc.stop();
        this.osc.disconnect();
      } catch {
        // ignore
      }
      this.osc = null;
    }
    if (this.jingleTimer !== null) {
      window.clearInterval(this.jingleTimer);
      this.jingleTimer = null;
    }
    if (this.customSource) {
      try {
        this.customSource.stop();
        this.customSource.disconnect();
      } catch {
        // ignore
      }
      this.customSource = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
  }

  private configureSource(tx: TransmitterConfig): void {
    if (!this.ctx || !this.shaper) return;
    this.stopCurrentSource();
    this.currentSourceType = tx.messageSource;

    const ctx = this.ctx;
    if (tx.messageSource === 'audio_file' && this.customBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.customBuffer;
      src.loop = true;
      src.connect(this.shaper);
      src.start();
      this.customSource = src;
      return;
    }

    if (tx.messageSource === 'mic' && this.micStream) {
      const src = ctx.createMediaStreamSource(this.micStream);
      src.connect(this.shaper);
      this.micSource = src;
      return;
    }

    const osc = ctx.createOscillator();
    osc.type =
      tx.messageSource === 'square'
        ? 'square'
        : tx.messageSource === 'triangle'
          ? 'triangle'
          : 'sine';

    if (tx.messageSource === 'voice_demo') {
      // Play a clean warm Signal Valley station arpeggio chime
      const notes = [392.0, 493.88, 587.33, 659.25, 587.33, 493.88];
      osc.type = 'triangle';
      osc.frequency.value = notes[0];
      this.jingleStep = 0;
      this.jingleTimer = window.setInterval(() => {
        if (!this.ctx || !this.osc) return;
        this.jingleStep = (this.jingleStep + 1) % notes.length;
        this.osc.frequency.setTargetAtTime(notes[this.jingleStep], this.ctx.currentTime, 0.04);
      }, 380);
    } else if (tx.messageSource === 'composite') {
      osc.type = 'sawtooth';
      osc.frequency.value = Math.min(2000, Math.max(120, tx.messageFreqHz));
    } else {
      osc.frequency.value = Math.min(2000, Math.max(120, tx.messageFreqHz));
    }

    osc.connect(this.shaper);
    osc.start();
    this.osc = osc;
  }

  public async loadAudioFile(file: File): Promise<number[]> {
    const ctx = this.ensureContext();
    const arrayBuf = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf);
    this.customBuffer = decoded;

    // Downsample first channel slice into 512 points for waveform visualizer
    const ch = decoded.getChannelData(0);
    const out: number[] = [];
    const stride = Math.max(1, Math.floor(ch.length / 512));
    for (let i = 0; i < 512 && i * stride < ch.length; i++) {
      out.push(ch[i * stride]);
    }
    return out;
  }

  public async enableMicrophone(): Promise<boolean> {
    try {
      this.ensureContext();
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Updates real-time Web Audio parameters from the shared math engine state.
   */
  public syncWithSimulation(
    tx: TransmitterConfig,
    link: LinkBudgetResult | null,
    rxVolume: number,
    rxMuted: boolean
  ): void {
    if (!this.isPlaying || !this.ctx || !this.signalGain || !this.noiseGain || !this.rxFilter || !this.masterGain || !this.shaper) {
      return;
    }

    if (tx.messageSource !== this.currentSourceType) {
      this.configureSource(tx);
    }

    const now = this.ctx.currentTime;
    if (this.osc && tx.messageSource !== 'voice_demo') {
      this.osc.frequency.setTargetAtTime(
        Math.min(2000, Math.max(120, tx.messageFreqHz)),
        now,
        0.04
      );
    }

    if (rxMuted) {
      this.masterGain.gain.setTargetAtTime(0, now, 0.04);
      return;
    }

    this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, rxVolume)) * 0.55, now, 0.04);

    if (this.listenMode === 'transmitted') {
      this.shaper.curve = this.makeLinearCurve();
      this.rxFilter.frequency.setTargetAtTime(7500, now, 0.04);
      this.signalGain.gain.setTargetAtTime(0.32 * tx.messageAmplitude, now, 0.04);
      this.noiseGain.gain.setTargetAtTime(0, now, 0.04);
      return;
    }

    // Recovered receiver audio
    if (!tx.enabled || !link) {
      this.signalGain.gain.setTargetAtTime(0, now, 0.04);
      this.noiseGain.gain.setTargetAtTime(0.08, now, 0.04);
      return;
    }

    // Overmodulation envelope distortion when AM mu > 1
    if (!tx.isDigital && tx.modulation === 'AM' && tx.modulationIndex > 1.0) {
      this.shaper.curve = this.makeOvermodulationCurve(tx.modulationIndex);
    } else {
      this.shaper.curve = this.makeLinearCurve();
    }

    // Detuning muffles high frequencies and attenuates signal
    const tuningFactor = Math.pow(10, -link.tuningLossDB / 20);
    const cutoff = link.status === 'detuned' ? 420 : 5200;
    this.rxFilter.frequency.setTargetAtTime(cutoff, now, 0.05);

    // Map post-detection SNR (0..35 dB) to clean signal vs static mix
    const snrNorm = Math.max(0, Math.min(1, (link.snrPostDB - 2) / 28));
    const sigAmp =
      (link.status === 'lost' ? 0.03 : 0.32 * snrNorm + 0.04) *
      tuningFactor *
      Math.max(0.2, tx.messageAmplitude);
    const noiseAmp = 0.24 * (1 - snrNorm * 0.94);

    this.signalGain.gain.setTargetAtTime(sigAmp, now, 0.05);
    this.noiseGain.gain.setTargetAtTime(noiseAmp, now, 0.05);
  }

  public getLiveTimeDomainSamples(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }
}

export const commAudioEngine = new CommAudioEngine();
