import * as THREE from 'three';
import type { Mission, PhotoMeta, StageInstance, SubjectHit } from '../../core/types';
import { action, all, any, apertureAtLeast, best, blurPx, exposureOk, fmtShutter, frozen, hasTag, macro, sharp, shallow, shutterBetween, when, wide, withTag, type CheckResult } from '../../learn/checks';

type Live = StageInstance & { spots?: Record<string, () => THREE.Vector3> };
const spot = (n: string) => (s: StageInstance) => { const p = (s as Live).spots?.[n]?.(); return p ? p.clone() : null; };
const no = (why: string): CheckResult => ({ ok: false, why }), ok = (why: string): CheckResult => ({ ok: true, why });
const seen = (h: SubjectHit) => h.occlusion < 0.6 && h.inFrame > 0.45;
/** how far the picture is from what the meter suggested, compensation included */
const offset = (m: PhotoMeta) => m.exposureError + m.ev; const st = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
/** light behind the couple: the low sun or the bright pond, and a deliberate plus on the dial */
function backlit(m: PhotoMeta): CheckResult {
  const h = best(m, 'couple'); if (!h) return no('신랑 신부가 화면에 없습니다.'); const sun = m.hits.find(q => q.id === 'sun'), pond = m.hits.find(q => q.id === 'pond' || q.id === 'willow');
  if (!sun && !pond) return no('아직 빛이 두 사람 뒤에 있지 않습니다. 물에서 멀어져 동쪽으로 돌아 해와 연못이 두 사람 뒤에 오게 하세요.');
  const e = offset(m); if (e < 0.25) return no(`노출계가 밝은 하늘을 보고 얼굴을 어둡게 만들었습니다(${st(e)} EV). 밝기를 +1쯤으로 두세요.`); if (e > 2.3) return no(`${st(e)} EV는 저녁을 태워 버립니다. 보통 +1이면 충분합니다.`); return ok('빛이 두 사람을 감싸고 얼굴에는 결이 남았습니다. +1은 이런 때 쓰는 값입니다.');
}
/** any relative who is clearly in the picture at the height of a tear or a laugh */
function peak(m: PhotoMeta): CheckResult { const h = withTag(m, 'reaction').filter(q => q.coverage > 0.05 && q.occlusion < 0.6 && q.inFrame > 0.18 && blurPx(q) < 6 && /tears|laughing/.test(q.action ?? '')).sort((a, b) => b.actionIntensity - a.actionIntensity)[0]; return !h || h.actionIntensity < 0.1 ? no('차분하고 예의 있는 얼굴입니다. 계속 지켜보세요. 눈물은 서약 끝에, 웃음은 축사 농담에 옵니다.') : h.actionIntensity < 0.65 ? no('거의 다 왔습니다. 감정이 아직 차오르는 중이거나 이미 지나갔습니다. 다음엔 반 초만 더 기다리세요.') : ok(h.action === 'happy_tears' ? '그 눈물 한 방울이 단체 사진보다 값집니다.' : '카메라를 위한 미소가 아니라 진짜 웃음입니다.'); }
function wholeRow(m: PhotoMeta): CheckResult {
  const c = withTag(m, 'toast').filter(h => h.kind === 'person' && seen(h) && h.coverage > 0.004); if (c.length < 5) return no(`상석에 여섯 명 중 ${c.length}명이 보입니다. 물러나거나 넓게 잡아 최소 다섯 명의 얼굴이 또렷하게 들어오게 하세요.`);
  const d = c.map(h => h.distance), a = Math.min(...d), z = Math.max(...d); if (z < a * 1.45) return no('테이블을 정면으로 보고 있어 모두 같은 거리에 있습니다. 한쪽 끝으로 가서 테이블을 따라 찍으세요. 깊이가 있는 화면이 됩니다.');
  const s = c.find(h => blurPx(h) > 5.5); return s ? no(`${s.distance.toFixed(1)}m에 있는 ${s.label}이(가) 흐립니다. f/8로 조이고 줄의 3분의 1 지점에 초점을 맞추세요.`) : ok(`${a.toFixed(1)}~${z.toFixed(1)}m까지 모두 선명합니다.`);
}
function drag(m: PhotoMeta): CheckResult {
  const h = best(m, 'dancer'); if (!h) return no('이 화면에는 두 사람이 무대에 없습니다.'); const e = shutterBetween(m, 1 / 30, 1 / 4); if (!e.ok) return e;
  if (m.shakePx > 7) return no(`홀 전체가 번졌습니다. ${fmtShutter(m.shutter)} 동안 손이 흔들렸습니다. 넓게 잡거나 몸을 낮추거나, 1/30초로 시작하세요.`); if (h.motionPx < 1.2) return no('그 순간 두 사람은 가만히 서 있었습니다. 도는 순간에 누르면 드레스가 움직임을 그립니다.');
  return h.motionPx > 60 ? no('완전히 풀렸습니다. 조금 빠른 1/15~1/30초를 쓰세요.') : ok('홀은 선명하고 드레스는 흐릅니다. 왈츠 소리가 들리는 듯합니다.');
}
function spotMeter(m: PhotoMeta): CheckResult { const e = offset(m); return e > -0.45 ? no(`${st(e)} EV에서 카메라가 온통 검은 배경을 평균 내느라 얼굴이 타 버렸습니다. 한 스톱 이상 낮추세요.`) : e < -2.7 ? no(`${st(e)} EV는 얼굴도 잃습니다. -1에서 -1.5면 충분합니다.`) : ok('살색이 맞고 검은색은 검게 남았습니다. 어둠이 아니라 빛에 노출을 맞췄습니다.'); }
function shapes(m: PhotoMeta): CheckResult {
  const c = withTag(m, 'silhouette').filter(h => h.occlusion < 0.7); if (c.length < 2) return no('군중 뒤로 가세요. 당신과 무대 사이에 가장자리부터 가장자리까지 손이 올라가야 합니다.'); if (!m.hits.some(h => h.id === 'stage' && h.inFrame > 0.75 && h.occlusion < 0.7)) return no('무대와 빛줄기가 잘렸습니다. 믹싱 데스크까지 물러나거나 넓게 잡으세요.');
  const e = offset(m); if (e > -0.45) return no(`${st(e)} EV에서도 셔츠와 얼굴이 보입니다. 한두 스톱 낮춰 군중을 형태로 만드세요.`); if (e < -3.2) return no('이제 빛줄기까지 사라졌습니다. 한 스톱이면 충분합니다.'); return ok('검은 손, 타는 빛줄기. 얼굴은 필요 없습니다.');
}
function finale(m: PhotoMeta): CheckResult {
  const c = m.hits.find(h => h.id === 'confetti' && h.inFrame > 0.25), s = m.hits.find(h => h.id === 'sparklers'); if (!c && !s) return no('이 화면엔 색종이도 불꽃도 없습니다. 대포는 큰 후렴에서 터지고, 불꽃은 그 직전 남쪽 문에서 켭니다.');
  const conf = () => all(when(c!.actionIntensity >= 0.5, '색종이에 너무 이르거나 늦었습니다. 터진 뒤 1~3초에 가장 가득합니다.', '색종이가 가장 가득 찼습니다.'), when(m.shutter <= 1 / 235, `${fmtShutter(m.shutter)}에서는 종이가 선으로 늘어납니다. 1/250초 이상이면 공중에 멈춥니다.`, '종잇조각 하나하나가 공중에 멈췄습니다.'), wide(m, 50), exposureOk(m, 1.2)); const exit = () => all(hasTag(m, ['bride', 'groom'], { minCoverage: 0.025, sharp: 6, name: 'couple' }), action(m, 'sparkler_exit', 0.6, ['bride', 'groom']), when(m.shutter >= 1 / 260 && m.shutter <= 1 / 28, m.shutter < 1 / 260 ? `${fmtShutter(m.shutter)}은(는) 불꽃을 점으로 끊습니다. 선을 긋게 하려면 1/60~1/125초.` : `${fmtShutter(m.shutter)}은(는) 걷는 사람에게 너무 느립니다. 1/60초를 써 보세요.`, '불꽃은 짧은 선을 긋고 두 사람은 선명합니다.'), exposureOk(m, 1.2)); return c && s ? any(conf(), exit()) : c ? conf() : exit();
}

