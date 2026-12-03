#!/usr/bin/env bash
# The checklist: the rules every build passes before it's published (a console maker's certification
# list, for a diorama). Runs against dist/ as built; prints each rule and exits 1 if any is broken.
#   tools/theatre_checklist.sh          the four rules (about 15 minutes)
#   tools/theatre_checklist.sh quick    rules 1 and 2 only
# 1 contact     every piece standing on a deck or the stage floor touches it (tools/theatre_contact.mjs)
# 2 taps        every tap target answers, at a laptop's size (tools/theatre_taps.mjs)
# 3 ride        a whole bedtime ride plays with no page errors (tools/theatre_soak.mjs)
# 4 sight lines no more cut bottoms showing than the last published build, at a laptop's and a phone's
#               size (tools/theatre_sightlines.mjs: exposed px summed over its worst pieces, against
#               tools/sightlines_baseline.txt, 5% slack; the audit draws at half size and misses the
#               floor's thinnest strip, so it never reads zero). After a build that lowers it:
#               tools/theatre_checklist.sh rebase
set -u
cd "$(dirname "$0")/.."
QUICK=${1:-}
BASE=tools/sightlines_baseline.txt
broken=()

echo "== 1 contact: every standing piece touches its floor"
out=$(node tools/theatre_contact.mjs 2>&1); code=$?
echo "$out" | tail -n 12
[ $code -eq 0 ] || broken+=("contact")

echo "== 2 taps: every tap target answers (1280x720)"
out=$(node tools/theatre_taps.mjs --w 1280 --h 720 2>&1)
miss=$(echo "$out" | grep -o '\["[^]]*","MISS"\]' || true)
n=$(echo "$out" | grep -o '"ok"\]' | wc -l)
echo "$n ok"; [ -n "$miss" ] && echo "$miss"
echo "$out" | tail -n 1
{ [ -z "$miss" ] && ! echo "$out" | grep -q 'PAGE ERRORS'; } || broken+=("taps")

if [ "$QUICK" != quick ]; then   # (rebase: everything, then saves the sight-line totals as the new baseline)
  echo "== 3 ride: a whole bedtime ride, no page errors"
  out=$(node tools/theatre_soak.mjs --ride bedtime --loops 1 2>&1)
  echo "$out" | grep 'ride lengths' ; echo "$out" | tail -n 1
  echo "$out" | grep -q 'PAGE ERRORS' && broken+=("ride")

  echo "== 4 sight lines: no worse than the last published build (1280x720, 390x844)"
  out=$(node tools/theatre_sightlines.mjs --ride bedtime --sizes 1280x720,390x844 --step 4 --shots 3 2>&1)
  totals=$(echo "$out" | awk '/^[0-9]+x[0-9]+:/{s=$1; sub(":","",s)} /^  [A-Za-z]/{for(i=1;i<=NF;i++) if($i=="px") t[s]+=$(i+1)} END{for(k in t) print k, t[k]}' | sort)
  echo "$totals"
  if [ "$QUICK" = rebase ]; then echo "$totals" > "$BASE"; echo "(baseline saved)"; fi
  echo "$out" | grep -q 'PAGE ERRORS' && broken+=("sight lines: page errors")
  while read -r size n; do
    b=$(awk -v s="$size" '$1==s{print $2}' "$BASE" 2>/dev/null)
    if [ -z "$b" ]; then echo "  $size: no baseline"; broken+=("sight lines $size"); continue; fi
    lim=$(( b * 105 / 100 ))
    if [ "$n" -gt "$lim" ]; then echo "  $size: $n px > $lim (baseline $b)"; broken+=("sight lines $size"); else echo "  $size: $n px (baseline $b)"; fi
  done <<< "$totals"
fi

if [ ${#broken[@]} -eq 0 ]; then echo "== checklist passed"; exit 0; fi
echo "== checklist BROKEN: ${broken[*]}"; exit 1
