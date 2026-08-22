/**
 * Shared WebAudio context.
 *
 * Browsers refuse to start audio until the user has interacted with the page,
 * so the context is created lazily and resumed on the first gesture. Everything
 * downstream routes through `master`, which is what the mute/volume controls
 * actually move.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private unlocked = false;

  /** Null until the first user gesture — callers must handle that. */
  get context(): AudioContext | null {
    return this.ctx;
  }

  get sfxBus(): GainNode | null {
    return this.sfxGain;
  }

  get ambienceBus(): GainNode | null {
    return this.ambienceGain;
  }

  get ready(): boolean {
    return this.unlocked && this.ctx?.state === 'running';
  }

  /** Safe to call repeatedly; only the first call does anything. */
  unlock(): void {
    if (this.unlocked) {
      void this.ctx?.resume();
      return;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    try {
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.7;
      this.sfxGain.connect(this.masterGain);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0.35;
      this.ambienceGain.connect(this.masterGain);

      this.unlocked = true;
      void this.ctx.resume();
    } catch {
      // No audio available. The game is fully playable without it.
      this.ctx = null;
    }
  }

  setSfxVolume(value: number): void {
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(value, this.ctx.currentTime, 0.02);
    }
  }

  setAmbienceVolume(value: number): void {
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(value, this.ctx.currentTime, 0.05);
    }
  }

  /** Cached white-noise buffer — regenerating it per sound is wasteful. */
  private noiseBuffer: AudioBuffer | null = null;

  getNoise(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic noise: the sim's RNG must stay untouched by presentation.
    let seed = 0x9e3779b9;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 2147483648) - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }
}

export const audio = new AudioEngine();
