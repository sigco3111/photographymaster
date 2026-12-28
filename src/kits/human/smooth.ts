/** Rounds off the photographed people. They came with few triangles: fingers with six sides, a skull with corners. Wherever a flat edge lies further from the curve that the normals describe than the eye would notice, it is split and the new point is put on the curve (PN triangles), twice if need be.
 *  Points of the same place stay together even where the picture has a seam, open borders stay where they are, and expressions, bones and picture go along. Pure code, it also runs in a worker. */
export interface Points { p: Float32Array; n: Float32Array; uv: Float32Array; /** 0 cloth, 1 skin, 2 eye */ sk: Float32Array; si: Uint8Array; sw: Float32Array; /** expressions: offsets of places and normals */ mp: Float32Array[]; mn: Float32Array[] }
export interface Round { points: Points; ix: Uint32Array }
/** `tol(i)`: metres that an edge at point i may be off the curve */
export function smooth(S: Points, ix0: ArrayLike<number>, tol: (i: number) => number, rounds = 2): Round {
  // only the points in use
  const map = new Int32Array(S.p.length / 3).fill(-1), use: number[] = []; let ix = new Array<number>(ix0.length); for (let i = 0; i < ix0.length; i++) { const v = ix0[i]; if (map[v] < 0) { map[v] = use.length; use.push(v); } ix[i] = map[v]; }
  const pick = (a: Float32Array | Uint8Array, w: number) => { const o: number[] = new Array(use.length * w); use.forEach((v, i) => { for (let c = 0; c < w; c++) o[i * w + c] = a[v * w + c]; }); return o; };
  const p = pick(S.p, 3), n = pick(S.n, 3), uv = pick(S.uv, 2), sk = pick(S.sk, 1), si = pick(S.si, 4), sw = pick(S.sw, 4), mp = S.mp.map(a => pick(a, 3)), mn = S.mn.map(a => pick(a, 3)), tl = use.map(v => tol(v));
  // places: points that lie together, with one normal for all of them
  const at = new Map<string, number>(), of: number[] = [], N: number[] = []; for (let i = 0; i < use.length; i++) { const k = `${Math.round(p[i * 3] * 5e4)},${Math.round(p[i * 3 + 1] * 5e4)},${Math.round(p[i * 3 + 2] * 5e4)}`; let c = at.get(k); if (c === undefined) { at.set(k, c = N.length / 3); N.push(0, 0, 0); } of.push(c); for (let q = 0; q < 3; q++) N[c * 3 + q] += n[i * 3 + q]; }
  for (let c = 0; c < N.length; c += 3) { const l = Math.hypot(N[c], N[c + 1], N[c + 2]); if (l < 0.2) N[c] = N[c + 1] = N[c + 2] = 0; else { N[c] /= l; N[c + 1] /= l; N[c + 2] /= l; } }
  const BIG = 1 << 20;
  for (let r = 0; r < rounds; r++) {
    interface Edge { d: [number, number, number]; cut: boolean; n: number; c: number; a: number; b: number } const edges = new Map<number, Edge>();
    for (let t = 0; t < ix.length; t += 3) for (let q = 0; q < 3; q++) { const i = ix[t + q], j = ix[t + (q + 1) % 3], a = Math.min(of[i], of[j]), b = Math.max(of[i], of[j]); if (a === b) continue; const k = a * BIG + b, hit = edges.get(k); if (hit) { hit.n++; continue; }
      const x = p[j * 3] - p[i * 3], y = p[j * 3 + 1] - p[i * 3 + 1], z = p[j * 3 + 2] - p[i * 3 + 2], u = of[i] * 3, v = of[j] * 3, wa = x * N[u] + y * N[u + 1] + z * N[u + 2], wb = -(x * N[v] + y * N[v + 1] + z * N[v + 2]), d: [number, number, number] = [-(wa * N[u] + wb * N[v]) / 8, -(wa * N[u + 1] + wb * N[v + 1]) / 8, -(wa * N[u + 2] + wb * N[v + 2]) / 8], l = Math.hypot(...d), len = Math.hypot(x, y, z), top = len * 0.16; if (l > top) for (let c = 0; c < 3; c++) d[c] *= top / l;
      edges.set(k, { d, cut: l > Math.min(tl[i], tl[j]) && len > 0.0022, n: 1, c: -1, a, b }); }
    for (const e of edges.values()) if (e.n < 2) e.cut = false; /* an open border: something else ends there */
    const mids = new Map<number, number>(), mid = (i: number, j: number, e: Edge) => { const k = Math.min(i, j) * BIG + Math.max(i, j), hit = mids.get(k); if (hit !== undefined) return hit; const m = p.length / 3; mids.set(k, m); if (e.c < 0) { e.c = N.length / 3; const a = e.a * 3, b = e.b * 3; let x = N[a] + N[b], y = N[a + 1] + N[b + 1], z = N[a + 2] + N[b + 2]; const l = Math.hypot(x, y, z) || 1; N.push(x / l, y / l, z / l); }
      for (let c = 0; c < 3; c++) p.push((p[i * 3 + c] + p[j * 3 + c]) / 2 + e.d[c]); let x = n[i * 3] + n[j * 3], y = n[i * 3 + 1] + n[j * 3 + 1], z = n[i * 3 + 2] + n[j * 3 + 2]; { const ex = p[j * 3] - p[i * 3], ey = p[j * 3 + 1] - p[i * 3 + 1], ez = p[j * 3 + 2] - p[i * 3 + 2], q = (ex * x + ey * y + ez * z) / (ex * ex + ey * ey + ez * ez || 1); x -= ex * q; y -= ey * q; z -= ez * q; } const l = Math.hypot(x, y, z) || 1; n.push(x / l, y / l, z / l);
      uv.push((uv[i * 2] + uv[j * 2]) / 2, (uv[i * 2 + 1] + uv[j * 2 + 1]) / 2); sk.push((sk[i] + sk[j]) / 2); tl.push(Math.min(tl[i], tl[j])); of.push(e.c); for (const A of [mp, mn]) for (const o of A) for (let c = 0; c < 3; c++) o.push((o[i * 3 + c] + o[j * 3 + c]) / 2);
      const w = new Map<number, number>(); for (const v of [i, j]) for (let c = 0; c < 4; c++) if (sw[v * 4 + c] > 0) w.set(si[v * 4 + c], (w.get(si[v * 4 + c]) ?? 0) + sw[v * 4 + c]); const best = [...w].sort((a, b) => Math.abs(b[1] - a[1]) > 1e-4 ? b[1] - a[1] : a[0] - b[0] /* the same choice on both sides of a seam, or it opens when the joint bends */).slice(0, 4), s = best.reduce((a, b) => a + b[1], 0) || 1; for (let c = 0; c < 4; c++) { si.push(best[c]?.[0] ?? 0); sw.push((best[c]?.[1] ?? 0) / s); } return m; };
    const out: number[] = [], far = (i: number, j: number) => (p[i * 3] - p[j * 3]) ** 2 + (p[i * 3 + 1] - p[j * 3 + 1]) ** 2 + (p[i * 3 + 2] - p[j * 3 + 2]) ** 2;
    for (let t = 0; t < ix.length; t += 3) { const v = [ix[t], ix[t + 1], ix[t + 2]], m = [0, 1, 2].map(q => { const i = v[q], j = v[(q + 1) % 3], e = of[i] === of[j] ? undefined : edges.get(Math.min(of[i], of[j]) * BIG + Math.max(of[i], of[j])); return e?.cut ? mid(i, j, e) : -1; }), k = m.filter(q => q >= 0).length;
      if (!k) out.push(v[0], v[1], v[2]); else if (k === 3) out.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]);
      else if (k === 1) { const q = m.findIndex(q => q >= 0), a = v[q], b = v[(q + 1) % 3], c = v[(q + 2) % 3]; out.push(a, m[q], c, m[q], b, c); }
      else { const q = m.findIndex(q => q < 0), a = v[(q + 1) % 3], b = v[(q + 2) % 3], c = v[q], x = m[(q + 1) % 3], y = m[(q + 2) % 3]; /* a-b cut at x, b-c cut at y, c-a whole */ out.push(x, b, y); if (far(a, y) < far(x, c)) out.push(a, x, y, a, y, c); else out.push(a, x, c, x, y, c); } }
    if (out.length === ix.length) break; ix = out;
  }
  const F = (a: number[]) => new Float32Array(a); return { points: { p: F(p), n: F(n), uv: F(uv), sk: F(sk), si: new Uint8Array(si), sw: F(sw), mp: mp.map(F), mn: mn.map(F) }, ix: new Uint32Array(ix) };
}
