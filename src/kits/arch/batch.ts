import * as THREE from 'three'; import { layered, numberPieces } from '../layer';
/** Merge static meshes below `root` by material (and by `cell` metres chunks for frustum culling). In place; returns root.
 *  Skipped: SkinnedMesh, InstancedMesh, Points/Lines, morphs, anything with userData.dynamic / noBatch (or below such a node), multi-material meshes. */
export function batch(root: THREE.Object3D, o: { cell?: number } = {}): THREE.Object3D {
  const cell = o.cell ?? 90; root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(); const groups = new Map<string, { mat: THREE.Material; cast: boolean; recv: boolean; order: number; items: { g: THREE.BufferGeometry; m: THREE.Matrix4 }[] }>(); const gone: THREE.Mesh[] = []; const c = new THREE.Vector3();
  const visit = (n: THREE.Object3D) => { if (n !== root && (n.userData.dynamic || n.userData.noBatch || !n.visible)) return; const m = n as any; if (m.isMesh && !m.isSkinnedMesh && !m.isInstancedMesh && !m.isBatchedMesh && !Array.isArray(m.material) && !m.geometry.morphAttributes.position && !m.customDepthMaterial && !hasHook(m)) {
      const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld); const g = m.geometry as THREE.BufferGeometry; if (!g.boundingSphere) g.computeBoundingSphere(); c.copy(g.boundingSphere!.center).applyMatrix4(M); const attrs = Object.keys(g.attributes).filter(a => a !== 'tangent' && a !== 'aLay').sort().join();
      const key = [m.material.uuid, m.castShadow, m.receiveShadow, m.renderOrder, attrs, Math.floor(c.x / cell + .5), Math.floor(c.z / cell + .5)].join('|'); let e = groups.get(key); if (!e) groups.set(key, e = { mat: m.material, cast: m.castShadow, recv: m.receiveShadow, order: m.renderOrder, items: [] }); e.items.push({ g, m: M }); gone.push(m); }
    for (const k of n.children) visit(k); }; visit(root);
  let layer = 0; const out: THREE.Mesh[] = []; for (const e of groups.values()) { const mesh = new THREE.Mesh(mergeGeometries(e.items), layered(e.mat)); layer = numberPieces(mesh.geometry, layer + 1); mesh.castShadow = e.cast; mesh.receiveShadow = e.recv; mesh.renderOrder = e.order; mesh.name = 'batch:' + e.mat.name; mesh.matrixAutoUpdate = false; out.push(mesh); }
  const geos = new Set(gone.map(m => m.geometry)); for (const m of gone) { if (m.children.length) { const g = new THREE.Group(); g.name = m.name; g.position.copy(m.position); g.quaternion.copy(m.quaternion); g.scale.copy(m.scale); g.userData = m.userData; for (const k of [...m.children]) g.add(k); m.parent?.add(g); } m.parent?.remove(m); }
  root.traverse(n => { const g = (n as any).geometry; if (g) geos.delete(g); }); for (const g of geos) if (!g.userData.shared) g.dispose(); prune(root, root); for (const m of out) root.add(m); return root;
}
const hasHook = (m: any) => m.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender;
function prune(n: THREE.Object3D, root: THREE.Object3D) { for (const k of [...n.children]) prune(k, root); if (n !== root && n.type === 'Group' && !n.children.length && !n.name && !Object.keys(n.userData).length) n.parent?.remove(n); }
/** merge geometries that share the same attribute names; bakes matrices; handles mirrored matrices */
export function mergeGeometries(items: { g: THREE.BufferGeometry; m?: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(); let nv = 0, ni = 0; for (const { g } of items) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); const nm = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const name of Object.keys(items[0].g.attributes)) { if (name === 'tangent' || name === 'aLay') continue; const a0 = items[0].g.attributes[name] as THREE.BufferAttribute; const same = items.every(({ g }) => { const a = g.attributes[name] as any; return a.array && a.array.constructor === a0.array.constructor && a.itemSize === a0.itemSize && a.normalized === a0.normalized && !a.isInterleavedBufferAttribute; }); const sz = name === 'color' && !same ? 4 : a0.itemSize;
    const arr = same ? new (a0.array.constructor as any)(nv * sz) : new Float32Array(nv * sz); const at = new THREE.BufferAttribute(arr, sz, same && a0.normalized); let o = 0;
    for (const { g, m } of items) { const a = g.attributes[name] as THREE.BufferAttribute; if (same) arr.set((a.array as any).subarray(0, a.count * sz), o * sz); else for (let i = 0; i < a.count; i++) for (let k = 0; k < sz; k++) arr[(o + i) * sz + k] = k < a.itemSize ? a.getComponent(i, k) : 1;
      if (m && name === 'position') for (let i = o; i < o + a.count; i++) { v.set(arr[i * sz], arr[i * sz + 1], arr[i * sz + 2]).applyMatrix4(m); arr[i * sz] = v.x; arr[i * sz + 1] = v.y; arr[i * sz + 2] = v.z; }
      if (m && name === 'normal') { nm.getNormalMatrix(m); for (let i = o; i < o + a.count; i++) { v.set(at.getX(i), at.getY(i), at.getZ(i)).applyMatrix3(nm).normalize(); at.setXYZ(i, v.x, v.y, v.z); } } o += a.count; }
    out.setAttribute(name, at); }
  let o = 0, k = 0; for (const { g, m } of items) { const n = g.index ? g.index.count : g.attributes.position.count, flip = m ? m.determinant() < 0 : false; for (let i = 0; i < n; i++) { const j = flip ? i - i % 3 + 2 - i % 3 : i; idx[k++] = o + (g.index ? g.index.getX(j) : j); } o += g.attributes.position.count; }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere(); return out;
}
