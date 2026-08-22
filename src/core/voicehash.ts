/**
 * Stable id for a voiced line: hash of `speaker|text`.
 *
 * The voice pipeline pre-renders every authored cast line to an audio clip
 * named by this hash, and the runtime looks clips up by recomputing it — so
 * the generation script and the client must agree exactly. FNV-1a, hex.
 *
 * Editing a line of dialogue changes its hash, which orphans the old clip and
 * makes the runtime fall back to speech synthesis until the clips are
 * regenerated — a graceful miss rather than the wrong audio.
 */
export function voiceLineHash(speaker: string, text: string): string {
  const input = `${speaker}|${text}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
