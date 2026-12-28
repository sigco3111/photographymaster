import type * as THREE from 'three'; import type { Rng } from '../../core/rng'; import type { PropName } from './names';
export interface PropOpts { /** main colour */ color?: number; /** secondary colour */ accent?: number; /** sign / label text */ text?: string; /** lamps on? default true */ lit?: boolean; /** metres, for stretchable props */ length?: number; /** alternative design / state index */ variant?: number }
export interface Ctx { r: Rng; o: PropOpts } export type Defs = Partial<Record<PropName, (c: Ctx) => THREE.Group>>;
