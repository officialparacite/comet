#!/usr/bin/env bash
# The tree mode's screen (part L2: list.js, screen.js, treedraw.js listRows) timed in Herdr's own engine: about 2,000
# files (tests/mod/pictures.mjs big({folders: 80, per: 25})), every file a row (the whole space), the list scrolled to
# its middle, at three sizes: a tall narrow area (two strips, the files Inspector slid out: about 74 rows on screen), a
# laptop's medium one, a wide one. One PROBE line per run: render = the first build, builds = all N (each in render).
#   tests/probes/comet-list/run.sh [runs per case]    (default 3)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-list-probe.XXXXXX")
trap '[ -n "${KEEP:-}" ] || rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-list-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(JSON.stringify(big({ folders: 80, per: 25 }))) + ";\n");
'
for c in ${COMET_PROBE_CASES:-f2000:760x1960:files f2000:760x1960:procs f2000:1400x800:files f2000:1960x1100:none}; do
  printf 'export const CASE = "%s", N = 3;\n' "$c" > "$work/case.js"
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
