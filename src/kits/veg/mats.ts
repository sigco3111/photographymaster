/** Shared shader plumbing for plants: global wind uniforms, leaf translucency, coverage-preserving mips. */
import * as THREE from 'three';

/** uTime is ASSIGNED (never accumulated) by every system, each of which sums its own dt from 0: several systems can drive it safely. */
export const wind = { uTime: { value: 0 }, uWind: { value: 0.35 }, uWindDir: { value: new THREE.Vector2(0.86, 0.5) } };
/** strength 0..1, dir in radians (0 = +X, PI/2 = +Z) */
export function setWind(strength: number, dir?: number) { wind.uWind.value = strength; if (dir !== undefined) wind.uWindDir.value.set(Math.cos(dir), Math.sin(dir)); }
export function windClock() { let t = 0; return (dt: number) => { t += dt; wind.uTime.value = t; return t; }; }

export const WIND_GLSL = /* glsl */`
uniform float uTime,uWind; uniform vec2 uWindDir;
float wh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y); }
// gust front travelling downwind, 0..1
float gust(vec2 p){ vec2 q=p-uWindDir*uTime*(2.5+uWind*5.); vec2 r=vec2(dot(q,uWindDir),dot(q,vec2(-uWindDir.y,uWindDir.x))*.45); float g=wn(r*.07)*.65+wn(r*.19+7.3)*.35; return smoothstep(.25,.8,g); }
vec3 toObj(vec3 d,mat4 m){ return (d*mat3(m))/dot(m[0].xyz,m[0].xyz); }
`;
/** light passing through thin tissue. uTrans = colour*amount. Works for every light and honours its shadow. */
const TRANS_GLSL = /* glsl */`
uniform vec3 uTrans; vec3 gTrans=vec3(1.);
void RE_Direct_Leaf(const in IncidentLight L,const in vec3 gp,const in vec3 gn,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial m,inout ReflectedLight r){
 RE_Direct_Physical(L,gp,gn,gv,gc,m,r); float b=saturate(-dot(gn,L.direction)*.75+.25); float s=saturate(dot(-gv,L.direction)); float glow=b*.5+s*s*s*.9; r.directDiffuse+=L.color*gTrans*uTrans*glow*RECIPROCAL_PI; }
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
export interface LeafMatOpts extends THREE.MeshStandardMaterialParameters {
  trans?: THREE.ColorRepresentation; transAmount?: number; /** keep smooth outward normals on both faces */ bent?: boolean;
  /** glsl: declarations + body acting on `vec3 transformed` (object space) and `vec3 wp` (instance world origin) */ vertPars?: string; vert?: string; /** acts on objectNormal */ vertNormal?: string; fragPars?: string; frag?: string; uniforms?: Record<string, THREE.IUniform>; key: string; /** sun shadow taps (default 3 for leaves, 5 for solid parts) */ taps?: number;
}
/** Sun shadow for nature materials: skips the far cascade where the near one covers fully (same result) and takes `taps` filtered taps instead of 8 (overdrawn foliage hides the difference) */
export function fastShadow(fs: string, taps = 8) {
  const c = THREE.ShaderChunk.shadowmap_pars_fragment.replace('vec4 cs = sunShadowCascade[ o + i ];', 'if ( i > 0 && viewDepth >= sunShadowCascade[ o ].x && viewDepth < sunShadowCascade[ o ].z ) continue; vec4 cs = sunShadowCascade[ o + i ];')
    .replace('k < 8;', `k < ${taps};`).replace('vogelDiskSample( k, 8, ang )', `vogelDiskSample( k, ${taps}, ang )`).replace('lit *= 0.125;', `lit *= ${(1 / taps).toFixed(5)};`);
  return fs.replace('#include <shadowmap_pars_fragment>', c);
}
export function patchLeaf(m: THREE.MeshStandardMaterial, o: LeafMatOpts, leaf = true) {
  const tr = { value: new THREE.Color(o.trans ?? 0xffffff).multiplyScalar(o.transAmount ?? 1) }; m.userData.trans = tr;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, wind, { uTrans: tr }, o.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WIND_GLSL}\n${o.vertPars ?? ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 iM=modelMatrix;\n#ifdef USE_INSTANCING\n iM=modelMatrix*instanceMatrix;\n#endif\n vec3 wp=iM[3].xyz; ${o.vert ?? ''}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vertNormal ?? ''}`);
    if (leaf) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${TRANS_GLSL}`);
    if (leaf) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor*=.5; material.specularColorBlended*=.5; material.specularF90*=.5;');
    if (o.fragPars) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${o.fragPars}`);
    if (o.frag) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${o.frag}`); else if (leaf) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n gTrans=diffuseColor.rgb;');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normalize( vNormal )', 'normalize( vNormal + vec3( 0.0, 1e-4, 1e-4 ) )')); // opposite petal normals can cancel out: never normalise zero
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if(!(dot(outgoingLight,vec3(1.))<1e5)) outgoingLight=diffuseColor.rgb; outgoingLight=max(outgoingLight,vec3(0.));\n#include <opaque_fragment>'); // one invalid pixel would become a black disc in a bokeh pass
    s.fragmentShader = fastShadow(s.fragmentShader, o.taps ?? (leaf ? 3 : 5));
    if (o.bent) s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
  };
  m.customProgramCacheKey = () => 'leaf:' + o.key + (leaf ? 1 : 0) + (o.bent ? 1 : 0); return m;
}
export function leafMaterial(o: LeafMatOpts) { const { trans, transAmount, bent, vertPars, vert, vertNormal, fragPars, frag, uniforms, key, taps, ...std } = o; return patchLeaf(new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide, ...std }), o); }
/** depth material with the same vertex motion + alpha test, for shadows */
export function leafDepth(map: THREE.Texture | null, o: { vertPars?: string; vert?: string; uniforms?: Record<string, THREE.IUniform>; key: string; alphaTest?: number }) {
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); if (map) { d.map = map; d.alphaTest = o.alphaTest ?? 0.4; }
  d.onBeforeCompile = s => { Object.assign(s.uniforms, wind, o.uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WIND_GLSL}\n${o.vertPars ?? ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n mat4 iM=modelMatrix;\n#ifdef USE_INSTANCING\n iM=modelMatrix*instanceMatrix;\n#endif\n vec3 wp=iM[3].xyz; ${o.vert ?? ''}`); };
  d.customProgramCacheKey = () => 'leafd:' + o.key; return d;
}
export const share = <T extends { userData: any }>(x: T): T => { x.userData.shared = true; return x; };

