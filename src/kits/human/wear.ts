/** Short ways to dress a photographed person (see scan.ts). */
import type { HumanOpts, Outfit } from '../human'; import type { ScanName } from './scan';
type Look = Pick<HumanOpts, 'scan' | 'suit' | 'dye' | 'wear' | 'outfit'>;
/** as they are, or with a dark top dyed, or with a hat or bag from `fit` */
export const as = (scan: ScanName, dye?: number, fit?: Partial<Outfit>): Look => ({ scan, dye, ...(fit ? { wear: ['hat', 'bag'], outfit: { kind: 'casual', hat: 'none', scarf: 0x1c1714 /* hat band */, ...fit } } : {}) });
/** in a wool coat */
export const wool = (scan: ScanName, color: number, fit: Partial<Outfit> = {}): Look => ({ scan, wear: ['coat', 'wool', 'hat', 'bag'], outfit: { kind: 'raincoat', colors: [color], hat: 'none', scarf: 0x1c1714, ...fit } });
/** any of these with an apron over it */
export const cook = (l: Look, apron: number, dye?: number): Look => ({ ...l, dye: dye ?? l.dye, wear: ['apron'], outfit: { kind: 'chef', hat: 'none', colors: [0xffffff, apron] } });
/** their face, somebody else's uniform */
export const suited = (scan: ScanName, suit: ScanName): Look => ({ scan, suit });
