# Crafted World reset: progress log

Project: `north-pole-express/crafted/` (symlinked as `scratchpad/crafted`). WebGL (Three.js r160) build of
North Pole Express in a handmade night-diorama look. The ESP32 sketch next to it is untouched (device build).

Resume rule: read this file, then continue from the first unchecked box. Keep notes short.

## Decisions
- Tech: Three.js 0.160.0 (exact), bundled with esbuild 0.21.5 into one self-contained `dist/index.html`.
  Why: the 64x64 voxel ray-marcher can't do materials, lights, shadows or depth of field; the user lifted
  the constraint and the device is undecided. WebGL runs on phone / tablet / Pi-class targets.
- Units: 1 world unit = 1 cm of the physical diorama. x = journey (same r as the sketch), y up, z = lateral.
  Rail height = (gradeAt(r) - 50) * 0.6 cm. Same route, acts, speeds and story beats as the sketch.
- Materials are procedural canvas textures (no downloaded assets). Texel density fixed per material (cm tiles).
- Post: own pipeline (scene -> DOF gather with depth -> UnrealBloom -> grade/ACES/sRGB -> FXAA).
- Lights: moon (directional, shadows), headlamp (spot, shadows), a pool of 8 point lights assigned to the
  nearest "practicals" (lamps, windows, lanterns, coach interiors); pool[0] casts shadows.
- Screenshots: `node tools/shots.mjs` (Playwright + SwiftShader), URL hooks `?r=&shot=&still=1&seed=&q=`.
- Music: the tune from ../tune.h (Polar Express, personal build) played as a music box via WebAudio.

## Steps
- [x] Phase 1 audit (sketch: 3256 lines, voxel ray march 64x64, title -> station wait -> autonomous ride,
      director shots chase/cab/nose/side/aerial/rear/pace/finale, BOOT cycles director/cab/chase/nose,
      acts station/forest/climb/crest/plunge/ice/tundra/city, buzzer music + SFX)
- [x] Phase 2 art system: textures.js, materials.js, kit.js, docs/ART_SYSTEM.md
- [x] Phase 3 hero scene: station + train + characters + backdrop + lights + snow + steam + post, playable
      (title on the hero shot, Space/tap boards, C camera, W whistle), screenshots  [ ] publish artifact
- [x] Phase 4 propagate (first pass, all acts render, sweep clean): forest + creek trestles, climb terraces, crest, plunge, ice lake skid, tundra aurora,
      North Pole city + great tree + arrival station; director per act
- [x] Phase 5 polish: DOF per shot, foreground layer, contact shadows, cotton batting, steam clusters, aurora, finale
- [x] Phase 6 validate: simtest (timeline), sweep (no errors), play.mjs (board/camera at phone size), perf numbers
- [x] Phase 7 red team pass + fixes (see log)
- [x] Deliver: screenshots (shots/final/jpg), zip, README + docs. [ ] artifact publish (needs the user's approval)

## Log
- 00:55Z hero, forest, climb terraces, crest POV, ice, tundra, arrival all render; route sweep: no errors;
  sim test matches the sketch timeline (crest 228 s, arrival 333 s). Perf: station ~2M tris/frame (q=high),
  cotton was the main cost (cut to ~180k). Tools: tools/shots.mjs, sweep.mjs, tri.mjs, simtest.mjs.
  Next: publish artifact + send shots; then polish (steam softer, aurora check, arrival framing), docs, red team.
- 01:07Z checkpoint 1 sent (hero jpg, sheet, playable html). Artifact publish was interrupted by a worker restart; retry at the end.
- 01:40Z red team fixes: finale across the line, elves by the tree, soft aurora edges, hangers only in towns and
  forest, cab leaning out of the window, ice reflections down, cotton detail. Final set rendered (13 shots).
