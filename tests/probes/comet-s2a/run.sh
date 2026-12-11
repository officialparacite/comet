#!/usr/bin/env bash
# Part S2A's probe: a picture's work stage by stage in Herdr's own engine (its QuickJS, run by `herdr-app check`): comet's
# Monitor takes a series of real pictures as the loop's takeStaged does, each stage timed on its own (main.js stageBegin,
# stageRun for each of stage.js STAGES, stageCommit), the answer's reading (JSON.parse) first; PART=take times take() as
# a whole beside (the unstaged order, one turn). Pictures as comet-r2fd's: the replay's last COMET_PROBE_LAST (6) a quarter
# second apart (COMET_PROBE_REPLAY a file of its JSON lines, else made with core/target/release), or the fixture.
#   tests/probes/comet-s2a/run.sh [runs] [WxH]     (default 2 runs, 1440x900; COMET_PROBE_CASES "replay fixture";
#   COMET_PROBE_PART stages | take | relay (S2C: a timer's relayout after each picture, unstaged and in stages;
#   COMET_PROBE_RELAY_FROM: from the picture after the Nth, 1); COMET_PROBE_LAST N; COMET_PROBE_COUNT K: the first K of them; COMET_PROBE_COPY=0: the
#   tree from the drawn rows themselves, as take() in one turn, not from their copy)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-2}
size=${2:-1440x900}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-s2a-probe.XXXXXX")
trap '[ -n "${KEEP:-}" ] || rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
mv "$work/main.js" "$work/comet.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-s2a-probe", "place": "none" }\n' > "$work/mod.json"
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
for c in ${COMET_PROBE_CASES:-replay}; do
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
  printf 'export const CASE = "%s", PART = "%s", W = %s, H = %s, COPY = %s, RELAY_FROM = %s;\n' "$c" "${COMET_PROBE_PART:-stages}" "${size%x*}" "${size#*x}" "$([ "${COMET_PROBE_COPY:-1}" = 0 ] && echo false || echo true)" "${COMET_PROBE_RELAY_FROM:-1}" > "$work/case.js"
  for ((i = 1; i <= runs; i++)); do
    out=$(herdr-app check "$work" 2>&1 || true)
    line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
    if [ -z "$line" ]; then line="PROBE $c FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -4 | tr '\n' ' ')"; fi
    echo "$line"
  done
done
