/**
 * Hands that hold something: closes the fingers of the real skeleton around simple shapes, once per object, so nothing passes through it.
 * Cameras carry `userData.hold` (see props/camera3d.ts); other props use `Human.hold`.
 */
import * as THREE from 'three';
import { arm, fin, FINGERS, HAND, THUMB, type Rig } from './rig';
import { clamp, type V3 } from './math';
import { handBasis, FA, Solver } from './pose';
/** box (centre, half size) or cylinder (two end points, radius); metres, in the frame of the object */
export type Solid = { c: V3; h: V3 } | { a: V3; b: V3; r: number };
/** what a camera tells the hands, metres, in camera space: body box, grip, shutter button, lens axis start, lens radius and length */
export interface CameraHold { w: number; y0: number; y1: number; t: number; gx: number; gd: number; shutter: V3; axis: V3; r: number; len: number }
/** wrist, finger direction and palm normal (object space), and the finger angles (see FA in pose.ts) */
export interface Grasp { p: THREE.Vector3; f: THREE.Vector3; n: THREE.Vector3; a: Float32Array }
type V = THREE.Vector3; const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const dist = (S: Solid[], p: V) => { let m = 9; for (const s of S) { let d: number;
  if ('c' in s) { const x = Math.abs(p.x - s.c[0]) - s.h[0], y = Math.abs(p.y - s.c[1]) - s.h[1], z = Math.abs(p.z - s.c[2]) - s.h[2]; d = Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z)); }
  else { const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], dz = s.b[2] - s.a[2], l = Math.hypot(dx, dy, dz), px = p.x - s.a[0], py = p.y - s.a[1], pz = p.z - s.a[2], t = (px * dx + py * dy + pz * dz) / l, rr = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - t * t)) - s.r, e = Math.max(-t, t - l); d = Math.hypot(Math.max(rr, 0), Math.max(e, 0)) + Math.min(0, Math.max(rr, e)); }
  if (d < m) m = d; } return m; };
