# Visual red team: the departure station hero scene

Method: in-game captures (SwiftShader, the shipped build) at 1280x720 and 375x667, plus Blender studio
renders of each asset. Each finding was fixed at the source (the Blender script or the loader), never by
post-processing. Captures: `shots/acceptance/` (tools/acceptance.sh), `shots/glb/`.

## Found and fixed

| # | What it looked like | Cause | Fix |
|---|---|---|---|
| 1 | Loco boiler striped like satin fabric | painted-wood material took the wood-grain normal map across the barrel; brush-stroke map under clearcoat | loco paint tagged `finish: gloss` in loco.py: smooth enamel in the game |
| 2 | Textures smeared in bands on curved parts | box UVs chosen per vertex: triangles straddling two projections | per-face projection, shared vertices split (loadAssets.js) |
| 3 | Right-side coupling-rod bosses floating 3 cm off the engine | parented with a stale world matrix in loco.py | bosses built in the rod's own frame |
| 4 | Canopy valance a flat cream band, canopy underside hidden | Blender's ngon fill mangled the 154-point scallop outline (686 cm2 of triangles for a 102 cm2 shape) | valance built as column strips; two paper layers (cream over red) and brass brads |
| 5 | Canopy posts read as steel bars | "painted wood -> gloss" rule applied to the station's craft sticks | gloss only where tagged; painted sticks keep matte painted wood |
| 6 | Sign letters read as chrome | white enamel, deep extrude | cut cream paper letters, 0.12 mm proud |
| 7 | Hero pines read as agave or palm fronds | fringe strips tapered to points | strips keep a constant paper width, slanted snip, crease; a second wound layer per tier |
| 8 | Pine star a gold spike from most angles | one flat star | two pieces slotted together |
| 9 | Pine mounds buried in the platform card | pines placed inside the platform footprint | moved beyond the platform (z > 41) |
| 10 | Big out-of-focus white blob in the middle of the opening shot | snow module's tallest hill on the camera's line of sight | modules re-placed: one behind the loco (in focus), one with only its cotton banks in frame |
| 11 | Snow module's felt hem drew a hard line on the ground | module set by the ground height at its centre | set by the lowest ground under its corners, sunk further |
| 12 | Procedural stacked felt banks in the foreground read like a contour map | v2 leftovers | dropped when the authored scene loads |
| 13 | Coach roof kraft-brown on top | roof faces wound inward, solidify shell outside | winding reversed |
| 14 | Coach ends bare kraft, unfinished | no paint layer on the ends | painted paper face, cut-paper door frame |
| 15 | Bellows behind the observation platform on the last coach | both gangways on every coach | rear gangway under `gangway_rear`, dropped on the last coach |
| 16 | Identical head-and-shoulders passengers, like profile icons | one silhouette shape | kids and adults, leaning heads, top hats, bobble hats, caps, buns |
| 17 | Backdrop snow caps faceted like low-poly mesh (in every hero frame) | crumpled-paper normal map at 22 cm stretched over 2 m flats | torn cotton batting caps |
| 18 | (performance) 8,437 draw calls in the opening shot | each GLB arrives as ~150 nodes, drawn again in every shadow and AO pass | static parts merged per material at load; animated parts stay separate |

| 19 | Station roof read as flat bands, no scallops (same bug as #4) | the shingle strips were long concave outlines too | shingles from cardkit.scallop_strip (columns) |
| 20 | Every model had the same tiling texture as every other: no wear, no grime | materials rebuilt from the shared library only | per-model baked atlases with edge wear, crease grime, brush streaks, pilling (bake.py) |
| 22 | Painted sign plank looked like crumpled foil under the lamps | tiling wood-grain normal at full strength under paint | painted wood keeps a faint grain (0.18), a little rougher |
| 23 | People's sleeves stuck out from the coat like flat flaps | straight tubes off the shoulder, half inside the coat bell | arms hang against the coat, rounded felt shoulders and cuffs |
| 21 | Clay CG people, procedural houses and great tree in authored scenes | not built in the first pass | authored peg-doll people, cottages and townhouses, the great tree |

## Still weak (honest list)

- Lamps, fences, benches, crates, slotted card trees, the platform deck, terrain and backdrop flats are
  still the v2 procedural kit.
- The baked wear is procedural (Blender shader networks, baked per asset), not hand-painted: there are no
  pencil lines or one-off marks placed by hand.
- Atlas seams can show as faint lines on curved parts (the loco boiler) up close.
- The snow module is still the plainest asset: draped felt and cotton, with little to look at up close.
- The cotton on the models is a mesh plus a dithered fuzz shell. Blender's hair fibres don't export.
- Performance, opening shot, all passes (main, AO, shadows) per frame: authored 3,259 draw calls and 8.7M
  triangles, against 2,927 calls and 6.2M for the procedural v2 set (`?assets=0`). The models' static parts
  are merged per material at load (without that it was 8,437 calls). Measured in SwiftShader only;
  untested on a real phone.
