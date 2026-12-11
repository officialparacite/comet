// Part R2F-a (round 2's finish: hovering and history, the items the parts didn't build; r2fa-briefing.md): the guides
// from / traced in a pointed process's colour (trace.js; checklist 95), an ended process's row sliding across the line
// into history (halves.js slideEl; checklist 79), a live file row's kinds in the colours of the processes that did them
// (files.js; checklist 100), several spaces grouped under thin lines with each space's name in the process Inspector's
// halves (checklist 123), the moment column by the lead's rule at three widths (h2-report.md question 3), the added
// spaces kept per view across a layout switch (m5-report.md question 3). Made-up pictures (names and paths made up) on
// the real mod in the strict stub; each section fails on the base (merge-r2 efa21cc) or on a planted bug
// (tests/mod/muts-r2fa.json).
//   node tests/mod/r2fa.mjs          (R2FA_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, op, opv, text, loadMod, modFile } from "./harness.mjs";

const ONLY = process.env.R2FA_ONLY ? Number(process.env.R2FA_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const mod = await loadMod(), main = mod.main, PT = mod.point, HV = mod.halves, HM = mod.history;
const TD = await import(modFile("treedraw")), TR = await import(modFile("trace"));

// ---- made-up places and pictures: a space "sp" at ~/w/sp, its processes and files ---------------------------------
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder, o = {}) => ({ id, index: o.index ?? 1, name, named: true, folder, machine: null, branch: null, active: o.active ?? false, status: null,
  tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF, { active: true });
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0 - 5000,
  ended: o.ended ?? null, count: 1, at: files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100 });
