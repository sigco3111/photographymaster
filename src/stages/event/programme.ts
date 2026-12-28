/** The running order: chapters, the fade between them, boards that ask for a chapter, and the planner's voice. */
import type { StageContext } from '../../core/types'; import type { Lights } from './light'; import type { World } from './world'; import type { People } from './people'; import { BOARDS, type Ch, CHAPTERS, PROGRAMME, STAY } from './plan';
export interface Programme { ch: Ch; t: number; update(dt: number): void; jump(n: number, t?: number): void }
export const PLANNER = { x: 2.5, z: 21.2 };
export function createProgramme(ctx: StageContext, L: Lights, W: World, P: People): Programme {
  let i = 0, t = 0, next = -1, nextT = 0, fade = 0, warned = false, near = 0, cool = 0, hello = 2.5, asked = -1;
  const apply = (n: number, at = 0) => { i = n; t = at; G.ch = CHAPTERS[n]; G.t = t; L.set(G.ch); W.setChapter(G.ch); P.setChapter(n, at); warned = false; };
  const call = (n: number, at: number) => { if (next >= 0) return; next = n; nextT = at; };
  const G: Programme = { ch: 'ceremony', t: 0, jump(n, at = 0) { next = -1; fade = 0; L.veil.value = 0; apply(n, at); },
    update(dt) {
      t += dt; G.t = t; cool -= dt; if (hello > 0) { hello -= dt; if (hello <= 0) ctx.toast('PLANNER ▸ Vows in the west garden, to your left. Come to me or to a green board when you want the next point of the programme.'); }
      // fade out, change everything in the dark, fade in
      if (next >= 0) { fade += dt; if (fade >= 1.15 && L.veil.value < 1.5) { apply(next, nextT); L.veil.value = 2; } L.veil.value = fade < 1.15 ? Math.min(1, fade / 1.05) : 2; if (fade > 1.45) L.veil.value = Math.max(0, 1 - (fade - 1.45) / 1.3); if (fade > 2.8) { next = -1; fade = 0; L.veil.value = 0; } if (L.veil.value > 1) L.veil.value = 1; if (fade >= 1.15 && fade < 1.45) L.veil.value = 1; }
      const stay = STAY[G.ch]; if (!warned && t > stay - 18) { warned = true; const c = CHAPTERS[(i + 1) % 4], q = PROGRAMME.find(p => p.ch === c)!; ctx.toast('PLANNER ▸ ' + (c === 'ceremony' ? 'That was the day. In a moment we start again at sunset.' : 'Coming up: ' + q.say)); } if (t > stay && next < 0) call((i + 1) % 4, 0);
      // standing next to a board (or the planner) for a moment asks for that chapter
      const p = ctx.player.position; let hit = -1; if (Math.hypot(p.x - PLANNER.x, p.z - PLANNER.z) < 1.7) hit = 9; else BOARDS.forEach((b, k) => { if (Math.hypot(p.x - b.x, p.z - b.z) < 1.7) hit = k; }); if (hit !== asked) { near = 0; asked = hit; } if (hit >= 0 && next < 0 && cool <= 0) { near += dt; if (near > 1.4) { near = 0; cool = 6; const round = PROGRAMME.filter(q => q.ch === G.ch), loop = P.loopTime(); if (hit === 9) { const later = round.find(q => q.t > loop + 4); if (later) { ctx.toast('PLANNER ▸ ' + later.say); call(i, later.t); } else { const c = CHAPTERS[(i + 1) % 4], q = PROGRAMME.find(x => x.ch === c)!; ctx.toast('PLANNER ▸ ' + q.say); call((i + 1) % 4, 0); } cool = 9; } else if (BOARDS[hit].ch !== G.ch) { ctx.toast('PROGRAMME ▸ ' + PROGRAMME.find(q => q.ch === BOARDS[hit].ch)!.say); call(CHAPTERS.indexOf(BOARDS[hit].ch), 0); } else { const l = P.loopLength(), q = round.map(o => ({ o, w: (o.t - loop + l) % l })).sort((a, b) => a.w - b.w)[0]; ctx.toast(`PROGRAMME ▸ ${q.o.name} in ${Math.max(1, Math.round(q.w))} s.`); } } }
    } };
  apply(0); return G;
}
