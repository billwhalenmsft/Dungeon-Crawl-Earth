import * as THREE from 'three';
import { World, CELL } from './world';

export type EnemyKind = 'bellhop' | 'lampling' | 'linen' | 'porter' | 'boss';
export type Wave = Partial<Record<EnemyKind, number>>;
export interface Encounter { room: [number, number, number, number]; close: string[]; open: string[]; waves: Wave[]; started?: boolean; done?: boolean; boss?: boolean }
export type PropKind = 'desk' | 'sofa' | 'cart' | 'palm' | 'bar' | 'pillar' | 'washer' | 'pipes' | 'boiler' | 'trunks' | 'hedge' | 'fountain' | 'statue' | 'lantern' | 'chandelier' | 'smallchandelier' | 'table' | 'piano' | 'sheets' | 'stools' | 'clock' | 'bench' | 'furnace' | 'planter' | 'candelabra';
export interface Prop { k: PropKind; x: number; z: number; r?: number; a?: number }
export interface Pickup { k: 'mint' | 'corks' | 'fuse' | 'magnum' | 'breaker'; x: number; z: number }
export interface Theme { name: string; style: 'hotel' | 'laundry' | 'garden' | 'ballroom'; sconce: number; sconceI: number; fog: number; fogC: number; tint: number; lift: string; intro: string; audience: boolean; key: number }
export interface Floor { w: World; theme: Theme; enc: Encounter[]; props: Prop[]; pickups: Pickup[]; breakables: { k: 'canister' | 'vase'; x: number; z: number }[] }
const C = (h: number) => new THREE.Color(h);

