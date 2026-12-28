/** Things people left at the lake: pier, rowing boat, footbridge, tent, signs, rope rail. */
import * as THREE from 'three'; import { Builder, PM, at, rbox, rod, tube, sheet, cyl, blob, torus, vary, type V3 } from '../../kits/props/lib'; import { Rng } from '../../core/rng'; import { PIER, BRIDGE, bridgeDeck } from './map';
const G = [0x8d8a80, 0x9a958a, 0x7e7a70, 0xa09a8c, 0x857d6e];
export function buildPier(bed: (x: number, z: number) => number) {
  const r = new Rng(5), b = new Builder(), p = PIER, L = p.z0 - p.z1; const wd = (k = 0.7) => PM.wood(vary(r.pick(G), 0.12, r), { w: k, n: 1.3 });
  for (let z = p.z0; z > p.z1; z -= 0.165) b.add(rbox(p.w + r.range(-0.05, 0.05), 0.045, 0.148, 0.006), wd(), at(p.x + r.range(-0.02, 0.02), p.y - 0.022 + r.range(-0.004, 0.004), z, r.range(-0.006, 0.006), r.range(-0.012, 0.012), 0));
  for (let x = -p.head / 2 + 0.08; x < p.head / 2; x += 0.165) b.add(rbox(0.148, 0.045, p.headD + r.range(-0.06, 0.06), 0.006), wd(), at(p.x + x, p.y - 0.02 + r.range(-0.004, 0.004), p.z1 - p.headD / 2, 0, r.range(-0.01, 0.01), 0));
  const post = (x: number, z: number, up: number) => { const y0 = Math.min(bed(x, z), 0) - 0.4, h = p.y + up - y0; b.add(cyl(0.085, h, { r2: 0.078, seg: 12, b: 0.02 }), PM.wood(vary(0x6e6458, 0.12, r), { w: 0.9, n: 1.5 }), at(x, y0, z, r.range(-0.015, 0.015), r.next() * 6, r.range(-0.015, 0.015))); };
  for (let z = p.z0 - 0.5; z > p.z1; z -= 2.8) for (const s of [-1, 1]) post(p.x + s * (p.w / 2 + 0.06), z, Math.round((p.z0 - z) / 2.8) % 2 ? 0.34 : 0.02);
  for (const x of [-1, 0, 1]) for (const z of [0.15, 1]) post(p.x + x * (p.head / 2 - 0.05), p.z1 - p.headD * z, z === 1 || x ? 0.42 : 0);
  for (const s of [-1, 1]) b.add(rbox(0.09, 0.15, L, 0.01), wd(0.9), at(p.x + s * (p.w / 2 - 0.14), p.y - 0.13, (p.z0 + p.z1) / 2)); for (const z of [0.2, p.headD - 0.2]) b.add(rbox(p.head, 0.15, 0.09, 0.01), wd(0.9), at(p.x, p.y - 0.13, p.z1 - z));
  // coil of rope and a cleat
  for (let k = 0; k < 5; k++) b.add(torus(0.17 - k * 0.012, 0.014, 26, 7), PM.canvas(0xb9a27a, { w: 0.5 }), at(p.x - 2.1, p.y + 0.014 + k * 0.022, p.z1 - 2.6, 0, k, 0)); b.add(rbox(0.24, 0.03, 0.03, 0.01), PM.castiron(0x3c3c3a), at(p.x - p.w / 2 + 0.12, p.y + 0.07, -24.6)); b.add(cyl(0.02, 0.06), PM.castiron(0x3c3c3a), at(p.x - p.w / 2 + 0.12, p.y, -24.6));
  return b.build('pier');
}
/** clinker rowing boat, 3.9 m, bow toward -Z */
export function buildBoat() {
  const b = new Builder(), L = 3.9, r = new Rng(9); const f = (t: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t < 0.42 ? (0.42 - t) / 0.42 : (t - 0.42) / 0.60), 2.3)), 0.8); // t: 0 bow .. 1 stern
  const hull = (t: number, s: number, off = 0): V3 => { const w = (0.68 * f(t) + 0.012) - off, sheer = 0.5 + 0.2 * Math.pow(1 - t, 3) + 0.06 * t * t, keel = 0.02 + 0.2 * Math.pow(1 - t, 6) + 0.05 * Math.pow(t, 6) + off; const a = s * Math.PI / 2; return [Math.sin(a) * w * (0.86 + 0.14 * Math.abs(s)), keel + (sheer - keel) * Math.pow(1 - Math.cos(a), 0.8), (t - 0.5) * L]; };
  const paint = [0x2f5a5e, 0x2c5458, 0x335f62, 0x2f5a5e, 0x2a5054, 0xe4ddc9]; const n = 6;
  for (const sd of [-1, 1]) for (let k = 0; k < n; k++) { const s0 = k / n, s1 = (k + 1) / n; b.add(sheet((u, v) => { const s = (s0 + (s1 - s0 + 0.03) * v) * sd, q = hull(u, s, 0.012 * v - 0.014 * (1 - v) * (k ? 1 : 0)); return q; }, 34, 3, { thick: 0.012 }), PM.paint(paint[k], { w: 0.65, r: 0.5 })); b.add(sheet((u, v) => hull(u, (s0 + (s1 - s0) * v) * sd, 0.03), 34, 2, {}), PM.wood(vary(0x9a7044, 0.08, r), { w: 0.5 })); }
  for (const s of [-1, 1]) b.add(tube(Array.from({ length: 27 }, (_, k) => { const q = hull(k / 26, s); return [q[0], q[1] + 0.008, q[2]] as V3; }), 0.022, { rad: 7, seg: 52, flat: [1, 1.5] }), PM.varnish(0x7c5230, { w: 0.4 }));
  b.add(sheet((u, v) => { const q = hull(0.995, (u * 2 - 1)); return [q[0], q[1] * v + hull(0.995, 0)[1] * (1 - v), q[2]]; }, 12, 3, { thick: 0.025 }), PM.varnish(0x7c5230, { w: 0.4 })); b.add(tube([[0, 0.2, -L / 2 - 0.01], [0, 0.45, -L / 2 - 0.02], [0, 0.76, -L / 2 - 0.03]], 0.026, { rad: 7 }), PM.varnish(0x6d4627));
  for (const [t, y] of [[0.2, 0.42], [0.48, 0.38], [0.8, 0.4]]) { const q = hull(t, 0.86, 0.02); b.add(rbox(Math.abs(q[0]) * 2, 0.028, 0.24, 0.008), PM.wood(vary(0xa27a4c, 0.08, r), { w: 0.5 }), at(0, y, q[2])); }
  for (let k = 0; k < 11; k++) b.add(tube(Array.from({ length: 13 }, (_, i) => hull(0.1 + k * 0.08, -1 + i / 6, 0.036)), 0.009, { rad: 5, seg: 20 }), PM.wood(0x85603a, { w: 0.5 })); for (const x of [-0.16, 0, 0.16]) b.add(rbox(0.13, 0.016, 2.5, 0.004), PM.wood(vary(0x93703f, 0.1, r), { w: 0.7 }), at(x, 0.115, 0.1));
  for (const s of [-1, 1]) { b.add(rod([s * 0.2, 0.44, -1.35], [s * 0.3, 0.46, 0.9], 0.021), PM.varnish(0xb98d55)); b.add(sheet((u, v) => [s * (0.3 + u * 0.03) + (v - 0.5) * 0.14 * Math.sin(Math.PI * (0.2 + u * 0.75)), 0.46, 0.88 + u * 0.55], 8, 3, { thick: 0.012 }), PM.varnish(0xb98d55)); b.add(torus(0.03, 0.007, 14, 6), PM.brass(0x9a8a54), at(s * 0.68, 0.6, 0.05, Math.PI / 2)); }
  return b.build('rowing-boat');
}
export function buildBridge(ground: (x: number, z: number) => number) {
  const r = new Rng(12), b = new Builder(), B = BRIDGE, H = B.len / 2; const wd = (k = 0.8) => PM.wood(vary(r.pick([0x86796a, 0x7a6d5c, 0x948672, 0x6f6455]), 0.12, r), { w: k, n: 1.4 });
  for (let z = -H; z <= H; z += 0.172) { const y = bridgeDeck(z) - B.y, sl = -2 * B.rise * z / (H * H); b.add(rbox(B.w + r.range(-0.04, 0.04), 0.05, 0.152, 0.007), wd(), at(r.range(-0.015, 0.015), y - 0.025, z, -Math.atan(sl), r.range(-0.015, 0.015), 0)); }
  for (const s of [-1, 1]) { const arc = (dy: number, n = 12): V3[] => Array.from({ length: n + 1 }, (_, k) => { const z = -H + k / n * B.len; return [s * (B.w / 2 - 0.02), bridgeDeck(z) - B.y + dy, z]; });
    b.add(tube(arc(-0.17), 0.12, { rad: 10, seg: 30 }), PM.wood(0x5e5142, { w: 0.9, n: 1.6 })); b.add(tube(arc(0.98), 0.045, { rad: 9, seg: 30 }), PM.wood(0x8a7a64, { w: 0.7 })); b.add(tube(arc(0.52), 0.032, { rad: 7, seg: 30 }), PM.wood(0x7d6d58, { w: 0.7 }));
    for (let k = 0; k <= 6; k++) { const z = -H + 0.25 + k / 6 * (B.len - 0.5), y = bridgeDeck(z) - B.y; b.add(cyl(0.055, 1.3, { r2: 0.048, seg: 9 }), wd(), at(s * (B.w / 2 + 0.03), y - 0.26, z, r.range(-0.02, 0.02), 0, r.range(-0.02, 0.02))); } }
  // stone abutments
  for (const e of [-1, 1]) for (let k = 0; k < 9; k++) b.add(blob(r.range(0.26, 0.42), 11, 0.28, 1.4, k + e * 20, [1.15, 0.7, 1]), PM.concrete(vary(0x77766f, 0.14, r), { s: 1.4, n: 1.6 }), at(r.range(-1, 1), -0.38 - (k % 3) * 0.24, e * (H - 0.35 - (k % 2) * 0.3), k, k * 2, 0)); void ground;
  const g = b.build('footbridge'); g.position.set(B.x, B.y, B.z); g.rotation.y = B.yaw; return g;
}
/** A-frame tent, door toward -Z; the cloth glows when `lamp` rises */
export function buildTent() {
  const g = new THREE.Group(); g.name = 'camp-tent'; const L = 2.5, W = 0.95, H = 1.3, b = new Builder(); const cloth = new THREE.MeshStandardMaterial({ color: 0xd78a34, roughness: 0.82, side: THREE.DoubleSide, emissive: 0xff8a2c, emissiveIntensity: 0 });
  const V: number[] = [], U: number[] = [], I: number[] = []; const quad = (f: (u: number, v: number) => V3, nu: number, nv: number) => { const o = V.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { V.push(...f(i / nu, j / nv)); U.push(i / nu * 3, j / nv * 2); if (i < nu && j < nv) { const a = o + j * (nu + 1) + i; I.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); } } };
  const ridge = (u: number) => H - 0.07 * Math.sin(Math.PI * u); for (const s of [-1, 1]) quad((u, v) => { const sag = 0.05 * Math.sin(Math.PI * v) * (0.6 + 0.4 * Math.sin(Math.PI * u)); return [s * (W * (1 - v) - sag + 0.02), 0.03 + ridge(u) * v + 0.012 * Math.sin(u * 19 + v * 5), (u - 0.5) * (L + 0.24 * v)]; }, 26, 12);
  quad((u, v) => [(u * 2 - 1) * W * (1 - v) * 0.98, 0.03 + (H - 0.03) * v, L / 2 - 0.03 + 0.03 * Math.sin(u * 9)], 10, 10); // back
  for (const s of [-1, 1]) quad((u, v) => { const x = W * (1 - v) * (1 - u * 0.62), roll = u * u * 0.35 * (1 - v * 0.6); return [s * x, 0.03 + (H - 0.04) * v, -L / 2 + 0.02 - roll]; }, 10, 10); // tied-back door
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals(); const me = new THREE.Mesh(geo, cloth); me.castShadow = me.receiveShadow = true; g.add(me);
  b.add(rbox(W * 1.96, 0.02, L * 0.98, 0.005), PM.rubber(0x3a4148), at(0, 0.012, 0)); b.add(rbox(0.58, 0.07, 1.9, 0.03), PM.fabric(0x2f5d73, { w: 0.2 }), at(-0.3, 0.06, 0.15)); b.add(tube([[-0.3, 0.14, -0.7], [-0.3, 0.17, 0.2], [-0.3, 0.13, 1.0]], (t: number) => 0.2 + 0.08 * Math.sin(t * 3.1), { flat: [0.45, 1.25], rad: 12, seg: 16 }), PM.fabric(0xb5472c, { w: 0.2 }));
  for (const z of [-L / 2 - 0.02, L / 2 + 0.02]) b.add(rod([0, 0, z], [0, H + 0.03, z], 0.014), PM.steel(0xb0b4b6)); for (const s of [-1, 1]) for (const z of [-1, 1]) { b.add(rod([0, H, z * L / 2], [s * 0.7, 0.02, z * (L / 2 + 1.15)], 0.0032, 5), PM.canvas(0xe9e2cc)); b.add(rod([s * 0.7, -0.05, z * (L / 2 + 1.13)], [s * 0.73, 0.09, z * (L / 2 + 1.2)], 0.006, 6), PM.steel(0xc0c0bc)); }
  g.add(b.build('tent-kit')); return { group: g, cloth };
}
/** rope rail along the overlook edge */
export function buildRail(pts: [number, number][], h: (x: number, z: number) => number) {
  const r = new Rng(3), b = new Builder(); let prev: V3 | null = null; for (const [x, z] of pts) { const y = h(x, z); b.add(cyl(0.06, 1.35, { r2: 0.052, seg: 10 }), PM.wood(vary(0x7d7060, 0.1, r), { w: 0.9, n: 1.4 }), at(x, y - 0.35, z, r.range(-0.04, 0.04), 0, r.range(-0.04, 0.04))); const t: V3 = [x, y + 0.86, z]; if (prev) for (const dy of [0, -0.36]) { const a = prev; b.add(tube([[a[0], a[1] + dy, a[2]], [(a[0] + t[0]) / 2, (a[1] + t[1]) / 2 + dy - 0.13, (a[2] + t[2]) / 2], [t[0], t[1] + dy, t[2]]], 0.013, { rad: 6, seg: 10 }), PM.canvas(0xc7b48c, { w: 0.5 })); } prev = t; }
  return b.build('rope-rail');
}
/** fallen mossy trunk */
export function buildLog(seed: number, L: number, R: number, color = 0x5d5344) { const r = new Rng(seed), b = new Builder(); const pts: V3[] = Array.from({ length: 6 }, (_, k) => [(k / 5 - 0.5) * L, R * 0.72 + r.range(-0.04, 0.04), r.range(-0.08, 0.08)]); b.add(tube(pts, t => R * (1 - t * 0.3), { rad: 14, seg: 24 }), PM.wood(color, { w: 1, n: 1.8, s: 0.7 })); for (let k = 0; k < 4; k++) { const x = r.range(-0.4, 0.4) * L, a = r.range(-1.2, 1.2); b.add(rod([x, R, 0], [x + 0.2, R + Math.cos(a) * R * 2.2, Math.sin(a) * R * 2.6], 0.035), PM.wood(0x6d6250, { w: 1 })); } return b.build('log'); }
/** a bleached snag leaning over the water: the kingfisher's perch. Returns the perch point in local space */
export function buildSnag() { const b = new Builder(), m = PM.wood(0x8f877a, { w: 1, n: 1.7 }); b.add(tube([[0, -0.6, 0.6], [0.05, 0.5, 0.25], [0, 1.25, -0.5], [-0.12, 1.72, -1.6], [-0.05, 1.86, -2.7]], t => 0.12 * (1 - t * 0.78), { rad: 12, seg: 30 }), m); b.add(tube([[0.02, 1.1, -0.35], [0.45, 1.7, -0.6], [0.6, 2.5, -0.9]], t => 0.05 * (1 - t * 0.7), { rad: 8, seg: 14 }), m); b.add(tube([[-0.1, 1.68, -1.4], [-0.55, 1.95, -1.9], [-0.75, 1.9, -2.5]], t => 0.035 * (1 - t * 0.7), { rad: 7, seg: 12 }), m); b.add(tube([[0.04, 0.6, 0.18], [-0.5, 0.95, 0.1], [-0.9, 1.5, -0.1]], t => 0.045 * (1 - t * 0.7), { rad: 7, seg: 12 }), m); const g = b.build('snag'); return { group: g, perch: new THREE.Vector3(-0.07, 1.875, -2.35) }; }
