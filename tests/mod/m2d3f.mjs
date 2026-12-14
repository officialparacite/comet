// Part MERGE-2M2d3 (sub-part f, Dec 14 2026): checks for planted bugs of round 2c's code that survived every suite tried
// (tests/mod/muts-*.json). Each section passes at HEAD and fails with the entries it was written for:
//    1. (fails with S2A-3 and S2A-4) a heavy picture staged while the pointer holds the tree: the pointer rests on a row
//       (the tree held from there; the drawn layout is still the tree's own until the next layout), and the staged
//       picture's tree is made from a copy of the drawn rows and rowOf (stage.js beforeOf, its not-lazy branch: the one
//       taken while the pointer holds the tree). Between its tree stage and its commit, what renders read of the drawn
//       layout is the picture before's, whole: its rows' own fields and its rowOf (s2a.mjs 2's rule, whose scenes never
//       hold the tree); and the pointer moving on to another row then (pointLeft: the map's rows and meters drawn again)
//       draws the picture before's meters, not the staged picture's (rows shared, S2A-3: the space's and src/'s meters
//       full, a picture early). At the commit the new picture is drawn;
//    2. (fails with FIX-56) the view's first picture of a space with a fresh touch: its row's light waits for its pulse,
//       while the files Inspector and the chips take it at once (flow.js `first`: nothing they hold, no count due), so
//       the frame its pulse arrives is drawn by flowRowsDue's rowsWait branch alone; the row is drawn lit that frame (or
//       the next), never left as before the touch until something else draws the map (FIX-56: ~90 ms later here).
//    3. (fails with S2A-4) the same staging, seen through the pointer: between the tree stage and the commit (a wheel over
//       the comet list, a gesture, holding the stages), the pointer resting on a process whose only file the staged
//       picture lets go lights that file's row, as the drawn picture has it (rowOf shared, S2A-4: the drawn layout's rowOf
//       has lost the path already, and pointing at the process lights nothing on the tree).
//   node tests/mod/m2d3f.mjs        (M2D3F_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, RIFT, riftSpace, opv, showRow, loadMod } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod();
const ONLY = process.env.M2D3F_ONLY ? Number(process.env.M2D3F_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const walk = (n, f) => { if (!n || typeof n !== "object") return; f(n); for (const k of kidsOf(n)) walk(k, f); };

// ---- 1. a heavy picture staged while the pointer holds the tree (S2A-3, S2A-4) ----------------------------------------
if (on(1)) {
  const DIR = riftSpace().folder;
  const touch = (path, t, did = "read", by = "p1") => ({ path, did, last: t, who: [[by, did, 1, t]] });
  const running = pl => [{ id: "p1", name: "rg", pid: 11, running: true, started: 1, places: pl.p1 ?? [] }, { id: "p2", name: "cargo", pid: 12, running: true, started: 1, places: pl.p2 ?? [] }];
  // (s2a.mjs 2's busy picture: src/main.rs written by rg, 45 libraries by cargo, one file outside.)
  const busyPic = (seq, t, more = []) => ({ seq, at: t, space: { id: RIFT, name: "rift", folder: DIR }, alerts: [],
    procs: running({ p1: [["src/main.rs", "write", t - 5]], p2: [[`target/debug/deps/lib${seq}.rlib`, "write", t - 2]] }),
    files: [touch("src/main.rs", t - 5, "write"), touch("src/lib.rs", t - 900), ...Array.from({ length: 45 }, (_, i) => touch(`target/debug/deps/lib${String(i).padStart(3, "0")}.rlib`, t - 50 - i, "write", "p2")), ...more],
    outside: [touch("~/.cargo/registry/index/x.json", t - 30, "read", "p2")] });
  const w = await world({ pics: [], history: 300, shared: { "comet.safety": true } });
  const now0 = Date.now;
  Date.now = () => w.h.clock;
  const m = w.monitor(), core = w.core, at = () => Date.now();
  // (Staged as a heavy picture is: the picture before took 100 ms (s2a.mjs 2); each stage a turn of its own.)
  const commit = m.stageCommit, run = m.stageRun, seen = [];
  m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.workWas = 100; return r; };
  m.stageRun = function (St, name, cx) { seen.push(name); return run.call(this, St, name, cx); };
  m.workWas = 100;
  core.push(busyPic(1, at()));
  await w.frame(); await w.frame(120); await w.frame(300);
  assert(m.pic?.seq === 1 && m.L?.mode === "tree", "(the first picture taken, as a tree)");
  // (Its rows' meters run down for 4 s: the next picture's touches fill them again.)
  for (let i = 0; i < 4; i++) await w.frame(1000);
  // (The pointer rests on src/'s row: the tree held from there; the layout drawn is still the tree's own.)
  const spot = k => { const b = showRow(m, k); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
  await w.pointAt(spot("src"));
  await w.frame(100); await w.frame(20);
  assert(m.holds?.tree && !m.L.held && m.L === m.treeReal && m.pointing?.P?.ref === "src", `(the pointer on src/'s row holds the tree; the drawn layout the tree's own: ${Boolean(m.holds?.tree)}, ${Boolean(m.L.held)}, ${m.L === m.treeReal})`);
  // What renders read of the drawn layout (its rows' own fields, rowOf), and the meters drawn (their widths, by id).
  const rowsOf = L => JSON.stringify((L?.rows ?? []).map(r => Object.entries(r).filter(([k, v]) => typeof v !== "function" && k !== "cut")));
  const ofOf = L => JSON.stringify([...(L?.rowOf ?? [])]);
  const meters = () => { const o = new Map(); for (const n of w.tree().all) { const id = S.idOf(n); if (id && id.startsWith("meter:")) { const ww = n.ops?.find(x => x[0] === "w")?.[1]; if (typeof ww === "number") o.set(id, ww); } } return o; };
  const L0 = m.L, R0 = m.treeReal, d0rows = rowsOf(L0), r0rows = rowsOf(R0), d0of = ofOf(L0), r0of = ofOf(R0), M0 = meters();
  assert(M0.size >= 3, `(the meters drawn: ${M0.size})`);
  // (The next picture: src/main.rs written again, a new file, lib007 gone: rows lit anew, a path let go from rowOf.)
  const t2 = at();
  const p2 = busyPic(2, t2, [touch("src/new.rs", t2 - 1, "new", "p3")]);
  p2.files = p2.files.filter(e => !e.path.endsWith("lib007.rlib"));
  p2.procs = [...p2.procs, { id: "p3", name: "rustc", pid: 13, running: true, started: 1, places: [["src/new.rs", "new", t2 - 1]] }];
  core.push(p2);
  await w.frame();
  const n0 = seen.length;
  for (let i = 0; i < 8 && !seen.slice(n0).includes("tree"); i++) { await S.advance(1); await S.settle(); }
  assert(seen.slice(n0).includes("tree") && m.pic.seq === 1 && m.stage, `(the staged picture's tree stage run, its commit not yet: ${seen.slice(n0)})`);
  assert(m.L === L0 && m.treeReal === R0, "(the drawn layout the same object until the commit)");
  // (The pointer moves on to src/main.rs's row: what it pointed at let go now, the map's rows and meters drawn again.)
  await w.pointAt(spot("src/main.rs"));
  assert(m.pic.seq === 1 && m.stage && m.L === L0, "(still between the stages, the same layout drawn)");
  const M1 = meters(), moved = [...M0].filter(([id, v]) => !(Math.abs((M1.get(id) ?? -1) - v) <= 1)).map(([id, v]) => `${id} ${v.toFixed(1)} -> ${M1.get(id)?.toFixed(1)}`);
  assert(moved.length === 0, `between the tree stage and the commit, the meters drawn again as the pointer moves on are the picture before's (${moved.join("; ")})`);
  const ofDiff = () => { const a = new Map(JSON.parse(d0of)), b = m.L.rowOf, out = []; for (const [p, k] of a) if (b.get(p) !== k) out.push(`${p} ${b.has(p) ? "moved" : "let go"}`); for (const p of b.keys()) if (!a.has(p)) out.push(`${p} come in`); return out.slice(0, 3).join(", "); };
  const sameRows = rowsOf(m.L) === d0rows && rowsOf(m.treeReal) === r0rows, sameOf = ofOf(m.L) === d0of && ofOf(m.treeReal) === r0of;
  assert(sameRows && sameOf, `and what renders read of the drawn layout is the picture before's, whole: its rows' own fields (${sameRows ? "the same" : "changed"}) and its rowOf (${sameOf ? "the same" : `changed: ${ofDiff()}`})`);
  // (The commit: the new picture drawn.)
  for (let i = 0; i < 12 && m.pic.seq !== 2; i++) { await S.advance(1); await S.settle(); }
  await w.frame();
  assert(m.pic.seq === 2 && m.treeReal.rowOf.has("src/new.rs") && !m.treeReal.rowOf.has("target/debug/deps/lib007.rlib"), "at the commit the new picture is drawn (src/new.rs in, lib007 out)");
  noErrors(w);
  await S.closeCopy(w.root);
  Date.now = now0;
  pass("a heavy picture staged while the pointer holds the tree: between its tree stage and its commit the drawn layout's rows and rowOf are the picture before's, and the meters drawn again as the pointer moves on are its too; the commit draws the new one");
}

// ---- 2. the view's first picture: a row drawn lit the frame its pulse arrives (FIX-56) ----------------------------------
if (on(2)) {
  const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
  const SP = { id: "sp", index: 1, name: "sp", named: true, folder: SPF, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
  const proc = (id, name, files, o = {}) => ({ id, name, argv: [name], parent: null, running: true, started: T0 - 5000, ended: null, count: 1, at: files.at(-1)?.[0] ?? null,
    files: files.map(f => [f[0], 1, f[2]]), terminal: "t9", pid: o.pid ?? 100, places: files.map(f => [f[0], f[1], f[2]]) });
  const file = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(x => x[3])), score: 1, who });
  const picOf = (at, procs, files, seq) => ({ comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
    procs, files, outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
  mod.main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: "off", size: [1920, 1080], shared: { "comet.safety": false } });
  await w.frame(5); await w.frame(50);
  const m = w.monitor(), K = "src/a.rs";
  // (Drawn lit: the row's kind icon in its process's colour; before its light, the plain row's.)
  const lit = () => { const n = w.byId(`row:${K}`), c = m.L?.row?.get(K)?.color; let y = false; walk(n, x => { if (c && x.ops?.some(o => o[0] === "text_color" && o[1] === c)) y = true; }); return Boolean(n) && y; };
  const t = m.now();
  w.core.push(picOf(t, [proc("r1", "rg", [[K, "write", t - 5]])], [file(K, [["r1", "write", 1, t - 5]])], 1));
  let waited = 0, arrived = null, litAt = null, first = null, held = null;
  for (let k = 0; k < 150 && (arrived === null || litAt === null); k++) {
    await w.frame(8);
    const F = m.flow, waits = F?.lightWaits?.(F.now)?.has(K);
    if (waits && w.byId(`row:${K}`)) { waited++; first ??= F.first; held ??= m.filesHeldKeys ?? null; if (lit()) assert.fail("(src/a.rs drawn lit while its light waits)"); }
    else if (waited && arrived === null) arrived = w.h.clock;
    if (arrived !== null && litAt === null && lit()) litAt = w.h.clock;
  }
  assert(waited > 0 && arrived !== null, `(src/a.rs drawn waiting for its pulse, then it arrived: ${waited} frames, ${arrived !== null})`);
  assert(first === true && held === null, `(the view's first picture: the files Inspector and the chips take it at once, nothing held: first ${first}, held ${JSON.stringify(held && [...held])})`);
  assert(litAt !== null && litAt - arrived <= 16, `the frame its pulse arrives (or the next) draws src/a.rs lit (drawn lit ${litAt === null ? "never" : `${litAt - arrived} ms`} after its arrival)`);
  noErrors(w);
  await S.closeCopy(w.root);
  pass("the view's first picture of a space: a fresh touch's row waits for its pulse (the files Inspector and the chips not holding it), and is drawn lit the frame its pulse arrives");
}