const file = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
const picOf = (at, procs, files, o = {}) => ({ comet: 1, kind: "picture", seq: o.seq ?? 1, at, space: { id: o.id ?? "sp", name: o.name ?? "sp", folder: o.folder ?? SPF, home: HOME, tmp: TMP,
  always: false, open: true }, procs, files, outside: o.outside ?? [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
// rg reads lib/util.c and src/main.c; nvim writes mid/notes.md (a folder between rg's two on the tree).
const rgFiles = at => [["lib/util.c", "read", at - 300], ["src/main.c", "read", at - 200]];
const scene1 = (at = T0, o = {}) => {
  const rg = proc("rg1", "rg", rgFiles(at), o.rg), nv = proc("nv1", "nvim", [["mid/notes.md", "write", at - 250]], { pid: 101 });
  return picOf(at, [rg, nv], [file("lib/util.c", [["rg1", "read", 1, at - 300]]), file("mid/notes.md", [["nv1", "write", 1, at - 250]]), file("src/main.c", [["rg1", "read", 1, at - 200]])], o);
};
// (The flow run out: ripples and the rows they hold back done.)
const settle = async (w, most = 200) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };
const treeWorld = async (o = {}) => {
  main.forgetHistories();
  const w = await world({ spaces: o.spaces ?? [SP], pics: o.pics ?? [scene1()], map: "tree", whole: false, pin: false, first: true, history: o.history ?? 300, size: o.size ?? [1800, 1100], ...o.more });
  await w.frame(5);
  await settle(w);
  return w;
};
// (The pointer at rest on a part: its pointing taken a rest later; a picture meanwhile puts the rest off again.)
const dwell = async w => { const m = w.monitor(); await w.frame(PT.POINT_DWELL_MS + 20); for (let i = 0; i < 10 && m.pointWait; i++) await w.frame(PT.POINT_DWELL_MS); };
// A part's box in the list's own px: its left/top and its ancestors' up to (not including) the element STOP.
const absOf = (w, n, stop) => { let x = opv(n, "left") ?? 0, y = opv(n, "top") ?? 0; for (const a of w.ancestors(n)) { if (a === stop) break; x += opv(a, "left") ?? 0; y += opv(a, "top") ?? 0; } return { x, y, w: opv(n, "w"), h: opv(n, "h") }; };
const near = (a, b, d = 0.01) => Math.abs(a - b) <= d;
const LIST_GAP = () => mod.draw.LIST_GAP;

// ---- 1. the guides from / to a pointed process's lit files in its colour; the folders on the way plain; back on leave
if (on()) {
  const w = await treeWorld(), m = w.monitor(), rowsEl = () => w.byId("tree-rows");
  const pieces = () => w.ids(x => x.startsWith("trace:")).sort();
  assert(w.byId("tree-trace") && opv(w.byId("tree-trace"), "opacity") === 0 && !pieces().length, "at rest: the trace layer drawn empty, at 0 (so a trace fades in from it)");
  await w.hover("insp-proc:rg1");
  await dwell(w);
  assert(m.pointing?.P?.kind === "proc" && m.pointing.P.ref === "rg1", "rg's live row pointed at");
  const layer = w.byId("tree-trace"), hue = m.L.row.get("src/main.c").color;
  assert(hue && hue === m.traceColor("rg1"), `rg's colour, as its lit rows show it (${hue})`);
  assert(opv(layer, "opacity") === 1 && op(layer, "transition")?.[1] === "opacity" && w.ancestors(layer).includes(rowsEl()), "the layer at full strength, fading natively, among the world's rows");
  // (From / down: the space's row, lib/ and its util.c, src/ and its main.c; mid/ only for the line down past it to src/.)
  assert.deepEqual(pieces(), ["trace:row:", "trace:row:lib", "trace:row:lib/util.c", "trace:row:mid", "trace:row:src", "trace:row:src/main.c"].sort(), `the path's rows traced (${pieces()})`);
  assert(!w.byId("trace:row:mid/notes.md"), "nvim's notes.md: not on rg's path");
  // Each traced piece lies exactly on the row's own guide (the same box), in rg's colour.
  const R = rowsEl();
  for (const key of ["", "lib", "lib/util.c", "mid", "src", "src/main.c"]) {
    const t = kidsOf(w.byId(`trace:row:${key}`)), g = kidsOf(w.byId(`row:${key}`)).slice(0, 2);
    assert.equal(t.length, key === "mid" ? 1 : 2, `${key || "the space"}: ${key === "mid" ? "the line down past it only (it's not on the path)" : "the line down to it and its stub"}`);
    const want = key === "mid" ? [g[0]] : g;
    t.forEach((p, i) => {
      const a = absOf(w, p, R), b = absOf(w, want[i], R);
      assert(near(a.x, b.x) && near(a.y, b.y) && near(a.w, b.w) && near(a.h, b.h), `${key || "the space"} piece ${i} on its guide (${JSON.stringify(a)} vs ${JSON.stringify(b)})`);
      assert.equal(opv(p, "bg"), hue, `${key || "the space"} piece ${i} in rg's colour`);
    });
    assert(op(w.byId(`trace:row:${key}`), "spring")?.[1] === "top", `${key || "the space"}: its pieces ride a top spring, as its row`);
  }
  // The folders on the way plain (the pointing part's level for a lit row's folders), its files lit, the rest faded.
  for (const k of ["lib", "src", ""]) assert.equal(m.fadeAt("row", k), PT.UP, `${k || "the space"}: a folder on the way, plain`);
  assert(m.fadeAt("row", "lib/util.c") === 1 && m.fadeAt("row", "mid/notes.md") === PT.FADED, "rg's files lit, nvim's faded");
  // Leaving: the layer fades out where it was, then it's empty.
  await w.hover("insp-proc:rg1", false);
  await w.frame(5);
  assert(opv(w.byId("tree-trace"), "opacity") === 0 && pieces().length === 6, "leaving: the trace fades out where it was (drawn, at 0)");
  await w.frame(TR.TRACE_MS + 10);
  S.call(w.root, "event", cx => m.mapPart.world.set_props({ key: m.pk }));
  await w.frame();
  assert(!pieces().length && opv(w.byId("tree-trace"), "opacity") === 0, "a fade later: nothing traced, the guides back as they were");
  // A head's process or nvim: its own path, in its own colour.
  await w.hover("insp-proc:nv1");
  await dwell(w);
  assert.deepEqual(pieces(), ["trace:row:", "trace:row:lib", "trace:row:mid", "trace:row:mid/notes.md"].sort(), `nvim's path only (${pieces()})`);
  assert(kidsOf(w.byId("trace:row:lib")).length === 1 && kidsOf(w.byId("trace:row:mid")).length === 2, "lib/ only for the line down past it to mid/, mid/ with its stub");
  assert.equal(opv(kidsOf(w.byId("trace:row:mid/notes.md"))[0], "bg"), m.traceColor("nv1"), "in nvim's colour");
  await w.hover("insp-proc:nv1", false);
  await w.frame(PT.POINT_MS + 20);
  // A file row pointed at (the files Inspector's): no trace (a process's alone).
  await w.hover("files-row:src/main.c");
  await dwell(w);
  assert(m.pointing?.P?.kind === "file" && !pieces().length, `a file pointed at: nothing traced (${JSON.stringify(m.pointing?.P)} ${pieces()})`);
  await w.hover("files-row:src/main.c", false);
  await w.frame(PT.POINT_MS + 20);
  noErrors(w);
  // A history entry: rg ended (below the line), its files still on the tree: the same trace from its history row.
  const h = await treeWorld({ pics: [scene1(T0, { rg: { running: false, ended: T0 - 100 } })] }), hm = h.monitor();
  assert(h.byId("insp-hist:rg1") && !h.byId("insp-proc:rg1"), "rg below the line");
  await h.hover("insp-hist:rg1");
  await dwell(h);
  await h.frame(20);
  const hp = h.ids(x => x.startsWith("trace:")).sort();
  assert.deepEqual(hp, ["trace:row:", "trace:row:lib", "trace:row:lib/util.c", "trace:row:mid", "trace:row:src", "trace:row:src/main.c"].sort(), `rg's history row traces its path too (${hp})`);
  assert(opv(h.byId("tree-trace"), "opacity") === 1 && opv(kidsOf(h.byId("trace:row:lib/util.c"))[1], "bg") === hm.traceColor("rg1") && hm.traceColor("rg1") === hm.L.row.get("lib/util.c").color, "in its colour");
  noErrors(h);
  pass("(R2F-a 1) a process entry pointed at: the guides from / down each path to its lit files drawn in its colour (a layer over the rows, at full strength while the rest fades, each piece exactly on its row's guide and riding its row's spring; a folder's line traced down past rows between to its last child on a path), the folders on the way plain; leaving, the trace fades out where it was and the guides are as before");
}

// ---- 2. an ended process's row slides across the line into history as "0 s ago" (checklist 79; video 21 from 16.4 s)
if (on()) {
  const w = await treeWorld(), m = w.monitor();
  const D0 = m.D, i = D0.procs.findIndex(p => String(p.id) === "rg1"), liveRow = w.byId("insp-proc:rg1");
  assert(i >= 0 && liveRow && !w.byId("insp-hist:rg1"), "rg running: a live row above the line");
  const liveTop = opv(liveRow, "top"), half = D0.half;
  // rg ends: the next picture has it ended.
  const end = m.now() + 50;
  w.core.push({ ...scene1(T0, { rg: { running: false, ended: end } }), seq: 2, at: end + 10 });
  for (let k = 0; k < 20 && !m.slides?.size && !w.byId("insp-hist:rg1"); k++) await w.frame(16);
  const g0 = w.byId("insp-slide:rg1"), line = w.byId("insp-line");
  assert(g0 && w.ancestors(g0).includes(line), "it ended: a sliding row drawn in the line's part (no half clips it)");
  assert(!w.byId("insp-proc:rg1") && !w.byId("insp-hist:rg1"), "its live row gone, its history row not built yet");
  assert(m.D.hist.some(h => h.id === "rg1"), "below the line already (its room on the history stack kept)");
  // ((P3b) The line rides on the history rows, so it moved as rg crossed it: where its live row was, from the line as it
  // is now.)
  const from = liveTop - LIST_GAP() - m.D.half.live;
  void half;
  assert(near(opv(g0, "top"), from) && op(g0, "spring")?.[1] === "top", `drawn first where its live row was (${opv(g0, "top")} vs ${from}), on a top spring`);
  const L0 = w.byId("insp-slide-live:rg1"), H0 = w.byId("insp-slide-hist:rg1");
  assert(opv(L0, "opacity") === 1 && opv(H0, "opacity") === 0 && op(L0, "transition")?.[1] === "opacity" && op(H0, "transition")?.[1] === "opacity", "its live words shown, its history words not yet, both fading natively");
  assert(text(L0).includes("rg") && text(H0).includes("0 s ago"), `its two looks: the live row's words, then "0 s ago" (${text(L0)} / ${text(H0)})`);
  // (Herdr's motion rule: drawn at its start first, its target given a while later, never in the next frame or two.)
  await w.frame(30);
  assert(near(opv(w.byId("insp-slide:rg1"), "top"), from) && opv(w.byId("insp-slide-live:rg1"), "opacity") === 1, "30 ms on: still at its start");
  // A moment later: on its way to the top of the history stack, the words crossing over.
  await w.frame(HV.SLIDE_GO_MS);
  const g1 = w.byId("insp-slide:rg1"), H = m.D.hlist, j = m.D.hist.findIndex(h => h.id === "rg1");
  const to = HV.LINE_H + LIST_GAP() + H.pad + j * HV.HALF_STEP - H.top;
  assert(j === 0 && g1 && near(opv(g1, "top"), to), `given its target: the history stack's top (${opv(g1, "top")} vs ${to}, the newest: ${j})`);
  assert(opv(w.byId("insp-slide-live:rg1"), "opacity") === 0 && opv(w.byId("insp-slide-hist:rg1"), "opacity") === 1, "the live words fading out, \"0 s ago\" in");
  assert(!w.byId("insp-hist:rg1"), "still sliding: its history row not built");
  // Landed: the sliding row gone, the history row where it landed, reading "0 s ago".
  await w.frame(HV.SLIDE_MS + 20);
  const real = w.byId("insp-hist:rg1");
  assert(!w.byId("insp-slide:rg1") && real, "landed: the sliding row gone, its history row built");
  assert(near(HV.LINE_H + LIST_GAP() + opv(real, "top") - H.top, to), "exactly where it landed (the stack's top)");
  assert(text(real).includes(HM.agoOf(m.now() - end)), `reading how long ago it ended, as history rows age (${text(real)})`);
  // One timer at most, none once it's done.
  const timers = w.h.timers?.filter?.(t => !t.done)?.length ?? 0;
  assert(!m.slideWait && !m.slides.size, `nothing left waiting (${timers} timers in all)`);
  noErrors(w);
  pass("(R2F-a 2) a process that ends: its live row slides from where it was, down across the line, onto the top of the history stack (drawn in the line's part, on a top spring: first at its start, given its target a frame later), its live words fading out as \"0 s ago\" fades in; landed, the history row built exactly there (its words ageing from then on as every history row's); no timer left");
}

// ---- 3. a live file row's kinds each in the colour of the process that did it (checklist 88 and 100; videos 24, 25) --
if (on()) {
  const at = T0, kiro = proc("ki1", "kiro", [["lib/util.c", "write", at - 600]], { pid: 102 }), rg = proc("rg1", "rg", [["lib/util.c", "read", at - 300], ["src/main.c", "read", at - 200], ["~/.ssh/id_test", "read", at - 150]]);
  const pic = picOf(at, [kiro, rg], [file("lib/util.c", [["ki1", "write", 1, at - 600], ["rg1", "read", 1, at - 300]]), file("src/main.c", [["rg1", "read", 1, at - 200]])],
    { outside: [{ ...file("~/.ssh/id_test", [["rg1", "read", 1, at - 150], ["ki1", "write", 1, at - 700]]), sensitive: true }] });
  const w = await treeWorld({ pics: [pic] }), m = w.monitor();
  const hue = id => mod.hues.procColor(m.pic.procs.find(p => p.id === id));
  const kRead = hue("rg1"), kWrite = hue("ki1");
  assert(kRead && kWrite && kRead !== kWrite, `two processes, two colours (${kRead}, ${kWrite})`);
  const kindEl = (p, k) => w.byId(`files-kind:${p}:${k}`), colours = n => kidsOf(n).map(x => opv(x, "text_color"));
  assert(kindEl("lib/util.c", "write") && kindEl("lib/util.c", "read"), "util.c's live row shows both kinds");
  assert.deepEqual(colours(kindEl("lib/util.c", "write")), [kWrite, kWrite], "its pencil and count in kiro's colour (kiro wrote it)");
  assert.deepEqual(colours(kindEl("lib/util.c", "read")), [kRead, kRead], "its eye and count in rg's colour (rg read it)");
  assert.equal(opv(w.byId("files-name:lib/util.c"), "text_color"), kRead, "its path in its last toucher's colour (rg)");
  assert.deepEqual(colours(kindEl("src/main.c", "read")), [kRead, kRead], "main.c: rg's eye");
  // A sensitive file stays all red, whoever touched it.
  const sens = m.F.rows.find(r => r.sens);
  assert(sens, "the sensitive file listed");
  for (const k of sens.kinds) assert.deepEqual(colours(kindEl(sens.path, k.k)), [mod.look.RED, mod.look.RED], `${sens.path}: its ${k.k} red`);
  // The rows' kind colours from the picture (files.js kindColors): the newest of each kind, none for an unknown process.
  const F = await import(modFile("files")), byId = new Map(m.pic.procs.map(p => [p.id, p]));
  assert.deepEqual(F.kindColors(file("x", [["ki1", "read", 1, 5], ["rg1", "read", 1, 9], ["ki1", "new", 1, 3]]), byId), { read: kRead, new: kWrite }, "each kind its newest toucher's colour");
  assert.equal(F.kindColors(file("x", [["gone9", "read", 1, 5]]), byId), null, "a process the picture doesn't know: none (the row's colour)");
  noErrors(w);
  pass("(R2F-a 3) a live row of the files Inspector shows each kind in the colour of the process that did it (kiro's pencil and rg's eye on util.c), its path in its last toucher's colour; a sensitive file's all red; a kind whose process isn't known in the row's own colour");
}

// ---- 4. several spaces in one view: the process Inspector's halves grouped under thin lines with each space's name ---
const BETA_F = `${HOME}/w/beta`, BETA = herdrSpace("sp2", "beta", BETA_F, { index: 2 });
// sp: rg running, git ended; beta: kiro running, make ended (each its own files).
const twoSpaces = (at = T0) => {
  const sp = picOf(at, [proc("rg1", "rg", rgFiles(at)), proc("git1", "git", [["lib/util.c", "read", at - 900]], { running: false, ended: at - 800, pid: 103 })],
    [file("lib/util.c", [["git1", "read", 1, at - 900], ["rg1", "read", 1, at - 300]]), file("src/main.c", [["rg1", "read", 1, at - 200]])]);
  const beta = picOf(at, [proc("ki2", "kiro", [["src/err.rs", "write", at - 400]], { pid: 201, terminal: "t8" }), proc("mk2", "make", [["out/a.o", "new", at - 700]], { running: false, ended: at - 600, pid: 202, terminal: "t8" })],
    [file("src/err.rs", [["ki2", "write", 1, at - 400]]), file("out/a.o", [["mk2", "new", 1, at - 700]])], { id: "sp2", name: "beta", folder: BETA_F });
  return { sp, beta };
};
// (A world showing sp with beta's tab beside it, beta's own pictures known to the engine before the copy starts: with
// History on every tab's space is polled from the start.)
const twoWorld = async (sp, beta, o = {}) => {
  if (!o.keep) main.forgetHistories();
  const w = await world({ spaces: [SP, BETA], pics: [sp], map: "tree", whole: false, pin: false, first: true, history: o.history ?? 300, size: o.size ?? [1800, 1100], opened: ["sp", "sp2"], start: false });
  w.core.bySpace = { sp2: [beta] };
  w.open();
  await w.frame();
  await w.resize(...(o.size ?? [1800, 1100]));
  await S.advance(200);
  await w.frame(5);
  await settle(w);
  return w;
};
const joinsKept = m => [...(m.histView().joins?.values() ?? [])].some(l => l.length);
const rowsIn = (w, list, pre) => kidsOf(w.byId(list)).map(n => [S.idOf(n), opv(n, "top")]).filter(([id]) => id?.startsWith?.(pre[0]) || id?.startsWith?.(pre[1])).sort((a, b) => a[1] - b[1]).map(([id]) => id);
if (on()) {
  const { sp, beta } = twoSpaces();
  const w = await twoWorld(sp, beta), m = w.monitor();
  await w.hover("top-tab:sp2");
  await w.click("top-tab-join:sp2");
  for (let i = 0; i < 10 && !(m.pic?.spaces?.length === 2 && m.histView().procs(["sp2"]).length); i++) await w.frame(60);
  await settle(w);
  assert.deepEqual(m.spacesShown, ["sp", "sp2"], "beta added to the view");
  // The live half: sp's group (rg), then beta's (kiro); the head counts both.
  const live = rowsIn(w, "insp-list", ["insp-group:", "insp-proc:"]);
  assert.deepEqual(live, ["insp-group:sp", "insp-proc:rg1", "insp-group:sp2", "insp-proc:ki2"], `the live half grouped, the shown space first (${live})`);
  assert.equal(m.D.title, "2", "the head counts both spaces' live processes");
  const g = w.byId("insp-group:sp2"), parts = kidsOf(g);
  assert(text(g) === "beta" && parts.length === 2 && opv(parts[0], "text_color") === mod.look.DIM && op(parts[1], "border_b")?.[1] === 1 && op(parts[1], "flex_1"), `its head: the space's name, small and dim, a thin line after it (${text(g)})`);
  assert(!g.handlers?.on_hover && !g.handlers?.on_click, "a group's head takes no pointer");
  // The history half: the same groups (git under sp, make under beta).
  const hist = rowsIn(w, "insp-hist-items", ["insp-hgroup:", "insp-hist:"]);
  assert.deepEqual(hist, ["insp-hgroup:sp", "insp-hist:git1", "insp-hgroup:sp2", "insp-hist:mk2"], `the history half grouped too (${hist})`);
  assert.equal(text(w.byId("insp-line")).trim().slice(-1), "2", "the history's count: its processes, not its groups");
  // Beta's kiro ends: beta has no live process left, so no group in the live half; kiro joins beta's history group.
  w.core.pushTo("sp2", { ...beta, seq: 3, at: T0 + 500, procs: beta.procs.map(p => p.id === "ki2" ? { ...p, running: false, ended: T0 + 400 } : p) });
  for (let i = 0; i < 10 && !m.histView().procs(["sp2"]).some(h => h.id === "ki2"); i++) await w.frame(60);
  await w.frame(HV.SLIDE_MS + 100);
  const live2 = rowsIn(w, "insp-list", ["insp-group:", "insp-proc:"]), hist2 = rowsIn(w, "insp-hist-items", ["insp-hgroup:", "insp-hist:"]);
  assert.deepEqual(live2, ["insp-group:sp", "insp-proc:rg1"], `a space with no live process: no group in the live half (${live2})`);
  assert.deepEqual(hist2, ["insp-hgroup:sp", "insp-hist:git1", "insp-hgroup:sp2", "insp-hist:ki2", "insp-hist:mk2"], `kiro under beta's name in the history half, the newest first (${hist2})`);
  // Taken out: no groups.
  await w.click("top-tab-join:sp2");
  await w.frame(20);
  assert(!w.ids(x => x.startsWith("insp-group:") || x.startsWith("insp-hgroup:")).length && !w.byId("insp-proc:ki2"), "beta taken out: one space, no groups");
  noErrors(w);
  // History off: the one list grouped the same way.
  const { sp: sp0, beta: b0 } = twoSpaces(), o = await twoWorld(sp0, b0, { history: "off" }), om = o.monitor();
  await o.hover("top-tab:sp2");
  await o.click("top-tab-join:sp2");
  for (let i = 0; i < 10 && !(om.D?.procs ?? []).some(p => p.id === "ki2"); i++) await o.frame(60);
  const one = rowsIn(o, "insp-list", ["insp-group:", "insp-proc:"]);
  assert(!o.byId("insp-line") && one[0] === "insp-group:sp" && one.includes("insp-group:sp2") && one.indexOf("insp-proc:ki2") > one.indexOf("insp-group:sp2") && one.indexOf("insp-proc:rg1") < one.indexOf("insp-group:sp2"), `History off: the one list grouped (${one})`);
  noErrors(o);
  pass("(R2F-a 4) several spaces in one view: the process Inspector's live half and history half each group their processes under a thin line with each space's name (the shown space first, then the added one; a group's head one row's room, its name small and dim with a thin line after it, no pointer of its own); the head counts both spaces' live processes; taken out, the groups go; with History off the one list grouped the same way");
}

// ---- 5. the moment column by the lead's rule (h2-report.md question 3), at 1,800, 1,200 and 700 px --------------------
// From the files Inspector's (or its strip's) left edge, over the second pillar and, where the rows reach that far, over
// their right ends; as wide as its rows need, at least 220 px, at most half the tree's width; it never moves the tree.
if (on()) {
  const W = await import(modFile("words"));
  const seen = [];
  for (const [width, height, tier] of [[1800, 1100, "wide"], [1200, 900, "medium"], [700, 900, "narrow"]]) {
    const w = await treeWorld({ pics: [scene1(T0, { rg: { running: false, ended: T0 - 100 } })], size: [width, height] }), m = w.monitor(), G = m.geo;
    assert.equal(G.tier, tier, `${width} px: ${tier}`);
    const boxes = () => m.L.rows.map(r => [r.key, JSON.stringify(m.rowBox(r.key))]), before = boxes(), geoBefore = mod.screen ? null : JSON.stringify([G.tree, G.pillar, G.files]);
    // (Narrow: the process strip slid out first, its history row then under the pointer.)
    if (G.procs.strip) { await w.hover(`list-strip:procs`); await w.frame(20); }
    await w.hover("insp-hist:rg1");
    await dwell(w);
    await w.frame(20);
    const at = w.byId("comet-moment-at"), col = w.byId("comet-moment"), M = m.moment?.M;
    assert(m.moment?.open && M?.id === "rg1" && at && col && w.ancestors(col).includes(at), `${width} px: rg's moment column out`);
    const F = m.geo.files, edge = F.column ? F.box : F.open ? F.overlay : F.strip, x = opv(at, "left"), left = opv(col, "left"), cw = opv(col, "w");
    assert(near(x, edge.x), `${width} px: it comes out at the files Inspector's ${F.column ? "" : "strip's "}left edge (${x} vs ${edge.x})`);
    const gap = F.column || F.open ? HV.MOMENT_GAP : HV.MOMENT_GAP_STRIP;
    assert(near(left + cw, -gap) && op(col, "spring")?.[1] === "left", `${width} px: its right edge just left of that edge (${gap} px), sliding on a left spring (${left} + ${cw})`);
    // (In L2's own px, the videos': 220 of them, not 220 U.)
    const fit = HV.momentFitW(M, m.now(), W.shown), want = Math.max(220, Math.min(fit, m.geo.tree.w / 2));
    assert.equal(HV.MOMENT_LEAST_PX, 220, "the least: 220 px");
    assert(near(cw, want) && cw >= 220 - 0.01 && cw <= m.geo.tree.w / 2 + 0.01, `${width} px: as wide as its rows need (${fit}), at least 220, at most half the tree (${m.geo.tree.w / 2}): ${cw}`);
    const x0 = x + left, x1 = x + left + cw, pillar = m.geo.pillar, rowsEnd = m.geo.tree.x + m.geo.tree.w;
    assert(x0 <= pillar.x + 0.01 && x1 >= pillar.x + pillar.w - 0.01, `${width} px: over the whole second pillar (${pillar.look}: ${x0}..${x1} over ${pillar.x}..${pillar.x + pillar.w})`);
    assert(x0 < rowsEnd, `${width} px: over the rows' right ends where it reaches them (${x0} < ${rowsEnd})`);
    assert.deepEqual(boxes(), before, `${width} px: the tree never moves (every row's box as before)`);
    // (Behind the files Inspector: drawn before it in the layer over the map.)
    const over = kidsOf(w.byId("comet-over")).map(n => S.idOf(n));
    assert(over.indexOf("comet-moment-at") >= 0 && over.indexOf("comet-moment-at") < over.indexOf("comet-files"), `${width} px: drawn under the files Inspector (${over})`);
    seen.push(`${width}: ${tier}, ${Math.round(cw)} px of ${Math.round(m.geo.tree.w)}`);
    noErrors(w);
    void geoBefore;
  }
  pass(`(R2F-a 5) the moment column at 1,800, 1,200 and 700 px (${seen.join("; ")}): out from the files Inspector's or its strip's left edge (drawn under it, sliding on a left spring; 4 px from a strip, so the second pillar's line is covered, not left as a sliver), over the whole second pillar and the rows' right ends, as wide as its rows need within 220 px (L2's px: it was 220 U, 275 px, over half the tree at 700 px) and half the tree's width; the tree's rows never move`);
}

// ---- 6. added spaces survive leaving comet's layout: kept per view as its history is, back when the view comes back ---
if (on()) {
  const { sp, beta } = twoSpaces();
  const w = await twoWorld(sp, beta), m = w.monitor(), joined = () => w.h.shared.get("comet.joined");
  await w.hover("top-tab:sp2");
  await w.click("top-tab-join:sp2");
  for (let i = 0; i < 10 && !(m.pic?.procs ?? []).some(p => p.id === "ki2"); i++) await w.frame(60);
  assert.deepEqual(m.joinedNow(), ["sp2"], "beta added");
  assert.deepEqual(joined(), { layout: ["sp2"] }, "recorded as the layout's (comet.joined)");
  // Leaving comet's layout ends the copy (Herdr starts a fresh one when it comes back, module scope kept).
  await S.closeCopy(w.root);
  assert.deepEqual(joined(), { layout: ["sp2"] }, "away: still recorded (the view keeps it, so the engine keeps its space)");
  const again = async () => { w.open(); await w.frame(); await w.resize(1800, 1100); await S.advance(200); await w.frame(5); await settle(w); return w.monitor(); };
  // (Meanwhile the record of it gone, as another copy's ending could leave it: the next copy shares it again.)
  w.h.shared.set("comet.joined", {});
  const m2 = await again();
  assert(m2 !== m, "a new copy of the view");
  assert.deepEqual(m2.joinedNow(), ["sp2"], "it comes back with beta added");
  for (let i = 0; i < 10 && !(m2.pic?.procs ?? []).some(p => p.id === "ki2"); i++) await w.frame(60);
  assert(m2.pic?.spaces?.length === 2 && m2.pic.procs.some(p => p.id === "ki2"), "beta polled and merged again: kiro in the view");
  assert(w.byId("insp-group:sp2") && w.byId("insp-proc:ki2"), "grouped under beta's name again");
  assert(opv(w.byId("top-tab:sp2"), "border_color")?.startsWith?.(mod.look.VIOLET), "its tab outlined as added, its slot the ✕");
  assert(m2.histView().procs(["sp"]).length > 0, "(its history came back too, as before)");
  assert.deepEqual(joined(), { layout: ["sp2"] }, "recorded again as the copy starts");
  // The view's ✕: its added spaces dropped with its history.
  S.call(w.root, "event", cx => m2.act.close(cx));
  await w.frame(5);
  assert(!joined()?.layout, `the view's ✕: beta no longer recorded for it (${JSON.stringify(joined())})`);
  await S.closeCopy(w.root);
  // (The layout's ✕ clears the mark too: sp marked again, as the owner would.)
  w.h.shared.set("comet.mark", { space: "sp", at: 2 });
  const m3 = await again();
  assert.deepEqual(m3.joinedNow(), [], "the next copy starts with nothing added");
  // Added again, then the mark cleared (Close every comet): the layout's added spaces go with its history.
  await w.hover("top-tab:sp2");
  await w.click("top-tab-join:sp2");
  await w.frame(60);
  assert.deepEqual(m3.joinedNow(), ["sp2"], "added again");
  w.h.shared.set("comet.mark", null);
  m3.histView();
  assert(!joined()?.layout && !joinsKept(m3), "the mark cleared: the layout's added spaces dropped, not recorded");
  noErrors(w);
  pass("(R2F-a 6) a view's added spaces are kept on its history: leaving comet's layout ends its copy but not them (still recorded meanwhile, comet.joined), the next copy comes back with them (polled, merged and grouped again, the tab outlined), its history too; the view's ✕ or the mark cleared drops them with its history");
}
