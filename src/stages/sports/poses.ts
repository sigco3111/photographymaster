/** Football-specific body poses layered over the human kit clips through Human.poseHook. */
import { AL, AN, BD, FC, HD, HP, HR, LL, LN, LOOK, NP, PRO, SHR, SPN, face, headR, hips, neutral, setArm, setLeg, spine, swingArm, type Pose } from '../../kits/human/pose';
import { camHold } from '../../kits/human/clips';
export type { Pose }; export { NP };
export type PoseFn = (p: Pose, t: number) => void;
const L = 0, R = 1, sin = Math.sin;
const tA = new Float32Array(AN), tL = new Float32Array(LN);
/** left-right mirror of a finished pose (goalkeeper diving to his left) */
export function mirror(p: Pose) {
  p[HP] *= -1; p[HR + 1] *= -1; p[HR + 2] *= -1; p[SPN + 1] *= -1; p[SPN + 2] *= -1; p[HD + 1] *= -1; p[HD + 2] *= -1; p[BD] *= -1; p[BD + 4] *= -1; p[BD + 5] *= -1;
  let a = p[SHR]; p[SHR] = p[SHR + 1]; p[SHR + 1] = a; a = p[PRO]; p[PRO] = p[PRO + 1]; p[PRO + 1] = a;
  tA.set(p.subarray(AL, AL + AN)); p.copyWithin(AL, AL + AN, AL + AN * 2); p.set(tA, AL + AN); for (const s of [0, 1]) for (const i of [0, 3, 6, 9]) p[AL + s * AN + i] *= -1;
  tL.set(p.subarray(LL, LL + LN)); p.copyWithin(LL, LL + LN, LL + LN * 2); p.set(tL, LL + LN); for (const s of [0, 1]) for (const i of [0, 4, 5]) p[LL + s * LN + i] *= -1;
}
/** sliding on both knees, chest out, arms thrown wide */
export const kneeSlide: PoseFn = (p, t) => {
  neutral(p); const b = 0.03 * sin(t * 9), rise = Math.min(1, t / 0.9); hips(p, 0, -0.475, 0.06, -0.24 + 0.1 * rise); spine(p, -0.24 + b, 0.05 * sin(t * 3)); headR(p, 0.26 + 0.08 * sin(t * 4), 0.12 * sin(t * 2.3));
  setLeg(p, L, 0.17, 0.035, 0.44, { pitch: 1.5, toe: 0, yaw: 0.1 }); setLeg(p, R, 0.17, 0.035, 0.44, { pitch: 1.5, toe: 0, yaw: 0.1 });
  const up = 1.42 + 0.2 * rise; setArm(p, L, 0.60, up + b, -0.16, { f: [0.9, 0.35, -0.25], n: [0, 0.25, -1], pole: [0, -1, 0.3], curl: 0.12, spread: 0.9 }); setArm(p, R, 0.58, up + 0.06 - b, -0.18, { f: [0.8, 0.5, -0.25], n: [0, 0.25, -1], pole: [0, -1, 0.3], curl: 0.95 }); face(p, { jaw: 0.6, smile: 0.5, squint: 0.05, brow: 0.25 }); p[LOOK] = 0.5;
};
/** arms aeroplane-wide while running away after scoring; keeps the legs of the gait */
export const wheelAway: PoseFn = (p, t) => { const s = 0.12 * sin(t * 5); setArm(p, L, 0.62, 1.42 + s, -0.02, { f: [1, 0.1, 0], n: [0, -0.3, -1], pole: [0, -1, 0.4], curl: 0.15, spread: 0.8 }); setArm(p, R, 0.62, 1.42 - s, -0.02, { f: [1, 0.1, 0], n: [0, -0.3, -1], pole: [0, -1, 0.4], curl: 0.15, spread: 0.8 }); p[SPN + 2] += s * 0.6; face(p, { jaw: 0.85, smile: 0.7, squint: 0.6 }); };
/** keeper holding the ball against the chest */
export const holdBall: PoseFn = p => { for (const s of [L, R]) setArm(p, s, 0.10, 1.13, -0.30, { f: [-0.45, 0.25, -0.85], n: [-0.85, 0, 0.3], pole: [0.9, -0.7, 0.4], curl: 0.35, spread: 0.6 }); };
export const throwIn: PoseFn = (p, t) => { const a = Math.max(0, Math.min(1, t / 0.7)), k = a < 0.62 ? a / 0.62 : 1 - (a - 0.62) / 0.38 * 2.2; hips(p, 0, -0.04, 0, -0.18 * k); spine(p, -0.35 * k + 0.1); headR(p, 0.05); setLeg(p, L, 0.12, 0, -0.18); setLeg(p, R, 0.12, 0.02, 0.24, { pitch: 0.6, toe: -0.6 }); for (const s of [L, R]) setArm(p, s, 0.11, 1.83 - 0.08 * (1 - k), 0.20 * k - 0.22 * (1 - k), { f: [-0.1, 0.8, 0.5 * k - 0.5], n: [-1, 0, 0], pole: [0.7, 0.2, -0.8], curl: 0.3, spread: 0.6 }); face(p, { frown: 0.4, squint: 0.4 }); };
/** hands to the head: a chance has gone */
export const despair: PoseFn = (p, t) => { const b = 0.02 * sin(t * 2); hips(p, 0, -0.05, 0.02, 0.06); spine(p, 0.16 + b); headR(p, 0.12, 0.08 * sin(t * 0.9)); for (const s of [L, R]) setArm(p, s, 0.13, 1.76, 0.0, { f: [-0.75, 0.55, 0.2], n: [-0.6, -0.6, 0], pole: [1, 0.1, -0.35], curl: 0.3, spread: 0.4, head: 1 }); face(p, { frown: 0.9, brow: 0.6, jaw: 0.4, squint: 0.35 }); };
/** a scarf stretched overhead between both fists */
export const scarfUp: PoseFn = (p, t) => { const s = 0.05 * sin(t * 2.6); hips(p, s * 0.6, -0.01, 0); spine(p, -0.05, 0, s); headR(p, -0.12); for (const k of [L, R]) setArm(p, k, 0.40, 1.92, -0.10, { f: [-0.1, 1, 0], n: [0, 0, -1], pole: [1, -0.4, 0.1], curl: 1 }); face(p, { jaw: 0.35 + 0.35 * Math.max(0, sin(t * 5)), smile: 0.4 }); };
/** linesman's flag held straight up / down by the leg */
export const flagUp: PoseFn = p => { setArm(p, R, 0.2, 1.98, -0.05, { f: [0, 1, 0], n: [-1, 0, 0], pole: [1, -0.4, 0], curl: 1 }); };
/** half-turned shout with a hand cupped next to the mouth */
export const coachShout: PoseFn = (p, t) => { const j = Math.max(0, sin(t * 7)); spine(p, 0.16, 0.12); hips(p, 0, -0.03, 0, 0.05); headR(p, -0.05, -0.06); setArm(p, R, 0.12, 1.55, -0.18, { f: [-0.2, 0.8, -0.4], n: [-0.9, 0, 0.3], pole: [0.9, -0.8, 0], curl: 0.25, head: 1 }); swingArm(p, L, 0.75 + 0.15 * j, 0.35, 0.5, { curl: 0.1, spread: 0.8 }); face(p, { jaw: 0.45 + 0.5 * j, frown: 0.7, squint: 0.35 }); p[LOOK] = 0.7; };
/** a photographer working from the stool */
export const seatedShoot: PoseFn = p => { camHold(p, 1); p[HD] += 0.06; p[FC + 5] = 0.4; p[LOOK] = 0.4; };

