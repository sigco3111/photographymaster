/** Pure DSP toolkit: no WebAudio, no DOM, so it runs in a worker and in node. Buffers are Float32Array at a given sample rate. */
export type Buf = Float32Array<ArrayBuffer>;
export const TAU = Math.PI * 2;

export class Rnd {
  private s: number;
  constructor(seed: number) { this.s = (seed * 2654435761 + 0x9e3779b9) >>> 0; this.next(); this.next(); }
  next() { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  /** multiplicative jitter: 1 +- k */ jit(k: number) { return 1 + (this.next() * 2 - 1) * k; }
  bi() { return this.next() * 2 - 1; }
  gauss() { return (this.next() + this.next() + this.next() + this.next() - 2) * 0.866; }
  chance(p: number) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
}

export const buf = (sr: number, t: number): Buf => new Float32Array(Math.max(1, Math.ceil(sr * t)));
export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
export const db = (d: number) => Math.pow(10, d / 20);
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Topology-preserving state variable filter: safe to modulate every sample. After run(): l, b (unity peak), h */
export class Svf {
  private g = 0; private k = 1; private a1 = 0; private a2 = 0; private a3 = 0; private c1 = 0; private c2 = 0; l = 0; b = 0; h = 0;
  constructor(f = 1000, q = 0.707, sr = 44100) { this.set(f, q, sr); }
  set(f: number, q: number, sr: number) { this.g = Math.tan(Math.PI * Math.min(0.47, Math.max(5, f) / sr)); this.k = 1 / q; this.a1 = 1 / (1 + this.g * (this.g + this.k)); this.a2 = this.g * this.a1; this.a3 = this.g * this.a2; return this; }
  run(x: number) { const v3 = x - this.c2, v1 = this.a1 * this.c1 + this.a2 * v3, v2 = this.c2 + this.a2 * this.c1 + this.a3 * v3; this.c1 = 2 * v1 - this.c1; this.c2 = 2 * v2 - this.c2; this.l = v2; this.b = this.k * v1; this.h = x - this.b - v2; return this; }
}
export type Mod = number | ((t: number) => number);
const at = (m: Mod, t: number) => (typeof m === 'number' ? m : m(t));

/** in-place filter; cutoff may be a function of time (seconds) */
export function filt(x: Buf, kind: 'lp' | 'hp' | 'bp', f: Mod, q: number, sr: number): Buf {
  const s = new Svf(at(f, 0), q, sr), mod = typeof f !== 'number';
  for (let i = 0; i < x.length; i++) { if (mod && (i & 31) === 0) s.set(at(f, i / sr), q, sr); s.run(x[i]); x[i] = kind === 'lp' ? s.l : kind === 'hp' ? s.h : s.b; }
  return x;
}
/** peaking EQ (linear gain at the centre) */
export function peakEq(x: Buf, f: number, q: number, gain: number, sr: number): Buf { const s = new Svf(f, q, sr); for (let i = 0; i < x.length; i++) x[i] += (gain - 1) * s.run(x[i]).b; return x; }
/** sum of parallel band-passes: [freq, q, gain][] */
export function bank(x: Buf, bands: readonly (readonly [number, number, number])[], sr: number): Buf {
  const out = new Float32Array(x.length); for (const [f, q, g] of bands) { const s = new Svf(f, q, sr); for (let i = 0; i < x.length; i++) out[i] += g * s.run(x[i]).b; } return out;
}

export function white(n: number, r: Rnd): Buf { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = r.next() * 2 - 1; return o; }
export function pink(n: number, r: Rnd): Buf {
  const o = new Float32Array(n); let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0;
  for (let i = 0; i < n; i++) { const w = r.next() * 2 - 1; a = 0.99886 * a + w * 0.0555179; b = 0.99332 * b + w * 0.0750759; c = 0.969 * c + w * 0.153852; d = 0.8665 * d + w * 0.3104856; e = 0.55 * e + w * 0.5329522; f = -0.7616 * f - w * 0.016898; o[i] = (a + b + c + d + e + f + g + w * 0.5362) * 0.16; g = w * 0.115926; }
  return o;
}
export function brown(n: number, r: Rnd): Buf { const o = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { y = y * 0.996 + (r.next() * 2 - 1) * 0.09; o[i] = y; } return o; }

/** piecewise-linear curve through [t, v] points; monotone t. Fast for increasing queries. */
export function curve(p: readonly (readonly [number, number])[]): (t: number) => number {
  let i = 0; return t => { if (t <= p[0][0]) return p[0][1]; if (t < p[i][0]) i = 0; while (i < p.length - 1 && t >= p[i + 1][0]) i++; if (i >= p.length - 1) return p[p.length - 1][1]; const a = p[i], b = p[i + 1]; return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]); };
}
/** smooth random control signal around 0 (+-1), `rate` = new targets per second */
export function drift(r: Rnd, rate: number, dur: number): (t: number) => number {
  const n = Math.ceil(dur * rate) + 3, v = Array.from({ length: n }, () => r.bi()); return t => { const x = clamp(t * rate, 0, n - 2.001), i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return v[i] + (v[i + 1] - v[i]) * u; };
}
export function apply(x: Buf, g: (t: number) => number, sr: number): Buf { let a = g(0); for (let i = 0; i < x.length; i += 16) { const b = g((i + 16) / sr), d = (b - a) / 16; for (let k = 0; k < 16 && i + k < x.length; k++) x[i + k] *= a + d * k; a = b; } return x; }
export function gain(x: Buf, g: number): Buf { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
/** mix src into out at time t (seconds) */
export function add(out: Buf, src: Buf, t: number, g: number, sr: number): Buf { const o = Math.round(t * sr); for (let i = Math.max(0, -o), n = Math.min(src.length, out.length - o); i < n; i++) out[o + i] += src[i] * g; return out; }
/** same, but wraps around the end: used to build seamless musical loops */
export function addWrap(out: Buf, src: Buf, t: number, g: number, sr: number): Buf { const n = out.length; let o = Math.round(t * sr) % n; if (o < 0) o += n; for (let i = 0; i < src.length; i++) { out[o] += src[i] * g; if (++o >= n) o = 0; } return out; }
export function fade(x: Buf, inS: number, outS: number, sr: number): Buf { const a = Math.min(x.length, Math.round(inS * sr)), b = Math.min(x.length, Math.round(outS * sr)); for (let i = 0; i < a; i++) x[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / a); for (let i = 0; i < b; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / b); return x; }
export function drive(x: Buf, g: number): Buf { const k = 1 / Math.tanh(g); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g) * k; return x; }
export function peak(x: Buf) { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return m; }
export function rms(x: Buf) { let m = 0; for (let i = 0; i < x.length; i++) m += x[i] * x[i]; return Math.sqrt(m / x.length); }
export function norm(x: Buf, p = 1): Buf { const m = peak(x); return m > 1e-9 ? gain(x, p / m) : x; }
export function normRms(x: Buf, p = 0.1): Buf { const m = rms(x); return m > 1e-9 ? gain(x, p / m) : x; }

