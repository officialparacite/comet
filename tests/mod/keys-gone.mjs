// Part FK's checks (the flow redesign, phase 1): white out of the process hues (contract.md Dec 11 2026: white is the
// beam's colour in tree mode, so no process gets it), and comet's keys gone. ((B2-X) The Inspector on the grid's hold
// while a row's place glides the view went with round 2b's free map.)
// Over the same stub and fake comet-core as verify.mjs (harness.mjs), with its saved pictures:
//   TZ=UTC node tests/mod/keys-gone.mjs
//   COMET_MOD=<a mod folder> ...      another copy of the mod (tests/mod/mutate.py, COMET_SUITE=keys-gone.mjs)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world as hworld, picture, loadMod, text, opv, S, RIFT, riftSpace, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

// ((B2-X) The tree is the only map (round 2): every check runs on it once (M2's boxes run went with boxes mode).)
const world = (o = {}) => hworld(o);

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element"); };
const FAM = picture("families");

// ---- nine hues, no white (look.js HUES): the hues left keep their order; ten processes never get white -------------
{
  const mod = await loadMod(), { HUES, PALETTE, LEAVE_OUT, WHITE } = mod.look, { Hues } = mod.hues;
  assert.deepEqual(HUES.map(([n]) => n), ["violet", "amber", "sky", "pink", "green", "yellow", "cyan", "periwinkle", "lime"], "the hues left, in their order");
  assert(PALETTE.length === 9 && LEAVE_OUT.length === 0 && !PALETTE.includes(WHITE) && !HUES.some(([n, c]) => n === "white" || c.toLowerCase() === WHITE), `nine hues, no white: ${PALETTE}`);
  assert(!PALETTE.includes("#ff6b6b") && !PALETTE.includes("#7d8a83"), "no red (alerts), no gray (outsiders)");
  // Twelve processes, one after another and all at once: none gets white, the first nine each their own hue.
  const h = new Hues(), pic = { procs: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `prog${i}`, at: "src/a.rs", running: true, ended: null })) };
  h.take(pic, 0);
  const got = pic.procs.map(p => p.hue);
  assert(got.every(c => PALETTE.includes(c) && c !== WHITE), `every hue from the nine, none white: ${got}`);
  assert.deepEqual(got.slice(0, 9), PALETTE, "the first nine processes: the nine hues in order");
  // The scene in the monitor: no comet white, its name and tail neither.
  const w = await world({ pics: [FAM] }), m = w.monitor();
  await w.frame();
  assert(m.L.circles.length >= 3 && m.L.circles.every(c => c.color !== WHITE), `no comet white in the scene (${m.L.circles.map(c => c.color)})`);
  noErrors(w);
  pass(`nine hues (look.js HUES), white gone (the beam's colour in tree mode), the rest in their order; ${got.length} processes take none white, the first nine one each; no comet in the scene white`);
}


// ---- (KB1, the owner Dec 10 2026: "remove all the keybinds for comet. We'll set proper keybinds, once I'm happy with the
// ---- design") no key of comet's: every old key does nothing and goes on (to Herdr), a pick or not, in the layout and a
// ---- pane; Esc closes the open menu (the Look menu, the mark's list, "Dock where?", the kind chips'); the search bar and
// ---- a preset's name still type; the hint line names the mouse ways ----
const OLD = ["j", "k", "down", "up", "l", "h", "left", "right", "g", "s", "[", "]", "<", ">", ".", "f", "e", "{", "}", "(", ")", "+", "=", "-", "0",
  "F", "T", "enter", "o", "|", "@", "q", "Q", "W", ",", "!", "i", "A", "M", "x", "$", "space", "backspace", "escape"];
