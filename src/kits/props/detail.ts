/** One shared 512px texture array holding every micro-surface used by props, vehicles and food.
 *  RG = tangent normal, B = albedo multiplier (0.5 = 1x), A = roughness multiplier (0.5 = 1x). */
import * as THREE from 'three';
export const L = { PLAIN: 0, WOOD: 1, BRUSH: 2, FABRIC: 3, LEATHER: 4, CONCRETE: 5, RUBBER: 6, RUST: 7, WICKER: 8, PAPER: 9, KNURL: 10, CRUST: 11, CRUMB: 12, MEAT: 13, GRAIN: 14, LEAF: 15, CHAR: 16, CHIP: 17, STRAW: 18, PERF: 19, CLOTH: 20, STREAK: 21, TREAD: 22, RIB: 23, PULP: 24, KNIT: 25, LABEL: 255 } as const;
/** metres covered by one tile, per layer */
export const TILE = [.35, .7, .12, .09, .055, .5, .05, .5, .16, .25, .012, .07, .04, .06, .03, .08, .09, .45, .12, .06, .03, .8, .16, .08, .03, .08];
const N = 512, NL = TILE.length; let tex: THREE.DataArrayTexture | null = null;
const fract = (x: number) => x - Math.floor(x); const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lat = (x: number, y: number, s: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** tileable value noise, separate frequencies per axis */
function noise(fx: number, fy: number, seed: number) {
  const o = new Float32Array(N * N), g = new Float32Array(fx * fy); for (let y = 0; y < fy; y++) for (let x = 0; x < fx; x++) g[y * fx + x] = lat(x, y, seed);
  const xi = new Int32Array(N), xj = new Int32Array(N), xt = new Float32Array(N); for (let x = 0; x < N; x++) { const u = x / N * fx, i = Math.floor(u), t = u - i; xi[x] = i % fx; xj[x] = (i + 1) % fx; xt[x] = t * t * (3 - 2 * t); }
  for (let y = 0; y < N; y++) { const v = y / N * fy, j = Math.floor(v), t0 = v - j, t = t0 * t0 * (3 - 2 * t0), a = (j % fy) * fx, b = ((j + 1) % fy) * fx; for (let x = 0; x < N; x++) { const p = xi[x], q = xj[x], s = xt[x]; const c = g[a + p] + (g[a + q] - g[a + p]) * s, d = g[b + p] + (g[b + q] - g[b + p]) * s; o[y * N + x] = c + (d - c) * t; } } return o;
}
/** tileable worley: F1 and F2 distances (in cells) */
function worley(f: number, seed: number) {
  const a = new Float32Array(N * N), b = new Float32Array(N * N); const px = new Float32Array(f * f), py = new Float32Array(f * f); for (let i = 0; i < f * f; i++) { px[i] = lat(i, 1, seed); py[i] = lat(i, 2, seed); }
  for (let y = 0; y < N; y++) { const v = y / N * f, j = v | 0; for (let x = 0; x < N; x++) { const u = x / N * f, i = u | 0; let d1 = 9, d2 = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q + f) % f) * f + (i + p + f) % f; const dx = i + p + px[k] - u, dy = j + q + py[k] - v, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } a[y * N + x] = Math.sqrt(d1); b[y * N + x] = Math.sqrt(d2); } } return [a, b];
}
export function detailArray(): THREE.DataArrayTexture {
  if (tex) return tex; const data = new Uint8Array(N * N * 4 * NL); const h = new Float32Array(N * N);
  const n4 = noise(4, 4, 1), n8 = noise(8, 8, 2), n16 = noise(16, 16, 3), n32 = noise(32, 32, 4), n64 = noise(64, 64, 5), n128 = noise(128, 128, 6), n256 = noise(256, 256, 7), sA = noise(4, 128, 8), sB = noise(8, 256, 9), sC = noise(2, 32, 10);
  const [w12, x12] = worley(12, 1), [w28, x28] = worley(28, 2), [w48] = worley(48, 3);
  const layer = (l: number, str: number, f: (i: number, x: number, y: number, o: { h: number; a: number; r: number }) => void) => {
    const o = { h: 0, a: .5, r: .5 }, base = l * N * N * 4; for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { o.h = 0; o.a = .5; o.r = .5; f(i, x / N, y / N, o); h[i] = o.h; data[base + i * 4 + 2] = Math.max(0, Math.min(255, o.a * 255)); data[base + i * 4 + 3] = Math.max(0, Math.min(255, o.r * 255)); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; const dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * str, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * str, k = 127 / Math.sqrt(dx * dx + dy * dy + 1); data[base + i * 4] = 128 - dx * k; data[base + i * 4 + 1] = 128 - dy * k; }
  };
  layer(L.PLAIN, 1.2, (i, _x, _y, o) => { const f = n4[i] * .5 + n16[i] * .3 + n64[i] * .2; o.h = n32[i] * .25 + n128[i] * .06; o.a = .5 + (f - .5) * .1; o.r = .5 + (n8[i] - .5) * .22 + (sB[i] - .5) * .08; });
  layer(L.WOOD, 3, (i, _x, y, o) => { const q = y * 9 + n4[i] * 2.2 + sC[i] * 1.5, ring = Math.pow(fract(q), 2.2), pore = ss(.72, .92, sB[i]) * ss(.35, .6, sA[i]); o.h = -pore * .5 - ring * .22 + sB[i] * .2; o.a = .58 - ring * .17 - pore * .16 + (sA[i] - .5) * .16 + (n4[i] - .5) * .12; o.r = .5 + pore * .2 + (sB[i] - .5) * .15; });
  layer(L.BRUSH, .55, (i, _x, _y, o) => { o.h = sB[i] * .35 + sA[i] * .2; o.a = .5 + (sB[i] - .5) * .08 + (n4[i] - .5) * .04; o.r = .5 + (sB[i] - .5) * .3 + (n8[i] - .5) * .15; });
  layer(L.FABRIC, 3, (i, x, y, o) => { const u = x * 48, v = y * 48, c = (Math.floor(u) + Math.floor(v)) & 1; const a = Math.sin(fract(u) * Math.PI), b = Math.sin(fract(v) * Math.PI); o.h = c ? a * .9 + b * .25 : b * .9 + a * .25; o.h += n256[i] * .3; o.a = .34 + o.h * .16 + (c ? .02 : -.01) + (n16[i] - .5) * .08; o.r = .5; });
  layer(L.LEATHER, 2.6, (i, _x, _y, o) => { const e = ss(.02, .32, x28[i] - w28[i]); o.h = e * .8 + n64[i] * .25 + n128[i] * .1; o.a = .44 + e * .07 + (n8[i] - .5) * .08; o.r = .57 - e * .1 + (n16[i] - .5) * .1; });
  layer(L.CONCRETE, 2.2, (i, _x, _y, o) => { const pit = ss(.16, .06, w12[i]) * ss(.4, .7, n16[i]); const f = n4[i] * .35 + n16[i] * .3 + n64[i] * .2 + n256[i] * .15; o.h = f - pit * .9 + n256[i] * .15; o.a = .5 + (f - .5) * .42 - pit * .14; o.r = .52; });
  layer(L.RUBBER, 1.8, (i, _x, _y, o) => { o.h = n128[i] * .5 + n256[i] * .45; o.a = .5 + (n8[i] - .5) * .07; o.r = .5 + (n32[i] - .5) * .1; });
  layer(L.RUST, 2.6, (i, _x, _y, o) => { const f = n8[i] * .4 + n32[i] * .3 + n128[i] * .3; o.h = f * .9 + n256[i] * .4; o.a = .5 + (f - .5) * .75; o.r = .52; });
  layer(L.WICKER, 4, (i, x, y, o) => { const r = Math.floor(y * 12), u = x * 8 + (r & 1) * .5, a = Math.sin(fract(u) * Math.PI), b = Math.sin(fract(y * 12) * Math.PI); o.h = Math.sqrt(a) * b * 1.6 + (sB[i] - .5) * .25; o.a = .24 + a * b * .34 + (sB[i] - .5) * .1; o.r = .5; });
  layer(L.PAPER, 1.2, (i, _x, _y, o) => { o.h = n128[i] * .2 + n256[i] * .25 + n8[i] * .3; o.a = .5 + (n128[i] - .5) * .05 + (n8[i] - .5) * .05; });
  layer(L.KNURL, 3.2, (i, x, y, o) => { const u = Math.abs(fract((x + y) * 8) - .5) * 2, v = Math.abs(fract((x - y) * 8) - .5) * 2; o.h = Math.min(u, v) * 3; o.a = .38 + Math.min(u, v) * .22; o.r = .5; });
  layer(L.CRUST, 3.4, (i, _x, _y, o) => { const f = n8[i] * .4 + n16[i] * .3 + n64[i] * .3, cr = ss(.09, .0, x12[i] - w12[i]) * ss(.45, .7, n8[i]); const po = ss(.2, .08, w28[i]); o.h = f * 1.1 - cr * .5 - po * .35 + n128[i] * .15; o.a = .52 + (f - .5) * .5 + cr * .1 - po * .1; o.r = .5 + (n16[i] - .5) * .3; });
  layer(L.CRUMB, 4, (i, _x, _y, o) => { const p = ss(.42, .12, w12[i]) * .8 + ss(.4, .15, w28[i]) * .6 + ss(.4, .15, w48[i]) * .3; o.h = -p * 1.3 + n128[i] * .25; o.a = .56 - p * .13 + (n16[i] - .5) * .06; o.r = .55; });
  layer(L.MEAT, 2.6, (i, _x, _y, o) => { const f = sA[i] * .5 + sB[i] * .3 + n32[i] * .2; o.h = f * .9 + n64[i] * .2; o.a = .5 + (f - .5) * .5 + (n8[i] - .5) * .15; o.r = .5 + (n16[i] - .5) * .35; });
  layer(L.GRAIN, 3.4, (i, _x, _y, o) => { const e = ss(.5, .05, w48[i]); o.h = e * .7 + n256[i] * .15; o.a = .44 + e * .12; o.r = .5 - e * .06; });
  layer(L.LEAF, 2.4, (i, x, y, o) => { const m = Math.abs(y - .5), v = Math.abs(fract(x * 7 - m * 5) - .5), ve = ss(.1, .0, v), mid = ss(.03, .0, m); const e = ss(.0, .25, x28[i] - w28[i]); o.h = -ve * .7 - mid * .9 + e * .35; o.a = .46 + ve * .1 + mid * .16 + e * .05 + (n8[i] - .5) * .16; o.r = .5; });
  layer(L.CHAR, 3, (i, _x, _y, o) => { const f = n8[i] * .45 + n32[i] * .35 + n128[i] * .2, c = ss(.42, .66, f); o.h = f * .8 + n128[i] * .35; o.a = .62 - c * .52; o.r = .42 + c * .25; });
  layer(L.CHIP, 1.8, (i, _x, _y, o) => { const f = n64[i] * .4 + n128[i] * .35 + n32[i] * .25, c = ss(.7, .74, f) * ss(.5, .66, n8[i] * .6 + n4[i] * .4); o.h = -c * .4 + n64[i] * .1; o.a = .5 - c * .22 + (n4[i] - .5) * .1 + (sB[i] - .5) * .03; o.r = .5 + c * .3 + (n16[i] - .5) * .2; });
  layer(L.STRAW, 5, (i, _x, _y, o) => { const f = Math.max(sA[i], sB[i] * .9); o.h = f * 1.5; o.a = .1 + f * .55 + (n16[i] - .5) * .12; o.r = .5; });
  layer(L.PERF, 4, (i, x, y, o) => { const v = y * 14, r = Math.floor(v), u = x * 12 + (r & 1) * .5; const d = Math.hypot(fract(u) - .5, (fract(v) - .5) * .86), k = ss(.33, .27, d); o.h = -k * 1.2; o.a = .5 - k * .47; o.r = .5 + k * .3; });
  layer(L.CLOTH, 2, (i, x, y, o) => { const a = Math.abs(Math.sin(x * Math.PI * 40)), b = Math.abs(Math.sin(y * Math.PI * 40)); o.h = Math.max(a, b); o.a = .18 + o.h * .34; o.r = .5; });
  layer(L.STREAK, 1, (i, _x, _y, o) => { const j = (i % N) * N + ((i / N) | 0); const f = sA[j] * .55 + sC[j] * .45; o.h = n32[i] * .15; o.a = .5 + Math.min(0, f - .55) * .7 + (n16[i] - .5) * .08; o.r = .5 + (f - .5) * .3; });
  layer(L.TREAD, 5, (i, x, y, o) => { const u = fract(x * 8 + Math.abs(y - .5) * 1.6), g = Math.min(ss(.0, .07, u), ss(1, .93, u)); const v = fract(y * 4 + .5), c = Math.min(ss(.0, .06, v), ss(1, .94, v)); const sipe = ss(.02, .05, Math.abs(fract(u * 2 + y * 2) - .5)); o.h = Math.min(g, c) * 2.2 + sipe * .25; o.a = .3 + Math.min(g, c) * .18 + sipe * .03; });
  layer(L.RIB, 3, (i, x, _y, o) => { o.h = Math.sin(x * Math.PI * 2 * 8) * 3 * .6; o.a = .46 + Math.sin(x * Math.PI * 16) * .05 + (n8[i] - .5) * .08; });
  layer(L.PULP, 3, (i, _x, _y, o) => { const e = x12[i] - w12[i]; o.h = ss(0, .4, e) * .8 + sA[i] * .4; o.a = .44 + ss(0, .25, e) * .08 + (sA[i] - .5) * .1; o.r = .5; });
  layer(L.KNIT, 4, (i, x, y, o) => { const u = fract(x * 20), s = Math.abs(u - .5) * 2, v = fract(y * 26 + s * .8); const a = Math.sin(v * Math.PI) * (1 - Math.pow(Math.abs(s - .5) * 2, 3)); o.h = a * 1.6; o.a = .3 + a * .24 + (n16[i] - .5) * .06; });
  tex = new THREE.DataArrayTexture(data, N, N, NL); tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; tex.userData = { shared: true }; return tex;
}
// ---------- decal atlas: every printed label, screen, engraving in the kits lives in a few shared 2048px pages ----------
export interface Label { page: number; u0: number; v0: number; u1: number; v1: number; aspect: number }
type C2D = CanvasRenderingContext2D; interface Page { cv: HTMLCanvasElement; ctx: C2D; tex: THREE.CanvasTexture; x: number; y: number; row: number }
const pages: Page[] = [], cache = new Map<string, Label>(); const S = 2048;
export const decalPage = (i: number) => { while (pages.length <= i) { const cv = document.createElement('canvas'); cv.width = cv.height = S; const ctx = cv.getContext('2d')!; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = true; t.premultiplyAlpha = false; t.userData = { shared: true }; pages.push({ cv, ctx, tex: t, x: 0, y: 0, row: 0 }); } return pages[i]; };
/** draw something once into the shared atlas; `key` must identify the content. Transparent areas show the material underneath. */
export function label(key: string, w: number, h: number, draw: (c: C2D, w: number, h: number) => void): Label {
  const k = `${key}|${w}|${h}`, old = cache.get(k); if (old) return old; w = Math.min(S - 8, Math.ceil(w)); h = Math.min(S - 8, Math.ceil(h)); let pi = 0, p: Page;
  for (; ; pi++) { p = decalPage(pi); if (p.x + w + 8 > S) { if (p.y + p.row + h + 8 > S) continue; p.x = 0; p.y += p.row; p.row = 0; } if (p.y + h + 8 > S) continue; break; }
  const c = p.ctx; c.save(); c.beginPath(); c.rect(p.x, p.y, w + 8, h + 8); c.clip(); c.translate(p.x + 4, p.y + 4); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; draw(c, w, h); c.restore();
  const l: Label = { page: pi, u0: (p.x + 4.5) / S, u1: (p.x + 3.5 + w) / S, v0: 1 - (p.y + 3.5 + h) / S, v1: 1 - (p.y + 4.5) / S, aspect: w / h }; p.x += w + 8; p.row = Math.max(p.row, h + 8); p.tex.needsUpdate = true; cache.set(k, l); return l;
}
export const FONT = { sans: 'Helvetica Neue, Helvetica, Arial, sans-serif', cond: 'Avenir Next Condensed, Arial Narrow, Impact, sans-serif', serif: 'Didot, Georgia, serif', script: 'Snell Roundhand, Brush Script MT, cursive', mono: 'Menlo, Courier New, monospace', hand: 'Chalkduster, Marker Felt, Comic Sans MS, cursive', black: 'Arial Black, Futura, Helvetica Neue, sans-serif' };
export function fitText(c: C2D, t: string, x: number, y: number, w: number, size: number, font: string, weight = 'bold') { c.font = `${weight} ${size}px ${font}`; const m = c.measureText(t).width; if (m > w) c.font = `${weight} ${size * w / m}px ${font}`; c.fillText(t, x, y); }
/** simple text label, transparent (or filled) background */
export function textLabel(t: string, o: { h?: number; color?: string; bg?: string; font?: string; weight?: string; aspect?: number; border?: string } = {}): Label {
  const h = o.h ?? 64, as = o.aspect ?? Math.max(1, t.length * .62), w = h * as; return label(`t:${t}|${JSON.stringify(o)}`, w, h, (c, W, H) => { if (o.bg) { c.fillStyle = o.bg; c.fillRect(0, 0, W, H); } if (o.border) { c.strokeStyle = o.border; c.lineWidth = H * .06; c.strokeRect(H * .08, H * .08, W - H * .16, H - H * .16); } c.fillStyle = o.color ?? '#fff'; fitText(c, t, W / 2, H * .54, W * .92, H * .74, o.font ?? FONT.sans, o.weight ?? 'bold'); });
}
