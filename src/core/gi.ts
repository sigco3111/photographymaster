/** Baked global illumination. Every stage has a 3D grid of indirect light (sky seen from that point, light bounced from ground and walls, glow of signs, windows and lamps),
 *  made once by tools/bake-gi.mjs (core/gibake.ts) and stored in src/assets/gi/<stage>.bin. All lit materials read it instead of the flat light of the whole sky,
 *  so a doorway is dark, a wall next to a red sign is red and grass sends green light up to a face. People and cars that walk through it are lit by it too.
 *
 *  Grid: nx * nz cells over the ground, ny layers that lie closer together near the ground: height of layer i = y0 + k * i * i (above the terrain when there is a height slice).
 *  Texture: x = x, y = z, depth = 4 blocks of ny + 2 slices: light in red, green, blue and visible sky, each as average (w) and direction (xyz), "L1 spherical harmonics".
 *  Uses the probe-grid slot of three.js (probesSH and friends), so the renderer feeds the uniforms by itself. */
import * as THREE from 'three';

/** x = strength, y = share of the local colour in reflections, z = how much reflections are dimmed where no sky is seen, w = 1 when on. Shared by reference by every material. */
export const GI = new Float32Array([1, 1, 1, 0]);
/** only used while baking: up to 96 lamps (position + reach, colour + falloff, spot direction + cosine) that light everything in one loop */
export const BAKE = { on: !!(globalThis as { __gibake?: boolean }).__gibake, A: new Float32Array(384), B: new Float32Array(384), C: new Float32Array(384) };
export interface GiGrid { nx: number; ny: number; nz: number; x0: number; z0: number; x1: number; z1: number; y0: number; k: number; /** terrain: heights are above the ground, which has a slice of its own */ land?: boolean }

const PARS = /* glsl */`
#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec4 pmGi;
vec4 giR, giG, giB, giV; float giW = 0.0;
/* fetches the light around a point; giW says how much to trust it (0 outside the grid) */
void giFetch( vec3 wp, vec3 wn ) {
	vec3 mn = probesMin[ 0 ], mx = probesMax[ 0 ], rs = probesResolution[ 0 ]; float ny = abs( rs.y );
	vec2 span = mx.xz - mn.xz, cell = span / rs.xz;
	vec3 p = wp + wn * vec3( cell.x * 0.75, 0.3, cell.y * 0.75 ); /* step off the wall, so that light from its other side does not leak through */
	vec2 uv = ( p.xz - mn.xz ) / span, e = min( uv, 1.0 - uv ) * rs.xz; float D = 4.0 * ( ny + 2.0 ) + ( rs.y < 0.0 ? 1.0 : 0.0 );
	giW = smoothstep( 0.6, 4.0, min( e.x, e.y ) ) * pmGi.w; if ( giW <= 0.0 ) return;
	float h = p.y - mn.y; if ( rs.y < 0.0 ) h -= textureLod( probesSH[ 0 ], vec3( uv, ( D - 0.5 ) / D ), 0.0 ).x;
	float top = mx.y * ( ny - 1.0 ) * ( ny - 1.0 ); giW *= 1.0 - smoothstep( top, top * 1.5 + 6.0, h ); if ( giW <= 0.0 ) return;
	float ly = min( sqrt( max( h, 0.0 ) / mx.y ), ny - 1.0 ) + 1.5, st = ny + 2.0;
	giR = textureLod( probesSH[ 0 ], vec3( uv, ly / D ), 0.0 ); giG = textureLod( probesSH[ 0 ], vec3( uv, ( ly + st ) / D ), 0.0 );
	giB = textureLod( probesSH[ 0 ], vec3( uv, ( ly + 2.0 * st ) / D ), 0.0 ); giV = textureLod( probesSH[ 0 ], vec3( uv, ( ly + 3.0 * st ) / D ), 0.0 );
}
/* light that reaches a surface with this normal, divided by PI; never negative and livelier than plain L1 (Geomerics) */
float giLobe( vec4 c, vec3 n ) { float l0 = max( c.w, 1e-6 ), lr = length( c.xyz ), q = min( lr / l0, 0.96 ), d = 0.5 + 0.5 * dot( c.xyz, n ) / max( lr, 1e-6 ), p = 1.0 + 2.0 * q, a = ( 1.0 - q ) / ( 1.0 + q ); return l0 * ( a + ( 1.0 - a ) * ( p + 1.0 ) * pow( max( d, 1e-4 ), p ) ); }
vec3 giLight( vec3 n ) { return vec3( giLobe( giR, n ), giLobe( giG, n ), giLobe( giB, n ) ) * pmGi.x; }
#endif
`;

