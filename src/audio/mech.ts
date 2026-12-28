/** Mechanical and tactile sounds: camera shutters, UI feedback, footsteps, small foley. */
import { type Buf, type Mode, Rnd, Svf, TAU, add, apply, buf, burst, clamp, curve, drift, drive, fade, filt, gain, loopify, modal, norm, peakEq, pink, room, saw, smooth, thump, white } from './dsp.ts';

/** small sprung steel parts */ const STEEL: Mode[] = [[2150, 0.03, 0.5], [3380, 0.024, 0.8], [4720, 0.018, 0.9], [6350, 0.014, 0.6], [8900, 0.009, 0.4], [11800, 0.006, 0.25]];
/** magnesium / polycarbonate shell */ const SHELL: Mode[] = [[310, 0.035, 1], [560, 0.03, 0.7], [920, 0.024, 0.6], [1430, 0.018, 0.45]];
const scale = (m: readonly Mode[], f: number, d = 1): Mode[] => m.map(([a, b, c]) => [a * f, b * d, c]);

/** hard contact of thin metal */
function tick(o: Buf, t: number, g: number, r: Rnd, sr: number, bright = 1, ring = 1) { burst(o, t, 4300 * bright * r.jit(0.06), 0.8, 0.007, g * 1.25, r, sr, { attack: 0.0001 }); burst(o, t, 8200 * bright, 0.7, 0.0035, g * 0.55, r, sr, { attack: 0.0001 }); modal(o, t, scale(STEEL, bright * r.jit(0.03), ring), g * 0.24, r, sr); }
/** damped heavier part stopping against foam */
function slap(o: Buf, t: number, g: number, r: Rnd, sr: number, f = 1, len = 1) { thump(o, t, 245 * f * r.jit(0.05), 135 * f, 0.042 * len, g * 0.24, sr); burst(o, t, 1500 * f, 0.55, 0.017 * len, g * 1.15, r, sr); burst(o, t + 0.0006, 3400 * f, 0.8, 0.009 * len, g * 0.55, r, sr); modal(o, t, scale(SHELL, f * r.jit(0.03), len), g * 0.2, r, sr); }
/** curtain travelling across the gate, then stopping */
function curtain(o: Buf, t: number, travel: number, g: number, r: Rnd, sr: number, f = 1) { burst(o, t, 2300 * f, 0.9, travel * 2.4, g * 0.3, r, sr, { attack: travel, to: 5600 * f }); tick(o, t + travel, g, r, sr, f); }
/** geared micro motor: whine + tooth noise */
function motor(o: Buf, t: number, dur: number, f: number, g: number, r: Rnd, sr: number, env?: (u: number) => number, teeth = 7) {
  const s = Math.round(t * sr), n = Math.min(o.length - s, Math.round(dur * sr)); let p = r.next(), q = r.next(); const w = drift(r, 18, dur), nz = new Svf(f * 6, 1.3, sr), body = new Svf(f * 2.2, 1.1, sr);
  for (let i = 0; i < n; i++) { const u = i / n, e = env ? env(u) : smooth(0, 0.12, u) * (1 - smooth(0.82, 1, u)); const spin = 0.72 + 0.28 * e; const fr = f * spin * (1 + 0.018 * w(i / sr)), dt = fr / sr; p += dt; if (p >= 1) p -= 1; q += (fr * teeth) / sr; if (q >= 1) q -= 1; const mesh = 0.5 + 0.5 * Math.sin(TAU * p); const x = saw(p, dt) * 0.5 + Math.sin(TAU * q) * 0.35 * mesh; const h = nz.run(r.next() * 2 - 1).b * (0.35 + 0.65 * mesh); o[s + i] += g * e * (body.run(x).b * 0.8 + x * 0.15 + h * 0.55); }
}
/** reflections off the photographer's hands and cheek, plus shell colour */
function atCheek(o: Buf, sr: number, r: Rnd): Buf { const a = Math.round(0.0009 * sr * r.jit(0.1)), b = Math.round(0.0023 * sr * r.jit(0.1)); for (let i = o.length - 1; i >= b; i--) o[i] += o[i - a] * 0.28 - o[i - b] * 0.16; return filt(o, 'hp', 55, 0.7, sr); }

export type ShutterKind = 'mirrorless' | 'dslr' | 'leaf' | 'film-slr' | 'phone' | 'instant' | 'rangefinder' | 'medium';
export const SHUTTER_KINDS: ShutterKind[] = ['mirrorless', 'dslr', 'leaf', 'film-slr', 'phone', 'instant', 'rangefinder', 'medium'];
export interface ShutterParts { x: Buf; /** [openEnd, closeEnd] seconds; third part (wind-on, print ejection) runs to the end */ cuts: [number, number]; /** delay from the press to the start of the exposure */ lag: number; /** pause between the close and the wind part */ gap: number }

