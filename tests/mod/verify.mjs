// Comet's monitor checks: the mod (mod/mods/comet) over a strict stub of
// Herdr (stub.mjs) and a fake comet-core (fakecore.mjs), fed with saved
// pictures (pictures/: the mockup's scene replayed by comet-core at the
// story's moments, and small hand-made ones) and made ones (pictures.mjs).
// It starts no Herdr, engine or watcher, reads nothing of yours and writes
// only in its own folder in $TMPDIR (removed at the end).
//   TZ=UTC node tests/mod/verify.mjs
//   COMET_MOD=<a mod folder> ...      another copy of the mod (tests/mod/mutate.py)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { world, picture, text, op, opv, has, S, MOD, REPO, RIFT, riftSpace } from "./harness.mjs";
import { big, deep } from "./pictures.mjs";
import { ENGINE_WORDS } from "./fakecore.mjs";

let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
// A next call as the monitor makes it: --after when it has a picture, its wait (20 s), each folder to unfold.
const nx = (space, after, ...unfold) => ["next", "--space", space, ...(after == null ? [] : ["--after", String(after)]), "--wait", "20", ...unfold.flatMap(p => ["--unfold", p])];
// 2,341: digits in threes (the stub, as Herdr's QuickJS, has no Intl).
const commas = n => { const s = String(n); let out = ""; for (let i = 0; i < s.length; i++) out += (i && (s.length - i) % 3 === 0 ? "," : "") + s[i]; return out; };
const U = 1.25;
const at = n => ({ x: opv(n, "left"), y: opv(n, "top"), w: opv(n, "w") ?? opv(n, "size"), h: opv(n, "h") ?? opv(n, "size") });
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core");
  assert.deepEqual(w.h.tooltips ?? [], [], "no tooltips anywhere: the hint line says it"); };
// Every part with a hover light or a hover handler has an id (Herdr redraws a hover at once only there).
function plainHovers(t) {
  return t.all.filter(n => (n.ops.some(o => o[0] === "hover") || n.handlers.on_hover) && !S.idOf(n)).map(n => n.kind);
}

// ---- files: the layout, mod.json, the icons ---------------------------------
{
  const L = JSON.parse(readFileSync(join(REPO, "mod/layouts/comet.json"), "utf8"));
  assert.deepEqual([L.type, L.titlebar, L.traffic_lights, L.theme, L.font, L.ui_font], ["column", "none", [18, 18], "ram", "JetBrains Mono", "JetBrains Mono"]);
  assert.equal(L.children.length, 1, "one block for the whole window");
  const b = L.children[0];
  assert.deepEqual([b.type, b.content, b.size, b.window_drag], ["block", { mod: "comet" }, { weight: 1 }, true]);
  assert(existsSync(join(REPO, "mod", L.preview)), "its preview picture is there");
  const M = JSON.parse(readFileSync(join(MOD, "mod.json"), "utf8"));
  assert.equal(M.place, "none", "never docked by itself: only where the layout puts it");
  assert.deepEqual(M.palette, [{ title: "Space monitor", command: "layout.switch", args: { name: "comet" }, words: "monitor files processes" }],
    "the palette entry is the contract's");
  pass("files: layouts/comet.json is one window_drag block running comet (room for the window buttons, RAM's theme and font), mod.json has the contract's palette entry");
}

// ---- the scene, 80 ms after cat read the fake key ---------------------------
const CAT = picture("scene-cat-read");
{
  const w = await world({ pics: [CAT] });
  const t = await w.frame();
  noErrors(w);
  assert.deepEqual(plainHovers(t), [], "every hovered part has an id");
  const m = w.monitor(), L = m.L;
  assert(m.state === "ok" && L, "the monitor asked comet-core (by its full path) and drew its picture");
  assert.deepEqual(w.core.calls.filter(c => c[0] === "next").slice(0, 2), [nx(RIFT), nx(RIFT, CAT.seq)],
    "it asked for the current picture, then for one newer than it");
  // Boxes in name order inside each folder, and all of one size.
  const files = L.boxes;
  assert(files.length >= 20);
  for (const b of files) assert.deepEqual([b.w, b.h], [138 * U, 76 * U], `${b.path}: every file box has one size`);
  const byDir = new Map();
  for (const b of files) { const d = b.path.includes("/") ? b.path.slice(0, b.path.lastIndexOf("/")) : ""; (byDir.get(d) ?? byDir.set(d, []).get(d)).push(b); }
  for (const [d, list] of byDir) {
    const read = [...list].sort((a, b) => a.y - b.y || a.x - b.x).map(b => b.path);
    const named = [...list].map(b => b.path).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()) || (a < b ? -1 : 1));
    assert.deepEqual(read, named, `the boxes in ${d || "the project's own folder"} read in name order`);
  }
  // The project's own files sit in a row at the frame's bottom, below every folder's box.
  const own = byDir.get(""), lowestCard = Math.max(...L.cards.map(c => c.y + c.h));
  assert(own.every(b => b.y > lowestCard), "the project's own files are below its folders");
  assert(own.every(b => b.y + b.h <= L.frame.y + L.frame.h), "inside the frame");
  // Each file box drawn where the layout put it.
  for (const b of files) { const n = w.byId(b.id, t); assert(n, `${b.id} drawn`); assert.deepEqual([opv(n, "left"), opv(n, "top"), opv(n, "w"), opv(n, "h")], [b.x, b.y, b.w, b.h]); }
  pass("the scene: file boxes of one size, in name order inside their folder's box; the project's own files in a row at the frame's bottom");

  // Colors: read teal, written amber, new green, untouched dark; brighter when recent.
  const { mix } = w.mod.look;
  const body = b => w.byId(b.id, t);
  const shade = (b, c) => [mix("#16241c", c, 0.05 + 0.17 * b.s), mix("#16241c", c, 0.22 + 0.78 * b.s)];
  const err = L.boxes.find(b => b.path === "src/err.rs"), diff = L.boxes.find(b => b.path === "src/diff.rs");
  assert.equal(err.did, "write");
  assert.deepEqual([opv(body(err), "bg"), opv(body(err), "border_color")], shade(err, "#ffb547"), "written: amber");
  assert.deepEqual([opv(body(diff), "bg"), opv(body(diff), "border_color")], shade(diff, "#6fe3d3"), "read: teal");
  const made = CAT.files.find(f => f.did === "new" && !f.folder), madeBox = L.boxes.find(b => b.path === made.path);
  assert.deepEqual([opv(body(madeBox), "bg"), opv(body(madeBox), "border_color")], shade(madeBox, "#7ee2a0"), "new: green");
  // A deleted file's box stays a while, its name crossed out (DESIGN.md §13.3).
  const goneName = t.all.find(n => text(n) === made.path.split("/").pop() && has(n, "line_through"));
  assert(made.gone && goneName, "a deleted file's name is crossed out");
  await w.hover(madeBox.id);
  assert(text(w.byId("hint-text")).includes("deleted") && !text(w.byId("comet-hint")).includes("double-click"), "and no double-click opens it");
  await w.hover(madeBox.id, false);
  const untouched = CAT.files.find(f => !f.folder && !f.did);
  if (untouched) { const n = w.byId(`file:${untouched.path}`, t); assert.deepEqual([opv(n, "bg"), opv(n, "border_color")], ["#16241c", "#22352a"], "untouched: dark"); }
  // Brightness: full at a touch, fading over 30 s to a resting tint (15%).
  const touched = L.boxes.filter(b => b.did).sort((a, b) => b.entry.last - a.entry.last);
  for (const b of touched) assert(near(b.s, Math.max(0.15, 0.15 + 0.85 * (1 - (CAT.at - b.entry.last) / 30000)), 1e-9), `${b.path}: its brightness from how long ago`);
  assert(touched[0].s > touched.at(-1).s, "the newest touch is the brightest");
  const hot = L.boxes.find(b => b.hot);
  if (hot) assert(t.all.some(n => near(opv(n, "left"), hot.x - 2 * U) && near(opv(n, "top"), hot.y - 2 * U)), "a box touched in the last second glows");
  pass("the scene: colors say what was done (amber written, teal read, green new, dark untouched), brightness how recently");

  // The meter: the busiest file's bar is full, every other one shorter, on a log scale.
  const scored = L.boxes.filter(b => b.entry.score > 0);
  const top = scored.reduce((a, b) => b.entry.score > a.entry.score ? b : a);
  assert.equal(top.bar, 1, "the busiest file in the project gets a full bar");
  for (const b of scored) assert(near(b.bar, Math.log1p(b.entry.score) / Math.log1p(top.entry.score), 1e-9), `${b.path}'s bar is log(1+score)/log(1+top)`);
  const outTop = L.oboxes.reduce((a, b) => (b.entry.score ?? 0) > (a.entry.score ?? 0) ? b : a);
  assert.equal(outTop.bar, 1, "outside boxes are compared among themselves");
  for (const b of L.oboxes.filter(x => x.entry.score > 0)) assert(near(b.bar, Math.log1p(b.entry.score) / Math.log1p(outTop.entry.score), 1e-9), `${b.path}: against the busiest outside box`);
  pass("the scene: meters grow with how often (log scale), the busiest file full; outside boxes compared among themselves");

  // Folded folders: a field of dots (dashed rows in one path), lit cells as small boxes, a count badge, a chevron.
  const target = L.cards.find(c => c.path === "target");
  assert.equal(target.kind, "folded");
  const field = L.fields.find(f => f.path === "target");
  assert.equal(field.dots, target.entry.cells.length > 0 ? Math.min(target.entry.cells.length, Math.floor(field.w / (12 * U)) * Math.floor(field.h / (12 * U))) : 0);
  const dashed = t.all.filter(n => n.kind === "path" && opv(n, "path").dash && opv(n, "path").w === 5.6 * U);
  assert(dashed.length >= 2, "a dashed path for each folded field");
  const tp = dashed.map(n => opv(n, "path")).find(p => p.calls.length === 2 * field.runs.length);
  assert(tp, "the field's rows are one path: a move and a line a row");
  assert.equal(field.lit.length, target.entry.cells.filter(v => v > 0).length, "every lit cell is a small box");
  const badge = t.all.find(n => text(n) === commas(target.count));
  assert(badge, "a badge with the count");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/chevron.svg" && near(opv(n, "left"), target.x + 14 * U)), "a › before the name");
  pass("the scene: folded folders (target, .git) as a dot field: dashed rows in one paint_path, lit cells as small boxes, a count badge, a › before the name");

  // Outside: a dashed band under the frame, its title, the crossed-out eye with the hidden reads, the sensitive file red with a glow.
  const band = w.byId("band", t);
  assert(has(band, "border_dashed"), "the outside band is dashed");
  assert(opv(band, "top") > L.frame.y + L.frame.h, "under the frame");
  assert(text(band).startsWith("outside") && text(band).includes(commas(CAT.hidden_reads)), "outside, and how many library reads aren't drawn");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/eye-off.svg" && w.ancestors(n, t).includes(band)), "the crossed-out eye, in the band");
  assert(!t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/eye-off.svg" && !w.ancestors(n, t).includes(band)), "and only there: it means the reads it doesn't draw");
  const key = L.oboxes.find(b => b.sensitive);
  assert.equal(L.oboxes[0], key, "a sensitive file comes first");
  const keyEl = w.byId(key.id, t);
  assert.deepEqual([opv(keyEl, "bg"), opv(keyEl, "border_color")], ["#1a0e0e", "#ff6b6b"], "a sensitive file is red");
  assert(t.all.some(n => near(opv(n, "left"), key.x - 5 * U) && near(opv(n, "top"), key.y - 5 * U) && String(opv(n, "bg")).startsWith("#ff6b6b")), "with a glow");
  const group = L.oboxes.find(b => b.count > 1);
  if (group) assert(t.all.some(n => text(n) === commas(group.count) && near(opv(n, "left"), group.x + 14 * U)), "a group's count badge");
  pass("the scene: the dashed outside band under the frame (its eye counts hidden reads), sensitive files first, red, glowing");

  // Circles: at the bottom right of their last file; glowing while running, dim after; count bubbles; families' colors.
  const anchor = b => b.kind === "folded" ? null : { x: b.x + b.w - 28 * U, y: b.y + b.h - 26 * U };
  const kiro = L.circles.find(c => c.pr.name === "kiro");
  assert.deepEqual([kiro.x, kiro.y], [anchor(err).x, anchor(err).y], "kiro sits at the bottom right of err.rs, the file it touched last");
  assert.equal(kiro.color, "#b48cff", "Kiro's family is violet");
  const nvim = L.circles.find(c => c.pr.name === "nvim");
  assert.equal(nvim.color, "#e8efe9", "the owner's own terminal is white");
  for (const c of L.circles) {
    const el = w.byId(c.id, t);
    assert(el, `${c.pr.name}: a circle element keyed by its process's id`);
    assert.deepEqual([opv(el, "left"), opv(el, "top")], [c.x - 40 * U, c.y - 40 * U]);
    const springs = el.ops.filter(o => o[0] === "spring").map(o => o[1]).sort();
    assert.deepEqual(springs, ["left", "top"], "it moves by springs on left and top");
    assert(el.ops.find(o => o[0] === "spring")[2].damping === 1, "no overshoot");
    const core = w.byId(`core:${c.id}`, t);
    assert.equal(opv(core, "opacity"), c.running ? 1 : 0.4, `${c.pr.name}: ${c.running ? "bright while it runs" : "dim once it has ended"}`);
  }
  const counted = L.circles.find(c => c.count > 1);
  assert(counted, "the scene has a circle that stands for several processes");
  assert(text(w.byId(counted.id, t)).includes(String(counted.count)), "with a count bubble");
  const cat = L.circles.find(c => c.pr.name === "cat");
  assert(cat.alert && !cat.running, "cat read the key: an alert, and it has ended");
  pass("the scene: circles at the bottom right of their last file, keyed by their ids with springs, bright while running and dim after, count bubbles, Kiro violet and the owner white");

  // Trails: a dashed path per step (square dots), growing and brightening toward the circle; round dots on the files passed and beside the circle.
  const tr = L.trails.find(x => x.steps.length >= 2);
  assert(tr, "a trail of several steps");
  const paths = t.all.filter(n => n.kind === "path" && opv(n, "path").dash && opv(n, "path").calls.some(c => c[0] === "curve_to"));
  assert(paths.length >= L.trails.reduce((a, x) => a + x.steps.length, 0), "a path for each step of each trail");
  for (let i = 1; i < tr.steps.length; i++) assert(tr.steps[i].d > tr.steps[i - 1].d, "bigger toward the circle");
  for (let i = 1; i < tr.steps.length; i++) assert(tr.steps[i].o >= tr.steps[i - 1].o * 0.999 || tr.steps[i].o > 0.5, "brighter toward the circle");
  for (const s of tr.steps) assert(near(s.d + s.gap, 10 * U, 1e-9), "a dot every 10 px");
  assert(tr.crumbs.length >= 1, "a round dot on each file it passed");
  const withHead = L.circles.find(c => c.head.length);
  assert(withHead, "a circle with round dots just behind it");
  const headEl = w.byId(withHead.id, t);
  assert(headEl.kidsResolved.some(k => k?.ops?.some(o => o[0] === "rounded_full")), "they're round, and move with the circle (its children)");
  pass("the scene: trails as a dashed path per step (square-ended), dots growing toward the circle every 10 px, round dots beside the circle and on each file passed");
}

