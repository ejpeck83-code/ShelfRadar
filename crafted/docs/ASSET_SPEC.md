# Asset spec: authored miniatures for North Pole Express

Every visible hero object is an authored model. Each one is built in Blender from real modelling
operations (cut outlines, folds, solidified paper, bevels, cloth-draped felt, sculpted cotton). Its
textures are baked to images and it's exported as GLB. Code only places these assets, and animates
the train.

## Scale and orientation

- 1 Blender unit = 1 cm = 1 three.js unit. Export with no unit conversion.
- Blender is Z up. The glTF exporter converts to Y up, so in three.js Y is up and +X is forward
  (the train's direction of travel).
- Origins: buildings and props at the centre of their footprint, on the ground. Train cars at the
  rail top, centred between their bogies.
- Real-world sizes:
  - loco 25 cm long
  - coach 29 cm
  - station hall 48 x 18 cm
  - hero pine 18 to 32 cm
  - rail gauge 4.2 cm
  - a person 5 to 9 cm

## Physical construction rules

| Material | Built as | Thickness | Must show |
|---|---|---|---|
| Construction paper | solidified sheets, cut outlines, folds | 0.04 to 0.08 cm | a lighter cut edge (rim material), folds, curl |
| Corrugated board | two liners plus a fluted core where the edge is seen | 0.4 to 1.0 cm | flutes on cut edges, a kraft rim where paint stops |
| Felt | cloth-draped sheets with sewn or cut edges | 0.2 to 0.4 cm | soft rounded edges, seams, fibre relief |
| Cotton | sculpted tufts plus a fibre-card halo (alpha mask) | n/a | wisps at the silhouette |
| Wood | dowels and craft sticks, bevelled | real | grain, paint over grain |
| Paint | brushed, uneven | n/a | strokes, thin coverage at edges |

## Texel density and maps

- Target about 40 px/cm on hero assets (2048 maps on a station; 1024 on a pine).
- Base colour (sRGB), normal (tangent, OpenGL, Y+), and ORM packed (R occlusion, G roughness,
  B metalness).
- Cutouts (paper fringe tips, fibre cards) use alpha MASK, never BLEND.

## Naming (the game finds parts by name)

- Locomotive:
  - `driver_L1..3`, `driver_R1..3`, `pilot_L`, `pilot_R`, `trailing_L`, `trailing_R`: wheels, each
    origin at its axle centre, spinning about local Z (the axle).
  - `coupling_rod_L`, `coupling_rod_R`, `main_rod_L`, `main_rod_R`, `crosshead_L`, `crosshead_R`
    The rods are modelled at crank angle 0 (crank pins forward); the game moves them from there.
    The L side (Blender +Y, three.js -Z) runs 90 degrees ahead of the R side.
  - `headlamp` (an empty at the lens), `chimney` (an empty at the stack top), `firebox_light` (an empty in the cab)
- Coach: `wheel_1..8` (button wheels, origin at the axle, spinning about the button's own face axis,
  which points outward on each side), `observation` (an empty holding the observation platform:
  kept only on the last coach), `tail_lamp` (the red bead the tail light sits on)
- Station: lit windows are `vellum` material; the practical lights stay in the game (P.station)
- People (`people.glb`, eight figures, each 8 cm tall, facing -Y): `fig_<name>` > `<name>_body` >
  `<name>_head`, `<name>_arm_0` / `<name>_arm_1` (shoulder pivots), `conductor_lantern` (the light).
  Names: conductor, pax_a, pax_b, pax_c, elf_0..3.
- Houses (`cottage_a..c`, `townhouse_a..b`): front faces -Y, origin on the ground at the footprint centre.
- Great tree (`great_tree.glb`): origin at the base of the dowel; the game keeps its light positions.

## Materials in the game

Every model has its own baked colour atlas: `assets/src/bake.py` opens the asset's .blend, applies all
modifiers, unwraps every mesh into one shared atlas, adds the wear a hand-built model picks up to each
Blender material (paint worn through to the card or wood on edges, grime and old glue in the creases,
brush streaks in the paint, pilling on felt, handling smudges on paper), and bakes it to
`assets/textures/<model>_albedo.png`, embedded in the GLB as JPEG. Sizes: 2048 for the locomotive,
stations, coach and great tree; 1024 for the rest; 512 for the scatter pine.

Materials also carry glTF extras (`craft`: paper, felt, cotton, wood, kraft, paint, metal, plastic,
vellum, bulb, glass, thread, tape; plus `color`, `painted`, `finish`). The game keeps the craft
behaviour from its library (felt sheen, enamel gloss, the tiling normal tooth, glows) and puts the
model's atlas on top: atlas on uv, the library's tiling maps on uv1 (a cm box projection made at load).
Glows (bulb, vellum) and glass keep the library material. Cotton hair fibres don't export; the game
grows its fuzz shell instead.

## Budgets (first pass)

| Asset | Triangles | Maps (planned; see Materials) |
|---|---|---|
| hero pine | up to 60k | 1 x 1024 set |
| felt snow module | up to 80k | 1 x 2048 set |
| station | up to 150k | 2048 set |
| locomotive | up to 150k | 2048 set |
| coach | up to 60k | 1024 set |

Background and far scenery can stay simple; hero assets are only used near the camera.
