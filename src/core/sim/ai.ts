import { chebyshev, hasLineOfSight } from '../map/fov';
import { stepDownhill, stepUphill } from '../map/pathfind';
import type { DungeonMap } from '../map/tiles';
import type { RNG } from '../rng';
import type { Actor } from '../types';
import { hasStatus } from './statuses';

export type AiAction =
  | { type: 'wait' }
  | { type: 'move'; x: number; y: number }
  | { type: 'attack'; targetId: string };

export interface AiContext {
  map: DungeonMap;
  rng: RNG;
  player: Actor;
  /** Dijkstra field with the player at 0. Shared by every monster this turn. */
  playerField: Float64Array;
  occupied: (x: number, y: number) => boolean;
}

/**
 * Monster turn logic.
 *
 * Deliberately simple and readable: perceive, pick a state, act. Everything
 * interesting about a monster lives in its data (speed, range, flee threshold)
 * rather than in bespoke code, so the bestiary stays cheap to extend.
 */
export function decide(monster: Actor, ctx: AiContext): AiAction {
  if (hasStatus(monster, 'stunned')) return { type: 'wait' };

  const ai = monster.ai ?? { state: 'idle' as const, turnsSinceSeen: 0 };
  monster.ai = ai;

  const dist = chebyshev(monster.x, monster.y, ctx.player.x, ctx.player.y);
  const blind = hasStatus(monster, 'blinded');
  const perception = blind ? 1 : monster.boss ? 14 : 10;
  const canSee =
    ctx.player.alive &&
    dist <= perception &&
    hasLineOfSight(ctx.map, monster.x, monster.y, ctx.player.x, ctx.player.y);

  if (canSee) {
    ai.state = 'hunting';
    ai.lastKnownPlayer = { x: ctx.player.x, y: ctx.player.y };
    ai.turnsSinceSeen = 0;
  } else {
    ai.turnsSinceSeen += 1;
    // Give up the chase after a while so the floor does not turn into a
    // permanent conga line of everything you ever woke up.
    if (ai.turnsSinceSeen > 12) {
      ai.state = 'idle';
      ai.lastKnownPlayer = undefined;
    }
  }

  const hpFraction = monster.hp / Math.max(1, monster.maxHp);
  if (monster.fleeAt !== undefined && hpFraction <= monster.fleeAt && canSee) {
    ai.state = 'fleeing';
  } else if (ai.state === 'fleeing' && hpFraction > (monster.fleeAt ?? 0) + 0.15) {
    ai.state = 'hunting';
  }

  if (ai.state === 'fleeing') {
    const away = stepUphill(ctx.map, ctx.playerField, monster.x, monster.y, ctx.occupied);
    if (away) return { type: 'move', x: away.x, y: away.y };
    // Cornered: fight.
    if (dist <= monster.attackRange) return { type: 'attack', targetId: ctx.player.id };
    return { type: 'wait' };
  }

  if (canSee && dist <= monster.attackRange) {
    // Ranged attackers back off when the player closes, so they keep shooting.
    if (monster.attackRange > 1 && dist <= 1) {
      const away = stepUphill(ctx.map, ctx.playerField, monster.x, monster.y, ctx.occupied);
      if (away && ctx.rng.chance(0.6)) return { type: 'move', x: away.x, y: away.y };
    }
    return { type: 'attack', targetId: ctx.player.id };
  }

  if (ai.state === 'hunting' && ai.lastKnownPlayer) {
    const step = stepDownhill(ctx.map, ctx.playerField, monster.x, monster.y, ctx.occupied);
    if (step) return { type: 'move', x: step.x, y: step.y };
    return { type: 'wait' };
  }

  // Idle wander. Keeps floors feeling alive without dragging everything to you.
  if (ctx.rng.chance(0.35)) {
    const dx = ctx.rng.range(-1, 1);
    const dy = ctx.rng.range(-1, 1);
    const nx = monster.x + dx;
    const ny = monster.y + dy;
    if ((dx !== 0 || dy !== 0) && ctx.map.walkable(nx, ny) && !ctx.occupied(nx, ny)) {
      return { type: 'move', x: nx, y: ny };
    }
  }
  return { type: 'wait' };
}