// ---- the hint line: what the pointer is on, in words, and what a click does --
const FAM = picture("families");
const famSpace = riftSpace();
{
  const w = await world({ pics: [FAM], claim: false });
  let t = await w.frame();
  noErrors(w);
  const hintText = () => text(w.byId("comet-hint"));
  // Nothing under the pointer: the keys.
  for (const k of ["j k", "[ ]", "l h", "w", "o", "esc"]) assert(hintText().includes(k), `the hint line lists ${k}`);
  // The mockup's own example.
  const key4 = w.monitor().L.oboxes.find(b => b.sensitive);
  assert(!key4.hot && t.all.some(n => near(opv(n, "left"), key4.x - 5 * U) && String(opv(n, "bg")).startsWith("#ff6b6b")), "a sensitive file glows red even seconds later");
  await w.hover("out:~/.ssh/id_ed25519");
  assert.equal(text(w.byId("hint-text")), "~/.ssh/id_ed25519 · read 4 s ago by cat (pid 5120), which kiro ran · sensitive: reading or writing it is an alert · outside rift");
  assert(hintText().endsWith("click  show in Inspector"), "and on the right what a click does");
  await w.hover("out:~/.ssh/id_ed25519", false);
  assert(hintText().includes("j k"), "the pointer gone: the keys again");
  // A file inside a folder: the folder's hint under it stays for when the pointer leaves the file.
  await w.hover("dir:src");
  assert(text(w.byId("hint-text")).startsWith("src/ · 4 files"), text(w.byId("hint-text")));
  await w.hover("file:src/a.rs");
  assert.equal(text(w.byId("hint-text")), "src/a.rs · read just now by claude (pid 6001), in claude's terminal · 14 touches");
  assert(hintText().includes("double-click  open in $EDITOR"), "a file's double-click opens it");
  await w.hover("file:src/a.rs", false);
  assert(text(w.byId("hint-text")).startsWith("src/ · 4 files"), "back to the folder it's in");
  await w.hover("dir:src", false);
  // A circle, a folded folder, an outside group, an untouched file.
  const cargo = FAM.procs.find(p => p.name === "cargo");
  await w.hover(`core:${cargo.id}`);
  assert.equal(text(w.byId("hint-text")), "cargo (pid 4710), which kiro ran · running 0:12 · on target");
  await w.hover(`core:${cargo.id}`, false);
  await w.hover("dir:target");
  assert.equal(text(w.byId("hint-text")), "target/ · 2,341 files, folded · written just now by cargo (pid 4710), which kiro ran · 2,341 touches");
  await w.hover("dir:target", false);
  await w.hover("out:$TMPDIR/rustdoctest");
  assert(text(w.byId("hint-text")).startsWith("$TMPDIR/rustdoctest · 86 files in it · written 12 s ago by cargo"), text(w.byId("hint-text")));
  await w.hover("out:$TMPDIR/rustdoctest", false);
  await w.hover("file:src/d.rs");
  assert.equal(text(w.byId("hint-text")), "src/d.rs · not touched while watched");
  await w.hover("file:src/d.rs", false);
  const spot = FAM.procs.find(p => p.name === "mdworker");
  await w.hover(`core:${spot.id}`);
  assert(text(w.byId("hint-text")).startsWith("mdworker (pid 7000), from outside rift"), "a process from outside the space says so");
  await w.hover(`core:${spot.id}`, false);
  // The top bar's parts.
  const top = async (id, want, right) => { await w.hover(id); const s = text(w.byId("hint-text")); assert(want.test(s), `${id}: ${s}`); if (right) assert(hintText().endsWith(right), `${id}: ${hintText()}`); await w.hover(id, false); };
  await top("top-alerts", /^1 alert since you last looked: cat \(pid 5120\), which kiro ran touched ~\/\.ssh\/id_ed25519$/, "show the newest  a");
  await top("top-missed", /^missed 120: the watcher dropped that many events because comet-core fell behind/);
  await top("top-mark", /^Watched all the time: off · rift is watched only while this monitor is open$/, "turn it on  w");
  await top("top-gear", /^comet's settings/, "open  o");
  await top("top-back", /^Back to RAM$/, "go back  ^b M");
  await top("band", /^Outside rift: files outside the project · 14,920 reads of the system's own files aren't drawn$/);
  // Families: other agents in the order their terminals appeared (claude, the first after Kiro), a process from outside the space gray, without a trail.
  const L2 = w.monitor().L, col = name => L2.circles.find(c => c.pr.name === name);
  assert.equal(col("claude").color, "#6ec1ff", "another agent's family: the first of the other colors");
  assert.equal(col("mdworker").color, "#7d8a83", "from outside the space: gray");
  assert(!L2.trails.some(x => x.id === col("mdworker").id), "and without a trail");
  const ring = w.byId(`core:${col("mdworker").id}`);
  assert.deepEqual([opv(ring, "bg"), opv(ring, "border_color")], ["#0a100d", "#7d8a83"], "marked as outside: a hollow ring");
  // A circle's tag over a box: whatever order GPUI reports the two in, the deeper part speaks.
  const kiro = FAM.procs.find(p => p.name === "kiro");
  await w.hover(`tag:${kiro.id}`);
  await w.hover("file:src/b.rs");
  assert(text(w.byId("hint-text")).startsWith("kiro (pid"), `the tag over the box: the circle's words (${text(w.byId("hint-text"))})`);
  await w.hover(`tag:${kiro.id}`, false);
  assert(text(w.byId("hint-text")).startsWith("src/b.rs"), "off the tag: the box's");
  await w.hover("file:src/b.rs", false);
  // A double-click said only where it does something: a file opens, a folder folds.
  for (const [id, dbl] of [["file:src/a.rs", "open in $EDITOR"], ["out:~/.gitconfig", "open in $EDITOR"], ["out:~/.ssh/id_ed25519", null],
    ["out:$TMPDIR/rustdoctest", null], ["dir:src", "fold"], ["dir:target", null], [`core:${kiro.id}`, null]]) {
    await w.hover(id);
    assert(dbl ? hintText().includes(`double-click  ${dbl}`) : !hintText().includes("double-click"), `${id}: ${hintText()}`);
    await w.hover(id, false);
  }
  // A message (what a key or a click just did) shows over the words of the part under the pointer;
  // it stays when the pointer leaves for nothing, until it moves onto another part, or 6 s pass.
  const fold = "h folds a folder: pick one of the project's folders or files (j k)";
  await w.hover("out:~/.gitconfig");
  await w.click("out:~/.gitconfig");
  await w.key("h");
  assert.equal(text(w.byId("hint-text")), fold, "h on an outside file says what h folds, over the file's own words");
  await w.hover("out:~/.gitconfig", false);
  assert.equal(text(w.byId("hint-text")), fold, "the pointer gone to nothing: the message stays");
  await w.hover("file:src/a.rs");
  assert(text(w.byId("hint-text")).startsWith("src/a.rs"), "the pointer on another part: its words");
  await w.hover("file:src/a.rs", false);
  await w.key("h");
  assert.equal(text(w.byId("hint-text")), fold);
  await w.frame(6100);
  assert(hintText().includes("j k"), "6 s on: the keys again");
  // A picture without the picked part, the pointer on it: the pick goes, and its words.
  const m = w.monitor();
  await w.click("file:src/d.rs");
  await w.hover("file:src/d.rs");
  assert(text(w.byId("comet-inspector")).startsWith("d.rs"));
  const less = JSON.parse(JSON.stringify(FAM));
  less.seq = m.seq + 1;
  less.files = less.files.filter(f => f.path !== "src/d.rs");
  w.core.push(less);
  await w.frame();
  assert.equal(m.sel, null, "the pick gone with its box");
  assert(text(w.byId("comet-inspector")).startsWith("rift") && hintText().includes("j k"), "the Inspector shows the space, the hint line the keys");
  noErrors(w);
  pass("the hint line: what's under the pointer in words (the mockup's \"~/.ssh/id_ed25519 · read 4 s ago by cat (pid 5120), which kiro ran · outside rift\"), what a click does on the right; the keys when it's on nothing; a part's hint under a deeper one comes back");
}

// ---- what's under the pointer, in GPUI's order (the PC's S3: the alert count not found by the pointer) ----
// GPUI (Herdr v0.1.21's vendored div.rs 3257-3300) tells an element with an on_hover that the pointer left it
// when the pointer moves, or at a paint where it's still drawn; an element that isn't drawn any more tells
// nothing, ever. So the monitor's list of parts under the pointer must drop a part that isn't drawn any more
// itself: a box or circle gone, a circle's name tag no longer drawn (a crowded box draws tags only for the
// running ones, and for the picked one), the alert count gone. Left there, a tag (the deepest part) speaks
// over everything after it: the alert count can't be found by the pointer (w.moveTo: GPUI's rules).
{
  const GIT = FAM.procs.find(p => p.name === "git").id, NVIM = FAM.procs.find(p => p.name === "nvim").id;
  const pic = (seq, nvimAt) => { const P = JSON.parse(JSON.stringify(FAM)); P.seq = seq;
    for (const pr of P.procs) { if (pr.id === GIT) pr.at = "src/b.rs"; if (pr.id === NVIM) pr.at = nvimAt; } return P; };
  // src/b.rs holds kiro and git (ended 1.9 s ago): both carry their name tags. Then nvim comes to it: three
  // circles, and git (ended) loses its tag.
  const P1 = pic(FAM.seq, "src/c.rs"), P2 = pic(FAM.seq + 1, "src/b.rs");
  const hintText = w => text(w.byId("hint-text"));
  {
    // The PC's reading as written (a box still in the layout, the picture changed under the pointer): GPUI
    // tells that box it was left at the next paint, since it's still drawn. Not stuck.
    const w = await world({ pics: [P1], claim: false });
    await w.moveTo(["file:src/b.rs", "dir:src"]);
    assert(hintText(w).startsWith("src/b.rs"), hintText(w));
    const P3 = JSON.parse(JSON.stringify(P1));
    P3.seq += 2;
    P3.files.splice(P3.files.findIndex(f => f.path === "src/b.rs"), 0, { path: "src/aa.rs" });
    w.core.push(P3);
    await w.frame();
    assert(w.byId("file:src/b.rs"), "(b.rs still drawn, a place on: aa.rs is under the pointer now)");
    await w.moveTo(["file:src/aa.rs", "dir:src"]);
    assert(hintText(w).startsWith("src/aa.rs"), hintText(w));
    await w.moveTo(["top-alerts"]);
    assert.equal(w.monitor().topHover()?.el, "top-alerts");
    assert(hintText(w).startsWith("1 alert since you last looked"), hintText(w));
    noErrors(w);
  }
  {
    // A tag the next picture doesn't draw, under the pointer: no exit from GPUI; the pointer then on the
    // alert count finds it.
    const w = await world({ pics: [P1], claim: false });
    assert(w.byId(`tag:${GIT}`), "(git's tag drawn)");
    await w.moveTo([`tag:${GIT}`, "file:src/b.rs", "dir:src"]);
    assert(hintText(w).startsWith("git (pid"), hintText(w));
    w.core.push(P2);
    await w.frame();
    assert(!w.byId(`tag:${GIT}`) && w.byId(`core:${GIT}`), "(three circles on b.rs: git, ended, has no tag)");
    await w.moveTo(["file:src/b.rs", "dir:src"]);
    assert(hintText(w).startsWith("src/b.rs"), `the tag gone from under the pointer: the box's words (${hintText(w)})`);
    await w.moveTo(["top-alerts"]);
    assert.equal(w.monitor().topHover()?.el, "top-alerts", `the alert count found by the pointer (${w.monitor().hovers.map(h => h.el)})`);
    assert(hintText(w).startsWith("1 alert since you last looked"), hintText(w));
    noErrors(w);
  }
  {
    // The picked circle's tag (drawn for a tagless circle while it's picked), gone on a key under the pointer.
    const w = await world({ pics: [P2], claim: true });
    await w.moveTo([`core:${GIT}`, "file:src/b.rs", "dir:src"]);
    await w.click(`core:${GIT}`);
    assert(w.byId(`tag:${GIT}`), "(picked: its tag drawn)");
    await w.moveTo([`tag:${GIT}`, "file:src/b.rs", "dir:src"]);
    assert(hintText(w).startsWith("git (pid"), hintText(w));
    // (A picture meanwhile: still picked, its tag still drawn and under the pointer: its words stay.)
    w.core.push({ ...JSON.parse(JSON.stringify(P2)), seq: P2.seq + 1 });
    await w.frame();
    assert(w.byId(`tag:${GIT}`) && hintText(w).startsWith("git (pid"), `the picked circle's tag still speaks: ${hintText(w)}`);
    await w.key("escape");
    assert(!w.byId(`tag:${GIT}`), "(Esc: not picked, no tag)");
    // (After a key GPUI reads nothing as hovered at the next paint: the parts still drawn are told; the tag isn't.)
    await w.moveTo([]);
    await w.moveTo(["top-alerts"]);
    assert.equal(w.monitor().topHover()?.el, "top-alerts", `the alert count found by the pointer (${w.monitor().hovers.map(h => h.el)})`);
    assert(hintText(w).startsWith("1 alert since you last looked"), hintText(w));
    noErrors(w);
  }
  {
    // The alert count gone under the pointer (a picture with nothing unseen): the keys, not "0 alerts".
    const w = await world({ pics: [P1], claim: false });
    await w.moveTo(["top-alerts"]);
    assert(hintText(w).startsWith("1 alert since you last looked"));
    // (A picture still with an alert: the count still drawn under the pointer, its words stay.)
    w.core.push({ ...JSON.parse(JSON.stringify(P1)), seq: P1.seq + 4 });
    await w.frame();
    assert(hintText(w).startsWith("1 alert since you last looked"), `the alert count still under the pointer speaks: ${text(w.byId("comet-hint"))}`);
    w.core.push({ ...JSON.parse(JSON.stringify(P1)), seq: P1.seq + 5, unseen: 0 });
    await w.frame();
    assert(!w.byId("top-alerts"), "(no alert count)");
    await w.moveTo([]);
    assert(text(w.byId("comet-hint")).includes("j k"), `the keys again: ${text(w.byId("comet-hint"))}`);
    noErrors(w);
  }
  pass("what's under the pointer, in GPUI's order: a part still drawn is told it was left (a box moved under a still pointer); one no longer drawn never is, so the monitor drops it itself (a crowded box's tag the next picture doesn't draw, the picked circle's tag gone on Esc, the alert count gone): the pointer then finds the alert count, or the keys show");
}

{
  // A sensitive file in the project (a .env, touched: an alert) is red and glows, as one outside does.
  const cat = FAM.procs.find(p => p.name === "cat");
  const ENV = JSON.parse(JSON.stringify(FAM));
  ENV.files.splice(ENV.files.findIndex(f => f.path === "src/a.rs"), 0, { path: "src/.env", did: "read", last: FAM.at - 5000, score: 1, who: [[cat.id, "read", 1, FAM.at - 5000]] });
  ENV.alerts.push({ path: "src/.env", proc: cat.id, at: FAM.at - 5000 });
  const w = await world({ pics: [ENV], claim: false });
  const t = await w.frame(), b = w.monitor().L.boxes.find(x => x.path === "src/.env"), el = w.byId("file:src/.env", t);
  assert(b.sensitive && !b.hot, "the engine marks only outside files: an alert marks it");
  assert.deepEqual([opv(el, "bg"), opv(el, "border_color")], ["#1a0e0e", "#ff6b6b"], "red");
  assert(t.all.some(n => near(opv(n, "left"), b.x - 5 * U) && near(opv(n, "top"), b.y - 5 * U) && String(opv(n, "bg")).startsWith("#ff6b6b")), "glowing seconds after the touch");
  await w.hover("file:src/.env");
  assert(text(w.byId("hint-text")).includes("sensitive: reading or writing it is an alert"), text(w.byId("hint-text")));
  assert(!text(w.byId("comet-hint")).includes("double-click"), "no double-click opens it");
  noErrors(w);
}
{
  // Project files can be sensitive in a picture too (contract.md: a .env in the project, marked by the engine):
  // red and glowing like outside ones, untouched and with no alert; said so; Enter doesn't open it.
  const P = JSON.parse(JSON.stringify(FAM));
  P.files.splice(P.files.findIndex(f => f.path === "src/a.rs"), 0, { path: "src/.env", sensitive: true });
  assert(!P.alerts.some(a => a.path === "src/.env"));
  const w = await world({ pics: [P], claim: false });
  const t = await w.frame(), b = w.monitor().L.boxes.find(x => x.path === "src/.env"), el = w.byId("file:src/.env", t);
  assert(b.sensitive && !b.did && !b.hot, "sensitive as the engine marks it");
  assert.deepEqual([opv(el, "bg"), opv(el, "border_color")], ["#1a0e0e", "#ff6b6b"], "red");
  assert(t.all.some(n => near(opv(n, "left"), b.x - 5 * U) && near(opv(n, "top"), b.y - 5 * U) && String(opv(n, "bg")).startsWith("#ff6b6b")), "with a glow");
  assert(t.all.some(n => text(n) === ".env" && opv(n, "text_color") === "#ffd6d6"), "its name in the sensitive color");
  await w.hover("file:src/.env");
  assert.equal(text(w.byId("hint-text")), "src/.env · not touched while watched · sensitive: reading or writing it is an alert");
  assert(!text(w.byId("comet-hint")).includes("double-click"), "no double-click opens it");
  await w.click("file:src/.env");
  w.h.ran.length = 0;
  await w.key("enter");
  assert(!w.h.ran.some(x => x.name === "tab.new") && text(w.byId("hint-text")).includes("sensitive file: comet doesn't open it"), "Enter refuses it");
  await w.click("file:src/.env", 2);
  assert(!w.h.ran.some(x => x.name === "tab.new"), "and so does a double-click");
  noErrors(w);
}
{
  // An ended process stays on the map 5 s, dim, then leaves with its trail; the Inspector's list keeps it.
  const w = await world({ pics: [FAM], claim: false });
  const m = w.monitor(), cat = FAM.procs.find(p => p.name === "cat"), git = FAM.procs.find(p => p.name === "git");
  assert(m.L.circles.some(c => c.id === cat.id) && w.byId(cat.id), "cat ended 3.9 s ago: on the map");
  assert.equal(opv(w.byId(`core:${cat.id}`), "opacity"), 0.4, "dim");
  assert(m.L.trails.some(x => x.id === cat.id), "with its trail");
  await w.hover(`core:${cat.id}`);
  assert(text(w.byId("hint-text")).startsWith("cat (pid 5120)"));
  await w.frame(2100);
  assert(text(w.byId("comet-hint")).includes("j k"), "its words go with it (the pointer was on it)");
  assert(!m.L.circles.some(c => c.id === cat.id) && !w.byId(cat.id), "5 s after it ended it's gone from the map");
  assert(!m.L.trails.some(x => x.id === cat.id), "and its trail");
  assert(m.L.circles.some(c => c.id === git.id), "git, which ended 2 s after it, not yet");
  await w.frame(2100);
  assert(!m.L.circles.some(c => c.id === git.id), "then git");
  assert(w.byId(`insp-proc:${cat.id}`), "the Inspector still lists cat");
  await w.click(`insp-proc:${cat.id}`);
  assert(text(w.byId("comet-inspector")).startsWith("cat"), "and shows it on a click");
  noErrors(w);
  pass("the review's map fixes: a sensitive file in the project (by an alert, or as the engine marks it) red and glowing, never opened; an ended process leaves the map 5 s after it ended (the Inspector keeps it); the deeper of two parts under the pointer speaks; a double-click said only where it does something; a message stays over the hint until the pointer moves onto another part");
}

// ---- the Inspector -----------------------------------------------------------
{
  const w = await world({ pics: [FAM], claim: false });
  let t = await w.frame();
  const insp = () => w.byId("comet-inspector");
  // Nothing picked: the space's processes, running first, each a click away.
  assert(text(insp()).startsWith("rift"), "nothing picked: the space");
  const listed = w.ids(x => x.startsWith("insp-proc:"));
  assert(listed.length >= 6, "its processes listed");
  const cargo = FAM.procs.find(p => p.name === "cargo");
  t = await w.click(`core:${cargo.id}`);
  const s = text(insp());
  assert(s.startsWith("cargo0:12"), `the name and how long it has run: ${s.slice(0, 30)}`);
  assert(text(w.byId("insp-command")).startsWith("$ cargo test"), "the command");
  for (const [k, v] of [["pid", "4710"], ["parent", "kirobash"], ["tab", "rifttab 1"], ["started", new Date(cargo.started).toISOString().slice(11, 19)]])
    assert(s.includes(k + v), `${k}: ${v}`);
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/chevron.svg" && w.ancestors(n, t).includes(insp())), "the parent chain drawn with a › between");
  assert(s.includes("1,530read") && s.includes("1,204") && s.includes("2,427written") && s.includes("86"), "files read and written, with how many outside (↗)");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/out.svg"), "the ↗ drawn");
  const bars = w.byId("insp-bars", t);
  const up = bars.kidsResolved.filter(k => opv(k, "bg") === "#6fe3d3"), down = bars.kidsResolved.filter(k => opv(k, "bg") === "#ffb547");
  assert(up.length === cargo.last30.read.filter(v => v > 0).length && down.length === cargo.last30.written.filter(v => v > 0).length, "the last 30 s: reads up in teal, writes down in amber");
  assert(s.includes("children") && s.includes("rustc ×12") && s.includes("running"), "its children, with the count");
  assert(s.includes("files") && s.includes("target/2,341") && s.includes("~/.cargo/registry1,204") && s.includes("$TMPDIR/rustdoctest86"), "its files with counts");
  assert(s.includes("now") && s.includes("1 s") && s.includes("12 s"), "and how long ago");
  assert(w.byId(`insp-file:~/.cargo/registry`, t), "each file a row with an id");
  // A click on a child row shows that child.
  const rustc = FAM.procs.find(p => p.name === "rustc");
  await w.hover(`insp-child:${rustc.id}`);
  assert(text(w.byId("hint-text")).startsWith("rustc (pid"), "a child row's words");
  await w.click(`insp-child:${rustc.id}`);
  assert(text(insp()).startsWith("rustc ×12"), "a child row shows the child");
  assert(!w.byId(`insp-child:${rustc.id}`) && text(w.byId("comet-hint")).includes("j k"), "the row went away under the pointer: its words too");
  // A file: who read or wrote it, how often, when.
  await w.click("out:~/.ssh/id_ed25519");
  const f = text(insp());
  assert(f.startsWith("~/.ssh/id_ed25519"), f.slice(0, 40));
  assert(f.includes("lastread 4 s ago") && f.includes("touched1 time") && f.includes("alerta sensitive file") && f.includes("whereoutside rift"), f);
  assert(f.includes("whocat (pid 5120)read4 s"), "who touched it, how often, when");
  await w.click("file:src/a.rs");
  assert(text(insp()).includes("claude (pid 6001)read ×2") && text(insp()).includes("rustc (pid 4720)read ×12"), "each toucher with how often");
  await w.click("dir:target");
  assert(text(insp()).startsWith("target/") && text(insp()).includes("files2,341"), "a folded folder: its files' count");
  noErrors(w);
  pass("the Inspector: for a process its name and running time, command, pid, parent chain (kiro › bash), tab (rift › tab 1), start, files read and written with how many outside, the last 30 s as bars, its children and its files with counts and how long ago; for a file who read or wrote it, how often, when");
}

// ---- every key, and its mouse way --------------------------------------------
{
  const w = await world({ pics: [FAM], claim: false });
  let t = await w.frame();
  const m = w.monitor();
  assert(!m.kb.is_focused(), "(Herdr gives a new layout's keyboard to the window first)");
  await S.advance(200);
  assert(m.kb.is_focused(), "the monitor takes the keyboard once it's shown");
  // Something else took it (a popup over the monitor closed): a pointer move over the monitor takes it back.
  w.h.keyboard = null;
  w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
  assert(m.kb.is_focused(), "a pointer move takes the keyboard back");
  w.h.keyboard = null;
  await w.command("focus");
  assert(m.kb.is_focused(), "and so does Herdr's focus command");
  // ctrl-b is Herdr's (bound globally): even if one came, the monitor wouldn't take it.
  for (const [k, mods] of [["ctrl-b", { control: true }], ["cmd-k", { platform: true }], ["alt-j", { alt: true }]]) {
    const r = await w.key(k, { modifiers: mods });
    assert(!r.stopped, `${k} goes on to Herdr`);
  }
  // j k: the next or previous box (and back round); each brought into view.
  const order = m.L.order.map(x => x.id);
  let r = await w.key("j");
  assert(r.handled && r.stopped && m.sel === order[0], "j: the first box");
  await w.key("j");
  assert.equal(m.sel, order[1]);
  await w.key("k"); await w.key("k");
  assert.equal(m.sel, order.at(-1), "k goes round to the last");
  assert(w.h.scrolls.length >= 3 && w.h.scrolls.every(i => i === 1), "each step brings the box into view (the scroll area's probe)");
  const probe = w.byId("map-scroll").kidsResolved[1], last = m.L.order.at(-1);
  assert(near(opv(probe, "left"), Math.max(0, last.x - 12 * U)) && near(opv(probe, "top"), Math.max(0, last.y - 12 * U)), "the probe sits on the picked box");
  // A press on the monitor's parts stops before the block (window_drag would move the window); the top bar's empty part drags it.
  for (const id of ["file:src/b.rs", "dir:src", "map-scroll", "comet-inspector", "comet-hint", "top-gear", "top-back", "top-mark", "comet-body"]) {
    const hit = w.bubble(w.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    assert(!hit.includes(w.tree().root), `a press on ${id} doesn't reach the window's drag`);
  }
  assert(w.bubble(w.byId("top-name"), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }).includes(w.tree().root), "a press on the top bar's empty part does");
  // Mouse: a click on a box picks it; on the map's empty space clears.
  await w.click("file:src/b.rs");
  assert.equal(m.sel, "file:src/b.rs");
  assert.equal(opv(w.byId("file:src/b.rs"), "border_color"), "#e8efe9", "the picked box is outlined");
  await w.click("map-scroll");
  assert.equal(m.sel, null, "a click on the map's empty space clears it");
  await w.click("file:src/b.rs");
  await w.key("escape");
  assert.equal(m.sel, null, "Esc clears it");
  // [ ]: running circles only, in the order they started.
  const running = m.L.circles.filter(c => c.running).sort((a, b) => a.pr.started - b.pr.started || (a.id < b.id ? -1 : 1));
  await w.key("]");
  assert.equal(m.sel, `circle:${running[0].id}`, "] the first running circle");
  await w.key("]");
  assert.equal(m.sel, `circle:${running[1].id}`);
  await w.key("[");
  assert.equal(m.sel, `circle:${running[0].id}`);
  await w.key("[");
  assert.equal(m.sel, `circle:${running.at(-1).id}`, "[ goes round");
  assert(!m.L.circles.filter(c => !c.running).some(c => `circle:${c.id}` === m.sel));
  const cat = FAM.procs.find(p => p.name === "cat");
  await w.click(`core:${cat.id}`);
  assert.equal(m.sel, `circle:${cat.id}`, "a click on a circle picks it, ended or not");
  assert(w.byId(cat.id).kidsResolved.some(k => opv(k, "border_color") === "#e8efe9"), "a white ring round the picked circle");
  await w.click(`tag:${cat.id}`).catch(() => null);
  // h l: fold the folder under the selection, unfold it again (a double-click folds, a click unfolds).
  await w.click("file:src/a.rs");
  await w.key("h");
  let src = m.L.cards.find(c => c.path === "src");
  assert.equal(src.kind, "folded", "h folds the folder the picked file is in");
  assert.equal(m.sel, "dir:src");
  assert(m.L.fields.find(f => f.path === "src").lit.length >= 3, "its touched files light its dots");
  assert.equal(src.count, 4);
  await w.key("l");
  assert.equal(m.L.cards.find(c => c.path === "src").kind, "card", "l unfolds it");
  await w.click("dir:src", 2);
  assert.equal(m.L.cards.find(c => c.path === "src").kind, "folded", "a double-click on a folder folds it");
  await w.click("dir:src");
  assert.equal(m.L.cards.find(c => c.path === "src").kind, "card", "a click on a folder you folded unfolds it");
  assert(!w.core.calls.some(c => c.includes("--unfold")), "src's files are in the picture: comet-core isn't asked for them");
  // target (comet-core folds it): a click asks for its files (next --unfold target), but 2,341 are more
  // than the map draws at once, so it stays folded, and it isn't asked for again.
  await w.click("dir:target");
  await w.frame();
  assert(w.core.unfolds.some(u => u.includes("target")), "a click on target asks comet-core for its files");
  assert.equal(m.L.cards.find(c => c.path === "target").kind, "folded", "target stays folded: 2,341 files are more than the map draws");
  assert(text(w.byId("hint-text")).includes("target/ holds more than the map draws at once (2,341 files)"), text(w.byId("hint-text")));
  assert(!m.unfolded.has("target") && m.L.cards.find(c => c.path === "src").kind === "card", "not asked for again, and src stayed open meanwhile");
  await w.frame();
  assert.deepEqual(w.core.unfolds.at(-1), [], "the next call asks for no folder's files");
  await w.click("file:Cargo.toml");
  await w.key("h");
  assert(text(w.byId("hint-text")).includes("project's own folder"), "a file at the top has no folder to fold");
  // Enter: the file in $EDITOR, in a new tab of the space; a double-click does the same.
  w.h.ran.length = 0;
  await w.click("file:src/b.rs");
  await w.key("enter");
  const tab = w.h.ran.find(x => x.name === "tab.new");
  assert(tab, "Enter opens a tab");
  assert.deepEqual([tab.args.space, tab.args.name, tab.args.folder], [RIFT, "b.rs", `${famSpace.folder}/src`]);
  assert.deepEqual(tab.args.argv.slice(0, 3), ["exec", "sh", "-c"], "exec'd by the tab's shell, so quitting the editor ends the tab");
  assert.equal(tab.args.argv.at(-1), `${famSpace.folder}/src/b.rs`);
  assert(text(w.byId("hint-text")).startsWith("Opened src/b.rs in your editor"), "and says where it went");
  w.h.ran.length = 0;
  await w.click("file:src/c.rs", 2);
  assert(w.h.ran.find(x => x.name === "tab.new")?.args.argv.at(-1).endsWith("/src/c.rs"), "a double-click on a file opens it too");
  for (const [id, why] of [["out:~/.ssh/id_ed25519", "sensitive"], ["out:$TMPDIR/rustdoctest", "files: Enter opens one file"], ["dir:src", "Enter opens a file"]]) {
    w.h.ran.length = 0;
    await w.click(id);
    await w.key("enter");
    assert(!w.h.ran.some(x => x.name === "tab.new"), `${id}: no tab`);
    assert(text(w.byId("hint-text")).includes(why), `${id}: ${text(w.byId("hint-text"))}`);
  }
  await w.click("out:~/.gitconfig");
  w.h.ran.length = 0;
  await w.key("enter");
  assert.equal(w.h.ran.find(x => x.name === "tab.new")?.args.argv.at(-1), "~/.gitconfig", "an outside file as comet writes it (the shell expands ~)");
  await w.advance?.(0);
  // The editor runs as git runs $EDITOR: its words, then the file as one argument; ~ and $TMPDIR expanded.
  const EDIT = tab.args.argv[3];
  const sh = (ed, file, env = {}) => spawnSync("sh", ["-c", EDIT, "sh", file], { env: { PATH: process.env.PATH, HOME: "/home/x", TMPDIR: "/tmp/t/", EDITOR: ed, ...env }, encoding: "utf8" });
  assert.equal(sh("echo", "/a dir/two  spaces.rs").stdout, "/a dir/two  spaces.rs\n", "the file stays one argument");
  assert.equal(sh("printf '<%s>' --wait", "/f").stdout, "<--wait></f>", "an editor with its own words (code --wait)");
  assert.equal(sh("echo", "~/.gitconfig").stdout, "/home/x/.gitconfig\n", "~ is the home");
  assert.equal(sh("echo", "$TMPDIR/x/y").stdout, "/tmp/t/x/y\n", "$TMPDIR is the temp folder");
  assert.equal(sh("echo", "/f", { VISUAL: "printf '[%s]'" }).stdout, "[/f]", "$VISUAL first, as RAM's Files");
  const bare = spawnSync("sh", ["-c", EDIT, "sh", "$TMPDIR/x/y"], { env: { PATH: process.env.PATH, HOME: "/home/x", EDITOR: "echo" }, encoding: "utf8" });
  assert.equal(bare.stdout, "/tmp/x/y\n", "no $TMPDIR set: /tmp");
  const own = spawnSync("sh", ["-c", EDIT, "sh", "/f"], { env: { PATH: process.env.PATH, EDITOR: "sh -c 'echo $$' x" }, encoding: "utf8" });
  assert.equal(own.stdout.trim(), String(own.pid), "the editor takes sh's place (exec), so quitting it ends the tab");
  // a and the alert count: the newest alert's file.
  await w.key("escape");
  await w.key("a");
  assert.equal(m.sel, "out:~/.ssh/id_ed25519", "a: the newest alert's file");
  const two = JSON.parse(JSON.stringify(FAM));
  two.seq += 1;
  two.alerts.unshift({ path: "~/.gitconfig", proc: FAM.procs.find(p => p.name === "git").id, at: FAM.at - 2000 });
  two.alerts.push({ path: "$TMPDIR/rustdoctest", proc: FAM.procs.find(p => p.name === "cargo").id, at: FAM.at - 12000 });
  w.core.push(two);
  await w.frame();
  await w.key("escape");
  await w.key("a");
  assert.equal(m.sel, "out:~/.gitconfig", "of several alerts, the newest");
  await w.key("escape");
  await w.click("top-alerts");
  assert.equal(m.sel, "out:~/.gitconfig", "a click on the alert count does the same");
  // o and the gear: comet's settings.
  w.h.overlays.length = 0;
  await w.key("o");
  await w.click("top-gear");
  assert.equal(w.h.overlays.length, 2);
  for (const o of w.h.overlays) assert.deepEqual([o.mod, o.kind, o.props.role], ["comet", "dialog", "settings"]);
  // w and the mark: watched all the time, on and off (comet-core always ID on|off). The mark changes at once,
  // before comet-core answers, and a picture made before the engine read the change doesn't turn it back.
  // The mark is a pin (the crossed-out eye is the outside band's), lit (cyan) while watched all the time.
  const mark = () => { const icon = w.byId("top-mark").kidsResolved[0]; assert.equal(opv(icon, "src"), "mods/comet/icons/pin.svg");
    return opv(icon, "text_color") === "#6fe3d3" && opv(w.byId("top-mark"), "bg") !== "#00000000" ? "on" : opv(icon, "text_color") === "#6f9a7e" ? "off" : "?"; };
  w.fire(w.tree().root, "on_key_down", { key: "w", keystroke: "w", modifiers: { shift: false, control: false, alt: false, platform: false, function: false } });
  w.draw();
  assert.equal(mark(), "on", "the mark lit at once: watched all the time");
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "always").at(-1), ["always", RIFT, "on"]);
  const stale = { ...JSON.parse(JSON.stringify(FAM)), seq: m.seq + 1 };
  assert.equal(stale.space.always, false);
  w.core.push(stale);
  await w.frame();
  assert.equal(m.pic.seq, stale.seq);
  assert.equal(mark(), "on", "a picture made before the engine read the change doesn't turn the mark back");
  await w.hover("top-mark");
  await w.click("top-mark");
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "always").at(-1), ["always", RIFT, "off"], "a click on the mark flips it back");
  assert.equal(mark(), "off");
  assert.equal(text(w.byId("hint-text")), "rift is watched only while this monitor is open", "and says so, over the mark's own words");
  await w.hover("top-mark", false);
  await S.advance(2100);
  w.core.push({ ...stale, seq: stale.seq + 1, space: { ...stale.space, always: true } });
  await w.frame();
  assert.equal(mark(), "on", "2 s on, the pictures say again");
  noErrors(w);
  pass("keys and their mouse ways: j k next/previous box (brought into view) and a click on a box; [ ] the running circles and a click on a circle; h l fold/unfold (a double-click folds, a click unfolds; target can't); Enter and a double-click open the file in $EDITOR in a tab of its own (refused for sensitive files, groups, folders); a and the alert count; o and the gear; w and the mark; Esc and a click on empty map; ctrl-b and other chords left to Herdr");
}

