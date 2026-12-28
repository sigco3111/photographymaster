/** Animals kit: public API. See docs/kits/animals.md */
import './animals/species/elephant'; import './animals/species/ungulates'; import './animals/species/carnivores'; import './animals/species/hides'; import './animals/species/small'; import './animals/species/birds'; import './animals/species/insects';
import { createSkinned, animalSubject, speciesIds, buildSpecies, type Animal, type ClipOpts } from './animals/animal'; import { createFlock, createHerd, InstancedAnimals, type Flock, type FlockOpts } from './animals/flock';
export type { Animal, ClipOpts, Flock, FlockOpts }; export type { ClipId } from './animals/rig'; export { animalSubject, speciesIds, buildSpecies, createFlock, createHerd, InstancedAnimals };
export type SpeciesName = 'elephant' | 'elephant-calf' | 'lion' | 'lioness' | 'lion-cub' | 'zebra' | 'giraffe' | 'gazelle' | 'cheetah' | 'rhino' | 'buffalo' | 'hippo' | 'warthog' | 'meerkat' | 'vulture' | 'flamingo' | 'eagle' | 'heron' | 'kingfisher' | 'duck' | 'deer' | 'fox' | 'rabbit' | 'squirrel' | 'butterfly' | 'butterfly-blue' | 'butterfly-white' | 'bee' | 'pigeon' | 'dog' | 'cat' | 'horse';
/** Skinned hero animal (2 draw calls). Front faces -Z at rotation 0, feet at y = 0. */
export function createAnimal(species: SpeciesName, o: { seed?: number; scale?: number } = {}): Animal { if (species === 'lioness' && (o.scale ?? 1) < 0.62) { const a = createSkinned('lion-cub', o); a.species = 'lioness'; return a; } return createSkinned(species, o); }
/** Strength of the warm edge on coats standing against the sun (all animals, live). */
export { BACKLIGHT } from './animals/material';
