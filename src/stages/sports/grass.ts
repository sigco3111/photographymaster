/** Real blades where the lens looks: one instanced draw that follows the bottom edge of the frame. Every tuft is hashed from its own patch of ground, so nothing swims when the patch moves. */
import * as THREE from 'three';
import { HL, HW, LINE_X, LINE_Z } from './layout';
import { TURF_GLSL } from './pitch';

const NA = 100, NB = 190, STEP = 0.05, BLADES = 8; void HL; void HW;
export class Blades {
  mesh: THREE.Mesh; private U = { cell: { value: new THREE.Vector2() }, dim: { value: new THREE.Vector2(NA, NB) }, px: { value: 0.001 }, eye: { value: new THREE.Vector3() } }; private d = new THREE.Vector3();
  constructor() {
    const p: number[] = [], b: number[] = [], h = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
    for (let i = 0; i < BLADES; i++) { const x = (h(i + 1) - 0.5) * 1.25, z = (h(i + 21) - 0.5) * 1.25, r = h(i + 41), a = h(i + 61) * 6.283; for (const k of [0, 1, 2]) { p.push(x, k === 2 ? 1 : 0, z); b.push(k === 2 ? 0 : k - 0.5, r, a); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.instanceCount = NA * NB;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, this.U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n#define LN_AA( d ) 0.012\nattribute vec3 aB; uniform vec2 cell, dim; uniform float px; uniform vec3 eye; varying vec4 vG; varying float vT, vSh;\n${TURF_GLSL}`)
        .replace('#include <beginnormal_vertex>', /* glsl */`int nx = int( dim.x ); vec2 ij = vec2( float( gl_InstanceID % nx ), float( gl_InstanceID / nx ) ); vec2 c = cell + ij - dim * 0.5; float r1 = h21( c + 0.5 ), r2 = h21( c + 71.3 ); vec2 W = ( c + vec2( r1, r2 ) ) * ${STEP}; float ro = r1 * 6.283, cr = cos( ro ), sr = sin( ro ); vec2 off = mat2( cr, sr, - sr, cr ) * position.xz * ${STEP}; W += off; vec2 e2 = abs( ij - dim * 0.5 ) / ( dim * 0.5 ); float ed = pow( pow( e2.x, 4.0 ) + pow( e2.y, 4.0 ), 0.25 ); float edge = 1.0 - smoothstep( 0.35, 1.0, ed );
        vec3 toE = eye - vec3( W.x, 0.0, W.y ); float dE = length( toE ); vec2 vhB = normalize( toE.xz + 1e-5 ); Turf T = turfAt( W, vhB, 0.03, 0.03 ); vSh = pow( 1.0 - clamp( toE.y / dE, 0.0, 1.0 ), 6.0 ) * clamp( 0.55 + 0.6 * T.lean, 0.1, 1.2 ); float inP = step( abs( W.x ), ${LINE_X.toFixed(2)} ) * step( abs( W.y ), ${LINE_Z.toFixed(2)} ), inT = step( abs( W.x ), 57.85 ) * step( abs( W.y ), 38.25 ); vec3 dv = divots( W ); float bare = smoothstep( 0.35, 0.7, T.wear );
        float H = mix( mix( 0.014, 0.028, aB.y ), mix( 0.018, 0.034, aB.y ), inP ) * mix( 0.6, 1.0, edge ) * step( h21( c + aB.y * 13.0 + 4.0 ), edge * ( 1.0 - smoothstep( 0.0032, 0.0062, px * dE ) ) ) * inT * ( 1.0 - 0.8 * bare ) * ( 1.0 - dv.x ) * ( 1.0 + 0.8 * dv.y ); float pn = clamp( paint( W ), 0.0, 1.0 ); H *= 1.0 - 0.55 * pn; float wd = max( mix( 0.0045, 0.0026, aB.y ), px * dE * 0.85 ) * step( 0.0045, H );
        float az = aB.z + ro; vec2 lean = vec2( cos( az ), sin( az ) ) * 0.55 + vec2( 0.0, T.band * 0.5 ); vec2 side = normalize( vec2( - vhB.y, vhB.x ) + 0.7 * vec2( cos( az * 3.0 ), sin( az * 3.0 ) ) );
        vec3 q = vec3( W.x + side.x * aB.x * wd + lean.x * H * position.y, H * position.y, W.y + side.y * aB.x * wd + lean.y * H * position.y ); vec3 objectNormal = normalize( vec3( lean.x * 0.7 + side.x * aB.x * 0.9, 1.0, lean.y * 0.7 + side.y * aB.x * 0.9 ) );
        vec3 col = mix( runOff( W, vhB, T.n1 ), T.col, inP ); col = mix( col, col * vec3( 1.9, 1.25, 0.8 ), smoothstep( 0.80, 1.0, r2 ) * 0.7 ); col = mix( col, vec3( 0.62, 0.64, 0.58 ), pn * step( 0.18, aB.y ) * inT ); vG = vec4( col * mix( 0.95, 1.5, aB.y ), step( 0.965, h21( c + aB.y * 9.0 ) ) * fract( r2 * 91.0 + aB.y * 7.0 ) ); vT = position.y;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = q;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vG; varying float vT, vSh;').replace('#include <color_fragment>', 'diffuseColor.rgb = vG.rgb * mix( 0.38, 1.50, vT );').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= vec3( 0.18, 0.24, 0.15 ) + vec3( 0.50, 0.52, 0.36 ) * vSh; reflectedLight.indirectSpecular *= vec3( 0.16, 0.22, 0.13 ); /* the same thin sheen as the ground sheet, or the patch of real blades shows as a pale field */')
        .replace('#include <emissivemap_fragment>', /* glsl */`{ float tw = fract( vG.w * 43.0 + dot( normalize( vViewPosition ), vec3( 17.0, 29.0, 13.0 ) ) ); totalEmissiveRadiance += vec3( 1.0, 1.06, 1.18 ) * 1.3 * step( 0.02, vG.w ) * smoothstep( 0.86, 1.0, tw ) * smoothstep( 0.55, 0.8, vT ); }`); };
    m.customProgramCacheKey = () => 'sports-blades3'; this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'blades'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  update(cam: THREE.PerspectiveCamera) {
    const e = cam.projectionMatrix.elements, p = this.U.eye.value.setFromMatrixPosition(cam.matrixWorld), d = this.d.set(0, 0, -1).transformDirection(cam.matrixWorld); const hf = Math.atan(1 / e[5]), pitch = Math.asin(d.y), low = hf - pitch; const near = low > 0.01 ? p.y / Math.tan(Math.min(1.5, low)) : 1e9; const vis = near < 46 && p.y < 3.2; this.mesh.visible = vis; if (!vis) return;
    const l = Math.hypot(d.x, d.z) || 1, alongX = Math.abs(d.x) > Math.abs(d.z), c = Math.max(1.2, near) + NB * STEP * 0.40; this.U.dim.value.set(alongX ? NB : NA, alongX ? NA : NB); this.U.cell.value.set(Math.round((p.x + d.x / l * c) / STEP), Math.round((p.z + d.z / l * c) / STEP)); this.U.px.value = 1 / (e[5] * 600);
  }
}
