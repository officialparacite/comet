#!/usr/bin/env bash
# Comet's monitor with its map as a canvas (the merged redesign: probe.js builds it as main.js does), timed in
# Herdr's own engine: one build of the whole monitor (render), for the scene's busiest picture and a 300-box map
# with 15 circles at three zooms (fitted, the least zoom with names, 100%), 2,012 files fitted far out (every file a
# tile) and at the least zoom with names (the view and half a view around built, as after the view settles; and
# only the view, as while it zooms), and the dot grid with the darker edges alone over the whole window. More
# pictures (tests/probes/comet-render/run.sh runs them): t50, f1000, o100, n500, n45, inside.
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
# The pictures as a module: the scene's busiest (also "inside": src entered), phase 0's 300 boxes with 15 circles,
# and the cases the budgets are for (trails of 50, about 1,000 and 2,000 files, 100 places outside, a folder of 500
# or 45 folded folders: node_modules opened).
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  const busiest = JSON.parse(readFileSync("'"$repo"'/tests/mod/pictures/scene-busiest.json", "utf8"));
  const o100 = big();
  o100.outside = Array.from({ length: 100 }, (_, i) => ({ path: `~/.out/place_${String(i).padStart(3, "0")}`, did: "read", last: o100.at - i * 100, score: 1 + (i % 7) }));
  const pics = { busiest, big: big(), t50: big({ trail: 50 }), f1000: big({ folders: 40, per: 24 }), f2000: big({ folders: 80, per: 25 }), o100 };
  for (const k of [500, 45]) {
    const p = big();
    p.files.push({ path: "node_modules", folder: true, score: 5 });
    for (let i = 0; i < k; i++) p.files.push({ path: `node_modules/pkg${String(i).padStart(3, "0")}`, folder: true, folded: true, count: 30 + (i % 50),
      cells: Array.from({ length: 30 + (i % 50) }, (_, j) => (i * 7 + j) % 11 === 0 ? 0.8 : 0), did: "read", last: p.at - 5000, score: 3 });
    pics[`n${k}`] = p;
  }
  writeFileSync("'"$work"'/pics-all.json", JSON.stringify(pics));
'
# Each case's engine holds only its own picture, as text (probe.js parses it; R15b: a module-level object of it was
# 2,426 more objects for a collection to walk), as the monitor does: with all of them in memory a collection could
# land in the timed build (the merge's "+2.5 ms" in n500:1 and n45:1 was that: with one picture each, A1's tree and
# the merged one measured the same, 8.8-9.9 ms; A2a notes, Dec 10 2026).
pics_for() { node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  const all = JSON.parse(readFileSync("'"$work"'/pics-all.json", "utf8")), name = process.argv[1] === "inside" ? "busiest" : process.argv[1];
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(name in all ? JSON.stringify(all[name]) : "") + ";\n");
' "$1"; }
for c in ${COMET_PROBE_CASES:-grid busiest:fit busiest:names busiest:1 big:fit big:names big:1 f2000:fit f2000:names f2000:names:view f2000:1}; do
  printf 'export const CASE = "%s", N = 5, WIN_W = %s, WIN_H = %s;\n' "$c" "${win%x*}" "${win#*x}" > "$work/case.js"
  pics_for "${c%%:*}"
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
