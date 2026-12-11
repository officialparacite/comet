// The two Inspectors in tree mode (part FI of the flow redesign, Dec 11 2026): the files Inspector (files.js, main.js
// filesAt and its kin), the process Inspector's slot and place, the Inspectors' smaller text. Tree mode's layout comes
// from FT (tree.js); here it's made up over a copy of the tree's own layout from the contract's shape of L (contract.md
// "the layout L in tree mode"), so these checks stand alone.
//   TZ=UTC node tests/mod/insp.mjs
//   COMET_MOD=<a mod folder> ...      another copy of the mod (tests/mod/mutate.py with COMET_SUITE=insp.mjs)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, picture, text, op, opv, S, loadMod } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element"); };
const plainHovers = t => t.all.filter(n => (n.ops.some(o => o[0] === "hover") || n.handlers.on_hover) && !S.idOf(n)).map(n => n.kind);

// A made-up tree layout over layout L for picture PIC (the contract's fields): one file row per path the picture's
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
// ((B2-X) Tree mode is the only map (round 2): the made-up rows go over a copy of the tree's own layout (main.js treeLay),
// where they went over the boxes' (canvas.js lay, deleted with boxes mode).)
async function treeWorld(opts = {}, tree = {}) {
  const w = await world(opts), m = w.monitor(), lay = m.treeLay.bind(m), find = m.find.bind(m);
  // ((M7) The copy isn't the tree index's layout (its rows are made up: a dead path among a row's members, a path in two
  // rows), so it carries no index: filesRows makes its rows from them, as for any layout (SPEED-2b's quick way keeps an
  // index's rows, whose members are always live paths, each in one row).)
  m.treeLay = (pic, ...more) => treeOf({ ...lay(pic, ...more), ix: null }, pic, typeof tree === "function" ? tree() : tree);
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
  const w = await treeWorld({ pics: [BUSY] }), m = w.monitor(), R = m.F.rows;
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


// ---- (FI) windowing: only the rows near the view are built; the wheel scrolls; a row's click picks its tree row --------
{
  const many = { ...BUSY, files: [...BUSY.files], outside: [...BUSY.outside] };
  const t0 = Math.max(...BUSY.files.map(f => f.last ?? 0));
  for (let i = 0; i < 300; i++) many.outside.push({ path: `$TMPDIR/made/f${String(i).padStart(3, "0")}.txt`, did: "write", last: t0 - 5000 - i * 10, score: 1, who: [[BUSY.procs[1].id, "write", 1, t0 - 5000 - i * 10]] });
  const w = await treeWorld({ pics: [many] }), m = w.monitor();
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

// ---- (FI) both Inspectors' text about 15% smaller; rows a little shorter, each row's height fixed -----------
{
  const Dm = (await loadMod()).draw, U = (await loadMod()).look.U, K = Dm.INSP_K;
  assert(K > 0.8 && K < 0.9, `about 15% smaller: ${K}`);
  const sizesIn = n => { const out = []; const walk = x => { if (!x || typeof x === "string") return; const t = opv(x, "text_size"); if (t !== undefined) out.push(t); for (const k of x.kidsResolved ?? []) walk(k); }; walk(n); return out; };
  const before = { name: 13 * U, small: 12 * U, title: 20 * U, cmd: 14 * U };
  // ((B2-X) Tree mode only: boxes mode went in round 2.)
  for (const [tree, label] of [[true, "tree"]]) {
    const w = await treeWorld({ pics: [BUSY] }), m = w.monitor();
    const row = w.byId(w.ids(x => x.startsWith("insp-proc:"))[0]);
    const rs = sizesIn(row);
    assert(rs.length >= 2 && rs.every(t => near(t, before.name * K, 1e-9) || near(t, before.small * K, 1e-9)), `${label}: a comet row's name, time and place at ${K} of before (${rs.join(", ")})`);
    // ((P3b) The comet list's rows at the videos' 26 px hover band, 28 px apart (the lead's answer to P3's question 2).)
    assert(near(opv(row, "h"), Dm.LIST_ROW, 1e-9) && Dm.LIST_ROW === 26 && Dm.LIST_STEP === 28, `${label}: a comet row a little shorter (${opv(row, "h")}), fixed`);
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
      // ((P3b) Both at the videos' 26 px hover band: draw.js LIST_ROW.)
      assert(near(opv(fr, "h"), Dm.LIST_ROW, 1e-9) && FM.FILES_ROW === Dm.LIST_ROW, "its rows as tall as the comet rows, fixed");
    }
    noErrors(w);
  }
  pass(`(FI) both Inspectors' text at ${K} of before (rows' names, times and places, the head's title, a picked comet's command and cards, the files Inspector's rows), the rows a little shorter (${Dm.INSP_ROW / U} design px a row, a fixed step apart)`);
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
