/** Lantern Market, plan. North = -Z. The lane runs from the south gate (z +50) to the restaurant (z -40); the canal runs along its east side. */
import * as THREE from 'three'; import type { Rng } from '../../core/rng'; import { tm } from '../street/compact';
export { clamp, lerp, ss, bell, yawTo, glow } from '../street/util'; import { box as box0, cyl as cyl0, sign as sign0, yawTo } from '../street/util';
/** pots, lids and stools can be photographed from half a metre: no corners on them */
export const cyl: typeof cyl0 = (g, m, r1, r2, h, x, y, z, seg, ...o) => cyl0(g, m, r1, r2, h, x, y, z, h < .75 && Math.max(r1, r2) > .045 ? Math.max(seg ?? 0, 44) : seg, ...o);
/** thin sticks (rails, posts, battens) get plain boxes: a bevel costs nine times the triangles and is less than a pixel wide */
export const box: typeof box0 = (g, m, w, h, d, x, y, z, ry, bevel = .012, o) => { const s = [w, h, d].sort((a, b) => a - b); return box0(g, m, w, h, d, x, y, z, ry, s[1] < .125 ? 0 : bevel, o); };
/** all lit signs share one 2048 x 4096 atlas; keep each picture modest so that everything fits */
export const sign: typeof sign0 = (g, t, w, h, x, y, z, ry, i, st, f) => { const A = Math.sqrt((w > 2 ? 64000 : w * h < .1 ? 14000 : 34000) / (w * h)); return sign0(g, t, w, h, x, y, z, ry, i, { w: Math.round(w * A), h: Math.round(h * A), ...st }, f); };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const PI = Math.PI, W = -PI / 2, E = PI / 2, S = PI, N = 0;
/** x of the building fronts, canal walls and the far bank */
export const WEST = -9, EAST = 18.4, CAN = { x0: 8.3, x1: 14.2, y: -.3 }, SOUTH = 60, NORTH = -58;
export const BRIDGE = { z: 0, hw: 1.35, x0: 7.7, x1: 14.8, h: .95 };
export const DECK = { x0: -9, x1: -5.4, z0: -8, z1: 9, y: 3.9, sx0: -8.9, sx1: -7.5, sz0: -14.7 };
export const REST = { x0: -8.4, x1: 7.9, z0: -53, z1: -40, h: 3.7, split: -1.9 };
/** daylight corner of the restaurant */
export const STUDIO = { flat: V(-4.86, .5, -44.6), hero: V(-5.35, .78, -47.7), tall: V(-5.25, .78, -50.2), macro: V(-4.6, 1.2, -51.85), window: V(-8.1, 1.95, -47.6), ww: 6.6, wh: 2.5 };
export const CHEF = { x: 2.6, z: -45.98, top: 1.026, front: -44.75 };
export const TABLES: { x: number; z: number; len: number }[] = [{ x: 3.1, z: 6.4, len: 4.6 }, { x: 3.1, z: -5.9, len: 4.6 }, { x: -2.5, z: 3.7, len: 4.2 }, { x: -2.5, z: -4.7, len: 4.2 }];
export const RAIL_DRINK = V(7.78, 1.4, -22.1);
export type StallKind = 'skewers' | 'fruit' | 'dumplings' | 'taco' | 'wok' | 'noodles' | 'ramen' | 'pizza' | 'tea' | 'sweets' | 'icecream' | 'bar' | 'lanterns' | 'spice';
export interface StallAt { k: StallKind; side: -1 | 1; z: number; w: number; name: string; c: number; c2: number; fg: string }
export const STALLS: StallAt[] = [
  { k: 'skewers', side: -1, z: 40, w: 3.2, name: 'EMBER & REED', c: 0x8c2318, c2: 0xefe2c4, fg: '#ffe2a8' }, { k: 'fruit', side: 1, z: 39.5, w: 3.4, name: 'LUNA FRUIT', c: 0x1f5a4a, c2: 0xf1e6c8, fg: '#ffeebc' },
  { k: 'dumplings', side: -1, z: 33.4, w: 3.0, name: 'LITTLE CLOUD', c: 0x1c3a5e, c2: 0xe9e0cc, fg: '#fff1cf' }, { k: 'taco', side: 1, z: 32.6, w: 3.0, name: 'TACOS ABRIL', c: 0xc7681c, c2: 0xf6e8c2, fg: '#fff0c0' },
  { k: 'wok', side: -1, z: 26.6, w: 3.4, name: 'RED WOK', c: 0xa3201a, c2: 0x2a1714, fg: '#ffd27a' }, { k: 'noodles', side: 1, z: 25.6, w: 3.4, name: 'LONG THREAD', c: 0x7b2a3a, c2: 0xf0dfbe, fg: '#ffe8bd' },
  { k: 'ramen', side: -1, z: 19.6, w: 3.6, name: 'MENYA KOI', c: 0x24304f, c2: 0xefe4cc, fg: '#fff0cc' }, { k: 'pizza', side: 1, z: 18.2, w: 3.6, name: 'FORNO NOMADE', c: 0x3b5a2c, c2: 0xefe3c6, fg: '#ffeab6' },
  { k: 'tea', side: -1, z: -18.2, w: 3.2, name: 'HIGH POUR TEA', c: 0x2c5a50, c2: 0xe8dcc0, fg: '#fbeec4' }, { k: 'sweets', side: 1, z: -17, w: 3.4, name: 'SUGAR HOUR', c: 0xb8486a, c2: 0xf8e6da, fg: '#fff0e0' },
  { k: 'icecream', side: -1, z: -25.4, w: 3.0, name: 'COLD MOON', c: 0x3f7f9c, c2: 0xf6f0e2, fg: '#ffffff' }, { k: 'bar', side: 1, z: -28.2, w: 3.8, name: 'LOW TIDE BAR', c: 0x17343c, c2: 0xc79a55, fg: '#ffd9a0' },
  { k: 'lanterns', side: -1, z: -32.6, w: 3.4, name: 'PAPER & WIRE', c: 0x7a2a1c, c2: 0xf0dcb4, fg: '#ffe0a0' }, { k: 'spice', side: 1, z: -35.2, w: 3.0, name: 'NINE SPICES', c: 0x8a5a1c, c2: 0xf0e0bc, fg: '#ffe9b8' }];