let installed = false;
export function installGI() {
  if (installed) return; installed = true; const C = THREE.ShaderChunk as unknown as Record<string, string>;
  (THREE.UniformsLib as any).lights.pmGi = { value: GI }; for (const k in THREE.ShaderLib) { const u = (THREE.ShaderLib as any)[k].uniforms; if (u?.probesSH) u.pmGi = { value: GI }; }
  C.lightprobes_pars_fragment = PARS;
  // three adds the grid on top of the sky; here it takes the place of the sky, in lights_fragment_maps
  { const s = C.lights_fragment_begin, a = s.indexOf('#if NUM_LIGHT_PROBE_GRIDS > 0'), b = s.indexOf('#endif', a); if (a > 0 && b > a) C.lights_fragment_begin = s.slice(0, a) + s.slice(b + 6); }
  { let s = C.lights_fragment_maps; const irr = 'iblIrradiance += getIBLIrradiance( geometryNormal );', rad = 'radiance += iblRadiance;', cc = 'clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );';
    if (!s.includes(irr) || !s.includes(rad) || !s.includes(cc)) { console.warn('GI: three.js changed its light code'); return; }
    s = s.replace(irr, /* glsl */`
		#if NUM_LIGHT_PROBE_GRIDS > 0
			{ vec3 giN = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ); giFetch( ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz, giN );
			vec3 giE = giW > 0.0 ? giLight( giN ) * PI : vec3( 0.0 ); iblIrradiance += giW < 1.0 ? mix( getIBLIrradiance( geometryNormal ), giE, giW ) : giE; }
		#else
			${irr}
		#endif`);
    s = s.replace(rad, /* glsl */`
	#if NUM_LIGHT_PROBE_GRIDS > 0
		float giSky = 1.0;
		if ( giW > 0.0 ) { vec3 giD = transformDirectionByInverseViewMatrix( reflect( - geometryViewDir, geometryNormal ), viewMatrix ); giSky = mix( 1.0, clamp( giLobe( giV, giD ) * 2.3 - 0.12, 0.0, 1.0 ), giW * pmGi.z ); /* flat reflections see the horizon, which a blurry grid calls half hidden */
			vec3 giC = giLight( giD ) * pmGi.y; iblRadiance = mix( iblRadiance * giSky + giC * ( 1.0 - giSky ) * giW, mix( iblRadiance, giC, giW * pmGi.y ), smoothstep( 0.3, 0.9, material.roughness ) ); }
	#endif
	${rad}`);
    s = s.replace(cc, `${cc}
		#if NUM_LIGHT_PROBE_GRIDS > 0
			clearcoatRadiance *= giSky;
		#endif`);
    C.lights_fragment_maps = s; }
  if (BAKE.on) {
    const u = { giLA: { value: BAKE.A }, giLB: { value: BAKE.B }, giLC: { value: BAKE.C } }; Object.assign((THREE.UniformsLib as any).lights, u); for (const k in THREE.ShaderLib) { const q = (THREE.ShaderLib as any)[k].uniforms; if (q?.probesSH) for (const n in u) q[n] = { value: (u as any)[n].value }; }
    C.lightprobes_pars_fragment = 'uniform vec4 giLA[ 96 ]; uniform vec4 giLB[ 96 ]; uniform vec4 giLC[ 96 ];\n' + C.lightprobes_pars_fragment;
    C.lights_fragment_maps = /* glsl */`
#if defined( RE_Direct ) && defined( STANDARD )
	{ vec3 bw = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz, bn = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
	for ( int i = 0; i < 96; i ++ ) { if ( giLB[ i ].w <= 0.0 ) break; vec3 lv = giLA[ i ].xyz - bw; float ld = length( lv ); lv /= max( ld, 1e-3 ); float a = getDistanceAttenuation( ld, giLA[ i ].w, giLB[ i ].w ) * max( dot( bn, lv ), 0.0 ); if ( giLC[ i ].w > - 1.5 ) a *= smoothstep( giLC[ i ].w, giLC[ i ].w + 0.15, dot( - lv, giLC[ i ].xyz ) ); reflectedLight.directDiffuse += giLB[ i ].rgb * a * BRDF_Lambert( material.diffuseColor ); } }
#endif
` + C.lights_fragment_maps;
    C.dithering_fragment += /* glsl */`
{ float z01 = gl_FragCoord.z;
#ifdef USE_REVERSED_DEPTH_BUFFER
	z01 = 1.0 - z01;
#endif
#ifdef GI_BACK
	if ( ! gl_FrontFacing ) z01 += 2.0;
#endif
gl_FragColor.a = z01; }`;
  }
}
installGI();

