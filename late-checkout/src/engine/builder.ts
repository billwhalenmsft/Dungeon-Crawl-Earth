import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface Look { c: number; m?: number; r?: number; e?: number }
/** The hotel's material palette. */
export const M = {
  brass: { c: 0xecc873, m: 1, r: 0.26 }, oldbrass: { c: 0xb0935a, m: 1, r: 0.45 }, copper: { c: 0xc8693f, m: 1, r: 0.32 }, steel: { c: 0x9aa3ad, m: 1, r: 0.34 }, gun: { c: 0x2c3036, m: 1, r: 0.38 }, chrome: { c: 0xe8eef2, m: 1, r: 0.09 },
  iron: { c: 0x23282a, m: 0.8, r: 0.55 }, porcelain: { c: 0xf3ece0, m: 0, r: 0.16 }, wood: { c: 0x4a2413, m: 0, r: 0.34 }, darkwood: { c: 0x24110a, m: 0, r: 0.3 }, ebony: { c: 0x0c0a0c, m: 0, r: 0.14 },
  red: { c: 0x8e1420, m: 0, r: 0.72 }, velvet: { c: 0x5c0d1c, m: 0, r: 0.95 }, green: { c: 0x0f4a3a, m: 0, r: 0.8 }, cream: { c: 0xd9cbaa, m: 0, r: 0.7 }, white: { c: 0xe9e6dc, m: 0, r: 0.6 }, black: { c: 0x101012, m: 0, r: 0.6 }, leather: { c: 0x6b3a1c, m: 0, r: 0.5 }, tan: { c: 0xa87443, m: 0, r: 0.55 }, stone: { c: 0x8d8a86, m: 0, r: 0.8 }, rubber: { c: 0x161616, m: 0, r: 0.85 }, enamel: { c: 0xdfe6e2, m: 0, r: 0.2 }, teal: { c: 0x1d6a6c, m: 0, r: 0.35 }, leaf: { c: 0x1d5a2a, m: 0, r: 0.6 }, soil: { c: 0x20140c, m: 0, r: 1 }, glassgreen: { c: 0x0c3a1e, m: 0.2, r: 0.07 },
  bulb: { c: 0xffc070, m: 0, r: 0.5, e: 7 }, warm: { c: 0xff9a48, m: 0, r: 0.5, e: 3.2 }, cold: { c: 0x9fd8ff, m: 0, r: 0.5, e: 5 }, hot: { c: 0xff5a18, m: 0, r: 0.6, e: 7 }, redglow: { c: 0xff2418, m: 0, r: 0.5, e: 8 }, go: { c: 0x5dffb0, m: 0, r: 0.5, e: 5 }, spark: { c: 0x7ad0ff, m: 0, r: 0.4, e: 9 },
} satisfies Record<string, Look>;

const cache = new Map<string, THREE.BufferGeometry>();
const geo = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) { g = f(); if (g.index) g = g.toNonIndexed(); cache.set(k, g); } return g; };
const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), col = new THREE.Color();

/** Accumulates primitives into one vertex-coloured mesh. */
export class Builder {
  pos: number[] = []; nor: number[] = []; col: number[] = []; mre: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sc = 1) { this.stack.push(this.stack.at(-1)!.clone().multiply(tmp.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sc, sc, sc)))); return this; }
  pop() { this.stack.pop(); return this; }
  add(g: THREE.BufferGeometry, l: Look, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = this.stack.at(-1)!.clone().multiply(tmp.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz))); nm.getNormalMatrix(m);
    const P = g.getAttribute('position'), Nn = g.getAttribute('normal'); col.set(l.c);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z); this.col.push(col.r, col.g, col.b); this.mre.push(l.m ?? 0, l.r ?? 0.6, l.e ?? 0); }
    return this;
  }
  /** Sharp box, centred. */
  box(l: Look, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) { return this.add(geo('b', () => new THREE.BoxGeometry(1, 1, 1)), l, x, y, z, rx, ry, rz, w, h, d); }
  /** Bevelled box, for anything seen close up. */
  rbox(l: Look, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.02, rx = 0, ry = 0, rz = 0) { const R = Math.min(r, w / 2.01, h / 2.01, d / 2.01); return this.add(geo(`r${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${R.toFixed(3)}`, () => new RoundedBoxGeometry(w, h, d, 2, R)), l, x, y, z, rx, ry, rz); }
  cyl(l: Look, x: number, y: number, z: number, r1: number, r2: number, h: number, seg = 14, rx = 0, ry = 0, rz = 0, open = false) { return this.add(geo(`c${(r1 / (r2 || 1)).toFixed(2)},${(r2 ? 1 : 0)},${seg},${open}`, () => new THREE.CylinderGeometry(r2 ? r1 / r2 : 1, r2 ? 1 : 0, 1, seg, 1, open)), l, x, y, z, rx, ry, rz, r2 || r1, h, r2 || r1); }
  sph(l: Look, x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, seg = 14, rx = 0, ry = 0, rz = 0) { return this.add(geo(`s${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(6, seg * 0.7 | 0))), l, x, y, z, rx, ry, rz, r * sx, r * sy, r * sz); }
  tor(l: Look, x: number, y: number, z: number, R: number, r: number, rx = 0, ry = 0, rz = 0, seg = 24, arc = Math.PI * 2) { return this.add(geo(`t${(r / R).toFixed(3)},${seg},${arc.toFixed(2)}`, () => new THREE.TorusGeometry(1, r / R, 8, seg, arc)), l, x, y, z, rx, ry, rz, R, R, R); }
  lathe(l: Look, pts: number[][], x = 0, y = 0, z = 0, seg = 20, rx = 0, ry = 0, rz = 0) { return this.add(geo('l' + JSON.stringify(pts) + seg, () => new THREE.LatheGeometry(pts.map((a) => new THREE.Vector2(a[0], a[1])), seg)), l, x, y, z, rx, ry, rz); }
  tube(l: Look, pts: number[][], r: number, seg = 16, rs = 7) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((a) => new THREE.Vector3(a[0], a[1], a[2]))), seg, r, rs).toNonIndexed(), l); }
  get empty() { return !this.pos.length; }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('mre', new THREE.Float32BufferAttribute(this.mre, 3)); g.computeBoundingSphere(); return g;
  }
}
