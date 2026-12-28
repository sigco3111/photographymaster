/** Standing water: where it lies, and which lights of the street are really seen in it from where the camera is. */
import * as THREE from 'three'; import type { Colliders } from '../../core/colliders'; import { KERB, ss, V } from './util';
export interface Puddle { id: string; label: string; x: number; z: number; rx: number; rz: number; y: number }
export const PUDDLES: Puddle[] = [
  { id: 'puddle', label: 'Puddle in the plaza', x: -51.2, z: 17, rx: 3.5, rz: 2.3, y: KERB },
  { id: 'puddle-corner', label: 'Puddle on the corner', x: 9.6, z: 11.2, rx: 1.7, rz: 2.1, y: KERB },
  { id: 'puddle-alley', label: 'Puddle in the alley', x: -21.6, z: 28.4, rx: 2.7, rz: 1.35, y: KERB },
  { id: 'puddle-bar', label: 'Puddle by the bar', x: -9.4, z: 37.4, rx: 1.5, rz: 2.4, y: KERB },
];
export const PUDDLE = PUDDLES[0];
/** something that shines, and how much one sees of it in water: 1 for a neon sign, less for a lamp or a bulb */ export interface Glow { p: THREE.Vector3; k: number }
const c = V(), g = V(), n = V();
/** 0..1: how much light hangs upside down in this puddle, in this frame. The same geometry the renderer uses: the eye looks at the light below the ground */
export function mirrored(cam: THREE.PerspectiveCamera, q: Puddle, glows: Glow[], col: Colliders): number {
  c.setFromMatrixPosition(cam.matrixWorld); const e = c.y - q.y; if (e < .05 || Math.hypot(c.x - q.x, c.z - q.z) > 24) return 0; let sum = 0;
  for (const s of glows) { const h = s.p.y - q.y; if (h <= .1) continue; const t = e / (e + h); g.set(c.x + (s.p.x - c.x) * t, q.y, c.z + (s.p.z - c.z) * t); if (Math.hypot((g.x - q.x) / q.rx, (g.z - q.z) / q.rz) > .95) continue;
    n.copy(g).project(cam); if (n.z > 1 || Math.abs(n.x) > .97 || Math.abs(n.y) > .97) continue; const steep = e / Math.max(.01, c.distanceTo(g)); const far = Math.hypot(s.p.x - g.x, s.p.z - g.z);
    if (col.segment(g.x, g.y + .1, g.z, s.p.x, s.p.y, s.p.z)) continue; sum += s.k * (1 - ss(.6, .92, steep)) * (1 - ss(60, 95, far)); if (sum > 4) break; }
  return 1 - Math.exp(-1.1 * sum);
}
