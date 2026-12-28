/** Light budget: every lamp is an anchor; five shadowless point lights and one shadow-casting spot follow whatever the photographer is looking at. What the lamps do to the ground is baked (ground.ts). */
import * as THREE from 'three'; import type { StageContext } from '../../core/types'; import type { LampAnchor } from './world'; import { clamp, V } from './util'; import { createHalos, NONE } from './glow';
export interface KeyZone { p: THREE.Vector3; t: THREE.Vector3; c: number; i: number; angle: number; pen: number; d: number; /** centre and radius in which it is active */ at: THREE.Vector3; r: number }
interface Slot { L: THREE.PointLight; a: LampAnchor | null; k: number }
export function createLights(ctx: StageContext, anchors: LampAnchor[], zones: KeyZone[]) {
  const { scene, player } = ctx; const slots: Slot[] = Array.from({ length: ctx.quality.level === 'low' ? 3 : 5 }, () => { const L = new THREE.PointLight(0xffffff, 0, 10, 1.9); scene.add(L); return { L, a: null, k: 0 }; });
  const spot = new THREE.SpotLight(0xffffff, 0, 14, .7, .5, 1.8); spot.castShadow = ctx.quality.level !== 'low'; spot.shadow.mapSize.setScalar(1024); spot.shadow.bias = -.0006; spot.shadow.normalBias = .02; spot.shadow.camera.near = .3; scene.add(spot, spot.target); let zone: KeyZone | null = null, zk = 0;
  /* all of them, for the baked bounce light (tools/bake-gi.mjs). It takes 96: the shop windows come last, nearest to the crossing first, because their rooms glow by themselves */ const shop = (a: LampAnchor) => a.face === undefined ? 0 : 1 + a.p.x * a.p.x + a.p.z * a.p.z; scene.userData.giLamps = [...zones.map(z => ({ p: z.p, c: z.c, i: z.i, d: z.d, decay: 1.8, t: z.t, angle: z.angle })), ...[...anchors].sort((a, b) => shop(a) - shop(b)).map(a => ({ p: a.p, c: a.c, i: a.i, d: a.d * 1.25, decay: 1.9 }))];
  // every lamp has its halo in the wet air
  { const L = anchors.filter(a => a.pool && a.face === undefined && a.i > 12 && a.k !== .5), hs = createHalos(scene, L.length); L.forEach((a, i) => { const post = a.p.y > 5, wall = !post && a.g !== undefined; hs.set(i, { p: wall ? a.p.clone().add(V(Math.sign(a.p.x) * .55, 0, Math.sign(a.p.z) * .55)) : a.p, dir: NONE, c: new THREE.Color(a.c).multiplyScalar(post ? 7 : 5), r: post ? 2.1 : 1.5, h: .035 }); }); hs.flush(); }
  const eye = V(), fw = V(); let first = true;
  return { spot, update(dt: number) {
    fw.set(player.forward.x, 0, player.forward.z).normalize(); eye.copy(player.position).addScaledVector(fw, player.aiming ? 7 : 5);
    const sc = (a: LampAnchor) => { const dx = a.p.x - eye.x, dz = a.p.z - eye.z, d2 = dx * dx + dz * dz; const bx = a.p.x - player.position.x, bz = a.p.z - player.position.z, bd = Math.hypot(bx, bz); const behind = bd > a.d * .8 && (bx * fw.x + bz * fw.z) / (bd || 1) < .1; const dy = Math.abs(a.p.y - player.position.y - 1.6); return (behind ? .05 : 1) * a.i * (a.k ?? 1) / (d2 + dy * dy * .5 + 14); };
    const best = anchors.map(a => ({ a, s: sc(a) * (slots.some(s => s.a === a) ? 1.3 : 1) })).sort((p, q) => q.s - p.s).slice(0, slots.length).map(x => x.a);
    for (const s of slots) { const keep = s.a && best.includes(s.a); if (keep) s.k = Math.min(1, s.k + dt * 3); else { s.k -= dt * 4; if (s.k <= 0 || !s.a) { const n = best.find(a => !slots.some(o => o.a === a)); s.a = n ?? null; s.k = 0; if (n) { s.L.position.copy(n.p); s.L.color.setHex(n.c); s.L.distance = n.d * 1.25; } } } if (first) s.k = s.a ? 1 : 0; /* a third of each lamp is in the baked light already */ s.L.intensity = s.a ? s.a.i * .66 * clamp(s.k) : 0; }
    if (!first || slots.every(s => s.a)) first = false;
    let z: KeyZone | null = null, zd = 1; for (const q of zones) { const d = Math.hypot(q.at.x - eye.x, q.at.z - eye.z) / q.r; if (d < zd) { zd = d; z = q; } }
    if (z !== zone) { zk -= dt * 4; if (zk <= 0) { zone = z; zk = 0; if (zone) { spot.position.copy(zone.p); spot.target.position.copy(zone.t); spot.target.updateMatrixWorld(); spot.color.setHex(zone.c); spot.angle = zone.angle; spot.penumbra = zone.pen; spot.distance = zone.d; } } } else if (zone) zk = Math.min(1, zk + dt * 2.5); spot.intensity = zone ? zone.i * clamp(zk) : 0;
  } };
}
