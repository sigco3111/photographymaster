/** One patched MeshStandardMaterial for every animal: vertex-painted base coat + per-pixel bind-space pattern, fur strands, hide wrinkles, eyes, back-lit fur rim. */
import * as THREE from 'three'; import { Rng } from '../../core/rng'; import { noise3 } from './builder';

export type Pattern = 'plain' | 'zebra' | 'giraffe' | 'cheetah' | 'elephant' | 'hide' | 'feather' | 'spots' | 'tabby';
export interface CoatOpts { pattern: Pattern; /** second colour of the pattern */ dark?: number; light?: number; /** hairs: detail frequency (1/m of the noise tile) */ hairScale?: number; hairLen?: number; hairBump?: number; /** pattern cells per metre */ cell?: number; iris?: number; irisEdge?: number; pupil?: 'round' | 'bar' | 'slit' | 'dark'; pupilSize?: number; rim?: number; sheen?: number; bump?: number; /** crisp per-pixel bind-space marks (mouth line, nostrils, tear marks): [a, b, radius, colour, strength, depth m, softness] ; mirrored in x */ inks?: Ink[]; /** head origin f, y and scale: enables nose folds while the mouth is open */ snarl?: [number, number, number]; /** shell fur on the hero mesh: hair length m, thinner strands by this factor (1 = hairScale) */ fur?: number; furFine?: number; /** rib cage showing through: f front..back, y low..high, spacing, slant, relief m */ ribs?: { f0: number; f1: number; y0: number; y1: number; gap: number; slant: number; amp: number } }
export type Ink = [[number, number, number?], [number, number, number?], number, number, number?, number?, number?];

