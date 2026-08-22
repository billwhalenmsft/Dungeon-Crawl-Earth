import type { Actor, Status, StatusId } from '../types';

export interface StatusInfo {
  name: string;
  description: string;
  /** True if the status hurts the bearer — used by cure effects and UI colour. */
  harmful: boolean;
  glyph: string;
}

export const STATUS_INFO: Record<StatusId, StatusInfo> = {
  poisoned: { name: 'Poisoned', description: 'Losing health each turn.', harmful: true, glyph: '☠' },
  burning: { name: 'Burning', description: 'Taking fire damage each turn; ignores armour.', harmful: true, glyph: '🔥' },
  bleeding: { name: 'Bleeding', description: 'Losing health each turn and it is not stopping.', harmful: true, glyph: '✚' },
  stunned: { name: 'Stunned', description: 'Cannot act.', harmful: true, glyph: '✷' },
  slowed: { name: 'Slowed', description: 'Acting less often.', harmful: true, glyph: '↓' },
  blinded: { name: 'Blinded', description: 'Halved accuracy and no dodging.', harmful: true, glyph: '◌' },
  hasted: { name: 'Hasted', description: 'Acting more often.', harmful: false, glyph: '↑' },
  shielded: { name: 'Shielded', description: 'Bonus defense.', harmful: false, glyph: '◈' },
  enraged: { name: 'Enraged', description: 'More damage dealt, more damage taken.', harmful: false, glyph: '✦' },
  regenerating: { name: 'Regenerating', description: 'Recovering health each turn.', harmful: false, glyph: '✚' },
};

export function hasStatus(actor: Actor, id: StatusId): boolean {
  return actor.statuses.some((s) => s.id === id);
}

export function getStatus(actor: Actor, id: StatusId): Status | undefined {
  return actor.statuses.find((s) => s.id === id);
}

/**
 * Re-applying a status refreshes duration and keeps the stronger power, rather
 * than stacking. Stacking turns any damage-over-time into an instant win.
 */
export function applyStatus(actor: Actor, id: StatusId, duration: number, power: number): boolean {
  const existing = getStatus(actor, id);
  if (existing) {
    existing.duration = Math.max(existing.duration, duration);
    existing.power = Math.max(existing.power, power);
    return false;
  }
  actor.statuses.push({ id, duration, power });
  return true;
}

export function removeStatus(actor: Actor, id: StatusId): void {
  const i = actor.statuses.findIndex((s) => s.id === id);
  if (i >= 0) actor.statuses.splice(i, 1);
}

export function cureHarmful(actor: Actor): number {
  const before = actor.statuses.length;
  actor.statuses = actor.statuses.filter((s) => !STATUS_INFO[s.id].harmful);
  return before - actor.statuses.length;
}

/** Per-turn damage/heal from statuses. Returns net HP delta (negative hurts). */
export function tickStatuses(actor: Actor): { delta: number; expired: StatusId[] } {
  let delta = 0;
  const expired: StatusId[] = [];

  for (const status of actor.statuses) {
    switch (status.id) {
      case 'poisoned':
      case 'bleeding':
      case 'burning':
        delta -= status.power;
        break;
      case 'regenerating':
        delta += status.power;
        break;
      default:
        break;
    }
    status.duration -= 1;
  }

  actor.statuses = actor.statuses.filter((s) => {
    if (s.duration > 0) return true;
    expired.push(s.id);
    return false;
  });

  return { delta, expired };
}
