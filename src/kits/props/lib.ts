/** Uber-material + Builder: a whole prop (wood + metal + printed labels...) becomes ONE draw call per bucket.
 *  Per-vertex attributes carry colour, roughness, metalness, micro-surface layer, clearcoat, translucency, emission. */
import { layered, numberPieces } from '../layer';
import * as THREE from 'three';
import { L, TILE, detailArray, decalPage, type Label } from './detail';
import type { G, V3 } from './geo';
export * from './geo'; export * from './detail';
export type Bucket = 'std' | 'gloss' | 'glass' | 'light';
export interface M { c: number; r: number; m?: number; l?: number; /** uv scale: >1 = finer */ s?: number; /** clearcoat 0..1 */ cc?: number; /** translucency 0..1 */ t?: number; /** emission 0..1 (squared x 20) */ e?: number; /** normal strength, 0..2 */ n?: number; k?: Bucket; /** opacity for glass */ a?: number; lb?: Label; /** light bucket: hdr intensity */ i?: number; /** label: cut away transparent pixels instead of showing c */ cut?: boolean; /** label: pure magenta pixels become holes */ hole?: boolean | 'only'; /** wear: chipped edges / dirt 0..1 */ w?: number; group?: string }
const mk = (r: number, m: number, l: number, extra: Partial<M> = {}) => (c: number, o: Partial<M> = {}): M => ({ c, r, m, l, ...extra, ...o });
/** material presets: PM.steel(), PM.paint(0xff0000, {w:.3}) */
export const PM = {
  paint: mk(.38, 0, L.CHIP, { w: .35 }), powder: mk(.55, 0, L.RUBBER, { w: .2, s: .5 }), steel: mk(.32, 1, L.BRUSH), castiron: mk(.62, .55, L.CONCRETE, { s: 2 }), chrome: mk(.08, 1, L.PLAIN, { n: .2 }), galv: mk(.48, .9, L.PLAIN), rust: mk(.85, .1, L.RUST), brass: mk(.24, 1, L.BRUSH, { n: .6 }),
  plastic: mk(.42, 0, L.RUBBER, { n: .5 }), gloss: mk(.16, 0, L.PLAIN, { n: .25 }), rubber: mk(.82, 0, L.RUBBER), wood: mk(.6, 0, L.WOOD), varnish: mk(.3, 0, L.WOOD, { n: .5 }), fabric: mk(.92, 0, L.FABRIC), canvas: mk(.9, 0, L.FABRIC, { s: 1.5, n: .45 }), knit: mk(.95, 0, L.KNIT), leather: mk(.42, 0, L.LEATHER), concrete: mk(.9, 0, L.CONCRETE), paper: mk(.85, 0, L.PAPER), wicker: mk(.65, 0, L.WICKER), straw: mk(.85, 0, L.STRAW), ceramic: mk(.12, 0, L.PLAIN, { n: .25 }), flat: mk(.7, 0, L.PLAIN), terracotta: mk(.88, 0, L.CONCRETE, { n: .5 }), leaf: mk(.5, 0, L.LEAF, { t: .5 }),
  label: (lb: Label, o: Partial<M> = {}): M => ({ c: 0xffffff, r: .5, lb, ...o }),
  glass: (c = 0xe8f4f2, a = .12, o: Partial<M> = {}): M => ({ c, r: .04, a, k: 'glass', ...o }),
  /** lamp surface which setLit() switches */ light: (c: number, i = 12, o: Partial<M> = {}): M => ({ c, r: .4, k: 'light', i, ...o }),
};
// ---------------------------------------------------------------- shader
const shared = <T extends { userData: any }>(m: T): T => { m.userData.shared = true; return m; };
const VP = /* glsl */`
attribute vec4 aMat; attribute vec4 aMat2; attribute vec2 aUv; varying vec4 vMat; varying vec4 vMat2; varying vec2 vDUv; varying vec3 vOP;
`; const VM = /* glsl */`#include <begin_vertex>
vMat=aMat; vMat2=aMat2; vDUv=aUv; vOP=position;
`;
const FP = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uDetail; uniform sampler2D uDecal; varying vec4 vMat; varying vec4 vMat2; varying vec2 vDUv; varying vec3 vOP; vec4 uDt; float uLabel;
`;
const F_COLOR = /* glsl */`#include <color_fragment>
{ float dl=floor(vMat.z*255.+.5); uLabel=step(254.,dl); vec2 du=vDUv; uDt=texture(uDetail,vec3(du,min(dl,31.)*(1.-uLabel))); vec4 lb=texture2D(uDecal,du); 
 if(uLabel>.5){ if(vMat2.y>.9&&lb.a<.45) discard; if(vMat2.w>.5&&lb.a>.5){ float mg=min(lb.r,lb.b)-lb.g; if(mg>.22) discard; if(mg>.02) lb.rgb=vec3(.004)*lb.a; if(vMat2.w<.85) lb=vec4(0.); } diffuseColor.rgb=mix(diffuseColor.rgb,min(lb.rgb/max(lb.a,.02),vec3(1.)),lb.a); uDt=vec4(.5); }
 else { float big=texture(uDetail,vec3(du*.137+.31,5.)).b; diffuseColor.rgb*=uDt.b*2.; float w=vMat2.w; float dirt=smoothstep(.5,.66,big); diffuseColor.rgb*=1.-w*.45*dirt; uDt.a+=w*.16*dirt; } }
