#!/usr/bin/env bash
# Part FRAMES-B2's probe: the tree's rows render (main.js listWorld: treedraw.js listRows, as the app calls it) timed in
# Herdr's own engine on E10's pictures, with its parts profiled (probe.js says what each number is). run.sh copies the
# mod's files beside probe.js (the mod's main.js as comet.js), wraps the row's own steps in the copies (listGeo,
# listColors, rowEl, lifeOf: their ms summed) and counts the elements built, writes the replay's last COMET_PROBE_LAST
# (4) pictures as texts (scene.js) and runs check once per case: "<WxH>:<scroll top|mid>:<rows on|off>:<memo on|off>".
#   tests/probes/comet-fb2/run.sh [runs]     (COMET_PROBE_REPLAY: comet-core replay --every 0.25 lines, default
#   /tmp/md/e10-replay.jsonl; COMET_PROBE_CASES)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
replay=${COMET_PROBE_REPLAY:-/tmp/md/e10-replay.jsonl}
[ -f "$replay" ] || { echo "PROBE FAILED: no replay at $replay"; exit 1; }
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-fb2-probe.XXXXXX")
trap '[ -n "${KEEP:-}" ] || rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
mv "$work/main.js" "$work/comet.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-fb2-probe", "place": "none" }\n' > "$work/mod.json"
python3 - "$work" <<'EOF'
import re, sys
w = sys.argv[1]
def wrap(path, name, export, key):
    s = open(f"{w}/{path}").read()
    head = ("export " if export else "") + f"function {name}("
    assert s.count(head) == 1, (path, name)
    s = s.replace(head, f"function {name}__(")
    s += f"\n{'export ' if export else ''}function {name}(...a) {{ const t = performance.now(); try {{ return {name}__(...a); }} finally {{ globalThis.__T.{key} += performance.now() - t; }} }}\n"
    open(f"{w}/{path}", "w").write(s)
wrap("treedraw.js", "listGeo", False, "geo")
wrap("treedraw.js", "listColors", True, "colors")
wrap("treedraw.js", "rowEl", False, "rowEl")
wrap("treedraw.js", "listRows", True, "rows")
wrap("life.js", "lifeOf", True, "life")
# (Elements counted: every div() and svg() the rows' files build.)
for f in ["treedraw.js", "life.js", "trace.js"]:
    s = open(f"{w}/{f}").read()
    s2 = re.sub(r'import \{([^}]*)\} from "gpui-kit";', lambda m: f'import {{{m.group(1)}}} from "./gkc.js";', s, count=1)
    assert s2 != s, f
    open(f"{w}/{f}", "w").write(s2)
open(f"{w}/gkc.js", "w").write('import * as G from "gpui-kit";\nexport * from "gpui-kit";\nglobalThis.__T ??= { geo: 0, colors: 0, rowEl: 0, life: 0, els: 0, rows: 0 };\nexport const div = (...a) => { globalThis.__T.els++; return G.div(...a); };\nexport const svg = (...a) => { globalThis.__T.els++; return G.svg(...a); };\n')
EOF
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  const [out, replay, last] = process.argv.slice(1);
  const seen = new Set(), list = readFileSync(replay, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(p => !seen.has(p.seq) && seen.add(p.seq)).slice(-Number(last));
  writeFileSync(out + "/scene.js", `export const SCENE = ${JSON.stringify(list.map(p => JSON.stringify(p)))};\n`);
' "$work" "$replay" "${COMET_PROBE_LAST:-4}"
for c in ${COMET_PROBE_CASES:-1800x1100:mid:off:off 1800x1100:mid:on:off 1800x1100:mid:on:on 760x1960:mid:off:off 760x1960:mid:on:off 760x1960:mid:on:on}; do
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
