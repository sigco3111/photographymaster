/** Particles that live on the GPU: petals, confetti, sparks, fountain drops. State is one time uniform, so pausing and photographs stay exact. */
import * as THREE from 'three'; import type { Rng } from '../../core/rng';
export interface BurstOpts { n: number; life: number; /** seconds over which the emission is spread */ spread: number; size: [number, number]; colors: number[]; glow?: number; gravity?: number; drag?: number; flutter?: number; /** 0 = tumbling leaves, 1 = streaks along the flight, 2 = round soft dots */ kind: 0 | 1 | 2; floor?: number; loop?: boolean; additive?: boolean }
export class Burst {
  mesh: THREE.Mesh; t = 1e3; private u: Record<string, THREE.IUniform>; private p0: THREE.InstancedBufferAttribute; private v0: THREE.InstancedBufferAttribute;
  constructor(rng: Rng, public o: BurstOpts, src: (i: number, p: THREE.Vector3, v: THREE.Vector3) => void) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = o.n;
    const a = new Float32Array(o.n * 3), b = new Float32Array(o.n * 3), c = new Float32Array(o.n * 3), s = new Float32Array(o.n * 4), p = new THREE.Vector3(), v = new THREE.Vector3(), col = new THREE.Color();
    for (let i = 0; i < o.n; i++) { src(i, p, v); p.toArray(a, i * 3); v.toArray(b, i * 3); col.set(o.colors[i % o.colors.length]).toArray(c, i * 3); s.set([rng.next(), rng.next(), rng.next(), rng.range(0.7, 1.3)], i * 4); }
    this.p0 = new THREE.InstancedBufferAttribute(a, 3); this.v0 = new THREE.InstancedBufferAttribute(b, 3); g.setAttribute('p0', this.p0); g.setAttribute('v0', this.v0); g.setAttribute('col', new THREE.InstancedBufferAttribute(c, 3)); g.setAttribute('s', new THREE.InstancedBufferAttribute(s, 4));
    this.u = { t: { value: 0 }, life: { value: o.life }, spread: { value: o.spread }, size: { value: new THREE.Vector2(...o.size) }, G: { value: o.gravity ?? 9.8 }, k: { value: o.drag ?? 1 }, fl: { value: o.flutter ?? 0 }, floorY: { value: o.floor ?? 0.02 }, light: { value: new THREE.Color(1, 1, 1) }, glow: { value: o.glow ?? 0 }, off: { value: new THREE.Vector3() } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, transparent: o.kind !== 0, depthWrite: o.kind === 0, premultipliedAlpha: true, blending: o.kind === 0 ? THREE.NoBlending : THREE.NormalBlending,
      vertexShader: `attribute vec3 p0,v0,col; attribute vec4 s; uniform float t,life,spread,G,k,fl,floorY; uniform vec2 size; uniform vec3 off; varying vec3 vC; varying vec2 vU; varying float vA,vS;
      vec3 at(float a){ float e=(1.-exp(-k*a))/k; vec3 p=p0+off+v0*e; p.y-=G/k*(a-e); p.x+=sin(a*(2.+s.y*2.)+s.x*6.3)*fl*min(a,1.); p.z+=cos(a*(1.7+s.z*2.)+s.y*6.3)*fl*min(a,1.); return p; }
      void main(){ float a=t-s.x*spread; ${o.loop ? 'a=mod(a,life);' : ''} float L=life*s.w; vA=(a<0.||a>L)?0.:1.; vec3 p=at(max(a,0.)); float rest=step(p.y,floorY); p.y=max(p.y,floorY+s.z*.012); vC=col; vU=position.xy+.5; vS=a/L; vec4 mv;
      ${o.kind === 0 ? `float r1=a*(3.+s.y*7.)+s.x*6.3,r2=a*(2.+s.z*5.)+s.y*6.3; if(rest>.5){r1=1.5708;r2=s.x*6.3;} vec3 q=vec3(position.xy*size*s.w,0.); q.yz=vec2(q.y*cos(r1),q.y*sin(r1)); q.xz=mat2(cos(r2),-sin(r2),sin(r2),cos(r2))*q.xz; vC*=.72+.28*abs(cos(r1)); mv=viewMatrix*vec4(p+q*vA,1.);`
        : o.kind === 1 ? `vec3 d=p-at(max(a-.018,0.)); vec4 h=viewMatrix*vec4(p,1.); vec3 dv=(viewMatrix*vec4(d,0.)).xyz; vec2 ax=length(dv.xy)>1e-5?normalize(dv.xy):vec2(0,1); float len=length(dv.xy)+size.y; h.xy+=ax*position.y*len+vec2(-ax.y,ax.x)*position.x*size.x; mv=h; vA*=(1.-vS)*(1.-rest);`
        : 'mv=viewMatrix*vec4(p,1.); mv.xy+=position.xy*size*s.w*(1.+vS); vA*=(1.-vS);'}
      gl_Position=projectionMatrix*mv; if(vA<=0.) gl_Position=vec4(2.,2.,0.,1.); }`,
      fragmentShader: `uniform vec3 light; uniform float glow; varying vec3 vC; varying vec2 vU; varying float vA,vS; void main(){ ${o.kind === 0 ? 'vec2 q=(vU-.5)*2.; ' + (o.flutter ? 'float y=q.y*.5+.5, w=.96*pow(max(sin(3.1416*pow(y,.62)),0.),.62); if(abs(q.x)>w||y>.98-.13*exp(-q.x*q.x*26.)) discard; ' : '') + 'gl_FragColor=vec4(vC*(light+glow)' + (o.flutter ? '*mix(vec3(.86,.72,.66),vec3(1.06),smoothstep(0.,.75,y))*(1.-.2*q.x*q.x)' : '') + ',1.);' : `vec2 q=(vU-.5)*2.; float f=${o.kind === 1 ? 'max(0.,1.-q.x*q.x)*max(0.,1.-q.y*q.y)' : 'max(0.,1.-dot(q,q))'}*vA; gl_FragColor=vec4(vC*(light+glow)*f,${o.additive ? '0.' : 'f*.5'});`} }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.noReflect = true; this.mesh.renderOrder = 8;
  }
  set light(c: THREE.Color) { this.u.light.value.copy(c); } setLight(r: number, g: number, b: number) { this.u.light.value.setRGB(r, g, b); }
  offset(v: THREE.Vector3) { this.u.off.value.copy(v); }
  fire() { this.t = 0; } stop() { this.t = 1e3; }
  update(dt: number, on = true) { this.t += dt; this.u.t.value = this.t; this.mesh.visible = on && (!!this.o.loop || this.t < this.o.spread + this.o.life * 1.3); }
}

/** the picture on the LED wall: rays, a pulsing sun and an equaliser in the colours of the song, drawn as LEDs */
export function createLedPicture(w: number, h: number, name: THREE.Texture) { const u = { t: { value: 0 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, gain: { value: 0 }, beat: { value: 0 }, name: { value: name }, nk: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform float t,gain,beat,nk; uniform vec3 a,b; uniform sampler2D name; varying vec2 vU; float h1(float x){ return fract(sin(x*91.7)*4375.5); }
    void main(){ vec2 g=vec2(210.,105.),c=(floor(vU*g)+.5)/g,p=(c-vec2(.5,.42))*vec2(2.,1.); float r=length(p),an=atan(p.y,p.x); vec3 k=mix(b*.05,a*.16,c.y); float ray=smoothstep(.1,.9,sin(an*14.+t*.6)*.5+.5)*smoothstep(1.1,.2,r); k+=mix(a,b,c.x)*ray*.32; float sun=smoothstep(.31+.05*beat,.29+.05*beat,r); float cut=step(.35,fract((p.y+.3)*13.-t*.4))+step(.02,p.y); k=mix(k,mix(b,vec3(1.,.85,.6),clamp(p.y*2.+.6,0.,1.))*.95,sun*min(1.,cut));
      float i=floor(c.x*42.),e=.07+.2*h1(i+floor(t*4.))*(.5+beat)+.07*sin(i*.6+t*3.); k+=a*step(c.y,e)*.75; float n=texture2D(name,vec2(c.x,(c.y-.62)*3.2)).r*step(.62,c.y)*step(c.y,.93); k=mix(k,mix(b,vec3(1.),.45)*.75,n*nk);
      vec2 f=fract(vU*g)-.5; float fw=fwidth(vU.x*g.x); float dotm=mix(smoothstep(.5,.3,length(f))*1.6,.92,clamp(fw*1.6,0.,1.)); gl_FragColor=vec4(k*dotm*gain+.0015,1.); }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); return { mesh: o, u }; }
