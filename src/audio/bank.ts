/** Every sound in the game: how to render it, how loud it is and how it carries. Pure data + DSP (runs in the worker). */
import { type Buf, Rnd, buf, db, fade, filt, gain, loudness, peak, pink, smooth, white } from './dsp.ts';
import * as M from './mech.ts'; import * as V from './voice.ts'; import * as N from './nature.ts'; import * as T from './tunes.ts';

export interface Recipe {
  /** loop: stationary texture or tune, seamless. shot: event; when played with loop it repeats with random gaps and variants */ kind: 'loop' | 'shot';
  /** target level, K-weighted dB (loops: whole file; shots: loudest 400 ms, or 100 ms when `click`) at the reference distance */ db: number; click?: boolean;
  sr?: number; variants?: number; /** metres at which the sound has its nominal level */ ref?: number; /** beyond this it is not started */ far?: number; /** simultaneous voices */ cap?: number; /** seconds between repeats when looped */ gap?: [number, number]; /** loop played as a one-shot: seconds */ len?: number; /** reverb send multiplier */ wet?: number;
  /** tunes sharing a tag are never layered by the ambience */ tune?: string;
  make(r: Rnd, sr: number, v: number): Buf;
}
const R = 32000, LO = 24000;
export const BANK: Record<string, Recipe> = {
  // sports
  'crowd-roar': { kind: 'shot', db: -17, sr: R, variants: 2, ref: 35, cap: 3, gap: [9, 22], make: V.roar },
  'crowd-ooh': { kind: 'shot', db: -19, sr: R, variants: 2, ref: 35, cap: 3, gap: [8, 20], make: V.ooh },
  whistle: { kind: 'shot', db: -20, variants: 4, ref: 14, cap: 3, gap: [8, 25], wet: 1.3, make: N.whistle },
  'ball-kick': { kind: 'shot', db: -21, click: true, variants: 5, ref: 6, cap: 6, gap: [1.2, 3.5], make: M.ballKick },
  net: { kind: 'shot', db: -24, variants: 3, ref: 6, cap: 3, gap: [6, 14], make: M.net },
  clap: { kind: 'loop', db: -23, sr: R, ref: 10, len: 3.5, cap: 4, make: (r, sr) => M.applause(r, sr, 7, 34) },
  cheer: { kind: 'shot', db: -20, sr: R, variants: 3, ref: 12, cap: 4, gap: [6, 16], make: V.cheer },
  // street
  'car-pass': { kind: 'shot', db: -23, sr: R, variants: 4, ref: 6, cap: 4, gap: [2, 7], make: (r, sr, v) => N.carPass(r, sr, v % 2 ? 0.7 : 0.25) },
  'car-loop': { kind: 'loop', db: -26, sr: R, variants: 3, ref: 5, cap: 6, make: (r, sr) => { const o = N.carPass(r, sr, 0.45, 5); return blendEnds(o, sr); } },
  horn: { kind: 'shot', db: -21, sr: R, variants: 4, ref: 10, cap: 3, gap: [7, 26], wet: 1.4, make: N.carHorn },
  siren: { kind: 'loop', db: -22, sr: R, ref: 16, len: 8.4, cap: 2, wet: 1.4, make: N.siren },
  'bus-hiss': { kind: 'shot', db: -24, variants: 3, ref: 6, cap: 3, gap: [7, 18], make: N.busHiss },
  'bell-bike': { kind: 'shot', db: -25, variants: 3, ref: 5, cap: 3, gap: [6, 18], make: M.bikeBell },
  crossing: { kind: 'shot', db: -30, sr: R, ref: 6, cap: 2, gap: [7, 12], make: (r, sr) => N.crossing(sr, r) },
  train: { kind: 'shot', db: -21, sr: R, variants: 2, ref: 14, cap: 2, gap: [18, 45], make: N.train },
  skateboard: { kind: 'loop', db: -25, sr: R, ref: 5, len: 4, cap: 4, make: (r, sr) => M.skateboard(r, sr, 8, 1) },
  'guitar-busker': { kind: 'loop', db: -24, sr: R, ref: 5, len: 31, cap: 2, tune: 'guitar', make: T.busker },
  // cafe
  door: { kind: 'shot', db: -24, variants: 3, ref: 5, cap: 3, gap: [8, 25], make: M.door },
  espresso: { kind: 'shot', db: -25, sr: 44100, variants: 2, ref: 4, cap: 2, gap: [7, 22], make: N.espresso },
  steam: { kind: 'shot', db: -28, variants: 3, ref: 4, cap: 4, gap: [2, 9], make: (r, sr) => N.steam(r, sr, r.range(1.4, 2.6)) },
  vinyl: { kind: 'loop', db: -26, sr: R, ref: 4, len: 24, cap: 2, tune: 'lofi', make: T.lofi },
  'glass-clink': { kind: 'shot', db: -27, click: true, variants: 5, ref: 4, cap: 4, gap: [3, 11], make: M.clink },
  laugh: { kind: 'shot', db: -25, sr: R, variants: 6, ref: 5, cap: 4, gap: [6, 18], make: V.laugh },
  // food
  wok: { kind: 'loop', db: -25, sr: 44100, ref: 4, len: 6, cap: 3, make: (r, sr) => N.wok(r, sr, 11, 0.8) },
  sizzle: { kind: 'loop', db: -27, sr: 44100, ref: 4, len: 5, cap: 4, make: (r, sr) => N.sizzle(r, sr, 7, 0.8) },
  'knife-chop': { kind: 'loop', db: -25, sr: R, ref: 4, len: 4, cap: 3, make: (r, sr) => M.knife(r, sr, 9) },
  flute: { kind: 'loop', db: -28, sr: LO, ref: 6, len: 33, cap: 1, tune: 'flute', wet: 1.4, make: T.fluteTune },
  // reporter
  megaphone: { kind: 'loop', db: -21, sr: LO, ref: 9, len: 6, cap: 2, wet: 1.3, make: (r, sr) => V.megaphone(r, sr, 19) },
  'camera-clicks': { kind: 'loop', db: -26, sr: 44100, ref: 5, len: 3.5, cap: 3, make: (r, sr) => blendEnds(M.clicks(r, sr, 9, 0.6), sr) },
  helicopter: { kind: 'loop', db: -20, sr: LO, ref: 45, len: 10, cap: 2, wet: 0.6, make: N.helicopter },
  fire: { kind: 'loop', db: -24, sr: 44100, ref: 5, len: 6, cap: 4, make: (r, sr) => N.fire(r, sr, 9, 1) },
  'water-hose': { kind: 'loop', db: -24, sr: R, ref: 6, len: 5, cap: 3, make: (r, sr) => N.hose(r, sr, 6, 1) },
  protest: { kind: 'loop', db: -22, sr: LO, ref: 14, len: 9.6, cap: 2, tune: 'protest', make: V.protest },
  // wild
  'lion-roar': { kind: 'shot', db: -17, sr: R, variants: 2, ref: 16, cap: 2, gap: [20, 50], make: N.lionRoar },
  'elephant-trumpet': { kind: 'shot', db: -18, sr: R, variants: 3, ref: 16, cap: 3, gap: [14, 40], make: N.elephant },
  'zebra-bark': { kind: 'shot', db: -22, sr: R, variants: 3, ref: 10, cap: 3, gap: [10, 28], make: N.zebra },
  hooves: { kind: 'loop', db: -23, sr: R, variants: 2, ref: 8, len: 4, cap: 5, make: (r, sr) => M.hooves(r, sr, 9, 4) },
  wings: { kind: 'shot', db: -25, sr: R, variants: 4, ref: 5, cap: 4, gap: [6, 20], make: N.wings },
  'bird-song': { kind: 'shot', db: -27, sr: R, variants: 9, ref: 8, cap: 5, gap: [2.5, 9], make: (r, sr, v) => N.bird(v, r, sr) },
  'eagle-cry': { kind: 'shot', db: -23, sr: R, variants: 3, ref: 18, cap: 2, gap: [12, 35], wet: 1.5, make: N.eagle },
  splash: { kind: 'shot', db: -22, variants: 3, ref: 6, cap: 4, gap: [6, 18], make: N.splash },
  waterfall: { kind: 'loop', db: -21, sr: R, ref: 10, len: 6, cap: 3, wet: 0.5, make: (r, sr) => N.waterfall(r, sr, 8, 1.2) },
  stream: { kind: 'loop', db: -26, sr: R, ref: 5, len: 6, cap: 5, wet: 0.5, make: (r, sr) => N.stream(r, sr, 9, 1) },
  thunder: { kind: 'shot', db: -19, sr: LO, variants: 3, ref: 60, cap: 2, gap: [25, 60], make: N.thunder },
  // event
  band: { kind: 'loop', db: -21, sr: R, ref: 10, len: 34, cap: 1, tune: 'party', make: T.band },
  dj: { kind: 'loop', db: -20, sr: R, ref: 11, len: 31, cap: 1, tune: 'party', make: T.house },
  waltz: { kind: 'loop', db: -23, sr: R, ref: 8, len: 40, cap: 1, tune: 'party', make: T.strings },
  strings: { kind: 'loop', db: -23, sr: R, ref: 8, len: 40, cap: 1, tune: 'party', make: T.strings },
  speech: { kind: 'loop', db: -23, sr: LO, ref: 7, len: 6, cap: 2, make: (r, sr) => V.speech(r, sr, 21) },
  fireworks: { kind: 'shot', db: -17, sr: R, variants: 5, ref: 50, cap: 5, gap: [0.7, 3.2], make: N.fireworks },
  confetti: { kind: 'shot', db: -22, variants: 2, ref: 6, cap: 4, gap: [6, 14], make: M.confetti },
  // far and small things the ambience scatters around the listener
  dog: { kind: 'shot', db: -22, sr: R, variants: 4, ref: 14, cap: 2, gap: [12, 40], wet: 1.3, make: N.dog },
  frog: { kind: 'shot', db: -27, sr: R, variants: 5, ref: 6, cap: 3, gap: [4, 14], make: N.frog },
  plane: { kind: 'shot', db: -25, sr: LO, variants: 2, ref: 80, cap: 1, gap: [60, 180], wet: 0.5, make: N.plane },
  'bell-tower': { kind: 'shot', db: -23, sr: LO, variants: 3, ref: 45, cap: 1, gap: [90, 240], wet: 1.2, make: N.bellTower },
  gust: { kind: 'shot', db: -26, sr: R, variants: 4, ref: 10, cap: 2, gap: [12, 40], wet: 0.4, make: (r, sr, v) => N.gust(r, sr, v % 2 ? 1 : 0.35) },
  drip: { kind: 'shot', db: -30, sr: R, variants: 6, ref: 3, cap: 4, gap: [2, 9], make: N.drip },
  bee: { kind: 'shot', db: -33, sr: R, variants: 3, ref: 1.5, cap: 1, gap: [20, 60], wet: 0.2, make: N.bee },
  dishes: { kind: 'shot', db: -27, click: true, variants: 6, ref: 4, cap: 3, gap: [5, 18], make: M.dishes },
  rustle: { kind: 'shot', db: -30, sr: R, variants: 5, ref: 4, cap: 2, gap: [9, 30], wet: 0.5, make: M.rustle },
  shout: { kind: 'shot', db: -22, sr: R, variants: 8, ref: 8, cap: 3, gap: [6, 20], wet: 1.2, make: V.shout },
  pa: { kind: 'shot', db: -23, sr: LO, variants: 2, ref: 30, cap: 1, gap: [50, 140], wet: 1.4, make: V.pa },
  // ambience beds (not positional)
  'bed:patter': { kind: 'loop', db: -33, sr: R, make: (r, sr) => N.patter(r, sr, 11, 1.5) },
  'bed:crowd': { kind: 'loop', db: -28, sr: LO, make: (r, sr) => V.crowdBed(r, sr, 15, 2, 0.6) },
  'bed:chant': { kind: 'loop', db: -28, sr: LO, make: V.terrace },
  'bed:wind': { kind: 'loop', db: -32, sr: LO, make: (r, sr) => N.wind(r, sr, 21, 3, 0.25) },
  'bed:leaves': { kind: 'loop', db: -32, sr: LO, make: (r, sr) => N.wind(r, sr, 19, 3, 1) },
  'bed:rain': { kind: 'loop', db: -31, sr: R, make: (r, sr) => N.rain(r, sr, 11, 1.5) },
  'bed:city': { kind: 'loop', db: -31, sr: LO, make: (r, sr) => N.city(r, sr, 23, 3, 0.7) },
  'bed:murmur': { kind: 'loop', db: -32, sr: LO, make: (r, sr) => V.murmur(r, sr, 17, 15) },
  'bed:market': { kind: 'loop', db: -31, sr: LO, make: (r, sr) => V.murmur(r, sr, 19, 24) },
  'bed:crickets': { kind: 'loop', db: -35, sr: R, make: (r, sr) => N.crickets(r, sr, 12, 9) },
  'bed:insects': { kind: 'loop', db: -37, sr: R, make: (r, sr) => { const a = N.crickets(r, sr, 10, 5, false), b = N.cicadas(r, sr, 10, 1); for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.25 + b[i] * 0.8; return a; } },
  'bed:room': { kind: 'loop', db: -42, sr: LO, make: (r, sr) => { const n = 8 * sr, x = filt(filt(pink(n + sr, r), 'lp', 420, 0.6, sr), 'hp', 50, 0.7, sr), o = x.slice(0, n); for (let i = 0; i < sr; i++) { const u = (i / sr) * Math.PI * 0.5; o[i] = x[i] * Math.sin(u) + x[n + i] * Math.cos(u); } return o; } },
};
/** short fades so tunes and event reels loop without a step */
function blendEnds(o: Buf, sr: number): Buf { const xf = Math.round(0.6 * sr), n = o.length - xf, y = o.slice(0, n); for (let i = 0; i < xf; i++) { const u = (i / xf) * Math.PI * 0.5; y[i] = o[i] * Math.sin(u) + o[n + i] * Math.cos(u); } return y; }

