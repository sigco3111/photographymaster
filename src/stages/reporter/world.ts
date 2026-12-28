/** Assembly Square: city hall on its terrace (north), fountain, four rows of facades, the march avenue (south) and Tanner Street (east, the fire). */
import * as THREE from 'three'; import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../../core/rng'; import type { StageContext } from '../../core/types';
import { addBuildingColliders, batch, createBuilding, createRoad, createSidewalk, createSkyline, type BuildingOpts } from '../../kits/architecture';
import { mat, makeTexture, signTexture } from '../../kits/materials';
import { instancedProp, prop, type PropName, type PropOpts } from '../../kits/props';
import { createVehicle, type Vehicle } from '../../kits/vehicles';
import { scatter } from '../../kits/vegetation';
import { Cull, type Zone } from './zones'; import { weather } from './ground';
import { createHuman } from '../../kits/human'; import { createAnimal } from '../../kits/animals';

/** the last metres of a fire hose, from the nozzle backwards, in the frame of the front man (x right, y up, z back): past his right hip and through the hands of the second man, who stands 1.05 m behind (hands at points 6 and 8) */
export const CREW: [number, number, number][] = [[0.085, 0.93, -0.3], [0.095, 0.865, -0.205], [0.17, 0.805, -0.07], [0.255, 0.81, 0.1], [0.24, 0.875, 0.33], [0.17, 0.925, 0.5], [0.115, 0.94, 0.63], [0.145, 0.92, 0.77], [0.205, 0.88, 0.9], [0.28, 0.8, 1.08], [0.3, 0.6, 1.3], [0.27, 0.25, 1.52], [0.22, 0.06, 1.75]];
export const Y0 = 0.14, TERRACE = 1.34, FOUNTAIN = { x: 12, z: 6, r: 4.4 }, FIRE = { x: 71, z: 13 };
const HALL_Z = -42; // facade line of city hall
/** walkable height: kerbs, the terrace flight and the portico flight */
export function ground(x: number, z: number): number {
  if (z <= -25 && Math.abs(x) < 19.4) {
    if (Math.abs(x) <= 7.2 && z < -35 && z > -42.2) { const d = z - HALL_Z; return TERRACE + (d <= 3.7 ? 1.35 : 1.35 - Math.ceil((d - 3.7) / 0.33) * 0.1227); }
    if (z <= -28.2) return TERRACE;
    if (Math.abs(x) <= 16) return Y0 + Math.min(8, Math.floor((-25 - z) / 0.4) + 1) * 0.15;
  }
  const ax = Math.abs(x);
  if (ax > 30 && ax < 38 && z > -70 && z < 38) return 0;
  if (z > 30 && z < 38 && ax <= 38) return 0;
  if (x > -18 && x < -10 && z >= 38) return 0;
  if (z >= 74 && z < 84) return 0;
  if (x >= 38 && z > 2 && z < 10) return 0;
  if (x <= -38 && z > -17 && z < -9) return 0;
  return Y0;
}
export interface World { vehicles: { engine: Vehicle; ambulance: Vehicle; van: Vehicle; police: Vehicle }; update(dt: number, cam: THREE.Vector3): void; dispose(): void; hall: THREE.Box3; statue: THREE.Object3D; statueBox: THREE.Box3; fireBox: THREE.Box3; fireLight: THREE.PointLight; doorLight: THREE.PointLight }

