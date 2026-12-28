# Photography Master

A 3D browser game and photography course in one. You are the photographer: pick a camera and a lens, walk into a place, and come back with the picture.

## Play

Needs [Node.js](https://nodejs.org) 22.12 or newer and a desktop browser with WebGL 2. It has been tested in Chrome on an Apple M1 Mac.

```bash
npm install
```

```bash
npm run dev
```

Then open <http://localhost:5199>. For a version you can put on any static web host, run `npm run build` and upload the `dist` folder.

## What is in it

| Stage | Style | You practise |
|---|---|---|
| Rain on Mercer | Street | Low light, reflections, panning, light trails |
| The Ninety | Sports | Fast shutter speeds, long lenses, timing |
| Larkspur Lake | Nature | Dawn light, long exposure, macro, layers |
| Foundry Row | Lifestyle | Window light, flat lays, hair light |
| Amboro Plains | Wildlife | Telephoto, eye focus, patience |
| Front Page | Reportage | Telling a story, ethics, moments |
| Lantern Market | Food | Mixed light, white balance, steam |
| Glasshouse | Events | Mixed light, slow shutter, emotions, silhouettes |

- 18 cameras and 38 lenses, all with made-up brands, each with its own look and limits.
- Every photo is rendered through the lens and over the shutter time you chose, so blur, motion, noise and sunstars come from your settings.
- Each photo gets a score and a critique that says what worked and what to try next.
- Help is always there: press `H` for a hint, `J` for the missions, or let the game show you the place and set the camera for you.
- The Academy has 38 articles and seven working demos, and does not need the game.

Photos and progress stay in your browser. Nothing is uploaded.

## Main controls

| Keys | Action |
|---|---|
| `W` `A` `S` `D`, mouse | Walk and look |
| Two-finger swipe, or arrow keys | Look around without a mouse |
| Right click or `F` | Raise or lower the camera (`Esc` also lowers it) |
| Click | Take a picture, also while walking: the camera comes up by itself |
| Hold the click | While walking: aim first, let go to take the picture (`F` cancels) |
| `Tab` | Help choosing settings, with buttons you can click |
| `Shift` | Lock focus on a person and follow them; again to let go |
| `Q` `E` / `Z` `X` / `T` `Y` | Aperture / shutter speed / ISO |
| `7` / `8` / `9` / `L` | Tripod / ND filter / polarizer / flash |
| Mouse wheel, or `+` `-` | Zoom, with the camera raised and a zoom lens |
| `H` / `J` / `G` / `P` | Hint / missions / gear / last photo |

The full list is under About in the main menu.

## For developers

Almost everything you see and hear is generated in code. The exceptions are the eight stage photos in the menus, taken inside the game (`tools/stagephoto.mjs` replaces them), and this photographed material:

- 38 people (at the wedding, everybody close enough to photograph; in the street, hipster, reporter, food and sports stages, everybody nearby; the hiker in the nature stage) and 14 recorded movements from the [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) library (MIT)
- ground, plants, brick and sky from [Poly Haven](https://polyhaven.com) (CC0)

The main menu, the wedding, the record shop and the busker play recorded tracks (`src/assets/music`). In this Korean edition they are CC0 tracks from OpenGameArt, listed in `README.md`; the original Suno soundtrack is not part of this repository. `node tools/add-music.mjs <file> <sound>` puts more of them in place of the generated music.

Only the converted files are in `src/assets`. The `tools/convert-*.mjs` scripts make them from the originals. The licences are in `public/licenses.txt`, which ships with the build.

The light that bounces between walls, ground and people is calculated beforehand and stored in `src/assets/gi`. After you change walls, big objects, the sky or the lamps of a stage, run `node tools/bake-gi.mjs <stage>` again with the dev server running. It takes about a minute per stage. Add `?nogi` to the address to see a stage without it.

- [dev-docs/ARCHITECTURE.md](dev-docs/ARCHITECTURE.md): how the project fits together, and its rules
- [dev-docs/STAGE_GUIDE.md](dev-docs/STAGE_GUIDE.md): how to build a stage
- [dev-docs/kits](dev-docs/kits): people, animals, plants, buildings, sky and sound

The tests drive the installed Google Chrome and need the dev server running.

| Command | Checks |
|---|---|
| `tests/all.sh` | Every mission, careless shots that must fail, and walking routes |
| `node tests/journey.mjs street` | One stage with a real mouse and keyboard |
| `node tests/fps.mjs all` | Frame rate and loading time |
| `node tests/leak.mjs street` | Memory after repeated visits |
| `node tests/task.mjs` | Mission guidance: tick lists, lens warnings, comparing photos |
| `node tests/quick.mjs` | One click from walking to picture, and holding the click to aim |
| `node tests/finder.mjs` | Simple and full viewfinder, also on phones |
| `node tests/ease.mjs` | Climbing, lens swap, blur help, football cues, too early or too late |
| `node tests/heading.mjs` | Walking: turning, sidestepping, finding a way round |
| `node tests/learn.mjs` | Scoring, articles, cameras and lenses |
