#!/usr/bin/env bash
# Installs comet's engine for you on Linux, no sudo: the release build copied
# to ~/.local/libexec/comet/comet-core, the link ~/.local/bin/comet-core to
# that copy (the mod and RAM run the link), and the systemd user service
# ~/.config/systemd/user/comet.service (comet.service.in), which runs the
# copy's `serve` as you from login on and starts it again if it dies. Then it
# enables and (re)starts the service and says whether it runs.
#   watch/linux/install-engine.sh            install, or again after a build or a change
#   watch/linux/install-engine.sh --remove   stop it, remove the service, the copy, the link,
#                                            ~/.local/state/comet and a self-test's folder a
#                                            stopped doctor left (your settings stay)
# Build first: (cd core && cargo build --release). Run it again after each
# build: the service runs the copy, not the build. The watcher's root side is
# a separate paste of its own (watch/linux/README.md); the engine runs without
# it and waits for its pipes.
# Tests: COMET_BUILD names the build to install, COMET_SYSTEMCTL a fake
# systemctl (`systemctl --user` is what it runs).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
build=${COMET_BUILD:-$(cd "$here/../.." && pwd)/core/target/release/comet-core}
systemctl=${COMET_SYSTEMCTL:-/usr/bin/systemctl}
libexec=$HOME/.local/libexec/comet
copy=$libexec/comet-core
link=$HOME/.local/bin/comet-core
units=$HOME/.config/systemd/user
unit=$units/comet.service
state=$HOME/.local/state/comet
uid=$(/usr/bin/id -u)

say() { echo "install-engine.sh: $*" >&2; }
user() { "$systemctl" --user "$@"; }

# The service's MainPID (0 or empty when it isn't running).
main_pid() { user show -p MainPID --value comet.service 2> /dev/null || true; }
# `ActiveState=..., SubState=..., Result=..., NRestarts=...` on one line.
unit_state() {
  user show -p ActiveState -p SubState -p Result -p NRestarts -p ExecMainStatus comet.service 2> /dev/null |
    /usr/bin/paste -sd ';' - | /usr/bin/sed 's/;/, /g'
}
# The pid of the serve answering on the socket (empty when none answers).
sock_pid() {
  [ -S "$state/sock" ] && [ -x "$copy" ] || return 0
  "$copy" status 2> /dev/null | /usr/bin/sed -n 's/.*"pid":\([0-9][0-9]*\).*/\1/p' | /usr/bin/head -n 1
}

# A serve that still answers on the socket (one you started by hand): TERM;
# it removes its want files and socket.
stop_serve() {
  local pid
  pid=$(sock_pid) || true
  [ -n "$pid" ] || return 0
  kill -TERM "$pid" 2> /dev/null || return 0
  for _ in $(/usr/bin/seq 1 50); do
    if ! kill -0 "$pid" 2> /dev/null || [ ! -S "$state/sock" ]; then
      say "stopped the comet-core serve that was running (pid $pid)"
      return 0
    fi
    /usr/bin/sleep 0.1
  done
  say "comet-core serve (pid $pid) didn't stop on TERM: stop it (kill $pid), then run --remove again"
  exit 1
}

if [ "${1:-}" = --remove ]; then
  [ $# -eq 1 ] || {
    say "usage: install-engine.sh [--remove]"
    exit 1
  }
  # The service off first, so systemd doesn't start serve again.
  if [ -e "$unit" ] || [ -L "$unit" ]; then
    user disable --now comet.service > /dev/null 2>&1 || true
  fi
  stop_serve
  # A serve that still holds the state folder's lock didn't answer (stopped
  # with Ctrl-Z, or stuck): with the folder gone it would run on without its
  # socket and its lock, and another serve could start beside it.
  lock=$state/serve.lock
  if [ -f "$lock" ] && [ ! -L "$lock" ] && ! /usr/bin/flock -n -E 75 "$lock" /usr/bin/true; then
    say "a comet-core serve still runs on $state and doesn't answer (stopped with Ctrl-Z, or stuck): end it, then run --remove again"
    exit 1
  fi
  /usr/bin/rm -f "$unit"
  user daemon-reload > /dev/null 2>&1 || true
  # A unit that kept failing stays listed as failed until it's reset.
  user reset-failed comet.service > /dev/null 2>&1 || true
  if [ -d "$link" ] && [ ! -L "$link" ]; then
    say "$link is a folder: left as it is"
  else
    /usr/bin/rm -f "$link"
  fi
  /usr/bin/rm -f "$copy"
  [ ! -d "$libexec" ] || /usr/bin/rmdir "$libexec" 2> /dev/null || say "$libexec has other files: left as it is"
  /usr/bin/rm -rf "$state"
  # A doctor stopped in its self-test leaves its folder of work.
  /usr/bin/rm -rf "$HOME"/.cache/comet-selftest.*
  say "removed the service, $copy, $link and $state"
  say "left: your settings in ~/.config/comet; the watcher's root side (watch/linux/README.md's removal paste)"
  exit 0
