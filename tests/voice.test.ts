import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The narrator's queueing logic is subtle — priorities drop, interrupt or
 * queue, and a stuck utterance must never strand a caller — so it is tested
 * against a fake speech engine rather than trusted to work.
 */

interface FakeUtterance {
  text: string;
  rate: number;
  pitch: number;
  volume: number;
  voice: unknown;
  lang: string;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

let spoken: FakeUtterance[] = [];
let autoFinish = true;

function installFakeSpeech(voices: { name: string; lang: string }[] = []): void {
  spoken = [];
  const listeners: Record<string, (() => void)[]> = {};

  class FakeUtteranceCtor {
    text: string;
    rate = 1;
    pitch = 1;
    volume = 1;
    voice: unknown = null;
    lang = 'en-US';
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }

  const synth = {
    speak(u: FakeUtterance) {
      spoken.push(u);
      u.onstart?.();
      // A real engine finishes asynchronously; `autoFinish = false` simulates
      // an engine that accepts the utterance and then goes silent forever.
      if (autoFinish) queueMicrotask(() => u.onend?.());
    },
    cancel() {},
    pause() {},
    resume() {},
    getVoices: () => voices,
    addEventListener(name: string, fn: () => void) {
      (listeners[name] ??= []).push(fn);
    },
  };

  vi.stubGlobal('window', {
    speechSynthesis: synth,
    setInterval: (fn: () => void, ms: number) => setInterval(fn, ms),
    clearInterval: (id: number) => clearInterval(id),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: number) => clearTimeout(id),
  });
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtteranceCtor);
}

async function freshNarrator() {
  vi.resetModules();
  const mod = await import('../src/client/audio/voice');
  return new mod.Narrator();
}

const flush = () => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
  autoFinish = true;
  installFakeSpeech([
    { name: 'Some Robot', lang: 'en-GB' },
    { name: 'Google UK English Male', lang: 'en-GB' },
    { name: 'Une Voix', lang: 'fr-FR' },
  ]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the narrator', () => {
  it('speaks a queued line', async () => {
    const n = await freshNarrator();
    n.say('Floor three. Retail.');
    await flush();
    expect(spoken).toHaveLength(1);
    expect(spoken[0].text).toBe('Floor three. Retail.');
  });

  it('prefers a broadcast-style voice when one exists', async () => {
    const n = await freshNarrator();
    expect(n.currentVoiceName).toBe('Google UK English Male');
  });

  it('only offers English voices to the player', async () => {
    const n = await freshNarrator();
    const names = n.listVoices().map((v) => v.name);
    expect(names).toContain('Google UK English Male');
    expect(names).not.toContain('Une Voix');
  });

  it('speaks queued lines in order', async () => {
    const n = await freshNarrator();
    n.say('first');
    n.say('second');
    n.say('third');
    await flush();
    expect(spoken.map((u) => u.text)).toEqual(['first', 'second', 'third']);
  });

  it('drops ambient lines while something else is speaking', async () => {
    autoFinish = false;
    const n = await freshNarrator();
    n.say('important line', 'system', 'normal');
    n.say('throwaway combat colour', 'system', 'ambient');
    await flush();
    expect(spoken.map((u) => u.text)).toEqual(['important line']);
  });

  it('lets a critical line interrupt whatever is queued', async () => {
    autoFinish = false;
    const n = await freshNarrator();
    n.say('a', 'system', 'normal');
    n.say('b', 'system', 'normal');
    n.say('YOU ARE DEAD', 'system', 'critical');
    await flush();
    expect(spoken.map((u) => u.text)).toContain('YOU ARE DEAD');
    expect(spoken.map((u) => u.text)).not.toContain('b');
  });

  it('expands abbreviations a speech engine reads badly', async () => {
    const n = await freshNarrator();
    n.say('You lost 12 HP and 3 MP and gained XP');
    await flush();
    expect(spoken[0].text).toBe('You lost 12 health and 3 signal and gained experience');
  });

  it('says nothing when disabled, but still fires its callback', async () => {
    const n = await freshNarrator();
    n.setEnabled(false);
    const onEnd = vi.fn();
    n.say('unheard', 'system', 'normal', { onEnd });
    await flush();
    expect(spoken).toHaveLength(0);
    expect(onEnd).toHaveBeenCalled();
  });

  it('applies the profile for the line', async () => {
    const n = await freshNarrator();
    n.say('buy our paste', 'sponsor');
    await flush();
    expect(spoken[0].pitch).toBeGreaterThan(1);
  });

  it('performs a character when handed a voice profile object', async () => {
    // The cast system passes raw profiles rather than named presets, so a
    // boss's register must land on the utterance exactly as specified.
    const n = await freshNarrator();
    n.say('MERGE.', { rate: 0.72, pitch: 0.45, volume: 1 });
    await flush();
    expect(spoken[0].pitch).toBeCloseTo(0.45, 5);
    expect(spoken[0].rate).toBeCloseTo(0.72, 5);
  });

  it('keeps characters distinct from the narrator baseline', async () => {
    const { PROFILES } = await import('../src/client/audio/voice');
    const { CAST_VOICES } = await import('../src/client/audio/casting');
    const base = PROFILES.system;
    for (const [id, voice] of Object.entries(CAST_VOICES)) {
      if (id === 'system') continue;
      const distinct =
        Math.abs(voice.pitch - base.pitch) >= 0.08 || Math.abs(voice.rate - base.rate) >= 0.08;
      expect(distinct, `${id} is too close to the narrator to read as a character`).toBe(true);
    }
  });

  it('casts every registered character', async () => {
    const { CHARACTERS } = await import('../src/core/data/characters');
    const { CAST_VOICES } = await import('../src/client/audio/casting');
    for (const character of CHARACTERS) {
      expect(CAST_VOICES[character.id], `${character.id} has no voice`).toBeDefined();
    }
  });

  it('never strands a caller when the engine goes silent', async () => {
    // The failure this guards against: an engine that accepts speak() and
    // never fires onend, leaving an awaiting cinematic on a black screen.
    autoFinish = false;
    vi.useFakeTimers();
    const n = await freshNarrator();
    const onEnd = vi.fn();
    n.say('a line that never finishes', 'system', 'normal', { onEnd });
    expect(onEnd).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onEnd).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('degrades silently when the browser has no speech engine', async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal('window', {});
    const n = await freshNarrator();
    expect(n.available).toBe(false);
    const onEnd = vi.fn();
    n.say('nothing happens', 'system', 'normal', { onEnd });
    expect(onEnd).toHaveBeenCalled();
  });
});
