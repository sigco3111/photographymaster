/** GPU grass: patches of curved blades in tiles that follow the camera, three density rings that cross-fade without popping. */
import * as THREE from 'three';
import { Geo, WIND_GLSL, patchLeaf, wind, windClock } from './mats';
import { clamp, h2 } from './noise';
import { macroTexture } from '../terrain';

export type MeadowFlower = 'daisy' | 'poppy' | 'buttercup' | 'cornflower' | 'lupin' | 'clover' | 'gentian' | 'seed';
export interface GrassOpts {
  /** world rectangle, or a half-size around the origin */ area: { minX: number; maxX: number; minZ: number; maxZ: number } | number;
  heightAt: (x: number, z: number) => number;
  /** blades per m² next to the camera (default 320) */ density?: number; /** metres (default 0.35) */ height?: number; color?: number; tip?: number; /** dead straw colour and share 0..1 */ dry?: number; dryness?: number;
  /** 0..1 */ wind?: number; /** 0 none .. 1 full, scales density and height */ mask?: (x: number, z: number) => number;
  flowers?: { kind: MeadowFlower; /** per m² */ density: number; color?: number; /** patchiness 0..1 */ patch?: number; height?: number }[];
  /** visible radius, metres (default 110) */ range?: number; quality?: { density: number }; /** blade width in metres */ width?: number; seed?: number; /** 0 short lawn look .. 1 wild clumps */ clump?: number; /** accepted for compatibility, unused */ cards?: boolean;
  /** keep only the nearest 1 or 2 of the 3 blade rings; the stage covers the distance itself (default 3) */ rings?: number;
  /** 0..1 share of clover and other broad leaves (default 0.25) */ leaves?: number; /** 0 dry steppe .. 1 meadow: doubles the blades at your feet and closes the storey below them (default 0) */ lush?: number; /** 0..1 how common seed heads are (default 0.5) */ heads?: number; /** 0..1 silver of the morning on the tips (default 0) */ dew?: number; /** direction [x, z] the flowers look at: the sun */ face?: [number, number]; /** share of grass at which the ground below starts to turn green and is fully green, for dressGround (default 0.1, 0.62) */ turf?: [number, number];
}
/** Light in a meadow, shared by the blades and by the ground below and beyond them, so one fades into the other. A sward is a volume of upright fibres: a sun at the horizon lights it fully
 *  although the ground plane hardly sees it, looking into the sun it glows from within, and only its upper storey is reached. */