const SHUTTER_DB: Record<M.ShutterKind, number> = { mirrorless: -21.5, dslr: -19, leaf: -27.5, 'film-slr': -18.5, phone: -25, instant: -20.5, rangefinder: -25.5, medium: -18 };
const STEP_DB: Record<M.Surface, number> = { asphalt: -33, grass: -35, wood: -31.5, gravel: -31, water: -30, snow: -32.5, sand: -36, tile: -32 };
const UI_DB: Record<M.UiId, number> = { dial: -30, raise: -34, lower: -34, focus: -34, click: -31, hover: -39, back: -32, success: -27, level: -24, error: -29 };
/** instrument samples for the live menu music */ export const EP_NOTES = [41, 45, 49, 53, 57, 61, 65, 69, 73, 77, 81, 85], BASS_NOTES = [28, 33, 38, 43, 48];
export const SHUTTER_VARIANTS = 6, STEP_VARIANTS = 7, BODY_VARIANTS = 6, FOLEY_VARIANTS = 5;
const BODY_DB: Record<M.BodyId, number> = { cloth: -43, gear: -40, wet: -35 };

export interface Rendered { ch: Buf[]; sr: number; loop: boolean; /** shutters: [openEnd, closeEnd, lag, gap] */ cuts?: number[] }
/** gain to the target loudness, then round off peaks that would exceed full scale */
function level(x: Buf, sr: number, target: number, window: number): Buf { const g = db(target - loudness([x], sr, window)); gain(x, g); if (peak(x) > 0.72) for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > 0.6) x[i] = Math.sign(x[i]) * (0.6 + 0.34 * Math.tanh((a - 0.6) / 0.34)); } return x; }
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** key: '<id>#<variant>' with id from BANK, or 'shutter:<kind>', 'step:<surface>', 'heel:<surface>', 'toe:<surface>', 'body:<cloth|gear|wet>', 'foley:<shutter kind>:<act>', 'ui:<id>', 'ep:<note>:<vel>', 'bass:<note>', 'brush', 'swirl', 'ride', 'ir:<stage>:<rate>' (a convolver needs the context's own rate) */
export function render(key: string): Rendered | null {
  const [id, vs] = key.split('#'), v = +(vs ?? 0), r = new Rnd(hash(id) ^ Math.imul(v + 1, 0x9e3779b1)), [p, a, b] = id.split(':'), H = 44100;
  if (p === 'shutter') { const s = M.shutter(a as M.ShutterKind, r, H); return { ch: [level(s.x, H, SHUTTER_DB[a as M.ShutterKind], 0.1)], sr: H, loop: false, cuts: [...s.cuts, s.lag, s.gap] }; }
  if (p === 'step') return { ch: [level(M.step(a as M.Surface, r, H), H, STEP_DB[a as M.Surface], 0.1)], sr: H, loop: false };
  if (p === 'heel' || p === 'toe') return { ch: [level(M.stepPart(a as M.Surface, p, r, H), H, STEP_DB[a as M.Surface] - (p === 'toe' ? 4 : 0), 0.1)], sr: H, loop: false };
  if (p === 'body') return { ch: [level(M.body(a as M.BodyId, r, H), H, BODY_DB[a as M.BodyId], 0.1)], sr: H, loop: false };
  if (p === 'foley') return { ch: [level(M.foley(a as M.ShutterKind, b as M.FoleyAct, r, H), H, UI_DB[b as M.FoleyAct], 0.1)], sr: H, loop: false };
  if (p === 'ui') return { ch: [level(M.uiSound(a as M.UiId, r, H), H, UI_DB[a as M.UiId], 0.1)], sr: H, loop: false };
  if (p === 'ep') { const x = T.epiano(+a, +b, 4.2, r, R); return { ch: [level(x, R, -24, 0.4)], sr: R, loop: false }; }
  if (p === 'bass') return { ch: [level(T.upright(+a, 2, 0.75, r, R), R, -24, 0.4)], sr: R, loop: false };
  if (p === 'brush') return { ch: [level(T.brushTap(r, H), H, -26, 0.1)], sr: H, loop: false };
  if (p === 'ride') return { ch: [level(T.ride(r, H), H, -26, 0.4)], sr: H, loop: false };
  if (p === 'swirl') return { ch: [level(T.swirl(r, H, 72), H, -30, 0)], sr: H, loop: true };
  if (p === 'ir') { const sr = +b || H; return { ch: impulse(a, r, sr), sr, loop: false }; };
  const c = BANK[id]; if (!c) return null; const sr = c.sr ?? H; const x = c.make(r, sr, v); return { ch: [level(x, sr, c.db, c.kind === 'loop' ? 0 : c.click ? 0.1 : 0.4)], sr, loop: c.kind === 'loop' };
}

/** spaces: t60 low/high bands, early reflections (seconds, gain), density of the tail */
interface Space { t: [number, number]; pre: number; er: [number, number][]; wet: number; tail: number; /** a sound thrown to and fro between two parallel walls: seconds per bounce, first level, what each bounce keeps */ flutter?: [every: number, first: number, keep: number]; /** no walls but trunks, leaves and people: many faint short returns */ scatter?: number; /** treble limit of the tail, Hz */ top?: number }
export const SPACES: Record<string, Space> = {
  // bowl of concrete: the stand opposite answers late
  sports: { t: [2.8, 1.2], pre: 0.045, er: [[0.06, 0.42], [0.11, 0.4], [0.19, 0.42], [0.29, 0.36], [0.42, 0.24]], wet: 0.85, tail: 1, top: 6500 },
  // canyon of facades
  street: { t: [1.7, 0.7], pre: 0.012, er: [[0.021, 0.65], [0.037, 0.5]], flutter: [0.049, 0.5, 0.7], wet: 0.71, tail: 0.75, top: 7000 },
  nature: { t: [1.5, 0.45], pre: 0.03, er: [[0.083, 0.14], [0.23, 0.1]], scatter: 0.3, wet: 0.44, tail: 0.5, top: 4800 },
  // brick yard, open to the sky
  hipster: { t: [1, 0.55], pre: 0.008, er: [[0.014, 0.6], [0.026, 0.5], [0.041, 0.4]], flutter: [0.066, 0.28, 0.6], wet: 0.54, tail: 0.7, top: 7500 },
  wildlife: { t: [0.9, 0.3], pre: 0.05, er: [[0.31, 0.06]], scatter: 0.12, wet: 0.22, tail: 0.35, top: 4500 },
  reporter: { t: [2, 0.85], pre: 0.02, er: [[0.034, 0.5], [0.071, 0.45], [0.22, 0.26]], flutter: [0.112, 0.36, 0.6], wet: 0.68, tail: 0.8, top: 6500 },
  food: { t: [0.9, 0.5], pre: 0.006, er: [[0.011, 0.75], [0.019, 0.55]], flutter: [0.027, 0.42, 0.68], wet: 0.61, tail: 0.85, top: 8000 },
  event: { t: [1.1, 0.5], pre: 0.018, er: [[0.028, 0.36], [0.061, 0.28]], scatter: 0.2, wet: 0.48, tail: 0.6, top: 6500 },
  // under a roof
  shop: { t: [0.45, 0.34], pre: 0.002, er: [[0.005, 0.8], [0.009, 0.7], [0.014, 0.6], [0.021, 0.45], [0.03, 0.3]], wet: 0.68, tail: 1, top: 9500 }, hut: { t: [0.24, 0.17], pre: 0.001, er: [[0.004, 0.8], [0.007, 0.7], [0.011, 0.45]], wet: 0.54, tail: 1, top: 7000 },
  glass: { t: [1.5, 1.3], pre: 0.006, er: [[0.009, 0.8], [0.016, 0.7], [0.027, 0.55]], flutter: [0.021, 0.34, 0.78], wet: 0.68, tail: 1, top: 13000 }, arcade: { t: [1.9, 1.1], pre: 0.008, er: [[0.012, 0.8], [0.02, 0.65], [0.034, 0.5]], flutter: [0.036, 0.45, 0.78], wet: 0.75, tail: 1, top: 9000 },
  tunnel: { t: [2.2, 1.1], pre: 0.004, er: [[0.008, 0.9], [0.016, 0.75]], flutter: [0.013, 0.5, 0.88], wet: 0.85, tail: 1, top: 7000 }, hall: { t: [1.9, 1.1], pre: 0.012, er: [[0.017, 0.6], [0.029, 0.5], [0.048, 0.4]], wet: 0.71, tail: 1, top: 8000 },
  studio: { t: [1.9, 1.1], pre: 0.018, er: [[0.013, 0.5], [0.022, 0.42], [0.035, 0.34]], wet: 0.68, tail: 1 },
};
/** normalised: what is sent in comes back equally loud (250 to 2000 Hz, both sides together), so the wet values are true proportions */
function impulse(space: string, r: Rnd, sr: number): Buf[] {
  const s = SPACES[space] ?? SPACES.street, T = s.t[0] * 0.95 + s.pre, both = [0, 1].map(side => {
    const n = Math.round(T * sr), lo = filt(white(n, r), 'lp', 1400, 0.6, sr), hi = filt(filt(white(n, r), 'hp', 1400, 0.6, sr), 'lp', s.top ?? 9000, 0.6, sr), o = buf(sr, T); const kl = -6.9 / s.t[0], kh = -6.9 / s.t[1]; for (let i = 0; i < n; i++) { const t = i / sr - s.pre; if (t < 0) continue; const on = 0.25 + 0.75 * smooth(0, 0.045, t); o[i] = (lo[i] * Math.exp(kl * t) + hi[i] * 0.95 * Math.exp(kh * t)) * s.tail * on; }
    let e = 0; for (let i = 0; i < o.length; i++) e += o[i] * o[i]; const g = 0.75 / Math.sqrt(e); for (let i = 0; i < o.length; i++) o[i] *= g; /** one return, longer and softer the more often it was reflected */ const slapAt = (t: number, a: number, w: number) => { const k = Math.round(t * sr), sgn = r.chance(0.5) ? 1 : -1; for (let j = 0; j < w * 5; j++) if (k + j < o.length) o[k + j] += a * sgn * Math.exp(-j / w) * (r.next() * 0.6 + 0.4) * 0.5; };
    for (const [t, a] of s.er) slapAt(t * r.jit(0.09), a, 5); if (s.flutter) { const [every, first, keep] = s.flutter; for (let i = 0, a = first; a > 0.02 && every * (i + 1) < T - 0.05; i++, a *= keep) slapAt(every * (i + 1) * r.jit(0.012), a * (i % 2 === side ? 1.2 : 0.55), 5 + i * 2.5); }
    if (s.scatter) for (let i = 0; i < 150; i++) { const u = r.next(); slapAt(0.012 + 0.32 * u, s.scatter * Math.exp(-3.4 * u) * r.next(), 4 + 14 * u); }
    filt(o, 'hp', 140, 0.7, sr); return fade(o, 0, 0.1, sr);
  });
  let e = 0; for (const o of both) for (const v of filt(filt(o.slice(), 'hp', 250, 0.7, sr), 'lp', 2000, 0.7, sr)) e += v * v; const g = 1 / Math.sqrt((e * sr) / (2 * 1750)); for (const o of both) gain(o, g); return both;
}
