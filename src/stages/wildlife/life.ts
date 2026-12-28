/** Animal bodies, steering, scripted routines and awareness of the photographer. Everything advances through update(dt) only. */
import * as THREE from 'three'; import type { Rng } from '../../core/rng'; import type { StageContext, Subject } from '../../core/types'; import { createAnimal, type Animal, type SpeciesName, type InstancedAnimals } from '../../kits/animals'; import type { World } from './world'; import { P, grassMask, height, waterD } from './map';
export type Clip = 'idle' | 'graze' | 'drink' | 'walk' | 'trot' | 'run' | 'alert' | 'rest' | 'fly' | 'glide' | 'attack' | 'roar' | 'feed' | 'splash' | 'swim' | 'groom';
export interface ClipO { fade?: number; speed?: number; phase?: number; once?: boolean }
export interface Body { species: string; clip: string; height: number; length: number; width: number; speeds: Record<string, number>; play(c: Clip, o?: ClipO): void; put(x: number, y: number, z: number, yaw: number): void; step(dt: number): void; head(o: THREE.Vector3): THREE.Vector3; face(o: THREE.Vector3): THREE.Vector3; bounds(o: THREE.Box3): THREE.Box3; look(p: THREE.Vector3 | null): void; animal?: Animal }
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); export const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);

export function skinned(species: SpeciesName, seed: number, scale: number, w: World, scene: THREE.Scene): Body {
  const a = createAnimal(species, { seed, scale }); scene.add(a.root); a.setGround(w.heightAt); let sh = true; const meshes: THREE.SkinnedMesh[] = []; a.root.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && !o.userData.shell) meshes.push(o as THREE.SkinnedMesh); });
  return { species, animal: a, get clip() { return a.clip; }, height: a.height, length: a.length, width: a.length * 0.3, speeds: a.speeds, play: (c, o) => a.setClip(c, o), put(x, y, z, yaw) { a.root.position.set(x, y, z); a.root.rotation.y = yaw; }, step(dt) { a.update(dt); const d2 = (a.root.position.x - shadowEye.x) ** 2 + (a.root.position.z - shadowEye.z) ** 2, tele = eyeInfo.fov < 32; const near = tele || d2 < 58 * 58; if (near !== sh) { sh = near; meshes.forEach((m, i) => { if (i === 0) m.castShadow = near; else m.visible = near || species === 'lion'; /* a lion without his mane is no lion */ }); } }, head: o => a.headWorld(o), face: o => a.facing(o), bounds: o => a.bounds(o), look: p => a.lookAt(p) };
}
export const shadowEye = new THREE.Vector3(); /** live field of view: distant animals drop fur cards and shadows unless a long lens is looking */ export const eyeInfo = { fov: 60 };
/** head position tables for the instanced herds: [forward, up] as shares of length / height */
const HEAD: Record<string, [number, number]> = { graze: [0.62, 0.14], drink: [0.6, 0.12], idle: [0.5, 1.02], alert: [0.46, 1.12], walk: [0.52, 0.96], trot: [0.52, 1.02], run: [0.56, 0.96], rest: [0.45, 0.75] };
export function instanced(A: InstancedAnimals, i: number, height: number, length: number): Body {
  const it = A.items[i]; const sp: Record<string, number> = {}; for (const k in A.speeds) sp[k] = A.speeds[k] * it.s; const H = height * it.s, L = length * it.s; let yaw = 0;
  return { species: A.species, get clip() { return it.clip; }, height: H, length: L, width: L * 0.3, speeds: sp, play(c, o) { A.play(i, c, o?.fade ?? 0.25); it.rate = o?.speed ?? 1; }, put(x, y, z, r) { it.x = x; it.y = y; it.z = z; it.yaw = yaw = r; }, step() {}, look() {},
    head(o) { const h = HEAD[it.clip] ?? HEAD.idle; return o.set(it.x - Math.sin(yaw) * L * h[0], it.y + H * h[1], it.z - Math.cos(yaw) * L * h[0]); }, face: o => o.set(-Math.sin(yaw), 0, -Math.cos(yaw)),
    bounds(o) { const s = Math.abs(Math.sin(yaw)), c = Math.abs(Math.cos(yaw)), hx = L * (0.5 * s + 0.16 * c), hz = L * (0.5 * c + 0.16 * s); o.min.set(it.x - hx, it.y, it.z - hz); o.max.set(it.x + hx, it.y + H * 1.02, it.z + hz); return o; } };
}

