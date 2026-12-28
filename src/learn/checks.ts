/**
 * Mission check helpers. Every helper returns a CheckResult; combine them with all()/any():
 *
 *   check: m => all(
 *     hasTag(m, 'striker', { minCoverage: 0.06, sharp: true }),   // finds the best matching hit
 *     action(m, 'kick', 0.7),                                     // near the peak of 동작
 *     frozen(m, 1 / 800),
 *   )
 *   check: m => all(hasTag(m, 'cyclist', { sharp: true }), panning(m))
 *   check: m => all(hasTag(m, 'waterfall'), longExposure(m, 0.5))
 *   check: m => { const h = best(m, 'chef'); return all(hasTag(m, 'chef'), thirds(h), tele(m)); }
 *   check: (m, s) => all(silhouette(m, 'giraffe'), scoreAtLeast(s, 60))
 *
 * all() returns the FIRST unmet condition as `why`, so list conditions in the order you want to teach them:
 * subject first, then technique, then composition. On success `why` joins up to two praises.
 * `kind`-only checks: pass `kind:person` style tags ('kind:animal') to match SubjectHit.kind.
 */
import type { PhotoMeta, PhotoScore, SubjectHit } from '../core/types';
import { cameraById } from '../data/cameras'; import { LENSES } from '../data/lenses'; import { APERTURES, SHUTTERS, snap, widest } from '../core/exposure';
/** numbers as they stand on the camera */ export const fNo = (n: number) => { const s = snap(APERTURES, n); return `f/${s >= 10 ? Math.round(s) : +s.toFixed(1)}`; };
const mm = (m: PhotoMeta) => { const l = LENSES.find(q => q.id === m.lensId), k = m.focalEq / m.focal; return l ? { lo: l.fMin * k, hi: l.fMax * k } : { lo: 0, hi: 1e4 }; };
export interface CheckResult { ok: boolean; why: string; /** every single condition, for the tick list */ parts?: Tick[] }
export interface Tick { ok: boolean; why: string }
export type Tag = string | string[];
/** optional extra fields core may provide; everything degrades gracefully without them */
export type MetaX = PhotoMeta & { /** how far the static background moved during the exposure, px on a 1000px-high frame */ panPx?: number; flash?: boolean };
export type HitX = SubjectHit & { /** where it faces in the frame: -1 left .. 1 right */ lookX?: number };
export interface TagOpts {
  /** share of the frame area, 0..1 */ minCoverage?: number; maxCoverage?: number;
  /** default 0.6 */ maxOcclusion?: number;
  /** true = clearly sharp, or a number = max blur in px on a 1000px-high frame */ sharp?: boolean | number;
  /** minimum share of the subject inside the frame, default 0.5 */ inFrame?: number;
  /** minimum facing (1 = looking into the lens) */ facing?: number; minDistance?: number; maxDistance?: number;
  /** friendly name for messages, default the hit's label or the tag */ name?: string;
}
/** shutter speed in words: '1/250 s', '2 s' */ export const fmtShutter = (t: number) => t >= 0.3 ? `${+t.toFixed(1)} s` : `1/${Math.round(1 / snap(SHUTTERS, t))} s`;
const VERB: Record<string, string> = { is: 'are', was: 'were', has: 'have', does: 'do' };
/** subjects that come in the plural: "paper lanterns", "daisies by the path" */
export const plural = (n: string) => { const w = n.split(/,| (?:by|on|in|at|from|with|under|of|over|across|reading|plating)\b/)[0].trim(); return /s$/.test(w) && !/(ss|us|is|’s|'s)$/.test(w); };
/** a subject's label as it reads after "the" */
export const noun = (label: string) => { if (/^[A-Z][a-z’']+ [A-Z][a-z]+ [a-z]/.test(label) || /^(The )?[A-Z][a-z’']+( [A-Z][a-z’']+)+$/.test(label)) return label.replace(/^The /, ''); /* a name of its own keeps its capitals */ const l = label.toLowerCase(), t = /, the (.+)$/.exec(l); return t ? t[1] : l === 'waiting for the bus' ? '버스 정류장에 있는 사람' : l.replace(/^the /, ''); };
/** actions named by a verb */
export const nounOf = (a: string) => ({ celebrate: 'celebration', photograph: 'shot', present: 'presentation', laugh: 'laugh', '날아오르다': '날아오르다', '빛 속으로 들어서다': '빛 속으로 들어서다' } as Record<string, string>)[a] ?? a;
/** repairs sentences put together from labels: "the the falls is" becomes "the falls are" */
export const agree = (t: string) => t.replace(/\b(the) the\b/gi, '$1').replace(/\b(the )([a-z’' -]+?) (is|was|has|does|covers|sits|owns|reads|stares|looks|deserves|floats|fills|stands)\b/gi, (all, the: string, n: string, v: string) => plural(n.toLowerCase()) ? `${the}${n} ${VERB[v] ?? v.slice(0, -1)}` : all);
const ok = (why: string): CheckResult => ({ ok: true, why: agree(why) }); const no = (why: string): CheckResult => ({ ok: false, why: agree(why) });
const list = (t: Tag) => Array.isArray(t) ? t : [t];
const nice = (t: Tag) => list(t)[0].replace(/^kind:/, '').replace(/[-_]/g, ' ');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pct = (v: number) => v < 0.1 ? `${(v * 100).toFixed(1)}%` : `${Math.round(v * 100)}%`;
export const matches = (h: SubjectHit, t: Tag) => list(t).some(x => x.startsWith('kind:') ? h.kind === x.slice(5) : h.tags.includes(x) || h.id === x);
/** all hits carrying ANY of the tags, best first */
export const withTag = (m: PhotoMeta, t: Tag) => m.hits.filter(h => matches(h, t)).sort((a, b) => rank(b) - rank(a));
const rank = (h: SubjectHit) => Math.sqrt(h.coverage) * (1 - h.occlusion) * h.inFrame / (1 + blurPx(h) / 12);
export const best = (m: PhotoMeta, t: Tag): SubjectHit | undefined => withTag(m, t)[0];

// ---------- optics ----------
const EPS = 1e-6;
/** out-of-focus + own motion blur of one subject (px on a 1000px-high frame); camera shake is meta.shakePx */
export const blurPx = (h: SubjectHit) => Math.hypot(Math.max(0, h.cocPx - 0.6), h.motionPx);
export function sensorHeight(m: PhotoMeta) { const b = cameraById(m.bodyId); return b ? (m.h > m.w ? b.sensorW : b.sensorH) : m.h > m.w ? 36 : 24; }
/** blur of an infinitely distant background, px on a 1000px-high frame */
export function backgroundBlurPx(m: PhotoMeta) { const F = m.focal; const s = Math.max(F * 1.05, m.focusDistance * 1000); return (F / m.aperture) * F / (s - F) / sensorHeight(m) * 1000; }
/** depth of field in metres, for a 1.5 px circle of confusion */
export function depthOfField(m: PhotoMeta): { near: number; far: number; hyperfocal: number } {
  const F = m.focal, c = 0.0015 * sensorHeight(m), H = F * F / (m.aperture * c) + F, s = Math.max(F * 1.05, m.focusDistance * 1000);
  return { near: s * (H - F) / (H + s - 2 * F) / 1000, far: s >= H ? Infinity : s * (H - F) / (H - s) / 1000, hyperfocal: H / 1000 };
}
/** how far the subject may smear and still read as sharp in a swing: a hand never matches the speed exactly */
export const panSlack = (sweep = 0) => Math.max(9, Math.min(20, sweep * 0.2));
export const STILL = '카메라가 따라 돌지 않아 배경이 멈춰 있었습니다. Shift를 눌러 고정하면 화면이 스스로 따라 돌고 누르기만 하면 됩니다. 아니면 셔터까지 계속 따라 돌리세요.';
/**
 * Estimated background sweep while the subject stayed sharp. Uses meta.panPx when core provides it, otherwise infers it from
 * other subjects streaking, or from a fast action that stayed sharp at a slow shutter.
 */
export function panSweep(m: PhotoMeta, h: SubjectHit | undefined): number {
  if (!h || m.shutter < 1 / 400 || m.shutter > 1) return 0; const p = (m as MetaX).panPx; if (blurPx({ ...h, cocPx: 0 }) > panSlack(p)) return 0;
  if (p != null) return p;
  const o = m.hits.filter(x => x.id !== h.id && x.motionPx > 0).map(x => x.motionPx).sort((a, b) => a - b); if (o.length && o[o.length >> 1] >= 8) return o[o.length >> 1];
  if (h.action && FAST.test(h.action) && m.shutter >= 1 / 90 && Math.abs(h.facing) < 0.75) return Math.min(120, 14 * (m.shutter * 60) * (m.focalEq / 85)); return 0;
}
export const FAST = /run|sprint|gallop|trot|drive|driv|bike|cycl|ride|skat|fly|dribbl|chase|race|slide/i;
export const FLOWING = ['water', 'waterfall', 'river', 'stream', 'sea', 'wave', 'waves', 'fountain', 'traffic', 'light-trail', 'headlights', 'clouds', 'crowd', 'steam', 'smoke', 'fire', 'fireworks', 'sparkler', 'rain', 'dance', 'dancer', 'carousel', 'train', 'tram'];
export const isFlowing = (h: SubjectHit) => h.tags.some(t => FLOWING.includes(t));

// ---------- subject ----------
/** Is a subject with this tag in the picture, well enough? */
export function hasTag(m: PhotoMeta, tag: Tag, o: TagOpts = {}): CheckResult & { hit?: SubjectHit } {
  const hs = withTag(m, tag); if (!hs.length) return no(`I can't find the ${o.name ?? nice(tag)} in this frame. Point the camera that way and try again.`);
  let first: (CheckResult & { hit?: SubjectHit }) | null = null;
  for (const h of hs) { const r = { ...judge(m, h, o, o.name ?? noun(h.label)), hit: h }; if (r.ok) return r; first ??= r; } return first!;
}
function judge(m: PhotoMeta, h: SubjectHit, o: TagOpts, n: string): CheckResult {
  if (h.occlusion > (o.maxOcclusion ?? 0.6)) return no(o.maxDistance && h.distance > o.maxDistance * 1.5 ? `The ${n} is ${Math.round(h.distance)} m away, behind other things. Walk in to ${o.maxDistance} m or less.` : `Something is blocking the ${n}. Take a step to the side for a clear view.`);
  if (h.inFrame < (o.inFrame ?? 0.5) && h.inFrame > 0.6) return no(`The ${n} is a little too tight. Leave some room around it, on every side.`); if (h.inFrame < (o.inFrame ?? 0.5)) return no(`The ${n} is mostly cut off by the edge. Zoom out or step back to show more.`);
  if (o.minCoverage && h.coverage < o.minCoverage) return no(pct(h.coverage) === pct(o.minCoverage) ? `The ${n} is only just too small. Go a little closer or zoom in a touch.` : `The ${n} fills ${pct(h.coverage)} of the frame. Get closer or zoom in until it fills at least ${pct(o.minCoverage)}.`);
  if (o.maxCoverage && h.coverage > o.maxCoverage) return no(`The ${n} fills ${pct(h.coverage)} of the frame. Step back or go wider and let the place breathe (under ${pct(o.maxCoverage)}).`);
  if (o.minDistance && h.distance < o.minDistance) return no(`You are ${h.distance.toFixed(1)} m from the ${n}. Give it at least ${o.minDistance} m of space.`);
  if (o.maxDistance && h.distance > o.maxDistance) return no(`You are ${h.distance.toFixed(1)} m from the ${n}. Walk in to ${o.maxDistance} m or less.`);
  if (o.facing != null && h.facing < o.facing) return no(`The ${n} is looking away. Wait for the face to turn towards you, or move around.`);
  if (o.sharp) { const r = sharp(m, h, typeof o.sharp === 'number' ? o.sharp : undefined, n); if (!r.ok) return r; }
  return ok(o.sharp ? `The ${n} is clear and sharp.` : `The ${n} is right there in the frame.`);
}
/** Is this hit sharp? Default limit 5 px (on a 1000px-high frame). Explains which kind of blur is to blame. */
export function sharp(m: PhotoMeta, h: SubjectHit | undefined, max = 5, name?: string): CheckResult {
  if (!h) return no('초점을 맞출 분명한 피사체가 없습니다.'); const n = name ?? noun(h.label), mo = h.motionPx, sh = m.shakePx, c = h.cocPx;
  if (Math.hypot(Math.max(0, c - 0.6), mo, sh) <= max) return ok(`The ${n} is sharp.`);
  if (c >= mo && c >= sh) return no(`The ${n} is out of focus: you focused at ${m.focusDistance.toFixed(1)} m and it stands at ${h.distance.toFixed(1)} m. Put the focus point on it.`);
  if (mo >= sh) return no(`The ${n} moved ${Math.round(mo)} px during ${fmtShutter(m.shutter)}. Use a faster shutter, or pan along with it.`);
  return no(`Your hands moved during ${fmtShutter(m.shutter)}. Press 7 for the tripod, or pick a faster shutter.`);
}
/** "3 zebras", "2 people": the name of what was counted */
const many = (w: string, n: number) => n === 1 ? w : /(s|x|ch|sh)$/.test(w) ? (/(us|ss|x|ch|sh)$/.test(w) ? w + 'es' : w) : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w === 'person' ? 'people' : /people|children|men|women|crowd$/.test(w) ? w : w + 's';
/** At least n subjects with the tag, reasonably visible. */
export function count(m: PhotoMeta, tag: Tag, n: number, o: TagOpts = {}): CheckResult {
  const c = withTag(m, tag).filter(h => judge(m, h, { inFrame: 0.6, minCoverage: 0.001, ...o }, '').ok).length;
  return c >= n ? ok(`${c} ${many(nice(tag), c)} together in one picture.`) : no(c ? `I count ${c} clear ${nice(tag)}${c > 1 ? ' subjects' : ''}; this one needs ${n}. Step back or wait for them to come together.` : `I can't see a clear ${nice(tag)} yet. You need ${n} in one frame.`);
}
/** A subject (optionally limited by tag) is doing `name` with intensity >= min. name may be a RegExp or a list. */
export function action(m: PhotoMeta, name: string | string[] | RegExp, min = 0.6, tag?: Tag): CheckResult & { hit?: SubjectHit } {
  const t = (a: string) => name instanceof RegExp ? name.test(a) : list(name).includes(a); const label = name instanceof RegExp ? '동작' : `the ${nounOf(nice(name))}`;
  const hs = m.hits.filter(h => h.action && t(h.action) && h.occlusion < 0.7 && h.inFrame > 0.4 && (!tag || matches(h, tag))).sort((a, b) => b.actionIntensity - a.actionIntensity); const h = hs[0];
  if (!h && tag && m.hits.some(q => q.action && t(q.action) && q.occlusion < 0.7 && q.coverage > 0.004)) return no(`Somebody else in the picture is doing that. This one asks for the ${nice(tag)}.`);
  if (!h) return { ...no(`${cap(label)} isn't happening in this frame. Watch the rhythm and wait for it.`), hit: tag ? withTag(m, tag)[0] : undefined /* the other checks still talk about who is in the picture */ }; if (h.actionIntensity < min) return { ...no(`Close! ${cap(label)} was not at its peak. ${(h.trend ?? 0) > 0.004 ? '조금 일렀습니다. 한 박자 기다리세요.' : (h.trend ?? 0) < -0.004 ? '조금 늦었습니다. 다음엔 더 일찍 누르세요.' : '리듬을 보고 다시 해보세요.'}`), hit: h };
  return { ...ok(`You caught ${label} at its peak.`), hit: h };
}

// ---------- technique ----------
const mainOf = (m: PhotoMeta, tag?: Tag) => tag ? best(m, tag) : m.hits.find(h => h.occlusion < 0.7 && h.inFrame > 0.4) ?? m.hits[0];
/** Subject sharp, background streaking. */
export function panning(m: PhotoMeta, tag?: Tag, minSweep = 12): CheckResult {
  const h = mainOf(m, tag); if (!h) return no('패닝에는 움직이는 피사체가 필요합니다. 찾아서 따라가세요.'); if (m.shutter < 1 / 200) return no(`${fmtShutter(m.shutter)} freezes everything. For a pan, try 1/60 or 1/30 s and follow the subject.`); if (m.shutter > 0.6) return no(`${fmtShutter(m.shutter)} is too long to hold a pan. Try 1/30 s.`);
  const sweep = m.panPx ?? panSweep(m, h); if (sweep < 5) return no(m.locked ? `You are locked on, but the ${noun(h.label)} hardly moved across the picture. Wait until it passes you from side to side.` : STILL);
  if (h.motionPx > panSlack(sweep)) return no(`The ${noun(h.label)} smeared by ${Math.round(h.motionPx)} px. ${m.locked ? '고정되어 있으니 몇 장 더 찍으세요. 패닝은 대부분 실패합니다.' : 'Shift를 눌러 고정하고 화면이 따라 돌게 하거나, 속도를 맞추고 셔터 후에도 계속 움직이세요.'}`);
  return sweep >= minSweep ? ok('제대로 된 패닝입니다. 피사체는 선명하고 배경은 끌립니다.') : no(`Good swing, but ${fmtShutter(m.shutter)} was too short to streak the background. Slow down to ${fmtShutter(Math.min(1 / 8, m.shutter * Math.max(1.6, minSweep * 1.2 / sweep)))}, or get closer.`);
}
/** Fast enough shutter AND the subject shows no motion. */
export function frozen(m: PhotoMeta, slowest = 1 / 500, tag?: Tag): CheckResult {
  if (m.shutter > slowest * 1.06) return no(`${fmtShutter(m.shutter)} is a little slow to freeze this. Try ${fmtShutter(slowest)} or faster.`); const h = mainOf(m, tag); if (!h) return no('이 화면에는 아직 멈출 사람이 없습니다.');
  return h.motionPx <= 3.5 ? ok(`Frozen solid at ${fmtShutter(m.shutter)}.`) : no(`The ${noun(h.label)} still moved ${Math.round(h.motionPx)} px. Go faster than ${fmtShutter(m.shutter)}.`);
}
export function longExposure(m: PhotoMeta, min = 0.5, maxShake = 6): CheckResult {
  if (m.shutter < min * 0.95) return no(`${fmtShutter(m.shutter)} is too short for the movement to flow. Try ${fmtShutter(min)} or longer.`);
  return m.shakePx <= maxShake ? ok(`${fmtShutter(m.shutter)} of time in one picture, held steady.`) : no('시간이 흐르게 했지만 손도 흘렀습니다. 7을 눌러 삼각대를 쓰세요.');
}
/** Shutter between two limits, inclusive. */
export const shutterBetween = (m: PhotoMeta, fast: number, slow: number): CheckResult => m.shutter < fast * 0.94 ? no(`${fmtShutter(m.shutter)} is too fast here. Try between ${fmtShutter(slow)} and ${fmtShutter(fast)}.`) : m.shutter > slow * 1.06 ? no(`${fmtShutter(m.shutter)} is too slow here. Try between ${fmtShutter(slow)} and ${fmtShutter(fast)}.`) : ok(`${fmtShutter(m.shutter)} was the right call.`);
export const apertureAtMost = (m: PhotoMeta, n: number): CheckResult => m.aperture <= n * 1.04 ? ok(`${fNo(m.aperture)} did its job.`) : no(`${fNo(m.aperture)} is too closed for this. Open up to f/${n} or wider.`);
export const apertureAtLeast = (m: PhotoMeta, n: number): CheckResult => m.aperture >= n * 0.96 ? ok(`${fNo(m.aperture)} did its job.`) : no(`${fNo(m.aperture)} is too open for this. Set f/${n} or a higher number.`);
/** Real background separation (works for any sensor): distant background blurred by >= px. */
/** nothing left to open on this lens at this zoom */
const wideOpen = (m: PhotoMeta) => { const l = LENSES.find(q => q.id === m.lensId); return !!l && m.aperture <= widest(l, m.focal) * 1.04; };
export function shallow(m: PhotoMeta, px = 16): CheckResult { const b = backgroundBlurPx(m); return b >= px ? ok('배경이 아름답게 녹아내립니다.') : no(`The background is still busy at ${fNo(m.aperture)}. ${wideOpen(m) ? '이 렌즈는 더 열리지 않습니다. F 값이 낮은 렌즈나 더 긴 렌즈를 쓰거나 피사체에 가까이 가세요.' : 'F 값을 낮추거나, 더 긴 렌즈를 쓰거나, 피사체에 가까이 가세요.'}`); }
/** Everything from `near` metres to the horizon acceptably sharp. */
export function deep(m: PhotoMeta, near = 3): CheckResult {
  const d = depthOfField(m); if (d.far !== Infinity) return no(`Sharpness ends about ${d.far < 10 ? d.far.toFixed(1) : Math.round(d.far)} m away. Use a higher f-number, zoom out, or focus on something about ${d.hyperfocal.toFixed(1)} m away.`);
  return d.near <= near ? ok('발밑에서 수평선까지 선명합니다.') : no(`Sharpness only starts at ${d.near.toFixed(1)} m. Use a higher f-number, or focus on something about ${d.hyperfocal.toFixed(1)} m away.`);
}
export const wide = (m: PhotoMeta, max = 35): CheckResult => m.focalEq <= max + 0.8 ? ok(`${Math.round(m.focalEq)}mm takes in the whole scene.`) : no(`You are at ${Math.round(m.focalEq)} mm. ${mm(m).lo > max + 1 ? `This lens goes no wider than ${Math.round(mm(m).lo)}mm: press G and take a wider one (${max}mm or less).` : `Go to ${max}mm or wider and step in.`}`);
export const tele = (m: PhotoMeta, min = 85): CheckResult => m.focalEq >= min * 0.97 ? ok(`${Math.round(m.focalEq)}mm brought it close.`) : no(`You are at ${Math.round(m.focalEq)} mm. ${mm(m).hi < min * 0.97 ? `This lens ends at ${Math.round(mm(m).hi)}mm: press G and take a longer one (${min}mm or more).` : `Use ${min}mm or longer.`}`);
/** Close-up: focused near with the subject large, or a true magnification >= minMag. */
export function macro(m: PhotoMeta, minMag = 0.15, tag?: Tag): CheckResult {
  const mag = m.focal / Math.max(EPS, m.focusDistance * 1000 - m.focal) * (24 / Math.min(sensorHeight(m), 1e3)); const h = mainOf(m, tag); if (!h) return no('화면을 채울 작은 것을 찾으세요.');
  return mag >= minMag ? ok('눈이 지나치는 것을 보여줄 만큼 가깝습니다.') : no(`You focused at ${m.focusDistance.toFixed(2)} m. Move in much closer, or use a macro lens.`);
}
export const lowIso = (m: PhotoMeta, max = 400): CheckResult => m.iso <= max * 1.05 ? ok(`ISO ${Math.round(m.iso)} keeps it clean.`) : no(`ISO ${Math.round(m.iso)} is higher than needed. Bring it to ${max} or less.`);
export const lookIs = (m: PhotoMeta, ids: string[], name: string): CheckResult => ids.includes(m.look) ? ok(`${name} suits it.`) : no(`Switch the picture look to ${name} for this one.`);
export const mono = (m: PhotoMeta) => lookIs(m, ['mono', 'press400'], '흑백');

// ---------- light & exposure ----------
export function exposureOk(m: PhotoMeta, tol = 0.8): CheckResult { const e = m.exposureError; return e > tol ? no(`It is about ${e.toFixed(1)} stops too bright. Use a faster shutter, a smaller aperture or a lower ISO.`) : e < -tol ? no(`It is about ${(-e).toFixed(1)} stops too dark. Slow the shutter, open up, or raise ISO.`) : m.clippedHigh > 0.2 ? no(`${pct(m.clippedHigh)} of the frame is pure white. Turn Brightness down a little (comma key).`) : ok('밝기가 맞습니다.'); }
/** Dark subject against a brighter background. Tag optional. */
export function silhouette(m: PhotoMeta, tag?: Tag): CheckResult {
  const h = mainOf(m, tag); if (!h || tag && !matches(h, tag)) return no(`I can't find ${tag ? `the ${nice(tag)}` : 'a shape'} against the light.`);
  const dark = m.meanLuma < 0.46 && (m.exposureError + m.ev <= -0.6 || m.clippedLow > 0.12); if (!dark) return no('그림자에 아직 디테일이 남아 있습니다. 밝은 하늘에 노출을 맞추세요. 피사체보다 2~3스톱 어둡게.'); if (m.contrast < 0.13) return no('어둡지만 형태를 떼어낼 밝은 배경이 없습니다. 빛을 피사체 뒤에 두세요.');
  return h.coverage < 0.004 ? no('형태가 너무 작습니다. 가까이 가거나 줌인해서 윤곽이 읽히게 하세요.') : ok('깔끔한 실루엣입니다. 형태만 있고 방해가 없습니다.');
}
export const isSilhouette = (m: PhotoMeta) => m.exposureError + m.ev <= -0.6 && silhouette(m).ok;
/** any of the light tags ('golden','backlit','neon'...) on a visible hit */
export const lit = (m: PhotoMeta, tag: Tag): CheckResult => m.hits.some(h => h.occlusion < 0.7 && matches(h, tag)) ? ok(`Lovely use of ${nice(tag)} light.`) : no(`Look for ${nice(tag)} light on your subject first.`);

// ---------- composition ----------
export const portrait = (m: PhotoMeta): CheckResult => m.h > m.w ? ok('세로가 어울립니다.') : no('이 장면은 카메라를 세로로 돌리세요.');
export const landscape = (m: PhotoMeta): CheckResult => m.w > m.h ? ok('가로가 어울립니다.') : no('이 장면은 카메라를 가로로 두세요.');
export const level = (m: PhotoMeta, deg = 2.5): CheckResult => Math.abs(m.tilt) * 57.3 <= deg ? ok('완벽한 수평입니다.') : no(`The horizon leans ${Math.round(Math.abs(m.tilt) * 57.3)}°. Level the camera.`);
/** the point the eye goes to: face/eye for living things, centre for the rest */
export const anchor = (h: SubjectHit): [number, number] => h.kind === 'person' || h.kind === 'animal' ? [h.focusX, h.focusY] : [(Math.max(0, h.x) + Math.min(1, h.x + h.w)) / 2, (Math.max(0, h.y) + Math.min(1, h.y + h.h)) / 2];
export const thirdsDistance = (h: SubjectHit) => { const [x] = anchor(h); return Math.min(Math.abs(x - 1 / 3), Math.abs(x - 2 / 3)); };
export function thirds(h: SubjectHit | undefined, tol = 0.09): CheckResult { return !h ? no('배치할 분명한 피사체가 없습니다.') : thirdsDistance(h) <= tol ? ok('삼분할 지점에 정확히 놓였습니다.') : no(`Place the ${noun(h.label)} on one of the vertical grid lines, a third from the edge.`); }
export function centred(h: SubjectHit | undefined, tol = 0.06): CheckResult { return !h ? no('중앙에 둘 분명한 피사체가 없습니다.') : Math.abs(anchor(h)[0] - 0.5) <= tol ? ok('확신 있게 중앙에 놓였습니다.') : no(`This one wants symmetry. Put the ${noun(h.label)} right in the middle.`); }
/** negative space: subject small but visible */
export const negativeSpace = (h: SubjectHit | undefined, max = 0.06): CheckResult => !h ? no('아직 분명한 피사체가 없습니다.') : h.coverage <= max ? ok('그 여백이 피사체를 더 중요하게 만듭니다.') : no(`Go wider or step back: leave far more empty space around the ${noun(h.label)}.`);
/** both tags in the same frame, both readable */
export const together = (m: PhotoMeta, a: Tag, b: Tag, o: TagOpts = {}): CheckResult => all(hasTag(m, a, o), hasTag(m, b, o));

// ---------- combine ----------
export const scoreAtLeast = (s: PhotoScore, n: number): CheckResult => s.total >= n ? ok(`${s.total} points, well above the bar.`) : no(`It has everything asked for, but the picture scores ${s.total}. Polish it to ${n} or more.`);
/** plain condition with your own words */
export const when = (cond: boolean, fail: string, praise = '좋은 감각입니다.'): CheckResult => cond ? ok(praise) : no(fail);
export function all(...r: CheckResult[]): CheckResult { const parts = r.flatMap(x => x.parts ?? [{ ok: x.ok, why: x.why }]); const f = r.find(x => !x.ok); if (f) return { ...no(f.why), parts }; const p = [...new Set(r.map(x => x.why))]; return { ...ok(p.length > 2 ? `${p[0]} ${p[p.length - 1]}` : p.join(' ') || 'Well done.'), parts }; }
/** What a photo has and what it still misses for a mission. While the subject itself is missing, the rest would only confuse. */
export function ticks(r: CheckResult): Tick[] {
  const p = r.parts?.length ? r.parts : [{ ok: r.ok, why: r.why }]; if (!p[0].ok && /can.t (find|see)|there is no|isn.t happening/i.test(p[0].why)) return [p[0]];
  const seen = new Set<string>(), out = p.filter(x => x.why && x.why !== '좋은 감각입니다.' && !seen.has(x.why) && !!seen.add(x.why)); return [...out.filter(x => !x.ok), ...out.filter(x => x.ok)];
}
export function any(...r: CheckResult[]): CheckResult { const g = r.find(x => x.ok); return g ? ok(g.why) : no(r.length > 1 ? r.map(x => x.why.replace(/\.$/, '')).join(', or: ') + '.' : r[0]?.why ?? 'Not quite yet.'); }
