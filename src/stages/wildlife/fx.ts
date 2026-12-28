/** Dust and spray: one pool of CPU-driven billboards, plus slow haze sheets. World state only moves in update(dt). */
import * as THREE from 'three'; import type { Rng } from '../../core/rng';
const NOISE = /* glsl */`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); return g; };
interface Pt { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; s0: number; s1: number; a: number; kind: number; seed: number }
export class Puffs {
  object: THREE.Mesh; private P: Pt[] = []; private i = 0; private aP: THREE.InstancedBufferAttribute; private aQ: THREE.InstancedBufferAttribute;
  constructor(private n: number, private rng: Rng, sun: THREE.Vector3, sunCol: THREE.Color, private wind: THREE.Vector3) {
    const g = quad(); this.aP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.aQ = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.aP.setUsage(THREE.DynamicDrawUsage); this.aQ.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.aP); g.setAttribute('aQ', this.aQ); g.instanceCount = n;
    for (let k = 0; k < n; k++) this.P.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 0, s0: 0, s1: 0, a: 0, kind: 0, seed: 0 });
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { sun: { value: sun }, sunCol: { value: sunCol } }, vertexShader: /* glsl */`attribute vec4 aP,aQ; varying vec2 vU; varying vec4 vQ; varying float vF; uniform vec3 sun; void main(){ vU=position.xy; vQ=aQ; vec4 mv=viewMatrix*vec4(aP.xyz,1.); float ro=aQ.y*6.28+aQ.x*(aQ.y-.5)*1.6,c=cos(ro),s=sin(ro); vec3 v=normalize(aP.xyz-cameraPosition); vF=max(dot(v,sun),0.); mv.xy+=(aQ.z>.5?position.xy:mat2(c,s,-s,c)*position.xy)*aP.w; vQ.w*=smoothstep(aP.w*.3,aP.w*1.6,-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */`precision highp float; varying vec2 vU; varying vec4 vQ; varying float vF; uniform vec3 sunCol; ${NOISE}
void main(){ float r=dot(vU,vU); if(r>1.) discard; if(vQ.z>.5){ float a=(1.-r)*vQ.w; gl_FragColor=vec4(mix(vec3(.5,.45,.4),sunCol,.25+.75*pow(vF,4.))*(.5+1.6*pow(vF,5.)),a); return; }
 vec2 q=vU*1.3+vQ.y*37.; float n=vn(q*1.4+vQ.x)*.55+vn(q*3.3-vQ.x*.7)*.3+vn(q*8.)*.15; float a=smoothstep(1.,.05,r)*smoothstep(.2,.8,n)*vQ.w; vec3 dust=vec3(.62,.44,.28); gl_FragColor=vec4(dust*(vec3(.30,.30,.36)+sunCol*(.32+1.5*pow(vF,6.)))*(.75+.4*n),a); }` });
    this.object = new THREE.Mesh(g, m); this.object.frustumCulled = false; this.object.renderOrder = 18; this.object.name = 'puffs';
  }
  /** kind 0 dust, 1 water */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, o: { life: number; s0: number; s1: number; a: number; kind?: number }) { const p = this.P[this.i]; this.i = (this.i + 1) % this.n; const r = this.rng; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.age = 0; p.life = o.life * r.range(0.75, 1.25); p.s0 = o.s0; p.s1 = o.s1 * r.range(0.7, 1.3); p.a = o.a; p.kind = o.kind ?? 0; p.seed = r.next(); }
  dust(x: number, y: number, z: number, power = 1, spread = 0.4) { const r = this.rng; this.emit(x + r.range(-spread, spread), y + 0.12, z + r.range(-spread, spread), r.range(-0.5, 0.5) * power, r.range(0.25, 0.9) * power, r.range(-0.5, 0.5) * power, { life: 3.4 + power, s0: 0.22 + 0.1 * power, s1: 1.1 + 0.9 * power, a: Math.min(0.55, 0.2 + 0.16 * power) }); }
  update(dt: number) {
    const A = this.aP.array as Float32Array, B = this.aQ.array as Float32Array, w = this.wind; for (let i = 0; i < this.n; i++) { const p = this.P[i], k = i * 4; if (p.age >= p.life) { if (A[k + 3]) { A[k + 3] = 0; B[k + 3] = 0; } continue; } p.age += dt; const u = Math.min(1, p.age / Math.max(1e-3, p.life));
      if (p.kind) { p.vy -= 9.8 * dt; } else { const f = Math.exp(-dt * 1.6); p.vx = w.x + (p.vx - w.x) * f; p.vz = w.z + (p.vz - w.z) * f; p.vy = 0.1 + (p.vy - 0.1) * f; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      A[k] = p.x; A[k + 1] = p.y; A[k + 2] = p.z; A[k + 3] = p.kind ? p.s0 + (p.s1 - p.s0) * u : p.s0 + (p.s1 - p.s0) * Math.pow(u, 0.55); B[k] = p.age; B[k + 1] = p.seed; B[k + 2] = p.kind; B[k + 3] = p.a * (p.kind ? 1 - u * u : Math.min(1, u * 12) * Math.pow(1 - u, 1.5)); }
    this.aP.needsUpdate = this.aQ.needsUpdate = true;
  }
}
/** Wide, faint sheets of dust hanging over the plain, bright against the sun. */
export function createHaze(spots: { x: number; y: number; z: number; w: number; h: number; a: number }[], sun: THREE.Vector3, sunCol: THREE.Color) {
  const g = quad(), n = spots.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4); spots.forEach((s, i) => { a.set([s.x, s.y, s.z, s.w], i * 4); b.set([s.h, s.a, (i * 0.618) % 1, 0], i * 4); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n; const u = { sun: { value: sun }, sunCol: { value: sunCol }, t: { value: 0 } };
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: u, vertexShader: /* glsl */`attribute vec4 aP,aQ; varying vec2 vU; varying vec3 vQ; uniform vec3 sun; uniform float t; void main(){ vU=position.xy; vec3 c=aP.xyz+vec3(sin(t*.05+aQ.z*9.)*4.,0.,cos(t*.04+aQ.z*7.)*3.); vec3 v=c-cameraPosition; float d=length(v); v/=d; vec3 r=normalize(cross(v,vec3(0,1,0))); vec3 p=c+r*position.x*aP.w+vec3(0,1,0)*(position.y*.5+.5)*aQ.x; vQ=vec3(aQ.z*31.+t*.012,aQ.y*(.1+1.3*pow(max(dot(v,sun),0.),5.))*smoothstep(aP.w*.5,aP.w*1.8,d),0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: /* glsl */`precision highp float; varying vec2 vU; varying vec3 vQ; uniform vec3 sunCol; ${NOISE} void main(){ float y=clamp(vU.y*.5+.5,0.,1.); float e=exp(-vU.x*vU.x*3.5)-.03; float v=smoothstep(0.,.3,y)*pow(max(1.-y,0.),1.6); float n=vn(vec2(vU.x*2.+vQ.x,y*2.))*.6+vn(vec2(vU.x*5.-vQ.x,y*5.))*.4; gl_FragColor=vec4(sunCol*vec3(1.,.78,.5)*max(e,0.)*v*(.35+n)*vQ.y,0.); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 17; o.name = 'haze'; return { object: o, update(dt: number) { u.t.value += dt; } };
}
