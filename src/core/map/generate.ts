import type { RNG } from '../rng';
import { DungeonMap, Tile, roomCenter, type Room } from './tiles';

export interface GenOptions {
  width: number;
  height: number;
  /** Stop splitting once a node is smaller than this. */
  minLeafSize: number;
  maxLeafSize: number;
  /** Include a safe room (shop / no spawns) on this floor. */
  safeRoom: boolean;
  /** Include a dedicated boss chamber. */
  bossRoom: boolean;
  /** 0..1 — how much cosmetic rubble/water to scatter. */
  clutter: number;
}

interface Leaf {
  x: number;
  y: number;
  w: number;
  h: number;
  left?: Leaf;
  right?: Leaf;
  room?: Room;
}

export interface GeneratedFloor {
  map: DungeonMap;
  /** Where the crawler arrives. */
  entry: { x: number; y: number };
  stairs: { x: number; y: number };
  rooms: Room[];
}

/**
 * Binary space partition into rooms joined by L-corridors.
 *
 * BSP is used rather than random room scatter because it guarantees a
 * connected graph: every corridor is carved between two sibling subtrees, so
 * every room is reachable. `assertConnected` in the tests holds us to that.
 */
export function generateFloor(rng: RNG, opts: GenOptions): GeneratedFloor {
  const map = new DungeonMap(opts.width, opts.height);

  const root: Leaf = { x: 1, y: 1, w: opts.width - 2, h: opts.height - 2 };
  const leaves: Leaf[] = [root];

  // Split until nothing can usefully split any further.
  let didSplit = true;
  while (didSplit) {
    didSplit = false;
    for (const leaf of leaves.slice()) {
      if (leaf.left || leaf.right) continue;
      const tooBig = leaf.w > opts.maxLeafSize || leaf.h > opts.maxLeafSize;
      if (!tooBig && !rng.chance(0.6)) continue;
      if (splitLeaf(leaf, rng, opts.minLeafSize)) {
        leaves.push(leaf.left!, leaf.right!);
        didSplit = true;
      }
    }
  }

  // Carve a room inside every leaf that has no children.
  const rooms: Room[] = [];
  for (const leaf of leaves) {
    if (leaf.left || leaf.right) continue;
    const w = rng.range(Math.min(4, leaf.w), Math.max(4, leaf.w - 2));
    const h = rng.range(Math.min(4, leaf.h), Math.max(4, leaf.h - 2));
    const x = leaf.x + rng.int(Math.max(1, leaf.w - w));
    const y = leaf.y + rng.int(Math.max(1, leaf.h - h));
    const room: Room = { x, y, w: Math.max(3, w), h: Math.max(3, h), kind: 'normal' };
    leaf.room = room;
    rooms.push(room);
    carveRoom(map, room, Tile.Floor);
  }

  // Join sibling subtrees so the whole tree ends up connected.
  connectLeaf(map, root, rng);

  if (rooms.length === 0) {
    // Degenerate tiny map — fall back to one big cavern so we never return
    // an unplayable floor.
    const room: Room = { x: 1, y: 1, w: opts.width - 2, h: opts.height - 2, kind: 'entry' };
    carveRoom(map, room, Tile.Floor);
    rooms.push(room);
  }

  // Furthest-apart pair of rooms becomes entry and exit, so floors take a
  // real traversal rather than dumping the stairs next to the spawn.
  const { a, b } = furthestPair(rooms);
  a.kind = 'entry';
  const entry = roomCenter(a);
  const stairs = roomCenter(b);
  map.set(stairs.x, stairs.y, Tile.StairsDown);

  if (opts.bossRoom) {
    b.kind = 'boss';
  }

  if (opts.safeRoom && rooms.length > 2) {
    // The exit room must be excluded explicitly. It is only tagged 'boss' on
    // boss floors, so on a safe-room-without-boss floor (floor one, among
    // others) it is still 'normal' — and carving a safe room over it replaces
    // the staircase with plain floor, leaving the floor unwinnable.
    const candidates = rooms.filter((r) => r.kind === 'normal' && r !== a && r !== b);
    if (candidates.length > 0) {
      const safe = candidates[rng.int(candidates.length)];
      safe.kind = 'safe';
      carveRoom(map, safe, Tile.SafeFloor);
    }
  }

  scatterClutter(map, rng, opts.clutter);
  placeDoors(map, rooms, rng);

  // Belt and braces: the exit is the one tile a floor cannot do without.
  map.set(stairs.x, stairs.y, Tile.StairsDown);

  map.rooms = rooms;
  return { map, entry, stairs, rooms };
}

function splitLeaf(leaf: Leaf, rng: RNG, minSize: number): boolean {
  if (leaf.left || leaf.right) return false;

  // Split against the long axis so rooms stay roughly square.
  let horizontal = rng.chance(0.5);
  if (leaf.w / leaf.h >= 1.25) horizontal = false;
  else if (leaf.h / leaf.w >= 1.25) horizontal = true;

  const max = (horizontal ? leaf.h : leaf.w) - minSize;
  if (max <= minSize) return false;

  const split = rng.range(minSize, max);
  if (horizontal) {
    leaf.left = { x: leaf.x, y: leaf.y, w: leaf.w, h: split };
    leaf.right = { x: leaf.x, y: leaf.y + split, w: leaf.w, h: leaf.h - split };
  } else {
    leaf.left = { x: leaf.x, y: leaf.y, w: split, h: leaf.h };
    leaf.right = { x: leaf.x + split, y: leaf.y, w: leaf.w - split, h: leaf.h };
  }
  return true;
}

