// The two Inspectors in tree mode (part FI of the flow redesign, Dec 11 2026): the files Inspector (files.js, main.js
// filesAt and its kin), the process Inspector's slot and place, the Inspectors' smaller text. Tree mode's layout comes
// from FT (tree.js); here it's made up over the boxes layout from the contract's shape of L (contract.md "the layout L
// in tree mode"), so these checks stand alone.
//   TZ=UTC node tests/mod/insp.mjs
//   COMET_MOD=<a mod folder> ...      another copy of the mod (tests/mod/mutate.py with COMET_SUITE=insp.mjs)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, picture, text, op, opv, S, loadMod, obsolete2b } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element"); };
const plainHovers = t => t.all.filter(n => (n.ops.some(o => o[0] === "hover") || n.handlers.on_hover) && !S.idOf(n)).map(n => n.kind);

// A made-up tree layout over boxes layout L for picture PIC (the contract's fields): one file row per path the picture's
// boxes have (a folded folder by its own path), except O.dead's (not alive: neither a row's member nor in rowOf) and
// O.own's (a program's own files: members of no row, not in rowOf); O.dup: a folder row whose members repeat two file
// rows' paths (a path the map shows twice is listed once). Rows ROW_H apart from TOP, the prism left of them, the second
// pillar right of them.
const ROW_H = 36, TX = 400, TW = 300, TOP = 40;
function treeOf(L, pic, o = {}) {
  const rows = [], row = new Map(), rowOf = new Map(), dead = new Set(o.dead ?? []), own = new Set(o.own ?? []);
  const boxes = [...(pic.files ?? []), ...(pic.outside ?? [])].filter(e => e && typeof e.path === "string" && (!e.folder || e.folded));
  let y = TOP;
  const add = (key, kind, members, depth = 1) => {
    const r = { id: `row:${key}`, key, path: key, root: "", depth, kind, name: key, open: kind === "dir", folded: 0, group: 0, members, by: null, did: null, sens: false,
      ticks: 10, meter: 1, dead: false, parent: null, x: TX + depth * 20, y, w: TW - depth * 20, h: 30, inp: { x: TX + depth * 20, y: y + 15 }, out: { x: TX + TW, y: y + 15 }, guideX: TX + depth * 20 - 10 };
    rows.push(r); row.set(key, r); y += ROW_H;
    return r;
  };
  const shownPaths = boxes.map(e => e.path).filter(p => !dead.has(p) && !own.has(p));
  if (o.dup && shownPaths.length >= 2) add("(dup)", "dir", shownPaths.slice(0, 2), 0);
  // ((M1) The file rows in one folder row, as FT's tree has them, so FF's flow (merged) has cables into it.)
  add("(top)", "dir", [], 0);
  for (const p of shownPaths) { add(p, "file", [p]).parent = "(top)"; rowOf.set(p, p); }
  // (A dead path in a member list: it isn't alive, rowOf doesn't know it, the files Inspector leaves it out.)
  if (dead.size) add("(dead)", "dir", [...dead], 0);
  L.mode = "tree";
  L.rows = rows; L.row = row; L.rowOf = rowOf;
  L.prism = { x: TX - 80, y: TOP, w: 34, h: Math.max(30, y - TOP), inp: { x: TX - 80, y: TOP + (y - TOP) / 2 } };
  L.pillar = { x: TX + TW + 60, y: TOP, w: 34, h: Math.max(30, y - TOP), out: { x: TX + TW + 94, y: TOP + (y - TOP) / 2 } };
  // (The map's bounds: the tree's, as FT's layout gives them for Fit.)
  L.w = L.pillar.x + L.pillar.w + 20; L.h = y + 20;
  return L;
}
// A world in tree mode: every layout the canvas makes goes through treeOf (O: its options), the rows findable by id (FT's
// find does that), the map laid out again so.
async function treeWorld(opts = {}, tree = {}) {
  const w = await world(opts), m = w.monitor(), cv = m.canvas, lay = cv.lay.bind(cv), find = m.find.bind(m);
  cv.lay = (pic, o) => treeOf(lay(pic, o), pic, typeof tree === "function" ? tree() : tree);
  m.find = id => find(id) ?? (String(id).startsWith("row:") ? m.L?.row?.get(String(id).slice(4)) ?? null : null);
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true, hint: true }, cx); });
  await w.frame();
  return w;
}
const setView = async (w, v) => { S.call(w.root, "event", cx => w.monitor().canvas.set(v, cx, true)); return w.frame(); };
const rowIds = w => w.ids(x => x.startsWith("files-row:")).map(x => x.slice(10));
// Where the files Inspector is drawn on screen (the view's px): its element's place inside the Inspector's.
const filesDrawn = w => { const a = w.byId("comet-insp"), b = w.byId("comet-files"); return { x: opv(a, "left") + opv(b, "left"), y: opv(a, "top") + opv(b, "top"), w: opv(b, "w"), h: opv(b, "h") }; };