export function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.lineCap = 'round'; g.lineJoin = 'round'; return { c, g }; }
/** RGBA texture with colour bled under transparent texels and alpha coverage preserved down the mip chain: foliage neither thins out nor gets halos */
export function cutoutTexture(c: HTMLCanvasElement, o: { srgb?: boolean; cutoff?: number; alphaFrom?: Uint8ClampedArray } = {}): THREE.DataTexture {
  const w = c.width, h = c.height, cut = (o.cutoff ?? 0.4) * 255; const src = c.getContext('2d')!.getImageData(0, 0, w, h).data; if (o.alphaFrom) for (let i = 3; i < src.length; i += 4) src[i] = o.alphaFrom[i];
  // average opaque colour per 32px block for bleeding
  const B = 32, bw = w / B, bh = h / B, av = new Float32Array(bw * bh * 4); let T = [0, 0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, a = src[i + 3]; if (a > 128) { const b = (((y / B) | 0) * bw + ((x / B) | 0)) * 4; for (let k = 0; k < 3; k++) { av[b + k] += src[i + k]; T[k] += src[i + k]; } av[b + 3]++; T[3]++; } }
  const out = new Uint8Array(w * h * 4); let cov0 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = ((h - 1 - y) * w + x) * 4, a = src[i + 3]; out[j + 3] = a; if (a > cut) cov0++; if (a > 128) { out[j] = src[i]; out[j + 1] = src[i + 1]; out[j + 2] = src[i + 2]; } else { const b = (((y / B) | 0) * bw + ((x / B) | 0)) * 4, n = av[b + 3]; for (let k = 0; k < 3; k++) { const m = n > 0 ? av[b + k] / n : T[k] / Math.max(1, T[3]); out[j + k] = a > 24 ? (src[i + k] + m) / 2 : m; } } }
  cov0 /= w * h; const mips: any[] = [{ data: out, width: w, height: h }]; let p = out, pw = w, ph = h;
  while (pw > 1 || ph > 1) {
    const nw = Math.max(1, pw >> 1), nh = Math.max(1, ph >> 1), q = new Uint8Array(nw * nh * 4), hist = new Uint32Array(256); const sx = pw > 1 ? 1 : 0, sy = ph > 1 ? 1 : 0;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { const a = (y * 2 * sy + (sy ? 0 : y)) * pw + x * (sx ? 2 : 1), b = a + sx, d = a + sy * pw, e = d + sx, j = (y * nw + x) * 4; for (let k = 0; k < 4; k++) q[j + k] = (p[a * 4 + k] + p[b * 4 + k] + p[d * 4 + k] + p[e * 4 + k] + 2) >> 2; hist[q[j + 3]]++; }
    const want = cov0 * nw * nh; let n = 0, t = 255; for (; t > 1; t--) { n += hist[t]; if (n >= want) break; } const k = Math.min(3, cut / Math.max(1, t)); const qq = new Uint8Array(q); for (let i = 3; i < qq.length; i += 4) qq[i] = Math.min(255, q[i] * k); mips.push({ data: qq, width: nw, height: nh }); p = q; pw = nw; ph = nh;
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat); t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.needsUpdate = true; return share(t);
}
/** tileable normal map (RGBA8) from a height array */
export function normalFromHeight(H: Float32Array, w: number, h: number, k: number, wrap = true) {
  const d = new Uint8Array(w * h * 4); const at = (x: number, y: number) => wrap ? H[((y + h) % h) * w + ((x + w) % w)] : H[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y - 1) - at(x, y + 1)) * k, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = (y * w + x) * 4; d[i] = (dx * l * 0.5 + 0.5) * 255; d[i + 1] = (dy * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255; }
  return d;
}
export function dataTex(d: Uint8Array, w: number, h: number, srgb = false, repeat = true) { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return share(t); }
export const rgb = (hex: number): [number, number, number] => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
export const css = (hex: number, k = 1, a = 1) => { const [r, g, b] = rgb(hex); return `rgba(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0},${a})`; };

/** growable mesh builder */
export class Geo {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; w: number[] = []; i: number[] = [];
  get count() { return this.p.length / 3; }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, w0 = 0, w1 = 0, w2 = 0, w3 = 0, r = 1, g = 1, b = 1) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.w.push(w0, w1, w2, w3); this.c.push(r, g, b); return this.p.length / 3 - 1; }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d); }
  build(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aWind', new THREE.Float32BufferAttribute(this.w, 4)); g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
