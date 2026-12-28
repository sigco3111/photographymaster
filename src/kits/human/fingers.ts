/**
 * The converter of the photographed people (tools/convert-people.mjs) forgot to move the last finger joints out with the shoulders of each body. At rest every middle phalanx
 * therefore pointed 70 degrees into the palm and every fingertip sat 3 cm off its bone: thumb and index finger hooked in each pose, and no grip fitted. The mistake is known
 * exactly, so it is taken back here, once per person when the file has been read.
 */
import * as THREE from 'three';
import { fin, type Rig } from './rig';
type V = THREE.Vector3; const vec = (a: ArrayLike<number>) => new THREE.Vector3(a[0], a[1], a[2]);
/** `rig` has the shoulders of this body, `dx` is how much wider they are than those of the drawn body. Positions and normals change in place */
export function mendFingers(pos: Float32Array, nor: Float32Array, si: Uint8Array, sw: Float32Array, rig: Rig, dx: number) {
  if (Math.abs(dx) < 1e-4) return; const inv = new Map<number, THREE.Matrix4>(); // per bone: from where a point belongs to where the file has it
  for (const s of [0, 1]) for (let f = 0; f < 5; f++) { const off = new THREE.Vector3(s ? -dx : dx, 0, 0), B1 = vec(rig.bind[fin(s, f, 1)]), B2 = vec(rig.bind[fin(s, f, 2)]), good = B2.clone().sub(B1), bad = good.clone().add(off), l = good.length(), lb = bad.length(); good.divideScalar(l); bad.divideScalar(lb);
    // along the phalanx it was stretched as well
    const Q = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(good, bad)), k = lb / l - 1, S = new THREE.Matrix4().set(1 + k * good.x * good.x, k * good.x * good.y, k * good.x * good.z, 0, k * good.y * good.x, 1 + k * good.y * good.y, k * good.y * good.z, 0, k * good.z * good.x, k * good.z * good.y, 1 + k * good.z * good.z, 0, 0, 0, 0, 1);
    inv.set(fin(s, f, 1), new THREE.Matrix4().makeTranslation(B1.x, B1.y, B1.z).multiply(Q).multiply(S).multiply(new THREE.Matrix4().makeTranslation(-B1.x, -B1.y, -B1.z))); inv.set(fin(s, f, 2), new THREE.Matrix4().makeTranslation(off.x, off.y, off.z)); }
  // a vertex of several bones was the mean of where each of them put it: the mean of the mistakes is taken back
  const M = new THREE.Matrix4(), e = M.elements, I = new THREE.Matrix4().elements, p: V = new THREE.Vector3(), N3 = new THREE.Matrix3(), n = pos.length / 3;
  for (let i = 0; i < n; i++) { let w = 0; for (let c = 0; c < 4; c++) if (inv.has(si[i * 4 + c])) w += sw[i * 4 + c]; if (w < 1e-3) continue; let all = 0; e.fill(0); for (let c = 0; c < 4; c++) { const q = sw[i * 4 + c]; if (!q) continue; all += q; const m = inv.get(si[i * 4 + c])?.elements ?? I; for (let k = 0; k < 16; k++) e[k] += m[k] * q; } for (let k = 0; k < 16; k++) e[k] /= all;
    N3.setFromMatrix4(M).transpose(); M.invert(); p.fromArray(pos, i * 3).applyMatrix4(M).toArray(pos, i * 3); p.fromArray(nor, i * 3).applyMatrix3(N3).normalize().toArray(nor, i * 3); }
}
/** Where the neck disappears in the collar some of the models have the normals of the inside of that collar: on another body, or in a low collar, that is a dark band round the nape. There the triangles know better. `ix`: the head */
export function mendNeck(pos: Float32Array, nor: Float32Array, sk: ArrayLike<number>, ix: ArrayLike<number>): number {
  const at = new Map<string, number>(), of = new Map<number, number>(), sum: number[] = [], id = (i: number) => { let c = of.get(i); if (c === undefined) { const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`; c = at.get(k); if (c === undefined) { at.set(k, c = sum.length); sum.push(0, 0, 0); } of.set(i, c); } return c; };
  for (let t = 0; t < ix.length; t += 3) { const [i, j, k] = [ix[t], ix[t + 1], ix[t + 2]]; if (Math.min(pos[i * 3 + 1], pos[j * 3 + 1], pos[k * 3 + 1]) > 1.57 || !(sk[i] > 0.5 && sk[i] < 1.5)) continue; const u = [0, 1, 2].map(c => pos[j * 3 + c] - pos[i * 3 + c]), v = [0, 1, 2].map(c => pos[k * 3 + c] - pos[i * 3 + c]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [i, j, k]) { const c = id(q); for (let a = 0; a < 3; a++) sum[c + a] += m[a]; } }
  let n = 0; for (const [i, c] of of) { const l = Math.hypot(sum[c], sum[c + 1], sum[c + 2]), d = (nor[i * 3] * sum[c] + nor[i * 3 + 1] * sum[c + 1] + nor[i * 3 + 2] * sum[c + 2]) / (l || 1); if (l < 1e-9 || d > 0.35 || pos[i * 3 + 1] > 1.57) continue; for (let a = 0; a < 3; a++) nor[i * 3 + a] = sum[c + a] / l; n++; } return n;
}
/** The pictures of the bodies say where skin is by its colour, and some cloth has nearly the same: tweed, a rust red shirt, cuffs that hang on the bones of the hand. Such places shone like skin and took no dye. A piece of cloth is sewn from whole parts, so each part is judged as one, by its mean colour against that of the face: skin keeps its hue and stays within about one stop. */
export function mendSkin(sk: Float32Array, uv: ArrayLike<number>, ix: ArrayLike<number>, px: ArrayLike<number>, Q: number, face: { r: number; g: number; b: number }): number {
  const up = new Int32Array(sk.length).map((_, i) => i), top = (a: number) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, at = (q: number) => Math.min(Q - 1, Math.max(0, Math.floor((q - Math.floor(q)) * Q))), lin = (v: number) => (v / 255) ** 2.2, lum = (r: number, g: number, b: number) => r * 0.3 + g * 0.59 + b * 0.11 + 1e-5;
  for (let t = 0; t < ix.length; t += 3) { const a = top(ix[t]); up[top(ix[t + 1])] = a; up[top(ix[t + 2])] = top(a); }
  const part = new Map<number, number[]>(); for (const i of new Set(Array.from(ix))) { const k = top(i); let o = part.get(k); if (!o) part.set(k, o = [0, 0, 0, 0, 0]); o[4]++; if (sk[i] > 0.5) o[3]++; const q = (at(1 - uv[i * 2 + 1]) * Q + at(uv[i * 2])) * 4; for (let c = 0; c < 3; c++) o[c] += lin(px[q + c]); }
  const cloth = new Set<number>(), light0 = lum(face.r, face.g, face.b); for (const [k, [r, g, b, bare, count]] of part) { if (!bare) continue; const hue = Math.log2((r / count + 1e-4) / (g / count + 1e-4) / (face.r / face.g)), light = Math.log2(lum(r / count, g / count, b / count) / light0); if (hue < -0.6 || hue > 0.9 || light < (bare < count * 0.45 ? -0.9 : -1.5) || light > 2.4) cloth.add(k); }
  let n = 0; for (let i = 0; i < sk.length; i++) if (sk[i] > 0.5 && cloth.has(top(i))) { sk[i] = 0; n++; } return n;
}
