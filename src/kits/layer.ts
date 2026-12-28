/** Surfaces built exactly on top of each other would blink. Every separate piece of a merged object gets a small number, and its depth is moved towards the camera
 *  by that many hair's breadths (0.005 mm each at 2 m), so one of the two always wins: the one that was added later, usually the detail. The picture itself does not move. Needs the reversed depth buffer. */
import * as THREE from 'three';
const N = 16, C = THREE.ShaderChunk as Record<string, string>;
if (!C.project_vertex.includes('LAYERED')) {
  C.batching_pars_vertex += /* glsl */`
#if defined( LAYERED ) && defined( USE_REVERSED_DEPTH_BUFFER )
 attribute vec4 aLay;
#endif
`;
  C.project_vertex += /* glsl */`
#if defined( LAYERED ) && defined( USE_REVERSED_DEPTH_BUFFER )
 gl_Position.z *= 1.0 + aLay.x * 2.5e-6;
#endif
`;
}
/** numbers the pieces (runs of triangles that share no corner with the ones before) of a geometry; start keeps pieces of different objects apart */
export function numberPieces(g: THREE.BufferGeometry, start = 0) {
  const ix = g.index, n = g.attributes.position.count; if (!ix) return start; const id = ix.array, a = new Uint8Array(n * 4); let top = -1, k = start;
  for (let i = 0; i + 2 < id.length; i += 3) { const p = id[i], q = id[i + 1], r = id[i + 2]; if (p > top && q > top && r > top) k++; top = Math.max(top, p, q, r); const v = 3 + k % N; if (!a[p * 4]) a[p * 4] = v; if (!a[q * 4]) a[q * 4] = v; if (!a[r * 4]) a[r * 4] = v; }
  g.setAttribute('aLay', new THREE.BufferAttribute(a, 4)); return k;
}
export function layered<T extends THREE.Material>(m: T): T { const q = m as unknown as { defines?: Record<string, unknown>; isShaderMaterial?: boolean }; if (q.isShaderMaterial || q.defines && 'LAYERED' in q.defines) return m; q.defines = { ...q.defines, LAYERED: '' }; m.needsUpdate = true; return m; }
