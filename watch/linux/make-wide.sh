#!/usr/bin/env bash
# make-wide.sh [--check]: writes comet-wide.bt, comet-close-wide.bt, comet-readdir-wide.bt and
# comet-stat-wide.bt beside the scripts they come from. Each is its script with the account filter off (the
# macro mine() is true for every process) and wide=1 in its header: the launcher runs it in place of its
# script while /run/comet/user/want-others is there ("others", CONTRACT.md section 6). Nothing else changes, so
# a reviewer can diff each pair: the note at the top, the macro and the header.
# --check writes nothing and fails when a wide copy isn't what this script would write.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
check=0
case ${1:-} in
  "") ;;
  --check) check=1 ;;
  *) echo "usage: make-wide.sh [--check]" >&2; exit 2 ;;
esac
die() {
  echo "make-wide.sh: $*" >&2
  exit 1
}

# The wide text of one script, on stdout.
wide() {
  local src=$1 name=$2
  [ "$(grep -c '^macro mine(u) {$' "$src")" = 1 ] || die "$name.bt must have one line 'macro mine(u) {'"
  [ "$(grep -c '^  printf("# comet [0-9]* kind=[a-z]* uid=%d wide=0 ' "$src")" = 1 ] || die "$name.bt must have one header printf with wide=0"
  printf '// %s-wide.bt: made by make-wide.sh from %s.bt, do not edit. The same script with the account\n' "$name" "$name"
  printf '// filter off (mine() is true for every process) and wide=1 in its header. The launcher runs it while\n'
  printf '// /run/comet/user/want-others is there: its pipe then carries the events of every account (CONTRACT.md 6).\n'
  awk '
    skip && /^}$/ { skip = 0; next }
    skip { next }
    /^macro mine\(u\) \{$/ { print; print "  true"; print "}"; skip = 1; n++; next }
    { print }
    END { if (n != 1 || skip) exit 1 }
  ' "$src" | sed '/^  printf("# comet [0-9]* kind=[a-z]* uid=%d wide=0 /s/ wide=0 / wide=1 /'
}

bad=0
for s in comet comet-close comet-readdir comet-stat; do
  src=$here/$s.bt dst=$here/$s-wide.bt
  [ -f "$src" ] || die "$s.bt isn't there"
  text=$(wide "$src" "$s") || die "$s.bt: its macro mine() doesn't end with a line '}'"
  if [ "$check" = 1 ]; then
    if [ -f "$dst" ] && [ "$(cat "$dst")" = "$text" ]; then
      echo "$s-wide.bt: up to date"
    else
      echo "$s-wide.bt: NOT what make-wide.sh writes (run watch/linux/make-wide.sh)" >&2
      bad=1
    fi
  else
    printf '%s\n' "$text" > "$dst"
    echo "wrote $s-wide.bt"
  fi
done
exit "$bad"
