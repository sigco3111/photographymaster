/** Small math helpers shared by the human kit (no allocations in hot paths). */
export type V3 = [number, number, number];
export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const gauss = (x: number, s: number) => Math.exp(-(x * x) / (s * s));
export const g2 = (x: number, y: number, sx: number, sy: number) => Math.exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy));
/** polynomial smooth min / max */
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mixv = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const hash2 = (x: number, y: number) => hash(x * 1.37 + y * 57.31);
/** smooth value noise -1..1 */
export function noise2(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return (lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v)) * 2 - 1;
}
/** Monotone-ish cubic table: rows = [x, a, b, c...] sorted ascending in x, resampled to a uniform lookup */
export class Table {
  n = 96; k: number; x0: number; x1: number; d: Float32Array;
  constructor(public rows: number[][]) {
    this.k = rows[0].length - 1; this.x0 = rows[0][0]; this.x1 = rows[rows.length - 1][0]; this.d = new Float32Array((this.n + 1) * this.k);
    for (let i = 0; i <= this.n; i++) { const x = this.x0 + (this.x1 - this.x0) * i / this.n; for (let c = 0; c < this.k; c++) this.d[i * this.k + c] = hermite(rows, x, c + 1); }
  }
  get(x: number, c: number) { let t = (x - this.x0) / (this.x1 - this.x0) * this.n; if (t <= 0) return this.d[c]; if (t >= this.n) return this.d[this.n * this.k + c]; const i = t | 0; t -= i; const j = i * this.k + c; return this.d[j] + (this.d[j + this.k] - this.d[j]) * t; }
  map(fn: (row: number[]) => number[]) { return new Table(this.rows.map(r => fn([...r]))); }
}
function hermite(r: number[][], x: number, c: number) {
  let i = 0; while (i < r.length - 2 && x > r[i + 1][0]) i++; const p = r[Math.max(0, i - 1)], a = r[i], b = r[i + 1], q = r[Math.min(r.length - 1, i + 2)]; const h = b[0] - a[0], t = clamp((x - a[0]) / h);
  const d = (b[c] - a[c]) / h; const d0 = i > 0 ? (a[c] - p[c]) / (a[0] - p[0]) : d, d1 = i < r.length - 2 ? (q[c] - b[c]) / (q[0] - b[0]) : d;
  const m0 = d0 * d <= 0 ? 0 : 2 * d0 * d / (d0 + d), m1 = d1 * d <= 0 ? 0 : 2 * d1 * d / (d1 + d); // harmonic (Fritsch–Butland)
  const t2 = t * t, t3 = t2 * t; return a[c] * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + b[c] * (3 * t2 - 2 * t3) + m1 * h * (t3 - t2);
}