// ---- full instep drive: planted foot level with the ball, trunk over it, opposite arm thrown out. Phase runs with the kit's 'kick' clip (contact at .52)
type K = [number, (p: Pose) => void];
const keys: K[] = [
  [0.12, p => { hips(p, 0, -0.05, -0.02, 0.14, -0.15, 0); spine(p, 0.16, 0.05, 0); headR(p, 0.16, 0.05); setLeg(p, L, 0.10, 0.10, 0.10, { pitch: 0.5, toe: -0.2 }); setLeg(p, R, 0.11, 0.0, -0.10, { pitch: 0.1 }); swingArm(p, L, 0.1, 0.5, 0.9, { curl: 0.45 }); swingArm(p, R, 0.2, 0.35, 1.0, { curl: 0.5 }); }],
  [0.28, p => { hips(p, -0.02, -0.03, -0.16, 0.02, -0.42, -0.06); spine(p, -0.02, -0.22, 0.06); headR(p, 0.24, 0.30); setLeg(p, L, 0.16, 0.16, -0.62, { pitch: -0.18, yaw: 0.06 }); setLeg(p, R, 0.13, 0.10, 0.42, { pitch: 1.15, toe: -0.3, yaw: 0.2 }); setArm(p, L, 0.60, 1.46, -0.10, { auto: 1, pole: [0, -1, 0.5], curl: 0.22, spread: 0.6 }); setArm(p, R, 0.40, 1.12, 0.26, { auto: 1, pole: [0.5, 0, 1], curl: 0.5 }); }],
  [0.40, p => { hips(p, -0.05, -0.085, -0.34, -0.06, -0.52, -0.15); spine(p, -0.10, -0.30, 0.12); headR(p, 0.16, 0.42, -0.04); setLeg(p, L, 0.19, 0, -0.82, { yaw: 0.05, pitch: 0 }); setLeg(p, R, 0.17, 0.50, 0.30, { pitch: 1.55, toe: 0.3, yaw: 0.32 }); setArm(p, L, 0.63, 1.56, 0.06, { auto: 1, pole: [0, -1, 0.4], curl: 0.12, spread: 0.8 }); setArm(p, R, 0.44, 1.06, 0.30, { auto: 1, pole: [0.5, 0, 1], curl: 0.55 }); }],
  [0.46, p => { hips(p, -0.06, -0.12, -0.42, 0.0, -0.18, -0.20); spine(p, 0.10, -0.12, 0.16); headR(p, 0.02, 0.16, -0.05); setLeg(p, L, 0.19, 0, -0.71, { yaw: 0.05 }); setLeg(p, R, 0.16, 0.36, -0.06, { pitch: 1.45, toe: 0.4, yaw: 0.3 }); setArm(p, L, 0.62, 1.50, -0.12, { auto: 1, pole: [0, -1, 0.4], curl: 0.12, spread: 0.8 }); setArm(p, R, 0.46, 1.10, 0.30, { auto: 1, pole: [0.5, 0, 1], curl: 0.6 }); }],
  [0.52, p => { hips(p, -0.07, -0.115, -0.47, 0.02, 0.16, -0.22); spine(p, 0.26, 0.10, 0.18); headR(p, -0.14, -0.10, -0.05); setLeg(p, L, 0.19, 0, -0.60, { yaw: 0.05 }); setLeg(p, R, 0.075, 0.075, -0.56, { pitch: 0.72, toe: 0.42, yaw: 0.16 }); setArm(p, L, 0.58, 1.42, -0.24, { auto: 1, pole: [0.2, -0.9, 0.6], curl: 0.18, spread: 0.7 }); setArm(p, R, 0.50, 1.12, 0.26, { auto: 1, pole: [0.5, 0, 1], curl: 0.6 }); }],
  [0.60, p => { hips(p, -0.05, -0.06, -0.46, -0.16, 0.36, -0.15); spine(p, 0.34, 0.14, 0.12); headR(p, 0.06, -0.26); setLeg(p, L, 0.18, 0.02, -0.46, { yaw: 0.05, pitch: 0.25, toe: -0.25 }); setLeg(p, R, 0.0, 0.62, -1.02, { pitch: 0.55, toe: 0.3, yaw: 0.05 }); setArm(p, L, 0.40, 1.30, -0.36, { auto: 1, pole: [0.5, -0.5, 0.8], curl: 0.3 }); setArm(p, R, 0.54, 1.24, 0.20, { auto: 1, pole: [0.3, -0.4, 1], curl: 0.5 }); }],
  [0.68, p => { hips(p, -0.03, 0.0, -0.40, -0.26, 0.42, -0.08); spine(p, 0.36, 0.14, 0.05); headR(p, 0.0, -0.30); setLeg(p, L, 0.17, 0.05, -0.34, { pitch: 0.55, toe: -0.5, yaw: 0.05 }); setLeg(p, R, -0.05, 0.90, -0.94, { pitch: 0.3, toe: 0.2 }); setArm(p, L, 0.22, 1.16, -0.36, { auto: 1, pole: [0.6, -0.4, 0.8], curl: 0.35 }); setArm(p, R, 0.54, 1.32, 0.10, { auto: 1, pole: [0.3, -0.5, 1], curl: 0.4 }); }],
];
let KP: Float32Array[] | null = null;
/** weight of the strike pose over the clip: hands back to the clip's landing */
export const strikeW = (ph: number) => { const u = Math.max(0, Math.min(1, (ph - 0.66) / 0.14)); return 1 - u * u * (3 - 2 * u); };
/** t = clip phase; plant = how fast the root runs over the planted foot, m per unit of phase */
export const strike = (p: Pose, ph: number, plant = 1.8) => {
  KP ??= (() => { let prev = neutral(); return keys.map(([, f]) => { const q = new Float32Array(prev); f(q); prev = q; return q; }); })(); let i = 0; while (i < keys.length - 2 && ph > keys[i + 1][0]) i++; const n = keys.length, t0 = keys[i][0], h = keys[i + 1][0] - t0, u = Math.max(0, Math.min(1, (ph - t0) / h)), a = KP[i], b = KP[i + 1], z = KP[Math.max(0, i - 1)], d = KP[Math.min(n - 1, i + 2)], hz = i ? t0 - keys[i - 1][0] : h, hd = i < n - 2 ? keys[i + 2][0] - keys[i + 1][0] : h; const u2 = u * u, u3 = u2 * u;
  const tan = (d0: number, d1: number) => d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); for (let c = 0; c < NP; c++) { const s = (b[c] - a[c]) / h, m0 = i ? tan((a[c] - z[c]) / hz, s) : s, m1 = i < n - 2 ? tan(s, (d[c] - b[c]) / hd) : 0; p[c] = a[c] * (2 * u3 - 3 * u2 + 1) + m0 * h * (u3 - 2 * u2 + u) + b[c] * (3 * u2 - 2 * u3) + m1 * h * (u3 - u2); }
  if (ph > 0.38 && ph < 0.6) p[LL + 2] = Math.max(-0.95, -0.60 + plant * (ph - 0.52)) + 0.016; const e = Math.max(0, 1 - Math.abs(ph - 0.52) / 0.16); face(p, { frown: 0.55 + 0.25 * e, squint: 0.35 + 0.35 * e, jaw: 0.10 + 0.22 * e, smile: 0.12 * e }); p[LOOK] = 0.35;
};
/** concentration on a playing face: brow down, eyes narrowed, breathing through the mouth */
export const focusFace = (p: Pose, t: number, hard: number) => { const b = Math.max(0, Math.sin(t * (2.4 + hard * 2.2))); p[FC + 1] += (0.05 + 0.13 * hard) * b; p[FC + 4] += 0.28 + 0.25 * hard; p[FC + 5] += 0.18 + 0.22 * hard; };
