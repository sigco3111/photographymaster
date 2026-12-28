/** Shared quadruped scaffolding: canonical bone names + leg/rest defaults. Front leg bones fa(scapula) fb(humerus) fc(radius) fd(cannon) ff(foot); hind ha(femur) hb(tibia) hc(cannon) hf(foot). */
import type { Sculpt, P3 } from './sculpt'; import type { LegDef } from './rig';
export interface Joints { body: P3; hips: P3; chest: P3; belly?: P3; neck: P3[]; head: P3; jaw?: P3; ear?: P3; ear2?: P3; eye?: P3; tail?: P3[]; trunk?: P3[]; front: P3[]; hind: P3[] }
export function skeleton(S: Sculpt, j: Joints) {
  S.bone('body', null, j.body); S.bone('hips', 'body', j.hips); S.bone('chest', 'body', j.chest); S.bone('belly', 'body', j.belly ?? j.body); let p = 'chest'; j.neck.forEach((n, i) => { S.bone('neck' + i, p, n); p = 'neck' + i; }); S.bone('head', p, j.head); if (j.jaw) S.bone('jaw', 'head', j.jaw); if (j.ear) S.bone('ear*', 'head', j.ear); if (j.ear2) S.bone('ear2*', 'ear*', j.ear2); if (j.eye) S.bone('lid*', 'head', j.eye);
  p = 'hips'; j.tail?.forEach((n, i) => { S.bone('tail' + i, p, n); p = 'tail' + i; }); p = 'head'; j.trunk?.forEach((n, i) => { S.bone('trunk' + i, p, n); p = 'trunk' + i; });
  if (j.front.length) { FB.forEach((b, i) => S.bone(b, i ? FB[i - 1] : 'chest', j.front[i])); S.bone('ffTip*', 'ff*', j.front[5]); } HB.forEach((b, i) => S.bone(b, i ? HB[i - 1] : 'hips', j.hind[i])); S.bone('hfTip*', 'hf*', j.hind[4]);
}
export const FB = ['fa*', 'fb*', 'fc*', 'fd*', 'ff*'], HB = ['ha*', 'hb*', 'hc*', 'hf*'];
export const names = (p: string, n: number) => Array.from({ length: n }, (_, i) => p + i);
/** hoofed lying (sternal) / cat sphinx / columnar */
export const LEGS: Record<'hoof' | 'paw' | 'column' | 'hare', LegDef[]> = {
  hoof: [{ bones: FB, flex: [-0.55, 1.1, -0.35], fold: [0.0, 0.55, -1.75], rest: [30, -50, 82, -100, -95] }, { bones: HB, flex: [-1, 1.05], fold: [-0.75, 0.7], rest: [62, -68, 84, 80] }],
  paw: [{ bones: FB, flex: [-0.6, 1.1, -0.2], fold: [-0.1, 0.8, -1.1], rest: [45, -50, 78, 84, 90] }, { bones: HB, flex: [-1, 1], fold: [-0.8, 0.75], rest: [66, -61, 84, 90] }],
  column: [{ bones: FB, flex: [-0.45, 0.9, -0.3], fold: [0, 0.35, -1.0] }, { bones: HB, flex: [-0.8, 0.7], fold: [-0.75, 0.4] }],
  hare: [{ bones: FB, flex: [-0.7, 1.2, -0.3], fold: [-0.1, 0.7, -0.8], rest: [20, -50, 60, 70, 88] }, { bones: HB, flex: [-1, 1], fold: [-0.5, 0.5], rest: [70, -85, 84, 88] }],
};
