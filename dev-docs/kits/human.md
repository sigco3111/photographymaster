# People kit

`src/kits/human.ts` (people), `src/kits/crowd.ts` (instanced crowds), `src/kits/hero.ts` (the photographer).
Everything is generated in code. All state advances only through `update(dt)`; the same seed gives the same person.
Test page: `tests/human.html?m=portrait|body|views|zoom|clips|seeds|outfits|crowd|hero|expr|perf|hair|lod|pairs|hands|faces|gait`.
`m=gait` shows one stride as a strip of phases, walked for real: `v=` speed in m/s, `view=side,front,back`, `clip=`, `n=` or `phs=` phases, `who=man|woman|old|oldw|child|heavy`, `hero=1` for the photographer, and with it `seq=start|stop|turn|shift&ds=0.1` for a change, one frame every `ds` seconds.
`m=hands` shows cut-off hands: `p=flat,spread,relaxed,half,grip,pole,fist,point`, `rows=back,palm,side`, `who=man,woman,child,old`, `skins=0.1,0.9`. `m=hero&at=person,height,distance,fov&aim=1` looks at the player's camera grip.
`m=fin` shows the real hands of photographed people: `who=groom,bride`, `clip=`, `obj=mug,rod:0.01,plate` puts a thing into the hand, `far=1` shows the light distance body. `m=acts` shows whole people in a clip: `who=`, `clip=sit,sit_drink`, `ph=` or `t=` moments, `yaw=` one row each, `at=height,size`, `w=` cell width, `carry=glass|false`.
`m=faces` shows portraits: `k=sex:age:skin:seed:expression:yaw[:g|b]` separated by commas (yaw in radians, `g` glasses, `b` beard), `c=columns`, `light=hard|soft`, `fov=`, `look=0` stops the gaze at the camera, `clay=1` or `clay=w` hides hair and colour to judge the shape, `eye=1` frames one eye.

## API

```ts
createHuman({ seed, sex?, age?: 'child'|'young'|'adult'|'old', height?, build?: 0..1, skin?: 0..1,
  hair?: { style, color }, beard?, glasses?, outfit?: Outfit, lod?: 'hero'|'mid'|'far', eyes?, makeup? }): Human
Outfit = { kind, colors?, number?, name?, hat?, bag?, scarf?, variant?: 0..5, hatColor?, numberColor?, stripes? }

human.setClip(name, { fade?, speed?, phase?, once? })
human.clip / clipTime / clipPhase (0..1) / clipDone / clipSpeed (m/s at which the feet do not slide)
human.update(dt)
human.setExpression('neutral'|'smile'|'laugh'|'shout'|'sad'|'surprise'|'sing'|'angry'|'effort', weight?)
human.lookAt(worldPoint | null, weight?)
human.attach(object, 'left'|'right'|'head'|'back'|'chest'|'hips') / detach(object)
human.headWorld(v) / handWorld(side, v) / footWorld(side, v) / facing(v) / bounds(box) / dispose()
human.ground = (x, z) => y       // optional world ground height, so feet land on steps and slopes (Walker passes its own)
human.poseHook = pose => {}      // advanced: edit pose channels each frame

new Walker(human, path, { speed, loop, clip?, idle?, ground?, start?, pingpong? }).update(dt, colliders?, playerView?)
humanSubject(human, { id, label, tags, interest, action?, velocity?, visible? }): Subject

setLodCamera(position, verticalFovDegrees)            // once per frame, before the humans update
autoLod(human, { near?: 12, far?: 70 }): Human        // opt-in distance LOD, returns the same Human
lodState(human) → { level: 'full'|'merged', mesh, triangles } | undefined

createCrowd(rng, { positions: {x,y,z,yaw}[], mode: 'stand'|'sit'|'cheer'|'dance'|'walk',
  palette?, outfit?: 'mixed'|'fans'|'smart'|'summer', women?, walkLength?, castShadow?,
  nearPx? = 95, nearMax? = 200, closePx? = 210, closeMax? = 28 })
  → { object, update(dt), setEnergy(0..1), count }

createHero(gear) → { root, update(dt, player, gear) }
```

Front is -Z at rotation 0. `Walker.update` already calls `human.update`; do not call both.
`humanSubject` reports the clip as an action whose intensity peaks at the clip's `peak` phase, so scoring
decisive moments works without extra code.