const LIGHT = /* glsl */`
vec3 gCol=vec3(.1),gTr=vec3(0.); float gAo=1.,gHi=1.,gSh=.05;
// light that has passed through a leaf: yellow green when it is alive, straw gold when it is dry
vec3 gThru(vec3 c){ return c*mix(vec3(1.22,1.04,.6),vec3(1.,1.22,.42),clamp((c.g-c.r)*12.+.6,0.,1.)); }
void RE_Direct_Grass(const in IncidentLight L,const in vec3 gp,const in vec3 gn,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial m,inout ReflectedLight r){
 float vl=dot(gv,L.direction),bk=saturate(-vl); bk*=bk; vec3 c=gCol*(.34+.66*saturate(dot(gn,L.direction)*.6+.4))*(.78+.22*vl)+gTr*(.2+bk*bk*1.3); r.directDiffuse+=L.color*c*gHi*RECIPROCAL_PI; }
void RE_IndirectDiffuse_Grass(const in vec3 irr,const in vec3 gp,const in vec3 gn,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial m,inout ReflectedLight r){ r.indirectDiffuse+=irr*(gCol+gTr*.2)*gAo*RECIPROCAL_PI; }
void RE_IndirectSpecular_Grass(const in vec3 rad,const in vec3 irr,const in vec3 cc,const in vec3 gp,const in vec3 gn,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial m,inout ReflectedLight r){ r.indirectDiffuse+=irr*(gCol+gTr*.2)*gAo*RECIPROCAL_PI; float f=1.-saturate(dot(gn,gv)); r.indirectSpecular+=rad*gSh*(.2+f*f*f)*gAo; }
`;
/** what grows where: patches of a few metres (x), stretches of a few dozen (y), fescue haze (z), clover and herbs (w) */
const TONE = /* glsl */`
vec4 gField(vec2 b){ vec4 n1=texture2D(tMacro,b*.029),n2=texture2D(tMacro,b*.0093+.3); return clamp(vec4((n1.b-.5)*2.1+.5,(n2.r-.5)*2.2+.5,(n1.g-.47)*4.+.5,(n1.r-.54)*5.+.5),0.,1.); }
vec3 gTone(vec4 f,float t,float ch){ vec3 c=mix(uCol,uTip,clamp(t*.72+(f.x-.5)*.5,0.,1.)); float gr=clamp((uTip.g-uTip.r)*10.+.6,0.,1.); return c*mix(mix(vec3(1.08,1.,.88),vec3(1.2,1.04,.66),gr),mix(vec3(.9,.86,.86),vec3(.8,1.,1.06),gr),clamp(f.y*1.25+(ch-.5)*.7,0.,1.)); } // straw varies in lightness, green grass in hue
`;
const PARS = /* glsl */`
attribute vec4 aB; 
#ifdef FLOWERS
attribute vec4 aHead,aFl;
#endif
varying vec4 vG; uniform sampler2D tG,tMacro; uniform vec4 uGA; uniform vec3 uCam; uniform vec4 uRing; uniform vec4 uSz; uniform vec3 uCol,uTip,uDry; uniform vec4 uMix; uniform vec4 uFace; uniform float uZoom; varying vec3 vGC; vec3 gP;
${TONE}`;
// position = (half width with its sign, height along the blade 0..1, kind: 0 low undergrowth, 1 blade, 2 seed head, 3 broad leaf)
const NORMAL = /* glsl */`
 vec2 org=modelMatrix[3].xz; float th=wh(org*.37+uMix.w); vec2 q=aB.xy; if(th>.5) q=q.yx; if(fract(th*7.)>.5) q.x=1.-q.x; if(fract(th*13.)>.5) q.y=1.-q.y; vec2 b=org+q*uSz.x; float r1=wh(b*17.3),r2=wh(b.yx*9.1+4.),r3=wh(b*5.7+9.);
 vec2 guv=(b-uGA.xy)/uGA.zw; vec4 gs=texture2D(tG,guv); float inside=step(0.,min(min(guv.x,guv.y),min(1.-guv.x,1.-guv.y))); vec3 gn=normalize(vec3(gs.z,1.,gs.w));
 vec3 gpos=vec3(b.x,gs.x,b.y); float d=distance(gpos,uCam); float fade=smoothstep(uRing.x,uRing.y,d)*(1.-smoothstep(uRing.z,uRing.w,d)); vec4 fl=gField(b); float keep=inside*gs.y*fade;
 #ifdef FLOWERS
 float dens=smoothstep(.5,.6,(texture2D(tMacro,b*.043+aFl.z*.37).g-.5)*1.7+.5+(texture2D(tMacro,b*.011+aFl.z*.21).r-.5)*.9); keep*=mix(1.,.05+dens,aFl.w);
 #else
 if(position.z<.5) keep=inside*sqrt(gs.y)*fade; // the low storey creeps further out than the tall blades
 #endif
 float sc=smoothstep(aB.z-.02,aB.z+.1,keep*1.12); sc*=smoothstep(.12,.42,d);
 float cl=uMix.z; vec2 cc=floor(b*2.1+r1*.75); float ch=wh(cc),ca=wh(cc+7.)*6.283,cw=wh(cc+3.); float Hc=uSz.y*mix(1.,(.5+.62*fl.x+.45*ch*ch)*(.72+.56*fl.y),cl)*mix(.45,1.,gs.y);
 #ifdef FLOWERS
 float H=max(aFl.x,Hc*.8)*(.72+.56*r1)*sc; vec2 lean=(vec2(r2,r3)-.5)*.5+uFace.xy*.08; float flexK=1.;
 #else
 float kd=position.z; vec4 K=vec4(step(kd,.5),step(.5,kd)*step(kd,1.5),step(1.5,kd)*step(kd,2.5),step(2.5,kd)); sc*=dot(K,vec4(1.,1.,mix(1.,smoothstep(.2,.75,fl.z),cl),mix(1.,max(smoothstep(.35,.7,fl.w),smoothstep(.95,.3,gs.y)),cl)));
 float H=Hc*sc*dot(K,vec4(.24+.3*r1,.5+.62*r1,1.02+.62*r1,.2+.2*r1)); vec2 lean=(vec2(r2,r3)-.5)*dot(K,vec4(3.4,1.45,.75,3.))*(1.+.7*r1)+vec2(cos(ca),sin(ca))*cl*dot(K,vec4(.3,.5,.22,0.)); float flexK=dot(K,vec4(.35,1.,1.35,.3));
 #endif
 vec2 gq=b-uWindDir*uTime*(2.5+uWind*5.); gq=vec2(dot(gq,uWindDir),dot(gq,vec2(-uWindDir.y,uWindDir.x))*.45); float gu=smoothstep(.36,.68,texture2D(tMacro,gq*.0125).r*.7+texture2D(tMacro,gq*.03).b*.3); float ph=uTime*(3.5+2.*r2)+r1*6.28+dot(b,vec2(.7,.5)); float flex=clamp(uSz.y*1.6,.25,1.2)*flexK; vec2 wv=uWindDir*uWind*(.35+1.35*gu)*flex+vec2(sin(ph),cos(ph*.83))*(.03+.16*gu)*uWind*flex; vec2 bend=lean*.75+wv; float th2=max(length(bend),1e-3); vec2 bd=bend/th2; th2=min(th2,2.1);
 float t=position.y; float sx=sin(th2*t)/th2,cx=(1.-cos(th2*t))/th2; vec3 up=normalize(mix(vec3(0,1,0),gn,.35)); vec3 bdir=normalize(vec3(bd.x,0.,bd.y)-up*dot(up,vec3(bd.x,0.,bd.y))); vec3 spine=up*sx*H+bdir*cx*H; vec3 tang=normalize(up*cos(th2*t)+bdir*sin(th2*t));
 float fa=r3*6.283+ca*.2; vec3 side=vec3(cos(fa),0.,sin(fa)); vec3 toC=normalize(uCam-gpos-spine+1e-4); vec3 cs=normalize(cross(tang,toC)+1e-4);
 #ifndef FLOWERS
 if(kd<2.5)
 #endif
 side=normalize(side*sign(dot(side,cs)+1e-5)*.75+cs*(.35+.65*smoothstep(4.,25.,d))); side=normalize(side-tang*dot(side,tang)); vec3 bn=normalize(cross(side,tang)); if(dot(bn,toC)<0.) bn=-bn;
 #ifdef FLOWERS
 if(aHead.w>.5){ float hs=aFl.y*(.62+.72*r2)*sc*(1.+smoothstep(10.,45.,d)*1.1); float c1=cos(fa),s1=sin(fa); vec3 h=aHead.xyz; h.xz=mat2(c1,-s1,s1,c1)*h.xz; float tk=aHead.w>1.5?.18:1.; vec3 tl=normalize(tang+(vec3(r1-.5,0.,r3-.5)*.8+vec3(uFace.x,0.,uFace.y)*uFace.z)*tk); vec3 tx=normalize(cross(tl,vec3(0.,0.,1.))),tz=cross(tx,tl); gP=gpos+spine+(tx*h.x+tl*h.y+tz*h.z)*hs; vec3 nn=normal; nn.xz=mat2(c1,-s1,s1,c1)*nn.xz; objectNormal=normalize(tx*nn.x+tl*nn.y+tz*nn.z+vec3(0.,1e-4,0.)); vGC=color*(.86+.28*r3); vG=vec4(1.,0.,d,2.); }
 else {
 #endif
 float w=max(uSz.w*(.62+.7*r2)*mix(1.,.62+.76*cw,cl),d*.00075/uZoom)*sc;
 #ifdef FLOWERS
 w=max(.0016,d*.0006/uZoom)*sc;
 #endif
 gP=gpos-up*.02+spine+side*position.x*w; objectNormal=normalize(mix(bn+side*sign(position.x)*.6,gn,clamp(.6+d*.012,0.,.92)));
 float hr=clamp(dot(spine,up)/(Hc*.8+.015),0.,1.2),ao=mix(mix(.34,1.,smoothstep(0.,.85,hr)),.86,smoothstep(9.,34.,d)*.8);
 #ifdef FLOWERS
 vGC=color*(.8+.4*r1);
 #else
 vec3 c0=gTone(fl,t+(r3-.5)*.5,ch)*(.82+.38*r1); c0=mix(c0,c0*vec3(.72,.98,.8),K.w*.8); float dry=step(1.-uMix.x*(.3+1.3*(1.-fl.y))*dot(K,vec4(.7,1.,0.,0.)),r2)*(.45+.55*t); vec3 hc=mix(uDry,uDry*vec3(.72,.5,.52),step(.62,cw)*.8)*(.7+.5*r1); vGC=mix(mix(c0,uDry*(.7+.5*r1),dry),hc,K.z*smoothstep(.3,.75,t)); vGC=mix(vGC,vec3(.5,.56,.53),uMix.y*t*t*(.12+.3*r3)*K.y);
 #endif
 vG=vec4(t,sign(position.x),d,ao);
 #ifdef FLOWERS
 }
 #endif`;