// ---------- scripts: generators that yield seconds or conditions ----------
export type Wait = number | (() => boolean); export type Routine = Generator<Wait, void, void>;
export class Script { private g: Routine | null = null; private w: Wait = 0; constructor(private make: () => Routine) {} restart(make?: () => Routine) { if (make) this.make = make; this.g = null; this.w = 0; } run(once: () => Routine) { this.g = once(); this.w = 0; } update(dt: number) { for (let k = 0; k < 8; k++) { if (typeof this.w === 'number') { this.w -= dt; if (this.w > 0) return; dt = 0; } else if (!this.w()) return; this.g ??= this.make(); const r = this.g.next(); if (r.done) { this.g = null; this.w = 0.1; } else this.w = r.value; } } }

export interface AgentO { id: string; label: string; tags?: string[]; interest: number; /** collider radius, 0 none */ solid?: number; turn?: number; /** may walk into water up to this depth */ wade?: number; act?: (a: Agent) => { name: string; intensity: number } | null }
export class Agent {
  x = 0; z = 0; yaw = 0; v = 0; vx = 0; vz = 0; vy = 0; y = 0; lift: ((x: number, z: number) => number) | null = null; gait: Clip = 'walk'; mul = 1; tx = 0; tz = 0; moving = false; arriveR = 1; wantYaw: number | null = null; dust = 0; hidden = false; held = false; /** clip to use while standing */ still: Clip = 'idle'; stillT = 0; group: Group | null = null; col: { x: number; z: number; r: number; on: boolean } | null = null; private kick = 0; time = 0; lookT: THREE.Vector3 | null = null; private saved: { moving: boolean; still: Clip } | null = null; phase: number;
  constructor(public b: Body, public o: AgentO, public w: World, private rng: Rng, ctx: StageContext) { this.phase = rng.next(); if (o.solid) this.col = ctx.colliders.mover(0, 0, o.solid) as any; }
  at(x: number, z: number, yaw: number, clip: Clip = 'idle') { this.x = x; this.z = z; this.yaw = yaw; this.still = clip; this.b.play(clip, { fade: 0, phase: this.phase }); this.moving = false; this.sync(0); return this; }
  go(x: number, z: number, gait: Clip = 'walk', mul = 1, arriveR = 1) { this.tx = x; this.tz = z; this.gait = gait; this.mul = mul; this.moving = true; this.arriveR = arriveR; this.wantYaw = null; if (!this.held) this.b.play(gait, { fade: 0.4, speed: mul }); return () => !this.moving && !this.held; }
  /** stand and do something, turning towards yaw first */
  do(clip: Clip, yaw?: number, o?: ClipO) { this.moving = false; this.still = clip; this.stillT = 0; this.wantYaw = yaw ?? null; if (!this.held) this.b.play(clip, { fade: 0.5, ...o }); }
  hold(on: boolean) { if (on === this.held) return; this.held = on; if (on) { this.saved = { moving: this.moving, still: this.still }; this.moving = false; this.b.play(this.b.species === 'elephant' || this.b.clip === 'rest' && this.b.species.startsWith('lion') ? (this.b.clip === 'rest' ? 'rest' : 'alert') : 'alert', { fade: 0.3 }); } else if (this.saved) { this.moving = this.saved.moving; this.still = this.saved.still; this.b.play(this.moving ? this.gait : this.still, { fade: 0.6, speed: this.moving ? this.mul : 1 }); this.saved = null; } }
  forget() { this.held = false; this.saved = null; }
  look(p: THREE.Vector3 | null) { this.lookT = p; this.b.look(p); }
  /** now and then a calm animal lifts its eyes to the photographer for a moment, each in its own time; never while something else holds its gaze */ private gl = false;
  glance(eye: THREE.Vector3, near: boolean) { const u = (this.time + this.phase * 31) % (12 + this.phase * 9), on = near && !this.hidden && u < 1.8 + this.phase * 1.8 && (this.b.clip === 'idle' || this.b.clip === 'rest'); if (on === this.gl) return; if (on) { if (this.lookT) return; this.look(eye); } else if (this.lookT === eye) this.look(null); this.gl = on; }
  dist(x: number, z: number) { return Math.hypot(this.x - x, this.z - z); }
  update(dt: number, others: Agent[], blocks: { x: number; z: number; r: number }[]) {
    this.time += dt; this.stillT += dt; let want = 0; if (this.moving) {
      let dx = this.tx - this.x, dz = this.tz - this.z; const d = Math.hypot(dx, dz) || 1e-3; if (d < this.arriveR) { this.moving = false; if (!this.held) { this.b.play(this.still, { fade: 0.5 }); this.stillT = 0; } } else {
        dx /= d; dz /= d; const look = Math.min(d, 5 + this.v); for (const c of blocks) { const ox = c.x - this.x, oz = c.z - this.z, f = ox * dx + oz * dz, R = c.r + this.b.width; if (f < -R || f > look + R) continue; const s = -ox * dz + oz * dx; if (Math.abs(s) < R) { const k = (R - Math.abs(s)) / R * 1.5; dx += (s > 0 ? dz : -dz) * k; dz += (s > 0 ? -dx : dx) * k; } }
        if (this.gait !== 'run') for (const q of others) { if (q === this) continue; const ox = this.x - q.x, oz = this.z - q.z, dd = Math.hypot(ox, oz), R = (this.b.length + q.b.length) * 0.42; if (dd < R && dd > 0.01) { const k = (R - dd) / R * 0.9; dx += ox / dd * k; dz += oz / dd * k; } }
        const e = angle(yawTo(dx, dz) - this.yaw), rate = (this.o.turn ?? 1.6) * (1 + 1.5 / (1 + d)) * (this.gait === 'run' ? 1.5 : 1); this.yaw = angle(this.yaw + Math.max(-rate * dt, Math.min(rate * dt, e * 4 * dt))); want = (this.b.speeds[this.gait] ?? 1) * this.mul * (this.gait === 'walk' ? Math.max(0.5, Math.cos(e * 0.6)) : 1); }
    } else if (this.wantYaw !== null && !this.held) { const e = angle(this.wantYaw - this.yaw); if (Math.abs(e) < 0.04) this.wantYaw = null; else this.yaw = angle(this.yaw + Math.sign(e) * Math.min(Math.abs(e), (this.o.turn ?? 1.6) * 0.55 * dt)); }
    this.v += (want - this.v) * (1 - Math.exp(-dt * (this.gait === 'run' ? 2.6 : 6))); if (this.v < 0.01) this.v = 0; this.vx = -Math.sin(this.yaw) * this.v; this.vz = -Math.cos(this.yaw) * this.v; this.x += this.vx * dt; this.z += this.vz * dt;
    // hooves raise dust when quick, and always on bare ground
    this.dust *= Math.exp(-dt / 3.2); if (this.v > 0.7 && this.y > 0.15) { this.kick += this.v * dt; const st = this.v > 5 ? 0.75 : this.v > 2 ? 1.1 : 2.4; if (this.kick > st) { this.kick = 0; const p = Math.min(2.2, 0.22 + this.v * 0.13) * Math.min(1.5, 0.5 + this.b.height * 0.4); this.w.puffs.dust(this.x + Math.sin(this.yaw) * this.b.length * 0.35, this.y, this.z + Math.cos(this.yaw) * this.b.length * 0.35, p, 0.3); this.dust = Math.min(1, this.dust + (this.v > 2 ? 0.3 : 0.05)); } }
    this.sync(dt);
  }
  sync(dt: number) { this.y = this.lift ? this.lift(this.x, this.z) : this.w.heightAt(this.x, this.z); this.b.put(this.x, this.y, this.z, this.yaw); this.b.step(dt); if (this.col) { this.col.x = this.x; this.col.z = this.z; } }
}

