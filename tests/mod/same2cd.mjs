// ((BUSY-2Cd) With Settings › Show › Busy folders open off, what a docked pane draws is byte for byte what the mod at
// COMET_BASE draws (the build this round's gates ran on, ad6286a1): one pane beside its terminal over the look-alike of
// busy2c.mjs (or his own pictures, COMET_REEL), drawn for SAME_N pictures, off screen 6 s (comet's own layout shown) with a
// picture taken just after it went, back on screen for 3 s; every frame's whole drawn tree (nested views resolved, handlers
// left out) as JSON, compared frame by frame with the same scene run under COMET_BASE in a child process. Without COMET_BASE
// it prints the frames' hashes (SAME2CD_OUT=<file> writes them, the child's way). BUSY-2Cd's change only runs once the
// switch is on (main.js unseenMark's guard), so the two must agree to the byte.
//   COMET_BASE=<a mod folder> node tests/mod/same2cd.mjs        (COMET_REEL=<folder>, SAME_N=n)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { world, S, loadMod } from "./harness.mjs";

const BASE = process.env.COMET_BASE ?? null, OUT = process.env.SAME2CD_OUT ?? null;
const REEL = process.env.COMET_REEL ?? null, N = Number(process.env.SAME_N ?? (REEL ? 120 : 60));
let base = null;
if (BASE && !OUT) {
  // (The base's frames first, in a child with its own mod: one process can't load two copies of the mod.)
  const d = mkdtempSync(join(tmpdir(), "same2cd-")), f = join(d, "frames.json");
  try {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, COMET_MOD: BASE, SAME2CD_OUT: f }, encoding: "utf8", maxBuffer: 64 << 20 });
    assert.equal(r.status, 0, `the base's run (COMET_MOD=${BASE}) ended ${r.status}: ${(r.stderr || r.stdout).slice(-600)}`);
    base = JSON.parse(readFileSync(f, "utf8"));
  } finally { rmSync(d, { recursive: true, force: true }); }
}
const mod = await loadMod();
const T0 = 1_800_000_000_000, HOME = "/Users/owner";
const SPH = { id: "sph1c9a7e5b2d4f6081a3c5e7d9b1f2a40", name: "hl", folder: `${HOME}/work/hl` };
// (busy2c.mjs's look-alike, smaller: 600 outside files, 40 new and 40 gone every picture, 150 space files.)
const al = n => { let s = ""; do { s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } while (n > 0); return s; };
const placeOf = j => j % 3 === 0 ? `$TMPDIR/rustc${al(Math.floor(j / 60))}/o${al(j)}.o` : j % 3 === 1 ? `~/.cargo/registry/src/c${al(j % 300)}/f${al(j)}.rs` : `${HOME}/.cache/sccache/${al(j % 97)}/x${al(j)}`;
const looks = k => {
  const at = T0 + k * 500, lo = k * 40, W = 600, outside = [], files = [], procs = [];
  const who = (id, did, t) => [[id, did, 1, t]];
  for (let i = 0; i < 150; i++) { const t = (i + k) % 25 === 0 ? at : at - 5000 - ((i * 7919) % 120000); files.push({ path: `src/m${i % 15}/f${i}.rs`, did: i % 3 ? "read" : "write", last: t, who: who(`k-${i % 4}@1`, i % 3 ? "read" : "write", t) }); }
  for (let j = lo; j < lo + W; j++) { const t = j >= lo + W - 40 ? at - (lo + W - 1 - j) * 6 : at - (j * 104729) % 55000; outside.push({ path: placeOf(j), did: j % 5 ? "read" : "new", last: t, who: who(`rustc-${Math.floor(j / 40)}@1`, j % 5 ? "read" : "new", t) }); }
  const base = { tab: "1", agent: "kiro", terminal: "t1", files: [], trail: [], places: [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, outside: false, last30: { read: new Array(30).fill(0), written: new Array(30).fill(0) } };
  for (let i = 0; i < 6; i++) procs.push({ ...base, id: `k-${i}@1`, pid: 100 + i, name: i ? "cargo" : "kiro", argv: [i ? "cargo" : "kiro", "build"], argc: 2, parent: i ? "k-0@1" : null, running: true, started: T0, ended: null, count: 1, at: `src/m${i}/f${i}.rs`, files: [[`src/m${i}/f${i}.rs`, 1, at]] });
  for (let n = Math.max(0, Math.floor(lo / 40) - 30); n <= Math.floor((lo + W - 1) / 40); n++) {
    const end = at - (Math.floor((lo + W - 1) / 40) - n) * 500;
    procs.push({ ...base, id: `rustc-${n}@1`, pid: 1000 + n, name: "rustc", argv: ["rustc", `--crate-name=c${n}`], argc: 2, parent: "k-1@1", running: end >= at, started: end - 400, ended: end >= at ? null : end, count: 1, at: null, files: Array.from({ length: 20 }, (_, q) => [placeOf(n * 40 + q), 1, end]) });
  }
  return { comet: 1, kind: "picture", seq: 1000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: ["kiro"], depth: 7, depth_all: 7 }, files, outside, procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
};
const names = REEL ? readdirSync(REEL).filter(f => /^\d+\.json(\.gz)?$/.test(f)).sort().slice(0, N + 40) : null;
const { gunzipSync } = REEL ? await import("node:zlib") : {};
const picOf = k => REEL ? { comet: 1, kind: "picture", ...JSON.parse((names[k].endsWith(".gz") ? gunzipSync(readFileSync(join(REEL, names[k]))) : readFileSync(join(REEL, names[k]))).toString("utf8")) } : looks(k);
const P0 = picOf(0);
const SP = { id: P0.space.id, index: 1, name: P0.space.name ?? "hl", named: true, folder: P0.space.folder, machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }] };
const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const FK = await import(new URL("./fakecore.mjs", import.meta.url).href);
const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id],
  focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" },
  shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } }, "comet.show.busy": false, "comet.dead": "gray", layout: "ram" } });
