import { audio } from './context';

/**
 * Procedurally synthesised sound effects.
 *
 * Nothing here loads a file. Every sound is built from oscillators and a shared
 * noise buffer, which keeps the bundle asset-free and means a new sound is a
 * function, not a trip to a sample library.
 */
export type SfxName =
  | 'hit'
  | 'crit'
  | 'miss'
  | 'hurt'
  | 'kill'
  | 'levelUp'
  | 'boxOpen'
  | 'legendary'
  | 'descend'
  | 'collapse'
  | 'death'
  | 'victory'
  | 'achievement'
  | 'sponsor'
  | 'ui'
  | 'select'
  | 'error';

function env(
  node: GainNode,
  attack: number,
  decay: number,
  peak: number,
  start: number,
): void {
  node.gain.setValueAtTime(0.0001, start);
  node.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), start + attack);
  node.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType,
  peak: number,
  delay = 0,
  glideTo?: number,
): void {
  const ctx = audio.context;
  const bus = audio.sfxBus;
  if (!ctx || !bus) return;
  const start = ctx.currentTime + delay;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (glideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), start + duration);
  }
  env(gain, 0.008, duration, peak, start);
  osc.connect(gain).connect(bus);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

function noise(
  duration: number,
  filterFreq: number,
  peak: number,
  delay = 0,
  type: BiquadFilterType = 'lowpass',
  sweepTo?: number,
): void {
  const ctx = audio.context;
  const bus = audio.sfxBus;
  const buffer = audio.getNoise();
  if (!ctx || !bus || !buffer) return;
  const start = ctx.currentTime + delay;

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(filterFreq, start);
  if (sweepTo !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), start + duration);
  }
  const gain = ctx.createGain();
  env(gain, 0.006, duration, peak, start);
  source.connect(filter).connect(gain).connect(bus);
  source.start(start);
  source.stop(start + duration + 0.05);
}

/** Ascending or descending sequence of tones. */
function arp(freqs: number[], step: number, duration: number, peak: number, type: OscillatorType = 'triangle'): void {
  freqs.forEach((f, i) => tone(f, duration, type, peak, i * step));
}

export function playSfx(name: SfxName, intensity = 1): void {
  if (!audio.ready) return;

  switch (name) {
    case 'hit':
      noise(0.09, 1400, 0.28 * intensity);
      tone(140, 0.08, 'square', 0.12 * intensity, 0, 90);
      break;

    case 'crit':
      noise(0.14, 2600, 0.34, 0, 'lowpass', 600);
      tone(220, 0.13, 'sawtooth', 0.2, 0, 110);
      tone(660, 0.1, 'triangle', 0.12, 0.02);
      break;

    case 'miss':
      noise(0.13, 900, 0.1, 0, 'bandpass', 2400);
      break;

    case 'hurt':
      // Lower and dirtier than 'hit' so taking damage is instantly distinct
      // from dealing it, even with your eyes off the HP bar.
      tone(90, 0.22, 'sawtooth', 0.26, 0, 52);
      noise(0.18, 500, 0.22);
      break;

    case 'kill':
      tone(180, 0.16, 'square', 0.14, 0, 70);
      noise(0.22, 800, 0.18, 0.02, 'lowpass', 200);
      break;

    case 'levelUp':
      arp([392, 523.25, 659.25, 783.99], 0.075, 0.3, 0.16);
      tone(1046.5, 0.5, 'sine', 0.1, 0.3);
      break;

    case 'boxOpen':
      // Tier drives brightness, so a platinum box sounds richer than a bronze.
      arp([523.25, 659.25, 783.99], 0.06, 0.22, 0.1 + intensity * 0.04, 'sine');
      noise(0.5, 3000 + intensity * 2500, 0.07, 0.1, 'highpass');
      break;

    case 'legendary':
      arp([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.09, 0.6, 0.14, 'sine');
      tone(130.81, 1.4, 'triangle', 0.13, 0);
      tone(196, 1.4, 'triangle', 0.1, 0.05);
      break;

    case 'descend':
      tone(300, 0.9, 'sine', 0.14, 0, 70);
      noise(0.9, 1200, 0.13, 0, 'lowpass', 120);
      break;

    case 'collapse':
      tone(58, 1.5, 'sawtooth', 0.2, 0, 34);
      noise(1.5, 320, 0.26, 0, 'lowpass', 90);
      break;

    case 'death':
      tone(220, 1.9, 'sine', 0.2, 0, 46);
      tone(110, 2.2, 'triangle', 0.16, 0.1, 30);
      noise(1.6, 700, 0.12, 0.05, 'lowpass', 80);
      break;

    case 'victory':
      arp([392, 523.25, 659.25, 783.99, 1046.5], 0.13, 0.9, 0.15, 'triangle');
      break;

    case 'achievement':
      tone(880, 0.16, 'sine', 0.14);
      tone(1318.5, 0.4, 'sine', 0.12, 0.11);
      break;

    case 'sponsor':
      tone(659.25, 0.18, 'square', 0.07);
      tone(523.25, 0.18, 'square', 0.07, 0.12);
      tone(783.99, 0.45, 'sine', 0.09, 0.24);
      break;

    case 'ui':
      tone(1200, 0.035, 'square', 0.045);
      break;

    case 'select':
      tone(660, 0.07, 'triangle', 0.1);
      tone(990, 0.16, 'triangle', 0.08, 0.05);
      break;

    case 'error':
      tone(150, 0.16, 'square', 0.1, 0, 110);
      break;
  }
}
