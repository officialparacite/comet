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

let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
const U = 1.25;
const at = n => ({ x: opv(n, "left"), y: opv(n, "top"), w: opv(n, "w") ?? opv(n, "size"), h: opv(n, "h") ?? opv(n, "size") });
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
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
  assert.deepEqual(w.core.calls.filter(c => c[0] === "next").slice(0, 2), [["next", "--space", RIFT], ["next", "--space", RIFT, "--after", String(CAT.seq)]],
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
  const badge = t.all.find(n => text(n) === "2,341" || text(n) === target.count.toLocaleString("en-US"));
  assert(badge, "a badge with the count");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/chevron.svg" && near(opv(n, "left"), target.x + 14 * U)), "a › before the name");
  pass("the scene: folded folders (target, .git) as a dot field: dashed rows in one paint_path, lit cells as small boxes, a count badge, a › before the name");

  // Outside: a dashed band under the frame, its title, the crossed-out eye with the hidden reads, the sensitive file red with a glow.
  const band = w.byId("band", t);
  assert(has(band, "border_dashed"), "the outside band is dashed");
  assert(opv(band, "top") > L.frame.y + L.frame.h, "under the frame");
  assert(text(band).startsWith("outside") && text(band).includes(CAT.hidden_reads.toLocaleString("en-US")), "outside, and how many library reads aren't drawn");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/eye-off.svg"));
  const key = L.oboxes.find(b => b.sensitive);
  assert.equal(L.oboxes[0], key, "a sensitive file comes first");
  const keyEl = w.byId(key.id, t);
  assert.deepEqual([opv(keyEl, "bg"), opv(keyEl, "border_color")], ["#1a0e0e", "#ff6b6b"], "a sensitive file is red");
  assert(t.all.some(n => near(opv(n, "left"), key.x - 5 * U) && near(opv(n, "top"), key.y - 5 * U) && String(opv(n, "bg")).startsWith("#ff6b6b")), "with a glow");
  const group = L.oboxes.find(b => b.count > 1);
  if (group) assert(t.all.some(n => text(n) === group.count.toLocaleString("en-US") && near(opv(n, "left"), group.x + 14 * U)), "a group's count badge");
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
  noErrors(w);
  pass("the hint line: what's under the pointer in words (the mockup's \"~/.ssh/id_ed25519 · read 4 s ago by cat (pid 5120), which kiro ran · outside rift\"), what a click does on the right; the keys when it's on nothing; a part's hint under a deeper one comes back");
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
  await w.click(`insp-child:${rustc.id}`);
  assert(text(insp()).startsWith("rustc ×12"), "a child row shows the child");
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
  for (const id of ["file:src/b.rs", "dir:src", "map-scroll", "comet-inspector", "comet-hint", "top-gear", "top-back", "top-mark"]) {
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
  await w.click("dir:target");
  await w.key("l");
  assert.equal(m.L.cards.find(c => c.path === "target").kind, "folded", "target stays folded: its files aren't in the picture");
  assert(text(w.byId("hint-text")).includes("folded by comet-core"), "and the hint line says why");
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
  // w and the mark: watched all the time, on and off (comet-core always ID on|off).
  await w.key("w");
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "always").at(-1), ["always", RIFT, "on"]);
  assert.equal(opv(w.byId("top-mark").kidsResolved[0], "src"), "mods/comet/icons/eye.svg", "the mark lit: watched all the time");
  await w.click("top-mark");
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "always").at(-1), ["always", RIFT, "off"], "a click on the mark flips it back");
  assert.equal(opv(w.byId("top-mark").kidsResolved[0], "src"), "mods/comet/icons/eye-off.svg");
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
  pass("the top bar: room for macOS's window buttons (100 points at any zoom), the space's name, missed N when the watcher dropped events, the red alert count, the always-watched mark, the gear and ← RAM");
}

