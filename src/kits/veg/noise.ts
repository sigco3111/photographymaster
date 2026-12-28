/** Deterministic noise + tileable noise fields used by terrain, bark, rocks and water. No Math.random. */
export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function h2(x: number, y: number, s = 0) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
export function h3(x: number, y: number, z: number, s = 0) { return h2(x + Math.imul(z, 7919), y + Math.imul(z, 104729), s); }
const G = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** gradient noise, about -1..1; period>0 makes it tile */
export function perlin(x: number, y: number, s = 0, p = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi; const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const g = (ix: number, iy: number, dx: number, dy: number) => { if (p) { ix = mod(ix, p); iy = mod(iy, p); } const q = G[(h2(ix, iy, s) * 16) | 0]; return q[0] * dx + q[1] * dy; };
  return 1.5 * lerp(lerp(g(xi, yi, fx, fy), g(xi + 1, yi, fx - 1, fy), u), lerp(g(xi, yi + 1, fx, fy - 1), g(xi + 1, yi + 1, fx - 1, fy - 1), u), v);
}
export function fbm(x: number, y: number, oct = 5, s = 0, p = 0, gain = 0.5) { let a = 0.5, r = 0; for (let i = 0; i < oct; i++) { r += a * perlin(x, y, s + i * 17, p); x *= 2; y *= 2; p *= 2; a *= gain; } return r; }
/** ridged multifractal 0..1 */
export function ridged(x: number, y: number, oct = 5, s = 0) { let a = 0.5, r = 0, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(perlin(x, y, s + i * 31)); n *= n * w; w = clamp(n * 2); r += n * a; x *= 2.03; y *= 2.03; a *= 0.5; } return r; }
export function noise3(x: number, y: number, z: number, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi; const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz); const H = (a: number, b: number, c: number) => h3(xi + a, yi + b, zi + c, s) * 2 - 1;
  return lerp(lerp(lerp(H(0, 0, 0), H(1, 0, 0), u), lerp(H(0, 1, 0), H(1, 1, 0), u), v), lerp(lerp(H(0, 0, 1), H(1, 0, 1), u), lerp(H(0, 1, 1), H(1, 1, 1), u), v), w);
}
export function fbm3(x: number, y: number, z: number, oct = 4, s = 0) { let a = 0.5, r = 0; for (let i = 0; i < oct; i++) { r += a * noise3(x, y, z, s + i * 13); x *= 2.07; y *= 2.07; z *= 2.07; a *= 0.5; } return r; }

export const FN = 512;
export interface Fields { fbm: Float32Array; fbm2: Float32Array; ridge: Float32Array; f1: Float32Array; edge: Float32Array; id: Float32Array; white: Float32Array }
let fields: Fields | null = null;
/** 512² tileable base fields (0..1), built once (~120 ms); layers combine them at integer frequencies */
export function getFields(): Fields {
  if (fields) return fields; const N = FN, mk = () => new Float32Array(N * N); const F: Fields = { fbm: mk(), fbm2: mk(), ridge: mk(), f1: mk(), edge: mk(), id: mk(), white: mk() }; const C = 16, cs = N / C;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x / N, v = y / N; F.white[i] = h2(x, y, 5);
    F.fbm[i] = clamp(0.5 + fbm(u * 4, v * 4, 6, 1, 4, 0.55) * 0.75); F.fbm2[i] = clamp(0.5 + fbm(u * 8, v * 8, 5, 91, 8, 0.6) * 0.75);
    let a = 0.5, r = 0, f = 4; for (let k = 0; k < 4; k++) { r += a * (1 - Math.abs(perlin(u * f, v * f, 200 + k, f))); f *= 2; a *= 0.5; } F.ridge[i] = clamp(r);
    const cx = Math.floor(x / cs), cy = Math.floor(y / cs); let d1 = 9, d2 = 9, id = 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const gx = mod(cx + k, C), gy = mod(cy + j, C); const dx = cx + k + h2(gx, gy, 7) - x / cs, dy = cy + j + h2(gx, gy, 8) - y / cs; const d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; id = h2(gx, gy, 9); } else if (d < d2) d2 = d; }
    F.f1[i] = d1; F.edge[i] = clamp(d2 - d1); F.id[i] = id;
  }
  return (fields = F);
}
/** sample a field at an integer frequency multiple with an offset */
export const fs = (f: Float32Array, x: number, y: number, k = 1, o = 0) => f[((((y * k + o * 0.618) | 0) & 511) << 9) | (((x * k + o) | 0) & 511)];
