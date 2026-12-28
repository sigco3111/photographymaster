/**
 * What people have in their hands while they play `drink`, `sit_drink` and `sit_read` and the stage gave them nothing: a cup, a paper cup or a glass, a book or a magazine.
 * Small shared shapes with the colours in the vertices, one draw call per visible person (a glass takes two). human.ts attaches and hides them, like the phone.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { handScale, HEAD, type Rig } from './rig';
import { HEAD_REF, Solver, type Hold } from './pose';
import { Grasper, type Solid } from './grasp';
import { hash, type V3 } from './math';
import { dressPhone, phoneMesh } from './phone';
export type Thing = 'mug' | 'paper' | 'glass' | 'book' | 'magazine';
export const thingUse = (clip: string): 'cup' | 'book' | null => clip === 'drink' || clip === 'sit_drink' ? 'cup' : clip === 'sit_read' ? 'book' : null;
/** which thing somebody has: by seed, unless the stage names one of the right sort */
export function pickThing(use: 'cup' | 'book', seed: number, seated: boolean, want?: Thing): Thing {
  const cup = want === 'mug' || want === 'paper' || want === 'glass'; if (want && cup === (use === 'cup')) return want; const r = hash(seed * 6.7 + 1); return use === 'book' ? r < 0.62 ? 'book' : 'magazine' : seated ? r < 0.55 ? 'mug' : 'glass' : r < 0.55 ? 'paper' : r < 0.82 ? 'glass' : 'mug';
}
const vec = (a: V3) => new THREE.Vector3(...a), shared = <T extends { userData: Record<string, unknown> }>(x: T): T => { x.userData.shared = true; return x; };
const geos = new Map<string, THREE.BufferGeometry>(), memo = (k: string, f: () => THREE.BufferGeometry) => { let g = geos.get(k); if (!g) geos.set(k, g = shared(f())); return g; };
const paint = (g: THREE.BufferGeometry, c: number) => { const n = g.attributes.position.count, C = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
const turned = (p: number[][], c: number, n = 28) => paint(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n), c), disc = (r: number, y: number, c: number) => paint(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2).translate(0, y, 0), c);
let cupM: THREE.MeshStandardMaterial | null = null, glassM: THREE.MeshStandardMaterial | null = null; const pageM: Partial<Record<'book' | 'magazine', THREE.MeshStandardMaterial>> = {};
// ---------- cups: axis along +Y, origin where the middle of the hand goes
export interface Cup { /** radius at the hand and at the rim, height of the rim over the hand */ r: number; rim: number; top: number }
export const CUPS: Record<'mug' | 'paper' | 'glass', Cup> = { mug: { r: 0.0405, rim: 0.0405, top: 0.052 }, paper: { r: 0.0375, rim: 0.0425, top: 0.064 }, glass: { r: 0.0345, rim: 0.0365, top: 0.066 } };
const MUGS = [0xe9e2d3, 0x4a6478, 0xb5634a, 0x7d8f74, 0x2f3136, 0xd9a441], SLEEVE = [0xb48a5c, 0x3f6b62, 0x9c4a3c, 0x2f3a4a], DRINKS = [0xb4551c, 0x6e1626, 0xd98a1e, 0xc9d8d6, 0x3a1a10];
function cupGeo(kind: 'mug' | 'paper' | 'glass', v: number) {
  return memo(`${kind}|${v}`, () => {
    if (kind === 'mug') { const r = 0.0405, c = MUGS[v % MUGS.length], h = new THREE.TorusGeometry(0.0235, 0.0052, 8, 18, Math.PI * 1.12).rotateZ(-Math.PI * 0.56).translate(r - 0.003, -0.001, 0).rotateY(Math.PI + 0.35); return mergeGeometries([turned([[0, -0.042], [0.03, -0.042], [0.0335, -0.0405], [0.037, -0.034], [r, -0.022], [r, 0.049], [r - 0.0008, 0.0512], [r - 0.002, 0.052], [r - 0.0034, 0.051], [r - 0.0042, 0.048], [r - 0.0046, 0.03]], c), disc(r - 0.0046, 0.0375, 0x2b1509), paint(h, c)])!; }
    if (kind === 'paper') { const s = SLEEVE[v % SLEEVE.length], lid = v % 2 ? 0x25272b : 0xf1efea, R = (y: number) => 0.0375 + y * 0.075; return mergeGeometries([turned([[0, -0.047], [R(-0.05), -0.05], [R(0.055), 0.055]], 0xf3f0e8), turned([[R(-0.026), -0.026], [R(-0.026) + 0.001, -0.0255], [R(0.03) + 0.001, 0.0295], [R(0.03), 0.03]], s), turned([[R(0.054) + 0.0006, 0.053], [R(0.056) + 0.0018, 0.0535], [R(0.058) + 0.0018, 0.0575], [R(0.058) - 0.0012, 0.059], [R(0.058) - 0.0024, 0.0635], [R(0.058) - 0.0042, 0.064], [R(0.058) - 0.0056, 0.0605], [0, 0.0605]], lid)])!; }
    const c = DRINKS[v % DRINKS.length], y = 0.028 - (v % 3) * 0.012; return mergeGeometries([turned([[0, -0.043], [0.0295, -0.043], [0.0312, -0.041], [0.0312 + (y + 0.041) * 0.034, y], [0, y]], c), turned([[0, -0.05], [0.0325, -0.05], [0.0332, -0.0465], [0, -0.0452]], 0xb9c6c6)])!;
  });
}
const glassGeo = () => memo('shell', () => { const g = new THREE.LatheGeometry([[0.0325, -0.05], [0.0334, -0.04], [0.0368, 0.064], [0.0364, 0.066], [0.0352, 0.0655], [0.0322, -0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 32); g.deleteAttribute('uv'); return g; });
// ---------- books: open, spine along +Y, pages towards +Z; half the width, height, pages per side, cover, how far each half is lifted
interface Leaf { w: number; h: number; t: number; c: number; a: number }
const BOOKS: Leaf[] = [{ w: 0.118, h: 0.182, t: 0.008, c: 0.0007, a: 0.24 }, { w: 0.137, h: 0.208, t: 0.011, c: 0.0024, a: 0.2 }, { w: 0.108, h: 0.17, t: 0.0055, c: 0.0007, a: 0.27 }], MAG: Leaf = { w: 0.2, h: 0.268, t: 0.0014, c: 0.0004, a: 0.21 };
const COVERS = [0x2f5a78, 0x9c3a34, 0x3d6b52, 0xd19a35, 0x5a4676, 0x24272e, 0xc96b45], MAGS = [0xffffff, 0xf2d9b8, 0xc9dce6];
const leafOf = (kind: Thing, v: number): Leaf => kind === 'magazine' ? MAG : BOOKS[v % BOOKS.length];
function bookGeo(kind: 'book' | 'magazine', v: number) {
  return memo(`${kind}|${v}`, () => {
    const { w, h, t, c, a } = leafOf(kind, v), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = []; const C = new THREE.Color(kind === 'book' ? COVERS[v % COVERS.length] : MAGS[v % MAGS.length]), PAGE = new THREE.Color(0xf6f1e4), EDGE = new THREE.Color(0xd9d0bc), W = [0.98, 0.02]; // a white spot of the picture
    for (const m of [-1, 1]) {
      const X = (u: number, z: number) => m * (Math.cos(a) * u - Math.sin(a) * z), Z = (u: number, z: number) => Math.sin(a) * u + Math.cos(a) * z; /** corners [along, up, y] round a flat face that looks along (nu, nz, ny) */
      const quad = (q: number[][], n: number[], k: THREE.Color, st: number[][] | null) => { const b = pos.length / 3; q.forEach(([u, z, y], i) => { pos.push(X(u, z), y, Z(u, z)); nor.push(X(n[0], n[1]), n[2], Z(n[0], n[1])); uv.push(...(st ? st[i] : W)); col.push(k.r, k.g, k.b); }); const e1 = [0, 1, 2].map(i => pos[(b + 1) * 3 + i] - pos[b * 3 + i]), e2 = [0, 1, 2].map(i => pos[(b + 2) * 3 + i] - pos[b * 3 + i]), f = [0, 1, 2].reduce((s, i) => s + (e1[(i + 1) % 3] * e2[(i + 2) % 3] - e1[(i + 2) % 3] * e2[(i + 1) % 3]) * nor[b * 3 + i], 0); if (f > 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3); else idx.push(b, b + 2, b + 1, b, b + 3, b + 2); };
      const top = (u: number) => t * (1 - Math.exp(-u / 0.009)) * (1 - 0.14 * (u / w) ** 2), y = h / 2, U = [0, 0.004, 0.009, 0.016, 0.027, 0.045, 0.075, w], s = (u: number, v1: number) => [0.5 + m * 0.5 * (u / w), 0.5 + v1 * 0.5];
      for (let i = 0; i < U.length - 1; i++) { const p = U[i], q = U[i + 1], zp = top(p), zq = top(q), b = pos.length / 3; quad([[p, zp, -y], [q, zq, -y], [q, zq, y], [p, zp, y]], [0, 1, 0], PAGE, [s(p, 0), s(q, 0), s(q, 1), s(p, 1)]); [p, q, q, p].forEach((u, j) => { const d = (top(u + 1e-4) - top(Math.max(0, u - 1e-4))) / (u < 1e-4 ? 1e-4 : 2e-4), l = 1 / Math.hypot(d, 1); nor[(b + j) * 3] = X(-d * l, l); nor[(b + j) * 3 + 2] = Z(-d * l, l); }); for (const e of [-1, 1]) quad([[p, 0, e * y], [q, 0, e * y], [q, zq, e * y], [p, zp, e * y]], [0, 0, e], EDGE, null); }
      quad([[w, 0, -y], [w, 0, y], [w, top(w), y], [w, top(w), -y]], [1, 0, 0], EDGE, null); const o = kind === 'book' && c > 0.001 ? 0.003 : 0.0002, x = w + o, Y = y + o, f0 = m < 0 ? 0 : 0.36, cv = (u: number, v1: number) => [f0 + 0.35 * (m < 0 ? 1 - u / x : 1 - u / x), v1 * 0.485];
      quad([[0, -c, -Y], [x, -c, -Y], [x, -c, Y], [0, -c, Y]], [0, -1, 0], C, m < 0 ? [[0, 0], [0.35, 0], [0.35, 0.485], [0, 0.485]] : [cv(0, 0), cv(x, 0), cv(x, 1), cv(0, 1)]); quad([[0, 0, -Y], [x, 0, -Y], [x, 0, Y], [0, 0, Y]], [0, 1, 0], PAGE, null); quad([[x, -c, -Y], [x, 0, -Y], [x, 0, Y], [x, -c, Y]], [1, 0, 0], C, null); for (const e of [-1, 1]) quad([[0, -c, e * Y], [x, -c, e * Y], [x, 0, e * Y], [0, 0, e * Y]], [0, 0, e], C, null);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
  });
}
/** upper half: the two open pages; lower half: front cover, back cover and a white spot. Lines of grey instead of words, no titles */
function pages(kind: 'book' | 'magazine') {
  const old = pageM[kind]; if (old) return old; const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!; let q = kind === 'book' ? 3 : 40; const rnd = () => hash(q++ * 1.37), box = (s: string | CanvasGradient, a: number, b: number, w: number, h: number) => { x.fillStyle = s; x.fillRect(a, b, w, h); }; box('#fff', 0, 0, S, S);
  const text = (a: number, b: number, w: number, h: number, lh: number) => { for (let y = 0; y < h - lh; y += lh) { let u = y % (lh * 9) < 1 ? 14 : 0; const end = y % (lh * 9) > lh * 7.5 ? w * (0.3 + 0.5 * rnd()) : w; while (u < end - 6) { const l = Math.min(end - u, 8 + rnd() * 26); box('rgba(52,46,40,.62)', a + u, b + y, l, lh * 0.42); u += l + 6; } } };
  const scene = (a: number, b: number, w: number, h: number, sky: string, low: string, hill: string, sun: string) => { x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); const g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, sky); g.addColorStop(1, low); box(g, a, b, w, h); x.fillStyle = sun; x.beginPath(); x.arc(a + w * 0.64, b + h * 0.4, w * 0.13, 0, 7); x.fill(); for (let k = 0; k < 3; k++) { x.globalAlpha = 0.45 + 0.27 * k; x.fillStyle = hill; x.beginPath(); x.moveTo(a, b + h); for (let i = 0; i <= 24; i++) x.lineTo(a + w * i / 24, b + h * (0.6 + 0.13 * k - 0.09 * Math.sin(i * 0.33 + k * 2.1) - 0.03 * Math.sin(i * 0.9 + k))); x.lineTo(a + w, b + h); x.fill(); } x.restore(); };
  if (kind === 'book') { for (const a of [52, 572]) { text(a, 44, 400, 424, 15); box('rgba(52,46,40,.5)', a + 190, 484, 20, 7); } /* covers in greys: the colour comes from the vertices */ box('#f0f0f0', 0, 527, 362, 497); scene(46, 676, 268, 236, '#ffffff', '#c9c9c9', '#7d7d7d', '#ffffff'); for (const [y, w] of [[566, 210], [598, 150]]) box('#fff', 180 - w / 2, y, w, 17); box('#cfcfcf', 130, 952, 100, 10); box('#efefef', 368, 527, 362, 497); for (let i = 0; i < 7; i++) box('#d2d2d2', 416, 610 + i * 24, i === 6 ? 130 : 262, 8); }
  else { scene(0, 0, 512, 300, '#7fb1d6', '#f3d9b0', '#4d6b4a', '#fff3cf'); box('#2a2d33', 34, 326, 270, 22); text(34, 366, 208, 130, 12); text(270, 366, 208, 130, 12); box('#b8452f', 546, 36, 250, 26); text(546, 86, 208, 400, 12); text(782, 86, 208, 170, 12); scene(782, 272, 208, 206, '#e7b9a0', '#f6e6cf', '#8a4a3c', '#fff'); scene(0, 527, 362, 497, '#4f8fb8', '#f2c98e', '#24483f', '#fff1c4'); box('#fff', 26, 552, 230, 46); for (let i = 0; i < 3; i++) box('#fff', 26, 868 + i * 34, 150 - i * 26, 13); scene(368, 527, 362, 497, '#e9d2c2', '#f8efe2', '#b06a4c', '#fff'); box('#3a3d44', 408, 960, 150, 16); }
  const map = shared(new THREE.CanvasTexture(c)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const m = pageM[kind] = shared(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: kind === 'book' ? 0.82 : 0.42 })); m.name = 'pages-' + kind; return m;
}
const quiet = (m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; m.userData.noBatch = true; m.raycast = () => { }; return m; };
export function thingMesh(kind: Thing, seed: number): THREE.Mesh {
  const v = Math.floor(hash(seed * 3.3 + 5) * 420); let m: THREE.Mesh; if (kind === 'book' || kind === 'magazine') m = new THREE.Mesh(bookGeo(kind, v % (kind === 'book' ? 21 : 3)), pages(kind));
  else { cupM ??= shared(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide })); m = new THREE.Mesh(cupGeo(kind, v % (kind === 'mug' ? 6 : kind === 'paper' ? 4 : 15)), cupM); if (kind === 'glass') { glassM ??= shared(new THREE.MeshStandardMaterial({ color: 0xe6f1f0, transparent: true, opacity: 0.26, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })); const g = quiet(new THREE.Mesh(glassGeo(), glassM)); g.castShadow = false; m.add(g); } }
  m.name = kind; m.userData.leaf = v; return quiet(m);
}
/** one unseen glass and phone per scene, there from the start: nothing has to compile when the first of them turns up in the middle of play. False while the person is not in a scene yet */
const ready = new WeakSet<THREE.Object3D>();
export function readyThings(o: THREE.Object3D) { while (o.parent) o = o.parent; if (!(o as THREE.Scene).isScene) return false; if (!ready.has(o)) { ready.add(o); const g = new THREE.Group(); g.visible = false; g.name = 'things-ready'; g.add(thingMesh('glass', 1)); for (const use of ['text', 'phone', 'photograph'] as const) { const m = phoneMesh(); dressPhone(m, use); g.add(m); } o.add(g); } return true; }
// ---------- hands
/** a cup in the right hand: upright between thumb and fingers, its side against the palm. Metres, attach frame */
export function seatCup(rig: Rig, kind: 'mug' | 'paper' | 'glass', scale: number, out: THREE.Object3D) { const c = handScale(rig.sex, rig.child); out.position.set((0.026 - 0.0172 * c) * scale - CUPS[kind].r, 0.004 * scale, -0.014 * scale * c); out.quaternion.identity(); }
/** the middle of the lips in authored head space: where puckering them moves the skin most */
const mouths = new WeakMap<THREE.BufferGeometry, V3>();
export function mouthOf(rig: Rig, g: THREE.BufferGeometry, headScale: number): V3 {
  let at = mouths.get(g); if (!at) { const P = g.attributes.position, M = g.morphAttributes.position?.[3]; let y = 0, n = 0, z = 0; if (M) for (let i = 0; i < P.count; i++) { const w = M.getX(i) ** 2 + M.getY(i) ** 2 + M.getZ(i) ** 2; y += P.getY(i) * w; n += w; } if (n > 0) { y /= n; z = 9; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.009 && Math.abs(P.getY(i) - y) < 0.006) z = Math.min(z, P.getZ(i)); } else { y = rig.bind[HEAD][1] - 0.01; z = rig.bind[HEAD][2] - 0.1; } mouths.set(g, at = [0, y, z]); }
  const b = rig.bind[HEAD]; return [0, (at[1] - b[1]) * headScale + HEAD_REF.y, (at[2] - b[2]) * headScale + HEAD_REF.z];
}
export interface Sip { p: V3; f: V3; n: V3 }
/** the right hand with the rim of the cup on the lower lip, authored head space: the cup leans towards the face, the hand comes from the front and the right */
export function sip(kind: 'mug' | 'paper' | 'glass', scale: number, cup: THREE.Vector3, mouth: V3): Sip {
  const lean = kind === 'mug' ? 0.62 : 0.7, C = CUPS[kind], u = vec([0.04, Math.cos(lean), Math.sin(lean)]).normalize(), n = vec([-0.62, 0, 0.72]); n.addScaledVector(u, -n.dot(u)).normalize(); const f = new THREE.Vector3().crossVectors(n, u), d = vec([0, 0, 1]); d.addScaledVector(u, -d.dot(u)).normalize();
  const G = vec(mouth).add(vec([0, -0.004, -0.001])).addScaledVector(d, -(C.rim - 0.002) / scale); G.addScaledVector(u, -(cup.y + C.top) / scale).addScaledVector(n, cup.x / scale).addScaledVector(f, cup.z / scale); G.addScaledVector(f, -0.072).addScaledVector(n, -0.026); return { p: G.toArray(), f: f.toArray(), n: n.toArray() };
}
export interface BookHold { /** book in the attach frame of the right hand, metres */ m: THREE.Matrix4; holds: [Hold, Hold] }
/** a thing with what the hands do about it */
export interface Carried { use: 'cup' | 'book'; ob: THREE.Mesh; sip?: Sip; book?: BookHold }
/** both hands under the open book, fingers spread behind the covers, thumbs on the margins; the book follows the chest */
export function holdBook(rig: Rig, kind: 'book' | 'magazine', leaf: number, scale: number): BookHold {
  const { w, h, t, c, a } = leafOf(kind, leaf), k = 1 / scale, big = kind === 'magazine', M = new THREE.Matrix4().makeRotationX(-0.82).setPosition(0, big ? 1.23 : 1.215, big ? -0.345 : -0.33), kn = 0.0885 * new Solver(rig).hand; let off = new THREE.Matrix4();
  const one = (s: 0 | 1): Hold => { const m = s ? 1 : -1, V = (q: V3) => vec([q[0] * m, q[1], q[2]]), H = new THREE.Matrix4().makeRotationY(-m * a), box: Solid[] = [{ c: [m * w / 2, 0, (t * 0.9 - c) / 2], h: [w / 2, h / 2, (t * 0.9 + c) / 2] }]; const f = V([-0.5, 0.86, 0]).normalize(), n = V([-0.24, 0, 0.97]); n.addScaledVector(f, -n.dot(f)).normalize(); const x = Math.max(0.6 * w, w - 0.062), p = V([x, -h / 2 + 0.05, -c - 0.006]).multiplyScalar(k).addScaledVector(f, -kn); const G = new Grasper(rig, s, box, k); G.seat(p, f, n, vec([0, 0, -1])); G.close(1, [0.8, 0.9, 0.5], 0.1, 0.16).reach(0, V([Math.min(w - 0.014, x + 0.034), -h / 2 + 0.046, t * 0.9 + 0.0095]).multiplyScalar(k)); const T = new THREE.Matrix4().multiplyMatrices(M, H); if (s) off = new THREE.Matrix4().multiplyMatrices(H, G.grip()).invert(); return { a: G.angles, arm: { p: p.applyMatrix4(T), f: f.transformDirection(T), n: n.transformDirection(T) } }; };
  const right = one(1), left = one(0); return { m: off, holds: [left, right] };
}
