#!/usr/bin/env bash
# (P3) What P3 adds, timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): a made-up build with 3,600 live
# files cargo made in its last 3 s (60 folders of 60; the engine's own list of them its newest 50, as core picture.rs
# PROC_FILES) and 400 of cargo's own files under ~/.cargo (the tree folds them into its comet): a live process's moment
# from the picture's who rows (whoFiles + filesAt) against the engine's 50 (filesAt alone), the files Inspector's rows
# without and with the own files (filesRows, filesAll), the glide decision. One PROBE line per run (ms; the least of N).
#   tests/probes/comet-p3/run.sh [runs]    (default 3)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-p3-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-p3-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { writeFileSync } from "node:fs";
  const at = 1800000000000, files = [], outside = [], cargo = "t1/kiro/cargo", cf = [];
  const procs = [{ id: "t1/kiro", name: "kiro", running: true, started: at - 60000, at: "src/a.rs", files: [["src/a.rs", 1, at - 500]], parent: null, count: 1 }];
  for (let d = 0; d < 60; d++) for (let f = 0; f < 60; f++) {
    const p = `target/debug/deps/d${String(d).padStart(2, "0")}/f${String(f).padStart(2, "0")}.rlib`, t = at - ((d * 60 + f) * 0.8 | 0);
    files.push({ path: p, did: "new", last: t, who: [[cargo, "new", 1, t]] }); cf.push([p, 1, t]);
  }
  for (let i = 0; i < 400; i++) { const p = `~/.cargo/registry/index/cache/c${i}`, t = at - 1000 - i; outside.push({ path: p, did: "read", last: t, who: [[cargo, "read", 1, t]] }); cf.push([p, 1, t]); }
  cf.sort((a, b) => b[2] - a[2]);
  procs.push({ id: cargo, name: "cargo", running: true, started: at - 30000, at: cf[0][0], parent: "t1/kiro", count: 1, files: cf.slice(0, 50) });
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(JSON.stringify({ seq: 9, at, space: { id: "sp", name: "sp", folder: "/w/sp", home: "/h", tmp: "/t" }, procs, files, outside, alerts: [] })) + ";\n");
'
printf 'export const N = 3;\n' > "$work/case.js"
for ((i = 1; i <= runs; i++)); do
  out=$(herdr-app check "$work" 2>&1 || true)
  line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
  [ -n "$line" ] || line="PROBE p3 FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"
  echo "$line"
done
