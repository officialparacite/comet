// Part P3 (polish round 2: the Inspectors as the videos draw them; p3-briefing.md, compare-cloud/r2b/findings.md items
// 42, 58, 65, 67, 85-87 and 94-98): (1) a slid-out Inspector lets the tree through (84% with Tint's wash, its own card
// clear), its slot stays at the strip's inner edge (no beam across it), the files one lists its live files down the whole
// panel while its history is short, and the widths as videos 35 and 36 (400 px, 330 px); (2) the files Inspector's rows
// never overlap (no row glides where another is placed) and never clip (cut in the middle to the room they really have),
// and an engine's folded folder is never a row; (3) it lists every live file, the programs' own included; (4) a process
// row's current file whole when it fits, else cut in the middle; (5) history rows 28 px apart (the videos' pitch) and a
// live process's hover words count every file it touched in its last row life, not the engine's 50; (P3b: the lead's
// answers, Dec 12) (6) ((FIX) re-aimed: the lead's corrected bullet, Dec 12 ~04:30, the owner's fixed middle) the line
// between live and history fixed in the middle of both Inspectors, columns and slid out, at every width, whatever the
// counts, each half scrolling on its own, and a row crossing it starts where its live row was, the line staying; (7) live
// rows 28 px apart in both Inspectors (36 at 5.5 s), as the history rows. Made-up pictures
// (names and paths made up) on the real mod in the strict stub; each section fails on the base (merge-r2b 5aedcb1) or on
// a planted bug (tests/mod/muts-p3.json).
//   node tests/mod/p3.mjs          (P3_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, op, opv, text, loadMod, modFile } from "./harness.mjs";

const ONLY = process.env.P3_ONLY ? Number(process.env.P3_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const near = (a, b, d = 0.51) => Math.abs(a - b) <= d;
const mod = await loadMod(), LK = mod.look, HV = mod.halves, DR = mod.draw, PT = mod.point;
const FL = await import(modFile("files")), SC = await import(modFile("screen")), HU = await import(modFile("hues"));
const U = LK.U, alphaOf = c => typeof c === "string" && c.length === 9 ? parseInt(c.slice(7), 16) / 255 : typeof c === "string" ? 1 : 0;

// ---- made-up places and pictures: a space "sp" at ~/w/sp, a build (cargo, rustc), a key read by cat ------------------
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const SP = { id: "sp", index: 1, name: "sp", named: true, folder: SPF, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0 - 5000,
  ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100 });
const file = (path, who, o = {}) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who, ...o });
const picOf = (at, procs, files, o = {}) => ({ comet: 1, kind: "picture", seq: o.seq ?? 1, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
  procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [], unseen: o.unseen ?? 0, missed: 0, hidden_reads: 0 });
// Hex names in letters only (digit runs of 9 would read "…" with Group numbered folders), one for each I.
const hex = i => ((i * 2654435761) >>> 0).toString(16).replace(/[0-9]/g, d => "ghijklmnop"[d]);
// A build at AT: rustc (cargo's child) reading N sources and making N objects (long names), cargo reading OWN files of
// its own under ~/.cargo, cat reading ~/.ssh/id_test (sensitive, an alert), ended 2 s before.
function build(at, o = {}) {
  const n = o.n ?? 12, own = o.own ?? 0, src = [], made = [], mine = [];
  for (let i = 0; i < n; i++) src.push([`src/m${i}.rs`, "read", at - 4000 + i * 40]);
  for (let i = 0; i < n; i++) made.push([`target/debug/deps/lib${"q".repeat(i % 9)}rift_${hex(i + 7)}${hex(i + 3)}-cgu.${i}.rcgu.o`, "new", at - 3000 + i * 60]);
  for (let i = 0; i < own; i++) mine.push([`~/.cargo/registry/index/cache/${hex(i + 11)}`, "read", at - 2500 + i * 20]);
  const cargo = proc("c1", "cargo", [...mine, ["Cargo.toml", "read", at - 4500]], { pid: 200, started: at - 6000, args: ["test"] });
  const rustc = proc("r1", "rustc", [...src, ...made].slice(-50), { pid: 201, parent: "c1", started: at - 4100, count: 3 });
  const cat = proc("k1", "cat", [["~/.ssh/id_test", "read", at - 2000]], { pid: 202, running: false, ended: at - 1900, started: at - 2100 });
  // (Counts of one to four digits, so the rows' kinds take rooms of many widths.)
  const files = [file("Cargo.toml", [["c1", "read", 1, at - 4500]]), ...[...src, ...made].map(([p, k, t], i) => file(p, [["r1", k, [1, 12, 345, 6789][i % 4], t]]))];
  const outside = [...mine.map(([p, k, t]) => file(p, [["c1", k, 1, t]])), file("~/.ssh/id_test", [["k1", "read", 1, at - 2000]], { sensitive: true })];
  return picOf(at, [cargo, rustc, cat], [...files, ...(o.files ?? [])], { seq: o.seq ?? 1, outside: [...outside, ...(o.outside ?? [])], alerts: [{ path: "~/.ssh/id_test", proc: "k1", at: at - 2000 }], unseen: 1 });
}
const treeWorld = async (o = {}) => {
  mod.main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: o.pics ?? [build(T0)], history: o.history ?? "off", size: o.size ?? [1920, 1080],
    shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  for (let k = 0; k < 60 && w.monitor().flow?.moving?.(w.monitor().flow.now); k++) await w.frame(16);
  await w.frame(400);
  return w;
};
// ((FIX) The line between live and history fixed in the middle (the owner's choice in the design questions; the lead's
// corrected bullet, Dec 12 ~04:30): BOX px hold two halves of one height (a px apart at most) and the line between,
// whatever the rows' counts. HALVES: {live, hist, line}; true when they are so.)
const fixedMid = (box, H) => Boolean(H?.line) && Math.abs(H.live - H.hist) <= 1 && near(H.live + H.line + H.hist, Math.floor(box), 0.01);
// A part's box from its ancestors' lefts and tops up to (not including) STOP.
const absOf = (w, n, stop) => { let x = opv(n, "left") ?? 0, y = opv(n, "top") ?? 0; for (const a of w.ancestors(n)) { if (a === stop) break; x += opv(a, "left") ?? 0; y += opv(a, "top") ?? 0; } return { x, y, w: opv(n, "w"), h: opv(n, "h") }; };

