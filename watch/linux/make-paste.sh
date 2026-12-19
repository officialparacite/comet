#!/usr/bin/env bash
# make-paste.sh install | remove | hashes UID GID: the pastes of comet's Linux watcher (watch/linux/README.md).
#   install  one `/usr/bin/sudo /usr/bin/sh -c '...' comet-install` whose root script carries the text of every
#            root file (the scripts, their wide copies, the launcher, the two units and the tmpfiles conf, each
#            without its whole-line comments) and writes them itself, with the owner's uid and gid from sudo
#            (SUDO_UID, SUDO_GID), then `/usr/bin/sudo -k`. Root reads no file of the owner's and needs nothing
#            from the repo, so no program of his can change what root installs while sudo waits for the password.
#   remove   the removal paste.
#   hashes   the sha256 of each file as the install paste writes it for that uid and gid, as sha256sum prints
#            them with the installed paths (what installed.sha256 holds after an install of this comet).
# Each paste is printed without a newline at its end, as `p=$(cat FILE)` keeps it, so
# `make-paste.sh install | sha256sum` is the value README.md states. That only shows the files agree: the
# value to check what you run against is the one README.md shows on GitHub, or the review's.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
scripts=(comet comet-close comet-readdir comet-stat comet-wide comet-close-wide comet-readdir-wide comet-stat-wide)
die() {
  echo "make-paste.sh: $*" >&2
  exit 1
}

# A file as root writes it: a script without its // lines, the others without their # lines, blank runs squeezed.
body() {
  case $1 in
    *.bt) grep -v '^[[:space:]]*//' "$here/$1" | cat -s ;;
    *) grep -v '^#' "$here/$1" | cat -s ;;
  esac
}

# Each file's text must survive root's script being one single-quoted word, and pasted or eval'd in bash.
lint() {
  local name=$1 text
  text=$(body "$name")
  case $text in *"'"*) die "$name has a ' (root's script is one single-quoted word)" ;; esac
  case $text in *$'\t'*) die "$name has a tab (a paste without bracketed paste would complete it)" ;; esac
  case $text in *$'\r'*) die "$name has a carriage return" ;; esac
  if [ -n "$(printf '%s' "$text" | LC_ALL=C tr -d '\n -~')" ]; then die "$name has a byte that isn't printable ASCII"; fi
  if printf '%s\n' "$text" | sed 's/\[!/[/g' | grep -q '![^=]'; then die "$name has a ! that bash's history expansion could take"; fi
  if printf '%s\n' "$text" | grep -qx 'EOF_COMET'; then die "$name has a line EOF_COMET"; fi
  case $name in
    comet-watch.in | comet-tmpfiles.conf.in) ;;
    *) case $text in *@UID@* | *@GID@*) die "$name names @UID@ or @GID@: only the launcher and the tmpfiles conf hold them" ;; esac ;;
  esac
}

files_ok() {
  [ -f "$here/comet.bt" ] || die "comet.bt isn't there"
  "$here/make-wide.sh" --check > /dev/null || die "the wide copies aren't current: run watch/linux/make-wide.sh"
  for s in "${scripts[@]}"; do
    [ -f "$here/$s.bt" ] || die "$s.bt isn't there"
    lint "$s.bt"
  done
  for f in comet-watch.in comet-watch@.path.in comet-watch@.service.in comet-tmpfiles.conf.in; do
    [ -f "$here/$f" ] || die "$f isn't there"
    lint "$f"
  done
}

install_text() {
  cat << 'EOF'
/usr/bin/sudo /usr/bin/sh -c '
set -e
cd /
PATH=/usr/bin
LC_ALL=C
export LC_ALL
umask 022
uid=${SUDO_UID:-} gid=${SUDO_GID:-}
for n in "$uid" "$gid"; do
  case $n in "" | *[!0-9]* | 0*) echo "comet: SUDO_UID and SUDO_GID name no account of yours: run this from your own account, not as root" >&2; exit 1 ;; esac
