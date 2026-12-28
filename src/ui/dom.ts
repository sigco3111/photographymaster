import { APERTURES, ISOS, SHUTTERS, fmtShutter, snap } from '../core/exposure';
/** Tiny DOM toolkit: element builder, inline icons, spatial focus navigation. No framework. */
type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, any>;
const SVGNS = 'http://www.w3.org/2000/svg';
function put(el: Element, c: Child) { if (c === null || c === undefined || c === false) return; if (Array.isArray(c)) { c.forEach(x => put(el, x)); return; } el.append(c instanceof Node ? c : String(c)); }
function props(el: any, p: Props) {
  for (const k in p) { const v = p[k]; if (v === undefined || v === null || v === false) continue;
    if (k === 'html') el.innerHTML = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v); else if (k === 'style' && typeof v === 'object') for (const s in v) (el as HTMLElement).style.setProperty(s, v[s]);
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v; else el.setAttribute(k, v === true ? '' : String(v)); }
}
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, p: Props | null = null, ...c: Child[]): HTMLElementTagNameMap[K] { const [t, ...cls] = (tag as string).split('.'); const el = document.createElement(t); if (cls.length) el.className = cls.join(' '); if (p) props(el, p); put(el, c); return el as any; }
export function svg(tag: string, p: Props | null = null, ...c: Child[]): SVGElement { const el = document.createElementNS(SVGNS, tag); if (p) props(el, p); put(el, c); return el; }
export const clear = (el: Element) => { while (el.firstChild) el.firstChild.remove(); return el; };
export const fill = (el: Element, ...c: Child[]) => { clear(el); put(el, c); return el; };
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 24-grid stroke icons drawn for this project */
const I: Record<string, string> = {
  back: 'M15 5 8 12l7 7', next: 'm9 5 7 7-7 7', close: 'M6 6l12 12M18 6 6 18', play: 'M8 5v14l11-7z', check: 'm5 12.5 4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  aperture: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM14.3 8 8.6 4M16.6 12l-2.3-4M14.3 16h4.6M9.7 16l5.7 4M7.4 12l2.3 4M9.7 8H5.1M9.7 8h4.6l2.3 4-2.3 4H9.7l-2.3-4z',
  shutter: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2', iso: 'M4 4h16v16H4zM4 20 20 4M7 9h4M9 7v4M14 16h4', gear: 'M3 8h4l1.5-2.5h7L17 8h4v11H3zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  lens: 'M4 7h4v10H4zM8 5h7v14H8zM15 7h5v10h-5zM10.3 5v14M12.7 5v14', book: 'M4 5c3-1 6-.5 8 1 2-1.5 5-2 8-1v13c-3-1-6-.5-8 1-2-1.5-5-2-8-1zM12 6v13', gallery: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15.5 9.5h.01',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4M4 12h3M11 12h9M9 10v4', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01', help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.300c-.7.3-1 .8-1 1.700M12 16.5h.01',
  pin: 'M12 21c-4-5-6-8-6-11a6 6 0 0 1 12 0c0 3-2 6-6 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', save: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  star: 'M12 3.5l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.5 9.700l5.900-.8z', rotate: 'M4 12a8 8 0 0 1 14-5.300L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.300L4 15M4 20v-5h5', print: 'M7 9V4h10v5M5 9h14v7h-3M8 16H5M8 13h8v7H8z', eye: 'M2.5 12C5 7.5 8.5 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-6 6.5-9.5 6.5S5 16.5 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  mouse: 'M12 3a6 6 0 0 0-6 6v6a6 6 0 0 0 12 0V9a6 6 0 0 0-6-6zM12 3v7M6 10h12', wand: 'M4 20 15 9M17.500 3l.9 2.100 2.100.9-2.100.9-.9 2.100-.9-2.100-2.100-.9 2.100-.9zM8 4v3M6.500 5.500h3M19 13v3M17.500 14.500h3', freeze: 'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.700 4.600 12 7l2.300-2.400M9.700 19.400 12 17l2.300 2.400', blur: 'M12 5.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 20c0-3.800 2.500-6 6-6s6 2.200 6 6M4 5h.01M20 5h.01M3 10h.01M21 10h.01M4 15h.01M20 15h.01', deep: 'M2.500 18 9 7l4 6.500 2.500-3.500 6 8zM17.500 6h.01', motion: 'M3 8h8M5 12h10M3 16h8M16 6.500 21 12l-5 5.500', wave: 'M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0',
  crouch: 'M12 4v9M8 9.5l4 4 4-4M5 19h14', portrait: 'M7 3h10v18H7z', landscape: 'M3 7h18v10H3z', burst: 'M3 8h11v11H3zM7 8V5h11v11h-4M11 5V3h10v10h-3', flash: 'M13 3 6 13h5l-1 8 7-11h-5z', pause: 'M8 5v14M16 5v14', exit: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9', target: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', compare: 'M12 3v18M4 6h5v12H4M20 6h-5v12h5', sliders: 'M6 4v7M6 15v5M12 4v3M12 11v9M18 4v9M18 17v3M4 13h4M10 9h4M16 15h4', keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8',
};
export function icon(n: string, size = 20): SVGElement { return svg('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: n === 'play' ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic' }, svg('path', { d: I[n] ?? I.info })); }
export function stars(n: number, max = 5, size = 14) { const w = h('span', { class: 'stars', role: 'img', 'aria-label': `${n} of ${max} stars` }); for (let i = 0; i < max; i++) w.append(svg('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', class: i < n ? 'on' : 'off' }, svg('path', { d: I.star }))); return w; }
export function btn(label: string, onclick: () => void, o: { icon?: string; kind?: 'primary' | 'plain' | 'quiet' | 'danger'; cls?: string; title?: string; disabled?: boolean; key?: string; focus?: boolean } = {}) {
  return h('button', { type: 'button', class: `btn ${o.kind ?? 'plain'} ${o.cls ?? ''}`, onclick, title: o.title, disabled: o.disabled, 'data-autofocus': o.focus }, o.icon && icon(o.icon, 18), h('span', null, label), o.key && h('kbd', null, o.key)); }