// ---- 1. a slid-out Inspector: the tree through it, its slot at the strip's inner edge, the whole panel used, the widths
if (on()) {
  const p0 = build(T0), w = await treeWorld({ pics: [p0], size: [1440, 900], history: 300 }), m = w.monitor();
  let G = m.geo;
  assert.equal(G.tier, "medium", "1,440 px: medium");
  near(G.files.overlay.w, 400) || assert.fail(`the files Inspector slides out 400 px wide (video 35: 1,216-1,615 px): ${G.files.overlay.w}`);
  near(G.files.overlay.x + G.files.overlay.w + SC.SLIDE_GAP, G.files.strip.x) || assert.fail(`6 px clear of its strip, as video 35 (${G.files.overlay.x + G.files.overlay.w} vs ${G.files.strip.x})`);
  // (Folded: the slot on the strip's inner edge, drawn there.)
  const edge = which => { const s = m.geo[which].strip; return { x: which === "files" ? s.x : s.x + s.w, y: s.y + s.h / 2 }; };
  assert.deepEqual(m.slotOf("files"), edge("files"), "folded: the files slot at the strip's inner edge");
  const slotAt = (id, which) => { const n = w.byId(id); assert(n, `${id} drawn`); const b = absOf(w, n, w.byId("comet-over")); return { x: b.x + b.w / 2, y: b.y + b.h / 2, inPanel: w.ancestors(n).some(a => S.idOf(a) === (which === "files" ? "comet-files" : "comet-insp")) }; };
  { const s = slotAt("files-slot", "files"), e = edge("files"); assert(near(s.x, e.x) && near(s.y, e.y) && !s.inPanel, `folded: the files slot drawn at the strip's inner edge (${s.x}, ${s.y} vs ${e.x}, ${e.y})`); }
  await w.hover("list-strip:files", true);
  await w.frame(400);
  G = m.geo;
  assert(G.files.open && near(opv(w.byId("comet-files"), "w"), G.files.overlay.w), "hovered: the files Inspector slid out");
  // (The tree through it: the overlay's 84% fill and Tint's wash are its only fills; its own card clear.)
  const inner = kidsOf(w.byId("comet-files"))[0], [fill, wash] = kidsOf(inner), card = w.byId("comet-files-inspector");
  assert.equal(opv(fill, "bg"), LK.alpha(LK.HEADER_BG, 0.84), "the overlay's fill: 84% opaque");
  assert.equal(opv(wash, "bg"), "#ffffff0f", "Tint's 6% wash over it");
  assert(card && alphaOf(opv(card, "bg")) === 0, `the files Inspector's own card is clear over the tree (${opv(card, "bg")}: it covered the tree)`);
  // (Its slot stays at the strip's inner edge: no beam across the panel, no slot on the panel's tree side.)
  assert.deepEqual(m.slotOf("files"), edge("files"), `slid out: the files slot stays at the strip's inner edge (${JSON.stringify(m.slotOf("files"))})`);
  { const s = slotAt("files-slot", "files"), e = edge("files"); assert(near(s.x, e.x) && !s.inPanel, `slid out: the slot drawn at the strip's edge, not on the panel (${s.x} vs ${e.x})`); }
  // ((FIX) The line fixed in the middle slid out too, though nothing is below it yet (P3's four-row ride reverted): every
  // live file listed in the live half, which scrolls (checklist 67).)
  const F = m.F, box = FL.filesBoxH(m.filesAt().h) - 2 * FL.FILES_GAP, liveN = p0.files.length + p0.outside.length;
  assert(F.half?.line && F.hist.length === 0, `History on, nothing below the line yet (${F.hist?.length})`);
  assert(fixedMid(box, F.half) && near(F.list.h, F.half.live), `slid out, the line fixed in the middle with nothing below it (${F.half.live} / ${F.half.hist} px of ${box}; the live list ${F.list.h} px)`);
  assert(F.rows.length === liveN, `every live file listed in the live half (${F.rows.length} of ${liveN})`);
  assert(F.rows.length * FL.FILES_STEP - FL.FILES_GAP > F.list.h, `(more live files than the half shows: ${F.rows.length} rows, ${F.list.h} px)`);
  w.fire(w.byId("files-list"), "on_scroll_wheel", { delta: { y: -40 }, modifiers: {} });
  await w.frame(40);
  assert(m.F.list.top > 0, `the live half scrolls on its own (${m.F.list.top} px)`);
  // (Once files pass their row life, they go below the line, which stays in the middle.)
  w.core.push({ ...p0, seq: 2, at: T0 + 12_000, files: [...p0.files, file("src/late.rs", [["r1", "write", 1, T0 + 11_900]])] });
  await w.frame(120); await w.frame(400);
  const F2 = m.F;
  assert(F2.hist.length > 4 && fixedMid(box, F2.half) && near(F2.half.live, F.half.live) && near(F2.list.h, F2.half.live),
    `history (${F2.hist.length} files under ${F2.rows.length} live) below the line, which stayed in the middle (${F2.half.live} / ${F2.half.hist} px; before ${F.half.live})`);
  noErrors(w);
  // (Narrow, a 640 px pane's width: the process Inspector slides out 330 px wide, its card clear, its slot on the strip.)
  const n = await treeWorld({ size: [640, 900], history: 300 }), mn = n.monitor();
  assert.equal(mn.geo.tier, "narrow", "640 px: narrow");
  await n.hover("list-strip:procs", true);
  await n.frame(400);
  const Gn = mn.geo, ps = Gn.procs.strip;
  near(Gn.procs.overlay.w, 330) || assert.fail(`the process Inspector slides out 330 px wide (video 36: 1,090-1,420 px; 260 before): ${Gn.procs.overlay.w}`);
  assert(Gn.procs.open && near(opv(n.byId("comet-insp"), "w"), 330), "slid out to it");
  const pc = n.byId("comet-inspector");
  assert(pc && alphaOf(opv(pc, "bg")) === 0, `the process Inspector's own card is clear over the tree (${opv(pc, "bg")})`);
  assert.deepEqual(mn.slotOf("procs"), { x: ps.x + ps.w, y: ps.y + ps.h / 2 }, "its slot stays at the process strip's inner edge");
  noErrors(n);
  pass("(1) a slid-out Inspector: 84% with Tint's wash and its own card clear, so the tree shows through; its slot stays at the strip's inner edge, folded or out (no beam across the panel); (FIX) the line fixed in the middle slid out too, every live file listed in the live half, scrolling; 400 px at medium, the process one 330 px at narrow");
}

