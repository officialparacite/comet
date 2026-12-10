#!/usr/bin/env bash
# The Inspector's comet list and its lines (part A2b), timed in Herdr's own engine: one build of each in render (Herdr
# refuses one over 50 ms; the budget is 15 ms), with nothing picked, for the families picture, the scene's busiest and
# a 300-box map with 15 circles, fitted, at 100% and far out (some heads out of view: lines to the map's edge); (U2) and
# 300 comets on that map (its 15 copied), the list at its top, scrolled 4,000 px down, and during a scroll (ten steps of
# a row).
#   tests/probes/comet-lines/run.sh [runs per case]    (default 3)
# Each run is a fresh engine (herdr-app check in a copy under $TMPDIR). The monitor's own code: main.js is copied as
# monitor.js, so its linePlan and drawLines are what's timed. One picture per case in memory (as comet-canvas does).
# Window: COMET_PROBE_WIN (default 2000x1250); cases: COMET_PROBE_CASES.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
win=${COMET_PROBE_WIN:-2000x1250}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-lines-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
mv "$work/main.js" "$work/monitor.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-lines-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  const read = n => JSON.parse(readFileSync("'"$repo"'/tests/mod/pictures/" + n + ".json", "utf8"));
  writeFileSync("'"$work"'/pics-all.json", JSON.stringify({ families: read("families"), busiest: read("scene-busiest"), big: big(), big300: big() }));
'
pics_for() { node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  const all = JSON.parse(readFileSync("'"$work"'/pics-all.json", "utf8")), name = process.argv[1];
  writeFileSync("'"$work"'/pics.js", "export const PICS = " + JSON.stringify(name in all ? { [name]: all[name] } : {}) + ";\n");
' "$1"; }
for c in ${COMET_PROBE_CASES:-families:fit families:1 families:0.3 busiest:fit busiest:1 busiest:0.3 big:fit big:1 big:0.3 big300:fit:0 big300:fit:4000 big300:fit:scroll}; do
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
