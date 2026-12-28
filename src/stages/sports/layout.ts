/** Dimensions of the ground. X runs goal to goal, Z touchline to touchline, main stand (tunnel, benches, player stairway) at +Z. */
import * as THREE from 'three';
export const HL = 52.5, HW = 34, BALL_R = 0.11, GOAL_W = 7.32, GOAL_H = 2.44, NET_D = 2.1;
/** inner face of the stands: rounded rectangle */ export const IX = 64, IZ = 44, IR = 12;
/** the photographers' line: nobody without boots goes past it */ export const LINE_X = HL + 3.5, LINE_Z = HW + 1.9;
export const BOARD_X = 60.6, BOARD_Z = 39.6, BOARD_H = 0.92;
export const TIER1 = { rows: 24, d0: 0.7, dd: 0.8, h0: 0.95, dh: 0.42 }, TIER2 = { rows: 25, d0: 18.6, dd: 0.8, h0: 14.6, dh: 0.56 };
export const TUNNEL = { hw: 3, h: 3.1, z1: 58 }, STAIR = { x: 27, hw: 1.15, z0: 42.6 }, GANTRY = { x0: 22, x1: 32, row: 15 };
export const rowD = (k: number) => TIER1.d0 + k * TIER1.dd, rowH = (k: number) => TIER1.h0 + k * TIER1.dh;
export const GANTRY_Z = IZ + rowD(GANTRY.row), GANTRY_H = rowH(GANTRY.row);
/** corner scaffold */ export const DECK = { x: -57.6, z: 38.6, h: 1.4, hs: 1.5, run: 2.2 };
export const HOME = { name: 'MARROWDALE', short: 'MAR', shirt: 0xb3141f, trim: 0xf4f1ea, shorts: 0xf1efe9, css: '#c4141f' }, AWAY = { name: 'VANTRY', short: 'VAN', shirt: 0x1f57b8, trim: 0xf4f6fa, shorts: 0x10214a, css: '#1f57b8' };
export interface Station { x: number; z: number; nx: number; nz: number; /** arc length at d = 0 */ s: number; /** true inside a corner */ arc: boolean }
/** stations around the inner rounded rectangle, counter-clockwise seen from above starting at the middle of the main stand */
export function stations(step = 2, arcN = 10): Station[] {
  const o: Station[] = []; const ax = IX - IR, az = IZ - IR; let s = 0;
  const line = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, cuts: number[] = []) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / step)); let f = Array.from({ length: n }, (_, i) => i / n); if (cuts.length) { const k = cuts.map(c => (c - x0) / (x1 - x0)); f = [...f.filter(q => q === 0 || k.every(c => Math.abs(c - q) * L > step * 0.4)), ...k].sort((p, q) => p - q); } for (const q of f) o.push({ x: x0 + (x1 - x0) * q, z: z0 + (z1 - z0) * q, nx, nz, s: s + L * q, arc: false }); s += L; };
  const arc = (cx: number, cz: number, a0: number) => { for (let i = 0; i < arcN; i++) { const a = a0 - (i / arcN) * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a); o.push({ x: cx + nx * IR, z: cz + nz * IR, nx, nz, s: s + IR * Math.PI / 2 * i / arcN, arc: true }); } s += IR * Math.PI / 2; };
  line(0, IZ, ax, IZ, 0, 1, [TUNNEL.hw + 0.4, GANTRY.x0, STAIR.x - STAIR.hw - 0.12, STAIR.x + STAIR.hw + 0.12, GANTRY.x1]); arc(ax, az, Math.PI / 2); line(IX, az, IX, -az, 1, 0); arc(ax, -az, 0); line(ax, -IZ, -ax, -IZ, 0, -1); arc(-ax, -az, -Math.PI / 2); line(-IX, -az, -IX, az, -1, 0); arc(-ax, az, -Math.PI); line(-ax, IZ, 0, IZ, 0, 1, [-TUNNEL.hw - 0.4]);
  o.push({ ...o[0], s }); return o;
}
/** signed distance outward from the inner face of the stands */
export function bowlD(x: number, z: number) { const qx = Math.abs(x) - (IX - IR), qz = Math.abs(z) - (IZ - IR); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - IR; }
/** a point on the ring that runs `d` metres outside the inner face, `s` metres from the middle of the main stand: [x, z, nx, nz] */
export function ringAt(d: number, s: number): [number, number, number, number] {
  const ax = IX - IR, az = IZ - IR, q4 = (IR + d) * Math.PI / 2, L = [ax, q4, 2 * az, q4, 2 * ax, q4, 2 * az, q4, ax]; let q = s, e = 0; while (e < 8 && q > L[e]) q -= L[e++]; const arc = (cx: number, cz: number, a0: number): [number, number, number, number] => { const a = a0 - q / (IR + d), nx = Math.cos(a), nz = Math.sin(a); return [cx + nx * (IR + d), cz + nz * (IR + d), nx, nz]; };
  return e === 0 ? [q, IZ + d, 0, 1] : e === 1 ? arc(ax, az, Math.PI / 2) : e === 2 ? [IX + d, az - q, 1, 0] : e === 3 ? arc(ax, -az, 0) : e === 4 ? [ax - q, -IZ - d, 0, -1] : e === 5 ? arc(-ax, -az, -Math.PI / 2) : e === 6 ? [-IX - d, -az + q, -1, 0] : e === 7 ? arc(-ax, az, -Math.PI) : [-ax + q, IZ + d, 0, 1];
}
export const ringLen = (d: number) => 4 * (IX - IR + IZ - IR) + 2 * Math.PI * (IR + d);
/** the sector number of a point (aisles run where it is whole) */ export const sector = (x: number, z: number) => Math.atan2(z * 1.4, x) * 24 / Math.PI;
/** how much of the floodlight reaches a row: the lamps are aimed at the grass, so the stands live on spill. Bright first rows, black back rows under the roof */
export const rowLight = (lower: boolean, k: number) => lower ? 1.02 * Math.exp(-k * 0.036) * (1 - 0.55 * Math.max(0, (k - 17) / 6)) : 0.87 * Math.exp(-k * 0.055);
/** openings in the terraces with the lit concourse behind them: [centre of the front edge], direction outward, first row */
export interface Portal { x: number; z: number; nx: number; nz: number; row: number; lower: boolean; h: number }
export const PORTALS: Portal[] = (() => { const o: Portal[] = []; for (const lower of [true, false]) for (let q = 0; q < 48; q++) { if ((q % 2 === 0) === lower) continue; const row = lower ? 11 : 7, d = lower ? rowD(row) : TIER2.d0 + row * TIER2.dd, want = (Math.PI / 2 - (q > 24 ? q - 48 : q) * Math.PI / 24 + Math.PI * 4) % (Math.PI * 2); let a = 0, b = ringLen(d); for (let i = 0; i < 40; i++) { const m = (a + b) / 2, [x, z] = ringAt(d, m), t = (Math.PI / 2 - Math.atan2(z * 1.4, x) + Math.PI * 4) % (Math.PI * 2); if (t < want) a = m; else b = m; }
  const [x, z, nx, nz] = ringAt(d, a); if (lower && (z > 40 && x > -12 && x < 38 || x > 56 && Math.abs(z) < 25)) continue; o.push({ x, z, nx, nz, row, lower, h: lower ? rowH(row) : TIER2.h0 + row * TIER2.dh }); } return o; })();
