// Part MERGE-2M2i (Dec 16 2026): parts Herdr draws again only when they're told, under Herdr's own rule for a shared
// change (the stub's default since MERGE-2M2i: each copy's root drawn again, never a nested part; v0.1.21 window.rs
// refresh_mods, watch.rs refresh). REV-RLLIFE-2C found two displays that nothing told:
//    1. the files strip's count below wide (list.js stripEl, in the over part) after one click on the strip's kind chip,
//       in a quiet space: the click's third turn (main.js filesRestNow) told the over part only when it had drawn since
//       the second turn, which under Herdr's rule it never had, so the strip kept the count from before the click ("40"
//       where the tree lists 13) about 2.5 s;
//    2. the same with a picture every 250 ms whose chip counts stay the same: the strip's count stayed wrong for good (a
//       new count reached it only through chipsDrawn, when the chips' counts change);
//    3. a pick in the kinds menu, quiet; 4. the same with pictures;
//    5. the "…" menu's Look row (the menu part) after a Look change made elsewhere: main.js's comet.try watch drew the
//       Look menu alone and applySettings drew it alone too, so the row kept naming the preset from before ("Default").
// 1-4 in comet's layout and a docked pane, at 1,200 and 850 px wide (below 1,600: the files Inspector a strip); 5 in
// both views. Each fails on 68bcd503 (COMET_MOD=<its mod>). The files strip's count is the files rows' (m.F.rows) at
// every frame from the click's third turn on. 6: the stub's rule itself (each live copy's root marked, no nested part, a
// closing copy not; the old rule only with a reason in words).
//   node tests/mod/told2c.mjs        (TOLD2C_ONLY=1,5)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, riftSpace, RIFT, modFile } from "./harness.mjs";

await loadMod();
const CH = await import(modFile("chips"));
const ONLY = process.env.TOLD2C_ONLY ? new Set(process.env.TOLD2C_ONLY.split(",").map(Number)) : null;
const on = n => ONLY === null || ONLY.has(n);
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const H = () => globalThis.__cometHost;
const FOLDER = riftSpace().folder;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100, name, argv: [name], argc: 1, terminal: "w1:p1", tab: 1, agent: o.agent ?? null, parent: null, running: true,
    started: o.started, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
