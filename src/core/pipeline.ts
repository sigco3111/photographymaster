/** HDR render pipeline: scene+AO -> (lens DOF) -> bloom -> camera response. Also the multi-sample physical photo capture. */
import * as THREE from 'three';
// @ts-ignore untyped
import { N8AOPass, DepthType } from 'n8ao';
import type { Quality } from './types';
import { DOF_PRE_FRAG, DOF_TILE_FRAG, DOF_GATHER_FRAG, DOF_COMP_FRAG, DOWN_FRAG, UP_FRAG, FINAL_FRAG, STAR_FRAG, FS_VERT, PROBE_FRAG, METER_FRAG, ADD_FRAG, STREAK_VERT, STREAK_FRAG, TAA_FRAG, AO_COMP_FRAG, VOL_FRAG, VOL_BLUR_FRAG, FOG_A, TURN, FOG_B } from './shaders';
import { GRADES, type Grade, type Look } from '../data/looks';

export interface OpticState {
  /** real optics on? (viewfinder) */ active: boolean;
  focal: number; fNumber: number; sensorH: number; focusDistance: number; blades: number;
  distortion: number; vignette: number; ca: number; swirl: number; sharp: number; flare: number;
  /** linear multiplier on scene-referred colour */ exposure: number;
  /** 0..1.5 noise strength */ noise: number;
  look: Look; peaking: boolean; zebra: boolean;
  /** crop ratio: frame height as fraction of the viewport height (viewport shows a surround) */ frame: number; aspect: number;
  /** fisheye: angle at the frame corner (0 = straight lens) and widening of the rendered view */ fish?: number; wide?: number;
  /** white balance gains */ wb?: [number, number, number];
}
export interface CaptureOptions {
  width: number; height: number; samples: number; optic: OpticState; shutter: number;
  /** advance the world; called with shutter/samples */ step: (dt: number) => void;
  /** camera pose for sample i, u in 0..1 through the exposure (pan + shake) */ pose: (u: number, cam: THREE.PerspectiveCamera) => void;
  flash?: number; onProgress?: (u: number) => void; /** time to aim for, ms; fewer moments are rendered on slow computers */ budget?: number; /** false stops the picture (the stage was left) */ alive?: () => boolean;
}
export interface CaptureResult { canvas: HTMLCanvasElement; pixels: Uint8ClampedArray; width: number; height: number }

/** N8AOPass inherits a no-op dispose(), so free its resources by hand */
const freeAO = (ao: any) => { if (!ao) return; for (const k of ['writeTargetInternal', 'readTargetInternal', 'accumulationRenderTarget', 'depthDownsampleTarget', 'bluenoise', 'standardCompositerMaterial', 'neuralCompositerMaterial', 'standardDenoiseMaterial']) ao[k]?.dispose?.(); ao.depthMipAtlas?.releaseTarget?.(); ao.effectShaderQuad?.material?.dispose?.(); ao.accumulationQuad?.material?.dispose?.(); ao.depthDownsampleQuad?.material?.dispose?.(); };
const hdr = (w: number, h: number, o: any = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });

