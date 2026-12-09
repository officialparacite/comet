#!/usr/bin/env bash
# Installs comet's engine for you, no sudo: the release build copied to
# ~/.local/libexec/comet/comet-core (outside the folders macOS protects:
# launchd may refuse to start a program kept under ~/Desktop, ~/Documents or
# ~/Downloads, "Operation not permitted", even through a link), the link
# ~/.local/bin/comet-core to that copy (the mod and RAM run the link), and the
# launch agent ~/Library/LaunchAgents/comet.engine.plist, which runs the
# copy's `serve` as you from login on and starts it again if it dies. Then it
# loads the agent and says whether it runs.
#   watch/mac/install-engine.sh            install, or again after a build or a change
#   watch/mac/install-engine.sh --remove   stop it, remove the agent, the copy, the link
#                                          and ~/.local/state/comet (your settings stay)
# Build first: (cd core && cargo build --release). Run it again after each
# build: the agent runs the copy, not the build.
# Tests: COMET_BUILD names the build to install, COMET_LAUNCHCTL a fake launchctl.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
build=${COMET_BUILD:-$(cd "$here/../.." && pwd)/core/target/release/comet-core}
launchctl=${COMET_LAUNCHCTL:-/bin/launchctl}
libexec=$HOME/.local/libexec/comet
copy=$libexec/comet-core
link=$HOME/.local/bin/comet-core
agent=$HOME/Library/LaunchAgents/comet.engine.plist
state=$HOME/.local/state/comet
uid=$(/usr/bin/id -u)
job=gui/$uid/comet.engine

say() { echo "install-engine.sh: $*" >&2; }

# `state = ...`, `pid = ...`, `runs = ...` and `last exit code = ...` (or the
# last terminating signal) from launchctl print, on one line; empty when the
# agent isn't loaded.
job_state() {
  "$launchctl" print "$job" 2> /dev/null | /usr/bin/sed -n \
    -e 's/^[[:space:]]\(state = .*\)/\1/p' -e 's/^[[:space:]]\(pid = .*\)/\1/p' -e 's/^[[:space:]]\(runs = .*\)/\1/p' \
    -e 's/^[[:space:]]\(last exit code = .*\)/\1/p' -e 's/^[[:space:]]\(last terminating signal = .*\)/\1/p' |
    /usr/bin/paste -sd ';' - | /usr/bin/sed 's/;/, /g'
}
loaded() { "$launchctl" print "$job" > /dev/null 2>&1; }

# Out of launchd, and gone from its list (launchd may take a moment).
boot_out() {
  loaded || return 0
  "$launchctl" bootout "$job" || true
  for _ in $(/usr/bin/seq 1 100); do
    loaded || return 0
    /bin/sleep 0.1
  done
  say "launchd still has the agent loaded: run this again in a few seconds"
  exit 1
}

# A serve that still answers on the socket (one you started by hand): its pid
# from its status answer, then TERM; it removes its want files and socket.
stop_serve() {
  local sock=$state/sock pid
  [ -S "$sock" ] || return 0
  pid=$(printf '{"op":"status"}\n' | /usr/bin/nc -U -w 5 "$sock" 2> /dev/null | /usr/bin/sed -n 's/.*"pid":\([0-9][0-9]*\).*/\1/p' | /usr/bin/head -n 1) || true
  [ -n "$pid" ] || return 0
  kill -TERM "$pid" 2> /dev/null || return 0
  # Gone, or at least its socket (serve removes it as it ends).
  for _ in $(/usr/bin/seq 1 50); do
    if ! kill -0 "$pid" 2> /dev/null || [ ! -S "$sock" ]; then
      say "stopped the comet-core serve that was running (pid $pid)"
      return 0
    fi
    /bin/sleep 0.1
  done
  say "comet-core serve (pid $pid) didn't stop on TERM: stop it (kill $pid), then run --remove again"
  exit 1
}

if [ "${1:-}" = --remove ]; then
  [ $# -eq 1 ] || {
    say "usage: install-engine.sh [--remove]"
    exit 1
  }
  # The agent out first, so launchd doesn't start serve again.
  boot_out
  stop_serve
  # A serve that still holds the state folder's lock (serve.lock) didn't
  # answer (stopped with Ctrl-Z, or stuck): with the folder gone it would run
  # on without its socket and its lock, and another serve could start beside
  # it. One that is ending lets go within a moment.
  lock=$state/serve.lock
  if [ -f "$lock" ] && [ ! -L "$lock" ] && ! /usr/bin/lockf -s -k -t 5 "$lock" /usr/bin/true; then
    say "a comet-core serve still runs on $state and doesn't answer (stopped with Ctrl-Z, or stuck): end it, then run --remove again"
    exit 1
  fi
  /bin/rm -f "$agent"
  # The link, whatever it is now (a link, or a file put in its place).
  if [ -d "$link" ] && [ ! -L "$link" ]; then
    say "$link is a folder: left as it is"
  else
    /bin/rm -f "$link"
  fi
  /bin/rm -f "$copy"
  [ ! -d "$libexec" ] || /bin/rmdir "$libexec" 2> /dev/null || say "$libexec has other files: left as it is"
  # serve's socket and the agent's serve.err (and nothing of yours).
  /bin/rm -rf "$state"
  say "removed the agent, $copy, $link and $state"
  say "left: your settings in ~/.config/comet; eslogger's Full Disk Access and comet-core's line in Files and Folders, if macOS asked (System Settings › Privacy & Security › Full Disk Access, or Files and Folders: select it, then −); the watcher's root jobs (watch/mac/README.md's removal paste)"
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
# Ours to replace: a link, not a file someone put there.
if [ -e "$link" ] && [ ! -L "$link" ]; then
  say "$link is a file, not a link: move it away first"
  exit 1