export function shutter(kind: ShutterKind, r: Rnd, sr: number): ShutterParts {
  const mk = (t: number) => buf(sr, t); let o = mk(0.2), c = mk(0.3), w: Buf = mk(0.01), lag = 0.02, gap = 0; const j = (t: number) => t + r.bi() * 0.0008;
  switch (kind) {
    case 'mirrorless': // vertical metal focal plane shutter: two crisp travels, tiny recock motor
      tick(o, 0.001, 0.28, r, sr, 1.15); curtain(o, j(0.006), 0.0032, 0.75, r, sr, 1.05); slap(o, j(0.0105), 0.42, r, sr, 1.55, 0.6); tick(o, j(0.0175), 0.16, r, sr, 1.3); lag = 0.011;
      curtain(c, 0.0005, 0.003, 1, r, sr); slap(c, 0.0042, 0.62, r, sr, 1.4, 0.75); tick(c, j(0.012), 0.24, r, sr, 1.25); motor(c, 0.018, 0.055, 390, 0.12, r, sr); tick(c, j(0.071), 0.2, r, sr, 0.9); slap(c, j(0.0715), 0.12, r, sr, 1.7, 0.5); break;
    case 'dslr': // mirror up, curtain | curtain, mirror down with bounce, cocking motor
      tick(o, 0.0008, 0.22, r, sr, 0.9); for (let i = 0; i < 5; i++) tick(o, 0.006 + i * 0.0032 * r.jit(0.3), 0.09, r, sr, 1.2, 0.5); burst(o, 0.006, 700, 0.8, 0.03, 0.14, r, sr, { attack: 0.014, to: 1500 }); slap(o, j(0.031), 1, r, sr, 1, 1); tick(o, j(0.0315), 0.36, r, sr, 0.8); curtain(o, j(0.041), 0.0034, 0.55, r, sr, 1); lag = 0.046;
      curtain(c, 0.0005, 0.0032, 0.78, r, sr); slap(c, j(0.021), 0.92, r, sr, 0.86, 1.15); tick(c, j(0.0215), 0.42, r, sr, 0.75); slap(c, j(0.036), 0.3, r, sr, 1.05, 0.7); slap(c, j(0.047), 0.12, r, sr, 1.1, 0.6); motor(c, 0.04, 0.085, 300, 0.2, r, sr); tick(c, j(0.124), 0.26, r, sr, 0.8); slap(c, j(0.1245), 0.16, r, sr, 1.35, 0.6); break;
    case 'leaf': // blades between the lens elements: a whisper of a tick
      tick(o, 0.001, 0.55, r, sr, 1.35, 0.55); burst(o, 0.001, 2700, 1.5, 0.008, 0.3, r, sr); thump(o, 0.001, 420, 300, 0.02, 0.16, sr); lag = 0.004;
      tick(c, 0.0005, 0.62, r, sr, 1.28, 0.6); burst(c, 0.0005, 2500, 1.4, 0.009, 0.34, r, sr); thump(c, 0.001, 400, 280, 0.022, 0.18, sr); for (let i = 0; i < 4; i++) tick(c, 0.02 + i * 0.006, 0.07, r, sr, 1.1, 0.4); break;
    case 'film-slr': // big damped mirror, metal curtain with a spring, then the thumb winds on
      tick(o, 0.0008, 0.3, r, sr, 0.8); slap(o, j(0.026), 1.1, r, sr, 0.8, 1.35); tick(o, j(0.027), 0.35, r, sr, 0.7, 1.4); curtain(o, j(0.036), 0.007, 0.5, r, sr, 0.82); lag = 0.044;
      curtain(c, 0.0005, 0.0065, 0.7, r, sr, 0.82); slap(c, j(0.017), 1, r, sr, 0.72, 1.5); tick(c, j(0.018), 0.4, r, sr, 0.66, 1.6); slap(c, j(0.038), 0.26, r, sr, 0.9, 0.9); modal(c, 0.018, [[1740, 0.16, 0.5], [2630, 0.13, 0.4], [3910, 0.09, 0.25]], 0.1, r, sr);
      w = wind(r, sr); gap = 0.3; break;
    case 'rangefinder': // rubberised cloth: soft snick, no mirror
      burst(o, 0.001, 1500, 0.9, 0.022, 0.42, r, sr, { attack: 0.006, to: 2700 }); thump(o, 0.007, 330, 210, 0.026, 0.13, sr); burst(o, 0.007, 1250, 0.8, 0.016, 0.5, r, sr); tick(o, j(0.0085), 0.3, r, sr, 0.68, 0.8); lag = 0.009;
      burst(c, 0.0005, 1700, 0.9, 0.02, 0.45, r, sr, { attack: 0.0055, to: 2900 }); thump(c, 0.0065, 300, 185, 0.03, 0.16, sr); burst(c, 0.0065, 1150, 0.8, 0.018, 0.55, r, sr); tick(c, j(0.0075), 0.36, r, sr, 0.62, 0.9); modal(c, 0.008, [[2780, 0.11, 0.6], [4130, 0.08, 0.4]], 0.045, r, sr); break;
    case 'phone': { // a loudspeaker playing a stylised camera
      tick(o, 0.001, 0.8, r, sr, 0.8, 0.9); slap(o, 0.002, 0.5, r, sr, 2.1, 0.7); burst(o, 0.004, 1800, 0.8, 0.03, 0.25, r, sr, { attack: 0.008, to: 3600 }); lag = 0.045;
      tick(c, 0.0005, 0.9, r, sr, 0.9, 0.9); slap(c, 0.002, 0.42, r, sr, 2.4, 0.7); burst(c, 0.003, 3300, 0.8, 0.045, 0.2, r, sr, { attack: 0.003, to: 1900 }); for (const x of [o, c]) { filt(x, 'hp', 700, 0.8, sr); peakEq(x, 2600, 1.4, 1.8, sr); filt(x, 'lp', 9500, 0.8, sr); drive(x, 1.3); } break; }
    case 'instant': // plastic box: hollow clack, then rollers push the print out
      slap(o, 0.001, 0.9, r, sr, 1.25, 1.3); tick(o, 0.0015, 0.4, r, sr, 0.72); modal(o, 0.001, [[430, 0.07, 0.7], [780, 0.05, 0.7], [1260, 0.04, 0.6]], 0.2, r, sr); lag = 0.008;
      slap(c, 0.0008, 1, r, sr, 1.12, 1.4); tick(c, 0.001, 0.5, r, sr, 0.78); modal(c, 0.001, [[405, 0.08, 1], [735, 0.06, 0.6], [1180, 0.04, 0.4]], 0.28, r, sr); w = eject(r, sr); gap = 0.16; break;
    case 'medium': // 6x6 mirror box: ker-CLACK you feel in the chest
      tick(o, 0.0008, 0.4, r, sr, 0.72, 1.4); slap(o, j(0.03), 1.4, r, sr, 0.56, 2.1); thump(o, 0.03, 118, 74, 0.11, 0.34, sr); tick(o, j(0.031), 0.55, r, sr, 0.56, 2); slap(o, j(0.048), 0.6, r, sr, 0.85, 1.2); lag = 0.05;
      tick(c, 0.0005, 0.6, r, sr, 0.7, 1.4); slap(c, j(0.012), 1.25, r, sr, 0.6, 2); thump(c, 0.012, 132, 80, 0.1, 0.28, sr); tick(c, j(0.013), 0.6, r, sr, 0.6, 2.2); slap(c, j(0.034), 0.4, r, sr, 0.78, 1.2); modal(c, 0.013, [[840, 0.16, 0.5], [1510, 0.13, 0.5], [2440, 0.1, 0.3]], 0.13, r, sr);
      w = mk(0.52); motor(w, 0, 0.42, 175, 0.42, r, sr); for (let i = 0; i < 9; i++) tick(w, 0.03 + i * 0.041 * r.jit(0.05), 0.07, r, sr, 0.7, 0.6); slap(w, 0.425, 0.5, r, sr, 0.75, 1.1); tick(w, 0.426, 0.3, r, sr, 0.7); gap = 0.12; break;
  }
  for (const x of [o, c]) { atCheek(x, sr, r); fade(x, 0, 0.04, sr); } if (w.length > sr * 0.05) { atCheek(w, sr, r); fade(w, 0.002, 0.03, sr); }
  const x = new Float32Array(o.length + c.length + w.length); x.set(o); x.set(c, o.length); x.set(w, o.length + c.length); return { x, cuts: [o.length / sr, (o.length + c.length) / sr], lag, gap };
}
/** thumb lever: ratchet accelerating then slowing, film dragging over the sprockets, end stop, lever return */
function wind(r: Rnd, sr: number): Buf {
  const w = buf(sr, 0.85), T = 0.38; const drag = filt(pink(Math.round(T * sr), r), 'bp', t => 900 + 1500 * Math.sin((Math.PI * t) / T), 0.8, sr); apply(drag, t => Math.pow(Math.sin((Math.PI * clamp(t / T, 0, 1))), 0.8) * (0.75 + 0.25 * Math.sin(t * 190)), sr); add(w, drag, 0.01, 0.42, sr);
  const n = 17; for (let i = 0; i < n; i++) { const u = i / (n - 1), t = 0.012 + T * (0.5 - 0.5 * Math.cos(Math.PI * (0.1 + 0.83 * u))); tick(w, t, 0.16 * r.jit(0.25), r, sr, 0.72 + 0.12 * u, 0.7); if (i % 3 === 0) thump(w, t, 420, 300, 0.014, 0.08, sr); }
  slap(w, T + 0.015, 0.5, r, sr, 0.95, 0.9); tick(w, T + 0.016, 0.36, r, sr, 0.7); burst(w, T + 0.09, 1300, 0.8, 0.09, 0.1, r, sr, { attack: 0.05, to: 2100 }); slap(w, T + 0.17, 0.34, r, sr, 1.25, 0.7); tick(w, T + 0.171, 0.24, r, sr, 0.85); return w;
}
function eject(r: Rnd, sr: number): Buf {
  const w = buf(sr, 1.5); motor(w, 0.01, 1.22, 212, 0.62, r, sr, u => smooth(0, 0.06, u) * (1 - smooth(0.93, 1, u)) * (u > 0.12 && u < 0.86 ? 0.88 : 1), 9);
  const n = Math.round(0.95 * sr), p = filt(white(n, r), 'bp', 3300, 0.7, sr); apply(p, t => smooth(0, 0.1, t) * (1 - smooth(0.85, 0.95, t)) * (0.7 + 0.3 * Math.sin(TAU * 27 * t)), sr); add(w, p, 0.16, 0.16, sr); slap(w, 0.012, 0.35, r, sr, 1.3, 0.7); tick(w, 0.15, 0.24, r, sr, 0.8); slap(w, 1.19, 0.5, r, sr, 1.15, 0.9); tick(w, 1.225, 0.34, r, sr, 0.75); peakEq(w, 640, 1.2, 1.7, sr); return w;
}
/** press pack: other people's cameras, several metres away */
export function clicks(r: Rnd, sr: number, dur: number, xf: number): Buf {
  const o = buf(sr, dur + xf + 0.4), kinds: ShutterKind[] = ['dslr', 'dslr', 'mirrorless', 'mirrorless', 'film-slr']; const lib = kinds.map(k => shutter(k, r, sr)); for (const l of lib) l.x = norm(l.x);
  let t = 0.05; while (t < dur + xf) { const l = r.pick(lib), n = r.chance(0.45) ? r.int(3, 9) : 1, fps = r.range(6, 11), g = r.range(0.2, 1); const one = l.x.slice(0, Math.round(l.cuts[1] * sr)); for (let i = 0; i < n; i++) add(o, one, t + i / fps, g * r.jit(0.12), sr); if (r.chance(0.18)) burst(o, t, 6200, 6, 0.5, 0.012, r, sr, { attack: 0.2, to: 9800 }); t += r.chance(0.6) ? r.range(0.04, 0.35) : r.range(0.5, 1.3); }
  return room(filt(o, 'lp', 8500, 0.7, sr), sr, 0.4, 0.25).slice(0, Math.round((dur + xf) * sr));
}

