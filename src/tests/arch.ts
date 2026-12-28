/** kit test page: ?m=mats[&set=0..n]|street|...  &cam=x,y,z,tx,ty,tz,fov  &night=1 */
import * as THREE from 'three'; import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RenderPipeline } from '../core/pipeline'; import { mat, prewarmMaterials, materialBakeTimes, type MatName } from '../kits/materials'; import { SURF } from '../kits/arch/surfaces';
const q = new URLSearchParams(location.search), mode = q.get('m') ?? 'mats', night = q.get('night') === '1';
const canvas = document.getElementById('gl') as HTMLCanvasElement; const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
const scene = new THREE.Scene(); const LOOK: any = { contrast: 1, saturation: 1, temp: 0, tint: 0, lift: [0, 0, 0], gain: [1, 1, 1], shadowTint: [0, 0, 0], highTint: [0, 0, 0], fade: 0, mono: false, grain: 0, halation: 0 };
const pipe = new RenderPipeline(renderer, { level: 'high', pixelRatio: 1, shadowSize: 4096, ao: q.get('ao') !== '0', density: 1, captureSamples: 8, captureHeight: 1080, realtimeDof: false });
(async () => { if (mode === 'dump') { (window as any).info = (await import('../kits/arch/texgen')).dumpAverages(); return; }
  const t0 = performance.now(); const names = Object.keys(SURF) as MatName[]; let cam = [0, 1.65, 6, 0, 1.65, 0, 40]; let update = (_: number) => {};
  if (mode === 'mats') {
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .55; scene.background = new THREE.Color(.25, .27, .3);
    const sun = new THREE.DirectionalLight(0xfff0dd, 3.2); sun.position.set(-6, 9, 7); scene.add(sun);
    const set = +(q.get('set') ?? 0), sub = q.get('n') ? q.get('n')!.split(',') as MatName[] : names.slice(set * 6, set * 6 + 6); const tb = performance.now(); await prewarmMaterials(sub); console.info('bake', performance.now() - tb);
    const wet = +(q.get('wet') ?? 0), sz = +(q.get('sz') ?? 1.9); sub.forEach((n, i) => { const x = (i % 3 - 1) * (sz + .06), y = (Math.floor(i / 3) - .5) * -(sz + .06); const p = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), mat(n, { proj: 'local', wet })); p.position.set(x, y, 0); scene.add(p); }); cam = [0, 0, 4.2 * sz / 1.9, 0, 0, 0, 54];
  } else { const { archScene } = await import('./arch-scenes'); const r = await archScene(mode, { scene, renderer, night, q, quality: pipe.quality }); cam = r.cam; if (r.update) update = r.update; }
  const c = q.get('cam') ? q.get('cam')!.split(',').map(Number) : cam; pipe.setSize(innerWidth, innerHeight); pipe.setScene(scene); const C = pipe.camera; C.position.set(c[0], c[1], c[2]); C.lookAt(c[3], c[4], c[5]); C.fov = c[6] ?? 40; C.updateProjectionMatrix();
  const optic: any = { active: false, focal: 35, fNumber: 5.6, sensorH: 24, focusDistance: 6, blades: 9, distortion: 0, vignette: 0, ca: 0, swirl: 0, sharp: .5, flare: 0, exposure: +(q.get('exp') ?? 1), noise: 0, look: LOOK, peaking: false, zebra: false, frame: 1, aspect: 1.5 };
  const frame = () => { renderer.info.reset(); update(1 / 60); pipe.render(optic, 1 / 60); }; frame(); (window as any).info = { load: +(performance.now() - t0).toFixed(0), bake: materialBakeTimes }; for (let i = 0; i < 6; i++) frame();
  const gl = renderer.getContext(); const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < 15; i++) { frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } Object.assign((window as any).info, { ms: +((performance.now() - t) / 15).toFixed(1), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }); (window as any).pipe = pipe; const loop = () => { frame(); setTimeout(loop, 200); }; loop();
})().catch(e => console.error(e.stack ?? e));