const FRAG = /* glsl */`
 { bool petal=vG.w>1.5; gCol=vGC; if(!petal&&vG.z<5.){ float s=abs(vG.y); gCol*=(1.-(1.-smoothstep(0.,.2,s))*.16)*(1.+.07*sin(vG.y*17.)*(1.-smoothstep(1.,3.,vG.z))); } diffuseColor.rgb=gCol; gAo=petal?1.:vG.w; gHi=petal?1.:smoothstep(.2,1.,vG.w)*.9+.1; gSh=petal?.03:.075; gTr=petal?gCol*.85:gThru(gCol)*(.45+.8*vG.x); }`;
/** wraps any standard material so that it is lit like a meadow; colours come from `frag`, which sets gCol, gTr, gAo, gHi */
function meadowLight(fs: string) {
  return fs.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIGHT}\n#undef RE_Direct\n#define RE_Direct RE_Direct_Grass\n#undef RE_IndirectDiffuse\n#define RE_IndirectDiffuse RE_IndirectDiffuse_Grass\n#undef RE_IndirectSpecular\n#define RE_IndirectSpecular RE_IndirectSpecular_Grass`)
    // blades bring their own occlusion (dark roots, bright tips); the screen-space pass only adds dirt between them
    .replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.a=max(gl_FragColor.a,.8);');
}

