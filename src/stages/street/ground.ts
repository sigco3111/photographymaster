/** The wet street. One water model in world space runs through asphalt, paving, kerbs, paint and iron: damp stone, a running film, then standing water, without a hard edge anywhere.
 *  Every lamp, window and neon has its light on the ground baked into one plan picture, and the mirrored scene is smeared towards the viewer the way real wet asphalt does it. */
import * as THREE from 'three'; import type { LampAnchor } from './world'; import type { Rng } from '../../core/rng'; import { materialTextures, wetReflection, makeTexture, heightToNormal } from '../../kits/materials'; import { macroTexture } from '../../kits/arch/texgen'; import { layered } from '../../kits/layer'; import { POLAR } from '../../core/shaders';
import { ALLEY, ARC, AX, BX, BZ, CZ, KERB, PLAZA, V } from './util'; import { PUDDLES } from './mirror';
/** plan picture: 160 x 200 m */ const BOX = { x: -86, z: -100, w: 160, d: 200, W: 512, H: 640 };
const U = { gLit: { value: null as THREE.Texture | null }, gBox: { value: new THREE.Vector4(BOX.x, BOX.z, 1 / BOX.w, 1 / BOX.d) }, gPud: { value: PUDDLES.map(q => new THREE.Vector4(q.x, q.z, q.rx, q.rz)) }, gTime: { value: 0 }, gMac: { value: null as THREE.Texture | null }, gPol: POLAR };
const PARS = /* glsl */`
varying vec3 vKW;uniform sampler2D gMac,gLit,kRT;uniform mat4 kRM;uniform vec4 kRP,gBox,gPud[${PUDDLES.length}];uniform float gTime,gPol,gWet;
float gFill=0.,gPool=0.,gGut=0.,gDeep=0.;vec2 gRip=vec2(0.);
float gH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
/* rings of falling drops: one drop at a time in every cell */
vec2 gRing(vec2 p,float s,float k){vec2 q=p*s,c=floor(q),f=q-c;float h=gH(c+k),t=gTime*(.9+.5*h)+h*9.,i=floor(t);t-=i;vec2 o=vec2(gH(c+i*.37+k),gH(c-i*.61+k+7.))*.44+.28;vec2 d=f-o;float r=length(d)+1e-3,R=t*.30,w=sin((r-R)*74.)*smoothstep(.085,.0,abs(r-R))*(1.-t)*(1.-t)*smoothstep(.0,.05,t);return d/r*w;}
void gWater(float micro){vec2 p=vKW.xz;vec3 a=texture2D(gMac,p*vec2(.071,.083)+.13).rgb,b=texture2D(gMac,p*.27+.57).rgb;float dk=max(${AX.toFixed(1)}-abs(p.x),${CZ.toFixed(1)}-abs(p.y));
 float lv=(a.g-.5)*1.65+(b.r-.5)*.62+gWet;gGut=dk>-.02?smoothstep(1.25,.06,dk+(b.g-.5)*.5):0.;lv+=gGut*.62;
 /* ruts where the wheels run */ if(dk>.4){float l=abs(p.x)<${AX.toFixed(1)}&&abs(p.y)>${(CZ + 5).toFixed(1)}?abs(abs(abs(p.x)-3.31)-1.64):9.;lv+=.13*smoothstep(.45,.0,abs(l-.78));}
 /* the puddles: a shore with an uneven edge, and water deep enough to hide the stones */ float pe=9.;for(int i=0;i<${PUDDLES.length};i++){pe=min(pe,length((p-gPud[i].xy)/gPud[i].zw));}lv+=1.5*smoothstep(1.42,.60,pe+(b.g-.5)*.55);gDeep=smoothstep(1.10,.90,pe+(b.g-.5)*.34+(a.r-.5)*.3-micro*.12);
 gFill=smoothstep(-.95,-.02,lv-micro*.5);gPool=smoothstep(-.13,.30,lv-micro*.62);
 float dv=distance(cameraPosition,vKW),k=smoothstep(17.,5.,dv)*(.10+.90*gPool);if(k>.01){gRip=(gRing(p,3.1,0.)+gRing(p+5.3,4.7,3.)*.8+gRing(p*1.03+11.,2.1,8.)*.9)*k*mix(.17,.075,gDeep);}
 /* water running along the kerb */ if(gGut>.05){bool ew=${CZ.toFixed(1)}-abs(p.y)>${AX.toFixed(1)}-abs(p.x);vec2 q=ew?p.yx:p;float n1=texture2D(gMac,vec2(q.x*1.9,q.y*.55-gTime*.21)).g,n2=texture2D(gMac,vec2(q.x*1.9+.03,q.y*.55-gTime*.21)).g,n3=texture2D(gMac,vec2(q.x*1.9,q.y*.55+.03-gTime*.21)).g;vec2 g=vec2(n1-n2,n1-n3)*.55*gGut*smoothstep(26.,8.,dv);gRip+=ew?g.yx:g;}}
float gIGN(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 gUv(vec3 q){vec4 r=kRM*vec4(q,1.);return r.xy/max(r.w,1e-3);}
/* the mirrored street, drawn out along the line of sight: facets leaning to the viewer catch what hangs higher */
vec3 gMirror(vec3 N,vec3 e,float dv,float a){vec3 P=vec3(vKW.x,kRP.x,vKW.z);vec3 h=normalize(vec3(e.x,0.,e.z)+vec3(1e-5));float gz=max(-e.y,.01)/max(length(e.xz),.05),T=13.+.45*dv;
 vec3 r0=reflect(e,N),r1=reflect(e,normalize(N-h*a)),r2=reflect(e,normalize(N+h*min(a*.8,gz*.55)));r0.y=max(r0.y,.012);r1.y=max(r1.y,.012);r2.y=max(r2.y,.012);vec2 u0=gUv(P+r0*T),u1=gUv(P+r1*T),u2=gUv(P+r2*T),rs=vec2(textureSize(kRT,0));
 float l1=log2(max(length((u1-u0)*rs)/6.,1.))-.3,l2=log2(max(length((u2-u0)*rs)/2.,1.))-.4,j=(gIGN(gl_FragCoord.xy)-.5)*.9;vec3 c=vec3(0.);float w=0.;
 for(int i=0;i<6;i++){float t=(float(i)+.5+j)/6.,g=exp(-2.7*t*t);c+=g*min(textureLod(kRT,clamp(mix(u0,u1,t),.002,.998),clamp(l1+.6*t,0.,kRP.z)).rgb,vec3(26.));w+=g;}
 for(int i=0;i<2;i++){float t=(float(i)+.5+j)/2.,g=1.2*exp(-2.7*t*t);c+=g*min(textureLod(kRT,clamp(mix(u0,u2,t),.002,.998),clamp(l2,0.,kRP.z)).rgb,vec3(26.));w+=g;}return c/w;}
`;
const LIGHT = /* glsl */`
{vec3 e=vKW-cameraPosition;float dv=length(e);e/=dv;vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
 /* the mirrored street already shows the lamps: their own glints may only sparkle, not burn out */ {float gl=max(reflectedLight.directSpecular.r,max(reflectedLight.directSpecular.g,reflectedLight.directSpecular.b));reflectedLight.directSpecular*=(1.-.9*gPool)*min(1.,G_GLINT/max(gl,1e-4));}
 reflectedLight.directDiffuse+=texture2D(gLit,(vKW.xz-gBox.xy)*gBox.zw).rgb*material.diffuseColor*.31831;
 if(kRP.y>.5&&abs(vKW.y-kRP.x)<.4&&N.y>.35){float ct=clamp(-dot(e,normalize(mix(vec3(0.,1.,0.),N,.35))),0.,1.);
  /* relief that is too small to see from far away still spreads the light */ float a=mix(mix(.28,G_SMEAR,gFill),.004,gPool)+mix(.10,.015,gPool)*smoothstep(3.,26.,dv);
  float F=mix(.046,1.,pow(1.-ct,4.7))*mix(.40,1.25,gFill)*mix(.92,.84,gPool)*(1.-.75*gPol);F=mix(F,min(1.,F*1.55+.11)*(1.-.75*gPol),gDeep);a=mix(a,.0025,gDeep);reflectedLight.indirectSpecular=gMirror(N,e,dv,a)*F;}
}`;
type Std = THREE.MeshStandardMaterial;
/** adds the water, the baked light and the long reflections to a standard material. proj 'world': pattern laid out over the whole town */
export function wetGround(m: Std, o: { key: string; wet: number; /** how much of its colour a soaked surface keeps */ dark?: number; /** how far reflections are drawn out on the film */ smear?: number; /** brightest sparkle of a lamp */ glint?: number; world?: boolean; notile?: boolean; tile?: [number, number]; macro?: number; micro?: 'orm'; paint?: boolean; meanH?: number; own?: string }) {
  const C = THREE.ShaderChunk as Record<string, string>; U.gMac.value = macroTexture(); m.defines = { ...m.defines, ...(o.world ? { G_WORLD: '' } : {}), ...(o.notile ? { G_NOTILE: '' } : {}), G_DARK: (o.dark ?? .5).toFixed(3), G_SMEAR: (o.smear ?? .105).toFixed(3), G_GLINT: (o.glint ?? .22).toFixed(3) };
  const t = o.tile ?? [1, 1], u = { ...U, gWet: { value: o.wet }, gT: { value: new THREE.Vector4(1 / t[0], 1 / t[1], o.macro ?? .25, o.meanH ?? .5) } }; const T = (s: string) => s.replace(/texture2D\(\s*(\w+)\s*,\s*v\w+Uv\s*\)/g, 'gTex($1)');
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, wetReflection); if (o.paint) sh.uniforms.gOrm = { value: materialTextures('asphalt').orm };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW;').replace('#include <project_vertex>', '#include <project_vertex>\nvKW=(modelMatrix*vec4(transformed,1.)).xyz;');
    let f = sh.fragmentShader.replace('#include <uv_pars_fragment>', `#include <uv_pars_fragment>\n${PARS}\nuniform vec4 gT;${o.paint ? 'uniform sampler2D gOrm;' : ''}vec2 kUv,gDx,gDy;float gK;
void gSetup(){
#ifdef G_WORLD
 kUv=vec2(vKW.x,-vKW.z)*gT.xy;
#elif defined(USE_MAP)
 kUv=vMapUv*gT.xy;
#elif defined(USE_NORMALMAP)
 kUv=vNormalMapUv;
#endif
 gDx=dFdx(kUv);gDy=dFdy(kUv);gK=texture2D(gMac,vKW.xz*vec2(.071,.083)+.4).b*9.;}
vec4 gTex(sampler2D s){
#ifdef G_NOTILE
 float i=floor(gK),f=gK-i;vec2 oa=fract(sin(vec2(3.,7.)*i)*43.7),ob=fract(sin(vec2(3.,7.)*(i+1.))*43.7);return mix(textureGrad(s,kUv+oa,gDx,gDy),textureGrad(s,kUv+ob,gDx,gDy),smoothstep(.35,.65,f));
#else
 return texture2D(s,kUv);
#endif
}`).replace('#include <map_fragment>', `gSetup();\n${T(C.map_fragment)}\n{vec3 a=texture2D(gMac,vKW.xz*.063+.31).rgb,b=texture2D(gMac,vKW.xz*.41+.77).rgb;diffuseColor.rgb*=max(0.,1.+((a.r-.5)*1.5+(b.r-.5)*.9)*gT.z*2.);}`);
    if (o.paint) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n{float n1=texture2D(gMac,vKW.xz*.15+.2).r,n2=texture2D(gMac,vKW.xz*.77).g,hg=texture2D(gOrm,vKW.xz*.3333).b,w=smoothstep(.18,.62,vColor.a*1.25-(n1-.5)*.9-(n2-.5)*.6-(hg-.48)*.95);diffuseColor.a=w*min(1.,vColor.a*1.4)*.96;diffuseColor.rgb*=.78+.44*n2;}`);
    f = f.replace('#include <roughnessmap_fragment>', `${T(C.roughnessmap_fragment)}
 float gMic=0.;
