/** Visibility: the square and its three side streets only see each other through the street mouths, so whole streets can be skipped. Also limits who casts shadows. */
import * as THREE from 'three';
export type Zone = 'square' | 'east' | 'west' | 'south' | 'always';
const PORTAL = { east: [1, 41, -1.2, 13.2], west: [1, -41, -19.2, -6.8], south: [0, 41, -21.2, -6.8] } as const;
export const zoneOf = (x: number, z: number): Zone => (x > 41 ? 'east' : x < -41 ? 'west' : z > 41 ? 'south' : 'square');
/** can something at (cx,cz) with radius r be seen from (px,pz) through this street mouth? */
function through(p: readonly [number, number, number, number], px: number, pz: number, cx: number, cz: number, rx: number, rz: number) {
  const a = p[0] ? px : pz, b = p[0] ? pz : px, u = p[0] ? cx : cz, w = p[0] ? cz : cx, d = p[1] - a, ru = p[0] ? rx : rz, rw = p[0] ? rz : rx; if (Math.abs(d) < 2.5) return true; const k = (u - a) / d, kr = ru / Math.abs(d); let lo = 1e9, hi = -1e9;
  for (const q of [Math.max(1, k - kr), Math.max(1, k + kr)]) for (const e of [p[2], p[3]]) { const v = b + (e - b) * q; lo = Math.min(lo, v); hi = Math.max(hi, v); } return w + rw > lo && w - rw < hi;
}
export function sees(cam: THREE.Vector3, zone: Zone, x: number, z: number, rx: number, rz = rx) { if (zone === 'always') return true; const c = zoneOf(cam.x, cam.z); if (c === zone) return true; if (zone !== 'square' && !through(PORTAL[zone as 'east'], cam.x, cam.z, x, z, rx, rz)) return false; return c === 'square' || through(PORTAL[c as 'east'], cam.x, cam.z, x, z, rx, rz); }
export class Cull {
  private list: { o: THREE.Object3D; m: THREE.Mesh | null; c: THREE.Vector3; r: number; h: THREE.Vector3; zone: Zone; cast: boolean; far: number }[] = []; private n = 0;
  add(o: THREE.Object3D, zone: Zone, far = 1e9) { const b = new THREE.Box3().setFromObject(o), s = b.getBoundingSphere(new THREE.Sphere()); const m = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh) : null; this.list.push({ o, m, c: s.center, r: s.radius, h: b.getSize(new THREE.Vector3()).multiplyScalar(0.5), zone, cast: !!m?.castShadow, far }); }
  addAll(g: THREE.Object3D, zone: Zone) { for (const c of g.children) this.add(c, zone); }
  update(cam: THREE.Vector3, force = false) { if (!force && this.n++ % 5) return; for (const e of this.list) { const d = Math.hypot(e.c.x - cam.x, e.c.z - cam.z) - e.r; e.o.visible = d < e.far && sees(cam, e.zone, e.c.x, e.c.z, e.h.x, e.h.z); if (e.m && e.cast) e.m.castShadow = d < 42; } }
}
