// ((BUSY-2Cd) With Settings › Show › Busy folders open off, what a docked pane draws is byte for byte what the mod at
// COMET_BASE draws (the build this round's gates ran on, ad6286a1): one pane beside its terminal over the look-alike of
// busy2c.mjs (or his own pictures, COMET_REEL), drawn for SAME_N pictures, off screen 6 s (comet's own layout shown) with a
// picture taken just after it went, back on screen for 3 s; every frame's whole drawn tree (nested views resolved, handlers
// left out) as JSON, compared frame by frame with the same scene run under COMET_BASE in a child process. Without COMET_BASE
// it prints the frames' hashes (SAME2CD_OUT=<file> writes them, the child's way). BUSY-2Cd's change only runs once the
// switch is on (main.js unseenMark's guard), so the two must agree to the byte, but for the frames that later commits
// change on purpose, named in same2cd-named.json (MERGE-2M2k: each run with its commit and why), each of which must be
// the frame the build it was measured on draws (SAME-2C: that build's mod run in a child too, COMET_MEASURED).
//   COMET_BASE=<a mod folder> node tests/mod/same2cd.mjs   (COMET_REEL=<folder>, SAME_N=n, SAME2CD_NAMED=<file> or 0,
//   COMET_MEASURED=<folder>[:<folder>…]: each a folder of builds by full id, <id>/mod/mods/comet, or one mod folder)
//   (SAME2CD_INFO=<file>: a child's scene, mod sum and frames as JSON, SAME2CD_KINDS=1 with each frame's kinds: tests/mod/
//   same2cd-measure.py measures the named differences for a merge with them.)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { world, S, loadMod, MOD, herdrDrawsAll } from "./harness.mjs";
// ((SAME-2C) Comet's own work timed on the clock this scene moves (the harness's Date.now), never the machine's:
// changes.js applies an answer in slices of APPLY_SLICE_MS by performance.now, so on a busy machine a slice cut sooner
// lands a picture a frame later and the frames differ from a quiet run's (with a clock that moves 11 ms a read, 332 of the
// look-alike's 389 frames and 425 of his reel's 428 differ; on this clock none do, as on a quiet Mac). Every child runs
// this file, so the base, the measured builds and the build checked all draw as on a machine with time to spare.)
performance.now = () => Date.now();
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

