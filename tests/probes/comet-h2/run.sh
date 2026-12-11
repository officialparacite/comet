#!/usr/bin/env bash
# (H2) A hover's change timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): a made-up build with 3,600
# live files touched by one running cargo in its last 3 s (60 folders of 60), 40 ended processes below the line (up to
# 200 files each) and 2,000 history files: point.js's linked set with the history's links, the moment column (the
# process's files at that moment, its list windowed), both Inspectors with their halves, the tree's rows and meters at
# 100%. One PROBE line per run (ms; the least of N builds in init, one hover's change timed whole in render).
#   tests/probes/comet-h2/run.sh [runs]    (default 3)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
runs=${1:-3}
work=$(mktemp -d "${TMPDIR:-/tmp}/comet-h2-probe.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp "$repo"/mod/mods/comet/*.js "$work/"
cp -R "$repo"/mod/mods/comet/icons "$work/"
rm -f "$work/main.js" "$work/engine.js" "$work/settings.js"
cp "$here/probe.js" "$work/main.js"
printf '{ "name": "comet-h2-probe", "place": "none" }\n' > "$work/mod.json"
node --input-type=module -e '
  import { writeFileSync } from "node:fs";
  const at = 1800000000000, files = [], procs = [], cargo = "t1/kiro/cargo", cf = [];
  procs.push({ id: "t1/kiro", name: "kiro", running: true, started: at - 60000, at: "src/a.rs", files: [["src/a.rs", 1, at - 500]], parent: null, count: 1 });
  procs.push({ id: cargo, name: "cargo", running: true, started: at - 30000, at: "target/debug/deps/d00/f00.rlib", parent: "t1/kiro", count: 1, files: cf });
  for (let d = 0; d < 60; d++) for (let f = 0; f < 60; f++) {
    const p = `target/debug/deps/d${String(d).padStart(2, "0")}/f${String(f).padStart(2, "0")}.rlib`, t = at - ((d * 60 + f) * 0.8 | 0);
    files.push({ path: p, did: "new", last: t, who: [[cargo, "new", 1, t]] }); cf.push([p, 1, t]);
  }
  for (let k = 0; k < 40; k++) {
    const id = `t1/kiro/cargo/rustc${k}`, mine = [], end = at - 20000 - k * 1000;
    for (let i = 0; i < 200; i++) { const p = `target/old/k${k}/o${i}.o`, t = end - i * 10; mine.push([p, 1, t]); if (k < 10) files.push({ path: p, did: "write", last: t, who: [[id, "write", 1, t]] }); }
    procs.push({ id, name: "rustc", running: false, started: end - 5000, ended: end, at: mine[0][0], parent: cargo, count: 1, files: mine });
  }
  // ((R2F-a) A tree of 4 folders of 6 folders of 3 files each (24 rows a top folder, under the 40 that fold a busy one),
  // rg read two in each, nvim wrote the third: about 100 rows; for the trace, the list world and the grouped Inspector.)
  const t2 = [], f2 = [], rg2 = [], nv2 = [];
  for (let a = 0; a < 4; a++) for (let d = 0; d < 6; d++) for (let f = 0; f < 3; f++) {
    const p = `src${a}/m${d}/f${f}.rs`, t = at - 200 - (a * 6 + d) * 30 - f, by = f < 2 ? "t2/rg" : "t2/nv";
    f2.push({ path: p, did: f < 2 ? "read" : "write", last: t, who: [[by, f < 2 ? "read" : "write", 1, t]] }); (f < 2 ? rg2 : nv2).push([p, 1, t]);
  }
  t2.push({ id: "t2/rg", name: "rg", running: true, started: at - 9000, at: rg2[0][0], parent: null, count: 1, files: rg2, space: "sp" });
  t2.push({ id: "t2/nv", name: "nvim", running: true, started: at - 9000, at: nv2[0][0], parent: null, count: 1, files: nv2, space: "sp2" });
  writeFileSync("'"$work"'/pics.js", "export const TEXT = " + JSON.stringify(JSON.stringify({ seq: 9, at, space: { id: "sp", name: "sp", folder: "/w/sp" }, procs, files, outside: [], alerts: [] })) + ";\n"
    + "export const TEXT2 = " + JSON.stringify(JSON.stringify({ seq: 3, at, space: { id: "sp", name: "sp", folder: "/w/sp", home: "/h", tmp: "/t" }, procs: t2, files: f2, outside: [], alerts: [] })) + ";\n");
'
printf 'export const N = 5;\n' > "$work/case.js"
for ((i = 1; i <= runs; i++)); do
  out=$(herdr-app check "$work" 2>&1 || true)
  line=$(printf '%s\n' "$out" | grep -o 'PROBE {.*}' | head -1 || true)
  if [ -z "$line" ]; then
    if printf '%s\n' "$out" | grep -q interrupted; then line="PROBE h2 interrupted (over the 50 ms render budget)"
    else line="PROBE h2 FAILED: $(printf '%s\n' "$out" | grep -v -i 'launchd\|re-running\|stranded' | tail -3 | tr '\n' ' ')"; fi
  fi
  echo "$line"
done
