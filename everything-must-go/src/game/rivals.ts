import * as THREE from 'three';
import { clamp, pick, rand } from '../engine/math';
import { ARMS, WAYS, makeItem, score, type Item } from './data';
import { Foe } from './foes';
import type { Game } from './game';
import { Person } from './person';

const V = THREE.Vector3; const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
export const hostile = (a: Person, b: Person) => a !== b && !(a.team && b.team) && (a.foes.has(b) || b.foes.has(a));

/** Growing up off camera. */
export function gain(g: Game, q: Person, xp: number) { q.xp += xp * (1 + q.M.xp); while (q.xp >= q.need()) { q.xp -= q.need(); q.lvl++; q.recalc(); q.hp = Math.min(q.max, q.hp + q.max * 0.35); if (q.isPlayer) g.levelUp(); else if (q.team) { g.ui.feed(`${q.first} is now level ${q.lvl}`); g.fx.ring(q.p, 2, 0xffd070, 0.6); } } }
export function outfit(q: Person, lvl: number) { q.lvl = lvl; q.equip(makeItem(lvl, 0, { slot: 'melee', kind: q.job.start, min: 0 })); if (Math.random() < 0.55) q.kit.ranged = makeItem(lvl, 0, { slot: 'ranged' }); if (Math.random() < 0.4) q.kit.body = makeItem(lvl, 0, { slot: 'body' }); q.coins = Math.round(rand(8, 30) * lvl); q.snacks = rand(3) | 0; q.price = Math.round(rand(8, 26) * lvl); q.recalc(); q.hp = q.max; }
export function wantItem(q: Person, i: Item) { if (score(i) <= score(q.kit[i.slot]) * 1.05) return false; q.kit[i.slot] = i; q.recalc(); return true; }

