import { CHARACTERS, getCharacter } from '../../core/data/characters';
import type { VoiceProfile } from './voice';

/**
 * The voice treatment for each character.
 *
 * Deliberately audiobook-style: every character is performed by the *same*
 * engine voice the player chose for the narrator, distinguished by pitch, rate
 * and level — the way a single human narrator plays a whole cast. That is both
 * the effect the source material is loved for and the only approach that works
 * on a device with one installed voice.
 *
 * Registers are spread wide on purpose. With synthetic voices, a subtle
 * difference reads as an accident; a large one reads as a character.
 */
export const CAST_VOICES: Record<string, VoiceProfile> = {
  // The baseline everyone else is measured against.
  system: { rate: 0.98, pitch: 0.82, volume: 1 },

  // Zev, Borant PR: brisk, bright, professionally exhausted.
  zev: { rate: 1.12, pitch: 1.12, volume: 0.95 },

  // Pergo the bopca: reedy and quick, pitched well above everyone.
  bopca: { rate: 1.15, pitch: 1.42, volume: 0.95 },

  // Odette: measured, silky, a half-step above the System and far more amused.
  odette: { rate: 0.96, pitch: 1.08, volume: 1 },

  // The Fountain: slow and deep, syllables surfacing one at a time.
  boss_fountain: { rate: 0.78, pitch: 0.62, volume: 1 },

  // Gridlock: the floor of the engine's range, ground out at idle speed.
  boss_gridlock: { rate: 0.72, pitch: 0.45, volume: 1 },

  // The Curator: light, brisk, over-articulated.
  boss_curator: { rate: 1.08, pitch: 1.22, volume: 0.95 },

  // The Showrunner: near the System's register but warmer — which is worse.
  boss_showrunner: { rate: 1.02, pitch: 0.92, volume: 1 },
};

/** Voice for a speaker id, defaulting to the System's register. */
export function voiceFor(speaker: string | undefined): VoiceProfile {
  return (speaker && CAST_VOICES[speaker]) || CAST_VOICES.system;
}

/** Display name for a speaker id, for log rendering. */
export function speakerName(speaker: string | undefined): string | null {
  if (!speaker || speaker === 'system') return null;
  return getCharacter(speaker)?.name ?? null;
}

/** Cast list for the audio panel: everyone, with their audition line. */
export function castList(): {
  id: string;
  name: string;
  billing: string;
  voiceNote: string;
  sample: string;
}[] {
  return CHARACTERS.map((c) => ({
    id: c.id,
    name: c.name,
    billing: c.billing,
    voiceNote: c.voiceNote,
    sample: c.sample,
  }));
}
