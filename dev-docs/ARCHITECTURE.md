# Photography Master: architecture & rules (read fully before coding)

A 3D browser game that teaches photography. The player is a photographer walking through 8 realistic open stages, choosing any camera + lens.
Three.js r187 (WebGL2) + TypeScript + Vite. Target machine: Apple M1, 1440x810, 60 fps at `high`.

## Hard rules
1. **No downloaded assets, ever** (user decision). No model/texture/HDRI/font/audio files, no CDN, no fetching, no extracting assets from npm packages, no new npm dependencies. Everything is generated in code (geometry, canvas/shader textures, WebAudio synthesis).
2. **Stay in the files you own.** `src/core/**` belongs to the lead (exceptions are stated in your brief). If you need a core change, make the smallest possible one only if truly blocking, and report it; otherwise report the request.
3. **Determinism**: world state advances ONLY through `update(dt)`. Never use performance.now()/Date.now()/Math.random() for world state or animation (use the given Rng / accumulate dt). The photo capture calls update many times with tiny dt inside one exposure; a long exposure must produce real light trails.
4. No real brands, logos, team names, trademarks, or real people. Invent fictional names.
5. TypeScript strict; `npx tsc --noEmit` must be clean for your files. Other agents edit in parallel: ignore errors in files that are not yours. No git commits (the lead commits).
6. Units: metres. 1 unit = 1 m. Front of any character/animal/vehicle at rotation 0 faces **-Z** (yaw 0 looks down -Z; positive yaw turns left).
7. Colour: renderer outputs linear HDR; the pipeline does AgX tone mapping, bloom, exposure. Scene lighting is authored so `exposure = 1` looks right. Emissives may exceed 1 (lamps 5..40). Set `colorSpace = SRGBColorSpace` on colour canvases. NEVER use `toneMapped` tricks.
8. Shared materials/textures cached at module level must set `userData.shared = true` on both material and textures (stage unload disposes everything else).
9. Performance per stage at `high`: post-processing already takes ~9 ms, so stage CONTENT must stay <= 6 ms GPU and <= 4 ms JS per frame on an M1: aim for <= 350 draw calls and <= 1.5 M triangles in view. InstancedMesh/merged geometry, `quality.density`, chunked culling. Only things that matter cast shadows. update(dt) must be cheap: slow shutters call it up to ~280 times per photo.

## Testing (mandatory, iterate visually)
`node tools/shot.mjs --stage street --view all` etc. (read its header). It uses real Chrome + GPU, has a 2-slot global lock, prints errors, draw calls. LOOK at every image with the Read tool and critique it like an art director comparing to a real photograph; fix; repeat. For kits, make your own test page `tests/<kit>.html` + `src/tests/<kit>.ts` and shoot it with `--html tests/<kit>.html --t 3 --out <kit>` (reuse `RenderPipeline` from core so you see final tonemapped output; it has setScene/setSize/render(optic, dt)). Downscale images you read if you look at many. Stop only processes you started.

## Layout
- `src/core/types.ts` all contracts (Subject, StageDef, StageContext, Mission, CameraBody, Lens, PhotoMeta...). `game.ts` orchestration, `pipeline.ts` rendering + capture, `player.ts`, `colliders.ts`, `exposure.ts`, `analyse.ts`, `events.ts`.
- `src/kits/*` reusable world building blocks. `src/stages/<id>.ts` (+ optional folder `src/stages/<id>/`). `src/ui`, `src/audio`, `src/learn`, `src/data`.

## Baked bounce light
Every stage has a 3D grid of indirect light in `src/assets/gi/<stage>.bin`: how much sky is seen from each point, light thrown back by ground and walls, glow of signs, windows and lamps. All lit materials read it instead of the flat light of the whole sky (`src/core/gi.ts`); people and cars that walk through it are lit by it too. So: no fill lights to brighten corners, they are lit by what is around them.
- After changing walls, big objects, sky, sun or lamps of a stage: `node tools/bake-gi.mjs street` (one to two minutes per stage, `--fast 1` for a try). Area and grid size per stage are at the top of that file, the method is described in `src/core/gibake.ts`.
- `scene.userData.giLamps` lists all lamps of a stage that has more lamps than real light objects (street). `scene.userData.giStates` + `scene.userData.gi.mix` are for light that changes with time (nature: three moments of the morning; event: one grid per chapter).
- `?nogi` in the address shows a stage without it.

