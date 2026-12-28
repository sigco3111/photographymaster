/** Endless menu piece: electric piano trio at a slow walking tempo. Composed bar by bar, so it never loops. */
import { BASS_NOTES, EP_NOTES } from './bank.ts';
type Play = (key: string, when: number, o: { gain: number; pan?: number; rate?: number; dur?: number }) => void;
type Q = 'maj9' | 'm9' | '13' | 'm11' | 'maj7#11' | '7alt';
const TONES: Record<Q, number[]> = { maj9: [4, 7, 11, 14], m9: [3, 7, 10, 14], '13': [4, 10, 14, 21], m11: [3, 10, 14, 17], 'maj7#11': [4, 7, 11, 18], '7alt': [4, 10, 13, 20] };
const SCALE: Record<Q, number[]> = { maj9: [0, 2, 4, 7, 9, 11], m9: [0, 2, 3, 5, 7, 10], '13': [0, 2, 4, 7, 9, 10], m11: [0, 2, 3, 5, 7, 10], 'maj7#11': [0, 2, 4, 6, 7, 11], '7alt': [0, 1, 3, 4, 8, 10] };
type Ch = readonly [deg: number, q: Q];
const FORMS: Ch[][] = [
  [[0, 'maj9'], [9, 'm9'], [2, 'm9'], [7, '13'], [4, 'm11'], [9, 'm9'], [5, 'maj7#11'], [7, '13']],
  [[5, 'maj9'], [4, 'm11'], [2, 'm9'], [0, 'maj9'], [5, 'maj9'], [7, '13'], [0, 'maj9'], [9, '7alt']],
  [[2, 'm9'], [7, '13'], [0, 'maj9'], [0, 'maj9'], [8, 'maj7#11'], [3, 'maj9'], [2, 'm11'], [7, '7alt']],
  [[9, 'm9'], [2, 'm11'], [5, 'maj7#11'], [4, 'm11'], [9, 'm9'], [10, 'maj9'], [5, 'maj9'], [7, '13']],
];
const COMP = [[[0, 2.6, 1]], [[0, 1.4, 0.95], [2.5, 1.4, 0.6]], [[0.5, 1.5, 0.75], [3, 1, 0.55]], [[0, 0.9, 0.8], [1.5, 2.2, 0.7]], [[1, 2.6, 0.8]]];
const RHY = [[0, 0.5, 1, 2.5], [0.5, 1, 1.5, 3], [0, 1.5, 2], [1, 1.5, 2, 2.5, 3.5], [0.5, 1.5, 3, 3.5], [2, 2.5, 3]];
const rnd = Math.random, pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)], near = (list: number[], n: number) => list.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));