done
cg=$(/usr/bin/cat /proc/self/cgroup)
case $cg in "" | *"/user@"*) echo "comet: this shell runs under your user manager (a terminal your desktop started), whose processes could freeze or kill the root part: run it over ssh -t (Terminal.app on the Mac) or at a text console" >&2; exit 1 ;; esac
lib=/usr/local/libexec/comet units=/etc/systemd/system conf=/etc/tmpfiles.d/comet.conf run=/run/comet bt=/usr/bin/bpftrace
kinds="events close readdir stat"
scripts="comet comet-close comet-readdir comet-stat comet-wide comet-close-wide comet-readdir-wide comet-stat-wide"
at=starting t="" dry="" armed="" finished=""
end() {
  s=$?
  trap "" INT TERM HUP QUIT
  set +e
  [ -z "$dry" ] || kill -TERM "$dry" 2> /dev/null
  wait 2> /dev/null
  left=""
  if [ -z "$finished" ] && [ -n "$armed" ]; then
    echo "comet: stopping the watcher units this run started" >&2
    for k in $armed; do
      /usr/bin/systemctl disable --now "comet-watch@$k.path" > /dev/null 2>&1
      /usr/bin/systemctl stop "comet-watch@$k.service" > /dev/null 2>&1
    done
    for k in $armed; do
      case $(/usr/bin/systemctl is-enabled "comet-watch@$k.path" 2> /dev/null) in enabled*) left="$left comet-watch@$k.path(enabled)" ;; "") left="$left comet-watch@$k.path(unknown)" ;; esac
      for u in path service; do
        case $(/usr/bin/systemctl is-active "comet-watch@$k.$u" 2> /dev/null) in inactive | failed) ;; "") left="$left comet-watch@$k.$u(unknown)" ;; *) left="$left comet-watch@$k.$u" ;; esac
      done
    done
  fi
  [ -z "$t" ] || /usr/bin/rm -rf "$t"
  if [ -n "$finished" ]; then
    echo "comet: installed. comet-core starts a watcher when it wants one (its pipes: $run)"
  elif [ -n "$left" ]; then
    echo "comet: FAILED at $at (exit $s): still enabled or running, or systemd did not say:$left; run it again, or the removal paste" >&2
  elif [ -n "$armed" ]; then
    echo "comet: FAILED at $at (exit $s): the watcher units it started are stopped and disabled (systemd says so), any others are as they were; run it again" >&2
  else
    echo "comet: FAILED at $at (exit $s): this run started no watcher unit (the units of an earlier install are as they were)" >&2
  fi
  exit "$s"
}
trap end EXIT
trap "exit 1" INT TERM HUP QUIT
at="checking this computer"
for x in /usr/bin/systemctl /usr/bin/systemd-tmpfiles /usr/bin/sha256sum /usr/bin/timeout /usr/bin/stat; do
  [ -x "$x" ] || { echo "comet: $x is missing: comet on Linux needs systemd and coreutils" >&2; exit 1; }
done
[ -r /sys/kernel/btf/vmlinux ] || { echo "comet: /sys/kernel/btf/vmlinux is missing: bpftrace needs a kernel built with BTF" >&2; exit 1; }
lock=$(/usr/bin/cat /sys/kernel/security/lockdown 2> /dev/null || :)
case $lock in *"[confidentiality]"*) echo "comet: the kernel is locked down (confidentiality), which stops bpftrace" >&2; exit 1 ;; esac
if /usr/bin/grep -qs "^[[:space:]]*user_allow_other" /etc/fuse.conf; then echo "comet: /etc/fuse.conf turns on user_allow_other, which lets a program of yours mount a FUSE file system on $run/user that can hang systemd (PID 1) when it looks there: turn it off (a # at the start of that line, as root) and run this again, or keep comet off this computer while something you use needs it" >&2; exit 1; fi
if [ -x "$bt" ]; then :; elif [ -x /usr/bin/pacman ]; then
  at="checking that pacman would install bpftrace alone"
  need=$(/usr/bin/pacman -Sp --needed --noconfirm --print-format %n bpftrace)
  case $need in "" | bpftrace) ;; *) echo "comet: pacman would also install or upgrade other packages: run pacman -Syu first" >&2; exit 1 ;; esac
  at="installing bpftrace (pacman)"
  trap "" QUIT
  /usr/bin/pacman -S --needed --noconfirm --noprogressbar bpftrace
  trap "exit 1" INT TERM HUP QUIT
  [ -x "$bt" ] || { echo "comet: pacman left no $bt" >&2; exit 1; }
