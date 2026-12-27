import * as THREE from 'three';
import { clamp, mulberry, smooth } from './math';

/** Every surface in the hotel is computed here: colour, normal and roughness/metalness from one height field. */
export interface Surface { map: THREE.Texture; normalMap: THREE.Texture; ormMap: THREE.Texture }
type Px = { c: [number, number, number]; h: number; r: number; m: number };

const N = 256, perm = new Float32Array(N * N);
{ const r = mulberry(99); for (let i = 0; i < perm.length; i++) perm[i] = r(); }
/** Tileable value noise: `f` cells across the texture. */
function vn(u: number, v: number, f: number, o = 0) {
  const x = u * f, y = v * f, xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const g = (a: number, b: number) => perm[(((((b % f) + f) % f) + o * 7) % N) * N + ((((a % f) + f) % f) + o * 13) % N];
  const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
export function fbm(u: number, v: number, f: number, oct = 4, o = 0) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { s += a * vn(u, v, f, o + i); n += a; a *= 0.5; f *= 2; } return s / n; }

function make(size: number, strength: number, fn: (u: number, v: number) => Px): Surface {
  const col = new Uint8Array(size * size * 4), nor = new Uint8Array(size * size * 4), orm = new Uint8Array(size * size * 4), H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = fn((x + 0.5) / size, (y + 0.5) / size), i = y * size + x, j = i * 4;
    H[i] = p.h;
    col[j] = clamp(p.c[0]) * 255; col[j + 1] = clamp(p.c[1]) * 255; col[j + 2] = clamp(p.c[2]) * 255; col[j + 3] = 255;
    orm[j] = 255; orm[j + 1] = clamp(p.r, 0.04) * 255; orm[j + 2] = clamp(p.m) * 255; orm[j + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (a: number, b: number) => H[((b + size) % size) * size + ((a + size) % size)];
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength, l = 1 / Math.hypot(dx, dy, 1), j = (y * size + x) * 4;
    nor[j] = (dx * l * 0.5 + 0.5) * 255; nor[j + 1] = (dy * l * 0.5 + 0.5) * 255; nor[j + 2] = (l * 0.5 + 0.5) * 255; nor[j + 3] = 255;
  }
  const t = (d: Uint8Array, srgb: boolean) => {
    const x = new THREE.DataTexture(d, size, size); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter;
    x.generateMipmaps = true; x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.needsUpdate = true; return x;
  };
  return { map: t(col, true), normalMap: t(nor, false), ormMap: t(orm, false) };
}
const mix3 = (a: number[], b: number[], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hex = (h: number) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const GOLD = hex(0xe8c068);
const line = (d: number, w: number, s = 0.004) => 1 - smooth(w - s, w + s, Math.abs(d));

/** Overlapping scallops with foil ribs. */
export const fanPaper = (base: number, dark: number) => make(512, 3, (u, v) => {
  const n = 4, B = hex(base), D = hex(dark); let foil = 0, shade = 0.5;
  for (let k = 0; k < 3; k++) {
    const row = Math.floor(v * n * 2) + k, cy = row / (n * 2), off = ((row % 2) + 2) % 2 ? 0.5 / n : 0;
    const cx = (Math.round((u - off) * n) + 0) / n + off, dx = u - cx, dy = cy - v + 0.5 / n * 0; const yy = v - cy; void dy;
    const R = 0.5 / n, d = Math.hypot(dx, yy);
    if (d < R && yy <= 0.0001) {
      const a = Math.atan2(-yy, dx), rays = Math.abs(((a / Math.PI) * 7) % 1 - 0.5) * 2;
      foil = Math.max(line(d - R * 0.96, 0.0035, 0.002), line(d - R * 0.34, 0.0025, 0.002), d > R * 0.36 && d < R * 0.9 ? smooth(0.9, 0.98, rays) : 0);
      shade = 0.35 + 0.65 * (d / R); break;
    }
  }
  const g = fbm(u, v, 24, 3), wear = smooth(0.62, 0.8, fbm(u, v, 5, 4, 3)); foil *= 1 - wear * 0.75;
  const c = mix3(mix3(D, B, shade * (0.75 + g * 0.5)), GOLD, foil);
  return { c, h: foil * 0.5 + g * 0.12, r: 0.72 - foil * 0.42 + g * 0.1, m: foil * 0.95 };
});
/** Stepped diamonds and chevrons, deep pile. */
export const carpet = (a: number, b: number, c3: number) => make(512, 2.4, (u, v) => {
  const A = hex(a), B = hex(b), C = hex(c3), n = 2, x = (u * n) % 1 - 0.5, y = (v * n) % 1 - 0.5, d = Math.abs(x) + Math.abs(y);
  const q = Math.floor(d * 9), e = Math.abs(Math.abs(x) - Math.abs(y));
  let c = q % 3 === 0 ? A : q % 3 === 1 ? B : mix3(A, B, 0.35); if (Math.abs(d - 0.5) < 0.022 || d < 0.05 || (e < 0.012 && d > 0.6)) c = C;
  const f = vn(u, v, 200, 5), g = fbm(u, v, 6, 4, 2), k = 0.62 + f * 0.4 + (g - 0.5) * 0.4;
  return { c: [c[0] * k, c[1] * k, c[2] * k], h: f * 0.6 + g * 0.3, r: 0.93 + f * 0.05, m: 0 };
});
/** Checkerboard marble with a brass inlay. */
export const marble = (l: number, d: number, inlay = true) => make(1024, 1.6, (u, v) => {
  const n = 2, iu = Math.floor(u * n), iv = Math.floor(v * n), fu = u * n - iu, fv = v * n - iv, dark = (iu + iv) % 2, L = hex(l), D = hex(d);
  const w = fbm(u + dark * 0.37, v, 4, 5, dark * 3) - 0.5, ve = Math.abs(Math.sin((u * (dark ? 5 : 7) + v * 4 + w * 3.4) * Math.PI)), vein = Math.pow(1 - ve, 9);
  const e = Math.min(fu, fv, 1 - fu, 1 - fv), br = inlay ? 1 - smooth(0.010, 0.014, e) : 0, gr = inlay ? 0 : 1 - smooth(0.004, 0.008, e), cl = fbm(u, v, 9, 4, 4);
  let c = dark ? mix3(D, [0.75, 0.68, 0.55], vein * 0.55) : mix3(L, [0.33, 0.3, 0.3], vein * 0.6);
  c = mix3(c, [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6], cl * 0.5); c = mix3(c, GOLD, br); if (gr) c = mix3(c, [0.05, 0.05, 0.05], gr);
  const sm = fbm(u, v, 14, 4, 6); return { c, h: br * 0.2 - gr * 0.4, r: 0.1 + sm * 0.16 + br * 0.14 + gr * 0.5, m: br };
});
/** Laundry tile: glazed, grouted, dirty. */
export const tile = (base: number, accent: number) => make(512, 5, (u, v) => {
  const nx = 6, ny = 12, iy = Math.floor(v * ny), x = u * nx + (iy % 2) * 0.5, ix = Math.floor(x), fx = x - ix, fy = v * ny - iy, e = Math.min(fx * 2, (1 - fx) * 2, fy, 1 - fy);
  const g = smooth(0.04, 0.12, e), id = perm[(((ix % nx) + nx) % nx) * 31 + iy * 7], acc = iy === 5 || iy === 6, dirt = smooth(0.45, 0.8, fbm(u, v, 3, 5, 1)), drip = smooth(0.6, 0.95, fbm(u, v * 0.12, 20, 3, 2));
  let c = mix3(hex(acc ? accent : base), [0.8, 0.85, 0.82], id * 0.14); c = mix3([0.13, 0.12, 0.1], c, g); c = mix3(c, [0.2, 0.15, 0.09], dirt * 0.55 + drip * 0.3);
  return { c, h: g * 0.5 + id * 0.05, r: 0.12 + (1 - g) * 0.7 + dirt * 0.35, m: 0 };
});
/** Wet concrete with standing water. */
export const wetFloor = () => make(1024, 3, (u, v) => {
  const p = fbm(u, v, 3, 5, 2), pud = smooth(0.5, 0.56, p), g = fbm(u, v, 40, 3, 1), k = fbm(u, v, 7, 4, 5), n = 2, e = Math.min((u * n) % 1, (v * n) % 1, 1 - (u * n) % 1, 1 - (v * n) % 1), j = 1 - smooth(0.006, 0.012, e);
  const b = 0.2 + k * 0.16 + g * 0.05 - j * 0.12, w = 1 - pud * 0.55;
  return { c: [b * w, b * 1.02 * w, b * 0.98 * w], h: (1 - pud) * (0.25 + g * 0.35 - j * 0.3), r: 0.05 + (1 - pud) * (0.5 + g * 0.3), m: 0 };
});
/** Garden flagstones with moss in the joints. */
export const flagstone = () => {
  const r = mulberry(5), pts: number[][] = []; const G = 6; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) pts.push([(x + 0.15 + r() * 0.7) / G, (y + 0.15 + r() * 0.7) / G, r()]);
  return make(1024, 5, (u, v) => {
    let d1 = 9, d2 = 9, id = 0; const cx = Math.floor(u * G), cy = Math.floor(v * G);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = pts[((cy + j + G) % G) * G + ((cx + i + G) % G)]; let dx = Math.abs(p[0] - u), dy = Math.abs(p[1] - v); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; id = p[2]; } else if (d < d2) d2 = d; }
    const e = smooth(0.006, 0.022, d2 - d1 + (vn(u, v, 40, 2) - 0.5) * 0.012), g = fbm(u, v, 30, 3), m = smooth(0.52, 0.72, fbm(u, v, 5, 5, 3) + (1 - e) * 0.3);
    const s = 0.3 + id * 0.16 + (g - 0.5) * 0.18; const c = mix3([s, s * 0.98, s * 1.02], [0.07 + g * 0.06, 0.15 + g * 0.12, 0.05], m);
    return { c, h: e * 0.6 + g * 0.2 + m * 0.12, r: 0.32 + g * 0.3 + m * 0.4, m: 0 };
  });
};
/** Coffer plaster. */
export const plaster = (base: number) => make(512, 2.2, (u, v) => { const g = fbm(u, v, 10, 5, 2), st = smooth(0.6, 0.82, fbm(u, v, 3, 4, 6)), n = 2, x = Math.abs((u * n) % 1 - 0.5), y = Math.abs((v * n) % 1 - 0.5), d = Math.max(x, y), r = line(d - 0.42, 0.018, 0.006) + line(d - 0.3, 0.008, 0.004), ro = d < 0.2 ? line(Math.hypot(x, y) - 0.14, 0.012, 0.006) : 0; const B = hex(base), k = 0.72 + g * 0.36 - st * 0.3; return { c: mix3([B[0] * k, B[1] * k, B[2] * k * 0.96], GOLD, clamp(r + ro) * 0.55), h: clamp(r + ro) * 0.7 + g * 0.1, r: 0.85 - clamp(r + ro) * 0.4, m: clamp(r + ro) * 0.6 }; });
/** Clipped hedge. */
export const hedge = () => make(512, 7, (u, v) => { const a = vn(u, v, 40, 1), b = vn(u, v, 80, 4), c = fbm(u, v, 6, 3, 2), l = a * 0.6 + b * 0.4; return { c: [0.03 + l * 0.08 + c * 0.03, 0.08 + l * 0.2 + c * 0.06, 0.04 + l * 0.05], h: l, r: 0.62 + b * 0.25, m: 0 }; });