// ---------- UI ----------
export type UiId = 'dial' | 'raise' | 'lower' | 'focus' | 'click' | 'hover' | 'back' | 'success' | 'level' | 'error';
/** felt-damped tine: warm analog voice for the few melodic UI cues */
function tine(o: Buf, t: number, f: number, g: number, t60: number, r: Rnd, sr: number) { modal(o, t, [[f, t60, 1], [f * 2.001, t60 * 0.55, 0.22], [f * 3.01, t60 * 0.3, 0.08], [f * 6.27, t60 * 0.12, 0.1]], g, r, sr, { detune: 0.0008, attack: 0.002 }); burst(o, t, f * 3, 1, 0.008, g * 0.18, r, sr); }
export function uiSound(id: UiId, r: Rnd, sr: number): Buf {
  let o = buf(sr, 0.16);
  switch (id) {
    case 'dial': tick(o, 0.001, 0.5, r, sr, 0.82, 0.55); thump(o, 0.001, 520, 340, 0.014, 0.4, sr, 0.0004); burst(o, 0.0085, 2600, 1.4, 0.006, 0.18, r, sr); tick(o, 0.0125, 0.13, r, sr, 1.05, 0.4); return o;
    case 'hover': burst(o, 0.001, 1900, 1.2, 0.012, 0.5, r, sr, { attack: 0.0012 }); thump(o, 0.001, 700, 560, 0.018, 0.25, sr); return filt(o, 'lp', 5000, 0.7, sr);
    case 'click': slap(o, 0.001, 0.6, r, sr, 2, 0.5); tick(o, 0.001, 0.32, r, sr, 0.75, 0.5); tick(o, 0.052, 0.16, r, sr, 0.95, 0.45); return o;
    case 'back': slap(o, 0.001, 0.6, r, sr, 1.45, 0.6); tick(o, 0.002, 0.18, r, sr, 0.62, 0.5); burst(o, 0.02, 1500, 0.8, 0.05, 0.12, r, sr, { attack: 0.015, to: 800 }); return o;
    case 'raise': case 'lower': { // sleeve, strap and body moving against a cotton jacket
      const up = id === 'raise'; o = buf(sr, 0.42); const n = Math.round(0.34 * sr), cl = filt(filt(pink(n, r), 'bp', t => (up ? 700 + 1700 * smooth(0, 0.22, t) : 2000 - 1300 * smooth(0, 0.28, t)), 0.6, sr), 'lp', 5200, 0.6, sr); const d = drift(r, 42, 0.4); apply(cl, t => Math.pow(Math.max(0, Math.sin((Math.PI * t) / 0.34)), up ? 1.4 : 1) * (0.62 + 0.38 * d(t)), sr); add(o, norm(cl), 0, 0.5, sr); for (let i = 0; i < 3; i++) tick(o, r.range(0.06, 0.25), r.range(0.02, 0.05), r, sr, 0.7, 1.4); slap(o, up ? 0.27 : 0.31, up ? 0.16 : 0.24, r, sr, up ? 1.3 : 0.9, 0.8); return o; }
    case 'focus': { o = buf(sr, 0.2); const beep = (t: number, d: number) => { const n = Math.round(d * sr), s = Math.round(t * sr); for (let i = 0; i < n; i++) { const e = Math.min(1, i / (0.0015 * sr), (n - i) / (0.006 * sr)), p = (TAU * 2489 * i) / sr; o[s + i] += e * (Math.sin(p) + 0.14 * Math.sin(2 * p) + 0.07 * Math.sin(3 * p)) * 0.5; } }; beep(0.001, 0.036); beep(0.073, 0.044); return o; }
    case 'success': o = buf(sr, 1.6); [76, 79, 83, 86].forEach((n, i) => tine(o, 0.002 + i * 0.085, 440 * 2 ** ((n - 69) / 12), 0.42 - i * 0.03, 1.1, r, sr)); return room(o, sr, 0.9, 0.22).slice(0, o.length);
    case 'level': { o = buf(sr, 3.1); const n = (m: number, t: number, g: number, d = 1.8) => tine(o, t, 440 * 2 ** ((m - 69) / 12), g, d, r, sr); [60, 64, 67, 71].forEach((m, i) => n(m, 0.002 + i * 0.018, 0.26)); [72, 76, 79, 83, 88].forEach((m, i) => n(m, 0.26 + i * 0.1, 0.34 - i * 0.02)); [48, 65, 69, 72, 76, 81].forEach((m, i) => n(m, 0.86 + i * 0.014, 0.24, 2.4)); return room(o, sr, 1.5, 0.3).slice(0, o.length); }
    case 'error': o = buf(sr, 0.5); for (const [t, f] of [[0.001, 233], [0.12, 196]] as const) { modal(o, t, [[f, 0.22, 1], [f * 2.02, 0.12, 0.35], [f * 3.9, 0.05, 0.14]], 0.5, r, sr, { attack: 0.002, detune: 0.002 }); burst(o, t, 900, 1, 0.02, 0.2, r, sr); } return o;
  }
}

