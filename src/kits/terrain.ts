/** Chunked heightfield with height-blended procedural PBR layers. See docs/kits/nature.md */
import * as THREE from 'three';
import { FN, clamp, fs, getFields, h2, lerp, perlin, sstep } from './veg/noise';
import { fastShadow, canvas, css, dataTex, normalFromHeight, share } from './veg/mats'; import { retry } from '../core/grab';

/** the last four come from photographed ground (await loadGround() first) */
export type LayerMat = 'grass' | 'dirt' | 'rock' | 'sand' | 'snow' | 'forest' | 'savanna' | 'gravel' | 'turf' | 'needles' | 'path' | 'shingle';
export interface TerrainLayer { mat: LayerMat; weight: (x: number, z: number, h: number, slope: number) => number; /** multiply tint */ color?: number; /** metres per tile */ scale?: number }
export interface TerrainOpts {
  size: number; /** quads per side */ segments: number; height: (x: number, z: number) => number; layers: TerrainLayer[];
  /** world centre */ cx?: number; cz?: number; /** ground just above this level is painted wet */ waterLevel?: number; castShadow?: boolean; /** quads per chunk side, default 32 */ chunk?: number; /** what the 'grass' and 'savanna' layers look like from afar (match createGrass colours) */ meadowColor?: number;
  /** cheaper ground. 'near': the full look up to 11 m, single lookups beyond, cliffs projected from three sides only close by. 'far': for backdrops nobody walks on: one projection, large rock relief, snow that settles in the hollows, no shadow lookups. Default: the full shader everywhere */ fast?: 'near' | 'far';
  /** extra darkening/wetness 0..1 (paths, puddles) */ wet?: (x: number, z: number) => number;
}
export interface Terrain { mesh: THREE.Group; heightAt(x: number, z: number): number; normalAt(x: number, z: number, out?: THREE.Vector3): THREE.Vector3; /** 0 flat .. 1 vertical */ slopeAt(x: number, z: number): number; dispose(): void }

const KINDS: LayerMat[] = ['grass', 'dirt', 'rock', 'sand', 'snow', 'forest', 'savanna', 'gravel', 'turf', 'needles', 'path', 'shingle'];
const DEF: Record<LayerMat, { scale: number; tri: number; hs: number }> = { grass: { scale: 2.2, tri: 0, hs: 0.5 }, dirt: { scale: 2.6, tri: 0, hs: 0.45 }, rock: { scale: 6, tri: 1, hs: 0.9 }, sand: { scale: 2.4, tri: 0, hs: 0.3 }, snow: { scale: 4, tri: 0, hs: 0.35 }, forest: { scale: 2.2, tri: 0, hs: 0.6 }, savanna: { scale: 3, tri: 0, hs: 0.45 }, gravel: { scale: 1.5, tri: 0, hs: 0.7 }, turf: { scale: 2.1, tri: 0, hs: 0.5 }, needles: { scale: 2.3, tri: 0, hs: 0.5 }, path: { scale: 1.9, tri: 0, hs: 0.6 }, shingle: { scale: 2.7, tri: 0, hs: 0.7 } };
const PICS = { lawn_c: new URL('../assets/event/lawn_c.webp', import.meta.url).href, lawn_n: new URL('../assets/event/lawn_n.webp', import.meta.url).href, gravel_c: new URL('../assets/event/gravel_c.webp', import.meta.url).href, gravel_n: new URL('../assets/event/gravel_n.webp', import.meta.url).href }; let pics: Record<keyof typeof PICS, Uint8ClampedArray> | null = null;
/** decodes the photographed ground (Poly Haven, already part of the game) once */
export async function loadGround() { if (pics) return; const o = {} as Record<keyof typeof PICS, Uint8ClampedArray>; await Promise.all((Object.keys(PICS) as (keyof typeof PICS)[]).map(k => retry(async () => { const r = await fetch(PICS[k]); if (!r.ok) throw new Error('missing file ' + PICS[k]); const im = await createImageBitmap(await r.blob(), { resizeWidth: FN, resizeHeight: FN, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), { g } = canvas(FN, FN); g.drawImage(im, 0, 0); im.close(); o[k] = g.getImageData(0, 0, FN, FN).data; }))); pics = o; }
/** photographed layers: graded to alpine colours, height read from brightness, slopes from the scanned normals */
function photoPixels(kind: 'turf' | 'needles' | 'path' | 'shingle') {
  const N = FN, F = getFields(), A = new Uint8Array(N * N * 4), n = new Uint8Array(N * N * 4), P = pics!; const gravel = kind === 'path' || kind === 'shingle', C = gravel ? P.gravel_c : P.lawn_c, Q = gravel ? P.gravel_n : P.lawn_n, LC = P.lawn_c, LQ = P.lawn_n;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, j = i * 4; let r = C[j], g = C[j + 1], b = C[j + 2], nx = Q[j], ny = 255 - Q[j + 1], h: number, ro = 0.94, ao: number; const l = (r * 0.3 + g * 0.6 + b * 0.1) / 255, a = F.fbm[i], c = fs(F.fbm2, x, y, 1, 90), fine = fs(F.fbm2, x, y, 4, 33);
    if (kind === 'turf') { const lit = sstep(-4, 22, r - g), L = l * 255; r = lerp(r, L * 0.90, lit * 0.85) * 0.73; g = lerp(g, L * 0.98, lit * 0.85) * 0.76; b = lerp(b, L * 0.50, lit * 0.85) * 0.72; h = clamp(0.12 + (l - 0.2) * 1.7); ao = clamp(0.45 + l * 1.5, 0.35, 1); }
    else if (kind === 'needles') { const gr = sstep(4, 26, g - r), L = l * 255; r = lerp(L * 0.74, L * 0.46, gr); g = lerp(L * 0.60, L * 0.58, gr); b = lerp(L * 0.45, L * 0.26, gr); const k = 0.66 + 0.55 * a; r *= k; g *= k; b *= k; h = clamp(0.1 + (l - 0.2) * 1.8); ao = clamp(0.4 + l * 1.5, 0.3, 1); }
    else if (kind === 'path') { const e = 0.50 + 0.36 * fine + 1.15 * (LC[j + 1] / 255 - 0.16), bury = sstep(0.60, 0.76, a * 0.42 + c * 0.34 + (l - 0.30) * 1.25); const er = (100 + 18 * c) * e, eg = (87 + 14 * c) * e, eb = (70 + 9 * c) * e, gk = 0.62 + l * 0.62; r = lerp(er, l * 255 * 1.02 * gk + r * 0.12, bury); g = lerp(eg, l * 255 * 0.98 * gk + g * 0.10, bury); b = lerp(eb, l * 255 * 0.90 * gk + b * 0.08, bury); nx = lerp(lerp(128, LQ[j], 0.55), nx, bury); ny = lerp(lerp(128, 255 - LQ[j + 1], 0.55), ny, bury); h = clamp(lerp(0.2 + fine * 0.2, 0.28 + (l - 0.25) * 1.5, bury)); ao = clamp(lerp(0.8 + fine * 0.2, 0.3 + l * 1.6, bury), 0.25, 1); ro = lerp(0.96, 0.84, bury); }
    else { const L = l * 255, k = 0.60 + 0.42 * a; r = lerp(L, r, 0.5) * k * 0.98; g = lerp(L, g, 0.5) * k; b = lerp(L, b, 0.5) * k * 0.96; h = clamp(0.1 + (l - 0.2) * 1.7); ao = clamp(0.05 + l * 1.9, 0.15, 1); ro = 0.8; }
    A[j] = clamp(r, 0, 255); A[j + 1] = clamp(g, 0, 255); A[j + 2] = clamp(b, 0, 255); A[j + 3] = h * 255; n[j] = nx; n[j + 1] = ny; n[j + 2] = ro * 255; n[j + 3] = ao * 255; }
  return { a: A, n };
}