else
  echo "comet: there is no $bt: install bpftrace 0.27 or later with your package manager, then run this again" >&2
  exit 1
fi
echo "comet: $("$bt" --version 2> /dev/null | /usr/bin/head -n 1), kernel $(/usr/bin/uname -r)"
at="writing the files into a folder of root"
t=$(/usr/bin/mktemp -d /run/comet-install.XXXXXXXX)
put() { /usr/bin/cat > "$t/$1"; }
fill() { /usr/bin/sed -e "s/@UID@/$uid/g" -e "s/@GID@/$gid/g" > "$t/$1"; }
EOF
  for s in "${scripts[@]}"; do
    printf 'put %s.bt << "EOF_COMET"\n' "$s"
    body "$s.bt"
    printf 'EOF_COMET\n'
  done
  printf 'fill comet-watch << "EOF_COMET"\n'
  body comet-watch.in
  printf 'EOF_COMET\n'
  printf 'put comet-watch@.path << "EOF_COMET"\n'
  body comet-watch@.path.in
  printf 'EOF_COMET\n'
  printf 'put comet-watch@.service << "EOF_COMET"\n'
  body comet-watch@.service.in
  printf 'EOF_COMET\n'
  printf 'fill comet.conf << "EOF_COMET"\n'
  body comet-tmpfiles.conf.in
  printf 'EOF_COMET\n'
  cat << 'EOF'
