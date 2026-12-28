/**
 * SCULPT: signed-distance modelling along bones -> one continuous skinned mesh.
 * Authoring space: [f, y, x] = forward, up, right (metres). World: x = x, y = y, z = -f (front faces -Z).
 * Bone names ending in '*' are mirrored pairs (…R at +x, …L at -x). Only the +x half is polygonised and mirrored.
 */
import { MeshBuilder, type VertexInfo } from './builder';

export type P3 = [number, number, number?];
const smin = (a: number, b: number, k: number) => { const h = k - Math.abs(a - b); return h <= 0 ? Math.min(a, b) : Math.min(a, b) - (h * h) / (4 * k); };
const smax = (a: number, b: number, k: number) => { const h = k - Math.abs(a - b); return h <= 0 ? Math.max(a, b) : Math.max(a, b) + (h * h) / (4 * k); };

export interface PrimOpts { /** blend radius */ k?: number; /** weight softness */ s?: number; tag?: string; op?: 'add' | 'sub'; side?: boolean; /** weight multiplier */ wm?: number }
abstract class Prim {
  k: number; s: number; tag: string; sub: boolean; side: boolean; wm: number;
  min = [1e9, 1e9, 1e9]; max = [-1e9, -1e9, -1e9];
  constructor(o: PrimOpts, dk: number, ds: number) { this.k = o.k ?? dk; this.s = o.s ?? ds; this.tag = o.tag ?? ''; this.sub = o.op === 'sub'; this.side = !!o.side; this.wm = o.wm ?? 1; }
  protected grow(x: number, y: number, z: number, r: number) { const p = [x, y, z]; for (let i = 0; i < 3; i++) { this.min[i] = Math.min(this.min[i], p[i] - r); this.max[i] = Math.max(this.max[i], p[i] + r); } }
  abstract dist(x: number, y: number, z: number): number;
  /** add weights for the last dist() query */ abstract bones(acc: Float32Array, w: number, mir: Int16Array | null): void;
  /** 0..1 along the primitive for the last query */ t = 0; ax = 0; ay = 0; az = 1;
}
/** [f, y, x, rx, rUp/back, rDown/front, bone?] ; lists run front->back, top->bottom, nose->neck, base->tip */
export type Station = { p: P3; rx: number; ru: number; rd: number; b: number[]; bw: number[] };
class Tube extends Prim {
  n: number; P: Float32Array; R: Float32Array; F: Float32Array; seg = 0; st = 0; L2: Float32Array; D: Float32Array; constructor(public S: Station[], sub: number, o: PrimOpts, dk: number, ds: number) {
    super(o, dk, ds); const N = (S.length - 1) * sub + 1; this.n = N; this.P = new Float32Array(N * 3); this.R = new Float32Array(N * 3); this.F = new Float32Array(N * 9); this.L2 = new Float32Array(N); this.D = new Float32Array(N * 3);
    const g = (i: number) => S[Math.max(0, Math.min(S.length - 1, i))];
    const cr = (a: number, b: number, c: number, d: number, t: number) => { const m1 = (c - a) * 0.5, m2 = (d - b) * 0.5, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c + (t3 - t2) * m2; };
    for (let i = 0; i < N; i++) {
      const s = i / sub, k = Math.min(S.length - 2, Math.floor(s)), t = s - k, A = g(k - 1), B = g(k), C = g(k + 1), E = g(k + 2); const q = (h: (s: Station) => number) => cr(h(A), h(B), h(C), h(E), t);
      const x = q(s => s.p[2] ?? 0), y = q(s => s.p[1]), z = -q(s => s.p[0]); const rx = Math.max(0.0008, q(s => s.rx)), ru = Math.max(0.0008, q(s => s.ru)), rd = Math.max(0.0008, q(s => s.rd)); this.P.set([x, y, z], i * 3); this.R.set([rx, ru, rd], i * 3); this.grow(x, y, z, Math.max(rx, ru, rd));
    }
    for (let i = 0; i < N - 1; i++) {
      const dx = this.P[i * 3 + 3] - this.P[i * 3], dy = this.P[i * 3 + 4] - this.P[i * 3 + 1], dz = this.P[i * 3 + 5] - this.P[i * 3 + 2], l2 = Math.max(1e-10, dx * dx + dy * dy + dz * dz), l = Math.sqrt(l2); this.D.set([dx, dy, dz], i * 3); this.L2[i] = l2;
      const tx = dx / l, ty = dy / l, tz = dz / l; let lx = 1 - tx * tx, ly = -tx * ty, lz = -tx * tz; const ll = Math.hypot(lx, ly, lz) || 1; lx /= ll; ly /= ll; lz /= ll; this.F.set([tx, ty, tz, lx, ly, lz, ty * lz - tz * ly, tz * lx - tx * lz, tx * ly - ty * lx], i * 9);
    }
    this.sub_ = sub;
  }
  sub_: number;
  dist(x: number, y: number, z: number) {
    const { P, D, L2, F, R } = this; let bd = 1e18, bi = 0, bt = 0; const n = this.n - 1;
    for (let i = 0, j = 0; i < n; i++, j += 3) { const qx = x - P[j], qy = y - P[j + 1], qz = z - P[j + 2]; let t = (qx * D[j] + qy * D[j + 1] + qz * D[j + 2]) / L2[i]; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = qx - D[j] * t, ey = qy - D[j + 1] * t, ez = qz - D[j + 2] * t, d = ex * ex + ey * ey + ez * ez; if (d < bd) { bd = d; bi = i; bt = t; } }
    this.seg = bi; this.st = bt; const j = bi * 3, k = bi * 9; const qx = x - P[j] - D[j] * bt, qy = y - P[j + 1] - D[j + 1] * bt, qz = z - P[j + 2] - D[j + 2] * bt;
    const e = qx * F[k] + qy * F[k + 1] + qz * F[k + 2], l = qx * F[k + 3] + qy * F[k + 4] + qz * F[k + 5], u = qx * F[k + 6] + qy * F[k + 7] + qz * F[k + 8];
    const a = R[j] + (R[j + 3] - R[j]) * bt, bu = R[j + 1] + (R[j + 4] - R[j + 1]) * bt, bd2 = R[j + 2] + (R[j + 5] - R[j + 2]) * bt, b = u > 0 ? bu : bd2, c = Math.min(a, (bu + bd2) * 0.5);
    const na = l / a, nb = u / b, nc = e / c, k0 = Math.sqrt(na * na + nb * nb + nc * nc); if (k0 < 1e-5) return -Math.min(a, b); const k1 = Math.sqrt((na / a) ** 2 + (nb / b) ** 2 + (nc / c) ** 2); this.t = (bi + bt) / n; this.ax = F[k]; this.ay = F[k + 1]; this.az = F[k + 2];
    return (k0 * (k0 - 1)) / k1;
  }
  bones(acc: Float32Array, w: number, mir: Int16Array | null) {
    const s = (this.seg + this.st) / this.sub_, i = Math.min(this.S.length - 2, Math.floor(s)), t = s - i, A = this.S[i], B = this.S[i + 1];
    for (let q = 0; q < A.b.length; q++) acc[mir ? mir[A.b[q]] : A.b[q]] += w * (1 - t) * A.bw[q]; for (let q = 0; q < B.b.length; q++) acc[mir ? mir[B.b[q]] : B.b[q]] += w * t * B.bw[q];
  }
}
class Ell extends Prim {
  constructor(public c: number[], public r: number[], pitch: number, yaw: number, roll: number, public bone: number, o: PrimOpts, dk: number, ds: number) {
    super(o, dk, ds); this.grow(c[0], c[1], c[2], Math.max(...r)); const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    // columns of Ry*Rx*Rz (local x, y, z axes)
    this.M = [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr, -cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr, sy * cp, -sp, cy * cp]; this.az = 1;
  }
  M: number[];
  dist(x: number, y: number, z: number) {
    const { c, r, M } = this, X = x - c[0], Y = y - c[1], Z = z - c[2]; const a = (X * M[0] + Y * M[1] + Z * M[2]) / r[0], b = (X * M[3] + Y * M[4] + Z * M[5]) / r[1], d = (X * M[6] + Y * M[7] + Z * M[8]) / r[2];
    const k0 = Math.sqrt(a * a + b * b + d * d); if (k0 < 1e-5) return -Math.min(r[0], r[1], r[2]); return (k0 * (k0 - 1)) / Math.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (d / r[2]) ** 2);
  }
  bones(acc: Float32Array, w: number, mir: Int16Array | null) { acc[mir ? mir[this.bone] : this.bone] += w; }
}
class Cap extends Prim {
  d: number[]; l2: number; constructor(public a: number[], b: number[], public ra: number, public rb: number, public ba: number, public bb: number, o: PrimOpts, dk: number, ds: number) { super(o, dk, ds); this.grow(a[0], a[1], a[2], ra); this.grow(b[0], b[1], b[2], rb); this.d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; this.l2 = this.d[0] ** 2 + this.d[1] ** 2 + this.d[2] ** 2 || 1e-9; const l = Math.sqrt(this.l2); this.ax = this.d[0] / l; this.ay = this.d[1] / l; this.az = this.d[2] / l; }
  dist(x: number, y: number, z: number) { const { a, d } = this, X = x - a[0], Y = y - a[1], Z = z - a[2]; let t = (X * d[0] + Y * d[1] + Z * d[2]) / this.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; this.t = t; const e = X - d[0] * t, f = Y - d[1] * t, g = Z - d[2] * t; return Math.sqrt(e * e + f * f + g * g) - (this.ra + (this.rb - this.ra) * t); }
  bones(acc: Float32Array, w: number, mir: Int16Array | null) { acc[mir ? mir[this.ba] : this.ba] += w * (1 - this.t); acc[mir ? mir[this.bb] : this.bb] += w * this.t; }
}
/** soft ridge (h > 0) or groove (h < 0) along a line on the skin, authoring points: muscles, tendons, folds. taper = end radius share */
export type Relief = [a: P3, b: P3, r: number, h: number, taper?: number];
export interface Block { /** cell size */ h: number; /** region [fMin,fMax,yMin,yMax,xMax] ; omitted = everything */ box?: [number, number, number, number, number?] }

