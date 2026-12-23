/**
 * Self-Contained Procedural Web Audio API ChessSoundEngine (Zero External Assets).
 *
 * Architecture:
 * - Singleton AudioContext (latencyHint: 'interactive') unlocked on first gesture
 * - Stereo panning by board file: A = -0.35 to H = +0.35 (StereoPannerNode)
 * - Pre-allocated noise & 120ms wooden room impulse buffers (zero GC per move)
 * - Strict voice limiting (maxVoices = 12) with priority protection
 * - ±2.5% pitch humanization on wooden impacts
 * - Hybrid Playback: exact video-extracted WAV samples (dry, zero added reverb)
 *   for move-self, move-opponent, capture, castle, premove & check with
 *   procedural Web Audio fallback + synthesized chimes/fanfares.
 * - Master DynamicsCompressorNode + 12% wet wooden room convolver (procedural bus)
 * - Separate Board Foley and Event Alerts gain buses + global mute
 *
 * Voices:
 * - move-self, move-opponent, capture, castle, premove
 * - check (extracted alert), promote (extracted move + ascending C-E-G chime), victory, defeat, draw
 * - illegal (muted buzz), gamestart (start chime), lowtime (clock tick)
 */

export type SoundEvent =
  | 'move-self'
  | 'move-opponent'
  | 'capture'
  | 'castle'
  | 'premove'
  | 'check'
  | 'promote'
  | 'victory'
  | 'defeat'
  | 'draw'
  | 'illegal'
  | 'gamestart'
  | 'lowtime'
  // Backward-compatible aliases
  | 'grab'
  | 'move'
  | 'checkmate'
  | 'correct'
  | 'wrong';

export interface AudioSettings {
  muted: boolean;
  foleyVolume: number; // 0..1
  alertVolume: number; // 0..1
}

export interface PlaySoundOptions {
  /** Destination board file index: 0 (A) = -0.35 pan .. 7 (H) = +0.35 pan */
  fileIndex?: number;
  /** Algebraic file letter 'a'..'h' */
  file?: string;
  /** Force play even if muted (used by audition buttons) */
  force?: boolean;
}

export interface PriorityMoveAudioInput {
  isSelf: boolean;
  isCapture: boolean;
  isCastle: boolean;
  isPromotion: boolean;
  isCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  isPremove?: boolean;
  outcome?: 'victory' | 'defeat' | 'draw';
  fileIndex?: number;
}

const DEFAULT_AUDIO: AudioSettings = {
  muted: false,
  foleyVolume: 0.85,
  alertVolume: 0.72,
};

const MAX_VOICES = 12;
const PITCH_HUMANIZATION = 0.025; // ±2.5%

const VOICE_PRIORITY: Record<string, number> = {
  victory: 100,
  defeat: 100,
  checkmate: 100,
  draw: 95,
  check: 90,
  promote: 85,
  castle: 70,
  capture: 65,
  gamestart: 60,
  lowtime: 55,
  illegal: 50,
  'move-self': 40,
  'move-opponent': 38,
  move: 40,
  premove: 30,
  grab: 20,
  correct: 80,
  wrong: 50,
};

/** Maps file index 0..7 (A..H) linearly to stereo pan -0.35 .. +0.35 */
export function fileIndexToPan(fileIndex?: number): number {
  if (fileIndex === undefined || Number.isNaN(fileIndex)) return 0;
  const clamped = Math.max(0, Math.min(7, fileIndex));
  return -0.35 + (clamped / 7) * 0.7;
}

export function fileLetterToPan(file?: string): number {
  if (!file) return 0;
  const idx = file.toLowerCase().charCodeAt(0) - 97;
  if (idx < 0 || idx > 7) return 0;
  return fileIndexToPan(idx);
}

/**
 * Priority Event Dispatcher selecting the single highest-priority sound
 * matching a resolved chess move.
 */
export function resolvePrioritySoundEvent(input: PriorityMoveAudioInput): SoundEvent {
  if (input.isCheckmate) {
    if (input.outcome === 'defeat') return 'defeat';
    return 'victory';
  }
  if (input.isDraw) return 'draw';
  if (input.isCheck) return 'check';
  if (input.isPromotion) return 'promote';
  if (input.isCastle) return 'castle';
  if (input.isCapture) return 'capture';
  if (input.isPremove) return 'premove';
  return input.isSelf ? 'move-self' : 'move-opponent';
}

