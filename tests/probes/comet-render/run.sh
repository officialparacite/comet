#!/usr/bin/env bash
# Comet's monitor, timed in Herdr's own engine: the build of the whole view
# for the scene's busiest picture, a 300-box map with 15 circles, and the
# cases the budgets are for: trails of 50, about 1,000 and 2,000 files, 100
# places outside, and a folder of 500 (or 45) folded folders.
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
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js" "$work/nav.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-render-probe", "place": "none" }\n' > "$work/mod.json"
# The pictures as a module: the scene's busiest, phase 0's 300 boxes with 15 circles, and the big ones.
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  const busiest = JSON.parse(readFileSync("'"$repo"'/tests/mod/pictures/scene-busiest.json", "utf8"));
  const o100 = big();
  o100.outside = Array.from({ length: 100 }, (_, i) => ({ path: `~/.out/place_${String(i).padStart(3, "0")}`, did: "read", last: o100.at - i * 100, score: 1 + (i % 7) }));
  const pics = { busiest, inside: busiest, big: big(), t50: big({ trail: 50 }), f1000: big({ folders: 40, per: 24 }), f2000: big({ folders: 80, per: 25 }), o100 };
  // A folder of many folded folders (node_modules opened with --unfold): n500 (the folder budget folds it
  // again) and n45 (60 folder boxes, the most the folder budget lets through).
  for (const k of [500, 45]) {
    const p = big();
    p.files.push({ path: "node_modules", folder: true, score: 5 });
    for (let i = 0; i < k; i++) p.files.push({ path: `node_modules/pkg${String(i).padStart(3, "0")}`, folder: true, folded: true, count: 30 + (i % 50),
      cells: Array.from({ length: 30 + (i % 50) }, (_, j) => (i * 7 + j) % 11 === 0 ? 0.8 : 0), did: "read", last: p.at - 5000, score: 3 });
    pics[`n${k}`] = p;
  }
  writeFileSync("'"$work"'/pics.js", "export const PICS = " + JSON.stringify(pics) + ";\n");
'
for c in ${COMET_PROBE_CASES:-busiest:5 inside:5 big:5 t50:5 f1000:5 f2000:5 o100:5 n500:5 n45:5}; do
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
