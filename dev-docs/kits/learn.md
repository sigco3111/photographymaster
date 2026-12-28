# Learn kit: gear, scoring, checks, articles, tips

Test: `node tests/learn.mjs` (`-v` prints every synthetic photo with its score and critique). No browser needed.

## Gear (`src/data/cameras.ts`, `lenses.ts`, `looks.ts`)
- Fictional makers: Aurelle, Halden, Velmora, Brevik, Tarnholt, Orbeo, Miravo. 18 bodies, 38 lenses (6 of them fixed to a body).
- Defaults: `CAMERAS[0]` = `aurelle-meridian`, `LENSES[0]` = `aurelle-24-70`. Order of the `standard` lenses matters to `setBody()`.
- Mounts: `aurelle halden velmora brevik` (full frame), `mft`, `tarnholt` (medium), `aurelle-c velmora-c` (small sensors only).
- `LOCKED_LOOK` maps B&W-only bodies to the look core must force. Film bodies use `film` (look id) and have isoMin = isoMax.

Handy ids for `recommendedLenses`:
| Need | ids |
|---|---|
| zooms | `aurelle-14-24` `aurelle-24-70` `aurelle-70-200` `velmora-24-240` `halden-100-400` `halden-150-600` |
| street / reporter | `brevik-28` `brevik-35` `brevik-40` `velmora-50` `halden-27` |
| portraits | `aurelle-85` `velmora-85` `halden-135` `aurelle-50-f12` `halden-56` `tarnholt-58-swirl` `brevik-50-f095` |
| macro / food | `velmora-100-macro` `halden-60-macro` `tarnholt-120-macro` |
| sport / wildlife | `halden-300` `halden-400` `halden-600` |
| nature / special | `aurelle-20` `halden-8-16` `tarnholt-15-fish` `tarnholt-24-shift` |

## Scoring (`src/learn/scoring.ts`)
`scorePhoto(meta)` is pure and deterministic. Part scores are **0..100**, weights sum to 1 and depend on the stage. The total is a weighted mean, spread by a curve, then capped by fatal flaws (missed focus, wrong exposure, tiny or hidden subject, chopped composition).
Rough bands: snapshot 25-45, decent 55-70, very good 75-88, exceptional 90+. Stars: 22 / 42 / 58 / 75 / 88.

What stages should provide so that scoring can praise the right things:
- `interest`: 0.8-1 for mission heroes, 0.4-0.6 for passers-by, 0.1-0.3 for props.
- Light tags on subjects: `golden sunset backlit rim neon blue-hour window-light side-light spotlight stage-light candle god-rays reflection`. For low key: `night lamp`.
- Flow tags for long exposure: `water waterfall river stream sea fountain traffic light-trail headlights train tram crowd dancer steam smoke fire`.
- `action()`: give a readable name (`kick`, `bouquet_toss`; it is printed in the critique) and an intensity that peaks at 1. Names with `idle`/`stand`/`rest` count as no action.
- `velocity()` on everything that moves, otherwise motion blur cannot be judged.

Optional core fields, used when present: `meta.panPx` (background sweep in px on a 1000px-high frame) and `hit.lookX` (-1 facing frame left .. 1 right). Without them panning is inferred from other streaking subjects or a fast action held sharp at a slow shutter, and lead room only works for animals.

## Mission checks (`src/learn/checks.ts`)
Every helper returns `{ ok, why }`. `all(...)` reports the first unmet condition, so order them as you would teach: subject, technique, composition.
```ts
import { all, any, action, best, deep, frozen, hasTag, longExposure, panning, scoreAtLeast, shallow, silhouette, tele, thirds, when } from '../learn/checks';
check: m => all(hasTag(m, 'striker', { minCoverage: 0.06, sharp: true }), action(m, 'kick', 0.7), frozen(m, 1 / 800))
check: m => all(hasTag(m, 'cyclist', { sharp: 9 }), panning(m, 'cyclist'))
check: m => all(hasTag(m, 'waterfall'), longExposure(m, 0.5))          // do not ask `sharp` of flowing water
check: m => all(hasTag(m, 'barista', { sharp: true, facing: 0.5 }), shallow(m), thirds(best(m, 'barista')))
check: (m, s) => all(silhouette(m, 'giraffe'), scoreAtLeast(s, 60))
```
| Group | Helpers |
|---|---|
| Subject | `hasTag(m, tag, {minCoverage,maxCoverage,maxOcclusion=.6,inFrame=.5,sharp,facing,minDistance,maxDistance,name})`, `best`, `withTag`, `count(m,tag,n)`, `together(m,a,b)`, `action(m,name\|RegExp,min,tag?)`, `sharp(m,hit,maxPx=5)` |
| Technique | `frozen(m,slowest)`, `panning(m,tag?)`, `longExposure(m,min)`, `shutterBetween(m,fast,slow)`, `shallow(m,px=16)`, `deep(m,near=3)`, `apertureAtMost`, `apertureAtLeast`, `wide(m,max=35)`, `tele(m,min=85)`, `macro(m,minMag=.15)`, `lowIso`, `mono`, `lookIs` |
| Light | `exposureOk(m,tol)`, `silhouette(m,tag?)`, `lit(m,tag)` |
| Composition | `thirds(hit)`, `centred(hit)`, `negativeSpace(hit)`, `level(m)`, `portrait(m)`, `landscape(m)` |
| Logic | `all`, `any`, `when(cond, fail, praise)`, `scoreAtLeast(s,n)` |

Tags may be a string, a list (any of), or `kind:person`. Blur values are px on a 1000px-high frame: 2 crisp, 5 acceptable, 10 clearly blurred. For panning allow `sharp: 9`.

## Articles and tips
`ARTICLES`, `articleById(id)`, `genreGuide(stage)`. Bodies are static, safe HTML with inline SVG in `currentColor`. Ids for `Mission.article` / `StageDef.learn`:
`exposure-triangle aperture shutter-speed iso metering histogram long-exposure panning focus-modes zone-focus handholding sensor-size camera-types film raw-editing focal-length lens-types rule-of-thirds lines-and-layers room-and-crops decisive-moment golden-hour hard-soft-light backlight colour-temperature flash macro consent-ethics` and `genre-street genre-sports genre-nature genre-hipster genre-wildlife genre-reporter genre-food genre-event`.

`TIPS` (`{stage?, text}`), `tipFor(stage, n)` cycles stage and general tips by counter.
