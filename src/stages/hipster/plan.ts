/** Foundry Row, the plan. North = -Z, the canal lies east (+X), the brick row west (-X). The low sun stands north-east. */
import * as THREE from 'three';
export const Y0 = 0.14;
export const SUN = { el: 9.5, az: 38 };
/** facade line of the west row */ export const FX = -8;
/** walk-in roastery, walk-in record shop, kiln house (barber below, terrace on the roof), mural wall, painted wall */
export const ROAST = { x0: -22, x1: FX, z0: 17, z1: 37, h: 5.2 }, VINYL = { x0: -19, x1: FX, z0: -11, z1: 2.4, h: 4.6 }, KILN = { x0: -20, x1: FX, z0: 6, z1: 17, h: 4.8 }, MURAL = { x0: -20, x1: FX, z0: -33, z1: -11, h: 9.4 }, PLAIN = { x0: -20, x1: FX, z0: -53, z1: -33, h: 6.6 };
/** the only openings of the rooms, all in the facade plane x = FX: [z from, z to, top]. Used to skip what no window shows; keep in step with the holes in world.ts */
export interface Room { x0: number; z0: number; z1: number; h: number; open: readonly (readonly [number, number, number])[] }
export const ROOMS: Record<'roast' | 'vinyl' | 'kiln', Room> = {
  roast: { ...ROAST, open: [[17.55, 20.45, 4.24], [21.55, 24.45, 4.24], [25.7, 28.3, 4.24], [29.55, 32.45, 4.24], [33.55, 36.45, 4.24]] },
  vinyl: { ...VINYL, open: [[-9.8, -6.2, 3.54], [-5.2, -3.2, 3.54], [-2.2, 1.4, 3.54]] },
  kiln: { ...KILN, open: [[8.6, 13.2, 3.44], [13.9, 15, 3.44]] },
};
export const ROOF = 4.8, STAIR = { x0: -9.2, x1: -17.6, z0: 4.2, z1: 5.7, n: 28 };
export const QUAY = 40, WATER = -1.5, DECK = { x0: 34.6, x1: 39.7, z0: -7, z1: 7, h: 0.76 };
export const SKATE = { x0: 9, x1: 35, z0: -46, z1: -19 }, YARD = { x0: 7, x1: 28, z0: 13, z1: 37 };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, bell = (x: number, w: number) => Math.exp(-(x * x) / (w * w));
export const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
/** walkable height: pavement, the quay deck with its steps, the iron stair and the roof terrace */
export function ground(x: number, z: number): number {
  if (x > KILN.x0 && x < KILN.x1 && z >= KILN.z0 && z < KILN.z1) return ROOF + 0.06;
  if (z >= STAIR.z0 - 0.1 && z < KILN.z0 && x < STAIR.x0 + 0.1 && x > KILN.x0 - 0.3) { if (x <= STAIR.x1) return ROOF + 0.06; return Y0 + (ROOF + 0.06 - Y0) * Math.min(1, Math.ceil((STAIR.x0 - x) / (STAIR.x0 - STAIR.x1) * STAIR.n) / STAIR.n); }
  if (x > DECK.x0 - 0.8 && z > DECK.z0 && z < DECK.z1) return x > DECK.x0 ? DECK.h : x > DECK.x0 - 0.4 ? Y0 + 0.41 : Y0 + 0.205;
  return Y0;
}
