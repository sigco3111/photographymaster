/** Dry savanna sward for every distance the near kit blades do not cover: tufts painted blade by blade on cards, thin enough for a 600 mm lens and only a few triangles each. */
import * as THREE from 'three'; import { canvas, cutoutTexture, leafMaterial } from '../../kits/veg/mats'; import { clamp, fbm, h2, lerp, sstep } from '../../kits/veg/noise';
const COLS = 4, CW = 512, CH = 512, TILE = 36;
/** four tufts side by side: arching straw, upright stems with seed heads; painted almost white, coloured in the shader */
let painted: THREE.DataTexture | null = null;
function atlas(): THREE.DataTexture {
  if (painted) return painted; /* kept between visits */
  const { c, g } = canvas(CW * COLS, CH); let s = 0; const R = () => h2(s++, 5, 913);
  for (let k = 0; k < COLS; k++) { g.save(); g.beginPath(); g.rect(k * CW, 0, CW, CH); g.clip(); g.translate(k * CW + CW / 2, CH + 4);
    const stalk = (x0: number, h: number, lean: number, w: number, v: number, seed: boolean) => { const n = 9, X = (t: number) => x0 + lean * t * t, Y = (t: number) => -h * t * (1 - 0.1 * Math.abs(lean) / h * t); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1.05) / n, l = v * lerp(0.6, 1.08, a); g.strokeStyle = `rgb(${clamp(l) * 255 | 0},${clamp(l * 0.95) * 255 | 0},${clamp(l * 0.84) * 255 | 0})`; g.lineWidth = Math.max(1.15, w * (1 - a * 0.75)); g.beginPath(); g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); g.stroke(); }
      if (seed) for (let i = 0; i < 26; i++) { const t = 0.78 + 0.24 * i / 26, sd = i % 2 ? 1 : -1, l = v * (0.85 + R() * 0.35); g.strokeStyle = `rgb(${clamp(l) * 255 | 0},${clamp(l * 0.88) * 255 | 0},${clamp(l * 0.7) * 255 | 0})`; g.lineWidth = 2.1; const x = X(t), y = Y(t), q = (1.05 - t) * 34 + 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + sd * q * (0.4 + R() * 0.4) + lean * 0.02, y - q * (0.5 + R() * 0.5)); g.stroke(); } };
    const spread = CW * 0.3; for (let i = 0; i < 125; i++) { const u = (R() + R() + R()) / 1.5 - 1, h = CH * lerp(0.28, 0.72, R()) * (1 - 0.35 * u * u); stalk(u * spread, h, u * 60 + (R() - 0.5) * 90, 3 + R() * 1.7, 0.5 + R() * 0.42, false); }
    for (let i = 0; i < 17; i++) { const u = (R() + R()) - 1; stalk(u * spread * 0.8, CH * lerp(0.68, 0.93, R()), u * 34 + (R() - 0.5) * 46, 2.3, 0.72 + R() * 0.25, true); } g.restore(); }
  const t = cutoutTexture(c, { cutoff: 0.32 }); t.anisotropy = 8; return (painted = t);
}
export interface SwardOpts { half: [number, number, number, number]; heightAt: (x: number, z: number) => number; mask: (x: number, z: number) => number; /** 1 = high */ density: number; seed?: number }
export function createSward(o: SwardOpts) {
  const [x0, x1, z0, z1] = o.half, group = new THREE.Group(); group.name = 'sward'; group.userData.noReflect = true; const uCam = { value: new THREE.Vector3() }, uK = { value: new THREE.Vector4(1, 0, 0, 0) }, map = atlas();
  // two crossed-free camera-facing panels, bent in the middle: 4 triangles
  const base = new THREE.PlaneGeometry(1, 1, 1, 2); base.translate(0, 0.5, 0); /* far tiles skip the middle row: 2 triangles */ const flat = new THREE.BufferAttribute(new Uint16Array([0, 4, 1, 4, 5, 1]), 1);
  const mat = leafMaterial({ key: 'amboro-sward', map, alphaTest: 0.32, bent: true, taps: 2, roughness: 0.75, transAmount: 1.1, uniforms: { uCam, uK },
    vertPars: /* glsl */`attribute vec4 aP; attribute vec4 aQ; uniform vec3 uCam; uniform vec4 uK; varying vec4 vS; varying vec3 vTint; vec3 sP;`,
    vertNormal: /* glsl */`
      vec3 org=modelMatrix[3].xyz+aP.xyz; float dC=distance(org,uCam), dk=dC/uK.x; float keep=mix(1.,.27,smoothstep(26.,120.,dk)); keep*=mix(1.,.45,smoothstep(120.,210.,dk)); float on=smoothstep(aQ.x-.06,aQ.x,keep)*smoothstep(uK.y,uK.z,dC);
      float r1=aQ.y, wide=aP.w*mix(1.,1.75,smoothstep(26.,120.,dk)); float H=aQ.z*on; vec2 toC=normalize(uCam.xz-org.xz+1e-4); vec3 sd=vec3(-toC.y,0.,toC.x); float an=(r1-.5)*1.1; sd=normalize(sd*cos(an)+vec3(toC.x,0.,toC.y)*sin(an)); if(r1*17.-floor(r1*17.)>.5) sd=-sd;
      float t=position.y; float gu=gust(org.xz); vec2 wv=uWindDir*uWind*(.10+.42*gu)*H+vec2(sin(uTime*2.6+r1*40.),cos(uTime*2.1+r1*23.))*.02*H; sP=aP.xyz+sd*position.x*wide*step(.001,on)+vec3(0.,t*H-.03,0.)+vec3(wv.x,0.,wv.y)*t*t;
      objectNormal=normalize(vec3(0.,1.,0.)+vec3(toC.x,0.,toC.y)*.35+sd*position.x*.5); vS=vec4(t,dC,r1,1.);
      float cell=floor(r1*3.999); vMapUv=vec2((cell+clamp(uv.x,.004,.996))*.25,uv.y); 
      vec3 straw=mix(vec3(.60,.485,.275),vec3(.78,.68,.46),aQ.w); straw=mix(straw,vec3(.45,.36,.21),step(.82,fract(r1*31.))*.75); straw=mix(straw,vec3(.42,.42,.22),step(.9,fract(r1*57.))*.6); float fr=smoothstep(18.,110.,dC), lowT=1.-smoothstep(.2,.55,aQ.z); vTint=mix(straw*(.8+.36*fract(r1*91.)),vec3(.54,.43,.28),max(fr*.62,lowT*.6)); vS.w=1.-max(fr*.62,lowT*.45);`,
    vert: 'transformed=sP;', fragPars: 'varying vec4 vS; varying vec3 vTint;',
    /* the foot sinks into the colour of the ground */ frag: /* glsl */`float ft=smoothstep(0.,.55,vS.x); diffuseColor.rgb*=vTint*mix(vec3(.62,.50,.42),vec3(1.12),ft); gTrans=diffuseColor.rgb*mix(.3,1.2,ft)*vS.w*vec3(1.03,1.,.84);` });
  // the map uv is written in vertNormal, which runs after <uv_vertex>
  const tiles: { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; n: number; x: number; z: number; rank: Float32Array }[] = []; const rho = 3.9 * o.density; let sd = (o.seed ?? 1) * 100;
  for (let tz = z0; tz < z1; tz += TILE) for (let tx = x0; tx < x1; tx += TILE) {
    const L: number[][] = [], N = Math.round(rho * TILE * TILE), cx = tx + TILE / 2, cz = tz + TILE / 2; let lo = 1e9, hi = -1e9;
    for (let i = 0; i < N; i++) { const x = tx + h2(sd, 1, 3) * TILE, z = tz + h2(sd, 2, 3) * TILE, r = h2(sd, 3, 3), r2 = h2(sd, 4, 3), r3 = h2(sd, 5, 3); sd++; const m = o.mask(x, z); if (m < 0.13 || r2 > m * 1.15 + 0.2) continue; const big = clamp(fbm(x * 0.05, z * 0.05, 2, 77) + 0.5), clump = clamp(fbm(x * 0.45, z * 0.45, 2, 31) * 1.6 + 0.5); const y = o.heightAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); const h = lerp(0.2, 0.92, sstep(0.06, 0.9, m)) * lerp(0.62, 1.18, clump * 0.6 + r3 * 0.4); L.push([x - cx, y, z - cz, lerp(0.74, 1.15, r3) * lerp(0.75, 1, m), 0, r, h, clamp(big * 0.75 + h2(sd, 6, 3) * 0.35)]); }
    if (!L.length) continue; const n = L.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4); L.forEach((l, i) => { l[4] = (i + 0.5) / n; A.set(l.slice(0, 4), i * 4); B.set(l.slice(4), i * 4); });
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(base.index); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n; g.boundingBox = new THREE.Box3(new THREE.Vector3(-TILE / 2 - 1, lo - 0.2, -TILE / 2 - 1), new THREE.Vector3(TILE / 2 + 1, hi + 1.4, TILE / 2 + 1)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mat); m.position.set(cx, 0, cz); m.updateMatrix(); m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; m.raycast = () => {}; m.userData.noReflect = true; group.add(m); tiles.push({ m, g, n, x: cx, z: cz, rank: B });
  }
  const keepAt = (d: number) => lerp(1, 0.27, sstep(26, 120, d)) * lerp(1, 0.45, sstep(120, 210, d));
  /** near0..near1: where the kit's modelled blades hand over to the cards */
  return { object: group, update(cam: THREE.Vector3, fov: number, near0: number, near1: number) { const z = clamp(0.6 / Math.tan(fov * 0.00872665), 1, 6); uCam.value.copy(cam); uK.value.set(z, near0, near1, 0); for (const t of tiles) { const dx = Math.max(0, Math.abs(cam.x - t.x) - TILE / 2), dz = Math.max(0, Math.abs(cam.z - t.z) - TILE / 2), d = Math.hypot(dx, dz) / z; t.g.instanceCount = Math.max(1, Math.min(t.n, Math.ceil(t.n * (keepAt(d) + 0.06)))); t.m.visible = d < 260; const ix = d > 14 ? flat : base.index!; if (t.g.index !== ix) t.g.setIndex(ix); } } };
}
