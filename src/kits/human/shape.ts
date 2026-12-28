/** Anatomical body as smooth-blended profile fields + ray-projected lofts. Clothes are the same field with eased tables, so layers stay concentric. */
import { ANKLE, ARM_D, ARM_E, L_FORE, L_UP, arm, leg, UP, type Rig } from './rig';
import { clamp, lerp, noise2, smin, ss, Table, type V3 } from './math';
export type Field = (x: number, y: number, z: number) => number;
export interface BodyParams { sex: 'm' | 'f'; build: number; child: boolean }
const sq = (v: number) => v * v;
export class Shape {
  torso: Table; arm: Table; leg: Table; bust = 0; bustY = 1.276; glute = 0; shX: number; shY: number; shZ: number; fold: Field | null = null; ease = 0; /** cloth spans the chest up to this |x| instead of dipping between the breasts */ bridge = 0; kArm = 0.034; kLeg = 0.035; armOn = true; legOn = true; torsoOn = true; /** when set, the arm is cut by the armhole plane at this distance from the shoulder */ armCap: number | null = null;
  constructor(public rig: Rig, public bp: BodyParams, t?: { torso: Table; arm: Table; leg: Table }) {
    const s = rig.bind[arm(1, UP)]; this.shX = s[0]; this.shY = s[1]; this.shZ = s[2]; const f = bp.sex === 'f', b = bp.build, c = bp.child, w = (r: number[]) => r;
    // torso rows: y, half width, front depth, back depth, centre z, (superellipse exponent)
    this.torso = t?.torso ?? new Table((f ? [
      [0.79, 0.10, 0.045, 0.06, 0.005, 2], [0.84, 0.150, 0.085, 0.105, 0.005, 2.2], [0.90, 0.170, 0.094, 0.122, 0.005, 2.25], [0.96, 0.162, 0.094, 0.108, 0.008, 2.2], [1.03, 0.136, 0.088, 0.082, 0.012, 2.1], [1.10, 0.119, 0.080, 0.074, 0.016, 2.1], [1.17, 0.122, 0.078, 0.079, 0.018, 2.1], [1.25, 0.134, 0.086, 0.088, 0.02, 2.2], [1.33, 0.138, 0.086, 0.094, 0.021, 2.3], [1.39, 0.136, 0.072, 0.088, 0.022, 2.3], [1.425, 0.130, 0.057, 0.077, 0.024, 2.2], [1.448, 0.114, 0.051, 0.070, 0.027, 2.1], [1.468, 0.086, 0.047, 0.060, 0.030, 2.05], [1.485, 0.061, 0.046, 0.053, 0.032, 2], [1.51, 0.050, 0.045, 0.050, 0.034, 2], [1.60, 0.042, 0.04, 0.045, 0.036, 2],
    ] : [
      [0.79, 0.10, 0.05, 0.06, 0.005, 2], [0.84, 0.148, 0.09, 0.10, 0.005, 2.3], [0.90, 0.160, 0.096, 0.112, 0.005, 2.4], [0.96, 0.157, 0.098, 0.102, 0.008, 2.4], [1.03, 0.140, 0.096, 0.086, 0.012, 2.4], [1.10, 0.133, 0.092, 0.079, 0.016, 2.4], [1.17, 0.140, 0.095, 0.086, 0.018, 2.4], [1.25, 0.158, 0.104, 0.097, 0.02, 2.4], [1.33, 0.166, 0.106, 0.106, 0.021, 2.5], [1.39, 0.164, 0.088, 0.100, 0.022, 2.5], [1.43, 0.154, 0.064, 0.088, 0.024, 2.2], [1.450, 0.140, 0.058, 0.080, 0.027, 2.1], [1.473, 0.108, 0.054, 0.069, 0.030, 2.05], [1.492, 0.074, 0.052, 0.062, 0.031, 2], [1.52, 0.058, 0.052, 0.057, 0.034, 2], [1.60, 0.048, 0.045, 0.05, 0.036, 2],
    ]).map(r => { const y = r[0]; const belly = Math.exp(-sq((y - 1.06) / 0.13)), hip = Math.exp(-sq((y - 0.93) / 0.1)), ch = Math.exp(-sq((y - 1.3) / 0.12)), nk = ss(1.44, 1.5, y); const k = b - 0.35; if (c) { r[1] *= 0.93 - nk * 0.12; r[2] *= 0.95 - nk * 0.12; r[3] *= 0.86 - nk * 0.1; } r[1] += k * (0.075 * belly + 0.05 * hip + 0.035 * ch + 0.012 * nk); r[2] += Math.max(0, k) * (0.15 * belly + 0.03 * ch) + k * 0.02 + Math.min(0, k) * 0.03 * belly; r[3] += k * (0.05 * belly + 0.06 * hip + 0.04 * ch) + k * 0.01 * nk; return w(r); }));
    // arm rows: distance from the shoulder, radius across (up/down), radius front/back, offset across, offset z
    const am = (f ? 0.80 : 1) * (c ? 0.86 : 1) * (0.94 + b * 0.22);
    this.arm = t?.arm ?? new Table([[-0.09, 0.018, 0.034, 0.0, 0], [-0.05, 0.033, 0.045, 0.0, 0], [-0.02, 0.042, 0.052, 0, 0], [0.03, 0.043, 0.052, 0.001, 0], [0.09, 0.041, 0.050, 0.002, 0], [0.16, 0.038, 0.046, 0, -0.002], [0.23, 0.037, 0.043, 0, 0], [0.285, 0.036, 0.041, 0, 0.003], [0.34, 0.040, 0.044, 0.001, 0], [0.40, 0.035, 0.038, 0, 0], [0.47, 0.026, 0.030, 0, 0], [0.525, 0.020, 0.026, 0, 0], [0.56, 0.0175, 0.027, 0, 0], [0.62, 0.014, 0.03, 0, 0]].map(r => [r[0], r[1] * lerp(am, 1, r[0] > 0.5 ? 0.35 : 0), r[2] * lerp(am, 1, r[0] > 0.5 ? 0.35 : 0), r[3], r[4]]));
    // leg rows (by height): radius x, front, back, centre x offset from the hip joint, centre z
    const lm = (f ? 0.97 : 1) * (c ? 0.84 : 1) * (0.93 + b * 0.22);
    this.leg = t?.leg ?? new Table([[0.0, 0.036, 0.040, 0.044, 0.008, 0.018], [0.06, 0.035, 0.040, 0.046, 0.007, 0.018], [0.10, 0.034, 0.038, 0.045, 0.006, 0.018], [0.16, 0.036, 0.037, 0.047, 0.005, 0.014], [0.24, 0.046, 0.040, 0.062, 0.005, 0.010], [0.33, 0.056, 0.044, 0.075, 0.006, 0.006], [0.41, 0.053, 0.046, 0.064, 0.004, 0.002], [0.49, 0.052, 0.055, 0.052, 0.002, -0.004], [0.56, 0.058, 0.060, 0.058, 0.001, -0.002], [0.66, 0.069, 0.074, 0.072, 0, 0], [0.76, 0.079, 0.085, 0.084, -0.001, 0.003], [0.84, 0.085, 0.090, 0.094, -0.002, 0.005], [0.93, 0.082, 0.085, 0.095, -0.006, 0.005], [1.0, 0.06, 0.06, 0.07, -0.01, 0.005]].map(r => [r[0], r[1] * lm, r[2] * lm, r[3] * lm, r[4], r[5]]));
    this.bust = f && !c ? 0.046 + b * 0.02 : 0; this.glute = c ? 0 : f ? 0.078 : 0.07;
  }
  clone(): Shape { const s = new Shape(this.rig, this.bp, { torso: this.torso, arm: this.arm, leg: this.leg }); Object.assign(s, { bust: this.bust, glute: this.glute, bustY: this.bustY, ease: this.ease, bridge: this.bridge }); return s; }
  easeTorso(fn: (y: number) => number) { this.torso = this.torso.map(r => { const e = fn(r[0]); r[1] += e; r[2] += e; r[3] += e; return r; }); return this; }
  /** hang from the widest point above (cloth drapes instead of clinging) */
  drape(yTop: number, k: number, kBack = k, kSide = k) { const T = this.torso; const w = T.get(yTop, 0), f = T.get(yTop, 1), b = T.get(yTop, 2) ; this.torso = T.map(r => { if (r[0] < yTop) { const u = 1; r[1] = Math.max(r[1], lerp(r[1], w * u, kSide)); r[2] = Math.max(r[2], lerp(r[2], f + (r[4] - T.get(yTop, 3)), k)); r[3] = Math.max(r[3], lerp(r[3], b - (r[4] - T.get(yTop, 3)), kBack)); } return r; }); return this; }
  easeArm(fn: (t: number) => number) { this.arm = this.arm.map(r => { const e = fn(r[0]); r[1] += e; r[2] += e; return r; }); return this; }
  easeLeg(fn: (y: number) => number, fb: (y: number) => number = fn) { this.leg = this.leg.map(r => { const e = fn(r[0]); r[1] += e; r[2] += e; r[3] += fb(r[0]); return r; }); return this; }
  dTorso(ax: number, y: number, z: number) {
    const T = this.torso, yy = clamp(y, T.x0, T.x1), cz = T.get(yy, 3), n = T.get(yy, 4), w = T.get(yy, 0), dz = z - cz, dp = dz < 0 ? T.get(yy, 1) : T.get(yy, 2); const q = Math.pow(Math.pow(ax / w, n) + Math.pow(Math.abs(dz) / dp, n), 1 / n); let d = (q - 1) * Math.min(w, dp); if (y !== yy) d = Math.max(d, 0) + Math.abs(y - yy);
    const as = Math.sqrt(ax * ax + 0.0004) - 0.004, br = this.bridge, bs = br ? (ax + br + Math.sqrt((ax - br) * (ax - br) + 0.0003)) / 2 : as; if (this.bust) { const by = this.bustY, r = this.bust; const f = T.get(by, 3) - T.get(by, 1); const e = Math.sqrt(sq((bs - 0.066) / 1.08) + sq((y - by) / (y > by ? 1.45 : br ? 1.0 + br * 9 : 1.0)) + sq((z - f - 0.016) / 1.0)) - r - this.ease; d = smin(d, e, br ? 0.05 : 0.035); }
    if (this.glute) { /* loose cloth spans the seat and hangs from it instead of clinging */ const lo = this.ease >= 0.009, gx = as - 0.068, gy = y - 0.885; const e = Math.sqrt(sq(lo && gx < 0 ? gx * 0.12 : gx) + sq(gy / (lo && gy < 0 ? 2.6 : 1.15)) + sq(z - 0.066)) - this.glute * (0.9 + this.bp.build * 0.3) - this.ease; d = smin(d, e, 0.04); }
    return d;
  }
  dArm(ax: number, y: number, z: number) { const rx = ax - this.shX, ry = y - this.shY; const t = rx * ARM_D[0] + ry * ARM_D[1], A = this.arm, tt = clamp(t, A.x0, A.x1); const e = rx * ARM_E[0] + ry * ARM_E[1] - A.get(tt, 2), dz = z - this.shZ - A.get(tt, 3), ra = A.get(tt, 0), rb = A.get(tt, 1); let d = (Math.sqrt(sq(e / ra) + sq(dz / rb)) - 1) * Math.min(ra, rb); if (t !== tt) d = Math.max(d, 0) + Math.abs(t - tt); return d; }
  dLeg(ax: number, y: number, z: number) { const L = this.leg, yy = clamp(y, L.x0, L.x1); const dx = ax - this.rig.hipX - L.get(yy, 3), dz = z - L.get(yy, 4), rx = L.get(yy, 0), rz = dz < 0 ? L.get(yy, 1) : L.get(yy, 2); let d = (Math.sqrt(sq(dx / rx) + sq(dz / rz)) - 1) * Math.min(rx, rz); if (y !== yy) d = Math.max(d, 0) + Math.abs(y - yy); return d; }
  f: Field = (x, y, z) => {
    const ax = Math.abs(x); let d = this.torsoOn ? this.dTorso(ax, y, z) : 9; if (this.legOn && y < 1.08) d = smin(d, this.dLeg(ax, y, z), this.kLeg); if (this.armOn && ax > 0.05 && y > 0.8) { let a = this.dArm(ax, y, z); if (this.armCap !== null) a = Math.max(a, (ax - this.shX) * ARM_D[0] + (y - this.shY) * ARM_D[1] - this.armCap); d = smin(d, a, this.kArm); } if (this.fold) d -= this.fold(x, y, z); return d;
  };
}
/** distance along (ox,oy,oz)+t*dir where the field leaves the body */
export function cast(f: Field, o: V3, d: V3, tMax: number, t0 = 0): number {
  let t = t0, v = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (v > 0) { for (let i = 0; i < 10 && v > 0.0002 && t > 0; i++) { t -= v * 0.8; v = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); } return Math.max(0, t); }
  let pt = t, pv = v; for (let i = 0; i < 26; i++) { t += Math.max(0.003, -v * 0.9); if (t >= tMax) { return tMax; } v = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (v >= 0) { const q = pt + (t - pt) * (-pv / (v - pv + 1e-9)); return q; } pt = t; pv = v; } return t;
}
export function grad(f: Field, p: V3, h = 0.003): V3 { const x = p[0], y = p[1], z = p[2]; const a = f(x + h, y + h, z + h), b = f(x + h, y - h, z - h), c = f(x - h, y + h, z - h), d = f(x - h, y - h, z + h); const g: V3 = [a + b - c - d, a - b + c - d, a - b - c + d]; const l = Math.hypot(g[0], g[1], g[2]) || 1; return [g[0] / l, g[1] / l, g[2] / l]; }

