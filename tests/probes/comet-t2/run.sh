#!/usr/bin/env bash
# Part T2's probe: the tree from / on a cargo build's peak (about 3,600 live files: make.mjs) timed in Herdr's own engine.
# One PROBE line per run: fresh (the first layout), kept (the same rows a tenth of a second on), changed (eight pictures a
# quarter second apart, each patched with the one before: ms, how, rows), render (one build of the rows).
# The scene case (T2b): the engine's own pictures of a real cargo build, in order (COMET_PROBE_SCENE, a JSON list of
# pictures; the engine's tests/fixtures/answers/mac-scene.json by default; skipped when absent): each picture's
# JSON.parse timed apart from its layout (the first fresh, the others patched with the one before).
#   tests/probes/comet-t2/run.sh [runs] [live files]     (default 3 runs, 3600 files; COMET_PROBE_CASES="plain cap scene")
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
live=${2:-3600}
win=${COMET_PROBE_WIN:-2000x1250}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-t2-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-t2-probe", "place": "none" }\n' > "$work/mod.json"
node "$here/make.mjs" "$work" "$live" >&2
scene=${COMET_PROBE_SCENE:-$repo/tests/fixtures/answers/mac-scene.json}
node "$here/scene.mjs" "$work" "$scene" >&2
for c in ${COMET_PROBE_CASES:-plain cap scene}; do
  if [ "$c" = scene ] && [ ! -s "$scene" ]; then echo "PROBE scene skipped (no $scene)"; continue; fi
  printf 'export const CASE = "%s", WIN_W = %s, WIN_H = %s;\n' "$c" "${win%x*}" "${win#*x}" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
    if [ -z "$line" ]; then
      if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE $c interrupted (over the 50 ms render budget)"
      else line="PROBE $c FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
    fi
    echo "$line"
  done
done