/** every screen-sized resource of one output size. The live view and the photograph each own one, so a capture never touches (or reallocates) the other's. */
class Targets {
  w = 0; h = 0; main!: THREE.WebGLRenderTarget; out!: THREE.WebGLRenderTarget; dofOut: THREE.WebGLRenderTarget | null = null; pre: THREE.WebGLRenderTarget | null = null; tile: THREE.WebGLRenderTarget[] = []; gather: THREE.WebGLRenderTarget | null = null; mips: THREE.WebGLRenderTarget[] = []; acc: THREE.WebGLRenderTarget | null = null; ldr: THREE.WebGLRenderTarget | null = null; ao: any = null; private aoKey = ''; /** the last two antialiased frames of the live view, written in turns */ hist: THREE.WebGLRenderTarget[] = []; /** sun beams, raw and smoothed */ vol: THREE.WebGLRenderTarget[] = []; turn = 0; histOk = false; /** the same frames once more, with the depth of the scene, to draw on top of them */ over: THREE.WebGLRenderTarget[] = [];
  resize(w: number, h: number, msaa: number, q: Quality, cam: THREE.PerspectiveCamera) {
    if (w !== this.w || h !== this.h || this.main?.samples !== msaa) {
      this.freeTargets(); this.w = w; this.h = h; this.main = hdr(w, h, { depthBuffer: true, samples: msaa }); this.main.depthTexture = new THREE.DepthTexture(w, h, cam.reversedDepth ? THREE.FloatType : THREE.UnsignedIntType); this.out = hdr(w, h);
      let mw = w >> 1, mh = h >> 1; for (let i = 0; i < 7 && mh > 6; i++) { this.mips.push(hdr(mw, mh)); mw >>= 1; mh >>= 1; }
    }
    const key = q.ao ? q.level : ''; if (key !== this.aoKey) { freeAO(this.ao); this.ao = null; this.aoKey = key; }
    if (q.ao && !this.ao) {
      const ao = (this.ao = new N8AOPass(new THREE.Scene(), cam, w, h)), c = ao.configuration; ao.autoDetectTransparency = false; c.transparencyAware = false; c.autoRenderBeauty = false; ao.renderToScreen = false;
      /* contact only: corners and hollows are already dark from the baked light (gi.ts) */ c.aoRadius = 0.4; c.distanceFalloff = 0.5; c.intensity = 1.9; c.gammaCorrection = false; c.halfRes = q.level !== 'ultra'; c.screenSpaceRadius = false; c.renderMode = 0; ao.setQualityMode(q.level === 'ultra' ? 'Medium' : 'Performance'); /* one smoothing pass is enough: the noise also averages out over the frames */ c.denoiseIterations = 1; ao.beautyRenderTarget.depthTexture?.dispose(); ao.beautyRenderTarget.dispose();
      /* set up for this kind of depth buffer now: left alone, the pass throws its materials away at the first picture, and the one changed below with them */ if (cam.reversedDepth) { const t = (c.depthBufferType = DepthType.Reverse); ao.configureAOPass(t, false); ao.configureDenoisePass(t, false); ao.configureEffectCompositer(t, false); if (c.halfRes) ao.configureDepthDownsample(); }
      const m = ao.standardCompositerMaterial; m.fragmentShader = AO_COMP_FRAG; m.uniforms.tVol = { value: null }; m.uniforms.vol = { value: 0 }; m.needsUpdate = true;
      /* another noise pattern every frame: the antialiasing (or the exposure of a photo) adds them up to a smooth, exact shade */ Object.defineProperty(ao, 'frame', { get: () => ao.turn ?? 0, set: () => {} });
    }
    if (this.ao) { this.ao.beautyRenderTarget = this.main; if (this.ao.width !== w || this.ao.height !== h) this.ao.setSize(w, h); }
  }
  needDof() { if (this.pre) return; const w = this.w >> 1, h = this.h >> 1; this.pre = new THREE.WebGLRenderTarget(w, h, { count: 3, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); for (const t of this.pre.textures.slice(0, 2)) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; } this.gather = new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.tile = [hdr(Math.ceil(w / 8), Math.ceil(h / 8)), hdr(Math.ceil(w / 8), Math.ceil(h / 8))]; this.dofOut = hdr(this.w, this.h); }
  needVol() { if (!this.vol.length) for (let i = 0; i < 2; i++) this.vol.push(hdr(Math.ceil(this.w / 4), Math.ceil(this.h / 4), { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); return this.vol; }
  needHist(r: THREE.WebGLRenderer) {
    if (this.hist.length) return; this.hist = [hdr(this.w, this.h), hdr(this.w, this.h)]; this.histOk = false; this.over = this.hist.map(h => { const o = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, depthBuffer: true, depthTexture: this.main.depthTexture! }); o.texture.dispose(); o.texture = h.texture; return o; });
    const keep = r.getRenderTarget(); for (const t of [...this.hist, ...this.over]) r.initRenderTarget(t); r.setRenderTarget(keep);
  }
  needPhoto() { if (this.acc) return; this.acc = hdr(this.w, this.h, { type: THREE.FloatType }); this.ldr = new THREE.WebGLRenderTarget(this.w, this.h, { depthBuffer: false }); }
  private freeTargets() { this.main?.depthTexture?.dispose(); for (const t of [this.main, this.out, this.dofOut, this.pre, this.gather, this.acc, this.ldr, ...this.vol, ...this.tile, ...this.mips, ...this.over, ...this.hist]) t?.dispose(); this.hist = []; this.over = []; this.histOk = false; this.mips = []; this.tile = []; this.vol = []; this.dofOut = this.pre = this.gather = this.acc = this.ldr = null; this.w = this.h = 0; }
  dispose() { this.freeTargets(); freeAO(this.ao); this.ao = null; this.aoKey = ''; }
}

/** Whole-pixel steps (3 at most) for the moments of an exposure, in an order that takes the usual screen noise (interleaved gradient noise) evenly through all its phases, so that no dot pattern is left of it. */
const STEPS: [number, number][] = (() => {
  const c = Array.from({ length: 49 }, (_, k) => { const x = k % 7 - 3, y = Math.floor(k / 7) - 3, p = 52.9829189 * (0.06711056 * x + 0.00583715 * y); return { x, y, p: p - Math.floor(p), n: 0 }; });
  return Array.from({ length: 240 }, (_, i) => { const t = (i + 0.5) * 0.6180339887 % 1, d = (q: (typeof c)[0]) => { const a = Math.abs(q.p - t); return Math.min(a, 1 - a) + 0.03 * q.n; }, b = c.reduce((m, q) => d(q) < d(m) ? q : m); b.n++; return [b.x, b.y] as [number, number]; });
})();