function reception(): Floor {
  const w = new World(52, 28), P: Prop[] = [], B: Floor['breakables'] = [], K: Pickup[] = [];
  w.room(14, 1, 2, 2, 3.6); w.room(11, 3, 8, 6, 4.8); w.room(13, 9, 4, 1, 4); w.room(4, 10, 22, 14, 10); w.plat(4, 21, 22, 3, 2); w.stairs(6, 19, 3, 2, '+z', 0, 2); w.stairs(21, 19, 3, 2, '+z', 0, 2);
  w.room(26, 21, 4, 3, 4.2, 2); w.stairs(30, 21, 2, 3, '-x', 0, 2, 6.2); w.room(32, 19, 4, 5, 4.6); w.room(33, 17, 3, 2, 4.2); w.room(30, 2, 16, 15, 7.6); w.plat(42, 2, 4, 6, 1); w.stairs(42, 8, 4, 1, '-z', 0, 1);
  w.room(46, 10, 2, 2, 4); w.room(48, 10, 2, 2, 3.6);
  w.gate('start', 14, 3, 2, 'x', 'lift'); w.gate('a_in', 13, 10, 4, 'x'); w.gate('a_out', 26, 21, 3, 'z', 'door', 2); w.gate('b_in', 33, 17, 3, 'x'); w.gate('b_out', 46, 10, 2, 'z'); w.gate('exit', 48, 10, 2, 'z', 'lift');
  w.start.set(30, 0, 3.6); w.startYaw = Math.PI; w.exit = { x: 98, z: 22 };
  P.push({ k: 'smallchandelier', x: 30, z: 12 }, { k: 'sofa', x: 23.4, z: 12, r: Math.PI / 2 }, { k: 'sofa', x: 36.6, z: 12, r: -Math.PI / 2 }, { k: 'palm', x: 23, z: 7.4 }, { k: 'palm', x: 37, z: 7.4 }, { k: 'cart', x: 24.5, z: 16.4, r: 0.4 });
  P.push({ k: 'desk', x: 30, z: 33.5 }, { k: 'chandelier', x: 30, z: 31 }, { k: 'smallchandelier', x: 15, z: 27, a: 3 }, { k: 'smallchandelier', x: 45, z: 27, a: 3 }, { k: 'clock', x: 30, z: 46.9 });
  for (const x of [15, 22, 38, 45]) for (const z of [25, 34]) P.push({ k: 'pillar', x, z });
  P.push({ k: 'cart', x: 18, z: 30, r: 1.1 }, { k: 'cart', x: 41, z: 29, r: 2.2 }, { k: 'trunks', x: 10.5, z: 32, r: 0.2 }, { k: 'trunks', x: 49.4, z: 33, r: 1.4 }, { k: 'sofa', x: 24, z: 40.6, r: Math.PI }, { k: 'sofa', x: 36, z: 40.6, r: Math.PI }, { k: 'palm', x: 9.3, z: 21.4 }, { k: 'palm', x: 50.6, z: 21.4 }, { k: 'palm', x: 19.4, z: 43 }, { k: 'palm', x: 40.6, z: 43 }, { k: 'smallchandelier', x: 68, z: 42 });
  P.push({ k: 'bar', x: 76, z: 7.6 }, { k: 'stools', x: 76, z: 10 }, { k: 'chandelier', x: 73, z: 20, a: 2 }, { k: 'smallchandelier', x: 87, z: 9 }, { k: 'pillar', x: 67, z: 15 }, { k: 'pillar', x: 67, z: 26 }, { k: 'pillar', x: 82, z: 26 }, { k: 'piano', x: 88, z: 8, r: 0.5 }, { k: 'table', x: 71, z: 22 }, { k: 'table', x: 78, z: 18 }, { k: 'table', x: 75, z: 28 }, { k: 'sofa', x: 62, z: 20, r: Math.PI / 2 }, { k: 'palm', x: 61.3, z: 32.6 }, { k: 'palm', x: 90.7, z: 32.6 }, { k: 'trunks', x: 88, z: 27, r: 0.7 });
  for (const [x, z] of [[12, 21.5], [48, 21.5], [27, 47], [33, 47], [62, 6], [84, 32]]) B.push({ k: 'vase', x, z });
  for (const [x, z] of [[20, 37.4], [40, 37.4], [64, 29], [85, 21]]) B.push({ k: 'canister', x, z });
  K.push({ k: 'magnum', x: 68, z: 40 }, { k: 'corks', x: 66, z: 46 }, { k: 'mint', x: 70, z: 46 }, { k: 'mint', x: 10, z: 45 }, { k: 'corks', x: 50, z: 45 }, { k: 'corks', x: 90, z: 6 }, { k: 'mint', x: 62, z: 32 }, { k: 'corks', x: 78, z: 5.2 });
  return { w, props: P, breakables: B, pickups: K, theme: { name: 'RECEPTION', style: 'hotel', sconce: 0xffc890, sconceI: 4.6, fog: 0.0062, fogC: 0x05070a, tint: 0xffffff, lift: 'l_1', intro: 'f1', audience: true, key: 0 },
    enc: [{ room: [11, 3, 8, 6], close: [], open: ['a_in'], waves: [{ bellhop: 3 }] }, { room: [4, 11, 22, 10], close: ['a_in'], open: ['a_out', 'b_in'], waves: [{ bellhop: 4 }, { lampling: 6, bellhop: 2 }, { bellhop: 5, lampling: 4 }] }, { room: [30, 2, 16, 14], close: ['b_in'], open: ['b_out', 'exit'], waves: [{ bellhop: 6, lampling: 3 }, { linen: 3, bellhop: 4 }, { porter: 1, bellhop: 3 }] }] };
}