const BUSY = picture("scene-busiest");
const FM = (await loadMod()).files;

// ---- (FI) the files Inspector's rows, from a picture and a made-up tree layout -----------------------------------
{
  const w = await treeWorld({ pics: [BUSY] }, { dead: ["Cargo.toml"], own: [".gitignore"], dup: true }), m = w.monitor(), L = m.L, pic = m.pic;
  assert.equal(L.mode, "tree", "the made-up layout is the tree's");
  const R = m.F.rows, paths = R.map(r => r.path);
  const all = [...pic.files, ...pic.outside].filter(e => !e.folder || e.folded).map(e => e.path);
  const want = all.filter(p => p !== "Cargo.toml" && p !== ".gitignore");
  assert.deepEqual([...paths].sort(), [...want].sort(), "every path the map shows, once each: a dead one and a program's own file left out, one shown twice listed once");
  assert.equal(new Set(paths).size, paths.length, "no path twice");
  // Alerts first (a sensitive file, or one an alert names), then the newest touch first, then by path.
  const byPath = new Map([...pic.files, ...pic.outside].map(e => [e.path, e]));
  const sens = R.filter(r => r.alert);
  assert(sens.length >= 1 && R.slice(0, sens.length).every(r => r.alert) && R.slice(sens.length).every(r => !r.alert), `alerts first (${sens.length})`);
  assert(sens.some(r => r.path.endsWith(".ssh/id_ed25519") && r.sens), "the sensitive key is an alert");
  const lastOf = p => { const e = byPath.get(p); return Number.isFinite(e.last) ? e.last : typeof e.gone === "number" ? e.gone : -Infinity; };
  for (let i = sens.length + 1; i < R.length; i++) assert(lastOf(R[i - 1].path) > lastOf(R[i].path) || (lastOf(R[i - 1].path) === lastOf(R[i].path) && R[i - 1].path < R[i].path), `newest first: ${R[i - 1].path} before ${R[i].path}`);
  // The kinds with their counts: the who rows' counts by kind.
  const git = R.find(r => r.path === "~/.gitconfig");
  assert.deepEqual(git.kinds, [{ k: "read", n: 193 + 6 + 1 + 3 }], "~/.gitconfig: read 203 times (each who row's count)");
  const lock = R.find(r => r.path === "Cargo.lock");
  assert.deepEqual(lock.kinds, [{ k: "read", n: 3 }], "Cargo.lock: read 3 times by two programs");
  // Its colour: its last toucher's hue (the who row with the newest time), red for a sensitive file.
  const procs = new Map(pic.procs.map(p => [p.id, p]));
  const lastWho = p => byPath.get(p).who.reduce((a, x) => (x[3] > a[3] ? x : a));
  for (const r of R) if (!r.sens) assert.equal(r.color, procs.get(lastWho(r.path)[0])?.hue ?? w.mod.look.DIM, `${r.path}: its last toucher's colour`);
  for (const r of sens) assert.equal(r.color, w.mod.look.RED, "a sensitive file is red");
  noErrors(w);
  pass(`(FI) the files Inspector's rows: the ${R.length} exact files the map shows (once each; dead ones and programs' own files left out), alerts first (${sens.length}), then the newest touch first; each row's kinds with their counts and its last toucher's colour, a sensitive file red`);
}

