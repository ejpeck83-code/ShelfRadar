#!/bin/sh
# The hero-scene acceptance set at 1280x720 and 375x667: sh tools/acceptance.sh [outdir]
cd "$(dirname "$0")/.." || exit 1
OUT=${1:-shots/acceptance}
SET='loco_macro=hud=0&cam=72,7,-19,58,3.5,-2,30
station_close=hud=0&cam=110,11,-14,99,9.5,18,40
pine_close=hud=0&cam=52,17,-54,42,15,-27,38
hero_full=hud=0&cam=40,46,-118,82,8,20,34
hero_ingame=t=0
people_close=hud=0&cam=84,7.5,-6,82,5.5,10,36
tree_close=hud=0&cam=5056,34,-62,5088,34,8,40
town=hud=0&cam=4880,24,-30,4905,12,60,44'
for size in 1280x720 375x667; do
  w=${size%x*}; h=${size#*x}
  node tools/shots.mjs $(echo "$SET" | sed "s/^\([a-z_]*\)=/\1_$size=/") --w $w --h $h --out "$OUT" 2>&1 | grep -v "GPU stall"
done
