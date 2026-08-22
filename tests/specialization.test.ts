import { describe, expect, it } from 'vitest';
import { CLASSES } from '../src/core/data/classes';
import { getSkill } from '../src/core/data/skills';
import {
  SPECIALIZATIONS,
  SPECIALIZATION_DEPTH,
  specializationsFor,
} from '../src/core/data/specializations';
import { Game } from '../src/core/sim/game';
import { deserialize, serialize } from '../src/core/sim/save';
import { derive } from '../src/core/sim/stats';

function gameAtSpecDepth(classId = 'scrapper'): Game {
  const game = new Game({ seed: `spec-${classId}`, classId, playerName: 'Tester' });
  game.start();
  // Walk the stairs down to the ceremony floor.
  while (game.depth < SPECIALIZATION_DEPTH) {
    game.player.x = game.stairs.x;
    game.player.y = game.stairs.y;
    game.refreshFov();
    game.descend();
  }
  return game;
}

describe('specialization data', () => {
  it('gives every class exactly two options', () => {
    for (const cls of CLASSES) {
      expect(specializationsFor(cls.id)).toHaveLength(2);
    }
  });

  it('points every specialization at a real skill', () => {
    for (const spec of SPECIALIZATIONS) {
      expect(getSkill(spec.skillId), `${spec.id} -> ${spec.skillId}`).toBeDefined();
    }
  });

  it('uses unique ids', () => {
    const ids = SPECIALIZATIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('the ceremony', () => {
  it('is offered on arrival at the specialization floor', () => {
    const game = gameAtSpecDepth();
    expect(game.depth).toBe(SPECIALIZATION_DEPTH);
    expect(game.pendingSpecialization).toHaveLength(2);
  });

  it('blocks the run until it is answered', () => {
    const game = gameAtSpecDepth();
    const turnBefore = game.turn;
    expect(game.playerWait().ok).toBe(false);
    expect(game.playerMove(1, 0).ok).toBe(false);
    expect(game.pickUp().ok).toBe(false);
    expect(game.descend().ok).toBe(false);
    expect(game.turn).toBe(turnBefore);
  });

  it('refuses an option that was not offered', () => {
    const game = gameAtSpecDepth('scrapper');
    expect(game.chooseSpecialization('headliner').ok).toBe(false);
    expect(game.chooseSpecialization('not_a_real_id').ok).toBe(false);
    expect(game.pendingSpecialization).not.toBeNull();
  });

  it('applies the bonuses, grants the skill, and unblocks the run', () => {
    const game = gameAtSpecDepth('scrapper');
    const before = derive(game.player);
    const [first] = game.pendingSpecialization!;

    expect(game.chooseSpecialization(first).ok).toBe(true);
    expect(game.pendingSpecialization).toBeNull();
    expect(game.player.specialization).toBe(first);

    const after = derive(game.player);
    expect(after.maxHp).toBeGreaterThan(before.maxHp);
    expect(game.player.skills.length).toBeGreaterThan(0);
    expect(game.player.hp).toBe(after.maxHp);
    expect(game.playerWait().ok).toBe(true);
  });

  it('is only offered once per run', () => {
    const game = gameAtSpecDepth();
    game.chooseSpecialization(game.pendingSpecialization![0]);
    game.player.x = game.stairs.x;
    game.player.y = game.stairs.y;
    game.refreshFov();
    game.descend();
    expect(game.pendingSpecialization).toBeNull();
  });

  it('survives a save and reload while still pending', () => {
    const game = gameAtSpecDepth('comedian');
    const restored = deserialize(serialize(game));
    expect(restored.pendingSpecialization).toEqual(game.pendingSpecialization);
    expect(restored.playerWait().ok).toBe(false);
    expect(restored.chooseSpecialization(restored.pendingSpecialization![0]).ok).toBe(true);
  });

  it('keeps the chosen specialization across a reload', () => {
    const game = gameAtSpecDepth('handler');
    game.chooseSpecialization(game.pendingSpecialization![1]);
    const restored = deserialize(serialize(game));
    expect(restored.player.specialization).toBe(game.player.specialization);
    expect(restored.player.skills).toEqual(game.player.skills);
  });
});