// ---- the top bar: room for the window buttons, the name, the counts, the buttons ----
{
  for (const z of [1, 0.7]) {
    const w = await world({ pics: [FAM], zoom: z });
    const top = w.byId("comet-top"), first = top.kidsResolved[0];
    assert.equal(opv(first, "w"), Math.ceil(100 / z), `zoom ${z}: ${Math.ceil(100 / z)} px for the window buttons (100 points)`);
    assert.equal(S.idOf(top.kidsResolved[1]), "top-name");
    assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-name", "top-missed", "top-alerts", "top-mark", "top-gear", "top-back"], "the name, missed N, the alerts, the mark, the gear, ← RAM");
    assert.equal(text(w.byId("top-alerts")), "1");
    assert.equal(text(w.byId("top-missed")), "missed 120");
    assert.equal(text(w.byId("top-back")), "RAM");
    noErrors(w);
  }
  const w = await world({ pics: [CAT] });
  assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-name", "top-alerts", "top-mark", "top-gear", "top-back"], "no missed events: no missed N");
  {
    // Linux: a margin where macOS has its window buttons, and the window's own buttons where the system draws none.
    const w = await world({ pics: [FAM], win: { platform: "linux", buttons: true } });
    const top = w.byId("comet-top");
    assert.equal(opv(top.kidsResolved[0], "w"), 16 * U, "a 16 px margin");
    assert.deepEqual(w.ids(x => x.startsWith("top-win-")), ["top-win-min", "top-win-max", "top-win-close"], "minimize, maximize and close");
    assert.equal(S.idOf(top.kidsResolved.at(-1)), "top-win-close", "at the right end");
    for (const [id, command, words] of [["top-win-min", "window.minimize", "Minimize the window"], ["top-win-max", "window.maximize", "Maximize the window, or back"],
      ["top-win-close", "window.close", "Close the window"]]) {
      await w.hover(id);
      assert.equal(text(w.byId("hint-text")), words);
      await w.hover(id, false);
      assert(!w.bubble(w.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }).includes(w.tree().root), `a press on ${id} doesn't drag the window`);
      w.h.ran.length = 0;
      await w.click(id);
      assert.deepEqual(w.h.ran.map(x => x.name), [command], `${id} runs ${command}`);
    }
    noErrors(w);
    const w2 = await world({ pics: [FAM], win: { platform: "linux", buttons: false } });
    assert.deepEqual(w2.ids(x => x.startsWith("top-win-")), [], "where the system draws them: none of its own");
    assert.equal(opv(w2.byId("comet-top").kidsResolved[0], "w"), 16 * U);
    noErrors(w2);
  }
  pass("the top bar: room for macOS's window buttons (100 points at any zoom), the space's name, missed N when the watcher dropped events, the red alert count, the always-watched mark, the gear and ← RAM; on Linux a margin, and the window's own buttons where the system draws none");
}

