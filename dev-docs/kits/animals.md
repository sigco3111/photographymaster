# Animals kit (`src/kits/animals.ts`)

Procedural animals: continuous skinned meshes, per-pixel coats, IK gaits. No assets. Metres, front = -Z at rotation 0, feet at y = 0. World state changes only through `update(dt)`; same seed + same calls = same pose.

## API
```ts
createAnimal(species, { seed?, scale? }): Animal            // hero, skinned
animalSubject(a, { id, label?, tags?, interest?, action?, velocity?, visible? }): Subject
createFlock(species, count, rng, FlockOpts): Flock          // instanced birds / insects
createHerd(species, count, rng, { center?, radius?, heightAt?, march?, shadows?, lod?, spacing? })
speciesIds(); buildSpecies(id, lod = 1)                     // call buildSpecies at load time to pre-build
```
**Animal**: `root, species, label, clip, height, length, speeds, time, phase, spray`, `setClip(name, {fade, speed, phase, once})`, `update(dt)`, `headWorld(out)` (between the eyes), `facing(out)`, `bounds(out)`, `lookAt(worldPoint | null)`, `setGround((x, z) => y)`, `tipWorld(out)` (trunk tip), `lod` (0 hero, 1 mid, 2 far), `setLod(0|1|2|null)`, `dispose()`.

**FlockOpts**: `center, radius, mode: 'ground'|'wade'|'swim'|'air', heightAt, altitude, orbit, settle (s before landing), shadows, lod, blocked(x, z)`.
**Flock**: `object, update(dt), scatter(from, power), airborne (0..1), position(i, out), bounds(out), centre(out), count, dispose()`.

**Species**: elephant, elephant-calf, lion, lioness, lion-cub, zebra, giraffe, gazelle, cheetah, rhino, buffalo, hippo, warthog, meerkat, deer, fox, rabbit, squirrel, dog, cat, horse, flamingo, heron, pigeon, duck, eagle, vulture, kingfisher, butterfly, butterfly-blue, butterfly-white, bee.

## Moving an animal
The kit never moves the root. Travel at `a.speeds[clip]` (times the clip `speed`) along the heading or the feet slide:
```ts
a.setClip('walk'); const v = a.speeds.walk;
a.root.position.x -= Math.sin(yaw) * v * dt; a.root.position.z -= Math.cos(yaw) * v * dt;
a.root.position.y = heightAt(x, z); a.update(dt);           // plus a.setGround(heightAt) once, on uneven ground
```
Speeds m/s (walk / trot / run): elephant 0.95 / - / 2.9 (never gallops), lion 1.2 / 3.7 / 9.2, zebra 1.4 / 3.6 / 10.5, giraffe 1.6 / 2.8 / 7.7, gazelle 0.9 / 2.5 / 8.2, cheetah 1.2 / 3.2 / 17.2. Fliers also have `fly`, `glide`; duck, hippo, flamingo `swim`.

## Clips
| clip | notes |
|---|---|
| idle, alert | breathing, blinking, ear flicks, tail. `alert` on meerkat, rabbit, squirrel = upright sentinel |
| graze, drink | muzzle solved to reach the ground. Giraffe grazes high and splays its legs to drink. Eagle and vulture stop 0.13-0.24 m up: put a carcass there |
| walk, trot, run | species footfall order; run has suspension + spine flexion |
| rest | lying; elephant and rhino stay standing |
| roar, attack | use `once: true` (3.4 s / 1.3 s, then idle). Cats, dog, fox, hippo have a real mouth cavity. Roar peak 0.6-2.6 s |
| feed, splash | elephant trunk to mouth (6.5 s loop) / overhead spray (5 s loop): emit particles at `tipWorld` while `spray > 0`. Other species: browsing / shaking |
| groom, swim, fly, glide | `swim`: root.y = water surface |

## Water
After `setClip('swim')` the animal is afloat: `root.position.y` is the water surface and `setGround` is ignored, so a terrain sampler may stay set. `roar`, `splash` and `alert` started from `swim` stay afloat (hippo: body low, yawn at the surface); a `once` clip returns to `swim`. Any other clip stands on the ground again. Exception, for older callers: if `setGround` returns exactly `root.position.y` when the clip starts, the animal stands on that height.

## Detail levels
Automatic. Each camera that draws an animal reports its size on screen (focal length counts) and the next `update()` picks the mesh: hero above 17 % of the picture height, mid down to 6.5 %, far below. Same skeleton and draw calls. Animals nobody draws keep their level. `InstancedAnimals`, `createHerd` and `createFlock` switch as a group, by their nearest member, below 8.5 %. Force one with `setLod`.
`createAnimal('lioness', { scale })` below 0.62 uses the `lion-cub` mesh (bigger head, short muzzle); `species` stays `lioness`.

## Light on coats
`coat.fur` is the length of the fur on the hero mesh in metres (`furFine`: how many times thinner the strands are) and `coat.ribs` lets the rib cage show through. `QuadSpec.lean` and `relief` (or `S.relief([...])` while sculpting) shape the mesh itself: see the comments there.
The coat shader lights rims from both `SunLight` (the sky kit) and `DirectionalLight`. Bare hides get a warm edge when they stand against the sun; `BACKLIGHT.value` (default 1.6) sets its strength for all animals. A stage that adds its own rim must set `material.userData.rimmed = true` before the first render; the kit's hide rim then stays out. Vertices with roughness 1 (`v.rough = 1`) are matt: no sun glare and no rim.

## Costs
- Hero: 2 draw calls (body + fur/feathers) + shadow pass. 12.8-15.0k triangles for mammals (lion 14.4k) (mid 5.2-6.8k, far 2.8-3.9k), 6.7-10.2k birds (mid 2.8-4.6k, far 1.8-2.6k), 3.6-5.7k insects.
- First build of a species, all three levels: 10-120 ms, later instances 0.1-0.3 ms. `update` about 0.01 ms.
- Flock or herd: about 2 draw calls + shadows; 2.1k (pigeon), 2.9k (flamingo), 3.5k (zebra) triangles each. Flock of 80: 0.02-0.04 ms.

## Tips
- Pre-build at load: the first build of several species in one frame hitches.
- Heroes within ~40 m, `createHerd`/`createFlock` behind them.
- Pass different `seed`s: size, tint, pattern and timing vary.
- Portraits: 3/4 view is the strongest angle for every mammal; frame the whole head. Cats look most feline from 3/4 or side.
- Low, warm side or back light shows the fur rim and hide relief best.

## Known limits
- Mane locks (lion, stag) are cards: single strands show at face-filling size. The house cat still has the older, simpler head.
- Horn, tusk and ear outlines show slight facets in extreme close-ups.
- Rabbit and squirrel hops: planted feet slip 4-9 % of a stride, toes dip 2-3 cm at full run.
- Mouths of the other mammals only stretch slightly (chewing), so do not use `roar` close-up on them.
- Standing on a slope, elephant and giraffe feet can hover up to 4 cm (giraffe grazing 8 cm).
- The studio animates in fixed steps; crossfades between clips were not reviewed frame by frame.

Studio: `/tests/animals.html?sp=lion,zebra&view=side,34,head&clip=idle`, `&gait=walk`, `&ctx=1&yawd=150&mm=500&face=1&frame=0.5` (long-lens golden light; `look=1` eye contact, `bed=1.4` in water, `up=9` in the air), `&lod=0|1|2|each`, `?flock=pigeon&scat=0.5`, `?herd=zebra`.