const keyOf = k => { const up = /^[A-Z]$/.test(k); return [up ? `shift-${k.toLowerCase()}` : k, { key: up ? k.toLowerCase() : k, key_char: k.length === 1 ? k : k === "space" ? " " : undefined, modifiers: { shift: up } }]; };
const snap = (w, m) => JSON.stringify({ sel: m.sel, v: m.canvas.v, folder: m.nav.folder, menu: m.menu?.kind ?? null, look: Boolean(m.look), kinds: Boolean(m.filters.menu),
  typing: m.filters.typing, find: m.filters.find, follow: m.canvas.followOn, count: m.filters.count, closed: m.closed,
  ran: w.h.ran.length, ov: w.h.overlays.length, writes: w.h.sharedWrites.length });
{
  let n = 0;
  for (const [form, o] of [["layout", {}], ["pane", { props: { dock: "tok1" }, shared: { "comet.panes": { tok1: { pane: "p50", beside: null, point: RIFT } } } }]]) {
    const w = await world({ pics: [FAM], claim: true, ...o }), m = w.monitor();
    await w.frame(600);
    assert.equal(m.form, form, `(the ${form})`);
    for (const pick of [false, true]) {
      // (The keyboard on the monitor, as a press on it gives it: a pane's otherwise stays with its terminal.)
      S.call(w.root, "event", cx => m.claim(cx));
      await w.frame();
      // ((M2) On the tree map a file row picked as its click picks it (main.js select).)
      if (pick) { const f = m.L.order.find(x => x.kind === "file"); S.call(w.root, "event", cx => m.select(f.id, cx)); await w.frame(); assert(m.sel === f.id, "(a file picked)"); }
      const s0 = snap(w, m);
      for (const k of OLD) {
        const r = await w.key(...keyOf(k));
        await w.frame(50);
        assert.equal(snap(w, m), s0, `${form}${pick ? ", a pick" : ""}: ${k} does nothing`);
        assert(r.focused && !r.stopped, `${form}: ${k} goes on (not taken)`);
        n++;
      }
    }
    noErrors(w);
  }
  pass(`(KB1) no key of comet's: ${OLD.length} old keys (j k l h g s [ ] < > . f e { } ( ) + = - 0 F T ⏎ o | @ q Q W , ! i A, Esc and more) do nothing and go on, in the layout and a pane, with a pick or not (${n} presses)`);
}
{
  const w = await world({ pics: [FAM], claim: true }), m = w.monitor();
  await w.frame(600);
  const esc = async () => { const r = await w.key("escape"); assert(r.stopped, "Esc taken while a menu is open"); };
  // The Look menu: its button opens it; its old keys do nothing (the menu stays); Esc closes it.
  await w.click(await w.viaMore("top-look"));
  assert(m.look, "the Look menu open (its button)");
  const t0 = JSON.stringify(w.h.sharedWrites);
  for (const k of ["j", "down", "enter", "space", "left", "right", "T"]) await w.key(...keyOf(k));
  assert(m.look && JSON.stringify(w.h.sharedWrites) === t0, "its old keys: nothing switched, the menu stays");
  await esc();
  assert(!m.look, "Esc closes the Look menu");
  // The mark's list and "Dock where?": their buttons open them, Esc closes them.
  await w.click(await w.viaMore("top-chip"));
  assert.equal(m.menu?.kind, "mark", "the mark's list open (the chip)");
  const i0 = m.menu.i;
  for (const k of ["j", "down", "k", "enter"]) await w.key(...keyOf(k));
  assert(m.menu?.kind === "mark" && m.menu.i === i0 && w.h.sharedWrites.every(x => x[0] !== "comet.mark" || false), "its old keys: nothing picked, the list stays");
  await esc();
  assert(!m.menu, "Esc closes the mark's list");
  await w.click(await w.viaMore("top-dock"));
  assert.equal(m.menu?.kind, "dock", "Dock where? open (the dock button)");
  await esc();
  assert(!m.menu, "Esc closes Dock where?");
  // The kind chips' menu (no key opens it now): Esc closes it.
  S.call(w.root, "event", cx => m.filters.openMenu(cx));
  await w.frame();
  assert(m.filters.menu, "(the kinds' menu open)");
  await w.key("j"); await w.key("enter");
  assert(m.filters.menu && !m.filters.kinds, "its old keys: no kind picked, the menu stays");
  await esc();
  assert(!m.filters.menu, "Esc closes the kinds' menu");
  noErrors(w);
  pass("(KB1) Esc closes the open menu: the Look menu, the mark's list, Dock where?, the kinds' menu (their old keys do nothing, the menu stays); each opens with the mouse");
}
{
  const w = await world({ pics: [FAM], claim: true }), m = w.monitor();
  await w.frame(600);
  // The search bar: a click and it types (any letter, j and f too); backspace erases; ⏎ or Esc leaves it keeping the search.
  await w.click("top-find");
  assert(m.filters.typing, "a click on the search bar: typing there");
  for (const ch of ["c", "a", "j", "f"]) await w.key(ch, { key_char: ch });
  assert.equal(m.filters.find, "cajf", "the letters typed in it, j and f too");
  // ((FK3) A chord with ⌘, ^ or ⌥ goes on to Herdr, typing nothing.)
  for (const [ks, mods] of [["cmd-v", { platform: true }], ["ctrl-v", { control: true }], ["alt-v", { alt: true }]]) {
    const rc = await w.key(ks, { key: "v", key_char: "v", modifiers: mods });
    assert(!rc.stopped && m.filters.find === "cajf" && m.filters.typing, `${ks} while typing: on to Herdr, nothing typed (${m.filters.find})`);
  }
  await w.key("backspace"); await w.key("backspace");
  assert.equal(m.filters.find, "ca", "backspace erases");
  const r = await w.key("enter");
  assert(r.stopped && !m.filters.typing && m.filters.find === "ca", "⏎ leaves it, the search kept");
  await w.key("escape");
  assert.equal(m.filters.find, "ca", "Esc outside it: nothing (the search stays; the bar's own text is the way to change it)");
  await w.click("top-find");
  await w.key("escape");
  assert(!m.filters.typing && m.filters.find === "ca", "Esc leaves the bar too, the search kept");
  noErrors(w);
  pass("(KB1) the search bar still types (j and f as letters), a chord goes on to Herdr, backspace erases, ⏎ and Esc leave it keeping the search; Esc outside it does nothing");
}
{
  const w = await world({ pics: [FAM], claim: true }), m = w.monitor();
  await w.frame(600);
  // The hint line with the pointer on nothing: the mouse ways, no key.
  const idle = text(w.byId("comet-hint"));
  // ((R2F-b) re-aimed: the tree map scrolls with the wheel and the trackpad only, no drag (the lead's answer in
  // l2-report.md): its ways name the scroll instead. ((M6b) The tree is the only map: no boxes branch.)
  // ((FIXF-2, item 59) re-aimed: the videos' two ways (scroll ↕ the list, hover a row), no click words on this line.)
  assert(/scroll \u2195/.test(idle) && /hover/.test(idle) && !/drag/.test(idle) && !/click/.test(idle), `the mouse ways: ${idle}`);
  for (const k of ["j k", "l h", "[ ]", "+ -", "esc", "\u23ce", "q back", "Q close", "W watch", "@ mark", "f search"]) assert(!idle.includes(k), `no key on it (${k}): ${idle}`);
  // Each button's words: the click, never a key after it.
  const right = () => w.tree().all.filter(n => n !== w.byId("hint-text") && w.ancestors(n).includes(w.byId("comet-hint"))).map(text).find(x => x.startsWith("click")) ?? "";
  for (const id of ["top-look", "top-gear", "top-follow", "top-dock", "top-close", "top-chip", "top-mark", "top-back"]) {
    if (!w.byId(id)) continue;
    await w.moveTo([id]);
    const words = right();
    assert(/^click {2}\S/.test(words) && !/ {2}(F|T|,|\||Q|q|W|@|esc|i)$/.test(words), `${id}: the click alone (${words})`);
  }
  await w.moveTo([]);
  noErrors(w);
  pass("(KB1) the hint line names the mouse ways (the videos' scroll and hover), never a key; each top bar button says its click, no key after it");
}
{
  // The settings window: its old keys do nothing; a preset's name still types.
  const w = await world({ pics: [FAM], claim: true });
  await w.frame(600);
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1);
  assert(spec, "the gear opens comet's settings");
  const win = S.open(w.mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  const draw = async () => { await S.settle(); S.draw(win); return S.tree(win); };
  let t = await draw(); t = await draw();
  const type = async (key, key_char) => { w.fire(t.root, "on_key_down", { key, keystroke: key, key_char, modifiers: {} }); t = await draw(); t = await draw(); };
  const st = () => JSON.stringify({ writes: w.h.sharedWrites.length, ran: w.h.ran.length });
  const s0 = st();
  for (const k of ["down", "j", "right", "l", "enter", "space", "-", "+", "=", "[", "]"]) await type(k, k.length === 1 ? k : undefined);
  assert.equal(st(), s0, "its old keys (j k h l, the arrows, ⏎, Space, - +, [ ]) change nothing");
  // ((FK3) A preset's name still types (Save as preset): letters, backspace erases; a chord types nothing.)
  w.bubble(t.all.find(n => S.idOf(n) === "settings-preset-save"), "on_click", { click_count: 1, modifiers: {} }, t);
  t = await draw(); t = await draw();
  for (const ch of ["A", "b", "j"]) await type(ch, ch);
  await type("backspace");
  w.fire(t.root, "on_key_down", { key: "v", keystroke: "cmd-v", key_char: "v", modifiers: { platform: true } });
  t = await draw(); t = await draw();
  const name = text(t.all.find(n => S.idOf(n) === "settings-preset-name"));
  assert(name.startsWith("Ab") && !name.startsWith("Abj") && !name.includes("v"), `the name typed, the last letter erased, no chord in it (${name})`);
  pass("(KB1) comet's settings window: its old keys (↑↓ j k, ←→ h l, ⏎ Space, - +, [ ] for the presets) change nothing; a preset's name still types, backspace erasing, a chord typing nothing");
}
{
  // ((FK2, FK3) The menus' lit rows with no keys: the Look menu lights no row for the keyboard (as it opens, after a
  // click on a row, after the wheel; no preset outlined for it), only the pointer's hover does; the mark's list keeps
  // its marked row lit (it shows which space is marked), and no other.)
  const API = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api" });
  const w = await world({ spaces: [riftSpace(), API], pics: [FAM], claim: true }), m = w.monitor();
  await w.frame(600);
  const { RAISED, AMBER } = w.mod.look;
  const lit = () => w.tree().all.filter(n => /^look-row:/.test(S.idOf(n) ?? "") && opv(n, "bg") === RAISED).map(n => S.idOf(n));
  const outlined = () => w.tree().all.filter(n => /^look-preset/.test(S.idOf(n) ?? "") && opv(n, "border_color") === AMBER).map(n => S.idOf(n));
  await w.click(await w.viaMore("top-look"));
  assert(m.look && w.byId("look-row:width") && w.byId("look-preset:Default"), "(the Look menu open, its first row and the presets drawn)");
  assert.deepEqual([lit(), outlined()], [[], []], "no row lit for the keyboard as it opens, no preset outlined");
  await w.click("look-row:glow");
  assert.deepEqual([lit(), outlined()], [[], []], "nor after a click on a row");
  w.fire(w.byId("look-menu"), "on_scroll_wheel", { delta: { x: 0, y: -40 } });
  await w.frame();
  assert.deepEqual([lit(), outlined()], [[], []], "nor after the wheel");
  await w.key("escape");
  assert(!m.look, "(closed)");
  await w.click(await w.viaMore("top-chip"));
  const marked = m.menu?.items.findIndex(x => x.marked);
  assert(m.menu?.kind === "mark" && marked >= 0, "(the mark's list open, a space marked)");
  const rows = m.menu.items.map((x, j) => [j, x.kind === "head" ? null : opv(w.byId(`menu-${j}`), "bg") === RAISED]).filter(([, on]) => on !== null);
  assert.deepEqual(rows.filter(([, on]) => on).map(([j]) => j), [marked], `the mark's list: the marked row lit, no other (${JSON.stringify(rows)})`);
  noErrors(w);
  pass("(KB1) the menus' lit rows: the Look menu lights none for the keyboard (opening, after a click, after the wheel; no preset outlined), the mark's list its marked space's row alone");
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed (the tree map)`);
