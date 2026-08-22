import { narrator, type ProfileName } from '../audio/voice';
import { playSfx } from '../audio/sfx';

export interface CinematicLine {
  text: string;
  profile?: ProfileName;
  /** Extra CSS class for this line — used for headers and emphasis. */
  className?: string;
  /** Milliseconds to hold after the line finishes. */
  hold?: number;
  /** Skip the typewriter and voice; used for spacing and stage directions. */
  silent?: boolean;
}

export interface CinematicOptions {
  /** Characters per second when the voice is unavailable or disabled. */
  typeSpeed?: number;
  /** Called when the player skips, so the caller can jump to the end state. */
  onSkip?: () => void;
}

/**
 * Plays a sequence of narrated lines: text types out while the System reads it,
 * and the line holds until both finish.
 *
 * Typing is timed independently of speech rather than driven by it, because the
 * Web Speech API gives no reliable per-word progress and no duration up front.
 * The line waits on whichever finishes last, so the two stay in step without
 * the text ever racing ahead of the voice.
 */
/** Generous upper bound on how long a line could take to read aloud. */
function estimateSpeech(text: string): number {
  const words = Math.max(1, text.trim().split(/\s+/).length);
  return (words / 130) * 60000 + 4000;
}

export class Cinematic {
  private cancelled = false;
  private skipCurrent = false;
  private skippedAll = false;
  private host: HTMLElement;

  constructor(host: HTMLElement) {
    this.host = host;
  }

  /** True if the player skipped the sequence that just played. */
  get skipped(): boolean {
    return this.skippedAll;
  }

  cancel(): void {
    this.cancelled = true;
    this.skipCurrent = true;
    narrator.stop();
  }

  /**
   * Skip the rest of the sequence. Repeat players should not have to sit
   * through the opening every run, so this dumps the remaining lines instantly
   * rather than advancing one at a time.
   */
  skip(): void {
    this.skipCurrent = true;
    this.skippedAll = true;
    narrator.stop();
  }

  async play(lines: CinematicLine[], options: CinematicOptions = {}): Promise<void> {
    const typeSpeed = options.typeSpeed ?? 62;
    this.skippedAll = false;

    for (const line of lines) {
      if (this.cancelled) return;

      if (this.skippedAll) {
        const el = document.createElement('p');
        el.className = `cine-line ${line.className ?? ''}`.trim();
        el.textContent = line.text;
        this.host.appendChild(el);
        this.host.scrollTop = this.host.scrollHeight;
        continue;
      }

      this.skipCurrent = false;

      const el = document.createElement('p');
      el.className = `cine-line ${line.className ?? ''}`.trim();
      this.host.appendChild(el);
      this.host.scrollTop = this.host.scrollHeight;

      if (line.silent) {
        el.textContent = line.text;
        await this.wait(line.hold ?? 260);
        continue;
      }

      let voiceDone = false;
      const voicePromise = new Promise<void>((resolve) => {
        narrator.say(line.text, line.profile ?? 'ceremony', 'critical', {
          onEnd: () => {
            voiceDone = true;
            resolve();
          },
        });
        // If speech is off or unavailable the callback still fires immediately,
        // so this promise never dangles.
        if (!narrator.available || !narrator.enabled) {
          voiceDone = true;
          resolve();
        }
      });

      await this.type(el, line.text, typeSpeed);
      if (!this.skipCurrent && !voiceDone) {
        // The narrator has its own watchdog, but a cinematic must never be able
        // to strand the player on a black screen, so cap the wait here too.
        await Promise.race([voicePromise, this.wait(estimateSpeech(line.text))]);
      }
      if (this.skipCurrent) {
        el.textContent = line.text;
        narrator.stop();
      }
      if (this.cancelled) return;
      await this.wait(line.hold ?? 420);
    }
  }

  private async type(el: HTMLElement, text: string, charsPerSecond: number): Promise<void> {
    const delay = 1000 / charsPerSecond;
    for (let i = 0; i <= text.length; i++) {
      if (this.cancelled) return;
      if (this.skipCurrent) {
        el.textContent = text;
        return;
      }
      el.textContent = text.slice(0, i);
      this.host.scrollTop = this.host.scrollHeight;
      // A soft tick every few characters reads as a teletype rather than noise.
      if (i > 0 && i % 3 === 0 && text[i - 1] !== ' ') playSfx('ui');
      await this.wait(delay);
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      if (ms <= 0) {
        resolve();
        return;
      }
      const started = performance.now();
      const step = (): void => {
        if (this.cancelled || this.skipCurrent || performance.now() - started >= ms) {
          resolve();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
}
