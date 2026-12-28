# Materials and architecture kit

Files: `src/kits/materials.ts`, `src/kits/architecture.ts`, `src/kits/arch/**`. Test page: `/tests/arch.html`.
Everything is procedural (surfaces are baked on the GPU on first use). Metres; building fronts face **-Z** at rotation 0; ground at y = 0.

## Materials

```ts
mat(name: MatName, opts?: MatOpts): THREE.MeshStandardMaterial      // cached by options, shared: never dispose or mutate, clone first
prewarmMaterials(names: MatName[]): Promise                          // bake during the loading screen
materialTextures(name) → { map, normalMap, orm, tile, avg }          // raw maps for your own shader
enhanceMaterial(m, { proj, tile, notile, macro, wet, heightInB, meanH, grime })
makeTexture(w, h, draw(ctx), { srgb, repeat, mipmaps, anisotropy, shared }): CanvasTexture
heightToNormal(src: Float32Array | HTMLCanvasElement, w, h, strength = 4, wrap = true): DataTexture
signTexture(text, style: SignStyle): CanvasTexture;  drawSign(ctx, x, y, w, h, text, style)
wetReflection, WET_REFLECT_PARS, WET_REFLECT_MAIN                    // planar reflection inputs for custom shaders
```

`MatName`: every name in the contract plus `tar`, `roof-tile`, `zinc`, `ashlar`.

`MatOpts`: `color` (the **average** colour of the result, not a multiplier), `scale` (metres per tile), `roughness`, `wet` 0..1,
`worldUV`, `proj` `'uv' | 'metric' | 'local' | 'world'`, `vertexColors`, `normalScale`, `macro`, `side`, `envMapIntensity`.

- No `scale`: the mesh UVs are used, one tile per 0..1.
- With `scale`: UVs are ignored and projected in object space, so boxes need no UV work and moving props do not swim.
- `worldUV: true`: static ground and walls that must line up between meshes.
- `vertexColors: true`: vertex colours become the average colour; alpha is 1 - grime.
- `wet`: about .3 damp, .6 to .7 rain with puddles, 1 flooded.
- `SignStyle`: `{ w, h, bg, fg, font, weight, border, sub, kind: 'painted'|'neon'|'enamel'|'chalk'|'led'|'plain', spacing, wear, stripe }`.

After changing a surface in `arch/surfaces.ts`, regenerate `arch/averages.ts` from `/tests/arch.html?m=dump`, otherwise `color` drifts.

## Buildings

```ts
createBuilding(rng: Rng, {
  w, d, floors, style,                       // 'brownstone'|'haussmann'|'glass-tower'|'brick-loft'|'modern'|'civic'|'japanese'|'warehouse'
  shop?: ShopOpts, lit?: number,             // share of lit windows, default .12 by day, .5 at night
  night?, signs?, sides?: { left, right, back }, color?, detail?   // detail 1 .. .2
}): Building
// Building = { group, height, w, d, boxes, lamps: Vector3[], shop?: { door, light, color, intensity } }   (local space)

ShopOpts = { name, kind, awning?: colour, lit?, color?: joinery, neon?, sub?, font?, blade?, style?: 'classic'|'modern'|'iron'|'japanese' }
ShopKind = cafe bakery books records clothes flowers grocery barber ramen bar restaurant electronics pharmacy gallery deli vintage bikes toys

addBuildingColliders(colliders, building)    // after placing the group; yaw only
gbToGroup(gb, name?)                         // advanced: turn a filled GB into meshes
archUniforms { kNight, kStreet, kInterior, kSkyline }
```

- `night` sets one global uniform: do not mix day and night buildings in a scene.
- `kStreet` is the distance in metres to the facades reflected in windows (default 17); set it to your street width.
- `sides`: set `left`/`right` for corner buildings; other sides are plain party walls.
- Lamps and shop windows glow but cast no real light. Put a few `PointLight`s at `shop.light` / `lamps` near the player.
- `civic`, `glass-tower` and `warehouse` were not designed around `shop`.

## Ground and skyline

```ts
createRoad({ length, width, lanes?, surface?, wet?, center?, centerColor?, edgeLines?, crosswalks?: z[], crosswalkWidth?,
  stopLines?, parking?, manholes?, drains?, patches?, stains?, gutters?, wear?, rng? }): Group      // along Z, centred, y = 0
createSidewalk({ length, width, height = .14, side = 1, surface?, color?, kerbColor?, wet?, treePits?: z[],
  driveways?: [z, width][], litter?, rng? }): Group     // kerb face at x = 0, pavement towards side * X
createIntersection({ wx, wz, sidewalk, radius?, height?, wet?, surface?, paving?, pavingColor?, crosswalks?, rng? }): Group
createSkyline(rng, { radius, night?, count?, minH?, maxH?, depth?, gap?: [angle, halfWidth], color?, lit?, y? }): Object3D
```

Road at x = 0 of width W: put pavements at x = ±W/2 with `side` ±1, and buildings at y = .14.

## Batching

```ts
batch(root, { cell = 90 }): Object3D         // merges static meshes per material and grid cell; call last, after placement
mergeGeometries([{ g, m? }]): BufferGeometry
```

Keep animated objects out of `root`.

## Wet reflections

```ts
const wr = new WetReflections(renderer, { y: 0, scale: .5, hide: [rain], far }); scene.add(wr.object); wr.enabled = quality !== 'low'; wr.dispose();
```

It renders the scene a second time. Use it only on rainy stages; without it wet ground reflects just the sky environment.

## Measured cost

Triangles / meshes per building before batching, `detail` 1, plain then with shop:

| style (w x d, floors) | plain | with shop |
|---|---|---|
| brownstone 7x12, 4 | 9k / 9 | 10k / 11 |
| haussmann 14x13, 6 | 33k / 11 | 38k / 15 |
| brick-loft 12x16, 5 | 14k / 8 | 18k / 12 |
| modern 15x13, 5 | 15k / 9 | 27k / 12 |
| japanese 6x9, 3 | 8k / 12 | 12k / 16 |
| civic 34x22, 2 | 31k / 9 | |
| glass-tower 24x24, 16 | 5k / 10 | |
| warehouse 22x16, 2 | 4k / 8 | |

`detail: .4` saves most on haussmann (33k to 14k) and little elsewhere.

160 m street, 32 buildings, by day: 115 meshes after `batch()`, about 155 draw calls and 1.5M triangles per frame including the
shadow and post passes. A wet night version of the same length, with `WetReflections`: 123 meshes, 217 calls, 1.7M triangles. Build about 0.8 to 1.1 s, batch about 0.1 s, so build behind the loading screen.
Frame times on the shared test machine were 16 to 40 ms while other work was using the GPU; they are not a clean benchmark.

## Known limits

- `detail` does not lower shop cost. For distant blocks leave out `shop` or use `createSkyline`.
- Shop back walls are painted textures: good from the pavement, flat in a telephoto close-up through the glass.
- Only 8 interiors exist: cafe, bakery, books, records, clothes, flowers, grocery, bar. The other kinds reuse one of them:
  barber and vintage use clothes; ramen and restaurant use bar; electronics, pharmacy, deli and toys use grocery (including its
  "FRESH · DAIRY" band); gallery and bikes use records. Avoid those kinds where the player gets close.