/** One tick of somebody else's life. */
export function drive(g: Game, q: Person, dt: number) {
  const P = g.player, d2p = flat(q.p, P.p);
  if (q.team ? d2p > 130 : d2p > 78 && !q.far) { if (!q.team && q.down <= 0) { q.far = true; q.body.g.visible = false; q.path = []; q.tgt = null; } }
  if (q.far) { if (d2p < 68) { q.far = false; q.body.g.visible = true; const s = g.world.open(q.p.x, q.p.z) ? q.p : g.world.spot(q.p.x, q.p.z, 0, 6); q.p.set(s.x, g.world.floor(s.x, s.z, 40), s.z); q.v.set(0, 0, 0); q.path = []; } else { offstage(g, q, dt); return; } }
  if (q.down > 0) { q.down -= dt; q.tick(dt, 0, 0); if (q.down <= 0) g.perish(q, q.killer || pick(WAYS)); return; }
  q.think -= dt; if (q.think <= 0) { q.think = rand(0.18, 0.32); decide(g, q); }
  let wx = 0, wz = 0, sp = 4.6 * (1 + q.M.speed) * (q.quick > 0 ? 1.3 : 1); const T = q.tgt;
  const steer = (x: number, z: number, s: number) => { const dx = x - q.p.x, dz = z - q.p.z, l = Math.hypot(dx, dz) || 1; wx += (dx / l) * s; wz += (dz / l) * s; };
  if (T && (T instanceof Foe ? !T.dead : T.alive && T.down <= 0)) {
    const d = flat(q.p, T.p) - (T instanceof Foe ? T.r : 0.4), R = q.arm().reach, gun = q.kit.ranged, high = T instanceof Foe && T.k === 'moth' && T.p.y - q.p.y > 2.2; if (!q.swingHit && q.dodgeT <= 0) q.face(T.p.x, T.p.z, 10, dt);
    const danger = T instanceof Foe && ['charge', 'leap', 'reap', 'mow', 'sweep', 'swipe'].includes(T.s) && T.tgt === q && d < 5; if (danger && q.dodgeT <= 0 && q.inv <= 0 && Math.random() < dt * 2.2) q.dodge((q.p.z - T.p.z) * q.side, (T.p.x - q.p.x) * q.side);
    if (gun && (d > 4.2 || high)) { const L = T instanceof Foe ? T.mid() : T.chest(); if (d < ARMS[gun.kind].reach * 0.55 && Math.random() < dt * 5) q.shoot(L, 0.09); if (d > 13) steer(T.p.x, T.p.z, sp); else { wx += Math.cos(q.yaw) * q.side * 2; wz -= Math.sin(q.yaw) * q.side * 2; if (!high && d > 6) steer(T.p.x, T.p.z, 1.4); } }
    else if (d > R * 0.8) follow(g, q, T.p.x, T.p.z, sp, steer); else { if (Math.random() < dt * 5) q.swing(Math.random() < 0.22, T); wx += Math.cos(q.yaw) * q.side * 1.4; wz -= Math.sin(q.yaw) * q.side * 1.4; }
    if (Math.random() < dt * 0.6) q.side *= -1; if (q.cds[0] <= 0 && d < 8 && Math.random() < dt * 0.35) g.skill(q, 0); q.sprint = false;
  } else if (q.goal) { const G = q.goal; if (G.kind === 'help') { const r = G.ref as Person; if (flat(q.p, r.p) < 1.7) { q.face(r.p.x, r.p.z, 10, dt); q.reviveBy += dt; if (q.body.act === 'none') q.body.play('cast', 1.2); if (q.reviveBy > 2.6 && r.down > 0) { g.revive(r, q); q.goal = null; } } else { q.reviveBy = 0; follow(g, q, r.p.x, r.p.z, sp * 1.25, steer); } } else { const d = Math.hypot(G.x - q.p.x, G.z - q.p.z), stop = G.kind === 'follow' ? 3 : 1.6; if (G.kind === 'flee') sp *= 1.2; else if (G.kind === 'follow') sp = d > 9 ? 7 * (1 + P.M.speed) : d > 4 ? Math.max(4.4, Math.hypot(P.v.x, P.v.z)) : 2; else sp *= 0.72; if (d > stop) follow(g, q, G.x, G.z, sp, steer); else if (G.kind !== 'follow') { if (G.kind === 'crate') { const c = g.crates.find((k) => k === G.ref); if (c && !c.open) g.openCrate(c, q); } q.goal = null; } } if (Math.hypot(wx, wz) > 0.5) q.yaw += Math.atan2(Math.sin(Math.atan2(wx, wz) - q.yaw), Math.cos(Math.atan2(wx, wz) - q.yaw)) * (1 - Math.exp(-8 * dt)); q.body.lookYaw = 0; }
  if (!T && Math.hypot(wx, wz) < 0.5 && d2p < 7) { const a = Math.atan2(P.p.x - q.p.x, P.p.z - q.p.z) - q.yaw, w = Math.atan2(Math.sin(a), Math.cos(a)); q.body.lookYaw += (clamp(w, -1.1, 1.1) - q.body.lookYaw) * dt * 5; if (Math.abs(w) > 1.3) q.face(P.p.x, P.p.z, 3, dt); }
  for (const o of g.people) if (o !== q && !o.far && o.alive) { const dx = q.p.x - o.p.x, dz = q.p.z - o.p.z, d = Math.hypot(dx, dz) || 0.01; if (d < 1) { wx += (dx / d) * 2.4; wz += (dz / d) * 2.4; } }
  const x0 = q.p.x, z0 = q.p.z; q.tick(dt, wx, wz); if (Math.hypot(wx, wz) > 1.5 && Math.hypot(q.p.x - x0, q.p.z - z0) < 0.3 * dt) { q.stuck += dt; if (q.stuck > 0.6) { q.stuck = 0; q.path = []; q.think = 0; if (q.ground) q.v.y = 6.6; if (!q.team) q.goal = null; } } else q.stuck = Math.max(0, q.stuck - dt);
}
function follow(g: Game, q: Person, x: number, z: number, sp: number, steer: (x: number, z: number, s: number) => void) {
  const d = Math.hypot(x - q.p.x, z - q.p.z); if (d > 6) { const e = q.path.at(-1); if (!e || Math.hypot(e.x - x, e.z - z) > Math.max(5, d * 0.2)) { q.path = g.world.path(q.p.x, q.p.z, x, z, 2600); q.pi = 0; } while (q.pi < q.path.length && Math.hypot(q.path[q.pi].x - q.p.x, q.path[q.pi].z - q.p.z) < 1.4) q.pi++; if (q.pi < q.path.length) { steer(q.path[q.pi].x, q.path[q.pi].z, sp); return; } } steer(x, z, sp);
}
function decide(g: Game, q: Person) {
  const P = g.player, W = g.world; let t: Foe | Person | null = null, bd = q.team ? 17 : 13; const weak = q.hp < q.max * (q.temper === 'timid' ? 0.5 : 0.28);
  if (q.hp < q.max * 0.45 && q.snacks > 0 && !q.busy() && q.body.act === 'none') { q.snacks--; g.eat(q); return; }
  const c = q.team ? P.p : q.p; for (const f of g.foes) { if (f.dead || (f.k === 'keeper' && !q.team && !f.tgt)) continue; const d = flat(f.p, q.p) * 0.7 + flat(f.p, c) * 0.3 - (f.tgt === q ? 3 : 0) - (q.team && f === g.focus ? 6 : 0); if (d < bd && (f.k !== 'dummy' || f.tgt || d < 8)) { bd = d; t = f; } }
  for (const o of g.people) if (o.alive && !o.far && o.down <= 0) { const h = q.team ? hostile(P, o) || hostile(q, o) : hostile(q, o); if (h && flat(o.p, q.p) < bd + 6) { bd = flat(o.p, q.p); t = o; } }
  if (q.team) { for (const o of g.people) if (o.team && o.down > 0 && o !== q && !g.people.some((x) => x !== q && x.goal?.kind === 'help' && x.goal.ref === o)) { q.goal = { kind: 'help', x: o.p.x, z: o.p.z, ref: o }; q.tgt = null; return; } if (q.goal?.kind === 'help' && (q.goal.ref as Person).down <= 0) q.goal = null; const d = flat(q.p, P.p); if (d > 26) t = null; if (d > 55 || (d > 22 && Math.abs(q.p.y - P.p.y) > 6)) { const s = W.spot(P.p.x - Math.sin(g.cy) * 6, P.p.z - Math.cos(g.cy) * 6, 0, 3); q.p.set(s.x, W.floor(s.x, s.z, P.p.y + 1), s.z); q.v.set(0, 0, 0); q.path = []; } q.tgt = t; if (!t) { const k = g.people.filter((x) => x.team && !x.isPlayer).indexOf(q) ? 1 : -1; q.goal = { kind: 'follow', x: P.p.x - Math.sin(P.yaw) * 2.2 + Math.cos(P.yaw) * 1.7 * k, z: P.p.z - Math.cos(P.yaw) * 2.2 - Math.sin(P.yaw) * 1.7 * k }; } else if (q.goal?.kind !== 'help') q.goal = null; return; }
  if (t && weak) { q.tgt = null; const a = Math.atan2(q.p.x - t.p.x, q.p.z - t.p.z); const s = W.spot(q.p.x + Math.sin(a) * 16, q.p.z + Math.cos(a) * 16, 0, 6); q.goal = { kind: 'flee', x: s.x, z: s.z }; if (Math.random() < 0.05) g.bark(q, 'help'); return; }
  if (t && !q.tgt && Math.random() < 0.25) g.bark(q, 'fight'); q.tgt = t; if (t) return;
  // the ones who see you as luggage
  if ((q.temper === 'cruel' || q.temper === 'greedy') && !q.met && g.robCool <= 0 && !g.safe(P.p) && P.alive && P.down <= 0 && flat(q.p, P.p) < 14 && q.might() > P.might() * 0.8 && g.time > 120 && !g.boss) { g.robCool = 170; q.met = true; q.foes.add(P); g.bark(q, 'rob', true); g.ui.feed(`${q.name} wants your things`, 'bad'); return; }
  if (q.goal) return; const R = g.wrapR - 14, cr = g.crates.find((k) => !k.open && !k.fall && flat(k.p, q.p) < 26 && Math.abs(k.p.y - q.p.y) < 2 && !g.people.some((o) => o.goal?.ref === k) && flat(k.p, P.p) > 14); if (cr && Math.random() < 0.3) { q.goal = { kind: 'crate', x: cr.p.x, z: cr.p.z, ref: cr }; return; }
  for (let i = 0; i < 8; i++) { const p = pick(Object.values(W.places)); const s = W.spot(p.x, p.z, p.r * 0.5, p.r * 1.6); if (Math.hypot(s.x, s.z) < R && p.id !== 'fair') { q.goal = { kind: 'roam', x: s.x, z: s.z }; return; } } const s = W.spot(0, 0, 32, Math.max(36, R)); q.goal = { kind: 'roam', x: s.x, z: s.z };
}
/** People you cannot see still have to get through the evening. */
function offstage(g: Game, q: Person, dt: number) {
  if (q.down > 0) { q.down = 0; g.perish(q, pick(WAYS)); return; } if (!q.goal) { const p = pick(Object.values(g.world.places)); const R = Math.min(1, (g.wrapR - 16) / 130); q.goal = { kind: 'roam', x: p.x * R + rand(-12, 12), z: p.z * R + rand(-12, 12) }; } const dx = q.goal.x - q.p.x, dz = q.goal.z - q.p.z, d = Math.hypot(dx, dz); if (d < 4) q.goal = null; else { q.p.x += (dx / d) * 3.4 * dt; q.p.z += (dz / d) * 3.4 * dt; }
  q.abs -= dt; if (q.abs > 0) return; q.abs = rand(7, 14); const late = 1 - g.clock / g.total; gain(g, q, rand(4, 11) * (1 + g.depth * 0.5)); q.price += rand(1, 7) * (1 + q.lvl * 0.4); q.coins += rand(0, 4) | 0; q.hp = Math.min(q.max, q.hp + q.max * 0.1); if (Math.random() < 0.07) wantItem(q, makeItem(q.lvl, 0));
  const o = g.people.find((x) => x !== q && x.far && x.alive && flat(x.p, q.p) < 24); if (o && Math.random() < 0.12) { if (q.pal === o && (q.temper === 'cruel' || q.temper === 'greedy') && Math.random() < 0.35) { g.perish(o, `betrayed by ${q.name}`); q.price *= 1.3; q.kills++; return; } if (q.temper === 'cruel' && q.might() > o.might()) { g.perish(o, `robbed and beaten by ${q.name}`); q.kills++; q.price *= 1.2; return; } if (!q.pal && !o.pal) { q.pal = o; o.pal = q; g.ui.feed(`${q.name} and ${o.name} have teamed up`); } }
  const living = g.people.filter((x) => x.alive && !x.isPlayer).length; if (living > 7 && Math.random() < 0.011 + late * 0.03 - q.lvl * 0.0015 && !q.cast) g.perish(q, pick(WAYS));
}
export const mkGoal = (p: { x: number; z: number }) => ({ kind: 'roam' as const, x: p.x, z: p.z }); void V;
