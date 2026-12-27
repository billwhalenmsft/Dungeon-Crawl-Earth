import voice from '../assets/voice.json';
import { clamp, pick, rand } from './math';

type VoiceKey = keyof typeof voice; const V = voice as Record<string, { who: string; text: string; dur: number; mp3: string }>;
export const lineText = (k: string) => V[k]?.text ?? '';
interface Say { k: string; pri: number }
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** All sound is synthesised here, except the two recorded voices. */
export class Audio {
  ctx!: AudioContext; private master!: GainNode; private sfx!: GainNode; private mus!: GainNode; private vox!: GainNode; private duck!: GainNode; private verb!: ConvolverNode; private noise!: AudioBuffer; private lp!: BiquadFilterNode;
  private bufs = new Map<string, AudioBuffer>(); private queue: Say[] = []; private cur: { src: AudioBufferSourceNode; pri: number; end: number } | null = null; onLine: (who: string, text: string, dur: number) => void = () => {}; private last = new Map<string, number>();
  ear = { x: 0, y: 0, z: 0, yaw: 0 }; vol = { master: 0.9, music: 0.7, voice: 1 }; ok = false;
  start() {
    if (this.ok) { void this.ctx.resume(); return; } const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!A) return; const c = (this.ctx = new A()); this.ok = true; void c.resume();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.18; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.master = c.createGain(); this.master.gain.value = this.vol.master; this.master.connect(this.lp).connect(comp).connect(c.destination);
    const g = (v: number, to: AudioNode) => { const x = c.createGain(); x.gain.value = v; x.connect(to); return x; }; this.sfx = g(0.85, this.master); this.duck = g(1, this.master); this.mus = g(this.vol.music * 1.6, this.duck); this.vox = g(1.15, this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); { const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const ir = c.createBuffer(2, c.sampleRate * 1.9, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; y += (Math.random() * 2 - 1 - y) * (0.75 - t * 0.6); d[i] = y * (1 - t) ** 3.2; } } this.verb = c.createConvolver(); this.verb.buffer = ir; this.verb.connect(g(0.55, this.master)); this.sfx.connect(g(0.2, this.verb));
    for (const k of Object.keys(V)) { const b = atob(V[k].mp3), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); c.decodeAudioData(u.buffer).then((x) => this.bufs.set(k, x)).catch(() => {}); }
    this.nextT = c.currentTime + 0.1; setInterval(() => this.sched(), 40);
  }
  setVol(k: keyof Audio['vol'], v: number) { this.vol[k] = v; if (!this.ok) return; const t = this.ctx.currentTime; (k === 'master' ? this.master : k === 'music' ? this.mus : this.vox).gain.setTargetAtTime(k === 'voice' ? v * 1.15 : k === 'music' ? v * 1.6 : v, t, 0.03); }
  muffle(on: number) { if (this.ok) this.lp.frequency.setTargetAtTime(20000 * (1 - on) ** 2 + 420, this.ctx.currentTime, 0.12); }
  // ------------------------------------------------------------------ voices
  say(k: string, pri = 1, cool = 0) { if (!this.ok || !V[k]) return; const now = performance.now() / 1000; if (cool && now - (this.last.get(k) ?? -999) < cool) return; this.last.set(k, now); if (this.cur && pri > this.cur.pri + 1) { try { this.cur.src.stop(); } catch { /* finished */ } this.cur = null; this.queue.length = 0; } if (pri <= 1 && (this.cur || this.queue.length)) return; if (this.queue.length < 3) this.queue.push({ k, pri }); }
  hush() { this.queue.length = 0; if (this.cur) { try { this.cur.src.stop(); } catch { /* finished */ } this.cur = null; } }
  get talking() { return !!this.cur || this.queue.length > 0; }
  boss = false;
  private talk() {
    const c = this.ctx, t = c.currentTime; if (this.cur) { if (t < this.cur.end + 0.12) return; this.cur = null; } const q = this.queue.shift(); if (!q) { this.duck.gain.setTargetAtTime(1, t, 0.35); return; } const b = this.bufs.get(q.k), v = V[q.k]; if (!b) return; this.duck.gain.setTargetAtTime(0.42, t, 0.08);
    const s = c.createBufferSource(); s.buffer = b; const out = c.createGain(); out.gain.value = v.who === 'lift' ? 0.85 : 1.05; out.connect(this.vox); const wet = c.createGain(); wet.gain.value = v.who === 'lift' ? 0.12 : this.boss ? 0.55 : 0.3; out.connect(wet).connect(this.verb);
    if (v.who === 'concierge' && !this.boss) { const h = c.createBiquadFilter(), l = c.createBiquadFilter(), p = c.createBiquadFilter(), w = c.createWaveShaper(); h.type = 'highpass'; h.frequency.value = 260; l.type = 'lowpass'; l.frequency.value = 4300; p.type = 'peaking'; p.frequency.value = 1700; p.gain.value = 5; const cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 128 - 1) * 1.8) / 1.05; w.curve = cv; s.connect(h).connect(l).connect(p).connect(w).connect(out); }
    else if (v.who === 'concierge') { s.playbackRate.value = 0.88; const lo = c.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 220; lo.gain.value = 7; s.connect(lo).connect(out); } else s.connect(out);
    s.start(); const d = b.duration / s.playbackRate.value; this.cur = { src: s, pri: q.pri, end: t + d }; this.onLine(v.who, v.text, d);
  }
  // ------------------------------------------------------------------ building blocks
  private out(g: number, at?: { x: number; y?: number; z: number }) { const c = this.ctx, n = c.createGain(); let k = g, pan = 0; if (at) { const dx = at.x - this.ear.x, dz = at.z - this.ear.z, d = Math.hypot(dx, dz); k *= 1 / (1 + (d / 9) ** 1.6); const rx = Math.cos(this.ear.yaw), rz = -Math.sin(this.ear.yaw); pan = d > 0.5 ? clamp((dx * rx + dz * rz) / d, -1, 1) * 0.75 : 0; } n.gain.value = k; if (pan) { const p = c.createStereoPanner(); p.pan.value = pan; n.connect(p).connect(this.sfx); } else n.connect(this.sfx); return n; }
  private env(p: AudioParam, t: number, a: number, pk: number, d: number) { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(pk, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); }
  private nz(o: AudioNode, t: number, f0: number, f1: number, d: number, g: number, type: BiquadFilterType = 'lowpass', q = 0.8, a = 0.001) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d); this.env(e.gain, t, a, g, d); s.connect(f).connect(e).connect(o); s.start(t, Math.random()); s.stop(t + a + d + 0.05); }
  private tn(o: AudioNode, t: number, f0: number, f1: number, d: number, g: number, type: OscillatorType = 'sine', a = 0.001) { const c = this.ctx, s = c.createOscillator(), e = c.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + d); this.env(e.gain, t, a, g, d); s.connect(e).connect(o); s.start(t); s.stop(t + a + d + 0.05); }
  play(k: string, at?: { x: number; y?: number; z: number }, g = 1) {
    if (!this.ok) return; const t = this.ctx.currentTime, o = this.out(g, at), r = rand(0.94, 1.06), N = this.nz.bind(this, o), T = this.tn.bind(this, o);
    switch (k) {
      case 'rivet': N(t, 7000 * r, 500, 0.075, 0.6); T(t, 210 * r, 52, 0.1, 0.75, 'triangle'); N(t, 2600, 1800, 0.03, 0.4, 'bandpass', 3); T(t + 0.012, 1900 * r, 1100, 0.05, 0.1, 'square'); N(t + 0.03, 5200, 2400, 0.12, 0.09, 'highpass'); break;
      case 'magnum': N(t, 5200, 130, 0.42, 1.15); T(t, 150 * r, 28, 0.38, 1.25); T(t, 620, 90, 0.07, 0.5, 'square'); N(t + 0.02, 9000, 3000, 0.5, 0.2, 'highpass'); N(t + 0.28, 2600, 1500, 0.04, 0.25, 'bandpass', 4); N(t + 0.4, 1500, 2600, 0.04, 0.3, 'bandpass', 4); break;
      case 'arc': N(t, 3800 * r, 1800, 0.09, 0.22, 'bandpass', 2); T(t, 110 * r, 96, 0.1, 0.22, 'sawtooth'); if (Math.random() < 0.5) N(t, 9000, 6000, 0.02, 0.35, 'highpass'); break;
      case 'empty': N(t, 3000, 2000, 0.03, 0.3, 'bandpass', 5); break;
      case 'reload': N(t, 1700, 900, 0.05, 0.35, 'bandpass', 5); N(t + 0.24, 2600, 1500, 0.04, 0.35, 'bandpass', 5); T(t + 0.42, 520, 700, 0.06, 0.16, 'square'); N(t + 0.42, 3600, 1600, 0.06, 0.4, 'bandpass', 3); break;
      case 'hit': T(t, 2300 * r, 1500, 0.045, 0.2, 'triangle'); N(t, 5200, 3000, 0.03, 0.22, 'bandpass', 2); break; case 'crit': T(t, 3100 * r, 2500, 0.09, 0.24, 'triangle'); T(t, 4700 * r, 4100, 0.07, 0.1); break;
      case 'shatter': for (let i = 0; i < 8; i++) T(t + rand(0.13), rand(1700, 5200), rand(1500, 4200), rand(0.05, 0.22), 0.1, 'triangle'); N(t, 6500, 1700, 0.2, 0.42, 'highpass', 0.6); N(t, 900, 160, 0.13, 0.55); break;
      case 'cloth': N(t, 1400, 260, 0.32, 0.6, 'bandpass', 0.8); T(t, 700, 190, 0.4, 0.14); break; case 'crash': N(t, 2400, 90, 0.6, 1); for (let i = 0; i < 7; i++) N(t + rand(0.4), rand(500, 2600), 220, 0.09, 0.4, 'bandpass', 2.4); T(t, 100, 30, 0.45, 1); break;
      case 'boom': N(t, 3400, 55, 0.95, 1.35); T(t, 105, 22, 0.75, 1.5); N(t, 9000, 1600, 0.12, 0.5, 'highpass'); break;
      case 'slam': T(t, 88, 24, 0.55, 1.4); N(t, 900, 60, 0.45, 0.9); break; case 'hurt': T(t, 190, 72, 0.2, 0.6, 'sawtooth'); N(t, 1300, 240, 0.17, 0.5); break;
      case 'jump': N(t, 500, 1100, 0.1, 0.14, 'bandpass', 1.2, 0.02); break; case 'jump2': N(t, 900, 3000, 0.16, 0.22, 'bandpass', 1.5, 0.02); T(t, 330, 620, 0.12, 0.08); break; case 'land': N(t, 420, 90, 0.1, 0.4); T(t, 95, 48, 0.09, 0.35); break;
      case 'dash': N(t, 700, 4600, 0.2, 0.42, 'bandpass', 1.1, 0.02); T(t, 140, 60, 0.18, 0.3); break; case 'step': N(t, rand(700, 1000), 280, 0.05, 0.13); T(t, 120 * r, 64, 0.04, 0.11); break;
      case 'swing': N(t, 700, 2700, 0.14, 0.4, 'bandpass', 1.3, 0.03); break; case 'clang': T(t, 780 * r, 760, 0.34, 0.24, 'triangle'); T(t, 1967 * r, 1940, 0.24, 0.16); T(t, 3111 * r, 3080, 0.16, 0.1); N(t, 2200, 340, 0.08, 0.7); T(t, 130, 50, 0.12, 0.7); break;
      case 'parry': T(t, 1318, 1318, 0.7, 0.26); T(t, 1975, 1975, 0.6, 0.2); T(t, 2637, 2637, 0.5, 0.12); N(t, 8000, 3000, 0.1, 0.5, 'highpass'); T(t, 200, 60, 0.12, 0.6); break;
      case 'bell': for (const [f, a, d] of [[1174, 0.34, 1.7], [2356, 0.2, 1.1], [3530, 0.12, 0.7], [4980, 0.06, 0.4]]) T(t, f, f * 0.998, d, a); break;
      case 'ding': T(t, 880, 880, 0.9, 0.22); T(t + 0.17, 698, 698, 1.1, 0.22); break; case 'gate': N(t, 340, 210, 0.75, 0.5, 'bandpass', 1.4, 0.05); for (let i = 0; i < 7; i++) N(t + i * 0.09, 1900, 900, 0.03, 0.17, 'bandpass', 5); T(t + 0.7, 100, 44, 0.16, 0.6); break; case 'lock': N(t, 1300, 480, 0.06, 0.65, 'bandpass', 3); T(t, 150, 58, 0.15, 0.7); break;
      case 'orb': T(t, 540 * r, 1250, 0.18, 0.16); T(t, 813 * r, 1800, 0.14, 0.07, 'triangle'); break; case 'tell': T(t, 1500, 2100, 0.12, 0.12, 'triangle'); break; case 'spawn': T(t, 1046, 1046, 0.3, 0.09); T(t + 0.06, 1568, 1568, 0.35, 0.07); N(t, 300, 1700, 0.35, 0.2, 'bandpass', 1, 0.1); break; case 'skitter': for (let i = 0; i < 4; i++) N(t + i * 0.035, 4200, 2800, 0.012, 0.13, 'bandpass', 6); break; case 'fuse': N(t, 3000, 6500, 0.4, 0.25, 'bandpass', 3, 0.05); T(t, 420, 1500, 0.4, 0.16, 'square'); break;
      case 'mint': [659, 784, 1046].forEach((f, i) => T(t + i * 0.05, f, f, 0.2, 0.14)); break; case 'ammo': N(t, 1900, 1100, 0.05, 0.36, 'bandpass', 4); T(t + 0.05, 660, 880, 0.1, 0.12, 'square'); break; case 'coin': T(t, 1760 * r, 1760, 0.1, 0.07, 'triangle'); T(t + 0.045, 2637 * r, 2637, 0.16, 0.07, 'triangle'); break; case 'weapon': [262, 330, 392, 523, 784].forEach((f, i) => { T(t + i * 0.07, f, f, 0.5, 0.17, 'sawtooth'); }); T(t, 65, 65, 0.8, 0.5); break;
      case 'ui': T(t, 880, 940, 0.05, 0.1, 'triangle'); break; case 'pick': [523, 659, 784, 1046].forEach((f, i) => T(t + i * 0.06, f, f, 0.45, 0.15, 'triangle')); break; case 'rank': [784, 988, 1175].forEach((f, i) => T(t + i * 0.045, f, f, 0.22, 0.1, 'square')); break;
      case 'applause': for (let i = 0; i < 90; i++) N(t + Math.random() ** 0.7 * 2.2, rand(900, 2300), 700, 0.018, 0.12 * (1 - i / 160), 'bandpass', 1.4); break; case 'lift': N(t, 90, 140, 4.6, 0.7, 'lowpass', 2, 0.6); T(t, 46, 58, 4.4, 0.42, 'sawtooth', 0.7); for (let i = 0; i < 9; i++) N(t + 0.5 + i * 0.44, 1300, 480, 0.05, 0.14, 'bandpass', 4); break; case 'drop': N(t, 300, 2600, 1.2, 0.8, 'bandpass', 0.7, 0.3); T(t, 260, 40, 1.2, 0.5, 'sawtooth'); break; case 'die': T(t, 220, 40, 1.6, 0.6, 'sawtooth'); N(t, 1200, 60, 1.3, 0.6); break;
    }
  }
  // ------------------------------------------------------------------ the house band
  heat = 0; key = 0; waltz = false; playing = false; private h = 0; private nextT = 0; private step = 0; private mot: number[] = [];
  private inst(t: number, m: number, d: number, g: number, kind: 'bass' | 'vibe' | 'brass' | 'horn' | 'fuzz') {
    const c = this.ctx, f = mtof(m + this.key), e = c.createGain(); e.connect(this.mus); const os = (type: OscillatorType, fr: number, gg: number, to: AudioNode = e, det = 0) => { const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = fr; o.detune.value = det; a.gain.value = gg; o.connect(a).connect(to); o.start(t); o.stop(t + d + 0.35); return o; }; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.connect(e);
    if (kind === 'bass') { this.env(e.gain, t, 0.006, g, d + 0.12); lp.frequency.setValueAtTime(1100, t); lp.frequency.exponentialRampToValueAtTime(240, t + 0.18); os('triangle', f, 1, lp); os('sawtooth', f, 0.24, lp); }
    else if (kind === 'fuzz') { this.env(e.gain, t, 0.004, g, d); lp.Q.value = 6; lp.frequency.setValueAtTime(1900, t); lp.frequency.exponentialRampToValueAtTime(210, t + d); os('sawtooth', f, 0.6, lp, -9); os('sawtooth', f, 0.6, lp, 9); os('square', f / 2, 0.5, lp); }
    else if (kind === 'vibe') { this.env(e.gain, t, 0.003, g, d + 0.5); os('sine', f, 1); os('sine', f * 4, 0.16); os('sine', f * 10, 0.03); }
    else { this.env(e.gain, t, kind === 'horn' ? 0.03 : 0.012, g, d); lp.Q.value = 1.6; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(kind === 'horn' ? 1700 : 3000, t + 0.06); lp.frequency.linearRampToValueAtTime(700, t + d); const o = os('sawtooth', f, 0.55, lp, -6); os('sawtooth', f, 0.55, lp, 7); if (kind === 'horn') { const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 5.6; vg.gain.value = f * 0.011; v.connect(vg).connect(o.frequency); v.start(t); v.stop(t + d + 0.3); } }
  }
  private drum(t: number, k: 'kick' | 'snare' | 'hat' | 'ride' | 'brush', g: number) { const o = this.ctx.createGain(); o.gain.value = 1; o.connect(this.mus); if (k === 'kick') { this.tn(o, t, 150, 42, 0.19, g); this.nz(o, t, 3000, 800, 0.012, g * 0.3); } else if (k === 'snare') { this.nz(o, t, 5200, 1700, 0.13, g * 0.7, 'bandpass', 0.6); this.tn(o, t, 235, 150, 0.08, g * 0.5, 'triangle'); } else if (k === 'hat') this.nz(o, t, 9500, 8000, 0.032, g, 'highpass'); else if (k === 'ride') { this.nz(o, t, 7200, 6400, 0.17, g, 'bandpass', 1.7); this.tn(o, t, 5100, 5080, 0.12, g * 0.13); } else this.nz(o, t, 3300, 2000, 0.13, g, 'bandpass', 0.7, 0.03); }
  private sched() {
    this.talk(); const c = this.ctx; if (!this.playing) { this.nextT = c.currentTime + 0.1; this.step = 0; return; } this.h += (this.heat - this.h) * 0.05; const H = this.h;
    const bpm = this.waltz ? 176 + H * 12 : 128, spb = 60 / bpm; while (this.nextT < c.currentTime + 0.16) {
      const t = this.nextT + 0.02, s = this.step, meter = this.waltz ? 3 : 4, beat = Math.floor(s / 2) % meter, off = s % 2 === 1, bar = Math.floor(s / (2 * meter)), sw = off ? spb * 0.17 : 0, T = t + sw;
      const prog = this.waltz ? [[36, 3], [36, 3], [41, 3], [43, 4], [44, 4], [41, 3], [43, 4], [43, 4]] : [[36, 3], [36, 3], [41, 3], [36, 3], [44, 4], [43, 4], [36, 3], [43, 4]], [rt, th] = prog[bar % 8], nx = prog[(bar + 1) % 8][0], ch = [rt + 24, rt + 24 + th, rt + 31, rt + 34];
      if (bar % 4 === 0 && s % (2 * meter) === 0) { const sc = [60, 63, 65, 66, 67, 70, 72, 75]; let p = 3; this.mot = Array.from({ length: 4 * 2 * meter }, () => { if (Math.random() < 0.52) return 0; p = clamp(p + pick([-2, -1, -1, 1, 1, 2]), 0, 7); return sc[p]; }); }
      if (this.waltz) { if (!off) { if (beat === 0) { this.inst(T, rt, 0.4, 0.5, 'bass'); this.drum(T, 'kick', 0.5 + H * 0.3); if (H > 0.4) this.inst(T, rt, 0.42, 0.18 * H, 'fuzz'); } else { ch.slice(0, 3).forEach((n) => this.inst(T, n, 0.14, 0.05 + H * 0.03, 'brass')); this.drum(T, 'snare', 0.13 + H * 0.24); } this.drum(T, 'ride', 0.07); } else if (H > 0.5) this.drum(T, 'hat', 0.09); const m = this.mot[s % this.mot.length]; if (m) this.inst(T, m + (H > 0.7 ? 12 : 0), off ? 0.2 : 0.42, 0.085, 'horn'); if (H > 0.66 && !off) this.inst(T, ch[(beat * 2 + bar) % 4] + 12, 0.2, 0.05, 'vibe'); }
      else {
        if (!off) { const walk = [rt, rt + th, rt + 7, nx + (nx > rt ? -1 : 1)][beat]; this.inst(T, walk, spb * 0.72, 0.5 - H * 0.12, 'bass'); this.drum(T, 'ride', 0.085); if (beat % 2) this.drum(T, H > 0.3 ? 'snare' : 'brush', H > 0.3 ? 0.36 * H + 0.08 : 0.12); if (H > 0.25) this.drum(T, 'kick', 0.7 * H); } else if (beat % 2) this.drum(T, 'ride', 0.06);
        if (off && H > 0.35) { this.drum(T, 'hat', 0.13 * H); } if (H > 0.45) this.inst(T, rt + (off && beat % 2 ? 12 : 0), spb * 0.34, 0.2 * H, 'fuzz');
        const cc = s % 16; if (H > 0.3 && (cc === 0 || cc === 3 || cc === 11)) ch.forEach((n) => this.inst(T, n, 0.15, 0.052 * H, 'brass')); if (H < 0.6 && (cc === 3 || cc === 8 || cc === 13)) ch.forEach((n, i) => this.inst(T + i * 0.014, n + 12, 0.5, 0.045 * (1 - H), 'vibe')); const m = this.mot[s % this.mot.length]; if (m && bar % 8 >= (H > 0.5 ? 0 : 4)) this.inst(T, m + (H > 0.75 ? 12 : 0), off ? 0.16 : 0.32, 0.05 + H * 0.04, 'horn');
      }
      this.nextT += spb / 2; this.step++;
    }
  }
}
export type { VoiceKey };
