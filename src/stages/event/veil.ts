/** A sheer veil: gathered at the back of the head, falling in soft folds. It hangs from the head, so it swings with it. */
import * as THREE from 'three'; import type { Human } from '../../kits/human';
export function addVeil(h: Human, len = 0.82): THREE.Mesh {
  const nu = 72, nv = 40, g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position; const S = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = 0.5 - p.getY(i), gather = S(0, 0.16, v); // over the crown first, then straight down behind the shoulders
    const a = u * (0.55 + 0.95 * gather), r = 0.012 + 0.108 * S(0, 0.22, v) + 0.085 * S(0.18, 1, v), fold = Math.sin(u * 21 + Math.sin(u * 5) * 1.4 + v * 1.2) * (0.004 + 0.02 * v) + Math.sin(u * 9 + 1) * 0.012 * v; const drop = v * len, over = Math.min(1, v / 0.12);
    p.setXYZ(i, Math.sin(a) * (r + fold) * (1 + 0.25 * v), 0.118 - 0.03 * over * over - Math.max(0, drop - 0.05), 0.05 + Math.cos(a) * (r + fold) * (0.95 + 0.2 * S(0.2, 0.5, v))); }
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.75, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = uv;'); // more threads in the way where the cloth is seen edge on, and at the hem
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <alphatest_fragment>', 'float vE = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition))); diffuseColor.a *= mix(.4, 1., smoothstep(.04, .42, 1. - vQ.y)) * (.55 + 1.5 * vE * vE + .8 * smoothstep(.985, .995, vQ.y < .5 ? 1. - vQ.y : 0.) + .7 * smoothstep(.985, .995, abs(vQ.x - .5) * 2.));');
    // tulle in front of the sun lights up: what falls on its far side comes through, most of all towards the lens
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
void RE_Direct_Veil(const in IncidentLight L,const in vec3 gp,const in vec3 gn_,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial m,inout ReflectedLight r){ RE_Direct_Physical(L,gp,gn_,gv,gc,m,r); float s=saturate(dot(-gv,L.direction)), s2=s*s; r.directDiffuse+=L.color*vec3(1.,.95,.88)*(saturate(-dot(gn_,L.direction))*.8+s2*s2*2.2)*RECIPROCAL_PI; }
#undef RE_Direct
#define RE_Direct RE_Direct_Veil`); }; m.customProgramCacheKey = () => 'veil3';
  const o = new THREE.Mesh(g, m); o.renderOrder = 3; o.receiveShadow = true; h.attach(o, 'head'); return o;
}
