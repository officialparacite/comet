#!/usr/bin/env bash
# Part R2F-e, item 8: what the tree map render's Herdr reads (B2-Y: 42 shared values and the window) cost a render, in
# Herdr's own engine (probe.js). Cases: reads (the reads alone: the map's mix, 42 distinct keys, a local Map), build-real
# and build-cached (L2's list screen at about 2,000 rows, its own reads asking Herdr or answered from a copy). One PROBE
# line per case and run. Take the numbers when the load (uptime) is low and say it beside them.
#   tests/probes/comet-r2fe/run.sh [runs per case] [WxH]    (default 5, 1400x800: a laptop's medium comet)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-5}
size=${2:-1400x800}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-r2fe-probe.XXXXXX")
trap '[ -n "${KEEP:-}" ] || rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
# (The mod's files ask hz.js, which asks Herdr: counted, and in "cached" mode answered from init's copy.)
perl -pi -e 's#from "herdr";#from "./hz.js";#' "$work"/*.js
cp "$here/probe.js" "$work/main.js"
cp "$here/hz.js" "$work/hz.js"
printf '{ "name": "comet-r2fe-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(JSON.stringify(big({ folders: 80, per: 25 }))) + ";\n");
'
W=${size%x*}; H=${size#*x}
for c in ${COMET_PROBE_CASES:-reads build-real build-cached}; do
  mode=real; [ "$c" = build-cached ] && mode=cached
  printf 'export const CASE = "%s", MODE = "%s", N = 3, W = %s, H = %s;\n' "$c" "$mode" "$W" "$H" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
    [ -n "$line" ] || line="PROBE $c FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"
    echo "$line"
  done
done
