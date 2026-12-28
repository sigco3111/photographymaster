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
  const h = best(m, 'couple'); if (!h) return no('The couple is not in the frame.'); const sun = m.hits.find(q => q.id === 'sun'), pond = m.hits.find(q => q.id === 'pond' || q.id === 'willow');
  if (!sun && !pond) return no('The light is not behind them yet. Walk round to the east side, away from the water, until the sun and the pond sit behind the couple.');
  const e = offset(m); if (e < 0.25) return no(`The meter saw a bright sky and made their faces dark (${st(e)} EV). Set Brightness to about +1.`); if (e > 2.3) return no(`${st(e)} EV burns the evening away. +1 is usually enough.`); return ok('The light glows around them and they still have detail. That is what plus one is for.');
}
/** any relative who is clearly in the picture at the height of a tear or a laugh */
function peak(m: PhotoMeta): CheckResult { const h = withTag(m, 'reaction').filter(q => q.coverage > 0.05 && q.occlusion < 0.6 && q.inFrame > 0.18 && blurPx(q) < 6 && /tears|laughing/.test(q.action ?? '')).sort((a, b) => b.actionIntensity - a.actionIntensity)[0]; return !h || h.actionIntensity < 0.1 ? no('A calm, polite face. Stay on it: the tear comes near the end of the vows, the laugh with the joke in the speech.') : h.actionIntensity < 0.65 ? no('Nearly. The feeling was still building, or already fading. Wait half a second longer next time.') : ok(h.action === 'happy_tears' ? 'That tear is worth more than any group photo.' : 'A real laugh, not a smile for the camera.'); }
function wholeRow(m: PhotoMeta): CheckResult {
  const c = withTag(m, 'toast').filter(h => h.kind === 'person' && seen(h) && h.coverage > 0.004); if (c.length < 5) return no(`I count ${c.length} of the six at the head table. Step back or go wider until at least five are in, faces clear.`);
  const d = c.map(h => h.distance), a = Math.min(...d), z = Math.max(...d); if (z < a * 1.45) return no('You are square to the table, so everybody is at the same distance. Go to one end and shoot along it: that is the frame with depth.');
  const s = c.find(h => blurPx(h) > 5.5); return s ? no(`The ${s.label.toLowerCase()} at ${s.distance.toFixed(1)} m is soft. Close down to f/8 and focus a third of the way into the row.`) : ok(`From ${a.toFixed(1)} to ${z.toFixed(1)} m, everybody is sharp.`);
}
function drag(m: PhotoMeta): CheckResult {
  const h = best(m, 'dancer'); if (!h) return no('The couple is not on the floor in this frame.'); const e = shutterBetween(m, 1 / 30, 1 / 4); if (!e.ok) return e;
  if (m.shakePx > 7) return no(`The whole room smeared: your hands moved during ${fmtShutter(m.shutter)}. Go wider, crouch, or start at 1/30 s.`); if (h.motionPx < 1.2) return no('They were standing still at that instant. Press while they turn, so that the dress draws the movement.');
  return h.motionPx > 60 ? no('They dissolved completely. Use a slightly faster shutter, 1/15 to 1/30 s.') : ok('Sharp room, moving dress: you can hear the waltz.');
}
function spotMeter(m: PhotoMeta): CheckResult { const e = offset(m); return e > -0.45 ? no(`At ${st(e)} EV the camera averaged in all that black, and the face burns out. Take a stop or more away.`) : e < -2.7 ? no(`${st(e)} EV loses the face as well. Minus one to minus one and a half will do.`) : ok('Skin tone right, black stays black. You metered the light, not the darkness.'); }
function shapes(m: PhotoMeta): CheckResult {
  const c = withTag(m, 'silhouette').filter(h => h.occlusion < 0.7); if (c.length < 2) return no('Get behind the crowd: I need raised hands from edge to edge between you and the stage.'); if (!m.hits.some(h => h.id === 'stage' && h.inFrame > 0.75 && h.occlusion < 0.7)) return no('The stage and its beams are cut off. Step back to the mixing desk or go wider.');
  const e = offset(m); if (e > -0.45) return no(`${st(e)} EV still shows shirts and faces. Underexpose by one or two stops so that the crowd turns into shapes.`); if (e < -3.2) return no('Now even the beams are gone. One stop under is plenty.'); return ok('Black hands, burning beams. No faces needed.');
}
function finale(m: PhotoMeta): CheckResult {
  const c = m.hits.find(h => h.id === 'confetti' && h.inFrame > 0.25), s = m.hits.find(h => h.id === 'sparklers'); if (!c && !s) return no('No confetti and no sparklers in this frame. The cannons fire on the big chorus; the sparklers are lit at the south door just before.');
  const conf = () => all(when(c!.actionIntensity >= 0.5, 'Too early or too late for the confetti: the cloud is fullest one to three seconds after the bang.', 'The cloud is at its fullest.'), when(m.shutter <= 1 / 235, `At ${fmtShutter(m.shutter)} the paper turns into dashes. 1/250 s or faster hangs it in the air.`, 'Every piece of paper hangs in the air.'), wide(m, 50), exposureOk(m, 1.2)); const exit = () => all(hasTag(m, ['bride', 'groom'], { minCoverage: 0.025, sharp: 6, name: 'couple' }), action(m, 'sparkler_exit', 0.6, ['bride', 'groom']), when(m.shutter >= 1 / 260 && m.shutter <= 1 / 28, m.shutter < 1 / 260 ? `${fmtShutter(m.shutter)} cuts the sparks into dots. Let them draw: 1/60 to 1/125 s.` : `${fmtShutter(m.shutter)} is too slow for people who walk. Try 1/60 s.`, 'The sparks draw short lines and the couple stays sharp.'), exposureOk(m, 1.2)); return c && s ? any(conf(), exit()) : c ? conf() : exit();
}