// ---- (FI) the files Inspector drawn: its rows in order, its kinds, the alert triangle, its head, its words ---------------
{
  const w = await treeWorld({ pics: [BUSY], pin: false }), m = w.monitor(), R = m.F.rows;
  assert(w.byId("comet-files-inspector"), "the files Inspector is drawn in tree mode");
  const shownRows = rowIds(w);
  assert(shownRows.length >= 3 && shownRows.length <= R.length, `rows built: ${shownRows.length}`);
  assert.deepEqual(shownRows, R.slice(0, shownRows.length).map(r => r.path), "drawn in the rows' order, from the top");
  // A sensitive row: its triangle; a plain one: none; each kind's icon and count in its colour.
  const sens = R.find(r => r.sens);
  assert(w.byId(`files-alert:${sens.path}`) && !w.byId(`files-alert:${R.find(r => !r.sens).path}`), "the alert triangle on a sensitive file only");
  const git = R.find(r => r.path === "~/.gitconfig");
  if (shownRows.includes(git.path)) {
    const k = w.byId(`files-kind:${git.path}:read`);
    assert(k && text(k) === "203", `~/.gitconfig's read count drawn: ${text(k)}`);
    const icon = k.kidsResolved.find(n => n.kind === "svg");
    assert.equal(opv(icon, "text_color"), git.color, "its icon in its last toucher's colour");
  }
  // The head: a file icon and how many rows.
  const head = w.byId("files-head");
  assert(head && text(head).includes(String(R.length)), `the head counts the rows (${text(head)})`);
  // Words on the hint line: a row's whole path, what was done, a click shows its row.
  await w.hover(`files-row:${git.path}`);
  const hint = text(w.byId("hint-text"));
  assert(hint.includes("~/.gitconfig") && hint.includes("read 203"), `a row's words on the hint line: ${hint}`);
  // (H2) A row under the pointer names its file: it stays while pointed at.
  assert(m.pointed()?.paths?.includes(git.path), "a row under the pointer names its file (H2's hold)");
  await w.hover(`files-row:${git.path}`, false);
  assert.deepEqual(plainHovers(w.tree()), [], "every hovered part has an id");
  // The pointing part's hook: a row's brightness (kind "file"), a comet row's ("proc"); 1 when absent.
  const pid = w.ids(x => x.startsWith("insp-proc:"))[0].slice(10);
  // ((PT) Nothing pointed at: full brightness (the pointing part draws its level, 1, with its fade, so a change eases).)
  const full = v => v === undefined || v === 1;
  assert(full(opv(w.byId(`files-row:${git.path}`), "opacity")) && full(opv(w.byId(`insp-proc:${pid}`), "opacity")), "nothing pointed at: full brightness");
  m.fadeAt = (kind, ref) => (kind === "file" && ref === git.path) || (kind === "proc" && ref === pid) ? 0.22 : 1;
  S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
  await w.frame();
  assert(near(opv(w.byId(`files-row:${git.path}`), "opacity"), 0.22, 1e-9) && full(opv(w.byId(`files-row:${R.find(r => r.path !== git.path).path}`), "opacity")), "fade(\"file\", path) dims that row alone");
  assert(near(opv(w.byId(`insp-proc:${pid}`), "opacity"), 0.22, 1e-9), "fade(\"proc\", id) dims that comet row");
  m.fadeAt = null;
  // A long path cut in its middle: its start and its file's name kept.
  const long = "src/a-very-long-folder/another-long-folder/yet-another/main.rs", cut = FM.midFit(long, FM.FILES_NAME, 20 * FM.FILES_NAME * 0.6);
  assert([...cut].length === 20 && cut.startsWith("src/a-ver") && cut.endsWith("main.rs") && cut.includes("\u2026"), `middle-cut: ${cut}`);
  assert.equal(FM.midFit("short.rs", FM.FILES_NAME, 400), "short.rs", "a short path whole");
  assert.equal(FM.shortDigits("rift-pins-37885-1796731748233473-41"), "rift-pins-37885-\u2026-41", "long digit runs read …, short numbers stay");
  noErrors(w);
  pass("(FI) the files Inspector drawn: its rows in order from the top, each kind's icon and count in its last toucher's colour, the alert triangle on a sensitive file, the head's count, a row's words on the hint line");
}

// ---- (FI) not in boxes mode -------------------------------------------------------------------------------------------
{
  const w = await world({ pics: [BUSY], pin: false }), m = w.monitor();
  assert(m.L && m.L.mode !== "tree", "boxes mode");
  assert(!w.byId("comet-files") && !w.byId("files-slot") && !w.byId("insp-slot"), "no files Inspector and no slots in boxes mode");
  assert.equal(m.slotOf("procs"), null, "no slot places in boxes mode");
  assert.equal(m.slotOf("files"), null, "no slot places in boxes mode");
  noErrors(w);
  pass("(FI) boxes mode: no files Inspector, no slots, slotOf null");
}
// ---- (FI) tree mode beginning and ending with both Inspectors pinned (nothing on the grid redraws them with the view) ----
{
  const w = await treeWorld({ pics: [BUSY], shared: { "comet.files.layout": { pin: true } } }), m = w.monitor();
  assert(m.pinned() && m.filesPinned(), "both pinned");
  assert(w.byId("comet-files") && w.byId("files-slot") && w.byId("insp-slot"), "tree mode begun: the files Inspector and both slots drawn");
  const P = m.filesAt(), v = m.viewWH();
  assert(near(P.x + P.w, v.w, 1e-6) && near(P.y, 0, 1e-6), `pinned at first at the top right (${JSON.stringify(P)})`);
  // Back to boxes mode: they go.
  const cv = m.canvas, lay = Object.getPrototypeOf(cv).lay.bind(cv);
  cv.lay = lay;
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true, hint: true }, cx); });
  await w.frame();
  assert(m.L.mode !== "tree" && !w.byId("comet-files") && !w.byId("files-slot") && !w.byId("insp-slot"), "tree mode ended: the files Inspector and the slots gone");
  noErrors(w);
  pass("(FI) tree mode beginning and ending with both Inspectors pinned: the files Inspector (at first at the top right) and both slots drawn, then gone");
}

