/** Skeleton definition in the reference body (1.75 m tall, facing -Z, right hand on +X, arms 56 deg down). */
import { lerp, clamp, ss, type V3 } from './math';
export const REF_H = 1.751;
export const HIPS = 0, SP1 = 1, SP2 = 2, CHEST = 3, NECK = 4, HEAD = 5, EYEL = 6, EYER = 7, HAIR = 8;
export const ARM0 = 9, ARMN = 16; // per side: clav, up, up2, fore, fore2, hand, th1, th2, i1, i2, m1, m2, r1, r2, p1, p2
export const LEG0 = 41; // per side: thigh, shin, foot, toe
export const FIN3 = 49; // last phalanges, appended so older indices keep their meaning. per side: thumb, index, middle, ring, little
export const NB = 59; // at most 64: the bone texture of a person is 16 x 16
export const CLAV = 0, UP = 1, UP2 = 2, FORE = 3, FORE2 = 4, HAND = 5, FIN = 6;
export const arm = (side: number, b: number) => ARM0 + side * ARMN + b; // side 0 = left (-X), 1 = right (+X)
/** phalanx j (0..2) of finger f (0 thumb, 1 index .. 4 little); for the thumb j = 0 is the metacarpal */
export const fin = (side: number, f: number, j: number) => j < 2 ? arm(side, FIN + f * 2 + j) : FIN3 + side * 5 + f;
export const leg = (side: number, b: number) => LEG0 + side * 4 + b;
const AC = Math.cos(56 * Math.PI / 180), AS = Math.sin(56 * Math.PI / 180);
/** bind direction of the right arm, its up/outer perpendicular */
export const ARM_D: V3 = [AC, -AS, 0], ARM_E: V3 = [AS, AC, 0];
export const L_UP = 0.285, L_FORE = 0.25, L_THIGH = 0.425, L_SHIN = 0.415, ANKLE = 0.088;
export const EYE_Y = 1.635, HEAD_Z = -0.004;
/** Hand anatomy in hand space (t along the hand from the wrist, e towards the back, z from the thumb to the little finger), metres for an adult man. Joints, bones and skin all read this table. */
export const FINGERS = [ // knuckle position, phalanx lengths, sideways slope, thickness
  { j: [0.0885, -0.001, -0.0305], l: [0.043, 0.0255, 0.0215], s: -0.055, r: 1.0 }, { j: [0.0905, 0.0005, -0.0098], l: [0.047, 0.0295, 0.0225], s: -0.012, r: 1.03 },
  { j: [0.086, 0, 0.0112], l: [0.0435, 0.028, 0.0225], s: 0.03, r: 0.96 }, { j: [0.0775, -0.0025, 0.0305], l: [0.0345, 0.0195, 0.0195], s: 0.085, r: 0.84 },
] as const;
export const THUMB = { p: [[0.017, -0.009, -0.0195], [0.0535, -0.0165, -0.0455], [0.0815, -0.0205, -0.0625], [0.1065, -0.0225, -0.0745]] as V3[], roll: 0.95 };
export const handScale = (sex: 'm' | 'f', child: boolean) => (child ? 0.88 : sex === 'f' ? 0.915 : 1);
export interface Rig { sex: 'm' | 'f'; child: boolean; shX: number; hipX: number; bind: V3[] }
const cache: Record<string, Rig> = {};
export function getRig(sex: 'm' | 'f', child = false): Rig {
  const key = sex + child; if (cache[key]) return cache[key];
  const shX = child ? 0.135 : sex === 'm' ? 0.168 : 0.146, hipX = child ? 0.078 : sex === 'm' ? 0.09 : 0.092; const b: V3[] = new Array(NB); const shY = sex === 'm' ? 1.392 : 1.392, shZ = 0.012;
  b[HIPS] = [0, 0.95, 0.005]; b[SP1] = [0, 1.05, 0.012]; b[SP2] = [0, 1.17, 0.018]; b[CHEST] = [0, 1.29, 0.022]; b[NECK] = [0, 1.475, 0.03]; b[HEAD] = [0, 1.573, 0.014];
  for (const s of [0, 1]) {
    const m = s ? 1 : -1; const sh: V3 = [shX, shY, shZ]; const P = (d: number, e = 0, z = 0): V3 => [m * (sh[0] + ARM_D[0] * d + ARM_E[0] * e), sh[1] + ARM_D[1] * d + ARM_E[1] * e, sh[2] + z];
    b[s ? EYER : EYEL] = [m * 0.0325, EYE_Y, HEAD_Z - 0.066];
    b[arm(s, CLAV)] = [m * 0.022, shY + 0.012, -0.005]; b[arm(s, UP)] = P(0); b[arm(s, UP2)] = P(L_UP * 0.5); b[arm(s, FORE)] = P(L_UP); b[arm(s, FORE2)] = P(L_UP + L_FORE * 0.5); const w = L_UP + L_FORE; b[arm(s, HAND)] = P(w);
    // fingers: thumb side is -Z in bind, palm faces -ARM_E
    const hs = handScale(sex, child), J = (p: readonly number[]) => P(w + p[0] * hs, p[1] * hs, p[2] * hs); for (let j = 0; j < 3; j++) b[fin(s, 0, j)] = J(THUMB.p[j]);
    FINGERS.forEach((f, k) => { let d = 0; for (let j = 0; j < 3; j++) { b[fin(s, k + 1, j)] = J([f.j[0] + d, f.j[1], f.j[2] + f.s * d]); d += f.l[j]; } });
    b[leg(s, 0)] = [m * hipX, 0.928, 0.005]; b[leg(s, 1)] = [m * (hipX + 0.004), 0.928 - L_THIGH, -0.004]; b[leg(s, 2)] = [m * (hipX + 0.006), ANKLE, 0.016]; b[leg(s, 3)] = [m * (hipX + 0.012), 0.022, -0.105];
  }
  b[HAIR] = [0, EYE_Y + 0.035, HEAD_Z + 0.1];
  return (cache[key] = { sex, child, shX, hipX, bind: b });
}
export type Infl = [number, number, number, number, number, number, number, number]; // 4 indices, 4 weights
const acc = new Float32Array(NB);
const pack = (): Infl => { let s = 0; const o: Infl = [0, 0, 0, 0, 0, 0, 0, 0]; for (let k = 0; k < 4; k++) { let bi = 0, bw = 0; for (let i = 0; i < NB; i++) if (acc[i] > bw) { bw = acc[i]; bi = i; } o[k] = bi; o[4 + k] = bw; s += bw; acc[bi] = 0; } if (!s) { o[4] = 1; s = 1; } for (let k = 4; k < 8; k++) o[k] /= s; acc.fill(0); return o; };
export const rigid = (b: number): Infl => [b, 0, 0, 0, 1, 0, 0, 0];
export type Region = 'body' | 'skirt' | 'coat' | 'arm';
/** Continuous skin weights from the bind-pose position: identical functions for skin and every garment so layers never cross. */
export function weights(rig: Rig, p: V3, region: Region = 'body'): Infl {
  const x = p[0], y = p[1], z = p[2], s = x >= 0 ? 1 : 0, ax = Math.abs(x); const sh = rig.bind[arm(1, UP)];
  const rx = ax - sh[0], ry = y - sh[1], rz = z - sh[2]; const t = rx * ARM_D[0] + ry * ARM_D[1], e = rx * ARM_E[0] + ry * ARM_E[1]; const rad = Math.hypot(e, rz);
  const rl = region === 'arm' || e > 0 ? 1 : lerp(1, 0.66, ss(0.02, 0.09, t) * ss(0, -0.05, e)); /* the flank stays with the ribs when the arm goes up */ let wa = ss(-0.075, 0.055, t) * (1 - ss(0.085 * rl, 0.15 * rl, rad)); if (region === 'arm') { if (t > 0.12) wa = Math.max(wa, ss(0.12, 0.17, t)); } else wa *= 1 - ss(0.17, 0.24, t);
  if (wa > 0) {
    const w = L_UP + L_FORE, a = (b: number) => arm(s, b); const up2 = ss(0.05, L_UP * 0.8, t), fo = ss(L_UP - 0.042, L_UP + 0.042, t), fo2 = ss(L_UP + 0.04, w - 0.02, t), ha = ss(w - 0.016, w + 0.014, t);
    acc[a(UP)] += wa * (1 - up2); acc[a(UP2)] += wa * up2 * (1 - fo); acc[a(FORE)] += wa * fo * (1 - fo2); acc[a(FORE2)] += wa * fo * fo2 * (1 - ha); acc[a(HAND)] += wa * ha; if (wa >= 0.999) return pack();
  }
  const r = 1 - wa; const wcl = ss(0.02, 0.15, ax) * ss(1.31, 1.43, y) * 0.75 * (1 - ss(1.47, 1.52, y) * 0.7); acc[arm(s, CLAV)] += r * wcl; const q = r * (1 - wcl);
  // spine chain
  const u1 = ss(1.0, 1.1, y), u2 = ss(1.1, 1.23, y), u3 = ss(1.22, 1.36, y), u4 = ss(1.44, 1.515, y), u5 = ss(1.525, 1.6, y + z * 0.35);
  let hip = q * (1 - u1); acc[SP1] += q * u1 * (1 - u2); acc[SP2] += q * u1 * u2 * (1 - u3); acc[CHEST] += q * u3 * (1 - u4); acc[NECK] += q * u4 * (1 - u5); acc[HEAD] += q * u4 * u5;
  if (hip > 0 && y < 1.03) {
    const wide = region === 'body' ? 0.022 : 0.13; const sR = ss(-wide, wide, x);
    let wl = region === 'body' ? ss(0.985, 0.845, y - (ax - 0.09) * 0.35 + (z > 0 ? 0.02 : 0)) : ss(1.0, 0.72, y) * 0.94;
    if (region === 'body') wl *= y > 0.8 ? clamp(0.35 + ax / 0.05) : 1;
    const kn = region === 'body' ? ss(0.503 + 0.055, 0.503 - 0.055, y) : ss(0.6, 0.38, y) * 0.8, an = region === 'body' ? ss(ANKLE + 0.045, ANKLE - 0.012, y) : 0, to = region === 'body' ? ss(-0.085, -0.125, z) * an : 0;
    for (const sd of [0, 1]) { const w = hip * wl * (sd ? sR : 1 - sR); if (w <= 0) continue; acc[leg(sd, 0)] += w * (1 - kn); acc[leg(sd, 1)] += w * kn * (1 - an); acc[leg(sd, 2)] += w * an * (1 - to); acc[leg(sd, 3)] += w * to; } hip *= 1 - wl;
  }
  acc[HIPS] += hip; return pack();
}
