/** Human voices by source-filter synthesis: talkers, laughs, crowds, choirs. Never intelligible, always human-shaped. */
import { type Buf, Rnd, Svf, TAU, add, apply, bank, buf, burst, clamp, curve, drift, drive, fade, filt, loopify, midi, modal, norm, normRms, peakEq, pink, room, saw, smooth, thump, white } from './dsp.ts';
import { applause, clapOne } from './mech.ts';

type Vowel = 'a' | 'o' | 'O' | 'u' | 'e' | 'i' | '@' | 'E' | 'm';
const F: Record<Vowel, readonly number[]> = { a: [740, 1180, 2550, 3500], o: [560, 880, 2450, 3400], O: [430, 780, 2400, 3300], u: [330, 850, 2250, 3200], e: [480, 1850, 2550, 3500], i: [290, 2250, 3000, 3700], '@': [510, 1420, 2480, 3450], E: [600, 1720, 2480, 3500], m: [260, 1100, 2200, 3200] };
const V = Object.keys(F) as Vowel[];

/** one person speaking gibberish phrases between t0 and t1 */
export function talk(out: Buf, t0: number, t1: number, r: Rnd, sr: number, o: { f0: number; tract: number; gain: number; effort?: number; pause?: [number, number]; phrase?: [number, number]; rate?: number }): void {
  const eff = o.effort ?? 0.3, rate = o.rate ?? 1, tail = 1.2 - eff * 0.9; let t = t0;
  while (t < t1 - 0.4) {
    const len = Math.min(t1 - t - 0.05, r.range(...(o.phrase ?? [0.8, 2.8]))); const amp: [number, number][] = [[0, 0]], pitch: [number, number][] = [], f: [number, number][][] = [[], [], [], []]; const nz: [number, number, number, number][] = []; let s = 0.02; const ask = r.chance(0.22);
    while (s < len - 0.12) { const d = r.range(0.11, 0.24) / rate * (r.chance(0.18) ? 1.6 : 1), v = r.pick(V.slice(0, 8)), st = r.chance(0.38) ? 1 : r.range(0.45, 0.75), c = r.next(), u = s / len; const cd = c < 0.75 ? 0.035 : 0.055; amp.push([s, 0.12], [s + cd, st], [s + d * 0.75, st * 0.8]); if (c < 0.3) nz.push([s + cd - 0.008, 3200, 0.025, 0.22 * st]); else if (c < 0.52) nz.push([s, 6000, 0.07, 0.14 * st]); pitch.push([s + d * 0.4, o.f0 * (1.14 - 0.26 * u + (st > 0.9 ? 0.14 + eff * 0.12 : 0) + r.gauss() * 0.05) * (ask && u > 0.8 ? 1.25 : 1)]); for (let k = 0; k < 4; k++) { const x = F[v][k] * o.tract * (k ? 1 : 1 + eff * 0.12); f[k].push([s + cd, x], [s + d * 0.8, x * r.jit(0.04)]); } s += d; }
    if (pitch.length) {
      amp.push([s + 0.05, 0]); const n = Math.min(out.length - Math.round(t * sr), Math.round((s + 0.06) * sr)), o0 = Math.round(t * sr); const A = curve(amp), P = curve(pitch), C = f.map(q => curve(q)), S = f.map(() => new Svf(500, 5, sr)), G = [1, 0.5 + 0.35 * eff, 0.2 + 0.4 * eff, 0.1 + 0.22 * eff], jt = drift(r, 28, len + 0.2); let p = 0, a = 0, fr = o.f0, lp = 0; const k1 = Math.exp((-TAU * (900 + 5200 * eff)) / sr);
      for (let i = 0; i < n; i++) { if ((i & 31) === 0) { const x = i / sr; a = A(x); fr = P(x) * (1 + 0.012 * jt(x)); for (let k = 0; k < 4; k++) S[k].set(C[k](x), 5 + k * 1.5, sr); } const dt = fr / sr; p += dt; if (p >= 1) p -= 1; const x = saw(p, dt) + (r.next() - 0.5) * 0.14; lp = x + (lp - x) * k1; let y = 0; for (let k = 0; k < 4; k++) y += S[k].run(lp).b * G[k]; out[o0 + i] += y * a * o.gain; }
      for (const [x, fq, d, g] of nz) burst(out, t + x, fq * r.jit(0.2), 1, d, g * o.gain * (0.5 + eff * 0.4), r, sr, { attack: d * 0.25 });
    }
    t += s + r.range(...(o.pause ?? [0.25, 1.6])) * tail;
  }
}
const person = (r: Rnd) => { const m = r.chance(0.5); return { f0: m ? r.range(95, 145) : r.range(175, 240), tract: m ? r.range(0.94, 1.03) : r.range(1.1, 1.2) }; };