// ---- (FI) the files Inspector on the grid: right of the tree, moving with the map at its on-screen size, kept per space --
if (obsolete2b("insp.mjs 5: the files Inspector on the grid right of the tree, moving with the map, kept per space (round 2b: at monitor.geo's box, a column when wide, a strip below)")) {
  const w = await treeWorld({ pics: [BUSY], pin: false }), m = w.monitor(), cv = m.canvas, GG = w.mod.main.GRID_GAP;
  const v0 = { x: 0, y: 0, z: 1 };
  await setView(w, v0);
  const T = m.treeBox(), P = m.filesAt();
  assert(T && near(P.x, T.x1 + GG, 1e-6) && near(P.y, T.y0, 1e-6), `at first GRID_GAP right of the tree, level with its top (${JSON.stringify(P)} for ${JSON.stringify(T)})`);
  assert(T.x1 >= m.L.pillar.x + m.L.pillar.w && T.x0 <= m.L.prism.x, "the tree's box holds its pillars");
  const D = filesDrawn(w);
  assert(near(D.x, P.x, 1e-6) && near(D.y, P.y, 1e-6) && near(D.w, P.w, 1e-6) && near(D.h, P.h, 1e-6), "drawn where it is");
  await setView(w, { x: 100, y: 50, z: 1 });
  const P1 = m.filesAt();
  assert(near(P1.x, P.x - 100, 1e-6) && near(P1.y, P.y - 50, 1e-6), "a pan moves it with the map");
  assert(near(filesDrawn(w).x, P1.x, 1e-6), "drawn there again (the over part with the view)");
  await setView(w, { x: 0, y: 0, z: 0.5 });
  const P2 = m.filesAt();
  assert(near(P2.w, P.w, 1e-6) && near(P2.h, P.h, 1e-6) && near(P2.x, (T.x1 + GG) * 0.5, 1e-6), "its size on screen the same at another zoom, its place the map's");
  // A drag of its title: moved on the grid, written once at the release for this space (comet.files.layout).
  await setView(w, v0);
  const before = w.h.sharedWrites.length, grip = w.byId("files-grip:move");
  assert(grip, "its title's grip");
  w.bubble(grip, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 500, y: 300 }, modifiers: {} });
  await w.frame();
  const ins = w.byId("comet-files-inspector");
  w.fire(ins, "on_window_mouse_move", { position: { x: 560, y: 340 }, pressed_button: "left" });
  await w.frame(20);
  assert.equal(w.h.sharedWrites.slice(before).filter(x => x[0].startsWith("comet.files")).length, 0, "nothing written while it's dragged");
  // ((M2) Onto the dots, as the process Inspector (snap.js): the dot nearest the pointer's place.)
  const Q = w.mod.snap.snapped("move", { x: P.x + 60, y: P.y + 40, w: P.w, h: P.h }, m.canvas.v);
  assert(near(m.filesAt().x, Q.x, 1e-6) && near(m.filesAt().y, Q.y, 1e-6) && near(Q.x, P.x + 60, 18) && near(Q.y, P.y + 40, 18), "it follows the pointer onto the dots");
  w.fire(w.byId("comet-files-inspector"), "on_window_mouse_up:left", { position: { x: 560, y: 340 } });
  await w.frame(20);
  const writes = w.h.sharedWrites.slice(before).filter(x => x[0].startsWith("comet.files"));
  assert.equal(writes.length, 1, "written once at the release");
  assert.equal(writes[0][0], "comet.files.layout", "kept for the layout's form");
  const g = writes[0][1].grid?.[m.gridKey()];
  assert(g && near(g.x, Q.x, 0.01) && near(g.y, Q.y, 0.01), `its place on the grid for this space (on the dots): ${JSON.stringify(g)}`);
  assert(!m.filesPinned() && !w.h.shared.get("comet.insp.layout")?.grid?.[m.gridKey()], "still on the grid; the process Inspector's place untouched");
  noErrors(w);
  pass("(FI) the files Inspector on the grid: at first GRID_GAP right of the tree (its rows and pillars), level with its top; a pan moves it with the map, a zoom keeps its on-screen size; a drag of its title moves it, written once at the release as its place on the grid for this space (comet.files.layout), the process Inspector's untouched");
}

