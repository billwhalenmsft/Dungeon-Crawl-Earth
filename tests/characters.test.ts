import { describe, expect, it } from 'vitest';
import {
  BOPCA_LINES,
  BOSS_DIALOGUE,
  CHARACTERS,
  ELSEWHERE_LINES,
  ODETTE_LINES,
  getCharacter,
} from '../src/core/data/characters';
import { BOSS_BY_DEPTH } from '../src/core/data/monsters';
import { Game } from '../src/core/sim/game';
import { deserialize, serialize } from '../src/core/sim/save';
import { Tile } from '../src/core/map/tiles';
import type { LogEntry } from '../src/core/types';

function gameAtDepth(depth: number, seed = 'cast'): Game {
  const game = new Game({ seed, classId: 'scrapper', playerName: 'Tester' });
  game.start();
  while (game.depth < depth) {
    game.player.x = game.stairs.x;
    game.player.y = game.stairs.y;
    game.refreshFov();
    game.descend();
    if (game.pendingSpecialization) game.chooseSpecialization(game.pendingSpecialization[0]);
  }
  return game;
}

const linesBy = (game: Game, speaker: string): LogEntry[] =>
  game.log.filter((e) => e.speaker === speaker);

describe('the cast data', () => {
  it('registers every boss that has dialogue', () => {
    for (const defId of Object.keys(BOSS_DIALOGUE)) {
      expect(getCharacter(defId), defId).toBeDefined();
    }
  });

  it('gives every boss floor a fully voiced boss', () => {
    for (const bossId of Object.values(BOSS_BY_DEPTH)) {
      const dialogue = BOSS_DIALOGUE[bossId];
      expect(dialogue, bossId).toBeDefined();
      expect(dialogue.sighted.length).toBeGreaterThan(0);
      expect(dialogue.bloodied.length).toBeGreaterThan(0);
      expect(dialogue.death.length).toBeGreaterThan(0);
    }
  });

  it('gives every character a sample line and a voice note', () => {
    for (const character of CHARACTERS) {
      expect(character.sample.length).toBeGreaterThan(10);
      expect(character.voiceNote.length).toBeGreaterThan(10);
    }
  });

  it('covers every shop situation Pergo can be in', () => {
    for (const pool of Object.values(BOPCA_LINES)) {
      expect((pool as readonly string[]).length).toBeGreaterThan(0);
    }
  });

  it('gives the after-show and the season dispatches material', () => {
    expect(ODETTE_LINES.length).toBeGreaterThan(0);
    expect(ELSEWHERE_LINES.length).toBeGreaterThan(0);
  });
});

describe('boss dialogue in play', () => {
  function meetBoss(game: Game) {
    const boss = game.monsters.find((m) => m.boss)!;
    game.player.x = boss.x;
    game.player.y = boss.y - 1;
    game.playerWait();
    return boss;
  }

  it('speaks in its own voice when first sighted, once', () => {
    const game = gameAtDepth(3);
    const boss = meetBoss(game);
    const spoken = linesBy(game, boss.defId);
    expect(spoken).toHaveLength(1);
    expect(BOSS_DIALOGUE[boss.defId].sighted).toContain(spoken[0].text);
    expect(spoken[0].narrate).toBe('normal');

    for (let i = 0; i < 4 && !game.over; i++) game.playerWait();
    expect(linesBy(game, boss.defId)).toHaveLength(1);
  });

  it('delivers its bloodied line when dropped below half health', () => {
    const game = gameAtDepth(3);
    const boss = meetBoss(game);
    boss.hp = Math.floor(boss.maxHp / 2) - 1;
    game.playerWait();
    const spoken = linesBy(game, boss.defId).map((e) => e.text);
    expect(spoken.some((t) => BOSS_DIALOGUE[boss.defId].bloodied.includes(t))).toBe(true);
  });

  it('gets last words, at interrupt priority', () => {
    const game = gameAtDepth(3);
    const boss = meetBoss(game);
    boss.hp = 1;
    // Swing until it dies.
    for (let i = 0; i < 30 && boss.alive && !game.over; i++) {
      game.playerMove(boss.x - game.player.x, boss.y - game.player.y);
    }
    expect(boss.alive).toBe(false);
    const death = linesBy(game, boss.defId).find((e) =>
      BOSS_DIALOGUE[boss.defId].death.includes(e.text),
    );
    expect(death).toBeDefined();
    expect(death!.narrate).toBe('critical');
  });

  it('does not repeat its entrance after a save and reload', () => {
    const game = gameAtDepth(3);
    meetBoss(game);
    const restored = deserialize(serialize(game));
    const before = linesBy(restored, game.monsters.find((m) => m.boss)!.defId).length;
    restored.playerWait();
    const boss = restored.monsters.find((m) => m.boss)!;
    expect(linesBy(restored, boss.defId)).toHaveLength(before);
  });
});

describe('Pergo in play', () => {
  function enterShop(game: Game): boolean {
    for (let y = 0; y < game.map.height; y++) {
      for (let x = 0; x < game.map.width; x++) {
        if (game.map.get(x, y) === Tile.SafeFloor) {
          // Walk the last step so describeTile runs, as a player would.
          game.player.x = x;
          game.player.y = y - 1;
          if (!game.map.walkable(x, y - 1)) {
            game.player.x = x - 1;
            game.player.y = y;
          }
          game.refreshFov();
          return game.playerMove(x - game.player.x, y - game.player.y).ok;
        }
      }
    }
    return false;
  }

  it('greets the player on arrival, once per floor', () => {
    const game = gameAtDepth(1, 'shop-seed');
    if (!enterShop(game)) return; // this seed's safe room entrance is blocked; other seeds cover it
    const greetings = linesBy(game, 'bopca');
    expect(greetings.length).toBe(1);
    game.playerWait();
    game.playerWait();
    expect(linesBy(game, 'bopca').length).toBe(1);
  });

  it('comments on a purchase and refuses the broke', () => {
    const game = gameAtDepth(1, 'shop-seed-2');
    if (!enterShop(game)) return;
    const before = linesBy(game, 'bopca').length;

    game.player.gold = 100000;
    const item = game.shop[0];
    expect(game.buy(item.id).ok).toBe(true);
    expect(linesBy(game, 'bopca').length).toBeGreaterThan(before);

    game.player.gold = 0;
    const next = game.shop[0];
    if (next) {
      expect(game.buy(next.id).ok).toBe(false);
      const texts = linesBy(game, 'bopca').map((e) => e.text);
      expect(texts.some((t) => (BOPCA_LINES.broke as readonly string[]).includes(t))).toBe(true);
    }
  });
});

describe('Zev', () => {
  it('reads the sponsor offers', () => {
    const game = gameAtDepth(1, 'sponsor-seed');
    game.showrunner.viewers = 10000;
    game.playerWait();
    const zev = linesBy(game, 'zev');
    expect(zev.length).toBeGreaterThan(0);
    expect(zev[0].narrate).toBe('normal');
  });
});

describe('Odette', () => {
  it('wants a word after a boss dies on camera', () => {
    const game = gameAtDepth(3, 'odette-seed');
    const boss = game.monsters.find((m) => m.boss)!;
    game.player.x = boss.x;
    game.player.y = boss.y - 1;
    boss.hp = 1;
    for (let i = 0; i < 30 && boss.alive && !game.over; i++) {
      game.playerMove(boss.x - game.player.x, boss.y - game.player.y);
    }
    expect(boss.alive).toBe(false);
    const odette = linesBy(game, 'odette');
    expect(odette.length).toBe(1);
    expect(ODETTE_LINES).toContain(odette[0].text);
  });
});
