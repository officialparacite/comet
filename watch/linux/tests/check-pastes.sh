#!/usr/bin/env bash
# check-pastes.sh: the checks of comet's Linux pastes that need no root and no Linux (the Mac runs them too):
#   - README.md states each paste's sha256, size in bytes and lines as make-paste.sh prints it now;
#   - root's script in each paste passes shellcheck -s sh, dash -n and bash --posix -n, and the whole paste
#     passes shellcheck -s bash and bash -n (each only when that program is there; what was skipped is said);
#   - make-paste.sh, make-wide.sh and check-bt.sh pass shellcheck, the launcher shellcheck -s sh and dash -n;
#   - both root scripts and the launcher set LC_ALL=C right after PATH=/usr/bin;
#   - the wide copies are current, and the scripts match CONTRACT.md (tests/check-format.py).
# shellcheck disable=SC2015 # "A && ok || bad": ok only echoes, so bad runs only when A fails
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/check-pastes.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
fail=0 n=0
ok() { n=$((n + 1)); echo "ok   $*"; }
bad() { n=$((n + 1)); fail=1; echo "FAIL $*"; }
sum() { if command -v sha256sum > /dev/null; then sha256sum | cut -d' ' -f1; else shasum -a 256 | cut -d' ' -f1; fi; }
have() { command -v "$1" > /dev/null; }

for which in install remove; do
  "$here/make-paste.sh" "$which" > "$tmp/$which.txt"
  h=$(sum < "$tmp/$which.txt")
  bytes=$(wc -c < "$tmp/$which.txt" | tr -d ' ')
  lines=$(awk 'END { print NR }' "$tmp/$which.txt")
  label=Install
  [ "$which" = install ] || label=Removal
  commas=$(python3 -c 'import sys; print(f"{int(sys.argv[1]):,}")' "$bytes")
  lc=$(python3 -c 'import sys; print(f"{int(sys.argv[1]):,}")' "$lines")
  if grep -qx "$label paste: $commas bytes, $lc lines, no newline at its end." "$here/README.md"; then
    ok "README states the $which paste's size ($commas bytes, $lc lines)"
  else
    bad "README doesn't state the $which paste as $commas bytes, $lc lines"
  fi
  if grep -A2 "^$label paste:" "$here/README.md" | grep -qx "sha256 \`$h\`"; then
    ok "README states the $which paste's sha256 ($h)"
  else
    bad "README's sha256 of the $which paste isn't $h"
  fi
  if [ "$(tail -c 1 "$tmp/$which.txt" | od -An -c | tr -d ' ')" != '\n' ]; then ok "$which paste: no newline at its end"; else bad "$which paste ends in a newline"; fi
  python3 - "$tmp/$which.txt" "$tmp/$which-root.sh" << 'EOF'
import sys
s = open(sys.argv[1]).read()
a, b = s.index("'") + 1, s.rindex("'")
open(sys.argv[2], "w").write(s[a:b] + "\n")
EOF
  # LC_ALL=C right after PATH=/usr/bin: GNU stat's words (%F), which the checks compare, follow the locale
  first=$(awk '$0 == "PATH=/usr/bin" { getline a; getline b; print $0 " " a " " b; exit }' "$tmp/$which-root.sh")
  [ "$first" = "PATH=/usr/bin LC_ALL=C export LC_ALL" ] && ok "$which: root's script sets LC_ALL=C after PATH=/usr/bin" || bad "$which: root's script doesn't set LC_ALL=C right after PATH=/usr/bin ($first)"
  if have shellcheck; then
    shellcheck -s sh "$tmp/$which-root.sh" > "$tmp/sc.txt" 2>&1 && ok "$which: root's script passes shellcheck -s sh" || { bad "$which: shellcheck -s sh"; head -n 20 "$tmp/sc.txt"; }
    shellcheck -s bash "$tmp/$which.txt" > "$tmp/sc.txt" 2>&1 && ok "$which: the paste passes shellcheck -s bash" || { bad "$which: shellcheck -s bash"; head -n 20 "$tmp/sc.txt"; }
  else
    echo "skip shellcheck (not installed)"
  fi
  if have dash; then dash -n "$tmp/$which-root.sh" && ok "$which: dash -n" || bad "$which: dash -n"; else echo "skip dash -n (not installed)"; fi
  bash --posix -n "$tmp/$which-root.sh" && ok "$which: bash --posix -n" || bad "$which: bash --posix -n"
  bash -n "$tmp/$which.txt" && ok "$which: bash -n of the paste" || bad "$which: bash -n of the paste"
done
if have shellcheck; then
  (cd "$here" && shellcheck make-paste.sh make-wide.sh check-bt.sh tests/check-pastes.sh tests/sim/run-sim.sh tests/sim/fake-systemctl tests/sim/fake-tmpfiles tests/sim/fake-bpftrace tests/sim/fake-pacman) && ok "the tools and stand-ins pass shellcheck" || bad "shellcheck of the tools"
  shellcheck -s sh "$here/comet-watch.in" && ok "the launcher passes shellcheck -s sh" || bad "shellcheck of the launcher"
fi
if have dash; then dash -n "$here/comet-watch.in" && ok "the launcher: dash -n" || bad "the launcher: dash -n"; fi
first=$(awk '$0 == "PATH=/usr/bin" { getline a; getline b; print $0 " " a " " b; exit }' "$here/comet-watch.in")
[ "$first" = "PATH=/usr/bin LC_ALL=C export LC_ALL" ] && ok "the launcher sets LC_ALL=C after PATH=/usr/bin" || bad "the launcher doesn't set LC_ALL=C right after PATH=/usr/bin ($first)"
"$here/make-wide.sh" --check > /dev/null && ok "the wide copies are current" || bad "the wide copies aren't current"
python3 "$here/tests/check-format.py" > "$tmp/cf.txt" && ok "$(tail -n 1 "$tmp/cf.txt")" || { bad "check-format.py"; cat "$tmp/cf.txt"; }
echo "check-pastes.sh: $n checks, $([ "$fail" = 0 ] && echo "all pass" || echo "some FAIL")"
exit "$fail"
