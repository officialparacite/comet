#!/usr/bin/env bash
# (LF) The tree map's rows and meters with their life (life.js: each row's life div, the dying bulb's loops) timed in Herdr's own engine, as the
# canvas probe times the boxes: about 2,000 files (tests/mod/pictures.mjs big({folders: 80, per: 25})) every file a
# row (gray: the whole space) fitted, at the least zoom with names and at 100%, and the touched view; the scene's
# busiest. CASE "<picture>:<zoom>:<view>:<dying>": dying "none" (each row its life div, nothing in its window), "some"
# (the rows whose ends fall in the dying window at the probe's moment: about 5%), "all" (every timed row in its window
# at once: the worst case, five elements and three loops a row). One PROBE line per run: render = one build of the rows
# and the meters in render, init_builds = N builds in init, life = working out the rows' ends once, dying = rows drawn dying.
#   tests/probes/comet-life/run.sh [runs per case]    (default 3)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
win=${COMET_PROBE_WIN:-2000x1250}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-life-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-life-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  import { big } from "'"$repo"'/tests/mod/pictures.mjs";
  const busiest = JSON.parse(readFileSync("'"$repo"'/tests/mod/pictures/scene-busiest.json", "utf8"));
  writeFileSync("'"$work"'/pics-all.json", JSON.stringify({ busiest, f2000: big({ folders: 80, per: 25 }) }));
'
pics_for() { node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  const all = JSON.parse(readFileSync("'"$work"'/pics-all.json", "utf8"));
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(JSON.stringify(all[process.argv[1]])) + ";\n");
' "$1"; }
for c in ${COMET_PROBE_CASES:-f2000:fit:gray:none f2000:names:gray:none f2000:names:go:some f2000:fit:go:all f2000:names:go:all f2000:1:go:all busiest:1:go:all}; do
  printf 'export const CASE = "%s", N = 5, WIN_W = %s, WIN_H = %s;\n' "$c" "${win%x*}" "${win#*x}" > "$work/case.js"
  pics_for "${c%%:*}"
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
