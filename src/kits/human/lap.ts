/**
 * Hands that lie on the thighs of somebody seated. How far the cloth (or the skirt) stands off the thigh bone is measured on the triangles of that body, once, so the palm lies on it instead of in it.
 * Seen along the leg at rest: `t` from the hip (0) to the knee (1), `x` metres to the outside of the bone, height towards the front, which is the top when the leg is bent.
 */
import type * as THREE from 'three';
import { L_THIGH, leg, type Rig } from './rig';
import { clamp } from './math';
const NT = 10, NX = 9, T0 = 0.28, DT = 0.08, DX = 0.02, X0 = -0.08; const memo = new WeakMap<THREE.BufferGeometry, Float32Array>();
/** a thigh in trousers, for bodies nobody measured */
const PLAIN = new Float32Array(NT * NX).map((_, i) => { const t = T0 + Math.floor(i / NX) * DT, x = X0 + (i % NX) * DX, r = 0.082 - 0.022 * t; return Math.sqrt(Math.max(0, r * r - x * x)); });
export function legTop(g: THREE.BufferGeometry, rig: Rig): Float32Array {
  const old = memo.get(g); if (old) return old; const H = new Float32Array(NT * NX).fill(-1), P = g.attributes.position.array, I = g.index!.array, B = rig.bind, u = [0, 0, 0], v = [0, 0, 0], w = [0, 0, 0];
  for (const s of [0, 1]) { const a = B[leg(s, 0)], b = B[leg(s, 1)], len = a[1] - b[1], m = s ? 1 : -1, lo = b[1] - 0.05 * len, hi = a[1] - 0.2 * len; const at = (i: number, o: number[]) => { const t = (a[1] - P[i + 1]) / len; o[0] = (t - T0) / DT; o[1] = ((P[i] - a[0] - (b[0] - a[0]) * t) * m - X0) / DX; o[2] = a[2] + (b[2] - a[2]) * t - P[i + 2]; };
    for (let k = 0; k < I.length; k += 3) { const i = I[k] * 3, j = I[k + 1] * 3, q = I[k + 2] * 3; if (Math.max(P[i + 1], P[j + 1], P[q + 1]) < lo || Math.min(P[i + 1], P[j + 1], P[q + 1]) > hi || P[i] * m < -0.03) continue; at(i, u); at(j, v); at(q, w); const x0 = Math.max(0, Math.ceil(Math.min(u[1], v[1], w[1]))), x1 = Math.min(NX - 1, Math.floor(Math.max(u[1], v[1], w[1]))), t0 = Math.max(0, Math.ceil(Math.min(u[0], v[0], w[0]))), t1 = Math.min(NT - 1, Math.floor(Math.max(u[0], v[0], w[0]))); if (x0 > x1 || t0 > t1) continue;
      const d = (v[0] - u[0]) * (w[1] - u[1]) - (w[0] - u[0]) * (v[1] - u[1]); if (Math.abs(d) < 1e-9) continue; for (let y = t0; y <= t1; y++) for (let x = x0; x <= x1; x++) { const e = ((y - u[0]) * (w[1] - u[1]) - (w[0] - u[0]) * (x - u[1])) / d, f = ((v[0] - u[0]) * (x - u[1]) - (y - u[0]) * (v[1] - u[1])) / d; if (e < -1e-4 || f < -1e-4 || e + f > 1.0001) continue; const z = u[2] + (v[2] - u[2]) * e + (w[2] - u[2]) * f, o = y * NX + x; if (z > H[o]) H[o] = z; } } }
  for (let i = 0; i < H.length; i++) if (H[i] < -0.02) H[i] = PLAIN[i] - 0.01; memo.set(g, H); return H;
}
/** height of the leg over its bone */
export function topAt(H: Float32Array | null, t: number, x: number) { const M = H ?? PLAIN, a = clamp((t - T0) / DT, 0, NT - 1.001), b = clamp((x - X0) / DX, 0, NX - 1.001), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, o = i * NX + j; return (M[o] * (1 - v) + M[o + 1] * v) * (1 - u) + (M[o + NX] * (1 - v) + M[o + NX + 1] * v) * u; }
/** where the hand lies: middle of the palm, and how far the fingers turn to the inside of the knee */
export const LAY = { t: 0.62, x: 0.004, turn: 0.42, palm: 0.064 };
/** height and slopes (along the leg, to the outside) under the palm, smoothed over its width */
export function under(H: Float32Array | null, t: number, x: number): [number, number, number] { const a = 0.03, k = a / L_THIGH, n = topAt(H, t, x + a), s = topAt(H, t, x - a), e = topAt(H, t + k, x), w = topAt(H, t - k, x), c = topAt(H, t, x); return [Math.max(c, (n + s) / 2, (e + w) / 2), (e - w) / (2 * a), (n - s) / (2 * a)]; }