/** x holds n + xf samples of a stationary sound; returns n samples that loop seamlessly (equal-power crossfade) */
export function loopify(x: Buf, n: number): Buf {
  const o = x.slice(0, n), xf = x.length - n; for (let i = 0; i < xf; i++) { const u = (i / xf) * Math.PI * 0.5; o[i] = x[i] * Math.sin(u) + x[n + i] * Math.cos(u); } return o;
}

export type Mode = readonly [freq: number, t60: number, amp: number];
/** struck resonant body: sum of decaying partials, added into out */
export function modal(out: Buf, t: number, modes: readonly Mode[], g: number, r: Rnd, sr: number, o: { detune?: number; attack?: number } = {}): Buf {
  const s = Math.round(t * sr), at = Math.max(1, (o.attack ?? 0.00025) * sr);
  for (const [f0, t60, a] of modes) {
    const f = f0 * r.jit(o.detune ?? 0.012); if (f > sr * 0.46) continue; const w = (TAU * f) / sr, d = Math.pow(0.001, 1 / (t60 * sr)), n = Math.min(out.length - s, Math.ceil(t60 * sr * 1.3)); const c = Math.cos(w) * d, z = Math.sin(w) * d, p = r.next() * 0.6; let x = Math.cos(p) * a * g * r.jit(0.15), y = Math.sin(p) * a * g;
    for (let i = 0; i < n; i++) { const e = i < at ? i / at : 1; if (s + i >= 0) out[s + i] += y * e; const nx = x * c - y * z; y = x * z + y * c; x = nx; }
  }
  return out;
}
/** filtered noise burst with a sharp attack and exponential decay (t60 seconds) */
export function burst(out: Buf, t: number, f: number, q: number, t60: number, g: number, r: Rnd, sr: number, o: { attack?: number; to?: number; kind?: 'bp' | 'hp' | 'lp' } = {}): Buf {
  const s = Math.round(t * sr), n = Math.min(out.length - s, Math.ceil(t60 * sr * 1.25)), at = Math.max(1, (o.attack ?? 0.0003) * sr), d = Math.pow(0.001, 1 / (t60 * sr)); const v = new Svf(f, q, sr); let e = g; const kind = o.kind ?? 'bp';
  for (let i = 0; i < n; i++) { if (o.to !== undefined && (i & 15) === 0) v.set(f * Math.pow(o.to / f, i / n), q, sr); v.run(r.next() * 2 - 1); const y = kind === 'bp' ? v.b * Math.sqrt(q) * 1.4 : kind === 'hp' ? v.h : v.l; if (s + i >= 0) out[s + i] += y * e * (i < at ? i / at : 1); if (i >= at) e *= d; }
  return out;
}
/** low body thump: sine with falling pitch */
export function thump(out: Buf, t: number, f0: number, f1: number, t60: number, g: number, sr: number, attack = 0.0012): Buf {
  const s = Math.round(t * sr), n = Math.min(out.length - s, Math.ceil(t60 * sr * 1.2)), d = Math.pow(0.001, 1 / (t60 * sr)), at = Math.max(1, attack * sr); let p = 0, e = g; const k = Math.pow(0.001, 1 / (t60 * 0.45 * sr)); let u = 1;
  for (let i = 0; i < n; i++) { p += (TAU * (f1 + (f0 - f1) * u)) / sr; u *= k; if (s + i >= 0) out[s + i] += Math.sin(p) * e * (i < at ? i / at : 1); if (i >= at) e *= d; }
  return out;
}
/** band-limited sawtooth step; phase in 0..1, dt = f/sr */
export function saw(p: number, dt: number) { let y = 2 * p - 1; if (p < dt) { const u = p / dt; y -= u + u - u * u - 1; } else if (p > 1 - dt) { const u = (p - 1) / dt; y -= u * u + u + u + 1; } return y; }
export const pulse = (p: number, dt: number, w: number) => { let q = p + w; if (q >= 1) q -= 1; return saw(p, dt) - saw(q, dt); };

