import * as THREE from 'three';
import type { Theme } from '../engine/render';
import { shared } from '../engine/materials';
export interface Look2 { snow: boolean; day: Theme; dusk: Theme; night: Theme; grass: number[] }
/** Two moods, alternating by level. Each moves through its evening as the clock runs down. */
export const MOODS: Look2[] = [
  { snow: false, grass: [0x7d9c34, 0xb59a3a, 0x3f8a4e, 0x8a5f3c, 0xd9a63c], day: { name: 'day', zen: 0x3f86ad, hor: 0xf5d3a2, glow: 0xffa858, sun: 0xffe0ae, sunI: 4.3, amb: 0xa9cbe8, gnd: 0x7d7446, ambI: 1.25, fog: 0.0032, az: 0.75, el: 0.72 }, dusk: { name: 'dusk', zen: 0x3b4f8c, hor: 0xf79a68, glow: 0xff6a2c, sun: 0xffa35c, sunI: 4.0, amb: 0x9a9fd6, gnd: 0x7a5040, ambI: 1.05, fog: 0.0042, az: 0.95, el: 0.27 }, night: { name: 'night', zen: 0x12183c, hor: 0x5a3c74, glow: 0xb0486a, sun: 0x9fb4ff, sunI: 1.5, amb: 0x5a66b0, gnd: 0x2c2440, ambI: 1.15, fog: 0.0055, az: 1.2, el: 0.42 } },
  { snow: true, grass: [0x8fa39a, 0xb0ab94, 0x6f9088, 0x5b5148, 0xc9b78a], day: { name: 'day', zen: 0x4a8fb8, hor: 0xd8e6ea, glow: 0xffd9a0, sun: 0xfff0d6, sunI: 3.4, amb: 0xb8d4ee, gnd: 0x8c98a4, ambI: 1.35, fog: 0.0058, az: -0.6, el: 0.5 }, dusk: { name: 'dusk', zen: 0x2b4a86, hor: 0xe3a3b0, glow: 0xff7f6a, sun: 0xffb9a0, sunI: 3.3, amb: 0x93a8dc, gnd: 0x6a6684, ambI: 1.15, fog: 0.007, az: -0.85, el: 0.2 }, night: { name: 'night', zen: 0x0b1a34, hor: 0x1f5a66, glow: 0x3fd0a0, sun: 0xa8e0ff, sunI: 1.5, amb: 0x4a7fa8, gnd: 0x243448, ambI: 1.2, fog: 0.008, az: -1.2, el: 0.45 } },
];
export const paint = (m: Look2) => { const [a, b, c, d, e] = m.grass; shared.uGrassA.value.set(a); shared.uGrassB.value.set(b); shared.uGrassC.value.set(c); shared.uDirt.value.set(d); shared.uCrop.value.set(e); void THREE; };