// ---- ← RAM --------------------------------------------------------------------
{
  for (const [back, names, want] of [[null, undefined, "ram"], ["traveler", ["main", "ram", "comet", "traveler"], "traveler"], ["gone", undefined, "ram"],
    ["comet", undefined, "ram"], [null, ["main", "comet"], "main"], ["gone", ["main", "comet", "traveler"], "main"], ["comet", ["comet", "traveler"], "main"]]) {
    const w = await world({ pics: [FAM], layouts: names, shared: back ? { "comet.back": back } : {} });
    w.h.ran.length = 0;
    await w.click("top-back");
    assert.deepEqual(w.h.ran.filter(x => x.name === "layout.switch").map(x => x.args), [{ name: want }], `comet.back ${back}: back to ${want}`);
    assert.equal(text(w.byId("top-back")), want === "ram" ? "RAM" : want, "the button names where it goes");
    await w.hover("top-back");
    assert.equal(text(w.byId("hint-text")), `Back to ${want === "ram" ? "RAM" : want}`);
    await w.hover("top-back", false);
    w.h.ran.length = 0;
    await w.command("back");
    assert.deepEqual(w.h.ran.filter(x => x.name === "layout.switch").map(x => x.args), [{ name: want }], "the mod's own back command does the same");
    noErrors(w);
  }
  pass("← RAM: layout.switch to shared comet.back, or, when it's unset, gone or comet itself, to ram when there's a ram layout, else to main (the button and the hint line name it)");
}

