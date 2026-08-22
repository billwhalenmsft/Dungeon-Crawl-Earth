import { describe, expect, it } from 'vitest';
import { createMonster, createPlayer, gainXp } from '../src/core/sim/actor';
import { applyDamage, healActor, mitigate, resolveAttack } from '../src/core/sim/combat';
import { derive, xpForLevel } from '../src/core/sim/stats';
import { applyStatus, cureHarmful, tickStatuses } from '../src/core/sim/statuses';
import { getMonster } from '../src/core/data/monsters';
import { IdGen } from '../src/core/ids';
import { RNG } from '../src/core/rng';

function player() {
  return createPlayer(new IdGen(), new RNG(1), 'scrapper', 'Test', 5, 5);
}

describe('damage mitigation', () => {
  it('reduces damage but never to zero', () => {
    expect(mitigate(100, 0)).toBe(100);
    expect(mitigate(100, 45)).toBe(50);
    expect(mitigate(10, 100000)).toBe(1);
  });

  it('is monotonic in defense', () => {
    let previous = Infinity;
    for (let defense = 0; defense <= 200; defense += 10) {
      const damage = mitigate(200, defense);
      expect(damage).toBeLessThanOrEqual(previous);
      previous = damage;
    }
  });
});

describe('attacks', () => {
  it('kills a target whose hp reaches zero', () => {
    const rng = new RNG(3);
    const attacker = player();
    const target = createMonster(new IdGen(), getMonster('hoarder_rat')!, 1, 6, 5);
    target.hp = 1;
    let killed = false;
    for (let i = 0; i < 50 && !killed; i++) {
      killed = resolveAttack(rng, attacker, target).killed;
    }
    expect(killed).toBe(true);
    expect(target.alive).toBe(false);
    expect(target.hp).toBe(0);
  });

  it('never leaves hp below zero', () => {
    const target = player();
    applyDamage(target, 99999);
    expect(target.hp).toBe(0);
  });

  it('does not heal past the derived maximum', () => {
    const actor = player();
    actor.hp = 1;
    healActor(actor, 99999);
    expect(actor.hp).toBe(derive(actor).maxHp);
  });
});

describe('statuses', () => {
  it('refreshes rather than stacking', () => {
    const actor = player();
    expect(applyStatus(actor, 'poisoned', 5, 3)).toBe(true);
    expect(applyStatus(actor, 'poisoned', 8, 2)).toBe(false);
    expect(actor.statuses.filter((s) => s.id === 'poisoned')).toHaveLength(1);
    const poison = actor.statuses.find((s) => s.id === 'poisoned')!;
    expect(poison.duration).toBe(8);
    expect(poison.power).toBe(3);
  });

  it('expires after its duration', () => {
    const actor = player();
    applyStatus(actor, 'burning', 2, 4);
    tickStatuses(actor);
    expect(actor.statuses).toHaveLength(1);
    const { expired } = tickStatuses(actor);
    expect(expired).toContain('burning');
    expect(actor.statuses).toHaveLength(0);
  });

  it('nets damage-over-time against regeneration', () => {
    const actor = player();
    applyStatus(actor, 'poisoned', 5, 4);
    applyStatus(actor, 'regenerating', 5, 6);
    expect(tickStatuses(actor).delta).toBe(2);
  });

  it('cures only harmful statuses', () => {
    const actor = player();
    applyStatus(actor, 'poisoned', 5, 3);
    applyStatus(actor, 'hasted', 5, 1);
    expect(cureHarmful(actor)).toBe(1);
    expect(actor.statuses.map((s) => s.id)).toEqual(['hasted']);
  });

  it('changes derived speed when hasted or slowed', () => {
    const actor = player();
    const base = derive(actor).speed;
    applyStatus(actor, 'hasted', 5, 1);
    expect(derive(actor).speed).toBeGreaterThan(base);
    actor.statuses = [];
    applyStatus(actor, 'slowed', 5, 1);
    expect(derive(actor).speed).toBeLessThan(base);
  });
});

describe('progression', () => {
  it('levels up and restores vitals', () => {
    const actor = player();
    actor.hp = 1;
    const result = gainXp(actor, xpForLevel(1));
    expect(result.levelsGained).toBe(1);
    expect(actor.level).toBe(2);
    expect(actor.hp).toBe(derive(actor).maxHp);
    expect(actor.unspentPoints).toBe(2);
  });

  it('handles multiple levels from one award', () => {
    const actor = player();
    const result = gainXp(actor, xpForLevel(1) + xpForLevel(2) + xpForLevel(3));
    expect(result.levelsGained).toBe(3);
    expect(actor.level).toBe(4);
  });

  it('grants class skills at the right level', () => {
    const actor = player();
    gainXp(actor, xpForLevel(1) + xpForLevel(2));
    expect(actor.skills).toContain('cleave');
  });

  it('requires more xp at each level', () => {
    for (let level = 1; level < 20; level++) {
      expect(xpForLevel(level + 1)).toBeGreaterThan(xpForLevel(level));
    }
  });
});

describe('equipment', () => {
  it('adds equipped item mods to derived stats', () => {
    const actor = player();
    const before = derive(actor).attack;
    actor.equipment.trinket = {
      id: 'x',
      defId: 'x',
      name: 'Test Ring',
      kind: 'trinket',
      rarity: 'rare',
      glyph: '*',
      slot: 'trinket',
      mods: { attack: 25 },
      value: 1,
    };
    expect(derive(actor).attack).toBe(before + 25);
  });
});
