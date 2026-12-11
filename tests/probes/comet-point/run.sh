#!/usr/bin/env bash
# Pointing (part PT) timed in Herdr's own engine: a hover's change on the whole space (tests/mod/pictures.mjs
# big({folders: 80, per: 25}): 2,103 rows, gray) as the monitor makes it: point.js's linked set (cold: the layout's
# touches worked out first; warm: kept), then the parts that read the levels drawn again (the tree's rows and meters at
# the least zoom with names, at 100% and fitted (bands), both Inspectors, the flow's tails and heads), and the flow's
# two ways to ease (a frame of it drawn again, stepped; or a div per process fading natively: the extra divs). One PROBE
# line per run (ms; the least of N builds in init, one build timed in render).
#   tests/probes/comet-point/run.sh [runs]    (default 3)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
win=${COMET_PROBE_WIN:-2000x1250}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-point-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-point-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(JSON.stringify(big({ folders: 80, per: 25 }))) + ";\n");
'
printf 'export const N = 5, WIN_W = %s, WIN_H = %s;\n' "${win%x*}" "${win#*x}" > "$work/case.js"
for ((i = 1; i <= runs; i++)); do
  out=$(herdr-app check "$work" 2>&1 || true)
  line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
  if [ -z "$line" ]; then
    if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE point interrupted (over the 50 ms render budget)"
    else line="PROBE point FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
  fi
  echo "$line"
done
