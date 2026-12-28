/**
 * Walking and running. `gait()` gives the pose of one phase of a stride at any speed; `Feet` keeps the shoes where they were put down.
 * The tables come from fitting the knee, thigh and foot angles of the IK legs to normal gait curves, with the pelvis height as a free curve.
 * Phase 0 is the left heel touching the ground, 0.5 the right one. Speeds are those of the 1.75 m reference body.
 */
import * as THREE from 'three'; import { clamp, hash, lerp, PI, ss, TAU } from './math'; import { ANKLE } from './rig';
import { HD, headR, hips, HP, HR, LL, LN, setArm, SHR, SPN, spine, type Pose } from './pose';
/** what a clip changes about the plain gait; factors default to 1, offsets to 0 */
export interface Gait { /** speed at rate 1, m/s */ v: number; /** seconds per stride (two steps) at that speed */ T: number; run?: boolean; arm?: number; lift?: number; lean?: number; /** hips lower by this many metres */ low?: number }
/** how one person moves. Factors around 1 */
export interface Style { /** length of a step */ step: number; arm: [number, number]; /** extra elbow bend */ elbow: number; /** bent upper back, radians */ stoop: number; lift: number; /** toes turned out, radians */ out: number; width: number; sway: number; list: number; twist: number; /** arms held away from the body */ abd: number; lag: number }
export const PLAIN: Style = { step: 1, arm: [1, 1], elbow: 0, stoop: 0, lift: 1, out: 0.09, width: 0.052, sway: 1, list: 1, twist: 1, abd: 0, lag: 0 };
export function styleOf(o: { seed: number; f: boolean; age: 'child' | 'young' | 'adult' | 'old'; build: number; tote?: boolean; pack?: boolean }): Style {
  const h = (k: number) => hash(o.seed * k + k) * 2 - 1, old = o.age === 'old', child = o.age === 'child', fat = clamp((o.build - 0.5) / 0.45), a = (old ? 0.68 : child ? 1.15 : 1) * (1 + 0.2 * h(3.3)) * (o.f ? 0.95 : 1), d = 0.14 * h(6.7);
  return { step: (old ? 0.86 : child ? 0.92 : 1) * (o.f ? 0.965 : 1) * (1 + 0.035 * h(2.9)), arm: [a * (1 + d), a * (1 - d) * (o.tote ? 0.4 : 1)], elbow: 0.07 * h(5.1) + (old ? 0.12 : 0), stoop: (old ? 0.13 + 0.05 * h(8.3) : child ? -0.01 : 0.02 * h(8.3)) + (o.pack ? 0.03 : 0), lift: old ? 0.82 : child ? 1.08 : 1, out: 0.09 + 0.05 * h(7.7) + (old ? 0.05 : 0) - (o.f ? 0.02 : 0), width: (o.f ? 0.043 : 0.053) + (old ? 0.012 : 0) + 0.018 * fat + (child ? -0.004 : 0), sway: (old ? 1.25 : 1) + 0.35 * fat, list: (o.f ? 1.25 : 0.85) * (old ? 0.7 : 1), twist: (o.f ? 1.1 : 0.95) * (old ? 0.7 : 1) * (o.pack ? 0.8 : 1), abd: 0.05 * fat + (o.f ? 0.03 : 0.01 * h(9.1)), lag: 0.012 * h(4.1) };
}
// ---------- tables: one row per speed, blended in between ----------
const N0 = 33, /* columns */ V = 0, DUTY = 1, STRIKE = 2, OFF = 3, FRONT = 4, HO = 5, PW = 6, HY = 7, ZB = 12, YB = 15, PB = 18, YAW = 21, LIST = 22, SWAY = 23, LEAN = 24, ARM = 25, ARMC = 26, ELB = 27, ELA = 28, TRUNK = 29, WID = 30, DOWN = 31, TOE = 32;
const WALK = [ // speed, share of the stride on the ground, foot pitch at contact and at push-off | stance: share in front, heel-off, its power | pelvis height + 2 harmonics | swing bumps: z, y, pitch | pelvis turn, list, sway | lean, arm swing, its centre, elbow, its swing, trunk turn, width, foot-flat time, toes up
  [0.12, 0.7, -0.05, 0.3, 0.43, 0.6, 2.2, -0.003, -0.001, 0, 0, 0, 0.01, 0.03, 0, 0.0, 0.01, 0.005, -0.1, -0.08, -0.02, 0.01, 0.012, 0.014, 0, 0.02, 0, 0.18, 0.01, 0.01, 1.2, 0.13, 0.05],
  [0.5, 0.645, -0.2, 0.8, 0.41, 0.5551, 2.6, -0.0064, -0.0051, -0.0007, 0.0004, -0.0001, 0.0344, 0.2253, 0.0012, -0.0045, 0.0351, 0.0217, -0.5329, -0.3435, -0.096, 0.035, 0.03, 0.024, 0.005, 0.12, -0.03, 0.2, 0.05, 0.03, 1.1, 0.13, 0.15],
  [0.9, 0.622, -0.28, 0.95, 0.4184, 0.5904, 2.3707, -0.014, -0.0116, -0.0023, 0.0003, 0, 0.0299, 0.1387, 0.0099, 0.0094, 0.0506, 0.0349, -0.6377, -0.3018, -0.0696, 0.052, 0.048, 0.024, 0.012, 0.21, -0.05, 0.21, 0.09, 0.045, 1, 0.13, 0.18],
  [1.35, 0.6, -0.36, 1.06, 0.427, 0.6386, 2.1158, -0.0247, -0.02, -0.0043, 0, 0.0003, 0.03, 0.1244, 0.0062, 0.0468, 0.0738, 0.0704, -0.7796, -0.4573, -0.1108, 0.072, 0.062, 0.021, 0.03, 0.31, -0.07, 0.25, 0.13, 0.06, 1, 0.13, 0.18],
  [1.85, 0.578, -0.42, 1.13, 0.4314, 0.6558, 2.0454, -0.0372, -0.0292, -0.0048, -0.0003, 0.0003, 0, 0.1224, 0, 0.0893, 0.0704, 0.1139, -0.9027, -0.6037, -0.14, 0.1, 0.072, 0.017, 0.06, 0.41, -0.07, 0.36, 0.2, 0.08, 0.92, 0.13, 0.18],
  [2.4, 0.552, -0.46, 1.18, 0.4332, 0.6267, 2.4548, -0.0469, -0.0356, -0.0021, -0.0004, 0.0005, -0.0152, 0.1857, -0.01, 0.1317, 0.0423, 0.154, -1.1627, -0.8134, -0.2317, 0.135, 0.075, 0.014, 0.09, 0.5, -0.06, 0.55, 0.27, 0.1, 0.8, 0.13, 0.18]];
