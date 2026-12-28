# kits/sky.ts, kits/atmosphere.ts and the render pipeline

```ts
createSky(ctx: { scene, renderer, quality }, o: CreateSkyOpts): LightRig      // sets scene.fog / environment / background, adds dome + sun
LightRig { sun, sky, env, sunDir, sunColor, fogColor, update(dt, focus), setWetness(v 0..1), dispose() }
```
Documented options plus these additions: `sunIntensity` is an **absolute** three.js intensity (leave out: derived, about 4 at noon and 5 of saturated orange at sunset), `envIntensity` = scene.environmentIntensity (1),
`fogDensity` is 1/m (63% fog at 1/density metres; default about 0.0004), `fogHeight` scale height in m (350; 12..40 = ground mist), `fogBase` m, `fogSun` glow of the fog toward the sun (1), `seed` cloudscape, `skyIntensity` (1), `groundColor` hex seen by reflections, `wind` deg/s cloud drift (0.012), `shadows`, `shadowRange` m (110).
With `night: true`, `sunElevation > -1` is the elevation of the **moon** (which then casts the shadows); a negative one is the depth of twilight and the moon goes to the opposite side.

## Presets (exposure 1 is right for all of them)
| time | options |
|---|---|
| noon | `{ sunElevation: 52, sunAzimuth: 60, turbidity: 2, clouds: .38 }` |
| morning | `{ sunElevation: 22, sunAzimuth: 70, turbidity: 2.4, clouds: .3, cloudType: 'cirrus' }` |
| golden hour | `{ sunElevation: 7, sunAzimuth: 25, turbidity: 3, clouds: .4, seed: 4 }` |
| last light | `{ sunElevation: 1.8, sunAzimuth: 15, turbidity: 3.2, clouds: .6, cloudType: 'cirrus', seed: 2 }` |
| misty dawn | `{ sunElevation: 9, sunAzimuth: 20, turbidity: 4, clouds: .25, cloudType: 'cirrus', fogDensity: .012, fogHeight: 14 }` |
| overcast / rain | `{ sunElevation: 40, sunAzimuth: 60, clouds: 1, cloudType: 'overcast' }` (rain: `fogDensity: .004`, `setWetness(1)`, `createRain`) |
| blue hour | `{ sunElevation: -5, sunAzimuth: 20, clouds: .35, cloudType: 'cirrus', cityGlow: .5 }` |
| city night | `{ sunElevation: -14, sunAzimuth: 20, night: true, moon: true, clouds: .25, cityGlow: .7 }` |
| wild night | `{ sunElevation: 30, sunAzimuth: 20, night: true, moon: true, clouds: .12, stars: 1 }` |

`cloudType`: 'cumulus' is heaps of fair-weather cloud, 'cirrus' is a layer of small puffs with thin ice clouds above it, and 'overcast' is a closed grey deck that breaks up when `clouds` is below 0.8. The clouds are drawn once into a picture around the camera when the stage loads, so many of them cost no frame time.

Lamps that worked with the night presets: emissiveIntensity 26 on the bulb, PointLight intensity 42 / distance 16 / decay 2.

## Atmosphere effects (all `Fx = { object, update(dt, cameraPos), dispose() }` unless noted)
- `createLightCone({ pos, dir, length, angle /*half, deg*/, color, intensity, radius?, noise? }): Mesh`, `createGodRays({ ...same, width?, height?, count?, seed? }): Mesh`. Animate with `mesh.userData.update(dt)`, dim with `mesh.userData.uniforms.intensity.value`. Intensity: 1..2 stage beam, 0.3..0.6 lamp in mist.
- `createRain({ amount, count, area, height, wind, color, floor, dry: Box3, splashes })`: streak length = distance fallen in the last step, so fast shutters freeze drops. Give `color` the brightness of the scene (linear).
- `createDust({ count, area, height, color, intensity, size, sunDir, center })`: glows against `sunDir`.
- `createSteam({ pos, count, height, radius, spread, color, opacity, life, wind, light })`, `createFireflies({ count, center, area, height, color, intensity, heightAt })`.

## Pipeline facts
- Public API unchanged. Added: `onPass(name)` profiling hook. Live view and photograph own separate persistent targets.
- `capture` raises the sample count when shutter > 1/30 (up to 5x `samples`): `step` is called that many times. Small (< 0.45 m) opaque **separate, non-instanced** emissive meshes (emissiveIntensity >= 1.5) that move are swept exactly, so lamps draw continuous trails. Instanced or merged moving lamps are not: they become beads.
- The HDR target's alpha is an "ignore AO" mask, written by the fog chunk (fog, emissive) and by transparent coverage. Unlit/ShaderMaterials that write alpha 1 receive no AO. Custom additive ShaderMaterials: use `premultipliedAlpha: true` and write alpha 0.
- Custom ShaderMaterials that want fog: `fog: true`, merge `THREE.UniformsLib.fog`, include the four fog chunks and have `mvPosition` in the vertex shader. Import `core/shaders` (or `kits/sky`) first.
- The sun is a 2-cascade light fitted to the view (and to the focus plane of long lenses). It has no target: set only colour/intensity. `scene.userData.sun` points to it. `castShadow` materials get `shadowSide` = nearest surface in `pipeline.setScene`, so add casters before that or set `shadowSide` yourself.
- Every scene must have a fog (setScene adds an invisible one).