export class ChessSoundEngine {
  private static instance: ChessSoundEngine | null = null;

  private ctx: AudioContext | null = null;
  private foleyBus: GainNode | null = null;
  private alertBus: GainNode | null = null;
  private masterBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private convolver: ConvolverNode | null = null;

  // Pre-allocated buffers (created once on graph init)
  private noiseBuffer: AudioBuffer | null = null;
  private roomImpulseBuffer: AudioBuffer | null = null;
  private sampleBuffers: Partial<Record<'move-self' | 'move-opponent' | 'capture' | 'check' | 'checkmate', AudioBuffer>> = {};
  private sampleRawBytes: Partial<Record<'move-self' | 'move-opponent' | 'capture' | 'check' | 'checkmate', ArrayBuffer>> = {};
  private samplePrefetchPromise: Promise<void> | null = null;
  private sampleLoadingStarted = false;
  private sampleDryBus: GainNode | null = null;

  private settings: AudioSettings = { ...DEFAULT_AUDIO };
  private activeVoices = 0;

  private static readonly SAMPLE_ENTRIES: Array<['move-self' | 'move-opponent' | 'capture' | 'check' | 'checkmate', string]> = [
    ['move-self', '/assets/audio/move-self.wav'],
    ['move-opponent', '/assets/audio/move-opponent.wav'],
    ['capture', '/assets/audio/capture.wav'],
    ['check', '/assets/audio/check.wav'],
    ['checkmate', '/assets/audio/checkmate.wav'],
  ];

  private constructor() {
    if (typeof window !== 'undefined') {
      this.samplePrefetchPromise = this.prefetchSampleBytes();
    }
  }

  static getInstance(): ChessSoundEngine {
    if (!ChessSoundEngine.instance) {
      ChessSoundEngine.instance = new ChessSoundEngine();
    }
    return ChessSoundEngine.instance;
  }