// ---- 2. the files Inspector's rows never overlap (no row glides where another is placed or passes it), never clip (cut
// in the middle to the room they have: the Inspector's border taken off), and an engine's folded folder is never a row
// The drawn rows' tops (path -> top) and which glide (a top spring).
const rowsDrawn = w => { const out = new Map(); for (const id of w.ids(x => x.startsWith("files-row:"))) { const n = w.byId(id); out.set(id.slice(10), { top: opv(n, "top"), glides: op(n, "spring")?.[1] === "top" }); } return out; };
// Pairs of rows that come within a row's height of each other on their way from BEFORE to NOW (a gliding row moves from
// its old top to its new one on a critically damped spring, every row on the same curve: at share s of the way it's at
// old + (new - old) s; a row placed at once, or new, is at its new top from the start).
function overlaps(before, now, h) {
  const way = [], out = [];
  for (const [p, r] of now) { const b = before.get(p); way.push({ p, from: b && r.glides ? b.top : r.top, to: r.top }); }
  for (let i = 0; i < way.length; i++) for (let j = i + 1; j < way.length; j++) {
    const a = way[i], b = way[j];
    for (let k = 0; k <= 20; k++) { const s = k / 20, ya = a.from + (a.to - a.from) * s, yb = b.from + (b.to - b.from) * s; if (Math.abs(ya - yb) < h - 0.5) { out.push(`${a.p} / ${b.p} at ${s}`); break; } }
  }
  return out;
}
if (on()) {
  const w = await treeWorld(), m = w.monitor(), H = FL.FILES_ROW;
  const before = rowsDrawn(w);
  assert(before.size >= 10, `files rows drawn: ${before.size}`);
  // (A newer touch: a new row placed near the top while the rows under it move down a step.)
  const p1 = build(T0 + 300, { seq: 2, files: [file("src/new.rs", [["r1", "write", 1, T0 + 250]])] });
  w.core.push(p1);
  await w.frame(120); await w.frame();
  const after = rowsDrawn(w), moved = [...after].filter(([p, r]) => before.has(p) && r.top !== before.get(p).top);
  assert(after.has("src/new.rs") && moved.length >= 5, `the new row drawn, the rows under it moved (${moved.length})`);
  const o1 = overlaps(before, after, H);
  assert(!o1.length, `no row passes over another as a new one comes in (${o1.length}: ${o1.slice(0, 2).join(", ")})`);
  // (An older file touched again: it goes to the top, past the rows above it.)
  const p2 = build(T0 + 600, { seq: 3, files: [file("src/new.rs", [["r1", "write", 1, T0 + 250]]), file("src/m3.rs", [["r1", "read", 1, T0 + 550]])] });
  const was = rowsDrawn(w);
  w.core.push(p2);
  await w.frame(120); await w.frame();
  const now2 = rowsDrawn(w), o2 = overlaps(was, now2, H);
  assert(now2.get("src/m3.rs")?.top < was.get("src/m3.rs")?.top && !o2.length, `a row going up past others doesn't glide through them (${o2.length}: ${o2.slice(0, 2).join(", ")})`);
  // (A row gone, nothing new: the rows below close up on their springs, as LF's.)
  const p3 = build(T0 + 900, { seq: 4, files: [file("src/m3.rs", [["r1", "read", 1, T0 + 550]])] });
  const was3 = rowsDrawn(w);
  w.core.push(p3);
  await w.frame(120); await w.frame();
  const now3 = rowsDrawn(w), up = [...now3].filter(([p, r]) => was3.has(p) && r.top < was3.get(p).top);
  assert(!now3.has("src/new.rs") && up.length > 0 && up.every(([, r]) => r.glides) && !overlaps(was3, now3, H).length, `a row gone: the rows below close up on their springs (${up.length})`);
  noErrors(w);
  pass("(2a) the files Inspector's rows never overlap: a new row coming in or a row going up past others is placed at once with the rows around it (no glide through another); a row gone, the rows below close up on their springs");
}
if (on()) {
  // (Never clip: every drawn row's name, kinds, gaps and padding fit the Inspector's content box: its width less the
  // border and padding. At several widths, in a column and slid out.)
  const need = (w, r) => {
    const name = text(w.byId(`files-name:${r.path}`)), kinds = r.kinds.reduce((a, x) => a + FL.FILES_KIND + 3 * U + LK.textW(LK.num(x.n), FL.FILES_KIND) + 7 * U, 0);
    return { name, px: LK.textW(name, FL.FILES_NAME) + kinds + (r.sens ? FL.FILES_KIND + 7 * U : 0) + 12 * U };
  };
  let rows = 0, cut = 0;
  for (const [size, slide] of [[[1600, 1000], false], [[1650, 1000], false], [[1700, 1000], false], [[1750, 1000], false], [[1800, 1000], false], [[1850, 1000], false], [[1920, 1080], false], [[2000, 1100], false], [[1440, 900], true], [[1200, 900], true]]) {
    const w = await treeWorld({ size }), m = w.monitor();
    if (slide) { await w.hover("list-strip:files", true); await w.frame(400); }
    const room = m.filesAt().w - 2 * FL.FILES_BORDER - 2 * FL.FILES_PX;
    for (const r of m.F.rows) {
      if (!w.byId(`files-row:${r.path}`)) continue;
      const q = need(w, r);
      rows++;
      if (q.name !== r.name) { cut++; assert(q.name.includes("\u2026") && !q.name.endsWith("\u2026"), `${r.path}: cut in the middle (${q.name})`); }
      assert(q.px <= room + 0.01, `${size.join("x")}${slide ? " slid out" : ""}: ${q.name} needs ${q.px.toFixed(2)} px of the ${room.toFixed(2)} it has (clipped by the kinds column)`);
    }
    noErrors(w);
  }
  assert(rows > 50 && cut > 10, `rows checked ${rows}, cut ${cut}`);
  // (An engine's folded folder (E8's: folder, folded, a count, no touch of its own) is never a row; one listed itself
  // (readdir, its own `did`: E9) is.)
  const pf = build(T0, { files: [{ path: "target", folder: true, folded: true, why: ["ignored"], count: 112 }, { path: ".git", folder: true, folded: true, why: ["git"], count: 9 },
    { path: "docs", folder: true, folded: true, why: ["big"], count: 40, did: "read", last: T0 - 100, who: [["c1", "read", 1, T0 - 100]] }] });
  const wf = await treeWorld({ pics: [pf] }), mf = wf.monitor();
  assert(!mf.F.rows.some(r => r.path === "target" || r.path === ".git"), `no row for an engine fold (${mf.F.rows.filter(r => !r.path.includes(".")).map(r => r.path)})`);
  assert(mf.F.rows.some(r => r.path === "docs"), "a folded folder listed itself (readdir) is a row");
  noErrors(wf);
  pass(`(2b) the files Inspector's rows never clip: ${rows} rows at ten widths (columns and slid out), each name cut in the middle to the room its row has (${cut} cut), its kinds whole; an engine's folded folder is no row, one listed itself is`);
}

