#!/usr/bin/env bash
# Writes comet's launchd jobs for you (your uid, gid and home) into OUTDIR,
# from the .in files beside this script. Run it as yourself; then install
# what it wrote as root (watch/mac/README.md).
#   watch/mac/fill.sh OUTDIR
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=${1:?usage: fill.sh OUTDIR}
mkdir -p "$out"
uid=$(id -u) gid=$(id -g)
case $HOME in *'|'* | *'&'* | *'\'*) echo "fill.sh: your home's path has a | & or \\ in it: edit the files by hand" >&2; exit 1;; esac
for f in "$here"/*.plist.in; do
  name=$(basename "${f%.in}")
  sed -e "s|@UID@|$uid|g" -e "s|@GID@|$gid|g" -e "s|@HOME@|$HOME|g" "$f" > "$out/$name"
  /usr/bin/plutil -lint "$out/$name" > /dev/null
  echo "$out/$name"
done