function laundry(): Floor {
  const w = new World(38, 47), P: Prop[] = [], B: Floor['breakables'] = [], K: Pickup[] = [];
  w.room(1, 9, 2, 2, 3.6); w.room(3, 8, 4, 4, 4.2); w.room(7, 9, 1, 2, 3.8); w.room(8, 3, 18, 14, 6.8); w.plat(8, 3, 18, 3, 1.5); w.stairs(12, 6, 2, 2, '-z', 0, 1.5); w.stairs(20, 6, 2, 2, '-z', 0, 1.5);
  w.room(16, 17, 3, 5, 3.8); w.room(14, 22, 7, 3, 4.6); w.room(6, 25, 23, 20, 12); w.plat(14, 32, 7, 6, 2); w.stairs(16, 30, 3, 2, '+z', 0, 2); w.stairs(16, 38, 3, 2, '-z', 0, 2); w.stairs(12, 34, 2, 2, '+x', 0, 2); w.stairs(21, 34, 2, 2, '-x', 0, 2);
  w.room(29, 34, 3, 2, 4); w.room(32, 34, 2, 2, 3.6);
  w.gate('start', 3, 9, 2, 'z', 'lift'); w.gate('a_in', 8, 9, 2, 'z'); w.gate('a_out', 16, 17, 3, 'x'); w.gate('b_in', 16, 25, 3, 'x'); w.gate('b_out', 29, 34, 2, 'z'); w.gate('exit', 32, 34, 2, 'z', 'lift');
  w.start.set(3.6, 0, 20); w.startYaw = -Math.PI / 2; w.exit = { x: 66, z: 70 };
  for (const [x, z] of [[23, 17], [30, 17], [37, 17], [44, 17], [23, 26], [30, 26], [37, 26], [44, 26]]) P.push({ k: 'washer', x, z });
  P.push({ k: 'sheets', x: 27, z: 21.5 }, { k: 'sheets', x: 40, z: 21.5 }, { k: 'sheets', x: 34, z: 30 }, { k: 'pipes', x: 18, z: 31.6 }, { k: 'pipes', x: 48, z: 31.6 }, { k: 'boiler', x: 49.4, z: 13.8 }, { k: 'boiler', x: 18.4, z: 13.8 }, { k: 'trunks', x: 34, z: 8, r: 0.2 }, { k: 'cart', x: 11, z: 17.6, r: 0.8 });
  P.push({ k: 'furnace', x: 35, z: 70 });
  for (const [x, z] of [[16, 56], [54, 56], [16, 84], [54, 84]]) P.push({ k: 'boiler', x, z });
  for (const [x, z] of [[25, 60], [45, 60], [25, 80], [45, 80]]) P.push({ k: 'pillar', x, z });
  P.push({ k: 'pipes', x: 35, z: 88.4 }, { k: 'pipes', x: 14.5, z: 70, r: Math.PI / 2 }, { k: 'sheets', x: 19, z: 66 }, { k: 'sheets', x: 51, z: 74 }, { k: 'trunks', x: 28.6, z: 57, r: 0.5 }, { k: 'trunks', x: 35, z: 85, r: 0.1 }, { k: 'cart', x: 48, z: 68, r: 2 });
  for (const [x, z] of [[26, 14.5], [40, 14.5], [34, 21.6], [50.6, 29], [22, 70], [47, 75], [28, 55], [42, 86], [30, 49]]) B.push({ k: 'canister', x, z });
  K.push({ k: 'breaker', x: 35, z: 38 }, { k: 'fuse', x: 30, z: 47 }, { k: 'mint', x: 40, z: 47 }, { k: 'corks', x: 18, z: 8 }, { k: 'mint', x: 50, z: 8 }, { k: 'corks', x: 50, z: 32 }, { k: 'fuse', x: 14, z: 52 }, { k: 'fuse', x: 56, z: 88 }, { k: 'corks', x: 14, z: 88 }, { k: 'mint', x: 56, z: 52 }, { k: 'mint', x: 35, z: 64.8 }, { k: 'corks', x: 35, z: 75 });
  return { w, props: P, breakables: B, pickups: K, theme: { name: 'THE LAUNDRY', style: 'laundry', sconce: 0xbfe8d8, sconceI: 4.6, fog: 0.022, fogC: 0x061012, tint: 0xffffff, lift: 'l_2', intro: 'f2', audience: true, key: 3 },
    enc: [{ room: [9, 3, 17, 14], close: ['a_in'], open: ['a_out', 'b_in'], waves: [{ linen: 4, bellhop: 4 }, { lampling: 10, linen: 2 }, { porter: 1, bellhop: 5, linen: 2 }] }, { room: [6, 26, 23, 19], close: ['b_in'], open: ['b_out', 'exit'], waves: [{ bellhop: 8, linen: 3 }, { porter: 2, lampling: 8 }, { linen: 6, bellhop: 6 }, { porter: 2, bellhop: 6, lampling: 6 }] }] };
}

