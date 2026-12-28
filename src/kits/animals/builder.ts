/** Vertex accumulator shared by the sculpt mesher and the parametric parts (ears, horns, eyes, hair cards, feathers). */
import * as THREE from 'three';

const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LUT[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
/** sRGB hex -> linear rgb */ export const lin = (h: number): [number, number, number] => [LUT[(h >> 16) & 255], LUT[(h >> 8) & 255], LUT[h & 255]];
export const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** cheap deterministic 3D value noise, -1..1 */
const hash3 = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise3(x: number, y: number, z: number) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); let r = 0; for (let n = 0; n < 8; n++) { const u = n & 1, v = (n >> 1) & 1, w = n >> 2; r += hash3(i + u, j + v, k + w) * (u ? a : 1 - a) * (v ? b : 1 - b) * (w ? c : 1 - c); } return r * 2 - 1; }

/** Paint context handed to a species' paint(v). Position in authoring space (f forward, y up, x right, always the +x half). */
export class VertexInfo {
  f = 0; y = 0; x = 0; nx = 0; ny = 0; nf = 0; ao = 1; tag = ''; t = 0; flow = [0, 0, 1]; names: string[] = []; oi: number[] = []; ow: number[] = [];
  // outputs
  r = 0.5; g = 0.5; b = 0.5; rough = 0.8; /** 0 bare skin .. 1 fur */ hair = 1; /** pattern coords */ pat = [0, 0, 0]; /** pattern strength */ str = 1; /** 1 = eyeball */ eye = 0; /** share of the coat's hair length (shell fur) */ fur = 1;
  reset(f: number, y: number, x: number, nx: number, ny: number, nz: number, ao: number) { this.f = f; this.y = y; this.x = x; this.nx = nx; this.ny = ny; this.nf = -nz; this.ao = ao; this.rough = 0.8; this.hair = 1; this.str = 1; this.eye = 0; this.fur = 1; this.pat[0] = f; this.pat[1] = y; this.pat[2] = x; }
  set(hex: number) { [this.r, this.g, this.b] = lin(hex); return this; }
  /** blend towards a colour */ mix(hex: number, t: number) { if (t <= 0) return this; t = Math.min(1, t); const c = lin(hex); this.r = lerp(this.r, c[0], t); this.g = lerp(this.g, c[1], t); this.b = lerp(this.b, c[2], t); return this; }
  mul(k: number) { this.r *= k; this.g *= k; this.b *= k; return this; }
  /** bare, wet-ish skin (nose, lips) */ bare(hex: number, t: number, rough = 0.42) { this.mix(hex, t); this.hair *= 1 - Math.min(1, t); this.rough = lerp(this.rough, rough, Math.min(1, t)); return this; }
  /** summed skin weight of bones whose name starts with p */ w(p: string) { let s = 0; for (let i = 0; i < 4; i++) if (this.names[this.oi[i]].startsWith(p)) s += this.ow[i]; return s; }
  /** soft blob mask around a point */ near(f: number, y: number, x: number, r: number, soft = 0.5) { return 1 - sstep(r * (1 - soft), r, Math.hypot(this.f - f, this.y - y, this.x - x)); }
  n(s: number, o = 0) { return noise3(this.f * s + 31.7 + o, this.y * s + 11.3, this.x * s + 5.1); }
}

export class MeshBuilder {
  pos: number[] = []; nor: number[] = []; si: number[] = []; sw: number[] = []; col: number[] = []; pat: number[] = []; misc: number[] = []; flow: number[] = []; uv: number[] = []; idx: number[] = []; n = 0; /** saturation of painted coats */ sat = 0.6; info = new VertexInfo();
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, oi: ArrayLike<number>, ow: ArrayLike<number>, v: VertexInfo, u = 0, w = 0) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.si.push(oi[0], oi[1] ?? 0, oi[2] ?? 0, oi[3] ?? 0); this.sw.push(ow[0], ow[1] ?? 0, ow[2] ?? 0, ow[3] ?? 0);
    const L = 0.3 * v.r + 0.59 * v.g + 0.11 * v.b, q = this.sat; this.col.push(L + (v.r - L) * q, L + (v.g - L) * q, L + (v.b - L) * q, v.ao); this.pat.push(v.pat[0], v.pat[1], v.pat[2], v.str); this.misc.push(v.rough, v.hair, v.eye); this.flow.push(v.flow[0], v.flow[1], v.flow[2]); this.uv.push(u, w); return this.n++;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  geometry(skinned = true) {
    const g = new THREE.BufferGeometry(); const F = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); F('position', this.pos, 3); F('normal', this.nor, 3);
    if (skinned) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint16Array(this.sw.map(w => Math.round(w * 65535))), 4, true)); }
    F('aCol', this.col, 4); F('aPat', this.pat, 4); F('aMisc', this.misc, 3); F('aFlow', this.flow, 3); F('uv', this.uv, 2);
    g.setIndex(this.n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