export class Sculpt {
  names: string[] = []; parent: number[] = []; bpos: number[][] = []; index = new Map<string, number>(); mir = new Int16Array(128); prims: Prim[] = [];
  /** flat ground cut at y=0 */ floor = true; /** >1 = coarser mesh + fewer cards (instanced herds/flocks) */ lod = 1; /** per-species mesh cell multiplier */ grid = 1; /** index count of the sculpted surface (cards are scattered only there) */ skinIdx = 0;
  /** how much larger the mesh cells are than written in the species: thin legs vanish above ~2.4 */ get coarse() { return this.lod > 1 && this.lod < 3 ? Math.min(this.lod * this.grid, Math.max(2.4, this.grid)) : this.lod * this.grid; }
  /** default blend radius, weight softness; scale of the animal */ constructor(public k = 0.05, public s = 0.03, public size = 1) {}
  /** body shortening: everything behind f1 slides forward, by up to d behind f2. Authoring + paint keep the unsquashed coordinate. */ rear: [number, number, number] | null = null;
  sq(f: number) { const r = this.rear; return !r || f >= r[0] ? f : f <= r[1] ? f + r[2] : f + (r[2] * (r[0] - f)) / (r[0] - r[1]); }
  unsq(f: number) { const r = this.rear; return !r || f >= r[0] ? f : f <= r[1] + r[2] ? f - r[2] : r[0] - (r[0] - f) / (1 - r[2] / (r[0] - r[1])); }
  /** jaws are modelled OPEN by `th` rad about [f,y] (gives a real mouth cavity); the rig closes them. */ jawOpen: { f: number; y: number; th: number } | null = null; /** extra closing angle at rest */ jawShut = 0.17;
  jw<T extends ArrayLike<number>>(p: T): T { const j = this.jawOpen; if (!j) return p; const c = Math.cos(j.th), s = Math.sin(j.th), a = p[0] - j.f, b = p[1] - j.y, q: any = Array.from(p as any); q[0] = j.f + a * c + b * s; q[1] = j.y - a * s + b * c; return q; }
  /** authoring point -> world (side = +1 right, -1 left) */ W(p: P3 | number[], side = 1): [number, number, number] { return [(p[2] ?? 0) * side, p[1] as number, -this.sq(p[0] as number)]; }
  // ---- skeleton
  bone(name: string, parent: string | null, p: P3) {
    const add = (n: string, par: string | null, sx: number) => { const i = this.names.length; this.names.push(n); this.parent.push(par === null ? -1 : this.id(par)); this.bpos.push(this.W(p, sx)); this.index.set(n, i); this.mir[i] = i; return i; };
    if (name.endsWith('*')) { const b = name.slice(0, -1), pr = (s: string) => parent && parent.endsWith('*') ? parent.slice(0, -1) + s : parent; const r = add(b + 'R', pr('R'), 1), l = add(b + 'L', pr('L'), -1); this.mir[r] = l; this.mir[l] = r; } else add(name, parent, 1);
  }
  id(n: string) { const i = this.index.get(n.endsWith('*') ? n.slice(0, -1) + 'R' : n); if (i === undefined) throw new Error('animal bone ' + n); return i; }
  at(n: string): [number, number, number] { const b = this.bpos[this.id(n)]; return [-b[2], b[1], b[0]]; }
  // ---- primitives
  private sidey(p: P3 | undefined, o: PrimOpts, names: string[]) { return { side: names.some(n => n.endsWith('*')) || !!(p && (p[2] ?? 0) !== 0), ...o }; }
  /** general tube: rows [f,y,x, rx, rUp, rDown, bone | [bone,w,bone,w]] */
  tube(rows: [number, number, number, number, number, number, (string | (string | number)[])][], o: PrimOpts & { sub?: number } = {}) {
    const S = rows.map(r => { const b = Array.isArray(r[6]) ? r[6] : [r[6], 1]; const ids: number[] = [], ws: number[] = []; for (let i = 0; i < b.length; i += 2) { ids.push(this.id(b[i] as string)); ws.push(b[i + 1] as number); } return { p: [this.sq(r[0]), r[1], r[2]] as P3, rx: r[3], ru: r[4], rd: r[5], b: ids, bw: ws }; });
    const nm = rows.flatMap(r => (Array.isArray(r[6]) ? r[6] : [r[6]]).filter(v => typeof v === 'string') as string[]);
    this.prims.push(new Tube(S, o.sub ?? 4, { ...o, side: o.side ?? (nm.some(n => n.endsWith('*')) || rows.some(r => r[2] !== 0)) }, this.k, this.s)); return this;
  }
  /** torso by silhouette: rows [f, top, bottom, halfWidth, bone] front -> back */
  torso(rows: [number, number, number, number, (string | (string | number)[])][], o: PrimOpts & { sub?: number } = {}) { return this.tube(rows.map(r => [r[0], (r[1] + r[2]) / 2, 0, r[3], (r[1] - r[2]) / 2, (r[1] - r[2]) / 2, r[4]]), { tag: 'torso', ...o }); }
  /** limb through joints. rows [jointParam, rx, rBack, rFront, offsetForward?, offsetX?]; bones[i] drives joints i..i+1 */
  limb(joints: P3[], bones: string[], rows: [number, number, number, number, number?, number?][], o: PrimOpts & { sub?: number } = {}) {
    const n = joints.length - 1; const out: any[] = rows.map(r => {
      const j = Math.min(r[0], n - 1e-6), i = Math.floor(j), t = j - i, a = joints[i], b = joints[i + 1]; const p = [a[0] + (b[0] - a[0]) * t + (r[4] ?? 0), a[1] + (b[1] - a[1]) * t, (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t + (r[5] ?? 0)];
      let bw: (string | number)[] = [bones[i], 1]; const z = 0.16; if (t < z && i > 0) { const w = 0.5 + 0.5 * (t / z); bw = [bones[i], w, bones[i - 1], 1 - w]; } else if (t > 1 - z && i < bones.length - 1) { const w = 0.5 + 0.5 * ((1 - t) / z); bw = [bones[i], w, bones[i + 1], 1 - w]; }
      return [p[0], p[1], p[2], r[1], r[2], r[3], bw];
    }); return this.tube(out, { tag: 'leg', side: true, ...o });
  }
  /** ellipsoid: centre, radii [forward, up, side], pitch (nose up +), yaw, roll */
  ell(c: P3, r: [number, number, number], bone: string, o: PrimOpts & { pitch?: number; yaw?: number; roll?: number } = {}) { this.prims.push(new Ell(this.W(c), [r[2], r[1], r[0]], o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, this.id(bone), this.sidey(c, o, [bone]), this.k, this.s)); return this; }
  cap(a: P3, b: P3, ra: number, rb: number, bone: string, o: PrimOpts & { bone2?: string } = {}) { this.prims.push(new Cap(this.W(a), this.W(b), ra, rb, this.id(bone), this.id(o.bone2 ?? bone), { ...this.sidey(a, o, [bone]), ...(b[2] ? { side: true } : {}) }, this.k, this.s)); return this; }
  // ---- queries
  private acc = new Float32Array(128); bestPrim: Prim | null = null; bestT = 0; flow = [0, 0, 1];
  sdf(x: number, y: number, z: number) { x = Math.abs(x); let d = 1e3; for (const p of this.prims) { const one = (X: number) => { const e = p.dist(X, y, z); d = p.sub ? smax(d, -e, p.k) : smin(d, e, p.k); }; one(x); if (p.side) one(-x); } return d; }
  /** pull an authoring point onto the skin surface */ snap(p: number[]): [number, number, number] { let [x, y, z] = this.W(p); const e = 0.002 * this.size; for (let i = 0; i < 7; i++) { const d = this.sdf(x, y, z); const gx = x === 0 ? 0 : this.sdf(x + e, y, z) - this.sdf(x - e, y, z), gy = this.sdf(x, y + e, z) - this.sdf(x, y - e, z), gz = this.sdf(x, y, z + e) - this.sdf(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1; x -= (gx / l) * d * 0.9; y -= (gy / l) * d * 0.9; z -= (gz / l) * d * 0.9; } return [this.unsq(-z), y, Math.abs(x)]; }
  /** anatomy: lines are pulled onto the skin once, then every vertex near them is moved and its normal tilted (no pixel cost, shadows and fur follow) */ private rel: number[][] = [];
  relief(L: Relief[]) { const l = [...L]; for (const [a, b, r, h, tp = 1] of l) { const A = this.snap([a[0], a[1], a[2] ?? 0]), B = this.snap([b[0], b[1], b[2] ?? 0]), n = Math.max(1, Math.min(4, Math.round(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) / (r * 2.6)))); const P = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return this.W(i === 0 ? A : i === n ? B : this.snap([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t])); }); for (let i = 0; i < n; i++) { const p = P[i], q = P[i + 1], d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], r0 = r * (1 + (tp - 1) * i / n), r1 = r * (1 + (tp - 1) * (i + 1) / n); this.rel.push([p[0], p[1], p[2], d[0], d[1], d[2], 1 / Math.max(1e-9, d[0] ** 2 + d[1] ** 2 + d[2] ** 2), r0, r1 - r0, h, Math.max(r0, r1) ** 2, i ? 1 : 0]); } } return this; }
  private relH(x: number, y: number, z: number) { let H = 0, prev = 0; for (const e of this.rel) { const X = x - e[0], Y = y - e[1], Z = z - e[2]; let t = (X * e[3] + Y * e[4] + Z * e[5]) * e[6]; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = X - e[3] * t, v = Y - e[4] * t, w = Z - e[5] * t, d = u * u + v * v + w * w; let s = 0; if (d < e[10]) { const r = e[7] + e[8] * t; s = Math.max(0, 1 - d / (r * r)); s = s * s * e[9]; } /* pieces of one line overlap: only the taller one counts */ if (e[11]) { if (Math.abs(s) > Math.abs(prev)) { H += s - prev; prev = s; } } else { H += s; prev = s; } } return H; }
  /** marks added by parts (eye rims) */ marks: any[] = [];
  /** skin weights (top 4) at a bind-space point; also sets bestPrim/bestT/flow */
  weights(x: number, y: number, z: number, oi: number[], ow: number[]) {
    const acc = this.acc; acc.fill(0, 0, this.names.length); let best = 1e9; this.bestPrim = null; let fx = 0, fy = 0, fz = 0;
    for (const p of this.prims) { if (p.sub || p.wm === 0) continue; for (let m = 0; m < (p.side ? 2 : 1); m++) { if (m === 1 && Math.abs(x) > p.s * 8 + 0.3 * this.size && x > 0) continue; const e = p.dist(m ? -x : x, y, z); if (e > p.s * 9) continue; const w = Math.exp(-e / p.s) * p.wm; p.bones(acc, w, m ? this.mir : null); fx += (m ? -p.ax : p.ax) * w; fy += p.ay * w; fz += p.az * w; if (e < best) { best = e; this.bestPrim = p; this.bestT = p.t; } } }
    const fl = Math.hypot(fx, fy, fz) || 1; this.flow[0] = fx / fl; this.flow[1] = fy / fl; this.flow[2] = fl === 1 ? 1 : fz / fl; let sum = 0;
    for (let q = 0; q < 4; q++) { let b = 0, bi = 0; for (let i = 0; i < this.names.length; i++) if (acc[i] > b) { b = acc[i]; bi = i; } oi[q] = bi; ow[q] = b; acc[bi] = 0; sum += b; }
    if (sum < 1e-12) { oi[0] = 0; ow[0] = 1; return; } for (let q = 0; q < 4; q++) { ow[q] /= sum; }
    if (ow[3] < 0) ow[3] = 0;
  }
  // ---- polygonise
  mesh(blocks: Block[], out: MeshBuilder, paint: (v: VertexInfo) => void, ao = 0.12 * this.size) {
    let bx = 0, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of this.prims) if (!p.sub) { bx = Math.max(bx, p.max[0]); y0 = Math.min(y0, p.min[1]); y1 = Math.max(y1, p.max[1]); z0 = Math.min(z0, p.min[2]); z1 = Math.max(z1, p.max[2]); }
    const bs = blocks.map(b => ({ h: b.h * this.coarse, x1: b.box?.[4] ?? bx, y0: b.box ? Math.max(b.box[2], y0) : y0, y1: b.box ? Math.min(b.box[3], y1) : y1, z0: b.box ? Math.max(-this.sq(b.box[1]), z0) : z0, z1: b.box ? Math.min(-this.sq(b.box[0]), z1) : z1, limited: !!b.box })).sort((a, b) => a.h - b.h);
    bs.forEach((b, bi) => this.block(b, bs.slice(0, bi), out, paint, ao)); this.skinIdx = out.idx.length;
  }
  private block(b: any, finer: any[], out: MeshBuilder, paint: (v: VertexInfo) => void, ao: number) {
    const h = b.h as number, nx = Math.ceil((b.x1 + h) / h) + 2, oy = b.y0 - 1.5 * h, oz = b.z0 - 1.5 * h, ny = Math.ceil((b.y1 - b.y0) / h) + 4, nz = Math.ceil((b.z1 - b.z0) / h) + 4, ox = -0.5 * h; const D = new Float32Array(nx * ny * nz).fill(1e3), sy = nx, sz = nx * ny;
    for (const p of this.prims) {
      const pad = p.sub ? p.k + h : p.k + Math.max(2 * h, ao); const i1 = Math.min(nx - 1, Math.ceil((p.max[0] + pad - ox) / h)), i0 = Math.max(0, Math.floor((p.min[0] - pad - ox) / h)), j0 = Math.max(0, Math.floor((p.min[1] - pad - oy) / h)), j1 = Math.min(ny - 1, Math.ceil((p.max[1] + pad - oy) / h)), k0 = Math.max(0, Math.floor((p.min[2] - pad - oz) / h)), k1 = Math.min(nz - 1, Math.ceil((p.max[2] + pad - oz) / h));
      const pk = p.k, sub = p.sub;
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) { let q = k * sz + j * sy + i0; const y = oy + j * h, z = oz + k * h; for (let i = i0; i <= i1; i++, q++) { const e = p.dist(ox + i * h, y, z), d = D[q]; D[q] = sub ? smax(d, -e, pk) : smin(d, e, pk); } }
      if (p.side && p.min[0] - pad < 0) { const m1 = Math.min(nx - 1, Math.ceil((-p.min[0] + pad - ox) / h)); for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) { let q = k * sz + j * sy; const y = oy + j * h, z = oz + k * h; for (let i = 0; i <= m1; i++, q++) { const e = p.dist(-(ox + i * h), y, z), d = D[q]; D[q] = sub ? smax(d, -e, pk) : smin(d, e, pk); } } }
    }
    if (this.floor && b.y0 < h) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const y = oy + j * h; if (y > h * 2) break; for (let i = 0, q = k * sz + j * sy; i < nx; i++, q++) D[q] = smax(D[q], -y, h * 0.5); }
    const cell = new Int32Array(nx * ny * nz).fill(-1); const vx: number[] = [], c8 = new Float32Array(8), off = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1]; const E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = k * sz + j * sy + i; let m = 0; for (let c = 0; c < 8; c++) { c8[c] = D[q + off[c]]; if (c8[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
      const cx = ox + (i + 0.5) * h, cy = oy + (j + 0.5) * h, cz = oz + (k + 0.5) * h; if (b.limited && (cy < b.y0 - h || cy > b.y1 + h || cz < b.z0 - h || cz > b.z1 + h || cx > b.x1 + h)) continue;
      let skip = false; for (const f of finer) { const g = h * 0.9, gz = h * (this.lod > 1 ? 1.5 : 0.9); /* far versions: a wider overlap at the back end (the neck), or a slit opens between coarse and fine cells */ if (cx < f.x1 - (f.limited ? g : -9) && cy > f.y0 + g && cy < f.y1 - g && cz > f.z0 + g && cz < f.z1 - gz) skip = true; } if (skip) continue;
      let X = 0, Y = 0, Z = 0, n = 0; for (let e = 0; e < 24; e += 2) { const a = E[e], d = E[e + 1]; if (((m >> a) & 1) === ((m >> d) & 1)) continue; const t = c8[a] / (c8[a] - c8[d]); X += (a & 1) + ((d & 1) - (a & 1)) * t; Y += ((a >> 1) & 1) + (((d >> 1) & 1) - ((a >> 1) & 1)) * t; Z += (a >> 2) + ((d >> 2) - (a >> 2)) * t; n++; }
      cell[q] = vx.length / 3; vx.push(i === 0 ? 0 : ox + (i + X / n) * h, oy + (j + Y / n) * h, oz + (k + Z / n) * h);
    }
    const samp = (x: number, y: number, z: number) => { let a = (Math.abs(x) - ox) / h, c = (y - oy) / h, e = (z - oz) / h; a = Math.min(nx - 1.001, a); c = Math.max(0, Math.min(ny - 1.001, c)); e = Math.max(0, Math.min(nz - 1.001, e)); const i = a | 0, j = c | 0, k = e | 0, q = k * sz + j * sy + i; a -= i; c -= j; e -= k; const l = (u: number, v: number, t: number) => u + (v - u) * t; return l(l(l(D[q], D[q + 1], a), l(D[q + sy], D[q + sy + 1], a), c), l(l(D[q + sz], D[q + sz + 1], a), l(D[q + sz + sy], D[q + sz + sy + 1], a), c), e); };
    // build: vertices (right half + mirrored)
    const nv = vx.length / 3, R = new Int32Array(nv), Lm = new Int32Array(nv), oi = [0, 0, 0, 0], ow = [0, 0, 0, 0]; const g = h * 0.8;
    for (let v = 0; v < nv; v++) {
      let x = vx[v * 3]; let y = vx[v * 3 + 1], z = vx[v * 3 + 2]; let gx = x === 0 ? 0 : samp(x + g, y, z) - samp(x - g, y, z), gy = samp(x, y + g, z) - samp(x, y - g, z), gz = samp(x, y, z + g) - samp(x, y, z - g); const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
      if (y > 2 * h || !this.floor) { /* surface nets shrink curved parts by an amount that depends on the cell: put the point back on the true surface, or legs step where blocks meet */ const d = Math.max(-0.45 * h, Math.min(0.45 * h, this.sdf(x, y, z))); if (x !== 0) x = Math.max(0.05 * h, x - gx * d); y -= gy * d; z -= gz * d; }
      let cav = 1; if (this.rel.length) { const h0 = this.relH(x, y, z), e = 0.006 * this.size, dx = (this.relH(x + e, y, z) - h0) / e, dy = (this.relH(x, y + e, z) - h0) / e, dz = (this.relH(x, y, z + e) - h0) / e; if (h0 !== 0 || dx || dy || dz) { const k = dx * gx + dy * gy + dz * gz; if (x !== 0) x = Math.max(0.05 * h, x + gx * h0); y += gy * h0; z += gz * h0; gx -= dx - gx * k; gy -= dy - gy * k; gz -= dz - gz * k; if (x === 0) gx = 0; const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; cav = Math.max(0.72, Math.min(1.05, 1 + h0 * 5.5 / this.size)); } }
      const a1 = ao * 0.4, a2 = ao; const o1 = Math.max(0, a1 - Math.min(a1, samp(x + gx * a1, y + gy * a1, z + gz * a1))) / a1, o2 = Math.max(0, a2 - Math.min(a2, samp(x + gx * a2, y + gy * a2, z + gz * a2))) / a2; const occ = Math.min(1, (1 - Math.min(0.85, o1 * 0.45 + o2 * 0.6)) * cav);
      this.weights(x, y, z, oi, ow); const info = out.info; info.reset(this.unsq(-z), y, x, gx, gy, gz, occ); info.tag = this.bestPrim?.tag ?? ''; info.t = this.bestT; info.flow = this.flow; info.names = this.names; info.oi = oi; info.ow = ow; { const j = this.jawOpen; if (j && info.w('jaw') > 0.5) { const c = Math.cos(j.th), s = Math.sin(j.th), a = info.f - j.f, b = info.y - j.y; info.f = j.f + a * c - b * s; info.y = j.y + a * s + b * c; } } paint(info);
      const fur = info.fur * (info.hair > 0.4 ? info.hair : 0); R[v] = out.vert(x, y, z, gx, gy, gz, oi, ow, info, fur); if (x === 0) Lm[v] = R[v]; else { const mi = oi.map(i => this.mir[i]); this.flow[0] *= -1; Lm[v] = out.vert(-x, y, z, -gx, gy, gz, mi, ow, info, fur); }
    }
    const quad = (a: number, b2: number, c: number, d: number, flip: boolean) => { if (a < 0 || b2 < 0 || c < 0 || d < 0) return; if (flip) { const t = b2; b2 = d; d = t; } const dd = (p: number, q: number) => (vx[p * 3] - vx[q * 3]) ** 2 + (vx[p * 3 + 1] - vx[q * 3 + 1]) ** 2 + (vx[p * 3 + 2] - vx[q * 3 + 2]) ** 2; if (dd(a, c) <= dd(b2, d)) { out.tri(R[a], R[b2], R[c]); out.tri(R[a], R[c], R[d]); out.tri(Lm[a], Lm[c], Lm[b2]); out.tri(Lm[a], Lm[d], Lm[c]); } else { out.tri(R[a], R[b2], R[d]); out.tri(R[b2], R[c], R[d]); out.tri(Lm[a], Lm[d], Lm[b2]); out.tri(Lm[b2], Lm[d], Lm[c]); } };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const q = k * sz + j * sy + i, s0 = D[q] < 0;
      if (s0 !== D[q + 1] < 0) quad(cell[q - sy - sz], cell[q - sz], cell[q], cell[q - sy], !s0);
      if (s0 !== D[q + sy] < 0) quad(cell[q - 1 - sz], cell[q - 1], cell[q], cell[q - sz], !s0);
      if (s0 !== D[q + sz] < 0) quad(cell[q - 1 - sy], cell[q - sy], cell[q], cell[q - 1], !s0);
    }
  }
}
