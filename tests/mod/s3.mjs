// Part SPEED-3 (round 2, Dec 12 2026): a busy picture's work from what changed, so it's really fast; behaviour and looks
// exactly as they were (each section compares the delta's way with the whole way, picture by picture).
//   1. the files Inspector's rows from what changed (files.js deltaRows, tree.js's L.rowLog): the rows filesRows makes
//      afresh, layout by layout, over made-up series (processes coming, going and recoloured, programs outside, alerts
//      coming and going on any file, deletions, sensitive files, a busy folder, entries leaving, the same picture laid
//      out again later, gaps in the log, the stages' copies of the cache kept or let go, a held tree's layout now and
//      then), given whole and as changes (changes.js's Book, the fake engine's E10 rules), and E10's replay as changes.
// Run: node tests/mod/s3.mjs [SECTIONS] (e.g. 1,2); COMET_S3_REPLAY=<comet-core replay --every 0.25 output> adds E10's
// replay (/tmp/s3/e10-replay.jsonl when it's there); COMET_MOD=<a mod folder>: the planted bugs' copy (muts-s3.json).
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { changesSeries } from "./fakecore.mjs";
import * as H from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
await H.loadMod();
const TR = await import(H.modFile("tree")), TV = await import(H.modFile("treevis")), VW = await import(H.modFile("view"));
const FR = await import(H.modFile("files")), CH = await import(H.modFile("changes")), ST = await import(H.modFile("stage")), PT = await import(H.modFile("point"));
let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };
const only = process.argv[2] ? new Set(process.argv[2].split(",").map(Number)) : null;
const on = n => !only || only.has(n);
const copy = x => JSON.parse(JSON.stringify(x));
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const pick = (R, a) => a[Math.floor(R() * a.length)];
const KINDS = ["read", "write", "new"];
// (The visible set as the monitor asks for it in tree mode.)
const FILTERS = now => ({ now, find: "", ids: undefined, kinds: null, count: null, rank: "busiest", pick: null, whole: false, ticks: undefined, places: "fixed", own: true, track: null, point: null });

