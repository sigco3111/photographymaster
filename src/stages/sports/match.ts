/**
 * The match. A deterministic simulation in two layers:
 *  - a play director writes short scripts (build-up + set play + restart) as ball touches, movement anchors and body acts on one clock;
 *  - everybody without a job in the script is steered by an off-ball positioning model (formation, block shift, pressing, separation).
 * Root positions are solved backwards from the contact point, so boot, forehead or gloves meet the ball at the documented phase of the clip.
 */
import * as THREE from 'three';
import { CLIPS, createHuman, type ClipName, type Expression, type HairStyle, type Human } from '../../kits/human';
import { lodHuman } from './proxy'; import type { ScanName } from '../../kits/human'; import type { Rng } from '../../core/rng';
import { AWAY, BALL_R, clamp, GOAL_H, GOAL_W, HL, HOME, HW, lerp, LINE_X, LINE_Z, NET_D, ss, v2yaw } from './layout';
import { despair, focusFace, holdBall, kneeSlide, mirror, NP, strike, strikeW, throwIn, wheelAway, type Pose, type PoseFn } from './poses'; import { sheet, STRIPS } from './kitwear';

export type Role = 'GK' | 'LB' | 'CB1' | 'CB2' | 'RB' | 'DM' | 'CM1' | 'CM2' | 'LW' | 'RW' | 'ST';
const ROLES: Role[] = ['GK', 'LB', 'CB1', 'CB2', 'RB', 'DM', 'CM1', 'CM2', 'LW', 'RW', 'ST'];
/** 4-3-3 in the team's own frame: u toward the opponent, v to the right of the attack */
const SLOT: Record<Role, [number, number]> = { GK: [-49, 0], LB: [-27, -23], CB1: [-33, -7.5], CB2: [-33, 7.5], RB: [-27, 23], DM: [-19, 0], CM1: [-9, -11], CM2: [-7, 12], LW: [9, -25], RW: [9, 25], ST: [15, 1] };
const NUM: Record<Role, number> = { GK: 1, LB: 3, CB1: 4, CB2: 5, RB: 2, DM: 6, CM1: 8, CM2: 10, LW: 11, RW: 7, ST: 9 };
const NAMES = [['OSSEL', 'BRANDT', 'KAMARA', 'VOSS', 'TIBBE', 'ANYA', 'LORENZ', 'DAHL', 'SEKOU', 'RIVAN', 'MARLOWE'], ['HOLM', 'PETRAN', 'ADEBE', 'KRUUL', 'NIELS', 'FAROUK', 'SANTERI', 'QUILL', 'OKORO', 'LEVAN', 'DRAKE']];
interface Anchor { t: number; x: number; z: number; vx: number; vz: number; yaw?: number }
interface Act { t: number; clip: ClipName; phase: number; speed: number; end: number; fadeIn: number; fadeOut: number; /** body travel inside the clip at its end, forward/right metres */ exitF: number; exitR: number; loop?: boolean; mirror?: boolean; lift?: number; liftA?: number; liftB?: number; pose?: PoseFn; plant?: number; expr?: Expression; yaw?: number; still?: boolean }
interface Peak { name: string; t: number; sig: number; amp: number }
type Mode = 'roll' | 'air' | 'carry' | 'hold' | 'net' | 'stop';
interface Touch { t: number; x: number; y: number; z: number; mode: Mode; who?: Footballer; curve?: number; on?: () => void }
interface Ev { t: number; f: () => void }
const G = 9.81, tmp = new Float32Array(NP), v = new THREE.Vector3();
/** ball centre relative to the root at the contact phase, measured once from the rig (yaw 0, forward = -z) */
interface Calib { kick: THREE.Vector3; strike: THREE.Vector3; header: THREE.Vector3; dive: THREE.Vector3 }

export class Footballer {
  h: Human; x = 0; z = 0; vx = 0; vz = 0; yaw = 0; speed = 0; anchors: Anchor[] = []; acts: Act[] = []; act: Act | null = null; peaks: Peak[] = []; spline: { t0: number; x0: number; z0: number; vx: number; vz: number; a: Anchor } | null = null;
  plant = 1.8; lagX = 0; lagZ = 0; lagT = 9; lagD = 1; poseK = 0; pose: PoseFn | null = null; poseT = 0; mir = false; run: ClipName = 'idle'; base: PoseFn | null = null; tags: string[] = []; extra = ''; seed: number; slotU: number; slotV: number; urgency = 0; cal!: Calib; expr: Expression = 'neutral'; carrying = false; tx = 0; tz = 0; mark = 1; dir: number;
  constructor(public team: 0 | 1 | 2, public role: Role | 'REF' | 'AR1' | 'AR2', h: Human, public name: string, public num: number, seed: number, dir: number) {
    this.h = h; this.seed = seed; this.dir = dir; const s = SLOT[role as Role] ?? [0, 0]; this.slotU = s[0]; this.slotV = s[1];
    h.poseHook = (P: Pose) => { const k0 = this.poseK; if (this.pose && k0 > 0.001) { tmp.set(P); let k = k0; if (this.pose === strike) { const ph = this.h.clipPhase; strike(tmp, ph, this.plant); k *= strikeW(ph); } else this.pose(tmp, this.poseT); for (let i = 0; i < NP; i++) P[i] += (tmp[i] - P[i]) * k; } else if (this.expr === 'neutral') focusFace(P, this.poseT * 1.3 + this.seed, clamp(this.speed / 6)); if (this.mir) mirror(P); };
  }
  get scale() { return this.h.height / 1.762; }
  place(x: number, z: number, yaw: number) { this.x = x; this.z = z; this.yaw = yaw; this.vx = this.vz = 0; this.sync(0); }
  /** where the root has to be so that the ball sits at (bx,bz) at contact when facing yaw */
  rootFor(off: THREE.Vector3, bx: number, bz: number, yaw: number, mir = false): [number, number] { const lx = off.x * (mir ? -1 : 1), c = Math.cos(yaw), s = Math.sin(yaw); return [bx - (lx * c + off.z * s), bz - (-lx * s + off.z * c)]; }
  sync(lift: number) { const k = this.lagT < this.lagD ? 1 - ss(0, 1, this.lagT / this.lagD) : 0; this.h.root.position.set(this.x - this.lagX * k, lift, this.z - this.lagZ * k); this.h.root.rotation.y = this.yaw; }
  setExpr(e: Expression) { if (e !== this.expr) { this.expr = e; this.h.setExpression(e); } }
  action(t: number): { name: string; intensity: number } | null {
    let b: { name: string; intensity: number } | null = null; for (const p of this.peaks) { const i = p.amp * Math.exp(-((t - p.t) ** 2) / (2 * p.sig * p.sig)); if (i > 0.12 && (!b || i > b.intensity)) b = { name: p.name, intensity: i }; }
    if (this.speed > 4.6 && !this.act) { const i = clamp((this.speed - 4) / 3) * (this.carrying ? 0.95 : 0.55); if (!b || i > b.intensity) b = { name: this.carrying ? 'sprint' : 'run', intensity: i }; } return b;
  }
}

export type MatchEvent = 'whistle' | 'kick' | 'pass' | 'header' | 'shot' | 'goal' | 'save' | 'miss' | 'tackle' | 'corner' | 'celebrate' | 'kickoff' | 'reset';
export interface PlayInfo { name: string; team: 0 | 1; dir: number; side: number; /** moment times on the match clock */ t: Record<string, number>; actors: Record<string, Footballer> }