## Kit APIs (exact names; owners may add optional params/exports but must keep these)
```ts
// kits/sky.ts  (rendering agent)
interface SkyOpts { sunElevation: number /*deg*/; sunAzimuth: number /*deg, 0 = -Z, 90 = +X*/; turbidity?: number; clouds?: number /*0..1*/; cloudType?: 'cumulus'|'cirrus'|'overcast'; night?: boolean; stars?: number; moon?: boolean; cityGlow?: number; horizon?: number /*colour haze tint*/ }
interface LightRig { sun: THREE.DirectionalLight; sky: THREE.Mesh; env: THREE.Texture; sunDir: THREE.Vector3; sunColor: THREE.Color; update(dt, focus: THREE.Vector3): void /* shadow frustum follows focus, texel-snapped */; setWetness(v: number): void; dispose(): void }
createSky(ctx: {scene, renderer, quality}, opts: SkyOpts & { sunIntensity?: number; envIntensity?: number; fogDensity?: number; fogColor?: number; shadowRange?: number }): LightRig   // physically based sky dome + clouds + PMREM env from it + sun + aerial fog
createGodRays / createLightCone(opts:{pos,dir,length,angle,color,intensity}): THREE.Mesh   // cheap volumetric beam (stage lights, street lamps in mist)
createRain(opts), createDust(opts), createSteam(opts), createFireflies(opts): { object, update(dt, cameraPos) }

// kits/materials.ts (architecture agent) — cached procedural PBR sets (albedo+normal+roughness, tileable, 512..1024px, generated on canvas/typed arrays, <60ms each)
mat(name: MatName, opts?: { color?: number; scale?: number /*metres per tile*/; roughness?: number; wet?: number; worldUV?: boolean }): THREE.MeshStandardMaterial
type MatName = 'asphalt'|'asphalt-wet'|'cobble'|'paving'|'concrete'|'brick'|'brick-painted'|'plaster'|'stucco'|'marble'|'tile-white'|'tile-floor'|'wood-planks'|'wood-floor'|'wood-dark'|'wood-table'|'metal-painted'|'metal-brushed'|'metal-rust'|'corrugated'|'glass'|'fabric'|'leather'|'canvas-awning'|'grass'|'dirt'|'sand'|'gravel'|'rock'|'paper'|'plastic'|'gold'|'chalkboard'
makeTexture(w,h, draw:(ctx2d)=>void, o?): THREE.CanvasTexture ; signTexture(text, style): THREE.CanvasTexture ; heightToNormal(...)
// kits/architecture.ts
createBuilding(rng, opts:{ w, d, floors, style:'brownstone'|'haussmann'|'glass-tower'|'brick-loft'|'modern'|'civic'|'japanese'|'warehouse', shop?: {name, kind, awning?: number, lit?: boolean}, lit?: number /*0..1 share of lit windows*/, night?: boolean, signs?: boolean }): { group: THREE.Group; height: number }  // real relief: recessed windows w/ parallax interiors, cornices, sills, AC, pipes, doors
createRoad(opts), createSidewalk(opts), createSkyline(rng, opts:{radius,night,...}): THREE.Object3D
batch(root: THREE.Object3D): THREE.Object3D // merges static meshes by material to cut draw calls

// kits/props.ts + kits/vehicles.ts (props agent)
prop(name: PropName, rng?, opts?): THREE.Group  // 'street-lamp','bench','trash-bin','traffic-light','hydrant','bollard','cafe-table','cafe-chair','umbrella','planter','bike','fixie','newspaper-box','bus-stop','phone-booth','mailbox','barrier','cone','market-stall','crate','barrel','speaker','stage-truss','mic-stand','podium','tripod','video-camera','tv-light','cooler','food-truck','string-lights','bookshelf','record-player','vinyl-crate','espresso-machine','laptop','sofa','armchair','pendant-lamp','neon-sign','aframe-sign','flag','banner','tent','picnic-table', 'skateboard','guitar','umbrella-open','suitcase','stroller','ladder','camera-body' ...
createVehicle(kind:'sedan'|'taxi'|'suv'|'van'|'bus'|'police'|'ambulance'|'firetruck'|'scooter'|'motorbike'|'safari-jeep'|'news-van'|'vintage-car', rng, opts?:{color?}): Vehicle { root, length, setLights(head:boolean, brake:boolean, siren?:boolean), update(dt, speed) /* wheels spin */ }
createCamera3D(body: CameraBody, lens: Lens): THREE.Group // real-scale 3D model for hero hands and gear menu

// kits/human.ts (character agent)
createHuman(o: HumanOpts): Human
interface HumanOpts { seed: number; sex?: 'm'|'f'; age?: 'child'|'young'|'adult'|'old'; height?: number; build?: number /*0 slim..1 heavy*/; skin?: number /*0..1 tone*/ ; hair?: {style: HairStyle; color: number}; beard?: boolean; glasses?: boolean; outfit?: Outfit; lod?: 'hero'|'mid'|'far' }
type Outfit = { kind: 'casual'|'hipster'|'business'|'coat'|'dress'|'football'|'goalkeeper'|'referee'|'chef'|'waiter'|'police'|'firefighter'|'reporter'|'protester'|'raincoat'|'summer'|'musician'|'wedding-dress'|'tuxedo'|'ranger'|'hiker'|'photographer'|'kimono'|'hoodie'; colors?: number[]; number?: number; name?: string; hat?: 'cap'|'beanie'|'fedora'|'chef'|'helmet'|'straw'|'none'; bag?: 'backpack'|'tote'|'none'; scarf?: number }
interface Human { root: THREE.Group; height: number; setClip(name: ClipName, o?: { fade?: number; speed?: number; phase?: number; once?: boolean }): void; clip: ClipName; clipTime: number; clipPhase: number /*0..1*/; update(dt: number): void; headWorld(out): Vector3; facing(out): Vector3; lookAt(p: Vector3 | null, weight?: number): void; attach(o: Object3D, hand: 'left'|'right'|'head'|'back'|'chest'): void; setExpression(e: 'neutral'|'smile'|'laugh'|'shout'|'sad'|'surprise'|'sing', w?: number): void; bounds(out: Box3): Box3; dispose(): void }
type ClipName = 'idle'|'idle_shift'|'phone'|'text'|'walk'|'walk_brisk'|'stroll'|'run'|'sprint'|'sit'|'sit_talk'|'sit_drink'|'sit_type'|'sit_read'|'talk'|'talk_big'|'laugh'|'listen'|'point'|'clap'|'cheer'|'jump_cheer'|'dance'|'dance2'|'headbang'|'drink'|'guitar'|'bass'|'drums'|'sing'|'keys'|'dribble'|'kick'|'header'|'gk_idle'|'gk_dive'|'slide'|'celebrate'|'raise_sign'|'march'|'chant'|'megaphone'|'wave'|'crouch'|'photograph'|'interview'|'speech'|'cook_wok'|'chop'|'plate'|'serve'|'kiss'|'hug'|'bouquet_toss'|'waltz'|'umbrella_walk'|'skate'|'bike'|'paint'|'water_hose'|'carry'|'push'
humanSubject(h: Human, o: {id, label, tags, interest, action?: ()=>{name,intensity}|null, velocity?}): Subject
createCrowd(rng, o:{ positions: {x,y,z,yaw}[]; mode: 'stand'|'sit'|'cheer'|'dance'|'walk'; palette?: number[]; outfit?: ... }): { object: THREE.Object3D; update(dt): void; setEnergy(e:number): void }  // thousands of GPU-animated people in <= 6 draw calls
class Walker { constructor(h: Human, path: Vector3[], o:{speed, loop, clip?}) ; update(dt, colliders?, player?) }  // path following with foot-speed-matched walk, avoidance
// kits/hero.ts
createHero(gear): Hero // the photographer, 3rd person: camera on strap, raises it to the eye when aiming

// kits/animals.ts (animal agent)
createAnimal(species: 'elephant'|'elephant-calf'|'lion'|'lioness'|'zebra'|'giraffe'|'gazelle'|'cheetah'|'rhino'|'buffalo'|'hippo'|'warthog'|'meerkat'|'vulture'|'flamingo'|'eagle'|'heron'|'kingfisher'|'duck'|'deer'|'fox'|'rabbit'|'squirrel'|'butterfly'|'bee'|'pigeon'|'dog'|'cat'|'horse', o?: { seed?: number; scale?: number }): Animal
interface Animal { root; species; setClip(name: 'idle'|'graze'|'drink'|'walk'|'trot'|'run'|'alert'|'rest'|'fly'|'glide'|'attack'|'roar'|'feed'|'splash'|'swim'|'groom', o?); clip; update(dt); headWorld(out); facing(out); bounds(out); height; speeds: Record<string, number> /* m/s matching foot speed */ ; dispose() }
animalSubject(a: Animal, o): Subject
createFlock(species, count, rng, o): { object, update(dt), scatter(from: Vector3): void } // instanced birds

// kits/terrain.ts, kits/vegetation.ts, kits/water.ts (nature agent)
createTerrain(o:{ size, segments, height:(x,z)=>number, layers: {mat: 'grass'|'dirt'|'rock'|'sand'|'snow'|'forest'|'savanna'|'gravel', weight:(x,z,h,slope)=>number}[] }): { mesh, heightAt(x,z), dispose }
createGrass(o:{ area, heightAt, density, height, color, tip?, wind, mask?, flowers? , cards? }): { object, update(dt, cameraPos) }  // GPU wind, distance fade, player-following tiles
createTree(species:'oak'|'pine'|'birch'|'plane'|'maple'|'acacia'|'baobab'|'cherry'|'palm'|'cypress'|'olive'|'dead'|'willow', seed, o?): THREE.Group
scatter(species, transforms[], o): { object, update(dt) }  // instanced trees with 3 LODs/impostors + wind
createRock(seed,o), scatterRocks(...), createFlower(kind, seed) /* macro-quality hero flowers */, scatterFlowers(...), createBush, createReeds, createFern, createMushroom, createIvy(...)
createWater(o:{ size, shape?, level, flow?, color, clarity, waves, renderer, scene }): { mesh, update(dt) }  // fresnel, reflection (env or planar), depth-tint, foam at shore
createWaterfall(o)
```

## Quality bar
Reference: a modern first-person photo game (Pokémon Snap's play + Firewatch/Shinkai-level lighting + realistic PBR). Whatever the camera points at must reward a close look with an 85mm lens: bevels, relief, dirt, small asymmetries, varied colour. Nothing may look like an untextured primitive. Light is the hero.
