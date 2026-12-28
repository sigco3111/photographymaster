/** Renders sounds in background workers, keeps AudioBuffers in a size-limited cache. */
import { grab } from '../core/grab'; import { render, type Rendered } from './bank.ts';
/** recorded tracks take the place of the generated sound with the same name; see tools/add-music.mjs */
const TRACKS = new Map(Object.entries(import.meta.glob<string>('../assets/music/*.m4a', { query: '?url', import: 'default', eager: true })).map(([p, url]) => [p.split('/').pop()!.replace('.m4a', '').replace(/^bed-/, 'bed:') + '#0', url]));
/** decoded at 32 kHz: a three-minute track takes 24 MB instead of 36 */ const decode = async (url: string): Promise<Sample> => { const buf = await grab(url); return { b: await new OfflineAudioContext(2, 1, 32000).decodeAudioData(buf), loop: true }; };
export interface Sample { b: AudioBuffer; loop: boolean; cuts?: number[] }
const toSample = (o: Rendered): Sample => { const b = new AudioBuffer({ length: o.ch[0].length, numberOfChannels: o.ch.length, sampleRate: o.sr }); o.ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i)); return { b, loop: o.loop, cuts: o.cuts }; };
const bytes = (s: Sample) => s.b.length * s.b.numberOfChannels * 4;

interface Slot { w: Worker; job: string }

export class Library {
  private cache = new Map<string, Sample | null>(); private want = new Map<string, number>(); private wait = new Map<string, ((s: Sample | null) => void)[]>(); private busy = new Set<string>(); private idle: Slot[] = []; private started = false; private ownThread = false; size = 0; limit = 110e6; rendered = 0;
  /** sync: render on the calling thread at once (tests) */ constructor(private sync = false) {}
  private boot() {
    if (this.started) return; this.started = true; const n = (navigator.hardwareConcurrency ?? 4) >= 8 ? 2 : 1;
    try {
      for (let i = 0; i < n; i++) {
        const slot: Slot = { w: new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), job: '' };
        slot.w.onmessage = (e: MessageEvent<{ key: string; out: Rendered | null }>) => { slot.job = ''; this.idle.push(slot); this.store(e.data.key, e.data.out ? toSample(e.data.out) : null); this.next(); };
        slot.w.onerror = () => { this.ownThread = true; this.idle = this.idle.filter(x => x !== slot); if (slot.job) { this.busy.delete(slot.job); this.want.set(slot.job, 9); slot.job = ''; } this.next(); }; this.idle.push(slot);
      }
    } catch { this.ownThread = true; }
  }
  /** cached sample, or undefined while it is not there yet (null: unknown id) */
  get(key: string): Sample | null | undefined { const s = this.cache.get(key); if (s !== undefined) { this.cache.delete(key); this.cache.set(key, s); return s; } if (this.sync) { const o = render(key); this.store(key, o ? toSample(o) : null); return this.cache.get(key); } return undefined; }
  /** queue rendering; higher priority first */
  request(key: string, priority = 0, cb?: (s: Sample | null) => void) {
    const s = this.get(key); if (s !== undefined) { cb?.(s); return; } if (cb) { const l = this.wait.get(key); if (l) l.push(cb); else this.wait.set(key, [cb]); } if (this.busy.has(key)) return; const url = this.sync ? undefined : TRACKS.get(key); if (url) { this.busy.add(key); decode(url).then(x => this.store(key, x), () => { /* no file, no decoder: the generated one */ TRACKS.delete(key); this.busy.delete(key); this.request(key, priority); }); return; }
    this.want.set(key, Math.max(priority, this.want.get(key) ?? -1)); this.boot(); this.next();
  }
  /** a recorded track, not a generated tune */ recorded(key: string) { return !this.sync && TRACKS.has(key); }
  /** drop queued work nobody waits for */ forget(minPriority: number) { for (const [k, p] of this.want) if (p < minPriority && !this.wait.has(k)) this.want.delete(k); }
  private next() {
    while (this.want.size && (this.idle.length || this.ownThread)) {
      let key = '', best = -1; for (const [k, p] of this.want) if (p > best) { best = p; key = k; } this.want.delete(key); this.busy.add(key);
      if (!this.idle.length) { setTimeout(() => { let o: Rendered | null = null; try { o = render(key); } catch (e) { console.error(e); } this.store(key, o ? toSample(o) : null); this.next(); }, 0); return; } const slot = this.idle.pop()!; slot.job = key; slot.w.postMessage(key);
    }
  }
  private store(key: string, s: Sample | null) {
    this.busy.delete(key); this.cache.set(key, s); this.rendered++; if (s) this.size += bytes(s);
    // evict the least recently used long sounds; tiny ones (shutter, steps, ui) always stay
    if (this.size > this.limit) for (const [k, v] of this.cache) { if (this.size <= this.limit * 0.8) break; if (!v || k === key || v.b.duration < 2.1) continue; this.cache.delete(k); this.size -= bytes(v); }
    const l = this.wait.get(key); this.wait.delete(key); l?.forEach(f => { try { f(s); } catch (e) { console.error('audio', key, e); } });
  }
}
