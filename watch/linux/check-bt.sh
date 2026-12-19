#!/usr/bin/env bash
# check-bt.sh [SCRIPT.bt ...]: the no-root compile check of comet's Linux watcher scripts (by default every
# .bt file beside this script: the four scripts and their wide copies). Run it as yourself on a Linux machine
# with bpftrace; it needs no root and changes nothing outside its output folder.
#
# bpftrace runs in a user and mount namespace (unshare -rm): euid 0 there passes bpftrace's root check, the
# kernel's BTF (/sys/kernel/btf/vmlinux) is readable to anyone, and TOOLS/faketracefs, bound over
# /sys/kernel/tracing inside the namespace, with TOOLS/traceable.txt stands for tracefs's list of the
# functions that can be traced, which only root may read. Loading still fails there, so two kernel features read
# as missing: path() ("BPF_FUNC_d_path not available") and range loops ("Missing required kernel feature: loop").
# So each script is checked twice:
#   1. as written, with --mode codegen: the parser, the macros and the type checker run (every warning comes
#      from them), then it stops at those two features;
#   2. a copy with path() made str() of the last name and the range loop made a loop over a one-entry map
#      (never to be run): its code generation runs too (LLVM's BPF code, the stack's size, the link).
# A script passes when step 1 has 0 warnings and no error but those two, and step 2 exits 0 with 0 warnings.
# The kernel's verifier runs only as root: the install paste dry-runs each script before installing it.
#
#   CHECK_BT_TOOLS     the folder with faketracefs and traceable.txt (default ~/ramtest/comet-probe/tools)
#   CHECK_BT_BPFTRACE  the bpftrace to check with (default /usr/bin/bpftrace, the one that runs comet)
#   CHECK_BT_OUT       the output folder (default a new one under ${TMPDIR:-/tmp}), kept and named at the end
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tools=${CHECK_BT_TOOLS:-$HOME/ramtest/comet-probe/tools}
bt=${CHECK_BT_BPFTRACE:-/usr/bin/bpftrace}
die() {
  echo "check-bt.sh: $*" >&2
  exit 2
}
[ "$(uname -s)" = Linux ] || die "this runs on Linux (it needs the kernel's BTF and a user namespace)"
[ -x "$bt" ] || die "no bpftrace at $bt (set CHECK_BT_BPFTRACE)"
[ -d "$tools/faketracefs" ] && [ -f "$tools/traceable.txt" ] || die "no faketracefs and traceable.txt in $tools (set CHECK_BT_TOOLS)"
[ -r /sys/kernel/btf/vmlinux ] || die "/sys/kernel/btf/vmlinux can't be read: bpftrace needs the kernel's BTF"
if [ $# = 0 ]; then
  set -- "$here"/*.bt
fi
out=${CHECK_BT_OUT:-}
if [ -z "$out" ]; then
  out=$(mktemp -d "${TMPDIR:-/tmp}/check-bt.XXXXXXXX")
else
  mkdir -p "$out"
fi
out=$(cd "$out" && pwd)

# The copy of step 2, on stdout; fails on a path() form it doesn't know.
variant() {
  local s n_for
  s=$(sed -e 's/path(args\.file->f_path)/str(args.file->f_path.dentry->d_name.name)/g' \
    -e 's/path(args\.path)/str(args.path->dentry->d_name.name)/g' "$1")
  if printf '%s\n' "$s" | grep -v '^[[:space:]]*//' | grep -q '[^a-z_]path('; then
    echo "check-bt.sh: $1 has a path() this check can't replace" >&2
    return 1
  fi
  # shellcheck disable=SC2016 # the $ is bpftrace's, not the shell's
  n_for=$(printf '%s\n' "$s" | grep -c 'for (\$i : 0\.\.64) {' || true)
  if [ "$n_for" != 0 ]; then
    s=$(printf '%s\n' "$s" | sed -e 's/for (\$i : 0\.\.64) {/for ($cbkv : @cbv) {/' \
      -e '/^macro walk(/!s/\([^a-z_]\)walk(/\1walk(@cbv, /g' \
      -e 's/^macro walk(vm, de) {$/macro walk(@cbv, vm, de) {/' \
      -e 's/^begin {$/begin {\
  @cbv[0] = 0;/')
  fi
  printf '%s\n' "$s"
}

# bpftrace --mode codegen of FILE inside the namespace; its output into OUT, its exit code on stdout.
codegen() {
  local rc=0
  # shellcheck disable=SC2016 # the inner sh expands its own arguments
  unshare -rm sh -c 'mount --bind "$1/faketracefs" /sys/kernel/tracing && exec "$2" --traceable-functions "$1/traceable.txt" --mode codegen "$3" 1000' \
    sh "$tools" "$bt" "$1" > "$2" 2>&1 || rc=$?
  echo "$rc"
}

ns_errors='BPF_FUNC_d_path not available|Missing required kernel feature: loop'
fail=0
echo "check-bt.sh: $("$bt" --version 2>&1 | head -n 1), kernel $(uname -r), outputs in $out"
for f; do
  name=${f##*/}
  [ -f "$f" ] || { echo "== $name: isn't there"; fail=1; continue; }
  o1=$out/$name.types.out o2=$out/$name.code.out v=$out/$name.copy.bt
  rc1=$(codegen "$f" "$o1")
  w1=$(grep -c 'WARNING' "$o1" || true)
  other=$(grep -E 'ERROR|error:' "$o1" | grep -v -E "$ns_errors" | grep -v 'ERROR: expanded from' || true)
  nd=$(grep -c 'BPF_FUNC_d_path not available' "$o1" || true)
  nl=$(grep -c 'Missing required kernel feature: loop' "$o1" || true)
  if variant "$f" > "$v"; then
    rc2=$(codegen "$v" "$o2")
    w2=$(grep -c 'WARNING' "$o2" || true)
  else
    rc2=copy w2=-
  fi
  verdict=pass
  if [ "$w1" != 0 ] || [ -n "$other" ] || [ "$rc2" != 0 ] || [ "$w2" != 0 ]; then
    verdict=FAIL
    fail=1
  fi
  # As written: a clean script stops only at the namespace's two features (exit 1), or builds (exit 0).
  case $rc1 in 0 | 1) ;; *) verdict=FAIL fail=1 ;; esac
  echo "== $name: $verdict (as written: exit $rc1, $w1 warnings, namespace errors d_path $nd loop $nl; copy: exit $rc2, $w2 warnings)"
  if [ -n "$other" ]; then
    printf '%s\n' "$other" | sed "s|$out/||g" | head -c "${CHECK_BT_MAX:-1500}"
    echo
  fi
  if [ "$w1" != 0 ]; then grep -A2 'WARNING' "$o1" | sed "s|$out/||g" | head -c "${CHECK_BT_MAX:-1500}"; echo; fi
  if [ "$rc2" != 0 ] && [ -f "$o2" ]; then grep -E 'ERROR|error:|WARNING' "$o2" | sed "s|$out/||g" | head -c "${CHECK_BT_MAX:-1500}"; echo; fi
done
if [ "$fail" = 0 ]; then
  echo "check-bt.sh: all $# pass"
else
  echo "check-bt.sh: FAILED (outputs in $out)"
fi
exit "$fail"
