import { AudioSourceBuffer, MAX_SESSION_SECONDS } from '../engine/dspPipeline';

export interface MicStartResult {
  ok: boolean;
  error?: string;
}

/**
 * Web Audio API DSP Buffer Playback, File Decoder & Live Microphone Recorder.
 *
 * Plays exact calculated Float32Array buffers from `SignalSession`
 * (`original`, `conditioned`, or `reconstructedAudio`) so the student hears
 * the true DSP output rather than an approximated oscillator effect.
 *
 * Microphone permission is requested strictly on explicit `startMicRecording()`.
 */
export class CommAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private activeSource: AudioBufferSourceNode | null = null;
  private activeBuffer: AudioBuffer | null = null;
  private isPlaying = false;
  private isLooping = false;
  private startCtxTime = 0;
  private pauseOffsetSec = 0;
  private currentVolume = 0.7;
  private playbackMuted = false;
  private onEndedCallback: (() => void) | null = null;

  // Live microphone recording handles
  private micStream: MediaStream | null = null;
  private micSourceNode: MediaStreamAudioSourceNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private isRecording = false;
  private recordingStartMs = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.playbackMuted ? 0 : this.currentVolume;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public playBuffer(
    samples: Float32Array,
    sampleRate: number,
    offsetSec = 0,
    loop = false,
    onEnded?: () => void
  ): void {
    if (samples.length === 0) return;
    const ctx = this.ensureContext();
    this.stopSourceNodeOnly();

    const audioBuf = ctx.createBuffer(1, samples.length, sampleRate);
    audioBuf.copyToChannel(new Float32Array(samples), 0);
    this.activeBuffer = audioBuf;
    this.isLooping = loop;
    this.onEndedCallback = onEnded ?? null;

    const clampedOffset = Math.max(0, Math.min(audioBuf.duration - 0.01, offsetSec));
    this.pauseOffsetSec = clampedOffset;

    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    src.loop = loop;
    src.connect(this.masterGain!);

    src.onended = () => {
      if (this.activeSource === src && !this.isLooping && this.isPlaying) {
        this.isPlaying = false;
        this.pauseOffsetSec = 0;
        this.activeSource = null;
        this.onEndedCallback?.();
      }
    };

    this.activeSource = src;
    this.startCtxTime = ctx.currentTime - clampedOffset;
    this.isPlaying = true;
    src.start(0, clampedOffset);
  }

  public pause(): number {
    if (!this.isPlaying || !this.ctx) return this.pauseOffsetSec;
    const elapsed = this.ctx.currentTime - this.startCtxTime;
    const dur = this.activeBuffer?.duration ?? 1;
    this.pauseOffsetSec = this.isLooping ? elapsed % dur : Math.min(dur, elapsed);
    this.isPlaying = false;
    this.stopSourceNodeOnly();
    return this.pauseOffsetSec;
  }

  public stop(): void {
    this.isPlaying = false;
    this.pauseOffsetSec = 0;
    this.stopSourceNodeOnly();
  }

  private stopSourceNodeOnly(): void {
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.activeSource = null;
    }
  }

  public setVolume(volume: number, muted: boolean): void {
    this.currentVolume = Math.max(0, Math.min(1, volume));
    this.playbackMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.currentVolume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getPlaybackPositionSec(): number {
    if (!this.activeBuffer) return 0;
    if (!this.isPlaying || !this.ctx) return this.pauseOffsetSec;
    const elapsed = Math.max(0, this.ctx.currentTime - this.startCtxTime);
    const dur = this.activeBuffer.duration || 1;
    return this.isLooping ? elapsed % dur : Math.min(dur, elapsed);
  }

  /**
   * Decodes an uploaded WAV/MP3/OGG/M4A audio file into a mono AudioSourceBuffer.
   */
  public async loadAudioFile(file: File): Promise<AudioSourceBuffer> {
    const ctx = this.ensureContext();
    const arrayBuf = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf);
    const mono = this.mixToMonoBounded(decoded);
    const durationSec = mono.length / decoded.sampleRate;
    return {
      id: `file-${Date.now()}`,
      label: file.name,
      sourceType: 'audio_file',
      samples: mono,
      sampleRate: decoded.sampleRate,
      durationSec,
      trimStartSec: 0,
      trimEndSec: durationSec,
    };
  }

  private mixToMonoBounded(decoded: AudioBuffer): Float32Array {
    const maxSamples = Math.min(
      decoded.length,
      Math.floor(MAX_SESSION_SECONDS * decoded.sampleRate)
    );
    const mono = new Float32Array(maxSamples);
    const chCount = decoded.numberOfChannels;
    for (let c = 0; c < chCount; c++) {
      const ch = decoded.getChannelData(c);
      for (let i = 0; i < maxSamples; i++) {
        mono[i] += ch[i] / chCount;
      }
    }
    return mono;
  }

  /**
   * Requests microphone permission ONLY when student explicitly starts recording.
   */
  public async startMicRecording(): Promise<MicStartResult> {
    if (this.isRecording) {
      return { ok: true };
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return {
        ok: false,
        error: 'Microphone capture is not supported in this browser.',
      };
    }

    try {
      const ctx = this.ensureContext();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      this.micStream = stream;
      this.micSourceNode = ctx.createMediaStreamSource(stream);
      this.micAnalyser = ctx.createAnalyser();
      this.micAnalyser.fftSize = 512;
      this.micSourceNode.connect(this.micAnalyser);

      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const mimeType =
        typeof MediaRecorder !== 'undefined'
          ? candidates.find((t) => MediaRecorder.isTypeSupported?.(t)) ?? ''
          : '';

      if (typeof MediaRecorder === 'undefined') {
        this.cleanupMicNodes();
        return {
          ok: false,
          error: 'MediaRecorder API is unavailable in this browser.',
        };
      }

      this.recordedChunks = [];
      const rec = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.recordedChunks.push(ev.data);
        }
      };

      this.mediaRecorder = rec;
      this.isRecording = true;
      this.recordingStartMs = performance.now();
      rec.start(100);
      return { ok: true };
    } catch (err) {
      this.cleanupMicNodes();
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. You can still upload an audio file or use a generated signal.'
          : 'Could not access microphone device.';
      return { ok: false, error: msg };
    }
  }

  public async stopMicRecording(): Promise<AudioSourceBuffer | null> {
    if (!this.isRecording || !this.mediaRecorder) return null;
    const rec = this.mediaRecorder;

    const blob = await new Promise<Blob>((resolve) => {
      rec.onstop = () => {
        resolve(new Blob(this.recordedChunks, { type: rec.mimeType || 'audio/webm' }));
      };
      try {
        rec.stop();
      } catch {
        resolve(new Blob(this.recordedChunks));
      }
    });

    this.isRecording = false;
    this.cleanupMicNodes();

    if (blob.size < 32) return null;

    const ctx = this.ensureContext();
    const buf = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(buf);
    const mono = this.mixToMonoBounded(decoded);
    const durationSec = mono.length / decoded.sampleRate;

    return {
      id: `mic-${Date.now()}`,
      label: `Studio Voice Recording (${durationSec.toFixed(1)}s)`,
      sourceType: 'mic',
      samples: mono,
      sampleRate: decoded.sampleRate,
      durationSec,
      trimStartSec: 0,
      trimEndSec: durationSec,
    };
  }

  public cancelMicRecording(): void {
    this.isRecording = false;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.onstop = null;
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.recordedChunks = [];
    this.cleanupMicNodes();
  }

  private cleanupMicNodes(): void {
    if (this.micSourceNode) {
      try {
        this.micSourceNode.disconnect();
      } catch {
        // ignore
      }
      this.micSourceNode = null;
    }
    this.micAnalyser = null;
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    this.mediaRecorder = null;
  }

  public getIsRecording(): boolean {
    return this.isRecording;
  }

  public getRecordingElapsedSec(): number {
    if (!this.isRecording) return 0;
    return (performance.now() - this.recordingStartMs) / 1000;
  }

  /**
   * Reads live normalized samples [-1, 1] and RMS level [0, 1] from mic during recording
   * or from master output during playback.
   */
  public readLiveMeter(targetSamples: Float32Array): { active: boolean; rms: number } {
    const node = this.isRecording
      ? this.micAnalyser
      : this.isPlaying
        ? this.analyser
        : null;
    if (!node) return { active: false, rms: 0 };

    node.getFloatTimeDomainData(targetSamples as Float32Array<ArrayBuffer>);
    let sumSq = 0;
    for (let i = 0; i < targetSamples.length; i++) {
      sumSq += targetSamples[i] * targetSamples[i];
    }
    const rms = Math.min(1, Math.sqrt(sumSq / Math.max(1, targetSamples.length)) * 2.2);
    return { active: true, rms };
  }
}

export const commAudioEngine = new CommAudioEngine();