// ---- 3. what the pointer lights between a staged picture's tree stage and its commit (S2A-4) --------------------------
if (on(3)) {
  const DIR = riftSpace().folder;
  const touch = (path, t, did = "read", by = "p1") => ({ path, did, last: t, who: [[by, did, 1, t]] });
  const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  const proc = (id, name, pid, places, terminal) => ({ id, pid, name, argv: [name], argc: 1, terminal, tab: 1, agent: null, parent: null, running: true, started: 1, ended: null, count: 1,
    at: places.at(-1)?.[0] ?? null, trail: [], files: [], places, skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false });
  // (rg writes src/main.rs, cargo 45 libraries, cat reads docs/old.md alone; the next picture lets docs/old.md go.)
  const P = (seq, t, old) => ({ comet: 1, kind: "picture", seq, at: t, space: { id: RIFT, name: "rift", folder: DIR }, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, outside: [],
    procs: [proc("p1", "rg", 11, [["src/main.rs", "write", t - 5]], "w1:p1"), proc("p2", "cargo", 12, [[`target/debug/deps/lib${seq}.rlib`, "write", t - 2]], "w1:p2"),
      proc("p4", "cat", 14, old ? [["docs/old.md", "read", t - 3]] : [], "w1:p3")],
    files: [touch("src/main.rs", t - 5, "write"), ...(old ? [touch("docs/old.md", t - 3, "read", "p4")] : []), ...Array.from({ length: 45 }, (_, i) => touch(`target/debug/deps/lib${String(i).padStart(3, "0")}.rlib`, t - 50 - i, "write", "p2"))] });
  const w = await world({ pics: [], history: 300, shared: { "comet.safety": true } });
  const now0 = Date.now;
  Date.now = () => w.h.clock;
  const m = w.monitor(), at = () => Date.now();
  const commit = m.stageCommit, run = m.stageRun, seen = [];
  m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.workWas = 100; return r; };
  m.stageRun = function (St, name, cx) { seen.push(name); return run.call(this, St, name, cx); };
  m.workWas = 100;
  w.core.push(P(1, at(), true));
  await w.frame(); await w.frame(120); await w.frame(300);
  assert(m.pic?.seq === 1 && m.L?.rowOf?.has("docs/old.md"), "(the first picture drawn, docs/old.md on the tree)");
  // (The pointer rests on src/'s row: the tree held, the drawn layout still the tree's own.)
  const b = showRow(m, "src");
  await w.pointAt({ x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 });
  await w.frame(100); await w.frame(20);
  assert(m.holds?.tree && !m.L.held, "(the pointer on a row holds the tree; the drawn layout the tree's own)");
  w.core.push(P(2, at(), false));
  await w.frame();
  const n0 = seen.length;
  for (let i = 0; i < 8 && !seen.slice(n0).includes("tree"); i++) { await S.advance(1); await S.settle(); }
  assert(seen.slice(n0).includes("tree") && m.pic.seq === 1, `(the staged picture's tree stage run, its commit not yet: ${seen.slice(n0)})`);
  // (Over to the comet list: a wheel there is a gesture (listWheel), the stages wait for it to settle; the pointer rests
  // on cat's row meanwhile.)
  await w.leaveCanvas();
  await w.hover("insp-list");
  w.fire(w.byId("insp-list"), "on_scroll_wheel", { delta: { x: 0, y: -3 }, touch_phase: "moved", modifiers: {} });
  await w.frame();
  assert(m.gestureLeft() > 100, `(the wheel over the comet list holds the stages: ${m.gestureLeft()} ms)`);
  await w.hover("insp-proc:p4");
  await w.frame(100);
  assert(m.pic.seq === 1 && m.stage && m.pointing?.P?.ref === "p4", `(still between the stages, cat pointed at: seq ${m.pic.seq}, ${JSON.stringify(m.pointing?.P)})`);
  const lev = k => opv(w.byId(`row:${k}`), "opacity");
  assert(lev("src/main.rs") < 1, `(the rest faded: src/main.rs at ${lev("src/main.rs")})`);
  assert(lev("docs/old.md") === 1, `between the tree stage and the commit, the pointer on cat lights its file's row as the drawn picture has it (docs/old.md at ${lev("docs/old.md")}: the staged layout's rowOf has let it go)`);
  for (let i = 0; i < 30 && m.pic.seq !== 2; i++) await w.frame(20);
  assert(m.pic.seq === 2 && !m.treeReal.rowOf.has("docs/old.md"), "(the commit: docs/old.md let go)");
  noErrors(w);
  await S.closeCopy(w.root);
  Date.now = now0;
  pass("between a staged picture's tree stage and its commit (a wheel over the comet list holding the stages), the pointer resting on a process lights the rows the drawn picture gives it, though the staged one lets its file go");
}

console.log(`m2d3f: ${passed} passed`);
