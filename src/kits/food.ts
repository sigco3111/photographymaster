import * as THREE from 'three'; import { Rng } from '../core/rng'; import { Builder } from './props/lib'; import { savoury } from './props/food-savoury'; import { sweet } from './props/food-sweet'; import { styling } from './props/food-styling';
export const FOOD_KINDS = ['ramen', 'sushi-set', 'burger', 'pizza', 'pizza-peel', 'pasta', 'taco', 'dumplings', 'steak', 'salad', 'croissant', 'pancakes', 'cake-slice', 'ice-cream', 'macarons', 'fruit-platter', 'coffee-latte', 'cocktail', 'wine', 'oysters', 'paella', 'curry', 'skewers', 'cheese-board', 'noodle-wok', 'plate', 'bowl', 'cutlery', 'chopsticks', 'glass', 'napkin', 'teapot', 'bottle', 'linen', 'pinch-bowls', 'ingredients', 'aromatics'] as const;
export type FoodKind = typeof FOOD_KINDS[number];
/** Macro-quality dish. Base at y=0, metres. userData.steamPos: Vector3 | undefined (undefined = cold dish), userData.height. 1-3 draw calls. */
export function createFood(kind: FoodKind, rng: Rng = new Rng(kind), o: { color?: number } = {}): THREE.Group {
  const b = new Builder(), d = savoury[kind] ?? sweet[kind] ?? styling[kind], q = d(b, rng, o) || {}; const g = b.build(kind, { allGloss: true }); g.userData.steamPos = q.steam ? new THREE.Vector3(...q.steam) : undefined; g.userData.height = q.h ?? new THREE.Box3().setFromObject(g).max.y; return g;
}
