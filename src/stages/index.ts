import type { StageDef, StageId } from '../core/types';
export interface StageEntry { id: StageId; load(): Promise<StageDef> }
const e = (id: StageId, f: () => Promise<{ default: StageDef }>): StageEntry => ({ id, load: () => f().then(m => m.default) });
export const STAGES: StageEntry[] = [
  e('street', () => import('./street')), e('sports', () => import('./sports')), e('nature', () => import('./nature')), e('hipster', () => import('./hipster')),
  e('wildlife', () => import('./wildlife')), e('reporter', () => import('./reporter')), e('food', () => import('./food')), e('event', () => import('./event')),
];
