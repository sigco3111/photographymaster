/** Larkspur Lake: geography. x = east, z = south, lake surface at y = 0. Everything else asks this file where things are. */
import { fbm, h2, ridged, sstep, clamp, lerp } from '../../kits/veg/noise'; import { erodedFbm } from '../../kits/terrain';
export type P2 = [number, number]; export { sstep, clamp, lerp, fbm };
export const LAKE = { x: 0, z: -62, rx: 78, rz: 50 };
/** < 1 = water */
export const lakeD = (x: number, z: number) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + fbm(x * 0.022 + 3, z * 0.022, 3, 21) * 0.24;
export const ISLET = { x: 21, z: -66, r: 6.5 };
// ---------- polylines ----------
/** Catmull-Rom through the points, ~1.6 m steps */
export function smoothLine(p: P2[], step = 1.6): P2[] { const o: P2[] = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)) as P2); } } o.push(p[p.length - 1]); return o; }
/** distance to a polyline, parameter (index + fraction) and side (+ = left of travel seen from above with z down) */
export function near(l: P2[], x: number, z: number) { let bd = 1e18, bi = 0, side = 1; for (let i = 0; i < l.length - 1; i++) { const [ax, az] = l[i], dx = l[i + 1][0] - ax, dz = l[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez; if (d < bd) { bd = d; bi = i + t; side = dx * ez - dz * ex > 0 ? -1 : 1; } } return { d: Math.sqrt(bd), u: bi, side }; }
export const TRAILS: P2[][] = ([
  [[66, 0], [40, -1], [19, 4], [-4, 10], [-30, 3], [-52, -8], [-67, -25], [-80, -46], [-88, -64], [-95, -80], [-95.6, -84.6]],
  [[-90.4, -96.4], [-80, -104], [-67, -108], [-55, -109]],
  [[-95, -80], [-104, -85.5], [-110.5, -94.5]],
  [[-67, -25], [-90, -21], [-112, -25], [-122, -43], [-112, -61], [-88, -64]],
  [[-112, -61], [-138, -65], [-157, -82], [-165, -104], [-159, -128], [-140, -146], [-119, -150], [-92, -145], [-70, -137], [-54, -133]],
  [[-4, 10], [0, 20], [13, 38], [34, 47], [54, 31], [66, 0]], [[-4, 10], [-3.2, 4.5], [1.6, 0.6], [5.4, -4], [6, -9]], [[66, 0], [72, -13], [70, -25]],
] as P2[][]).map(l => smoothLine(l));
const TG = { x0: -220, z0: -245, n: 400 }; let tg: Float32Array | null = null;
/** distance to the nearest trail (1 m grid, bilinear) */
export function trailD(x: number, z: number) {
  if (!tg) { tg = new Float32Array(TG.n * TG.n); for (let j = 0; j < TG.n; j++) for (let i = 0; i < TG.n; i++) { let d = 60; const X = TG.x0 + i, Z = TG.z0 + j; for (const l of TRAILS) d = Math.min(d, near(l, X, Z).d); tg[j * TG.n + i] = d; } }
  const fx = clamp(x - TG.x0, 0, TG.n - 1.001), fz = clamp(z - TG.z0, 0, TG.n - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * TG.n + i; return lerp(lerp(tg[k], tg[k + 1], u), lerp(tg[k + TG.n], tg[k + TG.n + 1], u), v);
}
// ---------- stream ----------
export interface SP { x: number; z: number; w: number; y: number }
export const STREAM: SP[] = [{ x: -112.3, z: -120.5, w: 8, y: 4 }, { x: -112, z: -114, w: 9.4, y: 4 }, { x: -109.7, z: -109.4, w: 6, y: 3.96 }, { x: -109.2, z: -108.4, w: 5.2, y: 3.4 }, { x: -106.6, z: -104, w: 4.8, y: 3.32 }, { x: -105.9, z: -103.1, w: 4.6, y: 2.74 }, { x: -101, z: -97.5, w: 4.4, y: 2.6 }, { x: -93, z: -90.5, w: 4.2, y: 1.5 }, { x: -83, z: -85.5, w: 4.8, y: 0.5 }, { x: -72, z: -81, w: 7, y: 0.03 }];
/** lips of the two little steps below the pool: x, z, y, width, drop, direction of flow */
export const STEPS = [{ x: -109.7, z: -109.35, y: 3.98, w: 3.6, h: 0.56, dx: 0.45, dz: 0.9 }, { x: -106.6, z: -103.95, y: 3.34, w: 3.3, h: 0.58, dx: 0.6, dz: 0.8 }];
export const UPPER: SP[] = [{ x: -129, z: -190, w: 3.4, y: 27 }, { x: -122, z: -166, w: 3.2, y: 21 }, { x: -118.5, z: -149, w: 3.4, y: 18.3 }, { x: -114, z: -136, w: 3, y: 17.4 }, { x: -112.3, z: -127.1, w: 2.4, y: 17.1 }];
const sl = (s: SP[]) => ({ line: s.map(p => [p.x, p.z] as P2), s }); const LOW = sl(STREAM), UP = sl(UPPER);
const onStream = (q: { line: P2[]; s: SP[] }, x: number, z: number) => { const n = near(q.line, x, z), i = Math.min(q.s.length - 2, Math.floor(n.u)), t = n.u - i; return { d: n.d, y: lerp(q.s[i].y, q.s[i + 1].y, t), w: lerp(q.s[i].w, q.s[i + 1].w, t) }; };
/** distance from the stream's edge (negative = in the water) */
export const streamEdge = (x: number, z: number) => { const a = onStream(LOW, x, z), b = onStream(UP, x, z); return Math.min(a.d - a.w / 2, b.d - b.w / 2); };
// ---------- cliff ----------
export const CLIFF: P2[] = smoothLine([[-215, -100], [-190, -98], [-165, -104], [-140, -113], [-124, -119], [-112, -120.6], [-98, -121], [-82, -119], [-66, -117], [-50, -120], [-41, -128], [-37, -142], [-40, -170], [-46, -250]], 3);
/** the gorge: a bowl with a narrow slot, sculpted as its own mesh (gorge.ts); this is the line its rock face follows */
export const GX = -112.3; export const gorgeFace = (x: number) => { const c = Math.abs(x - GX); let z = -119; for (let i = 0; i < CLIFF.length - 1; i++) if (CLIFF[i][0] <= x && CLIFF[i + 1][0] > x) { z = lerp(CLIFF[i][1], CLIFF[i + 1][1], (x - CLIFF[i][0]) / (CLIFF[i + 1][0] - CLIFF[i][0])); break; } return lerp(-122.2 + 0.055 * Math.min(c, 11) ** 2, z + 2.6, sstep(9.5, 15, c)); };
const cliffExact = (x: number, z: number) => { const n = near(CLIFF, x, z), s = n.d * n.side, c = Math.abs(x - GX); if (c > 14 || z > -95 || z < -150) return s; return lerp(gorgeFace(x) - 2.1 - 4.3 * (1 - sstep(2.6, 4.2, c)) - z, s, sstep(9, 13.5, c)); };
const CG = { x0: -240, z0: -260, n: 330, step: 1.5 }; let cg: Float32Array | null = null;
/** signed distance to the cliff line, + on the plateau. Read from a grid: it is asked for a million times while loading */
export function cliffS(x: number, z: number) { const u = (x - CG.x0) / CG.step, v = (z - CG.z0) / CG.step; if (u < 0 || v < 0 || u >= CG.n - 1 || v >= CG.n - 1) return cliffExact(x, z); if (!cg) { cg = new Float32Array(CG.n * CG.n); for (let j = 0; j < CG.n; j++) for (let i = 0; i < CG.n; i++) cg[j * CG.n + i] = cliffExact(CG.x0 + i * CG.step, CG.z0 + j * CG.step); } const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * CG.n + i; return (cg[k] * (1 - f) + cg[k + 1] * f) * (1 - g) + (cg[k + CG.n] * (1 - f) + cg[k + CG.n + 1] * f) * g; }
export const FALL = { x: -112.3, y: 17.05, z: -121, h: 13.0 };
// ---------- height ----------
/** summits: x, z, foot radius, height. Distances from the lake put them 12-18 degrees above the water, so a 24 mm lens holds them and their reflection */
export const PEAKS: [number, number, number, number][] = [[-105, -700, 330, 262], [-10, -790, 270, 205], [120, -735, 290, 232], [-300, -640, 290, 178], [265, -690, 250, 168], [-470, -520, 300, 190], [410, -600, 280, 150], [-620, -260, 330, 200], [-560, 60, 300, 150], [560, -430, 260, 96], [-330, 420, 300, 110], [40, 560, 320, 105]];
const warpX = (x: number, z: number) => fbm(x * 0.008, z * 0.008, 4, 31) * 78, warpZ = (x: number, z: number) => fbm(x * 0.008, z * 0.008, 4, 47) * 78;
/** where the warped summits really stand: [x, z, warp x, warp z] */ let tops: number[][] | null = null; const summits = () => tops ??= PEAKS.map(([px, pz]) => { let b = [px, pz, 0, 0], e = 1e9; for (const [st, n] of [[8, 13], [2, 4]]) { const cx = b[0], cz = b[1]; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const x = cx + i * st, z = cz + j * st, a = warpX(x, z), c = warpZ(x, z), d = Math.hypot(x + a - px, z + c - pz); if (d < e) { e = d; b = [x, z, a, c]; } } } return b; });
export function mountain(x: number, z: number) {
  const r = Math.hypot(x, z + 40); if (r < 165) return 0; const az = Math.atan2(x, -(z + 40)); const g = (c: number, w: number) => { let d = az - c; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.exp(-(d * d) / (w * w)); };
  const gap = 1 - 0.94 * g(2.06, 0.5), D = (0.42 + 0.5 * g(0, 1.05) + 0.35 * g(-1.6, 0.75)) * gap; const e = erodedFbm(x * 0.0034 + 7.7, z * 0.0034 + 2.1, 8, 5);
  const wx = warpX(x, z), wz = warpZ(x, z), top = summits(); let pk = 0; for (let i = 0; i < PEAKS.length; i++) { const [px, , R0, H] = PEAKS[i], R = R0 * 1.12, q = top[i], dx = x - q[0] + (wx - q[2]) * 0.42, dz = z - q[1] + (wz - q[3]) * 0.42, d = Math.hypot(dx, dz) / R; if (d >= 1) continue; const a = Math.atan2(dz, dx), arete = 1 + (0.36 * Math.abs(Math.sin(a * 1.5 + px)) + 0.13 * Math.abs(Math.sin(a * 3.5 + px * 2 + d * 3))) * Math.min(1, d * 5); const t = Math.max(0, 1 - d * arete); pk = Math.max(pk, H * (0.62 * t * t + 0.38 * Math.pow(t, 0.9)) ); }
  const rg = ridged(x * 0.011, z * 0.011, 5, 7); pk *= 0.8 + 0.34 * rg; // cut couloirs into the faces
  return sstep(165, 540, r) * D * Math.max(0, e * 330 - 58) + pk * gap + sstep(165, 420, r) * 5 + sstep(30, 110, pk) * (rg - 0.6) * 22;
}
/** 0..1 cone of broken rock at the foot of the cliff, kept off the paths and out of the gorge */
export const talus = (x: number, z: number, s = cliffS(x, z)) => s > 0 || s < -13 ? 0 : sstep(-11 + 4 * fbm(x * 0.11, z * 0.11, 2, 91), -2.5, s) * sstep(18, 26, Math.abs(x - GX)) * sstep(5, 9, trailD(x, z)) * (0.75 + fbm(x * 0.07, z * 0.07, 2, 92));
// ---------- the open valley south-east of the meadow: nobody walks there, the overlook looks into it ----------
/** x, z, width: it winds away towards the sunrise */
export const RIVER: [number, number, number][] = [[78, 108, 3], [98, 105, 9], [122, 91, 13], [150, 98, 16], [163, 126, 18], [196, 140, 21], [222, 118, 23], [256, 124, 26], [274, 160, 28], [308, 188, 30], [352, 176, 33], [392, 196, 35], [410, 238, 38], [470, 268, 42], [540, 262, 46], [610, 320, 50], [700, 380, 56], [820, 520, 60]];
const VALLEY: P2[] = [[70, 100], [110, 98], [170, 118], [260, 142], [370, 196], [480, 255], [640, 350], [860, 560]];
/** 0..1: how much of the hills the river has carried away here. Zero everywhere near the walkable world */
export function carved(x: number, z: number) { if (x < 60 || z < 20 || x > 980) return 0; const e = Math.hypot((x - 20) / 76, (z - 8) / 60); if (e < 1.15) return 0; return sstep(1.15, 1.8, e) * (1 - sstep(0.5, 1.15, near(VALLEY, x, z).d / lerp(44, 118, sstep(90, 330, x)))) * (1 - sstep(700, 980, x)); }
export function height(x: number, z: number) { const h = rawHeight(x, z), k = carved(x, z); return k > 0 ? lerp(h, Math.min(h, lerp(2.6, 9.5, sstep(250, 800, x)) + fbm(x * 0.02, z * 0.02, 2, 91) * 1.1), k) : h; }
/** the ground before the river cut into it */
export function rawHeight(x: number, z: number) {
  const m = mountain(x, z); if (Math.hypot(x, z + 40) > 330) return 6 + m;
  const d = lakeD(x, z), out = sstep(1.08, 1.5, d); const tr = 1 - sstep(1, 4, trailD(x, z));
  let land = 0.22 + 0.75 * sstep(1.02, 1.2, d) + Math.max(0, z + 6) * 0.045 + 10 * sstep(62, 105, z) + 4.4 * Math.exp(-((x - 35) ** 2 / 780 + (z - 49) ** 2 / 330)) + Math.max(0, -x - 72) * 0.075 + Math.max(0, x - 82) * 0.07;
  land += out * (fbm(x * 0.028, z * 0.028, 3, 4) * 2.6 + fbm(x * 0.13, z * 0.13, 3, 9) * 0.7 * (1 - tr * 0.7)); { const hl = sstep(-40, -22, x); if (hl > 0 && z < -106) land += hl * (26 * sstep(-108, -165, z) + sstep(-110, -132, z) * ((ridged(x * 0.019, z * 0.0105, 3, 63) - 0.55) * 15 + fbm(x * 0.045, z * 0.045, 3, 64) * 4.5)); }
  const s = cliffS(x, z), w = Math.max(lerp(1.7, 58, sstep(-134, -168, x)), lerp(1.7, 150, sstep(-150, -235, z))); /* behind the overlook the cliff runs out into a slope */ const top = 17.4 + 8 * sstep(-108, -64, x) + fbm(x * 0.05, z * 0.05, 3, 6) * 1.6 + fbm(x * 0.16, z * 0.16, 3, 11) * 0.5 * (1 - tr) + Math.min(30, Math.max(0, -154 - z) * 0.32); const wob = w < 6 ? fbm(x * 0.22, z * 0.22, 3, 2) * 0.9 : 0;
  if (w < 6) { const u = clamp((s + wob) / w + 0.5); land += 2.6 * talus(x, z, s); land = lerp(land, top, u * u * (3 - 2 * u)); } // sheer: the sculpted walls of gorge.ts and cliff.ts stand in front of it
  else land = lerp(land, top, sstep(-w / 2, w / 2, s));
  const bed = -0.05 - 0.42 * sstep(1, 0.95, d) - 3.4 * sstep(0.95, 0.55, d); let h = lerp(bed, land, sstep(0.985, 1.045, d));
  for (const [q, lo] of [[LOW, true], [UP, false]] as const) { if (lo ? s > 0 : s < -0.6) continue; const k = onStream(q, x, z), hw = k.w / 2; if (k.d < hw * 3 + 3) { const depth = lo && z < -110 ? 0.75 : 0.36; const bank = Math.max(h, k.y + 0.32); h = lerp(bank, h, sstep(hw * 1.5, hw * 3 + 3, k.d)); h = lerp(Math.min(h, k.y - depth), h, sstep(hw * 0.55, hw * 1.12, k.d)); } }
  { const r = Math.hypot(x - ISLET.x, (z - ISLET.z) * 1.35) / ISLET.r; if (r < 1.6) h = Math.max(h, 1.15 - r * r * 1.5 + fbm(x * 0.4, z * 0.4, 2, 3) * 0.3); }
  for (const [ex, ez, ey] of [[-90.2, -97, BRIDGE.y - 0.04], [-95.8, -84, BRIDGE.y - 0.04], [6, -7.6, PIER.y - 0.05]]) h = lerp(ey, h, sstep(1.2, 5, Math.hypot(x - ex, z - ez)) * 0.999);
  return lerp(h, 6, sstep(215, 328, Math.hypot(x, z + 40))) + m; // meets the outer valley without a step
}
// ---------- inner / outer terrain ----------
export const INNER = { cx: -25, cz: -50, size: 384, seg: 384 }; export const OUTER = { cx: 0, cz: -40, size: 2700, seg: 360 };
export const outerHeight = (x: number, z: number) => { const e = INNER.size / 2 - Math.max(Math.abs(x - INNER.cx), Math.abs(z - INNER.cz)); return height(x, z) - 14 * sstep(2, 22, e) - 40 * sstep(24, 60, e); };
/** erosion noise after Clay John: stripes that run down the slope (gx, gz), so octave after octave cuts branching gullies. Returns height -1..1 */
function gully(px: number, pz: number, dx: number, dz: number) { const ix = Math.floor(px), iz = Math.floor(pz), fx = px - ix, fz = pz - iz; let v = 0, w = 0; for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) { const ax = fx - i - (h2(ix + i, iz + j, 61) - 0.5), az = fz - j - (h2(ix + i, iz + j, 62) - 0.5), k = Math.exp(-2 * (ax * ax + az * az)); v += Math.cos((ax * dx + az * dz) * 6.2832) * k; w += k; } return v / w; }
/** the outer valley on its own grid, with the two widest orders of gullies cut into every mountain face (massif.ts adds the finer ones in its baked relief) */
export function farGrid() {
  const n = OUTER.seg + 1, q = OUTER.size / OUTER.seg, x0 = OUTER.cx - OUTER.size / 2, z0 = OUTER.cz - OUTER.size / 2, H = new Float32Array(n * n), O = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = outerHeight(x0 + i * q, z0 + j * q);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, y = H[k], x = x0 + i * q, z = z0 + j * q; O[k] = y; if (i < 2 || j < 2 || i > n - 3 || j > n - 3 || y < 14) continue; const r = Math.hypot(x, z + 40); if (r < 250) continue; const gx = (H[k + 2] - H[k - 2]) / (4 * q), gz = (H[k + 2 * n] - H[k - 2 * n]) / (4 * q), m = sstep(250, 330, r) * sstep(14, 80, y); const a = gully(x / 118, z / 118, gz * 1.05, -gx * 1.05), b = gully(x / 56 + 9.3, z / 56, gz * 1.1, -gx * 1.1); O[k] = y + m * (a * 9.5 + b * 4.6 - 2); }
  return { H: O, n, x0, z0, q, at: (x: number, z: number) => O[clamp(Math.round((z - z0) / q), 0, n - 1) * n + clamp(Math.round((x - x0) / q), 0, n - 1)] };
}
/** share of the ground under trees on the slopes round the lake: masses with ragged edges, glades, thinning towards the tree line */
export function cover(x: number, z: number, y: number) { const n = fbm(x * 0.0105 + 1.7, z * 0.0105, 3, 5) * 1.5 + fbm(x * 0.043, z * 0.043, 2, 8) * 0.55; const north = sstep(-96, -130, z) * sstep(-70, -20, x); return sstep(-0.22 - 0.16 * north, 0.2 - 0.16 * north, n + 0.12 - 1.5 * sstep(46, 92, y + fbm(x * 0.03, z * 0.03, 2, 8) * 46)); }
// ---------- decks ----------
export const PIER = { x: 6, z0: -8.2, z1: -31, w: 1.9, head: 5.2, headD: 3.2, y: 0.62 };
export const BRIDGE = { x: -93, z: -90.5, len: 13, w: 1.5, yaw: -0.415, y: 2.1, rise: 0.55 };
export function bridgeLocal(x: number, z: number): P2 { const c = Math.cos(BRIDGE.yaw), s = Math.sin(BRIDGE.yaw), dx = x - BRIDGE.x, dz = z - BRIDGE.z; return [dx * c - dz * s, dx * s + dz * c]; }
export const bridgeDeck = (lz: number) => BRIDGE.y + BRIDGE.rise * (1 - (lz / (BRIDGE.len / 2)) ** 2);
export function deckAt(x: number, z: number): number | null {
  const p = PIER; if (z < p.z0 && z > p.z1 && Math.abs(x - p.x) < p.w / 2 + 0.1) return p.y; if (z <= p.z1 + 0.1 && z > p.z1 - p.headD && Math.abs(x - p.x) < p.head / 2 + 0.1) return p.y;
  const [lx, lz] = bridgeLocal(x, z); if (Math.abs(lx) < BRIDGE.w / 2 + 0.15 && Math.abs(lz) < BRIDGE.len / 2) return bridgeDeck(lz); return null;
}
/** the edge of the walkable world, dressed with boulders, logs and thicket */
export const EDGE: P2[][] = [[[62, -33], [72, -34], [82, -26], [92, -6], [89, 22], [75, 49], [42, 67], [2, 63], [-34, 58], [-62, 44], [-92, 37], [-128, 27], [-150, 0], [-157, -38], [-182, -76], [-185, -112], [-172, -144], [-142, -166], [-96, -164], [-64, -154], [-44, -143]], [[-45, -96], [-42, -106], [-44, -118]]];
export const CAMP: P2 = [71, 9]; export const GLADE: P2 = [-116, -34]; export const OVERLOOK: P2 = [-46.5, -130.5];