## Cost

Measured on the development Mac while other agents were also using it.

| | triangles | draw calls | 30 people created |
|---|---|---|---|
| hero | 42k on average: 13.2k head, 6,004 both hands, 1.3k eyes, the rest hair and clothes (39k before strand hair) (**over the 25k target**) | 4-5 | 2.5-2.9 s, up to 3.2 s on a busy machine (**target was under 2 s**) |
| mid | about 10k | 4-5 | 1.5 s |
| far | about 3.4k | 4 | 1.1 s |
| autoLod merged body | about 2.8k | 1, plus 1 for its shadow | adds about 6 ms per person |

- Part of every creation figure is one-off texture and rig setup for the first person, so 30 people cost less than 30 times one.
- `update` costs about 0.01 ms per person, walking or standing; keeping the feet in place is about 0.001 ms of it.
- Shadows add another draw per mesh.
- Crowd: 4 instanced draws, plus up to 4 more when people are close to the camera, plus shadow draws. Per person: 340 triangles far, 2.3-3k near, 7.6-9.6k close.
- `nearMax` and `closeMax` cap how many people get the heavier bodies (nearest first). `nearPx` and `closePx` are the on-screen sizes in pixels where they start.
- With the defaults, 2,400 people filling the view draw about 1.3M triangles before shadows. For a tight budget use `nearMax: 80, closeMax: 12` (about 0.9M).
- `lod` is fixed at creation; `autoLod` below adds switching by distance. Suggested use (by eye, not measured): `hero` for people the player will photograph up close, `mid` beyond roughly 8 m, `far` beyond roughly 25 m, `createCrowd` for stands and audiences.

## Walking and running

`src/kits/human/gait.ts` makes every moving clip that walks on two feet (stroll to sprint, dribble, march, umbrella_walk, carry, push).

- The gait is a function of ground speed: tables from 0.12 to 2.4 m/s (walk) and 2.4 to 7.2 m/s (run, with a flight phase) are interpolated, so `speed` changes step length, cadence and posture, not only the playback rate. `clipSpeed` still gives the speed at which `speed` is met. Phase 0 is left heel contact, 0.5 right.
- `styleOf` varies cadence, step width, swing, bounce, sway and stoop with seed, sex, age, build and what is carried.
- `Feet` keeps a foot where it landed in the world, for as long as it is on the ground. It needs the root to be moved **before** `human.update(dt)`. The clip's phase follows the feet, so `clipPhase` can run slightly fast or slow in turns.
- Walking starts with the rear foot, a stop finishes the step under way, and people who turn on the spot step round. This also applies to standing clips marked `stand: true` in `clips.ts`.
- The body leans into turns and speed changes, and the head turns first.
- With the root standing still (a treadmill, a portrait page) the plain clip plays. A `dt` above 0.13 s, a teleport or `fade: 0` starts afresh.
- Without `ground` the slope is estimated from how the root rises.
- `node tests/gait.mjs` measures foot sliding, floor penetration, knees and jolts in 24 cases and fails outside its limits (about 10 seconds).

## Clips

`peak` is the decisive-moment phase. `v` is the no-slide ground speed in m/s for a 1.75 m person.

| group | clips |
|---|---|
| standing | idle, idle_shift, phone, text, talk, talk_big (peak .24), laugh (.36), listen, point (.40), wave (.40), crouch |
| moving | stroll v0.9, walk v1.35, walk_brisk v1.85, run v3.5, sprint v7.2 (.44), umbrella_walk v1.25, carry v1.1, push v0.95, skate v3.6, bike v5 |
| seated | sit, sit_talk, sit_drink (.50), sit_type, sit_read |
| crowd | clap (0), cheer (.42), jump_cheer (.50), dance, dance2, headbang (.45) |
| music | guitar, bass, drums (0), keys, sing (.62) |
| football | dribble v3 (.50), kick (.52), header (.50), gk_idle, gk_dive (.42), slide (.46), celebrate (.42) |
| news | raise_sign (.40), march v1.05, chant (.35), megaphone, speech (.50), interview, photograph |
| food | cook_wok (.42), chop (.50), plate, serve, drink (.48) |
| wedding | kiss (.50), hug (.45), bouquet_toss (.55), waltz |
| other | paint, water_hose |