// ---- 3. the files Inspector lists every live file, the programs' own included (round 2: "Nothing is exempt (a
// process's own files ...)"; checklist 42: picture 14 of the reel had 620 live files, 200 listed)
if (on()) {
  const pic = build(T0, { own: 40, n: 15 });
  const w = await treeWorld({ pics: [pic] }), m = w.monitor(), now = m.now(), life = 10_000;
  const all = [...pic.files, ...pic.outside].filter(e => e.did || e.gone || e.sensitive), live = all.filter(e => life - (now - e.last) > 0);
  const own = live.filter(e => e.path.startsWith("~/.cargo/"));
  assert(own.length === 40 && live.length === 40 + 15 * 2 + 2, `(the picture: ${live.length} live files, ${own.length} of them cargo's own)`);
  // ((MD, round 2: "nothing is exempt") The tree folds no program's own files now: cargo's are tree rows as any others.)
  assert(own.every(e => m.L.rowOf.has(e.path)), "(cargo's own files are tree rows)");
  const rows = m.F.rows, listed = new Set(rows.map(r => r.path));
  assert.equal(rows.length, live.length, `every live file listed, the programs' own too (${rows.length} of ${live.length}; ${own.filter(e => !listed.has(e.path)).length} of cargo's own missing)`);
  assert(rows[0].path === "~/.ssh/id_test" && rows[0].sens, "the sensitive file first");
  for (let i = 2; i < rows.length; i++) assert((rows[i - 1].last ?? 0) >= (rows[i].last ?? 0), `then the newest touch first (${rows[i - 1].path} before ${rows[i].path})`);
  const ownRow = rows.find(r => r.path === own[own.length - 1].path);
  assert(ownRow && ownRow.view === "~/.cargo/registry/index/cache/" + own[own.length - 1].path.split("/").pop() && ownRow.color === HU.procColor(m.pic.procs.find(p => p.id === "c1")),
    `an own file's row: its path from ~/, in cargo's colour (${ownRow?.view}, ${ownRow?.color})`);
  // (Drawn: windowed, the head counting them all.)
  const head = text(w.byId("files-head"));
  assert(head.includes(LK.num(live.length)), `the head counts every live file (${head})`);
  await w.frame(); noErrors(w);
  // (Hovering an own file's row lights cargo, as any file's.)
  const scrolled = w.byId(`files-row:${ownRow.path}`) ? ownRow : rows.find(r => r.path.startsWith("~/.cargo/") && w.byId(`files-row:${r.path}`));
  assert(scrolled, "an own file's row drawn in the list's window");
  await w.hover(`files-row:${scrolled.path}`);
  await w.frame(PT.POINT_DWELL_MS + 40);
  assert(m.pointing?.P?.kind === "file" && m.fadeAt("proc", "c1") === 1 && m.fadeAt("proc", "r1") < 1 && m.fadeAt("file", scrolled.path) === 1,
    `resting on it lights cargo and itself, the rest faded (${JSON.stringify(m.pointing?.P)}, ${m.fadeAt("proc", "c1")}, ${m.fadeAt("proc", "r1")}, ${m.fadeAt("file", scrolled.path)})`);
  await w.hover(`files-row:${scrolled.path}`, false);
  await w.frame(PT.POINT_DWELL_MS + 40);
  noErrors(w);
  // (Its life: an own file past its row life leaves the list, though the picture still has it.)
  w.core.push({ ...build(T0 + 12_000, { own: 40, n: 15, seq: 2 }), outside: pic.outside });
  await w.frame(120); await w.frame(400);
  assert(!m.F.rows.some(r => r.path.startsWith("~/.cargo/")), `past their row life they leave the list (${m.F.rows.filter(r => r.path.startsWith("~/.cargo/")).length} left)`);
  noErrors(w);
  pass(`(3) the files Inspector lists every live file: ${live.length} with cargo's own ${own.length} under ~/.cargo (the tree folds them into its comet), alerts first, the newest first, from ~/, in their process's colour; the head counts them all; resting on one lights its process`);
}