// ---- (FI) its pin, its chip, never hidden ----------------------------------------------------------------------------
if (obsolete2b("insp.mjs 6: the files Inspector's pin and its off-screen chip (no pin or grid node in tree mode)")) {
  const w = await treeWorld({ pics: [BUSY], pin: false }), m = w.monitor();
  await setView(w, { x: 0, y: 0, z: 1 });
  // Off screen: its chip at the view's edge, pointing to it; its click glides the view to it.
  await setView(w, { x: -3000, y: 0, z: 1 });
  const chip = w.byId("files-chip");
  assert(chip, "off screen: its chip");
  assert(w.byId("comet-files"), "never hidden: still drawn (off screen)");
  const c = m.filesChipNow();
  assert(c && c.ox === 1, `the chip on the right edge, pointing right (${JSON.stringify(c)})`);
  await w.hover("files-chip");
  assert(text(w.byId("hint-text")).includes("files Inspector is off screen"), "the chip's words on the hint line");
  assert(m.canvas.inInsp({ x: c.x + 2, y: c.y + 2 }), "the canvas leaves the chip's presses to it");
  await w.click("files-chip");
  for (let i = 0; i < 90 && m.canvas.glide; i++) await w.frame(16);
  assert(!w.byId("files-chip") && !m.filesChipNow(), "its click brings it into view");
  // The pin: Stay on top, where it is on screen; written once; a pan leaves it put; its words.
  const P = m.filesAt(), before = w.h.sharedWrites.length;
  await w.hover("files-pin");
  assert(text(w.byId("hint-text")).includes("Stay on top is off"), "the pin's words");
  await w.click("files-pin");
  const writes = w.h.sharedWrites.slice(before).filter(x => x[0].startsWith("comet.files"));
  assert(writes.length === 1 && writes[0][1].pin === true && m.filesPinned(), "pinned, written once");
  assert(near(m.filesAt().x, P.x, 1) && near(m.filesAt().y, P.y, 1), "where it was on screen");
  const v = m.canvas.v;
  await setView(w, { x: v.x + 200, y: v.y, z: v.z });
  assert(near(m.filesAt().x, P.x, 1), "pinned: a pan leaves it put");
  assert(!m.filesChipNow(), "pinned: no chip");
  assert(!m.pinned(), "the process Inspector's own pin untouched");
  await w.click("files-pin");
  assert(!m.filesPinned(), "unpinned: on the grid again");
  noErrors(w);
  pass("(FI) the files Inspector's chip off screen (on the view's nearest edge, its words, the canvas leaves its presses, a click glides the view to it), never hidden; its pin, Stay on top, where it is on screen, written once, a pan leaves it put, off again back on the grid; the process Inspector's pin its own");
}

// ---- (FI) windowing: only the rows near the view are built; the wheel scrolls; a row's click picks its tree row --------
{
  const many = { ...BUSY, files: [...BUSY.files], outside: [...BUSY.outside] };
  const t0 = Math.max(...BUSY.files.map(f => f.last ?? 0));
  for (let i = 0; i < 300; i++) many.outside.push({ path: `$TMPDIR/made/f${String(i).padStart(3, "0")}.txt`, did: "write", last: t0 - 5000 - i * 10, score: 1, who: [[BUSY.procs[1].id, "write", 1, t0 - 5000 - i * 10]] });
  const w = await treeWorld({ pics: [many], pin: false }), m = w.monitor();
  const R = m.F.rows, built = rowIds(w), L0 = m.F.list;
  assert(R.length >= 300, `rows: ${R.length}`);
  assert(built.length < 60 && built.length === L0.to - L0.from, `only the rows near the view are built (${built.length} of ${R.length})`);
  const list = w.byId("files-list");
  const step = FM.FILES_STEP;
  w.fire(list, "on_scroll_wheel", { delta: { x: 0, y: -40 * step } });
  await w.frame(40);
  const L1 = m.F.list, built1 = rowIds(w);
  assert(L1.top > L0.top && built1[0] !== built[0] && built1.length < 60, `the wheel scrolls (${L0.top} to ${L1.top}), other rows built`);
  // Each row at its fixed step below the one before.
  // ((LF) The rows sit in the list's items, which the scroll moves; each row at its own step there, on its top spring.)
  const tops = built1.map(p => opv(w.byId(`files-row:${p}`), "top") + opv(w.byId("files-items"), "top"));
  for (let i = 1; i < tops.length; i++) assert(near(tops[i] - tops[i - 1], step, 1e-9), "rows a fixed step apart");
  assert(built1[0] === R[L1.from].path && near(tops[0], L1.from * step - L1.top, 1e-9), `each row where the scroll puts it (row ${L1.from} at ${tops[0]})`);
  // A row's click: its file's row in the tree picked.
  const p = built1[Math.min(5, built1.length - 1)];
  await w.click(`files-row:${p}`);
  assert.equal(m.sel, `row:${m.L.rowOf.get(p)}`, "a row's click picks its tree row");
  noErrors(w);
  pass(`(FI) the files Inspector's list is windowed (${built.length} of ${R.length} rows built), the wheel scrolls it (other rows built, a fixed step apart), a row's click picks its tree row (sel)`);
}

