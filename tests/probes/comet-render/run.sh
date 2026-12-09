#!/usr/bin/env bash
# Comet's monitor, timed in Herdr's own engine, for the cases the budgets are for: the scene's busiest picture
# (and "inside": src entered, with the path, the strip "elsewhere" and its trails), a 300-box map with 15
# circles, trails of 50, about 1,000 and 2,000 files, 100 places outside, and a folder of 500 (or 45) folded
# folders; each at Fit (what a space with no view kept opens at) and at 100% (centred on the busiest circle).
# Since the redesign's merge the monitor draws its map through the canvas, so this runs the canvas's probe
# (tests/probes/comet-canvas: the whole monitor as main.js builds it) with these cases.
#   tests/probes/comet-render/run.sh [runs per case]    (default 5)
# Prints one PROBE line per run (comet-canvas/run.sh says what each number is).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cases=""
for p in busiest inside big t50 f1000 f2000 o100 n500 n45; do cases="$cases $p:fit $p:1"; done
COMET_PROBE_CASES=${COMET_PROBE_CASES:-$cases} exec "$here/../comet-canvas/run.sh" "$@"
