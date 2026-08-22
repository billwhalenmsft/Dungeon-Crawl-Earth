import type { DungeonMap } from './tiles';

export interface Step {
  x: number;
  y: number;
}

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * Dijkstra distance field from a set of goals.
 *
 * Monsters share one field per turn rather than each running its own A*, which
 * keeps a room full of hunters cheap. Reading the field downhill walks toward
 * the player; reading it uphill is how fleeing works, for free.
 */
export function dijkstraMap(
  map: DungeonMap,
  goals: Step[],
  blocked?: (x: number, y: number) => boolean,
): Float64Array {
  const dist = new Float64Array(map.width * map.height).fill(Infinity);
  const queue: number[] = [];

  for (const goal of goals) {
    if (!map.inBounds(goal.x, goal.y)) continue;
    const i = map.idx(goal.x, goal.y);
    dist[i] = 0;
    queue.push(i);
  }

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    const cx = current % map.width;
    const cy = Math.floor(current / map.width);
    const next = dist[current] + 1;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!map.walkable(nx, ny)) continue;
      if (blocked && blocked(nx, ny)) continue;
      const ni = map.idx(nx, ny);
      if (next < dist[ni]) {
        dist[ni] = next;
        queue.push(ni);
      }
    }
  }
  return dist;
}

/** Neighbouring step with the lowest field value, or null at a local minimum. */
export function stepDownhill(
  map: DungeonMap,
  field: Float64Array,
  x: number,
  y: number,
  occupied: (x: number, y: number) => boolean,
): Step | null {
  let best: Step | null = null;
  let bestValue = field[map.idx(x, y)];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (!map.walkable(nx, ny)) continue;
    if (occupied(nx, ny)) continue;
    const value = field[map.idx(nx, ny)];
    if (value < bestValue) {
      bestValue = value;
      best = { x: nx, y: ny };
    }
  }
  return best;
}

/** Neighbouring step with the highest finite field value — used to flee. */
export function stepUphill(
  map: DungeonMap,
  field: Float64Array,
  x: number,
  y: number,
  occupied: (x: number, y: number) => boolean,
): Step | null {
  let best: Step | null = null;
  let bestValue = field[map.idx(x, y)];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (!map.walkable(nx, ny)) continue;
    if (occupied(nx, ny)) continue;
    const value = field[map.idx(nx, ny)];
    if (Number.isFinite(value) && value > bestValue) {
      bestValue = value;
      best = { x: nx, y: ny };
    }
  }
  return best;
}
