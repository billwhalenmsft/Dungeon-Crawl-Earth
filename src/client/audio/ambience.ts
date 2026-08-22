import { audio } from './context';

/**
 * Per-floor atmospheric bed.
 *
 * Two detuned oscillators through a slow filter sweep, plus a noise wash. The
 * base frequency drops as you descend, so floor nine sits noticeably lower and
 * heavier than floor one without needing nine audio files.
 */
export class Ambience {
  private nodes: { osc: OscillatorNode[]; gain: GainNode; noise?: AudioBufferSourceNode } | null =
    null;
  private lfo: OscillatorNode | null = null;
  private started = false;

  start(depth: number): void {
    const ctx = audio.context;
    const bus = audio.ambienceBus;
    if (!ctx || !bus) return;

    this.stop();

    // Descends roughly a semitone per floor; bottoms out so it stays audible.
    const base = Math.max(28, 62 - depth * 3.5);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 3);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220 + depth * 12;
    filter.Q.value = 3;

    const oscs: OscillatorNode[] = [];
    for (const [freq, type, level] of [
      [base, 'sawtooth', 0.16],
      [base * 1.005, 'sawtooth', 0.13],
      [base * 2, 'sine', 0.08],
      [base * 3.01, 'sine', 0.04],
    ] as const) {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      oscGain.gain.value = level;
      osc.connect(oscGain).connect(filter);
      osc.start();
      oscs.push(osc);
    }

    // Slow filter movement so the drone breathes instead of sitting still.
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.045;
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    this.lfo = lfo;

    const noiseBuffer = audio.getNoise();
    let noiseSource: AudioBufferSourceNode | undefined;
    if (noiseBuffer) {
      noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 400;
      noiseFilter.Q.value = 0.7;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.05;
      noiseSource.connect(noiseFilter).connect(noiseGain).connect(gain);
      noiseSource.start();
    }

    filter.connect(gain).connect(bus);
    this.nodes = { osc: oscs, gain, noise: noiseSource };
    this.started = true;
  }

  /** Tighten and raise the bed while a floor is coming down. */
  setCollapsing(collapsing: boolean): void {
    const ctx = audio.context;
    if (!ctx || !this.nodes) return;
    this.nodes.gain.gain.setTargetAtTime(collapsing ? 0.95 : 0.5, ctx.currentTime, 0.6);
  }

  stop(): void {
    const ctx = audio.context;
    if (!this.nodes || !ctx) return;
    const { osc, gain, noise } = this.nodes;
    gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.35);
    const stopAt = ctx.currentTime + 1.6;
    for (const o of osc) {
      try {
        o.stop(stopAt);
      } catch {
        /* already stopped */
      }
    }
    try {
      noise?.stop(stopAt);
      this.lfo?.stop(stopAt);
    } catch {
      /* already stopped */
    }
    this.nodes = null;
    this.lfo = null;
    this.started = false;
  }

  get running(): boolean {
    return this.started;
  }
}

export const ambience = new Ambience();