// ---- (FI) the process Inspector in tree mode: left of the tree, its one output slot, no per-row ports or wires; slotOf -----
if (obsolete2b("insp.mjs 8: the process Inspector's place on the grid left of the tree, at every zoom and pan (round 2b: at monitor.geo's box; its slots: l2.mjs 7)")) {
  const w = await treeWorld({ pics: [BUSY], pin: false }), m = w.monitor(), GG = w.mod.main.GRID_GAP, PN = w.mod.panel;
  await setView(w, { x: 0, y: 0, z: 1 });
  const T = m.treeBox(), P = m.panelAt();
  assert(near(P.x + P.w, T.x0 - GG, 1e-6) && near(P.y, T.y0, 1e-6), `at first its right edge GRID_GAP left of the tree, level with its top (${JSON.stringify(P)}, the tree ${JSON.stringify(T)})`);
  await setView(w, { x: 0, y: 0, z: 0.5 });
  const P2 = m.panelAt();
  assert(near(P2.x + P2.w, (T.x0 - GG) * 0.5, 1e-6) && near(P2.w, P.w, 1e-6), "at another zoom too, its on-screen size kept (its right edge by the tree)");
  await setView(w, { x: 0, y: 0, z: 1 });
  // Its one output slot: at the middle of its right edge; the files Inspector's input at the middle of its left edge.
  const so = m.slotOf("procs"), si = m.slotOf("files"), F0 = m.filesAt();
  assert(so && near(so.x, P.x + P.w, 1e-6) && near(so.y, P.y + P.h / 2, 1e-6), `slotOf("procs"): the middle of its right edge (${JSON.stringify(so)})`);
  assert(si && near(si.x, F0.x, 1e-6) && near(si.y, F0.y + F0.h / 2, 1e-6), `slotOf("files"): the middle of the files Inspector's left edge (${JSON.stringify(si)})`);
  assert.equal(m.slotOf("other"), null, "no other slot");
  const ins = w.byId("insp-slot"), outs = w.byId("files-slot");
  assert(ins && outs, "both slots drawn");
  const sw = opv(ins, "w"), sh = opv(ins, "h"), ic = w.byId("insp-slot-core");
  assert(ic && opv(ic, "h") > 3 * opv(ic, "w") && opv(ic, "w") >= PN.SLOT_W && sw > opv(ic, "w"), `a wide (tall) white core in its glow: ${opv(ic, "w")} x ${opv(ic, "h")} in ${sw} x ${sh}`);
  assert(near(opv(ins, "left") + sw / 2, P.w, 1e-6) && near(opv(ins, "top") + sh / 2, P.h / 2, 1e-6), "the process Inspector's slot centred on its right edge's middle");
  assert(near(opv(outs, "left") + opv(outs, "w") / 2, 0, 1e-6) && near(opv(outs, "top") + opv(outs, "h") / 2, F0.h / 2, 1e-6), "the files Inspector's slot centred on its left edge's middle");
  // After a pan the slots' places move with the Inspectors.
  await setView(w, { x: 120, y: 0, z: 1 });
  assert(near(m.slotOf("procs").x, so.x - 120, 1e-6) && near(m.slotOf("files").x, si.x - 120, 1e-6), "slotOf follows a pan");
  // No per-row ports and no per-row wires in tree mode.
  assert(m.D?.kind === "space" && w.ids(x => x.startsWith("insp-proc:")).length > 0, "the comet list's rows drawn");
  assert.deepEqual(w.ids(x => x.startsWith("insp-port:")), [], "no per-row ports in tree mode");
  assert.equal(m.linePlan(), null, "no per-row wires in tree mode");
  // ((M1) The lines' layer holds the flow's two beams alone since the merge (FF's, from the slots): no row's wire.)
  const ln = w.byId("insp-lines");
  assert(!ln || ln.kidsResolved.every(n => /^flow-beam-(in|out)/.test(S.idOf(n) ?? "flow-beam-in")), "no lines drawn but the flow's beams");
  // Lit while comets show (FF's flow says it when there), else dimmer.
  const core = w.byId("insp-slot-core"), lit0 = m.slotLit("procs");
  assert(m.L.circles.length > 0 && lit0 === 1, "lit while comets show");
  // ((M1) Without the flow's word (a flow with no slotLit), the fallback: lit while comets show.)
  const flow0 = m.flow;
  m.flow = {};
  assert(m.L.circles.length > 0 && m.slotLit("procs") === 1, "without the flow's word: lit while comets show");
  m.flow = { slotLit: which => which === "files" };
  assert(m.slotLit("procs") === PN.SLOT_DIM && m.slotLit("files") === 1, "FF's flow says when each is lit");
  m.flow = flow0;
  assert(core && opv(core, "bg") !== undefined, "the slot's core drawn");
  noErrors(w);
  // Boxes mode keeps its ports and wires.
  const b = await world({ pics: [BUSY], pin: false }), bm = b.monitor();
  assert(b.ids(x => x.startsWith("insp-port:")).length > 0 && bm.linePlan()?.length > 0, "boxes mode keeps each row's port and wire");
  noErrors(b);
  pass("(FI) the process Inspector in tree mode: at first left of the tree (its right edge GRID_GAP from it at every zoom), one wide glowing output slot on the middle of its right edge, the files Inspector's input slot on the middle of its left edge (slotOf gives both on screen, following a pan; null outside tree mode), lit while comets show or as FF's flow says; no per-row ports or wires (boxes mode keeps them)");
}