/** shirt, trim and shorts of the goalkeepers */
const GK = [[0x9bd42a, 0x141618, 0x141618], [0xe8641c, 0x1a1a1c, 0xe8641c]];
/** faces per squad place, never twice in one team; the hair is for the light body far away */
const FACES: ScanName[][] = [['cop2', 'striker', 'guest1', 'drummer', 'keys', 'winger', 'second', 'bestman', 'afro', 'sub', 'waiter'], ['guest2', 'winger', 'cop1', 'bestman', 'guitarist', 'sub', 'drummer', 'keys', 'striker', 'guest1', 'afro']];
const HAIR: Partial<Record<ScanName, [HairStyle, number]>> = { afro: ['afro', 0x18110d], winger: ['topknot', 0x17110d], drummer: ['buzz', 0x120e0c], striker: ['crop', 0x2a1a10], second: ['short', 0x5a3a1e], cop1: ['short', 0x4a2c18] };
export const MATCH_CAST: ScanName[] = [...new Set(FACES.flat()), 'father', 'elder', 'grandpa'];
export class Match {
  /** one print sheet per shirt */ wear: THREE.Texture[] = [];
  t = 0; players: Footballer[] = []; officials: Footballer[] = []; all: Footballer[] = []; score: [number, number] = [0, 0]; clock0 = 0;
  ball = new THREE.Vector3(0, BALL_R, 0); ballV = new THREE.Vector3(); ballQ = new THREE.Quaternion(); touches: Touch[] = []; evs: Ev[] = []; ti = 0; from = new THREE.Vector3(0, BALL_R, 0); poss: 0 | 1 = 0; attK = [0.5, 0.5]; resetting = false; info: PlayInfo | null = null; history: string[] = []; netHit: { t: number; end: number; x: number; y: number; z: number; p: number } | null = null; netV = new THREE.Vector3();
  viewer = new THREE.Vector3(0, 0, 40); onEvent: (e: MatchEvent, team: number, at: THREE.Vector3, p?: Footballer) => void = () => {}; private n = 0; private lastWing = -99; private pend: (() => void) | null = null; private endT = 0; private dead = false; private last = new THREE.Vector3(); private flags: THREE.Object3D[] = [];
  constructor(private rng: Rng, parent: THREE.Object3D, lod: 'hero' | 'mid') {
    const mk = (team: 0 | 1, role: Role, i: number) => {
      const K = team ? AWAY : HOME, gk = role === 'GK', seed = 100 + team * 40 + i * 3, hair = HAIR[FACES[team][i]] ?? ['short', 0x1c130e], print = sheet(gk ? { ...STRIPS[team], ink: '#f6f4ee' } : STRIPS[team], NUM[role], NAMES[team][i]); const h = lodHuman({ seed, sex: 'm', age: i % 3 === 1 ? 'adult' : 'young', height: gk ? 1.9 : 1.76 + ((i * 37) % 13) * 0.0115, glasses: false, beard: false, scan: FACES[team][i], kit: { body: i % 2 ? 'striker' : 'winger', shirt: gk ? GK[team][0] : K.shirt, trim: gk ? 0xf4f1ea : K.trim, shorts: gk ? GK[team][2] : K.shorts, socks: gk ? GK[team][0] : team ? 0xf4f6fa : K.shirt, design: gk ? 2 : team, print, ...(gk ? { arms: GK[team][0], gloves: 0xe9ebe6 } : {}) }, hair: { style: hair[0], color: hair[1] }, outfit: { kind: gk ? 'goalkeeper' : 'football', colors: gk ? GK[team] : [K.shirt, K.trim, K.shorts], number: NUM[role], name: NAMES[team][i], variant: i % 6, hat: 'none', bag: 'none' }, lod });
      this.wear.push(print); parent.add(h.root); const p = new Footballer(team, role, h, NAMES[team][i], NUM[role], seed, team ? -1 : 1); return p;
    };
    for (const team of [0, 1] as const) ROLES.forEach((r, i) => this.players.push(mk(team, r, i)));
    const off = (role: 'REF' | 'AR1' | 'AR2', seed: number) => { const h = lodHuman({ seed, sex: 'm', age: 'adult', scan: role === 'REF' ? 'father' : role === 'AR1' ? 'elder' : 'grandpa', kit: { body: 'striker', shirt: 0xd9e02c, trim: 0x16181c, shorts: 0x16181c, socks: 0x16181c, design: 2 }, hair: { style: role === 'AR2' ? 'bald' : 'short', color: 0x3a3430 }, outfit: { kind: 'referee', colors: [0xd9e02c, 0x16181c, 0x16181c], hat: 'none', bag: 'none' }, lod }); parent.add(h.root); const p = new Footballer(2, role, h, role, 0, seed, 1); if (role !== 'REF') { const g = new THREE.Group(), st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 8), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5 })), fl = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.3, 8, 2), new THREE.MeshStandardMaterial({ color: role === 'AR1' ? 0xff5a1f : 0xf4e022, side: THREE.DoubleSide, roughness: 0.7 })); const P = fl.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 16) * 0.025); fl.geometry.computeVertexNormals(); st.position.y = 0.24; fl.position.set(0.17, 0.4, 0); g.add(st, fl); fl.castShadow = true; h.attach(g, 'right'); this.flags.push(g); } return p; };
    this.officials.push(off('REF', 301), off('AR1', 305), off('AR2', 309)); this.all = [...this.players, ...this.officials];
    for (const p of this.all) p.cal = this.calibrate(p);
    for (const p of this.players) { const s = this.kickSlot(p); p.place(s[0], s[1], v2yaw(p.dir, 0)); } this.officials[0].place(-6, 5, -Math.PI / 2); this.officials[1].place(-8, HW + 0.7, 0); this.officials[2].place(8, -HW - 0.7, Math.PI);
    this.kickoff(0, 2.2);
  }
  private calibrate(p: Footballer): Calib { const h = p.h;
    const at = (clip: ClipName, ph: number) => { h.setClip(clip, { fade: 0, phase: ph, once: true }); h.root.position.set(0, 0, 0); h.root.rotation.y = 0; h.update(0); }; const s = h.height / 1.762; at('kick', 0.52); const k = h.footWorld('right', new THREE.Vector3()); k.z -= 0.13 * s; k.y = BALL_R; k.x -= 0.01; p.pose = strike as PoseFn; p.poseK = 1; h.update(0); const st = h.footWorld('right', new THREE.Vector3()); st.z -= 0.155 * s; st.y = BALL_R; st.x -= 0.012; p.pose = null; p.poseK = 0;
    at('header', 0.5); const a = h.headWorld(new THREE.Vector3()), f = h.facing(new THREE.Vector3()); const hd = a.clone().addScaledVector(f, 0.12 * s + BALL_R - 0.01); hd.y += 0.075 * s; at('gk_dive', 0.42); const l = h.handWorld('left', new THREE.Vector3()), r = h.handWorld('right', new THREE.Vector3()); const dv = l.add(r).multiplyScalar(0.5); dv.x += 0.10 * s; dv.z -= 0.02; h.setClip('idle', { fade: 0 }); h.update(0); return { kick: k, strike: st, header: hd, dive: dv };
  }
  team(t: number) { return this.players.slice(t * 11, t * 11 + 11); } get(t: number, r: Role) { return this.players[t * 11 + ROLES.indexOf(r)]; }
  /** wide player of team t on world side s (+1 = main stand) */ flank(t: number, s: number, kind: 'W' | 'B') { const right = s * this.get(t, 'ST').dir > 0; return this.get(t, kind === 'W' ? (right ? 'RW' : 'LW') : right ? 'RB' : 'LB'); }
  private kickSlot(p: Footballer): [number, number] { const u = Math.min(-1.2, p.slotU * 0.62 - 9 - (p.role === 'ST' ? 0 : 0)); const uu = p.role === 'GK' ? -49.5 : p.role === 'ST' ? -10.2 : u; return [p.dir * uu, p.dir * p.slotV * 0.92]; }

  // ------------------------------------------------------------------ off-ball positioning
  private slot(p: Footballer, bx: number, bz: number, att: number): [number, number] {
    const d = p.dir, bu = bx * d, bv = bz * d; if (p.role === 'GK') { const gx = -HL * d, dx = bx - gx, dz = bz, l = Math.hypot(dx, dz) || 1, out = 1.4 + 9 * clamp((l - 30) / 60); return [gx + dx / l * out, clamp(dz / l * out * (l < 30 ? 1.1 : 0.5), -3.2, 3.2)]; }
    const ua = p.slotU * 0.78 + bu * 0.56 + 6, ud = p.slotU * 0.52 + bu * 0.52 - 8.5; let u = lerp(ud, ua, att); if (att < 0.5 && u > bu + 6) u = lerp(u, bu + 6, 0.35); const v0 = lerp(p.slotV * 0.68 + bv * 0.34, p.slotV * 0.98 + bv * 0.14, att);
    const w = this.t * 0.35 + p.seed; u += Math.sin(w) * 1.6 + Math.sin(w * 2.3) * 0.6; const vv = v0 + Math.sin(w * 0.8 + 2) * 1.7; const lim = att > 0.5 ? 47 : 40; return [d * clamp(u, -46, lim), d * clamp(vv, -32, 32)];
  }
  private steer(p: Footballer, tx: number, tz: number, vmax: number, dt: number) {
    let ex = tx - p.x, ez = tz - p.z; const e = Math.hypot(ex, ez); const want = e < 0.35 ? 0 : Math.min(vmax, e * 1.1); if (e > 1e-4) { ex /= e; ez /= e; } let wx = ex * want, wz = ez * want;
    for (const q of this.all) { if (q === p) continue; const dx = p.x - q.x, dz = p.z - q.z, d2 = dx * dx + dz * dz; if (d2 < 2.6 && d2 > 1e-4) { const d = Math.sqrt(d2), k = (1.6 - d) * 2.4; wx += dx / d * k; wz += dz / d * k; } }
    const ax = wx - p.vx, az = wz - p.vz, a = Math.hypot(ax, az), m = Math.min(a, 6.5 * dt); if (a > 1e-5) { p.vx += ax / a * m; p.vz += az / a * m; } p.x += p.vx * dt; p.z += p.vz * dt;
  }

  // ------------------------------------------------------------------ script writing
  /** world anchor */ anchor(p: Footballer, t: number, x: number, z: number, vx = 0, vz = 0, yaw?: number) { p.anchors.push({ t, x, z, vx, vz, yaw }); }
  peak(p: Footballer, name: string, t: number, sig: number, amp = 1) { p.peaks.push({ name, t, sig, amp }); }
  touch(t: number, x: number, y: number, z: number, mode: Mode, who?: Footballer, o: Partial<Touch> = {}) { this.touches.push({ t, x, y, z, mode, who, ...o }); }
  ev(t: number, f: () => void) { this.evs.push({ t, f }); }
  /** strike the ball at (x,z) at time t toward (tx,tz) */
  kick(p: Footballer, t: number, x: number, z: number, tx: number, tz: number, kind: 'pass' | 'cross' | 'shot', o: { v?: number; yaw?: number } = {}) {
    const yaw = o.yaw ?? v2yaw(tx - x, tz - z), r = p.rootFor(kind === 'pass' ? p.cal.kick : p.cal.strike, x, z, yaw), f = o.v ?? (kind === 'shot' ? 1.5 : 2.0); this.anchor(p, t, r[0], r[1], -Math.sin(yaw) * f, -Math.cos(yaw) * f, yaw);
    const big = kind !== 'pass', speed = big ? 1.12 : 1.45, ph = big ? 0.12 : 0.3, D = CLIPS.kick.dur / speed, end = big ? 0.84 : 0.67; p.acts.push({ t: t - (0.52 - ph) * D, clip: 'kick', phase: ph, speed, end: t + (end - 0.52) * D, fadeIn: 0.16, fadeOut: 0.3, exitF: (big ? 0.42 : 0.33) * p.scale, exitR: 0, yaw, ...(big ? { pose: strike as PoseFn, plant: f * CLIPS.kick.dur / speed / p.scale } : {}) }); this.peak(p, kind === 'pass' ? 'pass' : kind === 'cross' ? 'cross' : 'kick', t, big ? 0.05 : 0.05, kind === 'pass' ? 0.45 : kind === 'cross' ? 0.85 : 1);
  }
  head(p: Footballer, t: number, x: number, y: number, z: number, tx: number, tz: number, win: boolean) {
    const yaw = v2yaw(tx - x, tz - z), r = p.rootFor(p.cal.header, x, z, yaw); const f = 1.7; this.anchor(p, t, r[0], r[1], -Math.sin(yaw) * f, -Math.cos(yaw) * f, yaw); const D = CLIPS.header.dur; p.acts.push({ t: t - 0.36 * D, clip: 'header', phase: 0.14, speed: 1, end: t + 0.36 * D, fadeIn: 0.16, fadeOut: 0.3, exitF: 0.16 * p.scale, exitR: 0, yaw, lift: clamp(y - p.cal.header.y, -0.02, 0.5), liftA: t - 0.24, liftB: t + 0.26, expr: 'effort' }); this.peak(p, 'header', t, 0.07, win ? 1 : 0.85);
  }
  /** full-length save: gloves at (x,y,z) at time t, facing (fx,fz) */
  dive(p: Footballer, t: number, x: number, y: number, z: number, fx: number, fz: number, reach = true) {
    const yaw = v2yaw(fx - x, fz - z), side = (x - p.x) * Math.cos(yaw) - (z - p.z) * Math.sin(yaw); const mir = side < 0, r = p.rootFor(p.cal.dive, x, z, yaw, mir); const sp = 1.2, D = CLIPS.gk_dive.dur / sp; this.anchor(p, t - 0.3 * D, r[0], r[1], 0, 0, yaw); p.acts.push({ t: t - 0.36 * D, clip: 'gk_dive', phase: 0.06, speed: sp, end: t + 0.75 * D, fadeIn: 0.14, fadeOut: 0.65, exitF: 0, exitR: 2.05 * p.scale * (mir ? -1 : 1), yaw, mirror: mir, lift: clamp(y - p.cal.dive.y, 0, 1.15), liftA: t - 0.26 * D, liftB: t + 0.20 * D, expr: 'effort', still: true }); this.peak(p, 'dive', t, 0.085, reach ? 1 : 0.92);
  }
  slideTackle(p: Footballer, t: number, x: number, z: number, dx: number, dz: number) {
    const yaw = v2yaw(dx, dz), f = 1.28 * p.scale; const X = x + Math.sin(yaw) * f, Z = z + Math.cos(yaw) * f; this.anchor(p, t, X, Z, -Math.sin(yaw) * 3.4, -Math.cos(yaw) * 3.4, yaw); const D = CLIPS.slide.dur; p.acts.push({ t: t - 0.4 * D, clip: 'slide', phase: 0.06, speed: 1, end: t + 0.62 * D, fadeIn: 0.14, fadeOut: 0.6, exitF: 1.0 * p.scale, exitR: 0, yaw, expr: 'effort' }); this.peak(p, 'tackle', t, 0.09, 1);
  }
  stance(p: Footballer, t: number, end: number, clip: ClipName, o: Partial<Act> = {}) { p.acts.push({ t, clip, phase: o.phase ?? (p.seed * 0.37) % 1, speed: 1, end, fadeIn: 0.25, fadeOut: 0.35, exitF: 0, exitR: 0, loop: true, ...o }); }

  // ------------------------------------------------------------------ director
  private clear() { this.touches = []; this.evs = []; this.ti = 0; for (const p of this.all) { p.anchors = p.anchors.filter(a => a.t > this.t && false); p.spline = null; p.acts = []; p.peaks = p.peaks.filter(k => k.t > this.t - 0.6 && k.t < this.t + 0.2); p.extra = ''; } }
  kickoff(team: 0 | 1, wait: number) {
    this.clear(); this.poss = team; this.resetting = false; const st = this.get(team, 'ST'), cm = this.get(team, 'CM2'), T = this.t + wait, d = st.dir; this.from.set(0, BALL_R, 0); this.ball.copy(this.from); this.touch(this.t, 0, BALL_R, 0, 'stop'); const c = [-9 * d, 4 * d]; this.kick(st, T, 0, 0, c[0], c[1], 'pass', { v: 0.6 }); this.ev(T - 0.45, () => this.emit('kickoff', team)); this.touch(T, 0, BALL_R, 0, 'roll', st, { on: () => this.emit('pass', team, st) });
    this.receive(cm, T + 1.0, c[0], c[1], -d * 0.4, 0.6, 2); this.touch(T + 1.0, c[0], BALL_R, c[1], 'carry', cm); this.next(T + 1.0, cm);
  }
  receive(p: Footballer, t: number, x: number, z: number, dx: number, dz: number, sp: number) { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; this.anchor(p, t, x - dx * 0.62, z - dz * 0.62, dx * sp, dz * sp); }
  private emit(e: MatchEvent, team: number, p?: Footballer) { this.onEvent(e, team, this.ball.clone(), p); }
  private readonly ORDER = ['cross-goal', 'through-save', 'touch-tackle', 'long-goal', 'cross-save', 'through-goal', 'touch-tackle', 'long-save'];
  /** holder has the ball under control at time t0: write build-up + the next set play */
  private next(t0: number, holder: Footballer) {
    const team = holder.team as 0 | 1, name = this.ORDER[this.n++ % this.ORDER.length]; const r = this.rng.next(); const near = this.viewer.z >= 0 ? 1 : -1; const wingPlay = name.startsWith('cross') || name === 'touch-tackle', due = this.t - this.lastWing > 34; const side = wingPlay && due ? near : Math.abs(this.viewer.z) > 20 ? (r < 0.72 ? near : -near) : r < 0.62 ? 1 : -1; if (wingPlay && side === near) this.lastWing = this.t; const d = holder.dir;
    // write the play with its own clock (T = 0), then slide it to the earliest time everybody can be there
    const keepT = this.touches, keepE = this.evs, saved = this.all.map(p => ({ a: p.anchors, c: p.acts, k: p.peaks })); this.touches = []; this.evs = []; for (const p of this.all) { p.anchors = []; p.acts = []; p.peaks = []; }
    this.info = { name, team, dir: d, side, t: {}, actors: {} }; const st = this.play(name, team, d, side); let need = 3.2; for (const p of this.players) { const a = p.anchors[0]; if (!a) continue; const last = saved[this.all.indexOf(p)].a.at(-1); const x = last ? last.x : p.x, z = last ? last.z : p.z, tt = last ? last.t : this.t; need = Math.max(need, tt + Math.hypot(a.x - x, a.z - z) / 5.6 + 0.4 - a.t - t0); }
    const bd = Math.hypot(st.x - this.pos(holder, t0)[0], st.z - this.pos(holder, t0)[1]); need = Math.max(need, bd / 11 + 2); need = Math.min(need, 9.5); const T = t0 + need, sh = <X extends { t: number }>(l: X[]) => { for (const q of l) q.t += T; return l; };
    const pt = sh(this.touches), pe = sh(this.evs); this.touches = keepT; this.evs = keepE; const busy = new Set<Footballer>(); this.all.forEach((p, i) => { sh(p.anchors); sh(p.peaks); for (const c of p.acts) { c.t += T; c.end += T; if (c.liftA !== undefined) c.liftA += T; if (c.liftB !== undefined) c.liftB += T; } if (p.anchors.length) busy.add(p); const s = saved[i]; const mine = { a: p.anchors, c: p.acts, k: p.peaks }; p.anchors = s.a; p.acts = s.c; p.peaks = s.k; (p as any)._add = mine; }); for (const k in this.info.t) this.info.t[k] += T;
    this.buildup(holder, t0, st.p, T, st.x, st.z, busy); for (const p of this.all) { const m = (p as any)._add; p.anchors.push(...m.a); p.acts.push(...m.c); p.peaks.push(...m.k); } this.touches.push(...pt); this.evs.push(...pe); this.evs.sort((a, b) => a.t - b.t); this.endT = Math.max(...this.touches.map(q => q.t)); this.history.push(`${this.t.toFixed(1)} ${name} team${team} dir${d} side${side} T=${T.toFixed(1)}`); if (this.history.length > 40) this.history.shift();
  }
  private pos(p: Footballer, t: number): [number, number] { const a = p.anchors.at(-1); return a && a.t <= t + 0.01 ? [a.x, a.z] : [p.x, p.z]; }
  private buildup(h0: Footballer, t0: number, star: Footballer, T: number, sx: number, sz: number, busy: Set<Footballer>) {
    const D = T - t0; let h = h0, [hx, hz] = this.pos(h0, t0), t = t0; const n = Math.max(1, Math.round(D / 2.7)), per = D / n; const used = new Set([h0]); const x0 = hx, z0 = hz;
    for (let i = 1; i <= n; i++) {
      const f = i / n; let q = star, x = sx, z = sz; if (i < n) { const gx = lerp(x0, sx, f), gz = lerp(z0, sz, f); let bs = 1e9; for (const p of this.team(h.team)) { if (p === star || busy.has(p) || used.has(p) || p.role === 'GK') continue; const s = this.slot(p, gx, gz, 1), dx = s[0] - hx, dz = s[1] - hz, l = Math.hypot(dx, dz); const c = Math.hypot(s[0] - gx, s[1] - gz) + Math.max(0, 9 - l) * 3 + Math.max(0, l - 26) * 2 + Math.max(0, Math.hypot(s[0] - p.x, s[1] - p.z) / (t + per - this.t) - 4.5) * 12; if (c < bs) { bs = c; q = p; x = lerp(s[0], gx, 0.25); z = lerp(s[1], gz, 0.25); } } if (q === star) { continue; } }
      if (q === h) continue; used.add(q); const te = t0 + per * i; const dist = Math.hypot(x - hx, z - hz), fl = clamp(dist / 15, 0.55, Math.min(1.9, (te - t) - 0.7)); const tk = te - fl; const dx = (x - hx) / (dist || 1), dz = (z - hz) / (dist || 1); const carry = Math.min(4.2, (tk - t) * 2.1); const ku = h.role === 'GK' ? 0.8 : carry; const kx = clamp(hx + dx * ku * 0.75 + h.dir * ku * 0.4, -HL + 2, HL - 2), kz = clamp(hz + dz * ku * 0.75, -HW + 1, HW - 1);
      this.kick(h, tk, kx, kz, x, z, 'pass'); const air = dist > 27; const who = h; this.touch(tk, kx, BALL_R, kz, air ? 'air' : 'roll', h, { curve: air ? 0.6 : 0, on: () => this.emit(air ? 'kick' : 'pass', who.team, who) });
      if (q !== star) { const nx = lerp(x0, sx, (i + 1) / n) - x, nz = lerp(z0, sz, (i + 1) / n) - z; this.receive(q, te, x, z, nx + h.dir * 3, nz, 2); this.touch(te, x, BALL_R, z, 'carry', q); } h = q; hx = x; hz = z; t = te;
    }
  }
  /** After the ball is dead or won, hand over: `at` = when the new holder controls it */
  private handover(at: number, p: Footballer) { this.ev(at, () => { const b = this.ball.clone(); this.clear(); this.poss = p.team as 0 | 1; this.from.copy(b); this.touch(this.t, b.x, b.y, b.z, p.role === 'GK' ? 'hold' : 'carry', p); if (p.role === 'GK') this.keeperOut(p); else this.next(this.t + 0.05, p); }); }
  private keeperOut(gk: Footballer) { // collect, walk out, roll it to a full back
    const t = this.t, side = this.rng.chance(0.5) ? 1 : -1, b = this.flank(gk.team, side, 'B'); const gx = -gk.dir * (HL - 9), gz = side * 3; const x = -gk.dir * 30, z = side * 25; const yaw = v2yaw(x - gx, z - gz); this.stance(gk, t, t + 2.6, 'idle', { pose: holdBall, phase: 0.1 }); this.anchor(gk, t + 2.4, gx, gz, 0, 0, yaw); const tk = t + 3.3; this.stance(gk, t + 2.62, tk - 0.02, 'gk_idle', { pose: holdBall }); this.kick(gk, tk, gx - Math.sin(yaw) * 0.9, gz - Math.cos(yaw) * 0.9, x, z, 'pass'); const bx = gx - Math.sin(yaw) * 0.9, bz = gz - Math.cos(yaw) * 0.9; this.touch(tk - 0.42, bx, 1.05, bz, 'air', gk); this.touch(tk, bx, BALL_R, bz, 'air', gk, { on: () => this.emit('kick', gk.team, gk) }); this.receive(b, tk + 1.5, x, z, gk.dir, 0, 2.4); this.touch(tk + 1.5, x, BALL_R, z, 'carry', b); this.next(tk + 1.5, b);
  }

  // ------------------------------------------------------------------ play book: times relative to the starter's first touch
  private play(name: string, team: 0 | 1, d: number, s: number): { p: Footballer; x: number; z: number } {
    const opp = (1 - team) as 0 | 1, I = this.info!, M = I.t, A = I.actors; const W = (u: number, w: number): [number, number] => [d * u, s * w]; const st = this.get(team, 'ST'), gk = this.get(opp, 'GK'), wing = this.flank(team, s, 'W'), far = this.flank(team, -s, 'W'), cmN = this.get(team, s * d > 0 ? 'CM2' : 'CM1'), cmF = this.get(team, s * d > 0 ? 'CM1' : 'CM2'), fb = this.flank(opp, s, 'B'), cbN = this.get(opp, -s * d * -1 > 0 ? 'CB1' : 'CB2'), cbF = cbN.role === 'CB1' ? this.get(opp, 'CB2') : this.get(opp, 'CB1');
    A.striker = st; A.keeper = gk; A.winger = wing; const rj = (a: number) => (this.rng.next() - 0.5) * a; const G0 = (w: number): [number, number] => W(HL, w); const [Fx, Fz] = [d, s];
    const via = (p: Footballer, t: number, u: number, w: number, vu = 0, vw = 0) => { const q = W(u, w); this.anchor(p, t, q[0], q[1], vu * Fx, vw * Fz); };
    const wingRun = (u0: number, u1: number, w0: number, w1: number, dur: number, chase: number) => { // starter = winger, sprint down the line with the full back on his shoulder
      const v0 = (u1 - u0) / dur; via(wing, 0, u0 - 0.6, w0, v0 * 0.8, 0.2); via(wing, dur * 0.5, lerp(u0, u1, 0.47), lerp(w0, w1, 0.4) + 0.5, v0 * 1.08, 0.2); this.peak(wing, 'sprint', dur * 0.62, dur * 0.3, 0.95); M.sprint = dur * 0.6; via(fb, 0.1, u0 + 4.5, w0 - 3.4, v0 * 0.2, 0.3); via(fb, dur * 0.55, lerp(u0, u1, 0.5) + 0.9, w0 - 2.6, v0 * 0.98, 0.2); if (chase) via(fb, dur * 0.98, u1 - chase, w1 - 2.0, v0 * 0.7, 0.6);
    };
    const score = (t: number, by: Footballer, w: number, y: number, from: [number, number], flight: number) => { // ball over the line at t+flight
      const g = G0(w); const tl = t + flight; this.touch(tl, g[0], y, g[1], 'net', undefined, { on: () => this.goal(team, by, d) }); M.goal = tl; void from;
    };
    const miss = (t: number, w: number, y: number, side: number) => { this.dive(gk, t - 0.02, ...this.g3(d * (HL - 0.7), y > 1.9 ? 1.9 : Math.max(1.0, y), s * (w - side * 0.75)), 0, 0, false); };
    const caught = (t: number, u: number, w: number, y: number) => { const q = W(u, w); this.dive(gk, t, q[0], y, q[1], d * 20, s * w * 0.6); this.touch(t, q[0], y, q[1], 'hold', gk, { on: () => { this.emit('save', opp, gk); this.lament(team); } }); M.save = t; this.handover(t + 2.6, gk); };
    if (name === 'cross-goal' || name === 'cross-save') {
      const u0 = 11 + rj(4), u1 = 42.5 + rj(2), dur = 4.3; const w0 = 28.4, w1 = 28.8; wingRun(u0, u1, w0, w1, dur, 2.2); const c = W(u1, w1), hu = 45.2 + rj(1), hw = 2.6 + rj(2.4), H = W(hu, hw), hy = 2.34, tc = dur, th = tc + 1.32; this.kick(wing, tc, c[0], c[1], H[0] - d * 5, H[1], 'cross', { v: 2.6 }); this.touch(0, ...this.g3(...this.w3(W(u0, w0))), 'carry', wing); this.touch(tc, c[0], BALL_R, c[1], 'air', wing, { curve: 1.5 * s * d, on: () => this.emit('kick', team, wing) }); M.cross = tc;
      via(st, tc + 0.1, hu - 7.5, hw - 3.2, 5.8, 2.2); via(far, th - 0.2, 47, -7.5, 3, 1.5); via(cmN, th, 36.5, 7, 2.5, 0); via(cmF, th - 0.1, 41.5, -3, 3, 0.4); via(cbN, tc + 0.1, hu - 3.0, hw - 2.6, 2.6, 2.2); via(cbF, th, 47.8, -3.5, 0, 0.5); const gw = name === 'cross-goal' ? -2.65 : 2.2, sg = Math.sign(gw), tgt = G0(gw); this.head(st, th, H[0], hy, H[1], tgt[0], tgt[1], true); A.header = st; M.header = th;
      { const yaw = v2yaw(tgt[0] - H[0], tgt[1] - H[1]); const hx = H[0] - Math.cos(yaw) * 0.72 * -1 * s * d, hz = H[1] + Math.sin(yaw) * 0.72 * -1 * s * d; this.head(cbN, th + 0.03, hx + d * 0.25, 2.2, hz, c[0], c[1], false); A.marker = cbN; }
      this.touch(th, H[0], hy, H[1], 'air', st, { on: () => this.emit('header', team, st) });
      if (name === 'cross-goal') { score(th, st, gw, 0.75, H, 0.46); miss(th + 0.46, gw, 1.0, sg); } else caught(th + 0.42, HL - 1.1, gw, 1.5);
      return { p: wing, x: d * u0, z: s * w0 };
    }
    if (name === 'through-save' || name === 'through-goal') {
      const pass = this.get(team, 'DM') === st ? cmN : cmN; const u0 = 14, w0 = 9; const pu = 17.5, pw = 9.5, tp = 1.25; const P = W(pu, pw), ru = 34.5, rw = 5.5, tr = tp + 1.5, R = W(ru, rw), su = 41.2 + rj(1.5), sw = 5.6, ts = tr + 1.05, S = W(su, sw); via(pass, 0, u0 - 0.6, w0, 2, 0.2); this.touch(0, d * u0, BALL_R, s * w0, 'carry', pass); this.kick(pass, tp, P[0], P[1], R[0], R[1], 'pass'); this.touch(tp, P[0], BALL_R, P[1], 'roll', pass, { on: () => this.emit('kick', team, pass) });
      via(st, tp - 0.1, 25.5, 1.5, 4.2, 1.2); via(st, tr, ru - 0.7, rw - 0.05, 7, 0.4); this.touch(tr, R[0], BALL_R, R[1], 'carry', st); via(cbN, tp + 0.1, 27.5, 5, 1.5, 0.3); via(cbN, ts, su - 2.1, sw + 1.3, 6, -0.2); via(cbF, tp + 0.1, 28, -5, 1, 0); via(cbF, ts, su - 2.6, sw - 4.2, 5.4, 1); via(wing, ts, 37, 19, 4, -1); via(far, ts, 39, -14, 5, 1);
      const goal = name === 'through-goal', gw = goal ? 3.1 : -1.9, tg = G0(gw); this.kick(st, ts, S[0], S[1], tg[0], tg[1], 'shot'); M.shot = ts; const fl = 0.5; via(gk, ts - 0.75, 47.6, 1.9, -0.5, 0);
      this.touch(ts, S[0], BALL_R, S[1], 'air', st, { curve: 0.25, on: () => this.emit('shot', team, st) }); if (goal) { score(ts, st, gw, 0.9, S, fl); miss(ts + fl * 0.75, gw * 0.96, 1.05, 1); } else { caught(ts + fl * 0.78, 48.9, lerp(sw, gw, 0.66) - 1.35, 1.25 + rj(0.3)); } return { p: pass, x: d * u0, z: s * w0 };
    }
    if (name === 'long-goal' || name === 'long-save') {
      const p = cmN; const u0 = 20, w0 = 9, su = 28.5 + rj(2), sw = 6.5, ts = 1.55, S = W(su, sw), goal = name === 'long-goal', gw = goal ? -3.05 : 2.7, gy = goal ? 1.95 : 1.95, tg = G0(gw), fl = 1.0; via(p, 0, u0 - 0.6, w0, 3.6, -0.6); this.touch(0, d * u0, BALL_R, s * w0, 'carry', p); this.kick(p, ts, S[0], S[1], tg[0], tg[1], 'shot'); A.striker = p; M.shot = ts; via(this.get(opp, 'DM'), ts, su + 3.2, sw - 1.2, -1.8, 0.3); via(st, ts, 39, -2, 1, 0); via(far, ts, 37, -15, 2, 0); via(wing, ts, 36, 20, 2, 0);
      this.touch(ts, S[0], BALL_R, S[1], 'air', p, { curve: 1.3 * (goal ? 1 : -1) * s * d, on: () => this.emit('shot', team, p) }); if (goal) { score(ts, p, gw, gy, S, fl); miss(ts + fl, gw, gy, -1); } else { // tipped over: corner
        const q = W(HL - 0.5, gw); this.dive(gk, ts + fl, q[0], gy, q[1], S[0], S[1]); M.save = ts + fl; this.touch(ts + fl, q[0], gy, q[1], 'air', gk, { on: () => { this.emit('save', opp, gk); this.lament(team); } }); const o = W(HL + 7.2, gw + 2.6); this.touch(ts + fl + 1.05, o[0], BALL_R, o[1], 'stop'); this.ev(ts + fl + 1.4, () => this.corner(team, d, s)); } return { p, x: d * u0, z: s * w0 };
    }
    // touch-tackle: sprint down the line ended by a slide right in front of the photographers
    const u0 = 0 + rj(5), dur = 3.7, u1 = u0 + 27, w0 = 29.2, w1 = 30.6; wingRun(u0, u1, w0, w1, dur, 0); const C = W(u1, w1); via(wing, dur, u1 - 0.9, w1 - 0.1, 6.4, 0); this.touch(0, d * u0, BALL_R, s * w0, 'carry', wing); const dx = d * 0.75, dz = s * 0.66; this.slideTackle(fb, dur, C[0], C[1], dx, dz); M.tackle = dur; A.tackler = fb; const o = W(u1 + 5.5, HW + 1.3); this.touch(dur, C[0], BALL_R, C[1], 'roll', fb, { on: () => this.emit('tackle', opp, fb) }); wing.h; via(wing, dur + 0.9, u1 + 3.6, w1 - 1.2, 2, -0.6); this.touch(dur + 1.05, o[0], BALL_R, o[1], 'stop', undefined, { on: () => this.emit('whistle', team) });
    this.ev(dur + 1.5, () => this.throwInFrom(team, d, s, u1 + 4)); return { p: wing, x: d * u0, z: s * w0 };
  }
  private g3 = (x: number, y: number, z: number): [number, number, number] => [x, y, z]; private w3 = (q: [number, number]): [number, number, number] => [q[0], BALL_R, q[1]];
  private throwInFrom(team: 0 | 1, d: number, s: number, u: number) { // the side keeps the ball: quick throw back infield, play goes on with the other wing or a shot
    this.clear(); this.poss = team; const b = this.flank(team, s, 'B'), cm = this.get(team, s * d > 0 ? 'CM2' : 'CM1'), x = d * u, z = s * (HW + 0.35), t = this.t; const far = Math.hypot(b.x - x, b.z - z), T = t + Math.max(2.8, far / 5.4 + 0.8); const c: [number, number] = [d * (u - 9), s * 22]; const yaw = v2yaw(c[0] - x, c[1] - z); this.from.set(x, BALL_R, z); this.ball.copy(this.from); this.touch(t, x, BALL_R, z, 'stop'); this.anchor(b, T - 0.9, x, z, 0, 0, yaw); this.anchor(b, T, x, z, 0, 0, yaw); this.stance(b, T - 0.7, T + 0.3, 'idle', { pose: throwIn, yaw }); this.touch(T - 0.75, x, BALL_R, z, 'hold', b); this.touch(T - 0.12, x, 2.1, z, 'air', b); this.peak(b, 'throw', T - 0.15, 0.08, 0.7);
    this.receive(cm, T + 0.85, c[0], c[1], d, -s * 0.5, 2.2); this.touch(T + 0.85, c[0], BALL_R, c[1], 'carry', cm); this.next(T + 0.85, cm);
  }
  corner(team: 0 | 1, d: number, s: number) {
    this.clear(); this.poss = team; const opp = 1 - team, t = this.t; const wing = this.flank(team, s, 'W'), st = this.get(team, 'ST'), gk = this.get(opp, 'GK'), cb = this.get(team, 'CB2'), cb1 = this.get(team, 'CB1'), o1 = this.get(opp, 'CB1'), o2 = this.get(opp, 'CB2'), dm = this.get(opp, 'DM'); const W = (u: number, w: number): [number, number] => [d * u, s * w]; const C = W(HL - 0.35, HW - 0.35), H = W(46.3, 1.2), tg = W(HL, -2.9), hy = 2.4;
    let need = 4; for (const [p, q] of [[wing, C], [cb, W(38, -2)], [cb1, W(40, 6)]] as const) need = Math.max(need, Math.hypot(p.x - q[0], p.z - q[1]) / 5.8 + 0.8); const T = t + Math.min(need, 9); const th = T + 1.45; this.from.set(C[0], BALL_R, C[1]); this.ball.copy(this.from); this.touch(t, C[0], BALL_R, C[1], 'stop'); this.emit('corner', team);
    this.info = { name: 'corner', team, dir: d, side: s, t: { cross: T, header: th, goal: th + 0.42 }, actors: { striker: cb, keeper: gk, winger: wing, header: cb } }; const back = W(HL + 1.3, HW + 1.1); this.anchor(wing, T - 1.5, back[0], back[1], 0, 0, v2yaw(-d, -s)); this.kick(wing, T, C[0], C[1], H[0], H[1], 'cross', { v: 1.6 }); this.touch(T, C[0], BALL_R, C[1], 'air', wing, { curve: -1.8 * s * d, on: () => this.emit('kick', team, wing) });
    const via = (p: Footballer, tt: number, u: number, w: number, vu = 0, vw = 0) => { const q = W(u, w); this.anchor(p, tt, q[0], q[1], vu * d, vw * s); }; via(cb, T + 0.2, 39.5, -2.5, 5, 2.4); via(o1, T + 0.3, 42.5, -1.6, 3, 1.8); via(st, T + 0.4, 46.5, 5.5, 1, 1); via(cb1, T + 0.4, 43, 6.5, 2.4, 0); via(o2, T + 0.4, 47.5, 4.2, 0, 1); via(dm, T + 0.4, 44, 8, 0, 0.5); this.head(cb, th, H[0], hy, H[1], tg[0], tg[1], true); const yaw = v2yaw(tg[0] - H[0], tg[1] - H[1]), k = 0.74 * s * d; this.head(o1, th + 0.02, H[0] + Math.cos(yaw) * k + d * 0.2, 2.22, H[1] - Math.sin(yaw) * k, C[0], C[1], false);
    this.touch(th, H[0], hy, H[1], 'air', cb, { on: () => this.emit('header', team, cb) }); this.touch(th + 0.42, tg[0], 1.15, tg[1], 'net', undefined, { on: () => this.goal(team, cb, d) }); const kp = W(HL - 0.6, -2.2); this.dive(gk, th + 0.42, kp[0], 1.1, kp[1], H[0], H[1], false); this.evs.sort((a, b) => a.t - b.t);
  }
  private lament(team: number) { for (const p of this.team(team)) if (p.role === 'ST' || p.role === 'CM1') { this.stance(p, this.t + 0.7, this.t + 2.5, 'idle', { pose: despair }); this.peak(p, 'despair', this.t + 1.4, 0.7, 0.7); } }
  private goal(team: 0 | 1, by: Footballer, d: number) {
    this.score[team]++; const t = this.t; this.emit('goal', team, by); const b = this.ball; this.netHit = { t, end: d, x: b.x, y: b.y, z: b.z, p: 1 }; this.netV.copy(this.ballV); this.ti = this.touches.length - 1; this.resetting = true; const L = (p: Footballer) => { p.anchors = []; p.spline = null; };
    // run to the corner flag nearest to the viewer on this end, slide on the knees, get mobbed
    const s = Math.abs(this.viewer.x - d * HL) < 60 && Math.abs(this.viewer.z) > 8 ? Math.sign(this.viewer.z) : by.z >= 0 ? 1 : -1; const tx = d * 47.6, tz = s * 30.4, end = [tx + d * 2.6, tz + s * 2.4]; const go = Math.max(t + 0.75, (by.act?.end ?? t) + 0.32); for (const p of this.players) if (p.team === team || p === by) L(p);
    const dist = Math.hypot(tx - by.x, tz - by.z), dur = Math.max(1.6, dist / 6.4), t1 = go + dur, sl = 1.25, t2 = t1 + sl; const dx = end[0] - tx, dz = end[1] - tz, l = Math.hypot(dx, dz), yaw = v2yaw(dx, dz); by.acts = []; by.extra = 'scorer'; this.anchor(by, t1, tx, tz, dx / l * 6.4, dz / l * 6.4); this.anchor(by, t2, end[0], end[1], 0, 0, yaw); by.acts.push({ t: go, clip: 'sprint', phase: 0, speed: 0.95, end: t1 - 0.12, fadeIn: 0.2, fadeOut: 0.1, exitF: 0, exitR: 0, loop: true, pose: wheelAway, expr: 'shout' }); this.stance(by, t1 - 0.1, t2 + 3.1, 'celebrate', { pose: kneeSlide, fadeIn: 0.18, fadeOut: 0.6, yaw, expr: 'shout' }); this.peak(by, 'celebrate', t1 + 0.75, 0.55, 1); this.peak(by, 'celebrate', t2 + 1.1, 0.9, 0.9); this.info ??= { name: 'goal', team, dir: d, side: s, t: {}, actors: {} }; this.info.t.celebrate = t1 + 0.75; this.info.actors.scorer = by;
    const mates = this.team(team).filter(p => p !== by && p.role !== 'GK').sort((a, c) => Math.hypot(a.x - tx, a.z - tz) - Math.hypot(c.x - tx, c.z - tz)); mates.slice(0, 7).forEach((p, i) => { p.acts = p.act ? [] : p.acts; const a = yaw + Math.PI + (i % 2 ? 1 : -1) * (0.5 + 0.42 * Math.floor(i / 2 + 0.5)), R = i < 5 ? 1.15 + 0.12 * i : 2.1; const x = end[0] - Math.sin(a) * R, z = end[1] - Math.cos(a) * R, arr = Math.max(t2 + 0.25 + i * 0.28, go + Math.hypot(p.x - x, p.z - z) / 6.6); const yw = v2yaw(end[0] - x, end[1] - z); this.anchor(p, arr, x, z, -Math.sin(yw) * 0.6, -Math.cos(yw) * 0.6, yw); this.stance(p, arr - 0.05, t2 + 4.4 + i * 0.1, i === 0 || i === 3 ? 'hug' : i % 2 ? 'jump_cheer' : 'celebrate', { yaw: yw, expr: i % 2 ? 'laugh' : 'shout' }); this.peak(p, 'celebrate', arr + 0.8, 0.9, 0.85); });
    for (const p of this.team(1 - team)) if (['CB1', 'CB2', 'GK', 'DM'].includes(p.role)) { if (p.role !== 'GK') this.stance(p, t + 1 + (p.seed % 5) * 0.1, t + 4.2, 'idle', { pose: despair }); this.peak(p, 'despair', t + 2.2, 0.9, 0.75); }
    this.emit('celebrate', team, by); const T = t2 + 4.6; this.ev(T, () => { this.emit('reset', team); this.resetTo((1 - team) as 0 | 1); });
  }
  private resetTo(team: 0 | 1) { this.clear(); this.netHit = null; this.from.set(0, BALL_R, 0); this.ball.copy(this.from); this.touch(this.t, 0, BALL_R, 0, 'stop'); this.poss = team; let far = 0; for (const p of this.players) { const s = this.kickSlot(p); far = Math.max(far, Math.hypot(p.x - s[0], p.z - s[1])); } this.ev(this.t + clamp(far / 6 + 0.5, 4, 9.5), () => this.kickoff(team, 1.4)); }

  // ------------------------------------------------------------------ simulation step
  update(dt: number) {
    this.t += dt; const t = this.t; for (let g = 0; g < 8 && this.evs.length && this.evs[0].t <= t; g++) { this.evs.shift()!.f(); }
    for (const k of [0, 1]) { const w = this.resetting ? 0.4 : this.poss === k ? 1 : 0; this.attK[k] += (w - this.attK[k]) * (1 - Math.exp(-dt * 0.9)); }
    // who presses the ball
    const b = this.ball; const opp = 1 - this.poss; let near: Footballer | null = null, nd = 1e9; if (!this.resetting) for (const p of this.team(opp)) { if (p.role === 'GK') continue; const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < nd) { nd = d; near = p; } }
    for (const p of this.players) this.drive(p, dt, p === near); this.officialsMove(dt); this.moveBall(dt);
  }
  private drive(p: Footballer, dt: number, press: boolean) {
    const t = this.t; let tx: number, tz: number, vm = 5.2; if (this.resetting) { const s = this.kickSlot(p); [tx, tz] = s; vm = p.team === this.poss ? 3.9 : 2.6; if (this.netHit) { vm = 1.5; if (p.role !== 'GK') { tx = lerp(p.x, s[0], 0.3); } } else { const d = Math.hypot(p.x - s[0], p.z - s[1]); vm = clamp(d / 4.5, 1.6, 6); } }
    else if (press) { const gx = -p.dir * HL, dx = gx - this.ball.x, dz = -this.ball.z, l = Math.hypot(dx, dz) || 1; tx = this.ball.x + dx / l * 2.3; tz = this.ball.z + dz / l * 2.3; vm = 6.2; } else { [tx, tz] = this.slot(p, this.ball.x, this.ball.z, this.attK[p.team]); const e = Math.hypot(tx - p.x, tz - p.z); vm = e > 12 ? 6.4 : e > 5 ? 4.6 : e > 2 ? 2.6 : 1.4; }
    this.advance(p, dt, tx, tz, vm); void t;
  }
  private advance(p: Footballer, dt: number, tx: number, tz: number, vm: number) {
    const t = this.t; const px = p.x, pz = p.z; if (p.act && t >= p.act.end) this.endAct(p); if (!p.act && p.acts.length && p.acts[0].t <= t) this.startAct(p, p.acts.shift()!);
    while (p.anchors.length && p.anchors[0].t <= t && p.spline?.a !== p.anchors[0]) p.anchors.shift();
    if (p.spline && t >= p.spline.a.t) { const a = p.spline.a; p.x = a.x; p.z = a.z; p.vx = a.vx; p.vz = a.vz; p.spline = null; if (p.anchors[0] === a) p.anchors.shift(); }
    const blocked = p.act && t > p.act.t && p.act.still !== undefined && p.act.still;
    if (!p.spline && p.anchors.length && !(blocked && p.anchors[0].t > p.act!.end)) { const a = p.anchors[0], T = a.t - t, d = Math.hypot(a.x - p.x, a.z - p.z); if (d / Math.max(0.05, T) > 4.6 || T < 1.1 || p.act && !p.act.loop) p.spline = { t0: t, x0: p.x, z0: p.z, vx: p.vx, vz: p.vz, a }; else { tx = lerp(tx, a.x, 0.55); tz = lerp(tz, a.z, 0.55); if (T < d / 4.6 + 1.5) { tx = a.x; tz = a.z; } } }
    if (p.spline) { const s = p.spline, a = s.a, T = Math.max(1e-3, a.t - s.t0), u = clamp((t - s.t0) / T), u2 = u * u, u3 = u2 * u; const h1 = u3 - 2 * u2 + u, h2 = -2 * u3 + 3 * u2, h3 = u3 - u2; const nx = s.x0 + (a.x - s.x0) * h2 + s.vx * T * h1 + a.vx * T * h3, nz = s.z0 + (a.z - s.z0) * h2 + s.vz * T * h1 + a.vz * T * h3; if (dt > 0) { p.vx = (nx - p.x) / dt; p.vz = (nz - p.z) / dt; } p.x = nx; p.z = nz; }
    else if (p.act && !p.act.loop || p.act && p.act.clip !== 'sprint' && p.act.clip !== 'idle' && p.act.clip !== 'gk_idle' || p.act?.pose === kneeSlide || p.act?.pose === throwIn) { const k = Math.exp(-dt * 3.2); p.vx *= k; p.vz *= k; p.x += p.vx * dt; p.z += p.vz * dt; }
    else this.steer(p, tx, tz, vm, dt);
    if (dt > 0) { const sx = (p.x - px) / dt, sz = (p.z - pz) / dt, sp = Math.hypot(sx, sz); p.speed += ((sp > 12 ? p.speed : sp) - p.speed) * (1 - Math.exp(-dt * 14)); }
    this.body(p, dt);
  }
  private startAct(p: Footballer, a: Act) {
    p.act = a; p.h.setClip(a.clip, { fade: a.fadeIn, phase: a.phase, speed: a.speed, once: !a.loop }); if (a.mirror !== undefined) p.mir = a.mirror; if (a.pose) { p.pose = a.pose; p.poseT = 0; p.plant = a.plant ?? 1.8; if (a.pose === strike) p.poseK = 0; } if (a.expr) p.setExpr(a.expr); p.run = 'idle';
  }
  private endAct(p: Footballer) {
    const a = p.act!; p.act = null; if (p.pose === strike) { p.pose = null; p.poseK = 0; } p.setExpr(this.resetting ? 'neutral' : 'neutral'); if (p.role === 'GK' && a.clip === 'gk_dive') { p.h.setClip('gk_idle', { fade: a.fadeOut }); p.run = 'gk_idle'; } else { const go = p.speed > 1.2 ? 'run' : 'idle'; p.h.setClip(go, { fade: a.fadeOut, phase: go === 'run' ? 0.1 : undefined }); p.run = go; }
    if (a.exitF || a.exitR) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw); p.lagX = -s * a.exitF + c * a.exitR; p.lagZ = -c * a.exitF - s * a.exitR; p.lagT = 0; p.lagD = a.fadeOut; p.x += p.lagX; p.z += p.lagZ; p.spline = null; }
  }
  private body(p: Footballer, dt: number) {
    const t = this.t, h = p.h, b = this.ball; p.lagT += dt; const a = p.act; let lift = 0; if (a?.lift && t > a.liftA! && t < a.liftB!) { const u = (t - a.liftA!) / (a.liftB! - a.liftA!); const pk = clamp((0.42 * 0 + 0.55)); const w = u < pk ? u / pk : (1 - u) / (1 - pk); lift = a.lift * (1 - (1 - w) * (1 - w)); }
    // facing
    let want: number; const next = p.anchors[0]; const vyaw = v2yaw(p.vx, p.vz); if (a?.yaw !== undefined) want = a.yaw; else if (next?.yaw !== undefined && next.t - t < 0.55) want = next.yaw; else if (p.acts[0]?.yaw !== undefined && p.acts[0].t - t < 0.12) want = p.acts[0].yaw!; else if (p.speed > (p.team === 2 ? 1.8 : 1.5)) want = vyaw; else want = v2yaw(b.x - p.x, b.z - p.z);
    let e = want - p.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); const rate = a?.yaw !== undefined || next?.yaw !== undefined && next.t - t < 0.55 ? 13 : 6.5; p.yaw += e * (1 - Math.exp(-dt * rate));
    // legs
    if (!a) { const back = -(p.vx * Math.sin(p.yaw) + p.vz * Math.cos(p.yaw)) < -0.25 ? -1 : 1, s = p.speed, sc = p.scale; let n: ClipName; if (p.role === 'GK' && s < 0.9 && !this.resetting) n = 'gk_idle'; else if (s < 0.35) n = p.run === 'idle' || p.run === 'idle_shift' ? p.run : 'idle'; else if (s < 1.15) n = 'stroll'; else if (s < 1.75) n = 'walk'; else if (s < 2.35) n = 'walk_brisk'; else if (s < 5.3) n = p.carrying && s < 4.4 ? 'dribble' : 'run'; else n = 'sprint'; const nat = (CLIPS[n].v ?? 0) * sc; const spd = nat ? back * clamp(s / nat, 0.45, 1.5) : 1; if (n !== p.run || h.clip !== n) { const wasGait = (CLIPS[p.run]?.v ?? 0) > 0; h.setClip(n, { speed: spd, fade: 0.26, phase: wasGait && nat ? h.clipPhase : undefined }); p.run = n; } else if (nat) h.setClip(n, { speed: spd }); }
    else if (a.loop && (CLIPS[a.clip].v ?? 0) > 0) h.setClip(a.clip, { speed: clamp(p.speed / (CLIPS[a.clip].v! * p.scale), 0.6, 1.4) });
    const pw = a?.pose ? 1 : 0; p.poseK += (pw - p.poseK) * (1 - Math.exp(-dt * (pw ? 12 : 6))); p.poseT += dt; if (!pw && p.poseK < 0.01) { p.pose = null; p.poseK = 0; }
    if (p.mir && !a && p.lagT > p.lagD) p.mir = false; if (!a?.yaw) h.lookAt(b, 0.85); else if (a.pose === kneeSlide) h.lookAt(v.set(p.x + Math.sin(p.yaw) * -8, 1.4, p.z + Math.cos(p.yaw) * -8), 0.5); else h.lookAt(b, a.pose === strike ? 0.85 : 0.6);
    p.sync(lift); h.update(dt);
  }
  private officialsMove(dt: number) {
    const b = this.ball, [ref, a1, a2] = this.officials; const d = this.get(this.poss, 'ST').dir; let rx = clamp(b.x - d * 11, -40, 40), rz = clamp(b.z * 0.6 + (b.z > 0 ? -7 : 7), -24, 24); if (this.netHit) { rx = d * 8; rz = 0; } const e = Math.hypot(rx - ref.x, rz - ref.z); this.advance(ref, dt, rx, rz, e > 10 ? 5.6 : e > 4 ? 3.4 : 1.3);
    // assistants stay level with the last defender in their half
    const line = (end: number) => { const xs = this.players.filter(p => p.dir === -end).map(p => p.x * end).sort((m, n) => n - m); return end * clamp(Math.max(xs[1], Math.min(HL, this.ball.x * end)), 0, HL); }; for (const [q, end, z] of [[a1, -1, HW + 0.75], [a2, 1, -HW - 0.75]] as const) { const x = line(end), k = Math.abs(x - q.x); this.advance(q, dt, x, z, k > 5 ? 5.8 : k > 2 ? 3.4 : 1.4); q.z = z; }
  }
  private moveBall(dt: number) {
    const T = this.touches, t = this.t, b = this.ball; this.last.copy(b); while (this.ti + 1 < T.length && T[this.ti + 1].t <= t) { this.ti++; const n = T[this.ti]; if (n.mode !== 'hold') this.from.set(n.x, n.y, n.z); if (T[this.ti - 1]?.mode === 'hold') this.from.copy(this.handBall(T[this.ti - 1].who!)); if (n.mode !== 'net') b.copy(this.from); const list = this.touches; if (n.mode === 'net') { b.copy(this.from); } n.on?.(); if (this.touches !== list) return; }
    for (const p of this.players) p.carrying = false; const a = T[this.ti]; if (!a) return; const n = T[this.ti + 1]; const u = n ? clamp((t - a.t) / Math.max(1e-4, n.t - a.t)) : 0; const dur = n ? n.t - a.t : 1;
    if (a.mode === 'hold') b.copy(this.handBall(a.who!));
    else if (a.mode === 'carry' && a.who) { const p = a.who; p.carrying = true; const el = t - a.t, per = clamp(0.62 - p.speed * 0.02, 0.44, 0.6), ph = (el / per) % 1, s = Math.sin(p.yaw), c = Math.cos(p.yaw), f = 0.55 + (0.16 + p.speed * 0.085) * 4 * ph * (1 - ph), r = 0.1; v.set(p.x - s * f + c * r, BALL_R, p.z - c * f - s * r); const k0 = ss(0, 0.28, el), k1 = n ? ss(n.t - 0.34, n.t, t) : 0; v.lerpVectors(this.from, v, k0); if (n) { v.x = lerp(v.x, n.x, k1); v.z = lerp(v.z, n.z, k1); } b.copy(v); }
    else if (a.mode === 'net') this.ballInNet(t - a.t);
    else if (a.mode === 'stop' || !n) { b.copy(this.from); }
    else { const f = this.from; const e = a.mode === 'roll' ? u * (1.32 - 0.32 * u) : u * (1.1 - 0.1 * u); b.x = lerp(f.x, n.x, e); b.z = lerp(f.z, n.z, e); if (a.curve) { const l = Math.hypot(n.x - f.x, n.z - f.z) || 1, k = a.curve * 4 * u * (1 - u); b.x += (n.z - f.z) / l * k; b.z -= (n.x - f.x) / l * k; } if (a.mode === 'air') { const s = u * dur, v0 = (n.y - f.y + 0.5 * G * dur * dur) / dur; b.y = Math.max(BALL_R, f.y + v0 * s - 0.5 * G * s * s); } else b.y = lerp(f.y, n.y, Math.min(1, u * 3)); }
    if (dt > 0) { this.ballV.subVectors(b, this.last).divideScalar(dt); if (this.ballV.lengthSq() > 2500) this.ballV.set(0, 0, 0); const sp = Math.hypot(this.ballV.x, this.ballV.z); if (sp > 0.05 && a.mode !== 'hold') { v.set(this.ballV.z / sp, 0, -this.ballV.x / sp); const w = a.mode === 'air' ? Math.min(28, sp * 0.9) : sp / BALL_R; Q.setFromAxisAngle(v, w * dt); this.ballQ.premultiply(Q).normalize(); } }
  }
  private handBall(p: Footballer) { const l = p.h.handWorld('left', new THREE.Vector3()), r = p.h.handWorld('right', new THREE.Vector3()); l.add(r).multiplyScalar(0.5); l.addScaledVector(p.h.facing(r), 0.05); l.y = Math.max(BALL_R, l.y); return l; }
  /** the net catches the ball: it drags the mesh out, is thrown back a little, drops and rolls to rest */
  private ballInNet(s: number) { const h = this.netHit!, b = this.ball, V0 = this.netV, d = h.end; const depth = NET_D * clamp(1.05 - h.y / GOAL_H * 0.55, 0.45, 1) + 0.3; const vx = Math.max(8, Math.abs(V0.x)), tau = depth / vx; const go = depth * (1 - Math.exp(-s / tau)), back = 0.75 * ss(0.12, 1.3, s); b.x = d * (HL + go - back); b.z = clamp(h.z + V0.z * tau * (1 - Math.exp(-s / tau)) * 0.8, -GOAL_W / 2 + 0.2, GOAL_W / 2 - 0.2); let y = h.y, vy = Math.min(1.5, V0.y * 0.25); let q = Math.max(0, s - 0.1); for (let i = 0; i < 4; i++) { const tf = (vy + Math.sqrt(vy * vy + 2 * G * (y - BALL_R))) / G; if (q < tf) { b.y = y + vy * q - 0.5 * G * q * q; break; } q -= tf; vy = 0.42 * Math.abs(vy - G * tf); y = BALL_R; b.y = BALL_R; if (vy < 0.5) break; } h.p = Math.exp(-s * 1.5) * (0.75 + 0.25 * Math.cos(s * 17)) * clamp(s / 0.05); }
}
const Q = new THREE.Quaternion(); void LINE_X; void LINE_Z;
