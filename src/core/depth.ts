/** Helpers for the reversed depth buffer (near = 1, far = 0), which keeps surfaces close together apart even hundreds of metres away. */
import type * as THREE from 'three';
/** moves the near plane of the projection matrix e to the plane cl (Lengyel); q = far corner of the view opposite the plane, with w = 1 / far */
export function obliqueNear(e: number[], cl: THREE.Vector4, q: THREE.Vector4, reversed: boolean) {
  cl.multiplyScalar((reversed ? 1 : 2) / cl.dot(q)); const s = reversed ? -1 : 1; e[2] = s * cl.x; e[6] = s * cl.y; e[10] = s * cl.z + s; e[14] = s * cl.w;
}
/** vertex shader line: the sky sits just in front of the far plane */
export const SKY_Z = /* glsl */`
#ifdef USE_REVERSED_DEPTH_BUFFER
 gl_Position.z = gl_Position.w * 1e-7;
#else
 gl_Position.z = gl_Position.w * 0.9999999;
#endif
`;