/** copies of a patch that draw only the first 1/4, 1/2, 3/4 (blades are stored in rank order) */
function variants(g: THREE.BufferGeometry) { const n = g.index!.count; return [0.25, 0.5, 0.75, 1].map(f => { const v = new THREE.BufferGeometry(); for (const k in g.attributes) v.setAttribute(k, g.attributes[k]); v.setIndex(g.index); v.setDrawRange(0, Math.ceil(n * f / 3) * 3); return v; }); }
interface Part { n: number; kind: number; /** rows up the blade */ t: number[]; /** half width of each row in blade widths; the last row is a point */ w: number[] }
const BLADE = (segs: number, k = 1): [number[], number[]] => segs > 2 ? [[0, 0.3, 0.58, 0.82, 1], [0.7 * k, k, 0.86 * k, 0.5 * k, 0]] : segs > 1 ? [[0, 0.5, 1], [0.9 * k, 0.85 * k, 0]] : [[0, 1], [k, 0]];
const HEAD = (k = 1): [number[], number[]] => [[0, 0.76, 0.85, 1], [0.22 * k, 0.18 * k, 0.56 * k, 0]], HEADN: [number[], number[]] = [[0, 0.4, 0.74, 0.79, 0.9, 1], [0.24, 0.2, 0.17, 0.52, 0.44, 0]], LEAF = (k = 1): [number[], number[]] => [[0, 0.5, 1], [0.5 * k, 2.6 * k, 0]];
/** every kind of plant of one tile, stored in random rank order: thinning a tile out drops blades evenly */
function patchGeo(parts: Part[], seed: number) {
  const it: { p: Part; x: number; z: number; k: number; r: number }[] = []; parts.forEach((p, pi) => { const s = Math.max(1, Math.ceil(Math.sqrt(p.n))), sd = seed + pi * 17; for (let i = 0; i < p.n; i++) it.push({ p, x: ((i % s) + h2(i, 1, sd)) / s, z: clamp((((i / s) | 0) + h2(i, 2, sd)) / Math.ceil(p.n / s), 0, 1), k: h2(i, 3, sd), r: h2(i, 4, sd) }); }); it.sort((a, b) => a.k - b.k);
  let nv = 0, ni = 0; for (const { p } of it) { nv += p.t.length * 2 - 1; ni += (p.t.length * 2 - 3) * 3; } const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), B = new Float32Array(nv * 4), I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni); let k = 0, q = 0;
  it.forEach(({ p, x, z, r }, bi) => { const n = p.t.length - 1, o = k, rank = (bi + 0.5) / it.length; for (let i = 0; i <= n; i++) for (const sd of i === n ? [0] : [-1, 1]) { P.set([sd * p.w[i], p.t[i], p.kind], k * 3); N[k * 4 + 1] = 127; B.set([x, z, rank, r], k * 4); k++; } for (let i = 0; i < n; i++) { const a = o + i * 2; if (i < n - 1) { I.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], q); q += 6; } else { I.set([a, a + 1, a + 2], q); q += 3; } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(B, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
const HEADS: Record<MeadowFlower, { color: number; size: number; h: number }> = { daisy: { color: 0xf6f4ee, size: 0.02, h: 0.75 }, poppy: { color: 0xcf3a1c, size: 0.034, h: 1.15 }, buttercup: { color: 0xf2c100, size: 0.012, h: 0.95 }, cornflower: { color: 0x3a55d6, size: 0.019, h: 1.05 }, lupin: { color: 0x6b4fc0, size: 0.03, h: 1.3 }, clover: { color: 0xc77fae, size: 0.014, h: 0.6 }, gentian: { color: 0x3444b4, size: 0.02, h: 0.35 }, seed: { color: 0xc9b277, size: 0.02, h: 1.5 } };
/** tiny modelled heads (unit radius), merged with a stem */
function headGeo(kind: MeadowFlower, col: THREE.Color, G: Geo, seed: number, detail = 2) {
  const R = (i: number) => h2(i, 5, seed); const pet = (a: number, w: number, r0: number, r1: number, y0: number, y1: number, curl: number, k: number, c = col) => { const rows = detail === 2 ? 2 : 1, ids: number[] = []; for (let i = 0; i <= rows; i++) { const t = i / rows, r = r0 + (r1 - r0) * t, y = y0 + (y1 - y0) * t - curl * t * t, ww = w * Math.sin(Math.PI * (0.18 + 0.68 * t)); for (const s of [-1, 1]) { const x = Math.cos(a) * r - Math.sin(a) * ww * s, z = Math.sin(a) * r + Math.cos(a) * ww * s, sh = k * (0.72 + 0.33 * t); const ny = 1, nr = (y0 - y1) * 0.8; ids.push(G.v(x, y, z, Math.cos(a) * nr, ny, Math.sin(a) * nr, 0, 0, 0, 0, 0, 0, c.r * sh, c.g * sh, c.b * sh)); } } for (let i = 0; i < rows; i++) { const o = i * 2; G.quad(ids[o], ids[o + 1], ids[o + 3], ids[o + 2]); } };
  /** broad petal, hollow across and wavy at the rim: base colour, then a lighter rim */
  const bowl = (a: number, w: number, r0: number, r1: number, y0: number, y1: number, cup: number, k: number, base: THREE.Color, sd: number) => { const rows = 3, ids: number[] = [], ca = Math.cos(a), sa = Math.sin(a), nr = (y0 - y1) * 0.9; for (let i = 0; i <= rows; i++) { const t = i / rows, r = r0 + (r1 - r0) * Math.sin(t * 1.5), y = y0 + (y1 - y0) * Math.pow(t, 1.5), ww = w * Math.sin(Math.PI * (0.12 + 0.66 * Math.pow(t, 0.8))); for (const q of [-1, 0, 1]) { const rf = i === rows ? (h2(sd, q + 4, seed) - 0.5) * 0.16 : 0, lift = cup * ww * q * q, rr = r - (i === rows && q ? 0.1 * w : 0) + rf * 0.5, x = ca * rr - sa * ww * q, z = sa * rr + ca * ww * q, m = Math.min(1, Math.max(0, (t - 0.12) * 3.2)), sh = k * (0.66 + 0.4 * t) * (q ? 1.05 : 0.88); ids.push(G.v(x, y + lift + rf, z, ca * nr + sa * q * cup, 1, sa * nr - ca * q * cup, 0, 0, 0, 0, 0, 0, (base.r + (col.r - base.r) * m) * sh, (base.g + (col.g - base.g) * m) * sh, (base.b + (col.b - base.b) * m) * sh)); } } for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) { const o = i * 3 + j; G.quad(ids[o], ids[o + 1], ids[o + 4], ids[o + 3]); } };
  const dome = (r: number, y: number, h: number, c: THREE.Color, n = 6) => { const top = G.v(0, y + h, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, c.r, c.g, c.b); const ring: number[] = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283; ring.push(G.v(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a), 0.5, Math.sin(a), 0, 0, 0, 0, 0, 0, c.r * 0.6, c.g * 0.55, c.b * 0.5)); } for (let i = 0; i < n; i++) G.tri(top, ring[(i + 1) % n], ring[i]); };
  if (detail < 2) { const m = kind === 'lupin' || kind === 'seed'; if (detail === 0) { if (m) { const o = G.v(-0.4, -3, 0, 0, 1, 0.2, 0, 0, 0, 0, 0, 0, col.r, col.g, col.b); G.v(0.4, -3, 0.1, 0, 1, 0.2, 0, 0, 0, 0, 0, 0, col.r, col.g, col.b); G.v(0, 1, 0, 0, 1, 0.2, 0, 0, 0, 0, 0, 0, col.r, col.g, col.b); G.tri(o, o + 1, o + 2); } else for (const a of [0, 2.1, 4.2]) { const k = a ? 0.9 : 1.05, o = G.v(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, col.r * k, col.g * k, col.b * k); G.v(Math.cos(a) * 0.95, 0.35, Math.sin(a) * 0.95, 0, 1, 0, 0, 0, 0, 0, 0, 0, col.r * k, col.g * k, col.b * k); G.v(Math.cos(a + 2.1) * 0.95, 0.35, Math.sin(a + 2.1) * 0.95, 0, 1, 0, 0, 0, 0, 0, 0, 0, col.r * k, col.g * k, col.b * k); G.tri(o, o + 2, o + 1); } return; }
    if (m) { for (let i = 0; i < 9; i++) { const t = i / 9; pet(i * 2.4, 0.3 * (1 - t * 0.5) * (kind === 'seed' ? 0.4 : 1), 0.05, 0.6 * (1 - t * 0.7) * (kind === 'seed' ? 0.6 : 1), -3.2 + t * 3.8, -2.6 + t * 4, 0, 0.8 + R(i) * 0.4); } return; } const n = kind === 'daisy' || kind === 'cornflower' ? 6 : 5, cup = kind === 'poppy' ? 0.7 : kind === 'daisy' ? 0.1 : 0.45; for (let i = 0; i < n; i++) pet(i / n * 6.283, 0.55, 0.12, 0.95, 0, cup, 0, 0.85 + R(i) * 0.25); dome(0.27, 0.06, 0.16, kind === 'poppy' ? new THREE.Color(0x16120f) : kind === 'cornflower' ? new THREE.Color(0x4a2d8c) : kind === 'clover' ? col : new THREE.Color(0xe6a500), 4); return; }
  const Y = new THREE.Color(0xe6a500), D = new THREE.Color(0x16120f);
  if (kind === 'daisy') { for (let i = 0; i < 13; i++) pet(i / 13 * 6.283, 0.17, 0.25, 0.95 + R(i) * 0.12, 0.05, 0.12, 0.12, 0.9 + R(i + 9) * 0.2); dome(0.32, 0.05, 0.16, Y, 7); }
  else if (kind === 'poppy') { for (let i = 0; i < 4; i++) bowl(i / 4 * 6.283 + R(i) * 0.25, 0.86, 0.04, i % 2 ? 0.98 : 0.88, i % 2 ? 0 : 0.03, 0.5 + R(i) * 0.3, 0.32, 0.86 + R(i + 5) * 0.3, new THREE.Color(0x2a0806), i); dome(0.15, 0.08, 0.2, new THREE.Color(0x3a4a22), 6); }
  else if (kind === 'buttercup') { for (let i = 0; i < 5; i++) bowl(i / 5 * 6.283, 0.56, 0.05, 0.95, 0, 0.5, 0.35, 1, new THREE.Color(0xc98a00), i); dome(0.28, 0.08, 0.2, Y); }
  else if (kind === 'cornflower') { for (let i = 0; i < 9; i++) pet(i / 9 * 6.283, 0.3, 0.2, 0.8 + R(i) * 0.35, 0.1, 0.5, 0.1, 0.8 + R(i) * 0.4); dome(0.35, 0.1, 0.35, new THREE.Color(0x4a2d8c)); }
  else if (kind === 'gentian') { for (let i = 0; i < 5; i++) bowl(i / 5 * 6.283, 0.44, 0.12, 0.95, 0.4, 0.62, 0.2, 1, new THREE.Color(0x8fa6d8), i); for (let i = 0; i < 5; i++) pet(i / 5 * 6.283, 0.3, 0.1, 0.35, -0.7, 0.42, 0, 0.5); }
  else if (kind === 'clover') { for (let i = 0; i < 12; i++) pet(i * 2.4, 0.2, 0.1, 0.8, 0.1 + (i % 4) * 0.25, 0.3 + (i % 4) * 0.38, 0, 0.7 + R(i) * 0.4); }
  else if (kind === 'lupin') { for (let i = 0; i < 26; i++) { const t = i / 26, r = 0.62 * (1 - t * 0.8); const c = col.clone().lerp(new THREE.Color(0xe9dcff), R(i) * 0.25 + (1 - t) * 0.1); pet(i * 2.4, 0.26 * (1 - t * 0.5), 0.05, r, -3.4 + t * 4.6, -3.1 + t * 4.7, 0.05, 0.75 + R(i) * 0.4, c); } }
  else { for (let i = 0; i < 14; i++) { const t = i / 14; pet(i * 2.4, 0.07, 0.04, 0.3 * (1 - t * 0.6), -2.6 + t * 3, -2 + t * 3.2, 0, 0.8 + R(i) * 0.5); } }
}
type Fl = { kind: MeadowFlower; n: number; color: number; stem: number; h: number; size: number; salt: number; patch: number; /** colonies in a tile and their radius in tiles */ nc: number; cr: number };
/** all kinds of a tile in one geometry; detail 2 full heads, 1 simple, 0 speck */
function flowerPatch(list: Fl[], detail: number, seed: number) {
  const P: number[] = [], N: number[] = [], B: number[] = [], Hd: number[] = [], C: number[] = [], F: number[] = [], I: number[] = []; const stm = new THREE.Color(); const items: { f: Fl; b: number; rk: number; hs: Geo[] }[] = [];
  list.forEach((f, fi) => { const hs = [0, 1, 2].map(k => { const G = new Geo(); headGeo(f.kind, new THREE.Color(f.color), G, seed + k, detail); return G; }); for (let b = 0; b < f.n; b++) items.push({ f, b, rk: h2(b, 13, seed + fi * 5), hs }); }); items.sort((a, b) => a.rk - b.rk);
  const segs = detail === 2 ? 3 : 1; for (const { f, b, rk, hs } of items) { const sd = seed + f.salt * 10, cl = (h2(b, 14, sd) * f.nc) | 0, lone = h2(b, 15, sd) < 0.16, an = h2(b, 11, sd) * 6.283, ro = f.cr * Math.pow(h2(b, 12, sd), 0.8), x = lone ? h2(b, 16, sd) : h2(cl, 21, sd) + Math.cos(an) * ro, z = lone ? h2(b, 17, sd) : h2(cl, 22, sd) + Math.sin(an) * ro; /* colonies with a few strays */ stm.set(f.stem); const o = P.length / 3; if (detail) { for (let i = 0; i <= segs; i++) for (const s of i === segs ? [0] : [-1, 1]) { P.push(s, i / segs, 0); N.push(0, 1, 0); B.push(x, z, rk, 0); Hd.push(0, 0, 0, 0); C.push(stm.r, stm.g, stm.b); F.push(f.h, f.size, f.salt, f.patch); } for (let i = 0; i < segs; i++) { const a = o + i * 2; if (i < segs - 1) I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else I.push(a, a + 1, a + 2); } }
    const G = hs[b % 3], o2 = P.length / 3; for (let i = 0; i < G.count; i++) { P.push(0, 1, 0); N.push(G.n[i * 3], G.n[i * 3 + 1], G.n[i * 3 + 2]); B.push(x, z, rk, 0); Hd.push(G.p[i * 3], G.p[i * 3 + 1], G.p[i * 3 + 2], f.kind === 'lupin' || f.kind === 'seed' || f.kind === 'clover' ? 2 : 1); C.push(G.c[i * 3], G.c[i * 3 + 1], G.c[i * 3 + 2]); F.push(f.h, f.size, f.salt, f.patch); } for (const i of G.i) I.push(o2 + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setAttribute('aHead', new THREE.Float32BufferAttribute(Hd, 4)); g.setAttribute('aFl', new THREE.Float32BufferAttribute(F, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
/** what a terrain needs to look like the grass that grows on it, see dressGround() */
export interface GrassField { tG: THREE.Texture; area: THREE.Vector4; col: THREE.Color; tip: THREE.Color; /** how far blades are drawn; grass share where the ground starts and ends to take their colour */ reach: THREE.Vector3; /** the two commonest flowers seen from afar: colour, and which noise their colonies follow (0 = none) */ drift: THREE.Vector4[] }
export interface Grass { object: THREE.Group; field: GrassField; update(dt: number, cameraPos: THREE.Vector3): void; dispose(): void }
export function createGrass(o: GrassOpts): Grass {
  const A = typeof o.area === 'number' ? { minX: -o.area, maxX: o.area, minZ: -o.area, maxZ: o.area } : o.area; const W = A.maxX - A.minX, D = A.maxZ - A.minZ, qd = o.quality?.density ?? 1, H = o.height ?? 0.35, seed = o.seed ?? 1;
  const rx = Math.min(640, Math.ceil(W / 0.5) + 1), rz = Math.min(640, Math.ceil(D / 0.5) + 1), gd = new Float32Array(rx * rz * 2) /* height, mask */, gf = new Float32Array(rx * rz * 4) /* + slope */; let hmin = 1e9, hmax = -1e9;
  for (let j = 0; j < rz; j++) for (let i = 0; i < rx; i++) { const x = A.minX + (i + 0.5) / rx * W, z = A.minZ + (j + 0.5) / rz * D, h = o.heightAt(x, z), k = (j * rx + i) * 2; gd[k] = h; gd[k + 1] = o.mask ? clamp(o.mask(x, z)) : 1; if (gd[k + 1] > 0) { hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); } }
  { const sx = W / rx, sz = D / rz, e = 2; for (let j = 0; j < rz; j++) for (let i = 0; i < rx; i++) { const k = j * rx + i, a = j * rx + Math.max(0, i - e), b = j * rx + Math.min(rx - 1, i + e), c = Math.max(0, j - e) * rx + i, d = Math.min(rz - 1, j + e) * rx + i; gf[k * 4] = gd[k * 2]; gf[k * 4 + 1] = gd[k * 2 + 1]; gf[k * 4 + 2] = (gd[a * 2] - gd[b * 2]) / (2 * e * sx); gf[k * 4 + 3] = (gd[c * 2] - gd[d * 2]) / (2 * e * sz); } }
  const tG = new THREE.DataTexture(gf, rx, rz, THREE.RGBAFormat, THREE.FloatType); tG.minFilter = tG.magFilter = THREE.LinearFilter; tG.needsUpdate = true;
  const uZoom = { value: 1 }; let want = 1; const uCam = { value: new THREE.Vector3(0, 1e5, 0) }, uGA = { value: new THREE.Vector4(A.minX, A.minZ, W, D) }, uCol = new THREE.Color(o.color ?? 0x4a6424), uTip = new THREE.Color(o.tip ?? 0x9aa84c), uDry = new THREE.Color(o.dry ?? 0xc2a765); const range = o.range ?? 110, dens = (o.density ?? 320) * qd;
  const R0 = Math.min(6.8, range * 0.35), R1 = Math.min(14.5, range * 0.6); const bw = o.width ?? clamp(H * 0.0122, 0.002, 0.0065), lf = o.leaves ?? 0.25, sh = o.heads ?? 0.5, lush = o.lush ?? 0; const part = (rho: number, tile: number, kind: number, [t, w]: [number[], number[]]): Part => ({ n: Math.round(rho * tile * tile), kind, t, w });
  // dense and fine at your feet; further out fewer, broader blades, because a low view looks through ever more of them
  const rings = [ { tile: 4, w: bw, r: [-2, -1, R0 * 0.55, R0], p: (T: number) => [part(dens * (1 + lush), T, 1, BLADE(3)), part(dens * (1 + 4 * lush), T, 0, BLADE(1, 1.7)), part(dens * 0.1 * sh, T, 2, HEADN), part(dens * 0.7 * lf, T, 3, LEAF())] },
    { tile: 8, w: bw * 2.3, r: [R0 * 0.5, R0 * 0.95, R1 * 0.62, R1], p: (T: number) => [part(dens * 0.5, T, 1, BLADE(2)), part(dens * 0.42, T, 0, BLADE(1, 1.8)), part(dens * 0.06 * sh, T, 2, HEAD(0.8)), part(dens * 0.08 * lf, T, 3, LEAF())] },
    { tile: 22, w: bw * 6.2, r: [R1 * 0.55, R1 * 0.95, range * 0.6, range], p: (T: number) => [part(dens * 0.115, T, 1, BLADE(1)), part(dens * 0.03 * sh, T, 2, [[0.5, 1], [0.34, 0]])] } ];
  type Set_ = { base: number[]; ringU: THREE.Vector4; tile: number; ring: number[]; geo: THREE.BufferGeometry[]; mat: THREE.Material; pool: THREE.Mesh[]; tris: number; n: number }; const sets: Set_[] = []; const group = new THREE.Group(); group.name = 'grass'; group.userData.noReflect = true;
  const face = o.face ?? [0, 0], uFace = new THREE.Vector4(face[0], face[1], o.face ? 0.55 : 0, 0);
  const mk = (geo: THREE.BufferGeometry, tile: number, r: number[], sz: THREE.Vector4, fl: boolean, clump: number): Set_ => {
    const ringU = new THREE.Vector4(...(r as [number, number, number, number])); const mat = patchLeaf(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide }), { taps: 1, key: 'grass' + (fl ? 'F' : ''), bent: true, vertPars: (fl ? 'attribute vec3 color;' : '') + PARS, vertNormal: NORMAL, vert: 'transformed=gP-modelMatrix[3].xyz;', fragPars: 'varying vec4 vG; varying vec3 vGC;', frag: FRAG,
      uniforms: { tMacro: { value: macroTexture() }, tG: { value: tG }, uGA, uCam, uZoom, uRing: { value: ringU }, uSz: { value: sz }, uCol: { value: uCol }, uTip: { value: uTip }, uDry: { value: uDry }, uFace: { value: uFace }, uMix: { value: new THREE.Vector4(o.dryness ?? 0.12, o.dew ?? 0, clump, seed * 0.13) } } }, false);
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.onBeforeCompile = (s, r) => { prev.call(mat, s, r); s.fragmentShader = meadowLight(s.fragmentShader); }; mat.customProgramCacheKey = () => 'meadow:' + key;
    mat.defines = { ...mat.defines, STANDARD: '', ...(fl ? { FLOWERS: '' } : {}) }; const s = { tile, ring: r, base: r.slice(), ringU, geo: variants(geo), mat, pool: [], tris: (geo.index!.count / 3) | 0, n: 0 }; sets.push(s); return s; };
  rings.slice(0, o.rings ?? 3).forEach((r, i) => mk(patchGeo(r.p(r.tile), seed + i), r.tile, r.r, new THREE.Vector4(r.tile, H, 0, r.w), false, o.clump ?? 1));
  const fls = (o.flowers ?? []).map((f, i) => { const hd = HEADS[f.kind]; return { kind: f.kind, d: f.density * qd, color: f.color ?? hd.color, stem: f.kind === 'seed' ? 0xb79c62 : 0x5b7034, h: f.height ?? H * hd.h, size: hd.size, salt: 3.1 * i + 1, patch: f.patch ?? 0.8 }; });
  if (fls.length) [{ t: 4, d: 1, k: 1, det: 2, r: [-2, -1, 3.4, 5.2] }, { t: 8, d: 0.4, k: 1.15, det: 1, r: [3.2, 5, 10, 14.5] }, { t: 24, d: 0.18, k: 1.5, det: 0, r: [9.6, 14, range * 0.55, range * 0.85] }].forEach((c, i) => mk(flowerPatch(fls.map(f => ({ ...f, n: Math.min(1700, Math.max(1, Math.round(f.d * c.d * c.t * c.t))), size: f.size * c.k, nc: Math.max(2, Math.round(c.t * c.t * 0.16)), cr: 0.95 / c.t })), c.det, seed + 40 + i * 9), c.t, c.r, new THREE.Vector4(c.t, H, 0, 0), true, 0));
  const clock = windClock(); let lx = 1e9, lz = 1e9, ly = 1e9; const cellY = (x: number, z: number, t: number) => { let a = 1e9, b = -1e9, m = 0; for (let j = 0; j <= 3; j++) for (let i = 0; i <= 3; i++) { const u = clamp(Math.floor((x + i / 3 * t - A.minX) / W * rx), 0, rx - 1), v = clamp(Math.floor((z + j / 3 * t - A.minZ) / D * rz), 0, rz - 1), k = (v * rx + u) * 2; a = Math.min(a, gd[k]); b = Math.max(b, gd[k]); m = Math.max(m, gd[k + 1]); } return [a, b, m]; };
  const place = (c: THREE.Vector3) => { for (const s of sets) { let n = 0; const t = s.tile, R = s.ring[3], x0 = Math.floor((c.x - R) / t), x1 = Math.floor((c.x + R) / t), z0 = Math.floor((c.z - R) / t), z1 = Math.floor((c.z + R) / t);
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = i * t, z = j * t; if (x + t < A.minX || x > A.maxX || z + t < A.minZ || z > A.maxZ) continue; const [a, b, m] = cellY(x, z, t); if (m < 0.02) continue; const dy = Math.max(0, c.y - b, a - c.y), nx = Math.max(x - c.x, 0, c.x - x - t), nz = Math.max(z - c.z, 0, c.z - z - t), near = Math.hypot(nx, nz, dy), far = Math.hypot(Math.max(Math.abs(x - c.x), Math.abs(x + t - c.x)), Math.max(Math.abs(z - c.z), Math.abs(z + t - c.z)), Math.max(Math.abs(c.y - a), Math.abs(c.y - b))); if (near > R || far < s.ring[0]) continue;
        let me = s.pool[n]; if (!me) { me = new THREE.Mesh(s.geo[3], s.mat); me.receiveShadow = true; me.matrixAutoUpdate = false; me.onBeforeRender = (_r, _s, c) => { const p = c as THREE.PerspectiveCamera; if (p.isPerspectiveCamera && !p.userData.mirror) { const z = 0.6 / Math.tan(p.fov * 0.00872665); want = z < 1.7 ? 1 : z < 2.6 ? 1.5 : 2; } }; me.userData.noReflect = true; me.raycast = () => {}; group.add(me); s.pool.push(me); } me.visible = true; const lo = s.ring[2], hi = s.ring[3], w = near <= lo ? 1 : 1 - clamp((near - lo) / (hi - lo)) ** 2 * (3 - 2 * clamp((near - lo) / (hi - lo))); me.geometry = s.geo[clamp(Math.ceil((w * m * 1.14 + 0.03) * 4) - 1, 0, 3)]; me.position.set(x, a, z); me.updateMatrix(); me.matrixWorldNeedsUpdate = true; n++; }
      for (let k = n; k < s.pool.length; k++) s.pool[k].visible = false; s.n = n; } };
  // generous vertical bounds: shared geometry, tile y = lowest ground in the tile
  let span = 0; for (const s of sets) { let m = 0; for (let z = A.minZ; z < A.maxZ; z += s.tile) for (let x = A.minX; x < A.maxX; x += s.tile) { const [a, b, k] = cellY(x, z, s.tile); if (k > 0.02) m = Math.max(m, b - a); } span = m; const bb = new THREE.Box3(new THREE.Vector3(-0.5, -span * 0.4 - 0.3, -0.5), new THREE.Vector3(s.tile + 0.5, span + H * 2.2, s.tile + 0.5)); for (const g of s.geo) { g.boundingBox = bb; g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); } }
  if (o.wind !== undefined) wind.uWind.value = o.wind;
  return { object: group, field: { tG, area: uGA.value, col: uCol, tip: uTip, reach: new THREE.Vector3(range, ...(o.turf ?? [0.1, 0.62])), drift: [0, 1].map(i => { const f = fls[i], c = new THREE.Color(f?.color ?? 0); return new THREE.Vector4(c.r, c.g, c.b, f?.salt ?? 0); }) }, update(dt, c) { clock(dt); uCam.value.copy(c); if (want !== uZoom.value) { uZoom.value = want; lx = 1e9; for (const s of sets) { const far = s.base[3] > range * 0.8; s.ring = s.base.map((v, i) => v < 0 ? v : far && i > 1 ? v : Math.min(v * want, range * (i > 1 ? 0.98 : 0.93))); s.ringU.fromArray(s.ring); } } if (Math.abs(c.x - lx) + Math.abs(c.z - lz) + Math.abs(c.y - ly) > 0.5) { lx = c.x; lz = c.z; ly = c.y; place(c); } }, dispose() { sets.forEach(s => { s.geo.forEach(g => g.dispose()); s.mat.dispose(); }); tG.dispose(); group.removeFromParent(); } };
}
/** Paints a terrain like the grass growing on it: moss and old leaves in the same colours between the stems, and beyond the last blade the same meadow, lit by the same function.
 *  Works on any material whose shader knows the world position (vTW) and normal (tN) of a fragment. */
