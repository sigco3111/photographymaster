/**
 * The smartphone people hold while they play `text`, `phone` or `photograph` without a camera. One shared geometry (84 triangles) and three shared
 * materials (chat, viewfinder, screen off), so it costs one draw call per visible person. human.ts attaches and hides it.
 */
import * as THREE from 'three';
import { HEAD, type Rig } from './rig';
import { Solver, HEAD_REF, type Hold } from './pose';
import { Grasper, type Solid } from './grasp';
import type { V3 } from './math';
export type PhoneUse = 'text' | 'phone' | 'photograph';
export const phoneUse = (clip: string): PhoneUse | null => clip === 'text' || clip === 'phone' || clip === 'photograph' ? clip : null;
const W = 0.0715, H = 0.148, T = 0.0082;
let geo: THREE.BufferGeometry | null = null; const mats: Partial<Record<PhoneUse, THREE.MeshStandardMaterial>> = {};
/** screen towards +Z, top towards +Y; the left half of the texture is the screen, the right half the dark case */
function geometry() {
  if (geo) return geo; const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []; const ring = (w: number, h: number, r: number) => { const o: number[][] = []; for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) { const a = (c + i / 3) * Math.PI / 2, sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1; o.push([sx * (w / 2 - r) + Math.cos(a) * r, sy * (h / 2 - r) + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); } return o; };
  const v = (x: number, y: number, z: number, n: V3, u: number, t: number) => { pos.push(x, y, z); nor.push(...n); uv.push(u, t); return pos.length / 3 - 1; };
  const cap = (R: number[][], z: number, s: number, screen: boolean) => { const b = pos.length / 3; for (const [x, y] of R) v(x, y, z, [0, 0, s], screen ? (x / W + 0.5) * 0.5 : 0.75, screen ? y / H + 0.5 : 0.5); for (let i = 1; i < R.length - 1; i++) idx.push(b, b + (s > 0 ? i : i + 1), b + (s > 0 ? i + 1 : i)); };
  const R = ring(W, H, 0.0105); cap(R, T / 2, 1, false); cap(R, -T / 2, -1, false); cap(ring(W - 0.005, H - 0.005, 0.0085), T / 2 + 0.0002, 1, true);
  const b = pos.length / 3; for (const [x, y, nx, ny] of R) { v(x, y, T / 2, [nx, ny, 0], 0.75, 0.9); v(x, y, -T / 2, [nx, ny, 0], 0.75, 0.9); } for (let i = 0; i < 16; i++) { const p = b + i * 2, q = b + ((i + 1) % 16) * 2; idx.push(p, p + 1, q + 1, p, q + 1, q); }
  const bx = new THREE.BoxGeometry(0.026, 0.028, 0.002).toNonIndexed(), bp = bx.attributes.position, bn = bx.attributes.normal; for (let i = 0; i < bp.count; i++) { if (bn.getZ(i) > 0.5) continue; idx.push(v(bp.getX(i) + W / 2 - 0.018, bp.getY(i) + H / 2 - 0.019, bp.getZ(i) - T / 2 - 0.001, [bn.getX(i), bn.getY(i), bn.getZ(i)], 0.75, 0.1)); }
  geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.userData.shared = true; return geo;
}
function material(use: PhoneUse) {
  const old = mats[use]; if (old) return old; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!; const fill = (s: string, a: number, b: number, w: number, h: number) => { x.fillStyle = s; x.fillRect(a, b, w, h); };
  const paint = (body: boolean) => { fill(body ? '#1b1d21' : '#000', 0, 0, 256, 256); if (body) { fill('#3a3d43', 130, 0, 126, 50); fill('#0a0b0d', 130, 206, 126, 50); } fill('#050608', 0, 0, 128, 256); if (use === 'phone') return;
    if (use === 'text') { fill('#dfe6ee', 0, 0, 128, 256); fill('#5b86b8', 0, 0, 128, 30); fill('#ffffff', 14, 14, 50, 6); [[8, 42, 70, 20, 0], [44, 70, 76, 30, 1], [8, 108, 84, 20, 0], [62, 136, 58, 18, 1]].forEach(([a, b, w, h, me]) => { fill(me ? '#6fa3dc' : '#ffffff', a, b, w, h); fill(me ? '#e8f1fb' : '#8b939d', a + 6, b + 7, w - 18, 4); }); fill('#c3cad3', 0, 168, 128, 88); for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) fill('#f7f9fb', 4 + k * 13.6, 174 + r * 20, 11, 15); }
    else { const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(1, '#7fa6c8'); g.addColorStop(0.55, '#c9d3d6'); g.addColorStop(0.5, '#6b705c'); g.addColorStop(0, '#3f4238'); x.fillStyle = g; x.fillRect(0, 28, 128, 178); x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 230, 13, 0, 7); x.fill(); } };
  const tex = () => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true; return t; }; paint(true); const map = new THREE.Texture(Object.assign(document.createElement('canvas'), { width: 256, height: 256 })); (map.image as HTMLCanvasElement).getContext('2d')!.drawImage(c, 0, 0); map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; map.userData.shared = true; paint(false);
  const m = mats[use] = new THREE.MeshStandardMaterial({ map, roughness: 0.28, metalness: 0.1 }); if (use !== 'phone') { m.emissive.set(0xffffff); m.emissiveMap = tex(); m.emissiveIntensity = 0.45; } m.userData.shared = true; m.name = 'phone-' + use; return m;
}
export function phoneMesh() { const m = new THREE.Mesh(geometry(), material('text')); m.name = 'phone'; m.userData.noBatch = true; m.receiveShadow = true; m.raycast = () => { }; return m; }
export const dressPhone = (m: THREE.Mesh, use: PhoneUse) => { m.material = material(use); };
/** where a hand sits in the frame of the phone: middle of the knuckles, fingers, palm, thumb tip; metres, right hand (the left one is mirrored) */
interface Seat { c: V3; f: V3; n: V3; th: V3 }
const CRADLE: Seat = { c: [0.017, -0.024, 0], f: [-0.8, 0.6, 0], n: [-0.25, 0, 0.97], th: [0.006, 0.004, T / 2 + 0.01] };
const EAR: Seat = { c: [0.013, -0.036, 0], f: [-0.74, 0.67, 0], n: [-0.2, 0, 0.98], th: [W / 2 + 0.009, 0.012, 0] };
const SHOOT: Seat = { c: [0.064, -0.012, 0], f: [-0.28, 0.96, 0], n: [-0.3, 0, 0.95], th: [0.055, -0.014, T / 2 + 0.01] };
export interface PhoneHold { /** phone in the attach frame of the right hand, metres */ m: THREE.Matrix4; holds: [Hold | null, Hold] }
const vec = (a: V3) => new THREE.Vector3(...a);
/** works out hands and phone once per person and use; `head` = head vertices in bind space, so that the phone lies against the ear and not in the cheek */
export function holdPhone(rig: Rig, use: PhoneUse, scale: number, headScale: number, head: ArrayLike<number>): PhoneHold {
  const k = 1 / scale, M = new THREE.Matrix4(), wide = use === 'photograph';
  if (use === 'text') M.makeRotationX(-0.85).setPosition(0.015, 1.245, -0.325); else if (wide) M.makeRotationX(-0.06).setPosition(0, 1.585, -0.36);
  else {
    const z = vec([-1, 0.1, 0.22]).normalize(), y = vec([0.12, 0.81, 0.57]); y.addScaledVector(z, -y.dot(z)).normalize(); const x = new THREE.Vector3().crossVectors(y, z); const hb = rig.bind[HEAD], n = head.length / 3, P = (i: number, o: THREE.Vector3) => o.set(head[i * 3] - hb[0], head[i * 3 + 1] - hb[1], head[i * 3 + 2] - hb[2]).multiplyScalar(headScale).add(HEAD_REF); const v = new THREE.Vector3(), ear = new THREE.Vector3(-1, 0, 0);
    for (let i = 0; i < n; i++) if (P(i, v).x > ear.x && v.y > HEAD_REF.y - 0.01) ear.copy(v); const c = ear.clone().addScaledVector(y, -0.052 * k); let near = 9; for (let i = 0; i < n; i++) { if (P(i, v).x < 0.01) continue; v.sub(c); if (Math.abs(v.dot(x)) < (W / 2 + 0.003) * k && Math.abs(v.dot(y)) < (H / 2 + 0.003) * k) near = Math.min(near, v.dot(z)); }
    if (near < 9) c.addScaledVector(z, near - (T / 2 + 0.001) * k); M.makeBasis(x, y, z).setPosition(c);
  }
  const box: Solid[] = [{ c: [0, 0, 0], h: wide ? [H / 2, W / 2, T / 2] : [W / 2, H / 2, T / 2] }], seat = wide ? SHOOT : use === 'text' ? CRADLE : EAR, kn = 0.0885 * new Solver(rig).hand; let off = new THREE.Matrix4();
  const one = (s: 0 | 1): Hold => { const m = s ? 1 : -1, V = (a: V3) => vec([a[0] * m, a[1], a[2]]); const f = V(seat.f).normalize(), n = V(seat.n); n.addScaledVector(f, -n.dot(f)).normalize(); const p = V(seat.c).setZ(-T / 2 - 0.006).multiplyScalar(k).addScaledVector(f, -kn); const G = new Grasper(rig, s, box, k); G.seat(p, f, n, vec([0, 0, -1])); G.close(1, [0.9, 1.25, 0.7], 0.12, 0.05).reach(0, V(seat.th).multiplyScalar(k)); if (s) off = G.grip().invert(); return { a: G.angles, arm: { p: p.applyMatrix4(M), f: f.transformDirection(M), n: n.transformDirection(M) } }; };
  const right = one(1), left = wide ? one(0) : null; if (wide) off.multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)); return { m: off, holds: [left, right] };
}