// ---- folders comet-core folds, opened: next --unfold PATH on every call ----------------
{
  const D = deep(), DEEPER = "app/ui/forms/deeper", SP = D.space.id;
  const w = await world({ spaces: [riftSpace({ id: SP })], pics: [D] });
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p), nexts = () => w.core.calls.filter(c => c[0] === "next");
  const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  w.core.inside[DEEPER] = ["a.ts", "b.ts", "c.ts", "d.ts", "e.ts", "f.ts", "g.ts"].map((n, i) => ({ path: `${DEEPER}/${n}`,
    ...(i === 2 ? { did: "read", last: D.at - 200, score: 1 } : i === 6 ? { did: "write", last: D.at - 100, score: 2 } : {}) }));
  assert(card(DEEPER).kind === "folded" && !card(DEEPER).entry.mine, "deeper than three levels: comet-core folds it (no files in the picture)");
  await w.hover(`dir:${DEEPER}`);
  assert(text(w.byId("comet-hint")).includes("click  unfold"), "a click unfolds it");
  await w.hover(`dir:${DEEPER}`, false);
  // A click: the current picture asked for at once (no --after, so comet-core answers at once), with that folder's files.
  const n0 = nexts().length;
  await w.click(`dir:${DEEPER}`);
  assert.deepEqual(nexts()[n0], nx(SP, null, DEEPER), "asked for at once, with --unfold");
  assert.equal(card(DEEPER).kind, "card", "drawn with its files");
  assert.deepEqual(m.L.boxes.filter(b => b.path.startsWith(DEEPER + "/")).map(b => b.path), w.core.inside[DEEPER].map(f => f.path), "its 7 files, in name order");
  assert(inside(card(DEEPER), card("app/ui/forms")), "a fourth level of boxes, inside its folder's");
  assert.equal(m.sel, `dir:${DEEPER}`, "picked");
  assert(text(w.byId("comet-inspector")).startsWith("deeper/"), "and shown in the Inspector");
  assert(text(w.byId("hint-text")).startsWith(`Opening ${DEEPER}/: asking comet-core for its files`), text(w.byId("hint-text")));
  // Every call from now on asks for it (the engine keeps nothing between calls); the one that was waiting is left aside.
  assert.deepEqual(nexts().at(-1), nx(SP, D.seq, DEEPER));
  w.core.push({ ...D, seq: D.seq + 1 });
  await w.frame();
  assert(m.seq === D.seq + 1 && card(DEEPER).kind === "card", "a newer picture lists them too (the call made before the click, answered without them, left aside)");
  assert.deepEqual(nexts().at(-1), nx(SP, D.seq + 1, DEEPER));
  // h folds it again: at once, and asked for without its files (comet-core folds it again).
  await w.click(`file:${DEEPER}/c.ts`);
  const n1 = nexts().length;
  await w.key("h");
  assert.deepEqual(nexts()[n1], nx(SP), "asked for at once, without --unfold");
  assert(card(DEEPER).kind === "folded" && !card(DEEPER).entry.mine, "folded: comet-core's dot field again");
  assert(!m.L.boxes.some(b => b.path.startsWith(DEEPER + "/")));
  // l opens it again (and a double-click on its box folds it, as on any folder).
  await w.key("l");
  assert.equal(card(DEEPER).kind, "card", "l opens it again");
  await w.click(`dir:${DEEPER}`, 2);
  await w.frame();
  assert(card(DEEPER).kind === "folded" && !nexts().at(-1).includes("--unfold"), "a double-click folds it, asked for without its files");
  await w.click(`dir:${DEEPER}`);
  assert.equal(card(DEEPER).kind, "card");
  // assets: 412 files, more than the map draws at once. Asked for once, it stays folded (and folds first: the folders
  // open stay open), and isn't asked for again.
  const n2 = nexts().length, laid = takes(m);
  await w.click("dir:assets");
  await w.frame();
  assert.deepEqual(nexts()[n2], nx(SP, null, DEEPER, "assets"), "assets asked for, beside the folder open");
  assert.equal(card("assets").kind, "folded", "412 files: it stays folded");
  assert(text(w.byId("hint-text")).includes("assets/ holds more than the map draws at once (412 files): it stays folded"), text(w.byId("hint-text")));
  assert(card("app").kind === "card" && card(DEEPER).kind === "card", "the folders open stay open");
  assert.equal(laid.length, 2, "the picture listing assets, then (too many files) at once one without them");
  assert(laid.every(L => ["app", DEEPER].every(p => L.cards.find(c => c.path === p)?.kind === "card")),
    "the folders open stay open in both, the one listing assets' 412 files too (assets folds first)");
  assert.deepEqual(nexts().at(-1).filter(x => x === "--unfold").length, 1, "assets asked for no more");
  // A folder gone from the project isn't asked for.
  const G = JSON.parse(JSON.stringify(D));
  G.seq = D.seq + 9;
  G.files = G.files.filter(f => f.path !== DEEPER);
  w.core.push(G);
  await w.frame();
  await w.frame();
  assert(!nexts().at(-1).includes("--unfold"), "the folder gone: no --unfold");
  assert.equal(w.core.refused.length, 0, "nothing comet-core refuses");
  noErrors(w);
}
{
  // A folder of 500 folders (node_modules, opened): past 60 folder boxes the folder holding them folds again (the
  // folder budget), it says so, and it isn't asked for again.
  const B = big(), NM = "node_modules", SP = B.space.id;
  B.files.splice(B.files.findIndex(f => f.path === "target"), 0, { path: NM, folder: true, folded: true, count: 27500,
    cells: Array.from({ length: 300 }, (_, i) => i % 9 ? 0 : 0.5), did: "read", last: B.at - 5000, score: 40 });
  // (and a small folder of folders beside it, which the folder budget leaves open)
  B.files.splice(B.files.findIndex(f => f.path === "target"), 0, { path: "vendor", folder: true, score: 2 },
    ...["a", "b", "c"].map(x => ({ path: `vendor/${x}`, folder: true, folded: true, count: 3, cells: [0, 0, 0] })));
  const w = await world({ spaces: [riftSpace({ id: SP })], pics: [B], size: [2200, 1300] });
  w.core.inside[NM] = Array.from({ length: 500 }, (_, i) => ({ path: `${NM}/pkg${String(i).padStart(3, "0")}`, folder: true, folded: true, count: 55,
    cells: [0, 0.5, 0], did: "read", last: B.at - 6000, score: 1 }));
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p);
  assert.equal(m.L.cards.length, 19, "19 folder boxes before");
  const n0 = nextsOf(w).length, laid = takes(m);
  await w.click(`dir:${NM}`);
  await w.frame();
  assert.deepEqual(nextsOf(w).slice(n0, n0 + 2), [nx(SP, null, NM), nx(SP)],
    "asked for with its folders, then (too many) at once without them");
  assert(card(NM).kind === "folded" && m.L.cards.length <= 60 && m.L.boxes.length === 300, `it stays folded (${m.L.cards.length} folder boxes, the 300 file boxes as they were)`);
  assert.equal(card("vendor").kind, "card", "the folder holding the most folders folds, not the small one beside it");
  assert(laid.length >= 2 && laid.every(L => L.cards.length <= 60), `no picture laid out with over 60 folder boxes, the one listing 500 too (${laid.map(L => L.cards.length)})`);
  assert(laid.every(L => L.cards.find(c => c.path === "vendor")?.kind === "card"), "vendor open in every one: node_modules folds, as it holds the most");
  assert(text(w.byId("hint-text")).includes("node_modules/ holds more than the map draws at once (27,500 files): it stays folded"), text(w.byId("hint-text")));
  await w.frame();
  assert(!m.unfolded.has(NM) && !nextsOf(w).at(-1).includes("--unfold"), "and isn't asked for again");
  // 60 folder boxes at most: 40 more folders are drawn (59 in all), 42 more aren't (61).
  for (const [k, open] of [[40, true], [42, false]]) {
    w.core.inside[NM] = Array.from({ length: k }, (_, i) => ({ path: `${NM}/pkg${String(i).padStart(3, "0")}`, folder: true, folded: true, count: 55, cells: [0, 0.5, 0] }));
    if (card(NM).kind === "card") { await w.click(`dir:${NM}`, 2); await w.frame(); }
    await w.click(`dir:${NM}`);
    await w.frame();
    assert.equal(card(NM).kind, open ? "card" : "folded", `${k} folders in it: ${19 + k} folder boxes`);
  }
  noErrors(w);
}
{
  // A comet-core built before --unfold refuses it: the map keeps its picture, the folders it folds stay folded, and it says so.
  const D = deep(), DEEPER = "app/ui/forms/deeper";
  const w = await world({ spaces: [riftSpace({ id: D.space.id })], pics: [D] });
  w.core.old = true;
  const m = w.monitor();
  await w.click(`dir:${DEEPER}`);
  await w.frame();
  assert(w.core.refused.some(c => c.includes("--unfold")), "(it refused --unfold)");
  assert(m.state === "ok" && m.L && !w.byId("map-notice") && m.L.cards.find(c => c.path === DEEPER).kind === "folded", "the map as it was");
  assert(text(w.byId("hint-text")).startsWith("This comet-core can't open the folders it folds"), text(w.byId("hint-text")));
  assert(!w.core.calls.at(-1).includes("--unfold"), "asked again without it");
  const n = w.core.calls.length;
  await w.key("escape");
  await w.click(`dir:${DEEPER}`);
  assert(w.core.calls.length === n && m.sel === `dir:${DEEPER}`, "a click now picks it, asking nothing");
  await w.hover(`dir:${DEEPER}`);
  assert(!text(w.byId("comet-hint")).includes("unfold"), "and the hint line doesn't offer to unfold it");
  await w.hover(`dir:${DEEPER}`, false);
  await w.key("l");
  assert(w.core.calls.length === n && text(w.byId("hint-text")).includes("can't list its files"), "l says why it can't");
  noErrors(w);
  pass("folders comet-core folds open on a click or l: the current picture asked for at once with next --unfold PATH, and every call after with it (the waiting call's answer left aside); h or a double-click folds it again (asked for without it); one with more files than the map draws stays folded and isn't asked for again, nor one gone; a comet-core that refuses --unfold leaves the map as it was and says so");
}

// ---- folded boxes as comet-core sends them (contract.md, Dec 9 ~15:15) ---------------------------------
// A folder deleted while watched (gone: a time, or true) crossed out while the picture has it (comet-core keeps
// it 10 s), nothing to open; a count comet-core stopped making ("more": at least that many) written 100,000+; a
// folder it didn't count (count null) drawn with no number, its hint saying so.
{
  const FB = JSON.parse(JSON.stringify(FAM));
  FB.files.splice(FB.files.findIndex(f => f.path === "Cargo.toml"), 0,
    { path: "Library", folder: true, folded: true, count: null, cells: [] },
    { path: "node_modules", folder: true, folded: true, count: 100000, more: true, cells: Array.from({ length: 300 }, (_, i) => i % 7 ? 0 : 0.4) },
    { path: "old", folder: true, folded: true, count: 12, cells: new Array(12).fill(0), gone: FAM.at - 3000 },
    { path: "older", folder: true, folded: true, count: 3, cells: [0, 0, 0], gone: true },
    { path: "vendor", folder: true },
    { path: "vendor/big", folder: true, folded: true, count: 100000, more: true, cells: [] },
    { path: "vendor/x", folder: true, folded: true, count: null, cells: [] },
    { path: "vendor/v.rs" },
    { path: "lib", folder: true },
    { path: "lib/inner", folder: true },
    { path: "lib/inner/deep", folder: true, folded: true, count: null, cells: [] },
    { path: "lib/inner/i.rs" },
    { path: "lib/l.rs" },
    { path: "gonedir", folder: true, gone: FAM.at - 2000 },
    { path: "gonedir/g.rs", gone: FAM.at - 2000 });
  const w = await world({ pics: [FB], size: [2200, 1300], claim: true });
  await w.frame();
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p);
  // A folder's badge (its count) and its name, drawn at its box's top (in what's drawn now).
  const badge = c => w.tree().all.find(n => near(opv(n, "top"), c.y + 12 * U) && opv(n, "h") === 20 * U && opv(n, "left") > c.x && opv(n, "left") < c.x + c.w);
  const name = c => w.tree().all.find(n => near(opv(n, "top"), c.y + 12 * U) && has(n, "whitespace_nowrap") && opv(n, "left") > c.x && opv(n, "left") < c.x + c.w);
  assert.equal(text(badge(card("node_modules"))), "100,000+", "at least 100,000: 100,000+");
  assert.equal(text(badge(card("vendor/big"))), "100,000+");
  assert(!badge(card("Library")) && !badge(card("vendor/x")), "not counted: no number");
  assert.equal(text(badge(card("old"))), "12");
  for (const p of ["old", "older", "gonedir"]) assert(has(name(card(p)), "line_through") && opv(name(card(p)), "opacity") === 0.6, `${p} (deleted) crossed out`);
  for (const p of ["node_modules", "Library", "target", "vendor"]) assert(!has(name(card(p)), "line_through"), `${p} not crossed out`);
  const hint = async id => { await w.hover(id); const s = [text(w.byId("hint-text")), text(w.byId("comet-hint"))]; await w.hover(id, false); return s; };
  assert.deepEqual((await hint("dir:node_modules"))[0], "node_modules/ · 100,000+ files, folded");
  assert.deepEqual((await hint("dir:Library"))[0], "Library/ · folded · comet-core didn't count its files");
  assert.deepEqual((await hint("dir:vendor"))[0], "vendor/ · 100,001+ files", "a folder holding such folders: at least that many");
  assert.deepEqual((await hint("dir:lib"))[0], "lib/ · 2+ files", "one holding a folder that holds one not counted: at least what was counted");
  assert.deepEqual((await hint("dir:lib/inner"))[0], "lib/inner/ · 1+ files");
  const [old, oldLine] = await hint("dir:old"), [older, olderLine] = await hint("dir:older");
  assert.equal(old, "old/ · 12 files, folded · deleted 3 s ago");
  assert.equal(older, "older/ · 3 files, folded · deleted");
  assert(!oldLine.includes("unfold") && !olderLine.includes("unfold"), "a deleted folder isn't offered to unfold");
  // The Inspector says the same.
  const inspect = async id => { S.call(w.root, "event", cx => m.select(id, cx)); await w.frame(); return text(w.byId("comet-inspector")); };
  assert((await inspect("dir:node_modules")).includes("files100,000+"));
  assert((await inspect("dir:Library")).includes("filesnot counted"));
  assert((await inspect("dir:old")).includes("deleted3 s ago"));
  assert((await inspect("dir:older")).includes("deletedwhile watched"));
  // A click (or l) on a deleted folder picks it and says so: nothing asked of comet-core.
  const n = w.core.calls.length;
  await w.key("escape");
  await w.click("dir:old");
  assert(m.sel === "dir:old" && text(w.byId("hint-text")) === "old/ was deleted" && !m.unfolded.has("old"), text(w.byId("hint-text")));
  S.call(w.root, "event", cx => m.select("dir:older", cx));
  await w.key("l");
  assert(text(w.byId("hint-text")) === "older/ was deleted" && !m.unfolded.has("older"));
  await w.frame();
  assert(!w.core.calls.slice(n).some(c => c.includes("--unfold")), "no --unfold for a deleted folder");
  // A folder you folded holding a folder comet-core didn't count: at least what it counted.
  await w.click("file:vendor/v.rs");
  await w.key("h");
  assert.equal(card("vendor").kind, "folded");
  assert.equal(text(badge(card("vendor"))), "100,001+", "its badge: 100,001+");
  // A deleted folder you fold stays crossed out.
  await w.click("file:gonedir/g.rs");
  await w.key("h");
  assert(card("gonedir").kind === "folded" && has(name(card("gonedir")), "line_through"), "a deleted folder you fold: crossed out");
  noErrors(w);
  pass("folded boxes as comet-core sends them: a deleted folder (gone, a time or true) crossed out, said deleted, nothing to open; a count comet-core stopped making written 100,000+ (and a folder holding one: 100,001+); a folder it didn't count with no number, its hint and the Inspector saying so");
}