export const MISSIONS: Mission[] = [
  { id: 'event-rings', title: '작은 것들', xp: 80, article: 'macro', recommended: { focal: [90, 110], aperture: [5.6, 11], shutter: [1 / 250, 1 / 60] },
    brief: '유리 온실 문 뒤 작은 탁자 위의 물건은 누군가 하나하나 골랐습니다. 결혼반지부터, 반사까지 셀 수 있을 만큼 가까이.',
    hints: ['반지는 다시 이렇게 조용하지 않습니다. 손님이 들어오기 전에 찍으세요.', '남쪽에서 온실로 들어가세요. 꽃다발이 놓인 탁자가 왼쪽에 있습니다. 접사 렌즈라야 충분히 가까이 갑니다. 줌으로는 안 됩니다.', '벨모라 100mm 접사, 탁자 가장자리에 붙어 약 70cm 거리, f/8, 보석에 초점. 숨을 참으세요. 이 거리에서는 떨림이 다 보입니다. 촛불이 모든 것을 주황으로 물들이면 U를 눌러 흰색이 희게 보이게 하세요.'],
    lesson: '가까이서는 심도가 밀리미터로 측정됩니다. 조리개를 조이고 초점 링 대신 몸을 움직이고, 촛불이 배경을 만들게 하세요.', target: spot('m-rings'),
    check: m => all(hasTag(m, 'rings', { inFrame: 0.95, name: '한 쌍의 반지' }), macro(m, 0.14, 'rings'), sharp(m, best(m, 'rings'), 7, '한 쌍의 반지'), exposureOk(m, 1.2)) },
  { id: 'event-kiss', title: '이제 키스해도 좋습니다', xp: 110, article: 'decisive-moment', recommended: { focal: [50, 135], aperture: [2.8, 5.6], shutter: [1 / 2000, 1 / 250] },
    brief: '아치 아래 키스는 2초입니다. 정점에서, 둘 다 선명하게, 앞을 가리는 사람 없이.',
    hints: ['순서를 아세요. 반지 다음에 주례자가 물러납니다. 그 한 걸음이 신호입니다.', '통로에 서서 낮은 해를 아치 뒤에 두고 두 사람을 옆모습으로. 일어나기 전에 초점을 맞추고 카메라를 계속 들고 있으세요.', '통로에서 두 사람과 약 4m, 50~85mm, f/4, 1/500초. 하객들이 일어설 때 하나를 세고 누르세요.'],
    lesson: '결혼식은 다시 해 주지 않습니다. 다음에 무엇이 올지 알고, 30초 먼저 자리를 잡고, 순간이 완성될 때 누르면 됩니다.', target: spot('m-kiss'),
    check: m => all(hasTag(m, 'bride', { minCoverage: 0.05, inFrame: 0.3, name: 'bride' }), hasTag(m, 'groom', { minCoverage: 0.05, inFrame: 0.3, name: 'groom' }), action(m, 'kiss', 0.7, 'couple'), sharp(m, best(m, 'bride'), 5, 'couple'), frozen(m, 1 / 250, 'bride'), exposureOk(m, 1.6)) },
  { id: 'event-reaction', title: '돌아보세요', xp: 110, article: 'consent-ethics', recommended: { focal: [70, 200], aperture: [1.8, 4], shutter: [1 / 1000, 1 / 200] },
    brief: '모두가 두 사람을 봅니다. 돌아보세요. 이야기는 앞줄에도 있습니다. 눈물이나 진짜 웃음을, 배경은 부드럽게 담아 오세요.',
    hints: ['서약이 오가는 동안 두 사람이 아니라 부모의 얼굴을 보세요.', "아치 옆에서 보면 앞줄이 저녁 햇빛을 가득 받습니다. 신부의 어머니는 서약 끝에 눈가를 만집니다. 저녁에는 들러리의 농담이 테이블 전체를 그렇게 만듭니다.", '아치 옆에서 85mm 세로, f/2.8, 1/250초, 그녀의 눈에 초점, 2~4m 거리. 낮은 해는 피부에 강하니 밝기를 -0.7쯤으로. 조용히 그 자리에 있으세요. 사람들은 1분이면 당신을 잊습니다.'],
    lesson: '가족들이 20년 뒤에 보는 것은 반응입니다. 긴 렌즈로 거리를 두고, 당신을 잊을 때까지 기다리고, 눈물을 연출하지 마세요.', target: spot('m-reaction'),
    check: m => all(hasTag(m, 'reaction', { minCoverage: 0.05, facing: 0.2, inFrame: 0.18, sharp: true, name: '가족' }), peak(m), hasTag(m, 'reaction', { minCoverage: 0.05, facing: 0.2, inFrame: 0.18, sharp: true }), shallow(m, 14), exposureOk(m, 1.3)) },
  { id: 'event-backlit', title: '황금의 20분', xp: 130, article: 'backlight', recommended: { focal: [85, 135], aperture: [1.4, 2.8], shutter: [1 / 4000, 1 / 250] },
    brief: '연못가에서 두 사람의 인물 사진. 해를 뒤에 두고, 안거나 웃거나 돌아설 때. 얼굴은 읽히고 배경은 부드럽게.',
    hints: ['노출계는 하늘을 믿습니다. 당신이 두 얼굴을 생각한다는 것을 모릅니다.', '두 사람 동쪽 잔디에 서서 물 건너 서쪽을 보세요. 조리개를 열고 노출을 더하세요.', '85mm, f/1.8, 밝기 +0.7~+1, 약 5m 거리. 걷거나 자세를 바꿀 때가 아니라 안거나 웃거나 기울 때 누르세요.'],
    lesson: '역광은 빛무리와 분리, 분위기를 주고 모든 노출계를 속입니다. 보통 +1스톱이 답입니다. 얼굴을 확인하고 하늘은 포기하세요.', target: spot('m-backlit'),
    check: m => all(hasTag(m, 'couple', { minCoverage: 0.05, sharp: true, name: 'couple' }), action(m, ['embrace', 'laughing', 'twirl', 'almost_a_kiss'], 0.55, 'couple'), backlit(m), shallow(m, 17)) },
  { id: 'event-toast', title: '모두, 잔을 들어', xp: 130, article: 'aperture', recommended: { focal: [24, 40], aperture: [8, 11], shutter: [1 / 125, 1 / 60] },
    brief: '상석의 건배: 여섯 명 중 최소 다섯 명이 잔을 들고, 가장 가까운 얼굴부터 먼 얼굴까지 선명하게.',
    hints: ['화면을 가로질러 한 줄로 선 단체는 팀 사진입니다. 테이블 끝에서 찍으면 깊이가 있는 사진이 됩니다.', '상석 한쪽 끝으로 가서 테이블을 따라 보세요. 깊이에는 조인 조리개가 필요하고, 촛불 때문에 ISO가 올라갑니다. 괜찮습니다.', '동쪽 끝에서 가장 가까운 손님과 2~3m, 24~35mm, f/8, 1/60초, 화이트 밸런스 3800K 근처, 두 번째 사람에 초점. 축사가 끝나면 모두 일어나 약 4초 동안 잔을 듭니다.'],
    lesson: '단체에서는 조리개가 먼저입니다. f/8이면 여섯 명 줄이 다 들어오고, 할머니가 흐린 것보다 노이즈가 낫습니다. 세 장을 찍으세요. 누군가는 꼭 눈을 감습니다.', target: spot('m-toast'),
    check: m => all(action(m, 'toast', 0.6, 'toast'), wholeRow(m), apertureAtLeast(m, 5.6), exposureOk(m, 1.2)) },
  { id: 'event-dance', title: '셔터 끌기', xp: 150, article: 'shutter-speed', recommended: { focal: [24, 40], aperture: [2.8, 8], shutter: [1 / 30, 1 / 8] },
    brief: '돔 아래 첫 춤. 홀과 조명은 또렷하게, 두 사람은 노출 동안 움직이게.',
    hints: ['빠른 셔터는 이 홀을 어두운 상자로 만듭니다. 전구에는 시간이 필요합니다.', '넓게 잡고 댄스 플로어 가장자리에 앉아 셔터 속도를 직접 고르세요.', '셔터 우선, 1/15초, 24~35mm, 몸을 낮추고 전구를 화면에. 화이트 밸런스 3800K 근처면 드레스는 희고 저녁은 푸르게 남습니다. 두 사람이 돌 때 누르세요. 실제 촬영이라면 노출 끝에 작은 플래시를 터뜨려 얼굴을 위에 붙잡아 둘 것입니다.'],
    lesson: '셔터를 끌면 따뜻한 홀이 들어옵니다. 광각과 안정된 자세가 장소를 붙잡고, 춤이 스스로 그려집니다.', target: spot('m-dance'),
    check: m => all(hasTag(m, 'dancer', { minCoverage: 0.025, inFrame: 0.8, name: '춤추는 두 사람' }), action(m, 'first_dance', 0.4, 'dancer'), drag(m), wide(m, 40), exposureOk(m, 1.2)) },
  { id: 'event-singer', title: '얼굴에 노출을', xp: 150, article: 'metering', recommended: { focal: [70, 200], aperture: [2.8, 4], shutter: [1 / 1000, 1 / 200] },
    brief: '나이팅자스의 보컬이 강한 흰 스포트라이트 아래에서 긴 음을 하나 끕니다. 피부색은 맞고, 배경은 검고, 움직임은 멈추고.',
    hints: ['화면 대부분이 밤이라 카메라가 모두를 밝히고 얼굴이 종이처럼 됩니다.', '무대 앞 공간은 열려 있습니다. 배리어 양 끝 어디로든 들어가세요. 피부에 색이 돌아올 때까지 노출을 줄이세요.', '70~135mm, f/2.8, 1/250초, 밝기 -1~-1.3. 노래를 들으세요. 첫 긴 음은 몇 초 뒤에 오고, 후렴마다 하나씩, 조명이 흰 점 하나로 떨어질 때 깁니다.'],
    lesson: '무대 조명은 밝습니다. 어두워 보일 뿐입니다. 빛을 받는 얼굴에 노출을 맞추세요(스팟 측광, 또는 -1~-2스톱). 평균값은 믿지 마세요.', target: spot('m-singer'),
    check: m => all(hasTag(m, 'singer', { minCoverage: 0.05, facing: 0.1, inFrame: 0.2, sharp: true, name: 'singer' }), action(m, 'high_note', 0.65, 'singer'), frozen(m, 1 / 200, 'singer'), spotMeter(m)) },
  { id: 'event-silhouettes', title: '손과 빛줄기', xp: 160, article: 'genre-event', recommended: { focal: [14, 28], aperture: [2.8, 5.6], shutter: [1 / 250, 1 / 60] },
    brief: '여기 있었어야 한다고 말하는 한 장. 군중은 검은 형태로, 빛줄기는 그 위로 펼쳐지게.',
    hints: ['군중에는 빛이 전혀 필요 없습니다. 뒤의 무대가 그 일을 합니다.', '군중 뒤 잔디, 믹싱 데스크 근처에서 가장 넓은 렌즈로 노출을 낮춰 작업하세요.', '16~24mm, f/4, 1/125초, 밝기 -1, 카메라는 수평 또는 살짝 위로. 후렴을 기다리세요. 그때 손이 올라갑니다.'],
    lesson: '실루엣에는 깨끗한 윤곽과 밝은 배경, 그뿐입니다. 빛줄기에 노출을 맞추면 군중이 스스로 그려집니다.', target: spot('m-crowd'),
    check: m => all(wide(m, 28), action(m, 'hands_up', 0.7, 'crowd'), shapes(m), when(m.shutter <= 1 / 48, `${fmtShutter(m.shutter)}은(는) 손을 번지게 합니다. 1/60초 이상을 쓰세요.`, '빛 앞에서 손이 또렷합니다.')) },
  { id: 'event-finale', title: '앨범의 마지막 장', xp: 200, article: 'exposure-triangle', recommended: { focal: [24, 85], aperture: [2.8, 5.6], shutter: [1 / 500, 1 / 60] },
    brief: '앨범에는 끝이 필요합니다. 고르세요. 잔디 위 색종이 터짐, 아니면 불꽃 사이의 두 사람.',
    hints: ['한 번에 둘 다는 안 됩니다. 대포는 48초마다, 불꽃이 켜질 때 터지고, 몇 분의 계획이 2초에 담깁니다.', '색종이는 빠른 셔터와 광각으로 군중 뒤에서. 불꽃은 조금 느린 셔터로 자갈길 정원 쪽에서, 두 사람이 이쪽으로 걸어오게.', '색종이: 24~35mm, f/2.8, 1/250초 이상, 터진 뒤 1~3초. 불꽃: 약 6m 거리, 50mm, f/2.8, 1/125초, 두 사람이 멈춰 중간쯤에서 키스할 때.'],
    lesson: '앨범은 문장입니다. 장소, 세부, 사람, 정점, 끝. 오늘 찍은 것을 보고 어떤 단어가 아직 빠졌는지 물으세요.', target: spot('m-finale'), check: m => finale(m) },
];