// ---- 4. a process row's last column, its current file: whole when it fits the room the row leaves, else cut in the
// middle to that room (video 35 at 10 s and 36 at 5.5 s: `err.rs`, `invoke…estamp`, `regex_…rcgu.o`)
if (on()) {
  const at = T0, deep = "target/debug/deps/regex_syntax-5f2cbd8e1a7c3d9f.regex_syntax.b2c4dd-cgu.03.rcgu.o";
  const kiro = proc("a1", "kiro", [["src/err.rs", "write", at - 300]], { pid: 300, started: at - 10_000 });
  const cargo = proc("c1", "cargo", [["target/debug/build/rift-ab/invoked.timestamp", "new", at - 200]], { pid: 301, parent: "a1", started: at - 9000 });
  const rustc = proc("r1", "rustc", [[deep, "new", at - 100]], { pid: 302, parent: "c1", started: at - 7000, count: 26 });
  const pic = picOf(at, [kiro, cargo, rustc], [file("src/err.rs", [["a1", "write", 1, at - 300]]), file("target/debug/build/rift-ab/invoked.timestamp", [["c1", "new", 1, at - 200]]), file(deep, [["r1", "new", 1, at - 100]])]);
  const check = (w, where) => {
    const m = w.monitor(), inner = m.panelAt().w - 40 * U - 3 * U, out = [];
    for (const p of m.D.procs) {
      const row = w.byId(`insp-proc:${p.id}`), f = w.byId(`insp-procfile:${p.id}`);
      assert(row && f, `${where}: ${p.name}'s row and its file drawn`);
      const [nameEl, timeEl] = kidsOf(row), name = text(nameEl), drawn = text(f), full = String(p.file);
      // ((FIXF-2, item 86) re-aimed: the video's columns: the file has its own column, PROC_FILE_W after the time's.)
      const room = DR.PROC_FILE_W - DR.PROC_ROUND;
      void name; void timeEl; void inner;
      assert(LK.textW(drawn, DR.INSP_SMALL) <= room + 0.01, `${where}: ${p.name}'s file fits its room (${drawn}: ${LK.textW(drawn, DR.INSP_SMALL)} of ${room.toFixed(1)} px)`);
      if (LK.textW(full, DR.INSP_SMALL) <= room) assert.equal(drawn, full, `${where}: ${p.name}'s ${full} whole: it fits (${room.toFixed(1)} px free; drawn ${drawn})`);
      else {
        const i = drawn.indexOf("\u2026"), ch = LK.textW("x", DR.INSP_SMALL);
        assert(i > 0 && i < drawn.length - 1 && full.startsWith(drawn.slice(0, i)) && full.endsWith(drawn.slice(i + 1)), `${where}: ${p.name}'s ${full} cut in the middle, its start and end kept (${drawn})`);
        assert(LK.textW(drawn, DR.INSP_SMALL) > room - 2 * ch, `${where}: cut to the room it has (${drawn} in ${room.toFixed(1)} px)`);
      }
      out.push(drawn);
    }
    return out;
  };
  const w = await treeWorld({ pics: [pic], size: [1440, 900] }), got = check(w, "medium");
  assert(got.includes("err.rs"), `kiro's err.rs whole at medium (${got})`);
  noErrors(w);
  const n = await treeWorld({ pics: [pic], size: [640, 900] });
  await n.hover("list-strip:procs", true);
  await n.frame(400);
  const gotN = check(n, "the pane's slide-out");
  assert(gotN.every(s => s !== "\u2026"), `none cut to "…" alone in the pane's slide-out (${gotN})`);
  noErrors(n);
  pass(`(4) a process row's current file whole when it fits the room its row leaves (${got[0]}), else cut in the middle to it (${got.slice(1).join(", ")}; the pane's slide-out ${gotN.join(", ")})`);
}

