import * as THREE from 'three';
import type { Mission, PhotoMeta, StageInstance, SubjectHit } from '../../core/types';
import { action, all, apertureAtLeast, best, blurPx, count, exposureOk, frozen, hasTag, level, scoreAtLeast, when, type CheckResult } from '../../learn/checks';

type Live = StageInstance & { spots?: Record<string, () => THREE.Vector3> };
const spot = (n: string) => (s: StageInstance) => { const p = (s as Live).spots?.[n]?.(); return p ? p.clone() : null; };
const no = (why: string): CheckResult => ({ ok: false, why }), ok = (why: string): CheckResult => ({ ok: true, why });
const visible = (h: SubjectHit) => h.occlusion < 0.6 && h.inFrame > 0.4;
/** nobody else's head or body directly behind the subject's head */
function cleanBackground(m: PhotoMeta, tag: string): CheckResult {
  const h = best(m, tag); if (!h) return no('연설자가 화면에 없습니다.'); const r = Math.max(h.h * 0.22, 0.03);
  const bad = m.hits.find(o => o.id !== h.id && o.kind === 'person' && o.distance > h.distance - 0.3 && o.occlusion < 0.7 && Math.abs(o.focusX - h.focusX) < r + o.w * 0.35 && Math.abs(o.focusY - h.focusY) < r * 1.6);
  return bad ? no(`연설자 머리 뒤로 다른 머리가 자랍니다. ${bad.label}이(가) 바로 뒤에 있습니다. 돌만 남을 때까지 옆으로 한 걸음 움직이세요.`) : ok('얼굴과 겨루는 것이 없습니다. 발이 하는 일이 그것입니다.');
}
function layered(m: PhotoMeta): CheckResult {
  const c = m.hits.filter(h => visible(h) && h.kind !== 'landmark' && !h.tags.includes('detail') && !h.tags.includes('jet') && h.coverage > 0.0016).sort((a, b) => a.distance - b.distance); let deepest = 1;
  for (const a of c) { if (a.distance > 7 || a.coverage < 0.03) continue; deepest = Math.max(deepest, 1); for (const b of c) { if (b.distance < a.distance * 1.6 || b.distance < a.distance + 2 || Math.abs(b.focusX - a.focusX) < 0.07) continue; deepest = Math.max(deepest, 2);
    for (const d of c) { if (d.distance < b.distance * 1.5 || Math.abs(d.focusX - b.focusX) < 0.05 || Math.abs(d.focusX - a.focusX) < 0.07) continue; const soft = [a, b, d].find(q => blurPx(q) > 7); if (soft) return no(`세 겹인데 ${soft.label}이(가) 너무 흐려 읽히지 않습니다. f/8이나 f/11로 조이고 가운데 겹에 초점을 맞추세요.`); return ok(`${a.label}, ${b.label}, ${d.label}. 세 겹, 한 문장.`); } } }
  return no(c.some(a => a.distance <= 7 && a.coverage >= 0.03) ? `${deepest}겹까지 읽힙니다. 가까운 사람, 가운데 사람, 그리고 멀리서 벌어지는 일이 나란히 있어야 합니다. 겹쳐서는 안 됩니다.` : '전경부터 시작하세요. 한 사람에게 몇 미터 안으로 가서 그 뒤로 나머지 화면을 쌓으세요.');
}
function context(m: PhotoMeta): CheckResult {
  const h = best(m, 'reaction'); if (!h) return no('화면에 반응이 없습니다.'); const o = m.hits.find(q => q.id !== h.id && visible(q) && q.distance > h.distance + 2.5 && q.coverage > 0.002 && blurPx(q) < 22 && (q.kind === 'landmark' || q.kind === 'vehicle' || q.tags.some(t => ['fire', 'protest', 'press', 'police', 'banner'].includes(t))));
  return o ? ok(`뒤의 ${o.label}이(가) 이유를 말해 줍니다.`) : no('좋은 얼굴이지만 어디서든 찍을 수 있는 얼굴입니다. 원인(엔진, 행진, 경찰선, 시청)이 뒤에 오도록 움직이세요.');
}
/** two honest answers: beads of water, or a black shape against the glow (deliberate minus compensation counts as dark) */
function crewAtWork(m: PhotoMeta): CheckResult {
  const back = m.hits.some(h => h.tags.includes('hose') && h.occlusion < 0.6 && h.facing < -0.25); const dark = m.meanLuma < 0.42 && (m.exposureError + m.ev <= -0.9 || m.clippedLow > 0.12);
  if (dark && back) return m.contrast >= 0.1 ? ok('빛무리를 배경으로 깨끗한 검은 형태. 위험이 이야기를 합니다.') : no('어둡지만 형태를 잘라 낼 밝은 것이 없습니다. 불타는 출입구와 헬멧을 일직선에 두세요.');
  return all(when(m.shutter <= 1 / 940, `1/${Math.round(1 / m.shutter)}초에서는 물이 아직 번집니다. 1/1000초 이상으로 올리거나, -2로 낮춰 출입구를 배경으로 실루엣을 만드세요.`, '물방울 하나하나가 공중에 멈췄습니다.'), hasTag(m, 'jet', { inFrame: 0.2, name: 'water jet' }), exposureOk(m, 1.1));
}
const focalBetween = (m: PhotoMeta, a: number, b: number): CheckResult => m.focalEq >= a - 0.6 && m.focalEq <= b + 0.6 ? ok(`${Math.round(m.focalEq)}mm면 장소가 사진에 남습니다.`) : no(`지금 ${Math.round(m.focalEq)}mm 환산입니다. 35mm쯤(${a}~${b})으로 두고 나머지는 발로 맞추세요.`);