const BASE = process.env.COMET_BASE ?? null, OUT = process.env.SAME2CD_OUT ?? null, INFO = process.env.SAME2CD_INFO ?? null;
const REEL = process.env.COMET_REEL ?? null, N = Number(process.env.SAME_N ?? (REEL ? 120 : 60)), OLD = process.env.SAME2CD_OLD === "1";
// ((MERGE-2M2k) The frames that differ from the base's by design are named in same2cd-named.json beside this file (or the
// file SAME2CD_NAMED gives; SAME2CD_NAMED=0 names none): by scene, each run of frames with the commit that makes it and
// why, so a merge that brings more such commits only swaps its ranges there. The run then passes only when exactly the
// named frames differ: every other frame the base's to the byte, and every named one not (the difference still shows).
// ((SAME-2C, REV-MERGE-2M2k's issue 1) And each named frame the very frame the build it names as measured draws: a run of
// frames named only "differs" let any drawing pass there (meters at half their life after a spell, meters off their rows
// at a red-row move). Each entry gives that build by full id (`measured`), the list each build's mod files' sum (`mods`).)
const NAMED_FILE = process.env.SAME2CD_NAMED === "0" ? null : process.env.SAME2CD_NAMED || fileURLToPath(new URL("./same2cd-named.json", import.meta.url));
const CHILD = Boolean(OUT || INFO);
// ((SAME-2C) A mod folder's identity: the sha256, by name, of each top-level .js file in it, the files the harness loads
// (harness.mjs loadMod) and so all that decides its frames here. (SAME-2Cb) sumOf: the same sum over the files named.)
const jsOf = dir => readdirSync(dir).filter(f => f.endsWith(".js")).sort();
const sumOf = (dir, names) => { const h = createHash("sha256"); for (const f of [...names].sort()) h.update(`${f}\0${createHash("sha256").update(readFileSync(join(dir, f))).digest("hex")}\n`); return h.digest("hex"); };
const modSum = dir => sumOf(dir, jsOf(dir));
// (A build's frames, scene and mod sum, from this scene run in a child with that build's mod: one process can't load two
// copies of the mod. The child takes this environment, SAME2CD_OLD and COMET_REEL too.)
const child = (dir, who) => {
  const d = mkdtempSync(join(tmpdir(), "same2cd-")), f = join(d, "info.json");
  try {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, COMET_MOD: dir, SAME2CD_INFO: f, SAME2CD_OUT: "", SAME2CD_KINDS: "" }, encoding: "utf8", maxBuffer: 64 << 20 });
    assert.equal(r.status, 0, `${who}'s run (COMET_MOD=${dir}) ended ${r.status}: ${(r.stderr || r.stdout).slice(-600)}`);
    return JSON.parse(readFileSync(f, "utf8"));
  } finally { rmSync(d, { recursive: true, force: true }); }
};
const short = id => String(id).slice(0, 8);
// ((SAME-2C) What each frame draws, by kind, for same2cd-measure.py's words on a difference (SAME2CD_KINDS=1, in a
// child's SAME2CD_INFO): the drawn tree cut at every node with an id, each such part (its own kind and ops, and its kids
// up to the next id, an id'd kid by its id alone) gathered by its id's kind (the part before ':' or '~': meter, life,
// row, files-row…; an id of any other shape "other"; the parts above every id "root"), and per kind its count and one
// hash of its parts. Two frames then differ exactly in the kinds whose count or hash differ, and nothing but kinds,
// counts and hashes is written (no path a row's id holds).)
const KINDS = process.env.SAME2CD_KINDS === "1", kinds = [];
const kindOf = id => { if (id === undefined) return "root"; const k = String(id).split(/[:~]/)[0]; return /^[a-z][a-z0-9-]{0,39}$/.test(k) ? k : "other"; };
const kindsOf = tree => {
  const by = new Map(), idOf = n => (n?.o ?? []).find(o => Array.isArray(o) && o[0] === "id")?.[1];
  const cut = (n, top) => {
    if (n == null || typeof n !== "object") return n;
    const id = idOf(n);
    if (!top && id !== undefined) { part(n, id); return ["@", String(id)]; }
    return { k: n.k, o: n.o, c: (n.c ?? []).map(c => cut(c, false)) };
  };
  const part = (n, id) => { const k = kindOf(id); let L = by.get(k); if (!L) by.set(k, L = []); L.push(JSON.stringify([String(id), cut(n, true)])); };
  part(tree, idOf(tree));
  const out = {};
  for (const k of [...by.keys()].sort()) { const L = by.get(k).sort(); out[k] = [L.length, createHash("sha256").update(L.join("\n")).digest("hex").slice(0, 16)]; }
  return out;
};
let base = null, baseRun = null, NF = null, named = [], at = new Map();
const mine = modSum(MOD), measured = new Map();
if (BASE && !CHILD) {
  // ((SAME-2C, REV-MERGE-2M2k's issue 2) The list's frames are named against its own base, so COMET_BASE must be that
  // build: its .js files must sum to what the list's `mods` gives for `base` (a full id), or nothing runs. And
  // SAME2CD_NAMED=0 (every frame the base's) is refused against this file's own base: there a build that lost a named
  // change draws the base's frames again and would pass.)
  const DEFAULT = fileURLToPath(new URL("./same2cd-named.json", import.meta.url)), baseSum = modSum(BASE);
  NF = NAMED_FILE ? JSON.parse(readFileSync(NAMED_FILE, "utf8")) : null;
  if (NF) {
    const B = NF.base, want = NF.mods?.[B];
    assert(/^[0-9a-f]{40}$/.test(String(B ?? "")) && /^[0-9a-f]{64}$/.test(String(want ?? "")), `${NAMED_FILE}: no base by full id with its mod files' sum ("base": the 40 hex digits of the build its frames are named against, "mods": {that id: its sha256})`);
    assert(baseSum === want, `COMET_BASE isn't the base ${NAMED_FILE.endsWith("/same2cd-named.json") ? "same2cd-named.json" : NAMED_FILE} names its frames against: its files' sum is ${short(baseSum)}, ${short(B)}'s (${B}) ${short(want)}. Give that build's mod (git archive ${B} mod), or for another base a list named against it (SAME2CD_NAMED=<file>) or none (SAME2CD_NAMED=0)`);
    // ((SAME-2Cb, REV-SAME-2C's issue 7) `base_files` names the base's own .js files, so that SAME2CD_NAMED=0 below knows
    // the base by them too: on every run with the list they must be exactly COMET_BASE's.)
    assert(Array.isArray(NF.base_files) && JSON.stringify([...NF.base_files].sort()) === JSON.stringify(jsOf(BASE)), `${NAMED_FILE}: "base_files" isn't the base's own .js files (${jsOf(BASE).length} in COMET_BASE, ${Array.isArray(NF.base_files) ? NF.base_files.length : "none"} in the list): name them, as tests/mod/same2cd-measure.py measure --out writes them`);
  } else if (existsSync(DEFAULT)) {
    // ((SAME-2Cb, REV-SAME-2C's issue 7) Refused by the base's identity, not its exact sum alone: a COMET_BASE that holds
    // each of the base's own .js files (the list's `base_files`) byte for byte, whatever else it holds, is that base too
    // (the harness loads only what main.js and the suites import, so a file more draws nothing).)
    const D = JSON.parse(readFileSync(DEFAULT, "utf8")), want = D.mods?.[D.base];
    const bf = Array.isArray(D.base_files) && D.base_files.every(f => /^[\w-][\w.-]*\.js$/.test(String(f))) ? D.base_files : [];
    const holds = bf.length > 0 && bf.every(f => existsSync(join(BASE, f))) && sumOf(BASE, bf) === want;
    assert(baseSum !== want && !holds, `SAME2CD_NAMED=0 against same2cd-named.json's own base (${D.base}${baseSum !== want ? `: COMET_BASE holds each of its ${bf.length} .js files byte for byte, and ${jsOf(BASE).length - bf.length} more` : ""}) is refused: a build that lost a change the list names draws that base's frames again and would pass. Run with the list (no SAME2CD_NAMED)`);
  }
  // (The base's frames first; its run tells this scene's key, and so which entries and measured builds apply.)
  baseRun = child(BASE, "the base"); base = baseRun.frames;
  const scene = baseRun.scene;
  // ((MERGE-2M2l, the lead's call on two branches moving the same frames) An entry "by": "two branches" names frames both
  // branches it merges move, which neither branch's head draws (the merged build alone has both changes): its "measured"
  // is both branch heads, by full id, and its frames are checked only for differing: from the base's, and from each of
  // those builds' frames (where this build draws one branch's frame, the other branch's change is lost there). Every other
  // entry names one measured build, as before. TWO: such an entry.)
  named = (NF?.scenes?.[scene] ?? []).flatMap(({ frames: fr, commit, why, measured: M, by }) => String(fr).split(",").map(r => {
    const m = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(r), a = m ? +m[1] : NaN, b = m ? +(m[2] ?? m[1]) : NaN, two = by === "two branches";
    assert(m && b >= a && commit && why, `${NAMED_FILE}: scene ${scene}'s entry "${fr}" (${commit}) reads badly at "${r}" (frames "a-b, c", a commit and why)`);
    assert(by === undefined || two, `${NAMED_FILE}: scene ${scene}'s entry "${fr}" (${commit}) says "by": ${JSON.stringify(by)} (only "two branches" is read)`);
    assert(two ? Array.isArray(M) && M.length === 2 && M[0] !== M[1] && M.every(x => /^[0-9a-f]{40}$/.test(String(x))) : /^[0-9a-f]{40}$/.test(String(M ?? "")), two ? `${NAMED_FILE}: scene ${scene}'s entry "${fr}" (${commit}), by two branches, doesn't name both branch heads by full id ("measured": [the two builds' 40 hex digits])` : `${NAMED_FILE}: scene ${scene}'s entry "${fr}" (${commit}) names no measured build by full id ("measured": the 40 hex digits of the build its frames were measured on)`);
    for (const x of two ? M : [M]) assert(/^[0-9a-f]{64}$/.test(String(NF.mods?.[x] ?? "")), `${NAMED_FILE}: scene ${scene}'s entry "${fr}" (${commit}) was measured on ${x}, whose mod files' sum the list doesn't give ("mods": {"${x}": its sha256})`);
    for (let i = a; i <= b; i++) { assert(!at.has(i), `${NAMED_FILE}: scene ${scene} names frame ${i} twice (${at.get(i)} and ${commit})`); at.set(i, commit); }
    return [a, b, commit, why, M, two];
  }));
  // (Each measured build's frames: this run's own when its mod files are this build's, else its mod from COMET_MEASURED,
  // a folder of builds by full id (<id>/mod/mods/comet, as `git archive <id> mod` makes it) or the mod folder itself.)
  const places = String(process.env.COMET_MEASURED ?? "").split(":").filter(Boolean);
  for (const M of new Set(named.flatMap(e => e[5] ? e[4] : [e[4]]))) {
    const want = NF.mods[M];
    if (want === mine) {
      // ((SAME-2Cb, REV-SAME-2C's issue 6) Only the list's stored sum turns this child off, so COMET_MEASURED's folder of
      // that build by its id, when there is one, must sum to it too: a sum stored wrong (this build's, under another
      // build's id) is refused, never taken for that build's frames. pc.sh build checks every stored sum against its
      // commit's files.)
      const off = places.map(p => join(p, M, "mod", "mods", "comet")).filter(d => existsSync(join(d, "main.js"))).find(d => modSum(d) !== want);
      assert(!off, `${NAMED_FILE}'s stored sum for ${M}, ${short(want)}, is this build's files' sum, but COMET_MEASURED's folder of that build (${off}) sums to ${off ? short(modSum(off)) : ""}: the list's "mods" isn't that build's, so this build can't be taken for its own measured build (measure the list again: tests/mod/same2cd-measure.py writes "mods" from the builds it draws)`);
      measured.set(M, null); continue;
    }
    const dirs = places.flatMap(p => [join(p, M, "mod", "mods", "comet"), p]).filter(d => existsSync(join(d, "main.js")));
    const dir = dirs.find(d => modSum(d) === want);
    assert(dir, `the frames ${runsOf(named.filter(e => (e[5] ? e[4] : [e[4]]).includes(M)))} were measured on ${M}, and this build's mod isn't that build's (its files' sum ${short(mine)}, ${short(M)}'s ${short(want)}): give that build's mod as COMET_MEASURED (a folder holding ${M}/mod/mods/comet, made by git archive ${M} mod)${dirs.length ? `; COMET_MEASURED holds ${dirs.length === 1 ? "another build's mod" : "other builds' mods"} (its files' sum ${dirs.map(d => short(modSum(d))).join(", ")})` : ""}`);
    const run = child(dir, `the measured build ${short(M)}`);
    assert.equal(run.scene, scene, `the measured build ${short(M)}'s run drew scene ${run.scene}, the base's ${scene}`);
    measured.set(M, run.frames);
  }
}
function runsOf(es) { return es.map(([a, b]) => a === b ? `${a}` : `${a}-${b}`).join(", "); }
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
  // ((SAME-2C) From picture N + 4, after the return (the scene's end below), a cargo reads ~/.ssh/id_ed25519: its alert's
  // red rows come in with a move, so a red-row move (POLISH-2C's 2a1c6b49 takes it at once) is drawn in every scene.)
  const red = k > N + 3, SSH = `${HOME}/.ssh/id_ed25519`;
  if (red) outside.push({ path: SSH, did: "read", last: at - 40, sensitive: true, who: who("k-2@1", "read", at - 40) });
  return { comet: 1, kind: "picture", seq: 1000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: ["kiro"], depth: 7, depth_all: 7 }, files, outside, procs, alerts: red ? [{ path: SSH, proc: "k-2@1", at: at - 40 }] : [], unseen: red ? 1 : 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
};
const names = REEL ? readdirSync(REEL).filter(f => /^\d+\.json(\.gz)?$/.test(f)).sort().slice(0, N + 40) : null;
const { gunzipSync } = REEL ? await import("node:zlib") : {};
// ((MERGE-2M2k) Each picture served, hashed in order: the scene's id in same2cd-named.json's scenes. (SAME-2C,
// REV-MERGE-2M2k's issue 7) Each as the mod is handed it: his reel's parsed (so the same pictures stored or compressed
// otherwise are the same scene), the look-alike's as generated (so a change to looks() makes another scene, which this
// list names nothing in).)
const sceneSum = createHash("sha256");
const picOf = k => { const p = REEL ? (raw => ({ comet: 1, kind: "picture", ...JSON.parse((names[k].endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8")) }))(readFileSync(join(REEL, names[k]))) : looks(k); sceneSum.update(JSON.stringify(p)); return p; };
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
// renders never reached the hash (41 distinct frames of 308 on the look-alike, 160 with this).) ((POLISH-2Cd, REV-POLISH-2Cb's
// issue 5) Handlers are left out by the stub itself, as this file's head says: it keeps each `on_*` call in the node's
// `handlers`, never in its ops (stub.mjs element), and the hash reads ops and kids alone. cf28933d's filter of `on_*` ops
// changed no hash (all 308 the same without it: comet's root's on_hover, 80684da8, never was an op); dropped.)
const ser = n => {
  if (n == null || typeof n !== "object") return n;
  if (n.__entity) return ser(w.h.trees.get(n.view));
  const ops = (n.ops ?? []).map(o => Array.isArray(o) ? o.map(x => typeof x === "function" ? "f" : x) : o);
  return { k: n.kind ?? null, o: ops, c: (n.kids ?? []).map(ser) };
};
const frames = [];
let shown = true;
const frame = async ms => {
  await S.settle(); if (ms) await S.advance(ms); await S.settle();
  if (shown) { S.draw(pane); await S.settle(); const js = JSON.stringify(ser(w.h.trees.get(pane)), (_k, v) => typeof v === "function" ? "f" : v instanceof Map ? [...v] : v instanceof Set ? [...v] : v); frames.push(createHash("sha256").update(js).digest("hex").slice(0, 16)); if (KINDS) kinds.push(kindsOf(JSON.parse(js))); }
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
// ((SAME-2C) Then, on the look-alike, its red-row move (looks(): from picture N + 4): three pictures 0.5 s apart, drawn
// every 16 ms between them.)
if (!REEL) for (let i = 0; i < 3; i++) { await serve(); for (let t = 0; t < 400; t += 16) await frame(16); }
if (w.h.errors.length) throw w.h.errors[0];
const scene = `${REEL ? (OLD ? "reel-old" : "reel") : OLD ? "old" : "look"}:${N}:${sceneSum.digest("hex").slice(0, 16)}`;
if (OUT) { writeFileSync(OUT, JSON.stringify(frames)); process.exit(0); }
// ((SAME-2C) A child's answer: its scene's key, its mod's sum and its frames.)
if (INFO) { writeFileSync(INFO, JSON.stringify({ scene, mod: mine, frames, ...(KINDS ? { kinds } : {}) })); process.exit(0); }
if (!base) { console.log(`same2cd: ${frames.length} frames drawn (no COMET_BASE: nothing compared); first ${frames.slice(0, 3).join(" ")}`); process.exit(0); }
// ((MERGE-2M2k) This scene's named differences (NAMED_FILE above): every frame outside them the base's, none in them;
// (SAME-2C) each one in them the frame its measured build draws.)
assert.equal(scene, baseRun.scene, `this build drew scene ${scene}, COMET_BASE's run ${baseRun.scene}`);
const runs = xs => xs.reduce((r, i) => { if (r.length && i === r[r.length - 1][1] + 1) r[r.length - 1][1] = i; else r.push([i, i]); return r; }, []).map(([a, b]) => a === b ? `${a}` : `${a}-${b}`).join(", ");
assert.equal(frames.length, base.length, `Busy folders open off: ${frames.length} frames drawn, COMET_BASE's run drew ${base.length}`);
for (const [M, f] of measured) assert(f === null || f.length === frames.length, `Busy folders open off: ${frames.length} frames drawn, the measured build ${short(M)}'s run drew ${f?.length}`);
const past = [...at.keys()].filter(i => i >= frames.length).sort((x, y) => x - y);
assert(past.length === 0, `${NAMED_FILE}: scene ${scene} names frames past its ${frames.length}: ${runs(past)}`);
const unnamed = frames.flatMap((h, i) => h !== base[i] && !at.has(i) ? [i] : []);
const first = unnamed.length ? unnamed[0] : -1;
assert(first === -1, `Busy folders open off: frame ${first} of ${frames.length} differs from COMET_BASE's (${base.length} frames; ${frames[first]} against ${base[first]}) and isn't named (scene ${scene}${named.length ? "" : `, which ${NAMED_FILE ? "same2cd-named.json" : "SAME2CD_NAMED=0"} names none`}); all the frames that differ and aren't named: ${runs(unnamed)}`);
for (const [a, b, commit, why, M, two] of named) {
  // ((MERGE-2M2l) By two branches: each frame differs from the base's and from each branch head's (its own frames on that
  // build's files), else the change named there is lost (from both, or the other branch's).)
  if (two) {
    const lost = [], half = [];
    for (let i = a; i <= b; i++) {
      if (frames[i] === base[i]) { lost.push(i); continue; }
      const same = M.filter(x => (measured.get(x) ?? frames)[i] === frames[i]);
      if (same.length) half.push(`${i} (${same.map(short).join(", ")}'s frame)`);
    }
    assert(lost.length === 0, `Busy folders open off: the difference named at frames ${a}-${b}, by two branches (${commit}: ${why}), doesn't show at ${runs(lost)}: this build draws the base's frames there (${NF.base}, the list's base), so the changes named there are lost from this build (scene ${scene})`);
    assert(half.length === 0, `Busy folders open off: at frames ${half.slice(0, 8).join(", ")}${half.length > 8 ? ` and ${half.length - 8} more` : ""} of the difference named at ${a}-${b}, by two branches (${commit}: ${why}), this build draws one branch head's own frame, so the other branch's change named there is lost from this build, or the frame is that branch's alone and is named on its own build (tests/mod/same2cd-measure.py) (scene ${scene})`);
    continue;
  }
  // ((SAME-2Cb, REV-SAME-2C's issue 1) A named frame that the measured build itself draws as the base's is the list's
  // mistake (a range too wide, or one gone stale after a change to the tests or the scene), not a change lost from this
  // build. On the measured build's own files (no child: its frames are this build's) every such frame is that; a change is
  // lost only where the measured build draws otherwise than the base and this build doesn't.)
  const lost = [], stale = [], other = [], mm = measured.get(M), own = mm === null, mf = mm ?? frames;
  for (let i = a; i <= b; i++) {
    if (frames[i] === base[i]) (mf[i] === base[i] ? stale : lost).push(i);
    else if (frames[i] !== mf[i]) other.push(i);
  }
  const both = other.filter(i => mf[i] === base[i]);
  assert(lost.length === 0, `Busy folders open off: the difference named at frames ${a}-${b} (${commit}: ${why}) doesn't show at ${runs(lost)}: this build draws the base's frames there (${NF.base}, the list's base), where the build it was measured on (${M}) doesn't, so the change named there (${commit}) is lost from this build (scene ${scene})`);
  assert(other.length === 0, `Busy folders open off: ${other.length > 1 ? "frames" : "frame"} ${runs(other)} of the difference named at ${a}-${b} (${commit}: ${why}) ${other.length > 1 ? "aren't the frames" : "isn't the frame"} the build it was measured on draws (${M}): this build draws ${other.length > 1 ? "them" : "it"} otherwise than both COMET_BASE and that build (scene ${scene})${both.length ? `, and at ${runs(both)} that build draws the base's frames, so the list's range is wrong there too` : ""}. A drawing meant to differ there is measured again on the reviewed build that brings it, never on the build checked (whose frames would only name themselves: tests/mod/same2cd-measure.py refuses that), and named with its own reason.`);
  assert(stale.length === 0, `Busy folders open off: the list's range is wrong at ${runs(stale)} of the difference named at frames ${a}-${b} (${commit}: ${why}): the build it was measured on (${M}${own ? ", whose .js files this build has" : ""}) draws the base's frames there too (${NF.base}, the list's base), as this build does, so nothing named differs there and nothing is missing from this build. The range is too wide there, or went stale after a change to the tests or the scene: measure it again (tests/mod/same2cd-measure.py measure prints each run where ${short(M)} differs from the base) (scene ${scene})`);
}
const nN = named.reduce((s, [a, b]) => s + b - a + 1, 0);
// ((MEM-2C3) How the pane's asks were answered (changes, whole), so a run on the old engine shows which way it went.)
const asked = pane?.monitor?.changesN ?? null;
console.log(`PASS: Busy folders open off: all ${frames.length} frames of a pane drawn, off screen 6 s and back, byte for byte COMET_BASE's${NF ? ` (${short(NF.base)}, the list's base)` : ""}${nN ? ` but the ${nN} named, which all differ and are each the frame its measured build draws${named.some(e => e[5]) ? ", those by two branches checked only for differing (from the base and from both branch heads)" : ""} (${named.map(([a, b, c, , , two]) => `${a}-${b} ${c.replaceAll(" ", "+")}${two ? " by two branches" : ""}`).join(", ")}; measured on ${[...measured].map(([M, f]) => `${short(M)}${f === null ? ", this mod's own files, so its named frames were checked only for differing from the base" : ""}`).join("; ")})` : ""} (${REEL ? "his own pictures" : "the look-alike"}, ${N} pictures${OLD ? ", his old engine" : ""}; asked ${JSON.stringify(asked)})`);
console.log("same2cd: 1 passed");