export function dressGround(root: THREE.Object3D, fields: GrassField[]) {
  const done = new Set<THREE.Material>(), n = fields.length; root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (!m || Array.isArray(m) || done.has(m)) return; done.add(m); const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => { prev.call(m, s, r); if (!s.fragmentShader.includes('vTW') || !s.fragmentShader.includes('tMacro') || !s.fragmentShader.includes('#include <color_fragment>')) return; Object.assign(s.uniforms, { uGF: { value: fields.map(f => f.tG) }, uGFA: { value: fields.map(f => f.area) }, uGFC: { value: fields.map(f => f.col) }, uGFT: { value: fields.map(f => f.tip) }, uGFR: { value: fields.map(f => f.reach) }, uGFD: { value: fields.flatMap(f => f.drift) } });
      s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n uniform sampler2D uGF[${n}]; uniform vec4 uGFA[${n}]; uniform vec3 uGFC[${n}],uGFT[${n}]; uniform vec3 uGFR[${n}]; uniform vec4 uGFD[${n * 2}]; float gK=0.;\n float gColony(vec2 b,float s){ return smoothstep(.5,.62,(texture2D(tMacro,b*.043+s*.37).g-.5)*1.7+.5+(texture2D(tMacro,b*.011+s*.21).r-.5)*.9); }\n vec3 uCol,uTip;\n${TONE}\n${LIGHT}
 void RE_Direct_Ground(const in IncidentLight L,const in vec3 a,const in vec3 b,const in vec3 c,const in vec3 d,const in PhysicalMaterial m,inout ReflectedLight r){ ReflectedLight p=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.)),q=p; if(gK<.99) RE_Direct_Physical(L,a,b,c,d,m,p); if(gK>.01) RE_Direct_Grass(L,a,b,c,d,m,q); r.directDiffuse+=mix(p.directDiffuse,q.directDiffuse,gK); r.directSpecular+=p.directSpecular*(1.-gK); }
 void RE_IndirectDiffuse_Ground(const in vec3 i,const in vec3 a,const in vec3 b,const in vec3 c,const in vec3 d,const in PhysicalMaterial m,inout ReflectedLight r){ ReflectedLight p=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.)),q=p; RE_IndirectDiffuse_Physical(i,a,b,c,d,m,p); RE_IndirectDiffuse_Grass(i,a,b,c,d,m,q); r.indirectDiffuse+=mix(p.indirectDiffuse,q.indirectDiffuse,gK); }
 void RE_IndirectSpecular_Ground(const in vec3 R,const in vec3 i,const in vec3 e,const in vec3 a,const in vec3 b,const in vec3 c,const in vec3 d,const in PhysicalMaterial m,inout ReflectedLight r){ ReflectedLight p=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.)),q=p; RE_IndirectSpecular_Physical(R,i,e,a,b,c,d,m,p); RE_IndirectSpecular_Grass(R,i,e,a,b,c,d,m,q); r.indirectDiffuse+=mix(p.indirectDiffuse,q.indirectDiffuse,gK); r.indirectSpecular+=mix(p.indirectSpecular,q.indirectSpecular,gK); }
