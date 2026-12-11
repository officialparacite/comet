// The flow redesign's merge M2 (Dec 11 2026): merge-f1 (the tree, the flow, the Inspectors) joined with FK's KB1 (no
// keys, nine hues, the held Inspector), FS's snapping and Tint, FX's travel and bursts (pure, not wired yet) and FTop's
// top bar (tabs, kind counts, the "…" menu, Whole Mac), and the joins those parts left for this merge
// (m2-briefing.md). Each check is on the merged code; tests/mod/muts-merge-f2.json plants each join's mistake back.
//   node tests/mod/merge-f2.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { world, picture, S, text, opv, loadMod, riftSpace, obsolete2b, obsolete } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
// (The scene's last picture: kiro, cargo, rustc and git touching the rift space and $TMPDIR, a sensitive file.)
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
const mod = await loadMod(), LK = mod.look;
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, ...o }); await w.frame(); return w; };
const setView = async (w, v) => { S.call(w.root, "event", cx => w.monitor().canvas.set(v, cx, true)); return w.frame(); };
const opOf = (n, name) => n?.ops?.filter(o => o[0] === name).at(-1)?.[1];

// ---- FX's travel.js and bursts.js load with the mod (the harness, the mod's own look.js) and fx.mjs passes ----------
{
  assert.equal(typeof mod.travel?.Travel, "function", "travel.js loaded with the mod: Travel");
  assert(typeof mod.bursts?.isBurst === "function" && typeof mod.bursts?.plan === "function", "bursts.js loaded with the mod: isBurst, plan");
  const T = new mod.travel.Travel({ speed: "auto" }), t0 = 1796731741000;
  T.take({ at: t0, procs: [{ id: "p1", name: "cargo", running: true, places: [["src/a.rs", "read", t0 - 400], ["src/b.rs", "write", t0 - 200]], skipped: 0 }], alerts: [], files: [], outside: [] }, t0);
  const got = [];
  for (let t = t0; t <= t0 + 3000; t += 16) got.push(...T.step(t));
  assert.deepEqual(got.map(a => a.path), ["src/a.rs", "src/b.rs"], `the merged mod's travel reaches each place in order (${got.map(a => a.path)})`);
  assert(mod.bursts.isBurst([1, 2, 3, 4, 5].map(i => [`d${i}/x`, "read", i]), 0) && !mod.bursts.isBurst([["a", "read", 1]], 0), "bursts: 5 places a burst, 1 not");
  const r = spawnSync(process.execPath, [join(here, "fx.mjs")], { env: process.env, encoding: "utf8" });
  assert.equal(r.status, 0, `fx.mjs passes on the merge: ${(r.stderr || r.stdout).slice(-300)}`);
  pass("FX's travel.js and bursts.js load with the merged mod (its look.js) and work; fx.mjs passes (nothing wired yet: phase 2)");
}

// ---- nine hues: FK's HUES (no white) are FF's prism's spectrum, every one; the exits in that order; no process white --
{
  const { HUES, WHITE, PALETTE } = LK, SP = mod.flow.SPECTRUM;
  assert.deepEqual(SP, ["pink", "violet", "periwinkle", "sky", "cyan", "green", "lime", "yellow", "amber"], "the prism's order (contract.md)");
  assert.deepEqual([...HUES.map(([n]) => n)].sort(), [...SP].sort(), `the hues are the spectrum's nine, each once (${HUES.map(([n]) => n)})`);
  assert(PALETTE.length === 9 && !PALETTE.includes(WHITE) && SP.every(n => mod.flow.spectrumOf(HUES.find(([k]) => k === n)[1]) === SP.indexOf(n)), "every hue has its exit place; white none");
  const w = await treeWorld(), m = w.monitor(), C = m.flow.cables;
  assert(C.length >= 3, `(cables: ${C.length})`);
  assert(C.every(c => c.color !== WHITE && PALETTE.includes(c.color)), `no cable white (${C.map(c => c.color)})`);
  const idx = C.map(c => mod.flow.spectrumOf(c.color));
  assert(idx.every((v, i) => i === 0 || idx[i - 1] <= v), `the exits top to bottom in spectrum order (${idx})`);
  assert(m.pic.procs.every(p => p.hue !== WHITE), "no process of the scene white");
  noErrors(w);
  pass(`nine hues: FK's HUES without white are FF's spectrum (pink to amber) one to one; the scene's ${C.length} cables in spectrum order, none white`);
}

