/**
 * The System's voice.
 *
 * Built on the Web Speech API so there is no API key, no network round trip and
 * no audio to ship — the narration works offline and starts instantly. The
 * trade-off is that voice quality and availability vary by platform, so the
 * user can pick a voice, and everything degrades silently when speech is
 * unavailable.
 */

import { clips } from './clips';

export type VoicePriority =
  /** Interrupts whatever is speaking. Deaths, bosses, ceremonies. */
  | 'critical'
  /** Queues behind current speech. Achievements, floor intros. */
  | 'normal'
  /** Dropped entirely if anything else is speaking. Combat colour. */
  | 'ambient';

export interface VoiceProfile {
  rate: number;
  pitch: number;
  volume: number;
}

/**
 * The narrator and the sponsors read differently — the System is flat and
 * unhurried, sponsor spots are brighter and faster, like an ad break.
 */
export const PROFILES = {
  system: { rate: 0.98, pitch: 0.82, volume: 1 },
  urgent: { rate: 1.12, pitch: 0.78, volume: 1 },
  sponsor: { rate: 1.08, pitch: 1.05, volume: 0.92 },
  ceremony: { rate: 0.9, pitch: 0.8, volume: 1 },
} satisfies Record<string, VoiceProfile>;

export type ProfileName = keyof typeof PROFILES;

interface QueuedLine {
  text: string;
  profile: VoiceProfile;
  /** Cast member id — a recorded clip is preferred over synthesis when set. */
  speaker?: string;
  onStart?: () => void;
  onEnd?: () => void;
}

/** Voices that read as a broadcast announcer rather than a phone assistant. */
const PREFERRED_VOICES = [
  'Google UK English Male',
  'Microsoft Guy Online',
  'Microsoft Ryan Online',
  'Microsoft David',
  'Daniel',
  'Arthur',
  'Google US English',
  'Alex',
];

export class Narrator {
  enabled = true;
  volume = 1;

  private synth: SpeechSynthesis | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private chosenVoiceName: string | null = null;
  private queue: QueuedLine[] = [];
  private speaking = false;
  private keepAlive: number | null = null;
  private watchdog: number | null = null;
  private onVoicesChanged: (() => void) | null = null;

