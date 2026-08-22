import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/sim/game';
import { deserialize, serialize } from '../src/core/sim/save';
import { dijkstraMap, stepDownhill } from '../src/core/map/pathfind';
import { chebyshev } from '../src/core/map/fov';
import { derive } from '../src/core/sim/stats';

function newGame(seed = 'test-seed', classId = 'scrapper'): Game {
  const game = new Game({ seed, classId, playerName: 'Tester' });
  game.start();
  return game;
}

/**
 * A minimal autopilot: heal when hurt, hit whatever is adjacent, otherwise walk
 * toward the stairs and take them. Good enough to exercise every subsystem
 * (combat, loot, levelling, collapse, descent) without a human.
 */
function autoplay(game: Game, maxActions: number): number {
  let actions = 0;
  while (!game.over && actions < maxActions) {
    actions++;

    // The floor-three ceremony blocks every other action until it is answered.
    if (game.pendingSpecialization) {
      game.chooseSpecialization(game.pendingSpecialization[0]);
      continue;
    }

    const stats = derive(game.player);
    if (game.player.hp < stats.maxHp * 0.35) {
      const potion = game.player.inventory.find(
        (i) => i.kind === 'consumable' && i.effect?.type === 'heal',
      );
      if (potion) {
        game.useItem(potion.id);
        continue;
      }
    }

    const box = game.player.inventory.find((i) => i.kind === 'lootbox');
    if (box) {
      game.useItem(box.id);
      continue;
    }

    const adjacent = game.monsters.find(
      (m) => m.alive && chebyshev(m.x, m.y, game.player.x, game.player.y) === 1,
    );
    if (adjacent) {
      game.playerMove(adjacent.x - game.player.x, adjacent.y - game.player.y);
      continue;
    }

    if (game.groundAt(game.player.x, game.player.y).length > 0) {
      game.pickUp();
      continue;
    }

    if (game.onStairs) {
      game.descend();
      continue;
    }

    const field = dijkstraMap(game.map, [game.stairs]);
    const step = stepDownhill(
      game.map,
      field,
      game.player.x,
      game.player.y,
      (x, y) => !!game.monsterAt(x, y),
    );
    if (step) game.playerMove(step.x - game.player.x, step.y - game.player.y);
    else game.playerWait();
  }
  return actions;
}

describe('game setup', () => {
  it('starts the player on a walkable tile with full vitals', () => {
    const game = newGame();
    expect(game.map.walkable(game.player.x, game.player.y)).toBe(true);
    expect(game.player.hp).toBe(derive(game.player).maxHp);
    expect(game.player.alive).toBe(true);
    expect(game.depth).toBe(1);
  });

  it('never spawns a monster on top of the player', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const game = newGame(seed);
      for (const monster of game.monsters) {
        expect(monster.x === game.player.x && monster.y === game.player.y).toBe(false);
      }
    }
  });

  it('spawns monsters and loot on reachable, walkable ground', () => {
    const game = newGame('spawn-check');
    expect(game.monsters.length).toBeGreaterThan(0);
    for (const monster of game.monsters) {
      expect(game.map.walkable(monster.x, monster.y)).toBe(true);
    }
    for (const entry of game.ground) {
      expect(game.map.walkable(entry.x, entry.y)).toBe(true);
    }
  });

  it('supports every class', () => {
    for (const classId of ['scrapper', 'signal_witch', 'handler', 'comedian']) {
      const game = newGame('cls', classId);
      expect(game.player.skills.length).toBeGreaterThan(0);
      expect(derive(game.player).maxHp).toBeGreaterThan(0);
    }
  });
});

describe('actions', () => {
  it('refuses to walk into a wall without consuming a turn', () => {
    const game = newGame('wall-test');
    // Find a wall next to the player.
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;
    const blocked = dirs.find(([dx, dy]) => !game.map.walkable(game.player.x + dx, game.player.y + dy));
    if (!blocked) return; // open spawn; nothing to assert on this seed
    const turnBefore = game.turn;
    const result = game.playerMove(blocked[0], blocked[1]);
    expect(result.ok).toBe(false);
    expect(game.turn).toBe(turnBefore);
  });

  it('advances the world clock when the player waits', () => {
    const game = newGame('clock');
    const before = game.turn;
    game.playerWait();
    expect(game.turn).toBeGreaterThan(before);
  });

  it('rejects a skill the player cannot afford', () => {
    const game = newGame('mp', 'signal_witch');
    game.player.mp = 0;
    const result = game.useSkill('signal_bolt', { x: game.player.x + 1, y: game.player.y });
    expect(result.ok).toBe(false);
  });

  it('puts a used skill on cooldown', () => {
    const game = newGame('cd', 'scrapper');
    game.player.mp = 999;
    game.useSkill('patch');
    expect(game.player.cooldowns['patch']).toBeGreaterThan(0);
  });

  it('equips from inventory and applies the stats', () => {
    const game = newGame('equip');
    const weapon = { ...game.player.equipment.weapon! , id: 'test-weapon', mods: { attack: 99 } };
    game.player.inventory.push(weapon);
    const before = derive(game.player).attack;
    expect(game.equipItem('test-weapon').ok).toBe(true);
    expect(derive(game.player).attack).toBeGreaterThan(before);
  });
});