function carveRoom(map: DungeonMap, room: Room, tile: Tile): void {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      map.set(x, y, tile);
    }
  }
}

/** Any room inside this subtree, used as a corridor endpoint. */
function anyRoom(leaf: Leaf, rng: RNG): Room | undefined {
  if (leaf.room) return leaf.room;
  const options: Room[] = [];
  if (leaf.left) {
    const r = anyRoom(leaf.left, rng);
    if (r) options.push(r);
  }
  if (leaf.right) {
    const r = anyRoom(leaf.right, rng);
    if (r) options.push(r);
  }
  if (options.length === 0) return undefined;
  return options[rng.int(options.length)];
}

function connectLeaf(map: DungeonMap, leaf: Leaf, rng: RNG): void {
  if (!leaf.left || !leaf.right) return;
  connectLeaf(map, leaf.left, rng);
  connectLeaf(map, leaf.right, rng);
  const a = anyRoom(leaf.left, rng);
  const b = anyRoom(leaf.right, rng);
  if (a && b) carveCorridor(map, roomCenter(a), roomCenter(b), rng);
}

function carveCorridor(
  map: DungeonMap,
  a: { x: number; y: number },
  b: { x: number; y: number },
  rng: RNG,
): void {
  if (rng.chance(0.5)) {
    carveH(map, a.x, b.x, a.y);
    carveV(map, a.y, b.y, b.x);
  } else {
    carveV(map, a.y, b.y, a.x);
    carveH(map, a.x, b.x, b.y);
  }
}

function carveH(map: DungeonMap, x1: number, x2: number, y: number): void {
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
    if (map.get(x, y) === Tile.Wall) map.set(x, y, Tile.Floor);
  }
}

function carveV(map: DungeonMap, y1: number, y2: number, x: number): void {
  for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
    if (map.get(x, y) === Tile.Wall) map.set(x, y, Tile.Floor);
  }
}

function furthestPair(rooms: Room[]): { a: Room; b: Room } {
  let best = { a: rooms[0], b: rooms[rooms.length - 1] };
  let bestDist = -1;
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const ca = roomCenter(rooms[i]);
      const cb = roomCenter(rooms[j]);
      const d = Math.abs(ca.x - cb.x) + Math.abs(ca.y - cb.y);
      if (d > bestDist) {
        bestDist = d;
        best = { a: rooms[i], b: rooms[j] };
      }
    }
  }
  return best;
}

function scatterClutter(map: DungeonMap, rng: RNG, amount: number): void {
  if (amount <= 0) return;
  for (let y = 1; y < map.height - 1; y++) {
    for (let x = 1; x < map.width - 1; x++) {
      if (map.get(x, y) !== Tile.Floor) continue;
      if (!rng.chance(amount * 0.08)) continue;
      map.set(x, y, rng.chance(0.6) ? Tile.Rubble : Tile.Water);
    }
  }
}

/**
 * A corridor tile pinched between two walls on one axis, on a room edge, is a
 * doorway. Purely atmospheric — doors are walkable but block sight.
 */
function placeDoors(map: DungeonMap, rooms: Room[], rng: RNG): void {
  for (const room of rooms) {
    if (room.kind === 'safe') continue;
    for (let x = room.x - 1; x <= room.x + room.w; x++) {
      tryDoor(map, x, room.y - 1, rng);
      tryDoor(map, x, room.y + room.h, rng);
    }
    for (let y = room.y - 1; y <= room.y + room.h; y++) {
      tryDoor(map, room.x - 1, y, rng);
      tryDoor(map, room.x + room.w, y, rng);
    }
  }
}

function tryDoor(map: DungeonMap, x: number, y: number, rng: RNG): void {
  if (map.get(x, y) !== Tile.Floor) return;
  if (!rng.chance(0.3)) return;
  const horizontalWalls = map.get(x - 1, y) === Tile.Wall && map.get(x + 1, y) === Tile.Wall;
  const verticalWalls = map.get(x, y - 1) === Tile.Wall && map.get(x, y + 1) === Tile.Wall;
  if (horizontalWalls !== verticalWalls) map.set(x, y, Tile.Door);
}

/** Flood fill from a walkable start; used by tests and by spawn placement. */
export function reachableTiles(map: DungeonMap, start: { x: number; y: number }): Set<number> {
  const seen = new Set<number>();
  if (!map.walkable(start.x, start.y)) return seen;
  const queue: number[] = [map.idx(start.x, start.y)];
  seen.add(queue[0]);
  while (queue.length > 0) {
    const current = queue.pop()!;
    const cx = current % map.width;
    const cy = Math.floor(current / map.width);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!map.walkable(nx, ny)) continue;
      const ni = map.idx(nx, ny);
      if (seen.has(ni)) continue;
      seen.add(ni);
      queue.push(ni);
    }
  }
  return seen;
}