export const MISSIONS: Mission[] = [
  { id: 'reporter-wide', title: '여기가 어디인지 말하세요', xp: 70, article: 'genre-reporter', recommended: { focal: [24, 28], aperture: [8, 11], shutter: [1 / 500, 1 / 125] },
    brief: '1면은 넓은 사진으로 시작합니다. 시청 전체와 그 앞의 사람들을 한 화면에 수평으로.',
    hints: ['도입 컷은 \'어디서, 몇 명이\'에 답합니다. 행동을 향해 가지 말고 멀어지세요.', '광장 남쪽 절반, 옅은 돌길 근처에 서세요. 24mm로 두고 파사드 전체를 화면 안에.', '길의 분수 쪽, 계단에서 약 45m: 24mm, f/8, 1/250초 이상, 카메라 수평. 더 가득 찬 장면을 원하면 행진이 광장에 닿을 때까지 기다리세요.'],
    lesson: '에세이는 넓게 시작합니다. 장소, 규모, 빛. 24mm f/8이면 3m부터 무한대까지 거의 다 선명하니 자리만 고르면 됩니다.', target: () => new THREE.Vector3(2, 0, 14),
    check: m => all(hasTag(m, 'city-hall', { inFrame: 0.93, minCoverage: 0.09, name: '시청' }), focalBetween(m, 14, 28).ok ? ok('규모가 보일 만큼 넓습니다.') : no(`${Math.round(m.focalEq)}mm에서는 세부를 설명하고 있습니다. 28mm 이하로 넓히세요.`), count(m, ['protest', 'police', 'press'], 5, { minCoverage: 0.00015, inFrame: 0.8 }), apertureAtLeast(m, 5.6), level(m, 2.5), exposureOk(m, 1)) },
  { id: 'reporter-leader', title: '목소리', xp: 90, article: 'decisive-moment', recommended: { focal: [50, 135], aperture: [2.8, 8], shutter: [1 / 2000, 1 / 250] },
    brief: '행진에는 선두가 있고 그녀에게 확성기가 있습니다. 숨을 고르는 사이가 아니라 외침의 정점에서 잡으세요.',
    hints: ['찍기 전에 들으세요. 외침에는 리듬이 있고 군중이 응답합니다.', '네 번째로 주먹이 올라갈 때마다 그녀는 고개를 젖히고 군중 전체가 외칩니다. 그게 프레임입니다.', '상자 앞 4~7m, 조금 옆에서 70mm, f/5.6, 1/500초. 올라가는 주먹을 세 번 세고, 네 번째가 오를 때 누르세요.'],
    lesson: '정점은 되풀이됩니다. 한 번은 찍지 않고 지켜보며 박자를 익히고, 순간보다 살짝 먼저 누르세요. 손가락은 늘 늦습니다.', target: spot('leader'),
    check: m => all(hasTag(m, 'leader', { minCoverage: 0.06, sharp: true, name: '행진 선두' }), action(m, 'rallying_cry', 0.72, 'leader'), frozen(m, 1 / 250, 'leader'), exposureOk(m, 1)) },
  { id: 'reporter-podium', title: '기록으로', xp: 100, article: 'aperture', recommended: { focal: [70, 200], aperture: [2.8, 5.6], shutter: [1 / 1000, 1 / 250] },
    brief: '시의회 대변인이 계단에서 말합니다. 말에 맞는 손짓과 조용한 배경을 찾으세요.',
    hints: ['연단에 선 사람은 손이 말을 시작하기 전까지 연단 사진입니다.', '보좌관들이 그녀 뒤에 섭니다. 머리 뒤에 돌만 남을 때까지 좌우로 움직인 뒤, 올라가는 손을 기다리세요.', '계단을 올라 취재진 가운데 틈, 약 5m 거리에서 75mm, f/4, 1/500초. 먼저 가장자리를 확인하고 오른손을 보세요. 6초마다 한 번씩 올라옵니다.'],
    lesson: '배경은 순간 전에 발로 고르세요. 그러면 남은 집중은 손과 눈에 쓸 수 있습니다.', target: spot('speaker'),
    check: m => all(hasTag(m, 'speaker', { minCoverage: 0.07, sharp: true, facing: 0.25, name: 'spokesperson' }), action(m, 'speaker_gesture', 0.62, 'speaker'), cleanBackground(m, 'speaker'), frozen(m, 1 / 200, 'speaker')) },
  { id: 'reporter-flower', title: '경찰선에 놓인 꽃 한 송이', xp: 120, article: 'consent-ethics', recommended: { focal: [28, 50], aperture: [4, 8], shutter: [1 / 1000, 1 / 250] },
    brief: '행진 대열의 누군가가 꽃 한 송이를 경찰선으로 가져갑니다. 건네는 순간, 두 얼굴이 모두 화면에 오게 그 자리에 있으세요.',
    hints: ['그 손짓은 2초입니다. 달려가서는 안 되고, 기다려야 합니다.', '바리케이드 사이 틈, 행진 선두 왼쪽을 보세요. 두 사람을 옆에서 마주 봐서 누구도 등을 보이지 않게 서세요.', '틈에서 3~4m 옆, 35~40mm, f/5.6, 1/500초, 경찰관에 초점. 그녀의 팔이 뻗고 그가 아래를 볼 때 찍으세요.'],
    lesson: '부탁하지도, 연출하지도, 다시 해 달라고 하지도 않았습니다. 그래서 이 사진에 값이 있습니다. 뉴스 사진은 발견하는 것이지 연출하는 것이 아닙니다.', target: spot('flower'),
    check: m => all(hasTag(m, 'flower', { minCoverage: 0.04, sharp: true, inFrame: 0.8, name: '꽃을 든 여자' }), hasTag(m, 'flower-officer', { minCoverage: 0.03, sharp: 8, inFrame: 0.7, name: 'officer' }), action(m, 'offering_flower', 0.7), frozen(m, 1 / 250, 'flower')) },
  { id: 'reporter-detail', title: '작은 것', xp: 90, article: 'macro', recommended: { focal: [50, 100], aperture: [2.8, 5.6], shutter: [1 / 1000, 1 / 200] },
    brief: '에세이에는 얼굴 없는 한 장이 필요합니다. 북에 얹힌 손, 노즐을 쥔 장갑, 젖은 장화, 손으로 쓴 팻말. 그것으로 화면을 채우세요.',
    hints: ['얼굴이 충분히 말했을 때는 세부가 감정을 나릅니다. 아래를 보고, 손을 보세요.', '가까이 가서 나머지는 빼세요. 북, 마이크, 확성기, 손수 만든 팻말, 호스 노즐 모두 좋습니다.', '1.5~2.5m 거리에서 70mm, f/4, 1/500초. 초점을 손에 두고 화면의 8분의 1 이상을 채우세요.'],
    lesson: '넓게, 중간, 가깝게, 세부. 세부는 문장의 쉼표입니다. 읽는 사람이 숨을 고르고, 기억에 남는 것도 세부입니다.', target: spot('drum0'),
    check: m => all(hasTag(m, 'detail', { minCoverage: 0.12, inFrame: 0.7, sharp: true, name: 'detail' }), when(!m.hits.some(h => h.kind === 'person' && visible(h) && h.inFrame > 0.85 && h.coverage > 0.05), '아직 사람 전체가 보입니다. 세부만 남을 때까지 더 가까이 가세요.', '중요한 것만 화면에 있습니다.'), exposureOk(m, 1)) },
  { id: 'reporter-fire', title: '태너 가, 현장 화재', xp: 140, article: 'shutter-speed', recommended: { focal: [50, 135], aperture: [2.8, 8], shutter: [1 / 4000, 1 / 1000] },
    brief: '소방대의 작업을 보여 주는 두 가지 방법 중 하나를 고르세요. 1/1000초 이상으로 물을 방울로 멈추거나, 불빛에 노출을 맞춰 소방관을 검게 남기세요.',
    hints: ['노출계는 평균을 냅니다. 불과 물 모두 그것을 무시하라고 요구합니다.', '방울은 빠른 셔터와 물줄기 뒤의 어두운 배경이 필요합니다. 실루엣은 소방관을 불타는 출입구와 일직선에 두고 -2로 낮추세요.', '방울: 1/2000초, 70mm, 큰 출입구에 가장 가까운 대원에서 6m 옆, 물줄기와 노즐을 모두 화면에. 실루엣: 그 대원 뒤 먼 쪽 보도에서 55mm, 헬멧에 초점, 밝기 -2.'],
    lesson: '셔터 속도가 물이 무엇인지 정합니다. 1/2000초는 유리 방울, 1/60초는 밧줄. 노출은 사진이 누구에 관한 것인지 정합니다. 사람인지, 그 뒤의 위험인지.', target: spot('ffB'),
    check: m => all(hasTag(m, 'hose', { minCoverage: 0.05, sharp: 7, name: 'firefighter' }), crewAtWork(m)) },
  { id: 'reporter-reaction', title: '사람들에게 남긴 것', xp: 150, article: 'focal-length', recommended: { focal: [28, 40], aperture: [4, 8], shutter: [1 / 1000, 1 / 200] },
    brief: '돌아서세요. 이 하루를 겪고 있는 사람을 35mm쯤으로, 느껴질 만큼 가깝고 원인이 뒤에 보일 만큼 넓게.',
    hints: ['사건은 앞에 있는 만큼 자주 뒤에도 있습니다. 보는 사람들을 보세요.', '담요를 쓴 이웃, 오랜 친구 둘, 아버지 어깨에 올라간 아이. 35mm라면 2~3m 안에 있어야 합니다.', '35mm, f/5.6, 1/250초, 2~3m 거리. 겨자색 담요를 쓴 남자 뒤에 거리 전체가 있습니다. 그를 오른쪽 삼분할에, 나머지 화면에 소방차나 군중을 두세요.'],
    lesson: '35mm 인물 사진은 친구가 서 있을 자리에 서게 합니다. 보이게, 천천히, 누군가 손을 젓으면 카메라를 내리세요. 나중에 이름을 물으세요. 캡션에는 누가, 무엇을, 어디서, 언제가 필요합니다.', target: spot('resident2'),
    check: m => all(hasTag(m, 'reaction', { minCoverage: 0.06, maxCoverage: 0.55, inFrame: 0.3 /* head and shoulders are a portrait, too */, sharp: true, name: 'person' }), focalBetween(m, 28, 40), hasTag(m, 'reaction', { minCoverage: 0.06, inFrame: 0.3, sharp: true, facing: 0.3, name: 'person' }), context(m)) },
  { id: 'reporter-rescue', title: '무사히', xp: 170, article: 'decisive-moment', recommended: { focal: [50, 135], aperture: [2.8, 5.6], shutter: [1 / 2000, 1 / 500] },
    brief: '소방관이 누군가의 고양이를 데리러 다시 들어갑니다. 구조를 찍거나, 고양이가 주인 품에 떨어지는 순간을 찍으세요.',
    hints: ['재난에는 출입구가 있습니다. 사람들이 어디로 나오는지 파악하고 먼저 그곳에 있으세요.', '그는 작업장을 마주 보고 왼쪽 작은 문을 쓰고, 빨간 담요를 쓴 여자에게 건너갑니다. 그의 길을 막지 마세요.', '구급차 쪽, 문과 빨간 담요 사이 선에서 5~8m 옆, 85mm, f/4, 1/500초, AF-C로 기다리세요. 건네는 순간이 정점입니다.'],
    lesson: '예측이 반사보다 낫습니다. 출구를 알고, 아무 일 없을 때 노출을 정해 두고, 대원을 위한 길을 비워 두세요. 방해해서 얻는 사진은 없습니다.', target: spot('rescue'),
    check: m => all(hasTag(m, 'cat', { inFrame: 0.8, maxOcclusion: 0.7, name: 'cat' }), action(m, ['cat_rescue', 'reunion'], 0.75), hasTag(m, ['rescuer', 'owner'], { minCoverage: 0.05, sharp: 6, facing: -0.4, minDistance: 1.6, name: 'rescuer' }), frozen(m, 1 / 320, ['rescuer', 'owner'] as unknown as string)) },
  { id: 'reporter-layers', title: '세 가지 이야기, 한 화면', xp: 200, article: 'lines-and-layers', recommended: { focal: [24, 40], aperture: [8, 13], shutter: [1 / 500, 1 / 160] },
    brief: '가장 어렵습니다. 가까이, 중간, 멀리. 세 거리에 세 피사체가 모두 읽히고, 아무도 아무도 가리지 않게.',
    hints: ['깊이가 있는 무대를 찾아 한 사람을 가까이 두고, 나머지가 제자리에 들어오길 기다리세요.', 'f/8이나 f/11로 조이고 중간 거리에 초점을 맞추세요. 머리가 겹치지 않을 때까지 반 걸음씩 움직이세요.', '경찰선을 시도해 보세요. 3m의 경찰관, 뒤의 행진 선두, 그 너머의 분수나 현수막. 28mm, f/11, 1/250초, 6m 근처에 초점.'],
    lesson: '겹은 읽는 사람을 거니는 길로 이끕니다. 요령은 분리입니다. 머리마다 조용한 바탕, 모두를 위한 충분한 심도. 모든 사진에 정직한 캡션을 붙여 보관하고 선택은 데스크에 맡기세요. 자르고 색을 다듬되, 더하거나 빼지는 마세요.', target: () => new THREE.Vector3(-1.8, 0, -15.5),
    check: (m, s) => all(layered(m), apertureAtLeast(m, 5.6), level(m, 4), scoreAtLeast(s, 50)) },
];
