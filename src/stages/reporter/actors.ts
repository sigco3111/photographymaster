/** Small deterministic scripting layer: looping segment timelines for people, hand props that follow, level-of-detail stepping. */
import * as THREE from 'three';
import { autoLod, CLIPS, createHuman, setLodCamera, type ClipName, type Expression, type Human, type HumanOpts } from '../../kits/human';
import { ground } from './world'; import { sees, zoneOf } from './zones';

export interface Seg { /** seconds (ignored for walks) */ d?: number; /** walk through these points */ to?: [number, number][]; v?: number; clip?: ClipName; phase?: number; once?: boolean; yaw?: number; ex?: Expression; look?: () => THREE.Vector3 | null; /** on entering */ go?: () => void; tag?: string }
const v = new THREE.Vector3();
/** plays segments in a loop. `tag`/`local` tell which segment runs and for how long */
export class Script {
  x: number; z: number; yaw: number; i = 0; local = 0; vel = new THREE.Vector3(); lift = 0; private want: number; private segs: (Seg & { T: number; pts?: [number, number][]; cum?: number[] })[] = [];
  constructor(public h: Human, x: number, z: number, yaw: number, segs: Seg[]) {
    this.x = x; this.z = z; this.yaw = this.want = yaw; let px = x, pz = z;
    for (const s of segs) { if (s.to) { const pts: [number, number][] = [[px, pz], ...s.to], cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])); [px, pz] = pts[pts.length - 1]; this.segs.push({ ...s, pts, cum, T: cum[cum.length - 1] / (s.v ?? 1.1) }); } else this.segs.push({ ...s, T: s.d ?? 3 }); }
    this.enter(); this.place(1);
  }
  get seg() { return this.segs[this.i]; } get tag() { return this.segs[this.i].tag ?? ''; } get cycle() { return this.segs.reduce((a, s) => a + s.T, 0); }
  /** fast-forward */ skip(t: number) { for (; t > 0; t -= 0.25) this.step(Math.min(t, 0.25)); this.place(1); this.yaw = this.want; this.h.root.rotation.y = this.yaw; } pad(t: number) { this.segs[this.segs.length - 1].T += t; }
  private enter() { const s = this.seg, h = this.h; if (s.clip || s.to) { const c = s.clip ?? 'walk'; const sp = s.to ? (s.v ?? 1.1) / ((CLIPS[c].v ?? 1.35) * h.height / 1.75) : 1; h.setClip(c, { speed: sp, fade: 0.35, once: s.once, phase: s.phase ?? (s.once ? 0 : undefined) }); } if (s.yaw !== undefined) this.want = s.yaw; if (s.ex) h.setExpression(s.ex); h.lookAt(s.look?.() ?? null); s.go?.(); }
  private step(dt: number) { this.local += dt; while (this.local >= this.seg.T) { const s = this.seg; this.local -= s.T; if (s.pts) { [this.x, this.z] = s.pts[s.pts.length - 1]; } this.i = (this.i + 1) % this.segs.length; this.enter(); }
    const s = this.seg; if (s.pts && s.cum) { const u = this.local * (s.v ?? 1.1); let k = 1; while (k < s.cum.length - 1 && u > s.cum[k]) k++; const a = s.pts[k - 1], b = s.pts[k], f = (u - s.cum[k - 1]) / Math.max(1e-6, s.cum[k] - s.cum[k - 1]); this.x = a[0] + (b[0] - a[0]) * f; this.z = a[1] + (b[1] - a[1]) * f; this.want = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); const q = s.v ?? 1.1, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; this.vel.set((b[0] - a[0]) / l * q, 0, (b[1] - a[1]) / l * q); } else this.vel.set(0, 0, 0); }
  private place(k: number) { let e = this.want - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); this.yaw += e * k; const r = this.h.root; const y = ground(this.x, this.z) + this.lift; r.position.set(this.x, k === 1 ? y : r.position.y + (y - r.position.y) * Math.min(1, k * 2.5), this.z); r.rotation.y = this.yaw; }
  /** moves the body; the skeleton is stepped by Cast */
  update(dt: number) { if (dt <= 0) return; this.step(dt); this.place(1 - Math.exp(-dt * 6)); }
}
/** pads the shorter loop so that two scripts stay in step for ever */ export const sync = (a: Script, b: Script) => { const d = a.cycle - b.cycle; (d > 0 ? b : a).pad(Math.abs(d)); };
/** every person made for this visit; freed by Cast.dispose */
const made = new Set<Human>();
/** createHuman with the kit's distance LOD: full model close by, one merged draw from about 7 m through a normal lens */
export function makePerson(o: HumanOpts): Human { const h = autoLod(createHuman(o), { near: o.suit === 'fire1' || o.scan?.startsWith('fire') ? 38 : o.lod === 'hero' ? 26 : 18, own: 4, far: o.lod === 'hero' ? 46 : 40, scan: true }); made.add(h); return h; }
/** Steps every skeleton, less often when far away. The kit picks the body; this drops people who cannot be seen at all, and the small things they carry. */
export class Cast {
  list: { h: Human; acc: number; n: number; props: { m: THREE.Mesh; small: boolean }[]; kids: THREE.Object3D[]; lod: number; range: number }[] = []; private k = 0; private fwd = new THREE.Vector3();
  add(h: Human, range = 150) { this.list.push({ h, acc: this.list.length * 0.001, n: this.list.length % 6, props: [], kids: [], lod: -1, range }); return h; }
  private entry(h: Human) { const e = this.list.find(q => q.h === h); if (!e) throw new Error('not in the cast'); return e; }
  /** things a person carries. small: only drawn close by; otherwise drawn always but throws a shadow only close by */ extra(h: Human, o: THREE.Object3D, small = true) { const e = this.entry(h); o.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh) { m.castShadow = false; e.props.push({ m, small }); } }); }
  update(dt: number, cam: THREE.PerspectiveCamera) {
    setLodCamera(cam.position, cam.fov); this.k++; cam.getWorldDirection(this.fwd); const c = cam.position, zoom = Math.tan(cam.fov * 0.00873) / 0.6, cone = Math.cos(Math.min(1.5, Math.atan(Math.tan(cam.fov * 0.00873) * 2.0) + 0.06));
    for (const e of this.list) {
      const r = e.h.root; e.acc += dt; if (!r.visible) continue; v.copy(r.position).sub(c); v.y = 0; const d = v.length(), q = d * Math.min(1, zoom), out = d > 3 && v.dot(this.fwd) / d < cone - 1.6 / d; // out of frame: may still throw a shadow into it
      const lod = !sees(c, zoneOf(r.position.x, r.position.z), r.position.x, r.position.z, 1.2) || (out && d > 12) || d > e.range ? 4 : q < 12 ? 0 : q < 24 ? 1 : 2;
      if (lod !== e.lod) { const back = e.lod === 4; e.lod = lod; if (lod === 4) { e.kids = r.children.filter(o => o.visible); for (const o of e.kids) o.visible = false; } else { if (back) { for (const o of e.kids) o.visible = true; e.h.update(Math.min(e.acc, 0.25)); e.acc = 0; } for (const p of e.props) { p.m.visible = !(p.small && lod >= 1); p.m.castShadow = !p.small && lod < 2; } } }
      const every = lod === 4 ? 10 : out ? 5 : q < 26 ? 1 : q < 48 ? 2 : 4; if ((this.k + e.n) % every) continue; e.h.update(Math.min(e.acc, 0.25)); e.acc = 0;
    }
  }
  /** a person's dispose() takes the body out of the scene, so whatever was attached goes back first: the game frees what is in the scene */
  dispose(scene: THREE.Scene) { const left = new THREE.Group(); scene.add(left); for (const h of made) { const loose = h.root.children.slice(1); h.root.children[0].traverse(o => { if (o.name.startsWith('attach-')) loose.push(...o.children); }); for (const o of loose) if (!o.name.startsWith('human-')) left.add(o); h.dispose(); } made.clear(); this.list.length = 0; }
}
/** keeps an object in somebody's hand, oriented by the body */
export interface Held { o: THREE.Object3D; h: Human; side: 'left' | 'right'; off: THREE.Vector3; rot: THREE.Euler; on: boolean }
const q = new THREE.Quaternion(), qh = new THREE.Quaternion();
export function hold(l: Held) { l.o.visible = l.on && l.h.root.visible && l.h.root.children[0].visible; if (!l.o.visible) return; l.h.handWorld(l.side, l.o.position); q.setFromAxisAngle(v.set(0, 1, 0), l.h.root.rotation.y); l.o.quaternion.copy(q).multiply(qh.setFromEuler(l.rot)); l.o.position.add(v.copy(l.off).applyQuaternion(l.o.quaternion)); }
export const bump = (x: number, s: number) => Math.exp(-(x * x) / (s * s));
export const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