fi
[ $# -eq 0 ] || {
  say "usage: install-engine.sh [--remove]"
  exit 1
}

if [ ! -f "$build" ] || [ ! -x "$build" ]; then
  say "no release build at $build: run (cd core && cargo build --release) first"
  exit 1
fi
if [ -e "$link" ] && [ ! -L "$link" ]; then
  say "$link is a file, not a link: move it away first"
  exit 1
fi
if ! user show-environment > /dev/null 2>&1; then
  say "systemd's user manager doesn't answer (\`systemctl --user\`): log in to a desktop or a console session, or ask for lingering (\`loginctl enable-linger\`), then run this again"
  exit 1
fi
/usr/bin/mkdir -p "$HOME/.local/bin" "$units" "$libexec"
if [ -L "$libexec" ] || [ "$(/usr/bin/stat -c %u "$libexec")" != "$uid" ]; then
  say "$libexec should be a folder of yours, not a link"
  exit 1
fi
/usr/bin/chmod 755 "$libexec"
# serve.err lives beside serve's socket, in a folder only you can open; systemd
# opens it for the service, so the folder must be there first.
/usr/bin/mkdir -p "$state"
/usr/bin/chmod 700 "$state"

# The copy and the unit, each put in place in one step: a serve running the old
# copy keeps it until the restart below.
tmp=$(/usr/bin/mktemp "$libexec/.comet-core.XXXXXX")
tmpunit=$(/usr/bin/mktemp "$units/.comet.service.XXXXXX")
trap '/usr/bin/rm -f "$tmp" "$tmpunit"' EXIT
/usr/bin/cp "$build" "$tmp"
/usr/bin/chmod 755 "$tmp"
/usr/bin/mv -f "$tmp" "$copy"
/usr/bin/ln -sfn "$copy" "$link"
/usr/bin/cp "$here/comet.service.in" "$tmpunit"
/usr/bin/chmod 644 "$tmpunit"
/usr/bin/mv -f "$tmpunit" "$unit"

user daemon-reload
user enable comet.service > /dev/null 2>&1 || {
  say "systemctl --user enable comet.service failed"
  exit 1
}
# Started, or started again so the new copy runs (a start alone leaves the old one).
user reset-failed comet.service > /dev/null 2>&1 || true
user restart comet.service || {
  say "systemctl --user restart comet.service failed: $(unit_state)"
  exit 1
}

# Running, and its serve answering on the socket with the pid systemd shows: a
# serve that ends at once (another serve on this state folder: `running`,
# exit 0; an error) ends before its socket answers, so "installed" is never
# said of a serve about to end. Then a look again a moment later.
answered=
for _ in $(/usr/bin/seq 1 100); do
  pid=$(main_pid)
  if [ -n "$pid" ] && [ "$pid" != 0 ] && [ "$(sock_pid)" = "$pid" ]; then
    answered=$pid
    break
  fi
  /usr/bin/sleep 0.1
done
if [ -n "$answered" ]; then
  /usr/bin/sleep 1
  if [ "$(main_pid)" = "$answered" ] && [ "$(sock_pid)" = "$answered" ]; then
    say "comet.service: $(unit_state)"
    say "its serve (pid $answered) answers on $state/sock"
    say "installed: $copy, $link -> it, and the user service, which runs it; \`comet-core doctor\` says how every piece is doing"
    exit 0
  fi
fi
say "comet.service: $(unit_state)"
# A socket left by a serve that died makes status fail: no answer is no pid.
other=$(sock_pid || true)
if [ -n "$other" ] && [ "$other" != "$(main_pid)" ]; then
  say "another comet-core serve (pid $other) answers on $state/sock, so the service's ended at once: stop that one (kill $other), then run this again"
elif [ -z "$answered" ] && [ "$(main_pid)" != 0 ] && [ -n "$(main_pid)" ]; then
  say "the service's serve runs but hasn't answered on $state/sock within 10 s"
fi
say "the service isn't running comet-core serve (it ended, or keeps ending). serve.err's last lines:"
/usr/bin/tail -n 3 "$state/serve.err" >&2 2> /dev/null || true
exit 1