export const MISSIONS: Mission[] = [
  { id: 'event-rings', title: 'The small things', xp: 80, article: 'macro', recommended: { focal: [90, 110], aperture: [5.6, 11], shutter: [1 / 250, 1 / 60] },
    brief: 'Somebody chose every object on the little table behind the glasshouse door. Start with the wedding rings, close enough to count the reflections.',
    hints: ['The rings are never this quiet again. Photograph them before the guests come in.', 'Enter the glasshouse from the south. The table with the bouquet is on your left. A macro lens gets close enough; a zoom does not.', 'Velmora 100 mm Macro, stand against the table edge about 70 cm away, f/8, focus on the stone. Hold your breath: at this distance every tremble shows. If the candles paint everything orange, press U until white looks white.'],
    lesson: 'Close up, depth of field is measured in millimetres. Stop down, move your body instead of the focus ring, and let the candles make the background.', target: spot('m-rings'),
    check: m => all(hasTag(m, 'rings', { inFrame: 0.95, name: 'pair of rings' }), macro(m, 0.14, 'rings'), sharp(m, best(m, 'rings'), 7, 'pair of rings'), exposureOk(m, 1.2)) },
  { id: 'event-kiss', title: 'You may now', xp: 110, article: 'decisive-moment', recommended: { focal: [50, 135], aperture: [2.8, 5.6], shutter: [1 / 2000, 1 / 250] },
    brief: 'The kiss under the arch lasts two seconds. Get it at its peak, both of them sharp, nobody in front.',
    hints: ['Know the programme: rings first, then the officiant steps aside. That step is your cue.', 'Stand in the aisle, low sun behind the arch, both in profile. Focus before it happens and keep the camera up.', 'Aisle, about 4 m from the couple, 50 to 85 mm, f/4, 1/500 s. When the guests jump up, count one and press.'],
    lesson: 'Weddings do not repeat for you. You get the moment by knowing what comes next, being in position half a minute early, and pressing as it builds, not when it is there.', target: spot('m-kiss'),
    check: m => all(hasTag(m, 'bride', { minCoverage: 0.05, inFrame: 0.3, name: 'bride' }), hasTag(m, 'groom', { minCoverage: 0.05, inFrame: 0.3, name: 'groom' }), action(m, 'kiss', 0.7, 'couple'), sharp(m, best(m, 'bride'), 5, 'couple'), frozen(m, 1 / 250, 'bride'), exposureOk(m, 1.6)) },
  { id: 'event-reaction', title: 'Turn around', xp: 110, article: 'consent-ethics', recommended: { focal: [70, 200], aperture: [1.8, 4], shutter: [1 / 1000, 1 / 200] },
    brief: 'Everybody looks at the couple. Turn around: the story is also in the front row. Bring me a tear or a real laugh, soft background.',
    hints: ['While the vows are spoken, watch the faces of the parents, not the couple.', "From beside the arch you see the front row in full evening sun. The bride's mother reaches for her eyes near the end of the vows. At dinner, the best man's joke does the same for the whole table.", 'Beside the arch, 85 mm upright, f/2.8, 1/250 s, focus on her eyes, 2 to 4 m away. The low sun is hard on skin: Brightness about -0.7. Stay quiet and stay put: people forget you after a minute.'],
    lesson: 'Reactions are what families look at in twenty years. Keep your distance with a longer lens, wait until they have forgotten you, and never direct a tear.', target: spot('m-reaction'),
    check: m => all(hasTag(m, 'reaction', { minCoverage: 0.05, facing: 0.2, inFrame: 0.18, sharp: true, name: 'family member' }), peak(m), hasTag(m, 'reaction', { minCoverage: 0.05, facing: 0.2, inFrame: 0.18, sharp: true }), shallow(m, 14), exposureOk(m, 1.3)) },
  { id: 'event-backlit', title: 'Golden twenty minutes', xp: 130, article: 'backlight', recommended: { focal: [85, 135], aperture: [1.4, 2.8], shutter: [1 / 4000, 1 / 250] },
    brief: 'Couple portrait by the pond, sun behind them, while they hug, laugh or turn. Keep their faces readable and the background soft.',
    hints: ['Your meter believes the sky. It does not know that you care about two faces.', 'Stand on the lawn east of the couple and look west across the water. Open the aperture and add exposure.', '85 mm, f/1.8, Brightness +0.7 to +1, about 5 m away. Press while they hug, laugh, turn or lean in, not while they stroll or change position.'],
    lesson: 'Backlight gives glow, separation and mood, and fools every meter. Plus one stop is the usual answer; check the face, and let the sky go.', target: spot('m-backlit'),
    check: m => all(hasTag(m, 'couple', { minCoverage: 0.05, sharp: true, name: 'couple' }), action(m, ['embrace', 'laughing', 'twirl', 'almost_a_kiss'], 0.55, 'couple'), backlit(m), shallow(m, 17)) },
  { id: 'event-toast', title: 'Everybody, glasses up', xp: 130, article: 'aperture', recommended: { focal: [24, 40], aperture: [8, 11], shutter: [1 / 125, 1 / 60] },
    brief: 'The toast at the head table: at least five of the six, glasses up, sharp from the nearest face to the farthest.',
    hints: ['A group in one line across the frame is a team photo. From the end of the table it becomes a picture with depth.', 'Go to one end of the head table and look along it. Depth needs a small aperture, and candlelight will push the ISO up. That is fine.', 'At the east end, 2 to 3 m from the nearest guest, 24 to 35 mm, f/8, 1/60 s, white balance around 3800 K, focus on the second person. They stand up right after the speech and hold the glasses for about four seconds.'],
    lesson: 'For groups, aperture comes first: f/8 covers a row of six, and noise is easier to forgive than a blurred grandmother. Take three frames, somebody always blinks.', target: spot('m-toast'),
    check: m => all(action(m, 'toast', 0.6, 'toast'), wholeRow(m), apertureAtLeast(m, 5.6), exposureOk(m, 1.2)) },
  { id: 'event-dance', title: 'Drag the shutter', xp: 150, article: 'shutter-speed', recommended: { focal: [24, 40], aperture: [2.8, 8], shutter: [1 / 30, 1 / 8] },
    brief: 'First dance under the dome. Keep the room and its lights crisp and let the couple move through the exposure.',
    hints: ['A fast shutter turns this room into a dark box. The bulbs need time.', 'Go wide, crouch at the edge of the dance floor and choose the shutter speed yourself.', 'Shutter priority, 1/15 s, 24 to 35 mm, crouched, bulbs in the frame. White balance near 3800 K keeps the dress white and the evening blue. Press as they turn. In a real job a small flash at the end of the exposure would freeze the faces on top of it.'],
    lesson: 'Dragging the shutter lets the warm room in. Wide lens and a steady stance hold the place still, and the dance paints itself.', target: spot('m-dance'),
    check: m => all(hasTag(m, 'dancer', { minCoverage: 0.025, inFrame: 0.8, name: 'dancing couple' }), action(m, 'first_dance', 0.4, 'dancer'), drag(m), wide(m, 40), exposureOk(m, 1.2)) },
  { id: 'event-singer', title: 'Meter the face', xp: 150, article: 'metering', recommended: { focal: [70, 200], aperture: [2.8, 4], shutter: [1 / 1000, 1 / 200] },
    brief: 'The singer of The Nightjars holds one long note in a hard white spotlight. Correct skin, black background, frozen.',
    hints: ['The frame is mostly night, so the camera brightens everything and her face turns to paper.', 'The gap in front of the stage is open to you, enter it at either end of the barrier. Take exposure away until the skin has colour again.', '70 to 135 mm, f/2.8, 1/250 s, Brightness -1 to -1.3. Listen to the song: the first long note comes a few seconds in, and she holds one in every chorus while the lights drop to a single white spot.'],
    lesson: 'Stage light is bright, it only looks dark. Meter the lit face (spot metering, or minus one to two stops) and stop trusting the average.', target: spot('m-singer'),
    check: m => all(hasTag(m, 'singer', { minCoverage: 0.05, facing: 0.1, inFrame: 0.2, sharp: true, name: 'singer' }), action(m, 'high_note', 0.65, 'singer'), frozen(m, 1 / 200, 'singer'), spotMeter(m)) },
  { id: 'event-silhouettes', title: 'Hands and beams', xp: 160, article: 'genre-event', recommended: { focal: [14, 28], aperture: [2.8, 5.6], shutter: [1 / 250, 1 / 60] },
    brief: 'One wide frame that says: you should have been here. The crowd as black shapes, the beams fanned out above.',
    hints: ['You need no light on the crowd at all. The stage behind them does the work.', 'Work from the lawn behind the crowd, near the mixing desk, with your widest lens and exposure turned down.', '16 to 24 mm, f/4, 1/125 s, Brightness -1, camera level or slightly up. Wait for the chorus: that is when the hands go up.'],
    lesson: 'A silhouette needs a clean outline and a bright background, nothing else. Expose for the beams and the crowd draws itself.', target: spot('m-crowd'),
    check: m => all(wide(m, 28), action(m, 'hands_up', 0.7, 'crowd'), shapes(m), when(m.shutter <= 1 / 48, `${fmtShutter(m.shutter)} smears the hands. Use 1/60 s or faster.`, 'Hands crisp against the light.')) },
  { id: 'event-finale', title: 'Last frame of the album', xp: 200, article: 'exposure-triangle', recommended: { focal: [24, 85], aperture: [2.8, 5.6], shutter: [1 / 500, 1 / 60] },
    brief: 'Every album needs an ending. Choose yours: the confetti burst over the lawn, or the couple between the sparklers.',
    hints: ['You cannot do both in one round. The cannons fire every 48 seconds, just as the sparklers are lit, and minutes of planning go into two seconds.', 'Confetti wants a fast shutter and a wide lens from behind the crowd. Sparklers want a slower one, from the garden side of the gravel path, with the couple coming towards you.', 'Confetti: 24 to 35 mm, f/2.8, 1/250 s or faster, 1 to 3 s after the bang. Sparklers: about 6 m away, 50 mm, f/2.8, 1/125 s, when they stop and kiss halfway.'],
    lesson: 'An album is a sentence: place, details, people, peak, ending. Look at what you have today and ask which word is still missing.', target: spot('m-finale'), check: m => finale(m) },
];