const core = w.core, series = new Map();
core.e8 = true;
// ((MEM-2C3) SAME2CD_OLD=1: his engine before round 2c's (the procs whole in every answer, no v on them, --lag-drawn
// refused), the base's run too (the child takes this environment): a build that holds its pictures for changes draws what
// one taking each whole draws.)
if (process.env.SAME2CD_OLD === "1") { core.procsWhole = true; core.noLagDrawn = true; }
core.series = { get: k => { let X = series.get(k); if (!X) series.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series.set(k, v), clear: () => series.clear(), has: k => series.has(k) };
w.h.clock = P0.at;
core.push(P0);
const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
// (A frame's whole tree as JSON: each node's kind, its ops, its kids; nested views resolved.)
// ((POLISH-2Cc, REV-POLISH-2C's issue 6 and POLISH-2Cb's finding) Each node's kids as they are now: `kidsResolved` is what
// the harness's tree() wrote, once here (at w.resize), so in every frame whose root wasn't drawn again the nested parts' new
// renders never reached the hash (41 distinct frames of 308 on the look-alike, 160 with this). And handlers left out (an
// `on_*` op: nothing it draws), as this file's head says: comet's root told as the part around every part (80684da8) gave
// every frame one more.)
const ser = n => {
  if (n == null || typeof n !== "object") return n;
  if (n.__entity) return ser(w.h.trees.get(n.view));
  const ops = (n.ops ?? []).filter(o => !(Array.isArray(o) && typeof o[0] === "string" && o[0].startsWith("on_"))).map(o => Array.isArray(o) ? o.map(x => typeof x === "function" ? "f" : x) : o);
  return { k: n.kind ?? null, o: ops, c: (n.kids ?? []).map(ser) };
};
const frames = [];
let shown = true;
const frame = async ms => {
  await S.settle(); if (ms) await S.advance(ms); await S.settle();
  if (shown) { S.draw(pane); await S.settle(); frames.push(createHash("sha256").update(JSON.stringify(ser(w.h.trees.get(pane)), (_k, v) => typeof v === "function" ? "f" : v instanceof Map ? [...v] : v instanceof Set ? [...v] : v)).digest("hex").slice(0, 16)); }
};
let K = 0;
const serve = async () => { const p = picOf(++K); await frame(Math.max(50, Math.min(2000, p.at - w.h.clock))); core.push(p); core.pictures.splice(0, core.pictures.length - 1); await frame(0); };
await frame(); await w.resize(700, 800); await frame(200);
for (let i = 0; i < N; i++) await serve();
shown = false; S.setShared("layout", "comet");
await serve();
for (let t = 0; t < 6000; t += 500) await frame(500);
shown = true; S.setShared("layout", "ram"); S.call(pane, "event", cx => cx.notify());
const back = w.h.clock;
while (w.h.clock - back < 3000) { await frame(16); if (w.h.clock - back > 1500 && K < N + 3) await serve(); }
if (w.h.errors.length) throw w.h.errors[0];
if (OUT) { writeFileSync(OUT, JSON.stringify(frames)); process.exit(0); }
if (!base) { console.log(`same2cd: ${frames.length} frames drawn (no COMET_BASE: nothing compared); first ${frames.slice(0, 3).join(" ")}`); process.exit(0); }
const first = frames.findIndex((h, i) => h !== base[i]);
assert(first === -1 && frames.length === base.length, `Busy folders open off: frame ${first} of ${frames.length} differs from COMET_BASE's (${base.length} frames; ${frames[first]} against ${base[first]})`);
// ((MEM-2C3) How the pane's asks were answered (changes, whole), so a run on the old engine shows which way it went.)
const asked = pane?.monitor?.changesN ?? null;
console.log(`PASS: Busy folders open off: all ${frames.length} frames of a pane drawn, off screen 6 s and back, byte for byte COMET_BASE's (${REEL ? "his own pictures" : "the look-alike"}, ${N} pictures${process.env.SAME2CD_OLD === "1" ? ", his old engine" : ""}; asked ${JSON.stringify(asked)})`);
console.log("same2cd: 1 passed");
