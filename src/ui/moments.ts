/** The big, short celebrations: a mission passed, a new level. They never block input: the next picture or a few seconds end them. */
import type { Game } from '../core/game'; import { h, icon } from './dom';
export interface MomentOpts { title: string; sub: string; note?: string; icon?: string; ms?: number; /** the winning picture */ photo?: string; /** ratio of that picture */ ar?: number; points?: number; done?: number; of?: number; /** let the picture itself be seen first, ms */ wait?: number }
/** counts a number up on screen with an ease at the end */
export const countUp = (el: HTMLElement, to: number, ms = 900, delay = 0, pre = '') => { if (document.documentElement.classList.contains('reduced')) { el.textContent = pre + to; return; } el.textContent = `${pre}0`; const t0 = performance.now() + delay; const f = (t: number) => { const u = Math.max(0, Math.min(1, (t - t0) / ms)), k = 1 - Math.pow(1 - u, 3); el.textContent = pre + Math.round(to * k); if (u < 1 && el.isConnected) requestAnimationFrame(f); else el.textContent = pre + to; }; requestAnimationFrame(f); };
export class Moments {
  el = h('div', { class: 'moments', 'aria-live': 'polite' }); private queue: MomentOpts[] = []; private cur: HTMLElement | null = null; private t = 0; private at = 0;
  constructor(private game: Game) { /* the player is already working on the next one */ game.on('shutter', () => { if (this.cur && performance.now() - this.at > 700) this.end(); }); game.on('state', ({ to }) => { if (to === 'loading' || to === 'stages' || to === 'title') { this.queue = []; this.end(); } else if (to === 'playing') this.next(); /* one that was still waiting when a menu opened */ else this.end(); }); }
  push(o: MomentOpts) { const go = () => { this.queue.push(o); this.next(); }; if (o.wait) setTimeout(() => { const at = this.game.state; if (at === 'playing') go(); else if (at !== 'title' && at !== 'stages' && at !== 'loading' /* already left the place */) this.queue.push(o); }, o.wait); else go(); }
  private next() {
    if (this.cur || !this.queue.length || this.game.state !== 'playing') return; const o = this.queue.shift()!, pts = h('b'), big = !!o.photo;
    const el = this.cur = h('section', { class: `moment ${big ? 'big' : ''}` }, big && h('figure', { class: 'mo-ph' }, h('img', { src: o.photo, alt: '' }), h('span', { class: 'mo-st' }, icon('check', 26))), !big && h('div', { class: 'mo-ic' }, icon(o.icon ?? 'check', 28)),
      h('div', { class: 'mo-t' }, h('p', { class: 'mo-s' }, o.sub), h('p', { class: 'mo-h' }, o.title), o.note && h('p', { class: 'mo-n' }, o.note), !!o.of && h('div', { class: 'mo-d', role: 'img', 'aria-label': `${o.done} of ${o.of} missions done here` }, Array.from({ length: o.of }, (_, i) => h('i', { class: i < o.done! - 1 ? 'y' : i === o.done! - 1 ? 'y n' : '' })), h('span', null, `${o.done} of ${o.of}`))), !!o.points && h('p', { class: 'mo-p' }, pts, h('small', null, 'points')));
    this.el.append(el); document.body.classList.add('in-moment'); this.at = performance.now(); if (o.points) countUp(pts, o.points, 900, 500, '+'); this.t = window.setTimeout(() => this.end(), o.ms ?? 4200);
  }
  private end() { const el = this.cur; if (!el) return; clearTimeout(this.t); this.cur = null; document.body.classList.remove('in-moment'); el.classList.add('out'); setTimeout(() => { el.remove(); this.next(); }, 320); }
}
