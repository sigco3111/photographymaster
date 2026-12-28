/** Layout and programme of the wedding day. North = -Z, the sun sets in the west (-X). */
export type Ch = 'ceremony' | 'portraits' | 'dinner' | 'party';
export const CHAPTERS: Ch[] = ['ceremony', 'portraits', 'dinner', 'party'];
/** length of one round of the chapter, and how long it stays before the day moves on by itself */
export const LOOP: Record<Ch, number> = { ceremony: 50, portraits: 34, dinner: 112, party: 48 };
export const STAY: Record<Ch, number> = { ceremony: 150, portraits: 136, dinner: 224, party: 240 };
/** the concert's song (src/assets/music/band.m4a), in its own seconds: where the show joins it, the middle of every held note, the solo, where somebody sings */
export const SONG = { length: 204.8, start: 36.9, beat: [0.4829, 0.15] as const, notes: [35.6, 39.9, 55.3, 61.2, 92.1, 94.2, 109.2, 115, 136.2, 155, 170.4, 176, 184.4], solo: [116.9, 123.2], sung: [[16, 62], [65.4, 116], [123.4, 137.4], [137.9, 147], [155, 177.2], [179.4, 186]] };
/** what the planner can call next. `t` = where in the round it starts */
export const PROGRAMME: { ch: Ch; t: number; name: string; say: string }[] = [
  { ch: 'ceremony', t: 0, name: 'Vows and rings', say: 'Vows and rings under the arch, west lawn. No flash until they have kissed, please.' },
  { ch: 'ceremony', t: 24, name: 'The kiss', say: 'The kiss is seconds away. The officiant steps aside just before it.' },
  { ch: 'portraits', t: 0, name: 'Couple portraits', say: 'Twenty minutes of sun left. The couple is walking by the pond.' },
  { ch: 'dinner', t: 0, name: 'Speeches and toast', say: 'Dinner is served in the glasshouse. The best man has the microphone, the toast follows.' },
  { ch: 'dinner', t: 36, name: 'The cake', say: 'They are getting up to cut the cake, right of the dance floor.' },
  { ch: 'dinner', t: 56, name: 'First dance', say: 'First dance, now, under the dome.' },
  { ch: 'party', t: 0, name: 'The Nightjars, live', say: 'The Nightjars are on, east lawn. Confetti goes on the big chorus.' },
  { ch: 'party', t: 21, name: 'Sparkler exit', say: 'Sparklers at the south door of the glasshouse. They run towards the garden.' },
];
export const ARCH = { x: -40, z: 10 }, COUPLE = { x: -38.5, z: 10 };
export const GH = { z: -20, nx: 17, hw: 8, tw: 5, z0: -33, z1: -7, floor: 0.1 };
export const HEAD = { x: 0, z: -28.1 }, CAKE = { x: 3.3, z: -23.4 }, DANCE = { x: 0, z: -18.6 }, DETAIL = { x: -3.5, z: -10.3 };
/** seats at the head table, west to east: father, best man, groom, bride, maid, mother */
export const SEATS = [-1.62, -1.02, -0.34, 0.34, 1.02, 1.62];
export const POND = { x: -38, z: -38, rx: 13.5, rz: 9.5, level: -0.42 }, SHORE = { x: -22.6, z: -37 };
export const STAGE = { x0: 40.5, x1: 49, z0: 1, z1: 15, h: 1.15, z: 8 }, RISER = { x: 18.6, z: 8 };
export const BOUNDS = { minX: -57.5, maxX: 60, minZ: -57.5, maxZ: 45.5 };
export const TABLES: [number, number][] = [[-8.4, -16.2], [-13.4, -16.2], [-8.4, -23.8], [-13.4, -23.8], [8.4, -16.2], [13.4, -16.2], [8.4, -23.8], [13.4, -23.8]];
/** programme boards: standing by one asks for that chapter */
export const BOARDS: { ch: Ch; x: number; z: number; yaw: number; title: string; sub: string }[] = [
  { ch: 'ceremony', x: -20.6, z: 13.2, yaw: -1.9, title: 'CEREMONY', sub: 'under the arch' }, { ch: 'portraits', x: -14.8, z: -34.4, yaw: 0.76, title: 'PORTRAITS', sub: 'by the pond' },
  { ch: 'dinner', x: 3.4, z: -4.6, yaw: Math.PI, title: 'DINNER', sub: 'in the glasshouse' }, { ch: 'party', x: 15.2, z: 12.6, yaw: 1.7, title: 'AFTER-PARTY', sub: 'on the east lawn' } ];
export const inHouse = (x: number, z: number, m = 0) => (Math.abs(x) < GH.nx + m && Math.abs(z - GH.z) < GH.hw + m) || (Math.abs(x) < GH.tw + m && z > GH.z0 - m && z < GH.z1 + m);
/** gravel paths as centre lines with half widths */
export const PATHS: { p: [number, number][]; w: number }[] = [
  { p: [[0, 47], [0, 19.5]], w: 2 }, { p: [[0, 8.5], [0, -7]], w: 2 }, { p: [[-5.2, 14], [-20, 11.5], [-29, 10]], w: 1.3 }, { p: [[5.2, 14], [14, 11], [17, 8]], w: 1.5 },
  { p: [[-2, -3.6], [-12, -4.4], [-20.5, -10], [-21, -24], [-17.8, -33]], w: 1.1 }, { p: [[2, -3.6], [12, -4.4], [19, -9], [21, -20], [17.2, -20]], w: 1.2 }, { p: [[-20.9, -20], [-17.2, -20]], w: 1.1 }, { p: [[19.4, -10], [21, 0], [19, 5]], w: 1.2 } ];
const seg = (x: number, z: number, a: [number, number], b: [number, number]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
export const ROUND = { x: 0, z: 14, r0: 3.1, r1: 5.5 };
/** signed distance to the nearest path edge (negative = on the gravel) */
export function pathD(x: number, z: number) { let d = Math.abs(Math.hypot(x - ROUND.x, z - ROUND.z) - (ROUND.r0 + ROUND.r1) / 2) - (ROUND.r1 - ROUND.r0) / 2; for (const q of PATHS) for (let i = 1; i < q.p.length; i++) d = Math.min(d, seg(x, z, q.p[i - 1], q.p[i]) - q.w); return d; }
export const pondD = (x: number, z: number) => { const a = Math.atan2(z - POND.z, x - POND.x); return Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) / (1 + 0.07 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 5)); };
export const bump = (x: number, s: number) => Math.exp(-(x * x) / (s * s));
export const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const yawTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tx - x), -(tz - z));
