# North Pole Express: the crafted diorama art system

One rule runs everything: the world is a physical miniature someone built by hand, photographed at
night in a dark studio. Every object has a material you could buy at a craft store and a way it was
put together. The characters are the one exception. They're alive.

## Scale

- 1 world unit = 1 cm of the real diorama.
- Track gauge 4.2 cm. Loco 25 cm long, 13 cm tall. Coaches 29 cm. A person 5 to 9 cm.
- Material features are exaggerated to read from a metre away, the way a model maker builds for
  photographs. The camera usually sits that far off.
  - Flutes are 8 mm.
  - Board is 9 to 10 mm thick for buildings and 4 cm for the stage flats.
  - Paper tiers are 1.6 mm.
  - Felt fibres are 1 to 3 mm.
- Texture tiles are fixed in cm (`TILE` in `src/craft/materials.js`), so felt fibres are the same size on a
  hill and on a hat.

## The tells that make it read as handmade

These are built into the kit, so everything gets them without extra work.

- **Painted board shows its edges.** `Builder.card()` with a painted key makes raw corrugated board
  plus a painted sheet that stops about 5 mm short of every edge and every window. A kraft rim and
  the fluted cut show all round.
- **The flutes print through.** The ridges show as stripes on raw and painted board, the way paint
  pools in the valleys.
- **Nothing is ruled.** Every built piece gets a gentle wobble (about 1.5 mm, on a 7 cm wavelength),
  less on the train.
- **Cotton has a fuzzy outline.** Every cotton piece and every steam puff gets a fibre halo
  (`fuzzShell`, dithered).
- **Masking tape holds things together**: roof ridges, building corners, box seams, tree feet and
  the joints between stage flats.
- **Found objects.** Shipping-box board with printed marks for crates, sewing buttons for wheels and
  the smokebox door, bottle caps for lamp bases, a thread spool for a cable drum.
- **Felt is laid in sheets.** The ground is felt sheets cut to fit, each a slightly different white,
  with a line where they meet. Snow banks are stacked scalloped felt pieces.

## Materials (`src/craft/materials.js`)

Ask for a material by key. The same key always returns the same material.

| Key | What it is | Where it goes |
|---|---|---|
| `card:raw`, `card:<paint>` | Corrugated board face, raw kraft or brush-painted (flutes show through) | walls, roofs, the train's cab and tender |
| `print` | Shipping-box board with printed marks | crates, boxes |
| `tape` | Masking tape with torn ends | joints, seams, ridges |
| `fuzz` | The loose fibres standing off cotton | automatic on cotton |
| `edge:<cm>` | The cut edge of corrugated board: two liners, the flute between | every cut edge, always raw |
| `board:<paint>` | Big painted flats, broad strokes | backdrop mountains |
| `felt:<colour>`, `snowfelt` | Felt with fibre relief and sheen; snowfelt adds a few glitter glints | ground, hats, wreaths, coal |
| `paper:<colour>` | Construction paper and cardstock | trees, trim, signs, snow caps |
| `cotton`, `steam` | Cotton batting: fibrous, soft, a little light through it | snow banks, roof snow, smoke |
| `wood:raw`, `wood:<paint>`, `stain:<colour>` | Birch craft sticks and dowels; paint lets the grain show | ties, trestles, fences, posts, the loco |
| `metal:<colour>` | Bottle caps, foil, wire, brass | lamp bases, bands, rails, rods |
| `plastic:<colour>` | Buttons and small plastic finds | coach wheels, the smokebox door |
| `bulb:<colour>` | A glowing bead | lamps, string lights, headlamp lens |
| `vellum:<colour>` | Tracing paper lit from behind | every window |
| `ice` | Clear plastic sheet over painted blue, cracks painted on | the lake, the creeks |
| `clay:<colour>`, `eye` | Soft sculpted satin skin and clothes, glossy eyes | characters only |

All textures are drawn in code at load (`src/craft/textures.js`), so there are no image assets to keep in step.

## Construction kit (`src/craft/kit.js`)

- `Builder.card(shape, thickness, faceKey)`: a cut panel. Faces get the paint, the cut edge gets `edge:`.
  Window holes are real holes, so their corrugated edges show.
- `cutPath()`: hand-cut outlines. Long edges wander a little.
- `stickGeo()`: a real craft stick with rounded ends.
- `paperTier()`: one zig-zag tier of a paper pine, bent into a cone.
- `batting()`: a strip of torn cotton tufts. Never one smooth sausage.
- `lumpyGeo()`: cotton tufts, smoke puffs, coal.
- A `Builder` merges parts by material, so a whole section of scenery is a handful of draw calls.