export const iconBtn = (name: string, label: string, onclick: (e: Event) => void, cls = '') => h('button', { type: 'button', class: `iconbtn ${cls}`, 'aria-label': label, title: label, onclick }, icon(name));
export const kbd = (...k: string[]) => h('span', { class: 'keys' }, k.map(x => h('kbd', null, x)));
/** labelled segmented radio group */
export function segment<T extends string | number>(label: string, opts: { v: T; label: string }[], value: T, on: (v: T) => void, cls = '') {
  const g = h('div', { class: `segment ${cls}`, role: 'radiogroup', 'aria-label': label }); const set = (v: T) => [...g.children].forEach((b, i) => { const s = opts[i].v === v; b.setAttribute('aria-checked', String(s)); });
  for (const o of opts) g.append(h('button', { type: 'button', role: 'radio', onclick: () => { set(o.v); on(o.v); } }, o.label)); set(value); return Object.assign(g, { set }); }
export function slider(label: string, o: { min: number; max: number; step?: number; value: number; fmt?: (v: number) => string; on: (v: number) => void; cls?: string }) {
  const out = h('output', null, o.fmt ? o.fmt(o.value) : String(o.value)); const inp = h('input', { type: 'range', min: o.min, max: o.max, step: o.step ?? 1, 'aria-label': label }); inp.value = String(o.value);
  const paint = () => { const v = +inp.value; out.textContent = o.fmt ? o.fmt(v) : String(v); inp.setAttribute('aria-valuetext', out.textContent!); inp.style.setProperty('--p', `${(v - o.min) / (o.max - o.min) * 100}%`); }; inp.addEventListener('input', () => { paint(); o.on(+inp.value); }); paint();
  return Object.assign(h('label', { class: `slider ${o.cls ?? ''}` }, h('span', { class: 'slider-l' }, label), inp, out), { set(v: number) { inp.value = String(v); paint(); } }); }
export const debounce = (f: () => void, ms: number) => { let t = 0; return () => { clearTimeout(t); t = window.setTimeout(f, ms); }; };
export function sizeCanvas(c: HTMLCanvasElement, max = 2) { const r = c.getBoundingClientRect(), k = Math.min(max, devicePixelRatio || 1); const w = Math.max(1, Math.round(r.width * k)), H = Math.max(1, Math.round(r.height * k)); if (c.width !== w || c.height !== H) { c.width = w; c.height = H; } return { w: r.width, h: r.height, k }; }
const FOCUS = 'button:not([disabled]),a[href],input:not([disabled]),select,[tabindex="0"]';
export const focusables = (root: Element) => ([...root.querySelectorAll(FOCUS)] as HTMLElement[]).filter(e => e.offsetParent !== null || e.getClientRects().length > 0);
/** arrow-key / d-pad navigation by geometry */
export function moveFocus(root: Element, dx: number, dy: number) {
  const list = focusables(root), cur = document.activeElement as HTMLElement; if (!list.includes(cur)) { list[0]?.focus(); return; } const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best: HTMLElement | null = null, bd = 1e9;
  for (const e of list) { if (e === cur) continue; const b = e.getBoundingClientRect(), x = b.left + b.width / 2 - ax, y = b.top + b.height / 2 - ay; const along = x * dx + y * dy, across = Math.abs(x * dy) + Math.abs(y * dx); const gap = dx > 0 ? b.left - a.right : dx < 0 ? a.left - b.right : dy > 0 ? b.top - a.bottom : a.top - b.bottom; if (along < 4 || gap < -8) continue; const d = along + across * 2.2; if (d < bd) { bd = d; best = e; } }
  best?.focus(); best?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
export function trap(root: HTMLElement, e: KeyboardEvent) { if (e.key !== 'Tab') return; const l = focusables(root); if (!l.length) return; const f = l[0], z = l[l.length - 1]; if (e.shiftKey && document.activeElement === f) { z.focus(); e.preventDefault(); } else if (!e.shiftKey && (document.activeElement === z || !root.contains(document.activeElement))) { f.focus(); e.preventDefault(); } }
export const fmtDist = (m: number) => m >= 400 ? '∞' : m >= 10 ? `${Math.round(m)} m` : m >= 1 ? `${m.toFixed(1)} m` : `${Math.round(m * 100)} cm`;
export const fmtF = (n: number) => n >= 10 ? `f/${Math.round(n)}` : `f/${(Math.round(n * 10) / 10).toString()}`;
/** camera displays show the nearest standard third-stop value */
export const niceF = (n: number) => fmtF(snap(APERTURES, n)); export const niceT = (t: number) => fmtShutter(snap(SHUTTERS, t)); export const niceIso = (i: number) => String(snap(ISOS, i));
export const fmtMm = (f: number) => `${f < 10 ? +f.toFixed(1) : Math.round(f)} mm`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
