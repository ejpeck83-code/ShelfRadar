#!/bin/sh
# Build the PC preview of a sketch: tools/preview/build.sh [sketch.ino] [output]
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
SKETCH=$(cd "$(dirname "${1:-$HERE/../../north-pole-express.ino}")" && pwd)/$(basename "${1:-north-pole-express.ino}")
OUT=${2:-$HERE/preview}
FONTLIB=${FONTLIB:-$HOME/Arduino/libraries/SparkFun_RGB_OLED_64x64_Arduino_Library/src}
python3 "$HERE/protos.py" "$SKETCH" > "$HERE/protos.h"
g++ -std=c++17 -O2 -g -Wall -Wextra -Wno-unused-parameter -Wno-unused-function -Wno-unused-variable \
    ${EXTRA_FLAGS} -I"$HERE/stubs" -I"$(dirname "$SKETCH")" -I"$FONTLIB" \
    -DSKETCH_FILE="\"$SKETCH\"" -x c++ "$HERE/main.cpp" -o "$OUT"
echo "built $OUT"