  private async prefetchSampleBytes(): Promise<void> {
    await Promise.all(
      ChessSoundEngine.SAMPLE_ENTRIES.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          this.sampleRawBytes[key] = await res.arrayBuffer();
        } catch {
          // keep procedural fallback silently if fetch fails
        }
      })
    );
  }

  private async loadExtractedSamples(audioCtx: AudioContext): Promise<void> {
    if (this.samplePrefetchPromise) {
      await this.samplePrefetchPromise;
    }
    await Promise.all(
      ChessSoundEngine.SAMPLE_ENTRIES.map(async ([key, url]) => {
        try {
          if (this.sampleBuffers[key]) return;
          let arr = this.sampleRawBytes[key];
          if (!arr) {
            const res = await fetch(url);
            if (!res.ok) return;
            arr = await res.arrayBuffer();
          }
          // Pass a copy because decodeAudioData detaches the ArrayBuffer
          const decoded = await audioCtx.decodeAudioData(arr.slice(0));
          this.sampleBuffers[key] = decoded;
        } catch {
          // keep procedural fallback silently if decode fails
        }
      })
    );
  }

  private playSample(
    audioCtx: AudioContext,
    dest: AudioNode,
    key: 'move-self' | 'move-opponent' | 'capture' | 'check' | 'checkmate',
    startTime: number,
    gainPeak: number,
    playbackRate = 1.0
  ): boolean {
    const buf = this.sampleBuffers[key];
    if (!buf) return false;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(playbackRate, startTime);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(gainPeak, startTime);
    src.connect(gain);
    gain.connect(dest);
    src.start(startTime);
    return true;
  }

  private buildRoomImpulse(audioCtx: AudioContext): AudioBuffer {
    const durationSec = 0.12;
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * durationSec));
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 3.2);
        const early = i === Math.floor(len * 0.13) || i === Math.floor(len * 0.28) ? 0.45 : 0;
        data[i] = ((Math.random() * 2 - 1) * 0.42 + early) * env;
      }
    }
    return buf;
  }

  private buildNoiseBuffer(audioCtx: AudioContext): AudioBuffer {
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * 0.25));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public warmUp(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      this.roomImpulseBuffer = this.buildRoomImpulse(this.ctx);

      this.foleyBus = this.ctx.createGain();
      this.alertBus = this.ctx.createGain();
      this.masterBus = this.ctx.createGain();
      // Dedicated faithful dry path for the exact extracted video samples (no added reverb)
      this.sampleDryBus = this.ctx.createGain();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this.roomImpulseBuffer;

      const dryGain = this.ctx.createGain();
      dryGain.gain.setValueAtTime(0.88, this.ctx.currentTime);

      const wetGain = this.ctx.createGain();
      wetGain.gain.setValueAtTime(0.12, this.ctx.currentTime);

      this.foleyBus.connect(this.masterBus);
      this.alertBus.connect(this.masterBus);
      // Direct dry connection so exact video clips have zero extra added reverb/compression
      this.sampleDryBus.connect(this.ctx.destination);
      this.masterBus.connect(this.compressor);

      this.compressor.connect(dryGain);
      dryGain.connect(this.ctx.destination);

      this.compressor.connect(this.convolver);
      this.convolver.connect(wetGain);
      wetGain.connect(this.ctx.destination);

      this.applySettings(this.settings);
    }

    if (!this.sampleLoadingStarted) {
      this.sampleLoadingStarted = true;
      void this.loadExtractedSamples(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public applySettings(next: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...next };
    if (!this.ctx || !this.foleyBus || !this.alertBus || !this.masterBus || !this.sampleDryBus) return;
    const now = this.ctx.currentTime;
    const foleyGain = Math.max(0, Math.min(1, this.settings.foleyVolume));
    this.masterBus.gain.setTargetAtTime(this.settings.muted ? 0 : 1, now, 0.01);
    this.foleyBus.gain.setTargetAtTime(foleyGain, now, 0.01);
    this.sampleDryBus.gain.setTargetAtTime(this.settings.muted ? 0 : foleyGain, now, 0.01);
    this.alertBus.gain.setTargetAtTime(Math.max(0, Math.min(1, this.settings.alertVolume)), now, 0.01);
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  private humanize(base: number): number {
    return base * (1 + (Math.random() * 2 - 1) * PITCH_HUMANIZATION);
  }

  private reserveVoice(priority: number): boolean {
    if (this.activeVoices >= MAX_VOICES && priority < 65) return false;
    this.activeVoices += 1;
    return true;
  }

  private releaseVoiceAfter(ms: number): void {
    window.setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, ms);
  }

  private createPanNode(audioCtx: AudioContext, dest: AudioNode, pan: number): AudioNode {
    if (typeof audioCtx.createStereoPanner === 'function') {
      const panner = audioCtx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), audioCtx.currentTime);
      panner.connect(dest);
      return panner;
    }
    return dest;
  }

  private playTone(
    audioCtx: AudioContext,
    dest: AudioNode,
    startTime: number,
    fStart: number,
    fEnd: number,
    durSec: number,
    gainPeak: number,
    type: OscillatorType = 'triangle',
    attackSec = 0.002
  ): void {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, startTime);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, fEnd), startTime + durSec);
    }

    gain.gain.setValueAtTime(0.0008, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + durSec);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durSec + 0.015);
  }

  private playNoise(
    audioCtx: AudioContext,
    dest: AudioNode,
    startTime: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    durSec: number,
    gainPeak: number
  ): void {
    if (!this.noiseBuffer) return;
    const src = audioCtx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(gainPeak, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + durSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime, Math.random() * 0.12, durSec + 0.01);
  }

  public dispatchMoveEvent(input: PriorityMoveAudioInput): SoundEvent {
    const event = resolvePrioritySoundEvent(input);
    this.play(event, { fileIndex: input.fileIndex });
    return event;
  }

  public play(rawEvent: SoundEvent, options?: PlaySoundOptions): void {
    if (!options?.force && this.settings.muted) return;

    const audioCtx = this.warmUp();
    if (!audioCtx || !this.foleyBus || !this.alertBus) return;

    const event: SoundEvent =
      rawEvent === 'move'
        ? 'move-self'
        : rawEvent === 'checkmate'
          ? 'victory'
          : rawEvent === 'correct'
            ? 'promote'
            : rawEvent === 'wrong'
              ? 'illegal'
              : rawEvent;

    const prio = VOICE_PRIORITY[event] ?? 40;
    if (!this.reserveVoice(prio)) return;

    const pan =
      options?.fileIndex !== undefined
        ? fileIndexToPan(options.fileIndex)
        : fileLetterToPan(options?.file);

    const now = audioCtx.currentTime;
    const foleyOut = this.createPanNode(audioCtx, this.foleyBus, pan);
    const sampleDest =
      options?.force && this.settings.muted
        ? audioCtx.destination
        : this.sampleDryBus ?? this.foleyBus;
    const sampleOut = this.createPanNode(audioCtx, sampleDest, pan);
    const alertOut = this.createPanNode(audioCtx, this.alertBus, pan * 0.5);
    const pf = this.humanize(1);

    switch (event) {
      case 'grab':
        this.playNoise(audioCtx, foleyOut, now, 'highpass', 3200, 1.0, 0.012, 0.075);
        this.releaseVoiceAfter(30);
        break;

      case 'premove':
        // Softer dry wood tap using the exact move-self texture
        if (!this.playSample(audioCtx, sampleOut, 'move-self', now, 0.54, pf * 1.08)) {
          this.playTone(audioCtx, foleyOut, now, 240 * pf, 145 * pf, 0.032, 0.16, 'sine');
          this.playNoise(audioCtx, foleyOut, now, 'bandpass', 1800 * pf, 2.8, 0.012, 0.14);
        }
        this.releaseVoiceAfter(120);
        break;

      case 'move-self':
        // Exact video self-move clip, with procedural fallback
        if (!this.playSample(audioCtx, sampleOut, 'move-self', now, 1.0, pf)) {
          this.playTone(audioCtx, foleyOut, now, 188 * pf, 95 * pf, 0.056, 0.36, 'triangle');
          this.playNoise(audioCtx, foleyOut, now, 'bandpass', 1420 * pf, 2.2, 0.018, 0.32);
        }
        this.releaseVoiceAfter(90);
        break;

      case 'move-opponent':
        // Exact video opponent-move clip, with procedural fallback
        if (!this.playSample(audioCtx, sampleOut, 'move-opponent', now, 0.96, pf)) {
          this.playTone(audioCtx, foleyOut, now, 165 * pf, 84 * pf, 0.054, 0.28, 'triangle');
          this.playNoise(audioCtx, foleyOut, now, 'bandpass', 1180 * pf, 2.4, 0.016, 0.24);
        }
        this.releaseVoiceAfter(90);
        break;

      case 'capture':
        // Exact video capture clip, with procedural fallback
        if (!this.playSample(audioCtx, sampleOut, 'capture', now, 1.0, pf)) {
          this.playNoise(audioCtx, foleyOut, now, 'bandpass', 2150 * pf, 2.0, 0.022, 0.42);
          this.playTone(audioCtx, foleyOut, now, 315 * pf, 175 * pf, 0.024, 0.22, 'sine');
          this.playTone(audioCtx, foleyOut, now + 0.018, 142 * pf, 66 * pf, 0.085, 0.44, 'triangle');
          this.playNoise(audioCtx, foleyOut, now + 0.018, 'bandpass', 940 * pf, 1.6, 0.026, 0.24);
        }
        this.releaseVoiceAfter(170);
        break;

      case 'castle': {
        // Staggered dry wooden double-thud using the exact move-self texture
        const playedKing = this.playSample(audioCtx, sampleOut, 'move-self', now, 0.98, pf);
        const playedRook = this.playSample(audioCtx, sampleOut, 'move-self', now + 0.092, 0.88, pf * 1.04);
        if (!playedKing || !playedRook) {
          this.playTone(audioCtx, foleyOut, now, 180 * pf, 92 * pf, 0.055, 0.35, 'triangle');
          this.playNoise(audioCtx, foleyOut, now, 'bandpass', 1350 * pf, 2.2, 0.018, 0.30);
          this.playTone(audioCtx, foleyOut, now + 0.092, 228 * pf, 120 * pf, 0.048, 0.28, 'triangle');
          this.playNoise(audioCtx, foleyOut, now + 0.092, 'bandpass', 1640 * pf, 2.4, 0.016, 0.25);
        }
        this.releaseVoiceAfter(190);
        break;
      }

      case 'check':
        // Exact video check clip (unaltered pitch), with procedural wood tap fallback
        if (!this.playSample(audioCtx, sampleOut, 'check', now, 1.0, 1.0)) {
          this.playTone(audioCtx, foleyOut, now, 185 * pf, 95 * pf, 0.052, 0.32, 'triangle');
          this.playNoise(audioCtx, foleyOut, now, 'bandpass', 1620 * pf, 2.2, 0.022, 0.30);
        }
        this.releaseVoiceAfter(220);
        break;

      case 'promote': {
        // Dry wooden placement + crisp higher wooden crown click (same texture)
        const p1 = this.playSample(audioCtx, sampleOut, 'move-self', now, 0.95, pf);
        const p2 = this.playSample(audioCtx, sampleOut, 'capture', now + 0.045, 0.72, 1.12);
        if (!p1 && !p2) {
          this.playTone(audioCtx, foleyOut, now, 195 * pf, 102 * pf, 0.048, 0.30, 'triangle');
          this.playNoise(audioCtx, foleyOut, now + 0.045, 'bandpass', 1900 * pf, 2.0, 0.020, 0.30);
        }
        this.releaseVoiceAfter(240);
        break;
      }

      case 'victory': {
        // Strong dry wooden checkmate slam — exact same acoustic texture as moves/captures, louder & deeper
        if (!this.playSample(audioCtx, sampleOut, 'checkmate', now, 1.0, 1.0)) {
          const c1 = this.playSample(audioCtx, sampleOut, 'capture', now, 1.0, 1.0);
          const c2 = this.playSample(audioCtx, sampleOut, 'capture', now + 0.008, 0.92, 0.74);
          this.playSample(audioCtx, sampleOut, 'check', now + 0.036, 0.72, 0.85);
          if (!c1 && !c2) {
            this.playNoise(audioCtx, foleyOut, now, 'bandpass', 1800, 1.5, 0.03, 0.52);
            this.playTone(audioCtx, foleyOut, now, 165, 52, 0.16, 0.62, 'triangle');
          }
        }
        this.releaseVoiceAfter(360);
        break;
      }

      case 'defeat': {
        // Same strong dry wooden checkmate slam texture, subtly deeper for loss finality
        if (!this.playSample(audioCtx, sampleOut, 'checkmate', now, 0.98, 0.92)) {
          const c1 = this.playSample(audioCtx, sampleOut, 'capture', now, 0.96, 0.92);
          const c2 = this.playSample(audioCtx, sampleOut, 'capture', now + 0.01, 0.90, 0.68);
          this.playSample(audioCtx, sampleOut, 'check', now + 0.04, 0.68, 0.78);
          if (!c1 && !c2) {
            this.playNoise(audioCtx, foleyOut, now, 'bandpass', 1500, 1.5, 0.035, 0.50);
            this.playTone(audioCtx, foleyOut, now, 138, 46, 0.18, 0.60, 'triangle');
          }
        }
        this.releaseVoiceAfter(380);
        break;
      }

      case 'draw': {
        // Milder dry wooden double-tap matching the same piece texture
        const d1 = this.playSample(audioCtx, sampleOut, 'move-self', now, 0.82, 0.96);
        const d2 = this.playSample(audioCtx, sampleOut, 'move-opponent', now + 0.075, 0.74, 0.92);
        if (!d1 && !d2) {
          this.playTone(audioCtx, foleyOut, now, 170, 88, 0.055, 0.28, 'triangle');
          this.playTone(audioCtx, foleyOut, now + 0.075, 148, 76, 0.06, 0.24, 'triangle');
        }
        this.releaseVoiceAfter(220);
        break;
      }

      case 'illegal':
        // Muted low-frequency buzz pulse
        this.playNoise(audioCtx, foleyOut, now, 'lowpass', 320, 1.0, 0.04, 0.26);
        this.playTone(audioCtx, foleyOut, now, 148, 108, 0.09, 0.16, 'sawtooth', 0.004);
        this.releaseVoiceAfter(130);
        break;

      case 'gamestart':
        // Intentionally silent — no start-of-game sound
        this.releaseVoiceAfter(20);
        break;

      case 'lowtime':
        // Tight clock tick alert
        this.playTone(audioCtx, alertOut, now, 980, 720, 0.042, 0.16, 'sine', 0.002);
        this.playNoise(audioCtx, alertOut, now, 'highpass', 2600, 1.5, 0.012, 0.09);
        this.releaseVoiceAfter(70);
        break;
    }
  }
}