### How things are made

- **Ground:** white felt over a baseboard, settled in soft wrinkles. Hills are felt over forms.
- **Mountains:** stacked corrugated contour layers, 3 cm per step. Each layer is topped with white
  paper and shows its raw fluted cut edge (marching squares in `src/world/terrain.js`).
- **Pines:** construction-paper tiers on a dowel with cotton tufts. Background trees are two cardstock
  silhouettes slotted together.
- **Buildings:** cardboard boxes with cut windows, lit vellum behind, paper frames, and a folded card roof
  under two rows of cotton batting. Chimneys are paper tubes.
- **Station:** a painted card hall with arched windows and a felt wreath. It has a bottle-cap clock and a
  canopy on craft-stick posts with a scalloped paper valance. The name board is a hand-painted plank on top.
  The platform is a card stack decked with craft sticks. Bead string lights hang on twine. The crates are
  matchboxes, the cable drum is a thread spool.
- **Track:** a cut-card roadbed with corrugated sides, stained craft-stick ties, metal rails.
- **Trestles:** craft-stick bents with X bracing and cotton on the caps.
- **Water:** the clear plastic sheet. The felt banks poke through its edges.
- **Backdrop:** three rows of stage flats run alongside the line, 4 to 6.3 m out. They're 4 cm
  double-wall board with painted fronts, torn crumpled-paper snow caps and taped panel joints. Behind
  them is a painted sky on paper sheets, with a cardstock moon. Paper stars hang on threads.
  Tissue-paper ribbons make the aurora over the tundra.
- **Loco:** painted wood boiler with brass bands. It has a big sewing button for the smokebox door and a
  flared paper-tube chimney. The domes are beads and the cowcatcher is a fan of craft sticks. The cardstock
  cab has a curved roof and a firebox glow. The drivers are painted discs with spokes and turning cranks,
  and the rods are worked from the cranks (quartered 90 degrees like a real engine).
- **Coaches:** painted wood with a row of cut windows, lit vellum, paper passenger silhouettes and
  sewing-button wheels.

## Lighting (`src/render/lighting.js`)

A dark studio with real practical lights:

1. **Moon:** a soft blue key from the right of the station view, fairly high. It rakes across board and
   felt, so their relief shows. It casts soft shadows and follows the action.
2. **Snow bounce:** a hemisphere light whose lower half is moonlit snow, not black.
3. **Headlamp:** a warm spotlight with shadows, down the line.
4. **Practicals:** every lamp, window, lantern and coach interior is a small real light. A pool of 8 point
   lights goes to the ones nearest the action, fading as they hand over. Pool light 0 casts shadows, so
   the station's interior light throws window shapes onto the platform.
5. **Reflections:** a dim studio environment (navy walls, one cool panel, a few warm ones) for the brass
   and the ice.

## Camera (`src/render/post.js`, `src/game/director.js`)

- The scene renders into a high-range buffer with depth.
- Ambient occlusion (GTAO) adds the soft dark every crease, joint and contact has on a real model.
- Shadows are soft (variance shadow maps, blurred), like a big softbox, so edges fall off gently.
- Depth of field: a disc blur sized by distance from focus, like a macro lens. The subject stays sharp,
  and the foreground and backdrop soften.
- Bloom on the bulbs and windows only, restrained.
- Grade: a cool lift in the shadows, ACES, a vignette, then FXAA.
- The director's shots are photographer's shots: hero, pace, trackside, aerial, chase, cab (leaning out
  of the window), nose (the drop), head-on, and the finale. Aperture is set per shot.

## Palette

Midnight #14233B, sky #101A30, winter blue #405979, lavender shadow #67708F, snow #DCE6EA,
window amber #F4BC65, lantern #FFCC7A, holiday red #A94743, pine #41645D.

## Adding something new

1. Decide what it's made of and how it was assembled.
2. Build it in `src/world/props.js` from kit parts and material keys. Don't make new one-off materials.
3. Give real lights as `lights: [{ p, color, intensity, dist, prio }]`.
4. Place it in `World.scenery()` (`src/world/world.js`). Static props merge into the section's builder.
5. Check it with `node tools/shots.mjs name='r=<x>&cam=x,y,z,lx,ly,lz,fov&hud=0'`.

## Quality tiers

- `?q=low` for phones and small boards: no depth of field, no point-light shadows, a 1024 moon shadow,
  a shorter view ahead, half the snow.
- The default is for a laptop or desktop GPU.
- The point-light shadow refreshes every third frame.
