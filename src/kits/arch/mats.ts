/** Architecture-only materials: interior-mapped windows, shop glass, sign atlas, baked-light interiors, ironwork, decals. */
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { drawSign, heightToNormal, WET_REFLECT_MAIN, WET_REFLECT_PARS, wetReflection, mat, makeTexture, materialTextures, type SignStyle } from '../materials';
import { drawInteriorAtlas, drawShopAtlas } from './atlases';
import { macroTexture } from './texgen';

const cache = new Map<string, THREE.Material>();
const keep = <T extends THREE.Material>(k: string, f: () => T): T => { let m = cache.get(k) as T; if (!m) { m = f(); m.name = m.name || k; m.userData.shared = true; cache.set(k, m); } return m; };
let interiorTex: THREE.Texture | null = null, shopTex: THREE.Texture | null = null;
/** global knobs shared by all windows. night: lit rooms / reflections of lit facades. street: distance to the opposite facades (m) */
export const archUniforms = { kNight: { value: 0 }, kStreet: { value: 17 }, kInterior: { value: 1 }, kSkyline: { value: 1 } };

const GLASS_PARS = /* glsl */`
varying vec3 vWP;varying vec3 vWN;varying vec2 vU;varying vec4 vR;varying vec4 vS;
uniform float kNight,kStreet,kInterior,kSkyline;uniform sampler2D kRooms,kMac;float kKd=0.,kEd=1.,kShut=0.;vec3 kSun=vec3(0.);float kWh=2.;
float kBar(float d,float w,float px){return (1.-smoothstep(w-px*.5,w+px*.5,d))*min(1.,2.*w/px);}vec2 kPn=vec2(1.);
float kh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 kpal(float h){return h<.2?vec3(.80,.74,.64):h<.4?vec3(.62,.66,.66):h<.55?vec3(.74,.60,.47):h<.7?vec3(.50,.55,.47):h<.85?vec3(.82,.80,.76):vec3(.56,.40,.36);}
/* what the pane mirrors below the skyline: the facades across the street */
vec4 kOpposite(vec3 P,vec3 N,vec3 R,vec3 T,vec3 irr){
 float rn=dot(R,N);if(rn<.02)return vec4(0);float t=kStreet/rn;vec3 H=P+R*t;float u=dot(H,T),v=H.y;float b=floor(u/9.+.5*sin(floor(u/27.)));float h1=kh(vec2(b,3.)),h2=kh(vec2(b,9.));
 float H0=(9.+11.*h1)*kSkyline;float fw=max(fwidth(v),.01);float m=1.-smoothstep(H0-fw,H0+fw,v);if(m<=0.)return vec4(0);
 vec3 w=kpal(h2)*(.55+.45*h1);vec2 g=vec2(u/1.9,v/3.3);vec2 id=floor(g),f=fract(g);vec2 aa=max(fwidth(g),vec2(.001));vec2 e=smoothstep(vec2(.24,.20),vec2(.24,.20)+aa*1.5,f)*(1.-smoothstep(vec2(.76,.78),vec2(.76,.78)+aa*1.5,f));float win=e.x*e.y*(1.-smoothstep(.5,1.4,max(aa.x,aa.y)));
 vec3 c=w*irr*.36*(.8+.25*smoothstep(0.,6.,v));float hl=kh(id+b);vec3 wc=irr*.10+kNight*step(.58,hl)*vec3(1.1,.72,.36)*(.4+1.2*kh(id+7.));wc*=.55+.9*fract(hl*13.)*smoothstep(1.,.3,f.y);if(v<3.6)wc=irr*.12+kNight*step(.45,h2)*vec3(1.1,.74,.40)*(.2+.8*textureLod(kMac,vec2(u,v)*.21,2.).g)*smoothstep(3.6,1.2,v);c=mix(c,wc,win);
 float gr=smoothstep(fw,-fw,v);c=mix(c,irr*.10+kNight*vec3(.05,.035,.02),gr);return vec4(c,m);}
`;
const ROOM = /* glsl */`
vec3 kRoom(vec3 V,vec3 N,vec3 T,vec3 irr,out float cover){
 vec3 d=vec3(dot(V,T),V.y,max(.02,-dot(V,N)));float sd=vR.x,lit=vR.y;float W=vR.z,Hh=vR.w;float h1=kh(vec2(sd,1.7)),h2=kh(vec2(sd,4.1)),h3=kh(vec2(sd,8.3)),h4=kh(vec2(sd,12.9)),h5=kh(vec2(sd,21.));float D=mix(2.8,4.6,h1);if(kKd>1.5)D=7.;
 vec3 p=vec3(vS.xy,0.);vec3 inv=1./(abs(d)+1e-5);float tx=(d.x>0.?W-p.x:p.x)*inv.x,ty=(d.y>0.?Hh-p.y:p.y)*inv.y,tz=D*inv.z;tx=max(tx,0.);ty=max(ty,0.);float t=min(tx,min(ty,tz));vec3 q=p+d*t;
 vec3 warm=mix(vec3(1.,.60,.27),vec3(1.,.78,.50),h2);if(kKd>.5&&kKd<2.5)warm=mix(vec3(1.,.86,.66),vec3(.86,.95,1.),h2);
 vec3 wall=kpal(h3);vec3 c,n;float cell=floor(h4*4.);if(kKd>.5)cell=4.+floor(h4*4.);
 if(t==tz){vec2 a=clamp(q.xy/vec2(W,Hh),.004,.996);if(h5>.5)a.x=1.-a.x;c=textureLod(kRooms,vec2((cell+a.x)/8.,.5+a.y*.5),1.2).rgb;c=c*c*mix(vec3(1.),wall*1.5,.55);n=vec3(0,0,-1);}
 else if(t==ty){if(d.y>0.){c=vec3(.72);if(kKd>.5)c*=.85+.3*step(.1,fract(q.x*.8))*step(.1,fract(q.z*.8));n=vec3(0,-1,0);}else{c=mix(vec3(.30,.19,.11),vec3(.34,.33,.32),step(.5,kKd))*(.8+.35*step(.5,fract(q.x*3.5)));n=vec3(0,1,0);}}
 else{c=wall*.62;c=mix(c,vec3(.32,.22,.14),step(abs(q.z-D*.55),.42)*step(q.y,2.05)*step(.5,h5));n=vec3(-sign(d.x),0,0);}
 vec3 L=vec3(W*.5,Hh-.35,D*.5);vec3 l=L-q;float dl=dot(l,l);float e=(.13+1.25*max(0.,dot(normalize(l),n)*.75+.25)/(1.+.55*dl));
 vec3 day=irr*(.018+.26*exp(-q.z*.85)*(.45+.55*max(0.,-n.z*.6+n.y)))+kSun*.09*exp(-q.z*.5);vec3 amb=day+warm*lit*e;c*=amb;
 /* lamp */ {float tl=max(0.,dot(L-p,d));vec3 cl=p+d*tl;float r=length(cl-L);if(tl<t){float g=smoothstep(.17,.13,r);c=mix(c,(warm*(lit*7.)+day*.6),g*step(kKd,.5));c+=warm*lit*.10*exp(-r*4.);if(kKd>.5&&kKd<2.5){float tc=(Hh-.02-p.y)*inv.y;if(d.y>0.&&tc<=t+.01){vec3 qc=p+d*tc;float s=step(abs(fract(qc.x*.42)-.5),.24)*step(abs(fract(qc.z*.55)-.5),.09);c+=warm*lit*5.*s;}}}}
 /* furniture cut-outs at mid depth */ {float zm=mix(.7,1.9,h2),tm=zm*inv.z;if(tm<t){vec3 m=p+d*tm;float sz=1.55;float x0=mix(.2,max(.25,W-sz-.2),h1);vec2 a=vec2((m.x-x0)/sz,m.y/sz);if(a.x>0.&&a.x<1.&&a.y>0.&&a.y<1.&&h5>.22){float ce=floor(fract(h5*7.7)*4.)+step(.5,kKd)*4.;vec4 k=textureLod(kRooms,vec2((ce+clamp(a.x,.01,.99))/8.,clamp(a.y,.01,.99)*.5),1.);float em=.12+.8/(1.+1.2*dot(L-m,L-m));c=mix(c,k.rgb*k.rgb*(irr*.30*exp(-zm*.5)+warm*lit*em),k.a);}}}
 /* curtains and blinds just behind the pane */
 cover=0.;{float ww=vS.w;float tc=.13*inv.z;vec2 a=vU+vec2(d.x*tc/ww,d.y*tc/kWh);float sh=1.;vec3 cc=vec3(0);
  if(kKd<.5){float op=h4<.20?0.:h4>.90?.56:mix(.08,.40,fract(h4*9.3));float x=min(a.x,1.-a.x);if(fract(h4*31.)>.8)x=a.x<.5?a.x:9.;float f=mix(sin(x*ww*46.+3.*sin(a.y*1.3+sd))*.5+.5,.5,smoothstep(1.,3.,fwidth(x*ww*46.)));float edge=op+.02*sin(a.y*5.+sd*9.);cover=smoothstep(edge+.012,edge-.012,x);vec3 k=h3<.62?mix(vec3(.80,.78,.73),vec3(.74,.70,.61),h1):h3<.72?vec3(.52,.36,.26):h3<.80?vec3(.36,.43,.47):h3<.88?vec3(.70,.63,.50):vec3(.44,.18,.15);cc=k*(.50+.50*f);if(h3<.62)cover*=.74+.22*f;
   if(cover<.01&&fract(h2*17.)>.72){float ln=1.-fract(h1*13.)*.55;if(a.y>ln){cover=.96;cc=vec3(.74,.69,.58)*(.9+.1*sin(a.y*3.));cc*=1.-.5*smoothstep(.02,.0,abs(a.y-ln-.01));}}}
  if(kKd<.5&&fract(h1*23.7)>.86){ /* outside roller shutter, part of the way down */ float ln=fract(h2*7.3)*.9,sk=vU.y*kWh/.042,sf=smoothstep(.25,.9,fwidth(sk));kShut=smoothstep(ln-.002,ln+.004,vU.y);vec3 sc=mix(vec3(.60,.585,.55),vec3(.42,.43,.42),step(.5,h5))*(.62+.38*mix(smoothstep(0.,.35,fract(sk)),.8,sf))*(1.-.35*smoothstep(.02,.0,vU.y-ln));cc=mix(cc,sc*1.65,kShut);cover=max(cover,kShut);}
  else if(kKd>.5&&kKd<1.5){float ln=mix(1.05,-.1,step(.30,h4)*fract(h4*5.7));if(a.y>ln&&a.y<1.02){float sk=a.y*kWh/.045,s=fract(sk),sf=smoothstep(.25,.9,fwidth(sk));s=mix(s,.5,sf);cover=mix(smoothstep(.0,.12,s),.92,sf)*.93;cc=vec3(.74,.735,.71)*(.55+.45*s);}}
  c=mix(c,cc*(irr*.42+kSun*.58+warm*warm*lit*.62),cover);}
 return c*kInterior;}
`;
const POST_LIGHTS = /* glsl */`
{ /* white base: what the lamps and the sun put on it (shadows included) lights curtains, shutters and dust */ kSun=reflectedLight.directDiffuse;vec3 gN=normalize(vWN);vec3 V=normalize(vWP-cameraPosition);vec3 T=normalize(vec3(gN.z,0.,-gN.x));float sd=vR.x;float zz=floor(vS.z+.5);kKd=mod(zz,8.);float fl=step(3.5,kKd);kKd-=4.*fl;{vec2 a=vec2(dFdx(vWP.y),dFdy(vWP.y)),b=vec2(dFdx(vU.y),dFdy(vU.y));float l=dot(b,b);kWh=l>1e-14&&abs(gN.y)<.8?clamp(sqrt(dot(a,a)/l/max(.1,1.-gN.y*gN.y)),.2,12.):vS.w*1.7; /* real height of the opening, from how fast it runs past the pixels */}float px=max(length(dFdx(vWP)),length(dFdy(vWP)))+.0005;kPn=max(vec2(1.),vec2(mod(floor(zz/8.),16.),floor(zz/128.)));
 /* every sheet of glass sits at its own angle, is a little wavy, and here and there a leaf stands ajar */
 vec2 pc=vU*kPn,pi=min(floor(pc),kPn-1.),pf=pc-pi;vec2 pe=min(pf,1.-pf)*vec2(vS.w,kWh)/kPn;kEd=max(0.,min(pe.x,pe.y));
 vec2 wq=vec2(dot(vWP,T),vWP.y);vec2 wob=(vec2(sin(wq.x*1.7+wq.y*.9+sd*37.),sin(wq.y*2.1-wq.x*.7+sd*53.))+.45*vec2(sin(wq.x*4.3-wq.y*2.9+sd*91.+pi.x*2.),sin(wq.y*5.1+wq.x*2.3+sd*17.+pi.y*3.)))*WOB*.13;vec2 pj=vec2(kh(vec2(floor(sd*91.)+pi.x*3.,pi.y*7.+1.)),kh(vec2(floor(sd*57.)+pi.y*5.,pi.x*11.+4.)))-.5;
 float aj=kPn.x>1.5&&kPn.x<2.5?step(.84,kh(vec2(floor(sd*133.),pi.x+9.)))*mix(.10,.42,kh(vec2(floor(sd*71.),pi.x+2.)))*(pi.x<.5?1.:-1.):0.;
 vec3 n2=normalize(gN+T*(wob.x+pj.x*.045+aj)+vec3(0,1,0)*(wob.y+pj.y*.040));vec3 R=reflect(V,n2);vec3 irr=max(getIBLIrradiance(normalize((viewMatrix*vec4(gN,0.)).xyz))/PI,vec3(0.))*1.2;
 float ct=max(0.,-dot(V,n2));float F0=.13;
#ifdef K_COAT
 F0=.28;
#endif
 float F=F0+(1.-F0)*pow(1.-ct,5.);vec3 env=getIBLRadiance(-normalize((viewMatrix*vec4(V,0.)).xyz),normalize((viewMatrix*vec4(n2,0.)).xyz),.02);
 vec4 op=kOpposite(vWP,gN,R,T,irr);env=mix(env,op.rgb*1.25,op.a);float dirt=texture2D(kMac,vec2(dot(vWP,T),vWP.y)*vec2(.7,.11)+sd).g,dt2=texture2D(kMac,vec2(dot(vWP,T),vWP.y)*1.7+sd).r;float rim=exp(-kEd*30.);
 vec3 film=(irr+kSun)*vec3(.55,.53,.49)*(.007+.028*smoothstep(.45,.75,dirt)+.13*rim*smoothstep(.30,.62,dt2+.25*(1.-pf.y)));
#ifdef K_PANE
 reflectedLight.indirectSpecular=env*F+film;kA=clamp(F+.05,0.,1.);
#else
 float cov;vec3 rm=kRoom(V,gN,T,irr,cov);env*=1.-.45*exp(-kEd*22.);
 /* far windows: outer frame, middle post, meeting rail and glazing bars are painted here instead of modelled */ float fr=0.;vec3 fc=vec3(0.);
 if(fl>.5){vec2 oq=min(vU,1.-vU)*vec2(vS.w,kWh);fr=max(kBar(min(oq.x,oq.y),.06,px),kBar(kEd,.015,px));if(kPn.x>1.5&&kPn.x<2.5)fr=max(fr,kBar(abs(vU.x-.5)*vS.w,.045,px));if(kPn.y>1.5&&kPn.y<2.5)fr=max(fr,kBar(abs(vU.y-.5)*kWh,.03,px));
  fr*=1.-kShut;fc=max(.03,(vS.z-zz)*2.5)*vec3(1.02,1.,.95)*(irr*.95+kSun)*(.70+.30*smoothstep(0.,.3,(1.-vU.y)*kWh));}
 F*=(1.-kShut)*(1.-fr);reflectedLight.directSpecular*=(1.-kShut)*(1.-fr);
 reflectedLight.indirectSpecular=env*F+film*(1.-fr);totalEmissiveRadiance=mix(rm*(1.-F)*(1.-.45*rim*(1.-kShut))*GTINT,fc,fr);
#endif
 reflectedLight.indirectDiffuse=vec3(0);reflectedLight.directDiffuse=vec3(0);
}`;
function glassHook(m: THREE.MeshStandardMaterial, pane: boolean, coat: boolean, tint: string) {
  interiorTex ??= (() => { const t = makeTexture(2048, 1024, g => drawInteriorAtlas(g, new Rng(5)), { shared: true }); t.generateMipmaps = true; return t; })();
  m.defines = { ...m.defines, GTINT: tint, WOB: pane ? '.028' : coat ? '.035' : '.04' }; if (pane) m.defines.K_PANE = ''; if (coat) m.defines.K_COAT = '';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, archUniforms, { kRooms: { value: interiorTex }, kMac: { value: macroTexture() } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR;attribute vec4 aS;varying vec3 vWP;varying vec3 vWN;varying vec2 vU;varying vec4 vR;varying vec4 vS;').replace('#include <project_vertex>', `#include <project_vertex>
{vec4 w=vec4(transformed,1.);vec3 n=objectNormal;
#ifdef USE_INSTANCING
 w=instanceMatrix*w;n=mat3(instanceMatrix)*n;
#endif
 vWP=(modelMatrix*w).xyz;vWN=mat3(modelMatrix)*n;vU=uv;vR=aR;vS=aS;}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${GLASS_PARS}\n${pane ? 'float kA=0.;' : ROOM}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n#ifdef USE_ENVMAP\n${POST_LIGHTS}\n#endif`);
    if (pane) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,kA);').replace('#include <premultiplied_alpha_fragment>', '');
  };
  const key = `aw14${pane}${coat}${tint}`; m.customProgramCacheKey = () => key; return m;
}
export const SIGN_SIZE = 2048;
interface Page { g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; x: number; y: number; row: number; mat: THREE.MeshStandardMaterial; cut: THREE.MeshStandardMaterial }
const pages: Page[] = []; const slots = new Map<string, { page: number; uv: [number, number, number, number] }>();
function newPage(): Page {
  const c = document.createElement('canvas'); c.width = c.height = SIGN_SIZE; const g = c.getContext('2d')!; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.userData.shared = true;
  const mk = (cut: boolean) => { const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: cut ? .35 : .5, transparent: cut, depthWrite: !cut, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); m.name = (cut ? 'signcut' : 'sign') + pages.length; m.userData.shared = true;
    m.onBeforeCompile = sh => { sh.uniforms.kMac = { value: macroTexture() }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWm;').replace('#include <project_vertex>', '#include <project_vertex>\nvWm=vec2(transformed.x+transformed.z,transformed.y);'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D kMac;varying vec2 vWm;vec3 kE;').replace('#include <color_fragment>', `float kGl=(1.-vColor.a)*12.;kE=diffuseColor.rgb*vColor.rgb*kGl;diffuseColor.rgb*=vColor.rgb*(1.-.35*smoothstep(.45,.8,texture2D(kMac,vWm*vec2(.5,.09)).g))*mix(1.,.3,min(1.,kGl));`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=kE;'); }; m.customProgramCacheKey = () => 'sign2'; return m; };
  return { g, tex, x: 0, y: 0, row: 0, mat: mk(false), cut: mk(true) };
}
/** reserves (and caches) an atlas slot, returns material key + uv rect [u0,v0,u1,v1] */
export function signSlot(w: number, h: number, key: string, draw: (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void) {
  const k = key + w + 'x' + h; let s = slots.get(k); if (!s) {
    let i = Math.max(0, pages.length - 1); if (!pages.length) pages.push(newPage()); let p = pages[i]; const pad = 6; if (p.x + w + pad > SIGN_SIZE) { p.x = 0; p.y += p.row + pad; p.row = 0; } if (p.y + h + pad > SIGN_SIZE) { pages.push(newPage()); p = pages[++i]; }
    draw(p.g, p.x, p.y, w, h); s = { page: i, uv: [(p.x + 1) / SIGN_SIZE, 1 - (p.y + h - 1) / SIGN_SIZE, (p.x + w - 1) / SIGN_SIZE, 1 - (p.y + 1) / SIGN_SIZE] }; p.x += w + pad; p.row = Math.max(p.row, h); p.tex.needsUpdate = true; slots.set(k, s); }
  return { key: 'sign' + s.page, cut: 'signcut' + s.page, uv: s.uv };
}
export const textSlot = (text: string, w: number, h: number, st: SignStyle) => signSlot(w, h, text + JSON.stringify(st), (g, x, y, W, H) => drawSign(g, x, y, W, H, text, st));

/** resolves a GB bucket key to its shared material */
export function archMat(key: string): THREE.Material {
  if (key.startsWith('signcut')) return pages[+key.slice(7)].cut; if (key.startsWith('sign')) return pages[+key.slice(4)].mat;
  let wet = 0; const q = key.indexOf('~'); if (q > 0) { wet = +key.slice(q + 1); key = key.slice(0, q); }
  const wall = (n: any, o: any = {}) => mat(n, { proj: 'metric', vertexColors: true, ...(wet ? { wet } : {}), ...o });
  switch (key) {
    case 'window': return keep(key, () => glassHook(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .06 }), false, false, 'vec3(.90,.95,.92)'));
    case 'curtainwall': return keep(key, () => glassHook(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .06 }), false, true, 'vec3(.46,.58,.60)'));
    case 'pane': return keep(key, () => glassHook(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .05, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.FrontSide }), true, false, 'vec3(1.)'));
    case 'interior': return keep(key, () => { shopTex ??= makeTexture(2048, 1024, g => drawShopAtlas(g, new Rng(9)), { shared: true }); return new THREE.MeshBasicMaterial({ map: shopTex, vertexColors: true }); });
    case 'spill': return keep(key, () => { const t = makeTexture(64, 64, g => { const d = g.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const u = (x + .5) / 32 - 1, v = y / 63; const a = Math.pow(Math.max(0, 1 - Math.abs(u) ** 2.4), 1.5) * Math.pow(v, 1.8); const i = (y * 64 + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255 * a; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }, { shared: true }); return new THREE.MeshBasicMaterial({ map: t, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 }); });
    case 'iron': return keep(key, () => { const t = makeTexture(512, 512, drawIron, { repeat: true, shared: true }); return new THREE.MeshStandardMaterial({ map: t, vertexColors: true, alphaTest: .45, side: THREE.DoubleSide, roughness: .5, metalness: .2 }); });
    case 'awning': return wall('canvas-awning', { side: THREE.DoubleSide }); case 'paint': return wall('metal-painted'); case 'steel': return wall('metal-brushed', { macro: .1 }); case 'stone': return wall('concrete', { scale: 2.4 }); case 'wood': return wall('wood-planks', { scale: 2.4 }); 
    case 'marking': return keep(key + wet, () => markingMat(wet)); case 'iron-cast': return keep(key + wet, () => castIron(wet));
    default: return wall(key as any);
  }
}
/** road paint / patches / stains: vertex colour rgb + alpha, worn by the asphalt relief */
function markingMat(wet: number) {
  const a = materialTextures('asphalt'); const m = new THREE.MeshStandardMaterial({ normalMap: a.normalMap, roughness: wet ? .17 : .72, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.normalScale.set(.6, .6);
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { kMac: { value: macroTexture() }, kOrm: { value: a.orm } }); if (wet) wetShader(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D kMac,kOrm;').replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 k=vNormalMapUv;float n1=texture2D(kMac,k*.45+.2).r,n2=texture2D(kMac,k*2.3).g;float hg=texture2D(kOrm,k).b;float w=smoothstep(.18,.62,vColor.a*1.25-(n1-.5)*.9-(n2-.5)*.55-(hg-.48)*.9);diffuseColor.a=w*min(1.,vColor.a*1.4)*.96;diffuseColor.rgb*=.82+.36*n2; }`); }; m.customProgramCacheKey = () => 'mark2' + (wet > 0); return m;
}
function wetShader(sh: any) { Object.assign(sh.uniforms, wetReflection); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKW;').replace('#include <project_vertex>', '#include <project_vertex>\nvKW=(modelMatrix*vec4(transformed,1.)).xyz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vKW;${WET_REFLECT_PARS}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${WET_REFLECT_MAIN}`); }
let ironTex: { map: THREE.Texture; n: THREE.Texture } | null = null;
/** atlas 2x2: manhole, square cover, drain grate, tree grate */
function castIron(wet: number) {
  if (!ironTex) { const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; g.fillStyle = '#777'; g.fillRect(0, 0, S, S); const H = S / 2; g.save(); g.translate(H / 2, H / 2); g.fillStyle = '#222'; g.beginPath(); g.arc(0, 0, 250, 0, 7); g.fill(); g.fillStyle = '#999'; g.beginPath(); g.arc(0, 0, 243, 0, 7); g.fill(); g.fillStyle = '#1c1c1c'; g.beginPath(); g.arc(0, 0, 214, 0, 7); g.fill(); g.fillStyle = '#7c7c7c'; g.beginPath(); g.arc(0, 0, 207, 0, 7); g.fill(); g.save(); g.beginPath(); g.arc(0, 0, 196, 0, 7); g.clip(); g.fillStyle = '#b8b8b8'; for (let y = -10; y < 10; y++) for (let x = -10; x < 10; x++) { g.save(); g.translate(x * 26, y * 26); g.rotate((x + y) % 2 ? .785 : -.785); g.beginPath(); g.roundRect(-13, -4, 26, 8, 4); g.fill(); g.restore(); } g.restore(); g.fillStyle = '#7c7c7c'; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill(); g.strokeStyle = '#c4c4c4'; g.lineWidth = 7; g.stroke(); g.fillStyle = '#c4c4c4'; g.font = '700 38px Helvetica, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SEWER', 0, 2); g.fillStyle = '#0a0a0a'; for (const a of [0, 3.14]) { g.beginPath(); g.ellipse(Math.cos(a) * 120, Math.sin(a) * 120, 16, 9, 0, 0, 7); g.fill(); } g.restore();
    g.fillStyle = '#222'; g.fillRect(H, 0, H, H); g.fillStyle = '#8d8d8d'; g.fillRect(H + 10, 10, H - 20, H - 20); g.fillStyle = '#b5b5b5'; for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) g.fillRect(H + 28 + x * 33, 28 + y * 33, 22, 22);
    g.fillStyle = '#8f8f8f'; g.fillRect(0, H, H, H); g.fillStyle = '#050505'; for (let i = 0; i < 9; i++) { g.beginPath(); g.roundRect(30, H + 30 + i * 51, H - 60, 28, 12); g.fill(); } g.fillStyle = '#9b9b9b'; g.fillRect(H / 2 - 9, H + 20, 18, H - 40);
    g.fillStyle = '#8f8f8f'; g.fillRect(H, H, H, H); g.fillStyle = '#050505'; for (let q = 0; q < 28; q++) for (let k = 0; k < 4; k++) { g.save(); g.translate(H * 1.5, H * 1.5); g.rotate(q / 28 * 6.2832); g.beginPath(); g.roundRect(96 + k * 38, -4 - k * 2, 27, 8 + k * 4, 4); g.fill(); g.restore(); } g.beginPath(); g.arc(H * 1.5, H * 1.5, 82, 0, 7); g.fill();
    const n = heightToNormal(c, S, S, 5, false); n.userData.shared = true; const map = makeTexture(S, S, q => { q.drawImage(c, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = '#8b7f76'; q.fillRect(0, 0, S, S); q.globalCompositeOperation = 'source-over'; const r = new Rng(4); for (let i = 0; i < 500; i++) { q.globalAlpha = .1; q.fillStyle = r.chance(.5) ? '#5a3018' : '#111'; q.beginPath(); q.arc(r.range(0, S), r.range(0, S), r.range(2, 26), 0, 7); q.fill(); } }, { shared: true }); ironTex = { map, n }; }
  const m = new THREE.MeshStandardMaterial({ map: ironTex.map, normalMap: ironTex.n, metalness: .55, roughness: wet ? .28 : .55, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); if (wet) { m.onBeforeCompile = wetShader; m.customProgramCacheKey = () => 'castw'; } return m;
}
/** four wrought-iron panels stacked: v 0-.25 scrolls, .25-.5 diamonds, .5-.75 plain bars with rings, .75-1 mesh */
function drawIron(g: CanvasRenderingContext2D) {
  g.clearRect(0, 0, 512, 512); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
  const row = (y: number, f: (cx: number) => void, n: number) => { g.save(); g.translate(0, y); for (let i = 0; i < n; i++) f((i + .5) * 512 / n); g.restore(); };
  g.lineWidth = 5; row(384, x => { g.beginPath(); for (const s of [-1, 1]) for (const v of [-1, 1]) { for (let i = 0; i <= 40; i++) { const a = i / 40 * 9, r = 21 - i * .45; const px = x + s * (26 - Math.cos(a) * r), py = 64 + v * (30 - Math.sin(a) * r); i ? g.lineTo(px, py) : g.moveTo(px, py); } } g.moveTo(x, 6); g.lineTo(x, 122); g.moveTo(x - 60, 6); g.lineTo(x - 60, 122); g.stroke(); g.beginPath(); g.ellipse(x, 64, 9, 15, 0, 0, 7); g.fill(); }, 4);
  row(256, x => { g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 28, 64); g.lineTo(x, 120); g.lineTo(x - 28, 64); g.closePath(); g.moveTo(x - 32, 0); g.lineTo(x - 32, 128); g.stroke(); g.beginPath(); g.arc(x, 64, 8, 0, 7); g.fill(); }, 8);
  row(128, x => { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(x + 16, 22, 12, 0, 7); g.stroke(); g.lineWidth = 5; }, 16);
  g.lineWidth = 4; row(0, x => { g.beginPath(); for (let k = -1; k < 5; k++) { g.moveTo(x - 16, k * 32); g.lineTo(x + 16, k * 32 + 32); g.moveTo(x + 16, k * 32); g.lineTo(x - 16, k * 32 + 32); } g.stroke(); }, 16);
}
export function setMaterialNight(n: boolean) { archUniforms.kNight.value = n ? 1 : 0; }