// ---- the loop: asking comet-core, and stopping --------------------------------
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const nexts = () => w.core.calls.filter(c => c[0] === "next");
  assert.deepEqual(nexts()[0], nx(RIFT), "the first ask: the current picture");
  assert.deepEqual(nexts()[1], nx(RIFT, CAT.seq), "then: one newer than the one it has");
  assert.equal(w.h.execs[0].command, "/Users/owner/.local/bin/comet-core", "comet-core by its full path");
  assert.equal(w.core.refused.length, 0, "nothing comet-core would refuse");
  // A newer picture comes: it's drawn, and the next ask is after it.
  const newer = picture("scene-rustc-scan");
  w.core.push(newer);
  await w.frame();
  assert.equal(w.monitor().seq, newer.seq);
  assert.deepEqual(nexts().at(-1), nx(RIFT, newer.seq));
  // The 20 s wait runs out: the same picture again, still fine.
  w.core.timeout();
  await w.frame();
  assert.equal(w.monitor().seq, newer.seq);
  // Again 8 s later (the picture keeps its old `at`): the clock goes on, never back.
  await S.advance(8000);
  const mon = w.monitor(), t1 = mon.now(), s1 = mon.L.boxes.find(b => b.did).s;
  w.core.timeout();
  await w.frame();
  assert(mon.now() >= t1, `a picture sent again doesn't turn the clock back (${mon.now() - t1} ms)`);
  assert(mon.L.boxes.find(b => b.did).s <= s1, "nor brighten what had faded");
  // The engine started again: its pictures count from 1, and they're taken all the same.
  w.core.pictures.length = 0;
  const restarted = { ...picture("scene-busiest"), seq: 3 };
  w.core.push(restarted);
  w.core.timeout();
  await w.frame();
  assert.equal(w.monitor().seq, 3, "a picture from an engine that started again is drawn");
  assert.equal(w.monitor().L.oboxes.length, restarted.outside.length);
  assert.deepEqual(nexts().at(-1), nx(RIFT, 3), "and asked after");
  // Closing (a layout switch ends the copy): seen, then nothing more.
  const before = w.core.calls.length;
  await S.closeCopy(w.root);
  assert.deepEqual(w.core.seen, [RIFT], "seen --space ID on close");
  await S.advance(60000);
  assert.deepEqual(w.core.calls.slice(before).map(c => c[0]), ["seen"], "nothing asked after it closed");
  noErrors(w);
}
{
  // The engine isn't running: one line on the map, how to start it on the hint line, asked again every 3 s.
  const w = await world({ pics: [CAT], mode: "no_engine" });
  await w.frame();
  assert.equal(text(w.byId("map-notice")), "comet's engine isn't runningStart it with: comet-core serve");
  assert(text(w.byId("comet-hint")).includes("start it with comet-core serve"), "the hint line says how to start it");
  const n = w.core.calls.length;
  await S.advance(3000);
  assert.equal(w.core.calls.length, n + 1, "asked again 3 s later");
  w.core.mode = "ok";
  await S.advance(3000);
  await w.frame();
  assert(w.monitor().L && !w.byId("map-notice"), "and it draws once the engine answers");
  // It stops (the pointer on the outside band): the map says so again, and the hint line how to start it.
  await w.hover("band");
  assert(text(w.byId("hint-text")).startsWith("Outside rift"));
  w.core.mode = "no_engine";
  w.core.push(newerOf(CAT));
  await w.frame();
  assert(w.byId("map-notice") && !w.byId("band"), "the map's notice again");
  assert(text(w.byId("comet-hint")).includes("start it with comet-core serve"), "the band went away under the pointer: its words too");
  noErrors(w);
}
function newerOf(p) { return { ...p, seq: p.seq + 1000 }; }
// Every picture monitor M takes from now on, as it laid it out (an answer may be followed at once by another).
function takes(m) { const seen = [], take = m.take.bind(m); m.take = (pic, cx) => { take(pic, cx); seen.push(m.L); }; return seen; }
function nextsOf(w) { return w.core.calls.filter(c => c[0] === "next"); }
{
  // A picture comet can't draw: the one it has stays (and says so), the loop asks after the bad one 3 s later,
  // and draws the next good one.
  const w = await world({ pics: [CAT] });
  const m = w.monitor(), nexts = () => w.core.calls.filter(c => c[0] === "next");
  const bad = { ...CAT, seq: CAT.seq + 1, files: [null] };
  const n = nexts().length;
  w.core.push(bad);
  await w.frame();
  assert(m.pic.seq === CAT.seq && m.state === "ok" && m.L && w.byId("frame"), "the picture it had stays");
  assert(text(w.byId("hint-text")).startsWith("comet couldn't draw comet-core's newest picture"), text(w.byId("hint-text")));
  assert.equal(nexts().length, n, "not asked again at once");
  await S.advance(2900);
  assert.equal(nexts().length, n, "3 s before asking again");
  await S.advance(200);
  assert.equal(nexts().length, n + 1);
  assert.deepEqual(nexts().at(-1), nx(RIFT, bad.seq), "after the bad one");
  w.core.push({ ...picture("scene-rustc-scan"), seq: bad.seq + 1 });
  await w.frame();
  assert.equal(m.pic.seq, bad.seq + 1, "the next good one drawn");
  noErrors(w);
  // With no picture before it: the map says what went wrong.
  const w2 = await world({ pics: [bad] });
  await w2.frame();
  assert(text(w2.byId("map-notice")).startsWith("comet couldn't draw comet-core's picture"), text(w2.byId("map-notice")));
  noErrors(w2);
}
{
  // On Linux the engine is a systemd user service.
  const w = await world({ pics: [CAT], mode: "no_engine", win: { platform: "linux" } });
  await w.frame();
  assert(text(w.byId("comet-hint")).includes("systemctl --user start comet"), text(w.byId("comet-hint")));
  noErrors(w);
}
{
  // comet-core isn't there: Herdr can't start it, and says so in its words (prefix included: the stub's exec
  // as Herdr's). One line on the map, how to install it on the hint line (the release build copied out of
  // macOS's protected folders, contract.md), asked again every 10 s; Herdr's prefix never shown.
  const w = await world({ pics: [CAT], mode: "missing" });
  await w.frame();
  const why = await S.exec("/Users/owner/.local/bin/comet-core", ["version"], {}).then(() => "answered", e => e.message);
  assert.equal(why, "`herdr.exec`: cannot run /Users/owner/.local/bin/comet-core: No such file or directory (os error 2)", "(Herdr's words for a program that isn't there)");
  assert.equal(text(w.byId("map-notice")), "comet-core isn't installedIt should be at ~/.local/bin/comet-core.");
  assert(text(w.byId("comet-hint")).includes("in comet's folder: (cd core && cargo build --release), then watch/mac/install-engine.sh"),
    `the hint line says how to install it: ${text(w.byId("comet-hint"))}`);
  assert(!text(w.byId("comet-hint")).includes("herdr."), "Herdr's prefix isn't shown");
  const n = w.core.calls.length;
  await S.advance(9000);
  assert.equal(w.core.calls.length, n, "not asked again before 10 s");
  await S.advance(1000);
  assert.equal(w.core.calls.length, n + 1);
  await w.click("top-mark");
  await w.frame();
  assert(text(w.byId("comet-hint")).includes("isn't installed"), "the mark says comet-core isn't there");
  noErrors(w);
}
{
  // A space on another machine: nothing asked, one line saying this machine only.
  const w = await world({ spaces: [riftSpace({ machine: "pc" })], pics: [CAT] });
  await w.frame();
  assert.equal(w.core.calls.length, 0, "nothing asked for another machine's space");
  assert.equal(text(w.byId("map-notice")), "comet watches this machine onlyrift is on pc: its files aren't seen from here.");
  assert(text(w.byId("comet-top")).includes("rift @pc"));
  await w.hover("top-mark");
  assert.equal(text(w.byId("hint-text")), "rift is on pc: comet watches this machine's spaces only", "its mark says so");
  await w.hover("top-mark", false);
  await S.closeCopy(w.root);
  assert.deepEqual(w.core.seen, [], "and no seen for it");
  noErrors(w);
}
{
  const w = await world({ spaces: [{ ...riftSpace(), active: false }], pics: [CAT] });
  await w.frame();
  assert.equal(w.core.calls.length, 0);
  assert.equal(text(w.byId("map-notice")), "No space to watch");
  noErrors(w);
}
{
  // The window off screen: the space stays open (asked within 25 s), slowly; back on screen, drawn as it is now.
  const w = await world({ pics: [CAT], win: { visible: false } });
  await w.frame();
  const n = w.core.calls.length;
  w.core.push(newerOf(CAT));
  await S.settle();
  assert.equal(w.core.calls.length, n, "a hidden window's monitor waits before asking again");
  await S.advance(2000);
  assert.equal(w.core.calls.length, n + 1, "then asks (2 s later)");
  noErrors(w);
}
{
  // A picture's `at` is when next answered (contract.md), also when the wait ran out: the clock follows it.
  const w = await world({ pics: [FAM], claim: false });
  const m = w.monitor(), a = () => m.L.boxes.find(x => x.path === "src/a.rs"), last = a().entry.last;
  w.core.timeout(FAM.at + 25000);
  await w.frame();
  assert.equal(m.pic.seq, FAM.seq, "the same picture, sent again when the wait ran out");
  assert(near(m.now(), FAM.at + 25000, 5), `the clock at its at (${m.now() - FAM.at} ms on)`);
  assert(near(a().s, 0.15 + 0.85 * Math.max(0, 1 - (FAM.at + 25000 - last) / 30000), 1e-6), "the boxes faded as of then");
  noErrors(w);
}
pass("the loop: comet-core by its full path, next --space ID then --after SEQ, the newest picture kept, its clock never going back and following a picture's at; a picture comet can't draw skipped; no_engine and a missing comet-core each a line on the map and how to fix it on the hint line, asked again (3 s, 10 s); another machine's space and no space: nothing asked; closing sends seen and stops; a hidden window asks slowly");

