import * as THREE from 'three';
import { shared } from './materials';
import { CELL, type World } from '../game/world';

export interface Volume { sample(x: number, y: number, z: number, out: THREE.Color): THREE.Color }
const RX = 0.5, RY = 0.75;
/**
 * Bake every lamp into a 3D texture with real occlusion, plus a dominant direction and one soft bounce.
 * Surfaces, enemies, the weapon in your hand and the haze in the air all read the same volume.
 * A generator, so the lift ride can hide the work across frames.
 */
export function* bake(w: World): Generator<number, Volume> {
  const X = Math.ceil((w.W * CELL) / RX), Z = Math.ceil((w.H * CELL) / RX); let top = 0; for (let i = 0; i < w.ceil.length; i++) if (w.open[i]) top = Math.max(top, w.ceil[i]);
  const Y = Math.ceil((top + 0.75) / RY), n = X * Y * Z, L = new Float32Array(n * 3), D = new Float32Array(n * 3), S = new Float32Array(n), solid = new Uint8Array(n);
  const id = (x: number, y: number, z: number) => (z * Y + y) * X + x;
  for (let z = 0; z < Z; z++) { for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) solid[id(x, y, z)] = w.solidAt((x + 0.5) * RX, (y + 0.5) * RY, (z + 0.5) * RX, false) ? 1 : 0; if (z % 24 === 0) yield 0.05; }
  const wx = (x: number) => (x + 0.5) * RX, wy = (y: number) => (y + 0.5) * RY;
  const blocked = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz), m = Math.ceil(l / 0.55);
    for (let k = 1; k < m; k++) { const t = k / m, ix = ((ax + dx * t) / RX) | 0, iy = ((ay + dy * t) / RY) | 0, iz = ((az + dz * t) / RX) | 0; if (ix < 0 || iy < 0 || iz < 0 || ix >= X || iy >= Y || iz >= Z) return true; if (solid[id(ix, iy, iz)]) return true; } return false;
  };
  let c = 0;
  for (const p of w.lamps) {
    const R = p.r, x0 = Math.max(0, ((p.x - R) / RX) | 0), x1 = Math.min(X - 1, ((p.x + R) / RX) | 0), z0 = Math.max(0, ((p.z - R) / RX) | 0), z1 = Math.min(Z - 1, ((p.z + R) / RX) | 0);
    for (let z = z0; z <= z1; z++) for (let y = 0; y < Y; y++) for (let x = x0; x <= x1; x++) {
      const i = id(x, y, z); if (solid[i]) continue; const X_ = wx(x), Y_ = wy(y), Z_ = wx(z), dx = p.x - X_, dy = p.y - Y_, dz = p.z - Z_, d2 = dx * dx + dy * dy + dz * dz; if (d2 > R * R) continue;
      const win = 1 - d2 / (R * R), a = (p.i * win * win) / (0.7 + d2 * 0.42); if (a < 0.004) continue; if (d2 > 0.6 && blocked(p.x, p.y, p.z, X_, Y_, Z_)) continue;
      const j = i * 3, l = Math.sqrt(d2) + 1e-4; L[j] += p.c.r * a; L[j + 1] += p.c.g * a; L[j + 2] += p.c.b * a; D[j] += (dx / l) * a; D[j + 1] += (dy / l) * a; D[j + 2] += (dz / l) * a; S[i] += a;
    }
    if (++c % 4 === 0) yield 0.1 + (0.55 * c) / w.lamps.length;
  }
  if (w.moon) for (let z = 0; z < Z; z++) {
    for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
      const i = id(x, y, z); if (solid[i]) continue; const X_ = wx(x), Y_ = wy(y), Z_ = wx(z), m = w.moon; let t = 0, lit = 0;
      for (; t < 40; t += 0.6) { const px = X_ + m.x * t, py = Y_ + m.y * t, pz = Z_ + m.z * t, cx = (px / CELL) | 0, cz = (pz / CELL) | 0; if (!w.isOpen(cx, cz)) { lit = py > 5 ? (Math.abs((((px + pz) / 4) % 1) - 0.5) < 0.4 ? 1 : 0.15) : 0; break; } const k = w.i(cx, cz); if (py > w.ceil[k]) { if (w.roof[k]) { const u = Math.abs(((px / 4) % 1) - 0.5), v = Math.abs(((pz / 4) % 1) - 0.5); lit = u < 0.4 && v < 0.4 ? 1 : 0.12; } break; } const ix = (px / RX) | 0, iy = (py / RY) | 0, iz = (pz / RX) | 0; if (iy < Y && solid[id(ix, iy, iz)]) break; }
      if (lit) { const j = i * 3, a = lit; L[j] += w.moonColor.r * a; L[j + 1] += w.moonColor.g * a; L[j + 2] += w.moonColor.b * a; const q = a * (w.moonColor.r + w.moonColor.g + w.moonColor.b) / 3; D[j] += m.x * q; D[j + 1] += m.y * q; D[j + 2] += m.z * q; S[i] += q; }
    }
    if (z % 10 === 0) yield 0.68;
  }
  // Bounce: blur the direct light through open air and add it back as ambient.
  let B = L.slice(); const T = new Float32Array(n * 3), step = [1, X, X * Y], dim = [X, Y, Z];
  for (let pass = 0; pass < 2; pass++) for (let ax = 0; ax < 3; ax++) {
    const rad = ax === 1 ? 2 : 4, st = step[ax];
    for (let z = 0; z < Z; z++) { for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const i = id(x, y, z), co = ax === 0 ? x : ax === 1 ? y : z; let r = 0, g = 0, b = 0, m = 0; if (!solid[i]) for (let s = -1; s <= 1; s += 2) for (let k = s < 0 ? 1 : 0; k <= rad; k++) { const q = co + s * k; if (q < 0 || q >= dim[ax]) break; const o = i + s * k * st; if (solid[o]) break; r += B[o * 3]; g += B[o * 3 + 1]; b += B[o * 3 + 2]; m++; } if (m) { T[i * 3] = r / m; T[i * 3 + 1] = g / m; T[i * 3 + 2] = b / m; } else T[i * 3] = T[i * 3 + 1] = T[i * 3 + 2] = 0; } if (z % 30 === 0) yield 0.75; }
    B = T.slice();
  }
  const hl = new Uint16Array(n * 4), dd = new Uint8Array(n * 4), amb = 0.02;
  for (let i = 0; i < n; i++) if (!solid[i]) { const j = i * 3; for (let k = 0; k < 3; k++) L[j + k] = L[j + k] + B[j + k] * 0.62 + amb; const s = S[i] + ((B[j] + B[j + 1] + B[j + 2]) / 3) * 0.62 + amb; D[j] /= s; D[j + 1] /= s; D[j + 2] /= s; }
  yield 0.9;
  // Bleed into walls so filtering at a surface never picks up black.
  for (let pass = 0; pass < 2; pass++) { const was = solid.slice(); for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const i = id(x, y, z); if (!was[i]) continue; let m = 0; const a = [0, 0, 0, 0, 0, 0]; for (let c2 = -1; c2 <= 1; c2++) for (let a2 = -1; a2 <= 1; a2++) for (let b2 = -1; b2 <= 1; b2++) { const xx = x + a2, yy = y + b2, zz = z + c2; if (xx < 0 || yy < 0 || zz < 0 || xx >= X || yy >= Y || zz >= Z) continue; const o = id(xx, yy, zz); if (was[o]) continue; m++; for (let k = 0; k < 3; k++) { a[k] += L[o * 3 + k]; a[3 + k] += D[o * 3 + k]; } } if (m) { for (let k = 0; k < 3; k++) { L[i * 3 + k] = a[k] / m; D[i * 3 + k] = a[3 + k] / m; } solid[i] = 0; } } yield 0.95; }
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { hl[i * 4 + k] = THREE.DataUtils.toHalfFloat(Math.min(40, L[i * 3 + k])); dd[i * 4 + k] = Math.max(0, Math.min(255, (D[i * 3 + k] * 0.5 + 0.5) * 255)); } hl[i * 4 + 3] = 15360; dd[i * 4 + 3] = 255; }
  const mk = (d: Uint16Array | Uint8Array, type: THREE.TextureDataType) => { const t = new THREE.Data3DTexture(d as Uint8Array, X, Y, Z); t.format = THREE.RGBAFormat; t.type = type; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  shared.uVolL.value?.dispose(); shared.uVolD.value?.dispose(); shared.uVolL.value = mk(hl, THREE.HalfFloatType); shared.uVolD.value = mk(dd, THREE.UnsignedByteType);
  shared.uVolMin.value.set(0, 0, 0); shared.uVolSize.value.set(X * RX, Y * RY, Z * RX);
  return { sample(x, y, z, out) { const ix = Math.min(X - 1, Math.max(0, (x / RX) | 0)), iy = Math.min(Y - 1, Math.max(0, (y / RY) | 0)), iz = Math.min(Z - 1, Math.max(0, (z / RX) | 0)), j = id(ix, iy, iz) * 3; return out.setRGB(L[j], L[j + 1], L[j + 2]); } };
}
