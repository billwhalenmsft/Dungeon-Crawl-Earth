/**
 * Export every pre-renderable cast line as JSON, for the voice generator.
 *
 *   npx vite-node scripts/voice-lines.ts > voice-lines.json
 *
 * Only the *cast* is listed — bosses, Sixth, the Announcer — because their
 * dialogue is fully authored, static text. The System is deliberately absent:
 * its lines are templated with run state (names, numbers, floors), and it is
 * an AI in the fiction, so the browser's synthetic voice IS its character.
 */
import { BOSS_DIALOGUE, CHARACTERS, SIXTH_LINES } from '../src/core/data/characters';
import { SPONSORS } from '../src/core/data/barks';
import { voiceLineHash } from '../src/core/voicehash';

interface VoiceLine {
  speaker: string;
  text: string;
  hash: string;
}

const lines: VoiceLine[] = [];
const seen = new Set<string>();

function add(speaker: string, text: string): void {
  const hash = voiceLineHash(speaker, text);
  if (seen.has(hash)) return;
  seen.add(hash);
  lines.push({ speaker, text, hash });
}

for (const [bossId, dialogue] of Object.entries(BOSS_DIALOGUE)) {
  for (const pool of [dialogue.sighted, dialogue.bloodied, dialogue.death]) {
    for (const text of pool) add(bossId, text);
  }
}

for (const pool of Object.values(SIXTH_LINES)) {
  for (const text of pool) add('sixth', text);
}

for (const sponsor of SPONSORS) {
  add('announcer', sponsor.offer);
}

// Audition lines for every cast member with a recorded voice.
for (const character of CHARACTERS) {
  if (character.id === 'system') continue;
  add(character.id, character.sample);
}

console.log(JSON.stringify({ lines }, null, 2));