let noiseTex: THREE.Data3DTexture | null = null, hairTex: THREE.DataTexture | null = null;
/** RGBA 32³: R perlin(8 cells) G white noise B perlin offset A voronoi crack distance (F2-F1, 5 cells) */
function noise3D() {
  if (noiseTex) return noiseTex; const N = 32, d = new Uint8Array(N * N * N * 4), rng = new Rng(77); const g: number[] = []; const C = 8; for (let i = 0; i < C * C * C * 2; i++) g.push(rng.next()); const V = 5, vp: number[] = []; for (let i = 0; i < V * V * V * 3; i++) vp.push(rng.next());
  const val = (x: number, y: number, z: number, o: number) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k); let r = 0; for (let n = 0; n < 8; n++) { const u = n & 1, v = (n >> 1) & 1, w = n >> 2; r += g[o + ((i + u) % C) + C * (((j + v) % C) + C * ((k + w) % C))] * (u ? a : 1 - a) * (v ? b : 1 - b) * (w ? c : 1 - c); } return r; };
  for (let k = 0, q = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, q += 4) {
    const x = i / N, y = j / N, z = k / N; d[q] = 255 * val(x * C, y * C, z * C, 0); d[q + 1] = 255 * rng.next(); d[q + 2] = 255 * val(x * C, y * C, z * C, C * C * C);
    let f1 = 9, f2 = 9; const px = x * V, py = y * V, pz = z * V, ci = Math.floor(px), cj = Math.floor(py), ck = Math.floor(pz); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const I = ci + a, J = cj + b, K = ck + c, m = (((I + V) % V) + V * (((J + V) % V) + V * ((K + V) % V))) * 3; const e = Math.hypot(I + vp[m] - px, J + vp[m + 1] - py, K + vp[m + 2] - pz); if (e < f1) { f2 = f1; f1 = e; } else if (e < f2) f2 = e; } d[q + 3] = 255 * Math.min(1, (f2 - f1) * 1.6);
  }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.userData.shared = true; return (noiseTex = t);
}
/** 4 tuft variants side by side. R coverage, G per-strand shade */
function strands() {
  if (hairTex) return hairTex; const w = 512, h = 256, d = new Uint8Array(w * h * 4), rng = new Rng(5); for (let q = 0; q < 4; q++) for (let s = 0; s < 40; s++) {
    const x0 = 64 + (rng.next() + rng.next() - 1) * 56, clump = 30 + 34 * Math.floor(rng.next() * 3), lean = rng.range(-14, 14), wave = rng.range(-5, 5), len = 0.45 + 0.55 * Math.sqrt(rng.next()), sh = rng.range(0.4, 1), th = rng.range(1.2, 2.5); for (let y = 0; y < h * len; y++) { const t = y / (h * len), cx = x0 + (clump - x0) * 0.62 * t * t + lean * t * t + wave * Math.sin(t * 5), r = th * (1 - t * t * 0.8) + 0.25; for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(127, cx + r + 1); x++) { const c = Math.max(0, Math.min(1, r + 0.5 - Math.abs(x - cx))), i = (y * w + q * 128 + x) * 4; if (c * 255 > d[i]) { d[i] = c * 255; d[i + 1] = 255 * sh * (0.75 + 0.25 * (1 - Math.abs(x - cx) / (r + 1))); } } } }
  for (let i = 0; i < w * h; i++) { d[i * 4 + 3] = 255; if (!d[i * 4]) d[i * 4 + 1] = 190; } const t = new THREE.DataTexture(d, w, h); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; t.userData.shared = true; return (hairTex = t);
}
const V_PARS = /* glsl */`
attribute vec4 aCol; attribute vec4 aPat; attribute vec3 aMisc; attribute vec3 aFlow; varying vec4 vCol; varying vec4 vPat; varying vec3 vMisc; varying vec3 vFlow; varying vec3 vBind; varying vec2 vCUv;
#ifdef SHELL
uniform vec4 uFur; varying vec2 vSh;
#endif
`;
/** shell fur: one instance per layer, outermost first (what it covers is rejected early); the hair leans along the coat and hangs a little */
const V_SHELL = /* glsl */`
#ifdef SHELL
{ float h=1.-float(gl_InstanceID)/max(uFur.y,1.), L=uFur.x*uv.x; vSh=vec2(h,L); vec3 fd=aFlow-normal*dot(aFlow,normal); fd/=max(length(fd),1e-3); transformed+=normal*(L*h*.84)+(fd+vec3(0.,-.3,0.))*(L*h*h*.75); }
#endif
`;
const F_PARS = /* glsl */`
varying vec4 vCol; varying vec4 vPat; varying vec3 vMisc; varying vec3 vFlow; varying vec3 vBind; varying vec2 vCUv;
float gVe=0.; vec2 gDH=vec2(0.); /* bump slope measured per pixel, for relief too fine for 2x2 derivatives */ uniform highp sampler3D tN; uniform sampler2D tHair; uniform vec4 uHair; /* scale, len, bump, contrast */ uniform vec3 uDark, uLight, uIris, uIrisEdge; uniform vec4 uP; /* cell, pupil type, pupil size, seed */ uniform vec4 uQ; /* rim, sheen, bump, fuzz */ uniform vec3 uTint; uniform vec4 uWr; uniform float uUnder; float gH; float gHair;
#ifdef SHELL
uniform vec4 uFur; varying vec2 vSh;
#endif
#ifdef RIBS
uniform vec4 uRib0, uRib1; /* z front, z back, y low, y high ; spacing, slant, relief */
#endif
#ifdef INKS
uniform vec4 uInkA[INKS]; uniform vec4 uInkB[INKS]; uniform vec4 uInkC[INKS]; uniform float uInkS[INKS]; uniform float uInkZ;
#endif
vec3 h33(vec3 p){ uvec3 q=uvec3(ivec3(p)+32768)*uvec3(1597334673U,3812015801U,2798796415U); q=(q.x^q.y^q.z)*uvec3(1597334673U,3812015801U,2798796415U); return vec3(q)*(1./4294967295.); }
/* F1, F2, id, */ vec4 voro(vec3 p){ vec3 i=floor(p), f=p-i; float a=9.,b=9.; vec3 id=vec3(0.); for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 o=vec3(x,y,z), r=o+h33(i+o)-f; float d=dot(r,r); if(d<a){b=a;a=d;id=i+o;} else if(d<b)b=d; } return vec4(sqrt(a),sqrt(b),h33(id+7.).xy); }
const mat3 RN=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
float lic(vec3 p, vec3 d, float s){ p=RN*p; d=RN*d; float a=0.; d*=1.25/32.; p*=s; for(int i=-4;i<5;i++) a+=texture(tN,p+d*float(i)).g; return a/9.; }
`;
const F_COLOR = /* glsl */`
#ifdef SHELL
 float shA, shN; { vec3 q=RN*(vBind*uHair.x*uFur.z); /* short coats (face, legs) have finer hair; without this they look like pebbles */ float kf=smoothstep(.0035,.0095,vSh.y); shN=texture(tN,q).g; if(kf<.99) shN=mix(texture(tN,q*2.4+.4).g,shN,kf); float t=vSh.x/(.5+.85*texture(tN,vBind*uHair.x*.21+.37).r); shA=shN-mix(.12,.80,t*(.55+.45*t)); shA=clamp(shA/max(fwidth(shN),.04)+.5,0.,1.); if(vMisc.z>.1||vSh.y<.0011||shA<.12) discard; }
#endif
gH=0.; gHair=vMisc.y; diffuseColor.rgb=vCol.rgb*uTint; float aoV=vCol.a; vec3 P=vBind; vec3 fl=normalize(vFlow+1e-4); float px=length(fwidth(P)); vec4 nA=texture(tN,P*.55+uP.w), nB=texture(tN,P*2.3+uP.w*1.7);
#ifdef CARDS
 if(vMisc.z>2.5){ float an=vPat.x, r=vPat.y, kind=vPat.z; float vn=abs(fract(an)-.5)*2.; float aa=fwidth(an)*2.+.02; vec3 w=diffuseColor.rgb; if(vMisc.z<3.5){ float vein=smoothstep(1.-.16-aa,1.-.05,vn)*step(.12,r)+smoothstep(.09,.05,abs(r-.5+.06*sin(an*6.28)))*.8*kind; float mar=smoothstep(.76,.82,r+.03*sin(an*6.283)); w*=mix(1.25,.8,r); w=mix(w,uDark,clamp(max(vein,mar),0.,1.)); vec2 q=vec2((fract(an*2.)-.5)*.16*r,0.); float d1=length(vec2(q.x,r-.94)), d2=length(vec2(q.x,r-.86)); w=mix(w,uLight,(1.-smoothstep(.014,.022,d1))+(1.-smoothstep(.016,.026,d2))*step(.3,kind+.5)); diffuseColor.a=1.; } else { float vein=smoothstep(.8,.95,vn)+smoothstep(.95,.98,r); diffuseColor.a=mix(.36+.12*texture(tN,P*200.).g,1.,vein); w=mix(vec3(.55,.5,.4),vec3(.12,.08,.04),vein); } diffuseColor.rgb=w; gHair=.35;
 } else if(vMisc.z>1.5){ // feather
  float s=abs(vCUv.x*2.-1.), t=vCUv.y; float w=min(1.,.55+t*1.6)*sqrt(max(0.,1.-pow(max(0.,(t-.62)/.38),2.2))); { float tp=min(1.,.6+t*1.8)*mix(1.,.62,smoothstep(.34,.56,t))*sqrt(max(0.,1.-pow(max(0.,(t-.5)/.5),1.7))); w=mix(w,tp,clamp(vPat.y,0.,1.)); } float barb=texture(tN,vec3(vCUv.y*3.+s*.9,vCUv.x*.4,vPat.x*3.7)*2.).g; float cut=w-(barb-.5)*.12; diffuseColor.a=smoothstep(-.02,.05,cut-s)*step(.001,w);
  float ra=1.-smoothstep(.02,.07,s); float line=sin((t*40.+s*14.)*3.1416); diffuseColor.rgb*=.9+.12*line*(1.-smoothstep(.002,.02,px*2.)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.45+.04,ra*.7); diffuseColor.rgb*=mix(.72,1.,smoothstep(0.,.35,w-s)); gHair=.25;
 } else { vec4 h=texture2D(tHair,vec2(vCUv.x,vCUv.y*.98+.01)); diffuseColor.a=h.r*1.25; diffuseColor.rgb*=mix(.5,1.25,h.g); gHair=1.; }
#else
if(vMisc.z>.5){ // eyeball
 vec3 e=normalize(vPat.xyz); float a=acos(clamp(e.z,-1.,1.)), an=atan(e.y,e.x); float fib=texture(tN,vec3(cos(an),sin(an),a*.25)*1.3).r; float R=.82; float pr=uP.z; vec2 q=e.xy; float pd= uP.y<.5? length(q)/pr : uP.y<1.5? length(q/vec2(1.75,.72))/pr : length(q/vec2(.34,1.5))/pr; 
 vec3 iris=mix(uIris*(.55+.9*fib),uIrisEdge,smoothstep(.45,.95,a/R)); iris*=mix(.5,2.1,smoothstep(.6,-.7,e.y)); /* the lid shades the top, the cornea gathers light below */ vec3 c=mix(vec3(.10,.07,.055),iris,1.-smoothstep(R*.94,R,a)); c=mix(vec3(.002),c,smoothstep(.85,1.08,pd)); diffuseColor.rgb=c; aoV=1.; gHair=0.;
}
#ifndef PAT_FEATHER
else {
 float str=vPat.w; vec3 base=diffuseColor.rgb;
 #ifdef SHELL
  float rag=shN;
 #else
  float rag=lic(P,fl,uHair.x);
 #endif
 #ifdef PAT_ZEBRA
  float ph=vPat.x+(nA.r-.5)*.55+(nB.r-.5)*.16+(rag-.5)*.10; float duty=vPat.y; float fr=abs(fract(ph)-.5)*2.; float aa=max(fwidth(ph)*1.4,.05); float bl=smoothstep(duty-aa,duty+aa,fr); vec3 dk=uDark*(.8+.5*nB.b); diffuseColor.rgb=mix(base,mix(base,dk,bl),str); float sh=smoothstep(.0,.16,fr)-smoothstep(.0,.0,fr); diffuseColor.rgb=mix(diffuseColor.rgb*mix(vec3(1.),vec3(.80,.72,.62),(1.-smoothstep(.02,.2,fr))*vPat.z),diffuseColor.rgb,bl);
 #endif
 #ifdef PAT_GIRAFFE
  vec3 q=vPat.xyz*uP.x+(vec3(nB.r,nB.b,nA.b)-.5)*.42; vec4 v=voro(q); float e=v.y-v.x+(rag-.5)*.05; float wd=mix(.07,.13,nA.b); float aa=max(fwidth(e),.02); float patch_=smoothstep(wd-aa,wd+aa,e); vec3 pc=mix(uDark,uDark*vec3(1.55,1.4,1.25),v.z); pc*=mix(1.18,.82,smoothstep(.1,.55,e)); diffuseColor.rgb=mix(base,pc,patch_*str);
 #endif
 #ifdef PAT_CHEETAH
  vec3 q=vPat.xyz*uP.x; vec4 v=voro(q); float r=mix(.24,.36,v.z)+(nB.r-.5)*.1+(rag-.5)*.14; float aa=max(fwidth(v.x),.03); float sp=1.-smoothstep(r-aa,r+aa,v.x); diffuseColor.rgb=mix(base,uDark,sp*str);
 #endif
 #ifdef PAT_SPOTS
  vec3 q=vPat.xyz*uP.x; vec4 v=voro(q); float aa=max(fwidth(v.x),.05); float sp=(1.-smoothstep(.2-aa,.2+aa,v.x))*step(.35,v.z); diffuseColor.rgb=mix(base,uLight,sp*str*.8);
 #endif
 #ifdef PAT_TABBY
  float ph=vPat.x+(nA.r-.5)*1.1+(nB.r-.5)*.5+(rag-.5)*.3; float fr=abs(fract(ph)-.5)*2.; float bl=smoothstep(.45,.75,fr); diffuseColor.rgb=mix(base,uDark,bl*str);
 #endif
 #if defined(PAT_ELEPHANT)||defined(PAT_HIDE)
  // folds: rings across the limb/trunk (phase aPat.x) + crazed skin + pores + dust
  vec4 vh=voro(P*uP.x*2.6+(nB.rgb-.5)*.5+(nA.rgb-.5)*.6); float cr1=vh.y-vh.x, cr2=texture(tN,P*uP.x*1.7+nA.rgb*.1).a, pore=texture(tN,P*uP.x*4.1).g; vec3 pw=P+(nB.rgb-.5)*.05/uP.x; vec4 c1=texture(tN,pw*uP.x*4.7), c2=texture(tN,RN*pw*uP.x*10.3+.3); float pn=px*uP.x*.6, n1=(1.-smoothstep(.02,.36,c1.a))*.7*(1.-smoothstep(.003,.009,pn)), n2=(1.-smoothstep(.04,.42,c2.a))*.4*(1.-smoothstep(.0011,.0032,pn)), net=n1+n2, netB=n2*(1.-smoothstep(.0004,.0013,pn)); { vec3 q1=pw*uP.x*4.7, qx=dFdx(P)*uP.x*4.7, qy=dFdy(P)*uP.x*4.7; gDH-=(vec2(smoothstep(.02,.36,c1.a))-vec2(smoothstep(.02,.36,texture(tN,q1+qx).a),smoothstep(.02,.36,texture(tN,q1+qy).a)))*.0052*vPat.z*uQ.z*(1.-smoothstep(.0035,.008,pn)); } float k1=(1.-smoothstep(.0,.055+px*uP.x*4.,cr1))*smoothstep(.36,.68,nB.r), k2=1.-smoothstep(.0,.2,cr2); float ringP=vPat.x+(nB.r-.5)*.9+(nA.b-.5)*.9; float rg=abs(fract(ringP)-.5)*2.; float ring=pow(1.-rg,5.)*vPat.y; float f2=1.-smoothstep(.004,.012,px);
  float fold=ring*(.6+.8*nB.b)+(k1*.26+k2*.12*f2+net*.62)*vPat.z; gH-=(fold+(netB-net)*.62*vPat.z)*.012*uQ.z*(1.-smoothstep(.006,.02,px)); gH+=(pore-.5)*.0012*uQ.z*(1.-smoothstep(.0004,.0014,px)); diffuseColor.rgb*=1.-clamp(fold,0.,1.)*.5; diffuseColor.rgb*=.84+.32*nB.r;
  #ifdef PAT_ELEPHANT
   if(vMisc.z>.15){ /* ear: blood vessels stand out, branching towards the edge */ float ve=1.-smoothstep(.02,.13,texture(tN,P*uP.x*.42+(nB.rgb-.5)*.09).a), v2=1.-smoothstep(.02,.16,texture(tN,RN*P*uP.x*.9+(nB.rgb-.5)*.07).a); ve=max(ve,v2*.55); gVe=ve; gH+=ve*.0035*(1.-smoothstep(.006,.02,px)); diffuseColor.rgb*=1.-.16*ve; }
  #endif
  float du=smoothstep(.42,.7,nA.r*.6+nB.b*.4)*str; diffuseColor.rgb=mix(diffuseColor.rgb,uLight,du*.38*(1.-clamp(fold,0.,1.)*.7));
 #elif !defined(SHELL)
  float f=clamp(1.-px*uHair.x*3.2,0.,1.); float coarse=lic(P,fl,uHair.x*.28); float m=(rag-.5)*2.*f+(coarse-.5)*1.3; diffuseColor.rgb*=1.+m*uHair.w*gHair; gH+=m*.0016*uHair.z*gHair; diffuseColor.rgb*=.93+.14*nB.r;
 #endif
}
#else
else { // small contour feathers on bird bodies: overlapping scallop rows along the flow
 vec2 g=vPat.xy; float row=floor(g.y); vec2 c=vec2(fract(g.x+mod(row,2.)*.5)-.5,fract(g.y)); float d=length(vec2(c.x*1.25,c.y-.05)); float f=clamp(1.-length(fwidth(g))*1.6,0.,1.); float rim_=smoothstep(.45,.75,d); float st=lic(P,fl,uHair.x); diffuseColor.rgb*=1.+f*vPat.w*((.12-.34*rim_)+(st-.5)*.7)+(1.-f)*0.+(nB.r-.5)*.12; gH+=f*vPat.w*(1.-rim_)*.0012*uHair.z+(st-.5)*.0008*f*uHair.z; gHair*=.7;
}
#endif
if(uWr.w>.001&&vMisc.z<.5){ /* snarl: skin folds up both sides of the nose */ vec3 q=vec3(abs(P.x),P.y-uWr.y,-P.z-uWr.x)/uWr.z; float m=smoothstep(.13,.17,q.z)*smoothstep(.31,.27,q.z)*smoothstep(-.075,-.035,q.y)*uWr.w; float ph=(q.z*1.0-q.x*.9+q.y*.35)*46.+(nB.r-.5)*1.6; float rg=pow(.5+.5*cos(ph*3.1416),2.5); gH-=m*rg*.0042*uWr.z; diffuseColor.rgb*=1.-.2*m*rg; }
#ifdef INKS
if(vMisc.z<.5&&P.z<uInkZ){ vec3 q=vec3(abs(P.x),P.yz); for(int i=0;i<INKS;i++){ vec3 a=uInkA[i].xyz,b=uInkB[i].xyz-a; float t=clamp(dot(q-a,b)/max(dot(b,b),1e-8),0.,1.); float d=length(q-a-b*t), r=uInkA[i].w*(1.-.45*t); float s_=max(uInkS[i],px*.8); float m=(1.-smoothstep(r-s_,r+s_,d))*uInkC[i].w; diffuseColor.rgb=mix(diffuseColor.rgb,uInkC[i].rgb,m); gH-=m*uInkB[i].w; gHair*=1.-m*.6; } }
#endif
#endif
#ifdef RIBS
if(vMisc.z<.1){ float g=uRib1.x*1.6, m=smoothstep(uRib0.x,uRib0.x+g*1.6,P.z)*smoothstep(uRib0.y,uRib0.y-g*1.6,P.z)*smoothstep(uRib0.z,uRib0.z+g*1.4,P.y)*smoothstep(uRib0.w,uRib0.w-g,P.y), w=.5+.5*cos((P.z-(uRib0.w-P.y)*uRib1.y)/uRib1.x*6.2832+(nA.r-.5)*2.4); w=sqrt(w); gH+=uRib1.z*m*w; diffuseColor.rgb*=1.+.11*m*(w-.72); }
#endif
#ifdef SHELL
 diffuseColor.a=shA; diffuseColor.rgb*=mix(.46,1.2,vSh.x)*(.7+.6*shN); gHair=1.;
#else
 diffuseColor.rgb*=1.-uUnder*.45*vMisc.y*smoothstep(.1,.5,vCUv.x);
#endif
diffuseColor.rgb*=mix(.42,1.,aoV);
`;
const F_NORMAL = /* glsl */`
#ifdef CARDS
 if(vMisc.z<1.5) normal=normalize(vNormal);
#else
 { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 R1=cross(sy,normal), R2=cross(normal,sx); float det=dot(sx,R1); float sk=length(sx)/max(length(dFdx(vBind)),1e-9); sk=clamp(sk,.02,5.); vec2 dh=(vec2(dFdx(gH),dFdy(gH))+gDH)*sk; { float ml=length(dh)/max(sqrt(abs(det)),1e-9); dh*=1./(1.+ml*.7); } vec3 gr=sign(det)*(dh.x*R1+dh.y*R2); vec3 nn=abs(det)*normal-gr; float l=length(nn); if(l>1e-12) normal=nn/l; }
#endif
`;
const F_LIGHT = /* glsl */`
{ float nv=saturate(dot(normalize(vNormal)*(gl_FrontFacing?1.:-1.),geometryViewDir)); float fz=pow(1.-nv,2.6)*gHair;
#if !defined(CARDS)
 if(vMisc.z>.5&&vMisc.z<1.5){ /* wet eye: bright sky above a dark horizon, a small window of light that is always there, the sun when it finds it */ vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz), n=normalize(vNormal), r=reflect(-geometryViewDir,n), sky=reflectedLight.indirectDiffuse/(diffuseColor.rgb+1e-4); float h=dot(r,up); vec3 w=normalize(geometryViewDir*.62+up*.72+vec3(.28,0.,0.)); reflectedLight.directSpecular+=sky*((.05+.6*pow(1.-nv,3.))*mix(.25,2.6,smoothstep(-.1,.16,h))+2.4*smoothstep(.952,.978,dot(r,w)));
 #if (NUM_SUN_LIGHTS+NUM_DIR_LIGHTS)>0
  reflectedLight.directSpecular+=directLight.color*1.1*smoothstep(.985,.997,dot(r,directLight.direction));
 #endif
 }
#endif
#if (NUM_SUN_LIGHTS+NUM_DIR_LIGHTS)>0 /* the sky's sun is a SunLight, lamps are DirectionalLights; three replaces both names with numbers */
 float bk=saturate(dot(-directLight.direction,geometryViewDir)*.6+.4); reflectedLight.directDiffuse+=directLight.color*(diffuseColor.rgb*.75+.06)*fz*uQ.x*(.05+.95*bk*bk)*RECIPROCAL_PI*2.2;
 #ifdef CARDS
  reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*RECIPROCAL_PI*.55*bk*bk;
 #endif
 #ifdef SHELL /* hair tips let the low sun through */
 { float bs=saturate(dot(-directLight.direction,geometryViewDir)); reflectedLight.directDiffuse+=directLight.color*(diffuseColor.rgb*.85+.05)*RECIPROCAL_PI*vSh.x*vSh.x*smoothstep(.8,.1,nv)*(.3+3.2*bs*bs*bs); }
 #endif
 #ifdef PAT_ELEPHANT /* thin ears glow when the sun stands behind them; the shadow is read a hand's breadth further on, past the ear itself */
 if(vMisc.z>.15&&vMisc.z<.4){ float bt=saturate(dot(-normalize(vNormal),directLight.direction)), sh=1.; vec3 sc=directLight.color;
  #if NUM_SUN_LIGHTS>0
   sc=sunLights[0].color;
   #if defined(USE_SHADOWMAP)&&NUM_SUN_LIGHT_SHADOWS>0&&defined(SHADOWMAP_TYPE_PCF)
   { vec3 lw=normalize((vec4(directLight.direction,0.)*viewMatrix).xyz); float vd=vSunShadowWorldPosition.w; for(int i=SUN_LIGHT_CASCADES-1;i>=0;i--){ vec4 cs=sunShadowCascade[i]; if(vd>=cs.x&&vd<cs.y){ vec4 p=sunShadowMatrix[i]*vec4(vSunShadowWorldPosition.xyz+lw*.3,1.); sh=texture(sunShadowMap[0],p.xyz); } } }
   #endif
  #endif
  reflectedLight.directDiffuse+=sc*sh*bt*vec3(1.,.74,.58)*(diffuseColor.rgb+.02)*(1.-.6*gVe)*RECIPROCAL_PI*.19; }
 #endif
 #ifdef HIDE_RIM
 { float rn=saturate(dot(normal,geometryViewDir)), rb=saturate(dot(-directLight.direction,geometryViewDir)), rl=smoothstep(-.3,.3,dot(normal,directLight.direction)); reflectedLight.directDiffuse+=directLight.color*vec3(1.,.88,.7)*(diffuseColor.rgb*.75+.05)*pow(1.-rn,2.1)*rl*rb*rb*uBack*(1.-.94*step(.985,vMisc.x)); }
 #endif
 directLight.color*=1.-.94*step(.985,vMisc.x); /* matt parts also opt out of rim light that a stage adds after this point */
#endif
 reflectedLight.indirectDiffuse*=(1.+fz*uQ.y)*mix(.35,1.,aoV); float matt=1.-.94*step(.985,vMisc.x); /* roughness 1 = matt plumage: no grazing glare from the low sun or the sky map */ reflectedLight.indirectSpecular*=mix(.2,1.,aoV)*(1.-.75*gHair)*matt; reflectedLight.directSpecular*=(1.-.55*gHair)*matt; }
`;
/** baked-pose skinning for InstancedMesh: aFrame = (frame A, frame B, blend, tint seed) */
export function injectInstancing(s: { vertexShader: string; uniforms: any }, inst: { tex: THREE.DataTexture; width: number }) {
  s.uniforms.tBake = { value: inst.tex }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec4 aFrame; uniform highp sampler2D tBake; mat4 bakeM;
mat4 bk(float f,float b){ int x=int(b)*3, y=int(f); vec4 a=texelFetch(tBake,ivec2(x,y),0),c=texelFetch(tBake,ivec2(x+1,y),0),d=texelFetch(tBake,ivec2(x+2,y),0); return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.); }
mat4 bkF(float f){ return bk(f,skinIndex.x)*skinWeight.x+bk(f,skinIndex.y)*skinWeight.y+bk(f,skinIndex.z)*skinWeight.z+bk(f,skinIndex.w)*skinWeight.w; }`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nbakeM=bkF(aFrame.x)*(1.-aFrame.z)+bkF(aFrame.y)*aFrame.z; objectNormal=mat3(bakeM)*objectNormal;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef BAKE_DEPTH\nbakeM=bkF(aFrame.x)*(1.-aFrame.z)+bkF(aFrame.y)*aFrame.z;\n#endif\ntransformed=(bakeM*vec4(transformed,1.)).xyz;');
}
/** strength of the warm edge on hides and coats that stand against the sun; shared by every animal */
export const BACKLIGHT = { value: 1.6 };
const col = (h: number) => new THREE.Color(h);
export function animalMaterial(o: CoatOpts, cards: boolean, inst?: { tex: THREE.DataTexture; width: number }, shell = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: cards ? THREE.DoubleSide : THREE.FrontSide }); if (cards || shell) { m.alphaTest = shell ? 0.25 : 0.35; m.alphaToCoverage = true; } const rb = cards ? undefined : o.ribs;
  const u = { tN: { value: noise3D() }, tHair: { value: strands() }, uHair: { value: new THREE.Vector4(o.hairScale ?? 9, o.hairLen ?? 0.006, o.hairBump ?? 1, 0.55) }, uDark: { value: col(o.dark ?? 0x1c1613) }, uLight: { value: col(o.light ?? 0xe8dcc4) }, uIris: { value: col(o.iris ?? 0x3a2212) }, uIrisEdge: { value: col(o.irisEdge ?? 0x120a06) }, uP: { value: new THREE.Vector4(o.cell ?? 4, o.pupil === 'bar' ? 1 : o.pupil === 'slit' ? 2 : 0, o.pupilSize ?? (o.pupil === 'dark' ? 0.6 : 0.34), 0) }, uQ: { value: new THREE.Vector4(o.rim ?? 1, o.sheen ?? 0.5, o.bump ?? 1, 0) }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uWr: { value: new THREE.Vector4(...(o.snarl ?? [0, 0, 1]), 0) }, uUnder: { value: 0 }, uFur: { value: new THREE.Vector4(o.fur ?? 0, 8, o.furFine ?? 1.5, 0) }, uRib0: { value: rb ? new THREE.Vector4(-rb.f0, -rb.f1, rb.y0, rb.y1) : new THREE.Vector4() }, uRib1: { value: rb ? new THREE.Vector4(rb.gap, rb.slant, rb.amp, 0) : new THREE.Vector4() } };
  const nk = cards ? 0 : o.inks?.length ?? 0; if (nk) Object.assign(u, { uInkA: { value: o.inks!.map(k => new THREE.Vector4(k[0][2] ?? 0, k[0][1], -k[0][0], k[2])) }, uInkB: { value: o.inks!.map(k => new THREE.Vector4(k[1][2] ?? 0, k[1][1], -k[1][0], k[5] ?? 0)) }, uInkC: { value: o.inks!.map(k => { const c = col(k[3]); return new THREE.Vector4(c.r, c.g, c.b, k[4] ?? 1); }) }, uInkS: { value: o.inks!.map(k => k[6] ?? k[2] * 0.5) }, uInkZ: { value: Math.max(...o.inks!.map(k => -Math.min(k[0][0], k[1][0]) + k[2] * 3)) } });
  m.userData.uniforms = u; const def = 'PAT_' + o.pattern.toUpperCase();
  m.onBeforeCompile = function (this: any, s) { /* a stage that adds its own hide rim marks the material `rimmed`: then ours stays out */
    const rim = !((this ?? m).userData.rimmed); (s.uniforms as any).uBack = BACKLIGHT;
    Object.assign(s.uniforms, u); if (inst) injectInstancing(s, inst); s.vertexShader = s.vertexShader.replace('#include <common>', (shell ? '#define SHELL\n' : '') + '#include <common>\n' + V_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\nvCol=aCol; vPat=aPat; vMisc=aMisc; vFlow=aFlow; vBind=position; vCUv=uv;' + V_SHELL);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define ${def}\n${rim ? '#define HIDE_RIM\nuniform float uBack;\n' : ''}${nk ? `#define INKS ${nk}\n` : ''}${cards ? '#define CARDS\n' : ''}${shell ? '#define SHELL\n' : ''}${rb ? '#define RIBS\n' : ''}#include <common>\n` + F_PARS).replace('#include <color_fragment>', F_COLOR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMisc.x,.04,1.);').replace('#include <normal_fragment_maps>', F_NORMAL).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + F_LIGHT);
  }; m.customProgramCacheKey = () => 'animal-' + (inst ? 'i-' : '') + def + nk + (cards ? '-c' : '') + (shell ? '-s' : '') + (rb ? 'r' : ''); return m;
}
/** per-individual clone: same program, own seed + tint */
export function cloneMaterial(m: THREE.MeshStandardMaterial, seed: number, tint = 0.06): THREE.MeshStandardMaterial {
  const c = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: m.side, alphaTest: m.alphaTest }); c.alphaToCoverage = m.alphaToCoverage; const r = new Rng(seed * 7919 + 13); const s = m.userData.uniforms, u: any = {}; for (const k in s) u[k] = { value: s[k].value }; u.uP = { value: s.uP.value.clone() }; u.uWr = { value: s.uWr.value.clone() }; u.uFur = { value: s.uFur.value.clone() }; u.uP.value.w = r.next(); const k = 1 + r.range(-tint, tint); u.uTint = { value: new THREE.Vector3(k * (1 + r.range(-tint, tint) * 0.3), k, k * (1 + r.range(-tint, tint) * 0.4)) };
  c.userData = { uniforms: u }; const base = m.onBeforeCompile; c.onBeforeCompile = (sh, rd) => { base.call(c, sh, rd); Object.assign(sh.uniforms, u); }; c.customProgramCacheKey = m.customProgramCacheKey; return c;
}
export { noise3, noise3D };