// ---- 5. history rows 28 px apart (the videos' pitch: 15 rows in real-wide's history half where the build fit 12), and a
// live process's hover words count every file it touched in its last row life (31 at 3 s: "cargo, live, touched 737
// files in its last 10 s"; the engine sends a process's newest 50 only: core picture.rs PROC_FILES)
if (on()) {
  assert.equal(HV.HALF_STEP, 28, "a history row's pitch: 28 px (real_view3 proc_list and file_list)");
  const at = T0, ended = Array.from({ length: 15 }, (_, i) => proc(`e${i}`, `tool${i}`, [[`src/t${i}.rs`, "read", at - 3000 - i * 100]], { pid: 400 + i, running: false, ended: at - 2000 - i * 100, started: at - 4000 - i * 100 }));
  const pic = picOf(at, ended, ended.map((p, i) => file(`src/t${i}.rs`, [[p.id, "read", 1, at - 3000 - i * 100]])));
  const w = await treeWorld({ pics: [pic], history: 300 }), m = w.monitor(), H = m.D.hlist;
  assert(m.D.hist.length === 15 && H, `15 processes below the line (${m.D.hist.length})`);
  const tops = m.D.hist.map(h => w.byId(`insp-hist:${h.id}`)).filter(Boolean).map(n => opv(n, "top")).sort((a, b) => a - b);
  for (let i = 1; i < tops.length; i++) assert(near(tops[i] - tops[i - 1], 28), `history rows 28 px apart (${tops[i] - tops[i - 1]})`);
  // (In view: as many as fit at 28 px, more than at the old 32.5 px (26 U); real-wide's 15 also needs the videos' chrome,
  // part P1's.)
  const fit = Math.floor((H.h + HV.HALF_GAP) / HV.HALF_STEP), at325 = Math.floor((H.h + 2.5) / 32.5), seen = tops.filter(t => t - H.top >= -0.5 && t - H.top + HV.HALF_ROW <= H.h + 0.5).length;
  assert(seen === Math.min(15, fit) && fit > at325, `${seen} history rows in view of ${H.h} px (${fit} fit at 28 px, ${at325} at 32.5)`);
  noErrors(w);
  // (The hover words: cargo touched 860 files in its last 10 s; the picture's process lists its newest 50.)
  const files = Array.from({ length: 860 }, (_, i) => file(`target/debug/deps/o-${String.fromCharCode(97 + (i % 26), 97 + (Math.floor(i / 26) % 26))}${Math.floor(i / 676)}.rmeta`, [["c1", i % 3 ? "new" : "read", 1, at - 4000 + i * 4]]));
  // (And ten of its own outside the space, under ~/.cargo.)
  const mine = Array.from({ length: 10 }, (_, i) => file(`~/.cargo/registry/src/x${String.fromCharCode(97 + i)}.rs`, [["c1", "read", 1, at - 3000 + i]]));
  const old = file("target/old.d", [["c1", "read", 1, at - 30_000]]), cargo = proc("c1", "cargo", files.slice(-50).map(f => [f.path, f.did, f.last]), { pid: 500, started: at - 20_000 });
  // (And rustc, its child, with twenty files of its own: not cargo's.)
  const rf = Array.from({ length: 20 }, (_, i) => file(`target/debug/deps/r-${String.fromCharCode(97 + i)}.o`, [["c1/r", "new", 1, at - 2000 + i]])), rustc = proc("c1/r", "rustc", rf.map(f => [f.path, f.did, f.last]), { pid: 501, parent: "c1", started: at - 3000 });
  const wb = await treeWorld({ pics: [picOf(at, [cargo, rustc], [...files, old, ...rf], { outside: mine })], history: 300 }), mb = wb.monitor();
  await wb.hover("insp-proc:c1");
  await wb.frame(PT.POINT_DWELL_MS + 40); await wb.frame(40); await wb.frame(40);
  const M = mb.moment?.M, hint = text(wb.byId("hint-text"));
  assert(M && M.live && M.files.length + (M.more ?? 0) === 870, `the moment column holds every file cargo touched in its last 10 s (${M && M.files.length + (M.more ?? 0)} of 870, not the engine's 50)`);
  assert(hint.includes("cargo, live, touched 870 files in its last 10 s"), `the hint bar counts them (${hint})`);
  noErrors(wb);
  pass(`(5) history rows 28 px apart (${seen} in view of ${H.h} px where ${at325} fit at 32.5 px); a live process's hover words count every file it touched in its last row life: "${hint.slice(0, 60)}"`);
}