describe('loot boxes', () => {
  it('always yields gold and logs contents', () => {
    const game = newGame('box');
    const goldBefore = game.player.gold;
    const contents = game.openLootBox('gold');
    expect(contents.gold).toBeGreaterThan(0);
    expect(game.player.gold).toBeGreaterThan(goldBefore);
    expect(game.player.inventory.length).toBeGreaterThanOrEqual(contents.items.length);
  });
});

describe('the collapse timer', () => {
  it('warns once the threshold is crossed', () => {
    const game = newGame('collapse-warn');
    expect(game.warned).toBe(false);
    // One player turn is ~10 ticks, so this lands just past the warning line.
    game.collapseTimer = 122;
    game.playerWait();
    game.playerWait();
    expect(game.warned).toBe(true);
    expect(game.collapsing).toBe(false);
  });

  it('damages the player once the floor starts coming down', () => {
    const game = newGame('collapse-damage');
    game.collapseTimer = 0;
    const hpBefore = game.player.hp;
    game.playerWait();
    expect(game.collapsing).toBe(true);
    expect(game.player.hp).toBeLessThan(hpBefore);
  });

  it('can kill a player who refuses to leave', () => {
    const game = newGame('collapse-kill');
    game.collapseTimer = 0;
    for (let i = 0; i < 200 && !game.over; i++) game.playerWait();
    expect(game.over).toBe(true);
    expect(game.player.alive).toBe(false);
  });
});

describe('autoplay', () => {
  it('survives a long headless run without throwing', () => {
    for (const seed of ['run-1', 'run-2', 'run-3']) {
      const game = newGame(seed);
      expect(() => autoplay(game, 4000)).not.toThrow();
      // Either the bot died, won, or is still going — all are valid. What
      // matters is the sim stayed internally consistent.
      expect(game.player.hp).toBeGreaterThanOrEqual(0);
      expect(game.turn).toBeGreaterThan(0);
      for (const monster of game.monsters) {
        if (monster.alive) expect(game.map.walkable(monster.x, monster.y)).toBe(true);
      }
    }
  });

  it('makes progress: kills things, gains xp, and descends', () => {
    const game = newGame('progress-seed');
    autoplay(game, 6000);
    expect(game.showrunner.stats.kills).toBeGreaterThan(0);
    expect(game.showrunner.stats.deepestDepth).toBeGreaterThan(1);
    expect(game.showrunner.viewers).toBeGreaterThan(0);
    expect(game.showrunner.unlocked.size).toBeGreaterThan(0);
  });

  it('never lets two actors occupy the same tile', () => {
    const game = newGame('overlap');
    autoplay(game, 1500);
    const seen = new Set<number>();
    for (const monster of game.monsters) {
      if (!monster.alive) continue;
      const key = monster.y * game.map.width + monster.x;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
    if (game.player.alive) {
      expect(seen.has(game.player.y * game.map.width + game.player.x)).toBe(false);
    }
  });
});

describe('determinism', () => {
  it('produces identical state from the same seed and inputs', () => {
    const a = newGame('deterministic');
    const b = newGame('deterministic');
    autoplay(a, 800);
    autoplay(b, 800);
    expect(a.turn).toBe(b.turn);
    expect(a.depth).toBe(b.depth);
    expect(a.player.hp).toBe(b.player.hp);
    expect(a.player.xp).toBe(b.player.xp);
    expect(a.showrunner.viewers).toBe(b.showrunner.viewers);
  });
});

describe('save and load', () => {
  it('round-trips a run exactly', () => {
    const game = newGame('save-test');
    autoplay(game, 500);

    const restored = deserialize(serialize(game));
    expect(restored.turn).toBe(game.turn);
    expect(restored.depth).toBe(game.depth);
    expect(restored.player.hp).toBe(game.player.hp);
    expect(restored.player.inventory.length).toBe(game.player.inventory.length);
    expect(restored.showrunner.viewers).toBe(game.showrunner.viewers);
    expect(Array.from(restored.map.tiles)).toEqual(Array.from(game.map.tiles));
  });

  it('continues identically after a reload', () => {
    const game = newGame('resume-test');
    autoplay(game, 300);
    const restored = deserialize(serialize(game));

    autoplay(game, 200);
    autoplay(restored, 200);

    expect(restored.turn).toBe(game.turn);
    expect(restored.player.hp).toBe(game.player.hp);
    expect(restored.depth).toBe(game.depth);
  });

  it('keeps charisma-derived loot luck across a reload', () => {
    const game = newGame('cha-test', 'comedian');
    const before = game.showrunner.luck;
    const restored = deserialize(serialize(game));
    expect(restored.showrunner.luck).toBeCloseTo(before, 5);
    expect(restored.showrunner.luck).toBeGreaterThan(0);
  });

  it('rejects an unknown save version', () => {
    const game = newGame('version-test');
    const data = serialize(game);
    data.version = 999;
    expect(() => deserialize(data)).toThrow();
  });
});