export async function buildWorld(ctx: StageContext): Promise<World> {
  const { scene, colliders: col, quality } = ctx, rng = new Rng('assembly-square'); const S = new THREE.Group(); S.name = 'static'; const cull = new Cull(), ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const put = (o: THREE.Object3D, x: number, y: number, z: number, yaw = 0) => { o.position.set(x, y, z); o.rotation.y = yaw; S.add(o); return o; };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, yaw = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; put(o, x, y, z, yaw); return o; };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, yaw = 0, cast = true) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z, yaw, cast);

  // ---------- ground ----------
  await ctx.progress(0.04, 'Closing the roads');
  const pave = weather(mat('paving', { color: 0x757068, scale: 2.4, worldUV: true, wet: 0.17 })), slab = weather(mat('paving', { color: 0x928a7d, scale: 1.6, worldUV: true, wet: 0.11 })), cobble = weather(mat('cobble', { color: 0x5b5650, scale: 2.2, worldUV: true, wet: 0.23 })), kerb = mat('concrete', { color: 0x9b968c, scale: 1.5 }), stone = mat('ashlar', { color: 0xb8ae9a, scale: 2.4 }), smooth = mat('concrete', { color: 0xbdb4a2, scale: 2 });
  const plane = (x0: number, x1: number, z0: number, z1: number, y: number, m: THREE.Material) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); return mesh(g, m, (x0 + x1) / 2, y, (z0 + z1) / 2, 0, false); };
  plane(-30, 30, -70, 30, Y0, pave);
  // paving pattern: a pale processional way, bands and a ring round the fountain (each a few mm proud)
  plane(-3.2, 3.2, -25, 30, Y0 + 0.004, slab); for (const z of [-20, -6, 8, 22]) { plane(-29.6, -3.2, z - 0.35, z + 0.35, Y0 + 0.004, cobble); plane(3.2, 29.6, z - 0.35, z + 0.35, Y0 + 0.004, cobble); } for (const x of [-22, 22]) plane(x - 0.35, x + 0.35, -25, 30, Y0 + 0.006, cobble);
  { const g = new THREE.RingGeometry(FOUNTAIN.r + 0.3, FOUNTAIN.r + 3.4, 64); g.rotateX(-Math.PI / 2); mesh(g, slab, FOUNTAIN.x, Y0 + 0.009, FOUNTAIN.z, 0, false); const g2 = new THREE.RingGeometry(FOUNTAIN.r + 3.4, FOUNTAIN.r + 4.1, 64); g2.rotateX(-Math.PI / 2); mesh(g2, cobble, FOUNTAIN.x, Y0 + 0.011, FOUNTAIN.z, 0, false); }
  for (const s of [-1, 1]) box(0.3, Y0 + 0.012, 100, kerb, s * 29.86, 0, -20, 0, false); box(60, Y0 + 0.012, 0.3, kerb, 0, 0, 29.86, 0, false);
  // roads
  const road = (len: number, w: number, x: number, z: number, yaw: number, o: object) => put(createRoad({ length: len, width: w, rng: rng.fork(x + z), ...o }), x, 0, z, yaw);
  road(108, 8, -34, -16, 0, { center: 'dashed', patches: 0, wet: 0.46, crosswalks: [40], drains: true }); road(108, 8, 34, -16, 0, { center: 'dashed', patches: 0, wet: 0.5, crosswalks: [-7], drains: true }); road(60, 8, 0, 34, Math.PI / 2, { center: 'dashed', patches: 0, wet: 0.5, crosswalks: [-14, 18] });
  road(36, 8, -14, 56, 0, { center: 'dashed', patches: 0, wet: 0.5, manholes: 3 }); road(72, 8, 74, 6, Math.PI / 2, { center: 'none', wet: 0.64, manholes: 4, patches: 2, surface: 'asphalt' }); road(40, 8, -58, -13, Math.PI / 2, { center: 'dashed', patches: 0, wet: 0.3 }); road(110, 10, -10, 79, Math.PI / 2, { center: 'dashed', patches: 0, wet: 0.3 });
  plane(-80, 110, 38, 100, -0.03, mat('asphalt', { color: 0x4a4a4b, scale: 4, worldUV: true, wet: 0.3 })); plane(-90, -38, -72, 38, -0.03, mat('asphalt', { color: 0x4a4a4b, scale: 4, worldUV: true, wet: 0.3 })); plane(38, 125, -72, 38, -0.03, mat('asphalt', { color: 0x4a4a4b, scale: 4, worldUV: true, wet: 0.3 }));
  let lift = 0; /* pavements meet at the corners: each a hair higher than the last */ const walk = (len: number, w: number, x: number, z: number, yaw: number, side: 1 | -1) => put(createSidewalk({ length: len, width: w, side, surface: 'paving', wet: 0.18, rng: rng.fork(x * 3 + z) }), x, (lift++) * 0.0012, z, yaw);
  walk(47, 3, -38, 14.5, 0, -1); walk(53, 3, -38, -43.5, 0, -1); walk(28, 3, 38, 24, 0, 1); walk(69, 3, 38, -35.5, 0, 1);
  // south pavement, split by the avenue (a road rotated by 90 deg: +X of the strip points to -Z)
  walk(20, 3, -28, 38, Math.PI / 2, -1); walk(48, 3, 17, 38, Math.PI / 2, -1);
  walk(36, 3, -18, 56, 0, -1); walk(36, 3, -10, 56, 0, 1); walk(72, 3, 74, 2, Math.PI / 2, 1); walk(72, 3, 74, 10, Math.PI / 2, -1); walk(24, 2, -53, -17, Math.PI / 2, 1); walk(24, 2, -53, -9, Math.PI / 2, -1);

  // ---------- city hall ----------
  await ctx.progress(0.12, 'Raising city hall');
  const hall = createBuilding(rng.fork('hall'), { w: 44, d: 20, floors: 3, style: 'civic', color: 0xcfc4ad, lit: 0.5, signs: false, sides: { left: true, right: true, back: false } }); put(hall.group, 0, TERRACE, HALL_Z - 10, Math.PI); { const p = { ...hall, boxes: hall.boxes.filter(b => b.y1 > 1.5) }; addBuildingColliders(col, p); }
  { const t = signTexture('CITY HALL', { w: 1024, h: 110, bg: null, fg: '#4c4336', font: 'display', kind: 'plain', spacing: 0.25 }); const m = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.62), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(0, TERRACE + 1.35 + 9.5 + 0.55, HALL_Z + 3.62); m.receiveShadow = true; scene.add(m); }
  // terrace: retaining wall, broad flight of 8 steps, cheek walls with lamps
  box(38.8, TERRACE, 14.2, stone, 0, 0, -35.3); plane(-19.4, 19.4, -42, -28.2, TERRACE + 0.004, slab); box(3.4, 0.16, 0.5, smooth, -17.7, TERRACE - 0.16 + 0.02, -28.05); box(3.4, 0.16, 0.5, smooth, 17.7, TERRACE - 0.16 + 0.02, -28.05);
  for (let i = 0; i < 8; i++) box(32, 0.15 * (i + 1), 0.44, smooth, 0, Y0, -25.2 - i * 0.4 + 0.0);
  for (const s of [-1, 1]) { box(1.5, 1.42, 3.9, stone, s * 16.8, Y0, -26.5); box(1.8, 0.16, 4.2, smooth, s * 16.8, Y0 + 1.42, -26.5); col.box(s * 16.8, -26.5, 0.9, 2.1, 0, 0, 1.72); put(prop('street-lamp', rng.fork('hl' + s), { lit: true }), s * 16.8, Y0 + 1.58, -25.6); col.box(s * 18.5, -28.2, 0.95, 0.15, 0, 0, TERRACE + 0.9); balustrade(S, smooth, s > 0 ? 17.6 : -19.4, -28.35, 1.8, TERRACE); col.box(s * 19.45, -35.2, 0.12, 7.2, 0, 0, TERRACE + 0.9); balustradeZ(S, smooth, s * 19.25, -41.9, 13.4, TERRACE); }
  col.box(0, -35.4, 19.3, 7.1, 0, -1, -0.9); // keeps the grid populated under the terrace
  for (const x of [-20.6, 20.6]) { const f = prop('flag', rng.fork('fl' + x), { length: 8, color: x < 0 ? 0x2a5d8a : 0xd9a53a }); put(f, x, Y0, -26, 0); col.circle(x, -26, 0.12, 0, 8); }

  // ---------- facades ----------
  await ctx.progress(0.24, 'Building the square');
  const W2 = Math.PI / 2; let bi = 0; const build = (x: number, z: number, yaw: number, o: Partial<BuildingOpts> & { w: number }) => { const b = createBuilding(rng.fork('b' + bi++), { d: 13, floors: 5, style: 'haussmann', detail: 0.42, lit: x === 41 || z === 41 || x > 45 ? 0.4 : 0.2 /* lamps are on where the storm light does not reach */, ...o }); const d = (o.d ?? 13) / 2; put(b.group, x + Math.sin(yaw) * d, Y0, z + Math.cos(yaw) * d, yaw); addBuildingColliders(col, b);
    if (Math.abs(x) === 41 ? [-10, 20, 1, -27.5].includes(z) : z === 41 && x < 5) b.group.userData.zone = 'always';
    if (!(x === -41 && z < 38)) { const bb = new THREE.Box3().setFromObject(b.group), s = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3()); b.group.traverse(q => { q.castShadow = false; }); const low = Math.abs(x) === 41 || z === 41 ? 0.56 : 0.9, H = (s.y - 0.8) * low, W0 = Math.max(1, s.x - 1.6), D0 = Math.max(1, s.z - 1.6), long = Math.max(W0, D0), alongX = W0 > D0; const parts = [new THREE.BoxGeometry(W0, H, D0).translate(0, H / 2, 0)]; for (let i = 0; i < 5; i++) { const k = (i + 0.5) / 5 - 0.5 + rng.range(-0.06, 0.06), h = rng.range(0.5, i % 2 ? 1.1 : 2.4), w = rng.range(0.7, 2); parts.push(new THREE.BoxGeometry(alongX ? w : 1, h, alongX ? 1 : w).translate(alongX ? k * long : 0, H + h / 2, alongX ? 0 : k * long)); }
      const g = mesh(mergeGeometries(parts)!, ghost, c.x, bb.min.y, c.z); g.receiveShadow = false; g.userData.zone = b.group.userData.zone; } // facades in open shade only need a silhouette to cast. It is lower than the house, so that the low sun still reaches the square; chimneys give the shadow a roof line
    return b; };
  const C = [0xd6c7a6, 0xcdbb98, 0xdccfb4, 0xc7b797, 0xd2c5ae];
  // west (faces +X)
  build(-41, -61.5, -W2, { w: 17, color: C[0], detail: 0.2 }); build(-41, -44.5, -W2, { w: 17, color: C[1], floors: 6 }); build(-41, -27.5, -W2, { w: 17, color: C[2], sides: { right: true, left: true } });
  build(-41, 1, -W2, { w: 16, color: C[3], sides: { left: true, right: true }, shop: { name: 'Café Lumen', kind: 'cafe', awning: 0x7c2430, lit: true } }); build(-41, 17, -W2, { w: 16, color: C[0], floors: 6, shop: { name: 'Orbis Books', kind: 'books', lit: true, color: 0x1f3d36 } }); build(-41, 33, -W2, { w: 16, color: C[4], shop: { name: 'Pain & Sel', kind: 'cafe', awning: 0xd9b878, lit: true } });
  // east (faces -X)
  build(41, -61.5, W2, { w: 17, color: C[2], detail: 0.2 }); build(41, -44.5, W2, { w: 17, color: C[0], floors: 6 }); build(41, -27.5, W2, { w: 17, color: C[1] }); build(41, -10, W2, { w: 18, color: C[4], sides: { left: true, right: true }, shop: { name: 'Halvard', kind: 'clothes', lit: true, color: 0x23262b } });
  build(41, 20, W2, { w: 14, color: C[3], sides: { left: true, right: true }, shop: { name: 'Fleurs du Coin', kind: 'books', awning: 0x2f5a48, lit: true } }); build(41, 34, W2, { w: 14, color: C[2], floors: 6, shop: { name: 'Corner Deli', kind: 'grocery', lit: true } });
  // south (faces -Z) and the avenue
  build(-31, 41, 0, { w: 20, color: C[1], sides: { left: true, right: true }, floors: 6, shop: { name: 'Brasserie du Forum', kind: 'bar', awning: 0x24433a, lit: true } }); build(1, 41, 0, { w: 16, color: C[2], sides: { left: true, right: true }, shop: { name: 'Vinyle', kind: 'records', lit: true } }); build(17, 41, 0, { w: 16, color: C[0], floors: 6 }); build(33, 41, 0, { w: 16, color: C[3] });
  build(-21, 64, -W2, { w: 20, color: C[4], detail: 0.35, sides: { left: true, right: true } }); build(-7, 64, W2, { w: 20, color: C[1], detail: 0.35, sides: { left: true, right: true } });
  for (const [x, w, c] of [[-46, 22, 0], [-24, 22, 2], [-2, 22, 1], [20, 22, 3], [42, 22, 4]]) build(x, 84, 0, { w, color: C[c], detail: 0.18, floors: 5 });
  // west street and its closing block
  build(-60, -19, Math.PI, { w: 12, style: 'brownstone', d: 12, floors: 4, detail: 0.5, sides: { left: true, right: true } }); build(-60, -7, 0, { w: 12, style: 'brick-loft', d: 12, floors: 4, detail: 0.5, sides: { left: true, right: true } }); build(-78, -30, -W2, { w: 22, color: C[2], detail: 0.18 }); build(-78, -8, -W2, { w: 22, color: C[0], detail: 0.18, floors: 5 }); build(-78, 14, -W2, { w: 22, color: C[3], detail: 0.18 });
  // behind the hall
  build(-31, -72, Math.PI, { w: 20, color: C[1], detail: 0.2 }); build(31, -72, Math.PI, { w: 20, color: C[3], detail: 0.2 }); build(0, -78, Math.PI, { w: 42, color: C[0], detail: 0.1, floors: 4 });
  await ctx.progress(0.38, 'Running a hose down Tanner Street');
  // ---------- Tanner Street ----------
  build(60, -1, Math.PI, { w: 12, style: 'brick-loft', floors: 5, d: 12, sides: { left: true, right: true }, detail: 0.7 }); build(72, -1, Math.PI, { w: 12, style: 'brownstone', floors: 4, d: 12, detail: 0.7 }); build(84, -1, Math.PI, { w: 12, style: 'brownstone', floors: 4, d: 12, detail: 0.7 }); build(97, -1, Math.PI, { w: 14, style: 'brick-loft', floors: 5, d: 12, detail: 0.5 });
  build(59, 13, 0, { w: 10, style: 'brick-loft', floors: 4, d: 12, sides: { left: true, right: true }, detail: 0.6 }); build(84.5, 13, 0, { w: 13, style: 'brick-loft', floors: 4, d: 12, sides: { left: true }, detail: 0.7 }); build(99, 13, 0, { w: 16, style: 'warehouse', floors: 2, d: 12, detail: 0.6 }); build(109, 6, W2, { w: 34, style: 'brick-loft', floors: 5, d: 12, detail: 0.4 });
  const wk = workshop(S, col); scene.add(...wk.loose);

  // ---------- fountain & statue ----------
  await ctx.progress(0.46, 'Polishing the statue');
  { const { x, z, r } = FOUNTAIN, m = smooth; const basin = new THREE.LatheGeometry([[r + 0.32, 0], [r + 0.32, 0.12], [r + 0.16, 0.16], [r + 0.13, 0.5], [r + 0.26, 0.58], [r + 0.26, 0.68], [r - 0.12, 0.68], [r - 0.12, 0.6], [r - 0.02, 0.5], [r - 0.02, 0.1], [0, 0.1]].map(p => new THREE.Vector2(p[0], p[1])), 72); mesh(basin, m, x, Y0, z); col.circle(x, z, r + 0.3, 0, 0.82);
    const ped = new THREE.LatheGeometry([[1.5, 0], [1.5, 0.35], [1.28, 0.45], [1.2, 0.6], [0.95, 0.75], [0.86, 0.95], [0.84, 2.1], [0.9, 2.2], [1.1, 2.32], [1.12, 2.46], [0.95, 2.52], [0, 2.52]].map(p => new THREE.Vector2(p[0], p[1])), 8); ped.rotateY(Math.PI / 8); const pf = ped.toNonIndexed(); pf.computeVertexNormals(); mesh(pf, stone, x, Y0, z); col.circle(x, z, 0.95, 0, 3); }
  const bronze = new THREE.MeshStandardMaterial({ color: 0x46574c, metalness: 0.72, roughness: 0.44 }); const statue = new THREE.Group(); { const h = createHuman({ seed: 31, sex: 'f', age: 'adult', lod: 'mid', outfit: { kind: 'dress', variant: 2 }, hair: { style: 'bun', color: 0 } }); h.setClip('wave', { fade: 0, phase: 0.31, once: true, speed: 0 }); for (let i = 0; i < 8; i++) h.update(0.05); h.root.traverse(o => { const s = o as THREE.SkinnedMesh; if (s.isSkinnedMesh) { (s.material as THREE.Material).dispose(); s.material = bronze; } }); const d = createAnimal('pigeon', { seed: 4 }); d.setClip('glide'); d.update(0.3); d.root.traverse(o => { const s = o as THREE.Mesh; if (s.isMesh) s.material = bronze; }); const p = h.handWorld('right', new THREE.Vector3()); d.root.position.copy(p).add(new THREE.Vector3(0, 0.12, 0)); d.root.rotation.y = 0.7; statue.add(h.root, d.root); statue.scale.setScalar(1.62); statue.position.set(FOUNTAIN.x, Y0 + 2.52, FOUNTAIN.z); statue.rotation.y = Math.PI + 0.35; statue.userData.dynamic = true; scene.add(statue); }

  // ---------- street furniture ----------
  await ctx.progress(0.54, 'Parking the news van');
  const many = (n: PropName, t: [number, number, number][], o: PropOpts = {}, r = 0.2, h = 3, far = 0) => { const lamp = ['street-lamp', 'cafe-chair', 'trash-bin', 'barrier', 'cone', 'bike-rack'].includes(n); const M = t.map(([x, z, yaw]) => new THREE.Matrix4().compose(new THREE.Vector3(x, ground(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1))); { const g = instancedProp(n, M, rng.fork(n), o); if (lamp) g.traverse(q => { q.castShadow = false; }); scene.add(g); if (far) for (const q of g.children.length ? g.children : [g]) if ((q as THREE.InstancedMesh).isInstancedMesh) (q as THREE.InstancedMesh).computeBoundingBox(); if (far) cull.add(g, 'square', far); } if (r > 0) for (const [x, z] of t) col.circle(x, z, r, 0, h); };
  many('street-lamp', [[-28.6, -14, 0], [-28.6, 8, 0], [-28.6, 26, 0], [28.6, -12, 0], [28.6, 17, 0], [28.6, 27.5, 0], [-6, 28.6, 0], [16, 28.6, 0], [-19.4, 50, 0], [-8.6, 58, 0], [55, 0.4, 0], [87, 0.4, 0]], { lit: false }, 0.14, 6);
  many('bench', [[-25.6, -10.2, -W2], [-25.6, 3, -W2], [-25.6, 14, -W2], [25.6, 22, W2], [25.6, -6, W2], [7.5, 15.5, Math.PI + 0.4], [18.2, 13.6, Math.PI - 0.7]], {}, 0, 1); for (const [x, z] of [[-25.6, -10.2], [-25.6, 3], [-25.6, 14], [25.6, 22], [25.6, -6]]) col.box(x, z, 0.35, 0.95, 0, 0, 0.95); for (const [x, z, a] of [[7.5, 15.5, 0.4], [18.2, 13.6, -0.7]]) col.box(x, z, 0.95, 0.35, a, 0, 0.95);
  many('trash-bin', [[-27, 6, 0], [27, -2, 0], [-4.5, 27.6, 0], [50, 0.2, 0]], {}, 0.3, 1.1); many('planter', [[-15.2, -23.8, 0], [15.2, -23.8, 0], [-39.8, 6.2, 0], [-39.8, -4.6, 0], [39.8, 15, 0]], {}, 0.35, 1);
  many('bollard', [-24, -21, 21, 24, 27].map(x => [x, 29.3, 0] as [number, number, number]).concat([[29.3, 1.8, 0], [29.3, 4.6, 0], [29.3, 7.4, 0], [29.3, 10.2, 0]]), {}, 0.12, 1);
  many('cafe-table', [[-39.6, 1.8, 0], [-39.6, -0.4, 0.4], [-39.6, 4, 0.2]], {}, 0.38, 0.8, 42); many('cafe-table', [[10.6, 13.4, 0], [14.2, 13.5, 0.3]], {}, 0.38, 0.8, 42); many('umbrella', [[12.4, 13.9, 0]], { color: 0x7c2430 }, 0.12, 2.6); many('cafe-chair', [[-39.6, 2.6, 0], [-39.6, 1.0, Math.PI], [-39.6, 0.35, 0.2], [-39.5, -1.2, Math.PI], [-39.6, 4.8, 0], [-39.6, 3.2, Math.PI]], {}, 0, 1, 42); many('cafe-chair', [[10.6, 12.6, Math.PI], [10.6, 14.2, 0], [14.2, 12.7, Math.PI]], {}, 0, 1, 42);
  many('barrier', [[-19.4, 71.4, 0], [-8.6, 71.4, 0], [-8.8, 36.4, 0.35], [47.2, 0.6, W2], [47.2, 11.4, W2], [103, 1.4, W2], [103, 4.2, W2], [103, 7, W2], [103, 10, W2], [103, 12.2, W2], [-34, -68, 0], [34, -68, 0], [-32, -68, 0], [32, -68, 0], [-36, -68, 0], [36, -68, 0]], {}, 0, 1); for (const [x, z] of [[-19.4, 71.4], [-8.6, 71.4], [-8.8, 36.4]]) col.box(x, z, 0.9, 0.3, 0, 0, 1.1); for (const [x, z] of [[47.2, 0.6], [47.2, 11.4]]) col.box(x, z, 0.3, 0.9, 0, 0, 1.1);
  many('police-barrier', [[-15.4, -17.2, 0], [-12.6, -17.2, 0], [-5.4, -17.2, 0], [1.6, -17.2, 0], [6.9, -17.2, 0], [47.2, 3.4, W2], [47.2, 8.8, W2], [-61, -16.2, W2], [-61, -9.8, W2]], {}, 0, 1); for (const x of [-15.4, -12.6, -5.4, 1.6, 6.9]) col.box(x, -17.2, 1.2, 0.25, 0, 0, 1.05); for (const z of [3.4, 8.8]) col.box(47.2, z, 0.25, 1.2, 0, 0, 1.05);
  many('cone', [[46.6, 5.4, 0], [46.6, 6.9, 0], [66.2, 10.6, 0], [63.9, 10.4, 0.3], [79.4, 10.5, 0.1], [22.2, -9.5, 0], [27.2, -9.3, 0.5]], {}, 0.18, 0.7); many('newspaper-box', [[-5.6, 39.4, 0], [-4.7, 39.4, 0]], {}, 0.35, 1.2); many('bike-rack', [[27.4, 12, 0]], {}, 0.4, 0.9);
  const kiosk = prop('phone-booth', rng.fork('ph')); put(kiosk, 27.4, Y0, -17, -W2); col.box(27.4, -17, 0.5, 0.5, 0, 0, 2.5);
  { const bn = prop('vase-flowers', rng.fork('b1')); bn.scale.setScalar(1.2); put(bn, -39.6, Y0 + 0.74, 1.8); }
  // residents' bench, blankets box
  put(prop('bench', rng.fork('rb'), { length: 2.4 }), 82.6, Y0, 0.05, Math.PI); col.box(82.6, 0.05, 1.2, 0.3, 0, 0, 0.9);
  // trees
  const tr = scatter('plane', [[-25.4, -13], [-25.4, -2.6], [-25.4, 8.6], [-25.4, 20], [25.4, -0.5], [25.4, 9.5], [25.4, 17]].map(([x, z], i) => ({ x, y: Y0, z, yaw: i * 1.7, scale: 0.92 + (i % 3) * 0.09 })), { height: 9.5, variants: 2, foliage: 0.72, seed: 5, lodBias: quality.level === 'low' ? 0.6 : 0.8, leafColors: [0x6d7f3a, 0x7f8a3c, 0x9a8f3e] }) as unknown as { object: THREE.Object3D; update(dt: number, c?: THREE.Vector3): void }; scene.add(tr.object); for (const [x, z] of [[-25.4, -13], [-25.4, -2.6], [-25.4, 8.6], [-25.4, 20], [25.4, -0.5], [25.4, 9.5], [25.4, 17]]) col.circle(x, z, 0.36, 0, 4);

  // ---------- vehicles ----------
  const car = (k: Parameters<typeof createVehicle>[0], x: number, z: number, yaw: number, o: object = {}) => { const v = createVehicle(k, rng.fork(k + x), o); v.root.position.set(x, ground(x, z), z); v.root.rotation.y = yaw; (('lite' in o) ? S : scene).add(v.root); col.box(x, z, v.width / 2, v.length / 2, yaw, 0, v.height); return v; };
  const engine = car('firetruck', 59.6, 4.2, W2); engine.setLights(true, false, true); const ambulance = car('ambulance', 91.5, 3.6, W2); ambulance.setLights(false, false, true); const van = car('news-van', 25.4, -13, 0.12); van.setLights(false, false); const police = car('police', -33.2, -24, 0.05); police.setLights(false, false, true);
  car('police', 9.8, -22.4, W2 + 0.06, { lite: true }); car('van', 32.2, 17.5, Math.PI, { lite: true, color: 0xe8e6e0 }); car('sedan', -36.9, 20, 0, { lite: true }); car('suv', -36.9, 27, 0, { lite: true, color: 0x3a4650 }); car('vintage-car', 36.9, 24, Math.PI, { lite: true }); car('sedan', 36.9, -22, Math.PI, { lite: true, color: 0x5a2326 }); car('sedan', 36.9, -30, Math.PI, { lite: true, color: 0xb9bcbc }); car('suv', -36.9, -40, 0, { lite: true, color: 0x2b2e31 });
  // hoses along Tanner Street
  { const hoseM = mat('fabric', { color: 0xd8cba6, scale: 0.4 }); const hose = (p: [number, number, number][]) => { const c = new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q))); const g = new THREE.TubeGeometry(c, p.length * 11, 0.042, 8); mesh(g, hoseM, 0, 0, 0); }; /* where the front man stands and what he aims at, see `jets` in people.ts */ const crew = (x: number, z: number, hx: number, hz: number) => { const l = Math.hypot(hx - x, hz - z), a = (hx - x) / l, b = (hz - z) / l; return CREW.map(([r, y, k]): [number, number, number] => [x - b * r - a * k, y, z + a * r - b * k]).reverse(); };
    hose([[62, 0.7, 5.5], [62.6, 0.1, 6.1], [63.2, 0.045, 6.4], [64, 0.045, 6.1], [64.25, 0.045, 5.3], [64.5, 0.045, 4.75], [64.95, 0.055, 4.8], ...crew(66.1, 6.9, 69.5, 13.3)]); hose([[63.7, 0.7, 3.9], [64.6, 0.08, 4.0], [67.5, 0.045, 4.6], [71, 0.045, 3.4], [73.2, 0.045, 3.5], [73.9, 0.055, 4.4], ...crew(73.6, 7.0, 71.4, 14.6)]); }

  await ctx.progress(0.6, 'Merging the masonry'); { // one batch per street, so that a street that cannot be seen costs nothing
    const Z: Record<string, THREE.Group> = {}; const bb = new THREE.Box3(), c = new THREE.Vector3(); S.updateMatrixWorld(true); for (const o of [...S.children]) { bb.setFromObject(o).getCenter(c); const wide = bb.max.x - bb.min.x > 90 || bb.max.z - bb.min.z > 90; const k: Zone = o.userData.zone ?? (wide ? 'always' : c.x > 46 && bb.min.x > 37 && c.z > -14 && c.z < 27 ? 'east' : c.x < -46 && bb.max.x < -37 && bb.min.x < -56 && Math.abs(c.z + 13) < 60 ? 'west' : c.z > 52 && bb.min.z > 40 ? 'south' : 'square'); delete o.userData.zone; if (!Z[k]) { Z[k] = new THREE.Group(); Z[k].name = 'static-' + k; } Z[k].add(o); }
    for (const [k, g] of Object.entries(Z)) { batch(g, { cell: 200 }); scene.add(g); g.updateMatrixWorld(true); cull.addAll(g, k as Zone); } for (const v of [engine, ambulance]) cull.add(v.root, 'east'); }
  const sky = createSkyline(rng.fork('sky'), { radius: 170, count: 150, minH: 16, maxH: 54, depth: 160, color: 0x9a968e }); scene.add(sky);
  // end-of-street haze is handled by fog; lights at the fire
  const fireLight = new THREE.PointLight(0xff9a48, 70, 30, 2); fireLight.position.set(71.2, 3.3, 9.4); /* the flames lean out over the street: close to the crew, not to the wall */ const doorLight = new THREE.PointLight(0xffa050, 50, 14, 2); doorLight.position.set(71, 2.2, 16); scene.add(fireLight, doorLight);
  const hallBox = new THREE.Box3(new THREE.Vector3(-22, TERRACE, -37.8), new THREE.Vector3(22, TERRACE + 15.6, -37.4));
  return { vehicles: { engine, ambulance, van, police }, hall: hallBox, statue, statueBox: new THREE.Box3(new THREE.Vector3(FOUNTAIN.x - 1.1, Y0 + 0.6, FOUNTAIN.z - 1.1), new THREE.Vector3(FOUNTAIN.x + 1.1, Y0 + 6.1, FOUNTAIN.z + 1.1)), fireBox: new THREE.Box3(new THREE.Vector3(64.4, 0.2, 12.4), new THREE.Vector3(77.6, 9.4, 13.4)), fireLight, doorLight,
    dispose() { statue.traverse(o => { (o as THREE.SkinnedMesh).skeleton?.dispose(); }); },
    update(dt, cam) { cull.update(cam); tr.update(dt, cam); for (const v of [engine, ambulance, police]) if (Math.abs(v.root.position.x - cam.x) < 90) v.update(dt, 0); } };
}
function balustrade(S: THREE.Group, m: THREE.Material, x: number, z: number, len: number, y: number) { const top = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.34), m); top.position.set(x + len / 2, y + 0.86, z); top.castShadow = top.receiveShadow = true; S.add(top); posts(S, m, Math.round(len / 0.3), i => [x + 0.15 + i * 0.3, z], y); }
function balustradeZ(S: THREE.Group, m: THREE.Material, x: number, z: number, len: number, y: number) { const top = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, len), m); top.position.set(x, y + 0.86, z + len / 2); top.castShadow = top.receiveShadow = true; S.add(top); posts(S, m, Math.round(len / 0.3), i => [x, z + 0.15 + i * 0.3], y); }
const PG = new THREE.LatheGeometry([[0.1, 0], [0.1, 0.07], [0.06, 0.1], [0.09, 0.28], [0.045, 0.56], [0.07, 0.7], [0.1, 0.74], [0.1, 0.8]].map(p => new THREE.Vector2(p[0], p[1])), 10);
function posts(S: THREE.Group, m: THREE.Material, n: number, at: (i: number) => number[], y: number) { for (let i = 0; i < n; i++) { const [x, z] = at(i); const o = new THREE.Mesh(PG.clone(), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; S.add(o); } }

/** Kestrel & Daughters, joinery: a real hollow front so that the fire has depth behind the openings. Facade plane z = 13, x 64..78 */
function workshop(S: THREE.Group, col: StageContext['colliders']) {
  const loose: THREE.Object3D[] = []; const X0 = 64, W = 14, H = 9.6, Z = FIRE.z + 0.02; const brick = mat('brick', { color: 0x7d4a38, scale: 2.2 }), dark = mat('brick', { color: 0x231a16, scale: 2.2, side: THREE.DoubleSide }), trim = mat('concrete', { color: 0x9a9082, scale: 1.4 }), char = mat('wood-planks', { color: 0x1d1613, scale: 1.2 }), iron = mat('metal-painted', { color: 0x2c3a34, scale: 1 });
  const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(W, 0), new THREE.Vector2(W, H), new THREE.Vector2(0, H)]); const holes: [number, number, number, number][] = [[4.6, 0.02, 9.6, 3.9], [11.1, 0.02, 12.5, 2.5], [1.3, 1.1, 3.4, 3.1], [1.2, 5.2, 3.4, 7.7], [4.5, 5.2, 6.5, 7.7], [7.6, 5.2, 9.6, 7.7], [10.8, 5.2, 13, 7.7]];
  for (const [a, b, c, d] of holes) sh.holes.push(new THREE.Path([new THREE.Vector2(a, b), new THREE.Vector2(a, d), new THREE.Vector2(c, d), new THREE.Vector2(c, b)])); const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; S.add(o); return o; };
  const front = new THREE.ExtrudeGeometry(sh, { depth: 0.42, bevelEnabled: false }); add(front, brick, X0, Y0, Z); const bx = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0) => add(new THREE.BoxGeometry(w, h, d), m, X0 + x, Y0 + y, z, ry);
  for (const [a, b, c, d] of holes) { bx(c - a + 0.5, 0.3, 0.14, trim, (a + c) / 2, d + 0.15, Z - 0.05); if (b > 1) bx(c - a + 0.4, 0.14, 0.24, trim, (a + c) / 2, b - 0.07, Z - 0.08); }
  for (const y of [4.55, 8.7]) bx(W + 0.1, 0.22, 0.2, trim, W / 2, y, Z - 0.06); bx(W + 0.3, 0.3, 0.6, trim, W / 2, H + 0.1, Z + 0.05); for (const x of [0.25, 10.35, 13.75]) bx(0.5, 8.6, 0.12, brick, x, 4.3, Z - 0.05);
  // interior: floor, ceiling between storeys, back and side walls, charred stock
  const D = 7; bx(W, 0.1, D, char, W / 2, 0, Z + D / 2 + 0.4); bx(W, 0.25, D, char, W / 2, 4.6, Z + D / 2 + 0.4); bx(W, 0.2, D, char, W / 2, H - 0.3, Z + D / 2 + 0.4); bx(W, H, 0.2, dark, W / 2, H / 2, Z + D + 0.4); for (const x of [0.1, W - 0.1]) bx(0.2, H, D, dark, x, H / 2, Z + D / 2 + 0.4);
  const r = new Rng('stock'); for (let i = 0; i < 9; i++) bx(0.12, r.range(1.6, 3.2), 0.12, char, 4.7 + i * 0.62, 1.3, Z + 3.6 + r.range(0, 1.6), r.range(-0.4, 0.4)).rotation.z = r.range(-0.35, 0.35); for (let i = 0; i < 6; i++) bx(r.range(0.7, 1.5), r.range(0.5, 1.1), 0.8, char, 1.4 + i * 1.9, 0.4, Z + 3.2 + r.range(-0.4, 1.6), r.range(-0.4, 0.4)); for (let i = 0; i < 5; i++) bx(0.18, 0.2, 5.6, char, 1.6 + i * 2.7, 4.35, Z + 3.4, r.range(-0.06, 0.06));
  // roller door pushed halfway, window bars that survived
  bx(5, 0.45, 0.45, iron, 7.1, 3.8, Z + 0.45); bx(4.9, 0.34, 0.05, mat('corrugated', { color: 0x46544d, scale: 0.8 }), 7.1, 3.5, Z + 0.4); for (const [a, b, c, d] of holes.slice(2)) { for (let i = 0; i <= 3; i++) bx(0.05, d - b, 0.06, iron, a + (c - a) * i / 3, (b + d) / 2, Z + 0.2); for (let i = 0; i <= 2; i++) bx(c - a, 0.05, 0.06, iron, (a + c) / 2, b + (d - b) * i / 2, Z + 0.2); }
  // sign, soot
  const st = signTexture('KESTREL & DAUGHTERS', { w: 1024, h: 120, bg: '#22382f', fg: '#e4d3a4', font: 'serif', kind: 'painted', wear: 0.5, spacing: 0.08 }); const sg = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.8, 0.08), [0, 1, 2, 3, 4, 5].map(i => i === 5 ? new THREE.MeshStandardMaterial({ map: st, roughness: 0.7 }) : iron)); sg.position.set(X0 + 6.6, Y0 + 8.18 - 3.55 + 0.0, Z - 0.12); sg.position.y = Y0 + 4.95; sg.scale.set(0.98, 0.62, 1); sg.castShadow = sg.receiveShadow = true; loose.push(sg);
  const soot = makeTexture(256, 512, c => { const g = c.createLinearGradient(0, 512, 0, 0); g.addColorStop(0, 'rgba(8,6,5,.96)'); g.addColorStop(0.35, 'rgba(12,9,8,.72)'); g.addColorStop(1, 'rgba(20,16,14,0)'); c.fillStyle = g; const q = new Rng('soot'); c.filter = 'blur(10px)'; c.beginPath(); c.moveTo(40, 512); for (let i = 0; i <= 20; i++) c.lineTo(20 + i * 10.8, 40 + q.range(0, 90) + Math.abs(i - 10) * 26); c.lineTo(216, 512); c.fill(); }); const sm = new THREE.MeshStandardMaterial({ map: soot, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }); for (const [a, , c, d] of holes) { const w = c - a, h = Math.min(H + 0.2 - d, 1.9 + w * 0.3); const o = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.35, h), sm); o.rotation.y = Math.PI; o.position.set(X0 + (a + c) / 2, Y0 + d + h / 2 + 0.02, Z - 0.17); o.receiveShadow = true; loose.push(o); }
  col.box(X0 + 2.2, Z + 0.3, 2.3, 0.35, 0, 0, 10); col.box(X0 + 10.3, Z + 0.3, 0.75, 0.35, 0, 0, 10); col.box(X0 + 13.3, Z + 0.3, 0.75, 0.35, 0, 0, 10); col.box(X0 + W / 2, Z + 4.2, W / 2, 3.2, 0, 0, 10);
  col.box(X0 + W / 2, Z + 0.1, W / 2, 0.5, 0, 0, 0.9); // the heat line: nobody but the crew goes in
  return { loose };
}
