#!/usr/bin/env bash
# (LM1) The Look menu's build and a switch's redraw (the busiest scene laid out again and its map's parts built), in
# Herdr's own engine: herdr-app check in a copy under $TMPDIR, a fresh engine a run. tests/probes/comet-look/run.sh [runs]
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-look-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
mv "$work/main.js" "$work/comet-main.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-look-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(readFileSync("'"$repo"'/tests/mod/pictures/scene-busiest.json", "utf8")) + ";\n");
'
for c in menu switch; do
  printf 'export const CASE = "%s", N = 6;\n' "$c" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
    [ -n "$line" ] || line="PROBE $c FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded\|bootstrap' | grep -i 'error' | head -2 | tr '\n' ' ')"
    echo "$line"
  done
done
