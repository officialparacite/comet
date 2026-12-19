#!/usr/bin/env bash
# run-sim.sh [GROUP...]: makes both pastes with make-paste.sh, turns them and the launcher into their sim copies
# (make-sim.py), and runs sim-driver.py over them, here: runs/NAME per scenario (kept for reading; the next run
# replaces them). Linux only (GNU stat, setsid, mkfifo, coreutils' timeout). As you, never as root: nothing
# outside this folder is touched. GROUP: normal uid cgroup dry pacman system units folders fuse locale remove
# launcher (default all).
set -euo pipefail
sim=$(cd "$(dirname "$0")" && pwd)
linux=$(cd "$sim/../.." && pwd)
[ "$(uname -s)" = Linux ] || { echo "run-sim.sh: this runs on Linux" >&2; exit 2; }
"$linux/make-paste.sh" install > "$sim/install.txt"
"$linux/make-paste.sh" remove > "$sim/remove.txt"
python3 "$sim/make-sim.py" "$sim/install.txt" "$sim/remove.txt" "$linux/comet-watch.in" "$sim"
exec python3 "$sim/sim-driver.py" "$linux" "$@"
