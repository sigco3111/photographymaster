/** Buildings, streets, skyline. See docs/kits/arch.md. */
import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { batch, mergeGeometries } from './arch/batch';
import { GB, type V3 } from './arch/gb';
import { archMat, archUniforms, setMaterialNight } from './arch/mats';
import type { Ctx } from './arch/parts';
import type { ShopKind, ShopOpts } from './arch/shop';
import { STYLES } from './arch/styles';
export { WetReflections } from './arch/reflect'; export { batch, mergeGeometries, archUniforms }; export { createRoad, createSidewalk, createIntersection, type RoadOpts, type SidewalkOpts } from './arch/ground'; export { createSkyline, type SkylineOpts } from './arch/skyline'; export type { ShopKind, ShopOpts };

export type BuildingStyle = 'brownstone' | 'haussmann' | 'glass-tower' | 'brick-loft' | 'modern' | 'civic' | 'japanese' | 'warehouse';
export interface BuildingOpts { w: number; d: number; floors: number; style: BuildingStyle; shop?: ShopOpts; /** 0..1 share of lit windows (default .12 day, .5 night) */ lit?: number; night?: boolean; signs?: boolean;
  /** which other elevations are visible: get windows and trim. Others are plain party walls */ sides?: { left?: boolean; right?: boolean; back?: boolean }; /** main wall colour */ color?: number; /** 1 full .. 0.2 background building */ detail?: number }
export interface Building {
  group: THREE.Group; height: number; w: number; d: number;
  /** local footprints incl. stoops, steps, columns. Add with addBuildingColliders */ boxes: { x: number; z: number; hx: number; hz: number; y0: number; y1: number }[];
  /** local anchors: exterior lamp bulbs; shop door and light spill (front is -Z) */ lamps: THREE.Vector3[]; shop?: { door: THREE.Vector3; light: THREE.Vector3; color: THREE.Color; intensity: number };
}
const NO_CAST = new Set(['window', 'pane', 'interior', 'glow', 'spill', 'curtainwall']);
/** turns a filled GB into meshes (one per material) */
export function gbToGroup(g: GB, name = 'arch'): THREE.Group { const grp = new THREE.Group(); grp.name = name; for (const k of g.b.keys()) { if (!g.b.get(k)!.i.length) continue; const m = new THREE.Mesh(g.geometry(k), archMat(k)); m.name = k; const sign = k.startsWith('sign'); m.castShadow = !NO_CAST.has(k) && !sign || k === 'curtainwall'; m.receiveShadow = !NO_CAST.has(k) || sign; if (k === 'pane') m.renderOrder = 3; if (k.startsWith('signcut')) m.renderOrder = 4; if (k === 'spill') m.renderOrder = 1; grp.add(m); } return grp; }

/** Front faces -Z, footprint centred on the origin, ground at y = 0. */
export function createBuilding(rng: Rng, o: BuildingOpts): Building {
  const night = !!o.night; setMaterialNight(night); const g = new GB(); g.frame(0, 0, 0, Math.PI); g.uo = rng.range(0, 90); g.vo = rng.int(0, 40) * 1.8;
  const c: Ctx = { g, r: rng, night, lit: o.lit ?? (night ? .5 : .12), detail: o.detail ?? 1, signs: o.signs !== false, wm: 'brick', wc: [.4, .2, .1], tm: 'stone', tc: [.5, .5, .5], fc: [.02, .02, .02], kind: 0, glass: 'window' };
  const out = STYLES[o.style](c, { W: o.w, D: o.d, floors: Math.max(1, o.floors), shop: o.shop, sides: { left: !!o.sides?.left, right: !!o.sides?.right, back: o.sides?.back ?? true }, color: o.color, signs: c.signs });
  const toW = (p: V3) => new THREE.Vector3(-p[0], p[1], -(p[2] + o.d / 2)); const group = gbToGroup(g, 'building:' + o.style); group.userData.tris = g.tris();
  const s = out.shop; return { group, height: out.height, w: o.w, d: o.d, boxes: [{ x: 0, z: 0, hx: o.w / 2, hz: o.d / 2, y0: 0, y1: out.height }, ...out.boxes], lamps: out.lamps.map(toW), shop: s && { door: toW(s.door), light: toW(s.light), color: new THREE.Color(...s.color), intensity: s.intensity } };
}
/** registers a placed building's footprint (call after positioning its group; only yaw rotation is supported) */
export function addBuildingColliders(col: { box(x: number, z: number, hx: number, hz: number, yaw?: number, y0?: number, y1?: number): unknown }, b: Building) { const p = b.group.position, a = b.group.rotation.y, cs = Math.cos(a), sn = Math.sin(a); for (const q of b.boxes) col.box(p.x + q.x * cs + q.z * sn, p.z - q.x * sn + q.z * cs, q.hx, q.hz, a, p.y + q.y0, p.y + q.y1); }
