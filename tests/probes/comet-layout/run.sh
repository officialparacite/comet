#!/usr/bin/env bash
# (P1) A busy picture's whole layout (canvas.js lay, as the monitor's take() does) timed in Herdr's own engine, for
# 50, 250, 300 and 500 comets on big()'s 300 boxes, and 300 and 500 crowding 15 boxes ("tight"). ((GR1) "f2000": 2,000
# files in 80 folders; a case ending ":gray" or ":go" lays out with the visible set view.js makes for Dead boxes gray (the
# whole space, its dead boxes gray) or go (the touched view), made before each layout as the monitor does.)
#   tests/probes/comet-layout/run.sh [runs per case]    (default 3)
# Each run is a fresh engine (herdr-app check in a copy under $TMPDIR). Prints one PROBE line per run (probe.js says
# what's in it). CODE=<a repo copy> times that copy's mod (e.g. a `git archive` of an older commit) with this probe.
# Window: COMET_PROBE_WIN (default 2000x1250); cases: COMET_PROBE_CASES; layouts a run: COMET_PROBE_N (default 3).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
code=${CODE:-$repo}
runs=${1:-3}
win=${COMET_PROBE_WIN:-2000x1250}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-layout-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$code"/mod/mods/comet/*.js "$work/"
cp -R "$code"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-layout-probe", "place": "none" }\n' > "$work/mod.json"
# One picture per case, as text (probe.js parses it for each layout, as a new picture is).
pics_for() { node --input-type=module -e '
  import { writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  const [name, n] = process.argv[1].split(":"), k = Number(n);
  // ((GR1) "f2000": 2,000 files in 80 folders, as in the canvas probe.)
  const pic = name === "tight" ? big({ circles: k, folders: 1, per: 12, top: 3 }) : name === "f2000" ? big({ circles: k, folders: 80, per: 25 }) : big({ circles: k });
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(JSON.stringify(pic)) + ";\n");
' "$1"; }
for c in ${COMET_PROBE_CASES:-big:50 big:250 big:300 big:500 tight:300 tight:500}; do
  printf 'export const CASE = "%s", N = %s, WIN_W = %s, WIN_H = %s;\n' "$c" "${COMET_PROBE_N:-3}" "${win%x*}" "${win#*x}" > "$work/case.js"
  pics_for "$c"
  for ((i = 1; i <= runs; i++)); do
    t0=$(date +%s)
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
    if [ -z "$line" ]; then
      if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE $c interrupted after $(( $(date +%s) - t0 )) s"
      else line="PROBE $c FAILED after $(( $(date +%s) - t0 )) s: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
    fi
    echo "$line"
  done
done
