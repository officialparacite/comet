#!/usr/bin/env bash
# Installs comet's engine for you, no sudo: the link ~/.local/bin/comet-core
# to this repo's release build (as rift is), and the launch agent
# ~/Library/LaunchAgents/comet.engine.plist, which runs `comet-core serve` as
# you from login on and starts it again if it dies. Then loads the agent.
#   watch/mac/install-engine.sh            install, or install again after a change
#   watch/mac/install-engine.sh --remove   stop it and remove the agent and the link
# Build first: (cd core && cargo build --release).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
build=$(cd "$here/../.." && pwd)/core/target/release/comet-core
link=$HOME/.local/bin/comet-core
agent=$HOME/Library/LaunchAgents/comet.engine.plist
job=gui/$(id -u)/comet.engine

say() { echo "install-engine.sh: $*" >&2; }

# Ours to replace or remove: a link, not a file someone put there.
check_link() {
  if [ -e "$link" ] && [ ! -L "$link" ]; then
    say "$link is a file, not a link: move it away first"
    exit 1
  fi
}

if [ "${1:-}" = --remove ]; then
  check_link
  launchctl bootout "$job" 2>/dev/null || true
  rm -f "$agent" "$link"
  say "removed the agent and the link (your settings in ~/.config/comet stay)"
  exit 0
fi
[ $# -eq 0 ] || { say "usage: install-engine.sh [--remove]"; exit 1; }

if [ ! -x "$build" ]; then
  say "no release build at $build: run (cd core && cargo build --release) first"
  exit 1
fi
check_link
mkdir -p "$HOME/.local/bin" "$HOME/Library/LaunchAgents"
# The agent's error file lives beside serve's socket, in a folder only you can open.
mkdir -p "$HOME/.local/state/comet"
chmod 700 "$HOME/.local/state/comet"
ln -sfn "$build" "$link"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
"$here/fill.sh" "$tmp" > /dev/null
install -m 644 "$tmp/comet.engine.plist" "$agent"

# Loaded already (installed before): out first, so launchd reads the new file.
# launchd may need a moment after that before it takes the job again.
launchctl bootout "$job" 2>/dev/null || true
for try in 1 2 3 4 5; do
  launchctl bootstrap "gui/$(id -u)" "$agent" 2>/dev/null && break
  if [ "$try" = 5 ]; then
    say "launchctl wouldn't load $agent: run this script again in a few seconds"
    exit 1
  fi
  sleep 1
done
say "installed: $link and $agent; \`comet-core doctor\` says how it's doing"
