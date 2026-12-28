/** Painted detail for hands: one atlas for everybody (creases, folds, nails, tendons / veins and the fine lines of old skin), plus the GLSL that reads it. Lengths are millimetres. */
import * as THREE from 'three';
import { clamp, hash, lerp, ss } from './math';
type P2 = [number, number];
/** atlas in millimetres: the palm and back unrolled, one strip per finger (u = 0 on the thumb side, the middle of the back at 12, of the pulp at 40), the thumb */
export const AT = { w: 272, h: 250, palm: [0, 0] as P2, finger: (f: number): P2 => (f ? [2 + (f - 1) * 60, 166] : [205, 2]) };
/** distance from the first joint (m) to strip millimetres, so that every finger has its joints at 44 and 71 and its tip at 92 (thumb: 44, 77, 105) */
export const fingerMm = (v: number, l: readonly number[], thumb = false) => { const A = thumb ? [0, 44, 77, 105] : [0, 44, 71, 92], X = [0, l[0], l[0] + l[1], l[0] + l[1] + l[2]]; const i = v < X[1] ? 0 : v < X[2] ? 1 : 2; return A[i] + (v - X[i]) / l[i] * (A[i + 1] - A[i]); };
const N = 1024; let made: { a: THREE.DataTexture; b: THREE.DataTexture } | null = null;
export function handMaps() {
  if (made) return made; const kx = N / AT.w, ky = N / AT.h, nn = N * N; const layer = () => new Float32Array(nn); const H = layer() /* relief everybody has */, V = layer() /* veins and slack skin */, C = layer() /* crease colour */, Q = layer() /* nail */, B = layer() /* vein colour */, R = layer(); /* red */
  /** soft line along a path; width and depth fade towards both ends when taper > 0 */
  const near = layer().fill(1e9), along = layer(); const line = (pts: P2[], w: number, tg: [Float32Array, number][], taper = 1) => {
    const m = w * 2.3, m2 = m * m, L = pts.length - 1, hit: number[] = []; // nearest point of the path, one segment at a time, so long lines stay cheap
    for (let s = 0; s < L; s++) { const a = pts[s], b = pts[s + 1], dx = b[0] - a[0], dy = b[1] - a[1], q = 1 / (dx * dx + dy * dy + 1e-9); const X0 = Math.max(0, ((Math.min(a[0], b[0]) - m) * kx) | 0), X1 = Math.min(N - 1, Math.ceil((Math.max(a[0], b[0]) + m) * kx)), Y0 = Math.max(0, ((Math.min(a[1], b[1]) - m) * ky) | 0), Y1 = Math.min(N - 1, Math.ceil((Math.max(a[1], b[1]) + m) * ky));
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { const x = (X + 0.5) / kx - a[0], y = (Y + 0.5) / ky - a[1]; let t = (x * dx + y * dy) * q; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - dx * t, ey = y - dy * t, d = ex * ex + ey * ey; if (d > m2) continue; const i = Y * N + X; if (d < near[i]) { if (near[i] > 1e8) hit.push(i); near[i] = d; along[i] = (s + t) / L; } } }
    for (const i of hit) { const bt = along[i], e = taper > 0 ? Math.pow(Math.max(0, 4 * bt * (1 - bt)), taper * 0.5) : 1, g = Math.exp(-near[i] / (w * w * (0.4 + 0.6 * e))) * e; near[i] = 1e9; for (const [A, k] of tg) A[i] += g * k; } };
  const blob = (x: number, y: number, rx: number, ry: number, A: Float32Array, k: number) => { const X0 = Math.max(0, ((x - rx * 2.4) * kx) | 0), X1 = Math.min(N - 1, ((x + rx * 2.4) * kx) | 0), Y0 = Math.max(0, ((y - ry * 2.4) * ky) | 0), Y1 = Math.min(N - 1, ((y + ry * 2.4) * ky) | 0); for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { const a = ((X + 0.5) / kx - x) / rx, b = ((Y + 0.5) / ky - y) / ry; A[Y * N + X] += k * Math.exp(-a * a - b * b); } };
  const smooth = (p: P2[], n = 5): P2[] => { const o: P2[] = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)) as P2); } } o.push(p[p.length - 1]); return o; };
  let sd = 1; const rnd = (a = 0, b = 1) => a + (b - a) * hash(sd++ * 1.618);
  // ---- fingers and thumb
  for (let f = 0; f < 5; f++) {
    const [ox, oy0] = AT.finger(f), th = f === 0, oy = oy0 - (th ? 8 : 12), W = th ? 64 : 56, bk = ox + W * 0.214, pl = ox + W * 0.714, J1 = oy + 44, J2 = oy + (th ? 77 : 71), T = oy + (th ? 105 : 92), k = W / 56;
    // skin folds over the joints: a stack of arcs that open away from the joint, deepest in the middle
    const folds = (y: number, rows: number, gap: number, w: number, dep: number) => { for (let i = 0; i < rows; i++) { const o = i - (rows - 1) / 2, hw = w * (1 - 0.07 * Math.abs(o)) * rnd(0.55, 1.1), y0 = y + o * gap + rnd(-0.25, 0.25), bow = o * gap * 0.3, sk = rnd(-0.7, 0.7), cx = rnd(-1.4, 1.4); const pts: P2[] = []; for (let s = 0; s <= 6; s++) { const u = s / 3 - 1; pts.push([bk + cx + u * hw, y0 - bow * u * u * 1.6 + sk * u + rnd(-0.3, 0.3)]); } const d = dep * (1 - 0.11 * Math.abs(o)) * rnd(0.45, 1.15); line(pts, rnd(0.34, 0.55), [[H, -d], [C, d * 1.3]]); } };
    folds(J1, 9, 1.35, 7.6 * k, 0.27); folds(J2, 5, 1.2, 6 * k, 0.17); blob(bk, J1, 7 * k, 6.5, R, 0.75); blob(bk, J2, 6 * k, 5, R, 0.4); blob(bk, J1, 5.5 * k, 5, H, 0.35);
    if (!th) blob(bk, oy + 20, 9, 8, R, 0.15);
    // flexion creases below, across the whole pulp side
    const cross = (y: number, dep: number, hw: number, bow = 0.8) => { const pts: P2[] = []; for (let s = 0; s <= 8; s++) { const u = s / 4 - 1; pts.push([pl + u * hw, y - bow * (1 - u * u) + rnd(-0.18, 0.18)]); } line(pts, 0.55, [[H, -dep], [C, dep * 1.15]], 0.7); };
    cross(J1 - 0.9, 0.5, 14.5 * k); cross(J1 + 1.3, 0.34, 13 * k, -0.4); cross(J2 - 0.6, 0.48, 13.5 * k); cross(J2 + 1.2, 0.16, 9 * k); if (!th) { cross(oy + 27.5, 0.42, 14); cross(oy + 25.2, 0.22, 12, -0.5); } else cross(oy + 45, 0.2, 12);
    for (let i = 0; i < 10; i++) { const y = lerp(oy + 28, J2 - 4, rnd()), x = pl + rnd(-9, 9) * k; line([[x, y], [x + rnd(-1.4, 1.4), y + rnd(3, 7)]], 0.3, [[H, -0.07], [C, 0.08]]); }
    blob(pl, T - 9, 10 * k, 9, R, 0.85); blob(bk, T - 3, 10 * k, 5, R, 0.3); blob(pl, (J1 + J2) / 2, 9, 7, R, 0.2); blob(pl, oy + 32, 9, 7, R, 0.2);
    // nail: rounded plate with a groove, a fold of skin around it, a moon and a free edge
    { const nw = (th ? 9.6 : f === 4 ? 7.6 : 8.3), y0 = J2 + (th ? 9.5 : 7.6), y1 = T + 0.6, r0 = nw * 0.8; for (let Y = ((y0 - 4) * ky) | 0; Y < Math.min(N, (T + 3) * ky); Y++) for (let X = Math.max(0, ((bk - nw - 4) * kx) | 0); X < (bk + nw + 4) * kx; X++) { const x = (X + 0.5) / kx - bk, y = (Y + 0.5) / ky, ax = Math.abs(x); // signed distance: straight sides, round cuticle
          let d = ax - nw; if (y < y0 + r0) { const e = Math.hypot(ax / nw * r0, y0 + r0 - y) - r0; d = Math.max(d, e); } const i = Y * N + X; const inn = ss(0.22, -0.22, d) * (y < y1 ? 1 : 0); if (d < 0.6) { const kp = 1 - ss(0.6, -0.2, d); H[i] *= kp; C[i] *= kp; R[i] *= kp; } H[i] += -0.42 * Math.exp(-((d + 0.05) ** 2) / 0.16) + 0.3 * Math.exp(-((d - 1.1) ** 2) / 1.1) * ss(T, T - 3, y) + inn * 0.12 * (1 - (x / nw) ** 2); C[i] += 0.5 * Math.exp(-((d - 0.05) ** 2) / 0.1); R[i] += 0.5 * Math.exp(-((d - 1.2) ** 2) / 1.6);
          const moon = ss(0.35, -0.35, Math.hypot(x / (nw * 0.62), (y - y0 - 0.2) / (th ? 3.4 : f === 4 ? 0.9 : 2.3)) - 1) * 0.28, edge = ss(T - 2.1 + 1.1 * (x / nw) ** 2, T - 1.5 + 1.1 * (x / nw) ** 2, y); Q[i] = inn * (0.5 + Math.max(moon, edge * 0.5)); V[i] += inn * 0.035 * Math.sin(x * 9); } }
    // slack skin
    for (let i = 0; i < 26; i++) { const y = lerp(oy + 18, J2 + 5, rnd()), x = bk + rnd(-8, 8) * k, l = rnd(2, 5); line([[x - l, y + rnd(-1, 1)], [x, y + rnd(-0.5, 0.5)], [x + l, y + rnd(-1, 1)]], 0.4, [[V, -0.16]]); } line(smooth([[bk - 6, oy + 14], [bk - 4.5, oy + 26], [bk - 6.5, oy + 38]]), 1, [[V, 0.3], [B, 0.55]]);
  }
  // ---- palm: x = -1 thumb side .. 1 little finger side, t = millimetres from the wrist
  const pal = (t: number, x: number): P2 => [108 + (0.92 - x) / 1.84 * 84, 47 + t], bck = (t: number, x: number): P2 => [8 + (x + 0.92) / 1.84 * 84, 47 + t]; const M = (p: P2[], f: (t: number, x: number) => P2) => smooth(p.map(([t, x]) => f(t, x)));
  line(M([[80, -1.06], [77, -0.74], [69, -0.44], [56, -0.2], [40, -0.1], [22, -0.14], [8, -0.26]], pal), 0.85, [[H, -0.7], [C, 0.55]], 0.8); line(M([[79, -1.02], [75, -0.62], [67, -0.12], [57, 0.32], [48, 0.66]], pal), 0.75, [[H, -0.5], [C, 0.4]], 0.9); line(M([[66, 1.04], [68, 0.66], [74, 0.25], [81, -0.05], [92, -0.24]], pal), 0.8, [[H, -0.6], [C, 0.5]], 0.9); line(M([[16, 0.02], [40, 0.1], [66, 0.06]], pal), 0.5, [[H, -0.18], [C, 0.2]]);
  for (const [t, d] of [[-3, 0.5], [-9.5, 0.36], [2.5, 0.2]] as P2[]) line(M([[t + 1, -1.05], [t - 0.8, -0.4], [t, 0.2], [t + 1.4, 1.05]], pal), 0.6, [[H, -d], [C, d]], 0.5);
  for (let i = 0; i < 46; i++) { const t = rnd(6, 92), x = rnd(-0.85, 0.85), a = (x < -0.2 && t < 60 ? 0.6 : -0.4) + rnd(-0.6, 0.6), l = rnd(3, 9), p = pal(t, x); line([[p[0] - Math.cos(a) * l, p[1] - Math.sin(a) * l], [p[0] + rnd(-0.6, 0.6), p[1] + rnd(-0.6, 0.6)], [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l]], 0.36, [[H, -0.12], [C, 0.12]]); }
  { const a = pal(32, -0.55), b = pal(30, 0.62); blob(a[0], a[1], 17, 22, R, 0.5); blob(b[0], b[1], 12, 24, R, 0.45); for (const x of [-0.72, -0.24, 0.26, 0.72]) { const c = pal(95, x); blob(c[0], c[1], 8, 8, R, 0.55); } }
  // ---- back: knuckles, tendons that fan out from the wrist, veins between them
  const KX = [-0.72, -0.235, 0.27, 0.74], KT = [88, 90, 86, 78]; KX.forEach((x, i) => { const c = bck(KT[i], x); blob(c[0], c[1], 8, 8, R, 0.8); line(M([[KT[i] - 2, x], [KT[i] - 26, x * 0.76 + 0.02 * (i - 1)], [34, x * 0.54 + 0.03], [12 + 5 * (i % 2), x * 0.36 + 0.03]], bck), [2.3, 2.7, 2.5, 2.1][i], [[H, [0.24, 0.34, 0.22, 0.14][i]], [V, [0.5, 0.7, 0.55, 0.35][i]]], 1.4); for (let j = 0; j < 5; j++) { const y = c[1] + (j - 2) * 1.9 + rnd(-0.9, 0.9), w = rnd(2, 6.5); line([[c[0] - w, y + rnd(-0.6, 0.6)], [c[0], y + rnd(-0.5, 0.5)], [c[0] + w, y + rnd(-0.6, 0.6)]], 0.6, [[H, -rnd(0.05, 0.12)], [C, 0.07]]); } });
  const vein = (p: P2[], w: number, h: number) => line(M(p, bck), w, [[V, h], [B, 0.8]], 0.6);
  vein([[82, -0.46], [66, -0.4], [50, -0.5], [34, -0.36], [14, -0.46], [-20, -0.62], [-44, -0.66]], 2.5, 0.95); vein([[83, 0.03], [70, 0.06], [58, -0.06], [48, 0.1], [36, 0.0], [22, -0.18], [8, -0.4]], 2.2, 0.8); vein([[78, 0.5], [64, 0.44], [52, 0.52], [40, 0.36], [24, 0.42], [4, 0.56], [-24, 0.5], [-44, 0.3]], 2.4, 0.95); vein([[52, -0.5], [56, -0.26], [58, -0.06]], 1.2, 0.6); vein([[48, 0.1], [45, 0.26], [40, 0.38]], 1.2, 0.6); vein([[60, -0.94], [44, -0.86], [28, -0.66], [14, -0.46]], 1.3, 0.6);
  for (let i = 0; i < 230; i++) { const p = bck(rnd(-40, 100), rnd(-0.95, 0.95)), a = rnd(-0.35, 0.35) + (i % 3 ? 0 : 1.2), l = rnd(2.5, 7); line([[p[0] - Math.cos(a) * l, p[1] - Math.sin(a) * l], [p[0] + rnd(-0.7, 0.7), p[1] + rnd(-0.7, 0.7)], [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l]], 0.5, [[V, -0.17]]); }
  // fade everything out where the hand runs into the bare forearm
  for (let Y = 0, y1 = Math.ceil(35 * ky), x1 = Math.floor(200 * kx); Y < y1; Y++) { const k = ss(5, 35, Y / ky); for (let X = 0; X < x1; X++) { const i = Y * N + X; H[i] *= k; V[i] *= k; C[i] *= k; B[i] *= k; R[i] *= k; } }
  // ---- pack: normals from relief in millimetres
  const pack = (h: Float32Array, g: number, c: Float32Array, d: Float32Array) => { const o = new Uint8Array(nn * 4), gx = 63.75 * kx * g, gy = 63.75 * ky * g; new Uint32Array(o.buffer).fill(0x00008080); // Uint8Array wraps, so every value is clamped by hand
    for (let y = 1; y < N - 1; y++) for (let x = 1, i = y * N + 1; x < N - 1; x++, i++) { const nx = (h[i - 1] - h[i + 1]) * gx, ny = (h[i - N] - h[i + N]) * gy, a = c[i] * 255, b = d[i] * 255, q = i * 4; if (nx === 0 && ny === 0 && a === 0 && b === 0) continue; o[q] = nx < -127 ? 1 : nx > 127 ? 255 : 128 + nx; o[q + 1] = ny < -127 ? 1 : ny > 127 ? 255 : 128 + ny; o[q + 2] = a < 0 ? 0 : a > 255 ? 255 : a; o[q + 3] = b < 0 ? 0 : b > 255 ? 255 : b; }
    const t = new THREE.DataTexture(o, N, N); t.userData.shared = true; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return (made = { a: pack(H, 0.8, C, Q), b: pack(V, 0.8, B, R) });
}
/** hooks for the skin shader: declarations, colour (after `sk` is final for the body), roughness, normal. hnd = this is a bare hand, vD.z = 0 back .. 1 palm */
export const HAND_GLSL = {
  pars: /* glsl */`uniform sampler2D hA, hB; vec4 hvA, hvB; float hNail;`,
  scale: `vec2(${(AT.w / 1000).toFixed(4)}, ${(AT.h / 1000).toFixed(4)})`,
  color: /* glsl */`hvA = vec4(.5, .5, 0., 0.); hvB = hvA; hNail = 0.; if (hnd) { hvA = texture2D(hA, vU); hvB = texture2D(hB, vU); hNail = smoothstep(.12, .38, hvA.a); float pl = vD.z, pale = smoothstep(.54, .98, hvA.a), dk = smoothstep(.35, .95, uQ.w), old = uP.w; float lum = dot(sk, vec3(.3, .55, .15));
        vec3 pc = mix(sk * vec3(1.04, .95, .93) + vec3(.02, .008, .01), mix(sk, vec3(.52, .30, .21), .62), dk); sk = mix(sk, pc, pl * .85); sk = mix(sk, sk * mix(vec3(1.03, .76, .70), vec3(.86, .74, .72), dk * (1. - pl)), saturate(hvB.a) * mix(.62, .5, dk));
        sk = mix(sk, sk * vec3(.80, .89, .96), hvB.b * (1. - pl) * mix(.18 + .22 * uP.x, .6, old) * (1. - .6 * dk)); sk *= 1. - vec3(.30, .44, .46) * saturate(hvA.b * mix(.9, 1.15, old)) * mix(1., 1.25, dk * pl);
        float sp = old * (1. - pl) * smoothstep(.70, .80, vn(vU * vec2(74., 68.)) * .8 + vn(vU * vec2(190., 176.)) * .2); sk = mix(sk, sk * vec3(.80, .68, .58), sp * .6 * smoothstep(.03, .15, vU.y));
        vec3 nc = mix(sk * vec3(1.05, .90, .88) + vec3(.05, .025, .025), vec3(.50, .29, .23), .22 * (1. - .5 * dk)); nc = mix(nc, mix(nc, vec3(.74, .64, .56), .46 - .30 * dk), pale); sk = mix(sk, nc, hNail); }`,
  rough: /* glsl */`if (hnd) { roughnessFactor += .05 * vD.z + .08 * uP.w; roughnessFactor = mix(roughnessFactor, .30, hNail); }`,
  normal: /* glsl */`vec2 nH = vec2(0.); if (hnd) { n1 *= 1. - .85 * hNail; nH = (hvA.xy * 2. - 1.) * mix(1.15, 1.35, uP.w) + (hvB.xy * 2. - 1.) * mix(.08 + .14 * uP.x, .48, uP.w) * (1. - .8 * vD.z); }`,
};
