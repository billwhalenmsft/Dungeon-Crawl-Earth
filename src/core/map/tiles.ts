export const enum Tile {
  Wall = 0,
  Floor = 1,
  Door = 2,
  StairsDown = 3,
  Rubble = 4,
  Water = 5,
  Vent = 6,
  SafeFloor = 7,
}

export interface TileInfo {
  name: string;
  walkable: boolean;
  transparent: boolean;
  glyph: string;
}

export const TILE_INFO: Record<Tile, TileInfo> = {
  [Tile.Wall]: { name: 'wall', walkable: false, transparent: false, glyph: '#' },
  [Tile.Floor]: { name: 'floor', walkable: true, transparent: true, glyph: '.' },
  [Tile.Door]: { name: 'door', walkable: true, transparent: false, glyph: '+' },
  [Tile.StairsDown]: { name: 'stairs down', walkable: true, transparent: true, glyph: '>' },
  [Tile.Rubble]: { name: 'rubble', walkable: true, transparent: true, glyph: '"' },
  [Tile.Water]: { name: 'flooded ground', walkable: true, transparent: true, glyph: '~' },
  [Tile.Vent]: { name: 'vent', walkable: false, transparent: true, glyph: '=' },
  [Tile.SafeFloor]: { name: 'safe room floor', walkable: true, transparent: true, glyph: '.' },
};

export function isWalkable(tile: Tile): boolean {
  return TILE_INFO[tile].walkable;
}

export function isTransparent(tile: Tile): boolean {
  return TILE_INFO[tile].transparent;
}

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'normal' | 'safe' | 'boss' | 'entry';
}

export function roomCenter(room: Room): { x: number; y: number } {
  return { x: Math.floor(room.x + room.w / 2), y: Math.floor(room.y + room.h / 2) };
}

/** Rectangular grid of tiles plus the per-tile knowledge the player has of it. */
export class DungeonMap {
  readonly width: number;
  readonly height: number;
  tiles: Uint8Array;
  /** Tiles the player has ever seen — drawn dimmed when out of view. */
  explored: Uint8Array;
  /** Tiles currently in line of sight. Recomputed every player turn. */
  visible: Uint8Array;
  rooms: Room[] = [];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.tiles = new Uint8Array(width * height).fill(Tile.Wall);
    this.explored = new Uint8Array(width * height);
    this.visible = new Uint8Array(width * height);
  }

  idx(x: number, y: number): number {
    return y * this.width + x;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x: number, y: number): Tile {
    if (!this.inBounds(x, y)) return Tile.Wall;
    return this.tiles[this.idx(x, y)] as Tile;
  }

  set(x: number, y: number, tile: Tile): void {
    if (!this.inBounds(x, y)) return;
    this.tiles[this.idx(x, y)] = tile;
  }

  walkable(x: number, y: number): boolean {
    return this.inBounds(x, y) && isWalkable(this.get(x, y));
  }

  transparent(x: number, y: number): boolean {
    return this.inBounds(x, y) && isTransparent(this.get(x, y));
  }

  isVisible(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.visible[this.idx(x, y)] === 1;
  }

  isExplored(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.explored[this.idx(x, y)] === 1;
  }

  clearVisible(): void {
    this.visible.fill(0);
  }

  markVisible(x: number, y: number): void {
    if (!this.inBounds(x, y)) return;
    const i = this.idx(x, y);
    this.visible[i] = 1;
    this.explored[i] = 1;
  }
}
