import { describe, expect, it } from 'vitest';
import { computeFov, hasLineOfSight, line } from '../src/core/map/fov';
import { DungeonMap, Tile } from '../src/core/map/tiles';

function openRoom(w = 21, h = 21): DungeonMap {
  const map = new DungeonMap(w, h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) map.set(x, y, Tile.Floor);
  }
  return map;
}

describe('field of view', () => {
  it('always sees the origin', () => {
    const map = openRoom();
    computeFov(map, 10, 10, 6);
    expect(map.isVisible(10, 10)).toBe(true);
  });

  it('does not see past the radius', () => {
    const map = openRoom(41, 41);
    computeFov(map, 20, 20, 5);
    expect(map.isVisible(24, 20)).toBe(true);
    expect(map.isVisible(20 + 9, 20)).toBe(false);
  });

  it('is blocked by walls', () => {
    const map = openRoom();
    for (let y = 0; y < map.height; y++) map.set(13, y, Tile.Wall);
    computeFov(map, 10, 10, 9);
    expect(map.isVisible(12, 10)).toBe(true);
    expect(map.isVisible(15, 10)).toBe(false);
  });

  it('is symmetric between two open tiles', () => {
    const map = openRoom();
    computeFov(map, 5, 5, 8);
    const aSeesB = map.isVisible(9, 7);
    computeFov(map, 9, 7, 8);
    const bSeesA = map.isVisible(5, 5);
    expect(aSeesB).toBe(bSeesA);
  });

  it('marks seen tiles as explored permanently', () => {
    const map = openRoom();
    computeFov(map, 3, 3, 4);
    expect(map.isExplored(4, 4)).toBe(true);
    computeFov(map, 17, 17, 4);
    expect(map.isVisible(4, 4)).toBe(false);
    expect(map.isExplored(4, 4)).toBe(true);
  });

  it('draws a line that includes both endpoints', () => {
    const path = line(0, 0, 4, 2);
    expect(path[0]).toEqual({ x: 0, y: 0 });
    expect(path[path.length - 1]).toEqual({ x: 4, y: 2 });
  });

  it('reports line of sight through open ground and not through walls', () => {
    const map = openRoom();
    expect(hasLineOfSight(map, 2, 2, 8, 2)).toBe(true);
    for (let y = 0; y < map.height; y++) map.set(5, y, Tile.Wall);
    expect(hasLineOfSight(map, 2, 2, 8, 2)).toBe(false);
  });
});
