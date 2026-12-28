/** Light. Three.js has no cheap way to light a market with 500 lamps, so the many are baked and the few are real:
 *  - every lamp is baked at load into a small 3D grid over the lane (how much light arrives, and from where), blocked by roofs, counters and shelf walls:
 *    a stall is a lit room open to the lane, not a glow that seeps through its own back. All standard materials read the grid, and the air between shows it as haze.
 *  - four real point lights and one shadow-casting spot follow the photographer for highlights and shadows. */
import * as THREE from 'three'; import type { StageContext } from '../../core/types'; import { CARTS, clamp, DECK, place, REST, STALLS, STUDIO, V } from './plan';
export interface Lamp { p: THREE.Vector3; c: number; /** strength */ i: number; /** softness, m */ s?: number; /** may use a real light */ real?: number; d?: number; day?: boolean; /** live multiplier, for fires */ flick?: () => number }
export interface KeyZone { p: THREE.Vector3; t: THREE.Vector3; c: number; i: number; angle: number; pen: number; d: number; at: THREE.Vector3; r: number; k?: () => number }
const X0 = -13, Z0 = -64, WX = 38, WZ = 132, NX = 95, NZ = 330, NY = 7, DY = 1.2;
const inStudio = (x: number, z: number) => x < REST.split && x > REST.x0 - .5 && z < REST.z1 - .4 && z > REST.z0 - .5, inRest = (x: number, z: number) => x > REST.x0 - .5 && x < REST.x1 + .4 && z < REST.z1 - .3 && z > REST.z0 - .5;
/** what stands in the way of the light: [x0, y0, z0, x1, y1, z1, share that passes] */
function blockers() { const B: number[][] = []; const add = (pl: ReturnType<typeof place>, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t: number) => { const a = pl.p(x0, y0, z0), b = pl.p(x1, y1, z1); B.push([Math.min(a.x, b.x), y0, Math.min(a.z, b.z), Math.max(a.x, b.x), y1, Math.max(a.z, b.z), t]); };
  for (const s of STALLS) { const pl = place(s), h = s.w / 2; add(pl, -h, 0, 1.46, h, 2.62, 1.54, 0); add(pl, -h - .25, 2.78, -1.08, h + .25, 2.9, 1.6, .1); add(pl, -h - .25, 2.44, -1.12, h + .25, 2.72, -1.05, .3); add(pl, -h, 0, -.68, h, .9, .4, 0); for (const q of [-1, 1]) add(pl, q * (h + .04) - .03, 0, .1, q * (h + .04) + .03, 2.5, 1.5, .06); }
  for (const c of CARTS) { const pl = place({ k: 'spice', side: c.side, z: c.z, w: 1.9, name: '', c: 0, c2: 0, fg: '' }); add(pl, -1.2, 2.34, -.86, 1.2, 2.5, .62, .12); add(pl, -.95, .2, -.5, .95, .88, .3, 0); }
  B.push([DECK.x0, DECK.y - .12, DECK.z0, DECK.x1, DECK.y, DECK.z1, 0], [DECK.x0, 6.6, DECK.z0 - .4, DECK.x1 + .9, 6.8, DECK.z1 + .4, 0]); return B; }
