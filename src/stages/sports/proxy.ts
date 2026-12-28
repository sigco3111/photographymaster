/** Distance LOD for kit humans: the whole body in ONE skinned draw with baked vertex colours, sharing the hero's skeleton. It is also the shadow caster at every distance, so a player costs 1 draw per cascade instead of 5. */
import * as THREE from 'three';
import { createHuman, farOpts, type Human, type HumanOpts } from '../../kits/human'; import { inHand } from '../../kits/human/lod';

type U = { uC1?: { value: THREE.Color[] }; uC2?: { value: THREE.Color[] }; uS?: { value: THREE.Vector4[] } };
const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }); solid.userData.shared = true;
const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide }); ghost.userData.shared = true;
const P = new THREE.Vector3(), I = new THREE.Matrix4();
/** vertex clustering: snaps triangles to a grid cell's first vertex (per colour and main bone) and drops the collapsed ones */
function cluster(pos: Float32Array, col: Float32Array, si: Uint16Array, ix: Uint32Array, cell: number) {
  const first = new Map<string, number>(), to = new Uint32Array(pos.length / 3); for (let i = 0; i < to.length; i++) { if (inHand(si[i * 4])) { to[i] = i; continue; } /* fingers would melt into rags */ const q = (k: number) => Math.round(pos[i * 3 + k] / cell); const key = `${q(0)},${q(1)},${q(2)},${Math.round(col[i * 3] * 12)},${Math.round(col[i * 3 + 2] * 12)},${si[i * 4]}`; const f = first.get(key); if (f === undefined) { first.set(key, i); to[i] = i; } else to[i] = f; }
  const out: number[] = [], seen = new Set<string>(); for (let i = 0; i < ix.length; i += 3) { const a = to[ix[i]], b = to[ix[i + 1]], c = to[ix[i + 2]]; if (a === b || b === c || a === c) continue; const key = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(key)) continue; seen.add(key); out.push(a, b, c); } stats.before += ix.length / 3; stats.after += out.length / 3; return new Uint32Array(out);
}
export const stats = { before: 0, after: 0 };
export class LodHuman {
  private hero: THREE.Object3D[]; private far: THREE.SkinnedMesh; near = true;
  constructor(public h: Human, o: HumanOpts, private px = 120) {
    const inner = h.root.children[0]; this.hero = inner.children.filter(c => (c as THREE.SkinnedMesh).isSkinnedMesh); const low = createHuman({ ...farOpts(o, h.height), lod: 'far' }); const src = low.root.children[0].children.filter(c => (c as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh[];
    let nv = 0, ni = 0; for (const m of src) { nv += m.geometry.attributes.position.count; ni += m.geometry.index!.count; } const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), ix = new Uint32Array(ni); let v = 0, k = 0; const c = new THREE.Color();
    src.forEach((m, mi) => { const g = m.geometry, a = g.attributes, u = (m.material as THREE.Material).userData.u as U, n = a.position.count; const data = a.aData; const mc = (m.material as THREE.MeshStandardMaterial).color, isCloth = !!u?.uC1;
      for (let i = 0; i < n; i++) { for (let q = 0; q < 3; q++) { pos[(v + i) * 3 + q] = a.position.getComponent(i, q); nor[(v + i) * 3 + q] = a.normal.getComponent(i, q); } for (let q = 0; q < 4; q++) { si[(v + i) * 4 + q] = a.skinIndex.getComponent(i, q); sw[(v + i) * 4 + q] = a.skinWeight.getComponent(i, q); } let ao = 1;
        if (isCloth) { const s = Math.round(data.getX(i)); c.copy(u.uC1!.value[s]); if (u.uS!.value[s].z > 0.5) c.lerp(u.uC2!.value[s], 0.35); ao = data.getY(i); } else { c.copy(mc); if (mi === 0) { ao = 0.92; } else if (m.material !== src[0].material) ao = 0.75; } c.multiplyScalar(0.45 + 0.55 * Math.min(1, ao)); c.toArray(col, (v + i) * 3); }
      const id = g.index!; for (let i = 0; i < id.count; i++) ix[k++] = id.getX(i) + v; v += n; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(new THREE.BufferAttribute(cluster(pos, col, si, ix, 0.024), 1));
    const f = this.far = new THREE.SkinnedMesh(g, ghost); f.bindMode = THREE.DetachedBindMode; f.bind((this.hero[0] as THREE.SkinnedMesh).skeleton, I); f.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.7); f.raycast = () => { }; f.castShadow = true; f.receiveShadow = true; inner.add(f); for (const m of this.hero) m.castShadow = false; for (const m of src) (m.material as THREE.Material).dispose();
  }
  dispose() { this.far.geometry.dispose(); // hand-held things leave the scene with the person, so the core's clean-up never sees them
    this.h.root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return; if (!m.geometry.userData.shared) m.geometry.dispose(); for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (!x.userData.shared) { for (const k in x) { const t = (x as unknown as Record<string, THREE.Texture>)[k]; if (t?.isTexture && !t.userData.shared) t.dispose(); } x.dispose(); } }); this.h.dispose(); }
  /** pick by projected height, so a long lens always gets the full model */
  select(cam: THREE.PerspectiveCamera) { const r = this.h.root.position, d = P.setFromMatrixPosition(cam.matrixWorld).distanceTo(r); const s = 1.8 * 540 * cam.projectionMatrix.elements[5] / Math.max(0.5, d); const n = s > this.px * (this.near ? 0.92 : 1.08); if (n !== this.near) { this.near = n; } for (const m of this.hero) m.visible = n; this.far.material = n ? ghost : solid; this.far.castShadow = d < 60; }
}
export const lods: LodHuman[] = [];
export function lodHuman(o: HumanOpts, px?: number): Human { const h = createHuman(o); lods.push(new LodHuman(h, o, px)); return h; }
