import * as THREE from 'three';
import type { Mission, PhotoMeta, StageInstance, SubjectHit } from '../../core/types';
import { action, all, apertureAtLeast, best, blurPx, count, exposureOk, frozen, hasTag, level, scoreAtLeast, when, type CheckResult } from '../../learn/checks';

type Live = StageInstance & { spots?: Record<string, () => THREE.Vector3> };
const spot = (n: string) => (s: StageInstance) => { const p = (s as Live).spots?.[n]?.(); return p ? p.clone() : null; };
const no = (why: string): CheckResult => ({ ok: false, why }), ok = (why: string): CheckResult => ({ ok: true, why });
const visible = (h: SubjectHit) => h.occlusion < 0.6 && h.inFrame > 0.4;
/** nobody else's head or body directly behind the subject's head */
function cleanBackground(m: PhotoMeta, tag: string): CheckResult {
  const h = best(m, tag); if (!h) return no('The speaker is not in the frame.'); const r = Math.max(h.h * 0.22, 0.03);
  const bad = m.hits.find(o => o.id !== h.id && o.kind === 'person' && o.distance > h.distance - 0.3 && o.occlusion < 0.7 && Math.abs(o.focusX - h.focusX) < r + o.w * 0.35 && Math.abs(o.focusY - h.focusY) < r * 1.6);
  return bad ? no(`Another head grows out of the speaker's: ${bad.label.toLowerCase()} is right behind. Take a step sideways until only stone is left.`) : ok('Nothing fights with the face. That is what your feet are for.');
}
function layered(m: PhotoMeta): CheckResult {
  const c = m.hits.filter(h => visible(h) && h.kind !== 'landmark' && !h.tags.includes('detail') && !h.tags.includes('jet') && h.coverage > 0.0016).sort((a, b) => a.distance - b.distance); let deepest = 1;
  for (const a of c) { if (a.distance > 7 || a.coverage < 0.03) continue; deepest = Math.max(deepest, 1); for (const b of c) { if (b.distance < a.distance * 1.6 || b.distance < a.distance + 2 || Math.abs(b.focusX - a.focusX) < 0.07) continue; deepest = Math.max(deepest, 2);
    for (const d of c) { if (d.distance < b.distance * 1.5 || Math.abs(d.focusX - b.focusX) < 0.05 || Math.abs(d.focusX - a.focusX) < 0.07) continue; const soft = [a, b, d].find(q => blurPx(q) > 7); if (soft) return no(`Three layers, but the ${soft.label.toLowerCase()} is too soft to read. Stop down to f/8 or f/11 and focus on the middle layer.`); return ok(`${a.label}, ${b.label.toLowerCase()}, ${d.label.toLowerCase()}: three layers, one sentence.`); } } }
  return no(c.some(a => a.distance <= 7 && a.coverage >= 0.03) ? `I can read ${deepest} layer${deepest > 1 ? 's' : ''}. You need somebody near, somebody in the middle and something happening far away, side by side and not stacked.` : 'Start with the foreground: get within a few metres of one person and build the rest of the frame behind them.');
}
function context(m: PhotoMeta): CheckResult {
  const h = best(m, 'reaction'); if (!h) return no('No reaction in the frame.'); const o = m.hits.find(q => q.id !== h.id && visible(q) && q.distance > h.distance + 2.5 && q.coverage > 0.002 && blurPx(q) < 22 && (q.kind === 'landmark' || q.kind === 'vehicle' || q.tags.some(t => ['fire', 'protest', 'press', 'police', 'banner'].includes(t))));
  return o ? ok(`The ${o.label.toLowerCase()} behind tells us why.`) : no('A good face, but it could be anywhere. Move until the cause (engine, march, police line, city hall) sits behind it.');
}
/** two honest answers: beads of water, or a black shape against the glow (deliberate minus compensation counts as dark) */
function crewAtWork(m: PhotoMeta): CheckResult {
  const back = m.hits.some(h => h.tags.includes('hose') && h.occlusion < 0.6 && h.facing < -0.25); const dark = m.meanLuma < 0.42 && (m.exposureError + m.ev <= -0.9 || m.clippedLow > 0.12);
  if (dark && back) return m.contrast >= 0.1 ? ok('A clean black shape against the glow: the danger tells the story.') : no('It is dark, but nothing bright cuts the shape out. Line the helmet up with the burning doorway.');
  return all(when(m.shutter <= 1 / 940, `At 1/${Math.round(1 / m.shutter)} s the water is still a smear. Go to 1/1000 s or faster, or dial in minus two and take a silhouette against the doorway.`, 'Every drop hangs in the air.'), hasTag(m, 'jet', { inFrame: 0.2, name: 'water jet' }), exposureOk(m, 1.1));
}
const focalBetween = (m: PhotoMeta, a: number, b: number): CheckResult => m.focalEq >= a - 0.6 && m.focalEq <= b + 0.6 ? ok(`${Math.round(m.focalEq)} mm keeps the place in the picture.`) : no(`You are at ${Math.round(m.focalEq)} mm equivalent. Set about 35 mm (${a} to ${b}) and use your feet for the rest.`);

