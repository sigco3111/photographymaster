/** Pure helpers: what fits, what suits a stage and why, optics maths for the diagrams. */
import type { CameraBody, Lens, Mission, StageId } from '../core/types'; import { CAMERAS } from '../data/cameras'; import { LENSES, lensFits } from '../data/lenses'; import { cropFactor } from '../core/exposure'; import { cardOf } from './stagecards';
export const LENS_CLASS: Record<Lens['cls'], string> = { fisheye: '어안', ultrawide: '초광각', wide: '광각', standard: '표준', portrait: '인물', macro: '접사', tele: '망원', supertele: '초망원', zoom: '줌', 'tilt-shift': '틸트시프트', vintage: '빈티지', fixed: '내장' };
export const BODY_CLASS: Record<CameraBody['cls'], string> = { mirrorless: '미러리스', dslr: 'DSLR', rangefinder: '레인지파인더', 'slr-film': '필름 SLR', tlr: '이안 반사', medium: '중형', compact: '콤팩트', phone: '폰', instant: '즉석', action: '액션' };
export const FORMAT: Record<CameraBody['format'], string> = { phone: '폰 센서', '1inch': '1-inch', mft: '마이크로 포서즈', apsc: 'APS-C', fullframe: '풀프레임', medium: '중형', '6x6': '6×6 필름', instant: '즉석 필름', action: '액션 센서' };
export const FINDER: Record<CameraBody['finder'], string> = { evf: '전자식 뷰파인더', ovf: '광학 뷰파인더', rangefinder: '레인지파인더 창', waist: '웨이스트레벨 파인더', screen: '후면 스크린' };
export const bodyFor = (l: Lens) => CAMERAS.filter(b => lensFits(l, b));
export const focalText = (l: Lens) => l.fMin === l.fMax ? `${l.fMin} mm` : `${l.fMin}–${l.fMax} mm`;
export const apText = (l: Lens) => l.apWide === l.apTele ? `f/${l.apWide}` : `f/${l.apWide}–${l.apTele}`;
export const fov = (f: number, s: number) => 2 * Math.atan(s / 2 / f) * 57.29578;
export function rankLenses(stage: StageId, b: CameraBody) {
  const c = cardOf(stage), crop = cropFactor(b); return LENSES.filter(l => lensFits(l, b)).map(lens => { const a = lens.fMin * crop, z = lens.fMax * crop, [lo, hi] = c.lens.focal; const overlap = Math.max(0, Math.log(Math.min(z, hi) / Math.max(a, lo)) + 0.05) / Math.log(hi / lo); let s = 0; if (lens.bestFor.includes(stage)) s += 3; const k = c.lens.classes.indexOf(lens.cls); if (k >= 0) s += 2 - k * 0.4; s += Math.min(1, overlap) * 2; if (z < lo) s -= Math.log2(lo / z) * 2; if (a > hi) s -= Math.log2(a / hi) * 2; if (['sports', 'street', 'event', 'food'].includes(stage)) s += Math.max(0, 3 - Math.log2(lens.apWide * lens.apWide)) * 0.4; return { lens, s }; }).sort((x, y) => y.s - x.s);
}
export function verdict(stage: StageId, b: CameraBody, l: Lens): { good: boolean; text: string } {
  const c = cardOf(stage), crop = cropFactor(b), a = l.fMin * crop, z = l.fMax * crop, [lo, hi] = c.lens.focal; const seen = crop > 1.15 || crop < 0.87 ? ` On this sensor it frames like ${Math.round(a)}${l.fMax > l.fMin ? `–${Math.round(z)}` : ''} mm.` : '';
  if (z < lo * 0.92) return { good: false, text: `${c.title}의 미션 대부분에 필요한 것보다 짧습니다. 피사체가 작게 보입니다.${seen}` }; if (a > hi * 1.1) return { good: false, text: `${c.title}의 미션 대부분에 필요한 것보다 깁니다. 장면을 다 담기 어렵습니다.${seen}` }; if (['sports', 'street', 'event', 'food'].includes(stage) && l.apWide > 4.2) return { good: false, text: `화각은 맞지만 이 빛에서 f/${l.apWide}은 어둡습니다. ISO가 높아집니다.${seen}` }; return { good: true, text: c.lens.classes.includes(l.cls) ? c.lens.why : `This range 이 장소에 잘 맞습니다:  ${c.title}.${seen}` };
}
export function rankBodies(stage: StageId) { return CAMERAS.map(b => { let s = 0; const card = cardOf(stage); if (stage === 'sports' || stage === 'wildlife') s += b.fps / 5 + b.afSpeed * 3 + (b.af === 'eye-tracking' ? 2 : 0); else if (stage === 'hipster') s += b.film ? 3 : 1; else if (stage === 'nature') s += b.dynamicRange / 4 + b.megapixels / 40; else if (stage === 'street') s += (b.cls === 'rangefinder' || b.cls === 'compact' ? 3 : 0) - b.weight / 900 + b.afSpeed; else s += b.afSpeed * 2 + b.dynamicRange / 8 - b.noise * 0.6; s += rankLenses(stage, b)[0]?.s ?? -5; return { body: b, s, card }; }).sort((x, y) => y.s - x.s); }
/** the Brightness a mission asks for: '밝기 −0.7 ~ -1' in its clearest hint */
export function missionEv(m: Mission) { if (m.recommended?.ev !== undefined) return m.recommended.ev; const q = /Brightness (?:to |about |of )*([+\-−])\s?(\d(?:\.\d)?)(?:\s?(?:to|or)\s?[+\-−]?(\d(?:\.\d)?))?/.exec(m.hints[2] ?? ''); if (!q) return 0; const v = q[3] ? (+q[2] + +q[3]) / 2 : +q[2]; return (q[1] === '+' ? 1 : -1) * Math.round(v * 3) / 3; }
/** What the mounted lens cannot do for a mission, in plain words. */
export function gearGap(m: Mission | null, b: CameraBody, l: Lens): string | null {
  const r = m?.recommended; if (!r) return null; const f = (n: number) => `f/${+n.toFixed(1)}`; void b; if (r.focal && l.fMin > r.focal[1] * 1.03) return `이 렌즈는 ${Math.round(l.fMin)}mm부터입니다. 이 미션은 ${Math.round(r.focal[1])}mm 이하를 원합니다.`; if (r.focal && l.fMax < r.focal[0] * 0.97) return `이 렌즈는 ${Math.round(l.fMax)}mm까지입니다. 이 미션은 ${Math.round(r.focal[0])}mm 이상을 원합니다.`;
  if (r.aperture && Math.min(l.apWide, l.apTele) > r.aperture[1] * 1.05) return `이 렌즈는 최대 ${f(l.apWide)}까지 열립니다. 이 미션은 ${f(r.aperture[1])} 이하를 원합니다.`; return null;
}
/** hyperfocal, near and far limits in metres. CoC = sensor diagonal / 1500 */
export function dof(f: number, N: number, dist: number, b: { sensorW: number; sensorH: number }) { const c = Math.hypot(b.sensorW, b.sensorH) / 1500; const H = (f * f / (N * c) + f) / 1000, F = f / 1000; const near = dist * (H - F) / (H + dist - 2 * F), far = dist >= H ? Infinity : dist * (H - F) / (H - dist); return { near, far, H }; }