fi
# The copy's folder: a real folder of yours (a link could lead back into a
# protected folder), 755.
/bin/mkdir -p "$HOME/.local/bin" "$HOME/Library/LaunchAgents" "$libexec"
if [ -L "$libexec" ] || [ "$(/usr/bin/stat -f %u "$libexec")" != "$uid" ]; then
  say "$libexec should be a folder of yours, not a link"
  exit 1
fi
case $(cd "$libexec" && pwd -P)/ in
  "$HOME"/Desktop/* | "$HOME"/Documents/* | "$HOME"/Downloads/*)
    say "$libexec leads into a folder macOS protects (a link above it?): launchd may not run comet-core there"
    exit 1
    ;;
esac
/bin/chmod 755 "$libexec"
# The agent's serve.err lives beside serve's socket, in a folder only you can open.
/bin/mkdir -p "$state"
/bin/chmod 700 "$state"

# The copy, put in place in one step: a serve running the old one keeps it
# until the agent starts again below.
filled=$(/usr/bin/mktemp -d)
trap '/bin/rm -rf "$filled"' EXIT
tmp=$(/usr/bin/mktemp "$libexec/.comet-core.XXXXXX")
trap '/bin/rm -rf "$filled" "$tmp"' EXIT
/bin/cp "$build" "$tmp"
/bin/chmod 755 "$tmp"
/bin/mv -f "$tmp" "$copy"
/bin/ln -sfn "$copy" "$link"

"$here/fill.sh" "$filled" > /dev/null
/usr/bin/install -m 644 "$filled/comet.engine.plist" "$agent"

# Loaded already (installed before): out first, so launchd reads the new file.
boot_out
for try in 1 2 3 4 5; do
  "$launchctl" bootstrap "gui/$uid" "$agent" && break
  if [ "$try" = 5 ]; then
    say "launchctl wouldn't load $agent: run this script again in a few seconds"
    exit 1
  fi
  /bin/sleep 1
done

# Running, and its serve answering on the socket with the pid launchd shows:
# a starting serve that ends (another serve on this state folder: `running`,
# exit 0, at once; an error) ends before its socket answers, so "installed"
# is never said of a serve about to end. Then a look again a moment later.
job_pid() { "$launchctl" print "$job" 2> /dev/null | /usr/bin/sed -n 's/^[[:space:]]pid = \([0-9][0-9]*\)$/\1/p' | /usr/bin/head -n 1; }
sock_pid() {
  [ -S "$state/sock" ] || return 0
  printf '{"op":"status"}\n' | /usr/bin/nc -U -w 2 "$state/sock" 2> /dev/null | /usr/bin/sed -n 's/.*"pid":\([0-9][0-9]*\).*/\1/p' | /usr/bin/head -n 1
}
now= answered=
for _ in $(/usr/bin/seq 1 100); do
  now=$(job_state)
  case $now in
    "state = running"*)
      pid=$(job_pid)
      if [ -n "$pid" ] && [ "$(sock_pid)" = "$pid" ]; then
        answered=$pid
        break
      fi
      ;;
    *"last exit code = "[0-9]* | *"last terminating signal"*) break ;;
  esac
  /bin/sleep 0.1
done
if [ -n "$answered" ]; then
  /bin/sleep 1
  now=$(job_state)
  case $now in
    "state = running, runs = 1, pid = $answered,"*)
      say "launchctl print $job: $now"
      say "its serve (pid $answered) answers on $state/sock"
      say "installed: $copy, $link -> it, and the agent, which runs it; \`comet-core doctor\` says how every piece is doing"
      exit 0
      ;;
  esac
fi
say "launchctl print $job: ${now:-not loaded}"
other=$(sock_pid)
if [ -n "$other" ] && [ "$other" != "$(job_pid)" ]; then
  say "another comet-core serve (pid $other) answers on $state/sock, so the agent's ended at once: stop that one (kill $other), then run this again"
elif [ -z "$answered" ] && [ -n "$(job_pid)" ]; then
  say "the agent's serve runs but hasn't answered on $state/sock within 10 s"
fi
say "the agent isn't running comet-core serve (it ended, or keeps ending). serve.err's last lines:"
/usr/bin/tail -n 3 "$state/serve.err" >&2 2> /dev/null || true
exit 1