`;
const F_ROUGH = /* glsl */`float roughnessFactor=clamp(vMat.x*(1.+(uDt.a-.5)*1.6),.03,1.);`;
const F_METAL = /* glsl */`float metalnessFactor=vMat.y;`;
const F_NORMAL = /* glsl */`
{ vec2 dn=(uDt.rg*2.-1.)*vMat2.z*2.*(1.-uLabel); vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 st0=dFdx(vDUv), st1=dFdy(vDUv); vec3 q1p=cross(q1,normal), q0p=cross(normal,q0); vec3 T=q1p*st0.x+q0p*st1.x, B=q1p*st0.y+q0p*st1.y; float dt=max(dot(T,T),dot(B,B)); float sc=dt==0.?0.:inversesqrt(dt); normal=normalize(normal+(T*dn.x+B*dn.y)*sc); }
`;
const F_EMIS = /* glsl */`
{ float e=vMat.w; totalEmissiveRadiance+=diffuseColor.rgb*e*e*20.; }
`;
const SSS_KEY = 'vec3 irradiance = dotNL * directLight.color;';
function patch(m: THREE.Material, kind: 'std' | 'gloss' | 'glass' | 'lamp', page: number, uL?: { value: number[] }) {
  m.onBeforeCompile = s => {
    s.uniforms.uDetail = { value: detailArray() }; s.uniforms.uDecal = { value: decalPage(page).tex };
    s.vertexShader = VP + s.vertexShader.replace('#include <begin_vertex>', VM);
    let f = FP + s.fragmentShader; f = f.replace('#include <color_fragment>', F_COLOR).replace('#include <roughnessmap_fragment>', F_ROUGH).replace('#include <metalnessmap_fragment>', F_METAL).replace('#include <normal_fragment_maps>', F_NORMAL).replace('#include <emissivemap_fragment>', F_EMIS);
    if (kind !== 'glass') { const i = THREE.ShaderChunk.lights_physical_pars_fragment, at = i.indexOf('void RE_Direct_Physical('); f = f.replace('#include <lights_physical_pars_fragment>', () => i.slice(0, at) + i.slice(at).replace(SSS_KEY, `${SSS_KEY}
  { float sT=vMat2.y*(1.-uLabel); if(sT>.003){ float wr=saturate((dot(geometryNormal,directLight.direction)+.6)/1.6)-dotNL*.8; vec3 dc=material.diffuseContribution; reflectedLight.directDiffuse+=sT*directLight.color*dc*RECIPROCAL_PI*(max(wr,0.)*(.35+dc)*.9+pow(saturate(dot(-directLight.direction,geometryViewDir)),3.)*.7*dc); } }`)); }
    if (kind === 'lamp') { s.uniforms.uL = uL!; f = 'uniform float uL[8];\n' + f.replace('float w=vMat2.w;', 'float w=0.;').replace('float e=vMat.w; totalEmissiveRadiance+=diffuseColor.rgb*e*e*20.;', 'totalEmissiveRadiance+=diffuseColor.rgb*uL[int(vMat2.w*25.+.5)];'); }
    if (kind === 'gloss') f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat=vMat2.x; material.clearcoatRoughness=max(.045+geometryRoughness,clearcoatRoughness);');
    if (kind === 'glass') f = f.replace('#include <opaque_fragment>', `float gF=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),4.); float gA=mix(diffuseColor.a,1.,gF*.55); gl_FragColor=vec4(totalDiffuse*diffuseColor.a*.7+totalSpecular*1.4+totalEmissiveRadiance,gA);`).replace('#include <premultiplied_alpha_fragment>', '');
    s.fragmentShader = f;
  }; m.customProgramCacheKey = () => 'propuber-' + kind; return shared(m);
}
/** per-instance lamp material: vertices carry a group id in M.w = id/25, intensity comes from u.value[id] */
export function lampMaterial(u: { value: number[] }): THREE.MeshStandardMaterial { const m = new THREE.MeshStandardMaterial({ vertexColors: true }); patch(m, 'lamp', 0, u); m.userData.shared = false; m.name = 'vehicle-lamps'; return m; }
const mats = new Map<string, THREE.Material>();
export function uber(kind: 'std' | 'gloss' | 'glass', page = 0): THREE.Material {
  const k = kind + page; let m = mats.get(k); if (m) return m;
  if (kind === 'std') m = new THREE.MeshStandardMaterial({ vertexColors: true });
  else if (kind === 'gloss') m = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: .04 });
  else m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, side: THREE.FrontSide });
  m.name = 'props-' + k; patch(m, kind, page); mats.set(k, m); return m;
}
export function lightMat(c: number, i: number, on: boolean): THREE.MeshStandardMaterial { const k = `L${c}|${i}|${on}`; let m = mats.get(k) as THREE.MeshStandardMaterial; if (!m) { const col = new THREE.Color(c); m = new THREE.MeshStandardMaterial({ color: on ? 0x111111 : col.clone().lerp(new THREE.Color(0xffffff), .35).multiplyScalar(.8), emissive: col, emissiveIntensity: on ? i : .02, roughness: .25 }); m.name = 'props-light'; mats.set(k, shared(m)); } return m; }
// ---------------------------------------------------------------- transforms
const E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3();
export const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | V3 = 1) => new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), typeof s === 'number' ? SC.set(s, s, s) : SC.set(s[0], s[1], s[2]));
/** transform turning local +Y into direction a->b, positioned at a */
export const along = (a: V3, b: V3, roll = 0) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll)); return new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1)); };
const _c = new THREE.Color();
interface Buf { p: number[]; n: number[]; u: number[]; c: number[]; a: number[]; b: number[]; i: number[]; m: M; page: number }
export class Builder {
  bufs = new Map<string, Buf>(); private st: THREE.Matrix4[] = []; private cur = new THREE.Matrix4(); /** global brightness jitter for this object */ tintMul: V3 = [1, 1, 1];
  push(m: THREE.Matrix4) { this.st.push(this.cur); this.cur = this.cur.clone().multiply(m); return this; } pop() { this.cur = this.st.pop()!; return this; }
  in(m: THREE.Matrix4, f: (b: this) => void) { this.push(m); f(this); return this.pop(); }
  add(g: G, m: M, t?: THREE.Matrix4) {
    const k = m.k ?? ((m.cc ?? 0) > 0 ? 'gloss' : 'std'), page = m.lb?.page ?? 0; const key = (k === 'light' ? `light:${m.c}:${m.i}:${m.group ?? ''}` : m.lb ? `${k}#${page}` : k) + ''; 
    let b = this.bufs.get(key); if (!b) { b = { p: [], n: [], u: [], c: [], a: [], b: [], i: [], m, page }; this.bufs.set(key, b); }
    const M4 = t ? this.cur.clone().multiply(t) : this.cur, e = M4.elements, N = new THREE.Matrix3().getNormalMatrix(M4).elements, det = M4.determinant(); const base = b.p.length / 3, cnt = g.p.length / 3; _c.setHex(m.c); const cr = _c.r * this.tintMul[0], cg = _c.g * this.tintMul[1], cb = _c.b * this.tintMul[2]; const l = m.lb ? 255 : m.l ?? 0; const s = m.lb ? 1 : (m.s ?? 1) / TILE[l]; const oU = m.lb ? 0 : (base * .37) % 1; const lb = m.lb;
    const A0 = Math.round(m.r * 255), A1 = Math.round((m.m ?? 0) * 255), A3 = Math.round(Math.min(1, m.e ?? 0) * 255), B0 = Math.round((m.cc ?? 0) * 255), B1 = m.lb ? (m.cut ? 255 : 0) : Math.min(225, Math.round((m.t ?? 0) * 255)), B2 = Math.round(Math.min(1, (m.n ?? 1) / 2) * 255), B3 = Math.round((m.lb ? (m.hole === 'only' ? .7 : m.hole ? 1 : 0) : m.w ?? .12) * 255), al = m.a ?? 1;
    for (let q = 0; q < cnt; q++) { const x = g.p[q * 3], y = g.p[q * 3 + 1], z = g.p[q * 3 + 2], nx = g.n[q * 3], ny = g.n[q * 3 + 1], nz = g.n[q * 3 + 2]; b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); const X = N[0] * nx + N[3] * ny + N[6] * nz, Y = N[1] * nx + N[4] * ny + N[7] * nz, Z = N[2] * nx + N[5] * ny + N[8] * nz, D = Math.hypot(X, Y, Z) || 1; b.n.push(X / D, Y / D, Z / D);
      if (lb) b.u.push(lb.u0 + (lb.u1 - lb.u0) * g.u[q * 2], lb.v0 + (lb.v1 - lb.v0) * g.u[q * 2 + 1]); else b.u.push(g.u[q * 2] * s + oU, g.u[q * 2 + 1] * s + oU * 1.7);
      if (g.c) b.c.push(cr * g.c[q * 3], cg * g.c[q * 3 + 1], cb * g.c[q * 3 + 2], al); else b.c.push(cr, cg, cb, al); b.a.push(A0, A1, l, A3); b.b.push(B0, B1, B2, B3); }
    for (let q = 0; q < g.i.length; q += 3) { if (det < 0) b.i.push(base + g.i[q], base + g.i[q + 2], base + g.i[q + 1]); else b.i.push(base + g.i[q], base + g.i[q + 1], base + g.i[q + 2]); } return this;
  }
  get tris() { let n = 0; for (const b of this.bufs.values()) n += b.i.length / 3; return n; }
  static geometry(b: Buf): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.n), 3)); const uv = new THREE.BufferAttribute(new Float32Array(b.u), 2); g.setAttribute('aUv', uv); const c = new Uint16Array(b.c.length); for (let i = 0; i < c.length; i++) c[i] = Math.max(0, Math.min(65535, Math.round(b.c[i] * 65535))); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(b.a), 4, true)); g.setAttribute('aMat2', new THREE.BufferAttribute(new Uint8Array(b.b), 4, true)); g.setIndex(b.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.i), 1) : new THREE.BufferAttribute(new Uint16Array(b.i), 1)); numberPieces(g); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
  /** gloss=true forces everything into the physical material (one draw call for mixed clearcoat objects) */
  build(name: string, o: { lit?: boolean; allGloss?: boolean; shadow?: boolean } = {}): THREE.Group {
    const root = new THREE.Group(); root.name = name; const B = this.bufs;
    // fold plain buckets together to save draw calls: page 0 decals share the material of un-labelled surfaces; std joins gloss if gloss dominates or allGloss
    const fold = (from: string, to: string) => { const a = B.get(from), t = B.get(to); if (!a || from === to) return; if (!t) { B.delete(from); B.set(to, a); return; } const base = t.p.length / 3; for (const k of ['p', 'n', 'u', 'c', 'a', 'b'] as const) { const s = a[k], d = t[k]; for (let i = 0; i < s.length; i++) d.push(s[i]); } for (let i = 0; i < a.i.length; i++) t.i.push(a.i[i] + base); if (from.includes('#')) t.page = a.page; B.delete(from); };
    if (o.allGloss) for (const k of [...B.keys()]) if (k.startsWith('std')) fold(k, k.replace('std', 'gloss'));
    for (const k of ['std', 'gloss', 'glass']) { const lbs = [...B.keys()].filter(q => q.startsWith(k + '#')); if (lbs.length) fold(k, lbs[0]); }
    const lights: THREE.Mesh[] = [];
    for (const [k, b] of B) { const kind = k.split(/[#:]/)[0] as Bucket; const g = Builder.geometry(b); const on = o.lit !== false; const m = new THREE.Mesh(g, kind === 'light' ? lightMat(b.m.c, b.m.i ?? 10, on) : layered(uber(kind, b.page))); m.name = k; m.castShadow = o.shadow !== false && kind !== 'glass' && kind !== 'light'; m.receiveShadow = kind !== 'glass'; if (kind === 'glass') m.renderOrder = 2; if (kind === 'light') { m.userData.light = [b.m.c, b.m.i ?? 10]; m.userData.group = b.m.group; lights.push(m); } root.add(m); }
    root.userData.lights = lights; root.userData.setLit = (v: boolean, grp?: string) => { for (const l of lights) if (!grp || l.userData.group === grp) l.material = lightMat(l.userData.light[0], l.userData.light[1], v); }; return root;
  }
}
/** hot spot for real lights: stages may add a PointLight/SpotLight there */
export function lamp(g: THREE.Group, pos: V3, color: number, intensity = 10, dir?: V3) { g.userData.lightPos = new THREE.Vector3(...pos); g.userData.lightColor = new THREE.Color(color); g.userData.lightIntensity = intensity; if (dir) g.userData.lightDir = new THREE.Vector3(...dir).normalize(); return g; }
/** deterministic colour variation */
export const vary = (hex: number, k: number, r: { range(a: number, b: number): number }) => { _c.setHex(hex); const h = { h: 0, s: 0, l: 0 }; _c.getHSL(h); _c.setHSL((h.h + r.range(-k, k) * .12 + 1) % 1, Math.max(0, Math.min(1, h.s * (1 + r.range(-k, k)))), Math.max(0, Math.min(1, h.l * (1 + r.range(-k, k))))); return _c.getHex(); };
export { L };