if /usr/bin/grep -l -e @UID@ -e @GID@ "$t"/* > /dev/null; then echo "comet: a file still names @UID@ or @GID@" >&2; exit 1; fi
/usr/bin/sh -n "$t/comet-watch"
at="checking that each script loads (bpftrace --dry-run, at most 120 s each)"
for f in $scripts; do
  /usr/bin/timeout -k 5 120 "$bt" --dry-run "$t/$f.bt" "$uid" > "$t/dry-$f.txt" 2>&1 < /dev/null &
  dry=$!
  rc=0
  wait "$dry" || rc=$?
  dry=""
  w=$(/usr/bin/grep -c WARNING "$t/dry-$f.txt" || :)
  if [ "$rc" != 0 ]; then
    case $rc in 124 | 137) rc="$rc: it ran over 120 s" ;; esac
    echo "comet: $f.bt does not load (exit $rc), so nothing is installed. What bpftrace said:" >&2
    /usr/bin/grep -m 8 -e ERROR -e error "$t/dry-$f.txt" | /usr/bin/cut -c 1-300 >&2 || :
    exit 1
  fi
  echo "comet: $f.bt loads ($w warnings)"
done
at="installing the files"
/usr/bin/install -d -o root -g root -m 755 "$lib"
for d in / /usr /usr/local /usr/local/libexec "$lib"; do
  x=$(/usr/bin/stat -c "%F %u %a" -- "$d")
  case $x in "directory 0 "[0-7][0145][0145] | "directory 0 "[0-7][0-7][0145][0145]) ;; *) echo "comet: $d is not a folder only root can change ($x), and root would run comet from it: give it to root, not writable by group or others, then run this again" >&2; exit 1 ;; esac
done
for f in $scripts; do /usr/bin/install -o root -g root -m 644 "$t/$f.bt" "$lib/$f.bt"; done
/usr/bin/install -o root -g root -m 644 "$t/comet-watch" "$lib/comet-watch"
/usr/bin/install -o root -g root -m 644 "$t/comet-watch@.path" "$units/comet-watch@.path"
/usr/bin/install -o root -g root -m 644 "$t/comet-watch@.service" "$units/comet-watch@.service"
/usr/bin/install -o root -g root -m 644 "$t/comet.conf" "$conf"
set -- "$lib/comet-watch"
for f in $scripts; do set -- "$@" "$lib/$f.bt"; done
/usr/bin/sha256sum "$@" "$units/comet-watch@.path" "$units/comet-watch@.service" "$conf" > "$t/installed.sha256"
/usr/bin/install -o root -g root -m 644 "$t/installed.sha256" "$lib/installed.sha256"
at="making $run (systemd-tmpfiles)"
/usr/bin/systemd-tmpfiles --create "$conf"
x=$(/usr/bin/stat -c "%F %u %g %a" -- "$run")
[ "$x" = "directory 0 0 755" ] || { echo "comet: $run is not as it should be ($x)" >&2; exit 1; }
for k in $kinds; do
  x=$(/usr/bin/stat -c "%F %u %g %a" -- "$run/$k.pipe")
  [ "$x" = "fifo $uid $gid 600" ] || { echo "comet: $run/$k.pipe is not as it should be ($x)" >&2; exit 1; }
  x=$(/usr/bin/stat -c "%F %u %g %a" -- "$run/watch-$k.err")
  case $x in "regular file 0 0 644" | "regular empty file 0 0 644") ;; *) echo "comet: $run/watch-$k.err is not as it should be ($x)" >&2; exit 1 ;; esac
done
x=$(/usr/bin/stat -c "%F %u %g %a" -- "$run/user")
[ "$x" = "directory $uid $gid 700" ] || { echo "comet: $run/user is not as it should be ($x)" >&2; exit 1; }
at="starting the path units (systemctl)"
/usr/bin/systemctl daemon-reload
for k in $kinds; do
  armed="$armed $k"
  /usr/bin/systemctl reset-failed "comet-watch@$k.path" "comet-watch@$k.service" > /dev/null 2>&1 || :
  /usr/bin/systemctl enable --quiet "comet-watch@$k.path"
  /usr/bin/systemctl restart "comet-watch@$k.path"
  /usr/bin/systemctl try-restart "comet-watch@$k.service"
done
at="checking the units"
for k in $kinds; do
  e=$(/usr/bin/systemctl is-enabled "comet-watch@$k.path" || :)
  a=$(/usr/bin/systemctl is-active "comet-watch@$k.path" || :)
  w=$(/usr/bin/systemctl is-active "comet-watch@$k.service" || :)
  echo "comet: comet-watch@$k.path $e, $a; its watcher $w"
  [ "$e" = enabled ] && [ "$a" = active ] || { echo "comet: comet-watch@$k.path is not enabled and active" >&2; exit 1; }
done
finished=1' comet-install; /usr/bin/sudo -k
EOF
}

remove_text() {
  cat << 'EOF'
/usr/bin/sudo /usr/bin/sh -c '
set -e
cd /
PATH=/usr/bin
LC_ALL=C
export LC_ALL
umask 022
cg=$(/usr/bin/cat /proc/self/cgroup)
case $cg in "" | *"/user@"*) echo "comet: this shell runs under your user manager (a terminal your desktop started), whose processes could freeze or kill the root part: run it over ssh -t (Terminal.app on the Mac) or at a text console" >&2; exit 1 ;; esac
lib=/usr/local/libexec/comet units=/etc/systemd/system conf=/etc/tmpfiles.d/comet.conf run=/run/comet
kinds="events close readdir stat"
at=starting finished=""
end() {
  s=$?
  trap "" INT TERM HUP QUIT
  if [ -n "$finished" ]; then
    echo "comet: the watcher is removed (bpftrace stays: /usr/bin/sudo /usr/bin/pacman -R bpftrace removes it)"
  else
    echo "comet: FAILED at $at (exit $s): run it again" >&2
  fi
  exit "$s"
}
trap end EXIT
trap "exit 1" INT TERM HUP QUIT
if [ -f "$units/comet-watch@.path" ]; then
  at="disabling the path units"
  for k in $kinds; do /usr/bin/systemctl disable --quiet "comet-watch@$k.path"; done
fi
at="stopping the path units, then the watchers"
for u in path service; do
  for k in $kinds; do
    a=$(/usr/bin/systemctl show -p ActiveState --value "comet-watch@$k.$u")
    case $a in "" | inactive | failed) ;; *) /usr/bin/systemctl stop "comet-watch@$k.$u" ;; esac
  done
done
for u in path service; do
  for k in $kinds; do
    a=$(/usr/bin/systemctl show -p ActiveState --value "comet-watch@$k.$u")
    case $a in "" | inactive | failed) ;; *) echo "comet: comet-watch@$k.$u is still $a" >&2; exit 1 ;; esac
  done
done
at="removing the units"
for k in $kinds; do /usr/bin/rm -f "$units/paths.target.wants/comet-watch@$k.path"; done
/usr/bin/rm -f "$units/comet-watch@.path" "$units/comet-watch@.service"
/usr/bin/systemctl daemon-reload
/usr/bin/systemctl reset-failed "comet-watch@*" > /dev/null 2>&1 || :
at="removing $conf and $run"
/usr/bin/rm -f "$conf"
/usr/bin/rm -rf "$run"
at="removing $lib"
/usr/bin/rm -rf "$lib"
if [ -d /usr/local/libexec ]; then /usr/bin/rmdir --ignore-fail-on-non-empty /usr/local/libexec; fi
finished=1' comet-remove; /usr/bin/sudo -k
EOF
}

check_paste() {
  local out=$1 quotes word
  if printf '%s\n' "$out" | sed 's/\[!/[/g' | grep -q '![^=]'; then die "the paste has a ! that bash's history expansion could take"; fi
  quotes=$(printf '%s' "$out" | tr -cd "'" | wc -c | tr -d ' ')
  [ "$quotes" = 2 ] || die "the paste has $quotes single quotes, not 2 (root's script must be one single-quoted word)"
  case $out in *$'\t'*) die "the paste has a tab" ;; esac
  case $out in *$'\r'*) die "the paste has a carriage return" ;; esac
  # sudo passes root's script to sh as one argument, which Linux caps at 128 KiB (MAX_ARG_STRLEN)
  word=${out#*\'}
  word=${word%%\'*}
  [ "${#word}" -lt 120000 ] || die "root's script is ${#word} bytes: one argument can't pass 131072"
}

case ${1:-} in
  install)
    files_ok
    out=$(install_text)
    check_paste "$out"
    printf '%s' "$out"
    ;;
  remove)
    out=$(remove_text)
    check_paste "$out"
    printf '%s' "$out"
    ;;
  hashes)
    u=${2:-} g=${3:-}
    case $u$g in "" | *[!0-9]*) die "usage: make-paste.sh hashes UID GID" ;; esac
    files_ok
    sum() { if command -v sha256sum > /dev/null; then sha256sum | cut -d' ' -f1; else shasum -a 256 | cut -d' ' -f1; fi; }
    lib=/usr/local/libexec/comet
    printf '%s  %s\n' "$(body comet-watch.in | sed -e "s/@UID@/$u/g" -e "s/@GID@/$g/g" | sum)" "$lib/comet-watch"
    for s in "${scripts[@]}"; do printf '%s  %s\n' "$(body "$s.bt" | sum)" "$lib/$s.bt"; done
    printf '%s  %s\n' "$(body comet-watch@.path.in | sum)" /etc/systemd/system/comet-watch@.path
    printf '%s  %s\n' "$(body comet-watch@.service.in | sum)" /etc/systemd/system/comet-watch@.service
    printf '%s  %s\n' "$(body comet-tmpfiles.conf.in | sed -e "s/@UID@/$u/g" -e "s/@GID@/$g/g" | sum)" /etc/tmpfiles.d/comet.conf
    ;;
  *)
    echo "usage: make-paste.sh install | remove | hashes UID GID" >&2
    exit 2
    ;;
esac
