import * as THREE from 'three';
import { uni, uber } from '../engine/materials';
import { angDiff, clamp, damp } from '../engine/math';
import { ARMS, CRAFT, craftNeed, jobOf, score, type CraftId, type Item, type Job, type Klass, type Mod, type Mods, type Perk, type SkillId, type Slot } from './data';
import { Trail } from './fx';
import type { Foe } from './foes';
import type { Game } from './game';
import { Body, weaponGeo, type Look, type WeaponKind } from './human';

const V = THREE.Vector3;
export type Temper = 'kind' | 'wary' | 'greedy' | 'cruel' | 'timid';
export interface Goal { kind: 'roam' | 'crate' | 'flee' | 'fight' | 'follow' | 'rest' | 'help'; x: number; z: number; ref?: unknown }
const ZERO = (): Record<Mod, number> => ({ dmg: 0, heavy: 0, shot: 0, crit: 0, hp: 0, regen: 0, speed: 0, stam: 0, luck: 0, bid: 0, heal: 0, haggle: 0, armor: 0, thorns: 0, burn: 0, shock: 0, leech: 0, cool: 0, team: 0, xp: 0, dodge: 0, stun: 0, charm: 0 });

/** Anyone with a number on: the player, companions and rivals share one rule book. */
export class Person {
  p = new V(); v = new V(); yaw = 0; body: Body; name: string; first: string; voice: string; lot: number; job: Job; klass: Klass | null = null; pocket: string | null = null; perks: Perk[] = [];
  lvl = 1; xp = 0; max = 100; hp = 100; stam = 100; smax = 100; coins = 0; scrap = 0; snacks = 1; price = 10; kills = 0;
  kit: Record<Slot, Item | null> = { melee: null, ranged: null, body: null, charm: null }; bag: Item[] = []; craft = {} as Record<CraftId, { l: number; n: number }>; M = ZERO();
  alive = true; down = 0; downs = 0; ground = true; inv = 0; shield = 0; mist = 0; quick = 0; reflect = 0; mark = 0; halo = 0; burn = 0; stun = 0; sprint = false; dodgeT = 0; dodgeV = new V(); cdMelee = 0; cdShot = 0; combo = 0; comboT = 0; regenWait = 0;
  cds: number[] = [0, 0, 0]; swingHit: { t: number; heavy: boolean; mul: number } | null = null; private weapon: THREE.Mesh; private gun: THREE.Mesh; trail: Trail; shownGun = false; private flash = 0; far = false; gold = 0;
  // -- for those the player is not
  isPlayer = false; team = false; temper: Temper = 'wary'; rel = 0; loyal = 0.5; foes = new Set<Person>(); goal: Goal | null = null; path: THREE.Vector3[] = []; pi = 0; think = 0; tgt: Foe | Person | null = null; side = 1; stuck = 0; cast: string | null = null; met = false; robbed = false; help = 0; abs = 5; reviveBy = 0; betrayed = false; pal: Person | null = null; killer = '';
  constructor(public game: Game, o: { name: string; look: Look; voice: string; lot: number }) {
    this.name = o.name; this.first = o.name.split(' ')[0]; this.voice = o.voice; this.lot = o.lot; this.job = jobOf(o.look.job); for (const k in CRAFT) this.craft[k as CraftId] = { l: 0, n: 0 };
    this.body = new Body(o.look); this.weapon = new THREE.Mesh(undefined, uber()); this.gun = new THREE.Mesh(undefined, this.weapon.material as THREE.Material); this.weapon.castShadow = this.gun.castShadow = true; this.body.rig.b.handR.add(this.weapon, this.gun); this.trail = new Trail(game.stage, 0xffe0a0); game.stage.add(this.body.g); this.recalc(); this.hp = this.max;
  }
  skills(): SkillId[] { return [this.job.skill, ...(this.klass?.skills ?? [])]; }
  recalc() {
    const M = (this.M = ZERO()), add = (m: Mods | undefined, k = 1) => { for (const x in m) M[x as Mod] += (m[x as Mod] ?? 0) * k; }; add(this.job.mods); add(this.klass?.mods); for (const p of this.perks) add(p.mods); for (const s in this.kit) { const i = this.kit[s as Slot]; if (i) add(i.mods, 1 + i.up * 0.1); } for (const k in CRAFT) { const [, m, v] = CRAFT[k as CraftId]; M[m] += v * this.craft[k as CraftId].l; } if (this.game.pocketMods && this.isPlayer) add(this.game.pocketMods);
    M.armor = Math.min(0.6, M.armor); M.cool = Math.min(0.5, M.cool); M.dodge = Math.min(0.6, M.dodge); M.haggle = Math.min(0.5, M.haggle); const f = this.hp / this.max; this.max = Math.round(100 + (this.lvl - 1) * 10 + M.hp); this.smax = 100 + M.stam; if (this.hp > 0) this.hp = clamp(f, 0.01, 1) * this.max; this.dress();
  }
  /** Show what is being carried. */
  dress() { const m = this.kit.melee, r = this.kit.ranged; const g = m && weaponGeo(m.kind as WeaponKind, m.hue); this.weapon.visible = !!g && !this.shownGun; if (g) this.weapon.geometry = g; const h = r && weaponGeo(r.kind as WeaponKind, r.hue); this.gun.visible = !!h && this.shownGun; if (h) this.gun.geometry = h; this.body.armed = !!g || !!h; const rar = m?.rar ?? 0; this.trail.color(rar > 3 ? 0xffb040 : rar > 2 ? 0xc080ff : rar > 1 ? 0x80c8ff : 0xffe8c0); }
  gunOut(on: boolean) { if (on !== this.shownGun) { this.shownGun = on; this.dress(); } }
  arm() { return ARMS[this.kit.melee?.kind ?? 'fists']; }
  pow() { const k = this.kit.melee; return (k ? k.pow * (1 + k.up * 0.12) : 7 + this.lvl) * (1 + this.M.dmg + (this.mist > 0 ? 0.4 : 0)); }
  gpow() { const k = this.kit.ranged; return k ? k.pow * (1 + k.up * 0.12) * (1 + this.M.shot + (this.mist > 0 ? 0.4 : 0)) : 0; }
  /** Rough strength, used by rivals to decide who to be polite to. */
  might() { return this.lvl * 14 + score(this.kit.melee) * 0.5 + score(this.kit.ranged) * 0.3 + score(this.kit.body) * 0.5 + this.hp * 0.2; }
  need() { return Math.round(75 * 1.36 ** (this.lvl - 1)); }
  fwd(o = new V()) { return o.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  chest(o = new V()) { return o.set(this.p.x, this.p.y + (this.down > 0 ? 0.6 : 1.15) * this.body.tall, this.p.z); }
  head(o = new V()) { return o.set(this.p.x, this.p.y + 1.62 * this.body.tall, this.p.z); }
  practise(k: CraftId, n = 1) { const c = this.craft[k]; c.n += n; if (c.n >= craftNeed(c.l)) { c.n = 0; c.l++; this.recalc(); if (this.isPlayer) this.game.crafted(k, c.l); } }
  equip(i: Item) { const old = this.kit[i.slot], j = this.bag.indexOf(i); if (j >= 0) this.bag.splice(j, 1); if (old) this.bag.push(old); this.kit[i.slot] = i; if (i.slot === 'melee') this.gunOut(false); this.recalc(); this.dress(); return old; }
  heal(n: number, by: Person = this) { if (!this.alive) return 0; const h = Math.min(this.max - this.hp, n * (1 + by.M.heal)); this.hp += h; return h; }
  hurtFlash(k = 1) { this.flash = k; }
  // ---------------------------------------------------------------- moving
  /** Steer toward a wish velocity, obey the ground. */
  move(dt: number, wx: number, wz: number, acc = 12) {
    const g = this.game.world, P = this.p, v = this.v; if (this.dodgeT > 0) { this.dodgeT -= dt; v.x = this.dodgeV.x; v.z = this.dodgeV.z; if (this.dodgeT <= 0) { v.x *= 0.45; v.z *= 0.45; } } else { const k = this.ground ? acc : acc * 0.28; v.x = damp(v.x, wx, k, dt); v.z = damp(v.z, wz, k, dt); }
    v.y -= 21 * dt; P.x += v.x * dt; P.z += v.z * dt; g.resolve(P, 0.36, 1.7, this.ground ? 0.5 : 0.28); P.y += v.y * dt; const f = g.floor(P.x, P.z, P.y, this.ground ? 0.55 : 0.2 + Math.max(0, -v.y * dt)); const was = this.ground, vy = v.y; if (P.y <= f + (was && v.y <= 0 ? 0.42 : 0.001)) { if (was && v.y <= 0) P.y = damp(P.y, f, 26, dt); if (P.y < f || !was) P.y = f; this.ground = true; if (!was) this.land(vy); v.y = 0; } else this.ground = false;
  }
  private land(vy: number) { const G = this.game; if (vy < -5) { G.fx.puff(this.p, 4, 0.35); if (this.isPlayer) G.audio.play('land', this.p); } if (vy < -17) G.hurt(this, (-vy - 17) * 7, null, 'gravity'); }
  dodge(dx: number, dz: number) { const l = Math.hypot(dx, dz); if (l < 0.1) { dx = -Math.sin(this.yaw); dz = -Math.cos(this.yaw); } else { dx /= l; dz /= l; } this.dodgeT = 0.42; this.inv = Math.max(this.inv, 0.34); this.dodgeV.set(dx * 8.6 * (1 + this.M.speed), 0, dz * 8.6 * (1 + this.M.speed)); this.yaw = Math.atan2(dx, dz); this.body.play('dodge', 0.5); this.swingHit = null; this.game.audio.play('roll', this.p, 0.7); this.game.fx.puff(this.p, 3, 0.3); }
  // ---------------------------------------------------------------- fighting
  busy() { return this.stun > 0 || this.down > 0 || this.dodgeT > 0 || ['cast', 'slam', 'throw', 'eat'].includes(this.body.act); }
  swing(heavy: boolean, aim: Foe | Person | null) {
    const a = this.arm(), cost = a.stam * (heavy ? 1.9 : 1); if (this.cdMelee > 0 || this.busy() || (this.isPlayer && this.stam < 4)) return false; this.gunOut(false); this.stam = Math.max(0, this.stam - cost); const r = a.rate * (this.quick > 0 ? 1.25 : 1) * (this.mist > 0 ? 1.15 : 1); this.combo = heavy ? 0 : this.comboT > 0 ? (this.combo + 1) % 3 : 0; const dur = (heavy ? 0.82 : this.combo === 2 ? 0.62 : 0.46) / r; this.body.play(heavy ? 'heavy' : (['l1', 'l2', 'l3'] as const)[this.combo], dur * 1.15); this.cdMelee = dur * (heavy ? 1 : 0.86); this.comboT = dur + 0.45; this.swingHit = { t: dur * (heavy ? 0.5 : 0.42), heavy, mul: heavy ? 2.4 * (1 + this.M.heavy) : [1, 1.05, 1.5][this.combo] };
    if (aim) { const dx = aim.p.x - this.p.x, dz = aim.p.z - this.p.z, d = Math.hypot(dx, dz) - ('r' in aim ? aim.r : 0.4); this.yaw = Math.atan2(dx, dz); const lunge = clamp((d - a.reach * 0.55) * 5, 0, heavy ? 9 : 7); this.v.x = Math.sin(this.yaw) * lunge; this.v.z = Math.cos(this.yaw) * lunge; } this.game.audio.play(heavy ? 'heavyswing' : 'swing', this.p, 0.8); return true;
  }
  shoot(at: THREE.Vector3, spread = 0) {
    const i = this.kit.ranged; if (!i || this.cdShot > 0 || this.busy()) return false; this.gunOut(true); const a = ARMS[i.kind]; this.cdShot = 1 / (a.rate * (this.quick > 0 ? 1.25 : 1)); const from = this.chest(); from.y += 0.25; from.addScaledVector(this.fwd(), 0.7); const d = at.clone().sub(from).normalize(); d.x += (Math.random() - 0.5) * spread; d.y += (Math.random() - 0.5) * spread; d.z += (Math.random() - 0.5) * spread; d.normalize(); this.body.play('shoot', Math.min(0.32, this.cdShot * 0.9)); this.game.fire(this, i.kind, from, d, this.gpow()); return true;
  }
  tick(dt: number, wx: number, wz: number) {
    const B = this.body, G = this.game; for (const k of ['cdMelee', 'cdShot', 'comboT', 'inv', 'mist', 'quick', 'reflect', 'mark', 'halo', 'stun', 'gold', 'regenWait'] as const) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt); for (let i = 0; i < 3; i++) this.cds[i] = Math.max(0, this.cds[i] - dt); if (this.shield > 0) this.shield = Math.max(0, this.shield - dt * 2.5);
    if (this.burn > 0) { this.burn -= dt; if (Math.random() < dt * 14) G.fx.add(this.chest().add(new V(Math.random() - 0.5, Math.random() - 0.6, Math.random() - 0.5).multiplyScalar(0.6)), new V(0, 1.6, 0), { c: 0xff7a20, i: 4, life: 0.4, w0: 0.22, soft: 1 }); G.hurt(this, dt * 4, null, 'fire', true); }
    if (this.down > 0 || this.stun > 0) wx = wz = 0; if (this.swingHit) { wx *= 0.25; wz *= 0.25; } this.move(dt, wx, wz, this.swingHit ? 7 : 12); if (this.regenWait <= 0) this.hp = Math.min(this.max, this.hp + this.M.regen * dt * (this.down > 0 ? 0 : 1)); this.stam = Math.min(this.smax, this.stam + (this.sprint ? 0 : this.cdMelee > 0 ? 8 : 30) * dt);
    if (this.swingHit && (this.swingHit.t -= dt) <= 0) { const s = this.swingHit; this.swingHit = null; if (this.stun <= 0 && this.down <= 0) G.melee(this, s.heavy, s.mul); }
    const f = this.fwd(), fx = this.v.x * f.x + this.v.z * f.z, sx = this.v.x * f.z - this.v.z * f.x, sp = Math.hypot(this.v.x, this.v.z); B.update(dt, sp, fx, sx, this.ground, this.v.y); B.g.position.copy(this.p); B.g.rotation.y = this.yaw; this.pose(dt);
  }
  /** Trail, flash, and everything that only matters if somebody can see it. */
  pose(dt: number) { this.flash = Math.max(0, this.flash - dt * 6); const u = uni(this.body.rig.mat); u.uFlash.value.setRGB(this.flash * 0.9, this.flash * 0.5, this.flash * 0.4); if (this.mist > 0) u.uFlash.value.r += 0.25; if (this.gold > 0) u.uFlash.value.add(new THREE.Color(0.3, 0.2, 0.02)); const sw = this.body.act; if (this.weapon.visible && (sw === 'l1' || sw === 'l2' || sw === 'l3' || sw === 'heavy' || sw === 'slam')) { const u2 = this.body.t / this.body.dur; if (u2 > 0.24 && u2 < 0.66) { this.body.g.updateMatrixWorld(true); const L = this.kit.melee?.kind === 'umbrella' || this.kit.melee?.kind === 'pan' ? 0.62 : 1.0; this.trail.push(this.weapon.localToWorld(new V(0, -0.075, 0.3 * L)), this.weapon.localToWorld(new V(0, -0.075, L))); } } this.trail.update(dt); }
  face(x: number, z: number, k: number, dt: number) { this.yaw += angDiff(this.yaw, Math.atan2(x - this.p.x, z - this.p.z)) * (1 - Math.exp(-k * dt)); }
  dispose() { this.game.stage.remove(this.body.g, this.trail.mesh); this.body.dispose(); }
}
