# Asset pipeline rescue: progress log

Handoff: "SOURCE-VERIFIED ART PIPELINE RESCUE". Replace the procedural art with authored GLB assets,
prove four assets, then one playable hero station scene, then roll out.

Tooling: Blender 5.3 as a Python module (`scratchpad/blenv/bin/python`, `pip install bpy==5.3.0`).
Asset scripts live in `crafted/assets/src/*.py` and write `assets/models/*.glb` + `assets/renders/*.png`.
Units: 1 Blender unit = 1 cm = 1 three.js unit (no conversion on export).
Resume rule: read this file, continue from the first unchecked box.

## Steps
- [x] 0. Baseline recorded: simtest ride 346 s (station .. arrival), v2 shots in shots/v2/
- [x] 1. ASSET_SPEC.md (scale, texel density, materials, naming)
- [x] 2a. Hero pine: model + studio renders (gate passed, see log): assets/models/pine_hero_a.glb, _b.glb
- [x] 2b. Felt snow terrain module: draft 3 = partial pass (draped relief, fluted board, stitched drift; plain up close). assets/models/felt_snow_module.glb
- [x] 2c. Station: gate passed on v2 (real cut openings through double-wall board, interior glow, shingles, plank door, tape). assets/models/station.glb. Polish later: canopy valance reads plain.
- [x] 2d. Locomotive: gate passed (12-spoke drivers, rods, rivets, handrails, bell, cab cut window, brass plate). assets/models/locomotive.glb.
- [x] 2e. Coach + tender (added: they sit beside the loco in every station shot): assets/models/coach.glb, tender.glb, shared parts in assets/src/parts.py
- [x] 3. GLB integration: src/assets/loadAssets.js (materials rebuilt from glTF extras, per-face box UVs in cm, shared geometry), Train.adoptLoco (named wheels/rods on the old timing), build writes dist/assets/models/*.glb + *.glb.js (base64 script: works from file://), procedural stand-ins if a model fails to load
- [x] 4. Hero scene at the departure station inside the game (src/scenes/heroStation.js): authored station, loco, tender, coaches, 6 hero pines, 2 snow modules. Acceptance set: tools/acceptance.sh -> shots/acceptance/ (1280x720 + 375x667)
- [x] 5. Visual red team of the hero scene, fix: docs/RED_TEAM_HERO.md (18 found and fixed, honest weak list)
- [x] 6. Rollout (first pass): the authored train runs the whole ride; scatter pines everywhere are pine_lod.glb (same fringe construction, 5k tris, instanced); the North Pole station is station_np.glb. Still procedural: houses, lamps, fences, slotted card trees, great tree, terrain, backdrop flats (cotton caps now), characters
- [x] 7. (v3) Regression: simtest 346 s (= baseline), sweep.mjs whole line no page errors, play.mjs board + camera OK at phone size, acceptance set re-shot; north-pole-express.ino untouched (md5 3188e64f...)

- [x] 8. Baked textures: every model has its own atlas (assets/src/bake.py -> assets/textures/*_albedo.png, embedded JPEG): edge wear through paint, crease grime, brush streaks, felt pilling, paper handling marks. Game: atlas on uv, craft tiling maps on uv1. tools/bake_all.sh
- [x] 9. Authored great tree (great_tree.py), houses (house.py: cottage_a..c, townhouse_a..b on assets/src/cardkit.py), people (people.py: conductor, 3 passengers, 4 elves as peg-doll figures). Game: houses instanced per section, tree at the North Pole with its lights, people with the same animation handles
- [x] 10. Size: tools/packglb.mjs packs normals (8-bit) and uvs (16-bit) in the build (KHR_mesh_quantization); the North Pole's models load after the ride starts
- [x] 11. Re-verify: acceptance set (8 views x 1280x720 + 375x667, incl. people, tree, town), sweep, play, simtest 346 s; republish

## Log
- 04:15Z bpy 5.3 installed in scratchpad/blenv (pip install bpy==5.3.0). Studio renders take ~45 s each (Cycles CPU).
- 04:15Z pine: fringe-cut folded paper tiers (solidify + lighter rim core + two-tone back), PVA blobs,
  cotton tufts with real hair fibres, folded gold star, felt mound. Export: material names + glTF extras
  {craft, color, rough...}; the game rebuilds materials from its craft library (cotton hair does not export:
  the game's fuzz shell stands in). Weak spots: upper tiers sparse, paper surface smooth in Cycles.
- 05:20Z snow module: corrugated board with a real fluted core (good), cloth-draped felt (fixed: the mesh
  needed sheet.matrix_world), stitched drift. Draft 2 reads too flat: raise formers, stronger felt bump.
- 05:35Z snow module draft 3: taller formers + stronger felt bump read as fabric draped over forms. Gate renders sent to the user.
- 06:10Z station v1 failed (booleans rejected: inconsistent slab normals -> fix_normals + hole tolerant). v2 passes.
- 06:40Z loco v2: flanges as rings, dim fire door. Gate renders for station + loco sent.
- 06:00Z step 3: loco GLB rolls on the sim's timing (drivers quartered L +90 deg, rods driven from crank angle 0 rest pose).
  Fixed on the way: right-side rod bosses parented with a stale matrix (floated 3 cm off the engine);
  per-vertex box UVs smeared textures across projection seams (now per face, split vertices);
  painted-wood boiler took the wood-grain normal map across the barrel (now smooth gloss enamel).
- 06:10Z station valance: Blender's ngon triangulation mangled the 154-point scallop polygon (686 cm2 of
  triangles for a 102 cm2 shape: a flat cream band). Rebuilt as column strips, two paper layers + brass brads.
- 06:15Z hero pines moved off the platform footprint (their mounds were buried in the card).
- 06:30Z coach.glb: painted card sides with cut windows, lit vellum, varied paper passengers (hats, kids),
  clerestory roof, pleated paper bellows, wire-spring bogies, tied-on button wheels, observation platform
  (node `observation`, last coach only; `gangway_rear` dropped there). tender.glb: crumpled-paper coal,
  crimped bottle-cap hatch, card coal rails, ladder. Train.adoptCars swaps both in.
  Gate fixes: roof wound inside-out (kraft showed outside), bare kraft ends (now painted + door frame),
  passenger heads hidden behind the window heads, identical "avatar icon" silhouettes.
- 06:30Z pine v2: fringe strips keep a constant paper width with a slanted snip (v1 tapered to points and
  read as agave fronds in game); the star is two slotted pieces (v1 showed edge-on as a spike).
- 06:30Z snow module: game export drops the subdivision (153k -> 44k tris) and the hidden formers; sunk
  1.7 cm so the felt's hem goes under the ground felt.
- 06:30Z materials: loco paint tagged finish=gloss (smooth enamel); other painted sticks keep matte painted
  wood (the canopy posts read as metal under gloss); sign letters are cut cream paper.
- 07:00Z draw calls: static parts of each model merged per material at load (8,437 -> 3,259 calls in the
  opening shot; v2 procedural was 2,927). ?assets=0 runs the procedural v2 set for comparison.
- 07:30Z rollout: pine_lod (one fringe layer, no rims, 2 papers, no star: a forest of star-topped trees read
  as a tree lot), station_np (green, NORTH POLE sign) at the arrival. Forest at r=820: 10.7M tris / 4,099 calls
  per frame across all passes vs 6.9M / 2,999 for v2.
- 07:45Z regression: simtest 346 s; sweep clean; play.mjs passes (its clicks needed longer timeouts: a
  SwiftShader frame is slower with the models, which blocks Playwright's input under software GL).
- 15:10Z station roof: the scalloped shingle strips had the same ngon-fill bug as the valance (they rendered as flat
  bands). Shingles now come from cardkit.scallop_strip (column strips), station and houses alike.
- 15:40Z people: peg-doll figures read well (felt, beads, stitched smile); sleeves stand off the coat a little.
- 16:00Z texture bake ~1.5 min per 1024 atlas, ~6 min per 2048 (8 samples x 8 AO rays, Cycles CPU, 4 cores).
- 17:10Z houses: 30k -> 15-20k triangles (default 960-triangle UV spheres for wreath beads, 10 columns per
  scallop, 1280-triangle cotton). Great tree: the felt drift buried its skirt and presents (flattened).
- 17:10Z painted sticks: wood-grain normal under paint 0.45 -> 0.18 (the sign plank read as crumpled foil).
