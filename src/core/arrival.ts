/** The first seconds in a place: a slow view from above that comes down, turns with the photographer and lands behind them. Any key or click ends it early. */
import * as THREE from 'three'; import type { StageId, StageInstance } from './types';
/** `from` = where it starts, `look` = what it shows first: metres to the right, up and ahead, seen from the spawn point. `fov` = how wide it starts, `s` = seconds, `land` = metres behind and above the walking view from which it comes in */
interface Shot { from: [number, number, number]; look: [number, number, number]; fov?: number; s?: number; land?: [number, number]; /** or a point it has to pass, like `from` */ via?: [number, number, number] }
const SHOTS: Record<StageId, Shot> = {
  street: { from: [9, 12, -12], look: [6, 5, 40], fov: 50 }, sports: { from: [-24, 17, 4], look: [6, 2, 46], fov: 56, via: [6, 1.5, 11] /* backwards past the photographer into the tunnel, under its lintel (3.1 m) */ }, nature: { from: [-7, 13, -14], look: [-5, 20, 90], fov: 48 }, hipster: { from: [-5, 10, -8], look: [2, 4, 45], fov: 50 },
  wildlife: { from: [9, 12, -20], look: [-6, 6, 90], fov: 44 }, reporter: { from: [8, 13, -17], look: [-3, 4, 35], fov: 48 }, food: { from: [0, 8.5, -7], look: [0, 3, 40], fov: 50 }, event: { from: [7, 9, -17], look: [-1, 5, 26], fov: 46 },
};
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * t * (t * (t * 6 - 15) + 10); };
/** only for people who play: tests drive a browser that says so, and go straight to the walking view; &intro in the address asks for it all the same */
export const wantsArrival = (less: boolean) => { const q = new URLSearchParams(location.search); return q.has('intro') || !(less || navigator.webdriver || q.has('mute') || (window as any).__manual); };
export class Arrival {
  /** seconds since the start */ t = 0; done = false; private T: number; private p0 = new THREE.Vector3(); private look = new THREE.Vector3(); private fov0: number; private land: [number, number]; private via: THREE.Vector3 | null = null; private out = -1; private at = { w: 0, r: 0, z: 0 }; private m = new THREE.Matrix4(); private style: HTMLStyleElement;
  constructor(id: StageId, stage: StageInstance) {
    const o = SHOTS[id], sp = stage.spawn, s = Math.sin(sp.yaw), c = Math.cos(sp.yaw), g = stage.groundHeight(sp.x, sp.z); const put = (v: THREE.Vector3, a: number[]) => v.set(sp.x + c * a[0] - s * a[2], g + a[1], sp.z - s * a[0] - c * a[2]); put(this.p0, o.from); put(this.look, o.look); this.fov0 = o.fov ?? 48; this.T = o.s ?? 4.6; this.land = o.land ?? [4.2, 2.1]; if (o.via) this.via = put(new THREE.Vector3(), o.via);
    /* film bars and a clean picture: only the name of the place stays on the screen */ this.style = document.createElement('style'); this.style.textContent = '.cinema .hud>:not(.arrive){opacity:0!important;pointer-events:none!important}.landed .hud>:not(.arrive):not(.vf-black){transition:opacity .7s ease}#gl{transition:clip-path .9s cubic-bezier(.3,0,.2,1)}.cinema #gl{clip-path:inset(8.5vh 0)}#gl{clip-path:inset(0)}'; document.head.append(this.style); document.documentElement.classList.add('cinema');
  }
  /** a key or a click: straight to the photographer, but still as a move and not as a cut */ skip() { if (this.out < 0) { this.out = 0; this.open(); document.querySelector('.hud .arrive')?.classList.remove('on'); /* the name goes with it */ } }
  get leaving() { return this.out >= 0; }
  private opened = false; private open() { if (this.opened) return; this.opened = true; const c = document.documentElement.classList; c.remove('cinema'); c.add('landed'); }
  /** the camera already stands where the walking view wants it; this moves it to where the opening is */
  apply(cam: THREE.PerspectiveCamera, dt: number) {
    if (this.done) return; this.t += dt; const G = cam.position, Q = cam.quaternion, a = this.at, u = Math.min(1, this.t / this.T), d = 0.07 * (2 * u - u * u);
    /* how far along the path, how much of the final direction, how much of the final angle: drifts first, then comes down */ let w = d + 0.93 * ease((u - 0.2) / 0.8), r = ease((u - 0.26) / 0.74), z = ease((u - 0.15) / 0.85), k = u;
    if (this.out >= 0) { /* ended early: the rest of the same path, which is free of walls, in one swoop */ this.out += dt; k = Math.min(1, this.out / 0.6); const s = k * k * (3 - 2 * k); w = a.w + (1 - a.w) * s; r = a.r + (1 - a.r) * s; z = a.z + (1 - a.z) * s; } else { a.w = w; a.r = r; a.z = z; }
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(Q).setY(0).normalize(), P3 = G.clone(), P2 = P3.clone().addScaledVector(back, this.land[0]); P2.y += this.land[1]; if (this.via) P2.copy(this.via); const P1 = this.p0.clone().lerp(P2, 0.42); P1.y = this.p0.y * 0.8 + P2.y * 0.2; const v = 1 - w; cam.position.set(0, 0, 0).addScaledVector(this.p0, v * v * v).addScaledVector(P1, 3 * v * v * w).addScaledVector(P2, 3 * v * w * w).addScaledVector(P3, w * w * w);
    const q = new THREE.Quaternion().setFromRotationMatrix(this.m.lookAt(cam.position, this.look, cam.up)); cam.quaternion.slerpQuaternions(q, Q.clone(), r); cam.fov = this.fov0 + (cam.fov - this.fov0) * z; if (u > 0.8) this.open(); if (k >= 1) this.end();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  end() { if (this.done) return; this.done = true; this.open(); setTimeout(() => { document.documentElement.classList.remove('landed'); this.style.remove(); }, 1000); }
}
