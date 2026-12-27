import * as THREE from 'three';
import { clamp } from '../engine/math';

export const CELL = 2;
export type Dir = '+x' | '-x' | '+z' | '-z';
export interface Block { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; see?: boolean; on: boolean; tag?: unknown }
export interface Gate { id: string; x: number; z: number; w: number; axis: 'x' | 'z'; y: number; kind: 'door' | 'lift'; open: boolean; t: number; block: Block; mesh?: THREE.Group; hot?: boolean }
export interface Lamp { x: number; y: number; z: number; c: THREE.Color; i: number; r: number }
export interface Room { x: number; z: number; w: number; d: number; ceil: number; h: number; roof?: boolean; name?: string }
export interface Hit { d: number; p: THREE.Vector3; n: THREE.Vector3; block?: Block }

/** A 2.5D building: every cell has one floor height (or a ramp) and one ceiling. */
export class World {
  open: Uint8Array; fh: Float32Array; ramp: Uint8Array; r0: Float32Array; r1: Float32Array; ra: Float32Array; rb: Float32Array; ceil: Float32Array; roof: Uint8Array;
  blocks: Block[] = []; private grid: Block[][]; gates: Gate[] = []; lamps: Lamp[] = []; rooms: Room[] = []; moon: THREE.Vector3 | null = null; moonColor = new THREE.Color();
  start = new THREE.Vector3(); startYaw = 0; exit = { x: 0, z: 0 };
  constructor(public W: number, public H: number) {
    const n = W * H; this.open = new Uint8Array(n); this.fh = new Float32Array(n); this.ramp = new Uint8Array(n); this.r0 = new Float32Array(n); this.r1 = new Float32Array(n); this.ra = new Float32Array(n); this.rb = new Float32Array(n); this.ceil = new Float32Array(n); this.roof = new Uint8Array(n);
    this.grid = Array.from({ length: n }, () => []);
  }
  i(cx: number, cz: number) { return cz * this.W + cx; }
  isOpen(cx: number, cz: number) { return cx >= 0 && cz >= 0 && cx < this.W && cz < this.H && this.open[cz * this.W + cx] === 1; }
  room(x: number, z: number, w: number, d: number, ceil: number, h = 0, o: { roof?: boolean; name?: string } = {}) {
    for (let j = z; j < z + d; j++) for (let k = x; k < x + w; k++) { const i = this.i(k, j); this.open[i] = 1; this.fh[i] = h; this.ceil[i] = ceil + h; this.roof[i] = o.roof ? 1 : 0; this.ramp[i] = 0; }
    const r = { x, z, w, d, ceil: ceil + h, h, ...o }; this.rooms.push(r); return r;
  }
  plat(x: number, z: number, w: number, d: number, h: number) { for (let j = z; j < z + d; j++) for (let k = x; k < x + w; k++) this.fh[this.i(k, j)] = h; }
  /** Ramp rising from h0 to h1 towards `dir`. */
  stairs(x: number, z: number, w: number, d: number, dir: Dir, h0: number, h1: number, ceil?: number) {
    for (let j = z; j < z + d; j++) for (let k = x; k < x + w; k++) {
      const i = this.i(k, j); if (!this.open[i]) { this.open[i] = 1; this.ceil[i] = ceil ?? 5; }
      this.ramp[i] = { '+x': 1, '-x': 2, '+z': 3, '-z': 4 }[dir]; this.r0[i] = h0; this.r1[i] = h1;
      this.ra[i] = (dir.endsWith('x') ? x : z) * CELL; this.rb[i] = (dir.endsWith('x') ? x + w : z + d) * CELL; this.fh[i] = h0;
    }
  }
  gate(id: string, x: number, z: number, w: number, axis: 'x' | 'z', kind: 'door' | 'lift' = 'door', y = 0) {
    const X = x * CELL, Z = z * CELL, L = w * CELL, block: Block = axis === 'x' ? { x0: X, x1: X + L, y0: y, y1: y + 9, z0: Z - 0.2, z1: Z + 0.2, on: true } : { x0: X - 0.2, x1: X + 0.2, y0: y, y1: y + 9, z0: Z, z1: Z + L, on: true };
    this.addBlock(block); const g: Gate = { id, x, z, w, axis, y, kind, open: false, t: 0, block }; this.gates.push(g); return g;
  }
  addBlock(b: Block) {
    this.blocks.push(b);
    for (let j = Math.floor((b.z0 - 0.8) / CELL); j <= Math.floor((b.z1 + 0.8) / CELL); j++) for (let k = Math.floor((b.x0 - 0.8) / CELL); k <= Math.floor((b.x1 + 0.8) / CELL); k++) if (k >= 0 && j >= 0 && k < this.W && j < this.H) this.grid[this.i(k, j)].push(b);
    return b;
  }
  /** Solid prop footprint, centred. */
  solid(x: number, z: number, w: number, d: number, h: number, y = this.floor(x, z), o: Partial<Block> = {}) { return this.addBlock({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, on: true, ...o }); }
  cellFloor(i: number, x: number, z: number) {
    const r = this.ramp[i]; if (!r) return this.fh[i];
    let t = ((r <= 2 ? x : z) - this.ra[i]) / (this.rb[i] - this.ra[i]); if (r === 2 || r === 4) t = 1 - t;
    return this.r0[i] + (this.r1[i] - this.r0[i]) * clamp(t);
  }
  floor(x: number, z: number) { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); return this.isOpen(cx, cz) ? this.cellFloor(this.i(cx, cz), x, z) : 99; }
  ceilAt(x: number, z: number) { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); return this.isOpen(cx, cz) ? this.ceil[this.i(cx, cz)] : 0; }
  near(x: number, z: number) { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); return cx >= 0 && cz >= 0 && cx < this.W && cz < this.H ? this.grid[this.i(cx, cz)] : []; }
  /** Highest thing to stand on beneath `y`. */
  ground(x: number, z: number, y: number, r = 0.25) {
    let g = this.floor(x, z); if (g > 90) g = -50;
    for (const b of this.near(x, z)) if (b.on && b.y1 <= y + 0.05 && b.y1 > g && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) g = b.y1;
    return g;
  }
  solidAt(x: number, y: number, z: number, bullets = true) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); if (!this.isOpen(cx, cz)) return true; const i = this.i(cx, cz);
    if (y > this.ceil[i] || y < this.cellFloor(i, x, z)) return true;
    for (const b of this.grid[i]) if (b.on && !(bullets && b.see) && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1) return true;
    return false;
  }
  /** Push a circle out of walls, ledges and props. Mutates `p`; returns true if it touched something. */
  resolve(p: THREE.Vector3, r: number, height: number, step = 0.55) {
    let hit = false;
    for (let it = 0; it < 3; it++) {
      const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL); let moved = false;
      const push = (x0: number, x1: number, z0: number, z1: number) => {
        const nx = clamp(p.x, x0, x1), nz = clamp(p.z, z0, z1), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) return; moved = hit = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
        else { const a = p.x - x0, b = x1 - p.x, c = p.z - z0, e = z1 - p.z, m = Math.min(a, b, c, e); if (m === a) p.x = x0 - r; else if (m === b) p.x = x1 + r; else if (m === c) p.z = z0 - r; else p.z = z1 + r; }
      };
      for (let j = cz - 1; j <= cz + 1; j++) for (let k = cx - 1; k <= cx + 1; k++) {
        const x0 = k * CELL, z0 = j * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
        if (!this.isOpen(k, j)) { push(x0, x1, z0, z1); continue; }
        const nx = clamp(p.x, x0 + 0.001, x1 - 0.001), nz = clamp(p.z, z0 + 0.001, z1 - 0.001);
        if (this.cellFloor(this.i(k, j), nx, nz) > p.y + step && !(j === cz && k === cx)) push(x0, x1, z0, z1);
      }
      for (const b of this.near(p.x, p.z)) if (b.on && b.y1 > p.y + step * 0.75 && b.y0 < p.y + height) push(b.x0, b.x1, b.z0, b.z1);
      if (!moved) break;
    }
    return hit;
  }
  ray(o: THREE.Vector3, d: THREE.Vector3, max = 80): Hit | null {
    const st = 0.16; let t = 0; const x = (k: number) => o.x + d.x * k, y = (k: number) => o.y + d.y * k, z = (k: number) => o.z + d.z * k;
    while (t < max) {
      const n = t + st;
      if (this.solidAt(x(n), y(n), z(n))) {
        let a = t, b = n; for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (this.solidAt(x(m), y(m), z(m))) b = m; else a = m; }
        const p = new THREE.Vector3(x(a), y(a), z(a)), e = 0.03, nn = new THREE.Vector3(+this.solidAt(p.x - e, p.y, p.z) - +this.solidAt(p.x + e, p.y, p.z), +this.solidAt(p.x, p.y - e, p.z) - +this.solidAt(p.x, p.y + e, p.z), +this.solidAt(p.x, p.y, p.z - e) - +this.solidAt(p.x, p.y, p.z + e));
        if (nn.lengthSq() < 0.1) nn.copy(d).negate(); nn.normalize();
        const block = this.near(p.x, p.z).find((q) => q.on && !q.see && p.x > q.x0 - 0.08 && p.x < q.x1 + 0.08 && p.y > q.y0 - 0.08 && p.y < q.y1 + 0.08 && p.z > q.z0 - 0.08 && p.z < q.z1 + 0.08);
        return { d: a, p, n: nn, block };
      }
      t = n;
    }
    return null;
  }
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number, st = 0.35) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz), n = Math.ceil(L / st);
    for (let k = 1; k < n; k++) { const t = k / n; if (this.solidAt(ax + dx * t, ay + dy * t, az + dz * t)) return false; } return true;
  }
}

