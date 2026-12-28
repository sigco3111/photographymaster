import { LOCKED_LOOK } from '../data/cameras';
import type { CameraBody, CameraSettings, ExposureMode, GearState, Lens } from './types';
const third = (a: number, b: number, inv = false) => { const o: number[] = []; for (let i = 0; ; i++) { const v = a * Math.pow(2, i / 3); if (v > b * 1.05) break; o.push(v); } return o; };
export const APERTURES = [0.95, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 25, 29, 32];
export const SHUTTERS = [30, 25, 20, 15, 13, 10, 8, 6, 5, 4, 3.2, 2.5, 2, 1.6, 1.3, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 1 / 4, 1 / 5, 1 / 6, 1 / 8, 1 / 10, 1 / 13, 1 / 15, 1 / 20, 1 / 25, 1 / 30, 1 / 40, 1 / 50, 1 / 60, 1 / 80, 1 / 100, 1 / 125, 1 / 160, 1 / 200, 1 / 250, 1 / 320, 1 / 400, 1 / 500, 1 / 640, 1 / 800, 1 / 1000, 1 / 1250, 1 / 1600, 1 / 2000, 1 / 2500, 1 / 3200, 1 / 4000, 1 / 5000, 1 / 6400, 1 / 8000, 1 / 16000, 1 / 32000];
export const ISOS = [50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 20000, 25600, 32000, 40000, 51200, 64000, 80000, 102400];
export const ev100 = (N: number, t: number, iso: number) => Math.log2((N * N) / t) - Math.log2(iso / 100);
export const fmtShutter = (t: number) => t >= 0.3 ? `${+t.toFixed(1)} s` : `1/${Math.round(1 / t)}`;
/** always with its unit: 1/250 s, 0.8 s */ export const shutterText = (t: number) => t >= 0.3 ? fmtShutter(t) : `${fmtShutter(t)} s`;
export const cropFactor = (b: CameraBody) => 43.27 / Math.hypot(b.sensorW, b.sensorH);
export const widest = (l: Lens, f: number) => l.fMax === l.fMin ? l.apWide : l.apWide * Math.pow(l.apTele / l.apWide, Math.log(f / l.fMin) / Math.log(l.fMax / l.fMin));
export const snap = (list: number[], v: number) => list.reduce((a, b) => Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a);
export const stepIn = (list: number[], v: number, d: number, lo: number, hi: number) => { const s = snap(list, v), i = list.indexOf(s); const n = list[Math.max(0, Math.min(list.length - 1, i + d))]; return Math.max(lo, Math.min(hi, n)); };
export function clampSettings(g: GearState) {
  const { body: b, lens: l, settings: s } = g; s.focal = Math.max(l.fMin, Math.min(l.fMax, s.focal)); s.aperture = Math.max(widest(l, s.focal), Math.min(l.apMin, s.aperture)); s.shutter = Math.max(b.shutterMax, Math.min(b.shutterMin, s.shutter)); s.iso = Math.max(b.isoMin, Math.min(b.isoMax, s.iso));
  if (!b.modes.includes(s.mode)) s.mode = b.modes[0]; if (b.af === 'none') s.focusMode = 'MF'; s.focusDistance = Math.max(l.minFocus, s.focusDistance); if (b.film) { s.look = b.film; s.wb = 5500; } if (LOCKED_LOOK[b.id]) s.look = LOCKED_LOOK[b.id]; s.aspect = b.sensorW / b.sensorH;
}
/** automatic exposure: fills in the parameters the current mode controls so that the exposure matches targetEV (scene EV - compensation). */
/** White balance presets. The number tells the camera the colour of the light; it answers with the opposite tint. */
export const WHITE_BALANCE: { k: number; name: string }[] = [{ k: 5500, name: 'Daylight' }, { k: 6500, name: 'Cloudy' }, { k: 7500, name: 'Shade' }, { k: 2900, name: 'Candle' }, { k: 3400, name: 'Tungsten' }, { k: 4200, name: 'Fluorescent' }];
const kelvin = (k: number): [number, number, number] => { const w = (l: number) => 1 / (Math.pow(l, 5) * (Math.exp(14388 / (l * k)) - 1)); return [w(0.61), w(0.55), w(0.465)]; };
/** linear RGB gains, brightness kept; softened, as camera makers leave some warmth in warm light */
export function wbGains(k = 5500): [number, number, number] { const a = kelvin(5500), b = kelvin(k), g = a.map((v, i) => Math.pow((v / a[1]) / (b[i] / b[1]), 0.88)); const y = g[0] * 0.2126 + g[1] * 0.7152 + g[2] * 0.0722; return [g[0] / y, g[1] / y, g[2] / y]; }
/** Fisheye optics (equidistant: image radius = f * angle). The scene is rendered with a wider straight-line view and bent in the final pass.
 *  theta = angle at the frame corner, wide = how much wider than the plain lens the straight-line view must be. */
