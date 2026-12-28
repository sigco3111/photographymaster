/** A knitted club scarf with real thickness: two turns round the neck, a loose crossing and two hanging, fringed ends. Modelled in standing space and hung from the chest. */
import * as THREE from 'three';
import type { Human } from '../../kits/human'; import { makeTexture } from '../../kits/materials';

type V = [number, number, number];
/** soft lens-shaped band along a centre line; `out` = outward normal, `w` = half width, `t` = half thickness */
function band(P: number[], U: number[], I: number[], n: number, at: (s: number) => { p: V; out: V; w: number; t: number }, len: number, v0: number) {
  const seg = 12, base = P.length / 3, a = new THREE.Vector3(), b = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(); for (let i = 0; i <= n; i++) { const s = i / n, q = at(s), e = 1e-3; a.set(...at(Math.max(0, s - e)).p); b.set(...at(Math.min(1, s + e)).p); T.subVectors(b, a).normalize(); N.set(...q.out).addScaledVector(T, -N.set(...q.out).dot(T)).normalize(); B.crossVectors(T, N);
    for (let j = 0; j <= seg; j++) { const f = j / seg * Math.PI * 2, x = Math.cos(f), y = Math.sin(f), sy = Math.sign(y) * Math.pow(Math.abs(y), 0.7), r = 1 + 0.10 * Math.sin(x * 7 + s * 9) * (y > 0 ? 1 : 0); P.push(q.p[0] + B.x * x * q.w + N.x * sy * q.t * r, q.p[1] + B.y * x * q.w + N.y * sy * q.t * r, q.p[2] + B.z * x * q.w + N.z * sy * q.t * r); U.push((x * 0.5 + 0.5) * (y >= 0 ? 1 : 1), v0 + s * len / 0.44); if (i < n && j < seg) { const k = base + i * (seg + 1) + j; I.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); } } }
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let geo: THREE.BufferGeometry | null = null; const mats = new Map<number, THREE.Material>();
/** z of a padded coat front by height and side */
const front = (x: number, y: number) => -(lerp(0.168, 0.088, ss(1.30, 1.47, y)) - 0.02 * ss(1.1, 0.95, y)) + x * x * 1.6;
export function geometry() {
  if (geo) return geo; const P: number[] = [], U: number[] = [], I: number[] = [];
  for (const k of [0, 1]) band(P, U, I, 40, s => { const a = s * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), rx = 0.092 + k * 0.012, rz = 0.088 + k * 0.012; return { p: [sn * rx, 1.482 - 0.030 * c - k * 0.024 * (0.6 + 0.4 * c) + 0.005 * Math.sin(a * 3 + k), 0.006 - c * rz - (c > 0 ? 0.012 * c : 0)], out: [sn, 0.25 + 0.35 * Math.max(0, c), -c], w: 0.036 + 0.004 * Math.sin(a * 5 + k * 2), t: 0.013 }; }, 0.6, k * 0.35);
  const tail = (x0: number, x1: number, y1: number, d: number, v: number) => band(P, U, I, 30, s => { const y = lerp(1.462, y1, s), x = lerp(x0, x1, ss(0, 0.65, s)) + 0.006 * Math.sin(s * 8 + v * 5); return { p: [x, y, front(x, y) - d - 0.004 * Math.sin(s * 11 + v)], out: [x * 1.4, 0.10 + 0.8 * ss(0.22, 0, s), -1], w: lerp(0.034, 0.062, ss(0, 0.45, s)), t: lerp(0.013, 0.0075, ss(0, 0.5, s)) }; }, 1.462 - y1, v);
  tail(0.035, -0.062, 1.045, 0.010, 0.1); tail(-0.035, 0.055, 0.965, 0.024, 0.55);
  for (const [x, y, d] of [[-0.062, 1.045, 0.010], [0.055, 0.965, 0.024]]) for (let i = 0; i < 15; i++) { const u = (i / 14 - 0.5) * 0.116; band(P, U, I, 3, s => ({ p: [x + u + 0.004 * Math.sin(i * 2.1 + s * 2), y + 0.004 - s * (0.05 + 0.006 * Math.sin(i * 3.3)), front(x + u, y) - d + 0.003 * Math.sin(i + s * 3)], out: [0, 0, -1], w: 0.0028, t: 0.0028 }), 0.03, i % 2 ? 0.05 : 0.05); }
  geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals(); geo.userData.shared = true; return geo;
}
function material(color: number) {
  let m = mats.get(color); if (m) return m; const c = '#' + new THREE.Color(color).getHexString(), W = 256, H = 512; const draw = (bump: boolean) => (g: CanvasRenderingContext2D) => { if (!bump) { g.fillStyle = c; g.fillRect(0, 0, W, H); g.fillStyle = '#e9e4d8'; for (const [y, h] of [[60, 34], [116, 12], [316, 34], [372, 12]]) g.fillRect(0, y, W, h); } const sx = W / 32, sy = H / 64; for (let j = 0; j < 64; j++) for (let i = 0; i < 32; i++) { const x = i * sx, y = j * sy; g.strokeStyle = bump ? '#fff' : 'rgba(255,255,255,.13)'; g.lineWidth = bump ? 2.6 : 1.6; g.beginPath(); g.moveTo(x + 0.8, y); g.lineTo(x + sx / 2, y + sy * 0.8); g.lineTo(x + sx - 0.8, y); g.stroke(); g.strokeStyle = bump ? '#000' : 'rgba(0,0,0,.30)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + sy); g.stroke(); } };
  const o = { repeat: true, mipmaps: true, anisotropy: 8 }; const map = makeTexture(W, H, draw(false), { ...o, srgb: true }), bump = makeTexture(W, H, g => { g.fillStyle = '#777'; g.fillRect(0, 0, W, H); draw(true)(g); }, o); map.userData.shared = bump.userData.shared = true; m = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.6, roughness: 0.96, side: THREE.DoubleSide }); m.userData.shared = true; mats.set(color, m); return m;
}
/** hang it on somebody standing at the origin of their own root */
export function wearScarf(h: Human, color: number) {
  const g = new THREE.Group(), m = new THREE.Mesh(geometry(), material(color)); m.receiveShadow = true; const s = h.height / 1.762; h.root.updateMatrixWorld(true); h.attach(g, 'chest'); h.root.updateMatrixWorld(true); const a = g.matrixWorld.clone().invert().multiply(h.root.matrixWorld).multiply(new THREE.Matrix4().makeScale(s, s, s)); m.matrixAutoUpdate = false; m.matrix.copy(a); g.add(m); return m;
}