// A made-up busy build, every STEP ms (whole pictures as an engine sends them: plain folders before their files, an
// engine's folded folder before what's in it): NP paths in the space (a deep target/debug/deps of BIG files that folds
// busy in the tree, chains src/a/b/c), ~/ and $TMPDIR/ and /etc outside; processes start, end and leave the picture, each
// with a hue that now and then changes (a programs outside the space: outside, gray), several of them touching one file
// (its kinds' colours); files deleted, turned sensitive, left out of a picture now and then; alerts on sensitive files and
// on any other now and then, coming and going.
export function* buildSeries(seed, o = {}) {
  const R = rng(seed), NP = o.paths ?? 120, BIG = o.big ?? 70, step = o.step ?? 250, n = o.pictures ?? 40;
  const dirs = ["src", "src/a/b/c", "docs", "target/debug", "tests/it"];
  const paths = [
    ...Array.from({ length: BIG }, (_, i) => `target/debug/deps/lib${i}.rlib`),
    ...Array.from({ length: NP }, (_, i) => i % 9 === 8 ? `~/.cargo/registry/c${i % 3}/f${i}.rs` : i % 9 === 7 ? `$TMPDIR/rift-${i % 4}/f${i}.o` : i % 23 === 5 ? `/etc/f${i}.conf` : `${dirs[i % dirs.length]}/f${i}.${i % 3 ? "rs" : "o"}`),
    // (Names with a long digit run and with an ellipsis: their rows' words aren't the path's own.)
    "target/debug/build/x-1765500000123/out.o", "$TMPDIR/rift-where-123456789012-1/a.o", "docs/a\u2026-\u2026b.md",
  ];
  const ent = new Map(), procs = [];
  let at = 1_000_000, pid = 0;
  const hue = () => `#${Math.floor(R() * 0xffffff).toString(16).padStart(6, "0")}`;
  for (let k = 1; k <= n; k++) {
    at += step;
    const quiet = o.quiet && R() < o.quiet;
    if (!quiet && (R() < 0.35 || !procs.length)) procs.push({ id: `p${++pid}@1`, name: pick(R, ["cargo", "rustc", "rg", "kiro", "zsh"]), running: true, files: [], started: at, parent: null, terminal: "t1", hue: hue(), outside: R() < 0.1 });
    if (!quiet) for (const pr of procs) { if (pr.running && R() < 0.1) { pr.running = false; pr.ended = at - Math.floor(R() * step); } if (R() < (o.recolour ?? 0.04)) pr.hue = hue(); if (R() < 0.02) delete pr.hue; }
    if (!quiet) for (let i = procs.length - 1; i >= 0; i--) if (!procs[i].running && R() < 0.12) procs.splice(i, 1);
    if (!procs.length) procs.push({ id: `p${++pid}@1`, name: "sh", running: true, files: [], started: at, parent: null, terminal: "t1", hue: hue() });
    const touches = quiet ? 0 : Math.floor(R() * (o.burst ?? 40));
    for (let t = 0; t < touches; t++) {
      const p = R() < 0.4 ? paths[Math.floor(R() * BIG)] : pick(R, paths), pr = pick(R, procs), did = pick(R, KINDS), w = at - Math.floor(R() * step);
      const e = ent.get(p) ?? { path: p, who: [] };
      e.last = Math.max(e.last ?? -Infinity, w); e.did = did; delete e.gone;
      const row = e.who.find(x => x[0] === pr.id && x[1] === did);
      if (row) { row[2]++; row[3] = Math.max(row[3], w); } else e.who.push([pr.id, did, 1, w]);
      e.who.sort((a, b) => b[3] - a[3]); e.who.length = Math.min(e.who.length, 4);
      if (R() < 0.04) e.gone = w;
      if (R() < (o.sens ?? 0.015) && !p.startsWith("$")) e.sensitive = true;
      ent.set(p, e);
      const f = pr.files.find(x => x[0] === p);
      if (f) f[2] = w; else pr.files.push([p, 1, w]);
      if (pr.files.length > 30) pr.files.shift();
    }
    // (A touch time moved alone now and then (the engine's lines a little out of order), a kind changed without a touch.)
    if (o.marks && !quiet) for (const e of ent.values()) if (R() < 0.03 && e.who.length) { const w = pick(R, e.who); if (R() < 0.5) w[1] = pick(R, KINDS); else w[3] = Math.min(e.last, w[3] + 1); }
    const shown = [...ent.values()].filter(e => !(typeof e.gone === "number" && at - e.gone > 10000) && (quiet || R() > (o.drop ?? 0.03)));
    const files = [], outside = [], seen = new Set();
    const addDir = d => { if (seen.has(d)) return; const up = d.includes("/") ? d.slice(0, d.lastIndexOf("/")) : null; if (up) addDir(up); seen.add(d); files.push({ path: d, folder: true }); };
    for (const e of shown.sort((a, b) => a.path < b.path ? -1 : 1)) {
      const c = copy(e);
      if (/^(~|\$TMPDIR|\/)/.test(e.path)) { outside.push(c); continue; }
      addDir(e.path.slice(0, e.path.lastIndexOf("/")));
      files.push(c);
    }
    const alerts = [...ent.values()].filter(e => e.sensitive && (o.alertsStay || R() < 0.7)).map(e => ({ path: e.path, proc: procs[0]?.id ?? null, kind: "write", at }));
    if (!quiet && R() < (o.alertAny ?? 0.25) && ent.size) alerts.push({ path: pick(R, [...ent.keys()]), proc: procs[0]?.id ?? null, kind: "read", at });
    yield { comet: 1, kind: "picture", seq: k, run: o.run ?? 7, at, space: { id: o.space ?? "s1", name: "made-up", folder: "/x/made-up", home: "/x", tmp: "/x/T" },
      files, files_left: 0, outside, outside_left: 0, procs: procs.map(p => ({ ...copy(p), files: p.files.map(f => [...f]) })), alerts, unseen: alerts.length, hidden_reads: 0, missed: 0 };
  }
}
// The series as the loop takes it: whole pictures, or (CHANGES) the first whole and each next one the changes against
// the one before (the fake engine's E10 rules), through changes.js's Book: the pictures the mod takes, with their delta.
export function asTaken(list, changes) {
  const X = changesSeries([Infinity, Infinity]), B = new CH.Book(), out = [];
  let was = null;
  for (const p of list) {
    const b = X.build(copy(p));
    const pic = changes && was !== null ? B.apply(X.changes(was, b.seq), "[]") : B.whole({ comet: 1, kind: "picture", ...copy(b) }, "[]");
    assert(pic, `(the Book took picture ${b.seq}: ${B.why})`);
    out.push(pic);
    was = b.seq;
  }
  return out;
}
// E10's replay (comet-core replay --every 0.25 lines, one picture per seq), when given.
const REPLAY_AT = process.env.COMET_S3_REPLAY ?? "/tmp/s3/e10-replay.jsonl";
export const REPLAY = existsSync(REPLAY_AT) ? (() => { const seen = new Set(); return readFileSync(REPLAY_AT, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(p => !seen.has(p.seq) && seen.add(p.seq)); })() : null;

// ---- 1. the files Inspector's rows from what changed: those filesRows makes afresh ---------------------------------
// (Whether filesRows' last answer for cache C came from what changed alone (deltaRows keeps no records in order).)
const viaDelta = C => C.recs === null && C.depOut === C.out && C.dep instanceof Map;
if (on(1)) {
  let n = 0, nd = 0, held = 0, copies = 0;
  const chain = (pics, o = {}) => {
    const Hh = new VW.Health(), R = rng(o.seed ?? 5);
    let C = new FR.FilesCache(), before = null, group = true, hold = null;
    for (const pic of pics) {
      const V = TV.treeVisible(pic, { ...FILTERS(pic.at), health: Hh }), log = TV.logOf(pic);
      // (The same picture laid out again later now and then: a relayout (a life's end).)
      for (const now of R() < 0.2 ? [pic.at, pic.at + 600, pic.at + 9500] : [pic.at]) {
        if (o.groups && R() < 0.05) group = !group;
        // (SPEED-2a's stages: a staged picture's tree from a copy of the layout before (stage.js beforeOf), its rows in a
        // copy of the cache (cacheCopy), the copy taken (the commit) or let go (another picture came first).)
        const staged = o.copies && R() < 0.3, B = staged ? ST.beforeOf(before) : before;
        const L = TR.treeLayout(pic, { now, rowlife: 10, foldto: 1, width: 1200, before: B, visible: V, log, group });
        const lg = o.gaps && R() < 0.1 ? null : log, D = staged ? ST.cacheCopy(C) : C;
        // (The pointer resting on the tree now and then, for a few pictures (main.js treeHeldOf): each layout as the hold
        // made from the layout before its first shows it (point.js heldTree: its own rowOf, the held rows' keys), its rows
        // made in the cache as the monitor makes them; the layout after it is the tree's own again.)
        if (o.holds && !hold && before && !staged && R() < 0.12) hold = { H: PT.treeHold(before, "k"), n: 1 + Math.floor(R() * 4) };
        if (hold && !staged) {
          const Lh = PT.heldTree(hold.H, L);
          assert.deepEqual(FR.filesRows(Lh, pic, { cache: C, log: lg, group }), FR.filesRows(Lh, pic, { group }), `${o.name} picture ${pic.seq}: a held tree's rows`);
          held++;
          if (--hold.n <= 0) hold = null;
          before = L;
          continue;
        }
        const a = FR.filesRows(L, pic, { cache: D, log: lg, group }), b = FR.filesRows(L, pic, { group });
        assert.deepEqual(a, b, `${o.name} picture ${pic.seq} at +${now - pic.at}${staged ? " (staged)" : ""}: the rows from what changed are those made afresh`);
        assert.equal(FR.filesRows(L, pic, { cache: D, log: lg, group }), a, `${o.name} picture ${pic.seq}: the same layout again, the rows made for it`);
        if (viaDelta(D)) nd++;
        n++;
        if (staged) { copies++; if (R() < 0.3) continue; C = D; }
        before = L;
      }
    }
  };
  for (let s = 1; s <= 9; s++) for (const changes of [false, true]) {
    const list = [...buildSeries(s + 300, { pictures: 40, marks: s % 2 === 0, big: s === 9 ? 300 : s % 3 === 0 ? 120 : 70, burst: s === 9 ? 150 : undefined, step: s === 9 ? 150 : undefined, sens: s === 9 ? 0 : undefined, recolour: s === 4 ? 0.3 : undefined, alertAny: s === 5 ? 0.8 : undefined, quiet: s === 6 ? 0.3 : undefined })];
    chain(asTaken(list, changes), { name: `seed ${s}${changes ? " (changes)" : ""}`, seed: s, gaps: s > 6 && s < 9, copies: s % 2 === 1, holds: s % 2 === 1 || s === 4, groups: s === 2 });
  }
  if (REPLAY) chain(asTaken(REPLAY, true), { name: "E10's replay (changes)", seed: 31, copies: true });
  assert(nd > n * 0.6, `(most from what changed: ${nd} of ${n})`);
  pass(`1: the files Inspector's rows from what changed are those made afresh (${n} layouts, ${nd} from what changed, ${copies} staged copies, ${held} held trees; processes coming, going and recoloured, alerts coming and going, gaps, groups switched, pictures whole and as changes${REPLAY ? ", E10's replay" : ""})`);
}


// ---- 2. (the lead) changes against another --unfold list's picture don't stop --changes: a folder opened or closed in a
// quiet stretch (the engine built that list's picture at the same seq before: changes against it, a misfit) asks a whole picture
// as before, but three of them no longer stop --changes for the run; three digests that don't check out still do -------
if (on(2)) {
  const { world, riftSpace } = H;
  const RS = riftSpace(), list = [...buildSeries(702, { pictures: 6, big: 30, paths: 40 })].map(p => ({ ...p, space: { id: RS.id, name: RS.name, folder: RS.folder } }));
  // (Two worlds fed alike: the fake answering --changes by E10's rules, and one answering every --changes call with the
  // whole picture it built for that list and seq (E10's series, each seq built once: the same pictures, no misfits).)
  const run = async (mode, bad = false) => {
    const w = await world({ pics: [], history: 300, spaces: [RS], start: false });
    w.core.changes = mode;
    w.open();
    const m = w.monitor();
    let cur = [], t = list[0].at;
    m.nav.unfolds = () => cur;
    const took = [];
    const settle = async () => { for (let i = 0; i < 6; i++) await w.frame(5); };
    for (const p of list.slice(0, 3)) { await w.frame(Math.max(0, p.at - t)); t = p.at; w.core.push({ ...copy(p), comet: 1, kind: "picture" }); await settle(); took.push(m.pic); }
    // (The quiet stretch: no new picture, five folder toggles a second apart, each asked at once: the call after each one's
    // whole picture (waiting 2 s for something new) is left aside by the next, so the misfits come in a row. ((M8) E10c's
    // rule (the E10b review's finding 2): a list whose series never built that seq gets a whole picture, no misfit; the
    // case it leaves open is a list whose series built it before (a toggle back): changes against that series' picture,
    // a misfit. So the toggles go back and forth between two lists: the first whole, the next four misfits.)
    for (const u of [["target"], [], ["target"], [], ["target"]]) { cur = u; m.askNow(); await settle(); took.push(m.pic); await w.frame(1000); }
    await w.frame(2500); await settle();
    const quiet = { misfits: m.changesN.misfit, stopped: m.noChanges, last: w.core.calls.filter(c => c[0] === "next").at(-1) };
    for (const p of list.slice(3)) { await w.frame(Math.max(0, p.at - t)); t = p.at; w.core.push({ ...copy(p), comet: 1, kind: "picture" }); await settle(); took.push(m.pic); }
    const end = { noChanges: m.noChanges, n: { ...m.changesN }, stopped: m.changesLog.some(x => x.kind === "stopped") };
    // (Then three digests that don't check out, running: --changes stopped as before.)
    let badEnd = null;
    if (bad) {
      w.core.changesBad = true;
      for (let k = 1; k <= 4; k++) { t += 250; w.core.push({ ...copy(list.at(-1)), seq: list.at(-1).seq + k, at: t, comet: 1, kind: "picture" }); await w.frame(250); await settle(); }
      badEnd = { noChanges: m.noChanges, n: { ...m.changesN }, stopped: m.changesLog.some(x => x.kind === "stopped") };
    }
    if (w.h.errors.length) throw w.h.errors[0];
    return { took, quiet, end, badEnd };
  };
  const A = await run(true, true), B = await run("whole");
  assert(A.quiet.misfits >= 3 && !A.quiet.stopped && A.quiet.last.includes("--changes"), `five folder toggles in a quiet stretch: misfits (${A.quiet.misfits}), --changes kept (${A.quiet.last.slice(3).join(" ")})`);
  assert(!A.end.noChanges && A.end.n.changes > 0 && !A.end.stopped, `--changes on to the end (${JSON.stringify(A.end.n)})`);
  const pics = r => r.took.map(p => p && JSON.stringify([p.seq, ...[p.files, p.outside].map(l => l.map(e => { const { v: _v, ...x } = e; return JSON.stringify(x); }).sort())]));
  assert.deepEqual(pics(A), pics(B), "the same pictures as whole answers give, picture by picture");
  assert(A.badEnd.noChanges && A.badEnd.stopped, `three digests that don't check out: --changes stopped (${JSON.stringify(A.badEnd.n)})`);
  pass(`2: changes against another --unfold list's picture ask whole without stopping --changes (${A.quiet.misfits} folder toggles in a quiet stretch, the same ${A.took.length} pictures as whole answers); three bad digests running still stop it`);
}


// ---- 3. the tree's busy rows from what changed (tree.js keptOf/keptPatch): a folder shown as one row keeps its paths and
// kinds, patched by what came on, went off or changed kind below it, not made again whenever anything below changed; the
// layout is the whole path's (t2.mjs 7c's signature: rows, lights, +N, busy counts and kinds, members, rowOf) -----------
if (on(3)) {
  const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const sig = L => JSON.stringify([L.rows.map(r => [r.key, r.name, r.depth, r.kind, r.live, r.gray, r.busy && [r.busy.count, r.busy.kinds, Math.round(r.busy.meter * 1e3)], Math.round(r.meter * 1e3), r.color, r.did,
    r.folded, [...r.members].sort(), r.sens, r.sensIn, r.ends, r.by, r.chain, r.space, r.open, r.more, r.group]), [...L.rowOf].sort((a, b) => byText(a[0], b[0])), L.spaces.map(x => [x.key, x.joined])]);
  // (Every live path in one row's members, each with that row in rowOf, and nothing else in rowOf.)
  const exact = (L, where) => {
    const of = new Map();
    for (const r of L.rows) for (const p of r.members ?? []) { assert(!of.has(p), `${where}: ${p} in two rows`); of.set(p, r.key); }
    assert.equal(L.rowOf.size, of.size, `${where}: rowOf holds the rows' paths alone (${L.rowOf.size} for ${of.size})`);
    for (const [p, k] of of) assert.equal(L.rowOf.get(p), k, `${where}: ${p}'s row`);
  };
  let n = 0, patched = 0, kept = 0, again = 0, busy = 0, closedN = 0;
  const chain = (pics, o = {}) => {
    const Hh = new VW.Health(), R = rng(o.seed ?? 3);
    let bq = null, bw = null;
    for (const [k, pic] of pics.entries()) {
      const V = TV.treeVisible(pic, { ...FILTERS(pic.at), health: Hh }), log = TV.logOf(pic);
      for (const now of R() < 0.2 ? [pic.at, pic.at + 600, pic.at + 9500] : [pic.at]) {
        // ((MOD-2C4d, the review of mod-2c-truth's issue 15) Closed by hand with a close record against every program of the
        // series (a bare `false` is a close against nobody since MOD-2C4's item 7: the first touch inside opened it, and
        // seed 4 had no closed row).)
        const x = { now, rowlife: 10, foldto: o.foldto ?? 1, cap: o.cap, width: 1200, open: o.close !== undefined && k >= o.close.k ? { "target/debug": o.close.rec } : {} };
        // (A staged picture's tree laid out from a copy of the layout before and let go now and then (stage.js: begun
        // again after a relayout): the same picture laid out again from that layout.)
        if (o.letGo && bq && R() < 0.2) { TR.treeLayout(pic, { ...x, before: ST.beforeOf(bq), visible: V, log }); again++; }
        const q = TR.treeLayout(pic, { ...x, before: o.copies && bq ? ST.beforeOf(bq) : bq, visible: V, log }), w = TR.treeLayout(pic, { ...x, before: bw, visible: { ...V, held: new Set(["\u0000none"]) } });
        assert(q.ix && !w.ix, "(the index, then the whole path)");
        assert.equal(sig(q), sig(w), `${o.name} picture ${pic.seq} at +${now - pic.at} ms: the busy rows from what changed lay out what the whole path does`);
        exact(q, `${o.name} picture ${pic.seq}`);
        if (q.row.get("target/debug")?.closed) closedN++;
        for (const r of q.rows) { const nd = r.busy ? q.nodes.get(r.real) : null; if (r.busy) busy++; if (nd?.mb === r.members) { if (nd.mw === q.ix.w) patched++; else if (bq?.row?.get(r.key)?.members === r.members) kept++; } }
        bq = q; bw = w; n++;
      }
    }
  };
  // (Seeds 9 and 10: a build's deps folder of 300 files, 150 touches a picture, no file turning sensitive (a folder
  // holding one never folds): busy rows on most layouts.)
  for (let s = 1; s <= 10; s++) for (const changes of [false, true]) {
    const list = [...buildSeries(s + 500, { pictures: 40, marks: s % 2 === 0, big: s >= 9 ? 300 : s % 3 === 0 ? 160 : 90, burst: s >= 9 ? 150 : s === 3 ? 90 : 40, quiet: s === 6 ? 0.3 : undefined, step: s >= 9 ? 150 : undefined, sens: s >= 9 ? 0 : undefined })];
    // ((CLOSE-RUNS) A close record holds run keys: every circle's (the fake engine keys a circle's one run by its id).)
    const close = s === 4 ? { k: 20, rec: { runs: [...new Set(list.flatMap(p => p.procs.map(x => x.id)))], at: list[19].at } } : undefined;
    chain(asTaken(list, changes), { name: `seed ${s}${changes ? " (changes)" : ""}`, seed: s, copies: s % 2 === 1, letGo: s % 3 !== 0, cap: s === 5 ? 5 : undefined, foldto: s === 7 ? "top" : undefined, close });
  }
  if (REPLAY) chain(asTaken(REPLAY, true), { name: "E10's replay (changes)", seed: 41, copies: true, letGo: true });
  // (Without E10's replay (the Cloud Desktop's runs) the made-up series alone: fewer busy rows.)
  assert(patched > (REPLAY ? 100 : 60) && kept > 0 && patched + kept > busy * 0.6, `(busy rows' lists patched ${patched} times, kept whole ${kept}, of ${busy} busy rows in ${n} layouts)`);
  assert(closedN >= 20, `seed 4's target/debug closed by hand in its layouts from picture 20 (${closedN} layouts; 7b60af7's bare false: 0)`);
  pass(`3: a busy folder's paths and kinds kept and patched by what changed below it lay out what the whole path does (${n} layouts, ${busy} busy rows: ${patched} patched, ${kept} kept whole; staged copies, ${again} pictures let go and laid out again, the cap, fold to the top, a busy folder closed by hand, whole and as changes${REPLAY ? ", E10's replay" : ""}); rowOf holds the rows' paths alone`);
}


// ---- 4. (the lead, VR-PC2's re-asks) no ask names a picture older than the Book's while the Book's picture is being taken in
// stages: a picture that came while a relayout's staged job ran waits (queued) and is then taken in stages by that job's
// loop; the loop's asks meanwhile name the Book's picture, so no changes answer misfits and no whole picture is asked again
if (on(4)) {
  const { world, riftSpace, S } = H;
  const RS = riftSpace(), list = [...buildSeries(904, { pictures: 16, big: 50, paths: 60 })].map(p => ({ ...p, space: { id: RS.id, name: RS.name, folder: RS.folder } }));
  // (Each process's places since the picture before, as an engine sends them: kept as pushed, so the flow's are comparable.)
  for (const p of list) for (const pr of p.procs) pr.places = pr.files.filter(f => f[2] > p.at - 250).map(f => [f[0], "read", f[2]]);
  const run = async relays => {
    const w = await world({ pics: [], history: 300, spaces: [RS], start: false });
    w.core.changes = true;
    w.open();
    const m = w.monitor();
    // (Every picture and relayout as heavy as a busy build's on a slow computer: in stages, 60 ms between two.)
    const sc = m.stageCommit, rc = m.relayCommit, gap = m.stageGap, took = [];
    m.stageCommit = function (St, cx) { const r = sc.call(this, St, cx); this.workWas = 100; this.layWas = 100; took.push(St.pic); return r; };
    m.relayCommit = function (St, cx) { const r = rc.call(this, St, cx); this.layWas = 100; return r; };
    m.stageGap = async function (St, cx) { await cx.sleep(60); return gap.call(this, St, cx); };
    let t = list[0].at, k = 0;
    for (const [i, p] of list.entries()) {
      await w.frame(Math.max(0, p.at - t)); t = p.at;
      // (A relayout begun just before the picture comes (a Try switch written: relaySoon, staged): the picture waits.)
      if (relays && i > 0) { S.setShared("comet.try", { s3: ++k }); await w.frame(); }
      w.core.push({ ...copy(p), comet: 1, kind: "picture" });
      for (let j = 0; j < 20; j++) await w.frame(25);
    }
    for (let j = 0; j < 40; j++) await w.frame(25);
    const nexts = w.core.calls.filter(c => c[0] === "next"), first = nexts.findIndex(c => c.includes("--after"));
    const whole = nexts.slice(first).filter(c => c.includes("--changes") && !c.includes("--after")).length;
    if (w.h.errors.length) throw w.h.errors[0];
    return { took: took.filter(p => !p.__relay), misfits: m.changesN.misfit, whole, n: m.changesN, staged: took.length };
  };
  const A = await run(true), B = await run(false);
  assert.equal(A.misfits, 0, `no changes answer misfits (${JSON.stringify(A.n)})`);
  assert.equal(A.whole, 0, "no whole picture asked again after the first");
  const sig = r => [...new Map(r.took.map(p => [p.seq, p])).values()].map(p => JSON.stringify([p.seq, ...[p.files, p.outside].map(l => l.map(e => { const { v: _v, ...x } = e; return JSON.stringify(x); }).sort()), p.procs.map(pr => [pr.id, pr.places])]));
  assert.deepEqual(sig(A), sig(B), "the same pictures and places as without the relayouts");
  pass(`4: a picture taken in stages after a relayout's staged job: the asks meanwhile name the Book's picture (${A.took.length} pictures, ${JSON.stringify(A.n)}: no misfit, no whole picture asked again), the same pictures and places as without the relayouts`);
}


// ---- 5. what's left of the history and the commit (item 4): History.rows patched by its journal = every entry sorted
// afresh (two spaces with the same paths, times shared, alerts seen, clears, the History setting changing, the caps);
// files.js kindsOf = the one before; the files Inspector's describe (its gray filter and history copies kept) = made anew --
if (on(5)) {
  const HM = await import(H.modFile("history"));
  const cmp = t => (a, b) => t(b) - t(a) || (String(a.id ?? a.path) < String(b.id ?? b.path) ? -1 : 1);
  const fresh = (h, spaces, which, t) => { const out = []; for (const id of spaces) { const S = h.by.get(id); if (S) for (const x of S[which].values()) out.push(x); } return out.sort(cmp(t)); };
  let takes = 0, patched = 0, capped = false;
  for (let sd = 1; sd <= 10; sd++) {
    const R = rng(sd + 900), h = new HM.History(), A = "sa", B = "sb", spaces = [A, B];
    const list = [...buildSeries(sd + 950, { pictures: sd === 3 ? 30 : 50, paths: sd === 3 ? 900 : 120, big: sd === 3 ? 1500 : 60, burst: sd === 3 ? 500 : 50, step: sd === 3 ? 1000 : 400 })];
    let keep = sd % 3 === 1 ? 10 : 300;
    for (const [k, pic] of list.entries()) {
      // (Every touch's time a whole second now and then: many rows of one time, the same paths in both spaces.)
      const p2 = R() < 0.3 ? JSON.parse(JSON.stringify(pic), (key, v) => key === "last" && typeof v === "number" ? Math.floor(v / 1000) * 1000 : v) : pic;
      const now = pic.at + (R() < 0.2 ? 12000 : 0), alerts = new Set(pic.alerts.slice(0, R() < 0.5 ? 1 : 0).map(a => a.path));
      if (R() < 0.04) keep = pick(R, [10, 30, 300]);
      const o = { keep, life: 10, color: id => `#${id}`, skip: pr => pr.name === "sh", alerts, alive: R() < 0.5 ? (x => x.length % 3 === 0) : null };
      h.take(A, p2, now, o); h.take(B, R() < 0.5 ? p2 : pic, now, o);
      if (h.by.get(A)?.files.size >= HM.HIST_FILES) capped = true;
      if (R() < 0.03) h.clear([R() < 0.5 ? A : B], now);
      if (R() < 0.02) h.drop(B);
      for (const sp of [[A], [B], spaces]) for (const [w, t] of [["files", x => x.last], ["procs", x => x.ended]]) {
        const before = h.memo?.get(`${w}\u0000${sp.join("\u0001")}`), got = w === "files" ? h.files(sp) : h.procs(sp), want = fresh(h, sp, w, t);
        assert(got.length === want.length && got.every((x, i) => x === want[i]), `seed ${sd} take ${k} ${w} of ${sp}: the journal's order is every entry's sorted afresh (${got.length} / ${want.length})`);
        assert(got.every(x => h.by.get(x.space)?.[w].get(w === "files" ? x.path : x.id) === x), `seed ${sd} take ${k} ${w}: each entry names its space`);
        const after = h.memo?.get(`${w}\u0000${sp.join("\u0001")}`);
        if (before && after && before.jr === after.jr && before.rev !== after.rev && after.ok) patched++;
      }
      takes++;
    }
  }
  assert(patched > takes && capped, `(orders patched: ${patched}, takes ${takes}; a cap reached: ${capped})`);
  // (At the cap: a picture that sets a few more files below the line lets the oldest go (prune's cap), the order patched.)
  {
    const h = new HM.History(), at = 5_000_000, o = { keep: 300, life: 10, color: () => null, skip: () => false, alerts: new Set(), alive: null };
    const old = n0 => Array.from({ length: n0 }, (_, i) => ({ path: `cap/f${i}.rs`, did: "read", last: at - 60000 + i, who: [["p1", "read", 1, at - 60000 + i]] }));
    h.take("sc", { at, seq: 1, space: { id: "sc" }, files: old(HM.HIST_FILES), outside: [], procs: [], alerts: [] }, at, o);
    assert.equal(h.files(["sc"]).length, HM.HIST_FILES, "(the cap's worth below the line)");
    const more = [...old(HM.HIST_FILES), ...Array.from({ length: 6 }, (_, i) => ({ path: `cap/g${i}.rs`, did: "write", last: at - 30000 + i, who: [["p2", "write", 1, at - 30000 + i]] }))];
    h.take("sc", { at: at + 100, seq: 2, space: { id: "sc" }, files: more, outside: [], procs: [], alerts: [] }, at + 100, o);
    const got = h.files(["sc"]), want = fresh(h, ["sc"], "files", x => x.last);
    assert(got.length === HM.HIST_FILES && got.length === want.length && got.every((x, i) => x === want[i]), `at the cap, six more: the oldest let go, the order patched as sorted afresh (${got.length} / ${want.length})`);
  }
  // (The History setting's age reached by the oldest few alone: they go (prune), the order patched.)
  {
    const h = new HM.History(), at = 9_000_000, o = { keep: 120, life: 10, color: () => null, skip: () => false, alerts: new Set(), alive: null };
    const files = Array.from({ length: 200 }, (_, i) => ({ path: `age/f${i}.rs`, did: "read", last: at - 60000 + i * 100, who: [["p1", "read", 1, at - 60000 + i * 100]] }));
    const P = t => ({ at: t, seq: 1, space: { id: "sg" }, files: files.map(e => ({ ...e })), outside: [], procs: [], alerts: [] });
    h.take("sg", P(at), at, o);
    const n0 = h.files(["sg"]).length;
    h.take("sg", P(at + 70450), at + 70450, o);
    const got = h.files(["sg"]), want = fresh(h, ["sg"], "files", x => x.last);
    assert(n0 === 200 && got.length === 195 && got.length === want.length && got.every((x, i) => x === want[i]), `the oldest five aged out: the order patched as sorted afresh (${n0} -> ${got.length} / ${want.length})`);
  }
  // (kindsOf: the one before (merge-r2c's), over odd entries: rows not lists, counts 0, NaN or negative, a kind "gone".)
  const oldKinds = e => { const n = { read: 0, write: 0, new: 0, gone: 0 }, who = Array.isArray(e?.who) ? e.who : null; if (who) for (const w of who) if (Array.isArray(w) && (w[1] === "read" || w[1] === "write" || w[1] === "new")) n[w[1]] += Math.max(1, Number(w[2]) || 0); if ((!who || !who.length) && (e?.did === "read" || e?.did === "write" || e?.did === "new")) n[e.did] = 1; if (e?.gone) n.gone = 1; return FR.FILES_KINDS.filter(k => n[k] > 0).map(k => ({ k, n: n[k] })); };
  const R = rng(77), odd = () => pick(R, ["read", "write", "new", "gone", "exec", null, 3]);
  for (let i = 0; i < 3000; i++) {
    const e = R() < 0.05 ? null : { did: odd(), gone: R() < 0.2 ? pick(R, [1, true, 0, null]) : undefined, who: R() < 0.1 ? null : Array.from({ length: Math.floor(R() * 4) }, () => R() < 0.1 ? "x" : ["p1", odd(), pick(R, [0, 1, 2, -3, "4", NaN, undefined]), 5]) };
    assert.deepEqual(FR.kindsOf(e), oldKinds(e), `kindsOf ${JSON.stringify(e)}`);
  }
  pass(`5a: History.rows patched by its journal is every entry sorted afresh (${takes} takes of two spaces, ${patched} orders patched; shared times, the same paths in both, alerts, clears, a space dropped, the History setting changing, the caps); kindsOf as before over 3,000 odd entries`);
  // (The files Inspector's describe in a monitor, History on, the whole space shown (gray rows) and not: its rows as the gray
  // filter gave them, its history half's rows each a copy with its place, as made anew each describe.)
  const { world, riftSpace, S } = H;
  const RS = riftSpace(), pics = [...buildSeries(611, { pictures: 30, big: 40, paths: 60, step: 900, alertAny: 0.9 })].map(p => ({ ...p, space: { id: RS.id, name: RS.name, folder: RS.folder } }));
  for (const whole of [false, true]) {
    const w = await world({ pics: [], history: 300, spaces: [RS], shared: whole ? { "comet.dead": "gray" } : {} });
    const m = w.monitor();
    let t = pics[0].at, n = 0;
    for (const p of pics) {
      await w.frame(Math.max(0, p.at - t)); t = p.at;
      w.core.push({ ...copy(p), comet: 1, kind: "picture" });
      for (let j = 0; j < 8; j++) await w.frame(25);
      if (!m.pic || !m.treeOn()) continue;
      const all = FR.filesAll(m.L, m.pic, FR.filesRows(m.L, m.pic, { group: m.T?.group }), m.filters?.last ?? null, { group: m.T?.group });
      assert.deepEqual(m.filesLive(all), all.filter(r => !m.L?.row?.get?.(r.key)?.gray), `${whole ? "whole space" : "touched"} picture ${p.seq}: the files rows past the gray filter`);
      const F = m.filesDescribe(), hist0 = m.histHeld("files", m.histFiles());
      if (F.half) assert.deepEqual(F.hist, hist0.map(h => ({ ...h, view: m.pathView(h.path, h.space) })), `picture ${p.seq}: the history half's rows`);
      n++;
    }
    // (A history row's alert seen (History.take turned it off in place): its copy followed at the next describe.
    // ((ALERT-2Cb) Re-aimed: History doesn't wait for "seen" any more, so no row carries an alert to turn off, and a row's
    // copy is kept while it and the places are the same.))
    const rows = m.histFiles();
    if (rows.length) {
      const v1 = m.histViews(rows);
      assert(rows.every(h => !("alert" in h)), "(ALERT-2Cb) no history row carries an alert for \"seen\" to turn off (f47ed1ed: each its alert)");
      assert.equal(m.histViews(rows.slice())[0], v1[0], "(ALERT-2Cb) the same row and places: its copy kept");
    }
    if (w.h.errors.length) throw w.h.errors[0];
    assert(n > 8 && rows.length > 0, `(${n} pictures described, ${rows.length} history rows)`);
  }
  pass("5b: the files Inspector's describe keeps its gray filter's answer and its history copies only while they say the same: its rows and history half as made anew, picture by picture, the whole space shown and not");
}

console.log(`s3: ${passed} passed`);
