// Part FIXF-2 (round 2's last fixes, Dec 12 2026): the differences part VR6 found between the real app (merge-r2d 9d36b38)
// and the approved videos in hover words, strips, heads and process rows (vr6-report.md, compare-cloud/r2d/findings.md).
// Each section fails on 9d36b38 or on a planted bug (tests/mod/muts-fixf2.json). Made-up names only.
//   node tests/mod/fixf2.mjs        (FIXF2_ONLY=N: one section; COMET_MOD=<a mod folder>)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, opv, loadMod, modFile, showRow } from "./harness.mjs";

const ONLY = process.env.FIXF2_ONLY ? Number(process.env.FIXF2_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element"); };
const mod = await loadMod(), main = mod.main;
const TD = await import(modFile("treedraw"));

// ---- made-up places and pictures: a space "sp" at ~/w/sp, cargo reading src/ and writing target/debug/deps/ ----------
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null,
  tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0 - 5000,
  ended: o.ended ?? null, count: o.count ?? 1, at: files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]),
  places: files.map(f => [f[0], f[1], f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100 });
const file = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
const picOf = (seq, at, procs, files, outside = []) => ({ comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
  procs, files, outside, alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
const SRC = Array.from({ length: 30 }, (_, i) => `src/m${String(i).padStart(2, "0")}.rs`);
const scene = (at = T0, seq = 1, n = 12) => {
  const c = proc("c1", "cargo", SRC.slice(0, n).map((p, i) => [p, "read", at - 400 + i]));
  return picOf(seq, at, [c], SRC.slice(0, n).map((p, i) => file(p, [["c1", "read", 1, at - 400 + i]])));
};
// (Frames as the app draws them: every 16 ms.)
const steps = async (w, ms, step = 16) => { for (let t = 0; t < ms; t += step) await w.frame(step); };
const treeWorld = async (o = {}) => {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: o.pics ?? [scene()], history: o.history ?? 300, size: o.size ?? [1800, 1100],
    shared: { "comet.safety": false, ...(o.shared ?? {}) }, ...(o.props ? { props: o.props } : {}) });
  await w.frame(5);
  await steps(w, 1600);
  return w;
};
// ---- the list as GPUI sends its pointer (b2.mjs's helpers): map-scroll takes the move and the hover ------------------
const listEl = w => w.byId("map-scroll");
const evAt = (w, p, more = {}) => { const z = w.h.zoom ?? 1;
  return { position: { x: 100 + p.x * z, y: 100 + p.y * z }, local_position: { x: p.x * z, y: p.y * z }, modifiers: {}, ...more }; };
