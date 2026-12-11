#!/usr/bin/env bash
# Comet's travelling comets and bursts in tree mode (part FXJ), timed in Herdr's own engine: probe.js steps and draws
# the flow at its busiest with travel (36 comets flying with their trails, 4 fan bursts of 8 folders each in flight with
# their small comets' dotted trails, the first flights' ripples and sparks, 2 jumps' lines, Glow on) as the monitor's
# frame does (a step, the Tails and Circles parts), N frames a render.
#   tests/probes/comet-fxj/run.sh [runs]    (default 5)
# Each run is a fresh engine (herdr-app check in a copy under $TMPDIR). Prints one PROBE line per run (ms a build:
# the least and the most of N frames). Aim: under 15 ms a frame.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-5}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-fxj-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-fxj-probe", "place": "none" }\n' > "$work/mod.json"
for ((i = 1; i <= runs; i++)); do
  out=$(herdr-app check "$work" 2>&1 || true)
  line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
  if [ -z "$line" ]; then
    if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE travel interrupted (over the 50 ms render budget)"
    else line="PROBE travel FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
  fi
  echo "$line"
done