export class MenuMusic {
  static keys = [...EP_NOTES.flatMap(n => [`ep:${n}:0.3`, `ep:${n}:0.7`]), ...BASS_NOTES.map(n => `bass:${n}`), 'brush#0', 'brush#1', 'brush#2', 'ride#0', 'ride#1', 'swirl'];
  private bar = 0; private t: number; private key = pick([51, 53, 48, 56]); private form = pick(FORMS); private voicing = [58, 62, 65, 69]; private mel = 74; private motif: { r: number[]; c: number[] } | null = null; readonly q = 60 / 72;
  constructor(start: number, private play: Play) { this.t = start; }
  private ep(note: number, when: number, vel: number, gain: number, dur: number, pan: number) { const n = near(EP_NOTES, note); this.play(`ep:${n}:${vel > 0.5 ? 0.7 : 0.3}`, when, { gain, pan, rate: Math.pow(2, (note - n) / 12), dur }); }
  private at(b: number) { const e = Math.floor(b * 2 + 1e-6); return this.t + (b + (e & 1 ? 0.1 : 0)) * this.q; }
  /** schedule every bar that starts before `until` */
  pump(until: number) { while (this.t < until) { this.compose(); this.t += 4 * this.q; this.bar++; } }
  private compose() {
    const b = this.bar, i = b % 8, sec = Math.floor(b / 8); if (i === 0 && b) { const f = FORMS.filter(x => x !== this.form); this.form = pick(f); if (rnd() < 0.45) this.key = pick([51, 53, 48, 56, 49]); }
    const [deg, q] = this.form[i], root = this.key + deg, pcs = TONES[q].map(x => (root + x) % 12), hum = () => (rnd() - 0.5) * 0.022, sparse = b < 4 || sec % 5 === 4;
    // voice leading: every voice moves to the nearest chord tone inside the middle register
    const used = new Set<number>(); this.voicing = this.voicing.map(v => { let best = v, bd = 99; for (const p of pcs) for (let m = 53; m < 75; m++) if (m % 12 === p && !used.has(p)) { const d = Math.abs(m - v) + (m < 55 || m > 72 ? 3 : 0); if (d < bd) { bd = d; best = m; } } used.add(best % 12); return best; }).sort((x, y) => x - y);
    for (const [bt, d, g] of sparse ? COMP[0] : pick(COMP)) { const roll = rnd() < 0.3 ? 0.035 : 0.009; this.voicing.forEach((m, k) => this.ep(m, this.at(bt) + k * roll + hum(), g * (0.35 + rnd() * 0.3), 0.3 * g * (0.85 + rnd() * 0.3), d * this.q + 0.5, (k - 1.5) * 0.16)); }
    if (b >= 4) { let lo = root; while (lo > 45) lo -= 12; while (lo < 28) lo += 12; const nx = this.key + this.form[(i + 1) % 8][0]; let to = nx; while (to > 45) to -= 12; while (to < 28) to += 12; const bass = (n: number, bt: number, d: number, g: number) => { const s = near(BASS_NOTES, n); this.play(`bass:${s}`, this.at(bt) + hum() * 0.6, { gain: g, rate: Math.pow(2, (n - s) / 12), dur: d * this.q }); }; if (sparse) bass(lo, 0, 3.4, 0.62); else { const fifth = lo + 7 > 47 ? lo - 5 : lo + 7; bass(lo, 0, 1.7, 0.7); if (rnd() < 0.3) { bass(lo + (q[0] === 'm' && q !== 'maj9' && q !== 'maj7#11' ? 3 : 4), 1, 0.9, 0.5); bass(fifth, 2, 0.9, 0.55); } else { if (rnd() < 0.35) bass(fifth, 1.5, 0.45, 0.4); bass(fifth, 2, 1.1, 0.58); } if (rnd() < 0.7) bass(to + pick([-1, 1, -2]), 3, 0.9, 0.5); } }
    if (b >= 8 && !sparse) { if (b % 2 === 0) this.play('swirl', this.t, { gain: 0.5, pan: -0.12, dur: 8 * this.q }); for (const bt of [1, 3]) this.play(`brush#${Math.floor(rnd() * 3)}`, this.at(bt) + hum() * 0.5, { gain: 0.26 + rnd() * 0.08, pan: 0.12 }); if (sec % 3 === 2) for (const bt of [0, 1, 1.5, 2, 3, 3.5]) if (rnd() < 0.86) this.play(`ride#${bt % 1 ? 1 : 0}`, this.at(bt) + hum() * 0.4, { gain: bt % 1 ? 0.07 : 0.12, pan: 0.38, rate: 0.98 + rnd() * 0.04 }); }
    // melody: short phrases, often answering the previous one, then silence
    if (b >= 4 && rnd() < (i % 2 ? 0.34 : 0.66)) { if (!this.motif || rnd() < 0.55) { const r = pick(RHY); this.motif = { r, c: r.map(() => pick([-2, -1, -1, 1, 1, 2, 3, -3])) }; } const sc: number[] = []; for (let m = 65; m <= 87; m++) if (SCALE[q].includes((((m - root) % 12) + 12) % 12)) sc.push(m); let k = sc.indexOf(near(sc, this.mel)); this.motif.r.forEach((bt, j) => { k += this.motif!.c[j]; if (k < 0) k = 1; if (k >= sc.length) k = sc.length - 3; let m = sc[k]; if (bt % 1 === 0) m = near(sc.filter(x => pcs.includes(x % 12)), m); this.mel = m; const last = j === this.motif!.r.length - 1; this.ep(m, this.at(bt) + hum(), 0.5 + rnd() * 0.35, 0.36 + rnd() * 0.12, (last ? 2.4 : 0.7) * this.q + 0.4, 0.14); }); }
  }
}
