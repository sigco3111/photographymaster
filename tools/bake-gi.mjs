#!/usr/bin/env node
/* Bakes the indirect light of the stages into src/assets/gi/<stage>.bin (what it is: src/core/gi.ts, how it is made: src/core/gibake.ts).
 node tools/bake-gi.mjs street [food ...]   run again whenever walls, big objects, sky or lamps of a stage change; about a minute per stage
   [--fast 1] fewer directions, for trying things out   [--out file] somewhere else   [--set '{"max":8}'] change the numbers below */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net';
const root = path.resolve(import.meta.dirname, '..'), v = process.argv.slice(2), a = {}, ids = []; for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) a[v[i].slice(2)] = v[++i]; else ids.push(v[i]); const PORT = +(a.port || process.env.PORT || 5199);
/** area and cell in metres; layers at y0 + k * i * i; a stage whose light changes gives scene.userData.giStates (name -> function that sets the light) and scene.userData.gi.mix (how much of each shines now) */
export const STAGES = {
  street: { area: [-68, -76, 48, 76], cell: 1.6, ny: 8, y0: .15, k: .34, top: 45, margin: 20, slab: 3 },
  food: { area: [-12, -62, 24, 64], cell: 1.2, ny: 7, y0: .15, k: .3, top: 25, margin: 15, slab: 2.5 },
  hipster: { area: [-24, -58, 42, 62], cell: 1.5, ny: 7, y0: .15, k: .34, top: 25, margin: 20, slab: 3 },
  sports: { area: [-62, -68, 104, 72], cell: 2.4, ny: 8, y0: .15, k: .42, top: 45, margin: 25, slab: 4 },
  reporter: { area: [-62, -68, 104, 72], cell: 1.8, ny: 8, y0: .15, k: .4, top: 40, margin: 25, slab: 3.5 },
  event: { area: [-60, -60, 60, 60], cell: 1.6, ny: 7, y0: .2, k: .34, top: 30, margin: 25, slab: 3, land: true },
  nature: { area: [-200, -180, 108, 84], cell: 4, ny: 7, y0: .3, k: .6, top: 60, margin: 60, slab: 6, land: true },
  wildlife: { area: [-160, -160, 160, 160], cell: 4, ny: 6, y0: .3, k: .6, top: 40, margin: 60, slab: 6, land: true },
};
const LK = path.join(root, 'shots', '.locks'); fs.mkdirSync(LK, { recursive: true }); let lock = null; const t0 = Date.now();
const Q = path.join(LK, 'q'); fs.mkdirSync(Q, { recursive: true }); const ticket = path.join(Q, `${process.env.VIP ? '0' : ''}${Date.now()}-${process.pid}`); fs.writeFileSync(ticket, ''); const drop = () => { try { fs.rmSync(ticket, { force: true }); } catch { /* gone */ } }; process.on('exit', drop);
/* first come, first served; two stages at a time is all that fits in the memory of this computer. VIP=1 goes to the front */
const first = () => { for (const t of fs.readdirSync(Q).sort()) { if (t === path.basename(ticket)) return true; try { process.kill(+t.split('-')[1], 0); return false; } catch { fs.rmSync(path.join(Q, t), { force: true }); } } return true; };
while (!lock) { if (!first()) { if (Date.now() - t0 > 1500000) throw new Error('lock timeout'); await new Promise(r => setTimeout(r, 300)); continue; } /* the head of the line looks often */ await new Promise(r => setTimeout(r, 15)); for (const n of ['a', 'b']) { const f = path.join(LK, n); try { const pid = +fs.readFileSync(f, 'utf8'); try { process.kill(pid, 0); } catch { fs.rmSync(f, { force: true }); } } catch { /* free */ } try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; drop(); break; } catch { /* taken */ } } if (!lock) await new Promise(r => setTimeout(r, 400)); }
const done = () => { try { fs.rmSync(lock, { force: true }); } catch { /* gone */ } }; process.on('exit', done); process.on('SIGINT', () => process.exit(1)); process.on('SIGTERM', () => process.exit(1)); void net; if (Date.now() - t0 > 3000) console.log(`waited ${Math.round((Date.now() - t0) / 1000)} s for a free slot`);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=640,400'], defaultViewport: { width: 640, height: 400 }, protocolTimeout: 900000 });
try {
  for (const id of ids) {
    const cfg = { ...STAGES[id], ...JSON.parse(a.set || '{}') }; const [x0, z0, x1, z1] = cfg.area; const o = { ...cfg, x0, z0, x1, z1, ...(a.fast ? { dirs: 48, passes: 2 } : {}) }, states = o.states ?? { light: '' }; delete o.states; delete o.area;
    const p = await b.newPage(); let n = 0; p.on('console', m => { const t = m.text(); if (t.startsWith('GI ')) console.log(id, t.slice(3)); else if (m.type() === 'error' && n++ < 6) console.log('  [error]', t.slice(0, 700)); }); p.on('pageerror', e => console.log('  [page]', String(e.stack || e).slice(0, 500)));
    await p.evaluateOnNewDocument(() => { globalThis.__gibake = true; }); await p.goto(`http://localhost:${PORT}/?stage=${id}&q=high&mute`, { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction('window.__ready||window.__error', { timeout: 240000, polling: 200 });
    await p.evaluate(() => { window.__manual = true; for (let i = 0; i < 60; i++) __game.worldStep(1 / 30); });
    const b64 = await p.evaluate(async (o, states) => { const m = await import('/src/core/gibake.ts'); const own = __game.scene.userData.giStates, st = {}; if (own) Object.assign(st, own); else for (const k in states) st[k] = states[k] ? new Function('game', states[k]).bind(null, __game) : undefined; const f = await m.bakeToFile(__game, o, st, s => console.log('GI ' + s)); let s = ''; for (let i = 0; i < f.length; i += 32768) s += String.fromCharCode(...f.subarray(i, i + 32768)); return btoa(s); }, o, states);
    const f = a.out ? path.resolve(a.out) : path.join(root, 'src/assets/gi', `${id}.bin`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64')); console.log(`${id}: ${(fs.statSync(f).size / 1024).toFixed(0)} KB, ${Math.round((Date.now() - t0) / 1000)} s in all`); await p.close();
  }
} finally { await b.close().catch(() => {}); done(); }
process.exit(0);
