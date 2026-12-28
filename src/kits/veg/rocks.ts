/** Rocks: convex plane cuts + strata + noise, triplanar rock detail, lichen and moss that settles on upward faces. */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../../core/rng';
import { clamp, fbm3, lerp, FN } from './noise';
import { fastShadow, dataTex, share } from './mats';
import { layerPixels, macroTexture } from '../terrain';
import { LodScatter, Placement } from './trees';

export interface RockOpts { /** metres, longest side (default 1) */ size?: number; /** 0..1 */ moss?: number; lichen?: number; color?: number; /** 0 angular .. 1 river-worn */ round?: number; /** y squash (default 0.7) */ flat?: number; strata?: number; detail?: number; wet?: number }
let tx: { a: THREE.DataTexture; n: THREE.DataTexture } | null = null;
function rockTex() { if (!tx) { const l = layerPixels('rock'); tx = { a: dataTex(l.a, FN, FN, true), n: dataTex(l.n, FN, FN) }; } return tx; }
const MATS = new Map<string, THREE.MeshStandardMaterial>();
export function rockMaterial(o: RockOpts = {}) {
  const key = [o.moss ?? 0.35, o.lichen ?? 0.4, o.color ?? 0xffffff, o.wet ?? 0].join(); let m = MATS.get(key); if (m) return m; m = new THREE.MeshStandardMaterial({ color: o.color ?? 0xffffff, roughness: 0.9 }); const t = rockTex(); const uR = { value: new THREE.Vector4(o.moss ?? 0.35, o.lichen ?? 0.4, o.wet ?? 0, 0) };
  m.onBeforeCompile = s => { s.fragmentShader = fastShadow(s.fragmentShader); Object.assign(s.uniforms, { tRA: { value: t.a }, tRN: { value: t.n }, tMacro: { value: macroTexture() }, uR });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP,vON,vWN2,vWP2;').replace('#include <begin_vertex>', `#include <begin_vertex>\n mat4 iM=modelMatrix;\n#ifdef USE_INSTANCING\n iM=modelMatrix*instanceMatrix;\n#endif\n float is=length(iM[0].xyz); vOP=position*is; vON=normal; vWN2=normalize(mat3(iM)*normal); vWP2=(iM*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP,vON,vWN2,vWP2; uniform sampler2D tRA,tRN,tMacro; uniform vec4 uR; vec3 rN; float rRo,rAo;')
      .replace('#include <map_fragment>', /* glsl */`{ vec3 b=pow(abs(normalize(vON)),vec3(5.)); b/=b.x+b.y+b.z; vec3 p=vOP*.62; vec4 a=texture2D(tRA,p.zy)*b.x+texture2D(tRA,p.xz+.3)*b.y+texture2D(tRA,p.xy+.7)*b.z; vec4 nx=texture2D(tRN,p.zy),ny=texture2D(tRN,p.xz+.3),nz=texture2D(tRN,p.xy+.7); vec4 a2=texture2D(tRA,p.zy*4.3)*b.x+texture2D(tRA,p.xz*4.3)*b.y+texture2D(tRA,p.xy*4.3)*b.z; vec4 n2=texture2D(tRN,p.xz*4.3)*b.y+texture2D(tRN,p.xy*4.3)*(b.z+b.x);
       vec3 d=vec3(0.,nx.y*2.-1.,nx.x*2.-1.)*b.x+vec3(ny.x*2.-1.,0.,ny.y*2.-1.)*b.y+vec3(nz.x*2.-1.,nz.y*2.-1.,0.)*b.z; vec3 g=normalize(vWN2); rN=normalize(g+d*.9+vec3(n2.x*2.-1.,n2.y*2.-1.,n2.x-n2.y)*.35); vec3 c=a.rgb*mix(.72,1.3,a2.a); rRo=.88; rAo=(nx.w*b.x+ny.w*b.y+nz.w*b.z);
       vec4 m0=texture2D(tMacro,vOP.xz*.45+vOP.y*.21),m1=texture2D(tMacro,vOP.xy*1.7+vOP.z*.6); 
       float li=smoothstep(1.-uR.y*.52,1.-uR.y*.52+.05,m1.b*.75+m0.g*.35-.06); c=mix(c,mix(vec3(.62,.64,.5),vec3(.68,.46,.12),step(.6,m0.r))*(.75+.5*a2.a),li*.72);
       float up=g.y*.75+rN.y*.4; float mo=smoothstep(0.,.22,up-1.12+uR.x*.95+(m0.b-.5)*.75+(m1.r-.5)*.35-(a.a-.5)*.4); vec3 mc=mix(vec3(.03,.045,.012),vec3(.13,.15,.035),m1.b*.7+a2.a*.4); c=mix(c,mc,mo); rRo=mix(rRo,.97,mo); rN=normalize(mix(rN,g+d*.3+vec3(m1.r-.5,0.,m1.g-.5)*.8,mo));
       float wet=uR.z; c*=mix(1.,.45,wet); rRo=mix(rRo,.25,wet); rAo*=mix(.55,1.,smoothstep(-.9,.1,g.y)); diffuseColor.rgb*=c; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rRo;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(rN,0.)).xyz);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=rAo; reflectedLight.indirectSpecular*=rAo;'); };
  m.customProgramCacheKey = () => 'rock'; MATS.set(key, share(m)); return m;
}
/** unit-ish rock with its base slightly below y=0 */
export function rockGeometry(seed: number, o: RockOpts = {}, detail = o.detail ?? 22): THREE.BufferGeometry {
  const rng = new Rng(seed * 977 + 11), size = o.size ?? 1, round = o.round ?? 0.25, flat = o.flat ?? 0.7, st = o.strata ?? 0.4; const pl: [number, number, number, number][] = []; const n = 13; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n + rng.range(-0.15, 0.15), a = i * 2.4 + rng.range(-0.5, 0.5), s = Math.sqrt(Math.max(0, 1 - y * y)); pl.push([Math.cos(a) * s, y, Math.sin(a) * s, rng.range(0.62, 1)]); }
  const ax = [rng.range(0.75, 1), flat * rng.range(0.85, 1.15), rng.range(0.6, 0.95)], ti = rng.range(-0.35, 0.35), kS = lerp(26, 7, round);
  const f = (x: number, y: number, z: number): number => { let s = 0; for (const p of pl) { const d = x * p[0] + y * p[1] + z * p[2]; if (d > 0.05) s += Math.exp(-kS * Math.min(p[3] / d, 3)); } let r = Math.min(1.25, -Math.log(s) / kS + 0.02); const q = seed * 3.1; const w = fbm3(x * 1.7 + q, y * 1.7, z * 1.7, 4); r *= 1 + w * 0.2 * (1 - round * 0.6); const v = (y * r + x * ti + w * 0.12) * 7; const fr = v - Math.floor(v); r += st * 0.035 * (Math.min(1, fr * 4) - fr) * 2 * (0.4 + Math.abs(w) * 2); if (detail > 12) r += fbm3(x * 7 + q, y * 7, z * 7, 3) * 0.045 * (1 - round * 0.7); return r; };
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4); const P = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = f(x, y, z) * size * 0.5; let yy = y * r * ax[1]; const low = -0.22 * size * flat; if (yy < low) yy = low + (yy - low) * 0.3; P.setXYZ(i, x * r * ax[0], yy + size * flat * 0.17, z * r * ax[2]); } g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
export function createRock(seed: number, o: RockOpts = {}): THREE.Mesh { const m = new THREE.Mesh(rockGeometry(seed, o, o.detail ?? clamp(Math.round(20 + (o.size ?? 1) * 5), 16, 44)), rockMaterial(o)); m.castShadow = m.receiveShadow = true; m.name = 'rock'; return m; }
/** placement.scale multiplies o.size; tilt follows `normalAt` when given */
export function scatterRocks(transforms: Placement[], o: RockOpts & { variants?: number; seed?: number; normalAt?: (x: number, z: number) => THREE.Vector3; range?: number; lodBias?: number } = {}) {
  const nv = Math.min(o.variants ?? 5, Math.max(1, transforms.length)), mat = rockMaterial(o), b = (o.lodBias ?? 1) * Math.max(0.35, Math.sqrt(o.size ?? 1)); const up = new THREE.Vector3(0, 1, 0);
  const vs = Array.from({ length: nv }, (_, i) => [22, 9, 4, 2].map(d => [{ geo: rockGeometry((o.seed ?? 1) * 31 + i, o, d), mat }])); const sc = new LodScatter(transforms, vs, [0, 9 * b, 30 * b, 80 * b], { radius: (o.size ?? 1) * 0.6, shadowLods: 3, range: o.range, seed: o.seed, tilt: o.normalAt ? i => new THREE.Quaternion().setFromUnitVectors(up, o.normalAt!(transforms[i].x, transforms[i].z).clone()).slerp(new THREE.Quaternion(), 0.35) : undefined }); sc.object.name = 'rocks'; sc.refresh();
  return { object: sc.object, update(_dt: number, cameraPos?: THREE.Vector3) { sc.refresh(cameraPos); } };
}