const RUN = [
  [2.4, 0.39, -0.14, 1, 0.3015, 0.5459, 1.3, -0.04, 0.0229, -0.0187, 0, 0, 0.0548, 0.1234, 0.0273, 0.0522, 0.1019, 0.0673, -0.2207, 0.154, 0.3706, 0.08, 0.05, 0.012, 0.14, 0.36, -0.16, 1.4, 0.1, 0.09, 0.75, 0.16, 0.05],
  [3.5, 0.335, -0.12, 1.08, 0.3237, 0.6136, 1.3, -0.055, 0.0172, -0.0287, 0, 0, 0.2072, 0.0328, 0.1237, 0.1224, 0.1806, 0.1103, -0.8838, -0.1249, -0.0753, 0.11, 0.055, 0.01, 0.19, 0.5, -0.2, 1.48, 0.13, 0.12, 0.68, 0.16, 0.05],
  [5.4, 0.258, -0.02, 1.15, 0.3201, 0.62, 1.3684, -0.081, 0.0016, -0.0296, 0, 0, 0.2426, 0, 0.1315, 0.2322, 0.2053, 0.1772, -2.0717, -0.7203, -0.8687, 0.14, 0.055, 0.007, 0.26, 0.72, -0.2, 1.5, 0.17, 0.15, 0.6, 0.16, 0.05],
  [7.2, 0.225, 0.1, 1.2, 0.2709, 0.4542, 1.4388, -0.0502, -0.0035, -0.0221, 0, 0, 0.0586, 0.1362, 0.013, 0.3936, 0.1811, 0.1997, -1.9849, -0.4723, -0.7969, 0.17, 0.05, 0.005, 0.32, 0.95, -0.12, 1.55, 0.25, 0.18, 0.5, 0.16, 0]];