export function fisheye(cls: string, focal: number, sw: number, sh: number): { theta: number; wide: number } {
  if (cls !== 'fisheye') return { theta: 0, wide: 1 }; const diag = Math.hypot(sw, sh) / 2 / focal, theta = Math.min(1.187, diag); return { theta, wide: Math.tan(theta) / diag };
}
/** light lost in the filters, in stops */ export const filterStops = (s: CameraSettings) => (s.nd ?? 0) + (s.polar ? 1.3 : 0);
export function autoExpose(g: GearState, sceneEV: number, /** people or animals in frame: keep the shutter fast enough for them */ moving = false) {
  const { body: b, lens: l, settings: s } = g; const target = sceneEV - s.ev, wide = widest(l, s.focal), mode: ExposureMode = s.mode; const eq = s.focal * cropFactor(b); const steady = Math.min(1 / 60, 1 / eq) * Math.pow(2, Math.min(2, Math.max(b.ibis, l.stabil) * 0.4)); const safe = s.tripod ? 30 : Math.min(steady, moving ? 1 / 125 : 1 / 60); // stabilisation holds the camera still, not the subject
  const film = !!b.film; const auto = s.autoIso && !film; const solveT = (N: number, iso: number) => (N * N) / Math.pow(2, target + Math.log2(iso / 100)); const ct = (t: number) => Math.max(b.shutterMax, Math.min(b.shutterMin, t));
  if (mode === 'M') { if (auto) s.iso = cl(100 * Math.pow(2, Math.log2((s.aperture ** 2) / s.shutter) - target), b); return; }
  if (mode === 'S') { const N = Math.sqrt(s.shutter * Math.pow(2, target + Math.log2((auto ? b.isoNative : s.iso) / 100))); s.aperture = Math.max(wide, Math.min(l.apMin, N)); if (auto) s.iso = cl(100 * Math.pow(2, Math.log2((s.aperture ** 2) / s.shutter) - target), b); return; }
  if (mode === 'AUTO' || mode === 'P') { let N = Math.max(wide, 2.8); if (target > 12) N = Math.max(wide, 5.6); if (target > 14) N = Math.max(wide, 8); s.aperture = Math.min(l.apMin, N); }
  const iso0 = auto ? b.isoNative : s.iso; let t = solveT(s.aperture, iso0); if (auto) { s.iso = iso0; if (t > safe) { t = safe; s.iso = cl(100 * Math.pow(2, Math.log2((s.aperture ** 2) / t) - target), b); t = solveT(s.aperture, s.iso); } } s.shutter = ct(t);
}
const cl = (iso: number, b: CameraBody) => Math.max(b.isoMin, Math.min(Math.min(b.isoMax, 51200), iso));
/** visible noise strength for the shader (≈0 clean .. 1.5 very noisy) */
export const noiseAmount = (b: CameraBody, iso: number) => b.film ? 0.02 : Math.min(1.6, 0.16 * b.noise * Math.pow(iso / 1600, 0.62));
export const defaultSettings = (): CameraSettings => ({ mode: 'A', focusMode: 'AF-C', focal: 50, aperture: 2.8, shutter: 1 / 250, iso: 200, autoIso: true, ev: 0, focusDistance: 5, look: 'neutral', orientation: 'landscape', burst: false, grid: true, histogram: true, peaking: false, level: true, flash: false, wb: 5500, aspect: 1.5 });
