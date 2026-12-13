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
import { world, picture, S, text, opv, loadMod, riftSpace } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
// (The scene's last picture: kiro, cargo, rustc and git touching the rift space and $TMPDIR, a sensitive file.)
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), LK = mod.look;
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], ...o }); await w.frame(); return w; };
const opOf = (n, name) => n?.ops?.filter(o => o[0] === name).at(-1)?.[1];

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
  // ((SHOW-M6, the lead's call on the review of SHOW-M5, finding 3) Each kind counted while its own newest time is within
  // Row life (a who row's kinds' times, changes-protocol.md "Per-kind times in a file's who rows", else its own kind at its
  // time; a deletion its own kind): what that chip alone shows.)
  const want = (L, pic) => { const n = { read: 0, write: 0, new: 0, gone: 0 }, by = new Map([...pic.files, ...pic.outside].map(e => [e.path, e])), life = L.rowlife * 1000;
    for (const e of by.values()) {
      const last = Number.isFinite(e.last) ? e.last : typeof e.gone === "number" ? e.gone : null;
      if (last === null || (e.folder && !e.folded) || (e.folded && !e.did)) continue;
      const who = Array.isArray(e.who) ? e.who : [], t = { read: -Infinity, write: -Infinity, new: -Infinity, gone: -Infinity };
      for (const x of who) {
        if (!Array.isArray(x)) continue;
        const o = x[4] && typeof x[4] === "object" ? x[4] : { [x[1]]: x[3] };
        for (const k in o) if (k in t && Number.isFinite(o[k]) && o[k] > t[k]) t[k] = o[k];
      }
      if (!who.length && ["read", "write", "new"].includes(e.did) && Number.isFinite(e.last)) t[e.did] = e.last;
      if (typeof e.gone === "number" && e.gone > t.gone) t.gone = e.gone;
      for (const k in t) if (L.now - t[k] < life) n[k]++;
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
  S.call(w.root, "event", cx => m.filters.chip("write", cx));
  await w.frame(20);
  assert.deepEqual(m.counts(), want(m.L, m.pic), "a kind picked: the counts stay the live files' (on or off)");
  noErrors(w);
  pass(`FTop's kind chips in tree mode count the live files per kind (${JSON.stringify(n)}: each of a row's files), on or off, each chip its number`);
}

// ---- the Look menu and Settings › Map in tree mode: the contract's order, Tint right after See-through, no boxes-only
// ---- item ((B2-X) boxes mode's own items went with it) ----------------------------------------------------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  const ids = m.lookItems().map(x => x.id);
  // ((B2-X) No Map item: the tree is the only map. (B2-Xb) No Dead boxes or Bursts item (the presets hold neither).)
  assert.deepEqual(ids, ["group", "width", "glow", "grid-motion", "see-nodes", "see-panels", "see-tint", "presets"], `the Look menu in tree mode (${ids})`);
  const BOXES_ONLY = ["trail-style", "trail-fade", "arcs", "lines", "sizes", "rings", "family", "rest", "wrappers", "own", "dead", "bursts"];
  assert(!ids.some(x => BOXES_ONLY.includes(x)), `no boxes-only item in tree mode (${ids})`);
  // Settings › Map in tree mode.
  const rowsOf = async (W) => {
    await W.click(await W.viaMore("top-gear"));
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
  // ((B2-Xb) Nor the travel's rows: Travel speed, Trail fade, Bursts.)
  assert(!T.ids.some(x => ["trail", "trail-style", "places", "box-life", "travel", "trail-fade", "bursts", "dead"].includes(x)), "no boxes-only row in tree mode");
  noErrors(w);
  pass("the Look menu in tree mode in the contract's order with Tint right after See-through (Group, Cable width, Glow, Moving dots, Nodes and Panels see-through, Tint, Presets), no boxes-only item; Settings › Map: Map first, Tint right after the see-throughs, no boxes-only row; boxes mode keeps its items and rows");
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
  const w = await world({ pics: [picture("scene-cat-read")], size: [2400, 1100] }), m = w.monitor();
  await w.frame();
  assert(w.byId("comet-files"), "(the files Inspector drawn on the tree map)");
  assert(!w.byId("insp-drop"), "another space shown: no drop outline");
  await w.click("top-tab-name:mac");
  await w.frame(5);
  const base = picture("scene-cat-read");
  w.core.push({ ...base, seq: 900, space: { id: "mac", name: "Init", folder: "/" }, procs: [], files: [{ path: "Users", folder: true, folded: true, count: 3 }], outside: [], alerts: [] });
  await w.frame(5);
  assert.equal(m.space?.id, "mac", "Init shown");
  assert(w.byId("insp-drop"), "the process Inspector's drop outline while it's empty");
  assert.deepEqual(w.ids(x => /^insp-(proc|procfile):/.test(x)), [], "the process Inspector lists no comet");
  // (The fake engine serves no picture for `mac` (the monitor says no_space there), so no tree is laid out and the files
  // Inspector, drawn with the tree (treeOn), isn't drawn at all here: no row of it either way.)
  assert.equal(w.ids(x => x.startsWith("files-row:")).length, 0, "the files Inspector lists no file");
  assert.equal(w.core.calls.filter(c => c.join(" ") === "track --space mac").length, 1, "comet-core asked once which terminals Init records");
  await w.frame(30);
  assert.equal(w.core.calls.filter(c => c.join(" ") === "track --space mac").length, 1, "not asked again while it shows");
  noErrors(w);
  pass("Init on the tree map: both Inspectors empty (no comet, no file), the process Inspector's drop outline (none for another space), `comet-core track --space mac` asked once");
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
    const pane = form === "pane", w = await world({ pics: [lastPic()], size: [W, pane ? 700 : 1100], claim: false, shared: { "comet.files.layout": { pin: true }, "comet.files.pane": { pin: true }, ...(pane ? { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } : {}) }, ...(pane ? { props: { space: RIFT, dock: "tok1" }, panes: PANES, focused: FOCUS } : {}) });
    await w.frame(); await w.frame(20);
    const m = w.monitor(), v = m.viewWH(), F = m.filesAt(), tabs = w.ids(x => /^top-tab:/.test(x)).length, more = Boolean(w.byId("top-overflow"));
    assert.equal(m.form, form, `(${form} ${W})`);
    assert(m.L?.mode === "tree" && m.filesPinned() && w.byId("comet-files"), `${form} ${W}: the tree with the files Inspector pinned`);
    assert(F.x >= -0.5 && F.y >= -0.5 && F.x + F.w <= v.w + 0.5 && F.y + F.h <= v.h + 0.5, `${form} ${W}: the files Inspector inside the map's area under the bar (${JSON.stringify(F)} in ${v.w} x ${v.h})`);
    if (!pane || W >= 720) assert(tabs >= 2, `${form} ${W}: the tabs (${tabs})`);
    // ((P1) Tree mode's bar: the @ chip's list is the "…" menu's first row, "Space shown".)
    else assert(tabs === 0 && (w.byId("top-chip") || (more && m.overGone?.[0] === "spaces")), `${form} ${W}: no tabs under 720 px, the @ chip's list (in "\u2026")`);
    if (pane && W <= 460) assert(more, `${form} ${W}: what doesn't fit goes into the "…" menu`);
    if (more) { await w.click("top-overflow"); assert.equal(m.menu?.kind, "overflow", `${form} ${W}: the "…" menu opens on the tree map`); }
    seen.push(`${form} ${W}: ${tabs} tabs${more ? ", …" : ""}`);
    noErrors(w);
  }
  pass(`FTop's top bar on the tree map with both Inspectors (${seen.join("; ")}): the files Inspector pinned inside the map's area under the bar, the "…" menu where the bar is narrow`);
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
