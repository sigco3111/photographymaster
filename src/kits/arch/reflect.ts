/** Planar reflections for wet ground: re-renders the scene mirrored at half resolution; every material made with `wet` picks it up. Costs one extra scene pass, so enable it only on rainy stages (quality high+). */
import { obliqueNear } from '../../core/depth';
import * as THREE from 'three';
import { wetReflection } from '../materials';
export class WetReflections {
  /** add to the scene */ readonly object: THREE.Mesh; private cam = new THREE.PerspectiveCamera(); private rt: THREE.WebGLRenderTarget; private busy = false; enabled = true;
  /** y = height of the reflecting surface; scale = resolution relative to the frame height; hide = objects to leave out (rain, hero hands...) */
  constructor(renderer: THREE.WebGLRenderer, private o: { y?: number; scale?: number; hide?: THREE.Object3D[]; far?: number } = {}) {
    void renderer; this.rt = new THREE.WebGLRenderTarget(960, 540, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 0 });
    const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }); this.object = new THREE.Mesh(new THREE.PlaneGeometry(.001, .001), m); this.object.frustumCulled = false; this.object.renderOrder = -1000; this.object.name = 'wet-reflections'; this.object.userData.noBatch = true; this.object.onBeforeRender = (r, s, c) => this.render(r, s as THREE.Scene, c as THREE.PerspectiveCamera);
  }
  private render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const y = this.o.y ?? 0, U = wetReflection; if (this.busy || !camera.isPerspectiveCamera || !scene.isScene) return; if (!this.enabled) { U.kRP.value.y = 0; return; } const p = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld); if (p.y < y + .02) { U.kRP.value.y = 0; return; } this.busy = true;
    const cur = r.getRenderTarget(); const h = Math.max(64, Math.round((cur ? cur.height : r.domElement.height) * (this.o.scale ?? .5))), w = Math.round(h * camera.aspect); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const c = this.cam; const S = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1); /* mirrored camera: reflect pose, flip its local y to stay right-handed */ const M = S.multiply(camera.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1)); c.matrixAutoUpdate = false; c.matrix.copy(M); c.matrixWorld.copy(M); c.matrixWorldInverse.copy(M).invert(); c.matrixWorldAutoUpdate = false; c.position.setFromMatrixPosition(M);
    (c as any)._reversedDepth = camera.reversedDepth; const P = c.projectionMatrix.copy(camera.projectionMatrix); P.elements[5] *= 1; P.elements[9] *= -1; const VP = new THREE.Matrix4().multiplyMatrices(P, c.matrixWorldInverse); const B = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); U.kRM.value.multiplyMatrices(B, VP);
    /* oblique near plane at the water level */ const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y + .015)).applyMatrix4(c.matrixWorldInverse); const cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), q = new THREE.Vector4(); const e = P.elements; q.x = (Math.sign(cp.x) + e[8]) / e[0]; q.y = (Math.sign(cp.y) + e[9]) / e[5]; q.z = -1; q.w = 1 / camera.far; obliqueNear(e, cp, q, camera.reversedDepth); c.projectionMatrixInverse.copy(P).invert();
    const hid = (this.o.hide ?? []).filter(x => x.visible); hid.forEach(x => (x.visible = false)); const au = r.shadowMap.autoUpdate, ac = r.autoClear; r.shadowMap.autoUpdate = false; r.autoClear = true; U.kRP.value.y = 0; U.kRT.value = null; r.setRenderTarget(this.rt); r.render(scene, c); r.shadowMap.autoUpdate = au; r.autoClear = ac; r.setRenderTarget(cur); hid.forEach(x => (x.visible = true));
    U.kRT.value = this.rt.texture; U.kRP.value.set(y, 1, 6, 0); this.busy = false;
  }
  dispose() { wetReflection.kRP.value.y = 0; wetReflection.kRT.value = null; this.rt.dispose(); this.object.removeFromParent(); }
}
