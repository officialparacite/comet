#!/usr/bin/env bash
# Comet's monitor, timed in Herdr's own engine: the build of the whole view
# for the scene's busiest picture and for a 300-box map with 15 circles.
#   tests/probes/comet-render/run.sh [runs per case]    (default 5)
# Each run is a fresh engine (herdr-app check in a copy under $TMPDIR, which
# check also writes its type files into). Prints one PROBE line per run:
# render = one build in render (Herdr refuses one over 50 ms), init_builds =
# N builds in init, layout = laying the picture out (done when it arrives),
# parse = JSON.parse of the picture as comet-core prints it.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-5}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-render-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-render-probe", "place": "none" }\n' > "$work/mod.json"
# The pictures as a module: the scene's busiest, and phase 0's 300 boxes with 15 circles.
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  const busiest = JSON.parse(readFileSync("'"$repo"'/tests/mod/pictures/scene-busiest.json", "utf8"));
  writeFileSync("'"$work"'/pics.js", "export const PICS = " + JSON.stringify({ busiest, big: big() }) + ";\n");
'
for c in busiest:5 big:5; do
  name=${c%%:*} n=${c##*:}
  printf 'export const CASE = "%s", N = %s;\n' "$name" "$n" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
    if [ -z "$line" ]; then
      if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE $name interrupted (over the 50 ms render budget)"
      else line="PROBE $name FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
    fi
    echo "$line"
  done
done
