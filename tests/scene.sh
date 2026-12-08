#!/usr/bin/env bash
# Records the mockup's scene with comet's watcher (no sudo: the watcher's
# launchd jobs must be installed, watch/mac/README.md), for phase 1's replay
# tests:
#   tests/scene.sh OUT_DIR          (RIFT_SRC: a rift checkout, default ~/Repos/rift)
#
# In a temp copy of rift, two shells stand in for two Herdr terminals of the
# space "rift":
#   - kiro's: a program named kiro (tests/kiro.rs) appends to src/err.rs, then
#     its bash runs git status, a cargo test from clean (many rustcs), and,
#     while that runs, cat of a fake secret (fakehome/.ssh/id_ed25519);
#   - the owner's: nvim edits src/main.rs.
# Both watchers record: the main one (events.pipe) and exact changes
# (close.pipe), each into its own raw file in a private folder; the want files
# are renewed every 15 s, then removed. OUT_DIR gets the raw recordings, and
# scene.json: the shells' pids, the folders, the fake secret and the times.
# Clean them with comet-scrub (core/src/scrub.rs:
#   cargo run --release --manifest-path core/Cargo.toml --bin comet-scrub -- RAW OUT --pid PID ...)
# before anything goes into the repo: the raw files hold every program's
# activity on this machine.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=${1:?usage: scene.sh OUT_DIR}
mkdir -p -m 700 "$out"
out=$(cd "$out" && pwd -P)
src=${RIFT_SRC:-$HOME/Repos/rift}
d=/var/run/comet
[ -p "$d/events.pipe" ] && [ -p "$d/close.pipe" ] && [ -d "$d/user" ] || { echo "scene: the watcher's jobs aren't installed (watch/mac/README.md)" >&2; exit 1; }

scene=$(mktemp -d "${TMPDIR:-/tmp}/comet-scene.XXXXXX")
scene=$(cd "$scene" && pwd -P)
git clone -q "$src" "$scene/rift"
mkdir -p "$scene/bin" "$scene/fakehome/.ssh"
printf 'not a real key\n' > "$scene/fakehome/.ssh/id_ed25519"
rustc -O -o "$scene/bin/kiro" "$here/kiro.rs"
(cd "$scene/rift" && cargo fetch -q)

now_ms() { python3 -c 'import time; print(int(time.time() * 1000))'; }
cat "$d/events.pipe" > "$out/raw-events.jsonl" & r1=$!
cat "$d/close.pipe" > "$out/raw-close.jsonl" & r2=$!
renew() { while :; do sleep 15; touch "$d/user/want" "$d/user/want-close" 2> /dev/null || true; done; }
cleanup() { rm -f "$d/user/want" "$d/user/want-close"; kill "$r1" "$r2" "${rn:-}" 2> /dev/null || true; }
trap cleanup EXIT
touch "$d/user/want" "$d/user/want-close"
renew & rn=$!
for i in $(seq 1 50); do [ -s "$out/raw-events.jsonl" ] && [ -s "$out/raw-close.jsonl" ] && break; sleep 0.2; done
sleep 1
t0=$(now_ms)

# The two terminals' shells, started straight from here (their pids are the
# roots of the two families; each runs more than one command, so bash forks
# for them instead of becoming the first).
cd "$scene/rift"
/bin/bash -c 'sleep 2; nvim --clean -i NONE --headless -c "normal! Go// the owner was here" -c wq src/main.rs; sleep 1' &
owner=$!
SECRET="$scene/fakehome/.ssh/id_ed25519" KIRO="$scene/bin/kiro" GIT_CONFIG_NOSYSTEM=1 /bin/bash -c '
  "$KIRO" src/err.rs "git status --short > /dev/null; cargo test -q > /dev/null 2>&1 & sleep 6; cat \"$SECRET\" > /dev/null; wait"
  true' &
kiro=$!
wait "$owner" "$kiro" || true
t1=$(now_ms)
sleep 2
cleanup
trap - EXIT
wait 2> /dev/null || true

python3 - "$out/scene.json" <<EOF
import json, sys
json.dump({"space": {"name": "rift", "folder": "$scene/rift"}, "secret": "$scene/fakehome/.ssh/id_ed25519",
           "terminals": [{"role": "kiro", "agent": "kiro", "shell_pid": $kiro}, {"role": "owner", "agent": None, "shell_pid": $owner}],
           "started_ms": $t0, "ended_ms": $t1}, open(sys.argv[1], "w"), indent=2)
EOF
rm -rf "$scene"
echo "$out: raw-events.jsonl ($(wc -l < "$out/raw-events.jsonl" | tr -d ' ') lines), raw-close.jsonl ($(wc -l < "$out/raw-close.jsonl" | tr -d ' ') lines), scene.json"
