# The theatre art pipeline

How the approved North Pole frame was made, and how it becomes the live scene. Run from this folder.

1. Source art in `raw/`: the papercraft photographs (sky, mountains, village, trees, stars, station
   from the first generation pass; loco body, wheels + rod, coach, conductor, children, felt trees,
   felt drifts, cotton and props from the user's prompt pack, `u01..u09`; the town's station,
   houses, travellers and platform props, `u10..u13`; the frozen lake's ice, folk, props and hills,
   `u40..u43`; the forest's treeline, single trees, logs/stumps/rocks/sign, trestle and creek and
   woodland animals, `u20..u24`, and a second props sheet (snowbound log, stumps, rocks, a signpost), `u25`; the climb's frozen rocks
   and icicle strips, cardboard peaks, felt range with flag, tunnel portal and signpost, and the sloped
   trestle, `u30..u34`; the tundra's painted aurora, cellophane ribbons, snow hills and folk, `u50..u53`; the
   North Pole town's houses, workshop, elves, props and tree, `u60..u64`).
2. `key.py` cuts a piece off its key-colour backdrop (hue keyed, flood-filled from the border,
   despilled); `softkey.py` is the gentle version for cotton (keeps the wisps); `lumakey.py` cuts
   translucent cellophane shot on black (alpha from its light); `comps.py` splits a sheet into its
   separate pieces.
3. `assemble.py` builds the locomotive from its parts (writes `parts/` and `parts/loco_rig.json`);
   `puppets.py` pins the puppets' arms at their brass shoulder eyelets (`parts/puppets.json`),
   `travellers.py` the town's travellers (`parts/travellers.json`; helpers in `puppetlib.py`).
   `elves.py` the North Pole's elves (`parts/elves.json`). `letter_sign.py` letters the town
   station's blank board in its own cream felt; `lettering.py` the workshop's board and the
   signpost's arrows in red corrugated card cut from the workshop's walls.
4. `prep.py` lays out the frame: every piece's rect on the 1920x1080 frame, its depth, tint, cut-edge
   rim, cast shadow, glow, and the folds (deck, station side wall, roof end) -> `layers/`.
5. `compose.js` + `render.mjs` render the still frame and the parallax / wings views (`out/`);
   `sheet.py` makes the review sheet.
6. The ride's other scenes, laid out the same way with `craftlib.py`: `depart.py` (the town's
   station, the ride's first scene), `forest.py` (the forest, the creek trestle, the corkscrew over
   the trestle without its rails; `forest_cut.py` splits its sheets and letters the sign), `lake.py` (the frozen lake, the hills),
   `climb.py` (peaks, range, frozen rocks, the tunnel, the flag, the plunge's trestle and gorge;
   `climb_cut.py` splits its sheets; `softkey_m.py` keys the cellophane icicles off magenta;
   `climbspec.py` holds where its sets stand and the route's rail profile),
   `tundra.py` (the aurora backdrop torn from the painting and flown in, the ribbons, the herd),
   `town.py` (the North Pole town before the station: houses, tree, workshop, elves, the pole; and
   the end of the line past it: the buffer, the giant tree, the elves round it). `hero.py` is the
   hero camera in Python, for placing pieces against points the ride fixes (the lake's shores, the
   corkscrew's stilts).
   Each writes `layers_<scene>/` with pieces in sets (placed at a point of the line) or rows
   (repeated along it, with where they start and stop).
7. `export_theatre.py` writes the live scene: `../scene.json` + `../art/*.webp`: every piece in its
   set, car or row, with what moves (wheels, crank, puppet arms, travellers boarding, lake folk,
   stars, flickers). Encoded images are cached in `work/webp_cache`. Then
   `node tools/build_theatre.mjs` in crafted/.

The working folders (`cut/`, `layers*/`, `parts/`, `work/`, `out/`) are rebuilt by the scripts. Style rules
learned along the way are in `STYLE_NOTES.md`.
