/** Small shared helpers and the street plan. North = -Z. Avenue runs along Z (x=0), cross street along X (z=0). */
import * as THREE from 'three'; import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { signTexture, type SignStyle } from '../../kits/materials';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** half widths: avenue road, cross road, pavement width, building line */
export const AX = 7, CZ = 5, SW = 5, BX = 12, BZ = 10, KERB = .14, WET = .64;
export const N_END = -92, S_END = 92, W_END = -78, E_END = 66;
export const ALLEY = { z0: 26, z1: 31, x0: -38, x1: -12 }, PLAZA = { x0: -64, x1: -38, z0: 10, z1: 40 }, ARC = { x0: 12, x1: 16.6, z0: 22, z1: 58, bay: 4.5, top: 5.9 }, BRIDGE = { z: -36, hw: 1.7, y: 5.4, x: 9.3, sx0: 7.35, sx1: 9.2, z1: -34.3 };
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)); export const lerp = (a: number, b: number, t: number) => a + (b - a) * t; export const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }; export const bell = (x: number, w: number) => Math.exp(-(x * x) / (w * w)); export const angd = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
/** bevelled box mesh; geometry sits centred on x,z with its base at y */
export function box(g: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0, bevel = .012, o: { cast?: boolean; recv?: boolean } = {}) { const b = bevel > 0 && Math.min(w, h, d) > bevel * 2.2 ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new THREE.BoxGeometry(w, h, d); const e = new THREE.Mesh(b, m); e.position.set(x, y + h / 2, z); e.rotation.y = ry; e.castShadow = o.cast ?? true; e.receiveShadow = o.recv ?? true; g.add(e); return e; }
export function cyl(g: THREE.Object3D, m: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 18) { const e = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), m); e.position.set(x, y + h / 2, z); e.castShadow = e.receiveShadow = true; g.add(e); return e; }
export const glow = (c: number, i: number, map?: THREE.Texture) => { const m = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .4, emissive: map ? 0xffffff : c, emissiveIntensity: i }); if (map) m.emissiveMap = map; m.name = 'street-glow'; return m; };
/** lit sign panel, faces -Z at rotation 0 */
export function sign(g: THREE.Object3D, text: string, w: number, h: number, x: number, y: number, z: number, ry: number, i: number, st: SignStyle, frame?: THREE.Material) {
  const k = 512 / Math.max(w, h); const t = signTexture(text, { w: Math.round(w * k * 2), h: Math.round(h * k * 2), ...st }); const e = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(0xffffff, i, t)); e.rotation.y = ry + Math.PI; e.position.set(x - Math.sin(ry) * .07, y, z - Math.cos(ry) * .07); g.add(e); if (frame) { const f = box(g, frame, w + .1, h + .1, .12, x, y - h / 2 - .05, z, ry, .02); f.castShadow = false; } return e; }
let gt: THREE.CanvasTexture | null = null;
/** soft radial falloff used for light pools on the ground */
export function poolTexture() { if (gt) return gt; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 10; i++) { const r = i / 10; const v = Math.round(255 * Math.pow(1 - r * r, 2) / (1 + r * r * 3)); g.addColorStop(r, `rgb(${v},${v},${v})`); } x.fillStyle = g; x.fillRect(0, 0, 128, 128); gt = new THREE.CanvasTexture(c); gt.colorSpace = THREE.SRGBColorSpace; gt.userData.shared = true; return gt; }
