// Polish part P2 (round 2): the tree's rows as the 2b videos draw them (manim real_view3.py draw_row, real_view4.py
// Geo4; real-wide.mp4, any-screen 32-36, round2 21-31), each item checked on the real mod in the strict stub. Each
// section fails on 5aedcb1 (M6's checkpoint) or on a planted bug (tests/mod/muts-p2.json). Made-up names only.
//   node tests/mod/p2.mjs        (P2_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, op, opv, text, loadMod, modFile } from "./harness.mjs";

const ONLY = process.env.P2_ONLY ? Number(process.env.P2_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
const icons = el => walk(el).map(x => (x.ops ?? []).find(o => o[0] === "src")?.[1]).filter(Boolean);
const near = (a, b, d = 0.01) => Math.abs(a - b) <= d;
const mod = await loadMod(), main = mod.main, LK = mod.look;
const TD = await import(modFile("treedraw")), SC = await import(modFile("screen"));

// ---- made-up places and pictures (merge-r2b.mjs's shapes): a space "sp" at ~/w/sp, its processes and files ---------
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder, o = {}) => ({ id, index: o.index ?? 1, name, named: true, folder, machine: null, branch: null, active: o.active ?? false, status: null,
  tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF, { active: true });
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0 - 5000,
  ended: o.ended ?? null, count: 1, at: files.at(-1)?.[2] ?? null, files: files.map(f => [f[0], 1, f[2]]),
  places: files.map(f => [f[0], f[1], f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100 });
const file = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
const picOf = (at, procs, files, o = {}) => ({ comet: 1, kind: "picture", seq: o.seq ?? 1, at, space: { id: o.id ?? "sp", name: o.name ?? "sp", folder: o.folder ?? SPF, home: HOME, tmp: TMP,
  always: false, open: true }, procs, files, outside: o.outside ?? [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
// rg reads lib/util.c and src/main.c; nvim writes mid/notes.md.
const scene1 = (at = T0, o = {}) => {
  const rg = proc("rg1", "rg", [["lib/util.c", "read", at - 300], ["src/main.c", "read", at - 200]]), nv = proc("nv1", "nvim", [["mid/notes.md", "write", at - 250]], { pid: 101 });
  return picOf(at, [rg, nv], [file("lib/util.c", [["rg1", "read", 1, at - 300]]), file("mid/notes.md", [["nv1", "write", 1, at - 250]]), file("src/main.c", [["rg1", "read", 1, at - 200]])], o);
};
const settle = async (w, most = 300) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };
const treeWorld = async (o = {}) => {
  main.forgetHistories?.();
  const w = await world({ spaces: o.spaces ?? [SP], pics: o.pics ?? [scene1()], history: o.history ?? 300, size: o.size ?? [1800, 1100],
    ...o.more, shared: { "comet.safety": false, ...(o.more?.shared ?? {}) } });
  await w.frame(5);
  await settle(w);
  return w;
};
// A row's own div, its life div (the child `life:<key>`), the parts after it.
const rowParts = (w, key) => {
  const row = w.byId(`row:${key}`), kids = kidsOf(row), li = kids.findIndex(k => S.idOf(k) === `life:${key}`);
  return { row, life: li >= 0 ? kids[li] : null, after: li >= 0 ? kids.slice(li + 1) : [] };
};
// The text element holding a row's name (a div whose own child is the words).
const nameEl = (n, words) => walk(n).find(x => (x.kids ?? []).some(k => typeof k === "string" && k === words)) ?? null;
// JetBrains Mono's ascent and descent (em): the letters' baseline in a line box LH px tall at SIZE px, GPUI's way (the
// glyphs centred in the line: (lh - ascent - descent) / 2 + ascent).
const ASC = 1.02, DESC = 0.3;
const baselineIn = (lh, size) => (lh - (ASC + DESC) * size) / 2 + ASC * size;

// ---- 1. (item 1; real-wide at 4 s, 24 at 17 s) a lit row: a dark fill with a touch of its hue, a border in the hue, a
// ---- light name that its life doesn't dim, the meter along the box's bottom 2 px or more under the letters ------------
if (on()) {
  for (const text100 of [1, 1.6]) {
    const w = await treeWorld({ more: { shared: { "comet.text.layout": text100 } } }), m = w.monitor(), G = m.geo, P = m.list.places();
    const r = m.L.rows.find(x => x.key.endsWith("src/main.c"));
    assert(r && r.color && w.byId(r.id), `(rg's src/main.c lit and drawn at ${text100}: ${r?.key})`);
    assert(near(G.text, text100), `(the text size ${G.text})`);
    const { life, after } = rowParts(w, r.key);
    assert.equal(opv(life, "bg"), LK.mix(LK.CARD_BG, r.color, 0.08), "a dark fill: the cards' with 8% of its process's hue (the video's #1e2329 for violet)");
    assert.equal(opv(life, "border_color"), LK.alpha(r.color, 0.9), "its border the hue (at 0.9)");
    assert(near(opv(life, "border"), 1.6 * G.text, 0.02), `the border 1.6 px at 100% (${opv(life, "border")})`);
    const words = after.map(k => text(k)).join(""), nm = nameEl(after.length ? { kids: after } : null, "main.c");
    assert(words.includes("main.c") && !text(life).includes("main.c") && nm, `the name outside the life div (light whatever its life): ${words}`);
    assert.equal(opv(nm, "text_color"), LK.FG, "the name light (FG), not the hue");
    const p = P.at.get(r.key), lh = parseFloat(opv(nm, "line_height"));
    assert(near(lh, p.h, 0.01) && near(opv(nm, "top") ?? 0, 0) && near(opv(nm, "h"), p.h, 0.01), `its line the box's height, so its letters sit in the box's middle (${opv(nm, "line_height")}, box ${p.h})`);
    const base = baselineIn(lh, opv(nm, "text_size"));
    assert(near(base, 15.68 * G.text, 0.05 * G.text), `the letters' baseline ${base.toFixed(2)} px in the box (the video's 15.7 at 100%)`);
    // ((M7) Since P4 a lit row's meter whose end is ahead runs down natively, its id carrying that end.)
    const me = w.byId(`meter:${r.id}~list`) ?? w.ids(x => x.startsWith(`meter:${r.id}~list~`)).map(id => w.byId(id))[0];
    assert(me, "its meter drawn");
    const mt = opv(me, "top") - p.y, mh = opv(me, "h");
    assert(near(mh, 2.6 * G.text, 0.01) && near(mt + mh, p.h - 1.6 * G.text, 0.01), `the meter 2.6 px tall, its bottom 1.6 px above the box's bottom edge, inside the border (${mt.toFixed(2)}-${(mt + mh).toFixed(2)} of ${p.h})`);
    assert(mt - base >= 2 * G.text - 1e-6, `the meter ${(mt - base).toFixed(2)} px under the baseline: clear of the letters (the video: 3 px under its last lit row)`);
    noErrors(w);
  }
  pass("(item 1) a lit row as the videos draw it: a dark fill (the cards' + 8% hue), the border in its hue, its name light (FG, outside the life div), its line the box's height (baseline 15.7 px in 22), the meter 2.6 px along the box's bottom, 2 px or more under the letters; at 100% and 160%");
}

// ---- 2. (item 2; real-wide at 1.5 and 4 s) `/` a plain gray row always: never a process's hue, never red (the red
// ---- parents start below it), no kind icon; at rest `/` and the space row plain and bright, each with its chevron ---
if (on()) {
  const plainOk = (w, key, what) => {
    const { life, after } = rowParts(w, key), nm = nameEl({ kids: after }, key === "/" ? "/" : after.map(k => text(k)).join(""));
    assert(life, `(${what}: its life div)`);
    assert.equal(opv(life, "bg"), LK.CARD_BG, `${what}: the cards' fill`);
    assert.equal(opv(life, "border_color"), LK.alpha(LK.WHITE, 0.42), `${what}: a light gray border (white at 0.42), no hue, not red`);
    assert.equal(opv(life, "opacity"), 1, `${what}: never dimmed by its life (${opv(life, "opacity")})`);
    const words = walk({ kids: after }).find(x => x.ops && opv(x, "text_color") != null && opv(x, "font_weight") != null);
    assert(words && opv(words, "text_color") === LK.FG && opv(words, "font_weight") === 700, `${what}: its name light and bold`);
    return icons(life);
  };
  // (a) live: rg and nvim lit under `/`, cat reading a sensitive file under ~/ (the red parents below `/`).
  const at = T0, cat = proc("cat1", "cat", [[`${HOME}/.ssh/id_x`, "read", at - 100]], { pid: 102 });
  const base = scene1(at), pic = { ...base, procs: [...base.procs, cat], files: base.files, outside: [{ path: `${HOME}/.ssh/id_x`, did: "read", last: at - 100, score: 1, sensitive: true, who: [["cat1", "read", 1, at - 100]] }] };
  let w = await treeWorld({ pics: [pic] }), m = w.monitor();
  const root = m.L.root;
  assert(root && root.key === "/" && m.L.rows.some(r => r.sens), `(the tree from / with a sensitive file: ${m.L.rows.filter(r => r.sens).map(r => r.key)})`);
  assert(root.color, `(T2's light on / is there: ${root.color}; the drawing leaves it out)`);
  const ic = plainOk(w, "/", "/ while files under it are lit and one is sensitive");
  assert(!ic.some(s => [LK.ICON.alert, LK.ICON.close, ...Object.values(LK.DID_ICON)].includes(s)), `/: no kind icon (${ic})`);
  assert(!w.byId("meter:row:/~list"), "/: no meter");
  const home = m.L.rows.find(r => r.sensIn && r.key !== "/");
  assert(home && opv(rowParts(w, home.key).life, "border_color") === LK.alpha(LK.RED, 0.9), `the red parents start below /: ${home?.key} red (${opv(rowParts(w, home.key).life, "border_color")})`);
  noErrors(w);
  // (b) at rest: no process, nothing touched: `/` and the space row alone, plain and bright, each with its ›.
  w = await treeWorld({ pics: [picOf(T0, [], [])] }); m = w.monitor();
  const sp = m.L.rows.find(r => r.space != null && r.depth === 0);
  assert(sp && m.L.rows.length === 2, `(at rest: / and the space row alone: ${m.L.rows.map(r => r.key)})`);
  for (const [key, what] of [["/", "/ at rest"], [sp.key, "the space row at rest"]]) {
    const ic2 = plainOk(w, key, what);
    assert(ic2.includes(LK.ICON.chevron), `${what}: its chevron › kept (the lead: checklist 10)`);
  }
  noErrors(w);
  // (c) a space's row while lit (joined under / here: its files touched) plain too, as the videos draw `Repos/rift/`.
  { const w2 = await treeWorld(), m2 = w2.monitor(), spr = m2.L.rows.find(r => r.space != null);
    assert(spr && spr.color && w2.byId(spr.id), `(the space's row lit: ${spr?.key} ${spr?.color})`);
    plainOk(w2, spr.key, "the space's row while its files are lit");
    noErrors(w2); }
  pass("(item 2) `/` is a plain gray row always (the cards' fill, a light gray border, no hue, never red: the red parents start below it; no kind icon, no meter, never dimmed); at rest `/` and the space row plain and bright (light bold names, never dimmed like gray rows), each with its ›; a lit space row plain too, as the videos' `Repos/rift/`");
}

// ---- 3. (item 3; 32, 35 at 16 s, real-wide 16 s) a busy fold: the stacked-folder icon, the name bold, its count once
// ---- with thousands separators (no +N pill under its meter), one meter split by kind, no kind icon at its right end;
// ---- git's temp repos under $TMPDIR: numbered ones share a row, then $TMPDIR folds as one row with its count -------
if (on()) {
  const at = T0, deps = Array.from({ length: 1069 }, (_, i) => `target/debug/deps/lib${String(i).padStart(4, "0")}.rlib`);
  const cargo = proc("cg1", "cargo", deps.map((p, i) => [p, i % 3 ? "read" : "new", at - 1200 + i]), { pid: 120 });
  const pic = picOf(at, [cargo], deps.map((p, i) => file(p, [["cg1", i % 3 ? "read" : "new", 1, at - 1200 + i]])));
  const w = await treeWorld({ pics: [pic], size: [1800, 1400] }), m = w.monitor();
  const busy = m.L.rows.find(r => r.busy && m.rowBox(r.key));
  assert(busy && busy.busy.count === 1069, `(a busy row: ${busy?.key} ${busy?.busy?.count})`);
  const { row, life, after } = rowParts(w, busy.key), all = walk(row);
  const ic = icons(life);
  assert(ic.includes(TD.TREE_ICON.folders) && !ic.includes(TD.TREE_ICON.folder), `the stacked-folder icon, not the plain one (${ic})`);
  const nm = walk({ kids: after }).find(x => x.ops && (x.kids ?? []).some(k => typeof k === "string" && k.includes("deps")));
  assert(nm && opv(nm, "font_weight") === 700, `its name bold (${nm && opv(nm, "font_weight")})`);
  const words = text(row);
  assert(words.includes("1,069") && words.split("1,069").length === 2 && !/\+1,?069/.test(words), `its count once, with its separator, no +N pill: ${words}`);
  const meters = all.filter(x => String(S.idOf(x) ?? "").startsWith("busy-meter:"));
  assert(meters.length === 1 && near(opv(meters[0], "h"), 6 * m.geo.text, 0.01), `one meter, 6 px tall at 100% (${meters.length}, ${meters[0] && opv(meters[0], "h")})`);
  assert.equal(opv(meters[0], "bg"), LK.alpha(LK.WHITE, 0.08), "on a faint white track");
  const segs = kidsOf(meters[0]).map(k => opv(k, "bg"));
  assert(segs.length === 2 && segs.includes(TD.KIND_COLOR.new) && segs.includes(TD.KIND_COLOR.read), `split by kind: new and read (${segs})`);
  assert(!icons(life).some(s => Object.values(LK.DID_ICON).includes(s)), "no kind icon at its right end (its kinds are left of its count)");
  noErrors(w);
  // (b) git's temp repos under $TMPDIR (made-up names): 18 numbered alike share a row; 20 more of other names, and
  // $TMPDIR folds into one row with its count.
  const repos = n => Array.from({ length: n }, (_, i) => `rift-w${String.fromCharCode(97 + (i % 26))}${i}-37885-1796731748${i}-${i + 3}`);
  const tmpFiles = (many, other) => [...Array.from({ length: many }, (_, i) => `${TMP}/rift-many-37885-17967317482${i}-${i}/.git/HEAD`),
    ...repos(other).flatMap(n => ["HEAD", "config", "index"].map(f => `${TMP}/${n}/.git/${f}`))];
  // (A process that doesn't own these paths by its name: git's own files (paths holding .git) are left out of the tree
  // by the visible set's own-files rule, the cause of VR5's open $TMPDIR (KNOWN below, for the lead).)
  const gitPic = (many, other, who = "cp") => { const fs = tmpFiles(many, other), g = proc("gt1", who, fs.map((p, i) => [p, "new", at - 500 + i]), { pid: 130 });
    return picOf(at, [g], [], { outside: fs.map((p, i) => file(p, [["gt1", "new", 1, at - 500 + i]])) }); };
  let w2 = await treeWorld({ pics: [gitPic(18, 2)] }), m2 = w2.monitor();
  const grp = m2.L.rows.find(r => r.group && r.parent === "$TMPDIR");
  assert(grp && grp.group === 18 && !m2.L.row.get("$TMPDIR")?.busy, `numbered repos share a row (${grp?.name} x${grp?.group}), $TMPDIR open`);
  w2 = await treeWorld({ pics: [gitPic(18, 20)] }); m2 = w2.monitor();
  const tm = m2.L.row.get("$TMPDIR");
  assert(tm?.busy && tm.busy.count === 18 + 60 && text(w2.byId(tm.id)).includes("78"), `$TMPDIR folds into one row with its count (${tm?.busy?.count})`);
  noErrors(w2);
  // (c) after the burst the fold lives out keeping its last label (real-wide at 24.5-26 s): every member dead at once, the
  // gray row is its newest member's folder named as a chain from `/` (`$TMPDIR/rift-wt19-37885-…-22/`), not `$TMPDIR/`.
  { const m2b = w2.monitor(), newest = repos(20)[19];
    w2.core.push({ ...gitPic(18, 20), seq: 2, at: at + 12_000 });
    await w2.frame(100); await w2.frame(); await settle(w2);
    const g = m2b.L.rows.filter(r => r.parent === "/" && r.gray), names = g.map(r => r.name);
    assert(g.some(r => r.key === `$TMPDIR/${newest}` && r.name.startsWith("$TMPDIR/rift-wt19-37885-")) && !g.some(r => r.key === "$TMPDIR"),
      `the dead fold's gray row its last label, a chain to its newest member's folder (${names})`);
    noErrors(w2); }
  // ((MD, round 2: "nothing is exempt"; P2's KNOWN line made a check) git's own temp repos are tree rows as any others:
  // $TMPDIR folds into one busy row with its count, as the videos draw it.)
  { const w3 = await treeWorld({ pics: [gitPic(18, 20, "git")] }), t3 = w3.monitor().L.row.get("$TMPDIR");
    assert(t3?.busy && t3.busy.count === 18 + 60, `git's own temp repos are tree rows: $TMPDIR folds as the videos' (${t3 ? t3.busy ? t3.busy.count : "open" : "no row"})`);
    noErrors(w3); }
  pass("(item 3) a busy fold as the videos draw it: the stacked-folder icon, its name bold, its count once (1,069, no +N pill), one 6 px meter split by kind on a faint track, no kind icon at its right end; numbered temp repos share a row and $TMPDIR folds into one row with its count; after the burst the dead fold keeps its last label (its newest member's folder as a chain from /), not $TMPDIR/");
}

// ---- 4. (item 4; real-wide at 16 and 26 s, 36 at 26 s, video 24 at 26 s) rows kept from the past after the build: the
// ---- videos' plain gray (fill, line, name, icon, chevron), after a folder's live rows and by name (folders and files
// ---- mixed, as `ls`), their +N in video 24's pill (raised fill, the frames' line, a muted count with separators) -------
if (on()) {
  const at = T0, files = ["src/main.rs", "docs/a.md", ".gitignore", "README.md", "Cargo.lock", ".git/HEAD", "notes/x.md", "Big/f.rs",
    ...Array.from({ length: 1234 }, (_, i) => `target/debug/deps/d${i}.o`)];
  const cg = proc("cg2", "cargo", files.map((p, i) => [p, "read", at - 2000 + (i % 500)]), { pid: 140 });
  const filesOf = list => list.map((p, i) => file(p, [["cg2", "read", 1, at - 2000 + (i % 500)]]));
  const w = await treeWorld({ pics: [picOf(at, [cg], filesOf(files))], size: [1800, 1400] }), m = w.monitor();
  // (a) mixed: README.md touched again later (live); the rest die (gray).
  const live1 = { ...cg, files: [...cg.files, ["README.md", 1, at + 10_000]] }, f1 = filesOf(files).map(f => f.path === "README.md" ? file(f.path, [["cg2", "write", 1, at + 10_000]]) : f);
  w.core.push(picOf(at + 11_000, [live1], f1, { seq: 2 }));
  await w.frame(100); await w.frame(); await settle(w);
  const kids = () => { const sp = m.L.rows.find(r => r.space != null); return m.L.rows.filter(r => r.parent === sp.key); };
  const names1 = kids().map(r => `${r.name}${r.gray ? "~" : ""}`);
  assert.deepEqual(names1, ["README.md", ".git~", ".gitignore~", "Big~", "Cargo.lock~", "docs~", "notes~", "src~", "target/debug/deps~"],
    `the live rows first (README.md), then the gray ones by name, folders and files mixed (${names1})`);
  // (b) after the build: every row gray, by name.
  w.core.push(picOf(at + 40_000, [{ ...live1, running: false, ended: at + 10_500 }], f1, { seq: 3 }));
  await w.frame(100); await w.frame(); await settle(w);
  const names2 = kids().map(r => `${r.name}${r.gray ? "~" : ""}`);
  assert.deepEqual(names2, [".git~", ".gitignore~", "Big~", "Cargo.lock~", "docs~", "notes~", "README.md~", "src~", "target/debug/deps~"], `after the build: gray rows by name (${names2})`);
  // (c) their look: the videos' plain gray; a folder's chevron kept, in the gray name's colour.
  const g = kids().find(r => r.key.endsWith("docs")), { life } = rowParts(w, g.key);
  assert.equal(opv(life, "bg"), LK.DEAD_FILL, "a gray row's fill the videos' #1d201f");
  assert.equal(opv(life, "border_color"), LK.DEAD_LINE, "its line #3a3f3d");
  assert(near(opv(life, "border"), 1.3 * m.geo.text, 0.02), `1.3 px at 100% (${opv(life, "border")})`);
  const nm = walk(w.byId(`row:${g.key}`)).find(x => x.ops && (x.kids ?? []).some(k => typeof k === "string" && k.startsWith("docs")));
  assert.equal(opv(nm, "text_color"), LK.DEAD_NAME, "its name gray");
  const svgs = walk(life).filter(x => x.kind === "svg"), chev = svgs.find(x => opv(x, "src") === LK.ICON.chevron), fold = svgs.find(x => opv(x, "src") === TD.TREE_ICON.folder);
  assert(chev && opv(chev, "text_color") === LK.DEAD_NAME, `its chevron › kept, gray (${chev && opv(chev, "text_color")})`);
  assert(fold && opv(fold, "text_color") === TD.LIST_GRAY_ICON, `its folder icon a little dimmer (${fold && opv(fold, "text_color")})`);
  // (d) the +N pill as video 24's: raised fill, the frames' line, the count muted with its separators, at the row's end.
  // ((FINAL, FIXF-2's item 18) re-aimed: a gray row in the list draws its name alone, as the videos do then (video 35 at
  // 25 s), its count kept in T2's model; the pill is checked on a live folder closed by hand: target/debug/ with deps/
  // written again and a new file beside it, closed, its 1,235 live entries.)
  const big = kids().find(r => r.key.endsWith("target/debug/deps"));
  assert(big?.gray && big.folded === 1234, `(target/debug/deps/ gray +${big?.folded})`);
  const bigText = text(w.byId(`row:${big.key}`));
  assert(!bigText.includes("+1,234") && !bigText.includes("+1234") && bigText.includes("deps"), `a gray row: its name alone, no +N pill (${bigText})`);
  const xd = "target/debug/x.d", again = [...files.filter(p => p.startsWith("target/")), xd];
  const cg4 = { ...live1, files: [...live1.files.filter(f => !again.includes(f[0])), ...again.map((p, i) => [p, 1, at + 41_000 + (i % 300)])] };
  const f4 = [...f1.filter(f => !again.includes(f.path)), ...again.map((p, i) => file(p, [["cg2", "write", 1, at + 41_000 + (i % 300)]]))];
  w.core.push(picOf(at + 41_500, [cg4], f4, { seq: 4 }));
  await w.frame(100); await w.frame(); await settle(w);
  const xdKey = m.L.rowOf.get(xd) ?? m.L.rowOf.get(`${SPF}/${xd}`), tdKey = xdKey != null ? m.L.row.get(xdKey)?.parent ?? null : null;
  assert(tdKey != null && !m.L.row.get(tdKey)?.gray, `(target/debug/ live with ${xd}: ${tdKey}; ${[...m.L.rowOf.keys()].filter(k => k.includes("x.d"))})`);
  S.call(w.root, "event", cx => m.toggleRow(m.L.row.get(tdKey), cx)); await w.frame(); await w.frame(20);
  const td = m.L.row.get(tdKey);
  assert(td?.closed && !td.gray && td.folded === 1235, `(target/debug/ closed by hand, live: +${td?.folded})`);
  const pill = walk(w.byId(`row:${td.key}`)).find(x => x.ops && (x.kids ?? []).some(k => typeof k === "string" && k === "+1,235"));
  assert(pill, `its +N with its separator: +1,235 (${text(w.byId(`row:${td.key}`))})`);
  assert.equal(opv(pill, "bg"), LK.RAISED, "the pill's fill raised green-dark (video 24)");
  assert.equal(opv(pill, "border_color"), LK.FRAME_STROKE, "its line the frames'");
  assert.equal(opv(pill, "text_color"), LK.MUTED, "its count muted");
  // (A live folder's row carries its kind icon at its right end: the pill left of it, as a row with one; a gray row had
  // none and put its pill at the end.)
  assert(TD.kindIcon(td) && near(opv(pill, "right"), 34 * m.geo.text, 0.01), `left of its kind icon: right ${opv(pill, "right")}`);
  // (The space's folder row, plain (no kind icon drawn), closed by hand: its pill at the row's very end.)
  S.call(w.root, "event", cx => m.toggleRow(m.L.row.get(td.key), cx)); await w.frame(); await w.frame(20);
  const spKey = m.L.rows.find(r => r.space != null).key;
  S.call(w.root, "event", cx => m.toggleRow(m.L.row.get(spKey), cx)); await w.frame(); await w.frame(20);
  const spr = m.L.row.get(spKey), spPill = walk(w.byId(`row:${spKey}`)).find(x => x.ops && (x.kids ?? []).some(k => typeof k === "string" && /^\+\d{1,3}(,\d{3})*$/.test(k)));
  assert(spr.closed && spr.folded > 0 && spPill && near(opv(spPill, "right"), 8 * m.geo.text, 0.01), `the space's row closed by hand, no kind icon drawn: its pill at the end (+${spr.folded}: right ${spPill && opv(spPill, "right")}, ${text(w.byId(`row:${spKey}`))})`);
  noErrors(w);
  pass("(item 4) rows kept from the past: the videos' plain gray (#1d201f, #3a3f3d 1.3 px, gray name, a dimmer icon, the chevron kept in gray); after a folder's live rows and by name, folders and files mixed, as real-wide 16 and 26 s and 36 at 26 s; a gray row's name alone, no +N (video 35 at 25 s); the +N in video 24's pill (raised, the frames' line, muted, +1,235) on a live folder closed by hand, left of its kind icon, and at the very end of the space's plain row");
}

// ---- 5. (item 5; real-wide at 4 s, 28 at 17 s; look/w-t3-whole.png) the tree's width at wide as the video's (its rows at
// ---- 510-1322 of 1,920: 16 | prism 30 | 66 | rows | 20 | pillar 30 | 16 between the columns), and the comets' heads
// ---- together where the cables merge before `/`'s input, small, not a column of big rings down the cables ----------
if (on()) {
  // (a) comet 1,920 wide, its map area inset 14 px a side as the video's: the rows from 510 to 1322 (812 px).
  const G = SC.geoOf({ w: 1892, h: 980, win: 1920 }), x0 = 14;
  assert.equal(G.tier, "wide", "(wide)");
  assert(near(x0 + G.tree.x, 510, 0.6) && near(x0 + G.tree.x + G.tree.w, 1322, 0.6), `the rows at ${(x0 + G.tree.x).toFixed(1)}-${(x0 + G.tree.x + G.tree.w).toFixed(1)} (the video's 510-1322)`);
  assert(near(G.prism.x - (G.procs.box.x + G.procs.box.w), 16) && near(G.prism.w, 30) && near(G.tree.x - (G.prism.x + G.prism.w), 66), "16 | a 30 px prism | 66 before the rows");
  assert(near(G.pillar.x - (G.tree.x + G.tree.w), 20) && near(G.pillar.w, 30) && near(G.files.box.x - (G.pillar.x + G.pillar.w), 16), "20 | a 30 px pillar | 16 after them");
  // (b) three comets at wide: their heads together just before the joined stretch, overlapping a little, small.
  // (The stub's clock starts at 1796731733998 (stub.mjs): cables are drawn for processes touching within 3 s of it.)
  const at = 1796731733998 + 400, base = scene1(at), cg = proc("cg3", "cargo", [["src/lib.rs", "read", at - 150]], { pid: 150 });
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [{ ...base, procs: [...base.procs, cg], files: [...base.files, file("src/lib.rs", [["cg3", "read", 1, at - 150]])] }], history: 300, size: [1920, 1080], shared: { "comet.safety": false } }), m = w.monitor();
  await w.frame(5);
  // (Grown and landed: a cable grows over GROW_MS, then its head glides to its place; the comets rest 3 s on.)
  for (let k = 0; k < 120 && !(m.flow?.cables?.length === 3 && m.flow.cables.every(c => c.grown && c.head?.landed)); k++) await w.frame(16);
  const F = m.flow, cs = F.cables.filter(c => c.head && c.J);
  assert(cs.length === 3 && m.geo.tier === "wide", `(three cables at wide: ${cs.length}, ${m.geo.tier})`);
  const rb = m.rowBox(m.L.root.key), FL = await import(modFile("flow")), CO = await import(modFile("comets"));
  for (const [i, c] of cs.entries()) {
    // ((FIXF-2, item 74) re-aimed: the video's place, HEAD_U of the way along each cable (real_view3.py draw_cables), not
    // P2's 12 px back and 10 px more each: the heads meet where the cables merge.)
    const d = Math.hypot(c.head.x - c.J.x, c.head.y - c.J.y);
    assert(c.u === FL.HEAD_U && d <= 40, `${c.pr.name}'s head at the video's place on its cable, ${d.toFixed(1)} px from the join (${c.u})`);
    assert(Math.abs(c.head.y - (rb.y + rb.h / 2)) <= 40, `${c.pr.name}'s head by /'s input, not down the cables (${(c.head.y - rb.y).toFixed(1)} px below /'s top)`);
    assert(c.r <= CO.headR(c.gen) * 0.25 * m.geo.text + 1e-6 && CO.headR(0) * 0.25 <= 3.8, `${c.pr.name}'s head small as the video's (core ${c.r.toFixed(2)} px; the video's 3.6)`);
  }
  const ys = cs.map(c => c.head.y), xs = cs.map(c => c.head.x);
  assert(Math.max(...ys) - Math.min(...ys) <= 6 && Math.max(...xs) - Math.min(...xs) <= 4, `the heads meet in one (spread ${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} x ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)} px)`);
  noErrors(w);
  pass("(item 5) at wide the rows span as the video's (510-1322 of 1,920: 16 | prism 30 | 66 | rows | 20 | pillar 30 | 16), and the comets' heads sit together just before the joined stretch to /'s input, small, overlapping a little (not a column of big rings down the cables)");
}

// ---- 6. (item 6; round 2: "rows kept from the past show gray"; R2F-e's question 5) in the whole-space view a touched row
// ---- past its Row life draws gray as fold back's rows (no colour, no kind icon), an untouched one plain, a live one lit --
if (on()) {
  const at = 1796731733998 + 30_000, rg = proc("rg6", "rg", [["src/a.rs", "read", at - 200]], { pid: 160 }), nv = proc("nv6", "nvim", [["src/c.rs", "write", at - 20_000]], { pid: 161, running: false, ended: at - 19_000 });
  const pic = picOf(at, [rg, nv], [file("src/a.rs", [["rg6", "read", 1, at - 200]]), file("src/c.rs", [["nv6", "write", 1, at - 20_000]]), { path: "src/b.rs", did: null, last: null, score: 0, who: [] }]);
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [pic], history: 300, size: [1800, 1100], shared: { "comet.safety": false, "comet.rowlife": 15, "comet.dead": "gray" } }), m = w.monitor();
  await w.frame(5); await settle(w);
  const row = k => m.L.rows.find(r => r.key.endsWith(k));
  const a = row("src/a.rs"), b = row("src/b.rs"), c = row("src/c.rs");
  assert(a && b && c, `(the whole space: a.rs, b.rs, c.rs rows: ${m.L.rows.map(r => r.key)})`);
  assert(a.color && !a.gray, "a.rs touched now: lit");
  assert(c.gray && !c.color && !c.did, `c.rs touched 20 s ago with a 15 s Row life: gray as fold back's rows (gray ${c.gray}, colour ${c.color}, did ${c.did})`);
  assert(!b.gray && !b.color, "b.rs never touched: plain");
  const cl = rowParts(w, c.key).life, bl = rowParts(w, b.key).life;
  assert.equal(opv(cl, "bg"), LK.DEAD_FILL, "c.rs drawn in the plain gray");
  assert(!icons(cl).some(s => Object.values(LK.DID_ICON).includes(s)), `no kind icon on c.rs (${icons(cl)})`);
  assert.equal(opv(bl, "bg"), LK.CARD_BG, "b.rs drawn plain");
  assert(!w.ids(x => x === `meter:${c.id}~list` || x.startsWith(`meter:${c.id}~list~`)).length, "no meter on c.rs (nor a running one: P4's id with its end)");
  noErrors(w);
  pass("(item 6) in the whole-space view a touched row past its Row life draws gray as fold back's rows (no colour, no kind icon, no meter); an untouched row plain; a live one lit");
}

console.log(`\n${passed} sections passed`);
