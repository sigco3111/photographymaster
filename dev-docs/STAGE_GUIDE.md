# Stage builder guide
You own `src/stages/<id>.ts` and `src/stages/<id>/**` only. Read docs/ARCHITECTURE.md, src/core/types.ts, src/ui/stagecards.ts (match title/place/genre) and docs/kits/*.md (sky, arch, human, animals, nature, props, audio, learn; a missing doc means that kit is still being finished: read its source for what exists, code against the documented API, and re-shoot when it lands). Never edit kits/core: if a kit has a bug or gap, work around it locally and report it.

## What a stage must be
- An open area you can WALK for several minutes (roughly 120-300 m across) with 4-6 distinct spots, sightlines, foreground/background layering, elevation or framing opportunities (doorways, arches, reflections, stairs), and natural world edges (never an invisible wall in the open or a visible void). Every solid thing has a collider; the player never gets stuck; spawn faces a wow composition.
- A living place: authored scenarios with routines, not random idling. People/animals have purpose, react a little to the player, and produce DECISIVE MOMENTS on a repeating but varied schedule (each roughly every 15-60 s, so a player never waits long), exposed through Subject.action {name, intensity peaking at the moment}.
- Everything interesting is a Subject with good tags (incl. light tags such as 'backlit','golden','neon'), tight bounds, correct focus point, velocity for movers. 25-80 subjects.
- 7-9 missions rising in difficulty that teach the genre's real craft (use src/learn/checks.ts helpers; order conditions in the order you'd teach them). Each has a crisp brief, three hints from nudge to near-solution with concrete settings, a lesson, an article id, recommended ranges, and target() for the "show me where" marker (live position of a moving subject). All must be achievable: PROVE it by writing a scripted playtest (tools/shot.mjs --eval, or your own small script in tests/play-<id>.mjs modelled on tools/shot.mjs and using the same lock) which, for each mission, positions the player at a reachable place, uses sensible gear/settings, waits for the moment and takes an actual photo that passes; and check that a careless shot does not pass.
- Light is the hero: use createSky presets as a start and art-direct. Exposure 1 must look right; set env.ev100 realistically for the scene (noon 15, golden 12-13, floodlit stadium 9-10, night market 6-7, concert 7-8) so real settings trade-offs matter.
- Sound: ctx.sound for positional sources and moments.
- `viewpoints`: 8+ named, including every hero composition.
- Determinism: only update(dt). Cheap: far away things update less.

## Performance
Content budget from ARCHITECTURE.md rule 9. Use batch(), instancing, createCrowd for background people, 'hero' LOD humans only near the paths, a handful of real lights (<= 6 point/spot lights affecting a view, <= 1 extra shadow caster besides the sun), and distance culling. Load time under ~8 s with meaningful ctx.progress labels.

## Process
Block out → light → populate → moments → missions → polish. Shoot all viewpoints often (`node tools/shot.mjs --stage <id> --view all`), also real photos (`--photo 1 --focal .. --ap .. --pos ..`), and LOOK at them as a picky photo editor: would this be mistaken for a frame of a AAA game? Fix emptiness, uniform colour, floating/intersecting objects, bad scale, flat light, repeated clones, visible world edge. Do at least five full look-and-fix rounds. Test walking routes with the input API (game.input.hold('KeyW', true) and game.step).
Finish with a short report: contents, missions + playtest proof, measured draw calls/tris/frame time, kit problems found, known gaps.