export const MISSIONS: Mission[] = [
  { id: 'reporter-wide', title: 'Say where we are', xp: 70, article: 'genre-reporter', recommended: { focal: [24, 28], aperture: [8, 11], shutter: [1 / 500, 1 / 125] },
    brief: 'Page one opens with a wide. Show all of city hall and the people in front of it in one level frame.',
    hints: ['An establishing shot answers "where, and how many". Walk away from the action, not towards it.', 'Stand in the south half of the square, near the pale stone path. Set 24 mm and keep the whole facade inside the frame.', 'From the fountain side of the path, about 45 m from the steps: 24 mm, f/8, 1/250 s or faster, camera level. Wait for the march to reach the square if you want it fuller.'],
    lesson: 'An essay starts wide: place, scale and light. At 24 mm and f/8 almost everything from three metres to infinity is sharp, so all you have to do is choose the spot.', target: () => new THREE.Vector3(2, 0, 14),
    check: m => all(hasTag(m, 'city-hall', { inFrame: 0.93, minCoverage: 0.09, name: 'city hall' }), focalBetween(m, 14, 28).ok ? ok('Wide enough to show the scale.') : no(`At ${Math.round(m.focalEq)} mm you are describing a detail. Zoom out to 28 mm or wider.`), count(m, ['protest', 'police', 'press'], 5, { minCoverage: 0.00015, inFrame: 0.8 }), apertureAtLeast(m, 5.6), level(m, 2.5), exposureOk(m, 1)) },
  { id: 'reporter-leader', title: 'The voice', xp: 90, article: 'decisive-moment', recommended: { focal: [50, 135], aperture: [2.8, 8], shutter: [1 / 2000, 1 / 250] },
    brief: 'The march has a leader and she has a megaphone. Get her at the top of the call, not between two breaths.',
    hints: ['Listen before you shoot. The call has a rhythm and the crowd answers it.', 'Every fourth time her fist goes up she throws her head back and the whole crowd shouts. That is the frame.', 'Stand 4 to 7 m in front of the crate, a little to one side, 70 mm, f/5.6, 1/500 s. Count three raised fists, then press as the fourth one rises.'],
    lesson: 'Peaks repeat. Watch one round without shooting, learn the beat, and press a touch before the moment, because your finger is always late.', target: spot('leader'),
    check: m => all(hasTag(m, 'leader', { minCoverage: 0.06, sharp: true, name: 'march leader' }), action(m, 'rallying_cry', 0.72, 'leader'), frozen(m, 1 / 250, 'leader'), exposureOk(m, 1)) },
  { id: 'reporter-podium', title: 'On the record', xp: 100, article: 'aperture', recommended: { focal: [70, 200], aperture: [2.8, 5.6], shutter: [1 / 1000, 1 / 250] },
    brief: 'The council spokesperson is speaking on the steps. Find the gesture that goes with the words, and a background that keeps quiet.',
    hints: ['A person at a podium is a picture of a podium until the hands start talking.', 'The aides stand behind her. Move left or right until her head has only stone behind it, then wait for the raised hand.', 'Climb the steps to the gap in the middle of the press pack, about 5 m away, 75 mm, f/4, 1/500 s. Check the edges first, then watch the right hand: it comes up every six seconds or so.'],
    lesson: 'Choose the background with your feet, before the moment. Then all of your attention is free for the hands and the eyes.', target: spot('speaker'),
    check: m => all(hasTag(m, 'speaker', { minCoverage: 0.07, sharp: true, facing: 0.25, name: 'spokesperson' }), action(m, 'speaker_gesture', 0.62, 'speaker'), cleanBackground(m, 'speaker'), frozen(m, 1 / 200, 'speaker')) },
  { id: 'reporter-flower', title: 'A flower for the line', xp: 120, article: 'consent-ethics', recommended: { focal: [28, 50], aperture: [4, 8], shutter: [1 / 1000, 1 / 250] },
    brief: 'Someone in the march is carrying a single flower towards the police line. Be there when it changes hands, with both faces in the frame.',
    hints: ['The gesture lasts two seconds. You cannot run to it, so you have to wait for it.', 'Look for the gap between the barriers, left of the march leader. Stand side-on to the two of them so neither shows you a back.', 'Wait 3 to 4 m to the side of the gap, 35 to 40 mm, f/5.6, 1/500 s, focus on the officer. Shoot when her arm is out and he looks down.'],
    lesson: 'You did not ask for it, arrange it or ask them to do it again. That is why the picture is worth something: a news photograph is found, never directed.', target: spot('flower'),
    check: m => all(hasTag(m, 'flower', { minCoverage: 0.04, sharp: true, inFrame: 0.8, name: 'woman with the flower' }), hasTag(m, 'flower-officer', { minCoverage: 0.03, sharp: 8, inFrame: 0.7, name: 'officer' }), action(m, 'offering_flower', 0.7), frozen(m, 1 / 250, 'flower')) },
  { id: 'reporter-detail', title: 'The small thing', xp: 90, article: 'macro', recommended: { focal: [50, 100], aperture: [2.8, 5.6], shutter: [1 / 1000, 1 / 200] },
    brief: 'Every essay needs one frame without a face. Hands on a drum, gloves on a nozzle, wet boots, a painted sign: fill the picture with it.',
    hints: ['Details carry the feeling when faces have said enough. Look down, look at hands.', 'Go close and leave the rest out. Drums, microphones, the megaphone, a home-made sign and the hose nozzle all work.', 'Stand 1.5 to 2.5 m away at 70 mm, f/4, 1/500 s. Put the focus point on the hands and fill at least an eighth of the frame.'],
    lesson: 'Wide, medium, tight, detail. The detail is the comma in the sentence: it lets the reader breathe and it is what they remember.', target: spot('drum0'),
    check: m => all(hasTag(m, 'detail', { minCoverage: 0.12, inFrame: 0.7, sharp: true, name: 'detail' }), when(!m.hits.some(h => h.kind === 'person' && visible(h) && h.inFrame > 0.85 && h.coverage > 0.05), 'I still see a whole person in here. Go closer until only the detail is left.', 'Only what matters is in the frame.'), exposureOk(m, 1)) },
  { id: 'reporter-fire', title: 'Tanner Street, working fire', xp: 140, article: 'shutter-speed', recommended: { focal: [50, 135], aperture: [2.8, 8], shutter: [1 / 4000, 1 / 1000] },
    brief: 'Two ways to show the crew at work, pick one. Freeze the water into beads at 1/1000 s or faster, or expose for the glow and let the firefighter go black.',
    hints: ['Your light meter averages. Fire and water both ask you to overrule it.', 'For beads you need a fast shutter and a dark background behind the jet. For the silhouette, line the firefighter up with the burning doorway and dial in minus two.', 'Beads: 1/2000 s, 70 mm, about 6 m to the side of the crew nearest the big doorway, jet and nozzle both in frame. Silhouette: stand behind that crew on the far pavement, 55 mm, focus on the helmet, Brightness −2.'],
    lesson: 'Shutter speed decides what water is. 1/2000 s makes glass beads, 1/60 s makes a rope. Exposure decides who the picture is about: the person, or the danger behind them.', target: spot('ffB'),
    check: m => all(hasTag(m, 'hose', { minCoverage: 0.05, sharp: 7, name: 'firefighter' }), crewAtWork(m)) },
  { id: 'reporter-reaction', title: 'What it did to people', xp: 150, article: 'focal-length', recommended: { focal: [28, 40], aperture: [4, 8], shutter: [1 / 1000, 1 / 200] },
    brief: 'Turn round. A portrait at about 35 mm of someone living through this day, close enough to feel it, wide enough to see the cause behind them.',
    hints: ['The event is behind you as often as in front of you. Look at the people looking.', 'Neighbours in blankets, two old friends, a child on her father’s shoulders. At 35 mm you need to be within two or three metres.', '35 mm, f/5.6, 1/250 s, 2 to 3 m away. The man in the mustard blanket has the whole street behind him: put him on the right third and the engine or the crowd in the rest of the frame.'],
    lesson: 'A 35 mm portrait makes you stand where a friend would stand. Be seen, be slow, and if someone waves you off, lower the camera. Ask the name afterwards: a caption needs who, what, where and when.', target: spot('resident2'),
    check: m => all(hasTag(m, 'reaction', { minCoverage: 0.06, maxCoverage: 0.55, inFrame: 0.3 /* head and shoulders are a portrait, too */, sharp: true, name: 'person' }), focalBetween(m, 28, 40), hasTag(m, 'reaction', { minCoverage: 0.06, inFrame: 0.3, sharp: true, facing: 0.3, name: 'person' }), context(m)) },
  { id: 'reporter-rescue', title: 'Safe and sound', xp: 170, article: 'decisive-moment', recommended: { focal: [50, 135], aperture: [2.8, 5.6], shutter: [1 / 2000, 1 / 500] },
    brief: 'A firefighter is going back in for somebody’s cat. Photograph the rescue, or the second it lands in its owner’s arms.',
    hints: ['Emergencies have doors. Work out where people come out and be there first.', 'He uses the small door on the left of the workshop as you face it, then crosses to a woman in a red blanket. Stay out of his path.', 'Wait near the ambulance side, 5 to 8 m off the line between the door and the red blanket, 85 mm, f/4, 1/500 s, AF-C. The handover is the peak.'],
    lesson: 'Anticipation beats reflexes. Know the exit, set the exposure while nothing happens, and leave room for the crew: no picture is worth being in their way.', target: spot('rescue'),
    check: m => all(hasTag(m, 'cat', { inFrame: 0.8, maxOcclusion: 0.7, name: 'cat' }), action(m, ['cat_rescue', 'reunion'], 0.75), hasTag(m, ['rescuer', 'owner'], { minCoverage: 0.05, sharp: 6, facing: -0.4, minDistance: 1.6, name: 'rescuer' }), frozen(m, 1 / 320, ['rescuer', 'owner'] as unknown as string)) },
  { id: 'reporter-layers', title: 'Three stories, one frame', xp: 200, article: 'lines-and-layers', recommended: { focal: [24, 40], aperture: [8, 13], shutter: [1 / 500, 1 / 160] },
    brief: 'The hardest one. Near, middle and far: three separate subjects at three distances, all readable, nobody covering anybody.',
    hints: ['Find a stage with depth, put one person close to you and then wait for the rest to fall into place.', 'Stop down to f/8 or f/11 and focus on the middle distance. Shift half a step at a time until the heads stop overlapping.', 'Try the police line: an officer at 3 m, the march leader behind, the fountain or the banner beyond. 28 mm, f/11, 1/250 s, focus around 6 m.'],
    lesson: 'Layers let the reader wander. The trick is separation: each head against a calm patch, and enough depth of field for all of them. File all your frames with honest captions and let the desk choose. Crop and tone, never add or remove.', target: () => new THREE.Vector3(-1.8, 0, -15.5),
    check: (m, s) => all(layered(m), apertureAtLeast(m, 5.6), level(m, 4), scoreAtLeast(s, 50)) },
];