export function bakeField(lamps: Lamp[]) {
  const n = NX * NZ * NY, E = new Float32Array(n * 4), D = new Float32Array(n * 4), W = new Float32Array(n), c = new THREE.Color(), cx = WX / NX, cz = WZ / NZ, all = blockers(), rest = new Uint8Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + (i + .5) * cx, z = Z0 + (j + .5) * cz; rest[j * NX + i] = inRest(x, z) ? inStudio(x, z) ? 3 : 1 : 0; }
  const put = (o: number, r: number, g: number, b: number, k: number, ax: number, ay: number, az: number, l: number) => { const q = (r + g + b) * k, m = q / l; E[o * 4] += r * k; E[o * 4 + 1] += g * k; E[o * 4 + 2] += b * k; D[o * 4] += ax * m; D[o * 4 + 1] += ay * m; D[o * 4 + 2] += az * m; W[o] += q; };
  for (const l of lamps) { c.setHex(l.c); const r = c.r * l.i, g = c.g * l.i, b = c.b * l.i, li = inRest(l.p.x, l.p.z), ls = inStudio(l.p.x, l.p.z) || !!l.day, { x: lx, y: ly, z: lz } = l.p, R = li ? 13.8 : clamp(2.8 + 3.3 * Math.sqrt(l.i), 3, 11), i0 = Math.max(0, Math.floor((lx - R - X0) / cx)), i1 = Math.min(NX - 1, Math.ceil((lx + R - X0) / cx)), j0 = Math.max(0, Math.floor((lz - R - Z0) / cz)), j1 = Math.min(NZ - 1, Math.ceil((lz + R - Z0) / cz)), s2 = ((l.s ?? 1.2) * .4) ** 2;
    const near = li ? [] : all.filter(B => B[3] > lx - R && B[0] < lx + R && B[5] > lz - R && B[2] < lz + R && !(lx > B[0] && lx < B[3] && ly > B[1] && ly < B[4] && lz > B[2] && lz < B[5]));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = X0 + (i + .5) * cx, z = Z0 + (j + .5) * cz, ax = lx - x, az = lz - z, h2 = ax * ax + az * az, rm = rest[j * NX + i], ir = rm > 0; if (h2 > R * R) continue;
      if (li || ir) { /* the restaurant keeps one height: walls and ceiling make its light even */ const ay = ly - 1.15; let k = 1 / (h2 + ay * ay * .7 + (l.s ?? 1.2) ** 2) * Math.max(0, 1 - h2 / 190); if (li !== ir) k *= .3; if ((rm === 3) !== ls) k *= .1; const rk = rm === 3 ? .47 : .35; for (let y = 0; y < NY; y++) put((y * NZ + j) * NX + i, r * rk, g * rk, b * rk, k, ax, ay, az, Math.sqrt(h2 + ay * ay + .01)); continue; }
      for (let y = 0; y < NY; y++) { const Y = y * DY + (y ? 0 : .12), ay = ly - Y, d2 = h2 + ay * ay; if (d2 > R * R) continue; const q = 1 - d2 / (R * R); let k = q * q / (d2 + s2);
        for (const B of near) { let t0 = .01, t1 = .99, a = ax, p = x, lo = B[0], hi = B[3]; let hit = true; for (let e = 0; e < 3; e++) { if (e === 1) { a = ay; p = Y; lo = B[1]; hi = B[4]; } else if (e === 2) { a = az; p = z; lo = B[2]; hi = B[5]; } if (a > -1e-5 && a < 1e-5) { if (p < lo || p > hi) { hit = false; break; } } else { let u = (lo - p) / a, v = (hi - p) / a; if (u > v) { const w = u; u = v; v = w; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) { hit = false; break; } } } if (hit) { k *= B[6]; if (!k) break; } }
        if (k > 1e-5) put((y * NZ + j) * NX + i, r, g, b, k, ax, ay, az, Math.sqrt(d2 + .01)); } } }
  for (let o = 0; o < n; o++) { const w = W[o] || 1; E[o * 4 + 3] = D[o * 4 + 3] = 1; D[o * 4] /= w; D[o * 4 + 1] /= w; D[o * 4 + 2] /= w; }
  const half = (a: Float32Array) => { const h = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) h[i] = THREE.DataUtils.toHalfFloat(Math.min(6e4, a[i])); const t = new THREE.Data3DTexture(h, NX, NZ, NY); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
  return { E: half(E), D: half(D) };
}
const PARS = `precision highp sampler3D;\nuniform sampler3D lfE, lfD; uniform vec4 lfR; uniform vec4 lfK;
vec3 lfU( vec3 w ){ return vec3( ( w.xz - lfR.xy ) / lfR.zw, ( w.y / ${DY} + .5 ) / ${NY}. ); }\n`;
/* irradiance from an amount and a mean direction (non-linear L1): one lamp gives a lit side and a dark side, many lamps give soft light */
const MAIN = /* glsl */`#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP )
{ vec3 lW = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition; vec3 lN = ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz; vec3 lU = lfU( lW + lN * .2 );
  if( all( greaterThan( lU.xy, vec2( 0.0 ) ) ) && all( lessThan( lU.xy, vec2( 1.0 ) ) ) ) { vec3 lE = texture( lfE, lU ).rgb, lD = texture( lfD, lU ).xyz; float ll = min( length( lD ), .94 ); vec3 ld = lD / max( length( lD ), 1e-3 );
    lE *= lW.y > 7.6 ? exp( - ( lW.y - 7.6 ) * .7 ) : 1.0; float lq = .5 + .5 * dot( lN, ld ), lp = 1.0 + 2.0 * ll, la0 = ( 1.0 - ll ) / ( 1.0 + ll );
    iblIrradiance += lE * lfK.x * ( la0 + ( 1.0 - la0 ) * ( lp + 1.0 ) * pow( lq, lp ) ) * .25 * PI;
    #if defined( RE_IndirectSpecular )
      { vec3 lV = normalize( cameraPosition - lW ), lH = normalize( lV + ld ); vec3 lR = reflect( - lV, lN ); radiance += lE * lfK.x * .15 * ( la0 + ( 1.0 - la0 ) * ( lp + 1.0 ) * pow( .5 + .5 * dot( lR, ld ), lp ) ); float lr = max( material.roughness, .16 ), la = lr * lr, dn = max( dot( lN, lH ), 0.0 ), lz = dn * dn * ( la * la - 1.0 ) + 1.0; radiance += lE * lfK.y * min( la * la / ( lz * lz ) * .3, 5.0 ) * step( 0.0, dot( lN, ld ) + .2 );
      #ifdef USE_CLEARCOAT
        /* glaze, broth and lacquer mirror the lamps: a long strip parallel to the counter, soft or sharp with the roughness of the coat */
        vec3 cN = ( vec4( geometryClearcoatNormal, 0.0 ) * viewMatrix ).xyz, cR = reflect( - lV, cN ), cS = cR; cS.z -= clamp( cR.z - ld.z, -.42, .42 ); float ca = material.clearcoatRoughness * material.clearcoatRoughness, cw = ca * ca + .004, cd = max( dot( normalize( cS ), ld ), 0.0 );
        clearcoatRadiance += lE * lfK.x * ( .2 * ( la0 + ( 1.0 - la0 ) * ( lp + 1.0 ) * pow( .5 + .5 * dot( cR, ld ), lp ) ) + lfK.w * pow( .004 / cw, .7 ) * smoothstep( .25, .7, ll ) * exp2( ( cd - 1.0 ) * 1.44 / cw ) );
      #endif
      }
    #endif
  } }
#endif`;
/* smoke and steam in the air catch the lamps: four steps along the sight line */
const HAZE = /* glsl */`#include <fog_fragment>
#if defined( USE_FOG ) && defined( FOG_EXP2 )
{ float hd = length( vPmFogRay ); if( hd > 2.5 ) { vec3 hs = vec3( 0.0 ), hr = vPmFogRay * min( 1.0, 44.0 / hd ); for( int i = 0; i < 4; i ++ ) { vec3 hu = lfU( cameraPosition + hr * ( ( float( i ) + .55 ) * .25 ) ); hs += texture( lfE, hu ).rgb * step( abs( hu.x - .5 ), .5 ) * step( abs( hu.y - .5 ), .5 ); } gl_FragColor.rgb += hs * lfK.z * fogDensity * 167.0 * min( hd - 2.5, 40.0 )
  #if defined( USE_ALPHAHASH ) || ! defined( OPAQUE )
   * diffuseColor.a
  #endif
  ; } }
#endif`;
export function installField(scene: THREE.Scene, f: { E: THREE.Texture; D: THREE.Texture }) {
  const u = { lfE: { value: f.E }, lfD: { value: f.D }, lfR: { value: new THREE.Vector4(X0, Z0, WX, WZ) }, /* light, highlights, haze, lamps mirrored in wet things */ lfK: { value: new THREE.Vector4(2.6, 1, .001, 9) } }; const undo: (() => void)[] = [], seen = new Set<THREE.Material>();
  const patch = (m: THREE.Material) => { if (seen.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial || m.userData.noField) return; seen.add(m); const has = (k: string) => Object.prototype.hasOwnProperty.call(m, k), own = has('onBeforeCompile'), ownK = has('customProgramCacheKey'), f0 = m.onBeforeCompile, k0 = m.customProgramCacheKey, key = k0.call(m);
    m.onBeforeCompile = function (s, r) { f0.call(m, s, r); if (!s.fragmentShader.includes('#include <lights_fragment_maps>')) return; Object.assign(s.uniforms, u); s.fragmentShader = PARS + s.fragmentShader.replace('#include <lights_fragment_maps>', MAIN).replace('#include <fog_fragment>', HAZE); }; m.customProgramCacheKey = () => key + '|lantern-field4'; m.needsUpdate = true;
    undo.push(() => { if (own) m.onBeforeCompile = f0; else delete (m as { onBeforeCompile?: unknown }).onBeforeCompile; if (ownK) m.customProgramCacheKey = k0; else delete (m as { customProgramCacheKey?: unknown }).customProgramCacheKey; m.needsUpdate = true; }); };
  const scan = () => scene.traverse(o => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) patch(x); }); scan();
  return { u, scan, dispose() { undo.forEach(q => q()); undo.length = 0; f.E.dispose(); f.D.dispose(); } };
}
interface Slot { L: THREE.PointLight; a: Lamp | null; k: number }
export function createLights(ctx: StageContext, all: Lamp[], zones: KeyZone[]) {
  /* the baked bounce light needs no lamps: the field above already lights every surface */ ctx.scene.userData.giLamps = zones.map(z => ({ p: z.p, c: z.c, i: z.i, d: z.d, decay: 1.7, t: z.t, angle: z.angle }));
  const { scene, player } = ctx, lamps = all.filter(l => l.real), low = ctx.quality.level === 'low'; const slots: Slot[] = Array.from({ length: low ? 3 : 4 }, () => { const L = new THREE.PointLight(0xffffff, 0, 10, 1.9); scene.add(L); return { L, a: null, k: 0 }; });
  const spot = new THREE.SpotLight(0xffffff, 0, 14, .7, .5, 1.7); spot.castShadow = !low; spot.shadow.mapSize.setScalar(1536); spot.shadow.bias = -.0004; spot.shadow.normalBias = .012; spot.shadow.radius = 4; spot.shadow.camera.near = .2; scene.add(spot, spot.target); let zone: KeyZone | null = null, zk = 0, first = 3; const eye = V(), fw = V();
  return { spot, update(dt: number) {
    fw.set(player.forward.x, 0, player.forward.z); if (fw.lengthSq() < .02) fw.set(0, 0, 0); else fw.normalize(); eye.copy(player.position).addScaledVector(fw, player.aiming ? 5 : 4);
    const score = (a: Lamp) => { const bx = a.p.x - player.position.x, bz = a.p.z - player.position.z, bd = Math.hypot(bx, bz), behind = bd > 5 && bx * fw.x + bz * fw.z < 0; const d2 = (a.p.x - eye.x) ** 2 + (a.p.z - eye.z) ** 2; if (inRest(a.p.x, a.p.z) !== inRest(player.position.x, player.position.z) && bd > 6) return .01 * a.real! / (d2 + 9); return (behind ? .1 : 1) * a.real! / (d2 + 9); };
    const best = lamps.map(a => ({ a, s: score(a) * (slots.some(s => s.a === a) ? 1.35 : 1) })).sort((p, q) => q.s - p.s).slice(0, slots.length).map(x => x.a);
    for (const s of slots) { if (s.a && best.includes(s.a)) s.k = Math.min(1, s.k + dt * 2.5); else { s.k -= dt * 3; if (s.k <= 0 || !s.a) { const n = best.find(a => !slots.some(o => o.a === a)); s.a = n ?? null; s.k = 0; if (n) { s.L.position.copy(n.p); s.L.color.setHex(n.c); s.L.distance = n.d ?? 9; } } } if (first) s.k = s.a ? 1 : 0; s.L.intensity = s.a ? s.a.real! * clamp(s.k) * (s.a.flick?.() ?? 1) : 0; }
    let z: KeyZone | null = null, zd = 1; for (const q of zones) { const d = Math.hypot(q.at.x - eye.x, q.at.z - eye.z) / q.r, e = Math.hypot(q.at.x - player.position.x, q.at.z - player.position.z) / q.r, m = Math.min(d, e * 1.05); if (m < zd) { zd = m; z = q; } }
    if (z !== zone) { zk -= dt * 4; if (zk <= 0 || first) { zone = z; zk = first ? 1 : 0; if (zone) { spot.position.copy(zone.p); spot.target.position.copy(zone.t); spot.target.updateMatrixWorld(); spot.color.setHex(zone.c); spot.angle = zone.angle; spot.penumbra = zone.pen; spot.distance = zone.d; } } } else if (zone) zk = Math.min(1, zk + dt * 2.5); spot.intensity = zone ? zone.i * clamp(zk) * (zone.k?.() ?? 1) : 0; if (first) first--;
  } };
}
void STUDIO;
