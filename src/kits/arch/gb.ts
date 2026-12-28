/** Geometry builder: accumulates coloured, metric-UV geometry per material key in a movable facade frame (x right, y up, z out of the wall). */
import * as THREE from 'three';
export type RGB = [number, number, number];
const tmpC = new THREE.Color();
export const rgb = (hex: number, k = 1): RGB => { tmpC.setHex(hex); return [tmpC.r * k, tmpC.g * k, tmpC.b * k]; };
export const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
export const mix3 = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export type V3 = [number, number, number];
interface Bucket { p: number[]; n: number[]; u: number[]; c: number[]; i: number[]; r: number[]; s: number[] }
/** receives position, normal → multiplies colour (used to bake shop lighting) */
export type Shade = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => RGB;

/** buckets folded into another material to save draw calls */ const ALIAS: Record<string, string> = { glow: 'interior', plastic: 'paint', woodfine: 'wood' };
export class GB {
  b = new Map<string, Bucket>(); ox = 0; oy = 0; oz = 0; cs = 1; sn = 0; /** grime added to every vertex: alpha = 1 - grime */ grime = 0; shade: Shade | null = null; /** metric uv offset, so that buildings do not share the same stains */ uo = 0; vo = 0;
  frame(ox: number, oy: number, oz: number, yaw: number) { this.ox = ox; this.oy = oy; this.oz = oz; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); return this; }
  /** nested frame, runs f then restores */
  at(x: number, y: number, z: number, yaw: number, f: () => void) { const s = [this.ox, this.oy, this.oz, this.cs, this.sn] as const; const w = this.pt([x, y, z]); const a = Math.atan2(this.sn, this.cs) + yaw; this.frame(w[0], w[1], w[2], a); f(); [this.ox, this.oy, this.oz, this.cs, this.sn] = s; }
  pt(p: V3): V3 { return [this.ox + p[0] * this.cs + p[2] * this.sn, this.oy + p[1], this.oz - p[0] * this.sn + p[2] * this.cs]; }
  k(m: string) { m = ALIAS[m] ?? m; let x = this.b.get(m); if (!x) this.b.set(m, x = { p: [], n: [], u: [], c: [], i: [], r: [], s: [] }); return x; }
  v(m: string, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c: RGB, g = 0) {
    const glow = m === 'glow'; if (glow) { u = .5; v = .012; } const b = this.k(m), i = b.p.length / 3; b.p.push(this.ox + x * this.cs + z * this.sn, this.oy + y, this.oz - x * this.sn + z * this.cs); b.n.push(nx * this.cs + nz * this.sn, ny, -nx * this.sn + nz * this.cs); b.u.push(u, v);
    if (this.shade && !glow) { const s = this.shade(x, y, z, nx, ny, nz); b.c.push(c[0] * s[0], c[1] * s[1], c[2] * s[2], 1); } else b.c.push(c[0], c[1], c[2], Math.max(0, Math.min(1, 1 - g - this.grime))); return i;
  }
  /** planar quad a b c d counter-clockwise seen from outside. uv defaults to metric planar */
  quad(m: string, a: V3, b: V3, c: V3, d: V3, col: RGB, g: number | number[] = 0, uv?: number[]) {
    let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    if (Math.abs(nx) + Math.abs(ny) + Math.abs(nz) < 1e-12) { nx = (c[1] - b[1]) * (d[2] - b[2]) - (c[2] - b[2]) * (d[1] - b[1]); ny = (c[2] - b[2]) * (d[0] - b[0]) - (c[0] - b[0]) * (d[2] - b[2]); nz = (c[0] - b[0]) * (d[1] - b[1]) - (c[1] - b[1]) * (d[0] - b[0]); }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const G = (i: number) => typeof g === 'number' ? g : g[i]; const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const U = (p: V3, i: number): [number, number] => uv ? [uv[i * 2], uv[i * 2 + 1]] : ay > .72 ? [p[0] + this.uo, -p[2] + this.vo] : [(az >= ax ? p[0] * Math.sign(nz) : -p[2] * Math.sign(nx)) + this.uo, p[1] + this.vo]; const P = [a, b, c, d]; let i0 = 0; for (let i = 0; i < 4; i++) { const t = U(P[i], i); const k = this.v(m, P[i][0], P[i][1], P[i][2], nx, ny, nz, t[0], t[1], col, G(i)); if (!i) i0 = k; }
    this.k(m).i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  /** box with chamfered front edges. skip: string of faces to omit among 'x','X','y','Y','z','Z' (lower = min side). Back face z is skipped by default */
  box(m: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: RGB, o: { bevel?: number; skip?: string; g?: number; gb?: number } = {}) {
    if (x1 - x0 < 1e-5 || y1 - y0 < 1e-5 || z1 - z0 < 1e-5) return; const s = o.skip ?? 'z', e = Math.min(o.bevel ?? .006, (x1 - x0) * .3, (y1 - y0) * .3, (z1 - z0) * .6), g = o.g ?? 0, gb = o.gb ?? g; const Z = z1 - e, G = [gb, gb, g, g], E: RGB = [Math.min(.82, c[0] * 1.13 + .004), Math.min(.82, c[1] * 1.13 + .004), Math.min(.82, c[2] * 1.12 + .004)] /* edges wear clean */;
    if (e > 0) {
      this.quad(m, [x0 + e, y0 + e, z1], [x1 - e, y0 + e, z1], [x1 - e, y1 - e, z1], [x0 + e, y1 - e, z1], c, G);
      if (!s.includes('x')) { this.quad(m, [x0, y0, Z], [x0 + e, y0 + e, z1], [x0 + e, y1 - e, z1], [x0, y1, Z], E, G); this.quad(m, [x0, y0, z0], [x0, y0, Z], [x0, y1, Z], [x0, y1, z0], c, G); }
      if (!s.includes('X')) { this.quad(m, [x1 - e, y0 + e, z1], [x1, y0, Z], [x1, y1, Z], [x1 - e, y1 - e, z1], E, G); this.quad(m, [x1, y0, Z], [x1, y0, z0], [x1, y1, z0], [x1, y1, Z], c, G); }
      if (!s.includes('Y')) { this.quad(m, [x0 + e, y1 - e, z1], [x1 - e, y1 - e, z1], [x1, y1, Z], [x0, y1, Z], E, g); this.quad(m, [x0, y1, Z], [x1, y1, Z], [x1, y1, z0], [x0, y1, z0], c, g + .12); }
      if (!s.includes('y')) { this.quad(m, [x0, y0, Z], [x1, y0, Z], [x1 - e, y0 + e, z1], [x0 + e, y0 + e, z1], c, gb); this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, Z], [x0, y0, Z], c, gb); }
    } else {
      if (!s.includes('Z')) this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, G);
      if (!s.includes('x')) this.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, G); if (!s.includes('X')) this.quad(m, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c, G);
      if (!s.includes('Y')) this.quad(m, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, g); if (!s.includes('y')) this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c, gb);
    }
    if (!s.includes('z')) this.quad(m, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, G);
  }
  /** sweep a profile [out, up][] (bottom to top) along a polyline [x,z][]; outward = right-hand side when walking the path... mitred corners, closed ends */
  sweep(m: string, path: [number, number][], y: number, prof: [number, number][], c: RGB, o: { closed?: boolean; g?: number; caps?: boolean; u?: number } = {}) {
    const n = path.length, off: [number, number][] = []; const dir = (i: number): [number, number] | null => { const a = path[(i + n) % n], b = path[(i + 1 + n) % n]; if (!o.closed && (i < 0 || i >= n - 1)) return null; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    for (let i = 0; i < n; i++) { const d0 = dir(i - 1) ?? dir(i)!, d1 = dir(i) ?? d0; const n0 = [-d0[1], d0[0]], n1 = [-d1[1], d1[0]]; const mx = n0[0] + n1[0], mz = n0[1] + n1[1], k = 2 / (mx * mx + mz * mz); off.push([mx * k, mz * k]); }
    const segs = o.closed ? n : n - 1; let L = o.u ?? this.uo;
    for (let i = 0; i < segs; i++) { const a = path[i], b = path[(i + 1) % n], oa = off[i], ob = off[(i + 1) % n]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = 0;
      for (let j = 0; j < prof.length - 1; j++) { const p = prof[j], q = prof[j + 1]; const dl = Math.hypot(q[0] - p[0], q[1] - p[1]); const up = q[0] < p[0] - 1e-4 && Math.abs(q[1] - p[1]) < .02 ? .35 : 0; const g = (o.g ?? 0) + up; const P = (s: [number, number], f: [number, number], r: [number, number]): V3 => [s[0] + f[0] * r[0], y + r[1], s[1] + f[1] * r[0]];
        this.quad(m, P(a, oa, p), P(b, ob, p), P(b, ob, q), P(a, oa, q), c, g, [L, t, L + l, t, L + l, t + dl, L, t + dl]); t += dl; } L += l; }
    if (!o.closed && o.caps !== false) for (const e of [0, n - 1]) { const a = path[e], f = off[e]; const y0 = prof[0][1], y1 = prof[prof.length - 1][1]; for (let j = 0; j < prof.length - 1; j++) { const p = prof[j], q = prof[j + 1]; const A: V3 = [a[0], y + p[1], a[1]], B: V3 = [a[0] + f[0] * p[0], y + p[1], a[1] + f[1] * p[0]], C: V3 = [a[0] + f[0] * q[0], y + q[1], a[1] + f[1] * q[0]], D: V3 = [a[0], y + q[1], a[1]]; if (Math.abs(q[1] - p[1]) < 1e-5) continue; if (e === 0) this.quad(m, A, B, C, D, c, o.g ?? 0); else this.quad(m, B, A, D, C, c, o.g ?? 0); } void y0; void y1; }
  }
  /** lathe around local Y at (x,z): prof = [radius, y][] bottom→top */
  lathe(m: string, x: number, y: number, z: number, prof: [number, number][], c: RGB, seg = 12, o: { g?: number; flute?: number; flat?: boolean } = {}) {
    let t = 0; for (let j = 0; j < prof.length - 1; j++) { const [r0, y0] = prof[j], [r1, y1] = prof[j + 1]; const dl = Math.hypot(r1 - r0, y1 - y0); if (dl < 1e-6) continue; const ny = -(r1 - r0) / dl, nr = (y1 - y0) / dl; let base = -1; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, s = Math.sin(a), k = Math.cos(a), f = o.flute && i % 2 ? 1 - o.flute : 1; const u = a * Math.max(r0, r1); const q = this.v(m, x + s * r0 * f, y + y0, z + k * r0 * f, s * nr, ny, k * nr, u, t, c, o.g); this.v(m, x + s * r1 * f, y + y1, z + k * r1 * f, s * nr, ny, k * nr, u, t + dl, c, o.g); if (i === 0) base = q; }
      const I = this.k(m).i; for (let i = 0; i < seg; i++) { const q = base + i * 2; I.push(q, q + 2, q + 3, q, q + 3, q + 1); } t += dl; }
  }
  /** round bar between two points */
  tube(m: string, a: V3, b: V3, r: number, c: RGB, seg = 6, g = 0) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; const w = [d[0] / l, d[1] / l, d[2] / l]; const h = Math.abs(w[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; let u = [h[1] * w[2] - h[2] * w[1], h[2] * w[0] - h[0] * w[2], h[0] * w[1] - h[1] * w[0]]; const ul = Math.hypot(u[0], u[1], u[2]); u = u.map(q => q / ul); const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; let base = 0;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, s = Math.sin(t), k = Math.cos(t), n = [u[0] * k + v[0] * s, u[1] * k + v[1] * s, u[2] * k + v[2] * s]; const q = this.v(m, a[0] + n[0] * r, a[1] + n[1] * r, a[2] + n[2] * r, n[0], n[1], n[2], t * r, 0, c, g); this.v(m, b[0] + n[0] * r, b[1] + n[1] * r, b[2] + n[2] * r, n[0], n[1], n[2], t * r, l, c, g); if (!i) base = q; }
    const I = this.k(m).i; for (let i = 0; i < seg; i++) { const q = base + i * 2; I.push(q, q + 2, q + 3, q, q + 3, q + 1); }
  }
  /** ellipsoid */
  blob(m: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, c: RGB, seg = 8) { const st = Math.max(4, seg >> 1); let base = 0; for (let j = 0; j <= st; j++) { const f = j / st * Math.PI, sf = Math.sin(f), cf = -Math.cos(f); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; const nx = Math.sin(a) * sf, nz = Math.cos(a) * sf; const q = this.v(m, x + nx * rx, y + cf * ry, z + nz * rz, nx, cf, nz, a * rx, f * ry, c); if (!i && !j) base = q; } } const I = this.k(m).i, w = seg + 1; for (let j = 0; j < st; j++) for (let i = 0; i < seg; i++) { const q = base + j * w + i; I.push(q, q + 1, q + w + 1, q, q + w + 1, q + w); } }
  /** window pane with room data. rs = [seed, lit, roomW, roomH]; px/py = lower-left of the pane in room coords; full window span for curtains */
  pane(m: string, x0: number, y0: number, x1: number, y1: number, z: number, room: { seed: number; lit: number; w: number; h: number; x: number; y: number; kind: number; /** columns and rows of glass between the bars: every pane sits a little differently and mirrors something else */ grid?: [number, number]; /** brightness 0..1 of joinery that the glass shader draws by itself (far windows without modelled frames) */ frame?: number }, win: [number, number, number, number]) {
    const b = this.k(m); const uv = (x: number, y: number): [number, number] => [(x - win[0]) / (win[2] - win[0]), (y - win[1]) / (win[3] - win[1])]; const P: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; let i0 = 0;
    P.forEach(([x, y], i) => { const t = uv(x, y); const q = this.v(m, x, y, z, 0, 0, 1, t[0], t[1], [1, 1, 1]); if (!i) i0 = q; b.r.push(room.seed, room.lit, room.w, room.h); b.s.push(x - room.x, y - room.y, room.kind + 8 * (room.grid?.[0] ?? 1) + 128 * (room.grid?.[1] ?? 1) + (room.frame === undefined ? 0 : 4 + .4 * Math.min(1, room.frame)), win[2] - win[0]); }); b.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  tris() { let t = 0; for (const b of this.b.values()) t += b.i.length / 3; return t; }
  geometry(m: string): THREE.BufferGeometry {
    const b = this.b.get(m)!, g = new THREE.BufferGeometry(), nv = b.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3)); const n = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) n[i * 4 + k] = Math.round(b.n[i * 3 + k] * 127); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.u), 2));
    if (b.r.length) { g.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(b.r), 4)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(b.s), 4)); }
    else { let mx = 0; for (let i = 0; i < b.c.length; i++) if (b.c[i] > mx) mx = b.c[i]; if (mx > 1 || m === 'interior' || m === 'glow') g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.c), 4)); else { const c = new Uint16Array(b.c.length); for (let i = 0; i < c.length; i++) c[i] = b.c[i] * 65535; g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); } }
    g.setIndex(nv > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.i), 1) : new THREE.BufferAttribute(new Uint16Array(b.i), 1)); return g;
  }
}
