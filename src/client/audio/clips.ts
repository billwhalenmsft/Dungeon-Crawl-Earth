import { voiceLineHash } from '../../core/voicehash';

/**
 * Single-file builds (the private play artifact) embed every clip as a data
 * URI under this global instead of shipping a voices/ directory. When it is
 * present, no network is touched at all.
 */
declare global {
  interface Window {
    __DCE_EMBEDDED_VOICES?: Record<string, string>;
  }
}

/**
 * Recorded voice clips for the cast.
 *
 * Every authored line for the bosses, Sixth and the Announcer is pre-rendered
 * to `public/voices/<hash>.ogg` by `scripts/generate_voices.py` — each
 * character a genuinely different neural voice, not a pitch-shifted narrator.
 * The manifest is fetched once at boot; lookups are by the shared line hash.
 *
 * A missing clip is never an error: the narrator falls back to live speech
 * synthesis in the character's register, so editing dialogue degrades to the
 * old behaviour until the clips are regenerated.
 */
class ClipLibrary {
  private available = new Set<string>();
  private loaded = false;
  private current: HTMLAudioElement | null = null;

  /** Fetch the manifest. Safe to call more than once; failures mean no clips. */
  async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    const embedded = typeof window !== 'undefined' ? window.__DCE_EMBEDDED_VOICES : undefined;
    if (embedded) {
      for (const hash of Object.keys(embedded)) this.available.add(hash);
      return;
    }
    try {
      const response = await fetch('voices/manifest.json');
      if (!response.ok) return;
      const manifest = (await response.json()) as { clips?: { hash: string }[] };
      for (const clip of manifest.clips ?? []) this.available.add(clip.hash);
    } catch {
      // Offline bundle without clips, or the fetch was blocked — the game
      // plays on with synthesized voices.
    }
  }

  has(speaker: string, text: string): boolean {
    return this.available.has(voiceLineHash(speaker, text));
  }

  /**
   * Play a clip. Resolves when playback ends, errors, or is stopped — never
   * rejects, so callers can await it the way they await an utterance.
   * Returns false immediately if the clip could not start (autoplay blocked,
   * decode failure), so the caller can fall back to speech synthesis.
   */
  play(speaker: string, text: string, volume: number): { started: Promise<boolean>; done: Promise<void> } {
    const hash = voiceLineHash(speaker, text);
    const embedded = typeof window !== 'undefined' ? window.__DCE_EMBEDDED_VOICES : undefined;
    const audio = new Audio(embedded?.[hash] ?? `voices/${hash}.ogg`);
    audio.volume = Math.max(0, Math.min(1, volume));

    let finish: () => void = () => {};
    const done = new Promise<void>((resolve) => {
      finish = resolve;
    });
    audio.addEventListener('ended', () => finish());
    audio.addEventListener('error', () => finish());

    this.stop();
    this.current = audio;

    const started = audio
      .play()
      .then(() => true)
      .catch(() => {
        finish();
        return false;
      });

    void done.then(() => {
      if (this.current === audio) this.current = null;
    });

    return { started, done };
  }

  /** Cut off whatever is playing — mirrors speechSynthesis.cancel(). */
  stop(): void {
    if (!this.current) return;
    try {
      this.current.pause();
      this.current.dispatchEvent(new Event('ended'));
    } catch {
      /* already torn down */
    }
    this.current = null;
  }
}

export const clips = new ClipLibrary();
