import type { Theme } from '../engine/render';
import { shared } from '../engine/materials';
/** `grass` is three mosses, the dirt and the crop. */
export interface Look2 { name: string; snow: boolean; day: Theme; dusk: Theme; night: Theme; grass: number[]; rock: number; vein: number; torch: number; fungus: number[] }
const T = (hor: number, amb: number, gnd: number, ambI: number, sun: number, sunI: number, fog: number, glow = 0x000000): Theme => ({ name: '', zen: hor, hor, glow, sun, sunI, amb, gnd, ambI, fog, az: 0.6, el: 1.2 });
/** Floors take turns. Each one goes redder as it gets ready to fall down. */
export const MOODS: Look2[] = [
  { name: 'The Basement of Everything', snow: false, grass: [0x3f7a48, 0x5f8a3a, 0x2f7a6a, 0x6a5440, 0xb98f3a], rock: 0x8a7768, vein: 0x1fd0b8, torch: 0xff9440, fungus: [0x35e0c4, 0xb46cff, 0xffb347], day: T(0x0f1a22, 0x9fc0d8, 0x5a4638, 0.95, 0xbcd4ff, 1.15, 0.0125), dusk: T(0x1c1620, 0xb0a0c8, 0x5c4038, 0.9, 0xffc8a8, 1.1, 0.014), night: T(0x2c0c0a, 0xd08a7c, 0x5a2a22, 0.95, 0xff8a6a, 1.2, 0.0175) },
  { name: 'Cold Storage', snow: true, grass: [0x6f938c, 0x8fa09a, 0x4f8088, 0x56585e, 0xb9a978], rock: 0x6f8296, vein: 0x4a8cff, torch: 0xffa860, fungus: [0x5cc8ff, 0xff6cc0, 0xa8f0ff], day: T(0x101d30, 0xa8c8f0, 0x4a5464, 1.05, 0xc8e4ff, 1.2, 0.0125), dusk: T(0x181830, 0xa8a8e0, 0x4c4a60, 0.95, 0xd8c8ff, 1.1, 0.0145), night: T(0x300c18, 0xd08aa0, 0x502a3a, 0.95, 0xff8a9a, 1.2, 0.0175) },
];
export const paint = (m: Look2) => { const [a, b, c, d, e] = m.grass; shared.uGrassA.value.set(a); shared.uGrassB.value.set(b); shared.uGrassC.value.set(c); shared.uDirt.value.set(d); shared.uCrop.value.set(e); shared.uRock.value.set(m.rock); shared.uVein.value.set(m.vein).multiplyScalar(1.5); };