// ---------- awareness ----------
export interface GroupO { id: string; name: string; /** metres at which a walking, upright photographer is noticed */ range: number; /** ethical minimum distance */ keep: number; danger?: boolean; onAlert?: () => void; onFlee?: (from: { x: number; z: number }) => void; onCalm?: () => void }
export class Group {
  fear = 0; state: 'calm' | 'alert' | 'flee' = 'calm'; habit = 1; tooClose = false; private t = 0; private fleeT = 0; dist = 999; caused = false;
  constructor(public o: GroupO, public members: Agent[]) { members.forEach(m => (m.group = this)); }
  /** how close the player may get right now without being noticed */ reach = 0;
  update(dt: number, S: Sense) {
    this.t -= dt; if (this.t <= 0) { this.t = 0.2; let d = 1e9, near = this.members[0]; for (const m of this.members) { if (m.hidden) continue; const q = m.dist(S.x, S.z); if (q < d) { d = q; near = m; } } this.dist = d; this.tooClose = d < this.o.keep && !S.hide;
      const ux = (near.x - S.x) / (d || 1), uz = (near.z - S.z) / (d || 1); const scent = 1 + 0.3 * (ux * S.wx + uz * S.wz); const cover = S.hide ? 0.28 : d < 90 && S.behind(near.x, near.y + near.b.height * 0.7, near.z) ? 0.55 : 1; this.reach = this.o.range * (0.2 + S.noise * 0.95) * scent * cover * this.habit; const k = this.reach / Math.max(1, d); const rise = k > 1.75 ? 1.5 : k > 1 ? 0.35 + (k - 1) * 0.8 : -0.22; this.fear = Math.max(0, Math.min(1.3, this.fear + rise * 0.2)); if (k < 1 && d < this.o.range * 1.4) this.habit = Math.max(0.62, this.habit - 0.2 * 0.012); else if (d > this.o.range * 1.6) this.habit = Math.min(1, this.habit + 0.2 * 0.01); }
    if (this.state === 'flee') { this.fleeT -= dt; if (this.fleeT <= 0 && this.fear < 0.3) { this.state = 'calm'; this.o.onCalm?.(); } }
    else if (this.fear >= 1 && this.o.onFlee) { this.members.forEach(m => { m.look(null); m.forget(); }); this.state = 'flee'; this.fleeT = 9; this.caused = true; this.o.onFlee(S); }
    else if (this.state === 'calm' && this.fear > 0.4) { this.state = 'alert'; this.caused = true; this.members.forEach(m => { if (m.gait !== 'run' || !m.moving) { m.hold(true); m.look(S.eye); } }); this.o.onAlert?.(); }
    else if (this.state === 'alert' && this.fear < 0.15) { this.state = 'calm'; this.members.forEach(m => { m.hold(false); m.look(null); }); this.o.onCalm?.(); }
    if (this.state === 'calm') { this.caused = false; const near = !S.hide && this.dist < this.o.range * 1.5; for (const m of this.members) m.glance(S.eye, near); }
  }
  get calm() { return this.state === 'calm'; }
}
export class Sense { x = 0; z = 0; noise = 0.35; hide = false; eye = new THREE.Vector3(); wx = 0.857; wz = 0.515; constructor(private ctx: StageContext) {} update() { const p = this.ctx.player; this.x = p.position.x; this.z = p.position.z; this.noise = p.noise; this.eye.set(this.x, p.position.y + (p.crouch ? 0.82 : 1.6), this.z); this.hide = Math.abs(this.x - P.hide.x) < 2.5 && Math.abs(this.z - P.hide.z) < 1.35; } behind(x: number, y: number, z: number) { return this.ctx.colliders.segment(this.eye.x, this.eye.y, this.eye.z, x, y, z); } }