const spot = (m, k) => { const b = showRow(m, k); assert(b, `row ${k} on the list`); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
const pointAt = async (w, p, wait = 0) => { const c = listEl(w); if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
  w.fire(c, "on_mouse_move", evAt(w, p)); return w.frame(wait); };
const rootMove = w => w.fire(w.byId("comet"), "on_mouse_move", { position: { x: 5, y: 5 }, local_position: { x: 5, y: 5 }, modifiers: {} });
const hint = w => text(w.byId("hint-text") ?? w.byId("comet-hint"));
const idle = s => /^scroll/.test(s) && !/click/.test(s);
// The free map's words (the Inspectors' drag, resize, pin and put-back; Fit, zoom, the grid): none may be reachable on the tree.
const FREE = /\bDrag\b|move it|resize|on the grid|over the map|\bFit\b|left edge|first size|default size|Stay on top|\bzoom\b|nesting/i;

// ---- 1. (item 55) a tree row under the pointer names itself in the hint bar as its pill does, in the same draw; a lost
// ---- entry or a still pointer over a list that scrolls by itself still names the row under it ------------------------
if (on()) {
  const w = await treeWorld(), m = w.monitor(), k = m.L.rows.find(r => r.kind === "file").key;
  await pointAt(w, spot(m, k));
  const r = m.L.row.get(k);
  assert.equal(m.list.hot?.key, k, `(${k} under the pointer: its pill)`);
  assert.equal(hint(w).replace(/click.*$/, "").trim(), TD.pillName(r), `the hint bar names the row as its pill, in the same draw (${hint(w)})`);
  assert.equal(TD.pillName(r), "~/w/sp/src/m00.rs", "(its full name)");
  // (Its entry lost (a layout without it, GPUI's order): the pill's row still names itself, at once and at the next move.)
  m.hovers = m.hovers.filter(h => !String(h.el).startsWith("row:"));
  m.showHint(true); await w.frame(0);
  assert(hint(w).startsWith(TD.pillName(r)), `its entry gone, the pill's row still named (${hint(w).slice(0, 60)})`);
  await pointAt(w, { ...spot(m, k), x: spot(m, k).x + 3 });
  assert(m.hovers.some(h => h.el === `row:${k}`), `the next move tells the monitor again (${m.hovers.map(h => h.el)})`);
  // (A part with no words over the row (an entry deeper than the list's): the row's words, not the idle line.)
  m.hovers.push({ it: { id: "x-none", kind: "nothing-here" }, depth: 2, el: "x-none" }); m.showHint(true); await w.frame(0);
  assert(hint(w).startsWith(TD.pillName(r)), `under a part with no words: the row's (${hint(w).slice(0, 60)})`);
  m.hovers = m.hovers.filter(h => h.el !== "x-none");
  noErrors(w);
  // (The list scrolled by itself under the still pointer: the row now under it lit, its pill and words.)
  const w2 = await treeWorld({ pics: [scene(T0, 1, 30)], size: [1800, 700] }), m2 = w2.monitor(), k2 = m2.L.rows.find(r => r.kind === "file").key;
  const p2 = spot(m2, k2);
  await pointAt(w2, p2); await w2.frame(20);
  assert.equal(m2.list.hot?.key, k2, `(${k2} under the pointer)`);
  m2.list.scroll.s += 3 * m2.list.geo().rowH;
  m2.mapPart?.world?.set_props({ key: m2.pk }); m2.map?.set_props?.({ key: m2.pk });
  await steps(w2, 200);
  const under = m2.list.rowAt(p2);
  assert(under && under !== k2, `(another row under the still pointer once scrolled: ${under})`);
  assert.equal(m2.list.hot?.key, under, `the row now under the still pointer is the pill's (${m2.list.hot?.key}, ${under})`);
  assert(hint(w2).startsWith(TD.pillName(m2.L.row.get(under))), `and the hint bar names it (${hint(w2).slice(0, 60)})`);
  noErrors(w2);
  pass("(item 55) a tree row under the pointer: its full name in the hint bar as its pill writes it, in the same draw; still named with its entry lost or a wordless part over it, told again at the next move; the row the list scrolls under a still pointer lit and named");
}

// ---- 2. (item 55, N5, N6) every hover on the tree says what tree mode does (no free-map words reachable, no grips drawn);
// ---- any hover's words go back to the idle line after 5 s with no pointer move over comet and come back with a move; a
// ---- files row entered while the moment column slides back names the files row at once ------------------------------
if (on()) {
  for (const [size, props] of [[[1800, 1100], null], [[1440, 900], null], [[640, 900], null]]) {
    const w = await treeWorld({ size, ...(props ? { props } : {}) }), m = w.monitor(), said = [];
    const grips = w.ids(x => /-grip:/.test(x));
    assert.deepEqual(grips, [], `${size[0]} px: no frame grips on the tree (${grips.slice(0, 3)})`);
    const ids = w.ids(x => Boolean(w.byId(x)?.handlers?.on_hover) && x !== "map-scroll");
    for (const id of ids) { const n = w.byId(id); if (!n) continue; w.fire(n, "on_hover", true); await w.frame(0); said.push([id, hint(w)]); w.fire(n, "on_hover", false); await w.frame(0); }
    const bad = said.filter(([, s]) => FREE.test(s));
    assert.deepEqual(bad, [], `${size[0]} px: no free-map words in ${said.length} hovers (${bad.slice(0, 2).map(b => b.join(": ")).join(" | ")})`);
    assert(said.length >= 8, `(${size[0]} px: parts hovered: ${said.length})`);
    noErrors(w);
  }
  // (The 5 s rest: a row's words, then the idle line once nothing moved over comet for HINT_REST_MS; a move brings them back.)
  {
    const w = await treeWorld(), m = w.monitor(), k = m.L.rows.find(r => r.kind === "file").key;
    rootMove(w); await pointAt(w, spot(m, k));
    for (let i = 0; i < 7; i++) {
      await w.frame(1000);
      assert(hint(w).startsWith(TD.pillName(m.L.row.get(k))), `moving over comet, ${i + 1} s on (the last move 1 s before): the row's words stay (${hint(w).slice(0, 50)})`);
      rootMove(w);
    }
    await w.frame(main.HINT_REST_MS + 200);
    assert(idle(hint(w)), `no move over comet for ${main.HINT_REST_MS / 1000} s (the pointer left the window): the idle words (${hint(w).slice(0, 60)})`);
    assert(m.list.hot?.key === k, "(the row's pill and pointing stay: only the words rest)");
    rootMove(w); await w.frame(0);
    assert(hint(w).startsWith(TD.pillName(m.L.row.get(k))), `a move over comet: its words back at once (${hint(w).slice(0, 50)})`);
    // (A chip's too, and the Inspector's parts: every hover.)
    const proc = w.ids(x => x.startsWith("insp-proc:"))[0];
    await w.moveTo([proc, "insp-list"]); rootMove(w); await w.frame(50);
    assert(!idle(hint(w)), `(the process row's words: ${hint(w).slice(0, 50)})`);
    await w.frame(main.HINT_REST_MS + 200);
    assert(idle(hint(w)), `the process row's words rest too (${hint(w).slice(0, 60)})`);
    noErrors(w);
  }
  // (The moment column closing behind the files Inspector: a files row entered then, GPUI telling the column's head after
  // the row (reverse paint order), says the files row's words at once.)
  {
    const w = await treeWorld(), m = w.monitor(), proc = w.ids(x => x.startsWith("insp-proc:"))[0];
    await w.moveTo([proc, "insp-list"]); await steps(w, 1500);
    assert(m.moment?.open && w.byId("moment-head"), "(resting on the process row: its moment column out)");
    await w.moveTo(["map-scroll"]); await steps(w, 32);
    assert(m.moment && !m.moment.open && w.byId("moment-head"), "(left: the column closing, still drawn)");
    const row = w.ids(x => x.startsWith("files-row:"))[0];
    w.pointer.delete("map-scroll"); w.fire(listEl(w), "on_hover", false);
    for (const id of [row, "files-list", "moment-head"]) { w.pointer.add(id); w.fire(w.byId(id), "on_hover", true); }
    await w.frame(0);
    assert(hint(w).includes(row.slice(10).replace(/^src/, "")) && !/cargo/.test(hint(w)), `the files row's words at once, not the closing column's (${hint(w).slice(0, 70)})`);
    noErrors(w);
  }
  // (A moment part entered while the column was out: once the column is gone (MOMENT_GONE_MS after it closed), its entry
  // goes too, so it never stands over the files row the pointer moves on to.)
  {
    const w = await treeWorld(), m = w.monitor(), proc = w.ids(x => x.startsWith("insp-proc:"))[0];
    await w.moveTo([proc, "insp-list"]); await steps(w, 1500);
    assert(m.moment?.open && w.byId("moment-head"), "(resting on the process row: its moment column out)");
    w.pointer.add("moment-head"); w.fire(w.byId("moment-head"), "on_hover", true); await w.frame(0);
    assert(m.hovers.some(h => h.el === "moment-head"), "(the column's head under the pointer while it's out)");
    await w.moveTo(["moment-head"]); await steps(w, main.MOMENT_GONE_MS + 600);
    assert(!m.moment && !m.hovers.some(h => /^moment-/.test(h.el)), `the column gone, its entries too (${m.hovers.map(h => h.el)})`);
    const row = w.ids(x => x.startsWith("files-row:"))[0];
    w.fire(w.byId(row), "on_hover", true); await w.frame(0);
    assert(hint(w).includes(row.slice(10).replace(/^src/, "")), `and the files row the pointer moves on to names itself (${hint(w).slice(0, 60)})`);
    noErrors(w);
  }
  pass("(item 55, N5, N6) on the tree at 1,800, 1,440 and 640 px no frame grips and no free-map words in any hover; any hover's words go idle after 5 s with no move over comet (pill and pointing kept) and come back with a move; a files row entered while the moment column slides back names itself at once");
}

// ---- 3. (items 61, 62) the strips' chips keep their counts inside their frames as the video's (whole under 10,000,
// ---- compact above, at the video's size or smaller until they fit); the process strip's header is the video's ◎ ------
if (on()) {
  const CH = await import(modFile("chips")), LK = await import(modFile("look"));
  const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
  const walk = (x, out = []) => { if (!x || typeof x !== "object") return out; out.push(x); for (const k of kidsOf(x)) walk(k, out); return out; };
  const EDGE = 1.2 + 2;   // the box's frame and the flash's 2 px edge, inside the box
  const w0 = await treeWorld({ size: [1440, 900] }), m0 = w0.monitor(), W = m0.list.geo().files.strip.w - 8;
  const cases = [[[7, 11, 354, 1306, 1], ["7", "11", "354", "1,306", "1"]], [[1798, 2882, 9999, 12345, 1234567], ["1,798", "2,882", "9,999", "12k", "1.2M"]]];
  for (const [ns, labels] of cases) {
    m0.chipsWas = { read: ns[0], write: ns[1], new: ns[2], gone: ns[3], alert: ns[4] };
    m0.over?.set_props({ key: m0.pk }); await w0.frame(0);
    ["read", "write", "new", "gone", "alert"].forEach((k, i) => {
      const num = w0.byId(`strip-kind:${k}:n`), label = labels[i];
      assert.equal(text(num), label, `${ns[i]}: written ${label} (the strips' rule)`);
      const size = opv(num, "text_size"), wd = LK.textW(label, size);
      assert(size <= ([...label].length > 4 ? 10 : 11) && size >= 8, `${label}: at the video's size or smaller, 8 px at the least (${size})`);
      // (Linux rounds a run's width up to a whole window px, then a screen px: one more px at the most.)
      assert(wd + 1 <= W - 2 * EDGE, `${label}: inside the frame and the flash's edge (${wd.toFixed(1)} px at ${size} px in ${W - 2 * EDGE})`);
    });
  }
  noErrors(w0);
  // (In the real strips: medium's files strip and narrow's two, the counts by the same rule; the process strip's header.)
  for (const size of [[1440, 900], [640, 900]]) {
    const w = await treeWorld({ size }), m = w.monitor(), G = m.list.geo();
    assert(G.files.strip, `(${size[0]} px: the files strip)`);
    for (const k of ["read", "write", "new", "gone", "alert"]) {
      const n = w.byId(`strip-kind:${k}:n`);
      assert(n, `${size[0]} px: the ${k} chip's count drawn`);
      assert.equal(opv(n, "text_size"), CH.stackSize(text(n), G.files.strip.w - 8), `${size[0]} px: ${k}'s count at its fitting size`);
    }
    if (G.procs.strip) {
      const head = w.byId("strip-head"), strip = w.byId("list-strip:procs");
      assert(head && w.ancestors(head).includes(strip), `${size[0]} px: the process strip's header drawn in it`);
      const parts = walk(head), ring = parts.find(x => opv(x, "border") === 2.6), core = parts.filter(x => opv(x, "bg") && !opv(x, "border"));
      assert(ring && core.length >= 5, `${size[0]} px: a ring round a core with its glows and white middle, the video's ◎ (${parts.length} parts)`);
      assert(!kidsOf(strip).some(x => !S.idOf(x) && opv(x, "size") === 8 && opv(x, "rounded") === 4), `${size[0]} px: no plain 8 px dot for a header`);
    }
    noErrors(w);
  }
  pass("(items 61, 62) the strips' chip counts written whole under 10,000 and compact above, at the video's size or smaller until they fit inside the frame and the flash's edge (1,798, 2,882, 9,999); the process strip's header the video's ◎ (ring, core, glows), not a plain dot");
}

// ---- 4. (item 74) heads that share `/`'s input are drawn where the video draws them: each HEAD_U of the way along its
// ---- own cable (real_view3.py draw_cables: 80% of the cable's flattened points), so they meet in one where the cables
// ---- merge (VR6: three rings stacked 8 px apart down the cables) -----------------------------------------------------
if (on()) {
  const FL = await import(modFile("flow"));
  // (At the harness's own clock (p2.mjs's start): cables are for touches in the flow's last 3 s.)
  const three = (at = 1796731733998 + 400) => {
    const k = proc("k1", "kiro", [["src/m00.rs", "read", at - 900]], { pid: 101 }), c = proc("c1", "cargo", SRC.slice(1, 6).map((p, i) => [p, "read", at - 500 + i]), { parent: "k1", pid: 102 });
    const r = proc("r1", "rustc", SRC.slice(6, 10).map((p, i) => [p, "write", at - 200 + i]), { parent: "c1", pid: 103 });
    return picOf(1, at, [k, c, r], [file("src/m00.rs", [["k1", "read", 1, at - 900]]), ...SRC.slice(1, 6).map((p, i) => file(p, [["c1", "read", 1, at - 500 + i]])),
      ...SRC.slice(6, 10).map((p, i) => file(p, [["r1", "write", 1, at - 200 + i]]))]);
  };
  for (const size of [[1800, 1100], [1440, 900], [640, 900]]) {
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [three()], history: 300, size, shared: { "comet.safety": false } }), m = w.monitor();
    await w.frame(5);
    for (let i = 0; i < 120 && !(m.flow?.cables?.length === 3 && m.flow.cables.every(c => c.grown && c.head?.landed)); i++) await w.frame(16);
    const cs = m.flow.cables, narrow = m.list.geo().tier === "narrow";
    assert(cs.length === 3 && cs.every(c => c.grown && c.head?.landed), `${size[0]} px: (three cables grown, their heads landed: ${cs.length})`);
    for (const c of cs) assert.equal(c.u, narrow ? FL.HEAD_U_NARROW : FL.HEAD_U, `${size[0]} px: ${c.pr.name}'s head the video's place on its cable`);
    const xs = cs.map(c => c.head.x), ys = cs.map(c => c.head.y), rb = m.rowBox(m.L.root.key);
    assert(Math.max(...xs) - Math.min(...xs) <= 4 && Math.max(...ys) - Math.min(...ys) <= 6, `${size[0]} px: the three heads meet in one (spread ${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} x ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)} px)`);
    assert(cs.every(c => Math.abs(c.head.y - (rb.y + rb.h / 2)) <= 30 && c.head.x < rb.x), `${size[0]} px: where the cables merge, before /'s input`);
    // (Drawn there: the heads' elements in the circles' layer at those places, no words on them.)
    const layer = w.byId("flow-circles");
    assert(layer && cs.every(c => w.byId(c.id) && w.ancestors(w.byId(c.id)).includes(layer)), `${size[0]} px: (the heads drawn in the circles' layer)`);
    noErrors(w);
  }
  pass("(item 74) at 1,800, 1,440 and 640 px the heads of three comets sharing /'s input sit at the video's place on their own cables (HEAD_U; narrow HEAD_U_NARROW) and meet in one where the cables merge, before /'s input");
}