## Tips

- Seats: put the root under the hips. Seat height is about 0.46 m.
- Hands (`hands.ts`, `handmap.ts`): one welded skin per hand with three joints per finger, 6,004 triangles for both in hero, 1,664 in mid, 724 in far. Creases, nails, tendons and veins come from two shared 1024 px maps made once in code (about 90 ms). Veins and wrinkles grow with age. The skeleton has 59 bones; the last finger joints are at the end, so older bone numbers did not move.
- Faces (`head.ts`, `materials.ts`): one signed distance shape per person, varied by sex, age and seed (4 base faces for children and old people, 8 for others; odd ones have broader noses and fuller lips and are picked more often for darker skin), slightly asymmetric, turned into a grid that is dense around eyes, nose and lips. Three shared maps made once in code (about 0.3 s) hold brows, lips, hairline, pores, wrinkles, redness and oily zones; the shader mixes them with the person's own skin tone. The merged distance body reads the first map (red male brow, green female brow, blue lips, alpha hairline), so keep those channels.
- Hair (`hair.ts`, `hairMaterial`): guide paths run from a parting, crown or tail to the hairline and past it. A solid inner cap follows them, and `hero` and `mid` add narrow strand cards on top (6.4k to 16k triangles in hero, still one draw call), plus flyaways and baby hairs. The cards share one 1024 x 256 strand atlas made in code, whose mips keep the coverage so hair does not thin out with distance. Edges use alpha to coverage live and a different threshold per sample in photos. Shading has a white and a tinted highlight along the strands, light through thin hair from behind, and darker roots. Beards are two short shells plus about 900-1,000 hair cards in hero. Long cuts with a parting get loose wisps over the edge of the fringe, and `buzz` fades into the skin colour at the hairline (`fade`). The cap is flat and dark where it hangs free, so it reads as depth under the cards. `far` keeps the old shells; merged people drop the cards and use the cap.
- Smiles also raise the cheeks, deepen the nose-to-mouth fold and narrow the eyes. Children have no folds, young people almost none; `age` controls them. The upper lid follows the gaze. `lookAt` aims the eyes from the solved head, so at weight 1 the pupils meet the target within about 1 degree.
- `curl` bends the little finger a bit more than the index, with a small difference per person; 1 is a closed fist.
- Cameras: `createCamera3D` stores its size in `userData.hold`. Attach one to `'head'` and play `photograph` (or call `camHold`): both hands follow that camera, wherever the stage put it (`grasp.ts`, worked out once per camera and place, 2-5 ms). A camera on `'chest'` works the same way, for looking at its screen. Something attached to a hand keeps its own grip underneath, and the fingers blend from one to the other.
- Phones: `text`, `phone` and `photograph` bring their own smartphone (`human/phone.ts`, 84 triangles, one draw call, shared) for `hero` and `mid` people. It shows only with the full model and goes away with the clip. Nothing is added when the right hand already holds an attached object or, for `photograph`, when a camera is on the head. `phone: false` in `HumanOpts` turns it off.
- `human.fret(guitar, { at, w })`: the left hand frets a `guitar` or `bass-guitar` prop wherever it is (`at` 0 body .. 1 nut). The props carry `userData.neck`. `fret(null)` lets go.
- `human.grasp('left'|'right', solids, { of, thumb, index, pre, max, w })` closes the fingers around boxes and cylinders until they touch. Call it once, when hand and prop are in place. It does not move the arm. `grasp(side, null)` lets go.
- Whatever is attached to `'left'` or `'right'` is held by itself (`grip.ts`): the fingers close round its real triangles, the thumb faces them, and a thing up to 3 cm off the palm (or up to 5 cm inside it) is laid into the palm. On the thing: `userData.noGrip = true` leaves the hand alone, `userData.noSeat = true` keeps the thing exactly where it was put. If the stage moves the thing in the hand, the fingers follow within half a second.
- `human.gripOn('left'|'right', object, { w, seat })` does the same for a thing of the world (a rail, a cup moved by the stage). The palm goes up to 3 cm to it. `w` is 0..1 or a function; without it the hand holds whenever the thing is in reach. `gripOn(side, null)` lets go. `grasp`, `fret`, phones and cameras go first.
- A grip takes about 5 ms the first time and is remembered per shape, place and size of hand. Nothing is solved per frame.
- Cups and books (`things.ts`): who plays `drink` or `sit_drink` with an empty right hand gets a mug, paper cup or glass, and `sit_read` with two empty hands a book or magazine, chosen by seed. It works for `hero` and `mid` people with the full model and goes away with the clip. The rim meets the lips of each face. `carry: false` in `HumanOpts` turns it off, for a stage that moves its own cup without giving it to the hand; `carry: 'mug' | 'paper' | 'glass' | 'book' | 'magazine'` names one. A hand with an attached thing, a `gripOn` or a `grasp` gets nothing.
- Seated hands (`sit`, `sit_talk`, the free hand of `sit_drink`) lie on the person's own thigh, over the real cloth or skirt (`lap.ts`). For the same in a `poseHook`: `setArm(p, side, x, y, z, { ..., auto: 2 })`; the place is then ignored.
- Wrists bend at most about 66 degrees back, 72 towards the palm, 30 to the thumb side and 40 to the little finger; beyond that the hand turns with the forearm. Hands with a camera, phone, `gripOn` arm or `root` pose are not limited.
- Photographed people arrive with clawed fingers in some scans; `fingers.ts` straightens them when a scan is loaded, and hands at rest hang half open, a little different for each person. Their light distance bodies keep separate fingers (about 700-900 triangles for both hands).
- Held props: in the hand frame +Y points to the thumb side and -Z along the fingers.
- `kick`: the ball is struck about 0.58 m ahead, 0.06 m right and 0.10 m up from the root.
- `gk_dive` goes to the keeper's right (+X at rotation 0). There is no left-hand version, so aim the shot to that side.
- One-shot actions: `setClip('kick', { once: true })`, then wait for `clipDone`.
- Portraits look best at 85 mm or longer with a key light 30-60 degrees off the lens axis.
- Give neighbours different seeds and `variant`s. A smile at weight 0.5-0.7 looks more natural than 1.

