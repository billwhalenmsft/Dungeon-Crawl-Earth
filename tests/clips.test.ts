import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  BOPCA_LINES,
  BOSS_DIALOGUE,
  CHARACTERS,
  ODETTE_LINES,
} from '../src/core/data/characters';
import { SPONSORS } from '../src/core/data/barks';
import { voiceLineHash } from '../src/core/voicehash';

const VOICES_DIR = join(__dirname, '..', 'public', 'voices');

/** Every line the cast can say, mirrored from scripts/voice-lines.ts. */
function allCastLines(): { speaker: string; text: string }[] {
  const lines: { speaker: string; text: string }[] = [];
  for (const [bossId, dialogue] of Object.entries(BOSS_DIALOGUE)) {
    for (const pool of [dialogue.sighted, dialogue.bloodied, dialogue.death]) {
      for (const text of pool) lines.push({ speaker: bossId, text });
    }
  }
  for (const pool of Object.values(BOPCA_LINES)) {
    for (const text of pool as readonly string[]) lines.push({ speaker: 'bopca', text });
  }
  for (const text of ODETTE_LINES) lines.push({ speaker: 'odette', text });
  for (const sponsor of SPONSORS) lines.push({ speaker: 'zev', text: sponsor.offer });
  for (const character of CHARACTERS) {
    if (character.id !== 'system') lines.push({ speaker: character.id, text: character.sample });
  }
  return lines;
}

describe('the voice line hash', () => {
  it('is stable — clips on disk are named by it', () => {
    // Locking a known value: if the hash function changes, every committed
    // clip silently stops resolving, so that must fail a test instead.
    expect(voiceLineHash('sixth', 'hello')).toBe('e215d197');
  });

  it('separates speakers and texts', () => {
    expect(voiceLineHash('a', 'line')).not.toBe(voiceLineHash('b', 'line'));
    expect(voiceLineHash('a', 'line')).not.toBe(voiceLineHash('a', 'line2'));
  });
});

describe('the recorded cast', () => {
  it('ships a clip for every authored cast line', () => {
    // Editing dialogue re-hashes the line and orphans its clip. The runtime
    // degrades gracefully, but the recording should not silently rot — after
    // changing any cast dialogue, re-run the voice pipeline (see
    // scripts/generate_voices.py) and commit the new clips.
    const manifest = JSON.parse(readFileSync(join(VOICES_DIR, 'manifest.json'), 'utf8')) as {
      clips: { hash: string; speaker: string }[];
    };
    const recorded = new Set(manifest.clips.map((c) => c.hash));

    for (const line of allCastLines()) {
      const hash = voiceLineHash(line.speaker, line.text);
      expect(recorded.has(hash), `${line.speaker}: "${line.text.slice(0, 50)}" has no clip`).toBe(
        true,
      );
      const file = join(VOICES_DIR, `${hash}.ogg`);
      expect(existsSync(file), `${hash}.ogg missing`).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(1024);
    }
  });

  it('keeps the shipped audio within a sane budget', () => {
    const manifest = JSON.parse(readFileSync(join(VOICES_DIR, 'manifest.json'), 'utf8')) as {
      clips: { hash: string }[];
    };
    const total = manifest.clips.reduce(
      (sum, clip) => sum + statSync(join(VOICES_DIR, `${clip.hash}.ogg`)).size,
      0,
    );
    expect(total).toBeLessThan(8 * 1024 * 1024);
  });
});

describe('the narrator with clips', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.doUnmock('../src/client/audio/clips');
  });

  it('prefers a recorded performance over synthesis', async () => {
    const played: string[] = [];
    let finishClip: () => void = () => {};

    vi.doMock('../src/client/audio/clips', () => ({
      clips: {
        has: () => true,
        play: (speaker: string, text: string) => {
          played.push(`${speaker}|${text}`);
          return {
            started: Promise.resolve(true),
            done: new Promise<void>((resolve) => {
              finishClip = resolve;
            }),
          };
        },
        stop: () => {},
        load: async () => {},
      },
    }));

    const spoken: string[] = [];
    const synth = {
      speak: (u: { text: string }) => spoken.push(u.text),
      cancel() {},
      pause() {},
      resume() {},
      getVoices: () => [],
      addEventListener() {},
    };
    vi.stubGlobal('window', {
      speechSynthesis: synth,
      setInterval,
      clearInterval,
      setTimeout,
      clearTimeout,
    });
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
    );

    const { Narrator } = await import('../src/client/audio/voice');
    const narrator = new Narrator();
    const onEnd = vi.fn();
    narrator.say('Merge. MERGE.', 'system', 'normal', { onEnd }, 'boss_gridlock');
    await new Promise((r) => setTimeout(r, 5));

    expect(played).toEqual(['boss_gridlock|Merge. MERGE.']);
    expect(spoken).toHaveLength(0);
    expect(onEnd).not.toHaveBeenCalled();
    finishClip();
    await new Promise((r) => setTimeout(r, 5));
    expect(onEnd).toHaveBeenCalled();
  });

  it('falls back to synthesis when the clip cannot start', async () => {
    vi.doMock('../src/client/audio/clips', () => ({
      clips: {
        has: () => true,
        play: () => ({ started: Promise.resolve(false), done: new Promise<void>(() => {}) }),
        stop: () => {},
        load: async () => {},
      },
    }));

    const spoken: string[] = [];
    const synth = {
      speak: (u: { text: string; onend?: () => void }) => {
        spoken.push(u.text);
        queueMicrotask(() => u.onend?.());
      },
      cancel() {},
      pause() {},
      resume() {},
      getVoices: () => [],
      addEventListener() {},
    };
    vi.stubGlobal('window', {
      speechSynthesis: synth,
      setInterval,
      clearInterval,
      setTimeout,
      clearTimeout,
    });
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string;
        rate = 1;
        pitch = 1;
        volume = 1;
        voice = null;
        lang = '';
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      },
    );

    const { Narrator } = await import('../src/client/audio/voice');
    const narrator = new Narrator();
    const onEnd = vi.fn();
    narrator.say('Merge. MERGE.', 'system', 'normal', { onEnd }, 'boss_gridlock');
    await new Promise((r) => setTimeout(r, 10));

    expect(spoken).toEqual(['Merge. MERGE.']);
    expect(onEnd).toHaveBeenCalled();
  });
});