// ---- 6. ((FIX) re-aimed from P3b's riding line: the lead's corrected bullet, Dec 12 ~04:30, "the line between live
// and history stays FIXED IN THE MIDDLE of each Inspector, columns and slide-outs alike, as the owner decided in the
// design questions") whatever the counts (35 at 16 s's none live and 15 ended, 36 at 5.5 s's 4 and 5, both overflowing,
// only the history, only the live rows), at every width: live rows down from the top of their half, history rows up
// from the bottom of theirs (the newest on top of them), each half scrolling on its own
// (A crowd: NL running processes and NH ended ones, each with a file of its own; 12 s on (past the 10 s row life) the
// running ones touch theirs again, so NL files are live and the NH ended ones' files have moved below the line too.)
const crowd = (at, nl, nh, seq, again) => {
  const procs = [], files = [];
  for (let i = 0; i < nl; i++) { const t = at - (again ? 400 : 500) - i; procs.push(proc(`l${i}`, `run${i}`, [[`src/l${i}.rs`, "read", t]], { pid: 600 + i, started: T0 - 8000 })); files.push(file(`src/l${i}.rs`, [[`l${i}`, "read", 1, t]])); }
  for (let i = 0; i < nh; i++) { const t = T0 - 3000 - i * 10; procs.push(proc(`h${i}`, `done${i}`, [[`src/h${i}.rs`, "read", t]], { pid: 900 + i, running: false, ended: T0 - 2000 - i * 10, started: T0 - 6000 })); files.push(file(`src/h${i}.rs`, [[`h${i}`, "read", 1, t]])); }
  return picOf(at, procs, files, { seq });
};
const crowdWorld = async (size, nl, nh) => {
  const w = await treeWorld({ pics: [crowd(T0, nl, nh, 1)], size, history: 300 });
  w.core.push(crowd(T0 + 12_000, nl, nh, 2, true));
  await w.frame(120); await w.frame(400);
  return w;
};
// (One Inspector's halves against the rule, as described and as drawn: the live half's part (its list, or its room kept
// while it's empty), the history half's, its rows sitting at its bottom while they don't fill it; each overflowing half
// scrolled a step by the wheel over it, on its own.)
const fixedAt = (w, which, nl, nh, where) => {
  const m = w.monitor(), procs = which === "procs", D = procs ? m.D : m.F, ROW = 26, STEP = 28;
  const box = procs ? DR.listBoxH(m.inspH()) - 2 * DR.LIST_GAP : FL.filesBoxH(m.filesAt().h) - 2 * FL.FILES_GAP;
  const live = procs ? D?.procs?.length : D?.rows?.length, hist = D?.hist?.length;
  assert(live === nl && hist === nh, `${where}: the ${which} Inspector's ${live} live and ${hist} history rows (${nl} and ${nh} made)`);
  assert(fixedMid(box, D.half), `${where}: the ${which} Inspector's halves ${D.half?.live} / ${D.half?.hist} px of ${Math.floor(box)}: the line fixed in the middle`);
  const lEl = w.byId(procs ? (nl ? "insp-list" : "insp-live-empty") : (nl ? "files-list" : "files-live-empty")), hEl = w.byId(procs ? "insp-hist" : "files-hist");
  assert(lEl && hEl && near(opv(lEl, "h"), D.half.live) && near(opv(hEl, "h"), D.half.hist), `${where}: the ${which} Inspector's halves drawn so (${opv(lEl, "h")} / ${opv(hEl, "h")})`);
  if (nh) {
    const tops = kidsOf(kidsOf(hEl)[0]).map(n => opv(n, "top")).sort((a, b) => a - b), need = nh * STEP - 2;
    const first = need < D.half.hist ? D.half.hist - need : 0;
    assert(near(tops[0], first), `${where}: the ${which} Inspector's history grows up from its half's bottom (its newest row ${tops[0]} px below the line, ${first} wanted)`);
    if (need <= D.half.hist) assert(near(tops.at(-1) + ROW, D.half.hist), `${where}: its oldest row at the half's bottom edge (${tops.at(-1) + ROW} of ${D.half.hist})`);
  }
  const wheel = (id, W) => { const n = w.byId(id); assert(n?.handlers?.on_scroll_wheel, `${where}: ${id} scrolls`); w.fire(n, "on_scroll_wheel", { delta: { y: -30 }, modifiers: {} }); return W(); };
  if (nl * STEP - 2 > D.half.live) assert(wheel(procs ? "insp-list" : "files-list", () => (procs ? m.D : m.F).list.top) > 0, `${where}: the ${which} Inspector's live half scrolls on its own`);
  if (nh * STEP - 2 > D.half.hist) assert(wheel(procs ? "insp-hist" : "files-hist", () => (procs ? m.D : m.F).hlist.top) > 0, `${where}: the ${which} Inspector's history half scrolls on its own`);
  return `${which} ${nl}/${nh}: ${Math.round(D.half.live)}/${Math.round(D.half.hist)}`;
};
if (on()) {
  const got = [];
  // (Five crowds: 35 at 16 s (none live, 15 ended), 36 at 5.5 s (4 and 5), both overflowing, only the history, only the
  // live rows; wide with both columns; medium with the process column and the files Inspector slid out; narrow with both
  // slid out in turn.)
  const A = [0, 15], B = [4, 5], C = [40, 40], D = [3, 60], E = [60, 3];
  for (const [size, tier, crowds] of [[[1920, 1080], "wide", [A, B, C, D, E]], [[1440, 900], "medium", [A, C, D, E]], [[640, 900], "narrow", [B, C, E]]]) {
    for (const [nl, nh] of crowds) {
      const w = await crowdWorld(size, nl, nh), m = w.monitor(), where = `${tier} ${nl} live, ${nh} ended`;
      assert.equal(m.geo.tier, tier, `${size.join("x")}: ${tier}`);
      if (tier === "narrow") { await w.hover("list-strip:procs", true); await w.frame(400); }
      got.push(fixedAt(w, "procs", nl, nh, where + (tier === "narrow" ? " (slid out)" : "")));
      if (tier === "narrow") { await w.hover("list-strip:procs", false); await w.frame(400); }
      if (tier !== "wide") { await w.hover("list-strip:files", true); await w.frame(400); }
      got.push(fixedAt(w, "files", nl, nh, where + (tier !== "wide" ? " (slid out)" : "")));
      noErrors(w);
    }
  }
  pass(`(6) (FIX) the line fixed in the middle of both Inspectors, columns and slid out, wide, medium and narrow, whatever the counts (35 at 16 s's 0 and 15, 36 at 5.5 s's 4 and 5, both overflowing, one alone): live rows down from the top, history up from its half's bottom, each half scrolling on its own (${got.slice(0, 4).join("; ")} ...)`);
}