const g = new Float64Array(N0);
const pick = (T: number[][], v: number) => { let i = 0; while (i < T.length - 2 && v > T[i + 1][V]) i++; const a = T[i], b = T[i + 1], k = clamp((v - a[V]) / (b[V] - a[V])); for (let c = 0; c < N0; c++) g[c] = a[c] + (b[c] - a[c]) * k; };
const LOW = 0.3;
/** strides per second at ground speed v: people go faster with longer and quicker steps in about equal parts */
export function cadence(G: Gait, v: number, step = 1) { const w = Math.max(v, LOW), e = G.run ? (G.v > 6 ? 0.5 : 0.15) : 0.4; let k = Math.pow(w / G.v, e); if (!G.run && w > 1.85) k *= 1 + 0.12 * (w - 1.85); return k / (G.T * step) * Math.min(1, v / LOW); }
// ---------- the foot rolling over heel, ball and toes ----------
const HZ = 0.064, JZ = -0.121, JY = -0.066, TM = 0.68, TIP = 0.062; let oy = 0, oz = 0;
/** ankle offset of a foot pitched by a (heel up +) while the part on the ground stays put; result in oy, oz */
function roll(a: number) { const c = Math.cos(a), s = Math.sin(a); if (a <= 0) { oy = 0.088 * c - HZ * s - 0.088; oz = HZ - 0.088 * s - HZ * c; return; } oy = JY - JY * c - JZ * s; oz = JZ + JY * s - JZ * c; if (a > TM) { const d = a - TM; oy += TIP * Math.sin(d) - 0.022 * (1 - Math.cos(d)); oz -= TIP * (1 - Math.cos(d)) + 0.022 * Math.sin(d); } }
/** filled by the last gait(): stance share and foot phase (0 contact) of both feet */
export const step = { duty: 0.6, f: [0, 0.5] };
const wrap = (x: number) => x - Math.floor(x); let fz = 0, fy = 0, fp = 0, ft = 0;
function foot(f: number, st: number, lift: number) {
  const duty = g[DUTY], strike = g[STRIKE], off = g[OFF], ho = g[HO], pw = g[PW], zF = -st * g[FRONT]; if (f < duty) { const u = f / duty; let a = u < g[DOWN] ? strike * (1 - ss(0, g[DOWN], u)) : 0; if (u > ho) a += off * Math.pow((u - ho) / (1 - ho), pw); roll(a); fz = zF + st * u + oz; fy = oy; fp = a; ft = strike > 0 && u < g[DOWN] ? -a : -clamp(a, 0, TM); return; }
  const u = (f - duty) / (1 - duty), r = (1 - duty) / duty, mp = off * pw / (1 - ho) * r, E = 1e-3; roll(off); const y0 = oy, z0 = oz; roll(off - mp * E); const vy = (y0 - oy) / E, vz = (z0 - oz) / E; roll(strike); const u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = 1 - h0, h3 = u3 - u2, sn = Math.sin(PI * u), B = sn * sn, c1 = Math.cos(PI * u), c2 = 2 * c1 * c1 - 1;
  fz = (zF + st + z0) * h0 + (st * r + vz) * h1 + (zF + oz) * h2 + st * r * 0.75 * h3 + B * (g[ZB] + g[ZB + 1] * c1 + g[ZB + 2] * c2); fy = y0 * h0 + vy * h1 + oy * h2 - 0.05 * h3 + B * (g[YB] + g[YB + 1] * c1 + g[YB + 2] * c2) * lift; fp = off * h0 + mp * h1 + strike * h2 + B * (g[PB] + g[PB + 1] * c1 + g[PB + 2] * c2); ft = -TM * (1 - ss(0, 0.35, u)) - g[TOE] * ss(0.5, 0.95, u);
}
const CO = (x: number) => Math.cos(TAU * x);
const armO = { f: [0, 0, 0] as [number, number, number], n: [-0.85, 0, 0.4] as [number, number, number], pole: [0, 0, 1] as [number, number, number], curl: 0.4 };
/** arm by angles: swing (+ forward), out, elbow; the hand trails the forearm by `drag` */
export function hang(p: Pose, s: number, sw: number, abd: number, flex: number, inn: number, curl: number, drag: number) { const ca = Math.cos(abd), sa = Math.sin(abd), a2 = sw + flex, a3 = a2 - drag, sf = Math.sin(flex); let dx = sa * 0.8 - inn * sf, dy = -Math.cos(a2) * ca, dz = -Math.sin(a2) * ca; const l = 1 / Math.hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l; armO.f[0] = dx - 0.06; armO.f[1] = -Math.cos(a3) * ca; armO.f[2] = -Math.sin(a3) * ca; armO.n[2] = 0.42 - 0.3 * sf; armO.n[1] = -0.25 * sf; armO.pole[0] = 0.25 + abd * 0.6; armO.pole[1] = 0.1 - Math.sin(sw) * 0.6; armO.curl = curl; setArm(p, s, 0.186 + sa * 0.285 + dx * 0.25, 1.392 - ca * Math.cos(sw) * 0.285 + dy * 0.25, 0.012 - ca * Math.sin(sw) * 0.285 + dz * 0.25, armO); }
export function gait(p: Pose, ph: number, G: Gait, c: { v?: number; s?: Style }, armsOn = true) {
  const S = c.s ?? PLAIN, run = !!G.run, v = Math.max(c.v ?? G.v, LOW); pick(run ? RUN : WALK, v); const duty = step.duty = g[DUTY], st = v / cadence(G, v, S.step) * duty, w = S.width * g[WID], lift = S.lift * (G.lift ?? 1);
  for (let s = 0; s < 2; s++) { const f = step.f[s] = wrap(ph + (s ? 0.5 : 0)), m = s ? 1 : -1, b = LL + s * LN; foot(f, st, lift); const u = f > duty ? (f - duty) / (1 - duty) : 0, side = w + (u ? (run ? 0.008 : 0.014) * Math.sin(PI * u) : 0); p[b] = side * m; p[b + 1] = fy + ANKLE; p[b + 2] = fz + 0.016; p[b + 3] = fp; p[b + 4] = -m * (S.out * (run ? 0.6 : 1) - (u ? 0.05 * Math.sin(PI * u) : 0)); p[b + 5] = -m * 0.02; p[b + 6] = ft; }
  const mid = duty * 0.5, k = st / (v / cadence(G, v) * duty), a = TAU * 2 * ph, lean = g[LEAN] + (G.lean ?? 0), yaw = g[YAW] * S.twist, roll1 = g[LIST] * S.list * (CO(ph - mid + 0.03) + 0.16 * CO(3 * (ph - mid) + 0.1)), trunk = g[TRUNK] * S.twist, py = -yaw * CO(ph + 0.02);
  hips(p, -g[SWAY] * S.sway * CO(ph - mid), g[HY] * lerp(0.4, 1, k * k) + (g[HY + 1] * Math.cos(a) + g[HY + 2] * Math.sin(a)) * k * k + g[HY + 3] * Math.cos(2 * a) + g[HY + 4] * Math.sin(2 * a) - (G.low ?? 0), (run ? 0.012 : 0.007) * Math.sin(a + 0.6), lean * 0.35 + 0.01 * Math.sin(a + 0.3), py, roll1);
  const ty = trunk * CO(ph - 0.03), tr = -0.012 * CO(ph - mid), sp = lean * 0.65 + S.stoop + 0.012 * Math.sin(a + 0.3); spine(p, sp, ty - py, tr - roll1); headR(p, -(lean + S.stoop) * 0.92 - 0.014 * Math.sin(a + 1.0), -ty * 0.96, -tr);
  if (!armsOn) return;
  const amp = g[ARM] * (G.arm ?? 1), sh = run ? 0.1 : 0.05;
  for (let s = 0; s < 2; s++) { const o = ph + (s ? 0 : 0.5) - 0.035 - S.lag, q = amp * S.arm[s], wv = CO(o), sw = g[ARMC] * (0.4 + 0.6 * Math.min(1, S.arm[s])) - S.stoop * 0.6 + q * (wv + 0.07 * CO(2 * o)), el = Math.max(0.1, g[ELB] + S.elbow * (run ? 0.4 : 1) + g[ELA] * (G.arm ?? 1) * S.arm[s] * (CO(o - 0.055) + 0.2 * CO(2 * (o - 0.05)))); p[SHR + s] = 0.008 * Math.sin(a + 0.9) + (run ? 0.03 : 0); p[SHR + 2 + s] = sh * q * wv;
    hang(p, s, sw, (run ? 0.2 : 0.075) + S.abd - 0.015 * wv, el, run ? 0.34 + 0.22 * wv : 0.12 + 0.1 * wv, run ? 0.66 : 0.4 + 0.04 * wv, run ? 0.05 : -0.16 * Math.sin(TAU * (o - 0.02)) * Math.min(1, q * 3) - 0.04); }
}

