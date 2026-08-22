import type { RNG } from '../rng';
import type { Actor, StatusId } from '../types';
import { derive } from './stats';
import { applyStatus, hasStatus } from './statuses';

export interface AttackResult {
  hit: boolean;
  damage: number;
  crit: boolean;
  killed: boolean;
  statusApplied?: StatusId;
}

/**
 * Diminishing-returns mitigation. Flat subtraction makes armour either
 * worthless or invincible; this keeps every point of defense worth something
 * while never reaching 100% reduction.
 */
export function mitigate(damage: number, defense: number): number {
  const reduction = defense / (defense + 45);
  return Math.max(1, Math.round(damage * (1 - reduction)));
}

export function resolveAttack(
  rng: RNG,
  attacker: Actor,
  target: Actor,
  powerMultiplier = 1,
  ignoreArmor = false,
): AttackResult {
  const atk = derive(attacker);
  const def = derive(target);

  const hitChance = Math.max(0.25, 0.92 - def.dodge);
  if (!rng.chance(hitChance)) {
    return { hit: false, damage: 0, crit: false, killed: false };
  }

  const crit = rng.chance(atk.crit);
  const variance = rng.float(0.85, 1.15);
  let raw = atk.attack * powerMultiplier * variance;
  if (crit) raw *= attacker.kind === 'player' ? 2 : 1.6;

  let damage = ignoreArmor ? Math.max(1, Math.round(raw)) : mitigate(raw, def.defense);

  // Enraged actors take more, which is the cost of the damage bonus.
  if (hasStatus(target, 'enraged')) damage = Math.round(damage * 1.2);

  const killed = applyDamage(target, damage);

  let statusApplied: StatusId | undefined;
  if (!killed && attacker.onHit && rng.chance(attacker.onHit.chance)) {
    const applied = applyStatus(
      target,
      attacker.onHit.id,
      attacker.onHit.duration,
      attacker.onHit.power,
    );
    if (applied) statusApplied = attacker.onHit.id;
  }

  return { hit: true, damage, crit, killed, statusApplied };
}

/** Subtract HP and flip `alive`. Returns true if this killed the target. */
export function applyDamage(target: Actor, amount: number): boolean {
  target.hp -= amount;
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    return true;
  }
  return false;
}

export function healActor(target: Actor, amount: number): number {
  const max = derive(target).maxHp;
  const before = target.hp;
  target.hp = Math.min(max, target.hp + amount);
  return target.hp - before;
}

export function restoreMp(target: Actor, amount: number): number {
  const max = derive(target).maxMp;
  const before = target.mp;
  target.mp = Math.min(max, target.mp + amount);
  return target.mp - before;
}
