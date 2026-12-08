#!/usr/bin/env bash
# Comet's workload: known file and process activity for checking a watcher.
#
#   tests/workload.sh [ROOT]
#
# Makes ROOT (default: a new folder under $TMPDIR), then runs each step below
# as one process of its own: a small sh records the step's name, its pid and
# its parent's pid in ROOT/manifest.tsv, then execs the step's command, so the
# command keeps that pid. core/tests/recordings.rs (the_workload_checks) holds
# what each step should make a watcher report (by step name, paths from ROOT)
# and checks the recording kept in tests/fixtures against it.
#
# ROOT/project stands for a space's folder; ROOT/fakehome/.ssh/id_ed25519 is a
# fake secret (never a real one); ROOT/outside is outside the project. It
# prints ROOT (its real path: on macOS $TMPDIR is under /private/var) and
# leaves it there for the check; remove it after.
set -euo pipefail

if [ $# -gt 0 ]; then mkdir -p "$1"; root=$1; else root=$(mktemp -d "${TMPDIR:-/tmp}/comet-workload.XXXXXX"); fi
root=$(cd "$root" && pwd -P)
p=$root/project man=$root/manifest.tsv
mkdir -p "$p/src" "$root/fakehome/.ssh" "$root/outside"
: > "$man"

# The names a watcher must report whole: a quote and backslashes, a newline.
odd=$'odd "quote" \\back\\slash.txt'
nl=$'line\nbreak.txt'

# Before anything is watched for: the files the steps use.
for f in a b c d old gone copyme linkme; do printf '%s\n' "$f" > "$p/src/$f.txt"; done
printf 'not a real key\n' > "$root/fakehome/.ssh/id_ed25519"
printf 'notes\n' > "$root/outside/notes.txt"
for i in 1 2 3 4 5; do printf '%s\n' "$i" > "$p/src/walk$i.txt"; done
printf 'workload\t%s\t%s\n' "$$" "$PPID" >> "$man"

# step NAME CMD [ARG...]: CMD as one process, its pid in the manifest. (STEP
# straight after `&` too, so twelve background copies share the workload as
# their parent, as rustc's copies share cargo: a function there would run in a
# subshell of its own, a parent each.)
STEP=(/bin/sh -c 'printf "%s\t%s\t%s\n" "$1" "$$" "$PPID" >> "$2"; shift 2; exec "$@"' sh)
step() { "${STEP[@]}" "$1" "$man" "${@:2}"; }

cd "$p"
step begin /usr/bin/true
step read /bin/cat src/a.txt > /dev/null
step append /bin/sh -c 'printf "more\n" >> "$0"' src/b.txt
step create /usr/bin/touch src/new.txt
step write-many /bin/dd if=/dev/zero of=src/big.bin bs=4096 count=64 2> /dev/null
step open-write /bin/sh -c ': >> "$0"' src/c.txt
step truncate /bin/sh -c ': > "$0"' src/d.txt
step rename /bin/mv src/old.txt src/renamed.txt
step delete /bin/rm src/gone.txt
step copy /bin/cp src/copyme.txt src/copied.txt
step link /bin/ln src/linkme.txt src/linked.txt
step mkdir /bin/mkdir src/newdir
step rmdir /bin/rmdir src/newdir
# An editor's save: the new text into a temp file, then a child mv over it.
step save /bin/sh -c 'printf "v2\n" > "$0.tmp" && /bin/mv "$0.tmp" "$0"' src/a.txt
# A child of the step reads the fake secret (ancestry: cat, sh, workload).
step secret /bin/sh -c '/bin/cat "$0" > /dev/null' "$root/fakehome/.ssh/id_ed25519"
step outside /bin/sh -c 'printf "x\n" >> "$0"' "$root/outside/notes.txt"
# Names that need escaping in JSON, and an argument full of backslashes and a newline.
step odd-name /usr/bin/touch "src/$odd"
step newline-name /usr/bin/touch "src/$nl"
step escapes /bin/sh -c 'printf "%s\n" "a\\b \"c\" \\d" > "$0"
: second line of the script' src/esc.txt
# One process walking through five files, a third of a second apart (a moving circle).
step walk /bin/sh -c 'for f in "$@"; do read -r x < "$f"; /bin/sleep 0.3; done' sh src/walk1.txt src/walk2.txt src/walk3.txt src/walk4.txt src/walk5.txt
# Twelve copies of one command at once.
for i in 01 02 03 04 05 06 07 08 09 10 11 12; do "${STEP[@]}" "many-$i" "$man" /bin/cat src/a.txt > /dev/null & done
wait
step end /usr/bin/true

printf '%s\n' "$root"
