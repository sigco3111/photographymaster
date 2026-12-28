/** EVENT · "Glasshouse": one wedding day in four chapters. Layout in event/plan.ts, light in event/light.ts, places in event/world.ts + glasshouse.ts, cast in event/people.ts. */
import * as THREE from 'three'; import type { StageDef, StageInstance, Subject } from '../core/types';
import { createLights } from './event/light'; import { buildWorld, ground } from './event/world'; import { buildPeople } from './event/people'; import { MISSIONS } from './event/missions'; import { createProgramme } from './event/programme'; import { BOUNDS, inHouse, pathD, STAGE } from './event/plan';

const def: StageDef = {
  id: 'event', title: 'Glasshouse', genre: 'Events', place: '가든 결혼식과 애프터파티', time: '해질녘에서 밤으로', tagline: '한 번뿐입니다. 제자리에 서 있으세요.',
  description: '해질녘 서쪽 잔디밭의 서약, 연못가의 인물 사진, 빅토리아식 유리 온실의 천 개 전구 아래 저녁 식사, 어둠이 내리면 정원의 밴드. 진행자는 순서를 알고 있습니다. 당신의 일은 그 일이 일어나기 전에 알맞은 자리에 서 있는 것입니다.',
  palette: ['#2c3b34', '#e2a0a0', '#fbe6b8'], difficulty: 2, unlockXp: 0, recommendedLenses: ['aurelle-24-70', 'aurelle-85', 'aurelle-70-200', 'velmora-100-macro', 'aurelle-14-24', 'brevik-35'], learn: ['genre-event', 'decisive-moment', 'colour-temperature', 'metering', 'flash', 'shutter-speed', 'macro'], missions: MISSIONS,
  async build(ctx) {
    const L = await createLights(ctx), W = await buildWorld(ctx, L), P = await buildPeople(ctx, W, L), G = createProgramme(ctx, L, W, P);
    const thing = (id: string, label: string, kind: Subject['kind'], tags: string[], interest: number, box: THREE.Box3, o: { face?: THREE.Vector3; far?: number; on?: () => boolean } = {}) => { const c = box.getCenter(new THREE.Vector3()); ctx.addSubject({ id, label, kind, tags, interest, bounds: b => b.copy(box), focus: q => q.copy(o.face ?? c), visible: () => (o.on?.() ?? true) && (!o.far || c.distanceTo(ctx.camera.position) > o.far) }); };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), B = (c: THREE.Vector3, x: number, y = x, z = x) => new THREE.Box3(V(c.x - x, c.y - y, c.z - z), V(c.x + x, c.y + y, c.z + z)); const X = W.boxes;
    thing('house', 'Glasshouse', 'landmark', ['glasshouse', 'architecture', 'landmark'], 0.55, X.house, { face: V(0, 5, -7), far: 17 }); thing('fountain', '분수', 'object', ['fountain', 'water'], 0.35, X.fountain); thing('arch', '꽃 아치', 'object', ['arch', 'flowers', 'decor'], 0.45, X.arch); thing('pond', '연못', 'landmark', ['pond', 'water', 'reflection'], 0.3, X.pond); thing('willow', '늙은 버드나무', 'plant', ['willow', 'tree'], 0.3, X.willow);
    thing('stage', '공연 무대', 'landmark', ['stage', 'landmark'], 0.4, X.stage, { far: 14 }); thing('led', 'LED 스크린', 'sign', ['led-wall', 'stage'], 0.35, X.led, { on: () => G.ch === 'party' }); thing('cake', '웨딩 케이크', 'food', ['cake', 'detail', 'food'], 0.6, X.cake); thing('champagne', '샴페인 탑', 'food', ['champagne', 'detail', 'glass'], 0.55, X.champagne);
    thing('d-rings', '결혼 반지', 'object', ['rings', 'detail', 'macro'], 0.95, B(W.rings, 0.026, 0.013, 0.016)); thing('d-bouquet', '부케', 'plant', ['bouquet', 'flowers', 'detail', 'macro'], 0.8, B(W.bouquetAt, 0.15, 0.13, 0.15));
    // the sun itself, so that a flare in the frame can be recognised
    ctx.addSubject({ id: 'sun', label: '낮은 해', kind: 'landmark', tags: ['sun', 'golden', 'backlit'], interest: 0.2, visible: () => L.mood.sky === 'gold', bounds: b => { b.min.copy(ctx.camera.position).addScaledVector(L.sunDir, 900).subScalar(9); b.max.copy(b.min).addScalar(18); return b; }, focus: o => o.copy(ctx.camera.position).addScaledVector(L.sunDir, 900) });
    const cam = ctx.camera; const view = (name: string, x: number, z: number, yaw: number, pitch = 0, fov?: number) => ({ name, x, z, yaw, pitch, fov });
    const inst: StageInstance & { spots: Record<string, () => THREE.Vector3>; setChapter(n: number): void; chapter: string } = {
      get chapter() { return G.ch; },
      spots: P.at, setChapter: n => G.jump(n), spawn: { x: 0.4, z: 26.5, yaw: 0.02 }, env: { ev100: L.mood.ev, wind: 0.14, wetness: 0, ambience: 'event', reverb: 0.2 }, groundHeight: ground, bounds: BOUNDS,
      surface: (x, z) => inHouse(x, z) ? (Math.abs(x) < 4.1 && z > -25.2 && z < -13 ? 'wood' : 'tile') : x > STAGE.x0 && x < STAGE.x1 && z > STAGE.z0 && z < STAGE.z1 ? 'wood' : pathD(x, z) < 0 ? 'gravel' : 'grass',
      update(dt) { G.update(dt); inst.env.ev100 = L.mood.ev; W.update(dt, cam); P.update(dt); L.update(dt); },
      viewpoints: [view('spawn', 0.4, 26.5, 0.02, 0.04), view('ceremony', -29, 10.3, 1.57, 0.02), view('ceremony-side', -34.5, 15.4, 0.75, 0.02), view('portraits', -18.4, -35.6, 1.3, 0.0), view('pond', -26, -28.8, 0.95, -0.03), view('house-front', 2.6, 3.4, 0.12, 0.2), view('dinner', 1.2, -9.4, 0.06, 0.08), view('dinner-west', 3.6, -17.8, 1.45, 0.04), view('head-table', 1.4, -24.8, 0.4, -0.06), view('details', -3.2, -9.1, 0.25, -0.5), view('party', 23.6, 8.4, -1.57, 0.08), view('party-side', 36.4, 19.6, -0.62, 0.08), view('pit', 38.9, 9.6, -1.1, 0.16), view('sparklers', 0.2, 10.2, 0.0, 0.03), view('east-lawn', 14, 26, -0.9, 0.04)],
      dispose() { P.dispose(); W.dispose(); L.dispose(); } }; return inst;
  } };
export default def;
