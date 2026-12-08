#!/usr/bin/env bash
# Comet, phase 0: times main.js's cases in Herdr's own engine.
#   tests/probes/render/run.sh [runs per case]      (default 5)
# Each case runs in a copy of this folder under $TMPDIR (herdr-app check writes
# its type files there), once per run, each run a fresh engine. Prints one
# line per run: the case and what main.js measured (ms per build, N builds).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
runs=${1:-5}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-render-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$here/main.js" "$here/mod.json" "$work/"
for c in parse:5 layout:5 divs:2 arcs:1 dash:3 boxes:3 circles:3 init:5; do
  name=${c%%:*} n=${c##*:}
  printf 'export const CASE = "%s", N = %s;\n' "$name" "$n" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {[^}]*}' | head -1 || true)
    if [ -z "$line" ]; then
      if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE $name interrupted (over the 50 ms render budget)"
      else line="PROBE $name FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
    fi
    echo "$line"
  done
done
