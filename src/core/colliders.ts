/** 2.5D collision world: circles and oriented boxes with a height range, in a uniform grid. */
export interface Circle { t: 'c'; x: number; z: number; r: number; y0: number; y1: number; on: boolean }
export interface OBox { t: 'b'; x: number; z: number; hx: number; hz: number; cos: number; sin: number; y0: number; y1: number; on: boolean }
export type Collider = Circle | OBox;
const CELL = 8;
export class Colliders {
  private grid = new Map<number, Collider[]>(); private dynamic: Collider[] = []; readonly all: Collider[] = [];
  private key(ix: number, iz: number) { return (ix + 2048) * 4096 + (iz + 2048); }
  private insert(c: Collider, r: number) {
    this.all.push(c);
    for (let ix = Math.floor((c.x - r) / CELL); ix <= Math.floor((c.x + r) / CELL); ix++) for (let iz = Math.floor((c.z - r) / CELL); iz <= Math.floor((c.z + r) / CELL); iz++) {
      const k = this.key(ix, iz); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c);
    }
  }
  /** static circle (tree trunk, pole) */
  circle(x: number, z: number, r: number, y0 = -1e3, y1 = 1e3): Circle { const c: Circle = { t: 'c', x, z, r, y0, y1, on: true }; this.insert(c, r); return c; }
  /** static box, half extents, rotated by yaw about Y (same convention as Object3D.rotation.y) */
  box(x: number, z: number, hx: number, hz: number, yaw = 0, y0 = -1e3, y1 = 1e3): OBox { const c: OBox = { t: 'b', x, z, hx, hz, cos: Math.cos(yaw), sin: Math.sin(yaw), y0, y1, on: true }; this.insert(c, Math.hypot(hx, hz)); return c; }
  /** moving circle: mutate x/z freely each frame */
  mover(x: number, z: number, r: number): Circle { const c: Circle = { t: 'c', x, z, r, y0: -1e3, y1: 1e3, on: true }; this.dynamic.push(c); return c; }
  /** pushes a circle at p out of everything. feetY/headY select by height; step = max climbable ledge */
  resolve(p: { x: number; z: number }, r: number, feetY = 0, headY = 1.8, ignore?: Collider, /** 1 = what stands still, 2 = what moves, 3 = both */ what = 3) {
    let hit = false;
    for (let it = 0; it < 3; it++) {
      const a = this.grid.get(this.key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)));
      let moved = false;
      for (const list of [what & 1 ? a : undefined, what & 2 ? this.dynamic : undefined]) if (list) for (const c of list) {
        if (!c.on || c === ignore || c.y0 > headY || c.y1 < feetY + 0.35) continue;
        if (c.t === 'c') {
          const dx = p.x - c.x, dz = p.z - c.z, R = r + c.r, d2 = dx * dx + dz * dz;
          if (d2 < R * R) { const d = Math.sqrt(d2) || 1e-4; p.x = c.x + (dx / d) * R; p.z = c.z + (dz / d) * R; moved = hit = true; }
        } else {
          const dx = p.x - c.x, dz = p.z - c.z; let lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
          const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz)); let ex = lx - qx, ez = lz - qz; const d2 = ex * ex + ez * ez;
          if (d2 >= r * r) continue;
          if (d2 > 1e-9) { const d = Math.sqrt(d2); lx = qx + (ex / d) * r; lz = qz + (ez / d) * r; }
          else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (px < pz) lx = Math.sign(lx || 1) * (c.hx + r); else lz = Math.sign(lz || 1) * (c.hz + r); }
          p.x = c.x + lx * c.cos + lz * c.sin; p.z = c.z - lx * c.sin + lz * c.cos; moved = hit = true;
        }
      }
      if (!moved) break;
    }
    return hit;
  }
  /** highest walkable box top under (x,z) not above feetY+0.45; lets the player step onto kerbs, stairs, decks */
  floor(x: number, z: number, feetY: number, base: number) {
    let y = base; const a = this.grid.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (a) for (const c of a) if (c.on && c.t === 'b' && c.y1 < 500 && c.y1 > y && c.y1 <= feetY + 0.45) {
      const dx = x - c.x, dz = z - c.z; if (Math.abs(dx * c.cos - dz * c.sin) <= c.hx + 0.1 && Math.abs(dx * c.sin + dz * c.cos) <= c.hz + 0.1) y = c.y1;
    }
    return y;
  }
  /** cheap 3D segment blockage test used for photo occlusion. Returns true if a static collider blocks a→b. */
  segment(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.min(400, Math.ceil(L / 0.35));
    for (let i = 1; i < n; i++) {
      const f = i / n, x = ax + (bx - ax) * f, y = ay + (by - ay) * f, z = az + (bz - az) * f; if (L * (1 - f) < 0.8) break;
      const a = this.grid.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) continue;
      for (const c of a) { if (!c.on || y < c.y0 || y > c.y1 || c.y1 > 500) continue; const dx = x - c.x, dz = z - c.z;
        if (c.t === 'c' ? dx * dx + dz * dz < c.r * c.r : Math.abs(dx * c.cos - dz * c.sin) < c.hx && Math.abs(dx * c.sin + dz * c.cos) < c.hz) return true; }
    }
    return false;
  }
}