const entry = (path, by, did, t) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]] });
const picture = (seq, at, procs, files) => ({ comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
// (REV-RLLIFE-2C's busy space: 40 files a picture, new (a third), written and read, by kiro; each picture's files other
// paths, the chips' counts the same in every one.)
function busy(seq, at) {
  const files = [];
  for (let i = 0; i < 40; i++) files.push(entry(`src/d${i % 5}/e${i % 3}/f${(seq + i) % 37}.rs`, "1@1/kiro", i % 3 === 0 ? "new" : i % 2 ? "write" : "read", at - 100 + i));
  return picture(seq, at, [proc("1@1/kiro", "kiro", { agent: "kiro", started: at - 60_000, at: files[0].path, trail: files.map(f => [f.path, f.last]), files: files.map(f => [f.path, 1, f.last]) })], files);
}
const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
const PANES = [TERM, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
const VIEWS = {
  layout: {},
  pane: { props: { dock: "tok1" }, panes: PANES, focused: FOCUS, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } },
};
const SIZES = [[1200, 900], [850, 800]];
async function build(kind, size) {
  const w = await world({ ...VIEWS[kind], pics: [], size });
  for (let i = 1; i <= 6; i++) { w.core.push(busy(i, H().clock)); await w.frame(250); }
  for (let i = 0; i < 10; i++) await w.frame(100);
  return w;
}
// (The files strip's count as drawn: its second part, after the file icon (list.js stripEl, files.js stripCount).)
const stripN = w => { const st = w.byId("list-strip:files"); const k = (st?.kidsResolved ?? st?.kids ?? []).filter(x => x && typeof x === "object")[1]; return k ? text(k) : null; };
const rowsN = w => w.monitor().F?.rows?.length ?? 0;
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };

// ---- 1-4. the files strip's count after one kind chip's click on the strip, or a pick in the kinds menu, quiet or busy --
const PICK = {
  strip: async w => w.click("strip-kind:read"),
  menu: async w => { S.call(w.root, "event", cx => { const m = w.monitor(); m.closeLook(cx); m.filters.openMenu(cx); }); await w.frame(); return w.click("kind-menu:new"); },
};
for (const [n, how, busyAfter] of [[1, "strip", false], [2, "strip", true], [3, "menu", false], [4, "menu", true]]) {
  if (!on(n)) continue;
  const what = `${how === "strip" ? "a click on the strip's read chip" : "a pick of New in the kinds menu"}${busyAfter ? ", then a picture every 250 ms for 3 s, the chips' counts the same" : ", quiet"}`;
  const seen = [];
  for (const kind of Object.keys(VIEWS)) for (const size of SIZES) {
    const w = await build(kind, size), at = `${kind} at ${size[0]} px`;
    assert(w.byId("list-strip:files"), `(${at}: the files Inspector a strip)`);
    const before = stripN(w), rows0 = rowsN(w);
    assert.equal(before, CH.stripNum(rows0), `(${at}: the strip's count the rows' before the click: ${before}, ${rows0})`);
    await PICK[how](w);
    const m = w.monitor();
    assert(m.filters.kinds?.length && !m.clickRest && !m.filesRest, `(${at}: the lens on, its turns done: ${JSON.stringify(m.filters.kinds)} ${Boolean(m.clickRest)} ${Boolean(m.filesRest)})`);
    assert.notEqual(rowsN(w), rows0, `(${at}: the lens lists other files rows than before: ${rows0} then ${rowsN(w)})`);
    // (Every frame from the click's third turn's on, 3 s: the strip's count the files rows'.)
    let pic = 60;
    for (let t = 0; t <= 3000; t += 50) {
      assert.equal(stripN(w), CH.stripNum(rowsN(w)), `${n}: ${what}: ${at}, ${t} ms after the click's third turn's frame, the files strip's count the files rows' (68bcd503: the count from before the click, ${before})`);
      if (busyAfter && t % 250 === 0 && t < 3000) w.core.push(busy(pic++, H().clock));
      await w.frame(50);
    }
    if (busyAfter) assert(m.pic?.seq >= 66, `(${at}: the pictures taken: ${m.pic?.seq})`);
    seen.push(`${at}: ${before} -> ${stripN(w)}`);
    noErrors(w);
    await S.closeCopy(w.root);
  }
  pass(`${n}: ${what}: the files strip's count the files rows' at every frame from the click's third turn on, 3 s (${seen.join("; ")})`);
}

// ---- 5. the "…" menu's Look row after a Look change made elsewhere ----------------------------------------------------
if (on(5)) {
  const seen = [];
  for (const kind of Object.keys(VIEWS)) {
    const w = await build(kind, [850, 800]), m = w.monitor(), at = `${kind} at 850 px`;
    const id = await w.viaMore("top-look");
    assert(id.startsWith("menu-") && m.menu?.kind === "overflow", `(${at}: the Look a row of the "…" menu: ${id})`);
    const row = () => text(w.byId(id));
    assert(/Default/.test(row()), `(${at}: the Look row names Default: ${row()})`);
    // (The settings window's Try switch, or another copy's: comet.try written outside every copy.)
    S.setShared("comet.try", { glow: true });
    await w.frame(); await w.frame(1);
    assert(m.menu?.kind === "overflow" && /custom/.test(row()) && !/Default/.test(row()), `5: ${at}: a Try switch turned on elsewhere: the "…" menu's Look row says custom a turn after the root's redraw (68bcd503: ${row()})`);
    S.setShared("comet.try", null);
    await w.frame(); await w.frame(1);
    assert(/Default/.test(row()), `5: ${at}: and Default again as it's put back (${row()})`);
    // (comet-core's view settings changed elsewhere (the settings window's Map rows): the answer shared with its time.)
    S.setShared("comet.settings.at", { at: Date.now(), answer: { ...w.core.settings, kind: "settings", grid_motion: true } });
    await w.frame(); await w.frame(1); await w.frame(1);
    assert(m.filters.settings?.grid_motion === true, `(${at}: the settings taken: ${JSON.stringify(m.filters.settings)})`);
    assert(m.menu?.kind === "overflow" && /custom/.test(row()) && !/Default/.test(row()), `5: ${at}: moving dots turned on elsewhere: the "…" menu's Look row says custom (68bcd503: ${row()})`);
    seen.push(at);
    noErrors(w);
    await S.closeCopy(w.root);
  }
  pass(`5: the "…" menu's Look row after a Look change made elsewhere (a Try switch, comet-core's moving dots): custom a turn after the root's redraw, Default again as it's put back (${seen.join(", ")})`);
}

// ---- 6. the stub's own rule (stub.mjs setShared): Herdr's, the old one only with a reason ------------------------------
if (on(6)) {
  const w = await build("layout", [1200, 900]), h = w.h;
  const nested = name => [...h.viewCopy.keys()].find(v => v !== w.root && v.constructor?.name === name && !h.dead.has(v));
  const nest = nested("NestPart");
  assert(nest && h.sharedReaders?.has?.(nest), "(the bottom controls' part read comet.rowlife in its render)");
  await w.frame();
  h.dirty.clear();
  S.setShared("comet.rowlife", 3);
  assert(h.dirty.has(w.root) && !h.dirty.has(nest), `6: a shared change marks the copy's root and no nested part, though it read the key (Herdr v0.1.21 window.rs refresh_mods: ${h.dirty.has(w.root)} ${h.dirty.has(nest)})`);
  // (The old rule only with its reason in words, for a check that must say why.)
  assert.throws(() => { h.stubShared = true; }, /needs its reason in words/, "6: the old rule refused without a reason");
  assert.throws(() => { h.stubShared = "old"; }, /needs its reason in words/, "6: and with one word");
  h.stubShared = "a check of the old rule itself";
  await w.frame(); h.dirty.clear();
  S.setShared("comet.rowlife", 2);
  assert(h.dirty.has(nest), "6: the old rule: every view that read the key marked");
  h.stubShared = null;
  // (A copy closing isn't drawn again: Herdr's remove_copy takes it out of the copies refresh_mods walks before its close.)
  await w.frame(); h.dirty.clear();
  const going = S.closeCopy(w.root);
  S.setShared("comet.rowlife", 5);
  assert(!h.dirty.has(w.root), "6: a closing copy's root isn't marked by a shared change (Herdr v0.1.21 window.rs remove_copy)");
  await going;
  noErrors(w);
  pass("6: the stub's rule: a shared change marks each live copy's root and no nested part; a closing copy's not; the old rule (every reader) only with a reason in words");
}
console.log(`told2c: ${passed} passed`);
