/** UI shell: one screen at a time on top of the game canvas, a back stack, focus handling, toasts and moments. */
import { gearGap, missionEv, rankLenses } from './gearlogic';
import type { Game } from '../core/game'; import type { GameState } from '../core/events'; import type { Article, Mission, Photo, StageId } from '../core/types';
import { h, btn, focusables, icon, moveFocus, trap, clear } from './dom'; import { Backdrop } from './backdrop'; import { Moments, type MomentOpts } from './moments';
export type ScreenName = 'title' | 'about' | 'stages' | 'gear' | 'loading' | 'pause' | 'journal' | 'help' | 'review' | 'gallery' | 'academy' | 'settings';
export interface View { el: HTMLElement; destroy?(): void; /** return true when handled */ key?(e: KeyboardEvent): boolean | void; /** replaces the default back action; return true when handled */ back?(): boolean | void }
export type Factory = (ui: UI, p: any) => View;
const STATE: Record<ScreenName, GameState> = { title: 'title', about: 'title', stages: 'stages', gear: 'gear', loading: 'loading', pause: 'paused', journal: 'paused', help: 'paused', review: 'review', gallery: 'gallery', academy: 'academy', settings: 'settings' };
interface Local { swipes?: boolean; learned: Record<string, number>; portfolio: string[]; tour: boolean; lastStage: StageId | null }
const LK = 'photomaster.ui.v1';
export class UI {
  layer = h('div', { class: 'layer' }); toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); backdrop = new Backdrop(); moments: Moments; view: View | null = null; name: ScreenName | null = null; private stack: { name: ScreenName; p: any }[] = []; private opening = false;
  local: Local; articles: Article[] = []; screens = {} as Record<ScreenName, Factory>; touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; readonly mute = new URLSearchParams(location.search).has('mute');
  /** the stage picked in the menus (gear screen recommends for it) */ chosen: StageId | null = null; onPlay: (() => void) | null = null; onArticles: (() => void) | null = null; /** marker requested by the player */ guide: string | null = null;
  constructor(public root: HTMLElement, public game: Game) {
    let l: Partial<Local> = {}; try { l = JSON.parse(localStorage.getItem(LK) || '{}'); } catch { /* private mode */ } this.local = { learned: {}, portfolio: [], tour: false, lastStage: null, ...l };
    this.moments = new Moments(game); root.append(this.backdrop.el, this.layer, this.moments.el, this.toasts);
    game.on('state', ({ to }) => { if (this.opening) return; if (to === 'playing') this.close(); else if (to === 'loading') this.go('loading', {}, true); else if (to === 'paused') this.go('pause', {}, true); else if (to === 'stages') this.go('stages', {}, true); else if (to === 'title') this.go('title', {}, true); });
    /* a picture lost on the way is fetched once more */ root.addEventListener('error', e => { const i = e.target as HTMLImageElement; if (i.tagName === 'IMG' && !i.dataset.again && /^http/.test(i.src)) { i.dataset.again = '1'; const u = i.src; setTimeout(() => { i.src = u + (u.includes('?') ? '&' : '?') + 'r=1'; }, 400); } }, true); addEventListener('keydown', e => this.onKey(e)); game.on('toast', t => this.toast(t.msg, t.kind)); this.applySettings(); game.on('settings', () => this.applySettings());
  }
  save() { try { localStorage.setItem(LK, JSON.stringify(this.local)); } catch { /* private mode */ } }
  get reduced() { return this.game.store.data.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches; }
  get inStage() { return !!this.game.stage; }
  get simple() { return (this.game.store.data.settings.finder ?? 'simple') === 'simple'; }
  setFinder(v: 'simple' | 'full') { this.game.store.data.settings.finder = v; this.game.store.save(); this.game.audio?.ui('click'); }
  applySettings() { const s = this.game.store.data.settings, p = this.game.player; p.sens = s.sensitivity; p.invertY = s.invertY; p.steer = s.walk !== 'side'; this.game.input.pointer = s.pointer ?? 'auto'; this.game.input.swipes ||= !!this.local.swipes; this.game.audio?.setVolume(s.volume, s.music); document.documentElement.style.fontSize = `${16 * s.textScale}px`; document.documentElement.classList.toggle('reduced', this.reduced); document.documentElement.classList.toggle('bigtext', s.textScale > 1.1); }
  sfx(id: 'click' | 'hover' | 'back' | 'dial' | 'success') { this.game.audio?.ui(id); }
  /** open a screen; reset = forget where we came from */
  go(name: ScreenName, p: any = {}, reset = false) {
    if (reset) this.stack = []; else if (this.name === name && this.stack.length) this.stack.pop(); this.stack.push({ name, p }); this.render(name, p);
  }
  private render(name: ScreenName, p: any) {
    if (this.game.state === 'playing') clear(this.toasts); this.opening = true; try { if (this.game.state !== STATE[name]) this.game.setState(STATE[name]); } finally { this.opening = false; }
    const old = this.view, was = this.name; old?.destroy?.(); this.drop(old, was); this.name = name; let v: View; try { v = this.screens[name](this, p); } catch (e) { console.error(e); v = { el: h('main', { class: 'screen msg' }, h('h1', null, 'This page did not open'), btn('뒤로', () => this.back())) }; }
    /* every other page lies on a blurred picture, or on the frozen world when there is one */ if (name !== 'title' && name !== 'stages' && name !== 'loading' && !this.inStage) this.backdrop.show(this.chosen ?? this.local.lastStage ?? 'nature', 'page'); else if (this.inStage && name !== 'stages' && name !== 'title' && name !== 'loading') this.backdrop.open(); this.layer.classList.toggle('over', this.inStage);
    this.view = v; v.el.classList.add('enter'); this.layer.append(v.el); document.body.dataset.screen = name; const f = v.el.querySelector<HTMLElement>('[data-autofocus]') ?? v.el; if (f === v.el) f.tabIndex = -1; f.focus({ preventScroll: true });
  }
  /** the page before fades out under the new one; pages with their own 3D view go at once */
  private drop(v: View | null, name: ScreenName | null) { for (const c of [...this.layer.children]) if (c !== v?.el || name === 'gear' || name === 'academy' || this.reduced) c.remove(); else { c.classList.remove('enter'); c.classList.add('leave'); c.setAttribute('inert', ''); setTimeout(() => c.remove(), 200); } }
  back() {
    this.sfx('back'); if (this.view?.back?.()) return; if (this.stack.length > 1) { this.stack.pop(); const t = this.stack[this.stack.length - 1]; this.render(t.name, t.p); return; }
    if (this.name === 'pause' || (this.inStage && this.name !== 'title' && this.name !== 'stages')) this.resume(); else if (this.name === 'stages') this.go('title', {}, true); else if (this.name !== 'title' && this.name !== 'loading') this.go(this.inStage ? 'pause' : 'title', {}, true);
  }
  resume() { this.game.resume(); }
  close() { this.view?.destroy?.(); this.drop(this.view, this.name); this.view = null; this.name = null; this.stack = []; this.backdrop.open(); document.body.dataset.screen = 'play'; (document.activeElement as HTMLElement)?.blur?.(); this.game.canvas.focus({ preventScroll: true }); this.onPlay?.(); }
  play(id: StageId) { this.chosen = id; this.local.lastStage = id; this.save(); this.game.audio?.unlock(); void this.game.loadStage(id).catch(e => { console.error(e); this.go('loading', { error: String(e?.message ?? e), id }, true); }); }
  private onKey(e: KeyboardEvent) {
    if (this.game.state === 'playing' || !this.view) return; const t = e.target as HTMLElement; const range = t.tagName === 'INPUT' || t.tagName === 'SELECT'; if (this.view.key?.(e)) { e.preventDefault(); return; } trap(this.view.el, e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) this.back(); return; } if (range) return;
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]; if (d && !t.closest('[data-owns-arrows]')) { e.preventDefault(); moveFocus(this.view.el, d[0], d[1]); }
  }
  toast(msg: string, kind: 'info' | 'good' | 'warn' = 'info') { const el = h('div', { class: `toast ${kind}` }, msg); [...this.toasts.children].slice(0, -2).forEach(c => c.remove()); this.toasts.append(el); setTimeout(() => el.classList.add('out'), 3200); setTimeout(() => el.remove(), 3600); }
  moment(o: MomentOpts) { this.moments.push(o); }
  article(id?: string) { return this.articles.find(a => a.id === id); }
  /** recommended settings of a mission, applied to the current camera */
  applyRecommended(m: Mission) {
    const r = m.recommended, g = this.game, s = g.gear.settings; if (!r) { this.toast('이 미션은 어떤 설정으로도 가능합니다'); return; } let swapped = ''; if (gearGap(m, g.gear.body, g.gear.lens)) { const fit = g.stageDef && rankLenses(g.stageDef.id, g.gear.body).map(x => x.lens).filter(x => !gearGap(m, g.gear.body, x)).sort((a, b) => +(b.fMax > b.fMin) - +(a.fMax > a.fMin))[0]; if (fit) { g.setLens(fit); swapped = fit.name; } } const l = g.gear.lens; const mid = (a: [number, number]) => Math.sqrt(Math.max(1e-6, a[0]) * Math.max(1e-6, a[1])); const notes: string[] = [];
    if (r.focal) { const lo = Math.max(r.focal[0], l.fMin), hi = Math.min(r.focal[1], l.fMax); if (lo <= hi) g.setSetting('focal', Math.sqrt(lo * hi)); else { g.setSetting('focal', r.focal[0] > l.fMax ? l.fMax : l.fMin); notes.push(`this lens stops at ${Math.round(r.focal[0] > l.fMax ? l.fMax : l.fMin)} mm, ${Math.round(r.focal[0])} to ${Math.round(r.focal[1])} mm is better`); } }
    const modes = g.gear.body.modes; const want = r.aperture && r.shutter ? 'M' : r.shutter ? 'S' : r.aperture ? 'A' : s.mode; if (modes.includes(want)) g.setSetting('mode', want); else if (want !== s.mode) notes.push('this camera sets exposure by itself'); if (r.aperture) g.setSetting('aperture', mid(r.aperture)); if (r.shutter) g.setSetting('shutter', mid(r.shutter)); if (r.shutter) g.setSetting('burst', r.shutter[1] <= 1 / 500); if (want === 'M' && !g.gear.body.film) g.setSetting('autoIso', true); g.setSetting('ev', missionEv(m));
    this.toast(notes.length ? `Settings applied, but ${notes.join(' and ')}.` : swapped ? `The ${swapped} is on the camera, and the settings are done.` : '권장 설정을 적용했습니다', notes.length ? 'warn' : 'good');
  }
  photoUrl(p: Photo) { return URL.createObjectURL(p.blob); }
  download(b: Blob, name: string) { const u = URL.createObjectURL(b); const a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
}
/** common page frame with title and back button */
export function page(ui: UI, title: string, o: { cls?: string; lead?: string; actions?: Node[]; backLabel?: string }, ...body: (Node | null | false)[]) {
  return h('main', { class: `screen page ${o.cls ?? ''}`, 'aria-label': title }, h('header', { class: 'page-h' }, h('button', { type: 'button', class: 'backbtn', onclick: () => ui.back(), 'aria-label': o.backLabel ?? '뒤로' }, icon('back', 22)), h('div', { class: 'page-t' }, h('h1', null, title), o.lead && h('p', null, o.lead)), o.actions && h('div', { class: 'page-a' }, o.actions)), body);
}