// ---- 5. (item 86) a process row as the video's: its name in its colour, the run time dim in a column of its own, then
// ---- its current file; a ×N count kept whole (the name cut, not the count); no time right after the name -------------
if (on()) {
  const D = await import(modFile("draw"));
  // (procCols: tight rooms keep the count.)
  for (const [name, count, depth, inner] of [["rustc", 54, 2, 260], ["build-script-build-with-a-long-name", 3, 1, 240], ["rustc", 54, 2, 200], ["cargo", 1, 1, 220]]) {
    const C = D.procCols({ name, count, depth, file: "target/debug/deps/libicu_segmenter-ae6e.d", time: "0:07" }, inner, { video: true });
    const tail = count > 1 ? ` \u00d7${count}` : "";
    assert(C.name.endsWith(tail) && (C.name === `${name}${tail}` || C.name.includes("\u2026")), `${name}${tail} in ${inner} px: the count whole, the name cut if anything (${C.name})`);
    assert(C.fileW === D.PROC_FILE_W && C.file.length <= "target/debug/deps/libicu_segmenter-ae6e.d".length, `(${name}: the file in its column, ${C.file})`);
  }
  // (Drawn: kiro › cargo › rustc ×54 at medium, the process column.)
  const at = 1796731733998 + 400;
  const k = proc("k1", "kiro", [["src/m00.rs", "read", at - 900]], { pid: 101 }), c = proc("c1", "cargo", [["src/m01.rs", "read", at - 500]], { parent: "k1", pid: 102 });
  const r = proc("r1", "rustc", [["src/m02.rs", "write", at - 200]], { parent: "c1", pid: 103, count: 54 });
  const pic = picOf(1, at, [k, c, r], [file("src/m00.rs", [["k1", "read", 1, at - 900]]), file("src/m01.rs", [["c1", "read", 1, at - 500]]), file("src/m02.rs", [["r1", "write", 1, at - 200]])]);
  for (const size of [[1440, 900], [1800, 1100]]) {
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [pic], history: 300, size, shared: { "comet.safety": false } }), m = w.monitor();
    await w.frame(5); await steps(w, 800);
    const rows = w.ids(x => x.startsWith("insp-proc:"));
    assert(rows.length >= 3, `${size[0]} px: (the three process rows: ${rows})`);
    const rr = rows.find(x => x === "insp-proc:r1");
    const rt = rr ? text(w.byId(rr)) : "";
    assert(/^r[a-z]*(\u2026)? \u00d754/.test(rt), `${size[0]} px: rustc's row keeps its count whole, the name cut first if anything (${rt})`);
    if (size[0] >= 1800) assert(rt.startsWith("rustc \u00d754"), `${size[0]} px: whole where the column has the room (${rt})`);
    for (const id of rows) {
      // ((SHOW-M5) Its parts inside the chips' dimming layer (insp-kind:<id>).)
      const row0 = w.byId(id), k0 = (row0.kidsResolved ?? row0.kids).filter(x => x && typeof x === "object"), row = k0.length === 1 && String(S.idOf(k0[0]) ?? "").startsWith("insp-kind:") ? k0[0] : row0;
      const kids = (row.kidsResolved ?? row.kids).filter(x => x && typeof x === "object"), pid = id.slice(10), time = w.byId(`insp-time:${pid}`);
      assert(time && kids[1] === time, `${size[0]} px: ${pid}: the time its row's second part, in a column of its own`);
      assert(opv(time, "min_w") === D.PROC_TIME_W && opv(time, "text_color") === mod.look.DIM, `${size[0]} px: ${pid}: the time dim, ${D.PROC_TIME_W} px wide at least (${opv(time, "text_color")}, ${opv(time, "min_w")})`);
      assert(opv(kids[0], "flex_1") !== undefined || kids[0].ops.some(o => o[0] === "flex_1"), `${size[0]} px: ${pid}: the name takes the room left`);
      assert(opv(kids[2], "w") === D.PROC_FILE_W && !kids.some(x => x.kind === "svg"), `${size[0]} px: ${pid}: the file in its ${D.PROC_FILE_W} px column, no kind icon (as the video)`);
    }
    noErrors(w);
  }
  pass("(item 86) process rows as the video's: the name in its colour (a ×N count kept whole, the name cut first), the run time dim in its own column where the video's starts, the current file in the column after it, no kind icon; at 1,440 and 1,800 px");
}