  constructor() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.synth = window.speechSynthesis;
    this.loadVoices();
    // getVoices() is empty on first call in most browsers; it fills in async.
    this.synth.addEventListener?.('voiceschanged', () => this.loadVoices());
  }

  get available(): boolean {
    return this.synth !== null;
  }

  get isSpeaking(): boolean {
    return this.speaking;
  }

  /** Voices worth offering the player — English only, deduplicated by name. */
  listVoices(): { name: string; lang: string }[] {
    const seen = new Set<string>();
    return this.voices
      .filter((v) => v.lang.toLowerCase().startsWith('en'))
      .filter((v) => (seen.has(v.name) ? false : (seen.add(v.name), true)))
      .map((v) => ({ name: v.name, lang: v.lang }));
  }

  get currentVoiceName(): string | null {
    return this.chosenVoiceName;
  }

  setVoice(name: string | null): void {
    this.chosenVoiceName = name;
  }

  /** Fires when the voice list arrives, so the settings UI can repopulate. */
  onVoicesReady(callback: () => void): void {
    this.onVoicesChanged = callback;
    if (this.voices.length > 0) callback();
  }

  private loadVoices(): void {
    if (!this.synth) return;
    this.voices = this.synth.getVoices();
    if (!this.chosenVoiceName && this.voices.length > 0) {
      this.chosenVoiceName = this.pickDefaultVoice();
    }
    if (this.voices.length > 0) this.onVoicesChanged?.();
  }

  private pickDefaultVoice(): string | null {
    for (const preferred of PREFERRED_VOICES) {
      const match = this.voices.find((v) => v.name === preferred);
      if (match) return match.name;
    }
    const english = this.voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    return english?.name ?? this.voices[0]?.name ?? null;
  }

  private resolveVoice(): SpeechSynthesisVoice | null {
    if (this.chosenVoiceName) {
      const match = this.voices.find((v) => v.name === this.chosenVoiceName);
      if (match) return match;
    }
    return null;
  }

  say(
    text: string,
    profile: ProfileName | VoiceProfile = 'system',
    priority: VoicePriority = 'normal',
    hooks?: { onStart?: () => void; onEnd?: () => void },
    speaker?: string,
  ): void {
    // A recorded performance only needs an <audio> element, so clips work even
    // where the speech engine is missing — but the master switch still rules.
    const hasClip = speaker ? clips.has(speaker, text) : false;
    if ((!this.synth && !hasClip) || !this.enabled || !text.trim()) {
      hooks?.onEnd?.();
      return;
    }

    const line = this.clean(text);
    if (!line) {
      hooks?.onEnd?.();
      return;
    }

    if (priority === 'ambient' && (this.speaking || this.queue.length > 0)) {
      hooks?.onEnd?.();
      return;
    }
    if (priority === 'critical') {
      this.queue = [];
      clips.stop();
      this.synth?.cancel();
      this.speaking = false;
    }
    // A backed-up queue means the System is narrating things that happened a
    // while ago. Drop the stale middle rather than falling further behind.
    if (this.queue.length > 3) this.queue.splice(0, this.queue.length - 3);

    const resolved: VoiceProfile = typeof profile === 'string' ? PROFILES[profile] : profile;
    this.queue.push({
      text: line,
      profile: resolved,
      speaker,
      onStart: hooks?.onStart,
      onEnd: hooks?.onEnd,
    });
    this.pump();
  }

  /** Strip markup and expand things a speech engine reads badly. */
  private clean(text: string): string {
    return text
      .replace(/<[^>]*>/g, ' ')
      .replace(/\bHP\b/g, 'health')
      .replace(/\bMP\b/g, 'signal')
      .replace(/\bXP\b/g, 'experience')
      .replace(/—/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private pump(): void {
    if (this.speaking) return;
    const next = this.queue.shift();
    if (!next) return;

    // The cast's authored lines exist as recorded clips — a real performance
    // beats synthesis every time one is available.
    if (next.speaker && clips.has(next.speaker, next.text)) {
      this.playClip(next);
      return;
    }

    if (!this.synth) {
      next.onEnd?.();
      this.pump();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(next.text);
    const profile = next.profile;
    utterance.rate = profile.rate;
    utterance.pitch = profile.pitch;
    utterance.volume = profile.volume * this.volume;
    const voice = this.resolveVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }

    let finished = false;
    const finish = (): void => {
      if (finished) return;
      finished = true;
      this.speaking = false;
      this.stopKeepAlive();
      this.stopWatchdog();
      next.onEnd?.();
      this.pump();
    };

    utterance.onstart = () => next.onStart?.();
    utterance.onend = finish;
    utterance.onerror = finish;

    this.speaking = true;
    this.startKeepAlive();
    // Some engines (and headless browsers) accept an utterance and then never
    // fire onend or onerror. Callers await these callbacks, so a stuck
    // utterance would stall a cinematic permanently. Time it out generously.
    this.startWatchdog(estimateDuration(next.text, utterance.rate), finish);
    try {
      this.synth.speak(utterance);
    } catch {
      finish();
    }
  }

  private playClip(next: QueuedLine): void {
    let finished = false;
    const finish = (): void => {
      if (finished) return;
      finished = true;
      this.speaking = false;
      this.stopWatchdog();
      next.onEnd?.();
      this.pump();
    };

    this.speaking = true;
    this.startWatchdog(estimateDuration(next.text, 1) * 2, finish);
    const playback = clips.play(next.speaker!, next.text, next.profile.volume * this.volume);
    next.onStart?.();
    void playback.started.then((ok) => {
      if (!ok) {
        // Could not start (autoplay policy, decode error): perform it live
        // in the character's register instead of dropping the line.
        this.speaking = false;
        this.stopWatchdog();
        if (this.synth && !finished) {
          finished = true;
          this.queue.unshift({ ...next, speaker: undefined });
          this.pump();
          return;
        }
        finish();
      }
    });
    void playback.done.then(finish);
  }

  private startWatchdog(estimatedMs: number, finish: () => void): void {
    this.stopWatchdog();
    this.watchdog = window.setTimeout(finish, estimatedMs * 2 + 5000);
  }

  private stopWatchdog(): void {
    if (this.watchdog !== null) {
      window.clearTimeout(this.watchdog);
      this.watchdog = null;
    }
  }

  /**
   * Chrome silently stops speech after roughly 15 seconds unless the synth is
   * nudged. Pausing and resuming on a timer keeps long lines intact.
   */
  private startKeepAlive(): void {
    this.stopKeepAlive();
    this.keepAlive = window.setInterval(() => {
      if (!this.synth || !this.speaking) return;
      this.synth.pause();
      this.synth.resume();
    }, 10000);
  }

  private stopKeepAlive(): void {
    if (this.keepAlive !== null) {
      window.clearInterval(this.keepAlive);
      this.keepAlive = null;
    }
  }

  /** Drop everything pending — used on floor changes and when muting. */
  stop(): void {
    this.queue = [];
    this.speaking = false;
    this.stopKeepAlive();
    this.stopWatchdog();
    clips.stop();
    try {
      this.synth?.cancel();
    } catch {
      /* nothing useful to do */
    }
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    if (!value) this.stop();
  }
}

/** Rough spoken length, used only to size the stuck-utterance timeout. */
function estimateDuration(text: string, rate: number): number {
  const words = Math.max(1, text.trim().split(/\s+/).length);
  const wordsPerMinute = 165 * Math.max(0.5, rate);
  return (words / wordsPerMinute) * 60000;
}

export const narrator = new Narrator();
