/** The charcoal grill of the skewer stall: a long worn trough full of glowing coals, with chicken, leek and pepper over it, glazed and burnt at the edges.
 *  Base at y = 0, x along the trough, the end you hold at +z. */
import type * as THREE from 'three'; import { Rng } from '../../core/rng';
import { at, blob, bowl, Builder, drops, F, fbm, L, liquid, orient, paint, PI, PM, ramp, rbox, rod, sheet, skewer, vary, type V3 } from '../../kits/props/food-kit';
/** colour of burning coal, 0 = dead, 1 = white hot; the material multiplies it into light */
const glow = (n: number): V3 => ramp([[0, 0x0b0807], [.3, 0x2a0a04], [.5, 0xa82402], [.7, 0xf25a06], [.88, 0xff8e1c], [1, 0xffc050]], n);
const H = .112, D = .3;
export function trough(W = 1.7): THREE.Group {
  const b = new Builder(), iron = PM.castiron(0x35302c, { w: .9, r: .5 }), burnt = PM.castiron(0x2a211c, { w: 1, r: .7 });
  for (const s of [-1, 1]) { b.add(rbox(W, H, .008, .002, 1), iron, at(0, H / 2, s * D / 2)); b.add(rbox(W + .03, .007, .034, .002, 1), burnt, at(0, H, s * (D / 2 + .008))); b.add(rbox(.008, H, D, .002, 1), iron, at(s * W / 2, H / 2, 0)); b.add(rod([s * (W / 2 + .03), H * .62, -.06], [s * (W / 2 + .03), H * .62, .06], .006, 8), PM.steel(0x8e8a84)); for (const z of [-.06, .06]) b.add(rod([s * W / 2, H * .62, z], [s * (W / 2 + .03), H * .62, z], .0045, 6), PM.steel(0x8e8a84)); }
  for (const z of [-.112, .112]) b.add(rbox(W - .01, .012, .012, .002, 1), burnt, at(0, H + .006, z));
  return b.build('ember-trough', { allGloss: true }); }
export function coals(r: Rng, W = 1.7): THREE.Group { const b = new Builder();
  // the bed: light comes from between and under the pieces, their tops go grey
  b.add(paint(orient(sheet((u, v) => { const x = (u - .5) * (W - .02), z = (v - .5) * (D - .02); return [x, .034 + fbm(x * 30, z * 30, 1, 2) * .014, z]; }, 100, 16, { side: 1 })), (x, _y, z) => glow(.52 + fbm(x * 26, z * 26, 4, 3) * 1.1 - Math.pow(Math.abs(z) / (D / 2), 4) * .5)), { c: 0xffffff, r: .95, l: L.CONCRETE, s: 3, e: .42 });
  for (let k = 0; k < 170; k++) { const x = r.range(-W / 2 + .025, W / 2 - .025), z = r.range(-.122, .122), q = r.range(.011, .024), hot = .5 + fbm(x * 5, z * 6, 7, 2) * .9 + r.range(-.25, .2), S: V3 = [r.range(.8, 1.5), r.range(.6, .95), r.range(.8, 1.3)], y = .048 + r.range(-.006, .014), s = k * 1.7;
    if (r.chance(.2)) b.add(blob(q, 7, .5, 2.4, k, S), { c: vary(0x4e4844, .14, r), r: .98, l: L.CONCRETE, s: 4 }, at(x, y, z, r.range(0, 3), r.range(0, 6)));
    else b.add(paint(blob(q, 11, .55, 2.4, k, S), (X, Y, Z, ny) => glow(hot + fbm(X * 90 + s, Y * 90, Z * 90, 3) * .9 - Math.max(0, ny) * .34)), { c: 0xffffff, r: .95, l: L.CONCRETE, s: 4, e: .4 }, at(x, y, z)); }
  return b.build('coals', { allGloss: true }); }
/** one of the nine skewers that lie in batches over the coals */
export function yakitori(kind: 0 | 1 | 2, v: number): THREE.Group { const b = new Builder(), r = new Rng('yakitori' + kind + v); skewer(b, r, at(0, 0, 0), kind, .5 + v * .16, 13); return b.build('yakitori', { allGloss: true }); }
/** where they lie: batches of the same kind side by side, as a cook works */
export const batches = (r: Rng, W = 1.7) => { const kinds = [0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 0, 0, 0, 1, 1, 1, 2, 2, 0, 0], n = Math.floor(W / .076); return Array.from({ length: n }, (_, k) => ({ kind: kinds[k % kinds.length] as 0 | 1 | 2, v: k % 3, x: (k - (n - 1) / 2) * .076 + r.range(-.007, .007), y: H + .021, z: r.range(-.012, .012), yaw: r.range(-.08, .08) })).filter((_, k) => k !== 9 && k !== 15); };
/** the pot of glaze and its brush, with what ran down the outside */
export function glazePot(r: Rng): THREE.Group { const b = new Builder(); b.in(at(0, 0, 0), q => { const f = bowl(q, .062, .1, F.stone(0x3a2a22, { cc: .7, r: .35 }), undefined, .82), sauce = F.sauce(0x2c1006, { cc: 1, r: .1 }); liquid(q, f(.082), .082, sauce, .0005); for (let k = 0; k < 7; k++) { const a = r.range(0, PI * 2), l = r.range(.012, .05); q.add(blob(.006, 9, .25, 2, k, [.8, l / .012, .35]), sauce, at(Math.sin(a) * .0605, .098 - l * .5, Math.cos(a) * .0605, 0, a, 0)); } q.add(rod([-.012, .07, .01], [.07, .2, -.03], .0055, 9), PM.varnish(0x9a7448)); q.add(blob(.016, 10, .2, 3, 5, [.8, 1.5, .8]), F.sauce(0x3a1608, { l: L.CHAR, n: 1 }), at(-.012, .075, .01)); drops(q, r, 12, () => [r.range(-.09, .09), .0008, r.range(-.1, .1)], [.002, .006], sauce, .25); });
  return b.build('glaze-pot', { allGloss: true });
}
