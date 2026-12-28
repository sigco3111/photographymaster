/** Simple things to put in a hand on the people test page (obj=name): the origin is where the attach frame of the hand is, +Y to the thumb, -Z along the fingers */
import * as THREE from 'three';
const M = (c: number, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), at = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; return o; };
export function testProp(name: string): THREE.Object3D {
  const [k, a, b] = name.split(':'), g = new THREE.Group(), v = a === undefined ? undefined : +a; void b;
  if (k === 'rod') g.add(at(new THREE.CylinderGeometry(v ?? 0.012, v ?? 0.012, 0.5, 16), M(0x6b2f1a)));
  else if (k === 'cup') g.add(at(new THREE.CylinderGeometry(0.036, 0.028, 0.1, 20), M(0xf2efe8), 0, 0, -0.02));
  else if (k === 'mug') { g.add(at(new THREE.CylinderGeometry(0.04, 0.038, 0.095, 24), M(0x9c4a2f), 0, 0, -0.072)); g.add(at(new THREE.TorusGeometry(0.026, 0.006, 8, 20), M(0x9c4a2f), 0, 0, -0.026, 0, Math.PI / 2)); }
  else if (k === 'plate') g.add(at(new THREE.CylinderGeometry(0.13, 0.08, 0.018, 32), M(0xf4f2ec), 0, 0, -0.11, 0, 0, Math.PI / 2));
  else if (k === 'tray') g.add(at(new THREE.BoxGeometry(0.02, 0.4, 0.3), M(0x8a6a45), 0, 0, -0.13));
  else if (k === 'brush') { g.add(at(new THREE.CylinderGeometry(0.004, 0.0055, 0.2, 10), M(0xb98a55), 0, 0.05, -0.01, -0.5)); }
  else if (k === 'mic') { g.add(at(new THREE.CylinderGeometry(0.015, 0.011, 0.17, 16), M(0x1a1a1c), 0, -0.02, 0)); g.add(at(new THREE.SphereGeometry(0.026, 16, 12), M(0x55585c, 0.3), 0, 0.085, 0)); }
  else if (k === 'book') g.add(at(new THREE.BoxGeometry(0.022, 0.21, 0.14), M(0x2f5a55), 0, 0, -0.075));
  else if (k === 'bat') g.add(at(new THREE.CylinderGeometry(0.013, 0.013, 0.12, 14), M(0x222326), 0, 0, -0.02, 0.6));
  else if (k === 'knife') { g.add(at(new THREE.BoxGeometry(0.022, 0.026, 0.12), M(0x1c1c1e), 0, 0, 0)); g.add(at(new THREE.BoxGeometry(0.003, 0.045, 0.2), M(0xc9ccd0, 0.2), 0, -0.008, -0.16)); }
  else if (k === 'box') g.add(at(new THREE.BoxGeometry(v ?? 0.06, 0.12, 0.03), M(0x3b5f8a)));
  else if (k === 'ball') g.add(at(new THREE.SphereGeometry(v ?? 0.035, 20, 14), M(0xc43a2e)));
  return g;
}