// ---------- subjects with live light, height, manners and reflection tags ----------
const h0 = new THREE.Vector3(), d0 = new THREE.Vector3();
export function lightTags(cam: THREE.Vector3, w: World, x: number, y: number, z: number, top: number): string[] {
  const t: string[] = []; const dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz) || 1; const sx = w.sunDir.x, sz = w.sunDir.z, sl = Math.hypot(sx, sz) || 1, c = (dx * sx + dz * sz) / d / sl; if (c > 0.5) t.push('backlit', 'rim'); else t.push('golden', 'sunset', ...(c > -0.45 ? ['side-light'] : [])); if (c > 0.9) t.push('sunward');
  if (Math.abs(cam.y - y) < Math.max(0.32, d * 0.03)) t.push('eye-level'); const sl2 = (top - cam.y) / d; let hor = 0.012; for (const m of [6, 14, 30, 60, 110]) { const px = x + dx / d * m, pz = z + dz / d * m; if (Math.abs(px) > 195 || Math.abs(pz) > 195) break; hor = Math.max(hor, (w.heightAt(px, pz) + 0.3 - cam.y) / (d + m)); } if (sl2 > hor + 0.015) t.push('against-sky'); return t;
}
const bv = new THREE.Vector3(), bu = new THREE.Vector3(), bf = new THREE.Vector3();
/** a flying bird seen mostly by its belly: from almost underneath, or from below and behind */
export function below(cam: THREE.Vector3, p: THREE.Vector3, up: THREE.Vector3, fwd: THREE.Vector3) { bv.copy(cam).sub(p).normalize(); const c = -bv.dot(up), l = fwd.length() || 1; return c > 0.42 || (c > 0.2 && bv.dot(fwd) / l < -0.55); }
/** where the mirror image of a point sits on the pond, if the camera can see it */
export function mirrored(cam: THREE.Vector3, x: number, y: number, z: number, level: number) { const a = cam.y - level, b = y - level; if (a <= 0 || b <= 0) return false; const k = a / (a + b), px = cam.x + (x - cam.x) * k, pz = cam.z + (z - cam.z) * k; if (waterD(px, pz) >= 0.985) return false; /* tall grass on the way hides the water */ const L = Math.hypot(px - cam.x, pz - cam.z); let hid = 0; for (let d = 1.2; d < Math.min(L, 40); d += 0.6) { const f = d / L, gx = cam.x + (px - cam.x) * f, gz = cam.z + (pz - cam.z) * f, g = grassMask(gx, gz); if (g > 0.3 && cam.y + (level - cam.y) * f < height(gx, gz) + g * 0.45 && ++hid > 2) return false; } return true; }
export const NAMES: Record<string, string> = { graze: 'grazing', drink: 'drinking', walk: 'walking', trot: 'trotting', run: 'running', alert: 'alert', rest: 'resting', roar: 'roaring', attack: 'pouncing', feed: 'feeding', splash: 'splashing', swim: 'swimming', groom: 'grooming', idle: 'standing' };
const PEAK: Record<string, number> = { idle: 0.15, graze: 0.32, walk: 0.35, trot: 0.6, run: 0.85, alert: 0.6, rest: 0.25, roar: 1, attack: 1, feed: 0.6, splash: 0.9, drink: 0.72, swim: 0.45, groom: 0.55 };
export const defaultAct = (a: Agent) => { const c = a.b.clip, q = a.b.animal; let k = PEAK[c] ?? 0.2; if (c === 'run' && q) k = 0.7 + 0.3 * Math.abs(Math.sin(q.phase * Math.PI * 2)); if (c === 'splash' && q) k = 0.4 + 0.6 * q.spray; if (c === 'roar' && q) k = q.time > 0.6 && q.time < 2.6 ? 1 : 0.5; return { name: NAMES[c] ?? c, intensity: k }; };
export function subjectOf(a: Agent, cam: THREE.Vector3): Subject {
  const base = [a.b.species, ...(a.o.tags ?? []), 'animal'];
  return { id: a.o.id, label: a.o.label, kind: 'animal', interest: a.o.interest, root: a.b.animal?.root, bounds: o => a.b.bounds(o), focus: o => a.b.head(o), facing: o => a.b.face(o), velocity: o => o.set(a.vx, a.vy, a.vz), visible: () => !a.hidden, action: () => (a.o.act ?? defaultAct)(a),
    get tags() { a.b.head(h0); const t = [...base, ...lightTags(cam, a.w, h0.x, h0.y, h0.z, a.y + a.b.height)]; if (a.dust > 0.22) t.push('dust'); if (a.b.animal && /^(fly|glide)$/.test(a.b.clip)) { const r = a.b.animal.root; r.updateWorldMatrix(true, false); if (below(cam, r.position, bu.setFromMatrixColumn(r.matrixWorld, 1).normalize(), bf.setFromMatrixColumn(r.matrixWorld, 2).normalize().negate())) t.push('from-below'); } if (mirrored(cam, a.x, a.y + a.b.height * 0.75, a.z, 0)) t.push('mirrored'); if (a.group) { if (a.group.caused && a.group.state !== 'calm') t.push('disturbed'); else t.push('relaxed'); if (a.group.tooClose && a.dist(cam.x, cam.z) < a.group.o.keep) t.push('too-close'); } return t; } } as Subject;
}
/** the mirror image itself, so a mission can ask for it inside the frame */
export function mirrorSubject(a: Agent, cam: THREE.Vector3): Subject { return { id: a.o.id + '-mirror', label: 'Reflection', kind: 'object', interest: 0.12, tags: ['reflection', 'mirror', a.b.species], visible: () => !a.hidden && mirrored(cam, a.x, a.y + a.b.height * 0.75, a.z, 0), bounds(o) { a.b.bounds(o); const t = o.max.y, b = o.min.y; o.min.y = -t; o.max.y = Math.min(0, -b); return o; }, focus(o) { a.b.head(o); o.y = -o.y; return o; } }; }
export function fixedSubject(o: { id: string; label: string; kind: Subject['kind']; tags: string[]; interest: number; box: THREE.Box3; focus?: THREE.Vector3 }, w: World, cam: THREE.Vector3): Subject { const f = o.focus ?? o.box.getCenter(new THREE.Vector3()); return { id: o.id, label: o.label, kind: o.kind, interest: o.interest, bounds: b => b.copy(o.box), focus: v => v.copy(f), get tags() { return [...o.tags, ...lightTags(cam, w, f.x, f.y, f.z, o.box.max.y)]; } } as Subject; }
void d0;