export const SX = 3.3;
export const stallAt = (k: StallKind) => STALLS.find(s => s.k === k)!;
/** stall frame: front (customers) = local -z, cook stands at local z +.95 */
export function place(s: StallAt) { const yaw = s.side < 0 ? W : E, o = V(s.side * SX, 0, s.z); const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(o); return { yaw, o, m, p: (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(m), /** yaw of somebody working the stall */ cook: yaw, guest: yaw + PI }; }
export function ground(x: number, z: number) { const b = BRIDGE; if (x > b.x0 && x < b.x1 && Math.abs(z - b.z) < b.hw + .12) return b.h * Math.sin(PI * (x - b.x0) / (b.x1 - b.x0)) ** .8; return 0; }
export const look = (from: THREE.Vector3, to: { x: number; z: number }) => yawTo(to.x - from.x, to.z - from.z);
export const jitter = (r: Rng, k: number) => r.range(-k, k);
/** exponential envelope: 0 → 1 between a and b, back to 0 between c and d */
export const env = (t: number, a: number, b: number, c: number, d: number) => { const s = (p: number, q: number) => { const x = Math.max(0, Math.min(1, (t - p) / (q - p))); return x * x * (3 - 2 * x); }; return s(a, b) * (1 - s(c, d)); };

/** sheets, awnings, towels */
export const fabric = (c: number) => tm('fabric', { scale: .17, color: c });
/** what light each stall has. A real market is a patchwork: bulbs, daylight tubes, a neon sign somebody is proud of */
export const LIGHT: Record<StallKind, { l: number; /** how much of it: some stalls blaze, some live off their fire */ k: number; tube?: boolean; neon?: [string, number] }> = { skewers: { l: 0xffb468, k: .7, neon: ['炭\n火', 0xff5a2a] }, fruit: { l: 0xe2eeff, k: 1.75, tube: true, neon: ['果\n物', 0x3dff9a] }, dumplings: { l: 0xffdca6, k: .82 }, taco: { l: 0xffc078, k: .85, neon: ['TA\nCO', 0x35dfff] }, wok: { l: 0xffae5c, k: .42 }, noodles: { l: 0xe6f0ff, k: 1.35, tube: true, neon: ['麺', 0x2ff0d0] }, ramen: { l: 0xffb466, k: .75, neon: ['らー\nめん', 0xff4a7a] }, pizza: { l: 0xffac5e, k: .7 }, tea: { l: 0xffcb84, k: .9, neon: ['茶', 0x5dff9a] }, sweets: { l: 0xffeef8, k: 1.45, tube: true, neon: ['甘\n味', 0xff6ad8] }, icecream: { l: 0xd2e6ff, k: 1.4, tube: true, neon: ['ICE', 0x40d8ff] }, bar: { l: 0xffa850, k: .85, neon: ['BAR', 0x28e6ff] }, lanterns: { l: 0xffb868, k: .9 }, spice: { l: 0xf0f4ff, k: 1.1, tube: true, neon: ['香\n辛', 0x7dff6a] } };
/** hand carts that fill the gaps between the stalls */
export interface Cart { side: -1 | 1; z: number; name: string; c: number; l: number; tube?: boolean; neon?: [string, number]; food: [string, string, string]; prop?: 'cooler' | 'crate-fruit' | 'steamer-basket' }
export const CARTS: Cart[] = [
  { side: -1, z: 44.7, name: 'JUICE', c: 0x2f7f6a, l: 0xe8f4ff, tube: true, neon: ['JUICE', 0x5dffb0], food: ['fruit-platter', 'glass', 'fruit-platter'], prop: 'crate-fruit' }, { side: 1, z: 44.4, name: 'CORN & BUNS', c: 0xd9a02a, l: 0xffe0b0, food: ['burger', 'skewers', 'burger'] },
  { side: -1, z: 36.75, name: 'SEA SHELL', c: 0x2a5f8a, l: 0xe4efff, tube: true, neon: ['貝', 0x4ac8ff], food: ['oysters', 'oysters', 'sushi-set'], prop: 'cooler' }, { side: 1, z: 36.1, name: 'PAN DULCE', c: 0xc9577a, l: 0xffeed6, food: ['croissant', 'macarons', 'croissant'] },
  { side: -1, z: 30.0, name: 'CURRY POT', c: 0x8a5a1c, l: 0xffe2b4, neon: ['カレー', 0xffb03a], food: ['curry', 'curry', 'salad'] }, { side: 1, z: 29.1, name: 'GREEN BOWL', c: 0x3f7a3a, l: 0xeef6ff, tube: true, food: ['salad', 'pasta', 'salad'], prop: 'crate-fruit' },
  { side: -1, z: 23.1, name: 'ROLL & RICE', c: 0x3a3f6a, l: 0xe6eeff, tube: true, neon: ['寿\n司', 0x6ad0ff], food: ['sushi-set', 'sushi-set', 'dumplings'], prop: 'cooler' }, { side: 1, z: 21.9, name: 'PAELLA', c: 0xd0702a, l: 0xffdcaa, food: ['paella', 'paella', 'taco'] },
  { side: -1, z: 15.4, name: 'HOT CAKES', c: 0xe0b04a, l: 0xfff0d8, food: ['pancakes', 'cake-slice', 'pancakes'] }, { side: 1, z: 14.2, name: 'BUN CLOUD', c: 0x5a7f8a, l: 0xe8f0ff, tube: true, neon: ['包', 0x4affd0], food: ['dumplings', 'dumplings', 'burger'], prop: 'steamer-basket' },
  { side: 1, z: -13.2, name: 'CHEESE & CO', c: 0xb8923a, l: 0xffe6c0, food: ['cheese-board', 'croissant', 'cheese-board'] }, { side: -1, z: -21.8, name: 'BERRY ICE', c: 0x8a5ab8, l: 0xf0ecff, tube: true, neon: ['氷', 0x9a8aff], food: ['ice-cream', 'fruit-platter', 'ice-cream'], prop: 'cooler' },
  { side: 1, z: -22.5, name: 'NIGHT GRILL', c: 0x8c2f1a, l: 0xffd8a4, food: ['skewers', 'skewers', 'steak'] }, { side: -1, z: -29.0, name: 'WAFFLE', c: 0xd98a5a, l: 0xffeed8, food: ['pancakes', 'macarons', 'cake-slice'] }, { side: 1, z: -31.9, name: 'COLD BREW', c: 0x3a4a4a, l: 0xe6eeff, tube: true, neon: ['珈\n琲', 0x40ffd8], food: ['coffee-latte', 'coffee-latte', 'croissant'] }];
/** someone in the background crowd */
export interface Spot { x: number; y: number; z: number; yaw: number }