/** the grid as a scene object: three.js finds it among the lights */
export class GiVolume extends THREE.Light {
  readonly isLightProbeGrid = true; texture: THREE.Data3DTexture; boundingBox = new THREE.Box3(); resolution = new THREE.Vector3(); priority = 0;
  constructor(public grid: GiGrid) {
    super(0xffffff, 1); this.name = 'gi'; (this as { type: string }).type = 'GiVolume'; const { nx, ny, nz } = grid, D = 4 * (ny + 2) + (grid.land ? 1 : 0);
    const t = this.texture = new THREE.Data3DTexture(new Uint16Array(nx * nz * D * 4), nx, nz, D); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
    this.boundingBox.min.set(grid.x0, grid.y0, grid.z0); this.boundingBox.max.set(grid.x1, grid.k, grid.z1); this.resolution.set(nx, grid.land ? -ny : ny, nz);
  }
  /** light: 16 numbers per probe (red, green, blue, visible sky; each x, y, z, average), probes in order x, z, layer */
  fill(v: Float32Array, land?: Float32Array) {
    const { nx, ny, nz } = this.grid, d = this.texture.image.data as Uint16Array, n = nx * nz, H = THREE.DataUtils.toHalfFloat; const cl = (x: number) => H(x > 6e4 ? 6e4 : x < -6e4 ? -6e4 : x);
    for (let b = 0; b < 4; b++) for (let s = 0; s < ny + 2; s++) { const l = Math.min(ny - 1, Math.max(0, s - 1)); let o = (b * (ny + 2) + s) * n * 4, i = l * n * 16 + b * 4; for (let q = 0; q < n; q++, i += 16, o += 4) { d[o] = cl(v[i]); d[o + 1] = cl(v[i + 1]); d[o + 2] = cl(v[i + 2]); d[o + 3] = cl(v[i + 3]); } }
    if (this.grid.land && land) { const o = 4 * (ny + 2) * n * 4; for (let q = 0; q < n; q++) d[o + q * 4] = cl(land[q]); } this.texture.needsUpdate = true;
  }
  /** weighted sum of several bakes for one layer of probes, straight into the texture data */
  mix(sets: Float32Array[], k: number[], l: number) {
    const { nx, ny, nz } = this.grid, d = this.texture.image.data as Uint16Array, n = nx * nz, H = THREE.DataUtils.toHalfFloat, S = sets.length;
    for (let b = 0; b < 4; b++) { let i = l * n * 16 + b * 4, o = (b * (ny + 2) + l + 1) * n * 4; const o0 = o; for (let q = 0; q < n; q++, i += 16, o += 4) for (let e = 0; e < 4; e++) { let x = 0; for (let s = 0; s < S; s++) { const w = b === 3 ? 1 : k[s]; if (w) x += sets[s][i + e] * w; } d[o + e] = H(x); } if (l === 0) d.copyWithin(o0 - n * 4, o0, o); if (l === ny - 1) d.copyWithin(o, o0, o); }
  }
  dispose() { this.texture.dispose(); super.dispose(); }
}

// ---------- file format: Uint32 length of the header, header (json), gzip of the numbers ----------
interface Head { v: 1; grid: GiGrid; sets: string[]; land: boolean }

