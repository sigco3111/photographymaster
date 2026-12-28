#!/usr/bin/env node
/* Puts a recorded track in the game in place of the generated one (needs ffmpeg):
   node tools/add-music.mjs "music/Garden Vows.mp3" strings
 The name is a sound of src/audio/bank.ts: strings (ceremony), waltz (dinner), band (concert), vinyl (record shop), guitar-busker, ... or `menu` for the main menu.
 If another song takes the place of `band`, its held notes, solo and beat go into SONG in src/stages/event/plan.ts.
 One channel (the menu keeps two), because the music has a place in the scene; as loud as the generated sound it replaces. */
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; const [src, id] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '..'); if (!src || !id) { console.error('node tools/add-music.mjs <file> <sound id>'); process.exit(1); }
const m = id === 'menu' ? [0, '-22'] : fs.readFileSync(root + '/src/audio/bank.ts', 'utf8').match(new RegExp(`^\\s+'?${id.replace(/[^\w:-]/g, '')}'?: \\{ kind: 'loop', db: (-?[\\d.]+)`, 'm')); if (!m) { console.error('no looping sound called', id); process.exit(1); }
const ff = a => { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...a], { encoding: 'utf8' }); if (r.status) { console.error(r.stderr.slice(-600)); process.exit(1); } return r.stderr; };
const pre = `aformat=channel_layouts=${id === 'menu' ? 'stereo' : 'mono'},silenceremove=start_periods=1:start_threshold=-50dB,afade=t=in:d=0.02`; const lufs = +ff(['-i', src, '-map', '0:a', '-af', pre + ',ebur128=framelog=quiet', '-f', 'null', '-']).match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1], gain = +m[1] - lufs;
const out = `${root}/src/assets/music/${id.replace(/^bed:/, 'bed-')}.m4a`; fs.mkdirSync(path.dirname(out), { recursive: true }); ff(['-y', '-i', src, '-map', '0:a', '-map_metadata', '-1', '-af', `${pre},volume=${gain.toFixed(2)}dB`, '-c:a', 'aac', '-b:a', id === 'menu' ? '144k' : '112k', '-ar', '44100', '-movflags', '+faststart', out]); console.log(path.relative(root, out), `${lufs} -> ${m[1]} LUFS`, Math.round(fs.statSync(out).size / 1024) + ' kB');
