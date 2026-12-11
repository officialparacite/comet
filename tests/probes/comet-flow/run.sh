#!/usr/bin/env bash
# Comet's flow in tree mode (round 2, part F2), timed in Herdr's own engine: probe.js draws the flow as the monitor's
# Tails and Circles parts do, on the mac-scene's busiest second ("busiest") and on 40 cables with every ripple at once 12
# levels deep, Glow on ("many"), gliding and still, N builds each.
#   tests/probes/comet-flow/run.sh [runs]    (default 5)
# Each run is a fresh engine (herdr-app check in a copy under $TMPDIR). Prints one PROBE line per run (ms a build:
# the least and the most of N, gliding and still). Aim: under 15 ms a frame (a render over 50 ms is refused).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-5}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-flow-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-flow-probe", "place": "none" }\n' > "$work/mod.json"
for c in ${COMET_PROBE_CASES:-busiest many}; do
printf 'export const CASE = "%s";\nexport const BUSY = %s;\n' "$c" "$(cat "$repo/tests/mod/pictures/scene-busiest.json")" > "$work/case.js"
for ((i = 1; i <= runs; i++)); do
  out=$(herdr-app check "$work" 2>&1 || true)
  line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
  if [ -z "$line" ]; then
    if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE flow interrupted (over the 50 ms render budget)"
    else line="PROBE flow FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
  fi
  echo "$line"
done
done