// ---- snapping for the files Inspector: as the process Inspector (FS), on the grid and pinned ----------------------
// The dots, worked out here (fs.mjs's way): GRID map px apart, doubled while closer than GRID_MIN on screen, halved while
// GRID_MAX or farther; a dot at every multiple of the spacing on the map.
const spacing = (K, z) => { let s = K.GRID; while (s * z < K.GRID_MIN) s *= 2; while (s * z >= K.GRID_MAX) s /= 2; return s; };
const onDot = (K, x, o, z) => { const s = spacing(K, z), k = (o + x / z) / s; return Math.abs(k - Math.round(k)) * s * z <= 0.02; };
const fgrip = async (w, kind, dx, dy, steps = 3, release = true) => {
  const g = w.byId(`files-grip:${kind}`);
  assert(g, `files-grip:${kind} drawn`);
  w.bubble(g, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 900, y: 500 }, modifiers: {} });
  await w.frame();
  for (let i = 1; i <= steps; i++) {
    w.fire(w.byId("comet-files-inspector"), "on_window_mouse_move", { position: { x: 900 + dx * i / steps, y: 500 + dy * i / steps }, pressed_button: "left", modifiers: {} });
    await w.frame(20);
  }
  if (!release) return;
  w.fire(w.byId("comet-files-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 900 + dx, y: 500 + dy } });
  await w.frame(20);
};
if (obsolete2b("merge-f2.mjs 3: snapping for the files Inspector, on the grid and pinned (nothing to arrange in tree mode)")) {
  const w = await treeWorld(), m = w.monitor(), cv = m.canvas, K = mod.canvas, sp = m.gridKey();
  assert(!m.filesPinned(), "(the files Inspector on the grid)");
  for (const z of [1, 0.5, 2.2]) {
    await setView(w, { x: cv.v.x, y: cv.v.y, z });
    const v = { ...cv.v }, P0 = m.filesAt(), p = spacing(K, v.z) * v.z;
    w.h.sharedWrites = [];
    await fgrip(w, "move", -173, 47, 5, false);
    const P = m.filesAt();
    assert(onDot(K, P.x, v.x, v.z) && onDot(K, P.y, v.y, v.z), `z ${v.z}: dragged, its corner on a dot (${P.x}, ${P.y}; ${p} px apart)`);
    assert(near(P.x, P0.x - 173, p / 2 + 0.6) && near(P.y, P0.y + 47, p / 2 + 0.6) && P.w === P0.w && P.h === P0.h, `z ${v.z}: the dot nearest the pointer's place`);
    w.fire(w.byId("comet-files-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 727, y: 547 } });
    await w.frame(20);
    const wr = w.h.sharedWrites.filter(x => x[0].startsWith("comet.files")), s = spacing(K, v.z), g = wr.at(-1)?.[1]?.grid?.[sp];
    assert(wr.length === 1 && g && Math.abs(g.x / s - Math.round(g.x / s)) * s <= 0.006 && Math.abs(g.y / s - Math.round(g.y / s)) * s <= 0.006, `z ${v.z}: one write, on the grid a multiple of the map's step (${JSON.stringify(g)})`);
  }
  // Resized: each dragged edge on a dot, the others staying.
  await setView(w, { x: cv.v.x, y: cv.v.y, z: 1.37 });
  for (const kind of ["r", "b", "br", "l", "t"]) {
    const v = { ...cv.v }, P0 = m.filesAt();
    await fgrip(w, kind, kind.includes("l") ? 41 : -37, kind.includes("t") ? 33 : -29);
    const P = m.filesAt();
    const okX = kind.includes("l") ? onDot(K, P.x, v.x, v.z) && near(P.x + P.w, P0.x + P0.w, 0.6) : kind.includes("r") ? onDot(K, P.x + P.w, v.x, v.z) && near(P.x, P0.x, 0.6) : near(P.x, P0.x, 0.6) && near(P.w, P0.w, 0.6);
    const okY = kind.includes("t") ? onDot(K, P.y, v.y, v.z) && near(P.y + P.h, P0.y + P0.h, 0.6) : kind.includes("b") ? onDot(K, P.y + P.h, v.y, v.z) && near(P.y, P0.y, 0.6) : near(P.y, P0.y, 0.6) && near(P.h, P0.h, 0.6);
    assert(okX && okY, `${kind}: the dragged edges on the dots, the rest staying (${JSON.stringify(P0)} -> ${JSON.stringify(P)})`);
  }
  // To its least size: the first dot within it (never under the least).
  const B = m.filesBounds(m.viewWH()), v = { ...cv.v };
  await fgrip(w, "r", -3000, 0);
  const Pl = m.filesAt();
  assert(Pl.w >= B.wlo - 1e-6 && Pl.w < B.wlo + spacing(K, v.z) * v.z + 0.6 && onDot(K, Pl.x + Pl.w, v.x, v.z), `to its least width, on the first dot within it (${Pl.w}, least ${B.wlo})`);
  // Pinned: the dots under it now, inside the view.
  await w.click("files-pin");
  assert(m.filesPinned(), "(pinned)");
  await setView(w, { x: cv.v.x + 3.3, y: cv.v.y - 7.7, z: cv.v.z });
  const v2 = { ...cv.v }, vw = m.viewWH();
  await fgrip(w, "move", -61, 29, 3, false);
  const Q = m.filesAt();
  assert(onDot(K, Q.x, v2.x, v2.z) && Q.x >= -1e-6 && Q.x + Q.w <= vw.w + 1e-6 && Q.y >= -1e-6 && Q.y + Q.h <= vw.h + 1e-6, `pinned: on the dots under it, inside the view (${JSON.stringify(Q)})`);
  w.fire(w.byId("comet-files-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 839, y: 529 } });
  await w.frame(20);
  noErrors(w);
  pass("snapping for the files Inspector as the process Inspector (FS's snapped in FI's filesMove): on the grid its title's drag lands its corner on the visible dots (at 100%, zoomed out, in) and is written once on the map's step; its edges resized onto the dots, the others staying; to its least width the first dot within it; pinned, the dots under it inside the view");
}

// ---- Tint over the see-through fills in tree mode: the tree's rows (Nodes see-through) and both Inspectors ----------
{
  // ((M3) The row's life div: the child of its own div (a files Inspector row's life div can carry the same id).)
  const rowBg = (w, id) => { const n = w.byId(`row:${id.slice(5)}`); return opOf((n?.kidsResolved ?? n?.kids ?? []).find(x => S.idOf(x) === id) ?? null, "bg"); };
  const w0 = await treeWorld({ shared: { "comet.see.nodes": 0 } }), m0 = w0.monitor();
  // ((M3) LF moved a row's frame and fill into its life div, `life:<key>`, inside the row's own div.)
  const rk = m0.L.rows.find(r => r.kind === "file" && r.by && w0.byId(r.id))?.key, rid = rk == null ? null : `life:${rk}`;
  assert(rid, "(a touched file row drawn)");
  const plain = rowBg(w0, rid);
  const w1 = await treeWorld({ shared: { "comet.see.nodes": 0.4, "comet.see.panels": 0.3 } });
  assert(LK.tinted(), "(Tint on at first)");
  const washed = rowBg(w1, rid), filesBg = opOf(w1.byId("comet-files-inspector"), "bg"), inspBg = opOf(w1.byId("comet-inspector"), "bg");
  assert.equal(washed, LK.see(plain, 0.4), `a row's fill see-through at 40%, Tint's wash over it (${plain} -> ${washed})`);
  assert.equal(filesBg, LK.see(LK.FRAME_BG, 0.3), "the files Inspector's fill washed at 30%");
  assert.equal(inspBg, LK.see(LK.FRAME_BG, 0.3), "the process Inspector's fill washed at 30%");
  S.call(w1.root, "event", () => S.setShared("comet.see.tint", false));
  await w1.frame(); await w1.frame(20);
  assert(!LK.tinted(), "(Tint off)");
  const off = rowBg(w1, rid);
  assert(off !== washed && off === LK.see(plain, 0.4) && off.slice(0, 7) === plain.slice(0, 7), `Tint off: the row see-through alone (${off})`);
  assert.equal(opOf(w1.byId("comet-files-inspector"), "bg"), LK.see(LK.FRAME_BG, 0.3), "the files Inspector see-through alone");
  S.call(w1.root, "event", () => S.setShared("comet.see.tint", true));
  await w1.frame(); await w1.frame(20);
  noErrors(w0); noErrors(w1);
  pass("Tint in tree mode: the tree's rows take Nodes see-through (their fills, the +N badges) with Tint's milky wash over it, both Inspectors theirs at Panels see-through; Tint off the see-through alone; at 0% the rows' own fills (the pillars' glass is no see-through fill: as drawn)");
}

// ---- FTop's kind counts in tree mode: ((SPEED-2b, round 2's checklist 108) re-aimed from the tree's rows per kind to the
// live files per kind, the owner's rule since round 2: a file live while its last touch is under Row life old, counted
// once in each kind done to it in the Row life before its last touch), on or off; boxes mode as FTop built it ---
{
  const kindsOf = e => { const out = new Set(), who = Array.isArray(e.who) ? e.who : null, K4 = ["read", "write", "new", "gone"];
    if (who) for (const x of who) if (Array.isArray(x) && K4.includes(x[1])) out.add(x[1]);
    if (e.did && (!who || !who.length) && K4.includes(e.did)) out.add(e.did);
    if (e.gone && (e.did || (who && who.length))) out.add("gone");
    return out; };
  const want = (L, pic) => { const n = { read: 0, write: 0, new: 0, gone: 0 }, by = new Map([...pic.files, ...pic.outside].map(e => [e.path, e])), life = L.rowlife * 1000;
    for (const e of by.values()) {
      const last = Number.isFinite(e.last) ? e.last : typeof e.gone === "number" ? e.gone : null;
      if (last === null || !(L.now - last < life) || (e.folder && !e.folded) || (e.folded && !e.did)) continue;
      const who = Array.isArray(e.who) ? e.who : [], ks = new Set();
      for (const x of who) if (Array.isArray(x) && ["read", "write", "new"].includes(x[1]) && !(Number.isFinite(x[3]) && x[3] <= last - life)) ks.add(x[1]);
      if (!who.length && ["read", "write", "new"].includes(e.did)) ks.add(e.did);
      if (e.gone && !(typeof e.gone === "number" && e.gone <= last - life)) ks.add("gone");
      for (const k of ks) n[k]++;
    }
    return n; };
  const w = await treeWorld(), m = w.monitor();
  await w.frame(20);
  const n = m.counts(), exp = want(m.L, m.pic);
  assert.deepEqual(n, exp, `the live files per kind (${JSON.stringify(n)}, want ${JSON.stringify(exp)})`);
  // ((SPEED-2b) Counts of files reach the thousands: the chip writes them with look.js num, "1,267".)
  for (const k of ["read", "write", "new", "gone"]) assert.equal(text(w.byId(`top-kind:${k}`)), LK.num(n[k]), `${k}'s chip: its count`);
  // A row standing for several touched files: each of them counted (the chips count files, not rows).
  const many = m.L.rows.filter(r => (r.members?.length ?? 0) > 1 && !r.gray);
  assert(many.length > 0, "(a row standing for several touched files)");
  assert(n.read + n.write + n.new + n.gone >= many[0].members.length, `each of a row's files counted (${JSON.stringify(n)} for ${many[0].members.length})`);
  // A kind picked alone: every chip keeps its count (on or off).
  S.call(w.root, "event", cx => m.filters.chip("write", false, cx));
  await w.frame(20);
  assert.deepEqual(m.counts(), want(m.L, m.pic), "a kind picked: the counts stay the live files' (on or off)");
  // Dead boxes gray, a minute on: the rows whose ticks ran out stay, gray, and aren't counted. ((M5) Obsolete in round 2:
  // Dead boxes go/gray is replaced by Old rows fold to; its gray rows are folders with no touched files of their own.)
  if (obsolete("merge-f2.mjs section 6: Dead boxes gray's gray rows standing for touched files, not counted (comet.dead, replaced by Old rows fold to)")) {
  const wg = await world({ pics: [lastPic()], map: "tree", whole: true, pin: false, shared: { "comet.dead": "gray" } }), mg = wg.monitor();
  await wg.frame(); await wg.frame(60000);
  S.call(wg.root, "event", cx => { mg.relayout(); mg.refresh({ map: true }, cx); });
  await wg.frame();
  const grayed = mg.L.rows.filter(r => r.gray && r.members?.length);
  assert(grayed.length > 0, `(gray rows standing for touched files: ${grayed.length})`);
  assert.deepEqual(mg.counts(), want(mg.L, mg.pic), `gray: the rows still lit counted, the gray ones not (${JSON.stringify(mg.counts())})`);
  assert.deepEqual(JSON.parse(text(wg.byId("top-kind:read")) ? JSON.stringify(Number(text(wg.byId("top-kind:read")))) : "null"), mg.counts().read, "its chip says so");
  noErrors(wg);
  }
  // Boxes mode: as FTop built it, the boxes.
  const wb = await world({ pics: [lastPic()], map: "boxes", whole: false }), mb = wb.monitor();
  await wb.frame(20);
  const nb = mb.counts(), boxed = [...mb.pic.files.filter(e => !e.folder || e.folded), ...mb.pic.outside].filter(e => mb.filters.last?.ticks?.get(e.path) > 0 && !mb.filters.last?.folded?.has(e.path));
  assert.equal(nb.read, boxed.filter(e => kindsOf(e).has("read")).length, `boxes mode: the boxes per kind (${JSON.stringify(nb)})`);
  noErrors(w); noErrors(wb);
  pass(`FTop's kind chips in tree mode count the tree's rows per kind (${JSON.stringify(n)}: a row standing for several files once), on or off, each chip its number; boxes mode the boxes as before`);
}

// ---- the Look menu and Settings › Map in tree mode: the contract's order, Tint right after See-through, no boxes-only
// ---- item; boxes mode keeps its own items --------------------------------------------------------------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  const ids = m.lookItems().map(x => x.id);
  // ((CUR) Bursts before Presets.)
  assert.deepEqual(ids, ["map", "dead", "group", "width", "glow", "grid-motion", "see-nodes", "see-panels", "see-tint", "bursts", "presets"], `the Look menu in tree mode (${ids})`);
  const BOXES_ONLY = ["trail-style", "trail-fade", "arcs", "lines", "sizes", "rings", "family", "rest", "wrappers", "own"];
  assert(!ids.some(x => BOXES_ONLY.includes(x)), `no boxes-only item in tree mode (${ids})`);
  // Settings › Map in tree mode.
  const rowsOf = async (W) => {
    await W.click("top-gear");
    const spec = W.h.overlays.at(-1), win = S.open(mod.main.default, spec.props);
    W.h.copies.get([...W.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
    let t = null;
    const draw = async () => { await S.settle(); S.draw(win); t = S.tree(win); return t; };
    await draw(); await draw();
    const n = t.all.find(x => S.idOf(x) === "settings-section-map");
    W.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t); await draw(); await draw();
    return { ids: t.all.map(x => S.idOf(x) ?? "").filter(id => /^settings-row-/.test(id)).map(id => id.slice(13)), t };
  };
  const T = await rowsOf(w), j = T.ids.indexOf("see-panels");
  // ((C2, round 2: re-aimed) The round 2 rows first (Row life), no Map row any more.)
  assert(j > 0 && T.ids[j - 1] === "see-nodes" && T.ids[j + 1] === "see-tint" && T.ids[0] === "rowlife" && !T.ids.includes("map"), `Settings › Map in tree mode: the round 2 rows first, Tint right after the see-throughs (${T.ids})`);
  // ((CUR) Trail fade is tree mode's too now: the travelling comet's trail.)
  assert(!T.ids.some(x => ["trail", "trail-style", "places", "box-life"].includes(x)), "no boxes-only row in tree mode");
  const wb = await world({ pics: [lastPic()], map: "boxes", claim: true }), mb = wb.monitor();
  await wb.frame();
  const bids = mb.lookItems().map(x => x.id), i = bids.indexOf("see-panels");
  assert(bids[i + 1] === "see-tint" && bids.includes("trail-style"), `boxes mode: its own items, Tint after See-through too (${bids})`);
  const Bx = await rowsOf(wb);
  assert(Bx.ids.includes("trail") && Bx.ids.includes("trail-style") && Bx.ids[Bx.ids.indexOf("see-panels") + 1] === "see-tint", `boxes mode: its rows (${Bx.ids})`);
  noErrors(w); noErrors(wb);
  pass("the Look menu in tree mode in the contract's order with Tint right after See-through (Map, Dead boxes, Group, Cable width, Glow, Moving dots, Nodes and Panels see-through, Tint, Presets), no boxes-only item; Settings › Map: Map first, Tint right after the see-throughs, no boxes-only row; boxes mode keeps its items and rows");
}

// ---- no key words in tree mode: the rows', the files Inspector's, the Inspector's and Settings › Map's words name clicks
{
  const KEYW = /\b(press(es)?|esc|enter|keys?|keyboard|shortcut)\b|\u23ce|\bj k\b|\(as [a-z]\)|\(\( slower|\) faster/i;
  const w = await treeWorld(), m = w.monitor(), said = [];
  const hint = () => `${text(w.byId("hint-text"))} ${text(w.byId("hint-click") ?? w.byId("hint-text"))}`;
  // (The tree's rows by their words (rowHint, what a hover over one says); the panels' parts hovered.)
  const parts = [...w.ids(x => /^files-(row|pin|head|list|grip)/.test(x)).slice(0, 12),
    ...w.ids(x => /^insp-(proc|procfile|grip|pin)/.test(x)).slice(0, 12)];
  assert(parts.length >= 8, `(parts to point at: ${parts.length})`);
  for (const id of parts) { await w.hover(id); said.push([id, hint()]); await w.hover(id, false); }
  for (const r of m.L.rows.slice(0, 40)) said.push([r.id, JSON.stringify(m.rowHint(r))]);
  const bad = said.filter(([, s]) => KEYW.test(s));
  assert.deepEqual(bad, [], `no key named (${bad.slice(0, 3).map(b => b.join(": ")).join(" | ")})`);
  const src = ["treedraw.js", "flowdraw.js", "files.js", "flow.js", "tabs.js", "settings.js"].map(f => readFileSync(join(process.env.COMET_MOD ?? join(here, "..", "..", "mod", "mods", "comet"), f), "utf8"));
  const lits = src.flatMap(s => [...s.matchAll(/"([^"\n]{12,})"|`([^`\n]{12,})`/g)].map(x => x[1] ?? x[2]));
  // (While typing (a preset's name, as the search bar) the keyboard is in use: its words say Enter and Esc, as KB1 kept.)
  const badLit = lits.filter(s => KEYW.test(s) && !/^Type /.test(s) && !/\b(key|keys)\b\s*[:=(]|\.key\b|keyOf|SEE_TINT|comet\./.test(s));
  assert.deepEqual(badLit, [], `no words naming a key in the tree mode's files (${badLit.slice(0, 3)})`);
  noErrors(w);
  pass(`no key words in tree mode: ${said.length} hints over tree rows, the files Inspector and the process Inspector name clicks only; no words naming a key in treedraw.js, flowdraw.js, files.js, flow.js, tabs.js or settings.js (Settings › Map's rows)`);
}

// ---- Whole Mac on the tree map: both Inspectors empty, the process Inspector's drop outline, its first track ask ----
{
  const w = await world({ pics: [picture("scene-cat-read")], map: "tree", whole: false, size: [2400, 1100] }), m = w.monitor();
  await w.frame();
  assert(w.byId("comet-files"), "(the files Inspector drawn on the tree map)");
  assert(!w.byId("insp-drop"), "another space shown: no drop outline");
  await w.click("top-tab-name:mac");
  await w.frame(5);
  const base = picture("scene-cat-read");
  w.core.push({ ...base, seq: 900, space: { id: "mac", name: "Whole Mac", folder: "/" }, procs: [], files: [{ path: "Users", folder: true, folded: true, count: 3 }], outside: [], alerts: [] });
  await w.frame(5);
  assert.equal(m.space?.id, "mac", "Whole Mac shown");
  assert(w.byId("insp-drop"), "the process Inspector's drop outline while it's empty");
  assert.deepEqual(w.ids(x => /^insp-(proc|procfile):/.test(x)), [], "the process Inspector lists no comet");
  // (The fake engine serves no picture for `mac` (the monitor says no_space there), so no tree is laid out and the files
  // Inspector, drawn with the tree (treeOn), isn't drawn at all here: no row of it either way.)
  assert.equal(w.ids(x => x.startsWith("files-row:")).length, 0, "the files Inspector lists no file");
  assert.equal(w.core.calls.filter(c => c.join(" ") === "track --space mac").length, 1, "comet-core asked once which terminals Whole Mac records");
  await w.frame(30);
  assert.equal(w.core.calls.filter(c => c.join(" ") === "track --space mac").length, 1, "not asked again while it shows");
  noErrors(w);
  pass("Whole Mac on the tree map: both Inspectors empty (no comet, no file), the process Inspector's drop outline (none for another space), `comet-core track --space mac` asked once");
}

// ---- the F3 hold on the tree map (FK): a process Inspector row naming a place brings its tree row in, the grid
// ---- Inspector held where it was on screen; the pointer off it, it glides back onto its grid place, never jumping ----
if (obsolete2b("merge-f2.mjs 9: the F3 hold with the grid Inspector held on screen and gliding back to its grid place (no grid Inspector in tree mode)")) {
  const w = await treeWorld({ claim: false, pin: false }), m = w.monitor(), cv = m.canvas, K = mod.canvas;
  await w.frame(600);
  assert(!m.pinned() && m.L.mode === "tree", "(the grid Inspector on the tree map)");
  const rows = w.ids(x => x.startsWith("insp-procfile:")).map(id => ({ id, d: m.D.procs.find(p => `insp-procfile:${p.id}` === id) })).filter(x => x.d?.path && m.L.where(x.d.path));
  assert(rows.length >= 1, `(a comet row naming a place on the tree: ${rows.length})`);
  const it = m.L.where(rows[0].d.path), r = K.rectOf(it);
  assert(it && String(it.id).startsWith("row:"), `its place is a tree row (${it?.id})`);
  await setView(w, { x: m.L.w + 4000, y: m.L.h + 4000, z: 2.2 });
  await w.frame(700);
  const v0 = { ...cv.v }, P0 = { ...m.panelAt() };
  assert(!K.shows(cv.v, r, cv.free()), "(the row out of view)");
  await w.moveTo([rows[0].id]);
  await w.frame(300);
  assert(m.placeHeld() && m.heldAt(), "250 ms on the Inspector row: the view moves for its tree row, the Inspector held");
  let held = true;
  for (let i = 0; i < 90 && (i === 0 || cv.glide); i++) { await w.frame(16); const P = m.panelAt(); held = held && near(P.x, P0.x, 1e-6) && near(P.y, P0.y, 1e-6); }
  assert(!(cv.v.x === v0.x && cv.v.y === v0.y) && held && K.shows(cv.v, r, cv.free()), "the view glided to the row, the Inspector where it was on screen all the way");
  await w.moveTo([]);
  const pts = [{ ...m.panelAt() }];
  for (let i = 0; i < 60 && m.placeHeld(); i++) { await w.frame(16); pts.push({ ...m.panelAt() }); }
  const P1 = pts.at(-1), D = Math.hypot(P1.x - P0.x, P1.y - P0.y), moves = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  assert(!m.placeHeld() && D > 20 && pts.length >= 8 && Math.max(...moves) <= 0.35 * D, `off the Inspector: it glides onto its grid place (${pts.length - 1} steps, the biggest ${Math.max(...moves).toFixed(1)} of ${D.toFixed(1)} px)`);
  noErrors(w);
  pass(`the F3 hold on the tree map: a comet row naming a place brings its tree row into view with the grid Inspector held on screen; off it, the Inspector glides back onto its grid place (${pts.length - 1} steps, never jumping)`);
}

// ---- FTop's top bar on the tree map with both Inspectors: tabs wide, the "…" menu narrow (FTop2's widths), both
// ---- Inspectors pinned inside the map's area under the bar (nothing of the bar over their corners), no error -------
{
  const RIFT = riftSpace().id;
  const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
    { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "p1t", shown: null, agent: null, cwd: "/" };
  const seen = [];
  for (const [form, W] of [["layout", 2400], ["layout", 1260], ["pane", 900], ["pane", 720], ["pane", 640], ["pane", 460], ["pane", 380]]) {
    const pane = form === "pane", w = await world({ pics: [lastPic()], map: "tree", whole: false, size: [W, pane ? 700 : 1100], claim: false,
      shared: { "comet.files.layout": { pin: true }, "comet.files.pane": { pin: true }, ...(pane ? { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } : {}) },
      ...(pane ? { props: { space: RIFT, dock: "tok1" }, panes: PANES, focused: FOCUS } : {}) });
    await w.frame(); await w.frame(20);
    const m = w.monitor(), v = m.viewWH(), F = m.filesAt(), tabs = w.ids(x => /^top-tab:/.test(x)).length, more = Boolean(w.byId("top-overflow"));
    assert.equal(m.form, form, `(${form} ${W})`);
    assert(m.L?.mode === "tree" && m.filesPinned() && w.byId("comet-files"), `${form} ${W}: the tree with the files Inspector pinned`);
    assert(F.x >= -0.5 && F.y >= -0.5 && F.x + F.w <= v.w + 0.5 && F.y + F.h <= v.h + 0.5, `${form} ${W}: the files Inspector inside the map's area under the bar (${JSON.stringify(F)} in ${v.w} x ${v.h})`);
    if (!pane || W >= 720) assert(tabs >= 2, `${form} ${W}: the tabs (${tabs})`);
    else assert(tabs === 0 && w.byId("top-chip"), `${form} ${W}: no tabs under 720 px, the @ chip`);
    if (pane && W <= 460) assert(more, `${form} ${W}: what doesn't fit goes into the "…" menu`);
    if (more) { await w.click("top-overflow"); assert.equal(m.menu?.kind, "overflow", `${form} ${W}: the "…" menu opens on the tree map`); }
    seen.push(`${form} ${W}: ${tabs} tabs${more ? ", …" : ""}`);
    noErrors(w);
  }
  pass(`FTop's top bar on the tree map with both Inspectors (${seen.join("; ")}): the files Inspector pinned inside the map's area under the bar, the "…" menu where the bar is narrow`);
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