// ---------- footsteps ----------
export type Surface = 'asphalt' | 'grass' | 'wood' | 'gravel' | 'water' | 'snow' | 'sand' | 'tile';
export const SURFACES: Surface[] = ['asphalt', 'grass', 'wood', 'gravel', 'water', 'snow', 'sand', 'tile'];
/** rising bubble chirp */
export function bubble(o: Buf, t: number, f: number, g: number, r: Rnd, sr: number) { const s = Math.round(t * sr), T = Math.min(0.12, 26 / f), n = Math.min(o.length - s, Math.round(T * sr)), up = r.range(0.05, 0.6); let p = 0; for (let i = 0; i < n; i++) { const u = i / n; p += (TAU * f * (1 + up * u * u)) / sr; o[s + i] += g * Math.sin(p) * Math.exp(-5 * u) * Math.min(1, i / (0.0012 * sr)) * (1 - u); } }
/** scatter of tiny impacts; dens(t) relative density over dur */
export function grains(o: Buf, t0: number, dur: number, count: number, dens: (u: number) => number, one: (t: number, u: number) => void, r: Rnd) { for (let i = 0; i < count; i++) for (let k = 0; k < 12; k++) { const u = r.next(); if (r.next() < dens(u)) { one(t0 + u * dur, u); break; } } }
export type StepPart = 'heel' | 'toe';
/** A footfall is two events: the heel lands, then the sole rolls off. They are separate sounds, and the engine places the second one in time by walking speed, so that no two steps are the same. */
export function stepPart(s: Surface, part: StepPart, r: Rnd, sr: number): Buf {
  const heel = part === 'heel', o = buf(sr, s === 'water' ? 0.55 : s === 'gravel' || s === 'grass' ? 0.38 : 0.32), k = r.jit(0.14), front = (u: number) => Math.exp(-4.5 * u), back = (u: number) => Math.pow(Math.sin(Math.PI * clamp(u * 0.9 + 0.08, 0, 1)), 1.4);
  const scuff = (t: number, d: number, f: number, g: number, q = 0.6) => { const n = Math.round(d * sr), x = filt(white(n, r), 'bp', f * r.jit(0.12), q, sr), m = drift(r, 90, d); apply(x, v => Math.pow(Math.sin(Math.PI * clamp(v / d, 0, 1)), 1.3) * (0.7 + 0.3 * m(v)), sr); add(o, x, t, g, sr); };
  const grit = (n: number, d: number, f0: number, f1: number, g0: number, g1: number, t60 = 0.005, q = 2) => grains(o, 0.002, d, n, heel ? front : back, t => burst(o, t, f0 * Math.pow(f1 / f0, r.next()), q, t60 * r.jit(0.5), g0 + (g1 - g0) * Math.pow(r.next(), 2), r, sr), r);
  switch (s) {
    case 'asphalt': if (heel) { thump(o, 0.003, r.range(118, 185), r.range(72, 104), r.range(0.035, 0.06), r.range(0.13, 0.26), sr, 0.003); burst(o, 0.003, 950 * k, 0.6, 0.026, 0.7, r, sr, { attack: 0.001 }); burst(o, 0.003, 3100 * k, 0.8, 0.01, 0.34, r, sr); modal(o, 0.003, [[236, 0.035, 0.6], [540, 0.028, 0.6], [1010, 0.018, 0.4]], 0.14, r, sr, { detune: 0.12 }); grit(9, 0.08, 2800, 7600, 0.03, 0.16); } else { burst(o, 0.004, 1250 * k, 0.6, 0.024, 0.34, r, sr, { attack: 0.003 }); thump(o, 0.004, 128 * k, 90, 0.03, 0.1, sr, 0.004); scuff(0, r.range(0.08, 0.15), 3600, r.range(0.1, 0.24)); grit(10, 0.13, 3000, 7800, 0.02, 0.14); } break;
    case 'tile': if (heel) { thump(o, 0.003, 210 * k, 130, 0.03, 0.35, sr, 0.001); burst(o, 0.003, 2100 * k, 0.7, 0.012, 0.6, r, sr); modal(o, 0.003, [[640, 0.04, 0.4], [1420, 0.035, 0.5], [2350, 0.03, 0.5], [3900, 0.02, 0.3]], 0.3 * k, r, sr, { detune: 0.06 }); } else { burst(o, 0.003, 2500 * k, 0.8, 0.012, 0.4, r, sr); modal(o, 0.003, [[720, 0.03, 0.4], [1660, 0.026, 0.4]], 0.14, r, sr, { detune: 0.08 }); scuff(0.004, 0.09, 5200, 0.09); if (r.chance(0.16)) modal(o, 0.05, [[2350 * k, 0.045, 0.6], [2920 * k, 0.03, 0.4]], 0.05, r, sr, { attack: 0.02 }); } break;
    case 'wood': if (heel) { thump(o, 0.003, 128 * k, 88, 0.09, 0.32, sr, 0.002); modal(o, 0.003, [[182, 0.09, 0.6], [297, 0.09, 0.8], [465, 0.07, 0.7], [790, 0.05, 0.5], [1290, 0.03, 0.35]], 0.4 * k, r, sr, { detune: 0.07 }); burst(o, 0.003, 1500 * k, 0.6, 0.016, 0.7, r, sr); } else { thump(o, 0.004, 185 * k, 130, 0.05, 0.24, sr, 0.002); modal(o, 0.004, [[226, 0.07, 0.6], [374, 0.06, 0.6], [880, 0.03, 0.3]], 0.2 * k, r, sr, { detune: 0.09 }); burst(o, 0.004, 1900, 0.7, 0.012, 0.32, r, sr); if (r.chance(0.35)) scuff(0.04, 0.18, r.range(520, 760), 0.12, 9); } break;
    case 'grass': if (heel) { thump(o, 0.01, 105 * k, 62, 0.06, 0.36, sr, 0.008); scuff(0, 0.12, 2600, 0.34, 0.5); grit(20, 0.12, 2300, 6500, 0.02, 0.14, 0.008, 1.5); } else { scuff(0, r.range(0.14, 0.22), 4100, 0.3, 0.5); scuff(0.03, 0.12, 1500, 0.1, 0.6); grit(26, 0.24, 2600, 7600, 0.03, 0.17, 0.008, 1.5); } break;
    case 'gravel': if (heel) { thump(o, 0.006, 120 * k, 75, 0.05, 0.34, sr, 0.005); scuff(0, 0.1, 1700, 0.2); grit(46, 0.13, 1200, 5200, 0.05, 0.62, 0.011, 2.2); } else { grit(44, 0.22, 1500, 6200, 0.04, 0.6, 0.01, 2.2); for (let i = r.int(1, 3); i > 0; i--) { const t = r.range(0.05, 0.27); modal(o, t, [[r.range(1700, 3200), 0.012, 1], [r.range(3400, 5200), 0.008, 0.6]], r.range(0.08, 0.26), r, sr); } } break;
    case 'sand': if (heel) { thump(o, 0.012, 92 * k, 58, 0.06, 0.32, sr, 0.01); scuff(0, 0.15, 1400, 0.42, 0.45); } else { scuff(0, r.range(0.17, 0.24), 2300, 0.4, 0.45); grit(16, 0.2, 2800, 6000, 0.01, 0.05, 0.006); } break;
    case 'snow': { const sq = r.range(0.9, 1.15); if (heel) thump(o, 0.012, 98 * k, 60, 0.07, 0.3, sr, 0.01); grains(o, 0.004, heel ? 0.17 : 0.21, 140, u => Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.7), (t, u) => burst(o, t, sq * ((heel ? 850 : 1500) + 1100 * u) * r.jit(0.25), 5, 0.007, r.range(0.06, 0.24), r, sr), r); break; }
    case 'water': if (heel) { burst(o, 0.004, 850 * k, 0.5, 0.12, 0.6, r, sr, { attack: 0.006, to: 1900 }); thump(o, 0.006, 160, 90, 0.05, 0.3, sr, 0.005); for (let i = 0; i < 14; i++) bubble(o, 0.02 + Math.pow(r.next(), 1.6) * 0.3, r.range(420, 1700), r.range(0.05, 0.24), r, sr); } else { burst(o, 0.002, 4200, 0.6, 0.18, 0.4, r, sr, { attack: 0.03, to: 2900 }); for (let i = 0; i < 14; i++) bubble(o, 0.03 + Math.pow(r.next(), 1.4) * 0.38, r.range(900, 2800), r.range(0.04, 0.2), r, sr); } break;
  }
  return fade(filt(o, 'hp', 45, 0.7, sr), 0.001, 0.06, sr);
}
/** both parts at an easy walking pace */
export function step(s: Surface, r: Rnd, sr: number): Buf { const o = buf(sr, s === 'water' ? 0.7 : 0.5); add(o, stepPart(s, 'heel', r, sr), 0, 1, sr); return add(o, stepPart(s, 'toe', r, sr), r.range(0.085, 0.125), 0.6, sr); }
export type BodyId = 'cloth' | 'gear' | 'wet';
/** what else moves with a step: trouser legs and jacket, the strap and the bag, water under the sole */
export function body(id: BodyId, r: Rnd, sr: number): Buf {
  const o = buf(sr, 0.36); if (id === 'cloth') { const d = r.range(0.17, 0.3), n = Math.round(d * sr), f = r.range(1100, 2300), x = filt(filt(pink(n, r), 'bp', t => f * (1 + 0.5 * Math.sin((Math.PI * t) / d)), 0.6, sr), 'lp', 5200, 0.6, sr), m = drift(r, 55, d); apply(x, t => Math.pow(Math.max(0, Math.sin((Math.PI * t) / d)), 1.3) * (0.6 + 0.4 * m(t)), sr); add(o, x, 0.002, 1, sr); }
  else if (id === 'gear') { const t = r.range(0.004, 0.05); if (r.chance(0.5)) slap(o, t, r.range(0.2, 0.4), r, sr, r.range(1.1, 1.7), 0.8); for (let i = r.int(1, 3); i > 0; i--) tick(o, t + r.range(0, 0.15), r.range(0.08, 0.3), r, sr, r.range(0.6, 1), 1.5); if (r.chance(0.5)) { const n = Math.round(0.14 * sr), x = filt(pink(n, r), 'bp', r.range(420, 800), 5, sr), m = drift(r, 38, 0.2); apply(x, v => Math.sin((Math.PI * v) / 0.14) * Math.max(0, m(v)), sr); add(o, x, 0.02, 0.8, sr); } }
  else { burst(o, 0.003, 2300 * r.jit(0.15), 0.7, 0.05, 0.5, r, sr, { attack: 0.004, to: 5200 }); for (let i = r.int(3, 7); i > 0; i--) bubble(o, r.range(0.005, 0.12), r.range(900, 2900), r.range(0.05, 0.2), r, sr); burst(o, r.range(0.06, 0.11), 1500, 1.1, 0.06, 0.24, r, sr, { attack: 0.03, to: 3900 }); }
  return fade(o, 0.001, 0.05, sr);
}

