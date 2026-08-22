import type { GameEvent } from '../../core/events';
import type { Game } from '../../core/sim/game';
import type { LogEntry } from '../../core/types';
import { ambience } from './ambience';
import { audio } from './context';
import { playSfx } from './sfx';
import { voiceFor } from './casting';
import { narrator, type ProfileName, type VoiceProfile } from './voice';

export interface AudioSettings {
  voice: boolean;
  sfx: boolean;
  ambience: boolean;
  voiceName: string | null;
  sfxVolume: number;
  ambienceVolume: number;
  voiceVolume: number;
}

const DEFAULTS: AudioSettings = {
  voice: true,
  sfx: true,
  ambience: true,
  voiceName: null,
  sfxVolume: 0.7,
  ambienceVolume: 0.3,
  voiceVolume: 1,
};

const STORAGE_KEY = 'dce.audio.v1';

/**
 * Translates the simulation into sound.
 *
 * Two inputs: the event bus drives sound effects, and the message log drives
 * narration. Narration reads the log rather than the events because the log is
 * where the System's actual wording lives — the same sentence the player sees
 * is the sentence they hear, so the two can never drift.
 */
export class AudioDirector {
  settings: AudioSettings = { ...DEFAULTS };
  private lastSpokenLogId = -1;
  private collapsing = false;

  constructor() {
    this.load();
  }

  // ------------------------------------------------------------ settings

  private load(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) this.settings = { ...DEFAULTS, ...JSON.parse(raw) };
    } catch {
      this.settings = { ...DEFAULTS };
    }
    this.apply();
  }

  save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      /* storage disabled; settings just will not persist */
    }
  }

  apply(): void {
    narrator.setEnabled(this.settings.voice);
    narrator.volume = this.settings.voiceVolume;
    if (this.settings.voiceName) narrator.setVoice(this.settings.voiceName);
    audio.setSfxVolume(this.settings.sfx ? this.settings.sfxVolume : 0);
    audio.setAmbienceVolume(this.settings.ambience ? this.settings.ambienceVolume : 0);
    if (!this.settings.ambience && ambience.running) ambience.stop();
  }

  update(patch: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.apply();
    this.save();
  }

  /**
   * Pin whichever voice the narrator auto-selected.
   *
   * The browser fills its voice list in asynchronously, so the default is only
   * known after startup. Without pinning it, a player who never opens the audio
   * panel could get a different narrator each session as the list reorders.
   */
  adoptDefaultVoice(name: string | null): void {
    if (this.settings.voiceName || !name) return;
    this.settings.voiceName = name;
    narrator.setVoice(name);
    this.save();
  }

  /** Must be called from a user gesture before anything will make a sound. */
  unlock(): void {
    audio.unlock();
    this.apply();
  }

  // ------------------------------------------------------------ playback

  startFloor(depth: number): void {
    if (this.settings.ambience) ambience.start(depth);
    this.collapsing = false;
  }

  stopAll(): void {
    narrator.stop();
    ambience.stop();
  }

  /** Speak any log lines the sim flagged as narration, each in its own voice. */
  narrateLog(log: LogEntry[]): void {
    for (const entry of log) {
      if (entry.id <= this.lastSpokenLogId) continue;
      this.lastSpokenLogId = entry.id;
      if (!entry.narrate) continue;
      narrator.say(entry.text, profileFor(entry), entry.narrate, undefined, entry.speaker);
    }
  }

  resetNarrationCursor(log: LogEntry[]): void {
    // On load or restart, treat everything already in the log as heard, so a
    // resumed run does not replay an hour of narration at you.
    this.lastSpokenLogId = log.length > 0 ? log[log.length - 1].id : -1;
  }

  syncAmbience(game: Game): void {
    if (game.collapsing !== this.collapsing) {
      this.collapsing = game.collapsing;
      ambience.setCollapsing(this.collapsing);
      if (this.collapsing) playSfx('collapse');
    }
  }

  handleEvent(event: GameEvent, game: Game): void {
    if (!this.settings.sfx) return;

    switch (event.type) {
      case 'attack': {
        const visible = game.map.isVisible(event.target.x, event.target.y);
        if (!visible) break;
        if (event.target.kind === 'player') playSfx('hurt');
        else playSfx(event.crit ? 'crit' : 'hit');
        break;
      }
      case 'miss':
        if (event.attacker.kind === 'player') playSfx('miss');
        break;
      case 'kill':
        if (event.killer.kind === 'player') playSfx('kill');
        break;
      case 'levelUp':
        playSfx('levelUp');
        break;
      case 'boxOpened': {
        const brightness = { bronze: 0, silver: 0.4, gold: 0.7, platinum: 1, celestial: 1.4 };
        playSfx('boxOpen', brightness[event.tier] ?? 0.5);
        if (event.items.some((i) => i.rarity === 'legendary' || i.rarity === 'celestial')) {
          window.setTimeout(() => playSfx('legendary'), 420);
        }
        break;
      }
      case 'achievement':
        playSfx('achievement');
        break;
      case 'sponsor':
        playSfx('sponsor');
        break;
      case 'descend':
        playSfx('descend');
        this.startFloor(event.depth);
        break;
      case 'bossSighted':
        playSfx('collapse', 0.6);
        break;
      case 'gameOver':
        playSfx(event.victory ? 'victory' : 'death');
        break;
      default:
        break;
    }
  }
}

function profileFor(entry: LogEntry): ProfileName | VoiceProfile {
  // A named speaker always wins: a boss line stays in the boss's register even
  // when its tone is 'danger'.
  if (entry.speaker && entry.speaker !== 'system') return voiceFor(entry.speaker);
  if (entry.tone === 'sponsor') return 'sponsor';
  if (entry.tone === 'danger') return 'urgent';
  return 'system';
}

export const audioDirector = new AudioDirector();