#if defined(USE_ROUGHNESSMAP) && !defined(G_IRON)
 gMic=texelRoughness.b-gT.w;
#endif
 gWater(gMic);diffuseColor.rgb*=mix(1.,G_DARK,gFill)*mix(1.,.86,gPool)*mix(1.,.10,gDeep);gPool=max(gPool,gDeep);gFill=max(gFill,gDeep);roughnessFactor=mix(mix(.62,.27,gFill),.05,gPool);`).replace('#include <metalnessmap_fragment>', T(C.metalnessmap_fragment)).replace('#include <normal_fragment_begin>', C.normal_fragment_begin.replace(/vNormalMapUv/g, 'kUv')).replace('#include <normal_fragment_maps>', `${T(C.normal_fragment_maps).replace(/vNormalMapUv/g, 'kUv')}
 normal=normalize(mix(normal,nonPerturbedNormal,max(max(gPool*.99,gDeep),gFill*.72)));normal=normalize(normal+(viewMatrix*vec4(gRip.x,0.,gRip.y,0.)).xyz);`)
      /* lamps are in the plan picture; the moving point lights only add their glints here */ .replace('#include <lights_fragment_begin>', C.lights_fragment_begin.replace('#if ( NUM_SPOT_LIGHTS > 0 )', 'reflectedLight.directDiffuse*=0.;reflectedLight.directSpecular*=.45;\n#if ( NUM_SPOT_LIGHTS > 0 )')).replace('#include <aomap_fragment>', T(C.aomap_fragment).replace('* aoMapIntensity', '* aoMapIntensity * ( 1. - .85 * gDeep )')).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIGHT}`);
    sh.fragmentShader = f; };
  m.customProgramCacheKey = () => 'gw7' + o.key + !!o.paint + JSON.stringify(m.defines); return m;
}
const made = new Map<string, Std>();
/** the wet twin of a kit surface */
function twin(name: string, wet: number, o: { vc: boolean; world?: boolean; scale?: number; color?: THREE.Color; macro?: number; layered: boolean }) {
  const k = [name, wet, o.vc, o.world, o.scale, o.color?.getHexString(), o.layered].join(); let m = made.get(k); if (m) return m; const b = materialTextures(name as never), s = o.scale ?? 1;
  m = new THREE.MeshStandardMaterial({ map: b.map, normalMap: b.normalMap, roughnessMap: b.orm, aoMap: b.orm, aoMapIntensity: .7, roughness: 1, metalness: 0, vertexColors: o.vc }); m.normalScale.setScalar(name === 'asphalt' ? .9 : 1); if (o.vc) m.color.setRGB(1 / b.avg.r, 1 / b.avg.g, 1 / b.avg.b); else if (o.color) m.color.copy(o.color);
  wetGround(m, { key: name + (o.vc ? 'v' : ''), wet, world: o.world, notile: name === 'asphalt', tile: [b.tile[0] * s, b.tile[1] * s], macro: o.macro ?? .26, meanH: .5, glint: name === 'cobble' ? .55 : name === 'asphalt' ? .22 : .32, dark: name === 'asphalt' ? .44 : name === 'cobble' ? .40 : .23, smear: name === 'paving' ? .065 : name === 'cobble' ? .09 : .1 }); m.name = name + '~street'; m.userData.shared = true; if (o.layered) layered(m); made.set(k, m); return m;
}
let paintM: Std | null = null, ironM: Std | null = null;
/** swaps every wet kit material under the given meshes for its street twin; returns the meshes that are ground */
export function wetten(roots: THREE.Object3D[]): THREE.Mesh[] {
  const out: THREE.Mesh[] = []; for (const r of roots) r.traverse(o => { const m = o as THREE.Mesh, q = m.material as Std; if (!m.isMesh || Array.isArray(q) || !q.isMeshStandardMaterial) return; m.userData.kitMat = q; const lay = !!m.geometry.attributes.aLay, n = q.name, vc = q.vertexColors, wet = q.defines && 'K_WET' in q.defines ? (q.userData.k?.kT.value.w as number) : 0;
    if (/^marking/.test(n)) { if (!paintM) { const a = materialTextures('asphalt'); paintM = new THREE.MeshStandardMaterial({ normalMap: a.normalMap, roughness: .5, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); paintM.normalScale.set(.6, .6); wetGround(paintM, { key: 'paint', wet: -.06, dark: .40, paint: true, macro: .12 }); paintM.name = 'marking~street'; paintM.userData.shared = true; if (lay) layered(paintM); } m.material = paintM; out.push(m); return; }
    if (/^iron-cast/.test(n)) { if (!ironM) { ironM = new THREE.MeshStandardMaterial({ map: q.map, normalMap: q.normalMap, metalness: .3, roughness: .5, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); wetGround(ironM, { key: 'iron', wet: -.18, macro: .1 }); ironM.name = 'iron-cast~street'; ironM.userData.shared = true; if (lay) layered(ironM); } m.material = ironM; out.push(m); return; }
    if (!wet || !/^(asphalt|paving|cobble|concrete)$/.test(n)) return; const world = q.defines!.K_PROJ === 3, b = materialTextures(n as never), k = q.userData.k.kT.value as THREE.Vector4, sc = 1 / k.x / b.tile[0];
    m.material = twin(n, n === 'asphalt' ? -.06 : n === 'cobble' ? -.16 : n === 'concrete' ? -.04 : -.08, { vc, world: world || n === 'asphalt', scale: sc, color: q.color, layered: lay }); m.receiveShadow = true; out.push(m); }); return out;
}
/** Direct light on the ground from every lamp, shop window, sign and screen: worked out once, in the plan picture. */
export function bakeGroundLight(anchors: LampAnchor[], extra: { p: THREE.Vector3; n: THREE.Vector3; w: number; h: number; c: THREE.Color; d: number }[] = []) {
  const { W, H } = BOX, e = new Float32Array(W * H * 3), sx = W / BOX.w, sz = H / BOX.d; const c = new THREE.Color();
  const area = (x: number, z: number) => (Math.abs(x) < BX + .1 ? 1 : 0) | (Math.abs(z) < BZ + .1 ? 2 : 0) | (x < ALLEY.x1 + .1 && x > ALLEY.x0 - .1 && z > ALLEY.z0 - .1 && z < ALLEY.z1 + .1 ? 4 : 0) | (x < PLAZA.x1 + .1 && x > PLAZA.x0 - .1 && z > PLAZA.z0 - .1 && z < PLAZA.z1 + .1 ? 8 : 0) | (x > ARC.x0 && x < ARC.x1 + .1 && z > ARC.z0 && z < ARC.z1 ? 16 : 0);
  const each = (px: number, pz: number, R: number, f: (x: number, z: number) => number) => { const a0 = area(px, pz), i0 = Math.max(0, Math.floor((px - R - BOX.x) * sx)), i1 = Math.min(W - 1, Math.ceil((px + R - BOX.x) * sx)), j0 = Math.max(0, Math.floor((pz - R - BOX.z) * sz)), j1 = Math.min(H - 1, Math.ceil((pz + R - BOX.z) * sz)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = BOX.x + (i + .5) / sx, z = BOX.z + (j + .5) / sz, a = area(x, z); let k = 1; if (!(a & a0)) { if (a === 4 || a0 === 4) k = Math.max(0, 1 - Math.min(Math.abs(x - ALLEY.x1), Math.abs(x - ALLEY.x0)) / 7); else if (a & 16 || a0 & 16) k = .3; else k = 0; } if (!k) continue; const v = f(x, z) * k; if (v <= 0) continue; const o = (j * W + i) * 3; e[o] += c.r * v; e[o + 1] += c.g * v; e[o + 2] += c.b * v; } };
  /* a glowing rectangle standing on edge: sum over a few points of it */
  const panel = (p: THREE.Vector3, n: THREE.Vector3, w: number, h: number, L: number, R: number) => { const nu = Math.max(3, Math.min(8, Math.round(w / 1.2))), nv = 3, tx = n.z, tz = -n.x, dA = w * h / nu / nv; each(p.x + n.x * R * .4, p.z + n.z * R * .4, R + w / 2, (x, z) => { const f = (x - p.x) * n.x + (z - p.z) * n.z; if (f < -.05) return 0; let s = 0; for (let i = 0; i < nu; i++) { const u = ((i + .5) / nu - .5) * w, ax = x - p.x - tx * u, az = z - p.z - tz * u; for (let q = 0; q < nv; q++) { const y = p.y + ((q + .5) / nv - .5) * h, d2 = ax * ax + az * az + y * y, ce = Math.max(0, ax * n.x + az * n.z - y * n.y); s += ce * y / (d2 * d2); } } const d = Math.hypot(x - p.x, z - p.z); return L * dA * s * Math.max(0, 1 - (d / (R + w / 2)) ** 4); }); };
  const n = V(); for (const a of anchors) { c.setHex(a.c); const y = Math.max(1.2, a.p.y - KERB);
    if (a.face !== undefined) { n.set(-Math.sin(a.face), 0, -Math.cos(a.face)); const w = a.pool![0] / .55; panel(V(a.p.x - n.x * .95, 1.75, a.p.z - n.z * .95), n, w * .86, 2.3, 2.9, 9); continue; }
    const I = a.i * (a.g ?? 1) * (a.pool ? 3.0 : 1.9) * Math.min(1.5, a.k ?? 1), R = y * (a.pool ? 2.9 : 1.9) + 3; each(a.p.x, a.p.z, R, (x, z) => { const r2 = (x - a.p.x) ** 2 + (z - a.p.z) ** 2, d2 = r2 + y * y, q = 1 - r2 / (R * R); return q <= 0 ? 0 : I * y / (d2 * Math.sqrt(d2)) * q * q; }); }
  for (const x of extra) { c.copy(x.c); panel(x.p, x.n, x.w, x.h, 1, x.d); }
  const px = new Uint16Array(W * H * 4), hf = THREE.DataUtils.toHalfFloat, one = hf(1); for (let i = 0; i < W * H; i++) { px[i * 4] = hf(e[i * 3]); px[i * 4 + 1] = hf(e[i * 3 + 1]); px[i * 4 + 2] = hf(e[i * 3 + 2]); px[i * 4 + 3] = one; }
  const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.gLit.value?.dispose(); U.gLit.value = t; return t;
}
export const groundBox = () => U.gBox.value;
/** the lit shop fronts as cars see them: one row per facade line (+X, -X, +Z, -Z), 200 m long */
export function shopStrip(anchors: LampAnchor[]) { const W = 512, d = new Float32Array(W * 4 * 4), c = new THREE.Color(); for (const a of anchors) { if (a.face === undefined) continue; const nx = -Math.sin(a.face), nz = -Math.cos(a.face), row = nx < -.5 ? 0 : nx > .5 ? 1 : nz < -.5 ? 2 : 3, s = Math.abs(nx) > .5 ? a.p.z : a.p.x, w = a.pool![0] / .55 / 2; c.setHex(a.c); for (let i = 0; i < W; i++) { const x = (i + .5) / W * 200 - 100, k = Math.min(1, Math.max(0, (w - Math.abs(x - s)) / .5)) * .85; if (k > 0) { const o = (row * W + i) * 4; d[o] = Math.max(d[o], c.r * k); d[o + 1] = Math.max(d[o + 1], c.g * k); d[o + 2] = Math.max(d[o + 2], c.b * k); } } }
  const px = new Uint16Array(W * 16); for (let i = 0; i < px.length; i++) px[i] = THREE.DataUtils.toHalfFloat(i % 4 === 3 ? 1 : d[i]); const t = new THREE.DataTexture(px, W, 4, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
export const groundTime = (dt: number) => { U.gTime.value = (U.gTime.value + dt) % 3600; };
void makeTexture; void heightToNormal; export type { Rng };
