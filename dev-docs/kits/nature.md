# kits/terrain.ts, kits/vegetation.ts, kits/water.ts

Everything is generated in code. All systems take `update(dt)`; nothing reads the clock. Transforms are `Placement { x, y, z, yaw?, scale? }`, with `y` = `terrain.heightAt(x, z)`.

## Terrain
```ts
createTerrain({ size, segments, height(x,z), layers: [{ mat, weight(x,z,h,slope), color?, scale? }],   // max 8 layers
  cx?, cz?, waterLevel?, castShadow?, chunk? = 32, meadowColor?, wet?(x,z) })
  -> { mesh, heightAt(x,z), normalAt(x,z,out?), slopeAt(x,z), dispose() }
erodedFbm(x, z, oct = 8, seed = 0)   // mountains; output has a soft ceiling, so peaks do not become needles
```
`mat`: grass dirt rock sand snow forest savanna gravel. `slope`: 0 flat .. 1 vertical.
- Include a `rock` layer if there is steep ground: it takes over above roughly 55-70 degrees, whatever the weights say. Without one, loose layers are projected from the side.
- `waterLevel` paints the wet shore band. `meadowColor` is what grass looks like from afar: match it to the `createGrass` colours.
- A heightfield cannot overhang. Hide cliff feet with rocks and ferns.

## Grass
```ts
createGrass({ area: half | {minX,maxX,minZ,maxZ}, heightAt, density? = 320, height? = .35, color?, tip?, dry?, dryness? = .12, wind?, mask?(x,z),
  flowers?: [{ kind, density, color?, patch?, height? }], range? = 110, quality?, width?, seed?, clump? }) -> { object, update(dt, cameraPos), dispose() }
```
Flower kinds: daisy poppy buttercup cornflower lupin clover gentian seed. These are low-poly fillers; put `createFlower` where the player shoots macro.
Pass `quality: ctx.quality`. Always put a `grass` terrain layer underneath. Savanna: `{ color: 0x8a7a3c, tip: 0xc9b06a, dryness: .6 }`. Long lenses get finer grass automatically.

## Trees
```ts
createTree(species, seed, { height?, leafColors?, foliage?, castShadow? }) -> Group        // userData.height, userData.tris
scatter(species, Placement[], { ...TreeOpts, seed?, variants? = 3, lodBias?, shadowRange? = 70, range? }) -> { object, update(dt, cameraPos?), models }
trunkRadius(species)                                                                       // colliders
```
Species: oak pine birch plane maple acacia baobab cherry palm cypress olive dead willow. Autumn: `leafColors: [0xc8741e, 0xd9962e, 0xa8481c]`.
Use `scatter` from three trees up. `lodBias` below 1 is cheaper.

## Bushes, ferns, reeds, ivy, mushrooms, rocks
```ts
createBush(seed, { kind?: 'shrub'|'boxwood'|'dry'|'alpine', height?, width? = 1.6, ...TreeOpts })   scatterBushes(Placement[], opts)
createFern(seed, opts?)                                                                    scatterFerns(Placement[], opts)   // range 90
createReeds(seed, { height? = 1.9, count?, radius?, cattails?, color? })                   scatterReeds(Placement[], opts)   // range 160
createIvy(seed, { width, height, density?, climb?, colors?, allow?(x,y), hang? })          // on the plane z = 0, leaves toward -Z
createMushroom('amanita'|'bolete'|'chanterelle'|'mycena', seed, { count?, scale? })
createRock(seed, { size? = 1, moss?, lichen?, color?, round?, flat? = .7, strata?, detail?, wet? }) -> Mesh
scatterRocks(Placement[], { ...RockOpts, variants?, seed?, normalAt?, range?, lodBias? })
```
All `scatter*` return `{ object, update, ... }`: add `object` and call `update` every frame. Sink rocks by about 15% of their size.

## Macro flowers
```ts
createFlower(kind, seed, { color?, open? = 1, stem?, dew? = 26 }) -> Group                 // userData.head (local Vector3 to focus on), userData.radius
scatterFlowers(kind, Placement[], { ...FlowerOpts, variants?, seed?, range? })             // no dew
```
Kinds: poppy daisy gentian edelweiss lupin sunflower lily tulip waterlily. The sunflower faces -Z. Checked at 100 mm from 0.3 m.

## Water
```ts
createWater({ level, size? | shape?: [{x,z}] | path?: [{x,z,w,y?}], cx?, cz?, flow?, color?, clarity? = 3, waves? = .25, renderer?, scene?, heightAt?, depth?,
  reflection?: 'planar'|'env', reflectionScale? = .42, foam?, caustics?, rain? }) -> { mesh, update(dt), splash(x,z,strength?), setRain(0..1), dispose() }
createPuddles({ spots: [{x,y?,z,r}], seed?, heightAt?, color?, rain?, renderer?, scene?, level?, waves? }) -> Water
createWaterfall({ top, width, height, yaw?, flow?, seed?, mist?, quality?, ledges? }) -> { object, update(dt), dispose() }   // falls toward -Z rotated by yaw
setWind(strength 0..1, dir?)                                                               // shared by grass, trees, flowers and water
```
- Mirror reflections need `renderer` and `scene`, and redraw the scene: one planar water per view, `reflection: 'env'` for the rest. `object.userData.noReflect = true` keeps clutter out of the mirror.
- Pass `heightAt`, or there is no depth tint and no shore foam.
- Waterfall: about 1/2 s gives silk, 1/1000 s frozen drops.

## Cost
Bench: Apple M1, 1440x810, pixel ratio 1, `high`, AO on; whole frame, best of 10 runs of 8 frames, other jobs running on the machine. An empty scene with sky costs about 4.5 ms.

| view | calls | tris | ms |
|---|---|---|---|
| flower meadow wide / low | 125 / 107 | 2.07 M / 1.73 M | 14.5 / 11.8 |
| 300 pines + ferns, bushes, rocks, grass | 208 | 2.38 M | 21.8 |
| **meadow + 300 pines + mirror lake** | 283 | 2.32 M | 21.3 |
| same, from the shore | 251 | 1.93 M | 17.6 |
| waterfall / river | 159 / 165 | 1.28 M / 1.34 M | 14.6 / 17.1 |
| pond with reeds and lilies | 173 | 1.59 M | 12.0 |

**These heavy scenes do not meet the 11 ms budget at `high`.** At `medium` the forest takes 16.3 ms and the lake meadow 17.0; at `low` the noon meadow takes 8.4.
What helps, best first: fewer pixels (lower `pixelRatio`), one planar water at most, fewer trees close to the camera (foliage overdraw), `shadowRange: 35` (1.2 ms in the forest), lower grass `density`.
Build time: terrain 0.4-0.9 s, grass 50 ms, one tree 0.1-0.15 s, a scatter 0.1-0.2 s.

Bench page: `tests/nature.html?s=meadow|tree|forest|flowers|plants|lake|fall|pond|puddle|terrain&k=<species>&p=noon|golden|side|overcast&lv=high|medium|low`.