// ---------- the camera in the hands ----------
export type FoleyAct = 'dial' | 'focus' | 'raise' | 'lower';
/** every camera class has its own dials, focus and handling: a phone taps, a film camera clacks, only electronic ones beep */
export function foley(k: ShutterKind, act: FoleyAct, r: Rnd, sr: number): Buf {
  if (act === 'raise' || act === 'lower') { const o = uiSound(act, r, sr), t = act === 'raise' ? r.range(0.25, 0.28) : r.range(0.29, 0.32); if (k === 'dslr' || k === 'medium') { slap(o, t, k === 'medium' ? 0.4 : 0.26, r, sr, k === 'medium' ? 0.7 : 0.95, 1.2); thump(o, t, 128, 84, 0.05, 0.12, sr, 0.003); } else if (k === 'film-slr' || k === 'rangefinder' || k === 'leaf') for (let i = 0; i < 3; i++) tick(o, r.range(0.05, 0.27), r.range(0.05, 0.13), r, sr, 0.68, 2.2); /* strap rings */ else if (k === 'instant') modal(o, t, [[420, 0.05, 0.7], [760, 0.04, 0.6], [1180, 0.03, 0.4]], 0.16, r, sr, { detune: 0.04 }); else if (k === 'phone') burst(o, t, 1500, 0.9, 0.007, 0.22, r, sr); return o; }
  if (act === 'dial') { const o = buf(sr, 0.17), j = () => r.jit(0.12); switch (k) {
    case 'mirrorless': tick(o, 0.001, 0.42 * j(), r, sr, 1.18, 0.4); thump(o, 0.001, 560, 380, 0.01, 0.24, sr, 0.0004); tick(o, 0.009, 0.1 * j(), r, sr, 1.45, 0.3); break;
    case 'dslr': tick(o, 0.001, 0.46 * j(), r, sr, 0.82, 0.55); thump(o, 0.001, 430, 280, 0.018, 0.48, sr, 0.0004); burst(o, 0.0085, 2200, 1.3, 0.007, 0.2, r, sr); tick(o, 0.0125, 0.13, r, sr, 1.05, 0.4); break;
    case 'leaf': burst(o, 0.001, 1700, 1.2, 0.014, 0.4, r, sr); tick(o, 0.002, 0.28 * j(), r, sr, 0.9, 0.8); modal(o, 0.002, [[2620, 0.06, 0.5], [3950, 0.05, 0.4]], 0.07, r, sr); break;
    case 'film-slr': tick(o, 0.001, 0.58 * j(), r, sr, 0.7, 1.3); slap(o, 0.001, 0.34, r, sr, 1.3, 0.6); modal(o, 0.001, [[1980, 0.07, 0.6], [3120, 0.06, 0.4]], 0.08, r, sr); tick(o, 0.021, 0.14, r, sr, 0.8, 0.9); break;
    case 'phone': thump(o, 0.001, 188, 150, 0.018, 0.6, sr, 0.0008); burst(o, 0.001, 1400, 1, 0.005, 0.24, r, sr); filt(o, 'lp', 3200, 0.7, sr); break;
    case 'instant': slap(o, 0.001, 0.7 * j(), r, sr, 1.5, 0.7); modal(o, 0.001, [[610, 0.03, 0.7], [1020, 0.025, 0.5]], 0.2, r, sr, { detune: 0.04 }); break;
    case 'rangefinder': tick(o, 0.001, 0.36 * j(), r, sr, 1.02, 0.9); tick(o, 0.0145, 0.2, r, sr, 1.15, 0.7); modal(o, 0.001, [[3350, 0.05, 0.5], [5100, 0.035, 0.3]], 0.05, r, sr); break;
    case 'medium': slap(o, 0.001, 0.8 * j(), r, sr, 0.85, 1.1); tick(o, 0.003, 0.5, r, sr, 0.62, 1.6); thump(o, 0.001, 210, 140, 0.03, 0.4, sr); tick(o, 0.03, 0.2, r, sr, 0.7, 1); break; } return fade(o, 0, 0.02, sr); }
  const o = buf(sr, 0.36), beep = (t: number, d: number, f: number, g: number, h = 0.14) => { const n = Math.round(d * sr), s = Math.round(t * sr); for (let i = 0; i < n; i++) { const e = Math.min(1, i / (0.0022 * sr), (n - i) / (0.008 * sr)), p = (TAU * f * i) / sr; o[s + i] += e * g * (Math.sin(p) + h * Math.sin(2 * p) + h * 0.5 * Math.sin(3 * p)); } };
  /** a hand on a greased focus ring */ const ring = (d: number, f: number, g: number) => { const n = Math.round(d * sr), x = filt(pink(n, r), 'bp', t => f * (1 + 0.35 * Math.sin((Math.PI * t) / d)), 1.1, sr), m = drift(r, 46, d); apply(x, t => Math.pow(Math.sin((Math.PI * clamp(t / d, 0, 1))), 0.8) * (0.65 + 0.35 * m(t)), sr); add(o, x, 0.001, g, sr); };
  switch (k) {
    case 'mirrorless': motor(o, 0.001, 0.05, 620, 0.1, r, sr); beep(0.052, 0.028, 2349, 0.36, 0.06); beep(0.108, 0.034, 2349, 0.42, 0.06); break;
    case 'dslr': motor(o, 0.001, 0.085, 960, 0.2, r, sr, undefined, 5); tick(o, 0.084, 0.12, r, sr, 0.9, 0.6); beep(0.094, 0.036, 2489, 0.46); beep(0.166, 0.044, 2489, 0.46); break;
    case 'leaf': ring(0.1, 1150, 0.5); tick(o, 0.104, 0.24, r, sr, 1.1, 0.6); break;
    case 'film-slr': ring(0.13, 820, 0.7); tick(o, 0.128, 0.3, r, sr, 0.75, 1.1); thump(o, 0.128, 300, 220, 0.015, 0.16, sr); break;
    case 'phone': thump(o, 0.002, 190, 150, 0.014, 0.5, sr); thump(o, 0.075, 190, 150, 0.014, 0.42, sr); beep(0.075, 0.06, 1568, 0.1, 0.03); break;
    case 'instant': slap(o, 0.002, 0.4, r, sr, 1.7, 0.6); tick(o, 0.055, 0.22, r, sr, 0.9, 0.6); break;
    case 'rangefinder': ring(0.075, 1900, 0.42); tick(o, 0.078, 0.26, r, sr, 0.95, 0.9); modal(o, 0.078, [[3350, 0.06, 0.5]], 0.05, r, sr); break;
    case 'medium': ring(0.17, 640, 0.9); slap(o, 0.165, 0.4, r, sr, 1, 0.9); tick(o, 0.167, 0.24, r, sr, 0.7, 1.4); break;
  }
  return fade(o, 0, 0.03, sr);
}