export const chessSoundEngine = ChessSoundEngine.getInstance();

export function warmUpAudioEngine(): void {
  chessSoundEngine.warmUp();
}

export function applyAudioSettings(next: Partial<AudioSettings>): void {
  chessSoundEngine.applySettings(next);
}

export function getAudioSettings(): AudioSettings {
  return chessSoundEngine.getSettings();
}

export function playSound(event: SoundEvent, forceOrOpts?: boolean | PlaySoundOptions): void {
  const opts: PlaySoundOptions | undefined =
    typeof forceOrOpts === 'boolean' ? { force: forceOrOpts } : forceOrOpts;
  chessSoundEngine.play(event, opts);
}

export function dispatchMoveSound(input: PriorityMoveAudioInput): SoundEvent {
  return chessSoundEngine.dispatchMoveEvent(input);
}

export interface MoveAudioLike {
  to?: number;
  san?: string;
  captured?: unknown;
  isCapture?: boolean;
  isCastling?: unknown;
  isCastle?: boolean;
  promotion?: unknown;
  color?: 'w' | 'b';
}

/**
 * Plays the exact video-extracted wood sound (move-self, move-opponent, capture,
 * castle, promote, check, checkmate, or draw) for any chess move object with
 * file-based stereo panning.
 */
export function playMoveAudio(
  move: MoveAudioLike | null | undefined,
  opts?: {
    isSelf?: boolean;
    playerColor?: 'white' | 'black' | 'w' | 'b';
    isCheck?: boolean;
    isCheckmate?: boolean;
    isDraw?: boolean;
    isPremove?: boolean;
    outcome?: 'victory' | 'defeat' | 'draw';
    enabled?: boolean;
    force?: boolean;
  }
): SoundEvent | null {
  if (!move) return null;
  if (opts?.enabled === false) return null;

  const san = move.san ?? '';
  const isMate = Boolean(opts?.isCheckmate || san.endsWith('#'));
  const isCheck = Boolean(opts?.isCheck || (!isMate && san.endsWith('+')));
  const isCastle = Boolean(
    move.isCastling || move.isCastle || san.startsWith('O-O') || san.startsWith('0-0')
  );
  const isPromotion = Boolean(move.promotion || san.includes('='));
  const isCapture = Boolean(move.captured || move.isCapture || san.includes('x'));

  let isSelf = opts?.isSelf;
  if (isSelf === undefined) {
    if (opts?.playerColor && move.color) {
      const p = opts.playerColor === 'white' || opts.playerColor === 'w' ? 'w' : 'b';
      isSelf = move.color === p;
    } else {
      isSelf = move.color ? move.color === 'w' : true;
    }
  }

  const outcome =
    opts?.outcome ?? (isMate ? (isSelf ? 'victory' : 'defeat') : opts?.isDraw ? 'draw' : undefined);

  const fileIndex = move.to !== undefined ? move.to % 8 : undefined;
  const event = resolvePrioritySoundEvent({
    isSelf,
    isCapture,
    isCastle,
    isPromotion,
    isCheck,
    isCheckmate: isMate,
    isDraw: Boolean(opts?.isDraw),
    isPremove: opts?.isPremove,
    outcome,
    fileIndex,
  });

  chessSoundEngine.play(event, { fileIndex, force: opts?.force });
  return event;
}