export class RenderPipeline {
  scene: THREE.Scene | null = null; camera: THREE.PerspectiveCamera;
  bloomStrength = 0.06; time = 0; /** set to collect GPU timings: called after each named pass */ onPass: ((name: string) => void) | null = null;
  /** async readbacks */ probeDistance = 10; meterLuma = 0.18; private probeUv = new THREE.Vector2(0.5, 0.5); private probing = false; private frame = 0;
  private quad: THREE.Mesh; private fsScene = new THREE.Scene(); private fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private live = new Targets(); private photo = new Targets();
  private rtProbe = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false }); private rtMeter = new THREE.WebGLRenderTarget(16, 16, { type: THREE.FloatType, depthBuffer: false });
  private m: Record<string, THREE.ShaderMaterial>; private w = 1; private h = 1;
  constructor(public renderer: THREE.WebGLRenderer, public quality: Quality) {
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.08, 3000); if (renderer.capabilities.reversedDepthBuffer) { (this.camera as any)._reversedDepth = true; this.camera.updateProjectionMatrix(); }
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.fsScene.add(this.quad); this.fsScene.matrixWorldAutoUpdate = false;
    const mk = (f: string, u: any, extra: any = {}) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    const U = (v: any = null) => ({ value: v }), V2 = () => U(new THREE.Vector2()), G3 = { glslVersion: THREE.GLSL3 }; const coc = () => ({ near: U(0.1), far: U(100), focus: U(5), cocScale: U(0), maxCoc: U(40) });
    this.m = {
      pre: mk(DOF_PRE_FRAG, { tColor: U(), tDepth: U(), res: V2(), ...coc() }, G3), tile: mk(DOF_TILE_FRAG, { tCoc: U(), texel: V2(), dilate: U(0) }),
      gather: mk(DOF_GATHER_FRAG, { tFar: U(), tNear: U(), tCoc: U(), tTile: U(), res: V2(), box: U(new THREE.Vector2(2, 2)), blades: U(0), swirl: U(0), rot: U(0), rings: U(5) }, G3), comp: mk(DOF_COMP_FRAG, { tColor: U(), tDepth: U(), tFar: U(), tNear: U(), texel: V2(), ...coc() }),
      down: mk(DOWN_FRAG, { t: U(), texel: V2(), first: U(0), ex: U(1) }),
      vol: mk(VOL_FRAG, { tDepth: U(), tShadow: U(), inv: U(new THREE.Matrix4()), sm: U([new THREE.Matrix4(), new THREE.Matrix4()]), casc: U([new THREE.Vector4(), new THREE.Vector4()]), eye: U(new THREE.Vector3()), fwd: U(new THREE.Vector3()), sunDir: U(new THREE.Vector3()), beam: U(new THREE.Vector3()), pmFogA: U(FOG_A), pmFogB: U(FOG_B), near: U(0.1), far: U(100), fog: U(0), turn: U(0), reach: U(60) }, G3),
      volBlur: mk(VOL_BLUR_FRAG, { t: U() }),
      taa: mk(TAA_FRAG, { tColor: U(), tHist: U(), tDepth: U(), res: V2(), jit: V2(), reproj: U(new THREE.Matrix4()), near: U(0.1), far: U(100), reset: U(1), still: U(0), follow: U(0), ex: U(1) }, G3),
      up: mk(UP_FRAG, { t: U(), texel: V2(), gain: U(0.7) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true }),
      star: mk(STAR_FRAG, { t: U(), texel: V2(), stage: U(0), exposure: U(1), axes: U(7), span: U(40), rot: U(0.35) }),
      final: mk(FINAL_FRAG, { tStar: U(), star: U(0), wb: U(new THREE.Vector3(1, 1, 1)), tColor: U(), tBloom: U(), tDepth: U(), near: U(0.1), far: U(100), res: V2(), bloom: U(0.06), exposure: U(1), distortion: U(0), vignette: U(0.2), ca: U(0), noise: U(0), time: U(0), flare: U(0), sharp: U(0.5), flip: U(0),
        contrast: U(1), saturation: U(1), temp: U(0), tint: U(0), lift: U(new THREE.Vector3()), gainC: U(new THREE.Vector3(1, 1, 1)), shadowTint: U(new THREE.Vector3()), highTint: U(new THREE.Vector3()), fade: U(0), mono: U(0), grain: U(0), halation: U(0), monoMix: U(new THREE.Vector3(0.3, 0.59, 0.11)),
        peaking: U(0), zebra: U(0), focus: U(5), cocScale: U(0), frame: U(1), aspect: U(1.5), surround: U(0), fish: U(0), gTone: U(new THREE.Vector4(0, 0, 0, 1)), gShadow: U(new THREE.Vector3()), gHigh: U(new THREE.Vector3()), gVib: U(0), gMid: U(0.45), sizes: U(7) }),
      probe: mk(PROBE_FRAG, { tDepth: U(), uvp: U(this.probeUv), near: U(0.1), far: U(100) }),
      meter: mk(METER_FRAG, { t: U() }),
      add: mk(ADD_FRAG, { t: U(), k: U(1), off: U(new THREE.Vector2()) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true }),
    };
  }
  /** the print of the current place (see data/looks.ts). A stage may set scene.userData.grade to an id or to values of its own. */ grade: Grade = GRADES.default;
  private pickGrade(scene: THREE.Scene) { const g = scene.userData.grade ?? scene.userData.stage ?? (globalThis as any).__game?.stageDef?.id; this.grade = typeof g === 'string' ? GRADES[g] ?? GRADES.default : { ...GRADES.default, ...g }; }
  /** rain, sparks and drops cross a pixel in a single frame, which antialiasing over time would wipe out: in the walking view they are drawn after it. Found by their streak length, or marked with userData.late */ private late: THREE.Object3D[] = [];
  private findLate(scene: THREE.Scene) { this.late = []; scene.traverse((x: any) => { const u = x.material?.uniforms; const add = x.material?.blending === THREE.AdditiveBlending; if (x.userData.late || u && x.material.transparent && !x.material.depthWrite && (u.streak && (add || u.dryMin) || u.dt && add || u.spread && u.life && (add || u.glow?.value > 0))) this.late.push(x); }); }
  setScene(scene: THREE.Scene | null) { this.scene = scene; this.late = []; this.live.histOk = false; /* nothing of the last place shines through */ if (scene) { this.findLate(scene); this.pickGrade(scene); if (!scene.fog) scene.fog = new THREE.FogExp2(0x000000, 1e-7); /* the fog chunk carries the AO mask */ this.prepare(scene); this.rebuild(); } else this.photo.dispose(); }
  /** cast shadows from the nearest surface (three's default casts back faces, which leaks light at every contact point) */
  private prepare(scene: THREE.Scene) { scene.traverse((o: any) => { if (o.castShadow && o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.shadowSide === null) m.shadowSide = m.side === THREE.FrontSide ? THREE.FrontSide : THREE.DoubleSide; }); }
  setSize(w: number, h: number) { this.w = Math.floor(w * this.quality.pixelRatio); this.h = Math.floor(h * this.quality.pixelRatio); this.renderer.setPixelRatio(this.quality.pixelRatio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.rebuild(); }
  /** hardware samples per pixel: only what moves by itself needs them, the rest is antialiased over time */ static MSAA: Record<Quality['level'], number> = { low: 0, medium: 2, high: 2, ultra: 4 };
  private rebuild() { if (this.scene && this.w > 1) this.live.resize(this.w, this.h, RenderPipeline.MSAA[this.quality.level], this.quality, this.camera); }
  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, clear = false) { this.quad.material = mat; const r = this.renderer, a = r.autoClear, s = r.shadowMap.autoUpdate; r.setRenderTarget(target); r.autoClear = clear; r.shadowMap.autoUpdate = false; r.render(this.fsScene, this.fsCam); r.autoClear = a; r.shadowMap.autoUpdate = s; }
  /** beams of the sun through trees and between buildings; null where the sun throws no shadow */
  private beams(T: Targets, cam: THREE.PerspectiveCamera): THREE.Texture | null {
    const sun = this.scene!.userData.sun as THREE.DirectionalLight | undefined, sh = sun?.shadow as any, map = sh?.map?.depthTexture, k = this.grade.shafts; if (!sun || !map || !sun.castShadow || !sun.visible || sun.intensity < 0.2 || !sh._cascadeData || k <= 0) return null;
    const u = this.m.vol.uniforms; u.tDepth.value = T.main.depthTexture; u.tShadow.value = map; (u.inv.value as THREE.Matrix4).multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); for (let i = 0; i < 2; i++) { u.sm.value[i].copy(sh.getMatrix(i)); u.casc.value[i].copy(sh._cascadeData[i]); }
    u.eye.value.setFromMatrixPosition(cam.matrixWorld); u.fwd.value.setFromMatrixColumn(cam.matrixWorld, 2).negate(); u.sunDir.value.setFromMatrixPosition(sun.matrixWorld).normalize(); /* with the sun behind the camera nothing of them is seen */ if (u.fwd.value.dot(u.sunDir.value) < -0.5) return null; const f = this.scene!.fog as THREE.FogExp2 | null; u.fog.value = f?.density ?? 0; /* dust scatters white: paler than the sun itself, or a low sun paints the air brown */ const e = k * sun.intensity * 0.0035, w = (sun.color.r * 0.2126 + sun.color.g * 0.7152 + sun.color.b * 0.0722) * 0.45; u.beam.value.set((sun.color.r * 0.55 + w) * e, (sun.color.g * 0.55 + w) * e, (sun.color.b * 0.55 + w) * e); u.near.value = cam.near; u.far.value = cam.far; u.reach.value = Math.min(90, sh._cascadeData[1].y); u.turn.value = this.tick % 16;
    const [a, b] = T.needVol(); this.pass(this.m.vol, a); u.tShadow.value = null; this.m.volBlur.uniforms.t.value = a.texture; this.pass(this.m.volBlur, b); this.onPass?.('beams'); return b.texture;
  }
  /** counts pictures drawn, live or for a photo: moves noise patterns on */ private tick = 0;
  /** renders the scene (+AO); returns colour + depth textures */
  private beauty(T: Targets, cam: THREE.PerspectiveCamera): { color: THREE.Texture; depth: THREE.Texture } {
    const r = this.renderer; this.tick++; TURN[0] = TURN[1] = this.tick % 16 * 5.588238; r.setRenderTarget(T.main); r.render(this.scene!, cam); this.onPass?.('scene'); if (!T.ao) return { color: T.main.texture, depth: T.main.depthTexture! };
    const v = this.beams(T, cam), cu = T.ao.standardCompositerMaterial.uniforms; cu.tVol.value = v; cu.vol.value = v ? 1 : 0; T.ao.turn = this.tick % 16; T.ao.configuration.intensity = 1.9 * this.grade.contact; const s = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; T.ao.camera = cam; T.ao.render(r, T.out, null, 0.016, false); r.shadowMap.autoUpdate = s; this.onPass?.('ao'); return { color: T.out.texture, depth: T.main.depthTexture! };
  }
  /** CoC (in px of a frame of height h) = |1 - focus/depth| * cocScale */
  static cocScale(o: OpticState, h: number) { const f = o.focal / 1000, A = f / o.fNumber, s = Math.max(o.focusDistance, f * 1.5); return ((A * f) / (s - f)) / (o.sensorH / 1000) * h / (o.wide ?? 1); }
  /** each wider ring of the glare is this much weaker than the one inside it */ private static RING = 0.68;
  private bloom(T: Targets, src: THREE.Texture, exposure: number) {
    let t = src, tw = T.w, th = T.h; const mips = T.mips, d = this.m.down.uniforms, u = this.m.up.uniforms; d.ex.value = exposure; u.gain.value = RenderPipeline.RING;
    mips.forEach((mip, i) => { d.t.value = t; d.texel.value.set(1 / tw, 1 / th); d.first.value = i === 0 ? 1 : 0; this.pass(this.m.down, mip); t = mip.texture; tw = mip.width; th = mip.height; });
    for (let i = mips.length - 1; i > 0; i--) { u.t.value = mips[i].texture; u.texel.value.set(1 / mips[i].width, 1 / mips[i].height); this.pass(this.m.up, mips[i - 1]); }
    this.onPass?.('bloom'); return mips[0].texture;
  }
  private setFinal(o: OpticState, color: THREE.Texture, bloom: THREE.Texture, depth: THREE.Texture | null, T: Targets, photo: boolean) {
    const u = this.m.final.uniforms, L = o.look, w = T.w, h = T.h; u.tColor.value = color; u.tBloom.value = bloom; u.tDepth.value = depth; u.near.value = this.camera.near; u.far.value = this.camera.far; u.res.value.set(w, h); u.flip.value = photo ? 1 : 0;
    const G = this.grade; u.gTone.value.set(G.black, G.contrast, G.clarity, G.saturation); u.gVib.value = G.vibrance; u.gMid.value = G.mid; u.sizes.value = T.mips.length; u.gShadow.value.fromArray(G.shadow); u.gHigh.value.fromArray(G.high); u.bloom.value = this.bloomStrength * G.bloom * (1 - RenderPipeline.RING) / (1 - Math.pow(RenderPipeline.RING, T.mips.length)); u.exposure.value = o.exposure; u.distortion.value = o.active ? o.distortion : 0; if (o.active && o.wb) u.wb.value.fromArray(o.wb); else u.wb.value.set(1, 1, 1); u.fish.value = o.active ? o.fish ?? 0 : 0; u.vignette.value = o.active ? o.vignette : 0.18; u.ca.value = o.active ? o.ca : 0.05; u.noise.value = o.noise; u.time.value = this.time; u.flare.value = o.active ? o.flare : 0.2; u.sharp.value = o.active ? o.sharp : 0.5 + Math.max(0, 1 - this.quality.pixelRatio) /* crisper when a slow computer gets fewer pixels */;
    u.contrast.value = L.contrast; u.saturation.value = L.saturation; u.temp.value = L.temp; u.tint.value = L.tint; u.lift.value.fromArray(L.lift); u.gainC.value.fromArray(L.gain); u.shadowTint.value.fromArray(L.shadowTint); u.highTint.value.fromArray(L.highTint); u.fade.value = L.fade; u.mono.value = L.mono ? 1 : 0; u.monoMix.value.fromArray(L.monoMix ?? [0.3, 0.59, 0.11]); u.grain.value = L.grain; u.halation.value = L.halation;
    u.peaking.value = !photo && o.active && o.peaking ? 1 : 0; u.zebra.value = !photo && o.active && o.zebra ? 1 : 0; u.focus.value = o.focusDistance; u.cocScale.value = RenderPipeline.cocScale(o, h * (photo ? 1 : o.frame)); u.frame.value = photo ? 1 : o.frame; u.aspect.value = photo ? w / h : o.aspect; u.surround.value = !photo && o.active ? 1 : 0;
  }
  // ---- temporal antialiasing (live view only)
  private vp = new THREE.Matrix4(); private vpOld = new THREE.Matrix4(); private camOld = { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: 0 }; private calm = 0; private jx = 0; private jy = 0;
  /** looks through another point of the pixel each frame (Halton 2,3) */
  private jitter(cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld(); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const h = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; }, k = this.frame % 8 + 1; this.jx = h(k, 2) - 0.5; this.jy = h(k, 3) - 0.5;
    const e = cam.projectionMatrix.elements; e[8] += this.jx * 2 / this.live.w; e[9] += this.jy * 2 / this.live.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  private steady(cam: THREE.PerspectiveCamera) { const e = cam.projectionMatrix.elements; e[8] -= this.jx * 2 / this.live.w; e[9] -= this.jy * 2 / this.live.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
  private antialias(T: Targets, color: THREE.Texture, depth: THREE.Texture, o: OpticState): THREE.Texture {
    T.needHist(this.renderer); const u = this.m.taa.uniforms, c = this.camera, L = this.camOld, move = L.p.distanceTo(c.position), turn = L.q.angleTo(c.quaternion), zoom = Math.abs(c.fov - L.f); const cut = !T.histOk || move > 1.5 || turn > 0.5 || zoom > 14; this.calm = move < 2e-4 && turn < 2e-5 && zoom < 1e-3 ? Math.min(1, this.calm + 0.12) : 0;
    u.tColor.value = color; u.tDepth.value = depth; u.tHist.value = T.hist[T.turn].texture; u.res.value.set(T.w, T.h); u.jit.value.set(this.jx, this.jy); u.near.value = c.near; u.far.value = c.far; u.reset.value = cut ? 1 : 0; u.still.value = this.calm; u.follow.value = o.active ? 0 : 1; u.ex.value = o.exposure; (u.reproj.value as THREE.Matrix4).copy(this.vp).invert().premultiply(this.vpOld);
    T.turn ^= 1; this.pass(this.m.taa, T.hist[T.turn]); u.tHist.value = null; T.histOk = true; this.vpOld.copy(this.vp); L.p.copy(c.position); L.q.copy(c.quaternion); L.f = c.fov; this.onPass?.('taa'); return T.hist[T.turn].texture;
  }
  private drawOver(T: Targets, list: THREE.Object3D[]) { const r = this.renderer, a = r.autoClear, s = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(T.over[T.turn]); for (const x of list) r.render(x, this.camera); r.autoClear = a; r.shadowMap.autoUpdate = s; }
  /** distant sun shadows only every second frame */ lazyShadows = true;
  setProbe(u: number, v: number) { this.probeUv.set(u, v); }
  render(o: OpticState, dt: number) {
    if (!this.scene || !this.live.w) return; const T = this.live; this.time += dt; this.frame++; const r = this.renderer; this.camera.userData.focusDistance = o.active ? o.focusDistance : undefined; const cs = o.active && this.quality.realtimeDof ? RenderPipeline.cocScale(o, T.h * o.frame) : 0, late = cs > 0.4 ? [] : this.late.filter(x => { for (let p: THREE.Object3D | null = x; p; p = p.parent) if (!p.visible) return false; return true; }); for (const x of late) x.visible = false; this.jitter(this.camera); { const l = this.scene.userData.sun as THREE.DirectionalLight | undefined, sh = l?.shadow as any; if (this.lazyShadows && sh?.plan && l!.visible && l!.castShadow && sh.autoUpdate && r.shadowMap.enabled && r.shadowMap.autoUpdate) sh.plan(this.camera, this.frame); } const { color, depth } = this.beauty(T, this.camera); this.steady(this.camera); let c = color; for (const x of late) x.visible = true;
    if (cs > 0.4) { c = this.dof(T, c, depth, o, cs, this.frame % 8 * 0.131, this.quality.level === 'low' ? 3 : this.quality.level === 'ultra' ? 5 : 4); this.onPass?.('dof'); }
    c = this.antialias(T, c, depth, o); if (late.length) this.drawOver(T, late); const b = this.bloom(T, c, o.exposure); this.setFinal(o, c, b, depth, T, false); this.pass(this.m.final, null, true); this.onPass?.('final');
    if (this.frame % 4 === 0 && !this.probing) {
      this.probing = true; const p = this.m.probe.uniforms; p.tDepth.value = depth; p.near.value = this.camera.near; p.far.value = this.camera.far; this.pass(this.m.probe, this.rtProbe); this.m.meter.uniforms.t.value = T.mips[Math.min(4, T.mips.length - 1)].texture; this.pass(this.m.meter, this.rtMeter);
      const a = new Float32Array(4), g = new Float32Array(16 * 16 * 4);
      Promise.all([r.readRenderTargetPixelsAsync(this.rtProbe, 0, 0, 1, 1, a), r.readRenderTargetPixelsAsync(this.rtMeter, 0, 0, 16, 16, g)]).then(() => {
        this.probeDistance = a[0]; let s = 0, ws = 0; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const w = Math.exp(-((x - 7.5) ** 2 + (y - 7) ** 2) / 30); s += Math.log(Math.max(g[(y * 16 + x) * 4], 1e-4)) * w; ws += w; } this.meterLuma = Math.exp(s / ws);
      }).catch(() => {}).finally(() => { this.probing = false; });
    }
    r.setRenderTarget(null);
  }
  private dof(T: Targets, color: THREE.Texture, depth: THREE.Texture, o: OpticState, cocScale: number, rot: number, rings: number): THREE.Texture {
    T.needDof(); const { pre, gather, comp, tile } = this.m, P = T.pre!, C = this.camera; for (const m of [pre, comp]) { const u = m.uniforms; u.tColor.value = color; u.tDepth.value = depth; u.near.value = C.near; u.far.value = C.far; u.focus.value = o.focusDistance; u.cocScale.value = cocScale; u.maxCoc.value = T.h * 0.06; }
    pre.uniforms.res.value.set(T.w, T.h); this.pass(pre, P); tile.uniforms.tCoc.value = P.textures[2]; tile.uniforms.texel.value.set(1 / P.width, 1 / P.height); tile.uniforms.dilate.value = 0; this.pass(tile, T.tile[0]); tile.uniforms.tCoc.value = T.tile[0].texture; tile.uniforms.texel.value.set(1 / T.tile[0].width, 1 / T.tile[0].height); tile.uniforms.dilate.value = 1; this.pass(tile, T.tile[1]);
    const g = gather.uniforms; g.tFar.value = P.textures[0]; g.tNear.value = P.textures[1]; g.tCoc.value = P.textures[2]; g.tTile.value = T.tile[1].texture; g.res.value.set(P.width, P.height); g.blades.value = o.blades; g.swirl.value = o.swirl; g.rot.value = rot; if (T === this.live) g.box.value.set(o.frame * o.aspect / (T.w / T.h) + 0.02, o.frame + 0.02); else g.box.value.set(2, 2); g.rings.value = rings; this.pass(gather, T.gather!);
    comp.uniforms.tFar.value = T.gather!.textures[0]; comp.uniforms.tNear.value = T.gather!.textures[1]; comp.uniforms.texel.value.set(1 / P.width, 1 / P.height); this.pass(comp, T.dofOut); return T.dofOut!.texture;
  }
  /** finds small opaque glowing meshes, hides those that move and sweeps them from pose to pose */
  private trails() {
    const c: { m: THREE.Mesh; r: number; col: THREE.Color; layers: number; o: THREE.Vector3; p: THREE.Vector3; moving: boolean }[] = []; this.scene!.traverseVisible((x: any) => { const m = x.material; if (!x.isMesh || x.isInstancedMesh || x.isSkinnedMesh || Array.isArray(m) || !m?.emissive) return; const k = Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * m.emissiveIntensity; if (k < 1.5) return; const g = x.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const r = g.boundingSphere.radius * x.matrixWorld.getMaxScaleOnAxis(); if (r > 0.45) return; const o = g.boundingSphere.center as THREE.Vector3; c.push({ m: x, r: r * 0.9, col: m.emissive.clone().multiplyScalar(m.emissiveIntensity), layers: x.layers.mask, o, p: o.clone().applyMatrix4(x.matrixWorld), moving: false }); });
    if (!c.length) return null; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); const mk = (n: string) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(c.length * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; const A = mk('a'), B = mk('b'), C = mk('col');
    const mat = new THREE.ShaderMaterial({ vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG, uniforms: { tDepth: { value: null }, res: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 100 } }, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }); const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; const sc = new THREE.Scene(); sc.add(mesh); const q = new THREE.Vector3(), r = this.renderer;
    const scene = this.scene!; return { detect() { scene.updateMatrixWorld(); for (const e of c) if (q.copy(e.o).applyMatrix4(e.m.matrixWorld).distanceTo(e.p) >= 1e-4) { e.moving = true; e.m.layers.disableAll(); } }, draw(cam: THREE.PerspectiveCamera, depth: THREE.Texture, W: number, H: number, target: THREE.WebGLRenderTarget) { let n = 0; for (const e of c) { q.copy(e.o).applyMatrix4(e.m.matrixWorld); if (!e.moving) { if (q.distanceTo(e.p) < 1e-4) continue; e.moving = true; e.m.layers.disableAll(); } A.setXYZW(n, e.p.x, e.p.y, e.p.z, 1); B.setXYZW(n, q.x, q.y, q.z, e.r); C.setXYZW(n, e.col.r, e.col.g, e.col.b, 1); n++; e.p.copy(q); } if (!n) return; A.needsUpdate = B.needsUpdate = C.needsUpdate = true; g.instanceCount = n; const u = mat.uniforms; u.tDepth.value = depth; u.res.value.set(W, H); u.near.value = cam.near; u.far.value = cam.far; const ac = r.autoClear, s = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(target); r.render(sc, cam); r.autoClear = ac; r.shadowMap.autoUpdate = s; },
      dispose() { for (const e of c) if (e.moving) e.m.layers.mask = e.layers; g.dispose(); mat.dispose(); } };
  }
  /** rays around light sources when the iris is small; only photographs show them, because a viewfinder looks through the open lens */
  private sunstar(o: OpticState, src: THREE.Texture, W: number, H: number) {
    const k = Math.min(1.4, Math.max(0, Math.log2(o.fNumber / 6.7)) / Math.log2(16 / 6.7)); if (k < 0.05 || o.blades < 5) return null; const w = Math.round(W / 4), h = Math.round(H / 4), mk = () => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }), A = mk(), B = mk(), u = this.m.star.uniforms;
    u.t.value = src; u.texel.value.set(1 / W, 1 / H); u.stage.value = 0; u.exposure.value = o.exposure; this.pass(this.m.star, A); u.t.value = A.texture; u.texel.value.set(1 / w, 1 / h); u.stage.value = 1; u.axes.value = Math.min(9, o.blades % 2 ? o.blades : o.blades / 2); u.span.value = Math.min(64, h * 0.17 * (0.5 + 0.5 * k)); this.pass(this.m.star, B);
    u.t.value = null; this.m.final.uniforms.tStar.value = B.texture; this.m.final.uniforms.star.value = 0.035 * k * k; return [A, B];
  }
  /** Physically accumulated photograph: aperture jitter + AA jitter + sun-disc jitter + time across the shutter. */
  /** measured GPU time per rendered megapixel, ms */ costMP = 11; lastSamples = 0;
  /** resolves when the GPU has finished everything sent so far */
  private gpuDone() { const gl = this.renderer.getContext() as WebGL2RenderingContext, f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return new Promise<void>(res => { const t0 = performance.now(), look = () => { if (!f || gl.isContextLost() || gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED || performance.now() - t0 > 4000) { if (f) gl.deleteSync(f); res(); } else setTimeout(look, 2); }; setTimeout(look, 0); }); }
  async capture(opt: CaptureOptions): Promise<CaptureResult | null> {
    const { width: W, height: H, optic: o } = opt; /* long exposures need more moments in time */ const want = opt.shutter > 1 / 30 ? Math.max(opt.samples, Math.min(opt.samples * 5, Math.round(opt.shutter * 220))) : opt.samples; const cost = this.costMP * W * H / 1e6, N = opt.budget ? Math.max(Math.min(want, opt.shutter > 1 / 30 ? 44 : 20), Math.min(want, Math.round(opt.budget / cost))) : want, batch = Math.max(1, Math.round(45 / cost)); this.lastSamples = N; let tb = performance.now(), nb = 0, spent = 0, counted = 0; const r = this.renderer, cam = this.camera, T = this.photo, keepPos = cam.position.clone(), keepQ = cam.quaternion.clone(), keepFov = cam.fov, keepAspect = cam.aspect; const oldFrame = o.frame;
    T.resize(W, H, 0, this.quality, cam); T.needPhoto(); const acc = T.acc!; r.setRenderTarget(acc); const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor(0, 0); r.clear(); r.setClearColor(cc, ca);
    cam.aspect = W / H; cam.fov = 2 * Math.atan(o.sensorH / 2 / o.focal * (o.wide ?? 1)) * 57.29578; cam.userData.focusDistance = o.focusDistance; cam.updateProjectionMatrix();
    const A = o.focal / 1000 / o.fNumber / 2, s = o.focusDistance, halfH = Math.tan(cam.fov * 0.00872665), halfW = halfH * cam.aspect; const right = new THREE.Vector3(), up = new THREE.Vector3();
    const shadowAuto = r.shadowMap.autoUpdate, cs = RenderPipeline.cocScale(o, H), jit = (this.scene?.userData.sun as any)?.shadow?.jitter as THREE.Vector2 | undefined; const moving = opt.shutter > 1 / 125, every = N >= 24 ? Math.ceil(N / 8) : moving ? 4 : N; let shadows = 0;
    const trails = opt.shutter > 1 / 30 ? this.trails() : null; // small moving lamps are drawn as exact swept discs
    let stopped = false; let depth: THREE.Texture | null = null; const rim = Math.round(2 * Math.sqrt(N)), fillR = 0.85 / Math.sqrt(N);
    for (let i = 0; i < N; i++) {
      opt.step(opt.shutter / N); cam.position.copy(keepPos); cam.quaternion.copy(keepQ); opt.pose((i + 0.5) / N, cam); cam.updateMatrixWorld(true); if (i === 0 && trails) trails.detect();
      r.shadowMap.autoUpdate = shadowAuto && i % every === 0; if (r.shadowMap.autoUpdate && jit && N >= 24) { const a = shadows * 2.39996, q = Math.sqrt((shadows + 0.5) / 8); jit.set(Math.cos(a) * q, Math.sin(a) * q); shadows++; }
      // aperture point: golden spiral, shaped by the iris blades when stopped down
      const a = i * 2.39996323, rad = (i >= N - rim ? 1 : Math.sqrt((i + 0.5) / (N - (rim + 1) / 2))) * (1 - fillR); let k = 1; if (o.blades > 4) { const seg = 6.2831853 / o.blades, am = (((a + 0.3) % seg) + seg) % seg; k = Math.cos(seg / 2) / Math.cos(am - seg / 2); }
      const lx = Math.cos(a) * rad * k * A, ly = Math.sin(a) * rad * k * A; right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1); cam.position.addScaledVector(right, lx).addScaledVector(up, ly); cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix(); const e = cam.projectionMatrix.elements; const jx = ((i * 0.7548776662 + 0.5) % 1 - 0.5) * 2.4 / W, jy = ((i * 0.5698402909 + 0.5) % 1 - 0.5) * 2.4 / H; /* whole pixels as well: grain that sticks to the screen (thinned hair and grass, soft shadows) falls elsewhere on the picture each time and adds up to smooth tones */ const [ox, oy] = STEPS[i % STEPS.length]; e[8] += -lx / (s * halfW) + jx + 2 * ox / W; e[9] += -ly / (s * halfH) + jy + 2 * oy / H; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const b = this.beauty(T, cam); depth = b.depth; let c = b.color; trails?.draw(cam, b.depth, W, H, T.ao ? T.out : T.main); const fill = cs * 1.8 / Math.sqrt(N); if (fill > 0.7) c = this.dof(T, c, b.depth, o, fill, i * 1.7, fill > 14 ? 3 : 2);
      this.m.add.uniforms.t.value = c; this.m.add.uniforms.k.value = 1 / N; this.m.add.uniforms.off.value.set(ox, oy); this.pass(this.m.add, acc);
      if (opt.budget && ++nb >= batch) { // let the browser breathe between batches; the first batch may include uploads, so it does not count
        r.setRenderTarget(null); await this.gpuDone(); const n = performance.now(); if (i >= batch) { spent += n - tb; counted += nb; } nb = 0; opt.onProgress?.((i + 1) / N); if (opt.alive && !opt.alive()) { stopped = true; break; } tb = performance.now();
      }
    }
    trails?.dispose(); r.shadowMap.autoUpdate = shadowAuto; jit?.set(0, 0); if (counted) this.costMP += (Math.max(2, Math.min(120, spent / counted / (W * H / 1e6))) - this.costMP) * 0.6;
    const back = () => { o.frame = oldFrame; cam.position.copy(keepPos); cam.quaternion.copy(keepQ); cam.fov = keepFov; cam.aspect = keepAspect; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }; if (stopped) { back(); return null; }
    // final develop (rendered upside down so that the readback is already in canvas order)
    o.frame = 1; const bl = this.bloom(T, acc.texture, o.exposure); this.time += 1.37; this.setFinal(o, acc.texture, bl, depth, T, true); const star = this.sunstar(o, acc.texture, W, H); this.pass(this.m.final, T.ldr, true); star?.forEach(t => t.dispose()); this.m.final.uniforms.star.value = 0; this.m.final.uniforms.tStar.value = null;
    back();
    const buf = new Uint8Array(W * H * 4), done = r.readRenderTargetPixelsAsync(T.ldr!, 0, 0, W, H, buf); r.setRenderTarget(null); await done; const px = new Uint8ClampedArray(buf.buffer);
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; canvas.getContext('2d')!.putImageData(new ImageData(px, W, H), 0, 0);
    return { canvas, pixels: px, width: W, height: H };
  }
}