/** room full of quiet conversation */
export function murmur(r: Rnd, sr: number, dur: number, people: number, xf = 1.5): Buf {
  const T = dur + xf, o = buf(sr, T + 0.2); for (let i = 0; i < people; i++) { const near = Math.pow(r.next(), 1.8); talk(o, r.next() * 1.2, T, r, sr, { ...person(r), gain: 0.25 + 0.75 * near, effort: r.range(0.08, 0.4), rate: r.range(0.9, 1.15) }); }
  filt(o, 'lp', 2900, 0.6, sr); filt(o, 'hp', 130, 0.7, sr); return loopify(room(o, sr, 0.55, 0.8, { damp: 2600 }).slice(0, Math.round(T * sr)), Math.round(dur * sr));
}
/** a mass of sustained shouts filtered in vowel groups + breath noise. e(t): energy 0..1 (brightness + density) */
export function crowd(r: Rnd, sr: number, dur: number, o: { voices: number; vowels: Vowel[]; f0?: [number, number]; e: (t: number) => number; len?: [number, number]; glide?: number; noise?: number; together?: number }): Buf {
  const G = 6, n = Math.round(dur * sr), out: Buf = new Float32Array(n);
  for (let g = 0; g < G; g++) {
    const src: Buf = new Float32Array(n), v = F[o.vowels[g % o.vowels.length]], sc = g < 3 ? r.range(0.95, 1.04) : r.range(1.1, 1.22); const count = Math.ceil(o.voices / G);
    for (let k = 0; k < count; k++) { const L = r.range(...(o.len ?? [0.7, 2.4])), t = o.together !== undefined ? o.together + Math.abs(r.gauss()) * 0.22 : r.range(-0.4, dur - 0.2), male = g < 3, base = (o.f0 ? r.range(...o.f0) : r.range(190, 330)) * (male ? 1 : 1.55); const s0 = Math.round(t * sr), m = Math.round(L * sr), vib = r.range(4, 6.5), vd = r.range(0.003, 0.018), up = r.range(0.04, 0.2), gl = o.glide ?? r.range(-0.25, 0.05), w = Math.pow(r.next(), 1.5) * 0.8 + 0.2; let p = r.next(), fr = base; const st = Math.max(0, -s0); for (let i = st; i < m && s0 + i < n; i++) { if ((i & 15) === 0) { const u = i / m, x = i / sr; fr = base * (1 - up * Math.exp(-u * 9) + gl * u * u + vd * Math.sin(TAU * vib * x)); } const dt = fr / sr; p += dt; if (p >= 1) p -= 1; const u = i / m; src[s0 + i] += saw(p, dt) * w * Math.min(1, u * 7) * Math.min(1, (1 - u) * 3); } }
    const y = bank(src, [[v[0] * sc * 1.08, 4.5, 1], [v[1] * sc, 5.5, 0.72], [v[2] * sc, 6, 0.36], [v[3] * sc, 6, 0.16]], sr); for (let i = 0; i < n; i++) out[i] += y[i];
  }
  normRms(out, 0.1); const a = pink(n, r), N = [bank(a, [[480, 0.9, 1]], sr), bank(a, [[1050, 1, 1]], sr), bank(a, [[2300, 0.9, 1]], sr)]; const d = [drift(r, 1.3, dur), drift(r, 1.9, dur), drift(r, 2.6, dur)]; const amt = o.noise ?? 1; for (const x of N) normRms(x, 0.07 * amt);
  const lp = new Svf(3000, 0.6, sr); for (let i = 0; i < n; i++) { const t = i / sr; if ((i & 63) === 0) lp.set(1500 + 3600 * o.e(t), 0.6, sr); const e = o.e(t); const nz = N[0][i] * (1 + 0.35 * d[0](t)) + N[1][i] * (0.9 + 0.35 * d[1](t)) * (0.5 + 0.7 * e) + N[2][i] * (0.55 + 0.25 * d[2](t)) * (0.2 + 0.8 * e); out[i] = lp.run(out[i] * (0.45 + 0.75 * e) + nz).l; }
  apply(out, t => 0.12 + 0.88 * o.e(t), sr); return out;
}
export function crowdBed(r: Rnd, sr: number, dur: number, xf: number, energy: number): Buf { const T = dur + xf, d = drift(r, 0.35, T), q = drift(r, 1.1, T); return loopify(room(crowd(r, sr, T, { voices: Math.round(16 * T), vowels: ['a', 'o', 'O', 'a', 'E', 'o'], f0: [150, 270], e: t => clamp(energy + 0.22 * d(t) + 0.07 * q(t), 0.05, 1), noise: 1.25 }), sr, 1.6, 0.75, { damp: 2600, size: 1.6 }).slice(0, Math.round(T * sr)), Math.round(dur * sr)); }
export function roar(r: Rnd, sr: number): Buf { const T = 6.2, e = curve([[0, 0], [0.18, 0.35], [0.7, 0.95], [1.5, 1], [3.2, 0.7], [5, 0.28], [6.2, 0]]); return fade(room(crowd(r, sr, T, { voices: 190, vowels: ['a', 'a', 'o', 'a', 'E', 'a'], f0: [230, 400], e, noise: 1.1 }), sr, 1.7, 0.6, { damp: 3200, size: 1.6 }), 0.01, 1.2, sr); }
export function ooh(r: Rnd, sr: number): Buf { const T = 3, e = curve([[0, 0], [0.22, 0.75], [0.7, 0.8], [1.5, 0.45], [2.6, 0.08], [3, 0]]); const x = crowd(r, sr, T, { voices: 120, vowels: ['u', 'O', 'O', 'u', 'O', 'o'], f0: [185, 290], e, len: [1.5, 2.4], together: 0.06, glide: -0.38, noise: 0.4 }); return fade(room(x, sr, 1.5, 0.55, { damp: 2600, size: 1.5 }), 0.01, 1, sr); }
/** a few dozen people close by: whoops + applause */
export function cheer(r: Rnd, sr: number): Buf {
  const T = 3.6, e = curve([[0, 0], [0.15, 0.6], [0.6, 1], [1.8, 0.75], [3.2, 0.12], [3.6, 0]]); const x = normRms(crowd(r, sr, T, { voices: 46, vowels: ['u', 'a', 'a', 'u', 'E', 'a'], f0: [250, 430], e, len: [0.8, 1.9], noise: 0.35 }), 0.1);
  for (let i = 0; i < 3; i++) { const t = r.range(0.2, 1.6), L = r.range(0.28, 0.5), n = Math.round(L * sr), s = Math.round(t * sr), a = r.range(1500, 1900); let p = 0; for (let k = 0; k < n && s + k < x.length; k++) { const u = k / n; p += (TAU * a * (1 + 0.75 * Math.sin(Math.PI * Math.pow(u, 0.8)))) / sr; x[s + k] += Math.sin(p) * 0.05 * Math.sin(Math.PI * u); } }
  add(x, normRms(applause(r, sr, T, 26, true), 0.06), 0.1, 1, sr); return fade(room(x, sr, 0.8, 0.3), 0.005, 0.5, sr);
}
export function laugh(r: Rnd, sr: number): Buf {
  const o = buf(sr, 2.1), fem = r.chance(0.5), f0 = fem ? r.range(280, 370) : r.range(165, 220), tr = fem ? 1.16 : 1, v = F[r.pick(['a', '@', 'E'] as Vowel[])], n = r.int(5, 9); let t = 0.03;
  for (let i = 0; i < n; i++) { const u = i / n, d = r.range(0.085, 0.12), g = (i === 0 ? 0.7 : 1) * (1 - u * 0.72), fr = f0 * (1.14 - 0.42 * u) * r.jit(0.04), L = d + 0.1, m = Math.round(L * sr), s = Math.round(t * sr), x: Buf = new Float32Array(m); let p = 0; for (let k = 0; k < m; k++) { const q = k / sr, dt = (fr * (1.1 - q * 1.3)) / sr; p += dt; if (p >= 1) p -= 1; const vo = smooth(0.028, 0.05, q) * (1 - smooth(d * 0.75, d + 0.02, q)), br = smooth(0, 0.02, q) * (1 - smooth(d, L, q)); x[k] = saw(p, dt) * vo + (r.next() * 2 - 1) * br * 0.3; } const y = bank(x, [[v[0] * tr, 5, 1], [v[1] * tr, 6, 0.65], [v[2] * tr, 6, 0.32], [v[3] * tr, 6, 0.15]], sr); for (let k = 0; k < m && s + k < o.length; k++) o[s + k] += y[k] * g; t += r.range(0.17, 0.205); }
  return fade(room(o, sr, 0.35, 0.15), 0.002, 0.05, sr);
}
export type Note = readonly [beat: number, dur: number, note: number, vowel: Vowel];
/** group singing or shouting in rhythm; wraps to a seamless loop of `beats` */
export function choir(r: Rnd, sr: number, bpm: number, beats: number, notes: readonly Note[], o: { singers: number; loose?: number; shout?: number; fem?: number }): Buf {
  const q = 60 / bpm, n = Math.round(beats * q * sr), pad = Math.round(0.6 * sr), out: Buf = new Float32Array(n), G = 6, loose = o.loose ?? 0.045, sh = o.shout ?? 0;
  for (let g = 0; g < G; g++) {
    const src: Buf = new Float32Array(n + pad), fem = g / G < (o.fem ?? 0.33), sc = fem ? r.range(1.1, 1.2) : r.range(0.94, 1.05), oct = fem ? 12 : 0;
    for (let k = 0; k < o.singers / G; k++) { const cents = r.gauss() * (sh ? 90 : 22), lag = Math.max(0, 0.05 + r.gauss() * loose), w = r.range(0.4, 1), vr = r.range(4.6, 6); let p = r.next(); for (const [b, d, m] of notes) { const s = Math.round((b * q + lag + r.gauss() * 0.012) * sr), L = Math.round((d * q * 0.94 + 0.05) * sr), f0 = midi(m + oct + cents / 100 + (sh ? r.gauss() * 1.2 : 0)), scoop = r.range(0.02, 0.07); let fr = f0; for (let i = 0; i < L && s + i < src.length; i++) { const x = i / sr; if ((i & 15) === 0) fr = f0 * (1 - scoop * Math.exp(-x * 22) - (sh ? 0.18 * sh * Math.pow(i / L, 2) : 0) + 0.006 * Math.sin(TAU * vr * x) * Math.min(1, x * 3)); const dt = fr / sr; p += dt; if (p >= 1) p -= 1; src[s + i] += (saw(p, dt) + (r.next() - 0.5) * 0.25) * w * Math.min(1, x / 0.045) * Math.min(1, (L - i) / (0.07 * sr)); } } }
    const S = [0, 1, 2, 3].map(() => new Svf(500, 5, sr)), cv = [0, 1, 2, 3].map(k => curve(notes.flatMap(([b, d, , v]) => [[b * q + 0.06, F[v][k] * sc], [(b + d) * q, F[v][k] * sc]] as [number, number][]))), gg = [1, 0.65, 0.3 + sh * 0.25, 0.13 + sh * 0.15];
    for (let i = 0; i < src.length; i++) { if ((i & 63) === 0) for (let k = 0; k < 4; k++) S[k].set(cv[k](i / sr), 5, sr); let y = 0; for (let k = 0; k < 4; k++) y += S[k].run(src[i]).b * gg[k]; out[i % n] += y; }
  } return norm(out, 0.8);
}
/** original terrace tune: open "oh" vowels and claps answering each line */
export function terrace(r: Rnd, sr: number): Buf {
  const bpm = 104, N: Note[] = [[0, 1.5, 52, 'o'], [1.5, 0.5, 52, 'O'], [2, 1, 55, 'o'], [3, 1, 57, 'a'], [4, 1.5, 55, 'o'], [5.5, 0.5, 52, 'O'], [6, 1.6, 50, 'o'], [8, 1.5, 52, 'o'], [9.5, 0.5, 52, 'O'], [10, 1, 55, 'o'], [11, 1, 59, 'a'], [12, 1, 57, 'o'], [13, 1, 55, 'O'], [14, 1.7, 52, 'o']];
  const x = choir(r, sr, bpm, 16, N, { singers: 54, loose: 0.075, fem: 0.17 }), q = 60 / bpm, n = x.length; const c: Buf = new Float32Array(n); for (const b of [6.5, 7, 7.5, 14.5, 15, 15.25, 15.5]) for (let i = 0; i < 30; i++) { const o = buf(sr, 0.05); clapOne(o, 0.001, r.range(0.2, 1), r.range(800, 1700), r, sr); const s = Math.round((b * q + 0.05 + Math.abs(r.gauss()) * 0.03) * sr); for (let k = 0; k < o.length; k++) c[(s + k) % n] += o[k]; } for (const b of [0, 2, 4, 6, 8, 10, 12, 14]) { const d = buf(sr, 0.4); thump(d, 0.001, 96, 64, 0.32, 1, sr); burst(d, 0.001, 420, 0.7, 0.05, 0.2, r, sr); const s = Math.round(b * q * sr); for (let k = 0; k < d.length; k++) c[(s + k) % n] += d[k] * 2.4; }
  const m = norm(c, 0.4); for (let i = 0; i < n; i++) x[i] += m[i]; return room(filt(x, 'lp', 3400, 0.6, sr), sr, 1.8, 0.9, { damp: 2300, size: 1.7, wrap: true });
}
/** march call-and-response: one megaphone leads, a few dozen answer */
export function protest(r: Rnd, sr: number): Buf {
  const bpm = 100, A: Note[] = [[4, 0.45, 53, 'e'], [4.5, 0.45, 53, 'o'], [5, 0.9, 56, 'a'], [6, 0.45, 53, 'i'], [6.5, 1, 51, 'a'], [12, 0.45, 53, 'o'], [12.5, 0.45, 53, 'a'], [13, 0.45, 56, 'E'], [13.5, 0.45, 55, 'o'], [14, 1.3, 51, 'a']]; const x = choir(r, sr, bpm, 16, A, { singers: 42, loose: 0.05, shout: 0.8, fem: 0.5 });
  const lead = choir(r, sr, bpm, 16, A.map(([b, d, m, v]) => [b - 4, d, m + 5, v] as Note), { singers: 1, loose: 0, shout: 0.7, fem: 0.17 }); const l = norm(horn(lead, sr), 0.42), n = x.length, q = 60 / bpm; for (let i = 0; i < n; i++) x[i] += l[i]; for (let b = 0; b < 16; b += 1) { const d = buf(sr, 0.3); thump(d, 0.001, 150, 105, 0.16, b % 4 === 0 ? 1 : 0.6, sr); burst(d, 0.001, 1900, 0.6, 0.05, 0.35, r, sr); add(x, d, b * q, 0.22, sr); } return room(filt(x, 'lp', 4600, 0.6, sr), sr, 1, 0.6, { damp: 3000, size: 1.3, wrap: true });
}
/** electric megaphone: narrow horn band + hard clipping */
export function horn(x: Buf, sr: number): Buf { filt(x, 'hp', 520, 0.8, sr); norm(x); drive(x, 4); filt(x, 'bp', 1500, 0.55, sr); peakEq(x, 1900, 2.2, 2, sr); return filt(x, 'lp', 4200, 0.8, sr); }
export function megaphone(r: Rnd, sr: number, dur: number): Buf { const o = buf(sr, dur); talk(o, 0.12, dur - 0.3, r, sr, { f0: 168, tract: 1.02, gain: 1, effort: 1, phrase: [1.2, 2.4], pause: [1, 2.4], rate: 0.86 }); horn(o, sr); const s = Math.round(0.02 * sr), n = Math.round(0.11 * sr); for (let i = 0; i < n; i++) o[s + i] += Math.sin((TAU * 2150 * i) / sr) * 0.05 * Math.sin((Math.PI * i) / n); return fade(room(o, sr, 0.9, 0.22).slice(0, o.length), 0.01, 0.1, sr); }
/** speech over a PA in a garden or a square */
export function speech(r: Rnd, sr: number, dur: number): Buf { const o = buf(sr, dur); talk(o, 0.1, dur - 0.4, r, sr, { f0: 122, tract: 0.99, gain: 1, effort: 0.55, phrase: [1.4, 3.2], pause: [0.7, 1.8], rate: 0.88 }); filt(o, 'hp', 140, 0.7, sr); peakEq(o, 2800, 0.9, 1.5, sr); return fade(room(o, sr, 0.8, 0.25).slice(0, o.length), 0.01, 0.1, sr); }
/** two notes, then an announcement nobody understands, over old horns */
export function pa(r: Rnd, sr: number): Buf { const o = buf(sr, 10), s = buf(sr, 10), f0 = r.range(168, 205); modal(o, 0.02, [[659, 1.2, 0.6], [1318, 0.6, 0.2]], 0.5, r, sr, { attack: 0.004, detune: 0.001 }); modal(o, 0.55, [[523, 1.6, 0.6], [1046, 0.8, 0.2]], 0.5, r, sr, { attack: 0.004, detune: 0.001 }); talk(s, 1.6, 8.2, r, sr, { f0, tract: 1.13, gain: 1, effort: 0.5, phrase: [1.2, 2.6], pause: [0.3, 0.8], rate: 0.92 }); horn(s, sr); add(o, norm(s), 0, 0.55, sr); return fade(room(o, sr, 2.2, 0.7, { damp: 2000, size: 1.9 }).slice(0, o.length), 0.005, 1.2, sr); }
/** one person calling out */
export function shout(r: Rnd, sr: number): Buf { const o = buf(sr, 2.2), p = person(r); talk(o, 0.01, r.range(0.75, 1.35), r, sr, { f0: p.f0 * 1.55, tract: p.tract, gain: 1, effort: 1, phrase: [0.35, 0.9], pause: [0.5, 0.8], rate: 0.82 }); return fade(room(o, sr, 0.9, 0.22).slice(0, o.length), 0.003, 0.4, sr); }