// ---- 6. (item 59) the idle hint says the videos' two ways and no more: wide "scroll ↕ the list · hover a row: its full
// ---- name here", below wide and in a pane "scroll ↕ the list · hover a strip to slide its Inspector out" -----------
if (on()) {
  const WIDE = [["scroll \u2195", "the list"], ["hover", "a row: its full name here"]], BELOW = [["scroll \u2195", "the list"], ["hover", "a strip to slide its Inspector out"]];
  for (const [form, tier, want] of [["layout", "wide", WIDE], ["layout", "medium", BELOW], ["layout", "narrow", BELOW], ["pane", "narrow", BELOW], ["layout", null, WIDE]]) {
    assert.deepEqual(main.mouseWays(form, tier), want, `${form} ${tier}: the video's two ways`);
  }
  for (const [size, want] of [[[1800, 1100], "scroll \u2195the listhovera row: its full name here"], [[1440, 900], "scroll \u2195the listhovera strip to slide its Inspector out"]]) {
    const w = await treeWorld({ size });
    await w.moveTo([]); await w.frame(0);
    assert.equal(text(w.byId("comet-hint")), want, `${size[0]} px: the idle line is the video's words alone`);
    noErrors(w);
  }
  pass("(item 59) the idle hint says the videos' two ways and no more: wide \"scroll ↕ the list · hover a row: its full name here\", below wide and in a pane \"… hover a strip to slide its Inspector out\"");
}
console.log(`${passed} sections passed`);
