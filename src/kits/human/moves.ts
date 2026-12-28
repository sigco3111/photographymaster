/** Recorded movements (Microsoft Rocketbox, MIT; see tools/convert-moves.mjs) as ordinary clips: `mc_f_talk`, `mc_m_idle`, ... They are pose channels, so they blend with every other clip, hold and look. */
import { grab } from '../../core/grab'; import { CLIPS } from './clips'; import { AL, AN, HP, LL, LN, setArm, type Pose } from './pose';
export type MoveName = 'idle' | 'idle2' | 'laugh' | 'clap' | 'cheer' | 'talk' | 'listen'; let done: Promise<void> | null = null; let there = false;
const LIKE: Record<MoveName, 'idle' | 'laugh' | 'clap' | 'cheer' | 'talk' | 'listen'> = { idle: 'idle', idle2: 'idle', laugh: 'laugh', clap: 'clap', cheer: 'cheer', talk: 'talk', listen: 'listen' };
export const loadMoves = () => done ??= (async () => {
  const buf = await grab(new URL('../../assets/people/moves.bin', import.meta.url).href), len = new Uint32Array(buf, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as { fps: number; clips: [string, number, number, number][] };
  for (const [name, n, w, off] of h.clips) { const d = new Int16Array(buf, 4 + len + off * 2, n * w), kind = name.slice(5) as MoveName, K = 1 / 8000, row = new Float32Array(w);
    CLIPS[name as `mc_f_${MoveName}`] = { dur: n / h.fps, energy: CLIPS[LIKE[kind]].energy, stand: true, fn: (p: Pose, ph) => {
      const x = (ph - Math.floor(ph)) * n, i = Math.floor(x) % n, f = x - Math.floor(x), f2 = f * f, f3 = f2 * f, a = ((i + n - 1) % n) * w, b = i * w, c = ((i + 1) % n) * w, e = ((i + 2) % n) * w; const A = (-f3 + 2 * f2 - f) / 2, B = (3 * f3 - 5 * f2 + 2) / 2, C = (-3 * f3 + 4 * f2 + f) / 2, D = (f3 - f2) / 2; for (let q = 0; q < w; q++) row[q] = (d[a + q] * A + d[b + q] * B + d[c + q] * C + d[e + q] * D) * K;
      for (let q = 0; q < 12; q++) p[HP + q] = row[q]; for (const s of [0, 1]) { const o = 12 + s * 13, z = AL + s * AN; setArm(p, s, 0, 0, 0, { auto: 0, curl: Math.max(0.12, row[o + 12] * 0.9), spread: 0.25 }); for (let q = 0; q < 12; q++) p[z + q] = row[o + q]; const g = 38 + s * 5, l = LL + s * LN; for (let q = 0; q < 5; q++) p[l + q] = row[g + q]; p[l + 5] = p[l + 6] = 0; } } }; }
  there = true; })();
/** the recorded version of a clip for this person, if there is one */
export const moveFor = (clip: string, sex: 'm' | 'f', v = 0): keyof typeof CLIPS | null => !there ? null : clip === 'idle' || clip === 'idle_shift' ? `mc_${sex}_${v % 2 ? 'idle2' : 'idle'}` : clip === 'talk' || clip === 'listen' || clip === 'laugh' || clip === 'clap' || clip === 'cheer' ? `mc_${sex}_${clip}` : null;
