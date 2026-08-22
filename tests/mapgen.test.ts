import { describe, expect, it } from 'vitest';
import { generateFloor, reachableTiles } from '../src/core/map/generate';
import { themeFor } from '../src/core/data/floors';
import { Tile } from '../src/core/map/tiles';
import { RNG } from '../src/core/rng';

const OPTS = {
  width: 72,
  height: 44,
  minLeafSize: 8,
  maxLeafSize: 17,
  safeRoom: true,
  bossRoom: true,
  clutter: 0.4,
};

describe('floor generation', () => {
  it('always connects the stairs to the entry', () => {
    // A disconnected floor is unwinnable, so this runs across many seeds.
    for (let seed = 0; seed < 60; seed++) {
      const { map, entry, stairs } = generateFloor(new RNG(seed), OPTS);
      const reachable = reachableTiles(map, entry);
      expect(reachable.has(map.idx(stairs.x, stairs.y))).toBe(true);
    }
  });

  it('reaches every room from the entry', () => {
    for (let seed = 100; seed < 120; seed++) {
      const { map, entry, rooms } = generateFloor(new RNG(seed), OPTS);
      const reachable = reachableTiles(map, entry);
      for (const room of rooms) {
        const cx = Math.floor(room.x + room.w / 2);
        const cy = Math.floor(room.y + room.h / 2);
        expect(reachable.has(map.idx(cx, cy))).toBe(true);
      }
    }
  });

  it('is reproducible from a seed', () => {
    const a = generateFloor(new RNG(31337), OPTS);
    const b = generateFloor(new RNG(31337), OPTS);
    expect(Array.from(a.map.tiles)).toEqual(Array.from(b.map.tiles));
    expect(a.entry).toEqual(b.entry);
    expect(a.stairs).toEqual(b.stairs);
  });

  it('places exactly one reachable staircase on every floor the game can build', () => {
    // Exercised through the same options the real floors use, across every
    // authored depth. A floor whose staircase is carved over by a later terrain
    // pass is unwinnable, and that only happens on particular combinations of
    // safe room, boss room and layout — so this sweeps all of them rather than
    // trusting a single seed.
    for (let depth = 1; depth <= 9; depth++) {
      const theme = themeFor(depth);
      for (let seed = 0; seed < 60; seed++) {
        const { map, entry, stairs } = generateFloor(new RNG(seed * 31 + depth), {
          width: 72,
          height: 44,
          minLeafSize: 8,
          maxLeafSize: 17,
          safeRoom: theme.safeRoom,
          bossRoom: theme.bossRoom,
          clutter: theme.clutter,
        });
        const where = `depth ${depth} seed ${seed}`;
        const count = Array.from(map.tiles).filter((t) => t === Tile.StairsDown).length;
        expect(count, where).toBe(1);
        expect(map.get(stairs.x, stairs.y), where).toBe(Tile.StairsDown);
        expect(reachableTiles(map, entry).has(map.idx(stairs.x, stairs.y)), where).toBe(true);
      }
    }
  });

  it('never carves a safe room over the entry or the exit', () => {
    for (let depth = 1; depth <= 9; depth++) {
      const theme = themeFor(depth);
      if (!theme.safeRoom) continue;
      for (let seed = 0; seed < 60; seed++) {
        const { map, rooms, entry, stairs } = generateFloor(new RNG(seed * 31 + depth), {
          width: 72,
          height: 44,
          minLeafSize: 8,
          maxLeafSize: 17,
          safeRoom: true,
          bossRoom: theme.bossRoom,
          clutter: theme.clutter,
        });
        const safe = rooms.find((r) => r.kind === 'safe');
        if (!safe) continue;
        const inSafe = (p: { x: number; y: number }): boolean =>
          p.x >= safe.x && p.x < safe.x + safe.w && p.y >= safe.y && p.y < safe.y + safe.h;
        expect(inSafe(stairs), `depth ${depth} seed ${seed}`).toBe(false);
        expect(inSafe(entry), `depth ${depth} seed ${seed}`).toBe(false);
        expect(map.get(stairs.x, stairs.y)).toBe(Tile.StairsDown);
      }
    }
  });

  it('keeps the outer border solid', () => {
    const { map } = generateFloor(new RNG(11), OPTS);
    for (let x = 0; x < map.width; x++) {
      expect(map.walkable(x, 0)).toBe(false);
      expect(map.walkable(x, map.height - 1)).toBe(false);
    }
    for (let y = 0; y < map.height; y++) {
      expect(map.walkable(0, y)).toBe(false);
      expect(map.walkable(map.width - 1, y)).toBe(false);
    }
  });
});