// ---- (FI) both Inspectors' text about 15% smaller, both modes; rows a little shorter, each row's height fixed -----------
{
  const Dm = (await loadMod()).draw, U = (await loadMod()).look.U, K = Dm.INSP_K;
  assert(K > 0.8 && K < 0.9, `about 15% smaller: ${K}`);
  const sizesIn = n => { const out = []; const walk = x => { if (!x || typeof x === "string") return; const t = opv(x, "text_size"); if (t !== undefined) out.push(t); for (const k of x.kidsResolved ?? []) walk(k); }; walk(n); return out; };
  const before = { name: 13 * U, small: 12 * U, title: 20 * U, cmd: 14 * U };
  for (const [tree, label] of [[false, "boxes"], [true, "tree"]]) {
    const w = tree ? await treeWorld({ pics: [BUSY], pin: false }) : await world({ pics: [BUSY], pin: false }), m = w.monitor();
    const row = w.byId(w.ids(x => x.startsWith("insp-proc:"))[0]);
    const rs = sizesIn(row);
    assert(rs.length >= 2 && rs.every(t => near(t, before.name * K, 1e-9) || near(t, before.small * K, 1e-9)), `${label}: a comet row's name, time and place at ${K} of before (${rs.join(", ")})`);
    assert(near(opv(row, "h"), Dm.INSP_ROW, 1e-9) && Dm.INSP_ROW < 28 * U && Dm.LIST_ROW === Dm.INSP_ROW, `${label}: a comet row a little shorter (${opv(row, "h")}), fixed`);
    const tops = w.ids(x => /^insp-proc:/.test(x)).slice(0, 4).map(id => opv(w.byId(id), "top"));
    for (let i = 1; i < tops.length; i++) assert(near(tops[i] - tops[i - 1], Dm.LIST_STEP, 1e-9), `${label}: rows a fixed step apart`);
    // ((P1) Tree mode's head is the videos' (chrome.js procsHead: `◎ N` at 14 px, the boxes' title gone).)
    if (tree) assert.equal(opv(w.byId("insp-head-words"), "text_size"), 14, "tree: the head's words at the videos' 14 px");
    else { const head = sizesIn(w.byId("comet-inspector")).filter(t => t > before.small);
      assert(head.length && head.every(t => t < before.name || near(t, before.title * K, 1e-9) || near(t, before.name * K, 1e-9)), `${label}: the head's title smaller too (${head.join(", ")})`); }
    assert(sizesIn(w.byId("comet-inspector")).every(t => t <= before.title * K + 1e-9), `${label}: nothing in the Inspector at its old sizes`);
    // A picked comet's view: its command, its cards, its rows smaller too.
    const pid = w.ids(x => x.startsWith("insp-proc:"))[0].slice(10);
    await w.click(`insp-proc:${pid}`);
    assert.equal(m.D?.kind, "proc", `${label}: a comet picked from the list`);
    const ps = sizesIn(w.byId("comet-inspector"));
    assert(ps.length && ps.every(t => t <= before.title * K + 1e-9) && ps.some(t => near(t, before.cmd * K, 1e-9)), `${label}: a picked comet's view at ${K} of before (${[...new Set(ps)].join(", ")})`);
    if (tree) {
      const fs = sizesIn(w.byId("comet-files-inspector"));
      assert(fs.length && fs.every(t => t <= before.title * K + 1e-9) && fs.some(t => near(t, before.name * K, 1e-9)), `the files Inspector's text at ${K} of before (${[...new Set(fs)].join(", ")})`);
      const fr = w.byId(w.ids(x => x.startsWith("files-row:"))[0]);
      assert(near(opv(fr, "h"), Dm.INSP_ROW, 1e-9) && FM.FILES_ROW === Dm.INSP_ROW, "its rows as tall as the comet rows, fixed");
    }
    noErrors(w);
  }
  pass(`(FI) both Inspectors' text at ${K} of before in both modes (rows' names, times and places, the head's title, a picked comet's command and cards, the files Inspector's rows), the rows a little shorter (${Dm.INSP_ROW / U} design px a row, a fixed step apart)`);
}

