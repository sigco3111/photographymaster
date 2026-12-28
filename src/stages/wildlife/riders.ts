/** Oxpeckers: small birds that ride the giraffes and pick at their skin. They hop, peck and look about while the host stands, and cling on while it walks. */
import * as THREE from 'three'; import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'; import { sstep } from '../../kits/veg/noise'; import type { Body } from './life';

/** 19 cm of bird, feet at the origin, looking along -Z */
function oxpecker(): THREE.BufferGeometry {
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), c = new THREE.Color(), t = new THREE.Color(), P: THREE.BufferGeometry[] = [];
  const add = (g0: THREE.BufferGeometry, p: [number, number, number], s: [number, number, number], rx: number, paint: (c: THREE.Color, n: THREE.Vector3, v: THREE.Vector3) => void) => { const g = g0.index ? g0.toNonIndexed() : g0; g.deleteAttribute('uv'); g.applyMatrix4(M.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(rx, 0, 0)), new THREE.Vector3(...s))); const a = g.attributes.position, b = g.attributes.normal, o = new Float32Array(a.count * 3), n = new THREE.Vector3(), v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { paint(c, n.fromBufferAttribute(b, i), v.fromBufferAttribute(a, i)); c.toArray(o, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(o, 3)); P.push(g); };
  const ball = (k = 12) => new THREE.SphereGeometry(1, k, Math.round(k * 0.7)), back = (c: THREE.Color, n: THREE.Vector3) => c.set(0x5b4636).lerp(t.set(0xc6a274), sstep(0.15, -0.45, n.y + n.z * 0.5));
  add(ball(14), [0, 0.045, 0], [0.03, 0.033, 0.06], 0.5, back); add(ball(), [0, 0.084, -0.05], [0.021, 0.021, 0.024], 0.1, (c, n) => c.set(0x5e4938).lerp(t.set(0x8c6d4b), sstep(0, -0.7, n.y)));
  add(new THREE.ConeGeometry(0.0066, 0.031, 8), [0, 0.081, -0.086], [1, 1, 1], -Math.PI / 2, (c, _n, v) => c.set(0xe0a92c).lerp(t.set(0xb8321f), sstep(-0.078, -0.086, v.z)));
  for (const s of [-1, 1]) { add(ball(8), [s * 0.0146, 0.09, -0.06], [0.005, 0.0056, 0.0056], 0, c => c.set(0xe2b521)); add(ball(8), [s * 0.0176, 0.0902, -0.0608], [0.003, 0.0034, 0.0034], 0, c => c.set(0x1a0d08)); add(ball(10), [s * 0.027, 0.047, 0.012], [0.008, 0.021, 0.055], 0.48, (c, n) => c.set(0x493628).lerp(t.set(0x5f4a39), sstep(-0.2, 0.8, n.y))); }
  add(new THREE.BoxGeometry(0.02, 0.004, 0.078, 1, 1, 1), [0, 0.008, 0.074], [1, 1, 1], 0.72, c => c.set(0x443226)); return mergeGeometries(P)!;
}

interface Rider { o: THREE.Mesh; host: Body; a: THREE.Vector3; b: THREE.Vector3; t: number; k: number }
const hash = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
/** seats are metres from the named bone of a giraffe, [from, to] of the stretch of back the bird works on */
export function createRiders(hosts: Body[]) {
  const g = oxpecker(), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), R: Rider[] = []; const seats: [string, number[], number[]][] = [['chest', [0.035, 0.53, 0.23], [0.025, 0.592, 0.05]], ['hips', [-0.045, 0.35, 0.04], [-0.03, 0.478, -0.16]]];
  hosts.forEach((host, h) => seats.forEach(([bone, a, b], i) => { const at = host.animal?.root.getObjectByName(bone); if (!at || (h === 1 && i === 1)) return; const o = new THREE.Mesh(g, m), f = h ? -1 : 1; o.name = 'oxpecker'; o.receiveShadow = true; o.castShadow = false; o.userData.noReflect = true; at.add(o); R.push({ o, host, a: new THREE.Vector3(a[0] * f, a[1], a[2]), b: new THREE.Vector3(b[0] * f, b[1], b[2]), t: h * 3.7 + i * 2.3, k: h * 5 + i * 11 + 1 }); }));
  const step = (r: Rider, dt: number) => { const c = r.host.clip, still = c !== 'walk' && c !== 'trot' && c !== 'run'; if (still) r.t += dt; const T = 8 + (r.k % 3) * 1.7, u = r.t % (T * 2), back = u >= T, q = Math.min(1, (back ? u - T : u) / 0.95) * 3, i = Math.min(2, Math.floor(q)), f = Math.min(1, q - i), s = (i + sstep(0.25, 1, f)) / 3, w = back ? 1 - s : s;
    r.o.position.lerpVectors(r.a, r.b, w); if (still && q < 3) r.o.position.y += Math.sin(Math.PI * f) * 0.02; const n = r.t * 1.15 + r.k, j = Math.floor(n), e = sstep(0, 0.14, n - j), yaw = (hash(j - 1 + r.k) * (1 - e) + hash(j + r.k) * e) * 1.9 - 0.95, peck = still && hash(j * 3 + r.k) > 0.55 ? Math.max(0, Math.sin((n - j) * 18)) * 0.65 * sstep(1, 0.8, n - j) : 0; r.o.rotation.set(0.12 - peck, yaw, 0, 'YXZ'); };
  for (const r of R) step(r, 0); return { update(dt: number) { for (const r of R) step(r, dt); } };
}
