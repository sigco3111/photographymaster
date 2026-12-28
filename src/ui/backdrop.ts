/** The photographs behind the menus. One layer under every screen: the picture picked in the place picker is the very same element that fills the loading screen and then opens onto the world. */
import type { StageId } from '../core/types'; import { h } from './dom'; import { stagePhoto } from './stagephotos';
export type BackMode = 'title' | 'stages' | 'loading' | 'page';
export class Backdrop {
  id: StageId | null = null; private box = h('div', { class: 'bd-in' }); el = h('div', { class: 'bd', 'aria-hidden': 'true', hidden: true }, this.box, h('div', { class: 'bd-s' }), h('div', { class: 'bd-g' })); private n = 0; private t = 0;
  show(id: StageId, mode: BackMode) {
    clearTimeout(this.t); const fresh = this.el.hidden || this.el.classList.contains('out'); this.el.hidden = false; this.el.classList.remove('out'); this.el.dataset.mode = mode; if (this.id === id && !fresh) return;
    this.id = id; const img = stagePhoto(id, 'bd-p'), lay = h('div', { class: `bd-l d${this.n++ % 4}` }, img); const put = () => { if (this.id !== id || this.el.hidden) return; const old = [...this.box.children]; this.box.append(lay); setTimeout(() => old.forEach(e => e.remove()), 1300); }; /* only a decoded picture fades in, never a half-drawn one */ img.decode().then(put, put);
  }
  /** the picture dissolves into the world behind it */
  open() { if (this.el.hidden || this.el.classList.contains('out')) return; this.el.classList.add('out'); this.t = window.setTimeout(() => { this.el.hidden = true; this.box.replaceChildren(); this.id = null; }, 1150); }
}
