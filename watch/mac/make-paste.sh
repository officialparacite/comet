#!/usr/bin/env bash
# Prints the install paste of watch/mac/README.md: one `sudo /bin/sh -c '...'`
# whose root script carries the text of every root job's file (the .in files
# beside this script, their comments left out) and writes them itself, with
# your uid and gid from sudo (SUDO_UID, SUDO_GID), then `sudo -k`. So root
# installs and runs nothing a program of yours could change while sudo waits
# for your password: it reads no file of yours, none of the repo's.
# README.md's paste is this script's output, printed as GitHub's copy button
# gives a block (no newline at the end), so `make-paste.sh | shasum -a 256` is
# the sha256 README states beside it (core/tests/install.rs checks both). That
# only shows the files agree: your programs can change this script and the .in
# files too. The value to check what you paste against is README's on GitHub.
#   watch/mac/make-paste.sh
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
jobs=(comet.pipes comet.watch comet.watch.close comet.watch.write comet.watch.readdir comet.watch.stat comet.stop)
die() {
  echo "make-paste.sh: $*" >&2
  exit 1
}

# A job's file as root writes it: the .in file without its comment.
body() {
  /usr/bin/awk '/<!--/ { c = 1 } !c { print } /-->/ { c = 0 }' "$here/$1.plist.in"
}

for j in "${jobs[@]}"; do
  [ -f "$here/$j.plist.in" ] || die "$j.plist.in isn't there"
  text=$(body "$j")
  # Root's script is one single-quoted word, and each file ends at a line PLIST.
  case $text in *"'"*) die "$j.plist.in has a ' outside its comment" ;; esac
  case $text in *'<!--'* | *'-->'*) die "$j.plist.in has a comment that isn't one block of whole lines" ;; esac
  case $text in *@HOME@*) die "$j.plist.in names @HOME@: root's jobs know only your uid and gid" ;; esac
  if printf '%s\n' "$text" | /usr/bin/grep -qx PLIST; then die "$j.plist.in has a line PLIST"; fi
  printf '%s\n' "$text" | /usr/bin/sed -e 's/@UID@/501/g' -e 's/@GID@/20/g' | /usr/bin/plutil -lint -s - || die "$j.plist.in isn't a plist"
done

# The paste, its last line without a newline.
text() {
  cat << 'EOF'
/usr/bin/sudo /bin/sh -c '
set -e
PATH=/usr/bin:/bin:/usr/sbin:/sbin
daemons=/Library/LaunchDaemons run=/var/run/comet
watchers="comet.watch comet.watch.close comet.watch.write comet.watch.readdir comet.watch.stat"
jobs="comet.pipes $watchers comet.stop"
uid=${SUDO_UID:-} gid=${SUDO_GID:-}
for n in "$uid" "$gid"; do
  case $n in "" | *[!0-9]* | 0*) echo "comet: SUDO_UID and SUDO_GID name no account of yours: run this from your own account, not as root" >&2; exit 1 ;; esac
done
t=$(/usr/bin/mktemp -d /private/tmp/comet-jobs.XXXXXXXX)
tried= finished=
end() {
  s=$?
  if [ -z "$finished" ]; then
    for j in $tried; do /bin/launchctl bootout "system/$j" > /dev/null 2>&1 || true; done
  fi
  /bin/rm -rf "$t"
  exit $s
}
trap end EXIT
trap "exit 1" INT TERM HUP QUIT
write() { /usr/bin/sed -e "s/@UID@/$uid/g" -e "s/@GID@/$gid/g" > "$t/$1.plist"; }
EOF
  for j in "${jobs[@]}"; do
    printf 'write %s <<"PLIST"\n' "$j"
    body "$j"
    printf 'PLIST\n'
  done
  cat << 'EOF'
for j in $jobs; do
  /usr/bin/plutil -lint -s "$t/$j.plist"
  [ "$(/usr/bin/plutil -extract Label raw -o - "$t/$j.plist")" = "$j" ] || { echo "comet: $j.plist names another job" >&2; exit 1; }
  echo "== $j, as root will run it:"
  i=0
  while a=$(/usr/bin/plutil -extract "ProgramArguments.$i" raw -o - "$t/$j.plist" 2> /dev/null); do
    echo "  $a"
    i=$((i + 1))
  done
done
for j in comet.stop comet.pipes $watchers; do /usr/bin/install -o root -g wheel -m 644 "$t/$j.plist" "$daemons/$j.plist"; done
for j in $watchers comet.stop comet.pipes; do
  if /bin/launchctl print "system/$j" > /dev/null 2>&1; then
    /bin/launchctl bootout "system/$j" || { echo "comet: launchd would not boot out $j" >&2; exit 1; }
  fi
done
up() {
  n=0
  until /bin/launchctl bootstrap system "$daemons/$1.plist"; do
    n=$((n + 1))
    [ "$n" -lt 5 ] || { echo "comet: launchd would not load $1" >&2; exit 1; }
    /bin/sleep 1
  done
}
up comet.pipes
n=0
until /bin/launchctl print system/comet.pipes | /usr/bin/grep -q "last exit code = 0$"; do
  n=$((n + 1))
  [ "$n" -lt 50 ] || { echo "comet: comet.pipes did not end well" >&2; exit 1; }
  /bin/sleep 0.2
done
for k in events close write readdir stat; do [ -p "$run/$k.pipe" ] || { echo "comet: $k.pipe is not there" >&2; exit 1; }; done
[ -d "$run/user" ] && [ ! -L "$run/user" ] || { echo "comet: user/ is not there" >&2; exit 1; }
removed=0 left=0
for w in "$run"/user/want*; do
  if [ -L "$w" ] || [ -f "$w" ]; then
    /bin/rm -f "$w"
    removed=$((removed + 1))
  elif [ -e "$w" ]; then
    left=$((left + 1))
  fi
done
[ "$removed" = 0 ] || echo "comet: want files left in $run/user, removed: $removed"
[ "$left" = 0 ] || echo "comet: want* in $run/user that are neither files nor links, left as they are: $left (remove them yourself: a watcher runs while its want file is there)" >&2
up comet.stop
for j in $watchers; do
  tried="$tried $j"
  up "$j"
done
finished=1
for j in $jobs; do
  /bin/launchctl print "system/$j" | /usr/bin/sed -n -e "s/^[[:space:]]\(state = .*\)/$j: \1/p" -e "s/^[[:space:]]\(last exit code = .*\)/$j: \1/p"
done'; /usr/bin/sudo -k
EOF
}
out=$(text)
printf '%s' "$out"