#undef RE_Direct\n#define RE_Direct RE_Direct_Ground\n#undef RE_IndirectDiffuse\n#define RE_IndirectDiffuse RE_IndirectDiffuse_Ground\n#undef RE_IndirectSpecular\n#define RE_IndirectSpecular RE_IndirectSpecular_Ground`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n { vec2 gb=vTW.xz; float gd=length(vViewPosition); float gm=0.,rc=30.; vec2 gq=vec2(.1,.62); vec4 dA=vec4(0.),dB=vec4(0.); ${fields.map((_, i) => `{ vec2 q=(gb-uGFA[${i}].xy)/uGFA[${i}].zw; if(min(min(q.x,q.y),min(1.-q.x,1.-q.y))>0.){ float k=texture2D(uGF[${i}],q).g; if(k>gm){ gm=k; uCol=uGFC[${i}]; uTip=uGFT[${i}]; rc=uGFR[${i}].x; gq=uGFR[${i}].yz; dA=uGFD[${i * 2}]; dB=uGFD[${i * 2 + 1}]; } } }`).join(' ')}
  if(gm>.01){ vec4 f=gField(gb); vec3 fine=texture2D(tMacro,gb*.41).rgb; float far=smoothstep(3.,min(26.,rc*.7),gd), lit=dot(diffuseColor.rgb,vec3(.35,.55,.1)); gm*=.72+.56*fine.g; gK=smoothstep(gq.x,gq.y,gm); vec3 th=mix(uCol,uTip,.3)*vec3(1.22,.98,.86); vec3 near=mix(diffuseColor.rgb*vec3(1.1,1.12,.78),mix(gTone(f,.1,fine.r),th,smoothstep(.36,.72,fine.b)*.75)*clamp(lit/.06,.4,1.5),.46); vec3 away=gTone(f,.62+(fine.b-.5)*.5,fine.r)*mix(1.,.72+.56*fine.b,smoothstep(90.,20.,gd)); if(far>.3){ away*=mix(.76,1.26,texture2D(tMacro,gb*.087).b); if(dA.w>0.) away=mix(away,dA.rgb,.13*gColony(gb,dA.w)); if(dB.w>0.) away=mix(away,dB.rgb,.1*gColony(gb,dB.w)); } away*=mix(1.,.74,step(.3,gq.x)); gCol=mix(near,away,far); gTr=gThru(gCol)*mix(.3,.9,far); gAo=mix(.62,.86,far); gHi=mix(.3,.86,far); gSh=mix(.02,.07,far); diffuseColor.rgb=mix(diffuseColor.rgb,gCol,gK); } }`)
        .replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.a=max(gl_FragColor.a,gK*.8);'); };
    m.customProgramCacheKey = () => key + 'grass' + n; m.needsUpdate = true; });
}
void WIND_GLSL;