/** a float kept to about 1.5 %, in two bytes that compress well */
const pack16 = (x: number) => { const h = THREE.DataUtils.toHalfFloat(Math.min(6e4, Math.max(0, x))); return Math.min(0x7bf0, (h + 8) & 0xfff0); };
/** each set: 16 numbers per probe as in fill(). Averages go in as short floats, directions as signed bytes relative to them; both are stored as differences along x, one plane after the other. */
export async function encodeGI(grid: GiGrid, sets: Record<string, Float32Array>, land?: Float32Array) {
  const n = grid.nx * grid.nz * grid.ny, names = Object.keys(sets), out = new Uint8Array(names.length * n * (4 * 2 + 12) + (land ? grid.nx * grid.nz * 2 : 0)); let o = 0;
  for (const s of names) { const v = sets[s]; for (let c = 0; c < 4; c++) { let hi = 0, lo = 0; for (let i = 0; i < n; i++) { const q = pack16(v[i * 16 + c * 4 + 3]); out[o + i] = (q >> 8) - hi; hi = q >> 8; out[o + n + i] = (q & 255) - lo; lo = q & 255; } o += 2 * n; for (let a = 0; a < 3; a++) { let last = 0; for (let i = 0; i < n; i++) { const w = Math.max(1e-6, v[i * 16 + c * 4 + 3]), b = Math.round(Math.max(-1, Math.min(1, v[i * 16 + c * 4 + a] / w)) * 120 / 3) * 3; out[o + i] = b - last; last = b; } o += n; } } }
  if (land) { const dv = new DataView(out.buffer); for (let i = 0; i < land.length; i++) dv.setInt16(o + i * 2, Math.round(land[i] * 50), true); o += land.length * 2; }
  const gz = new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()), h = new TextEncoder().encode(JSON.stringify({ v: 1, grid, sets: names, land: !!land } satisfies Head)); const f = new Uint8Array(4 + h.length + gz.length); new DataView(f.buffer).setUint32(0, h.length, true); f.set(h, 4); f.set(gz, 4 + h.length); return f;
}
export async function decodeGI(buf: ArrayBuffer) {
  const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))) as Head, a = new Uint8Array(await new Response(new Blob([new Uint8Array(buf, 4 + hl)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const g = head.grid, n = g.nx * g.nz * g.ny, sets: Record<string, Float32Array> = {}; let o = 0; const from = THREE.DataUtils.fromHalfFloat;
  for (const s of head.sets) { const v = sets[s] = new Float32Array(n * 16); for (let c = 0; c < 4; c++) { let hi = 0, lo = 0; for (let i = 0; i < n; i++) { hi = (hi + a[o + i]) & 255; lo = (lo + a[o + n + i]) & 255; v[i * 16 + c * 4 + 3] = from(hi << 8 | lo); } o += 2 * n; for (let k = 0; k < 3; k++) { let last = 0; for (let i = 0; i < n; i++) { last = (last + a[o + i]) & 255; v[i * 16 + c * 4 + k] = (last << 24 >> 24) / 120 * v[i * 16 + c * 4 + 3]; } o += n; } } }
  let land: Float32Array | undefined; if (head.land) { const dv = new DataView(a.buffer, a.byteOffset); land = new Float32Array(g.nx * g.nz); for (let i = 0; i < land.length; i++) land[i] = dv.getInt16(o + i * 2, true) / 50; }
  return { grid: g, sets, land };
}

const files = import.meta.glob('../assets/gi/*.bin', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
/** What a stage may put in scene.userData.gi: gain = overall strength; mix = how much of each baked set shines right now (default: all of them). */
export interface GiTuning { /** what remains of the flat fill lights of the stage */ fill?: number; gain?: number; local?: number; sky?: number; mix?: () => Record<string, number> }
/** Loads the light of a stage and puts it in the scene; without a file the stage keeps the plain sky light. */
export async function loadGI(id: string, scene: THREE.Scene, on = true): Promise<GiVolume | null> {
  GI[3] = 0; const url = files[`../assets/gi/${id}.bin`]; if (!url || !on || typeof DecompressionStream === 'undefined') return null;
  try {
    const { grid, sets, land } = await decodeGI(await (await fetch(url)).arrayBuffer()), v = new GiVolume(grid), names = Object.keys(sets), data = names.map(k => sets[k]), tune = (scene.userData.gi ?? {}) as GiTuning, want = () => { const m = tune.mix?.(); return names.map(s => m?.[s] ?? (m ? 0 : 1)); };
    /* only the first set carries the visible sky; the others hold zeros there */
    if (names.length === 1 && !tune.mix) v.fill(data[0], land); else { let has = want(), job: { k: number[]; l: number } | null = null, n = 0; if (land) v.fill(data[0], land); for (let l = 0; l < grid.ny; l++) v.mix(data, has, l); v.texture.needsUpdate = true;
      /** light that changes with the hour is mixed one layer per frame, so nobody notices the work; a jump (behind a fade) is done at once */
      v.userData.refresh = () => { if (job) { v.mix(data, job.k, job.l); if (++job.l === grid.ny) { job = null; v.texture.needsUpdate = true; } return; } if (++n % 12) return; const k = want(), d = Math.max(...k.map((x, i) => Math.abs(x - has[i]))); if (d < 0.015) return; has = k; if (d > 0.5) { for (let l = 0; l < grid.ny; l++) v.mix(data, k, l); v.texture.needsUpdate = true; } else job = { k, l: 0 }; }; }
    GI[0] = tune.gain ?? 1; GI[1] = tune.local ?? 1; GI[2] = tune.sky ?? 1; GI[3] = 1; scene.add(v); /* flat fill lights imitated what the grid now does */ scene.traverse(o => { const l = o as THREE.HemisphereLight; if (l.isHemisphereLight || (o as THREE.AmbientLight).isAmbientLight) l.intensity *= tune.fill ?? 0.25; }); return v;
  } catch (e) { console.warn('GI', e); return null; }
}
