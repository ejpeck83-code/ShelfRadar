#!/bin/sh
# Bake every authored model's texture atlas (assets/src/bake.py): sh tools/bake_all.sh [name ...]
# Each asset's build script must have run first (it saves assets/src/<blend>.blend).
cd "$(dirname "$0")/../assets" || exit 1
PY=${BLENDER_PY:-../../../blenv/bin/python}
LOGS=${BAKE_LOGS:-../../../bakelogs}; mkdir -p "$LOGS"
LIST='loco locomotive 2048
station station 2048
station_np station_np 2048
coach coach 2048
tender tender 1024
pine_a pine_hero_a 1024
pine_b pine_hero_b 1024
pine_lod pine_lod 512
snow_module felt_snow_module 1024 --nosubsurf
great_tree great_tree 2048
cottage_a cottage_a 1024
cottage_b cottage_b 1024
cottage_c cottage_c 1024
townhouse_a townhouse_a 1024
townhouse_b townhouse_b 1024
people people 1024'
echo "$LIST" | while read blend name size flag; do
  if [ $# -gt 0 ] && ! echo " $* " | grep -q " $name "; then continue; fi
  [ -f "src/$blend.blend" ] || { echo "skip $name (no src/$blend.blend)"; continue; }
  t0=$(date +%s)
  $PY src/bake.py $blend $name $size $flag > "$LOGS/bake_$name.log" 2>&1 && echo "baked $name ${size}px $(( $(date +%s) - t0 ))s" || { echo "FAILED $name"; tail -5 "$LOGS/bake_$name.log"; }
done
