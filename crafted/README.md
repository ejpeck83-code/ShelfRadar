# North Pole Express: the crafted diorama build

The same ride as the ESP32 sketch next door, in a new look: a handmade Christmas railway
diorama of cardboard, felt, paper, cotton and craft sticks, photographed at night. It's WebGL
(Three.js), so it runs in any modern browser on a laptop, phone, tablet or a Pi-class board.

## The papercraft theatre (the new art direction)

`dist/theatre.html` (with `dist/theatre_art.js` beside it) is the approved look: a layered
illustrated papercraft theatre built from separate pieces of photographed craft artwork at different
depths. The whole ride plays in it, from the town's station to the North Pole, with the 3D game's
story and timing. Punch the ticket to start (the travellers board and the train leaves), then tap
anything on the stage and it answers. In the forest the coach's side folds down for hot cocoa; at the
end of the line the toys hop into Santa's sack and his sleigh flies off across the moon. The bedtime
ride takes about three and a half minutes; the long way, all of it, about six and a half. See `docs/THEATRE.md`. Build it with
`node tools/build.mjs && node tools/build_theatre.mjs`.

The 3D ride below is the previous direction.

## Play it

Open `dist/index.html` in a browser, with the `dist/assets/` folder next to it. No server is
needed: the authored models load as plain script files, which also works from disk (file://).
If the models can't load, the game still runs with its procedural stand-ins (or force that with
`?assets=0`).

- **Space / Enter / tap**: board the train. It also boards by itself after 30 seconds, so it works as a display.
- **C** or the Camera button: director, cab, chase, nose.
- **W** or the Whistle button: blow the whistle.
- **M**: music on or off.

The ride follows the sketch beat for beat and takes about 5.8 minutes:

1. The station, with the bell, the whistle and "all aboard".
2. The forest, with its frozen creeks on craft-stick trestles.
3. The long climb up the cardboard mountain, and the crawl over the summit.
4. The first-person drop.
5. The slide across the frozen lake, finding the rails again.
6. The tundra under tissue-paper northern lights.
7. The North Pole and its great tree.

Then it starts again in a new world.

## The authored models

Everything you see up close is modelled in Blender from Python scripts (`assets/src/*.py`), the way
a model maker would build it: double-wall corrugated card with real cut openings, fringe-cut paper,
cloth-simulated felt, cotton, craft sticks, bottle caps, buttons, beads on thread.

- the station (and the green North Pole station), locomotive, tender, coaches
- hero pines, the forest pine, felt snow modules, the great tree at the North Pole
- three cottages and two North Pole townhouses (`house.py`, on the shared `cardkit.py`)
- the people: peg-doll conductor, passengers and elves (`people.py`)

Each model then gets its own baked texture (`bake.py`): edge wear where the paint has rubbed
through to the card or wood, grime and old glue in the creases, brush streaks, felt pilling,
handling marks on paper. The atlases are in `assets/textures/`.

```
pip install bpy==5.3.0               # Blender as a Python module (Python 3.13)
python assets/src/loco.py --render   # build one (or station.py [np], pine.py a|b|lod, snow_module.py,
                                     # coach.py, tender.py, great_tree.py, house.py <variant>, people.py)
sh tools/bake_all.sh                 # bake every model's texture (or name some)
npm run build                        # packs the models into dist/assets/models/
```

The game keeps each surface's craft behaviour from its material library (felt sheen, enamel gloss,
the tiling paper and felt tooth, glows) under the model's own baked colour. Details:
`docs/ASSET_SPEC.md`, `docs/ASSET_PROGRESS.md`, `docs/RED_TEAM_HERO.md`.

## Build

```
npm install
npm run build        # writes dist/index.html, dist/artifact.html (claude.ai) and dist/assets/models/
```

The build reads the music from `../tune.h` (the sketch's tune file), so changing the tune there
changes it here too.

## Look at it without a GPU

These run in headless Chromium with software WebGL. A frame takes a few seconds that way.

```
node tools/shots.mjs hero=hud=0 climb='r=2100&shot=headon&hud=0'   # stills into shots/
node tools/sweep.mjs                 # jumps along the whole line, reports errors and load
node tools/simtest.mjs               # runs the whole ride (no graphics), prints the story beats
node tools/play.mjs                  # boards the train and switches cameras, at phone size
sh tools/acceptance.sh               # the hero-scene acceptance set, 1280x720 and 375x667
node tools/where.mjs 't=0'           # draw calls, triangles and which models loaded
```

URL hooks for stills:

- `?r=<cm>` jumps along the line.
- `?shot=hero|pace|track|aerial|chase|cab|nose|headon|finale` picks a shot.
- `?state=arrived` jumps to the arrival.
- `?cam=x,y,z,lx,ly,lz,fov` places the camera yourself.
- `?still=1` freezes time.
- `?q=low` is the cheaper tier.
- `?hud=0` hides the paper tags.

## Where things are

| | |
|---|---|
| `docs/ART_SYSTEM.md` | the material, construction, lighting and camera rules |
| `src/craft/` | procedural craft textures, the material library, the construction kit |
| `src/world/` | the route, felt and cardboard terrain, track and trestles, props, the backdrop, streaming |
| `src/train/train.js` | the locomotive, tender and coaches; wheels and rods |
| `src/characters/people.js` | the conductor, passengers and elves |
| `src/fx/fx.js` | cotton steam and paper snowflakes |
| `src/render/` | lights and the light pool; the camera pipeline (depth of field, bloom, grade) |
| `src/game/` | the ride (ported from the sketch) and the camera director |
| `src/audio/audio.js` | the music box and the train's sounds |

## Device notes

- The default tier is sized for a laptop or desktop GPU. It runs about 2 million triangles a frame at
  the station, including shadow passes.
- `?q=low` is the phone and small-board tier.
- The device choice decides the next round of budgets. A phone or tablet browser works as it is. A
  Raspberry Pi 4/5 in Chromium kiosk mode should use `?q=low`. The ESP32 can't run this; the sketch
  remains its build.
- The music in `tune.h` is the Polar Express arrangement, for personal use. Run
  `python ../tools/midi2tune.py --default` and rebuild before sharing.
