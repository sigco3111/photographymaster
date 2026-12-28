/** Amboro Plains: layout and terrain height. +x east, -z north. The sun sets in the north-north-west, across the waterhole from the hide. */
import { clamp, fbm, h2, lerp, sstep } from '../../kits/veg/noise'; import { erodedFbm } from '../../kits/terrain';
export const SUN = { azimuth: -28, elevation: 6.2 };
export const WATER = { x: 5, z: 0, rx: 30, rz: 19, level: 0 };
/** key places */
export const P = {
  jeep: { x: -2.2, z: 93 }, hide: { x: -10, z: 28.5 }, /** climbable kopje */ look: { x: 60, z: 6 }, /** pride's kopje */ pride: { x: 101, z: 16 }, mound: { x: -88, z: 6 }, cover: { x: -52, z: 46 },
  baobab: { x: 50, z: 62 }, meerkats: { x: 24, z: 68 }, dustbath: { x: 37, z: -38 }, dead: { x: -34, z: 16 }, flamingo: { x: 25, z: 3 }, wallow: { x: -20, z: 56 },
};
export const ACACIAS: [number, number, number, number][] = [ // x, z, height, seed: the hand-placed ones
  [-50, -44, 8.2, 3], [-66, -52, 7.2, 5], [-37, -61, 7.6, 8], [-24, 70, 7.4, 2], [82, -44, 8, 4], [66, -70, 7, 6], [-98, 78, 7.6, 7], [18, 104, 6.6, 9], [88, 74, 7.4, 11], [-120, -28, 7.8, 12],
];
type Pt = [number, number]; const line = (p: Pt[]) => p;
export const TRACKS: Pt[][] = [
  line([[6, 128], [0.6, 112], [0, 94], [-1, 74], [-7, 54], [-10, 36], [-10, 32]]), line([[-1, 74], [12, 60], [28, 44], [44, 26], [52, 13]]), line([[-7, 54], [-24, 50], [-44, 49], [-62, 52], [-84, 62], [-112, 70]]),
  line([[-10, 40], [-30, 30], [-42, 10], [-46, -14], [-44, -34], [-36, -52], [-24, -76], [-16, -96]]), line([[52, 13], [48, -10], [54, -36], [50, -62], [48, -92]]),
];
const segD = (x: number, z: number, p: Pt[]) => { let m = 1e9; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); m = Math.min(m, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2); } return Math.sqrt(m); };
const lawnK = (x: number, z: number) => Math.min(segD(x, z, LAWN[0]) / 11, segD(x, z, LAWN[1]) / 8, segD(x, z, LAWN[2]) / 8);
/* short grass only, no levelling: the first strides of the sprint, and the view to them from the cover mound */ const START: Pt[] = [[-98, 20], [-90, 38]], VIEW: Pt[] = [[-51, 43], [-95, 29]];
const LAWN: Pt[][] = [line([[-92, 40], [-73, 18], [-57, -4], [-61, -21]]), line([[-51, 43], [-80, 28]]), line([[-51, 43], [-60, 2]])];
export const trackDist = (x: number, z: number) => { let m = 1e9; for (const t of TRACKS) m = Math.min(m, segD(x, z, t)); return m + fbm(x * 0.09, z * 0.09, 2, 41) * 1.6; };
/** edge of the walkable plain as a radius around the origin */
export const edgeR = (a: number) => { const c = Math.cos(a), s = Math.sin(a), rz = s > 0 ? 128 : 114; return 1 / Math.hypot(c / 158, s / rz) * (1 + 0.045 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 9 + 2)); };
export const edgeK = (x: number, z: number) => Math.hypot(x, z) / edgeR(Math.atan2(z, x));
/** the dry riverbed wraps the northern half just inside the edge: 1 in the channel */
export const riverAt = (x: number, z: number) => { const k = edgeK(x, z), n = sstep(-0.02, -0.3, z / Math.max(1, Math.hypot(x, z))); return n * (1 - sstep(0.02, 0.058, Math.abs(k - 0.905 + fbm(x * 0.03, z * 0.03, 2, 9) * 0.03))); };
export const waterD = (x: number, z: number) => { const dx = (x - WATER.x) / WATER.rx, dz = (z - WATER.z) / WATER.rz; return Math.hypot(dx, dz) + fbm(x * 0.042, z * 0.042, 3, 5) * 0.42; };
const pad = (x: number, z: number, c: { x: number; z: number }, r0: number, r1: number, sq = 1) => { const dx = x - c.x, dz = (z - c.z) * sq, a = Math.atan2(dz, dx); return 1 - sstep(r0, r1, Math.hypot(dx, dz) * (1 + 0.1 * Math.sin(a * 3 + c.x) + 0.06 * Math.sin(a * 7))); };
export const kopje = (x: number, z: number) => Math.max(pad(x, z, P.look, 3.6, 13.5), pad(x, z, P.pride, 4.8, 12, 0.8));
export function height(x: number, z: number): number {
  let h = 1.9 + fbm(x * 0.0085, z * 0.0085, 3, 3) * 4.2 + fbm(x * 0.045, z * 0.045, 3, 7) * 0.7; h += 3 * Math.exp(-(((x - 2) / 42) ** 2) - ((z - 98) / 30) ** 2);
  const d = waterD(x, z); if (d < 2.4) { const shelf = lerp(1, 0.2, sstep(8, 19, x)); const basin = d < 1 ? -1.9 * (1 - d * d) * shelf - 0.02 : (d - 1) * 1.15 + sstep(1.02, 1.3, d) * 0.12; h = lerp(basin, Math.max(h, 0.9), sstep(1.05, 2.3, d)); }
  /* the hunt runs over flat ground, a little below the cover mound */ if (x < -30) h = lerp(h, 1.9 + fbm(x * 0.05, z * 0.05, 2, 71) * 0.25, 0.92 * (1 - sstep(1, 2.4, lawnK(x, z)))); h += 0.8 * (1 - sstep(5, 13, Math.hypot(x - P.cover.x, z - P.cover.z + 2)));
  h += pad(x, z, P.look, 3.6, 13.5) * 4.4 + pad(x, z, P.pride, 4.8, 12, 0.8) * 4.5; h += 0.5 * pad(x, z, P.meerkats, 1.5, 6) + 0.5 * pad(x, z, P.mound, 1, 7);
  const fl = 1 - sstep(4, 8, Math.hypot(x - P.hide.x, z - P.hide.z)); h = lerp(h, 1.05, fl); h = lerp(h, 0.55, 0.8 * (1 - sstep(2, 5, Math.hypot(x - P.wallow.x, z - P.wallow.z))));
  const kk = edgeK(x, z), nn = sstep(-0.02, -0.3, z / Math.max(1, Math.hypot(x, z))); h += nn * sstep(0.66, 0.84, kk) * 1.1; const r = riverAt(x, z); h = lerp(h, Math.max(0.62, h - 2.7) + fbm(x * 0.07, z * 0.07, 2, 61) * 0.35, r); const k = edgeK(x, z); h += sstep(0.965, 0.995, k) * 1.5 + sstep(1, 1.5, k) * 1.5 * fbm(x * 0.01, z * 0.01, 2, 14);
  const t = 1 - sstep(0.7, 1.9, trackDist(x, z)); return h - t * 0.1;
}
/** hills and the blue mountain beyond the plain; matches height() at the inner edge */
export function farHeight(x: number, z: number): number {
  const r = Math.hypot(x, z); const near = r < 330 ? height(x, z) : 3; const hills = sstep(520, 1300, r) * Math.max(0, erodedFbm(x * 0.0013 + 2.7, z * 0.0013 + 7.1, 6, 4) * 250 - 40);
  const mx = (x + 1150) / 620, mz = (z + 1150) / 520; void mx; void mz; const pk = Math.hypot((x - 620) / 700, (z + 1500) / 520); const mtn = 330 * Math.exp(-(pk ** 1.35) * 2.1) * (1 + fbm(x * 0.004, z * 0.004, 4, 6) * 0.35);
  return (r < 215 ? near - 6 * (1 - sstep(182, 198, r)) : near) + hills + mtn - (r < 330 ? 0.25 : 0) + fbm(x * 0.004, z * 0.004, 3, 2) * 6 * sstep(230, 500, r);
}
/** 0..1 grass length: grazed short at the water, gone on tracks, sand and rock */
export function grassMask(x: number, z: number): number {
  const d = waterD(x, z); let m = sstep(1.12, 1.75, d); m *= sstep(0.5, 1.7, trackDist(x, z)); m *= 1 - sstep(0.15, 0.5, riverAt(x, z)); m *= 1 - sstep(0.12, 0.35, kopje(x, z)); m *= 1 - 0.95 * Math.exp(-(((x - P.dustbath.x) ** 2 + (z - P.dustbath.z) ** 2) / 45)) ; m *= sstep(2.8, 5, Math.hypot(x - P.hide.x, z - P.hide.z)) * sstep(1.5, 5, Math.hypot(x - P.meerkats.x, z - P.meerkats.z)) * sstep(2.5, 5, Math.hypot(x - P.wallow.x, z - P.wallow.z)) * sstep(1.6, 4, Math.hypot(x - P.mound.x, z - P.mound.z));
  /* the grazed lawn the hunt crosses, open towards the cover mound */ const lawn = Math.min(lawnK(x, z), segD(x, z, START) / 11, segD(x, z, VIEW) / 9); m *= lerp(0.24, 1, sstep(0.75, 1.35, lawn + fbm(x * 0.06, z * 0.06, 2, 51) * 0.5));
  return m * lerp(0.55, 1, sstep(-0.22, 0.16, fbm(x * 0.035, z * 0.035, 3, 21)));
}
export const bare = (x: number, z: number) => 1 - sstep(0.12, 0.45, grassMask(x, z));
export const rnd = (i: number, s: number) => h2(i, s, 77);