// ---- 6b. ((FIX) re-aimed) a process that ends slides across the line from where its live row was on screen, the line
// staying where it is as it crosses (R2F-a's slide drawn in the line's part)
if (on()) {
  const w = await crowdWorld([1920, 1080], 4, 5), m = w.monitor(), live0 = m.D.half.live, row = w.byId("insp-proc:l3"), top0 = opv(row, "top");
  assert(row && w.byId("insp-hist:h0") && !w.byId("insp-hist:l3"), "run3 running: its live row above the line");
  const end = m.now() + 50, p = crowd(end + 10, 4, 5, 3, true), l3 = p.procs.find(x => x.id === "l3");
  Object.assign(l3, { running: false, ended: end });
  w.core.push(p);
  for (let k = 0; k < 20 && !m.slides?.size && !w.byId("insp-hist:l3"); k++) await w.frame(16);
  const g = w.byId("insp-slide:l3"), from = top0 - DR.LIST_GAP - live0;
  assert(g && w.ancestors(g).includes(w.byId("insp-line")), "it ended: its row sliding in the line's part");
  assert(near(live0, m.D.half.live, 0.01), `the line stayed in the middle as it crossed (the live half ${live0} -> ${m.D.half.live} px)`);
  assert(near(opv(g, "top"), from), `drawn first where its live row was on screen: ${opv(g, "top")} px from the line (${from})`);
  noErrors(w);
  pass(`(6b) (FIX) a process that ends slides across the line from where its live row was, the line staying in the middle as it crosses (${live0} px)`);
}

// ---- 7. (P3b, the lead's answer to P3's question 2) live rows at the videos' pitch, 28 px, as history rows are, in both
// Inspectors, columns and slid out (36 at 5.5 s: kiro, cargo and rustc rows 28 px apart; real_view3 proc_list and
// file_list `* 28`, a 26 px hover band)
if (on()) {
  assert(DR.LIST_STEP === 28 && FL.FILES_STEP === 28 && HV.HALF_STEP === 28, `a row 28 px below the one before, live and history (the comet list ${DR.LIST_STEP}, files ${FL.FILES_STEP}, history ${HV.HALF_STEP})`);
  const got = [];
  for (const [size, tier] of [[[1920, 1080], "wide"], [[640, 900], "narrow"]]) {
    const w = await crowdWorld(size, 6, 5), m = w.monitor();
    assert.equal(m.geo.tier, tier, `${size.join("x")}: ${tier}`);
    const pitch = (ids, what) => {
      const rows = ids.map(id => w.byId(id)).filter(Boolean), tops = rows.map(n => opv(n, "top")).sort((a, b) => a - b);
      assert(rows.length === ids.length && rows.length >= 6, `${tier}: ${what}: ${rows.length} rows drawn of ${ids.length}`);
      for (let i = 1; i < tops.length; i++) assert(near(tops[i] - tops[i - 1], 28), `${tier}: ${what}: live rows 28 px apart (${tops[i] - tops[i - 1]})`);
      assert(rows.every(n => near(opv(n, "h"), 26)), `${tier}: ${what}: each row's hover band 26 px (${rows.map(n => opv(n, "h"))})`);
      got.push(`${tier} ${what} ${tops.slice(0, 3).map(t => Math.round(t)).join("/")}`);
    };
    if (tier === "narrow") { await w.hover("list-strip:procs", true); await w.frame(400); }
    pitch(m.D.procs.map(p => `insp-proc:${p.id}`), "the process Inspector");
    // (Its parts a gap of the list's apart, as the lines from its rows and its halves count them: draw.js LIST_TOP.)
    assert(near(opv(w.byId("insp-scroll"), "gap"), DR.LIST_GAP, 1e-9), `${tier}: the process Inspector's parts ${DR.LIST_GAP} px apart, as its rows' lines count them (${opv(w.byId("insp-scroll"), "gap")})`);
    if (tier === "narrow") { await w.hover("list-strip:procs", false); await w.hover("list-strip:files", true); await w.frame(400); }
    pitch(m.F.rows.map(r => `files-row:${r.path}`), "the files Inspector");
    noErrors(w);
  }
  pass(`(7) live rows 28 px apart in both Inspectors, columns and slid out, as history rows (${got.join("; ")})`);
}

console.log(`p3: ${passed} passed`);
