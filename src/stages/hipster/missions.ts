/** Nine assignments for a lifestyle magazine: light, colour, styling, film, and the picture between the poses. */
import * as THREE from 'three'; import type { Mission, PhotoMeta, SubjectHit } from '../../core/types';
import { action, all, any, apertureAtMost, best, count, exposureOk, frozen, hasTag, lookIs, negativeSpace, shallow, tele, thirds, when, wide, withTag } from '../../learn/checks';
import { V } from './plan';
const at = (x: number, y: number, z: number) => () => new THREE.Vector3(x, y, z); const FILM = ['amber400', 'meadow160', 'velour50', 'tungsten800', 'press400', 'expired', 'instant']; void V;
/** share of a subject's width that falls on another one's area */
const over = (a: SubjectHit | undefined, b: SubjectHit | undefined) => { if (!a || !b) return 0; const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); return Math.max(0, w) / Math.max(1e-4, a.w); };
/** share of the frame width the wall fills */
const spanX = (h?: SubjectHit) => h ? Math.min(1, h.x + h.w) - Math.max(0, h.x) : 0;
const portraitish = (m: PhotoMeta, t: string, min: number, name: string, facing?: number) => hasTag(m, t, { minCoverage: min, sharp: true, maxOcclusion: .45, inFrame: .22, facing, name });