// ---------- feet that stay where they are put ----------
/** 0 free (the clip decides), 1 locomotion, 2 standing: feet stay, and step when the body turns or moves away from them */
export type FeetMode = 0 | 1 | 2;
interface FootS { on: boolean; /** where the flat foot stands in the world, and its heading */ x: number; y: number; z: number; yaw: number; /** what is left of the difference to the clip at the start of a swing or after a change of clip */ d: Float64Array; /** the same, now */ e: Float64Array; /** swing progress at lift-off, or time of a step (-1 none) */ u: number; t: number; T: number; last: Float64Array; /** pushed aside by this much, to go round the other leg */ g: number }
const mk = (): FootS => ({ on: false, x: 0, y: 0, z: 0, yaw: 0, d: new Float64Array(LN), e: new Float64Array(LN), u: 0, t: -1, T: 0.3, last: new Float64Array(LN), g: 0 });
const ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** share of the stride a foot is on the ground */
export const dutyOf = (G: Gait, v: number) => { pick(G.run ? RUN : WALK, Math.max(v, LOW)); return g[DUTY]; };
export class Feet {
  /** multiplies the phase speed so that the clip follows the foot on the ground */ rate = 1; /** optional ground height in world space */ ground: ((x: number, z: number) => number) | null = null; /** how far the body still has to turn, when somebody knows */ left: number | null = null; private yw = 0;
  private F = [mk(), mk()]; private ok = false; private px = 0; private pz = 0; private py = 0; private pyaw = 0; private mode: FeetMode = 0; private yr = 0; private vf = 0; private af = 0; private vh = 0; private slope = 0; private still = 0; private hx = 0; private hz = 0;
  /** the foot that should take the first step: the one further back */ lead(r: number) { const a = this.F[0].last[2], b = this.F[1].last[2]; return Math.abs(a - b) > 0.03 ? (a > b ? 0 : 1) : r > 0.5 ? 1 : 0; }
  private D = 0.6; private beat = 0;
  /** steps keep their rhythm while the body slows down, so that a foot in the air still lands in time */
  tempo(c: number, dt: number) { const a = Math.abs(c); this.beat = a >= this.beat ? a : a + (this.beat - a) * Math.exp(-dt * 2.2); return a < 1e-4 ? c : Math.sign(c) * this.beat * this.rate; }
  /** phase at which another gait goes on from here: running and walking share out the stride differently, so the foot in the air keeps its place */
  match(ph: number, G: Gait, v: number) { const D0 = this.D, D1 = dutyOf(G, v); if (Math.abs(D0 - D1) < 0.08) return ph; const a = wrap(ph), b = wrap(ph + 0.5), ua = a - D0, ub = b - D0; const useA = ua > 0 && ub > 0 ? ua < ub : ua > 0 ? true : ub > 0 ? false : a < b; const f = useA ? a : b, q = f > D0 ? D1 + (f - D0) / (1 - D0) * (1 - D1) : f / D0 * D1; return wrap(useA ? q : q + 0.5); }
  reset() { this.ok = false; this.rate = 1; this.beat = 0; }
  /**
   * P is the pose to change, A the pose of the current clip alone. `m` places the body in the world, `k` metres per authored metre.
   * v = wanted ground speed (authored, signed), w = how far a change to a free clip has got.
   */
  update(dt: number, m: THREE.Matrix4, k: number, mode: FeetMode, P: Pose, A: Pose, v: number, fresh: boolean, w: number) {
    const M = m.elements, X = M[12], Y = M[13], Z = M[14], wk = Math.hypot(M[0], M[2]) || 1, yaw = Math.atan2(-M[2], M[0]), cs = Math.cos(yaw), sn = Math.sin(yaw); k *= wk; const dx = X - this.px, dz = Z - this.pz, dyaw = ang(yaw - this.pyaw), dist = Math.hypot(dx, dz); this.px = X; this.pz = Z; const dy = Y - this.py; this.py = Y; this.pyaw = yaw; this.rate = 1;
    if (!this.ok || dt > 0.13 || dist > 0.5 + dt * 6) { this.yr = this.yw = this.af = this.vf = this.vh = this.slope = this.still = this.hx = this.hz = 0; for (const f of this.F) { f.d.fill(0); f.e.fill(0); f.t = -1; f.g = 0; f.on = false; } this.mode = mode; this.ok = true; this.save(P); return; }
    // how the body moves
    if (dt > 0) { const fw = -(dx * sn + dz * cs) / dt / k, sp = dist / dt / k, q = 1 - Math.exp(-dt * 7); const a = clamp((fw - this.vf) / dt, -9, 9); this.vf = fw; this.vh += (sp - this.vh) * (1 - Math.exp(-dt * 20)); this.af += (a - this.af) * (1 - Math.exp(-dt * 6)); this.yr += (clamp(dyaw / dt, -5, 5) - this.yr) * q; this.yw += (clamp(dyaw / dt, -6, 6) - this.yw) * (1 - Math.exp(-dt * 16)); if (dist > 1e-4) this.slope += (clamp(dy / dist * (fw < 0 ? -1 : 1), -0.7, 0.7) - this.slope) * (1 - Math.exp(-dist * 5)); }
    if (mode === 1) this.still = this.vh < 0.12 * Math.abs(v) ? this.still + dt : 0; const tread = mode === 1 && this.still > 0.1 || mode === 2 && this.vh > 0.9; if (tread) mode = 0;
    const changed = fresh || mode !== this.mode, was = this.mode; this.mode = mode;
    if (mode !== 1) this.beat = 0; if (!mode) { // hand over to the clip
      for (let s = 0; s < 2; s++) { const f = this.F[s], b = LL + s * LN; if (was) { for (let i = 0; i < LN; i++) f.d[i] = f.last[i] - P[b + i]; f.on = false; f.t = 0; } if (f.t >= 0) { f.t += dt; const h = tread ? 1 - ss(0, 0.25, f.t) : 1 - Math.max(w, ss(0, 0.4, f.t)); if (h <= 0) f.t = -1; else for (let i = 0; i < LN; i++) P[b + i] += f.d[i] * h; } } this.hx *= Math.exp(-dt * 8); this.hz *= Math.exp(-dt * 8); P[HP] += this.hx; P[HP + 2] += this.hz; this.save(P); return; }
    if (mode === 1) this.D = step.duty; const gr = this.ground, rev = v < 0, dk = Math.exp(-dt * 13), alt = Math.atan(this.slope), sa = Math.sin(alt), ca = Math.cos(alt); let ex = 0, ez = 0, n = 0; if (mode === 1) this.curve(A, v);
    for (let s = 0; s < 2; s++) {
      const f = this.F[s], o = this.F[1 - s], b = LL + s * LN, d = f.d, e = f.e; for (let i = 0; i < LN; i++) P[b + i] = A[b + i]; // legs do not cross-fade: what is left over fades instead
      if (changed) for (let i = 0; i < LN; i++) { if (i === 1 && f.on) continue; /* a planted foot: height above its spot */ e[i] = d[i] = f.last[i] - A[b + i]; if (i === 4) d[i] = e[i] = ang(d[i]); if (i === 3 && f.on) e[i] = d[i] += alt; } if (changed && !f.on) { for (let i = 0; i < LN; i++) SW[b + i] = f.last[i]; this.rest(f, b, SW, A, X, Y, Z, cs, sn, k, sa, alt); }
      const F = step.f[s], D = step.duty, swing = mode === 1 && F >= D, u = swing ? (rev ? 1 - (F - D) / (1 - D) : (F - D) / (1 - D)) : 0;
      if (changed && !f.on && mode === 1 && f.t < 0) f.u = Math.min(u, 0.85);
      if (changed && !f.on && f.t < 0 && (mode === 2 || F < D && (e[1] > 0.02 || Math.abs(e[3]) > 0.3))) this.begin(f, mode === 2 ? 0.26 : 0.15, 0); // finish the step that was under way
      if (f.on) { // planted: the ball or heel on the ground does not move
        for (const i of ROLL) e[i] *= dk; const pit = A[b + 3] + e[3] + (mode === 1 ? clamp(this.slope, 0, 0.5) * 1.5 * ss(0.5, 1, F / D) : 0); /* uphill the heel rises sooner */ roll(pit); const lx = f.x - X, lz = f.z - Z, rx = (cs * lx - sn * lz) / k, rz = (sn * lx + cs * lz) / k, ry = (f.y - Y) / k, fy0 = ang(f.yaw - yaw), z1 = oz * ca + (0.088 + oy) * sa, y1 = (0.088 + oy) * ca - oz * sa; const tx = rx + Math.sin(fy0) * z1, tz = rz + Math.cos(fy0) * z1; e[0] = tx - A[b]; e[2] = tz + 0.016 - A[b + 2]; e[4] = ang(fy0 - A[b + 4]); const ty = ry + y1; P[b + 1] = ty + e[1]; P[b] = tx; P[b + 2] = tz + 0.016; P[b + 3] = pit - alt; P[b + 4] = fy0; P[b + 5] = A[b + 5] + e[5]; P[b + 6] = Math.min(A[b + 6] + e[6], pit > 0 ? -Math.min(TM, pit) : 9);
        const far = Math.hypot(e[0], e[2]); ex += e[0]; ez += e[2]; n++;
        if (mode === 1) { if (swing) { f.on = false; f.u = u; this.rest(f, b, P, A, X, Y, Z, cs, sn, k, sa, alt); } /* lift-off */ else if (!changed) { const lead = e[2] / Math.max(0.2, Math.abs(v) * 0.55); this.rate *= 1 + clamp((rev ? -lead : lead) * 1.6, -0.3, 0.7); } const tw = Math.max(Math.abs(e[4]), Math.abs(fy0) - 0.1); if (f.on && (far > 0.34 || tw > 0.75) && (o.on || far > 0.38 || tw > 1.05)) { this.rest(f, b, P, A, X, Y, Z, cs, sn, k, sa, alt); this.begin(f, 0.2, 0.06); } }
        else { const lifted = A[b + 1] > ANKLE + 0.004, away = far > 0.105 || Math.abs(e[4]) > 0.42, other = o.t < 0 || o.t > o.T * 0.8, worse = o.on ? far + Math.abs(e[4]) * 0.25 >= Math.hypot(o.e[0], o.e[2]) + Math.abs(o.e[4]) * 0.25 - 1e-6 : true; if (away && other && worse || lifted && far > 0.004) { this.rest(f, b, P, A, X, Y, Z, cs, sn, k, sa, alt); this.begin(f, clamp(0.3 + far * 0.25 - Math.abs(this.yr) * 0.03, 0.2, 0.42), 0.045 + 0.07 * far); } }
      } else if (f.t >= 0) { // a step of its own, timed
        f.t += dt; const q = clamp(f.t / f.T), h = 1 - ss(0.06, 0.94, q), up = f.u * Math.sin(PI * Math.pow(q, 0.6)); for (let i = 0; i < LN; i++) { e[i] = d[i] * h; P[b + i] = A[b + i] + e[i]; } this.apart(dt, s, b, P, X, Z, cs, sn, k); P[b + 1] += up; this.terrain(b, P, A, X, Y, Z, cs, sn, k, sa, alt); const pk = f.u * 5 * Math.sin(PI * Math.pow(q, 0.5)) * (1 - q); P[b + 3] += pk; P[b + 1] += pk * 0.1; P[b + 6] -= pk * 0.8; roll(P[b + 3] + alt); P[b + 1] = Math.max(P[b + 1], 0.088 + oy + this.gy); if (q >= 1) { f.t = -1; if (mode === 2 || F < D) this.plant(f, b, P, X, Y, Z, cs, sn, yaw, k, alt); else { f.u = u; d.fill(0); } }
      } else if (swing) { const q = clamp((u - f.u) / Math.max(0.12, 0.92 - f.u)), h = 1 - ss(0, 1, q); for (let i = 0; i < LN; i++) { e[i] = d[i] * h; P[b + i] = A[b + i] + e[i]; } this.apart(dt, s, b, P, X, Z, cs, sn, k); this.terrain(b, P, A, X, Y, Z, cs, sn, k, sa, alt); roll(P[b + 3] + alt); const low = 0.088 + oy + 0.014 * Math.sin(PI * u) + this.gy - P[b + 1]; if (low > 0) P[b + 1] += low * ss(0, 0.06, u); const pt = Math.min(TM, P[b + 3] + alt); if (P[b + 6] > -pt) P[b + 6] += (-pt - P[b + 6]) * (1 - ss(0, 0.035, -low)); /* toes bend while they are near it */ /* the toes clear the ground */ }
      else { for (let i = 0; i < LN; i++) P[b + i] += e[i]; this.apart(dt, s, b, P, X, Z, cs, sn, k); this.terrain(b, P, A, X, Y, Z, cs, sn, k, sa, alt); this.plant(f, b, P, X, Y, Z, cs, sn, yaw, k, alt); }
    }
    if (mode === 1) this.rate *= 1 + 0.35 * ss(1, 4.5, Math.abs(this.yw)); // shorter, quicker steps in a turn
    // the pelvis goes with the feet, and the body leads and leans into what it is doing
    const q = 1 - Math.exp(-dt * 7), hold = n < 2 ? 0 : mode === 2 ? 0.55 : 0.3; this.hx += (clamp(ex / 2, -0.12, 0.12) * hold - this.hx) * q; this.hz += (clamp(ez / 2, -0.2, 0.2) * hold - this.hz) * q; P[HP] += this.hx; P[HP + 2] += this.hz;
    const bk = 0.02 + 0.016 * Math.abs(this.vf), bank = clamp(-this.vf * this.yr / 9.8 * 0.28, -bk, bk), push = clamp(this.af * 0.022, -0.09, 0.12), yr = clamp(this.yr, -2.6, 2.6); P[HP] += bank * 0.85; P[HR + 2] += bank * 0.75; P[SPN + 2] += bank * 0.2; P[HD + 2] -= bank * 0.6; P[HP + 2] -= push * 0.3; P[HR] += push * 0.4; P[SPN] += push * 0.6; P[HD] -= push * 0.7; P[SPN + 1] += yr * 0.05; P[HD + 1] += yr * 0.11; this.save(P);
  }
  private gy = 0;
  /** a foot in the air goes round the standing leg, not through it */
  private apart(dt: number, s: number, b: number, P: Pose, X: number, Z: number, cs: number, sn: number, k: number) { const f = this.F[s], o = this.F[1 - s], m = s ? 1 : -1; let want = 0; if (o.on) { const lx = o.x - X, lz = o.z - Z, ox = (cs * lx - sn * lz) / k, oz = (sn * lx + cs * lz) / k, near = 1 - ss(0.12, 0.5, Math.abs(P[b + 2] - 0.016 - oz)), lack = GAP - m * (P[b] - ox); if (lack > 0) want = Math.min(lack, 0.22) * near; } f.g += (want - f.g) * (1 - Math.exp(-dt * 27)); P[b] += m * f.g; }
  /** in a turn the steps lie on a curve: each foot goes where the body will be when it stands on it, facing the way it will face */
  private curve(A: Pose, v: number) { const w = this.yw, left = this.left; if (Math.abs(w) < 0.05 && Math.abs(left ?? 0) < 0.05) return; for (let s = 0; s < 2; s++) { const b = LL + s * LN, x = A[b], z = 0.016 - A[b + 2], T = z / (Math.sign(v) * Math.max(0.5, Math.abs(v))); let a = w * T; if (T > 0 && left !== null) a = left * (1 - Math.exp(-5 * T)); a = clamp(a, -0.6, 0.6); if (Math.abs(a) < 1e-4) continue; const c = Math.cos(a), n = Math.sin(a), r = z / a; A[b] = x * c - r * (1 - c); A[b + 2] = 0.016 - x * n - r * n; A[b + 4] += a; } }
  /** a foot in the air follows the slope or the steps under it */
  private terrain(b: number, P: Pose, A: Pose, X: number, Y: number, Z: number, cs: number, sn: number, k: number, sa: number, alt: number) { const gr = this.ground, x = A[b], z = A[b + 2]; this.gy = gr ? (gr(X + (cs * x + sn * z) * k, Z + (cs * z - sn * x) * k) - Y) / k : -z * this.slope; P[b + 1] += this.gy; P[b + 2] += 0.088 * sa; P[b + 3] -= alt; }
  /** what the foot differs from the clip on this ground */
  private rest(f: FootS, b: number, P: Pose, A: Pose, X: number, Y: number, Z: number, cs: number, sn: number, k: number, sa: number, alt: number) { const d = f.d; for (let i = 0; i < LN; i++) d[i] = P[b + i] - A[b + i]; this.terrain(b, SINK, A, X, Y, Z, cs, sn, k, sa, alt); d[1] -= this.gy; d[2] -= 0.088 * sa; d[3] += alt; d[4] = ang(d[4]); f.e.set(d); f.g = 0; }
  /** starts a timed step from where the foot is now */
  private begin(f: FootS, T: number, up: number) { f.on = false; f.t = 0; f.T = T; f.u = up; }
  private plant(f: FootS, b: number, P: Pose, X: number, Y: number, Z: number, cs: number, sn: number, yaw: number, k: number, alt: number) { const pit = P[b + 3] + alt, fy0 = P[b + 4]; roll(pit); const sa = Math.sin(alt), ca = Math.cos(alt), o1 = oz * ca + (0.088 + oy) * sa, x = P[b] - Math.sin(fy0) * o1, z = P[b + 2] - 0.016 - Math.cos(fy0) * o1; f.on = true; f.g = 0; f.t = -1; f.x = X + (cs * x + sn * z) * k; f.z = Z + (cs * z - sn * x) * k; f.yaw = yaw + fy0; const y = P[b + 1] - (0.088 + oy) * ca + oz * sa, g0 = this.ground ? this.ground(f.x, f.z) - Y : -z * this.slope * k; f.y = Y + g0; f.e.fill(0); f.e[1] = clamp(y - g0 / k, -0.2, 0.2); }
  private save(P: Pose) { for (let s = 0; s < 2; s++) { const l = this.F[s].last, b = LL + s * LN; for (let i = 0; i < LN; i++) l[i] = P[b + i]; } }
}
const GAP = 0.09, ROLL = [1, 3, 5, 6], SINK = new Float32Array(LL + 2 * LN) as Pose, SW = new Float32Array(LL + 2 * LN) as Pose;
