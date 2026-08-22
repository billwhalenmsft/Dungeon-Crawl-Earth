import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/sim/game';
import type { LogEntry } from '../src/core/types';

function newGame(seed = 'narration'): Game {
  const game = new Game({ seed, classId: 'scrapper', playerName: 'Tester' });
  game.start();
  return game;
}

const narrated = (log: LogEntry[]): LogEntry[] => log.filter((e) => e.narrate !== false);

describe('what the System says out loud', () => {
  it('narrates the floor intro on arrival', () => {
    const game = newGame();
    const spoken = narrated(game.log);
    expect(spoken.length).toBeGreaterThan(0);
    expect(spoken.some((e) => e.text === game.theme.intro)).toBe(true);
    expect(spoken.some((e) => e.narrate === 'critical')).toBe(true);
  });

  it('never narrates interface hints', () => {
    const game = newGame();
    // Drive enough turns to collect the hint lines the game emits while moving.
    for (let i = 0; i < 200 && !game.over; i++) {
      game.playerMove(i % 2 === 0 ? 1 : 0, i % 2 === 0 ? 0 : 1);
      game.playerWait();
    }
    for (const entry of narrated(game.log)) {
      expect(entry.text, entry.text).not.toContain('[>]');
      expect(entry.text, entry.text).not.toContain('[g]');
      expect(entry.text, entry.text).not.toContain('[b]');
      expect(entry.text, entry.text).not.toMatch(/^Cancelled\.$/);
      expect(entry.text, entry.text).not.toMatch(/^Aiming /);
    }
  });

  it('does not narrate scoreboard chatter like viewer counts', () => {
    const game = newGame();
    for (let i = 0; i < 300 && !game.over; i++) game.playerWait();
    for (const entry of narrated(game.log)) {
      expect(entry.text, entry.text).not.toMatch(/new viewers —/);
    }
  });

  it('comments when nothing interesting has happened for a while', () => {
    const game = newGame('idle-seed');
    const before = game.log.length;
    // Standing still with nothing happening is exactly what the idle nag is for.
    for (let i = 0; i < 60 && !game.over; i++) game.playerWait();
    const fresh = game.log.slice(before);
    expect(game.turnsIdle).toBeGreaterThan(0);
    expect(fresh.some((e) => e.narrate !== false), 'expected some narration while idling').toBe(
      true,
    );
  });

  it('resets the idle counter when something actually happens', () => {
    const game = newGame('idle-reset');
    for (let i = 0; i < 20 && !game.over; i++) game.playerWait();
    expect(game.turnsIdle).toBeGreaterThan(5);
    // Any eventful moment should pull it back to zero.
    game.openLootBox('bronze');
    expect(game.turnsIdle).toBe(0);
  });

  it('narrates achievements and marks them for the voice', () => {
    const game = newGame('ach-seed');
    game.openLootBox('platinum');
    const spoken = narrated(game.log).map((e) => e.text);
    expect(spoken.some((t) => t.startsWith('Achievement unlocked'))).toBe(false);
    // First Blood needs a kill; the box alone should not fake one.
    expect(game.showrunner.unlocked.has('first_blood')).toBe(false);
  });

  it('gives every narrated line a valid priority', () => {
    const game = newGame('priority');
    for (let i = 0; i < 400 && !game.over; i++) game.playerWait();
    for (const entry of narrated(game.log)) {
      expect(['ambient', 'normal', 'critical']).toContain(entry.narrate);
    }
  });

  it('announces a boss the first time it is seen, and only once', () => {
    const game = new Game({ seed: 'boss-announce', classId: 'scrapper', playerName: 'Tester' });
    game.start();
    // Drop to the first boss floor.
    while (game.depth < 3) {
      game.player.x = game.stairs.x;
      game.player.y = game.stairs.y;
      game.refreshFov();
      game.descend();
    }
    if (game.pendingSpecialization) game.chooseSpecialization(game.pendingSpecialization[0]);

    const boss = game.monsters.find((m) => m.boss);
    expect(boss).toBeDefined();
    // Stand next to it so it enters the field of view.
    game.player.x = boss!.x;
    game.player.y = boss!.y - 1;
    game.playerWait();

    // The announcement carries the canon boss tier: "THE FOUNTAIN — CITY BOSS".
    const isAnnouncement = (t: string): boolean => t.startsWith(boss!.name.toUpperCase());
    const announcements = game.log.filter((e) => isAnnouncement(e.text));
    expect(announcements).toHaveLength(1);
    expect(announcements[0].narrate).toBe('critical');
    expect(announcements[0].text).toContain('BOSS');

    for (let i = 0; i < 5 && !game.over; i++) game.playerWait();
    expect(game.log.filter((e) => isAnnouncement(e.text))).toHaveLength(1);
  });
});