function garden(): Floor {
  const w = new World(34, 59), P: Prop[] = [], B: Floor['breakables'] = [], K: Pickup[] = [];
  w.room(16, 1, 2, 2, 3.6); w.room(13, 3, 8, 5, 5); w.room(15, 8, 4, 1, 4.4); w.room(3, 9, 28, 24, 13, 0, { roof: true }); w.plat(3, 28, 28, 5, 1.5); w.stairs(8, 26, 3, 2, '+z', 0, 1.5); w.stairs(23, 26, 3, 2, '+z', 0, 1.5);
  w.room(15, 33, 4, 4, 4.6, 1.5); w.room(8, 37, 18, 16, 11, 1.5, { roof: true }); w.room(16, 53, 2, 2, 4, 1.5); w.room(16, 55, 2, 2, 3.6, 1.5);
  w.gate('start', 16, 3, 2, 'x', 'lift'); w.gate('a_in', 15, 9, 4, 'x'); w.gate('a_out', 15, 33, 4, 'x', 'door', 1.5); w.gate('b_in', 15, 37, 4, 'x', 'door', 1.5); w.gate('b_out', 16, 53, 2, 'x', 'door', 1.5); w.gate('exit', 16, 55, 2, 'x', 'lift', 1.5);
  w.start.set(34, 0, 3.6); w.startYaw = Math.PI; w.exit = { x: 34, z: 112 }; w.moon = new THREE.Vector3(-0.46, 0.5, 0.74).normalize(); w.moonColor = C(0x8fb6ff).multiplyScalar(2.3);
  P.push({ k: 'fountain', x: 34, z: 38 }); for (const [x, z, a] of [[18, 28, 0], [50, 28, 0], [18, 48, 0], [50, 48, 0], [24, 38, 1], [44, 38, 1], [34, 26, 0]]) P.push({ k: 'hedge', x, z, r: a ? Math.PI / 2 : 0 });
  for (const [x, z] of [[12, 22], [56, 22], [12, 54], [56, 54], [28, 32], [40, 32], [28, 45], [40, 45]]) P.push({ k: 'lantern', x, z });
  for (const [x, z] of [[10, 38], [58, 38], [22, 62.6], [46, 62.6]]) P.push({ k: 'statue', x, z });
  for (const [x, z] of [[9, 30], [59, 30], [9, 47], [59, 47], [28, 8], [40, 8], [10, 63], [58, 63]]) P.push({ k: 'planter', x, z });
  P.push({ k: 'bench', x: 34, z: 47.6, r: Math.PI }, { k: 'smallchandelier', x: 34, z: 11 }, { k: 'smallchandelier', x: 34, z: 70 });
  for (const [x, z, a] of [[24, 84, 1], [44, 84, 1], [34, 95, 0], [24, 96, 1], [44, 96, 1]]) P.push({ k: 'hedge', x, z, r: a ? Math.PI / 2 : 0 });
  for (const [x, z] of [[19, 77], [49, 77], [19, 103], [49, 103], [34, 82]]) P.push({ k: 'lantern', x, z }); P.push({ k: 'statue', x: 34, z: 89.5 }, { k: 'planter', x: 18, z: 90 }, { k: 'planter', x: 50, z: 90 });
  for (const [x, z] of [[14, 33], [54, 43], [34, 60.5], [22, 40], [21, 90], [47, 88], [39, 101]]) B.push({ k: 'canister', x, z }); for (const [x, z] of [[14, 20], [54, 20], [30, 64], [38, 64]]) B.push({ k: 'vase', x, z });
  K.push({ k: 'mint', x: 8, z: 20 }, { k: 'mint', x: 60, z: 20 }, { k: 'corks', x: 8, z: 60 }, { k: 'fuse', x: 60, z: 60 }, { k: 'mint', x: 34, z: 63 }, { k: 'corks', x: 33, z: 72 }, { k: 'fuse', x: 35, z: 72 }, { k: 'mint', x: 18, z: 104 }, { k: 'mint', x: 50, z: 104 }, { k: 'corks', x: 18, z: 75.5 }, { k: 'fuse', x: 50, z: 75.5 }, { k: 'fuse', x: 34, z: 53 });
  return { w, props: P, breakables: B, pickups: K, theme: { name: 'THE WINTER GARDEN', style: 'garden', sconce: 0xffb870, sconceI: 4, fog: 0.0085, fogC: 0x040a1c, tint: 0xffffff, lift: 'l_3', intro: 'f3', audience: false, key: 5 },
    enc: [{ room: [3, 10, 28, 23], close: ['a_in'], open: ['a_out', 'b_in'], waves: [{ lampling: 12 }, { linen: 5, bellhop: 6 }, { porter: 2, linen: 3, lampling: 6 }, { bellhop: 10, porter: 1, linen: 3 }] }, { room: [8, 38, 18, 15], close: ['b_in'], open: ['b_out', 'exit'], waves: [{ porter: 2, bellhop: 4 }, { linen: 7, lampling: 8 }, { porter: 3, bellhop: 6, linen: 2 }] }] };
}

