/** People notice a photographer who comes close: they look over for a moment, then go on with what they were doing. Never while the camera is up, so nobody spoils a candid picture. */
import * as THREE from 'three'; import type { Subject } from './types'; import type { Human } from '../kits/human'; import type { Player } from './player';
interface Person { h: Human; look: Human['lookAt']; /** where their own script wants them to look; undefined = it never said */ p: THREE.Vector3 | null | undefined; w: number; on: number; rest: number }
export class Glances {
  private all: Person[] = []; private n = 0; private t = 0; private eye = new THREE.Vector3();
  add(s: Subject) {
    const h = s.root?.userData.human as Human | undefined; if (s.kind !== 'person' || !h || this.all.some(q => q.h === h)) return; const e: Person = { h, look: h.lookAt.bind(h), p: undefined, w: 1, on: 0, rest: 2 + (this.all.length * 7) % 9 }; this.all.push(e);
    h.lookAt = (p, w = 1) => { e.p = p ? (e.p ?? new THREE.Vector3()).copy(p) : null; e.w = w; if (e.on <= 0) e.look(p, w); };
  }
  update(dt: number, P: Player) {
    if ((this.t += dt) < 0.1) return; const T = this.t; this.t = 0; this.eye.copy(P.position); this.eye.y += P.eye - 0.1; const up = P.aiming || P.aimBlend > 0.1;
    for (const e of this.all) {
      if (e.on > 0) { e.on -= T; if (e.on <= 0 || up) { e.on = 0; this.n--; e.look(e.p ?? null, e.w); } else e.look(this.eye, 0.85); continue; } if ((e.rest -= T) > 0 || up || this.n > 1) continue;
      const r = e.h.root, dx = P.position.x - r.position.x, dz = P.position.z - r.position.z, d = Math.hypot(dx, dz); if (d > 2.7 || d < 0.3 || Math.abs(P.position.y - r.position.y) > 1.2 || !r.visible) continue; if (e.p === undefined && !/walk|stroll/.test(e.h.clip)) continue; /* might be told once, at the start, to look somewhere */
      const y = r.rotation.y; if ((-Math.sin(y) * dx - Math.cos(y) * dz) / d < -0.15) continue; /* behind their back */ e.on = 1.1 + (e.h.height * 97 % 1) * 1.1; e.rest = 16 + (e.h.height * 53 % 1) * 14; this.n++;
    }
  }
}