// ---- comet-core slow, not ready, or elsewhere: Herdr's words and the engine's ----------
// Herdr's exec fails in its own words, prefixed with the call ("`herdr.exec`: ", v0.1.21 host_modules.rs
// 148/157/358): past its timeout "<program> took longer than N s and was stopped", a program it can't start
// "cannot run <program>: <the system's reason>" (src/mods.rs run_blocking 1100-1150). The stub's exec says
// what Herdr says, at its timeout on the fake clock; the fake comet-core answers next's errors in the
// engine's words (fakecore.mjs ENGINE_WORDS).
const plainHint = w => { const s = text(w.byId("comet-hint")) + text(w.byId("map-notice")); assert(!/herdr\.[a-z]/i.test(s), `Herdr's prefix shown: ${s}`); return s; };
{
  // next: its wait said on every call (20 s), Herdr's timeout for it at least the wait + 10 s (contract.md: it
  // answers within the wait + 5 s).
  const w = await world({ pics: [CAT] });
  const m = w.monitor();
  w.core.push(newerOf(CAT));
  await w.frame();
  await S.advance(20500);
  await w.frame();
  const calls = w.h.execs.filter(e => e.args[0] === "next");
  assert(calls.length >= 4, `${calls.length} next calls (one answered by the wait running out)`);
  for (const e of calls) {
    const i = e.args.indexOf("--wait");
    assert(i > 0 && /^\d+$/.test(e.args[i + 1]), `next says its wait: ${e.args.join(" ")}`);
    assert(e.opts.timeout >= (Number(e.args[i + 1]) + 10) * 1000, `Herdr stops it after ${e.opts.timeout} ms, for a ${e.args[i + 1]} s wait`);
  }
  assert.equal(w.core.refused.length, 0);
  // S1: a slow comet-core (its next 60 s, past the 35 s Herdr gives it): Herdr stops it in its words, and
  // that's a slow comet-core, not a missing one. The picture stays, the hint line says so calmly where the
  // keys go, and it's asked again 3 s on; the next picture clears it.
  w.core.sleep.next = 60000;
  w.core.push(newerOf(newerOf(CAT)));
  await w.frame();
  const seq = m.seq, n = nextsOf(w).length;
  await S.advance(34900);
  await w.frame();
  assert(m.state === "ok" && text(w.byId("comet-hint")).includes("j k"), "under its 35 s: nothing said");
  await S.advance(200);
  await w.frame();
  const late = w.h.execs.filter(e => e.args[0] === "next").at(-1);
  assert(late.timedOut, "(Herdr stopped it)");
  assert(m.state === "ok" && m.seq === seq && m.L && w.byId("frame") && !w.byId("map-notice"), "the picture it has stays");
  const said = plainHint(w);
  assert(said.startsWith("comet-core took longer than 35 s to answer and was stopped · asked again in a moment"), said);
  assert(!said.includes("isn't installed"), "a slow comet-core isn't a missing one");
  await w.hover("file:src/err.rs");
  assert(text(w.byId("hint-text")).startsWith("src/err.rs"), "a part under the pointer says its own words meanwhile");
  await w.hover("file:src/err.rs", false);
  assert.equal(nextsOf(w).length, n, "not asked again at once");
  await S.advance(3000);
  assert.equal(nextsOf(w).length, n + 1, "asked again 3 s on");
  w.core.sleep.next = 0;
  await S.advance(35000 + 3100);
  w.core.push(newerOf(newerOf(newerOf(CAT))));
  await w.frame();
  assert(m.seq > seq && text(w.byId("comet-hint")).includes("j k"), "the next picture: the keys again");
  noErrors(w);
}
{
  // Slow from the start (no picture yet): the map says comet-core is slow, not that it isn't installed.
  const w = await world({ pics: [CAT], start: false });
  w.core.sleep.next = 60000;
  w.open();
  await w.frame();
  await w.resize(1800, 1100);
  await S.advance(35100);
  await w.frame();
  assert.equal(text(w.byId("map-notice")), "comet-core is slow to answerIt took longer than 35 s and was stopped: asked again in a moment.");
  assert(plainHint(w).includes("comet-core took longer than 35 s to answer and was stopped"));
  noErrors(w);
}
{
  // The mark's always slow (34 s, past Herdr's 30 s for it: the PC's scen-r18-c3 F): the mark goes back as it
  // was, and says comet-core was slow; comet-core, stopped, changed nothing. (The pictures meanwhile, the 20 s
  // wait's among them, say what the engine has: off.)
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  w.core.sleep.always = 34000;
  await w.key("w");
  assert.equal(m.always, true, "lit at once");
  await S.advance(1000);
  assert.equal(m.always, true, "and while comet-core is asked");
  await S.advance(29100);
  await w.frame();
  assert.equal(m.always, false, "Herdr stopped it: back off");
  const said = plainHint(w);
  assert.equal(text(w.byId("hint-text")), "Watched all the time stays off: comet-core took longer than 30 s to answer and was stopped");
  assert(!said.includes("isn't installed"));
  await S.advance(5000);
  await w.frame();
  assert(!w.core.always.has(RIFT) && m.always === false, "stopped, comet-core changed nothing");
  noErrors(w);
}
{
  // comet-core there but not runnable (Permission denied): said so, not "isn't installed".
  const w = await world({ pics: [CAT], mode: "unrunnable" });
  await w.frame();
  assert.equal(text(w.byId("map-notice")), "comet-core can't be runPermission denied (os error 13)");
  const said = plainHint(w);
  assert(said.startsWith("~/.local/bin/comet-core is there but can't be run (Permission denied (os error 13)) · install it again: watch/mac/install-engine.sh"), said);
  noErrors(w);
}
{
  // Herdr's refusals of a command (run()'s words carry its prefix too): said without it.
  const w = await world({ pics: [FAM] });
  w.h.refuseRun = { "layout.switch": "layout.switch needs name" };
  await w.click("top-back");
  assert.equal(text(w.byId("hint-text")), "Couldn't go back: layout.switch needs name");
  noErrors(w);
}
{
  // io: comet-core still listing the space's folder, answered after its wait (+ 5 s): said calmly (the map,
  // with no picture yet, and the hint line), asked again a moment later (1 s); the picture once it's there.
  const w = await world({ pics: [CAT], start: false });
  w.core.errors.next = { ...ENGINE_WORDS.listing, delay: 25000 };
  w.open();
  await w.frame();
  await w.resize(1800, 1100);
  assert.equal(text(w.byId("map-notice")), "Asking comet-core\u2026");
  await S.advance(25000);
  await w.frame();
  assert.equal(text(w.byId("map-notice")), "comet-core is getting this space readycomet is still listing the space's folder.");
  assert.equal(plainHint(w).split("comet-core is getting")[0], "comet is still listing the space's folder · the map shows as soon as it's done · asked again in a moment");
  const n = nextsOf(w).length;
  await S.advance(900);
  assert.equal(nextsOf(w).length, n, "a moment first");
  await S.advance(100);
  assert.equal(nextsOf(w).length, n + 1, "then asked again (1 s on)");
  // Herdr's spaces not read yet: the engine's help said too.
  w.core.errors.next = { ...ENGINE_WORDS.herdr, delay: 25000 };
  await S.advance(25000);
  await S.advance(1000);
  await S.advance(25000);
  await w.frame();
  assert(text(w.byId("comet-hint")).startsWith("comet-core hasn't read Herdr's spaces yet · the map shows as soon as it's done · asked again in a moment · is Herdr running?"), text(w.byId("comet-hint")));
  // Ready: the picture.
  delete w.core.errors.next;
  await S.advance(1000);
  await w.frame();
  assert(w.monitor().state === "ok" && w.monitor().L && !w.byId("map-notice"), "the picture once comet-core has it");
  // With a picture: io leaves it, and says so where the keys go; the next picture clears it.
  w.core.errors.next = { ...ENGINE_WORDS.listing, delay: 25000 };
  w.core.push(newerOf(CAT));
  await w.frame();
  await S.advance(25000);
  await w.frame();
  assert(w.monitor().L && w.byId("frame") && !w.byId("map-notice"), "the picture stays");
  assert(plainHint(w).startsWith("comet is still listing the space's folder · the map shows as soon as it's done"), text(w.byId("comet-hint")));
  delete w.core.errors.next;
  await S.advance(1000);
  w.core.push(newerOf(newerOf(CAT)));
  await w.frame();
  assert(text(w.byId("comet-hint")).includes("j k"), "the next picture: the keys again");
  noErrors(w);
}
{
  // other_machine: the engine says the space is on another machine (Herdr's spaces here didn't): comet watches
  // this machine only, says so (the map, the mark), asks no more, and sends no seen.
  const w = await world({ pics: [CAT], start: false });
  w.core.errors.next = ENGINE_WORDS.other_machine;
  w.open();
  await w.frame();
  await w.resize(1800, 1100);
  await S.advance(200);
  await w.frame();
  const m = w.monitor();
  assert.equal(m.state, "remote");
  assert.equal(text(w.byId("map-notice")), "comet watches this machine onlyrift is on another machine: its files aren't seen from here.");
  assert(plainHint(w).startsWith("rift is on another machine · comet's watcher sees this machine's files only"), text(w.byId("comet-hint")));
  const n = w.core.calls.length;
  await S.advance(60000);
  assert.equal(w.core.calls.length, n, "asked no more");
  await w.hover("top-mark");
  assert.equal(text(w.byId("hint-text")), "rift is on another machine: comet watches this machine's spaces only", "its mark says so");
  await w.hover("top-mark", false);
  await w.key("w");
  assert(!w.core.calls.some(c => c[0] === "always") && text(w.byId("hint-text")) === "comet watches this machine's spaces only", "w asks nothing");
  await S.closeCopy(w.root);
  assert.deepEqual(w.core.seen, [], "no seen for it");
  noErrors(w);
}
{
  // running and no_space: what's wrong, plainly; asked again (3 s).
  for (const [setup, notice, hint] of [
    [core => { core.errors.next = ENGINE_WORDS.running; }, "Another comet-core serve is runninganother comet-core serve reads the watcher's pipes.",
      "Two comet-core serves: another comet-core serve reads the watcher's pipes · one serve at a time: stop the other one"],
    [core => { core.spaces.clear(); }, "comet-core doesn't know this spaceIt reads Herdr's spaces itself: a space made just now shows up in a moment.",
      "comet-core doesn't find this space among Herdr's spaces (a space made just now shows up in a moment) · asked again in 3 s"]]) {
    const w = await world({ pics: [CAT], start: false });
    setup(w.core);
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await w.frame();
    assert.equal(text(w.byId("map-notice")), notice);
    assert(plainHint(w).startsWith(hint), text(w.byId("comet-hint")));
    const n = nextsOf(w).length;
    await S.advance(3000);
    assert.equal(nextsOf(w).length, n + 1, "asked again 3 s on");
    noErrors(w);
  }
}
pass("comet-core slow, not ready or elsewhere: next says its 20 s wait and Herdr gives it 35 s; Herdr's own words read (\"took longer than N s and was stopped\": slow, the picture kept and said calmly, asked again; \"cannot run ...: No such file or directory\": not installed; another reason: can't be run), its prefix never shown; the mark's slow always goes back and says why; io said calmly and asked again in 1 s; other_machine: this machine only, asked no more; running and no_space said plainly");

// ---- nested views: a change redraws only its part ------------------------------
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const m = w.monitor(), name = v => v.constructor.name;
  await w.hover("file:src/diff.rs");
  assert.deepEqual(w.rendered.map(name), ["HintPart"], "a hover redraws the hint line only");
  await w.key("j");
  assert.deepEqual(w.rendered.map(name).sort(), ["InspPart", "MapPart"], "a step redraws the map and the Inspector");
  w.core.push({ ...picture("scene-rustc-scan") });
  await w.frame();
  assert.deepEqual(w.rendered.map(name).sort(), ["HintPart", "InspPart", "MapPart"], "a picture redraws the map, the Inspector and the hint line, not the top bar when it didn't change");
  w.core.push({ ...picture("scene-busiest"), unseen: 3 });
  await w.frame();
  assert(w.rendered.map(name).includes("TopPart"), "the top bar when its counts change");
  assert(!w.rendered.map(name).includes("Comet"), "never the whole monitor");
  // The map's render asks Herdr nothing (a copy redraws when what it read changes).
  w.h.reads.length = 0;
  m.relayout(); m.refresh({ map: true }, null);
  await w.frame();
  assert.deepEqual(w.h.reads.filter(r => r.phase === "render").map(r => r.name), [], "no Herdr reads in the map's render");
  noErrors(w);
  pass("nested views: a hover redraws the hint line alone, a key the map and the Inspector, a picture those (the top bar only when its counts change); the map's render reads nothing of Herdr's");
}

// ---- comet's settings window -----------------------------------------------------
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  await w.key("o");
  const spec = w.h.overlays.at(-1);
  // The window is another copy of the mod, with the props openOverlay gave it.
  const win = S.open(w.mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  const sdraw = async () => { await S.settle(); S.draw(win); return S.tree(win); };
  let t = await sdraw();
  const sid = id => t.all.find(n => S.idOf(n) === id);
  assert.deepEqual(w.core.calls.at(-1), ["settings"], "it reads comet-core settings");
  assert(text(sid("settings-sections")).includes("Watch") && text(sid("settings-sections")).includes("Map"), "sections Watch and Map");
  assert(text(sid("settings-row-kind-close")).startsWith("Exact changes"), "each kind with its name");
  assert(text(sid("settings-row-kind-close")).includes("about 14% of one core"), "and its cost in plain words");
  assert(text(sid("settings-row-kind-write")).includes("isn't installed"), "a kind whose watcher isn't installed says so");
  const click = async id => { w.bubble(sid(id), "on_click", { click_count: 1, modifiers: {} }, t); t = await sdraw(); };
  await click("settings-row-kind-close");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "kind", "close", "on"], "a click switches it: settings kind close on");
  assert(sid("settings-kind-close").kidsResolved.length === 1, "ticked once comet-core said so");
  const n = w.core.calls.length;
  await click("settings-row-kind-write");
  assert.equal(w.core.calls.length, n, "a kind that isn't installed can't be switched on");
  // Map: the trail's length.
  await click("settings-section-map");
  assert.equal(text(sid("settings-trail-value")), "8");
  await click("settings-trail-more");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "trail", "9"]);
  assert.equal(text(sid("settings-trail-value")), "9");
  await click("settings-trail-less");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "trail", "8"]);
  // Keys: - and + change it, h l the section, j k and Enter a kind.
  const key = async (k, key_char) => { const r = t.root; w.fire(r, "on_key_down", { key: k, keystroke: k, key_char, modifiers: {} }); t = await sdraw(); };
  await key("=", "+");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "trail", "9"], "+ (or =) one more");
  await key("-", "-");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "trail", "8"], "- one less");
  // At its ends (a window opened while comet-core says 2, then 50): never under 2 or over 50.
  for (const [end, id, k, ch] of [[2, "settings-trail-less", "-", "-"], [50, "settings-trail-more", "=", "+"]]) {
    w.core.settings.trail = end;
    const other = S.open(w.mod.main.default, { role: "settings", at: 1 });
    w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { role: "settings", at: 1, overlay: "ov9" };
    await S.settle(); S.draw(other);
    let ot = S.tree(other);
    const oid = x => ot.all.find(n => S.idOf(n) === x);
    w.bubble(oid("settings-section-map"), "on_click", { click_count: 1, modifiers: {} }, ot);
    await S.settle(); S.draw(other); ot = S.tree(other);
    assert.equal(text(oid("settings-trail-value")), String(end));
    const n2 = w.core.calls.length;
    w.bubble(oid(id), "on_click", { click_count: 1, modifiers: {} }, ot);
    w.fire(ot.root, "on_key_down", { key: k, keystroke: k, key_char: ch, modifiers: {} });
    await S.settle();
    assert.equal(w.core.calls.length, n2, end === 2 ? "never under 2" : "never over 50");
    await S.closeCopy(other);
  }
  S.setShared("comet.settings.top", spec.props.at);
  t = await sdraw();
  await key("h");
  await key("j");
  await key("enter");
  assert(!w.core.calls.some(c => c[0] === "settings" && c[1] === "kind" && c[2] === "write"), "Enter on a kind that isn't installed does nothing");
  await key("k");
  await key("enter");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "kind", "close", "off"], "Enter switches the row the keys are on");
  // A newer settings window closes this one.
  S.setShared("comet.settings.top", Date.now() + 5);
  t = await sdraw();
  assert(w.h.closedOverlays.includes("ov1"), "an older window closes itself");
  // Closed, Herdr gives the keyboard to the window: the monitor takes it back (shared comet.kb).
  const m = w.monitor();
  await w.frame(); await S.advance(1);
  w.h.keyboard = null;
  await w.frame(); await S.advance(1);
  assert(!m.kb.is_focused(), "(nothing has closed since)");
  await S.closeCopy(win);
  await w.frame(); await S.advance(1);
  assert(m.kb.is_focused(), "the monitor has the keyboard again once comet's settings close");
  const kbv = w.h.shared.get("comet.kb");
  assert(kbv && Object.keys(kbv).join() === "at" && near(kbv.at, w.h.clock, 2), `shared comet.kb is {at: ms}: ${JSON.stringify(kbv)}`);
  // The prefix mod sets it too, when its ^b bar closes over the monitor: a newer `at` takes the keyboard back,
  // one not newer than the last seen doesn't.
  w.h.keyboard = null;
  await S.advance(5);
  S.setShared("comet.kb", { at: Date.now() });
  await w.frame(); await S.advance(1);
  assert(m.kb.is_focused(), "the ^b bar closed over the monitor: the keyboard back");
  w.h.keyboard = null;
  S.setShared("comet.kb", { at: Date.now() - 60000 });
  await w.frame(); await S.advance(1);
  assert(!m.kb.is_focused(), "an older at: left as it is");
  // A kind that's on: its rate, digits in threes (Herdr's QuickJS has no Intl).
  Object.assign(w.core.settings.kinds[0], { on: true, rate: 12345.6 });
  const third = S.open(w.mod.main.default, { role: "settings", at: 3 });
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { role: "settings", at: 3, overlay: "ov12" };
  S.setShared("comet.settings.top", 3);
  await S.settle(); S.draw(third);
  let tt = S.tree(third);
  const tid = x => tt.all.find(n => S.idOf(n) === x);
  assert(text(tid("settings-row-kind-close")).includes("about 14% of one core · 12,346 events a second"), text(tid("settings-row-kind-close")));
  // A change that fails: what went wrong, above the settings as comet-core last gave them.
  w.core.mode = "missing";
  w.bubble(tid("settings-row-kind-close"), "on_click", { click_count: 1, modifiers: {} }, tt);
  await S.settle(); S.draw(third); tt = S.tree(third);
  assert(text(tid("settings-problem")).startsWith("comet-core isn't installed"), "the problem");
  assert(text(tid("settings-row-kind-close")).includes("12,346 events a second"), "and under it the rows, as they were");
  // A slow comet-core (31 s, past Herdr's 30 s): slow, not missing; nothing asked again.
  w.core.mode = "ok";
  w.core.sleep.settings = 31000;
  w.bubble(tid("settings-row-kind-close"), "on_click", { click_count: 1, modifiers: {} }, tt);
  await S.settle(); await S.advance(30100); await S.settle(); S.draw(third); tt = S.tree(third);
  assert.equal(text(tid("settings-problem")), "comet-core is slow to answerIt took longer than 30 s and was stopped: the settings below are as it last gave them");
  assert(text(tid("settings-row-kind-close")).includes("12,346 events a second"), "the rows as they were");
  w.core.sleep.settings = 0;
  w.bubble(tid("settings-row-kind-close"), "on_click", { click_count: 1, modifiers: {} }, tt);
  await S.settle(); S.draw(third); tt = S.tree(third);
  assert(!tid("settings-problem") && tid("settings-kind-close").kidsResolved.length === 0, "the next change that works clears it");
  await S.closeCopy(third);
  noErrors(w);
  pass("comet's settings window: opened from the gear or o, laid out like RAM's (sections Watch and Map); each kind with its name and cost, on or off by a click or Enter (settings kind KIND on|off), one whose watcher isn't installed says so and can't be switched on; the trail's length by - and + (settings trail N, 2 to 50); a kind's rate; a change that fails says why above the rows; closed, it sets shared comet.kb {at} and the monitor takes the keyboard back (as when the prefix mod's bar closes over it with a newer at)");
}