/** is this seat where an opening is? */
export const atPortal = (x: number, z: number, row: number, lower: boolean) => PORTALS.some(p => p.lower === lower && row >= p.row - 0.5 && row <= p.row + 5 && Math.abs((x - p.x) * p.nz - (z - p.z) * p.nx) < 1.85 && Math.abs((x - p.x) * p.nx + (z - p.z) * p.nz) < 5);
export const inTunnel = (x: number, z: number) => Math.abs(x) < TUNNEL.hw && z > IZ - 0.5 && z < TUNNEL.z1;
export function groundAt(x: number, z: number) {
  if (z > 30 && Math.abs(x) < TUNNEL.hw + 0.3 && z < TUNNEL.z1 + 1) return 0;
  if (z > 40) {
    if (x > GANTRY.x0 && x < GANTRY.x1 && z > GANTRY_Z - 0.1 && z < GANTRY_Z + 3.2) return GANTRY_H;
    if (Math.abs(x - STAIR.x) < STAIR.hw + 0.1 && z < GANTRY_Z) return Math.max(0, (z - STAIR.z0) / (GANTRY_Z - STAIR.z0) * GANTRY_H);
  }
  { const dx = x - DECK.x, dz = Math.abs(z - DECK.z); if (Math.abs(dx) <= DECK.hs + 0.05 && dz <= DECK.hs) return DECK.h; if (dx > 0 && dx < DECK.hs + DECK.run && dz < 0.75) return DECK.h * (1 - (dx - DECK.hs) / DECK.run); }
  const d = bowlD(x, z); if (d < 0.15) return 0; if (d < rowD(TIER1.rows)) return rowH(Math.max(0, Math.floor((d - TIER1.d0) / TIER1.dd + 0.5))); return 14;
}
export const v2yaw = (dx: number, dz: number) => Math.atan2(-dx, -dz);
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t, ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const gauss = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s));
/** is this bit of the lower tier taken by the tunnel, the stairway or the camera gantry? (x at the main stand) */
export function cutout(x: number, z: number, row: number) { if (z < 40) return false; if (Math.abs(x) < TUNNEL.hw + 0.4 && row < 7) return true; if (Math.abs(x - STAIR.x) < STAIR.hw + 0.12 && row <= GANTRY.row) return true; return x > GANTRY.x0 && x < GANTRY.x1 && row >= GANTRY.row && row < GANTRY.row + 5; }
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
