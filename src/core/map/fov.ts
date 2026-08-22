import type { DungeonMap } from './tiles';

/**
 * Recursive shadowcasting over the eight octants.
 *
 * Chosen over ray casting because it produces symmetric, artefact-free walls:
 * if you can see a tile, an actor standing there can see you, which matters
 * once ranged monsters start shooting from the dark.
 */
const OCTANTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [1, 0, 0, 1],
  [0, 1, 1, 0],
  [0, -1, 1, 0],
  [-1, 0, 0, 1],
  [-1, 0, 0, -1],
  [0, -1, -1, 0],
  [0, 1, -1, 0],
  [1, 0, 0, -1],
];

export function computeFov(map: DungeonMap, ox: number, oy: number, radius: number): void {
  map.clearVisible();
  map.markVisible(ox, oy);
  for (const [xx, xy, yx, yy] of OCTANTS) {
    castLight(map, ox, oy, radius, 1, 1, 0, xx, xy, yx, yy);
  }
}

function castLight(
  map: DungeonMap,
  ox: number,
  oy: number,
  radius: number,
  row: number,
  startSlope: number,
  endSlope: number,
  xx: number,
  xy: number,
  yx: number,
  yy: number,
): void {
  if (startSlope < endSlope) return;
  const radius2 = radius * radius;

  let nextStart = startSlope;
  for (let distance = row; distance <= radius; distance++) {
    let blocked = false;
    for (let deltaX = -distance, deltaY = -distance; deltaX <= 0; deltaX++) {
      const currentX = ox + deltaX * xx + deltaY * xy;
      const currentY = oy + deltaX * yx + deltaY * yy;
      const leftSlope = (deltaX - 0.5) / (deltaY + 0.5);
      const rightSlope = (deltaX + 0.5) / (deltaY - 0.5);

      if (rightSlope > nextStart) continue;
      if (leftSlope < endSlope) break;

      if (deltaX * deltaX + deltaY * deltaY <= radius2) {
        map.markVisible(currentX, currentY);
      }

      if (blocked) {
        if (!map.transparent(currentX, currentY)) {
          nextStart = rightSlope;
          continue;
        }
        blocked = false;
        startSlope = nextStart;
      } else if (!map.transparent(currentX, currentY) && distance < radius) {
        blocked = true;
        castLight(map, ox, oy, radius, distance + 1, startSlope, leftSlope, xx, xy, yx, yy);
        nextStart = rightSlope;
      }
    }
    if (blocked) break;
  }
}

/** Bresenham line, used for projectile paths and "can this thing shoot me". */
export function line(x0: number, y0: number, x1: number, y1: number): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  for (;;) {
    points.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return points;
}

/** Clear line of sight between two points, ignoring the endpoints themselves. */
export function hasLineOfSight(
  map: DungeonMap,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): boolean {
  const path = line(x0, y0, x1, y1);
  for (let i = 1; i < path.length - 1; i++) {
    if (!map.transparent(path[i].x, path[i].y)) return false;
  }
  return true;
}

export function chebyshev(x0: number, y0: number, x1: number, y1: number): number {
  return Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
}