// ---- edges: an empty project, a big one, deep folders, long names, small windows ------
{
  const w = await world({ pics: [picture("empty")] });
  await w.frame();
  assert.equal(w.monitor().L.boxes.length, 0);
  assert(w.byId("frame") && w.byId("band"), "an empty project: its frame and the outside band");
  noErrors(w);
}
{
  const B = big();
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [2200, 1300] });
  const t = await w.frame();
  const L = w.monitor().L;
  assert.equal(L.boxes.length, 300, "300 file boxes");
  assert(L.boxes.every(b => b.w === 138 * U && b.h === 76 * U));
  assert.equal(L.circles.length, 15, "15 circles");
  for (const c of L.circles) {
    const box = L.where(c.pr.at);
    assert(c.x <= box.x + box.w && c.x >= box.x && c.y <= box.y + box.h && c.y >= box.y, `${c.pr.name}: on its last file`);
  }
  assert(L.trails.reduce((a, x) => a + x.steps.length, 0) >= 15 * 5, "their trails");
  noErrors(w);
}
{
  const D = deep();
  const w = await world({ spaces: [riftSpace({ id: D.space.id })], pics: [D] });
  await w.frame();
  const L = w.monitor().L, card = p => L.cards.find(c => c.path === p);
  assert.deepEqual(["app", "app/ui", "app/ui/forms"].map(p => card(p).kind), ["card", "card", "card"], "three levels of boxes");
  assert.equal(card("app/ui/forms/deeper").kind, "folded", "deeper: folded");
  const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  assert(inside(card("app/ui"), card("app")) && inside(card("app/ui/forms"), card("app/ui")) && inside(card("app/ui/forms/deeper"), card("app/ui/forms")), "boxes inside boxes");
  assert.equal(card("assets").kind, "folded", "a folder of 412 files: folded");
  assert(w.tree().all.some(n => text(n) === "412"), "its count on a badge");
  assert.deepEqual(["app", "app/ui", "app/ui/forms"].map(p => card(p).count), [10, 9, 8], "a folder counts every file under it, those in its folded folders too");
  await w.hover("dir:app");
  assert(text(w.byId("hint-text")).startsWith("app/ · 10 files"), text(w.byId("hint-text")));
  noErrors(w);
}
{
  // The box budget: past 300 file boxes the biggest folders fold, saying why; a click or l opens one again
  // (others fold instead), and it stays open.
  const B = big({ folders: 40, per: 24 });
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [2200, 1300] });
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p);
  assert.equal(B.files.filter(f => !f.folder).length, 972);
  assert(m.L.boxes.length <= 300 && m.L.boxes.length > 270, `${m.L.boxes.length} file boxes`);
  assert.equal(m.L.auto.size, 28, "28 folders folded");
  assert(card("dir00").kind === "folded" && card("dir00").count === 24 && card("dir39").kind === "card", "the first in name order of the biggest");
  await w.hover("dir:dir00");
  assert(text(w.byId("hint-text")).startsWith("dir00/ · 24 files, folded to keep the map quick"), text(w.byId("hint-text")));
  assert(text(w.byId("comet-hint")).includes("unfold"), "a click unfolds it");
  await w.hover("dir:dir00", false);
  await w.click("dir:dir00");
  assert.equal(card("dir00").kind, "card", "a click opens it");
  assert(m.L.boxes.some(b => b.path.startsWith("dir00/")) && m.L.boxes.length <= 300, "its files drawn, another folder folded instead");
  m.sel = "dir:dir05";
  await w.key("l");
  assert.equal(card("dir05").kind, "card", "l opens one too");
  assert(card("dir00").kind === "card" && m.L.boxes.length <= 300, "the one opened before stays open");
  assert(!w.core.calls.some(c => c.includes("--unfold")), "the box budget's folders open without asking comet-core (their files are in the picture)");
  noErrors(w);
}
{
  // Past 60 places outside, and past 300 files in the project's own folder: a box saying how many more.
  const B = big({ folders: 0, top: 450 });
  B.outside = Array.from({ length: 100 }, (_, i) => ({ path: `~/.out/place_${String(i).padStart(3, "0")}`, did: "read", last: B.at - i * 100, score: 1 }));
  B.alerts = [];
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [2200, 1300] });
  const L = w.monitor().L;
  assert.equal(L.oboxes.length, 59);
  assert.equal(text(w.byId("more:outside")), "+41 more");
  assert.equal(L.boxes.length, 299);
  assert.equal(text(w.byId("more:files")), "+151 more");
  await w.hover("more:outside");
  assert.equal(text(w.byId("hint-text")), "41 more places outside aren't drawn, to keep the map quick");
  await w.hover("more:outside", false);
  await w.hover("more:files");
  assert.equal(text(w.byId("hint-text")), "151 more files in the project's own folder aren't drawn, to keep the map quick");
  noErrors(w);
}
{
  // Trails of 50: each one's newest 8 steps a path apiece, the older ones in one path.
  const B = big({ trail: 50 });
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [2200, 1300] });
  const t = await w.frame(), L = w.monitor().L;
  const long = L.trails.filter(x => x.older);
  assert(long.length >= 10, `${long.length} long trails`);
  for (const x of long) assert(x.steps.length === 8 && x.older.segs.length >= 30 && x.crumbs.length === 8, `${x.id}: ${x.steps.length} + ${x.older.segs.length}`);
  const paths = t.all.filter(n => n.kind === "path" && opv(n, "path").calls.some(c => c[0] === "curve_to"));
  assert.equal(paths.length, L.trails.reduce((a, x) => a + x.steps.length + (x.older ? 1 : 0), 0), "a path a step, one for the older steps");
  const old = paths.find(n => opv(n, "path").calls.filter(c => c[0] === "curve_to").length >= 30);
  assert(old && opv(old, "path").dash, "the older steps dashed as the rest");
  assert.equal(opv(old, "path").calls.filter(c => c[0] === "move_to").length, 1, "joined end to end: one move, a curve a step");
  noErrors(w);
}
{
  const LN = picture("long-names");
  const w = await world({ pics: [LN] });
  await w.frame();
  const L = w.monitor().L, f = L.boxes.find(b => b.path.startsWith("src/xxx"));
  const name = w.tree().all.find(n => text(n).startsWith("xxxx") && has(n, "text_bg"));
  assert(text(name).endsWith("…") && text(name).length * 13 * U * 0.6 <= f.w - 28 * U + 0.01, "a long name is cut to fit its box, with …");
  await w.hover(f.id);
  assert(text(w.byId("hint-text")).startsWith(f.path) || text(w.byId("hint-text")).includes("…"), "the hint line has it");
  const tag = w.byId(`tag:${LN.procs[1].id}`);
  assert(text(tag).endsWith("…") && opv(tag, "w") <= 160 * U, "a long process name is cut on its tag");
  noErrors(w);
}
{
  // Nothing past an edge: at every size the map's parts stay inside the map's content (which scrolls).
  for (const pic of [CAT, picture("scene-busiest"), FAM, picture("long-names"), big()]) for (const [W, z] of [[700, 0.7], [900, 1], [1300, 1], [1800, 0.7], [2600, 1]]) {
    const w = await world({ spaces: [riftSpace({ id: pic.space.id })], pics: [pic], zoom: z, size: [W, 900] });
    const t = await w.frame(), L = w.monitor().L, content = w.byId("map-content", t);
    assert(near(opv(content, "w"), L.w) && near(opv(content, "h"), L.h));
    assert(has(w.byId("map-scroll", t), "overflow_scroll"), "the map scrolls when it's bigger than its room");
    const walk = (n, ox, oy) => {
      if (!n || typeof n === "string") return;
      const abs = has(n, "absolute"), x = ox + (abs ? opv(n, "left") ?? 0 : 0), y = oy + (abs ? opv(n, "top") ?? 0 : 0);
      const wd = opv(n, "w") ?? opv(n, "size"), ht = opv(n, "h") ?? opv(n, "size") ?? (opv(n, "text_size") ?? 0) * 1.3;
      if (abs && typeof wd === "number" && n.kind !== "path" && !String(S.idOf(n) ?? "").includes("#")) {
        const id = S.idOf(n) ?? "";
        // (A circle's glow and dots may spill a little past a box; its name tag stays inside the map.)
        if (!(id.startsWith("core:") || n.ops.some(o => o[0] === "rounded_full"))) assert(x >= -12 * U && y >= -12 * U && x + wd <= L.w + 12 * U && y + ht <= L.h + 12 * U, `${W}px at zoom ${z}: ${id || n.kind} at ${x},${y} ${wd}x${ht} is past the map's ${L.w}x${L.h}`);
      }
      for (const k of n.kidsResolved ?? n.kids) walk(k, abs ? x : ox, abs ? y : oy);
    };
    walk(content, 0, 0);
    for (const c of L.circles) assert(c.x >= 0 && c.y >= 0 && c.x <= L.w && c.y <= L.h, `${c.pr.name} inside`);
    for (const b of [...L.boxes, ...L.oboxes]) {
      const n = w.tree().all.find(x => has(x, "text_bg") && near(opv(x, "left"), b.x + 14 * U) && near(opv(x, "top"), b.y + 14 * U));
      assert(n && [...text(n)].length * 13 * U * 0.6 <= b.w - 28 * U + 0.01, `${b.path}'s name fits its box`);
    }
    const insp = w.monitor().inspW(), mapW = W / z - insp - 2 * 20 * U - 16 * U;
    assert(mapW > 0 && insp >= 180 * U, `${W}px: the Inspector and the map share the window`);
    noErrors(w);
  }
  pass("edges: an empty project; 300 boxes and 15 circles at their files; the box budget (300 file boxes, 60 outside, 8 paths a trail) and opening a folder it folded; three levels of boxes inside boxes, deeper folded; a folder of 412 files folded with its count; long names cut with … (the hint line has them); at 700 to 2600 px and zoom 0.7 and 1 nothing is past the map's edge (it scrolls) and every name fits its box");
}

{
  // Name tags stay inside the map at its right edge: 40 files in the project's own folder, a long-named
  // process on each, at map widths where the last box of a row is close to the edge.
  const TAGS = big({ folders: 0, top: 40 }), like = TAGS.procs[0];
  TAGS.procs = TAGS.files.filter(f => !f.folder).map((f, i) => ({ ...like, id: `${9100 + i}@${TAGS.at - 9000}`, pid: 9100 + i, name: `a-long-process-name-${i}`,
    at: f.path, trail: [[f.path, TAGS.at - 900]], running: true, ended: null, count: 1 }));
  TAGS.alerts = [];
  const w = await world({ spaces: [riftSpace({ id: TAGS.space.id })], pics: [TAGS], size: [2600, 900] });
  for (const width of [600, 790, 980, 1160, 1350, 1540]) {
    w.fire(w.byId("comet-map"), "on_size_change", { width, height: 700 });
    const t = await w.frame(), L = w.monitor().L;
    assert(near(L.w, width), `the map ${width} wide`);
    const tags = t.all.filter(n => String(S.idOf(n) ?? "").startsWith("tag:"));
    assert.equal(tags.length, 40);
    for (const n of tags) {
      const x = opv(t.parent.get(n), "left") + opv(n, "left");
      assert(x >= 0 && x + opv(n, "w") <= L.w, `${width}: ${S.idOf(n)} at ${x.toFixed(1)} to ${(x + opv(n, "w")).toFixed(1)}, past the map's ${L.w}`);
    }
  }
  noErrors(w);
  pass("name tags stay inside the map, at its right edge too");
}

// ---- the stub refuses what Herdr refuses -------------------------------------------
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  assert.throws(() => S.div().no_such_method(), /isn't a builder method/, "a method Herdr doesn't have");
  assert.throws(() => S.div().bg("red"), /#hex/, "a color that isn't #hex");
  assert.throws(() => S.div().w(NaN), /not a length/, "NaN as a length");
  assert.throws(() => S.div().rounded("50%"), /absolute length/);
  assert.throws(() => S.div().spring("color"), /can't move/);
  assert.throws(() => S.run("layout.switch", { nam: "ram" }), /takes no argument/);
  assert.throws(() => S.run("tab.new", { space: 3 }), /must be a string/);
  const e = S.div(); S.div().child(e);
  assert.throws(() => S.div().child(e), /used twice/);
  assert.throws(() => Math.max(...new Array(70000).fill(1)), /too many arguments/);
  let stale = null;
  S.call(w.monitor().top.view, "event", cx => { stale = cx; });
  assert.throws(() => stale.notify(), /no longer valid/);
  pass("the stub refuses what Herdr refuses: unknown builder methods, non-#hex colors, NaN lengths, % corners, motion on a property that can't move, run() arguments Herdr doesn't take, an element used twice, over 65,535 call arguments, a cx kept past its call");
}

console.log(`\n${passed} sections passed`);
