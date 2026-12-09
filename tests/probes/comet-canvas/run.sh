#!/usr/bin/env bash
# Comet's map as a canvas, timed in Herdr's own engine: one build of the whole monitor (render), for the
# scene's busiest picture and a 300-box map with 15 circles at three zooms (fitted, the least zoom with
# names, 100%), 2,012 files fitted far out (every file a tile) and at the least zoom with names (the view
# and half a view around built, as after the view settles; and only the view, as while it zooms), and the
# dot grid with the darker edges alone over the whole window.
#   tests/probes/comet-canvas/run.sh [runs per case]    (default 5)
# Each run is a fresh engine (herdr-app check in a copy under $TMPDIR, which check also writes its type files
# into). Prints one PROBE line per run: render = one build in render (Herdr refuses one over 50 ms),
# parts_min = the canvas alone (a move of the view within what's built), the map's parts, the circles (the
# least of N builds each), init_builds = N builds in init, index = where the parts are (for the pointer, once
# a layout), layout = laying the picture out for the canvas, parse = JSON.parse of the picture.
# Window: COMET_PROBE_WIN (default 2000x1250); cases: COMET_PROBE_CASES.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-5}
win=${COMET_PROBE_WIN:-2000x1250}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-canvas-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-canvas-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  const busiest = JSON.parse(readFileSync("'"$repo"'/tests/mod/pictures/scene-busiest.json", "utf8"));
  writeFileSync("'"$work"'/pics.js", "export const PICS = " + JSON.stringify({ busiest, big: big(), f2000: big({ folders: 80, per: 25 }) }) + ";\n");
'
for c in ${COMET_PROBE_CASES:-grid busiest:fit busiest:names busiest:1 big:fit big:names big:1 f2000:fit f2000:names f2000:names:view f2000:1}; do
  printf 'export const CASE = "%s", N = 5, WIN_W = %s, WIN_H = %s;\n' "$c" "${win%x*}" "${win#*x}" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
    if [ -z "$line" ]; then
      if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE $c interrupted (over the 50 ms render budget)"
      else line="PROBE $c FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
    fi
    echo "$line"
  done
done
