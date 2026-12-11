#!/usr/bin/env bash
# Part R2F-d's probe: a busy picture's own work in Herdr's own engine (probe.js says what each number is): the visible set
# part by part (merge-r2's, vtimed.js) and the module's own, then comet's Monitor taking the pictures (JSON.parse, take()
# as a whole and per call, the safety limit's clock). Pictures as comet-m5's: the fixture (E8's mac-scene.json: 4
# pictures 3-5 s apart) or the replay (`comet-core replay --every 0.25`, its last COMET_PROBE_LAST (6): the cargo build's
# peak a quarter second apart; COMET_PROBE_REPLAY a file of its JSON lines, else made with core/target/release).
#   tests/probes/comet-r2fd/run.sh [runs] [WxH]     (default 2 runs, 1440x900; COMET_PROBE_CASES; COMET_PROBE_PART
#   old | mod | take; COMET_PROBE_LAST N: the replay's last N; COMET_PROBE_COUNT K: the first K of them)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-2}
size=${2:-1440x900}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-r2fd-probe.XXXXXX")
trap '[ -n "${KEEP:-}" ] || rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
mv "$work/main.js" "$work/comet.js"
cat "$here/vtimed.js" >> "$work/view.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-r2fd-probe", "place": "none" }\n' > "$work/mod.json"
replay=${COMET_PROBE_REPLAY:-}
if [ -z "$replay" ]; then
  bin=$repo/core/target/release/comet-core
  if [ -x "$bin" ]; then
    F=$repo/tests/fixtures
    replay=$work/replay.jsonl
    "$bin" replay "$F/mac-scene.jsonl.gz" --herdr "$F/mac-scene.herdr.json" --files "$F/rift-acdc3be.files.json" \
      --settings "$F/mac-scene.settings.json" --every 0.25 > "$replay"
  fi
fi
for c in ${COMET_PROBE_CASES:-replay fixture}; do
  node --input-type=module -e '
    import { readFileSync, writeFileSync, existsSync } from "node:fs";
    const [c, out, fixture, replay, last, count] = process.argv.slice(1);
    let list = null;
    if (c === "fixture") list = JSON.parse(readFileSync(fixture, "utf8"));
    else if (replay && existsSync(replay)) list = readFileSync(replay, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).slice(-Number(last));
    if (list && Number(count) > 0) list = list.slice(0, Number(count));
    const texts = list ? list.map(p => JSON.stringify(p)) : null;
    writeFileSync(out + "/scene.js", `export const SCENE = ${JSON.stringify(texts)};\n`);
  ' "$c" "$work" "$repo/tests/fixtures/answers/mac-scene.json" "$replay" "${COMET_PROBE_LAST:-6}" "${COMET_PROBE_COUNT:-0}"
  printf 'export const CASE = "%s", PART = "%s", W = %s, H = %s;\n' "$c" "${COMET_PROBE_PART:-take}" "${size%x*}" "${size#*x}" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
    if [ -z "$line" ]; then line="PROBE $c FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -4 | tr '\n' ' ')"; fi
    echo "$line"
  done
done
