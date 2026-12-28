import type { Mission, Photo, PhotoMeta, StageId } from './types';
export interface GameEvents {
  /** after every rendered world frame, same task (the WebGL canvas can still be copied) */ frame: void;
  state: { from: GameState; to: GameState };
  loading: { p: number; label: string };
  gear: void; settings: void; aim: boolean;
  shutter: { shutter: number; burst: boolean }; /** a picture is being developed, 0..1 */ develop: number; photo: Photo; focus: { ok: boolean; distance: number; x: number; y: number };
  mission: { mission: Mission; photo: Photo; why: string }; xp: { gained: number; total: number }; level: { level: number; title: string };
  toast: { msg: string; kind?: 'info' | 'good' | 'warn' }; help: { topic?: string }; key: string; hint: { mission: Mission; level: number; text: string };
}
export type GameState = 'title' | 'stages' | 'gear' | 'loading' | 'playing' | 'paused' | 'review' | 'gallery' | 'academy' | 'settings';
export class Emitter {
  private m = new Map<string, Set<(v: any) => void>>();
  on<K extends keyof GameEvents>(k: K, f: (v: GameEvents[K]) => void) { let s = this.m.get(k); if (!s) this.m.set(k, s = new Set()); s.add(f); return () => { s!.delete(f); }; }
  emit<K extends keyof GameEvents>(k: K, v: GameEvents[K]) { this.m.get(k)?.forEach(f => { try { f(v); } catch (e) { console.error(e); } }); }
}
