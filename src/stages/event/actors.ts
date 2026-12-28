/** People on rails: every pose is a function of the time in the running round, so the planner can jump to any point of the programme. */
import * as THREE from 'three'; import { autoLod, CLIPS, createHuman, moveFor, setLodCamera, type ClipName, type Expression, type Human, type HumanOpts } from '../../kits/human'; import { ground } from './world';
export interface Key { t: number; x?: number; z?: number; /** facing when standing */ yaw?: number; clip?: ClipName; /** clip used to walk to the next key */ go?: ClipName; phase?: number; speed?: number; ex?: Expression; w?: number; look?: (() => THREE.Vector3 | null) | null; lift?: number; hide?: boolean }
type Full = Required<Omit<Key, 'look' | 'phase' | 'ex' | 'w'>> & Pick<Key, 'look' | 'phase' | 'ex' | 'w'>;
const v = new THREE.Vector3(); const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class Track {
  keys: Full[] = []; i = -1; x = 0; z = 0; yaw = 0; vel = new THREE.Vector3(); static n = 0; private mode = ''; private y = 0; /** which of two ways to stand */ v = Track.n++;
  constructor(public h: Human, keys: Key[], public loop: number) { let p: Full = { t: 0, x: 0, z: 0, yaw: 0, clip: 'idle', go: 'walk', speed: 1, lift: 0, hide: false }; for (const k of keys) { p = { ...p, phase: undefined, ...k } as Full; this.keys.push(p); } }
  update(lt: number, dt: number, snap = false) {
    const K = this.keys, n = K.length, h = this.h; let i = 0; while (i < n - 1 && K[i + 1].t <= lt) i++; const a = K[i], b = K[(i + 1) % n], T = (i + 1 < n ? b.t : this.loop + b.t) - a.t; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), walk = d > 0.12 && T > 0.01 && T < 60 && !b.hide && !a.hide; const f = walk ? Math.min(1, (lt - a.t) / T) : 0; this.x = a.x + dx * f; this.z = a.z + dz * f; const sp = walk ? d / T : 0; this.vel.set(walk ? dx / T : 0, 0, walk ? dz / T : 0);
    // small steps (stepping in for a kiss, getting up) are glides, not walks
    const real = walk && sp > 0.3; const want = real ? Math.atan2(-dx, -dz) : a.yaw; const e = turn(want - this.yaw); this.yaw = snap ? want : this.yaw + e * (1 - Math.exp(-dt * 5)); const y = ground(this.x, this.z) + (a.lift + (b.lift - a.lift) * f); this.y = snap ? y : this.y + (y - this.y) * Math.min(1, dt * 9);
    if (i !== this.i || snap) { this.i = i; const c = real ? a.go : moveFor(a.clip, h.sex, this.v) ?? a.clip, m = c + real + sp.toFixed(2); if (m !== this.mode || a.phase !== undefined || snap) { this.mode = m; const s = real ? sp / ((CLIPS[c].v ?? 1.35) * h.height / 1.75) : a.speed; h.setClip(c, { fade: snap ? 0 : 0.4, speed: s, phase: a.phase }); } h.setExpression(a.ex ?? 'neutral', a.w ?? 0.8); }
    h.lookAt(a.look?.() ?? null); h.root.visible = !a.hide; h.root.position.set(this.x, this.y, this.z); h.root.rotation.y = this.yaw;
  }
}
/** a person with the kit's distance LOD: one draw when far, the full model through a long lens */
export function makePerson(o: HumanOpts): Human { const h = createHuman(o); return autoLod(h, { near: (o.lod ?? 'hero') === 'hero' ? 13 : 9, far: 40 }); }
/** Steps skeletons less often far away and leaves out people behind the camera. */
export class Cast {
  private list: { h: Human; acc: number; n: number; inner: THREE.Object3D; range: number }[] = []; private k = 0; private fwd = new THREE.Vector3();
  add(h: Human, range = 90) { this.list.push({ h, acc: 0, n: this.list.length % 6, inner: h.root.children[0], range }); return h; }
  update(dt: number, cam: THREE.PerspectiveCamera, snap: boolean) {
    this.k++; setLodCamera(cam.position, cam.fov); cam.getWorldDirection(this.fwd); const c = cam.position, tan = Math.tan(cam.fov * 0.00873), zoom = tan / 0.6, cone = Math.cos(Math.min(1.5, Math.atan(tan * 2) + 0.06));
    for (const e of this.list) { const r = e.h.root; e.acc += dt; if (!r.visible) continue; v.copy(r.position).sub(c); v.y = 0; const d = v.length(), q = d * Math.min(1, zoom), out = d > 3 && v.dot(this.fwd) / d < cone - 1.6 / d, gone = (out && d > 12) || d > e.range; e.inner.visible = !gone;
      const every = snap ? 1 : gone ? 10 : out ? 5 : q < 24 ? 1 : q < 44 ? 2 : 4; if ((this.k + e.n) % every) continue; e.h.update(Math.min(e.acc, 0.25)); e.acc = 0; } }
  dispose() { for (const e of this.list) { e.h.root.traverse(o => (o as THREE.Mesh).geometry?.dispose()); e.h.dispose(); } this.list = []; }
}
/** keeps an object in somebody's hand, oriented by the body */
export interface Held { o: THREE.Object3D; h: Human; side: 'left' | 'right'; off: THREE.Vector3; rot: THREE.Euler; on: () => boolean }
const q = new THREE.Quaternion(), qh = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export function hold(l: Held) { l.o.visible = l.on() && l.h.root.visible; if (!l.o.visible) return; l.h.handWorld(l.side, l.o.position); q.setFromAxisAngle(UP, l.h.root.rotation.y); l.o.quaternion.copy(q).multiply(qh.setFromEuler(l.rot)); l.o.position.add(v.copy(l.off).applyQuaternion(l.o.quaternion)); }