## Distance LOD

```ts
const h = autoLod(createHuman({ seed, lod: 'hero' }), { near: 12, far: 70 });
// every frame, before updating people:
setLodCamera(camera.position, camera.fov);
```

- Distances are metres at a 40 degree vertical fov and scale with zoom: at 10 degrees, `near: 12` reaches about 50 m.
- Closer than 0.4 x `near`: full model and its own shadow. Up to `near`: full model, with the merged body as the only shadow caster.
  Up to `far`: one merged draw that also casts the shadow. Beyond `far`: one draw, no shadow. There is 8% hysteresis.
- The choice is made inside `human.update(dt)`. A person who is never updated never switches; `update(0)` is enough.
- Until `setLodCamera` is called everyone stays at full detail. People without `autoLod` are unaffected.
- The merged body has flat garment colours (no plaid, florals or numbers) and no facial expression. Attached props are not merged.

## Photographed people from close by

The 38 photographed people came with hair painted on the skull or a few solid locks, and with few triangles. `loadScans(names)` adds what a long lens needs, in up to three background workers (`grow.worker.ts`), about 90 ms per person, all 38 in 3.5 s. If a worker fails, the people look as they came.

| file | what it does |
|---|---|
| `grow.ts` | grows strands out of the painted hair: the picture tells where hair is, how it is combed and what colour it has |
| `strands.ts` | who wears it how (`COMB`, one line per person), the worker pool, how strands are drawn, `roundOff()` |
| `smooth.ts` | rounds off skulls, ears, fingers and clothes: an edge is split where it is more than 0.25 mm (hands 0.22, skin 0.6, cloth 1.4) off the curve. Points of the same place stay together, open borders stay where they are |
| `skin.ts` | tucks skin into sleeves and collars, and blends colour and relief across the seams of the picture |
| `hat.ts` | a map of how far out a hat or a coat lies in every direction; hair stays under the hat, shirts stay inside the coat |
| `fingers.ts` | repairs a scan when it is loaded: clawed fingers, broken shading at the neck (`mendNeck`), cloth that the picture marks as skin (`mendSkin`) |
| `pair.ts` | `headOn()` sews one person's head on another's body: throat and nape of the head meet the collar of the body |
| `drape.ts` | aprons and coats that follow the real body and what is worn on it (`Outline`, `layApron`, `layCoat`, `roundCoat`) |
| `scarf.ts` | a wool scarf laid round the real collar, with two fringed ends (`layScarf`) |
| `straps.ts` | backpack straps, a shoulder bag (`layTote`) and the chin strap of a cycle helmet (`layChin`), laid on what is worn |

