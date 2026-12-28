/** The real wall surfaces near eye height, in a small grid. Columns, ledges and shop fronts stand out from the simple collision boxes; the walking camera must stay on this side of them too. */
import * as THREE from 'three';
const CELL = 2, key = (x: number, z: number) => (x + 4096) * 8192 + z + 4096;
export class Walls {
  private grid = new Map<number, number[]>(); /** awnings, roofs and ceilings low enough to be in the way of a raised camera */ private roof = new Map<number, number[]>(); private tri: number[] = [];
  constructor(scene?: THREE.Object3D, ground?: (x: number, z: number) => number) {
    if (!scene || !ground) return; scene.updateMatrixWorld(); const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e = new THREE.Vector3();
    scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !m.name.startsWith('batch:') || (m as any).isInstancedMesh || !m.visible) return; const mt = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material; if (!mt || mt.transparent || mt.alphaTest) return;
      const pos = m.geometry.attributes.position, ix = m.geometry.index, N = ix ? ix.count : pos.count;
      for (let i = 0; i + 2 < N; i += 3) { for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
        const [a, b, c] = v, d = Math.max(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a)); if (d < 0.16) continue; n.subVectors(b, a).cross(e.subVectors(c, a)); const l = n.length(); if (l < 1e-3) continue; const flat = Math.abs(n.y) > l * 0.75, grid = flat ? this.roof : this.grid; // small bits
        const g = ground((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3), y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y); if (flat ? y0 > g + 4.6 || y0 < g + 1.75 : y0 > g + 3.4 || y1 < g + 0.7) continue;
        const id = this.tri.length; this.tri.push(a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z);
        const x0 = Math.floor(Math.min(a.x, b.x, c.x) / CELL), x1 = Math.floor(Math.max(a.x, b.x, c.x) / CELL), z0 = Math.floor(Math.min(a.z, b.z, c.z) / CELL), z1 = Math.floor(Math.max(a.z, b.z, c.z) / CELL); if ((x1 - x0) * (z1 - z0) > 400) continue;
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = key(x, z), q = grid.get(k); if (q) q.push(id); else grid.set(k, [id]); } } });
  }
  get size() { return this.tri.length / 9; }
  /** distance along the unit direction d to the first wall, or max */
  hit(o: THREE.Vector3, d: THREE.Vector3, max: number, roofs = false) { if (roofs) max = this.cast(this.roof, o, d, max); return this.cast(this.grid, o, d, max); }
  private cast(grid: Map<number, number[]>, o: THREE.Vector3, d: THREE.Vector3, max: number) {
    const T = this.tri; let best = max; const ex = o.x + d.x * max, ez = o.z + d.z * max;
    for (let x = Math.floor(Math.min(o.x, ex) / CELL); x <= Math.floor(Math.max(o.x, ex) / CELL); x++) for (let z = Math.floor(Math.min(o.z, ez) / CELL); z <= Math.floor(Math.max(o.z, ez) / CELL); z++) for (const i of grid.get(key(x, z)) ?? []) {
      const ux = T[i + 3], uy = T[i + 4], uz = T[i + 5], vx = T[i + 6], vy = T[i + 7], vz = T[i + 8], px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx, det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-9) continue;
      const sx = o.x - T[i], sy = o.y - T[i + 1], sz = o.z - T[i + 2], a = (sx * px + sy * py + sz * pz) / det; if (a < 0 || a > 1) continue; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, b = (d.x * qx + d.y * qy + d.z * qz) / det; if (b < 0 || a + b > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det; if (t > 0 && t < best) best = t; }
    return best;
  }
}
