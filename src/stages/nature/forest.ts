/** The woods on the slopes round the lake: stands with tall hearts and ragged young edges, glades, gullies left bare. One draw call. */
import * as THREE from 'three'; import type { Terrain } from '../../kits/terrain'; import { Rng } from '../../core/rng'; import { cliffS, cover, fbm, INNER, lakeD, lerp, sstep, streamEdge, trailD } from './map'; import { atlas, createFarTrees, type Far } from './impostor';
/** r and depth of the belt that is planted, and the spacing of the stand near and far */
export function plantForest(renderer: THREE.WebGLRenderer, T: Terrain, F: Terrain, rock: { spots: { x: number; y: number; z: number; s: number }[]; rim: { x: number; z: number; s: number; keep: boolean }[] }, valley: Far[] = []) {
  const A = atlas(); if (!A) return null; const rng = new Rng('larkspur-woods'), tr: Far[] = [];
  const inn = (x: number, z: number) => Math.abs(x - INNER.cx) < INNER.size / 2 - 5 && Math.abs(z - INNER.cz) < INNER.size / 2 - 5;
  const put = (x: number, z: number, near: boolean) => { const L = near ? T : F, y = L.heightAt(x, z), s = L.slopeAt(x, z); if (y > 96 || y < 0.7 || s > 0.46) return; if (near && (lakeD(x, z) < 1.1 || cliffS(x, z) > -3 && x < -30 || trailD(x, z) < 43 || streamEdge(x, z) < 6 || x < -30)) return;
    const c = cover(x, z, y); if (c < 0.12 || rng.next() > c * 1.25) return; const heart = sstep(0.15, 0.95, c), bush = rng.chance(0.16), size = lerp(0.34, 1.12, heart) * (bush ? rng.range(0.3, 0.55) : rng.range(0.72, 1.28)) * (1 - 0.42 * sstep(46, 92, y));
    const w = fbm(x * 0.017, z * 0.017, 2, 33), broad = w > 0.2 && y < 34 && rng.chance(0.55), larch = !broad && w < -0.16 && rng.chance(0.4), dead = !broad && rng.chance(0.012); const g = rng.range(0.72, 1.16) * lerp(0.66, 1.18, sstep(-0.14, 0.16, fbm(x * 0.0085 + 4, z * 0.0085, 2, 57))); /* light lies on the woods in patches */ const cool = fbm(x * 0.03, z * 0.03, 2, 71);
    tr.push({ x, y: y - 0.35, z, kind: broad ? 4 : rng.chance(0.1) ? 3 : rng.int(0, 2), scale: size * (broad ? 0.95 : 1.06), yaw: rng.range(0, 3.14), always: true, wide: rng.range(0.72, 1.18), tint: g, rgb: dead ? [1.5, 1.2, 1.15] : broad ? [1.12, 1.02, 0.62] : larch ? [1.5, 1.34, 0.72] : [0.86 + cool * 0.5, 0.98, 0.98 - cool * 0.7] }); };
  // the hill opposite and what continues it: seen all day, so it stands closest
  for (let z = -240; z < -104; z += 3.5) for (let x = -36; x < 164; x += 3.5) { const X = x + rng.range(-1.7, 1.7), Z = z + rng.range(-1.7, 1.7); if (inn(X, Z)) put(X, Z, true); }
  for (let z = -100; z < 60; z += 4.4) for (let x = 92; x < 164; x += 4.4) { const X = x + rng.range(-2, 2), Z = z + rng.range(-2, 2); if (inn(X, Z)) put(X, Z, true); }
  // shoulders behind it, thinner with distance: a stand far away is a texture, not a set of trees
  for (let k = 0; k < 24000 && tr.length < 7200; k++) { const a = rng.range(-2.5, 2.35), r = 196 + 400 * rng.next() ** 1.35, x = Math.sin(a) * r, z = -40 - Math.cos(a) * r; if (inn(x, z)) continue; put(x, z, false); }
  // the cliff: dwarfs on its ledges, a broken fringe along the rim
  for (const q of rock.spots) tr.push({ x: q.x, y: q.y, z: q.z, kind: rng.int(0, 2), scale: q.s, yaw: rng.range(0, 3), always: true, wide: rng.range(0.9, 1.5), tint: rng.range(0.8, 1.1), rgb: [1, 1, 0.8] }); for (const q of rock.rim) if (q.keep && trailD(q.x, q.z) > 14) tr.push({ x: q.x, y: T.heightAt(q.x, q.z) - 0.2, z: q.z, kind: rng.int(0, 2), scale: q.s, yaw: rng.range(0, 3), always: true, wide: rng.range(0.75, 1.2), tint: rng.range(0.75, 1.05), rgb: [0.95, 1, 0.9] });
  tr.push(...valley); const f = createFarTrees(renderer, A, tr); f.object.name = 'woods'; return { ...f, count: tr.length };
}