type Px = { r: number; g: number; b: number; h: number; ro: number; ao: number };
function strokes(kind: LayerMat) { // canvas overlay drawn with wrap-around
  const N = FN, { c, g } = canvas(N, N); let s = 0; const R = () => h2(s++, 77, KINDS.indexOf(kind) + 3);
  const wrap = (x: number, y: number, r: number, f: () => void) => { for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) { if (x + ox < -r || x + ox > N + r || y + oy < -r || y + oy > N + r) continue; g.save(); g.translate(x + ox, y + oy); f(); g.restore(); } };
  const blade = (n: number, cols: number[], l0: number, l1: number, w0: number, w1: number) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, l = lerp(l0, l1, R()), w = lerp(w0, w1, R()), k = 0.55 + R() * 0.75 * (0.4 + i / n * 0.6), col = cols[(R() * cols.length) | 0], b = (R() - 0.5) * l * 0.7; const sh = i > n * 0.3; wrap(R() * N, R() * N, l, () => { g.rotate(a); if (sh) { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = w + 1.2; g.beginPath(); g.moveTo(1, 2); g.quadraticCurveTo(l / 2, b + 2, l, 2); g.stroke(); } g.strokeStyle = css(col, k); g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l / 2, b, l, 0); g.stroke(); }); } };
  const leaf = (n: number, cols: number[], r0: number, r1: number) => { for (let i = 0; i < n; i++) { const r = lerp(r0, r1, R()), a = R() * 6.283, col = cols[(R() * cols.length) | 0], k = 0.55 + R() * 0.6, asp = 0.3 + R() * 0.3; wrap(R() * N, R() * N, r * 1.3, () => { g.rotate(a); g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(1.5, 2, r, r * asp, 0, 0, 7); g.fill(); const gr = g.createLinearGradient(0, -r * asp, 0, r * asp); gr.addColorStop(0, css(col, k * 1.25)); gr.addColorStop(0.49, css(col, k)); gr.addColorStop(0.51, css(col, k * 0.7)); gr.addColorStop(1, css(col, k * 0.95)); g.fillStyle = gr; g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(-r * 0.2, -r * asp * 1.6, r, 0); g.quadraticCurveTo(-r * 0.2, r * asp * 1.6, -r, 0); g.fill(); g.strokeStyle = css(col, k * 0.55); g.lineWidth = 0.7; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke(); }); } };
  if (kind === 'grass') { blade(3400, [0x4a5c26, 0x5c6e2e, 0x7a7240, 0x435622], 9, 30, 0.8, 2); blade(3200, [0x6a8238, 0x7c9242, 0x587230, 0x989052], 8, 26, 0.7, 1.7); }
  if (kind === 'forest') { blade(500, [0x4a3524, 0x6a5038], 20, 90, 1, 3.5); leaf(900, [0x6b4526, 0x84552c, 0x5a3c22, 0x9a6b36, 0x4a3320], 7, 17); blade(1500, [0x7a5530, 0x94683a, 0x5e4128], 10, 26, 0.7, 1.3); leaf(260, [0xa87238, 0x7c5a34, 0x556028], 7, 15); }
  if (kind === 'savanna') { blade(1500, [0xa58d5c, 0xb39a66, 0x957e50], 8, 26, 0.5, 1.1); blade(300, [0xc4ae78, 0x86704a], 14, 40, 0.5, 1.2); }
  if (kind === 'dirt') { blade(110, [0x5a4632, 0x8a7352], 8, 30, 0.7, 1.6); leaf(26, [0x6f4d2c, 0x8a6436], 5, 10); }
  return g.getImageData(0, 0, N, N).data;
}
const CACHE = new Map<LayerMat, { a: Uint8Array; n: Uint8Array }>();
export function layerPixels(kind: LayerMat) {
  const hit = CACHE.get(kind); if (hit) return hit; if (kind === 'turf' || kind === 'needles' || kind === 'path' || kind === 'shingle') { if (!pics) throw new Error('await loadGround() before using photographed ground'); const r = photoPixels(kind); CACHE.set(kind, r); return r; } const N = FN, F = getFields(), A = new Uint8Array(N * N * 4), H = new Float32Array(N * N), RO = new Float32Array(N * N), ov = ['grass', 'forest', 'savanna', 'dirt'].includes(kind) ? strokes(kind) : null; const p: Px = { r: 0, g: 0, b: 0, h: 0, ro: 0.9, ao: 1 };
  const set = (a: number[], b: number[], t: number, k: number) => { p.r = lerp(a[0], b[0], t) * k; p.g = lerp(a[1], b[1], t) * k; p.b = lerp(a[2], b[2], t) * k; };
  const stones = (x: number, y: number, k: number, o: number, cut: number) => { const e = fs(F.edge, x, y, k, o), id = fs(F.id, x, y, k, o); return id > cut ? { h: Math.sqrt(sstep(0.02, 0.75, e)) * clamp(1.25 - fs(F.f1, x, y, k, o) * 1.1), id: (id - cut) / (1 - cut) } : { h: 0, id: 0 }; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, a = F.fbm[i], b = fs(F.fbm2, x, y, 1, 90), fine = fs(F.fbm2, x, y, 4, 33), w = F.white[i];
    switch (kind) {
      case 'grass': set([50, 56, 28], [72, 78, 40], b, 0.7 + fine * 0.6); p.h = 0.15 + fine * 0.2; p.ro = 0.95; break;
      case 'forest': set([48, 36, 25], [74, 56, 38], b, 0.65 + fine * 0.6); p.h = 0.15 + fine * 0.2; p.ro = 0.95; break;
      case 'savanna': { set([150, 112, 72], [178, 142, 96], a, 0.8 + fine * 0.35); const s = stones(x, y, 3, 40, 0.8); p.h = 0.25 + b * 0.25 + fine * 0.15; if (s.h > 0.1) { set([128, 104, 80], [168, 146, 118], s.id, 0.7 + s.h * 0.4); p.h = 0.4 + s.h * 0.4; } const e = F.edge[i]; if (e < 0.03 && a > 0.45) { p.h -= 0.15 * (1 - e / 0.03); p.r *= 0.72; p.g *= 0.7; p.b *= 0.68; } p.ro = 0.97; break; }
      case 'dirt': { set([84, 64, 44], [126, 100, 72], a * 0.6 + b * 0.4, 0.7 + fine * 0.55); p.h = 0.2 + b * 0.35 + fine * 0.2; const s = stones(x, y, 3, 10, 0.62), t = stones(x, y, 6, 70, 0.6); if (s.h > 0.12) { set([104, 94, 82], [150, 138, 122], s.id, 0.65 + s.h * 0.45 + fine * 0.15); p.h = 0.35 + s.h * 0.55; } else if (t.h > 0.15) { set([98, 84, 68], [142, 124, 102], t.id, 0.7 + t.h * 0.4); p.h = 0.35 + t.h * 0.25; } p.ro = 0.93; break; }
      case 'sand': { const rp = 0.5 + 0.5 * Math.sin((y / N * 14 + (a - 0.5) * 3.2) * 6.2832); set([178, 152, 112], [206, 182, 142], a, 0.9 + fine * 0.12 + (w - 0.5) * 0.22); p.h = 0.3 + rp * 0.3 + b * 0.25 + (w - 0.5) * 0.08; if (w > 0.985) { p.r *= 0.6; p.g *= 0.58; p.b *= 0.58; } p.ro = 0.9; break; }
      case 'snow': set([214, 224, 240], [246, 248, 252], b, 0.97 + (w - 0.5) * 0.05); p.h = 0.3 + a * 0.5 + (fine - 0.5) * 0.1 + (w - 0.5) * 0.05; p.ro = 0.62 + w * 0.15; break;
      case 'rock': { const wa = (a - 0.5) * 2.6 + (b - 0.5) * 1.1, v = y / N * 6 + wa, li0 = Math.floor(v), fr = v - li0, lh = h2(((li0 % 6) + 6) % 6, 3, 21); const led = sstep(0, 0.14, fr) * (1 - fr * 0.55); const cx = (x + (b - 0.5) * 60) | 0, cy = (y + (a - 0.5) * 110) >> 1; const e = F.edge[((cy & 511) << 9) | (cx & 511)], id = F.id[((cy & 511) << 9) | (cx & 511)]; const crack = (1 - sstep(0, 0.05, e)) * sstep(0.42, 0.6, b); const rg = F.ridge[i]; p.h = clamp(0.1 + led * (0.2 + 0.18 * lh) + id * 0.14 + (rg - 0.5) * 0.5 + (fine - 0.5) * 0.24 + (a - 0.5) * 0.35 - crack * 0.18); set([98, 94, 90], [156, 149, 138], clamp(a * 0.5 + id * 0.18 + lh * 0.3), 0.6 + fine * 0.32 + p.h * 0.36); if (b > 0.6) { const t = sstep(0.6, 0.72, b) * 0.4 * fine * 1.6; p.r = lerp(p.r, 152, t); p.g = lerp(p.g, 118, t); p.b = lerp(p.b, 82, t); } const li = fs(F.fbm2, x, y, 2, 130); if (li > 0.68) { const t = sstep(0.68, 0.72, li) * (0.3 + fine * 0.45); p.r = lerp(p.r, 170, t); p.g = lerp(p.g, 173, t); p.b = lerp(p.b, 152, t); } const dk = (1 - crack * 0.42) * (0.78 + 0.22 * sstep(0, 0.12, fr)); p.r *= dk; p.g *= dk; p.b *= dk; p.ro = 0.82 + fine * 0.12; break; }
      case 'gravel': { const s = stones((x + (b - 0.5) * 16) | 0, y, 1, 5, 0.15), t = stones(x, (y + (a - 0.5) * 20) | 0, 2, 50, 0.1), q = stones(x, y, 5, 20, 0.1); set([92, 83, 71], [118, 107, 93], b, 0.6 + fine * 0.4); p.h = 0.08; const pick = s.h > 0.35 ? [s, 0.45] as const : t.h > 0.25 ? [t, 0.28] as const : [q, 0.12] as const; const v = pick[0]; if (v.h > 0.1) { const warm = h2((v.id * 999) | 0, 3); set([98, 96, 94], [178, 170, 158], v.id, 0.55 + v.h * 0.4 + fine * 0.22); p.r *= 1 + warm * 0.12; p.b *= 1 - warm * 0.12; p.h = pick[1] + v.h * 0.4; } p.ro = 0.8; break; }
    }
    if (ov) { const j = i * 4, al = ov[j + 3] / 255; if (al > 0.02) { p.r = lerp(p.r, ov[j], al); p.g = lerp(p.g, ov[j + 1], al); p.b = lerp(p.b, ov[j + 2], al); p.h = lerp(p.h, 0.3 + (ov[j] + ov[j + 1]) / 510 * (kind === 'grass' ? 0.45 : 0.9), al * 0.9); p.ro = lerp(p.ro, 0.78, al * 0.6); } }
    const j = i * 4; A[j] = clamp(p.r, 0, 255); A[j + 1] = clamp(p.g, 0, 255); A[j + 2] = clamp(p.b, 0, 255); H[i] = clamp(p.h); A[j + 3] = H[i] * 255; RO[i] = p.ro;
  }
  const nk = { grass: 1.5, dirt: 3.2, rock: 5, sand: 2.4, snow: 1.6, forest: 3.4, savanna: 2.4, gravel: 3.4 }[kind as 'grass']; const n = normalFromHeight(H, N, N, nk);
  // b = roughness, a = cavity AO (height versus a wide neighbourhood)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; let m = 0; for (const [ox, oy] of [[7, 0], [-7, 0], [0, 7], [0, -7], [4, 4], [-4, -4], [4, -4], [-4, 4]]) m += H[((y + oy) & 511) * N + ((x + ox) & 511)]; m /= 8; n[i * 4 + 2] = clamp(RO[i]) * 255; n[i * 4 + 3] = clamp(1 - Math.max(0, m - H[i]) * 2.4, 0.2, 1) * 255; }
  const r = { a: A, n }; CACHE.set(kind, r); return r;
}
const ARR = new Map<string, { a: THREE.DataArrayTexture; n: THREE.DataArrayTexture }>();
function layerArrays(kinds: LayerMat[]) {
  const key = kinds.join(); let r = ARR.get(key); if (r) return r; const N = FN, A = new Uint8Array(N * N * 4 * kinds.length), B = new Uint8Array(A.length); kinds.forEach((k, i) => { const l = layerPixels(k); A.set(l.a, i * N * N * 4); B.set(l.n, i * N * N * 4); });
  const mk = (d: Uint8Array, srgb: boolean) => { const t = new THREE.DataArrayTexture(d as any, N, N, kinds.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return share(t); };
  r = { a: mk(A, true), n: mk(B, false) }; ARR.set(key, r); return r;
}
let macroT: THREE.DataTexture | null = null;
let mesoT: THREE.DataTexture | null = null;
/** rg = gradient, b = value of a ridged height field: large rock relief in one fetch */
export function mesoTexture() { if (mesoT) return mesoT; const F = getFields(), d = new Uint8Array(FN * FN * 4), h = (x: number, y: number) => { const i = ((y & 511) << 9) | (x & 511); return F.ridge[i] + F.fbm[i] * 0.7; }; for (let y = 0; y < FN; y++) for (let x = 0; x < FN; x++) { const i = (y * FN + x) * 4, v = h(x, y); d[i] = clamp(0.5 + (v - h(x + 2, y)) * 2.5) * 255; d[i + 1] = clamp(0.5 + (v - h(x, y + 2)) * 2.5) * 255; d[i + 2] = clamp(v / 1.7) * 255; d[i + 3] = 255; } return (mesoT = dataTex(d, FN, FN)); }
/** r,g,b: independent tileable noises; a: ridges */
export function macroTexture() { if (macroT) return macroT; const F = getFields(), d = new Uint8Array(FN * FN * 4); for (let y = 0; y < FN; y++) for (let x = 0; x < FN; x++) { const i = y * FN + x; d[i * 4] = F.fbm[i] * 255; d[i * 4 + 1] = fs(F.fbm, x, y, 1, 217) * 255; d[i * 4 + 2] = F.fbm2[i] * 255; d[i * 4 + 3] = F.ridge[i] * 255; } const t = new THREE.DataTexture(d, FN, FN, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return (macroT = share(t)); }

const lean = (g: string) => g.replace('Smp stoch(', 'bool gLean=false;\nSmp stoch(').replace('if(f<.34||f>.66)', 'if(gLean||f<.34||f>.66)').replace('float dist=length(vViewPosition);', 'float dist=length(vViewPosition); gLean=dist>11.;').replace('if(W[i]<.03)', 'if(W[i]<.09)').replace('if(uL[i].y>.5&&gN.y<.93)', 'if(!gLean&&uL[i].y>.5&&gN.y<.82)').replace('else if(gN.y<.45)', 'else if(gN.y<.62)')
  // ragged seams between path and turf, down to the size of a tuft; the bed of the lake silts up with depth
  .replace('+(m0.gb-.5)*1.2;', '+(m0.gb-.5)*1.2+(texture2D(tMacro,vTW.xz*.77).br-.5)*.85;').replace('tRough=mix(tRough,.34,wet*.8);', 'tRough=mix(tRough,.34,wet*.8); { float ud=uWater-vTW.y,sl=smoothstep(.22,.95,ud+(m0.b-.5)*.55+(m0.r-.5)*.35-(tAO-.7)*.25); c=mix(c,vec3(.068,.070,.048)*(.6+.8*m0.g),sl*.9); tN=normalize(mix(tN,gN,sl*.75)); }');
/** backdrop shader: `sn` = index of the snow layer or -1 */
const MAP_FAR = (n: number, sn: number) => /* glsl */`{ vec3 gN=normalize(vTN); vec4 m0=texture2D(tMacro,vTW.xz*.0121),m1=texture2D(tMacro,vTW.zx*.0021+.3); vec2 wuv=(vTW.xz+(m0.gb-.5)*26.-uArea.xy)/uArea.zw; vec4 w0=texture2D(tW0,wuv);
 vec3 px=dFdx(vTW),py=dFdy(vTW),an=abs(gN); bool top=gN.y>.74,sx=an.x>an.z; vec2 uv=top?vTW.xz:sx?vTW.zy:vTW.xy,dx=top?px.xz:sx?px.zy:px.xy,dy=top?py.xz:sx?py.zy:py.xy;
 vec3 e0=textureGrad(tMeso,uv*.0058+.11,dx*.0058,dy*.0058).xyz,e1=textureGrad(tMeso,uv*.0231+.37,dx*.0231,dy*.0231).xyz,e2=textureGrad(tMeso,uv*.083+.7,dx*.083,dy*.083).xyz; float W[4]; W[0]=w0.x;W[1]=w0.y;W[2]=w0.z;W[3]=w0.w;
 ${sn >= 0 ? `{ float sw=W[${sn}]; sw=smoothstep(.34,.62,sw+((.52-e1.z)*.75+(.52-e0.z)*.5+(.5-e2.z)*.35)*smoothstep(0.,.12,sw)); for(int i=0;i<${n};i++) W[i]*=1.-sw; W[${sn}]=sw; }` : ''}
 float tot=0.; vec3 c=vec3(0.),nw=vec3(0.); tRough=0.; float rk=0.; for(int i=0;i<${n};i++){ if(W[i]<.08) continue; float s=1./uL[i].x,l=float(i); vec4 a=textureGrad(tAlb,vec3(uv*s,l),dx*s,dy*s); vec4 nn=textureGrad(tNrm,vec3(uv*s,l),dx*s,dy*s); vec3 q=a.rgb; if(uL[i].y>.5){ rk+=W[i]; q*=mix(.55,1.25,smoothstep(.25,.8,e1.z*.6+e0.z*.4))*mix(.8,1.14,e2.z); q*=mix(vec3(1.),vec3(1.1,.96,.84),smoothstep(.45,.75,m1.r)); } else if(uL[i].w>0.) q=mix(q,uMeadow*(.5+.8*a.a)*mix(vec3(.72,.8,.8),vec3(1.22,1.08,.9),m0.r),.8); c+=q*uTint[i]*W[i]; vec2 d=nn.xy*2.-1.; nw+=vec3(top?d.x:sx?0.:d.x,top?0.:d.y,top?d.y:sx?d.x:0.)*W[i]*.6; tRough+=nn.z*W[i]; tot+=W[i]; }
 tot=max(tot,1e-3); c/=tot; tRough/=tot; rk/=tot; nw/=tot; vec2 g=((e0.xy-.5)*2.6+(e1.xy-.5)*2.2+(e2.xy-.5)*1.3)*(.25+.75*rk); nw+=top?vec3(g.x,0.,g.y):sx?vec3(0.,g.y,g.x):vec3(g.x,g.y,0.); tN=normalize(gN+nw); tAO=mix(1.,mix(.6,1.,smoothstep(.2,.7,e1.z*.5+e0.z*.5)),rk);
 c*=mix(.76,1.24,m1.r)*mix(.86,1.14,m0.g); diffuseColor.rgb*=c; }`;
const PARS = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tAlb,tNrm; uniform sampler2D tW0,tW1,tMacro,tMeso; uniform vec4 uL[8]; uniform vec3 uTint[8]; uniform vec4 uArea; uniform float uWater; uniform vec3 uMeadow;
varying vec3 vTW,vTN; vec3 tN; float tRough,tAO;
struct Smp{ vec4 a; vec4 n; };
// two offset lookups chosen by a low frequency index hide the tiling (after I. Quilez)
Smp stoch(vec2 uv,float l,float idx,vec2 dx,vec2 dy){ float i=floor(idx),f=fract(idx); vec2 oa=sin(vec2(3.,7.)*i),ob=sin(vec2(3.,7.)*(i+1.)); Smp s; if(f<.34||f>.66){ vec3 c=vec3(uv+(f<.5?oa:ob),l); s.a=textureGrad(tAlb,c,dx,dy); s.n=textureGrad(tNrm,c,dx,dy); return s; }
 vec4 a=textureGrad(tAlb,vec3(uv+oa,l),dx,dy),b=textureGrad(tAlb,vec3(uv+ob,l),dx,dy); float m=smoothstep(.36,.64,f-.12*(a.a-b.a)); s.a=mix(a,b,m); s.n=textureGrad(tNrm,vec3(uv+(m<.5?oa:ob),l),dx,dy); return s; }
`;
const MAP = (n: number) => /* glsl */`
{ vec3 gN=normalize(vTN); vec2 wuv=(vTW.xz-uArea.xy)/uArea.zw; vec4 m0=texture2D(tMacro,vTW.xz*.021),m1=texture2D(tMacro,vTW.zx*.0037+.3); 
 vec2 j=(texture2D(tMacro,vTW.xz*.13).rg-.5)*1.6+(m0.gb-.5)*1.2; vec4 w0=texture2D(tW0,wuv+j/uArea.zw); ${n > 4 ? 'vec4 w1=texture2D(tW1,wuv+j/uArea.zw);' : ''}
 float W[8]; W[0]=w0.x;W[1]=w0.y;W[2]=w0.z;W[3]=w0.w; ${n > 4 ? 'W[4]=w1.x;W[5]=w1.y;W[6]=w1.z;W[7]=w1.w;' : 'W[4]=0.;W[5]=0.;W[6]=0.;W[7]=0.;'}
 // steep ground: loose layers cannot hold, the first cliff layer takes over (planar mapping would streak)
 float steep=1.-smoothstep(.34,.6,gN.y); int rk=-1; for(int i=${n}-1;i>=0;i--) if(uL[i].y>.5) rk=i; if(rk>=0&&steep>0.) for(int i=0;i<${n};i++) W[i]=i==rk?max(W[i],steep):W[i]*(1.-steep);
 vec4 A[${n}]; vec4 N4[${n}]; vec3 NW[${n}]; float best=0.; float dist=length(vViewPosition); float idx=texture2D(tMacro,vTW.xz*.031).b*9.;
 vec3 px=dFdx(vTW),py=dFdy(vTW);
 for(int i=0;i<${n};i++){ A[i]=vec4(0.); N4[i]=vec4(0.); NW[i]=gN; if(W[i]<.03){ W[i]=0.; continue; } float s=1./uL[i].x; float l=float(i);
  Smp q; vec3 nw;
  if(uL[i].y>.5&&gN.y<.93){ vec3 b=pow(abs(gN),vec3(6.)); b/=b.x+b.y+b.z; q.a=vec4(0.); q.n=vec4(0.); nw=vec3(0.);
   if(b.x>.04){ Smp t=stoch(vTW.zy*s,l,idx,px.zy*s,py.zy*s); vec2 d=t.n.xy*2.-1.; q.a+=t.a*b.x; q.n+=t.n*b.x; nw+=normalize(gN+vec3(0.,d.y,d.x))*b.x; }
   if(b.y>.04){ Smp t=stoch(vTW.xz*s,l,idx,px.xz*s,py.xz*s); vec2 d=t.n.xy*2.-1.; q.a+=t.a*b.y; q.n+=t.n*b.y; nw+=normalize(gN+vec3(d.x,0.,d.y))*b.y; }
   if(b.z>.04){ Smp t=stoch(vTW.xy*s,l,idx,px.xy*s,py.xy*s); vec2 d=t.n.xy*2.-1.; q.a+=t.a*b.z; q.n+=t.n*b.z; nw+=normalize(gN+vec3(d.x,d.y,0.))*b.z; }
  } else if(gN.y<.45){ bool sx=abs(gN.x)>abs(gN.z); vec2 su=sx?vTW.zy:vTW.xy,sa=sx?px.zy:px.xy,sb=sx?py.zy:py.xy; q=stoch(su*s,l,idx,sa*s,sb*s); vec2 d=q.n.xy*2.-1.; nw=normalize(gN+(sx?vec3(0.,d.y,d.x):vec3(d.x,d.y,0.)));
  } else { q=stoch(vTW.xz*s,l,idx,px.xz*s,py.xz*s); vec2 d=q.n.xy*2.-1.; nw=normalize(gN+vec3(d.x,0.,d.y)); }
  // far away a much larger copy of the texture takes over: no visible repetition
  if(dist>18.){ float fs=s*.137; vec2 fu=uL[i].y>.5&&gN.y<.7?(abs(gN.x)>abs(gN.z)?vTW.zy:vTW.xy):vTW.xz; vec4 fa=texture(tAlb,vec3(fu*fs,l)); vec4 fn=texture(tNrm,vec3(fu*fs,l)); float t=smoothstep(18.,90.,dist)*.62; q.a=mix(q.a,fa,t); vec2 d=fn.xy*2.-1.; nw=normalize(nw+(uL[i].y>.5&&gN.y<.7?vec3(d.x*.5,d.y,d.x*.5):vec3(d.x,0.,d.y))*t*.9); }
  if(uL[i].w>0.){ float t=smoothstep(14.,70.,dist)*.9*uL[i].w; q.a.rgb=mix(q.a.rgb,uMeadow*(.5+.8*q.a.a)*mix(vec3(.72,.8,.8),vec3(1.22,1.08,.9),smoothstep(.3,.7,m0.r*.5+m0.b*.5))*(uL[i].w<.9?vec3(1.5,1.12,.95):vec3(1.)),t); } if(uL[i].y>.5&&dist>5.){ vec2 mu=gN.y>.75?vTW.xz:(abs(gN.x)>abs(gN.z)?vTW.zy:vTW.xy)*vec2(1.,.8); vec3 e0=texture2D(tMeso,mu*.0125+.2).xyz,e1=texture2D(tMeso,mu*.047+.2).xyz; vec2 g1=(e0.xy-.5)*2.+(e1.xy-.5)*1.6; q.a.rgb*=mix(.8,1.16,smoothstep(.35,.8,e0.z))*mix(.88,1.1,smoothstep(.35,.8,e1.z)); nw=normalize(nw+(gN.y>.75?vec3(g1.x,0.,g1.y):(abs(gN.x)>abs(gN.z)?vec3(0.,g1.y,g1.x):vec3(g1.x,g1.y,0.)))*.95*smoothstep(5.,40.,dist)); }
  A[i]=q.a; N4[i]=q.n; NW[i]=nw; best=max(best,W[i]+q.a.a*uL[i].z*step(.02,W[i])); }
 float tot=0.; vec3 c=vec3(0.); tN=vec3(0.); tRough=0.; tAO=0.;
 for(int i=0;i<${n};i++){ if(W[i]<=0.) continue; float k=max(0.,W[i]+A[i].a*uL[i].z-best+.16)*min(1.,W[i]*12.); tot+=k; c+=A[i].rgb*uTint[i]*k; tN+=NW[i]*k; tRough+=N4[i].z*k; tAO+=N4[i].w*k; }
 tot=max(tot,1e-4); c/=tot; tN=normalize(tN+gN*1e-3); tRough/=tot; tAO/=tot;
 c*=mix(.74,1.26,m1.r)*mix(.82,1.18,m0.g); c*=mix(vec3(1.05,1.,.9),vec3(.95,1.,1.07),m1.g);
 float wet=vTWet; if(uWater>-9e3){ float d=vTW.y-uWater+(m0.b-.5)*.12; wet=max(wet,1.-smoothstep(.02,.38,d)); } c*=mix(1.,.56,wet); tRough=mix(tRough,.34,wet*.8);
 diffuseColor.rgb*=c; }`;

export function createTerrain(o: TerrainOpts): Terrain {
  const { size, segments: S } = o, cx = o.cx ?? 0, cz = o.cz ?? 0, x0 = cx - size / 2, z0 = cz - size / 2, q = size / S, n1 = S + 1; const H = new Float32Array(n1 * n1);
  for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) H[j * n1 + i] = o.height(x0 + i * q, z0 + j * q);
  const hAt = (i: number, j: number) => H[clamp(j, 0, S) * n1 + clamp(i, 0, S)];
  /** exact height of the rendered triangle */
  const heightAt = (x: number, z: number) => { const fx = clamp((x - x0) / q, 0, S - 1e-6), fz = clamp((z - z0) / q, 0, S - 1e-6), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; const a = H[j * n1 + i], b = H[j * n1 + i + 1], c = H[(j + 1) * n1 + i], d = H[(j + 1) * n1 + i + 1]; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
  const nrm = (i: number, j: number) => { const dx = hAt(i - 1, j) - hAt(i + 1, j), dz = hAt(i, j - 1) - hAt(i, j + 1), l = 1 / Math.hypot(dx, 2 * q, dz); return [dx * l, 2 * q * l, dz * l]; };
  const normalAt = (x: number, z: number, out = new THREE.Vector3()) => { const e = q * 0.75; return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); };
  const slopeAt = (x: number, z: number) => 1 - normalAt(x, z, tmpN).y;
  // weights
  const L = o.layers.slice(0, 8), WN = Math.min(1024, Math.max(128, S * 2)), W0 = new Uint8Array(WN * WN * 4), W1 = L.length > 4 ? new Uint8Array(WN * WN * 4) : null; const ww = new Float32Array(8);
  for (let j = 0; j < WN; j++) for (let i = 0; i < WN; i++) { const x = x0 + (i + 0.5) / WN * size, z = z0 + (j + 0.5) / WN * size, h = heightAt(x, z), s = slopeAt(x, z); let t = 0; for (let k = 0; k < L.length; k++) t += ww[k] = Math.max(0, L[k].weight(x, z, h, s)); if (t < 1e-5) { ww[0] = t = 1; } const p = (j * WN + i) * 4; for (let k = 0; k < L.length; k++) (k < 4 ? W0 : W1!)[p + (k & 3)] = ww[k] / t * 255; }
  const wt = (d: Uint8Array) => { const t = new THREE.DataTexture(d, WN, WN, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; const tW0 = wt(W0), tW1 = W1 ? wt(W1) : null;
  const arr = layerArrays(L.map(l => l.mat)); const uL = Array.from({ length: 8 }, (_, i) => { const l = L[i]; if (!l) return new THREE.Vector4(1, 0, 0, 0); const d = DEF[l.mat]; return new THREE.Vector4(l.scale ?? d.scale, d.tri, d.hs, l.mat === 'grass' || l.mat === 'turf' ? 1 : l.mat === 'savanna' ? 0.45 : 0); }), uTint = Array.from({ length: 8 }, (_, i) => new THREE.Color(L[i]?.color ?? 0xffffff));
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = s => { s.fragmentShader = fastShadow(s.fragmentShader, o.fast ? 4 : 8);
    Object.assign(s.uniforms, { tAlb: { value: arr.a }, tNrm: { value: arr.n }, tW0: { value: tW0 }, tW1: { value: tW1 }, tMacro: { value: macroTexture() }, tMeso: { value: mesoTexture() }, uL: { value: uL }, uTint: { value: uTint }, uArea: { value: new THREE.Vector4(x0, z0, size, size) }, uMeadow: { value: new THREE.Color(o.meadowColor ?? 0x6c7d38) }, uWater: { value: o.waterLevel ?? -1e4 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWet; varying float vTWet; varying vec3 vTW,vTN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vTW=(modelMatrix*vec4(position,1.)).xyz; vTN=normal; vTWet=aWet;');
    const pars = o.fast === 'near' ? lean(PARS) : PARS, map = o.fast === 'far' ? MAP_FAR(Math.min(4, L.length), L.findIndex(l => l.mat === 'snow')) : o.fast ? lean(MAP(L.length)) : MAP(L.length);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTWet;' + pars).replace('#include <map_fragment>', map).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=tRough;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(tN,0.)).xyz);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=tAO; reflectedLight.indirectSpecular*=tAO*tAO; reflectedLight.directDiffuse*=mix(1.,tAO,.35);');
  };
  (m as any).weightA = tW0; (m as any).weightB = tW1; // visible to the generic stage disposer
  m.customProgramCacheKey = () => 'terrain' + L.length + (o.fast ?? '') + (o.fast === 'far' ? L.findIndex(l => l.mat === 'snow') : '');
  const group = new THREE.Group(); group.name = 'terrain'; const C = o.chunk ?? 32, nc = Math.ceil(S / C); const geos: THREE.BufferGeometry[] = []; const idxCache = new Map<string, THREE.BufferAttribute>();
  const index = (nx: number, nz: number, st: number) => { // grid + skirts, shared between equal chunks
    const key = `${nx},${nz},${st}`; let r = idxCache.get(key); if (r) return r; const a: number[] = [], w = nx + 1, V = (i: number, j: number) => Math.min(j, nz) * w + Math.min(i, nx); for (let j = 0; j < nz; j += st) for (let i = 0; i < nx; i += st) { const A = V(i, j), B = V(i + st, j), D = V(i, j + st), E = V(i + st, j + st); a.push(A, D, B, B, D, E); }
    const base = w * (nz + 1); let k = base; const sk = (cnt: number, at: (t: number) => number, flip: boolean) => { for (let t = 0; t < cnt; t += st) { const t2 = Math.min(cnt, t + st), A = at(t), B = at(t2), Ai = k + t, Bi = k + t2; if (flip) a.push(A, B, Ai, B, Bi, Ai); else a.push(A, Ai, B, B, Ai, Bi); } k += cnt + 1; }; sk(nx, t => t, true); sk(nx, t => nz * w + t, false); sk(nz, t => t * w, false); sk(nz, t => t * w + nx, true);
    r = new THREE.Uint16BufferAttribute(a, 1); idxCache.set(key, r); return r; };
  for (let J = 0; J < nc; J++) for (let I = 0; I < nc; I++) {
    const i0 = I * C, j0 = J * C, nx = Math.min(C, S - i0), nz = Math.min(C, S - j0), w = nx + 1, cnt = w * (nz + 1) + 2 * (nx + 1) + 2 * (nz + 1), P = new Float32Array(cnt * 3), N = new Float32Array(cnt * 3), We = new Float32Array(cnt); let k = 0; const ox = x0 + (i0 + nx / 2) * q, oz = z0 + (j0 + nz / 2) * q, oy = hAt(i0 + (nx >> 1), j0 + (nz >> 1));
    const put = (i: number, j: number, drop: number) => { const n = nrm(i, j); P[k * 3] = x0 + i * q - ox; P[k * 3 + 1] = hAt(i, j) - drop - oy; P[k * 3 + 2] = z0 + j * q - oz; N.set(n, k * 3); We[k] = o.wet ? clamp(o.wet(x0 + i * q, z0 + j * q)) : 0; k++; };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) put(i0 + i, j0 + j, 0); const sk = q * 1.5; for (let i = 0; i <= nx; i++) put(i0 + i, j0, sk); for (let i = 0; i <= nx; i++) put(i0 + i, j0 + nz, sk); for (let j = 0; j <= nz; j++) put(i0, j0 + j, sk); for (let j = 0; j <= nz; j++) put(i0 + nx, j0 + j, sk);
    const pa = new THREE.BufferAttribute(P, 3), na = new THREE.BufferAttribute(N, 3), wa = new THREE.BufferAttribute(We, 1); const lod = new THREE.LOD(); const span = C * q;
    [1, 2, 4].forEach((st, li) => { if (st > nx || st > nz) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('aWet', wa); g.setIndex(index(nx, nz, st)); g.computeBoundingSphere(); geos.push(g); const me = new THREE.Mesh(g, m); me.receiveShadow = o.fast !== 'far'; me.castShadow = !!o.castShadow; me.userData.ground = true; me.renderOrder = 0.5; lod.addLevel(me, li === 0 ? 0 : Math.max(span * 1.6, q * 70) * (li === 1 ? 1 : 2.4), 0.05); });
    lod.position.set(ox, oy, oz); lod.updateMatrixWorld(); lod.matrixAutoUpdate = false; group.add(lod);
  }
  return { mesh: group, heightAt, normalAt, slopeAt, dispose() { geos.forEach(g => g.dispose()); m.dispose(); tW0.dispose(); tW1?.dispose(); group.removeFromParent(); } };
}
const tmpN = new THREE.Vector3();

/** Mountain-like noise 0..~1: slopes suppress further detail, which leaves ridges sharp and valleys smooth (after I. Quilez). Use it in TerrainOpts.height for distant ranges. */
export function erodedFbm(x: number, z: number, oct = 8, seed = 0): number {
  let a = 0, b = 0.5, dx = 0, dz = 0; const e = 0.01; for (let i = 0; i < oct; i++) { const n = perlin(x, z, seed + i), nx = (perlin(x + e, z, seed + i) - n) / e, nz = (perlin(x, z + e, seed + i) - n) / e; dx += nx; dz += nz; a += b * (n * 0.5 + 0.5) / (1 + (dx * dx + dz * dz) * 0.55); b *= 0.5; const t = 1.6 * x - 1.2 * z; z = 1.2 * x + 1.6 * z; x = t; } return a < 0.42 ? a : 0.42 + 0.2 * (1 - Math.exp((0.42 - a) / 0.2)); // soft ceiling: undamped maxima would become needles
}
