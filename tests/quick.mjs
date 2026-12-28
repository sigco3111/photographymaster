// one click from walking to picture, with a real mouse: node tests/quick.mjs [stage]
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const stage = process.argv[2] ?? 'event', out = 'shots/quick'; fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'], defaultViewport: { width: 1440, height: 810 } });
const kill = setTimeout(() => { console.log('TIMEOUT'); b.process()?.kill(); process.exit(2); }, 100000);
const p = await b.newPage(), w = ms => new Promise(r => setTimeout(r, ms)); let bad = 0; p.on('pageerror', e => { bad++; console.log('ERR', e.message); });
await p.goto(`http://localhost:5199/?q=medium&stage=${stage}`, { waitUntil: 'load' }); await p.waitForFunction('window.__ready', { timeout: 60000, polling: 200 }); await w(800);
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); }, st = () => p.evaluate(() => ({ n: __game.sessionPhotos.length, aim: __game.player.aiming, up: __game.player.aimBlend, state: __game.state, lock: __game.input.locked, draw: !!__game.draw }));
const more = n => p.waitForFunction(n => __game.sessionPhotos.length > n && !__game.capturing, { timeout: 9000, polling: 50 }, n).then(() => true, () => false), shot = n => p.screenshot({ path: `${out}/${stage}-${n}.jpg`, type: 'jpeg', quality: 88 });
const down = async () => { await p.keyboard.press('KeyF'); await w(700); };
await p.evaluate(() => __hud.tour.skip?.()); await p.keyboard.down('KeyW'); await w(700); await p.keyboard.up('KeyW'); await w(900);
let s = await st(); ok('the first step catches the mouse', s.lock && !s.aim);
// what is in the middle of the walking view must be in the middle of the picture
await p.evaluate(() => { const g = __game, q = g.pipeline.camera, d = q.getWorldDirection(g.player.forward.clone()); window.__pt = d.multiplyScalar(g.pipeline.probeDistance).add(q.position); window.__sharp = null; g.on('shutter', () => { window.__sharp = g.view.focusOk; window.__when = performance.now(); }); });
await shot('1-walking'); await p.mouse.move(720, 400); const t0 = await p.evaluate(() => performance.now()); await p.mouse.click(720, 400); ok('one short click takes a picture', await more(0)); s = await st(); ok('exactly one, camera stays up', s.n === 1 && s.aim, JSON.stringify(s));
const r = await p.evaluate(() => { const v = __pt.clone().project(__game.pipeline.camera); return { x: v.x, y: v.y, sharp: __sharp, when: __when }; }); ok('it was in focus', r.sharp); ok('it shows what was in the middle', Math.hypot(r.x, r.y) < 0.12, `${r.x.toFixed(3)} ${r.y.toFixed(3)}`); console.log('     click to shutter', Math.round(r.when - t0), 'ms');
await w(600); await shot('2-after'); await p.mouse.click(720, 400); ok('the next picture is one click too', await more(1)); await w(300); await down(); ok('F goes back to walking', !(await st()).aim);
await p.mouse.down(); await w(1200); s = await st(); ok('holding the click only aims', s.n === 2 && s.aim && s.up > 0.9); await shot('3-holding'); const y0 = await p.evaluate(() => __game.player.yaw); await p.mouse.move(800, 400, { steps: 8 }); await w(200); ok('and the view can be moved meanwhile', Math.abs(await p.evaluate(() => __game.player.yaw) - y0) > 0.01); await p.mouse.up(); ok('letting go takes the picture', await more(2)); await w(300); await down();
await p.mouse.down(); await w(700); await p.keyboard.press('KeyF'); await w(200); await p.mouse.up(); await w(1200); s = await st(); ok('F cancels, no picture', s.n === 3 && !s.aim, JSON.stringify(s));
await p.evaluate(() => __game.setSetting('burst', true)); await p.mouse.down(); await w(1200); ok('burst waits until the click is let go', (await st()).n === 3); await p.mouse.up(); await more(3); await w(1200); s = await st(); ok('and then takes one', s.n === 4, s.n); await p.evaluate(() => __game.setSetting('burst', false)); await down();
await p.keyboard.press('Enter'); ok('Enter does the same', await more(4)); await w(300); await down();
await p.mouse.down(); await w(500); await p.evaluate(() => __game.setState('paused')); await p.mouse.up(); await w(300); await p.evaluate(() => __game.resume()); await w(1500); ok('a menu in between takes no picture', (await st()).n === 5);
clearTimeout(kill); await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