export const MISSIONS: Mission[] = [
  { id: 'hipster-window', title: '좋은 자리', xp: 120, article: 'hard-soft-light', brief: '엠버 앤 오크 북쪽 창가에 여자가 앉아 있습니다. 창문을 유일한 조명으로 삼아 f/1.8 이하로 인물 사진을 찍으세요.',
    hints: ['로스터리로 들어가 오른쪽으로 도세요. 유리창 옆 첫 테이블, 햇살 바로 밖에 그녀가 있습니다.', '그녀를 지나 벽돌 벽까지 간 뒤 돌아서세요. 이제 창문이 옆에서 그녀를 비추고 카페 전체가 뒤로 녹아듭니다. 빠른 50mm면 머리와 어깨가, 85mm면 얼굴만 담깁니다.', '그녀의 눈높이로 앉아 f/1.8, 눈에 초점, 밝기는 +0.7. 뒤의 거리가 그녀보다 밝습니다. 그녀는 17초쯤마다 한 번씩 고개를 듭니다.'],
    lesson: '직사광이 없는 창문은 큰 소프트박스입니다. 옆빛이 얼굴을 만들고, 유리에 가까이 앉을수록 뒤로 빨리 어두워집니다.', recommended: { focal: [50, 90], aperture: [1.2, 1.8] }, target: at(-10.35, 1.2, 19.4),
    check: m => all(hasTag(m, 'window-portrait', { minCoverage: .1, maxOcclusion: .5, inFrame: .1, sharp: true, name: '창가의 여자' }), apertureAtMost(m, 1.8), when((best(m, 'window-portrait')?.facing ?? -1) > .1, (best(m, 'window-portrait')?.facing ?? -1) > -.5 ? '옆모습만 보입니다. 얼굴이 이쪽으로 돌아올 때까지 돌아가세요.' : '그녀 뒤에 있습니다. 얼굴이 보일 때까지 돌아가세요.', '그녀의 눈이 사진을 이끕니다.'), shallow(m, 16), exposureOk(m, 1)) },
  { id: 'hipster-latte', title: '위에서 곧장', xp: 110, article: 'room-and-crops', brief: '정석 플랫레이: 라테, 노트, 카메라. 컵을 바로 위에서 선명하게, 주변을 꾸며서.',
    hints: ['연출된 테이블은 입구와 창가 자리 사이에 있습니다. 초록 받침을 찾으세요.', '테이블 바로 앞까지 가서 카메라를 최대한 아래로 기울이세요. 조금이라도 비스듬하면 컵이 타원이 됩니다.', '35~50mm를 쓰세요. 컵은 동그랗게, 중앙에서 벗어나게, 노트와 카메라가 화면 안으로 들어오게.'],
    lesson: '바로 위에서는 깊이가 사라지고 테이블이 한 장의 종이가 됩니다. 배치를 하는 것입니다. 형태, 간격, 그리고 되풀이되는 색 한두 가지.', recommended: { focal: [28, 60], aperture: [2.8, 8] }, target: at(-12.4, .95, 23.6),
    check: m => { const h = best(m, 'latte'); return all(hasTag(m, 'latte', { minCoverage: .008, maxCoverage: .3, inFrame: .95, sharp: true, name: 'latte' }), when((h?.facing ?? 0) > .82, '컵이 타원입니다. 옆에서 찍고 있습니다. 더 가까이 가서 바로 아래를 보세요.', '위에서 본 완벽한 원.'), exposureOk(m, 1)); } },
  { id: 'hipster-colour', title: '벽에 어울리는 옷', xp: 130, article: 'genre-hipster', brief: '겨자색 코트를 입은 여자는 큰 벽화 앞이 어울립니다. 벽화를 배경으로 세워 그림이 화면을 채우고 코트가 그 노랑을 받게 하세요.',
    hints: ['레코드 가게를 지나 북쪽으로 가세요. 그린 벽이 왼쪽에 있습니다.', '벽을 정면으로 마주 서서 뒤에 그림 외에 아무것도 없게 하세요. 거리와 하늘은 빼세요.', '약 6m에서 35~60mm. 화면의 10분의 1 정도를 채우면 됩니다. 전신이나 3분의 2.'],
    lesson: '색의 조화는 대부분 덜어내기입니다. 사람과 장소에서 되풀이되는 두세 색은 의도로 보이고, 네 번째 색은 사고로 보입니다.', recommended: { focal: [35, 70], aperture: [2.8, 8] }, target: at(-6.35, 1.5, -23.4),
    check: m => { const p = best(m, 'mural-model'), w = best(m, 'mural'); return all(portraitish(m, 'mural-model', .035, '겨자색 코트의 여자', .1), when(!!w && over(p, w) > .97 && spanX(w) > .93, '아직 배경이 전부 벽화가 아닙니다. 벽을 정면으로 마주하거나 더 가까이 가서 그림이 가장자리까지 채우게 하세요.', '코트와 벽이 같은 팔레트를 씁니다.'), exposureOk(m, 1)); } },
  { id: 'hipster-hair', title: '빛무리', xp: 130, article: 'backlight', brief: '해가 운하 위로 낮게 깔렸습니다. 난간에 기댄 빨간 머리 여자 뒤에 해를 두고, 얼굴을 잃지 않으면서 머리카락을 비추게 하세요.',
    hints: ['She leans on the quay railing, east of the long tables.', '그녀가 당신과 해 사이에 오도록 서세요. 머리카락 둘레의 빛테가 자리를 알려 줍니다.', '카메라는 밝은 배경을 어둡게 하려 합니다. 밝기를 +0.7이나 +1로, f/2.8 이하로 열고, 머리를 넘기는 순간을 기다리세요.'],
    lesson: '역광은 밝은 테두리로 사람을 배경에서 떼어 냅니다. 얼굴은 그늘에 있으니 얼굴에 노출을 맞추고 가장자리가 빛나게 두세요.', recommended: { focal: [70, 135], aperture: [1.2, 2.8] }, target: at(38.7, 1.5, 23),
    check: m => all(portraitish(m, 'hair-light', .06, '빨간 머리 여자', .05), when(!!best(m, 'hair-light')?.tags.includes('backlit'), '해가 그녀 뒤에 있지 않습니다. 머리카락 가장자리가 빛날 때까지 돌아가세요.', '빛이 머리카락을 감쌉니다.'), apertureAtMost(m, 2.8), when(m.exposureError > -.75, '얼굴이 그늘로 가라앉습니다. 밝기를 올려 배경이 밝아지게 하세요.', '얼굴은 아직 읽힙니다.'), when(m.exposureError < 1.7, '이제 너무 밝습니다. 머리카락 빛이 타 버렸습니다. 한 스톱쯤 되돌리세요.')) },
  { id: 'hipster-space', title: '거의 아무것도', xp: 110, article: 'rule-of-thirds', brief: '흰 자전거 하나, 민 벽 하나. 작게 두고 삼분할 지점에 놓고, 나머지는 비워 두세요.',
    hints: ['테라코타 벽은 줄의 북쪽 끝, 벽화를 지난 곳에 있습니다.', '거리 쪽으로 물러나 벽을 정면으로 마주하세요. 자전거 주위에는 회벽뿐이어야 합니다.', '자전거를 화면의 6퍼센트 이하로, 세로 삼분할 선 위에 두세요.'],
    lesson: '여백은 남은 것이 아닙니다. 화면이 비어 있을수록 작은 것 하나가 더 무거워집니다.', recommended: { focal: [24, 50], aperture: [4, 11] }, target: at(-7.6, .7, -43),
    check: m => { const h = best(m, 'wall-fixie'), w = best(m, 'plain-wall'), busy = m.hits.filter(q => (q.kind === 'person' || q.kind === 'vehicle' && q.id !== 'wall-fixie') && q.coverage > .006 && q.occlusion < .6 && q.inFrame > .25); return all(hasTag(m, 'wall-fixie', { minCoverage: .006, inFrame: .98, sharp: true, name: 'bicycle' }), negativeSpace(h, .06), when(spanX(w) > .93, '벽이 화면 안에서 끝납니다. 회벽이 가장자리까지 이어지도록 정면으로 마주하세요.', '주위에는 회벽뿐입니다.'), when(!busy.length, '누군가 당신의 빈 공간으로 걸어 들어왔습니다. 지나갈 때까지 기다리세요.', '주위가 조용합니다.'), thirds(h, .085), exposureOk(m, 1.1)); } },
  { id: 'hipster-hands', title: '손으로 만든', xp: 130, article: 'aperture', brief: '얼굴은 없습니다. 일하는 손으로 화면을 채우세요. 바리스타가 붓는 손, 또는 바이닐 가게에서 레코드 재킷을 만지는 손가락.',
    hints: ['브루 바는 로스터리 가운데에 있습니다. 스태틱 블룸 레코즈에서는 헤드폰을 쓴 여자가 상자에서 레코드를 꺼냅니다.', '85mm 이상이나 접사 렌즈로 손만 담으세요.', '붓기는 14초마다, 레코드는 16초마다 옵니다. 김이 오르거나 손이 멈출 때를 기다렸다가 f/2.8, 1/250초.'],
    lesson: '세부는 \'누군가 이걸 만들었다\'고 말합니다. 손, 하나의 질감, 부드러운 배경. 넓은 사진과 인물 사진을 이야기로 묶는 한 장입니다.', recommended: { focal: [70, 135], aperture: [1.8, 4] }, target: at(-15.6, 1.25, 29),
    check: m => all(hasTag(m, 'hands', { minCoverage: .1, sharp: true, inFrame: .7, maxOcclusion: .6, name: '두 손' }), action(m, ['pour', 'discovery'], .7, 'hands'), shallow(m, 14), exposureOk(m, 1.1)) },
  { id: 'hipster-ollie', title: '발이 땅에서', xp: 160, article: 'decisive-moment', brief: '스케이터가 한 바퀴마다 한 번 상자 위로 뜁니다. 낮게 앉아 점프 꼭대기를 광각이나 어안으로 담으세요.',
    hints: ['콘크리트 슬래브는 플리마켓 너머 북동쪽에 있습니다. 두 콘 사이 상자 위로 점프합니다.', '상자에서 2m쯤, 커브 바깥쪽에 앉으세요. 낮고 넓게 찍으면 작은 점프도 커 보입니다.', '24mm 이하로 1/1000초. 스케이터를 따라가지 말고 상자를 프레임에 두고 기다렸다가, 바퀴가 땅을 떠날 때 누르세요.'],
    lesson: '낮고 넓게 찍으면 보드 아래로 하늘이 들어옵니다. 사진 속 높이는 점프만이 아니라 카메라를 어디에 두는지에서 나옵니다.', recommended: { focal: [12, 24], shutter: [1 / 4000, 1 / 800] }, target: at(21.5, 1, -26.5),
    check: m => all(hasTag(m, 'skater', { minCoverage: .03, inFrame: .8, name: 'skater' }), action(m, 'ollie', .75, 'skater'), wide(m, 24), when(!!best(m, 'skater')?.tags.includes('low-angle'), '점프를 내려다보고 있습니다. 몸을 낮춰 보드가 배경을 향해 올라가게 하세요.', '낮은 각도가 높이를 줍니다.'), frozen(m, 1 / 800, 'skater'), hasTag(m, 'skater', { sharp: 7, name: 'skater' })) },
  { id: 'hipster-film', title: '필름 한 통', xp: 120, article: 'film', brief: '초록 비니를 쓴 사진가가 벽화 옆에서 필름으로 찍습니다. 답례하세요. 카메라를 눈에 댄 그의 인물 사진을, 필름 카메라나 필름 룩으로.',
    hints: ['그는 벽화 앞 거리에서, 운하를 등지고 일합니다.', '필름 바디나 앰버 400, 메도 160 같은 필름 룩을 고르세요. 이 햇빛에서 실제 ISO 400 필름은 셔터가 1/2000초에서 멈추므로 f/5.6 이상이 필요합니다.', '그는 15초마다 카메라를 듭니다. 정면이나 옆으로 가서 카메라와 수염이 보이게 하세요.'],
    lesson: '필름 룩은 셔터를 누르기 전의 색과 대비에 대한 결정이지, 나중의 구제가 아닙니다. 한 이야기에는 한 필름을 골라야 사진들이 함께 어울립니다.', recommended: { focal: [35, 85], aperture: [1.4, 4] }, target: at(-1.9, 1.6, -20.7),
    check: m => all(portraitish(m, 'film-photographer', .06, '비니를 쓴 사진가', -.15), lookIs(m, FILM, '필름 한 종류'), action(m, 'photograph', .7, 'film-photographer'), exposureOk(m, 1.1)) },
  { id: 'hipster-laugh', title: '포즈 사이', xp: 140, article: 'consent-ethics', brief: '친구 넷이 마당의 긴 테이블을 함께 씁니다. 최소 두 명이 카메라를 향한 미소가 아니라 진짜 웃음을 짓는 순간을 담으세요.',
    hints: ['전구가 걸린 마당, 거리에 가장 가까운 테이블.', '3m 안으로 들어가면 그들이 이쪽을 보고 조용해집니다. 뒤에 남아 85mm 이상을 쓰세요.', '이야기꾼이 19초마다 한 번씩 판을 엽니다. 고개가 젖혀질 때 1/250초로 찍으세요.'],
    lesson: '스냅은 거리나 인내가 필요합니다. 자리를 잡고 그들이 당신을 잊게 한 뒤, 나중에 사진이 마음에 드는지 물어보세요.', recommended: { focal: [85, 200], aperture: [2, 5.6], shutter: [1 / 1000, 1 / 200] }, target: at(13, 1.2, 20),
    check: m => { const l = withTag(m, 'laughing').filter(h => h.action === 'laugh' && h.actionIntensity > .7 && h.occlusion < .6 && h.inFrame > .4); return all(count(m, 'laughing', 2, { minCoverage: .012, sharp: 7, inFrame: .4 }), when(l.length >= 2, l.length ? '웃음 하나. 테이블 전체로 퍼질 때까지 기다리세요.' : '아직 진짜 웃음은 없습니다. 이야기꾼을 들으며 준비하세요.', '함께 나눈 진짜 웃음.'), tele(m, 70), exposureOk(m, 1.1)); } },
]; void any;
