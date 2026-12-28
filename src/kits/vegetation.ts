/** Public vegetation API. See docs/kits/nature.md */
export { createGrass, dressGround } from './veg/grass'; export type { Grass, GrassField, GrassOpts, MeadowFlower } from './veg/grass';
export { createMotes, createWebs } from './veg/motes'; export type { MoteOpts, Motes, Webs } from './veg/motes';
export { createTree, scatter, trunkRadius } from './veg/trees'; export type { TreeSpecies, TreeOpts, ScatterOpts, Placement } from './veg/trees';
export { createRock, scatterRocks, rockMaterial } from './veg/rocks'; export type { RockOpts } from './veg/rocks';
export { createFlower, scatterFlowers } from './veg/flowers'; export type { FlowerKind, FlowerOpts } from './veg/flowers';
export { createBush, scatterBushes, createFern, scatterFerns, createReeds, scatterReeds, createIvy, createMushroom } from './veg/plants'; export type { BushKind, BushOpts, ReedOpts, IvyOpts, MushroomKind } from './veg/plants';
export { setWind, windClock } from './veg/mats';