const cache = new Map<Rig, Solver>(), PADS = [0.0094, 0.0086, 0.0078], TPADS = [0.012, 0.0102, 0.0088];
export class Grasper {
  private S: Solver; private c: number; private a: Float32Array = new Float32Array(FA); private tmp = vec(); private tip = vec(); private last: V[] = [];
  /** `k` turns metres into rig units (1 / body scale) */
  constructor(rig: Rig, private side: number, private solids: Solid[], private k: number) { let s = cache.get(rig); if (!s) cache.set(rig, s = new Solver(rig)); this.S = s; this.c = s.hand; this.a.set([-0.45, 0.12, 0.25, 0.35, 0.35], 16); this.last = [THUMB.p, ...FINGERS].map((_, i) => { const B = handBasis(side); if (!i) { const u = THUMB.p[2], v = THUMB.p[3]; return B.d.clone().multiplyScalar(v[0] - u[0]).addScaledVector(B.e, v[1] - u[1]).add(vec(0, 0, v[2] - u[2])); } const f = FINGERS[i - 1]; return B.d.clone().multiplyScalar(f.l[2]).add(vec(0, 0, f.s * f.l[2])); }); }
  /** hand where the attach frame of this hand sits at the origin of the solids */
  inGrip() { this.S.setGrip(this.side); return this; }
  /** moves the hand by a matrix in metres (from its grip frame to the object's) */
  move(m: THREE.Matrix4) { const h = arm(this.side, HAND), p = this.S.p[h]; p.divideScalar(this.k).applyMatrix4(m).multiplyScalar(this.k); this.S.q[h].premultiply(new THREE.Quaternion().setFromRotationMatrix(m)); }
  place(p: V, f: V, n: V) { this.S.setHand(this.side, p, f, n); }
  private d(p: V) { return dist(this.solids, this.tmp.copy(p).divideScalar(this.k)) * this.k; }
  /** free space (negative = inside) between the object and the phalanges from `j` on of a digit (0 thumb) */
  private gap(i: number, j: number) { const S = this.S, s = this.side; let m = 9; for (let q = j; q < 3; q++) { const A = S.p[fin(s, i, q)], B = q < 2 ? S.p[fin(s, i, q + 1)] : this.end(i), pad = (i ? PADS[q] * FINGERS[i - 1].r : TPADS[q]) * this.c; for (let e = q === j ? 0.4 : 0.1; e <= 1.001; e += 0.3) m = Math.min(m, this.d(v1.copy(A).lerp(B, e)) - pad); } return m; }
  private end(i: number) { const s = this.side, y = fin(s, i, 2); return this.tip.copy(this.last[i]).multiplyScalar(this.c * 0.9).applyQuaternion(this.S.q[y]).add(this.S.p[y]); }
  /** moves the hand along `dir` until the palm just touches; returns the new wrist */
  seat(p: V, f: V, n: V, dir: V) { const B = handBasis(this.side), h = this.S.q[arm(this.side, HAND)]; for (let i = 0; i < 40; i++) { this.place(p, f, n); let m = 9; for (const t of [0.03, 0.055, 0.08]) for (const z of [-0.026, 0, 0.026]) { v1.copy(B.d).multiplyScalar(t * this.c).addScaledVector(B.e, -0.0165 * this.c); v1.z += z * this.c; m = Math.min(m, this.d(v1.applyQuaternion(h).add(p))); } if (m > -0.0004) break; p.addScaledVector(dir, Math.max(0.0008, -m)); } this.place(p, f, n); return p; }
  /** fingers bent as given, thumb against the side of the index finger, and the hand as close to the solids (towards -Z of them) as `free` allows */
  hover(p: V, f: V, n: V, bend: number[][], free: number) { const S = this.S, lift = (from: number) => { this.place(p, f, n); S.fingers(this.side, this.a); let m = 9; for (let i = from; i < 5; i++) m = Math.min(m, this.gap(i, 0)); p.z += m - free; this.place(p, f, n); S.fingers(this.side, this.a); }; bend.forEach((b, i) => this.a.set(b, i * 4)); lift(1); this.reach(0, vec().crossVectors(f, n).multiplyScalar(0.0185 * (this.side ? 1 : -1)).add(this.end(1)).addScaledVector(f, -0.004)); lift(0); return this; }
  /** closes the fingers from `from` on until they touch, starting with the middle joints bent by `pre`; joints that never touch stop at `max`, a finger that finds nothing copies its neighbour */
  close(from = 1, max: V3 = [1.15, 1.35, 0.8], pre = 0.06, spread = 0.04) { const a = this.a, S = this.S, s = this.side; for (let i = from; i < 5; i++) { const o = (i - 1) * 4; a[o] = ((i - 1) - 1.4) * spread; a[o + 1] = -0.25; a[o + 2] = pre; a[o + 3] = pre * 0.5; let hit = false; for (let j = 0; j < 3; j++) { const lim = max[j] * (1 + 0.05 * (i - 2)); for (let g = 0; g < 60; g++) { S.fingers(s, a); if (this.gap(i, j) < 0.0004) { hit = true; break; } if (a[o + 1 + j] >= lim) break; a[o + 1 + j] += 0.035; } } if (!hit && i > from) for (let j = 1; j < 4; j++) a[o + j] = a[o + j - 4]; } S.fingers(s, a); return this; }
  /** puts the tip of a digit on a point without entering the object */
  reach(i: number, to: V) { const a = this.a, S = this.S, s = this.side; const o = i ? (i - 1) * 4 : 16, n = i ? 4 : 5, lo = i ? [-0.3, -0.35, 0.02, 0] : [-1.3, -0.25, -0.2, -0.15, -0.3], hi = i ? [0.3, 1.4, 1.6, 0.9] : [0.35, 0.75, 0.9, 0.9, 1.1]; const starts = i ? [[0, 0.6, 0.7, 0.35]] : [[-0.3, 0.1, 0.2, 0.2, 0.2], [-0.9, 0.2, 0.4, 0.3, 0.3], [0.1, 0.5, 0.1, 0.2, 0.2]]; let st = starts[0]; const cost = () => { S.fingers(s, a); const e = this.end(i).distanceTo(to), g = this.gap(i, i ? 0 : 1); let bend = 0; for (let q = 0; q < n; q++) bend += Math.abs(a[o + q] - st[q]); return e + 6 * Math.max(0, -g) + 0.0012 * bend + (i ? 0.004 * Math.abs(a[o + 3] - a[o + 2] * 0.55) : 0); };
    let top = 1e9, keep = st; for (const x of starts) { st = x; for (let q = 0; q < n; q++) a[o + q] = st[q]; let best = cost(); for (let step = 0.4; step > 0.02; step *= 0.6) for (let r = 0; r < 3; r++) for (let q = 0; q < n; q++) for (const sg of [1, -1]) { const old = a[o + q]; a[o + q] = clamp(old + sg * step, lo[q], hi[q]); const c = cost(); if (c < best) best = c; else a[o + q] = old; } if (best < top) { top = best; keep = Array.from(a.subarray(o, o + n)); } } a.set(keep, o); S.fingers(s, a); return this; }
  /** attach frame of the hand in the object's frame, metres */
  grip() { const p = vec(), q = new THREE.Quaternion(); this.S.grip(this.side, p, q); return new THREE.Matrix4().compose(p.divideScalar(this.k), q, vec(1, 1, 1)); }
  get angles() { return this.a.slice(); }
}
const v1 = vec();
/** neck of a guitar (props `guitar`, `bass-guitar`): along +Y from y0 to y1, strings towards -Z at z, bass side +X */
export interface Neck { y0: number; y1: number; z: number; /** where the strings are played, and how far they are from the neck face there */ pick: number; up: number; /** played with two fingers instead of strummed */ bass?: boolean }
/** fretting hand (left): comes from below, palm behind the lower edge, thumb behind the neck, four fingertips side by side on the strings; at height 0 of the neck */
export function fretNeck(rig: Rig, z: number, k: number): Grasp {
  const S: Solid[] = [{ c: [0, 0, z + 0.011], h: [0.023, 0.4, 0.015] }], f = vec(0.62, 0, -0.78).normalize(), n = vec(0.78, 0, 0.62).normalize(); const c = new Solver(rig).hand; const p = vec(-0.040, 0, z - 0.020).multiplyScalar(k).addScaledVector(f, -0.0885 * c); const G = new Grasper(rig, 0, S, k); G.seat(p, f, n, vec(-1, 0, 0)); G.close(1, undefined, 0.9);
  [0.003, -0.005, 0.007, -0.003].forEach((x, i) => G.reach(i + 1, vec(x, (1.5 - i) * 0.0205, z - 0.0145).multiplyScalar(k))); G.reach(0, vec(-0.002, 0.016, z + 0.037).multiplyScalar(k)); return { p, f, n, a: G.angles };
}
/** strumming hand (right): comes over the upper edge of the body, loose fist, thumb against the index finger, tips just in front of the strings; for the point where the hand meets the middle string */
export function strumStrings(rig: Rig, zs: number, k: number, bass: boolean): Grasp {
  const f = vec(-0.66, 0.72, 0.3).normalize(), n = vec(-0.16, -0.14, 1); n.addScaledVector(f, -n.dot(f)).normalize(); const c = new Solver(rig).hand, S: Solid[] = [{ c: [0, 0, zs + 0.2], h: [1, 1, 0.2] }], G = new Grasper(rig, 1, S, k);
  const p = vec(0, 0, zs * k).addScaledVector(f, -(bass ? 0.125 : 0.112) * c); G.hover(p, f, n, bass ? [[0.04, 0.42, 0.55, 0.3], [0, 0.5, 0.55, 0.3], [-0.04, 0.8, 0.8, 0.4], [-0.08, 0.95, 0.85, 0.4]] : [[0.02, 0.62, 0.85, 0.4], [0, 0.78, 0.92, 0.42], [-0.03, 0.9, 0.98, 0.45], [-0.06, 1, 1, 0.45]], -0.001 * k); return { p, f, n, a: G.angles };
}
/** both hands on a camera at the eye: right hand round the grip with the index on the button, left palm under the lens */
export function holdCamera(rig: Rig, h: CameraHold, scale: number): [Grasp, Grasp] {
  const k = 1 / scale, zf = -h.t / 2, ax = h.axis; const body: Solid = { c: [0, (h.y0 + h.y1) / 2, 0], h: [h.w / 2 - 0.002, (h.y1 - h.y0) / 2, h.t / 2] }, lens: Solid = { a: [ax[0], ax[1], ax[2] + 0.01], b: [ax[0], ax[1], ax[2] - h.len - 0.15], r: h.r }; /* longer than the real one: nothing may stand in front of the glass */ const S: Solid[] = [body, lens]; if (h.gd > 0.004) { const r = Math.min(0.016, h.gd * 0.75); S.push({ c: [h.gx, (h.y0 + h.y1) / 2, zf - (h.gd - r) / 2], h: [r, (h.y1 - h.y0) / 2 - 0.002, (h.gd - r) / 2] }, { a: [h.gx, h.y0, zf - h.gd + r], b: [h.gx, h.y1 - 0.002, zf - h.gd + r], r }); }
  const c = new Solver(rig).hand; const kn = 0.0885 * c;
  // ---- right: the hand comes up steeply beside the grip, knuckles at the side of the body, so that the middle joints bend round the front of the grip; thumb across the back
  const f = vec(-0.499, 0.748, -0.437).normalize(), n = vec(-0.658, -0.427, 0.753); n.addScaledVector(f, -n.dot(f)).normalize();
  const p = vec(h.w / 2 + 0.007, h.y1 - 0.046, zf - h.gd + 0.022).multiplyScalar(k).addScaledVector(f, -kn); const R = new Grasper(rig, 1, S, k); R.seat(p, f, n, vec(1, 0, 0));
  R.close(2, undefined, 1.04).reach(1, vec(h.shutter[0], h.shutter[1] + 0.007, h.shutter[2]).multiplyScalar(k)).reach(0, vec(h.w / 2 - 0.026, h.y1 - 0.024, h.t / 2 + 0.009).multiplyScalar(k)); const right = { p, f, n, a: R.angles };
  // ---- left: palm under the barrel, fingers up its far side, thumb on the near side; short lenses share the palm with the body
  const th = h.len < 0.06 ? 1.2 : 1.12, ph = 0.38, F = vec(Math.cos(ph) * Math.sin(th), Math.sin(ph) * Math.sin(th), -Math.cos(th)).normalize(), N = vec(-Math.sin(ph), Math.cos(ph), 0); N.addScaledVector(F, -N.dot(F)).normalize();
  const zc = Math.max(ax[2] - Math.min(0.13, Math.max(0.03, h.len * 0.5)), ax[2] - h.len + 0.012 + 0.054 * scale); const P = vec(ax[0] + Math.sin(ph) * (h.r + 0.012), ax[1] - Math.cos(ph) * (h.r + 0.012), zc).multiplyScalar(k).addScaledVector(F, -0.062 * c); const L = new Grasper(rig, 0, S, k); L.seat(P, F, N, vec(Math.sin(ph) * 0.4, -1, 0).normalize());
  L.close(1, undefined, h.len < 0.1 ? 0.95 : 0.25).reach(0, vec(ax[0] - h.r - 0.008, ax[1] - h.r * 0.05, Math.max(zc - 0.012, ax[2] - h.len + 0.016)).multiplyScalar(k)); return [{ p: P, f: F, n: N, a: L.angles }, right];
}
