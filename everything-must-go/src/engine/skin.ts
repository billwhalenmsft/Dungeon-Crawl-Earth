import * as THREE from 'three';
import type { Builder, Look } from './builder';

export interface Ring { y: number; x?: number; z?: number; rx: number; rz?: number; l: Look; b: number; b2?: number; w?: number; ry?: number }
export interface BoneDef { n: string; p: number; at: [number, number, number] }
/** Builds one smooth-skinned mesh: lofted tubes that bend at the joints, plus rigid parts pinned to a bone. */
export class Skin {
  pos: number[] = []; nor: number[] = []; col: number[] = []; mre: number[] = []; si: number[] = []; sw: number[] = []; idx: number[] = []; world: THREE.Vector3[] = [];
  constructor(public defs: BoneDef[]) { for (const d of defs) { const v = new THREE.Vector3(...d.at); if (d.p >= 0) v.add(this.world[d.p]); this.world.push(v); } }
  id(n: string) { return this.defs.findIndex((d) => d.n === n); }
  /** Loft through rings. Each ring is an ellipse in the XZ plane, or in `axis` space for limbs that point elsewhere. */
  loft(rings: Ring[], seg = 14, cap = true, squash = 0) {
    const c = new THREE.Color(), base = this.pos.length / 3, P: number[] = [], n = rings.length;
    for (const r of rings) { c.set(r.l.c); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a), k = squash ? 1 / (Math.abs(cx) ** (2 + squash) + Math.abs(cz) ** (2 + squash)) ** (1 / (2 + squash)) : 1; P.push((r.x ?? 0) + cx * r.rx * k, r.y + (r.ry ?? 0) * cz, (r.z ?? 0) + cz * (r.rz ?? r.rx) * k); this.col.push(c.r, c.g, c.b); this.mre.push(r.l.m ?? 0, r.l.r ?? 0.7, r.l.e ?? 0); const w = r.b2 === undefined ? 0 : r.w ?? 0.5; this.si.push(r.b, r.b2 ?? 0, 0, 0); this.sw.push(1 - w, w, 0, 0); } }
    const id: number[] = []; const dn = rings[n - 1].y < rings[0].y; for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, d = a + seg + 1, e = d + 1; if (dn) id.push(a, b, d, b, e, d); else id.push(a, d, b, b, d, e); }
    if (cap) for (const [j, flip] of [[0, dn], [n - 1, !dn]] as const) { const r = rings[j], k = P.length / 3; c.set(r.l.c); P.push(r.x ?? 0, r.y, r.z ?? 0); this.col.push(c.r, c.g, c.b); this.mre.push(r.l.m ?? 0, r.l.r ?? 0.7, r.l.e ?? 0); const w = r.b2 === undefined ? 0 : r.w ?? 0.5; this.si.push(r.b, r.b2 ?? 0, 0, 0); this.sw.push(1 - w, w, 0, 0); for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i; if (flip) id.push(k, a + 1, a); else id.push(k, a, a + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(id); g.computeVertexNormals(); const N = g.getAttribute('normal') as THREE.BufferAttribute; for (let j = 0; j < n; j++) { const a = j * (seg + 1), b = a + seg, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    for (const v of P) this.pos.push(v); for (const v of N.array) this.nor.push(v); for (const i of id) this.idx.push(base + i); return this;
  }
  /** Pin a Builder's geometry to a bone; coordinates are relative to that bone's rest position. */
  pin(bone: number, b: Builder) { const w = this.world[bone], base = this.pos.length / 3; for (let i = 0; i < b.pos.length; i += 3) { this.pos.push(b.pos[i] + w.x, b.pos[i + 1] + w.y, b.pos[i + 2] + w.z); this.si.push(bone, 0, 0, 0); this.sw.push(1, 0, 0, 0); this.idx.push(base + i / 3); } for (const v of b.nor) this.nor.push(v); for (const v of b.col) this.col.push(v); for (const v of b.mre) this.mre.push(v); return this; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('mre', new THREE.Float32BufferAttribute(this.mre, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); g.setIndex(this.idx); g.computeBoundingSphere(); g.boundingSphere!.radius *= 1.5; return g; }
}
export interface Rig { mesh: THREE.SkinnedMesh; b: Record<string, THREE.Bone>; rest: Record<string, THREE.Vector3>; mat: THREE.Material }
export function assemble(defs: BoneDef[], geo: THREE.BufferGeometry, mat: THREE.Material): Rig {
  const bones = defs.map((d) => { const b = new THREE.Bone(); b.name = d.n; b.position.set(...d.at); return b; }); defs.forEach((d, i) => { if (d.p >= 0) bones[d.p].add(bones[i]); }); const mesh = new THREE.SkinnedMesh(geo, mat); mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = geo.boundingSphere!.clone();
  const b: Record<string, THREE.Bone> = {}, rest: Record<string, THREE.Vector3> = {}; defs.forEach((d, i) => { b[d.n] = bones[i]; rest[d.n] = bones[i].position.clone(); }); return { mesh, b, rest, mat };
}