/** 8-line feedback delay network: baked rooms for distant or musical sources. Returns wet only, two decorrelated channels. */
export function verb(x: Buf, sr: number, o: { t60: number; damp?: number; size?: number; pre?: number; tail?: number; wrap?: boolean }): [Buf, Buf] {
  const N = 8, size = o.size ?? 1, lens = [1423, 1687, 1867, 2053, 2251, 2399, 2621, 2903].map(l => Math.max(16, Math.round((l * size * sr) / 44100))); const lines = lens.map(l => new Float32Array(l)); const idx = new Int32Array(N); const g = lens.map(l => Math.pow(0.001, l / sr / o.t60)); const lpK = Math.exp((-TAU * (o.damp ?? 5000)) / sr); const lp = new Float64Array(N); const pre = Math.round((o.pre ?? 0.01) * sr);
  const total = o.wrap ? x.length : x.length + Math.round((o.tail ?? o.t60) * sr); const L = new Float32Array(total), R = new Float32Array(total); const y = new Float64Array(N); const start = o.wrap ? -Math.min(x.length, Math.round(o.t60 * sr)) : 0;
  for (let i = start; i < total; i++) {
    let k = i - pre; if (o.wrap) k = ((k % x.length) + x.length) % x.length; const inp = k >= 0 && k < x.length ? x[k] : 0; let sum = 0; for (let j = 0; j < N; j++) { const v = lines[j][idx[j]]; lp[j] = v + (lp[j] - v) * lpK; y[j] = lp[j] * g[j]; sum += y[j]; } sum *= 2 / N;
    for (let j = 0; j < N; j++) { lines[j][idx[j]] = y[j] - sum + inp * (j & 1 ? -0.35 : 0.35); if (++idx[j] >= lens[j]) idx[j] = 0; }
    if (i >= 0) { L[i] = y[0] + y[2] - y[4] + y[6]; R[i] = y[1] - y[3] + y[5] + y[7]; }
  }
  return [L, R];
}
/** dry + baked room, mono */
export function room(x: Buf, sr: number, t60: number, wet: number, o: { damp?: number; size?: number; pre?: number; wrap?: boolean } = {}): Buf { const [a, b] = verb(x, sr, { t60, ...o }); for (let i = 0; i < a.length; i++) a[i] = (i < x.length ? x[i] : 0) + (a[i] + b[i]) * 0.7 * wet; return a; }

// ---------- measurement ----------
/** K-weighting (BS.1770 shape, two filters) so levels follow hearing instead of raw energy */
export function kWeight(x: Buf, sr: number): Buf { const y = x.slice(); const hs = new Svf(1500, 0.71, sr), hp = new Svf(38, 0.5, sr); for (let i = 0; i < y.length; i++) { const v = hs.run(y[i]); const s = v.l + v.b * 1.26 + v.h * 1.585; y[i] = hp.run(s).h; } return y; }
/** loudest window (seconds) of the K-weighted signal, in dB (LUFS-like). window 0 = whole file */
export function loudness(ch: Buf[], sr: number, window: number): number {
  const w = ch.map(c => kWeight(c, sr)), n = w[0].length, m = window ? Math.min(n, Math.round(window * sr)) : n; let acc = 0, best = 0; for (let i = 0; i < n; i++) { for (const c of w) { acc += c[i] * c[i]; if (i >= m) acc -= c[i - m] * c[i - m]; } if (acc > best) best = acc; } const len = window ? Math.round(window * sr) : m; return -0.691 + 10 * Math.log10(best / len + 1e-12);
}