// ---------- objects ----------
export function ballKick(r: Rnd, sr: number) { const o = buf(sr, 0.4), k = r.jit(0.07); thump(o, 0.001, 190 * k, 92, 0.08, 0.5, sr, 0.0009); burst(o, 0.001, 1500 * k, 0.6, 0.016, 1.1, r, sr); burst(o, 0.001, 480, 0.8, 0.035, 0.8, r, sr); modal(o, 0.002, [[212, 0.08, 0.9], [348, 0.07, 0.9], [496, 0.05, 0.6], [820, 0.03, 0.4]], 0.34, r, sr, { detune: 0.03 }); burst(o, 0.012, 3800, 0.6, 0.05, 0.06, r, sr, { attack: 0.01 }); return o; }
export function net(r: Rnd, sr: number) { const o = buf(sr, 0.95), n = o.length; const x = filt(pink(n, r), 'bp', t => 3200 - 1700 * smooth(0, 0.5, t), 0.55, sr), d = drift(r, 34, 1); apply(x, curveEnv([[0, 0], [0.035, 1], [0.16, 0.55], [0.5, 0.14], [0.95, 0]], t => 0.65 + 0.35 * d(t)), sr); add(o, norm(x), 0, 0.75, sr); thump(o, 0.01, 120, 70, 0.09, 0.28, sr, 0.01); grains(o, 0.02, 0.5, 26, u => Math.exp(-4 * u), t => burst(o, t, r.range(1800, 5200), 2, 0.012, r.range(0.05, 0.16), r, sr), r); modal(o, 0.05, [[412, 0.4, 0.5], [667, 0.3, 0.3], [1093, 0.22, 0.2]], 0.07, r, sr); return o; }
const curveEnv = (p: [number, number][], m: (t: number) => number) => { const c = curve(p); return (t: number) => c(t) * m(t); };
/** one pair of hands */
export function clapOne(o: Buf, t: number, g: number, f: number, r: Rnd, sr: number) { burst(o, t, f, 1.6, r.range(0.014, 0.028), g, r, sr, { attack: 0.0006 }); burst(o, t + 0.0012, f * 2.3, 0.8, 0.006, g * 0.5, r, sr); burst(o, t, f * 0.55, 1.4, 0.022, g * 0.5, r, sr); }
export function applause(r: Rnd, sr: number, dur: number, people: number, swell = false): Buf {
  const o = buf(sr, dur), lib = Array.from({ length: 26 }, () => { const b = buf(sr, 0.05); clapOne(b, 0.001, 1, r.range(850, 1900), r, sr); return b; });
  for (let p = 0; p < people; p++) { const per = 1 / r.range(3, 4.8), near = Math.pow(r.next(), 2) * 0.9 + 0.12, b = [r.pick(lib), r.pick(lib)]; let t = r.next() * per + (swell ? r.next() * 0.5 : 0); const end = swell ? dur * r.range(0.55, 1) : dur; while (t < end - 0.05) { add(o, b[r.chance(0.5) ? 0 : 1], t, near * r.jit(0.3), sr); t += per * r.jit(0.09); } }
  if (swell) fade(o, 0.25, dur * 0.35, sr); return o;
}
export function door(r: Rnd, sr: number) { const o = buf(sr, 1.5); tick(o, 0.004, 0.3, r, sr, 0.6, 1.6); slap(o, 0.006, 0.18, r, sr, 1.6, 0.8); tick(o, 0.075, 0.2, r, sr, 0.7, 1.2); const n = Math.round(0.4 * sr); { const x = new Float32Array(n), a = new Svf(560, 14, sr), b = new Svf(1230, 12, sr), d = drift(r, 9, 0.5); let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += (62 + 34 * d(t) + 60 * t) / sr; let e = 0; if (p >= 1) { p -= 1; e = 6 * r.jit(0.4); } x[i] = (a.run(e).b + b.run(e).b * 0.7) * Math.sin((Math.PI * i) / n); } add(o, norm(x), 0.16, 0.06, sr); } burst(o, 0.52, 380, 0.6, 0.12, 0.1, r, sr, { attack: 0.09 }); thump(o, 0.66, 112, 72, 0.13, 0.42, sr, 0.002); modal(o, 0.66, [[158, 0.14, 0.7], [241, 0.13, 0.9], [398, 0.1, 0.8], [712, 0.06, 0.5]], 0.42, r, sr, { detune: 0.05 }); burst(o, 0.66, 900, 0.6, 0.045, 1, r, sr); tick(o, 0.672, 0.4, r, sr, 0.62, 1.5); tick(o, 0.71, 0.14, r, sr, 0.7, 1.2); return o; }
export function knife(r: Rnd, sr: number, dur: number) { const o = buf(sr, dur); let t = 0.02; while (t < dur - 0.3) { const n = r.int(5, 11), per = r.range(0.135, 0.19); for (let i = 0; i < n && t < dur - 0.2; i++) { const g = r.jit(0.22) * (i === n - 1 ? 1.2 : 1); thump(o, t, 260 * r.jit(0.05), 175, 0.04, 0.24 * g, sr, 0.0006); modal(o, t, [[258, 0.05, 0.5], [486, 0.05, 0.8], [910, 0.035, 0.8], [1530, 0.025, 0.6]], 0.4 * g, r, sr, { detune: 0.02 }); burst(o, t, 3200, 0.7, 0.009, 0.7 * g, r, sr); modal(o, t, [[5230, 0.07, 0.4], [7410, 0.05, 0.3]], 0.035 * g, r, sr); burst(o, t - 0.028 > 0 ? t - 0.028 : 0, 4200, 0.8, 0.03, 0.07 * g, r, sr, { attack: 0.012 }); t += per * r.jit(0.07); } t += r.range(0.35, 0.8); if (r.chance(0.5)) burst(o, t - 0.3, 2100, 0.8, 0.16, 0.08, r, sr, { attack: 0.08, to: 3400 }); } return o; }
export function clink(r: Rnd, sr: number) { const o = buf(sr, 1.6); for (let g = 0; g < 2; g++) { const f = r.range(0.88, 1.18), t = 0.001 + g * r.range(0.0004, 0.002); modal(o, t, [[1840 * f, 0.75, 0.5], [1853 * f, 0.7, 0.35], [3720 * f, 0.55, 0.8], [5630 * f, 0.4, 0.6], [7980 * f, 0.26, 0.45], [10700 * f, 0.15, 0.3]], 0.4, r, sr, { detune: 0.004 }); } burst(o, 0.001, 7000, 0.7, 0.004, 0.45, r, sr); if (r.chance(0.6)) modal(o, r.range(0.05, 0.11), [[3910, 0.4, 0.7], [6200, 0.3, 0.5], [9100, 0.15, 0.3]], 0.12, r, sr); return o; }
export function bikeBell(r: Rnd, sr: number) { const o = buf(sr, 1.9), f = r.range(0.94, 1.07); const ring = (t0: number) => { for (let i = 0; i < 9; i++) { const t = t0 + i * 0.0235 * r.jit(0.05); modal(o, t, [[2093 * f, 0.9, 0.7], [2104 * f, 0.85, 0.5], [4870 * f, 0.5, 0.7], [5010 * f, 0.4, 0.3], [8420 * f, 0.22, 0.4]], 0.16 * r.jit(0.3), r, sr, { detune: 0.0006 }); tick(o, t, 0.05, r, sr, 1.1, 0.5); } }; ring(0.002); ring(0.33); return o; }
export function hooves(r: Rnd, sr: number, strides: number, herd: number): Buf { // four-beat gallop on dry ground, wraps
  const per = 0.46, n = Math.round(per * strides * sr), o: Buf = new Float32Array(n), hits = Array.from({ length: 10 }, () => { const b = buf(sr, 0.2), k = r.jit(0.14); thump(b, 0.002, 135 * k, 74, 0.075, 0.5, sr, 0.0025); burst(b, 0.002, 560 * k, 0.55, 0.045, 1.1, r, sr); burst(b, 0.004, 2400, 0.6, 0.02, 0.16, r, sr); grains(b, 0.01, 0.11, 9, u => 1 - u, t => burst(b, t, r.range(1500, 4500), 1.5, 0.01, r.range(0.03, 0.1), r, sr), r); return b; });
  for (let h = 0; h < herd; h++) { const ph = r.next(), g = h ? r.range(0.25, 0.7) : 1, cyc = strides + (h ? r.int(-1, 1) : 0); for (let s = 0; s < cyc; s++) [0, 0.17, 0.3, 0.45].forEach((b, i) => { const t = ((s + b + ph) / cyc) * (n / sr) + r.bi() * 0.007, src = r.pick(hits), o0 = Math.round(t * sr); for (let k = 0; k < src.length; k++) o[(o0 + k + n) % n] += src[k] * g * [0.8, 1, 0.9, 0.7][i]; }); } return o;
}
export function skateboard(r: Rnd, sr: number, dur: number, xf: number): Buf { const T = dur + xf, n = Math.round(T * sr), o = filt(pink(n, r), 'bp', 620, 0.5, sr); const hi = filt(white(n, r), 'bp', 3100, 0.7, sr), d = drift(r, 26, T), v = drift(r, 0.7, T); for (let i = 0; i < n; i++) { const t = i / sr; o[i] = (o[i] * 1.5 + hi[i] * 0.1) * (0.8 + 0.2 * d(t)) * (0.88 + 0.12 * v(t)); } let t = 0.2; while (t < T - 0.2) { for (const dt of [0, 0.115]) { thump(o, t + dt, 210, 130, 0.04, 0.5, sr, 0.0008); burst(o, t + dt, 1700, 0.7, 0.014, 0.42, r, sr); modal(o, t + dt, [[340, 0.05, 1], [610, 0.04, 0.6], [1180, 0.03, 0.4]], 0.16, r, sr); } t += r.range(0.75, 1.1); } return loopify(o, Math.round(dur * sr)); }
export function confetti(r: Rnd, sr: number) { const o = buf(sr, 2.6); thump(o, 0.002, 190, 62, 0.16, 1, sr, 0.0008); burst(o, 0.002, 1200, 0.5, 0.06, 0.85, r, sr); burst(o, 0.01, 2600, 0.5, 0.4, 0.3, r, sr, { attack: 0.01, to: 5200 }); grains(o, 0.18, 2.2, 340, u => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.55)), 1.2), t => burst(o, t, r.range(3000, 9000), 2, r.range(0.004, 0.014), r.range(0.01, 0.06), r, sr), r); return o; }
/** plates stacked, a fork put down */
export function dishes(r: Rnd, sr: number) { const o = buf(sr, 2); let t = 0.003; for (let i = 0, n = r.int(2, 6); i < n; i++) { const f = r.range(0.8, 1.35), g = r.range(0.35, 1) * (1 - i * 0.08), plate = r.chance(0.6), hit = (t: number, g: number) => { modal(o, t, plate ? [[1120 * f, 0.16, 0.7], [1890 * f, 0.14, 0.9], [2960 * f, 0.1, 0.7], [4380 * f, 0.07, 0.5], [6100 * f, 0.04, 0.3]] : [[3150 * f, 0.22, 0.6], [5240 * f, 0.18, 0.6], [7600 * f, 0.1, 0.4], [9900 * f, 0.06, 0.25]], (plate ? 0.35 : 0.2) * g, r, sr, { detune: 0.01 }); burst(o, t, 3800, 0.7, 0.006, 0.4 * g, r, sr); }; hit(t, g); if (r.chance(0.35)) { let d = 0.07, u = t; for (let j = 1; j < 5; j++) { u += d; d *= 0.72; hit(u, g * Math.pow(0.55, j)); } } t += r.range(0.06, 0.4); } return fade(room(o, sr, 0.35, 0.2).slice(0, o.length), 0, 0.2, sr); }
/** something small in dry leaves */
export function rustle(r: Rnd, sr: number) { const o = buf(sr, 1.7); let t = 0.01; for (let i = r.int(2, 5); i > 0; i--) { const d = r.range(0.07, 0.2); grains(o, t, d, r.int(10, 26), u => Math.sin(Math.PI * u), q => burst(o, q, r.range(1800, 6800), 1.6, r.range(0.003, 0.012), r.range(0.05, 0.35), r, sr), r); t += d + r.range(0.03, 0.22); } return fade(o, 0.002, 0.1, sr); }
export { tick, slap, motor, gain as gainBuf };
