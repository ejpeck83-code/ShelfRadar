#!/bin/sh
# The whole theatre art pipeline, from the source photographs to the live scene. Run from this folder.
set -e
cd "$(dirname "$0")"
mkdir -p cut layers parts out work
python3 key.py raw/02_mountains.webp cut/02_mountains.png
python3 key.py raw/03_village.webp cut/03_village.png
python3 key.py raw/04_trees.webp cut/04_trees.png --smin 0.08 --vmin 0.4 --hue 35
python3 key.py raw/05_stars.webp cut/05_stars.png
python3 key.py raw/u01_loco_body.png cut/u01_loco_body.png
python3 key.py raw/u02_wheels.png cut/u02_wheels.png
python3 key.py raw/u03_coach.png cut/u03_coach.png
python3 coach_kids.py                                    # kids in all 6 of the coach windows
python3 key.py raw/u04_conductor.png cut/u04_conductor.png
python3 key.py raw/u05_children.png cut/u05_children.png --keepholes
python3 key.py raw/u06_fg_trees.png cut/u06_fg_trees.png --keepholes
python3 key.py raw/u07_felt_drifts.png cut/u07_felt_drifts.png --keepholes
python3 softkey.py raw/u08_cotton.png cut/u08_cotton_soft.png
python3 key.py raw/u09_props.png cut/u09_props.png
python3 letter_sign.py                                   # the departure station's name board
python3 key.py work/u10_depart_station_signed.png cut/u10_depart_station.png --keepholes
python3 key.py raw/u11_houses.webp cut/u11_houses.png --keepholes
python3 key.py raw/u12_travellers.webp cut/u12_travellers.png --keepholes
python3 key.py raw/u13_depart_props.webp cut/u13_depart_props.png --keepholes
python3 key.py raw/u40_ice_strip.webp cut/u40_ice_strip.png --keepholes
python3 key.py raw/u41_lake_folk.webp cut/u41_lake_folk.png --keepholes
python3 key.py raw/u42_lake_props.webp cut/u42_lake_props.png --keepholes
python3 key.py raw/u43_hills_moon.webp cut/u43_hills_moon.png --keepholes
python3 lumakey.py raw/u51_ribbons.png cut/u51_ribbons.png         # cellophane on black: a light key
python3 key.py raw/u52_snow_hills.png cut/u52_snow_hills.png --keepholes
python3 key.py raw/u53_tundra_folk.png cut/u53_tundra_folk.png   # enclosed green pockets go too
for n in u20_treeline u21_trees u22_forest_props u23_trestle_creek u24_woodland u25_forest_props2 u30_ice_rocks_a u31_ice_rocks_b u32_peaks u33_range_tunnel u34_slope_trestle; do python3 key.py raw/$n.png cut/$n.png; done
python3 lettering.py                                     # the workshop's board and the signpost
python3 key.py raw/u60_np_houses.png cut/u60_np_houses.png
python3 key.py work/u61_workshop_signed.png cut/u61_workshop.png
python3 key.py raw/u62_elves.png cut/u62_elves.png
python3 key.py work/u63_np_props_signed.png cut/u63_np_props.png
python3 key.py raw/u64_np_tree.png cut/u64_np_tree.png
python3 split_pieces.py
python3 split_depart.py
python3 softkey_m.py raw/u30_ice_rocks_a.png cut/icicles_a.png --crop 0,490,1774,887   # cellophane icicles: a soft key
python3 softkey_m.py raw/u31_ice_rocks_b.png cut/icicles_b.png --crop 0,40,1774,430
python3 forest_cut.py        # the forest's trees, props, lettered signs, trestle, creek, woodland animals
python3 climb_cut.py         # the climb's rocks, icicles, peaks, range, flag, portal, THIN ICE sign, plunge trestle
python3 assemble.py          # the locomotive from its parts
python3 puppets.py           # the puppets, arms pinned; the felt trees
python3 travellers.py        # the departure's travellers, arms pinned
python3 elves.py             # the North Pole's elves, arms pinned
python3 prep.py              # the frame's layout (keys the signed station itself)
python3 depart.py            # the town's station (the ride's first scene)
python3 forest.py            # the forest, the creek trestle, the corkscrew over the second creek
python3 climb.py             # the climb: peaks, range, rocks, the tunnel, the flag, the plunge's trestle and gorge
python3 lake.py              # the frozen lake and the hills
python3 tundra.py            # the tundra under the northern lights
python3 key.py raw/u70_coach_interior.png cut/u70_coach_interior.png
python3 key.py raw/u71_cocoa_props.png cut/u71_cocoa_props.png
python3 softkey.py raw/u71_cocoa_props.png cut/u71_cocoa_soft.png
python3 key.py raw/u72_cocoa_folk.png cut/u72_cocoa_folk.png
python3 cocoa_cut.py         # the coach's inside, the cocoa things, the travellers sitting down (parts/cocoa.json)
python3 cupcut.py            # their cups before the conductor pours (the mugs with the cocoa taken out)
python3 key.py raw/u73_sleigh.png cut/u73_sleigh.png        # Santa's sleigh and harness (town.py splits it)
python3 key.py raw/u74_toys.png cut/u74_toys.png
python3 key.py raw/u75_santa.png cut/u75_santa.png
python3 santa_cut.py         # the toy sack, the toys, Santa standing and sitting with his arms (parts/santa.json)
python3 town.py              # the North Pole town: houses, tree, workshop, elves, the pole, Santa's sleigh, the toys
python3 ticket.py            # the ticket the show starts with (punched by a tap)
python3 kids_cut.py          # the children and the penguin crew (u80-u82)
python3 spiral.py            # the spiral climb's wide shot and the high bridge (u83)
python3 gags.py              # the gags: the snowman's hat, the owl, the mitten, the penguin (u84)
python3 export_theatre.py    # ../scene.json + ../art/
node render.mjs hero,left,right,oblique && python3 sheet.py   # the still frame, views and review sheet (optional)
