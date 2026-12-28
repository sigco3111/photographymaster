/** Cars in a lit street in the rain: the clear coat mirrors the real shop fronts beside the car (from a strip picture of the town plan) and carries beads and runs of water. Night streets only; day scenes keep the plain paint. */
import * as THREE from 'three';
/** set by the stage. sFac: light of the shop fronts along +X, -X, +Z, -Z facades (4 rows); sLit: light on the ground; sBox: its x0, z0, 1/w, 1/d; sPlan: half width between the facades of the avenue (x) and of the cross street (z), house height, 1 = on */
export const streetLight = { sFac: { value: null as THREE.Texture | null }, sLit: { value: null as THREE.Texture | null }, sBox: { value: new THREE.Vector4(0, 0, 1, 1) }, sPlan: { value: new THREE.Vector4(12, 10, 17, 0) } };
const PARS = /* glsl */`
uniform sampler2D sFac,sLit;uniform vec4 sBox,sPlan;varying vec3 vWP;varying vec3 vON;
float wh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
/* rgb = what the street shows in this direction, a = 1 where it hides the sky */
vec4 street(vec3 P,vec3 R){
 if(R.y<-.02){vec3 g=P-R*(P.y/R.y);float k=exp(-distance(g.xz,P.xz)*.12);return vec4(texture2D(sLit,(g.xz-sBox.xy)*sBox.zw).rgb*.035*k+vec3(.012,.013,.018),1.);}
 float tx=(sign(R.x)*sPlan.x-P.x)/(abs(R.x)<1e-4?1e-4:R.x),tz=(sign(R.z)*sPlan.y-P.z)/(abs(R.z)<1e-4?1e-4:R.z);vec3 a=P+R*tx,b=P+R*tz;bool va=tx>0.&&abs(a.z)>sPlan.y,vb=tz>0.&&abs(b.x)>sPlan.x;if(!va&&!vb)return vec4(0.);
 bool X=va&&(!vb||tx<tz);vec3 h=X?a:b;float s=X?h.z:h.x,row=X?(R.x>0.?.125:.375):(R.z>0.?.625:.875),y=h.y;float roof=sPlan.z*(.72+.5*wh(vec2(floor(s/13.),row*8.)));if(y>roof)return vec4(0.);
 vec3 c=vec3(.016,.017,.022);float d=length(h-P);vec4 f=texture2D(sFac,vec2((s+100.)/200.,row));float mull=smoothstep(.04,.10,abs(fract(s*.62)-.5));c+=f.rgb*smoothstep(.35,.75,y)*smoothstep(3.25,2.8,y)*mix(.35,1.,mull);c+=f.rgb*.10*smoothstep(5.5,2.5,y);
 vec2 g=vec2(s/2.1,(y-4.4)/3.1),i=floor(g),q=g-i;float w=step(.62,wh(i+row*31.))*step(0.,g.y)*smoothstep(.12,.34,q.x)*smoothstep(.88,.66,q.x)*smoothstep(.10,.32,q.y)*smoothstep(.86,.64,q.y);c+=mix(vec3(1.,.60,.26),vec3(.95,.80,.58),wh(i+3.))*w*(.14+.30*wh(i+7.));return vec4(c*exp(-d*.006),1.);}
/* beads on what faces the sky, runs on what stands upright; returns a tilt of the surface */
vec2 beads(vec2 p,float s,out float in_){vec2 q=p*s,i=floor(q),f=q-i-.5;float h=wh(i),h2=wh(i+17.3);vec2 d=f-(vec2(h,h2)-.5)*.55;float r=mix(.12,.40,h2*h2)*step(.32,h),l=length(d);in_=smoothstep(r,r*.82,l)*step(.05,r);return d/max(r,.05)*in_;}
`;
const COAT = (glass: boolean) => /* glsl */`
{vec3 wV=normalize(vWP-cameraPosition);vec3 wN0=normalize((vec4(normal,0.)*viewMatrix).xyz);vec3 wN=wN0;float wb=0.;vec3 an=abs(vON);vec2 p=an.y>.6?vOP.xz:an.x>an.z?vOP.zy*vec2(1.,.45):vOP.xy*vec2(1.,.45);
 /* drops only where the picture can resolve them: smaller than a pixel they would glitter */ float px=max(length(dFdx(p)),length(dFdy(p)))*62.,nr=smoothstep(.5,.16,px),n2=smoothstep(.5,.16,px*1.95);
 if(nr>.01){float a1,a2;vec2 t=beads(p,62.,a1)*nr+beads(p+3.7,121.,a2)*.8*n2;wb=max(a1*nr,a2*n2);vec3 ta=an.y>.6?vec3(1,0,0):an.x>an.z?vec3(0,0,1):vec3(1,0,0),tb=an.y>.6?vec3(0,0,1):vec3(0,1,0);wN=normalize(wN0+(ta*t.x+tb*t.y)*.75);}
 vec3 wR=reflect(wV,wN);float wc=saturate(-dot(wV,wN)),wF=.045+.955*pow(1.-wc,5.);vec4 wS=street(vWP,wR)*vec4(vec3(1.),sPlan.w);
 ${glass ? 'reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,wS.rgb*wF*1.3,wS.a);reflectedLight.indirectSpecular+=wb*wF*vec3(.10,.11,.15);' : 'clearcoatSpecularIndirect=mix(clearcoatSpecularIndirect*(1.+1.2*wb),wS.rgb*wF*1.25,wS.a);reflectedLight.indirectSpecular+=wS.a*wS.rgb*material.specularColor*.22*material.clearcoat;'}}
`;
const made = new Map<THREE.Material, THREE.Material>();
/** the same material out in the rain at night */
export function wetTwin(base: THREE.Material, glass = false): THREE.Material {
  let m = made.get(base); if (m) return m; m = base.clone(); m.name = base.name; m.userData.shared = true; m.onBeforeCompile = (s, r) => { base.onBeforeCompile(s, r); Object.assign(s.uniforms, streetLight);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying vec3 vON;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <roughnessmap_fragment>', '').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${COAT(glass)}`)
      .replace('#include <emissivemap_fragment>', '').replace('#include <lights_physical_fragment>', `{float dm=(1.-smoothstep(.12,.62,vOP.y+.10*sin(vOP.z*7.)+.06*sin(vOP.x*13.+vOP.z*23.)))*.62;diffuseColor.rgb=mix(diffuseColor.rgb*.94,vec3(.050,.045,.040),dm);}\n#include <lights_physical_fragment>`); };
  m.customProgramCacheKey = () => base.customProgramCacheKey() + '|wet4' + glass; made.set(base, m); return m;
}
