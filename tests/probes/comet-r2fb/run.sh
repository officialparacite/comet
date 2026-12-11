#!/usr/bin/env bash
# Part R2F-b's parts timed in Herdr's own engine (probe.js): a busy row's hover list open and scrolled ("pocket"), and a
# resize's painted frames ("glide"), on E8's last real cargo picture (tests/fixtures/answers/mac-scene.json).
#   tests/probes/comet-r2fb/run.sh [runs per case]    (default 3)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-r2fb-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-r2fb-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  const s = JSON.parse(readFileSync("'"$repo"'/tests/fixtures/answers/mac-scene.json", "utf8")), p = { ...s[s.length - 1], comet: 1, kind: "picture" };
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(JSON.stringify(p)) + ";\n");
'
for c in ${COMET_PROBE_CASES:-pocket glide}; do
  printf 'export const CASE = "%s", N = 3;\n' "$c" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE .*' | head -1 || true)
    if [ -z "$line" ]; then
      if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE $c interrupted (over the 50 ms render budget)"
      else line="PROBE $c FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
    fi
    echo "$line"
  done
done
