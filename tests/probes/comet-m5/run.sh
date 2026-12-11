#!/usr/bin/env bash
# Round 2's merge (part M5) timed end to end in Herdr's own engine, picture by picture: JSON.parse of each picture's
# compact text, take (the visible set, T2's tree from / with the layout before, L2's places, F2's flow) and one render of
# L2's list (probe.js). Two series of real pictures of one cargo build:
#   fixture: E8's tests/fixtures/answers/mac-scene.json (4 pictures, 3-5 s apart);
#   replay:  `comet-core replay ... --every 0.25` of the same recording (COMET_PROBE_REPLAY: a file of its JSON lines; else
#            made with the engine built in core/target/release), its last COMET_PROBE_LAST (6) pictures: the build's peak,
#            a quarter second apart, as a live serve sends them.
# One PROBE line per case and run (each picture's numbers in it).
#   tests/probes/comet-m5/run.sh [runs] [WxH]     (default 2 runs, 1440x900: a laptop's medium comet; COMET_PROBE_CASES)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-2}
size=${2:-1440x900}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-m5-probe.XXXXXX")
trap '[ -n "${KEEP:-}" ] || rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-m5-probe", "place": "none" }\n' > "$work/mod.json"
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
for c in ${COMET_PROBE_CASES:-fixture replay}; do
  node --input-type=module -e '
    import { readFileSync, writeFileSync, existsSync } from "node:fs";
    const [c, out, fixture, replay, last] = process.argv.slice(1);
    let list = null;
    if (c === "fixture") list = JSON.parse(readFileSync(fixture, "utf8"));
    else if (replay && existsSync(replay)) list = readFileSync(replay, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).slice(-Number(last));
    const texts = list ? list.map(p => JSON.stringify(p)) : null;
    writeFileSync(out + "/scene.js", `export const SCENE = ${JSON.stringify(texts)};\n`);
    console.error(`${c}: ${texts ? texts.length : 0} pictures, ${texts ? texts.map(t => Math.round(t.length / 1024)).join(", ") : "-"} KB`);
  ' "$c" "$work" "$repo/tests/fixtures/answers/mac-scene.json" "$replay" "${COMET_PROBE_LAST:-6}"
  printf 'export const CASE = "%s", W = %s, H = %s;\n' "$c" "${size%x*}" "${size#*x}" > "$work/case.js"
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
