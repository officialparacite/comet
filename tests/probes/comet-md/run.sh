#!/usr/bin/env bash
# Part MD's probe: what each picture costs in Herdr's own engine as changes and as whole pictures (probe.js says what
# each number is), on a replay's pictures (COMET_PROBE_REPLAY: `comet-core replay --every 0.25` lines, E10's engine's),
# its last COMET_PROBE_LAST (default 14) after a whole first picture, the first COMET_PROBE_SKIP (default 1) not shown.
#   tests/probes/comet-md/run.sh [runs] [WxH]     (default 2 runs, 1440x900; COMET_PROBE_WAYS "changes whole";
#   COMET_PROBE_MOD: another mod folder, with changes.js beside it)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-2}
size=${2:-1440x900}
replay=${COMET_PROBE_REPLAY:?a replay file: comet-core replay --every 0.25 lines}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-md-probe.XXXXXX")
trap '[ -n "${KEEP:-}" ] || rm -rf "$work"' EXIT
mod=${COMET_PROBE_MOD:-$repo/mod/mods/comet}
cp "$mod"/*.js "$work/"
cp -R "$mod"/icons "$work/"
mv "$work/main.js" "$work/comet.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-md-probe", "place": "none" }\n' > "$work/mod.json"
for way in ${COMET_PROBE_WAYS:-changes whole}; do
  node --input-type=module -e '
    import { readFileSync, writeFileSync } from "node:fs";
    import { pathToFileURL } from "node:url";
    const [way, out, replay, last, fake] = process.argv.slice(1);
    const { changesSeries } = await import(pathToFileURL(fake).href);
    const seen = new Set(), all = readFileSync(replay, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(p => !seen.has(p.seq) && seen.add(p.seq));
    const list = all.slice(-Number(last) - 1), X = changesSeries([Infinity, Infinity]), texts = [];
    for (const p of list) {
      const b = X.build(JSON.parse(JSON.stringify(p)));
      texts.push(JSON.stringify(way === "changes" && texts.length ? X.changes(list[texts.length - 1].seq, b.seq) : { comet: 1, kind: "picture", ...b }));
    }
    writeFileSync(out + "/scene.js", `export const SCENE = ${JSON.stringify(texts)};\n`);
  ' "$way" "$work" "$replay" "${COMET_PROBE_LAST:-14}" "$repo/tests/mod/fakecore.mjs"
  printf 'export const WAY = "%s", W = %s, H = %s, FIRST = %s;\n' "$way" "${size%x*}" "${size#*x}" "${COMET_PROBE_SKIP:-1}" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
    if [ -z "$line" ]; then line="PROBE $way FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -4 | tr '\n' ' ')"; fi
    echo "$line"
  done
done
