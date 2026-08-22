import { themeFor } from '../data/floors';
import { IdGen } from '../ids';
import { DungeonMap, type Room } from '../map/tiles';
import { RNG } from '../rng';
import type { Actor, GroundItem, Item, LogEntry, Point } from '../types';
import { Game, type GameConfig } from './game';
import { derive } from './stats';

export const SAVE_VERSION = 1;

/**
 * Deep copy of plain sim data.
 *
 * `serialize` must hand back a snapshot, not live references: otherwise a
 * round-trip through `deserialize` aliases the running game's actors and the
 * two states mutate each other. Going through storage hides this (JSON copies
 * on the way out), which is exactly why it is worth doing here.
 */
function clone<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

export interface SaveData {
  version: number;
  config: GameConfig;
  seedValue: number;
  rngState: number;
  idState: number;
  depth: number;
  turn: number;
  tickCount: number;
  collapseTimer: number;
  collapsing: boolean;
  collapseElapsed: number;
  warned: boolean;
  turnsIdle: number;
  over: boolean;
  victory: boolean;
  pendingSpecialization: string[] | null;
  /** Once-only dialogue beats, so a reload cannot replay an entrance. */
  announcedBosses?: string[];
  bloodiedBosses?: string[];
  greetedDepths?: number[];
  map: {
    width: number;
    height: number;
    tiles: number[];
    explored: number[];
    rooms: Room[];
  };
  stairs: Point;
  player: Actor;
  monsters: Actor[];
  ground: GroundItem[];
  shop: Item[];
  shopRoom: Room | null;
  log: LogEntry[];
  showrunner: ReturnType<Game['showrunner']['serialize']>;
}

export function serialize(game: Game): SaveData {
  return {
    version: SAVE_VERSION,
    config: clone(game.config),
    seedValue: game.seedValue,
    rngState: game.rng.state,
    idState: game.ids.state,
    depth: game.depth,
    turn: game.turn,
    tickCount: game.tickCount,
    collapseTimer: game.collapseTimer,
    collapsing: game.collapsing,
    collapseElapsed: game.collapseElapsed,
    warned: game.warned,
    turnsIdle: game.turnsIdle,
    over: game.over,
    victory: game.victory,
    pendingSpecialization: clone(game.pendingSpecialization),
    announcedBosses: [...game.announcedBosses],
    bloodiedBosses: [...game.bloodiedBosses],
    greetedDepths: [...game.greetedDepths],
    map: {
      width: game.map.width,
      height: game.map.height,
      tiles: Array.from(game.map.tiles),
      explored: Array.from(game.map.explored),
      rooms: clone(game.map.rooms),
    },
    stairs: clone(game.stairs),
    player: clone(game.player),
    monsters: clone(game.monsters.filter((m) => m.alive)),
    ground: clone(game.ground),
    shop: clone(game.shop),
    shopRoom: clone(game.shopRoom),
    log: clone(game.log.slice(-120)),
    showrunner: game.showrunner.serialize(),
  };
}

/**
 * Rebuild a Game from save data without replaying the run.
 *
 * The constructor is deliberately cheap (no floor generation), so restore just
 * assigns state back over it. Anything derived — FOV, the theme — is recomputed
 * rather than stored.
 */
export function deserialize(data: SaveData): Game {
  if (data.version !== SAVE_VERSION) {
    throw new Error(`Save version ${data.version} is not supported (expected ${SAVE_VERSION}).`);
  }

  const game = new Game(data.config);
  game.seedValue = data.seedValue;
  game.rng = RNG.fromState(data.rngState);
  game.ids = IdGen.fromState(data.idState);
  game.depth = data.depth;
  game.theme = themeFor(data.depth);
  game.turn = data.turn;
  game.tickCount = data.tickCount ?? 0;
  game.collapseTimer = data.collapseTimer;
  game.collapsing = data.collapsing;
  game.collapseElapsed = data.collapseElapsed ?? 0;
  game.warned = data.warned;
  game.turnsIdle = data.turnsIdle;
  game.over = data.over;
  game.victory = data.victory;
  game.pendingSpecialization = data.pendingSpecialization ?? null;
  game.announcedBosses = new Set(data.announcedBosses ?? []);
  game.bloodiedBosses = new Set(data.bloodiedBosses ?? []);
  game.greetedDepths = new Set(data.greetedDepths ?? []);

  const map = new DungeonMap(data.map.width, data.map.height);
  map.tiles = Uint8Array.from(data.map.tiles);
  map.explored = Uint8Array.from(data.map.explored);
  map.rooms = data.map.rooms;
  game.map = map;

  game.stairs = data.stairs;
  game.player = data.player;
  game.monsters = data.monsters;
  game.ground = data.ground;
  game.shop = data.shop;
  game.shopRoom = data.shopRoom;
  game.log = data.log;
  game.showrunner.restore(data.showrunner);
  // Charisma is derived from the player's live attributes and equipment, so it
  // is recomputed rather than stored. Skipping this silently zeroes loot luck
  // and viewer gain for the rest of the run.
  game.showrunner.setCharisma(derive(game.player).attrs.cha);

  game.refreshFov();
  return game;
}

const STORAGE_KEY = 'dce.save.v1';

export function saveToStorage(game: Game, storage: Storage): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(serialize(game)));
    return true;
  } catch {
    // Quota exceeded or storage disabled — the run continues either way.
    return false;
  }
}

export function loadFromStorage(storage: Storage): Game | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return deserialize(JSON.parse(raw) as SaveData);
  } catch {
    return null;
  }
}

export function clearStorage(storage: Storage): void {
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing we can do, and nothing worth reporting */
  }
}

export function hasSave(storage: Storage): boolean {
  try {
    return storage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}