- `scan.body`, `scan.head` and `scan.hair` stay the light versions: distance bodies and crowds are built from them. The near model draws `fine(scan.body)` and `snug(scan.head)`, or `fine(scan.head)` on somebody else's body, whose collar it does not know.
- How many strands are drawn follows from the size of the head in the picture: each is about a pixel wide, from 40,000 in a portrait down to none when a pixel covers a centimetre. The painted hair takes over in between, so nothing pops.
- In a crowd the twelve nearest people wear real strands too (`wigs` in `crowd.ts`).
- `setDetail(quality)` in `src/core/detail.ts`: low has no strands and no rounding, medium 60 % of the strands.
- Clothes under a drawn coat are drawn in and hidden, but only up to 3 cm before the wrist (`pastWrist` in `scan.ts`): cuffs and gloves come out of the sleeve in their real shape.
- Dye: light cloth takes it evenly for people listed under `pale` in `scan.ts`. If a new outfit shows undyed patches, look at `mendSkin` first; the picture calls them skin.
- Pockets, bands, straps and buttons of drawn clothes are placed on the real triangles of the garment (`onCloth` in `garments.ts`), so call them after `torso()`.
- Arms keep out of what hangs at the side: `besideBag` for a shoulder bag (any clip), `besideCoat` for a coat (walking and running clips only).
- Low quality keeps the light versions of all of these; they have to look right there too.
- A material that is patched for a stage has to find `#include <clipping_planes_fragment>`; the shadow code of skin, cloth and hair is written out and has no `#include` left to replace.

## Two-person clips

Put both roots on the same ground, facing each other (yaw and yaw + PI), and start both with the same `phase`.
Sizes below were tuned for a man of 1.79 m and a woman of 1.67 m; the clips have a different part for each `sex`.

| clip | distance between roots | sideways |
|---|---|---|
| kiss | 0.34 m | none |
| hug | 0.33 m | each person 0.05 m to their own right (0.10 m in total) |
| waltz | 0.44 m | none; rotate the pair around its midpoint |

```ts
const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx; // facing and right of person A
A.root.position.set(cx - fx * gap / 2 + rx * side, y, cz - fz * gap / 2 + rz * side); A.root.rotation.y = yaw;
B.root.position.set(cx + fx * gap / 2 - rx * side, y, cz + fz * gap / 2 - rz * side); B.root.rotation.y = yaw + Math.PI;
```

Call `lookAt(null)` on both during these clips. Same-sex pairs play the same part twice, so arms will overlap.

## Known limits

- A sharp turn at full walking speed can lift both feet for a moment. Crowd people play the plain clip without locked feet.
- People updated less often than they move (street actors beyond about 14 m) slide between updates.
- The photographer's trousers show through the boots at the ankle.
- Hair of drawn people: single strands are not modelled, so very tight close-ups show ribbons and slightly dotted edges in the live view (photos smooth them). The headband of headphones sinks into thick hair on top. Distant (`far`, merged, crowd) hair is still smooth shapes.
- Sleeves still crease at the armpit when arms are folded or raised.
- Close-ups of very light skin still look a little smooth. People who share a base face look related.
- Full beards have small notches under the lower lip.
- In `hug` the woman's arm cuts slightly into the man's sleeve. In `waltz` a full wedding skirt overlaps the partner's legs, and hands meet within 5-8 cm.
- Striped tops do not line up between sleeve and body.
- No outfit passes a triangle budget check automatically; count them if a stage has many heroes.
- Crowd people beyond the close tier have painted, simple faces. Use real people for anyone the player is meant to photograph.
- Fingers close only round things that are attached, or given to `gripOn` or `grasp`; near anything else they follow `curl` and can enter it. With a camera at the eye the right wrist is bent by about 80 degrees, because the arm folds so close to the shoulder. Skinned things (animals, other people) are never gripped.