// ---- ← RAM --------------------------------------------------------------------
{
  for (const [back, names, want] of [[null, undefined, "ram"], ["traveler", ["main", "ram", "comet", "traveler"], "traveler"], ["gone", undefined, "ram"],
    ["comet", undefined, "ram"], [null, ["main", "comet"], "main"]]) {
    const w = await world({ pics: [FAM], layouts: names });
    if (back) w.h.shared.set("comet.back", back);
    w.h.ran.length = 0;
    await w.click("top-back");
    assert.deepEqual(w.h.ran.filter(x => x.name === "layout.switch").map(x => x.args), [{ name: want }], `comet.back ${back}: back to ${want}`);
    w.h.ran.length = 0;
    await w.command("back");
    assert.deepEqual(w.h.ran.filter(x => x.name === "layout.switch").map(x => x.args), [{ name: want }], "the mod's own back command does the same");
    noErrors(w);
  }
  pass("← RAM: layout.switch to shared comet.back, or ram when it's unset, gone or comet itself (main when there's no ram)");
}

// ---- the loop: asking comet-core, and stopping --------------------------------
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const nexts = () => w.core.calls.filter(c => c[0] === "next");
  assert.deepEqual(nexts()[0], ["next", "--space", RIFT], "the first ask: the current picture");
  assert.deepEqual(nexts()[1], ["next", "--space", RIFT, "--after", String(CAT.seq)], "then: one newer than the one it has");
  assert.equal(w.h.execs[0].command, "/Users/owner/.local/bin/comet-core", "comet-core by its full path");
  assert.equal(w.core.refused.length, 0, "nothing comet-core would refuse");
  // A newer picture comes: it's drawn, and the next ask is after it.
  const newer = picture("scene-rustc-scan");
  w.core.push(newer);
  await w.frame();
  assert.equal(w.monitor().seq, newer.seq);
  assert.deepEqual(nexts().at(-1), ["next", "--space", RIFT, "--after", String(newer.seq)]);
  // The 20 s wait runs out: the same picture again, still fine.
  w.core.timeout();
  await w.frame();
  assert.equal(w.monitor().seq, newer.seq);
  // The engine started again: its pictures count from 1, and they're taken all the same.
  w.core.pictures.length = 0;
  const restarted = { ...picture("scene-busiest"), seq: 3 };
  w.core.push(restarted);
  w.core.timeout();
  await w.frame();
  assert.equal(w.monitor().seq, 3, "a picture from an engine that started again is drawn");
  assert.equal(w.monitor().L.oboxes.length, restarted.outside.length);
  assert.deepEqual(nexts().at(-1), ["next", "--space", RIFT, "--after", "3"], "and asked after");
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
  // It stops: the map says so again.
  w.core.mode = "no_engine";
  w.core.push(newerOf(CAT));
  await w.frame();
  noErrors(w);
}
function newerOf(p) { return { ...p, seq: p.seq + 1000 }; }
{
  const w = await world({ pics: [CAT], mode: "missing" });
  await w.frame();
  assert.equal(text(w.byId("map-notice")), "comet-core isn't installedIt should be at ~/.local/bin/comet-core.");
  assert(text(w.byId("comet-hint")).includes("link core/target/release/comet-core to ~/.local/bin/comet-core"), "the hint line says how to install it");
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
pass("the loop: comet-core by its full path, next --space ID then --after SEQ, the newest picture kept; no_engine and a missing comet-core each a line on the map and how to fix it on the hint line, asked again (3 s, 10 s); another machine's space and no space: nothing asked; closing sends seen and stops; a hidden window asks slowly");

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
  noErrors(w);
  pass("comet's settings window: opened from the gear or o, laid out like RAM's (sections Watch and Map); each kind with its name and cost, on or off by a click or Enter (settings kind KIND on|off), one whose watcher isn't installed says so and can't be switched on; the trail's length by - and + (settings trail N, 2 to 50)");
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
  for (const pic of [CAT, picture("scene-busiest"), FAM, big()]) for (const [W, z] of [[700, 0.7], [900, 1], [1300, 1], [1800, 0.7], [2600, 1]]) {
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
        if (!(id.startsWith("core:") || id.startsWith("tag:") || n.ops.some(o => o[0] === "rounded_full"))) assert(x >= -12 * U && y >= -12 * U && x + wd <= L.w + 12 * U && y + ht <= L.h + 12 * U, `${W}px at zoom ${z}: ${id || n.kind} at ${x},${y} ${wd}x${ht} is past the map's ${L.w}x${L.h}`);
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
  pass("edges: an empty project; 300 boxes and 15 circles at their files; three levels of boxes inside boxes, deeper folded; a folder of 412 files folded with its count; long names cut with … (the hint line has them); at 700 to 2600 px and zoom 0.7 and 1 nothing is past the map's edge (it scrolls) and every name fits its box");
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