// ---- (FI) Fit in tree mode holds both Inspectors on the grid (and the view kept on the map counts them) ----------------
if (obsolete2b("insp.mjs 10: Fit in tree mode holds both Inspectors on the grid (no Fit in tree mode)")) {
  const w = await treeWorld({ pics: [BUSY], pin: false }), m = w.monitor(), cv = m.canvas;
  const G = m.gridAt();
  assert(G && G.more?.length === 1, "on the grid: the process Inspector, the files Inspector with it");
  const v = cv.fitIn(m.L);
  await setView(w, v);
  const P = m.panelAt(), F0 = m.filesAt(), inView = r => r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= cv.w + 0.5 && r.y + r.h <= cv.h + 0.5;
  assert(inView(P) && inView(F0), `Fit holds both on screen (${JSON.stringify(P)}, ${JSON.stringify(F0)} in ${cv.w} x ${cv.h})`);
  assert(!w.byId("files-chip") && !w.byId("insp-chip"), "no chips after Fit");
  // The process Inspector pinned: the files Inspector alone on the grid; both pinned: none.
  S.call(w.root, "event", cx => m.pinInsp(cx));
  await w.frame();
  const G2 = m.gridAt();
  assert(m.pinned() && G2 && G2.more.length === 0 && near(G2.w, m.filesAt().w, 1e-6), "the process Inspector pinned: the files Inspector alone on the grid");
  S.call(w.root, "event", cx => m.pinFiles(cx));
  await w.frame();
  assert.equal(m.gridAt(), null, "both pinned: nothing on the grid");
  noErrors(w);
  // Boxes mode: as before (no more).
  const b = await world({ pics: [BUSY], pin: false });
  assert.deepEqual(b.monitor().gridAt().more, [], "boxes mode: the process Inspector alone");
  // A short tree in a narrower window: the map alone would fit at 100%, the files Inspector then past the right edge.
  {
    const keep = new Set([...BUSY.files, ...BUSY.outside].filter(e => !e.folder || e.folded).slice(0, 5).map(e => e.path));
    const nw = await treeWorld({ pics: [BUSY], pin: false, size: [1200, 900] }, { dead: [...BUSY.files, ...BUSY.outside].map(e => e.path).filter(p => !keep.has(p)) }), nm = nw.monitor(), ncv = nm.canvas;
    await setView(nw, ncv.fitIn(nm.L));
    const nP = nm.panelAt(), nF = nm.filesAt(), nIn = r => r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= ncv.w + 0.5 && r.y + r.h <= ncv.h + 0.5;
    assert(nIn(nP) && nIn(nF) && ncv.v.z < 1, `a short tree in a narrow window: Fit zooms out to hold both (${ncv.v.z.toFixed(3)}; ${JSON.stringify(nF)} in ${ncv.w} x ${ncv.h})`);
    noErrors(nw);
  }
  pass("(FI) Fit in tree mode holds both Inspectors on screen (the files Inspector counted with the process Inspector, or alone while that one is pinned; none while both are); boxes mode as before");
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