function ballroom(): Floor {
  const w = new World(28, 40), P: Prop[] = [], B: Floor['breakables'] = [], K: Pickup[] = [];
  w.room(13, 1, 2, 2, 3.6); w.room(12, 3, 4, 7, 5.4); w.room(2, 10, 24, 24, 15);
  w.plat(2, 10, 3, 24, 2); w.stairs(5, 15, 2, 3, '-x', 0, 2); w.stairs(5, 26, 2, 3, '-x', 0, 2); w.plat(23, 10, 3, 24, 2); w.stairs(21, 15, 2, 3, '+x', 0, 2); w.stairs(21, 26, 2, 3, '+x', 0, 2);
  w.room(13, 34, 2, 2, 4); w.room(13, 36, 2, 2, 3.6);
  w.gate('start', 13, 3, 2, 'x', 'lift'); w.gate('a_in', 12, 10, 4, 'x'); w.gate('a_out', 13, 34, 2, 'x'); w.gate('exit', 13, 36, 2, 'x', 'lift');
  w.start.set(28, 0, 3.6); w.startYaw = Math.PI; w.exit = { x: 28, z: 74 };
  for (const z of [26, 38, 50, 62]) { P.push({ k: 'pillar', x: 15, z }, { k: 'pillar', x: 41, z }); }
  P.push({ k: 'chandelier', x: 20, z: 32, a: 4 }, { k: 'chandelier', x: 36, z: 32, a: 4 }, { k: 'chandelier', x: 20, z: 56, a: 4 }, { k: 'chandelier', x: 36, z: 56, a: 4 }, { k: 'smallchandelier', x: 28, z: 13 });
  for (const [x, z] of [[18, 23], [38, 23], [18, 65], [38, 65]]) P.push({ k: 'candelabra', x, z }); for (const [x, z] of [[21, 26], [35, 26], [21, 62], [35, 62]]) P.push({ k: 'table', x, z });
  K.push({ k: 'mint', x: 6, z: 24 }, { k: 'mint', x: 50, z: 24 }, { k: 'mint', x: 6, z: 64 }, { k: 'mint', x: 50, z: 64 }, { k: 'corks', x: 6, z: 44 }, { k: 'fuse', x: 50, z: 44 }, { k: 'corks', x: 26, z: 9 }, { k: 'fuse', x: 30, z: 9 }, { k: 'corks', x: 50, z: 34 }, { k: 'fuse', x: 6, z: 34 });
  for (const [x, z] of [[24, 7.5], [32, 7.5]]) B.push({ k: 'vase', x, z });
  return { w, props: P, breakables: B, pickups: K, theme: { name: 'THE GRAND BALLROOM', style: 'ballroom', sconce: 0xffc890, sconceI: 5, fog: 0.0062, fogC: 0x0a0408, tint: 0xffffff, lift: 'l_4', intro: 'f4', audience: true, key: -2 },
    enc: [{ room: [4, 11, 20, 22], close: ['a_in'], open: ['a_out', 'exit'], waves: [{ boss: 1 }], boss: true }] };
}

const DEFS = [reception, laundry, garden, ballroom];
export const FLOORS = DEFS.length;
/** Depth 1..4 is the story; past that the hotel shuffles its floors and stops being polite. */
export function makeFloor(depth: number): Floor {
  if (depth <= 4) return DEFS[depth - 1]();
  const n = depth - 4, f = n % 4 === 0 ? ballroom() : DEFS[(n - 1) % 4 % 3](); f.theme.name = `BASEMENT ${depth}`; f.theme.lift = 'l_deep'; f.theme.intro = 'endless';
  const tints = [0xff9a9a, 0xb8a0ff, 0x9affc8, 0xffc070]; f.theme.tint = tints[n % 4];
  for (const e of f.enc) if (!e.boss) for (const v of e.waves) for (const k of Object.keys(v) as EnemyKind[]) v[k] = Math.ceil(v[k]! * (1 + n * 0.15)); return f;
}
export { CELL };