// ---------- mesh builder ----------
import type { Infl } from './rig';
export interface Vtx { p: V3; w: Infl; uv?: [number, number]; slot?: number; ao?: number; n?: V3; nw?: number; part?: number }
export class Mesh {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; data: number[] = []; si: number[] = []; sw: number[] = []; idx: number[] = [];
  get count() { return this.pos.length / 3; } get tris() { return this.idx.length / 3; }
  /** nu x nv grid. u runs front->right (+X)->back, v runs up; `flip` reverses the facing. */
  grid(nu: number, nv: number, wrap: boolean, fn: (u: number, v: number, i: number, j: number) => Vtx | null, o: { flip?: boolean; skip?: (i: number, j: number) => boolean; } = {}) {
    const base = this.count, cols = wrap ? nu + 1 : nu; const P: V3[] = [], N: V3[] = [], vs: Vtx[] = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < cols; i++) { const v = wrap && i === nu ? { ...vs[j * cols] } : fn(i / (wrap ? nu : nu - 1), j / (nv - 1), i, j)!; if (wrap && i === nu) { const f = fn(1, j / (nv - 1), i, j)!; v.uv = f.uv; } vs.push(v); P.push(v.p); N.push([0, 0, 0]); }
    const tri: number[] = []; for (let j = 0; j < nv - 1; j++) for (let i = 0; i < cols - 1; i++) { if (o.skip?.(i, j)) continue; const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1; if (o.flip) tri.push(a, b, d, a, d, c); else tri.push(a, d, b, a, c, d); }
    for (let k = 0; k < tri.length; k += 3) { const a = P[tri[k]], b = P[tri[k + 1]], c = P[tri[k + 2]]; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-18) continue; for (let m = 0; m < 3; m++) { const n = N[tri[k + m]]; n[0] += nx; n[1] += ny; n[2] += nz; } this.idx.push(base + tri[k], base + tri[k + 1], base + tri[k + 2]); }
    if (wrap) for (let j = 0; j < nv; j++) { const a = N[j * cols], b = N[j * cols + nu]; for (let m = 0; m < 3; m++) a[m] = b[m] = a[m] + b[m]; }
    for (let k = 0; k < P.length; k++) { const n = N[k], v = vs[k]; let l = Math.hypot(n[0], n[1], n[2]) || 1; let x = n[0] / l, y = n[1] / l, z = n[2] / l; if (v.n) { const w = v.nw ?? 1; x = lerp(x, v.n[0], w); y = lerp(y, v.n[1], w); z = lerp(z, v.n[2], w); l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; } this.push(v, x, y, z); }
    return base;
  }
  push(v: Vtx, x: number, y: number, z: number) { this.pos.push(...v.p); this.nor.push(x, y, z); this.uv.push(v.uv?.[0] ?? 0, v.uv?.[1] ?? 0); this.data.push(v.slot ?? 0, v.ao ?? 1, v.part ?? 0); this.si.push(v.w[0], v.w[1], v.w[2], v.w[3]); this.sw.push(v.w[4], v.w[5], v.w[6], v.w[7]); return this.count - 1; }
  append(m: Mesh) { const b = this.count; for (const k of ['pos', 'nor', 'uv', 'data', 'si', 'sw'] as const) { const s = m[k], d = this[k]; for (let i = 0; i < s.length; i++) d.push(s[i]); } for (const i of m.idx) this.idx.push(b + i); return this; }
  /** rigid box with bevelled look (rounded normals), for buttons, buckles, pockets, hats' details */
  box(c: V3, hx: V3, hy: V3, hz: V3, w: Infl, slot: number, ao = 1) {
    const f = (a: V3, b: V3, n: V3) => { const l = Math.hypot(...n) || 1; const N: V3 = [n[0] / l, n[1] / l, n[2] / l]; const b0 = this.count; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.push({ p: [c[0] + n[0] + a[0] * i + b[0] * j, c[1] + n[1] + a[1] * i + b[1] * j, c[2] + n[2] + a[2] * i + b[2] * j], w, slot, ao, uv: [Math.hypot(...a) * i, Math.hypot(...b) * j] }, N[0], N[1], N[2]); const cr = a[0] * (b[1] * n[2] - b[2] * n[1]) + a[1] * (b[2] * n[0] - b[0] * n[2]) + a[2] * (b[0] * n[1] - b[1] * n[0]); if (cr > 0) this.idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); else this.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); };
    const m = (a: V3): V3 => [-a[0], -a[1], -a[2]]; f(hx, hy, hz); f(hx, hy, m(hz)); f(hy, hz, hx); f(hy, hz, m(hx)); f(hx, hz, hy); f(hx, hz, m(hy));
  }
}
export { ANKLE, L_FORE, L_UP, leg, noise2 };