/** One-metre walk grid with a flow field that everything on foot follows downhill to the player. */
export class Nav {
  W: number; H: number; h: Float32Array; ok: Uint8Array; dist: Float32Array; private q: Int32Array;
  constructor(public w: World) {
    this.W = w.W * 2; this.H = w.H * 2; const n = this.W * this.H; this.h = new Float32Array(n); this.ok = new Uint8Array(n); this.dist = new Float32Array(n).fill(1e9); this.q = new Int32Array(n * 4); this.rebuild();
  }
  rebuild() {
    for (let j = 0; j < this.H; j++) for (let i = 0; i < this.W; i++) {
      const x = i + 0.5, z = j + 0.5, f = this.w.floor(x, z), k = j * this.W + i; this.h[k] = f; let ok = f < 90;
      if (ok) for (const b of this.w.near(x, z)) if (b.on && b.y1 > f + 0.45 && b.y0 < f + 1.6 && x > b.x0 - 0.4 && x < b.x1 + 0.4 && z > b.z0 - 0.4 && z < b.z1 + 0.4) { ok = false; break; }
      this.ok[k] = ok ? 1 : 0;
    }
  }
  update(px: number, pz: number) {
    const d = this.dist, q = this.q; d.fill(1e9); let a = 0, b = 0, s = -1;
    for (let r = 0; r < 4 && s < 0; r++) for (let j = -r; j <= r && s < 0; j++) for (let i = -r; i <= r; i++) { const x = Math.floor(px) + i, z = Math.floor(pz) + j, k = z * this.W + x; if (x >= 0 && z >= 0 && x < this.W && z < this.H && this.ok[k]) { s = k; break; } }
    if (s < 0) return; d[s] = 0; q[b++] = s;
    while (a < b) {
      const c = q[a++], cx = c % this.W, cz = (c / this.W) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        if (!i && !j) continue; const x = cx + i, z = cz + j; if (x < 0 || z < 0 || x >= this.W || z >= this.H) continue; const k = z * this.W + x; if (!this.ok[k]) continue;
        const up = this.h[c] - this.h[k]; if (up > 0.75) continue; // can drop off a ledge, cannot climb one
        if (i && j && (!this.ok[cz * this.W + x] || !this.ok[z * this.W + cx])) continue;
        const nd = d[c] + (i && j ? 1.414 : 1); if (nd < d[k] - 0.01) { d[k] = nd; if (b < q.length) q[b++] = k; }
      }
    }
  }
  at(x: number, z: number) { const i = Math.floor(x), j = Math.floor(z); return i < 0 || j < 0 || i >= this.W || j >= this.H ? 1e9 : this.dist[j * this.W + i]; }
  dir(x: number, z: number, out: THREE.Vector3) {
    const cx = Math.floor(x), cz = Math.floor(z); let best = this.at(x, z), bx = 0, bz = 0; const here = this.w.floor(x, z);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const X = cx + i + 0.5, Z = cz + j + 0.5, v = this.at(X, Z); if (v < best && this.w.floor(X, Z) - here < 0.75 && (!(i && j) || (this.at(X, cz + 0.5) < 1e8 && this.at(cx + 0.5, Z) < 1e8))) { best = v; bx = X - x; bz = Z - z; } }
    return out.set(bx, 0, bz).normalize();
  }
}
