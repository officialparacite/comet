// Part T2 (round 2, Dec 11 2026): the tree from / (tree.js), and the safety limit (main.js treeLay).
// One tree from `/` with ~/ and $TMPDIR/ at their real places (the picture's space.home, space.tmp), single-folder chains
// as one row, no nesting limit; two trees at rest and a space's row joining while a live path reaches it; several spaces;
// row life (comet.rowlife: the meter the life left, rows gone at their end); fold back (comet.foldto) with folders opened
// by hand listing the engine's ls; busy folders (over 40 live rows, reopening under 30; none opens in place); the safety
// limit's steps; surviving rows kept (L.how). Made-up names only.
//   node tests/mod/t2.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-t2.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { world, S, MOD, text, opv } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-t2."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(here, "stub.mjs")).href;
for (const f of readdirSync(MOD).filter(f => f.endsWith(".js")))
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB))
    .replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB)).replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
const load = name => import(pathToFileURL(join(RUN, `${name}.mjs`)).href);
const TR = await load("tree"), LF = await load("life");
const { treeLayout } = TR;
let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };

// ---- made-up places and pictures ----------------------------------------------------------------------------------
const AT = 1_900_000_000_000, HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T", PROJ = `${HOME}/Repos/proj`;
const space = (o = {}) => ({ id: "sp-proj", name: "proj", folder: PROJ, home: HOME, tmp: TMP, ...o });
const procs = [{ id: "p1", name: "rg", pid: 11 }, { id: "p2", name: "cargo", pid: 12 }];
const touch = (path, t, did = "read", by = "p1", x = {}) => ({ path, did, last: t, who: [[by, did, 1, t]], ...x });
const pic = (files = [], outside = [], o = {}) => ({ seq: o.seq ?? 1, at: o.at ?? AT, space: o.space ?? space(), procs, alerts: o.alerts ?? [], files, outside, ...o.more });
const lay = (p, o = {}) => treeLayout(p, { now: o.now ?? p.at, ...o });
const keys = L => L.rows.map(r => r.key);
const named = L => L.rows.map(r => `${"  ".repeat(r.depth)}${r.name}${r.gray ? " ~gray" : ""}${r.listed ? " ~listed" : ""}${r.busy ? ` ~busy${r.busy.count}` : ""}`).join("\n");

// ---- 1. one tree from /: ~/ and $TMPDIR/ at their real places, chains as one row, no nesting limit ---------------------
{
  const p = pic([], [touch("~/projects/testing/src/main.c", AT - 500), touch("$TMPDIR/build/x.o", AT - 400, "write"), touch("/etc/hosts", AT - 300)]);
  const L = lay(p);
  const root = L.rows[0];
  assert.equal(root.key, "/", "the tree from / first");
  assert(root.pinned === true && root.depth === 0 && L.root === root, "/ pinned, the root (L.root)");
  const home = L.row.get("~/projects/testing/src");
  assert(home, `the home chain one row, down to the last folder holding one folder (${keys(L)})`);
  assert.equal(home.name, "~/projects/testing/src", "its words: ~/ where the home folder starts");
  assert.equal(home.path, "~/projects/testing/src", "its path display-mapped");
  assert.equal(home.real, `${HOME}/projects/testing/src`, "its real place");
  assert.deepEqual(home.chain, ["/Users", "~", "~/projects", "~/projects/testing", "~/projects/testing/src"], "the folders it joins, from the top");
  assert.equal(home.parent, "/", "a row of /");
  const file = L.row.get("~/projects/testing/src/main.c");
  assert(file && file.parent === home.key && file.depth === 2 && file.kind === "file" && file.live, "the file its own row under the chain");
  const tmp = L.row.get("$TMPDIR/build");
  assert(tmp && tmp.name === "$TMPDIR/build" && tmp.parent === "/" && tmp.real === `${TMP}/build`, `$TMPDIR at its real place, chained (${named(L)})`);
  assert(L.row.get("/etc") && L.row.get("/etc/hosts")?.path === "/etc/hosts", "/etc/hosts under /etc");
  assert.equal(L.rowOf.get("~/projects/testing/src/main.c"), "~/projects/testing/src/main.c", "rowOf: the picture's path -> its row");
  // (A second thing inside splits the chain.)
  const L2 = lay(pic([], [...p.outside, touch("~/projects/testing/lib/util.c", AT - 200)]), { before: L });
  assert(L2.row.get("~/projects/testing") && L2.row.get("~/projects/testing/src") && L2.row.get("~/projects/testing/lib"), `split: testing, then src and lib (${keys(L2)})`);
  assert.equal(L2.row.get("~/projects/testing").name, "~/projects/testing", "the chain now ends at testing");
  assert.equal(L2.row.get("~/projects/testing/src").name, "src", "src a row of its own");
  // (No nesting limit: a file 14 folders deep is its own row, its folders one chain.)
  const deep = "src/a/b/c/d/e/f/g/h/i/j/k/l/m/deep.rs";
  const L3 = lay(pic([touch(deep, AT - 100)]), { nest: 1 });
  assert(L3.row.get(deep)?.kind === "file", `the deep file its own row, whatever the nesting (${keys(L3)})`);
  assert.equal(L3.row.get("src/a/b/c/d/e/f/g/h/i/j/k/l/m").name, "src/a/b/c/d/e/f/g/h/i/j/k/l/m", "its folders one chain row");
  // (An engine before E8: ~ and $TMPDIR stand as folders of / of their own.)
  const L4 = lay(pic([], [touch("~/.zshenv", AT - 100)], { space: space({ home: undefined, tmp: undefined }) }));
  assert(L4.row.get("~")?.name === "~" && L4.row.get("~").parent === "/", "no home given: ~ a row of /");
  pass("one tree from /: ~/ and $TMPDIR/ at their real places (space.home, space.tmp), single-folder chains one row (their words and keys), split when a second thing shows inside, no nesting limit, rowOf by the picture's path");
}

// ---- 2. two trees at rest; a space's row joins while a live path reaches it; several spaces --------------------------
{
  const rest = lay(pic());
  assert.deepEqual(keys(rest), ["/", ""], "at rest: / alone, the space's row alone");
  const sp = rest.row.get("");
  assert(sp.space === "sp-proj" && sp.depth === 0 && sp.parent === null && sp.name === "~/Repos/proj" && sp.path === "~/Repos/proj", "the space's row: its whole place");
  assert(rest.spaces.length === 1 && rest.spaces[0].joined === false && rest.spaces[0].row === sp, "L.spaces: standing alone");
  const live = lay(pic([touch("src/lib.rs", AT - 100)]), { before: rest });
  const js = live.row.get("");
  assert(live.spaces[0].joined === true && js.parent === "/" && js.depth === 1, `joined: the space's row at its real place in the tree from / (${named(live)})`);
  assert.equal(js.name, "~/Repos/proj", "its words from /");
  assert.equal(live.rows.filter(r => r.key === "").length, 1, "never shown twice");
  assert.equal(live.row.get("src/lib.rs").parent, "src", "its files below it");
  assert.equal(js, sp, "the same row object, now joined");
  const after = lay(pic([touch("src/lib.rs", AT - 100)], [], { at: AT + 11_000 }), { before: live, foldto: "top" });
  assert.deepEqual(keys(after), ["/", ""], "the path dead: standing alone again");
  // (A path beside the space in the home folder splits ~: the space's row under ~ as Repos/proj.)
  const both = lay(pic([touch("src/lib.rs", AT - 100)], [touch("~/notes/todo.md", AT - 100)]));
  assert(both.row.get("~") && both.row.get("").parent === "~" && both.row.get("").name === "Repos/proj", `~ split: the space's row inside it (${named(both)})`);
  // (Several spaces, C2's merged picture: each one's row; the second's paths spelled from / or ~/.)
  const two = pic([], [touch("~/Repos/other/app.py", AT - 100)], { more: { spaces: [space(), { id: "sp-other", name: "other", folder: `${HOME}/Repos/other` }] } });
  const L2 = lay(two);
  const o = L2.row.get("~/Repos/other");
  assert(o && o.space === "sp-other" && L2.spaces.find(s => s.id === "sp-other").joined, `the second space joined by its live file (${named(L2)})`);
  assert(L2.row.get("")?.depth === 0 && !L2.spaces[0].joined, "the first standing alone");
  assert.equal(L2.row.get("~/Repos/other/app.py").parent, "~/Repos/other", "its file under it");
  const whole = lay(pic([touch("src/old.rs", AT - 60_000)]), { visible: { gray: true } });
  assert(!whole.spaces[0].joined && whole.row.get("src/old.rs")?.parent === "src" && whole.row.get("").depth === 0, "a dead path (the whole space shown) joins nothing");
  pass("two trees at rest (/ and the space's row, both always); a live path inside joins the space's row at its real place (the same row, never twice), alone again when it dies; ~ split puts it inside; several spaces each their row");
}

// ---- 3. row life: the meter the life left, gone at its end, comet.rowlife -------------------------------------------
{
  const p = pic([touch("src/a.rs", AT - 2500)]);
  const L = lay(p, { rowlife: 10 });
  const r = L.row.get("src/a.rs");
  assert(r.live && Math.abs(r.meter - 0.75) < 1e-9 && r.ticks === 8 && r.ends === AT - 2500 + 10_000, `alive 7.5 s more: meter 0.75, ends at its last touch + 10 s (${r.meter}, ${r.ticks}, ${r.ends})`);
  assert(Math.abs(r.goal - 0.65) < 1e-9, "the meter a second on (its glide's goal)");
  assert.equal(L.row.get("src").ends, r.ends, "a folder's end its last one's");
  assert(L.row.get("/").ends === Infinity && L.row.get("").ends === Infinity, "/ and the space's row never end");
  assert(!lay(p, { rowlife: 10, now: AT + 7600, foldto: "top" }).row.get("src/a.rs"), "gone after its row life");
  assert(lay(p, { rowlife: 30, now: AT + 7600 }).row.get("src/a.rs")?.live, "comet.rowlife 30: still alive");
  assert.equal(TR.rowLifeOf(undefined), 10, "10 s by default");
  // (life.js: a row's end is its own, not its members' ticks.)
  const ends = LF.endsOf(L, () => AT + 60_000);
  assert.equal(ends.get("src/a.rs"), r.ends, "endsOf: the row's own end");
  // (Nothing exempt: a sensitive file and an alerted one die too.)
  const s = lay(pic([touch("secret.pem", AT - 9000, "read", "p1", { sensitive: true })], [], { alerts: [{ path: "secret.pem" }] }), { now: AT + 1500, foldto: "top" });
  assert(!s.row.get("secret.pem"), "a sensitive, alerted file's row goes at its end too");
  pass("row life: a path lives comet.rowlife s after its last touch (10 by default), its meter the life left and its goal a second on, its end on the row (life.js endsOf takes it), / and the space's rows never end, nothing else exempt");
}

// ---- 4. fold back: the first N levels gray (comet.foldto), folders opened by hand, the engine's ls as listed rows -------
{
  // (A run: src/lib.rs and target/debug/x.d in the space, ~/projects/testing/main.c outside; then all of it dead.)
  const files = [touch("src/lib.rs", AT - 900), touch("target/debug/x.d", AT - 800, "write", "p2"), touch("src/deep/y.rs", AT - 700)];
  const outside = [touch("~/projects/testing/main.c", AT - 600)];
  const run = (foldto, o = {}) => {
    const L1 = lay(pic(files, outside), { foldto, ...o });
    return lay(pic(files, outside, { at: AT + 10_000 }), { before: L1, foldto, ...o });
  };
  const one = run(1);
  assert.deepEqual(one.rows.filter(r => r.gray).map(r => r.key).sort(), ["src", "target/debug", "~"], `1 level: each tree's first level gray (/'s ~, the space's src and target/debug) (${named(one)})`);
  assert(one.row.get("~").parent === "/" && one.row.get("src").parent === "", "each under its own tree's root");
  assert(one.row.get("src").gray && one.row.get("src").parent === "" && !one.row.get("src/lib.rs"), "its rows below gone");
  assert(one.row.get("target/debug").name === "target/debug", "a chain kept with its words");
  assert(one.rows.every(r => !r.gray || (!r.live && r.by === null && r.ends === Infinity)), "gray rows: no light, no end");
  assert.equal(one.spaces[0].joined, false, "the space standing alone again");
  const top = run("top");
  assert.deepEqual(keys(top), ["/", ""], "the top: nothing kept");
  const two = run(2);
  assert(two.row.get("src/lib.rs")?.gray && two.row.get("src/deep")?.gray && !two.row.get("src/deep/y.rs"), `2 levels: src's rows gray, nothing deeper (${named(two)})`);
  const three = run(3);
  assert(three.row.get("src/deep/y.rs")?.gray, "3 levels: y.rs too");
  // (Opened by hand: stays open, its dead rows gray, its listing's other entries listed; never the space twice.)
  const ls = { "": { entries: [{ name: "src", dir: true }, { name: "README.md", dir: false }, { name: "docs", dir: true }] },
    "src": { entries: [{ name: "lib.rs", dir: false }, { name: "main.rs", dir: false }, { name: "deep", dir: true }] } };
  const hand = run(1, { open: { "": true, "src": true }, listed: ls });
  const kids = hand.rows.filter(r => r.parent === "").map(r => `${r.key}${r.gray ? ":gray" : r.listed ? ":listed" : ""}`);
  assert.deepEqual(kids, ["src:gray", "target/debug:gray", "docs:listed", "README.md:listed"], `the space opened by hand: gray then listed (${named(hand)})`);
  assert(hand.row.get("").manual && hand.row.get("").open, "the space's row opened by hand");
  const src = hand.rows.filter(r => r.parent === "src").map(r => `${r.key}${r.gray ? ":gray" : r.listed ? ":listed" : ""}`);
  assert.deepEqual(src, ["src/deep:gray", "src/lib.rs:gray", "src/main.rs:listed"], "src opened by hand: every dead row of it gray (any level), then its listing");
  assert(hand.row.get("src/main.rs").listed && !hand.row.get("src/main.rs").gray && hand.row.get("src/main.rs").real === `${PROJ}/src/main.rs`, "a listed row: untouched, its real place");
  // (/ opened by hand with the space's folder's parent listed: the space itself never listed in the tree from /.)
  const rootLs = lay(pic(), { open: { "/": true, "~/Repos": true }, listed: { "/": { entries: [{ name: "Users", dir: true }, { name: "etc", dir: true }] } } });
  assert(rootLs.row.get("/Users")?.listed && rootLs.row.get("/etc")?.listed, `/ opened by hand lists / (${named(rootLs)})`);
  const up = lay(pic(), { open: { "/": true, "/Users": true, "~": true, "~/Repos": true }, listed: { "/": { entries: [{ name: "Users", dir: true }] }, "/Users": { entries: [{ name: "owner", dir: true }] },
    "~": { entries: [{ name: "Repos", dir: true }] }, "~/Repos": { entries: [{ name: "proj", dir: true }, { name: "other", dir: true }] } } });
  assert(up.row.get("~/Repos/other")?.listed && up.rows.filter(r => r.key === "").length === 1 && up.row.get("").depth === 0, `the space's folder not listed under its parent (${named(up)})`);
  // (The newest words of a subtree win: ~/notes first (one chain row of /), then only ~/todo.md (~ itself the row); dead: ~.)
  const s1 = lay(pic([], [touch("~/notes/a.md", AT - 100)]), { foldto: 1 });
  assert(s1.row.get("~/notes")?.parent === "/", "(the chain a row of / first)");
  const s2 = lay(pic([], [touch("~/todo.md", AT + 5000)], { at: AT + 5000 }), { before: s1, foldto: 1 });
  // ((T2b) the lead's answer 2: a chain split keeps the old branch gray under the new chain row, as video 21 draws it.)
  assert(s2.row.get("~")?.parent === "/" && s2.row.get("~/notes")?.gray && s2.row.get("~/notes").parent === "~" && s2.row.get("~/notes").name === "notes", `(then ~ the row, the old chain gray under it: ${named(s2)})`);
  const s3 = lay(pic([], [touch("~/todo.md", AT + 5000)], { at: AT + 16_000 }), { before: s2, foldto: 1 });
  assert.deepEqual(s3.rows.filter(r => r.parent === "/").map(r => r.key), ["~"], `the newest words kept, the older row of that subtree gone (${named(s3)})`);
  // (A listing kept for a folder no longer opened by hand: not shown.)
  assert(!run(1, { listed: ls }).rows.some(r => r.listed), "no listed rows under a folder not opened by hand");
  // (The 🧹: the gray rows forgotten.)
  one.clearKept();
  assert.deepEqual(keys(lay(pic(files, outside, { at: AT + 12_000 }), { before: one, foldto: 1 })), ["/", ""], "clearKept: no gray rows after");
  assert.equal(TR.foldToOf(undefined), 1, "1 level by default");
  pass("fold back: 1 level keeps each tree's first level gray (chains with their words), the top none, 2 and 3 more levels; folders opened by hand stay open, their dead rows gray and the ls entries listed (real places), a space never listed twice; clearKept forgets them");
}

// ---- 5. busy folders: over 40 live rows fold (deepest first), reopen under 30, never /, a space's folder or a sensitive one
{
  const many = (n, t = AT - 100, dir = "target/debug/deps") => Array.from({ length: n }, (_, i) => touch(`${dir}/lib${String(i).padStart(3, "0")}.rlib`, t - i, "write", "p2"));
  const L = lay(pic([...many(45), touch("target/debug/build.log", AT - 50, "write", "p2"), touch("src/main.rs", AT - 50)]));
  const deps = L.row.get("target/debug/deps");
  assert(deps?.busy && deps.busy.count === 45 && deps.busy.kinds.write === 45, `deps folded busy: its live count and kinds (${named(L)})`);
  assert(deps.busy.meter > 0.98 && deps.members.length === 45 && !L.row.get("target/debug/deps/lib000.rlib"), "its meter (the life left), every file its member, none a row");
  assert(L.row.get("target/debug")?.busy === null && L.row.get("target/debug/build.log"), "deepest first: target/debug stays open around it");
  assert.equal(L.rowOf.get("target/debug/deps/lib007.rlib"), "target/debug/deps", "rowOf: a busy row's files");
  const sub = lay(pic(Array.from({ length: 45 }, (_, i) => touch(`out/${"abcdefghi"[i % 9]}x/f${i}.o`, AT - 100 - i, "write", "p2"))));
  assert.equal(sub.row.get("out")?.busy?.count, 45, "its count the live files (45), not its rows (54)");
  // (Reopens only under 30: 35 live stays folded, 29 opens.)
  // (The layout before is used up by the next: its rows are the next one's.)
  const L35 = lay(pic(many(35)), { before: L });
  assert(L35.row.get("target/debug/deps")?.busy, "35 after being folded: still folded");
  // ((MOD-2C4c) Ten of its files gone, still folded: its kinds and members the 35 left, as its count (keptPatch).)
  const d35 = L35.row.get("target/debug/deps");
  assert(d35.busy.count === 35 && d35.busy.kinds.write === 35 && d35.members.length === 35, `35 after being folded: its kinds and members the 35 left (${JSON.stringify(d35.busy.kinds)}, ${d35.members.length} members)`);
  const L29 = lay(pic(many(29)), { before: L35 });
  assert(!L29.row.get("target/debug/deps")?.busy && L29.row.get("target/debug/deps/lib000.rlib"), "29: open again");
  assert(!lay(pic(many(35))).row.get("target/debug/deps")?.busy, "35 never folded: open");
  // (Never folded: a folder holding a sensitive file, a space's folder and its parents, /, one opened by hand or in place.)
  const sens = lay(pic([...many(45), touch("target/debug/deps/key.pem", AT - 10, "read", "p1", { sensitive: true })]));
  assert(!sens.row.get("target/debug/deps")?.busy && sens.row.get("target/debug/deps/key.pem"), "a sensitive file inside: open");
  const red = sens.row.get("target/debug/deps"), own = sens.row.get("target/debug/deps/key.pem");
  assert(red.sensIn && red.color === sens.row.get("target/debug/deps").color && !red.sens && own.sens && own.color === red.color && sens.row.get("").sensIn, "the folders above it red too (sensIn), the file its own sens");
  const deadKey = lay(pic([touch("keys/old.pem", AT - 60_000, "read", "p1", { sensitive: true }), touch("keys/new.txt", AT - 100)]), { visible: { gray: true } });
  assert(deadKey.row.get("keys/old.pem") && !deadKey.row.get("keys").sensIn && deadKey.row.get("keys").color !== deadKey.row.get("keys/old.pem").color, "a dead sensitive file (the whole space shown) leaves its folder its toucher's colour");
  const flat = lay(pic(many(45, AT - 100, "")));
  assert(!flat.row.get("")?.busy && flat.rows.length > 45, "the space's folder never folds");
  // ((M6) T2's in-place opening is gone (R2F-b's hover list shows a busy folder's rows): an old busyOpen option opens nothing.)
  assert(lay(pic(many(45)), { busyOpen: new Set(["target/debug/deps"]) }).row.get("target/debug/deps")?.busy, "no busy folder opens in place (busyOpen is no option now)");
  assert(!lay(pic(many(45)), { open: { "target/debug/deps": true } }).row.get("target/debug/deps")?.busy, "opened by hand: open");
  assert(L.busyKeys.has("target/debug/deps"), "L.busyKeys: the folders folded busy");
  const jobs = (alive) => pic([0, 1, 2].map(i => touch(`jobs/job-${i}1/a.txt`, i < alive ? AT - 100 : AT - 60_000)));
  assert(lay(jobs(3)).rows.some(r => r.group === 3 && r.name === "job-\u2026"), "numbered folders, 3 alive: one group row");
  assert(!lay(jobs(2), { visible: { gray: true } }).rows.some(r => r.group > 0), "2 alive of 3 shown: no group");
  pass("busy folders: over 40 live rows fold into one row {count, kinds, meter} (every file its member), deepest first, reopening under 30; never a folder holding a sensitive file, the space's folder, one opened by hand; none opens in place");
}

// ---- 6. the safety limit's step 2 (O.cap): each folder's newest rows, the rest one "+N more" row -------------------
{
  const files = Array.from({ length: 8 }, (_, i) => touch(`src/f${i}.rs`, AT - 1000 + i * 100));
  const L = lay(pic([...files, touch("src/keep.pem", AT - 5000, "read", "p1", { sensitive: true })]), { cap: 5 });
  const kids = L.rows.filter(r => r.parent === "src");
  const more = L.row.get("src/\u2064more");
  assert(more && more.kind === "more" && more.more === 4 && more.name === "+4 more" && more.parent === "src", `+N more: the 4 left out (${named(L)})`);
  assert.deepEqual(kids.filter(r => r.kind === "file").map(r => r.key).sort(), ["src/f4.rs", "src/f5.rs", "src/f6.rs", "src/f7.rs", "src/keep.pem"], "the newest and the sensitive one shown");
  assert.deepEqual(more.members.slice().sort(), ["src/f0.rs", "src/f1.rs", "src/f2.rs", "src/f3.rs"], "its members the files left out");
  assert.equal(L.rows[L.rows.length - 1], more, "after the folder's rows");
  assert.equal(L.rowOf.get("src/f0.rs"), "src/\u2064more", "rowOf: a file left out -> the +N more row");
  assert(lay(pic(files), { cap: 5, busyOpen: new Set(["src"]) }).row.get("src/\u2064more"), "(M6) no folder is opened in place: the cap holds for every folder");
  assert(!lay(pic(files)).row.get("src/\u2064more"), "no cap: every row");
  pass("the safety limit's step 2: each folder shows its newest CAP rows (and any sensitive one), the rest one \"+N more\" row holding them (rowOf), in every folder");
}

// ---- 7. surviving rows kept from the layout before (L.how: fresh, kept, patched) -------------------------------------
{
  const p1 = pic([touch("src/a.rs", AT - 300), touch("src/b.rs", AT - 200)]);
  const L1 = lay(p1);
  assert.equal(L1.how, "fresh", "no layout before: fresh");
  const a = L1.row.get("src/a.rs"), rows1 = L1.rows;
  const L2 = lay(p1, { before: L1, now: AT + 100 });
  assert(L2.how === "kept" && L2.rows === rows1 && L2.row.get("src/a.rs") === a, "the same rows: kept (the same array and objects)");
  assert(a.ticks === Math.ceil((10_000 - 400) / 1000), "their lights the new ones");
  const L3 = lay(pic([...p1.files, touch("src/c.rs", AT + 150)]), { before: L2, now: AT + 200 });
  assert(L3.how === "patched" && L3.row.get("src/a.rs") === a && a.id === "row:src/a.rs" && L3.row.get("src/c.rs"), "a row more: patched, the others the same objects and ids");
  assert.equal(L3.rows.indexOf(a), 3, "moved to its place");
  const other = lay(pic(p1.files, [], { space: space({ id: "sp-x" }) }), { before: L3 });
  assert(other.how === "fresh" && other.row.get("src/a.rs") !== a, "another space: fresh");
  pass("surviving rows keep their objects and ids from the layout before (L.how kept: the same rows array; patched: rows came or went), another space fresh");
}

// ---- 7b. (T2b) gray rows' +N (checklist 28), a split chain's old branch gray under the new chain row (checklist 6) ----
{
  // (Video 21: rg reads ~/projects/testing's main.c and util.c; they die and fold back to `~/projects/testing/` gray +2;
  // nvim writes ~/projects/notes.md: `~/projects/` live with `testing/` gray (+2) and notes.md under it.)
  const rg = [touch("~/projects/testing/src/main.c", AT - 500), touch("~/projects/testing/lib/util.c", AT - 400)];
  const L1 = lay(pic([], rg));
  const L2 = lay(pic([], rg, { at: AT + 11_000 }), { before: L1 });
  const g = L2.row.get("~/projects/testing");
  assert(g?.gray && g.name === "~/projects/testing" && g.folded === 2 && g.meter === 0, `folded back: ~/projects/testing gray +2, no meter (${named(L2)}; +${g?.folded})`);
  const L3 = lay(pic([], [...rg, touch("~/projects/notes.md", AT + 20_000, "write", "p2")], { at: AT + 20_000 }), { before: L2 });
  const pr = L3.row.get("~/projects"), t = L3.row.get("~/projects/testing"), n = L3.row.get("~/projects/notes.md");
  assert(pr && !pr.gray && pr.live && pr.parent === "/" && pr.name === "~/projects", `split: ~/projects live under / (${named(L3)})`);
  assert(t?.gray && t.parent === "~/projects" && t.name === "testing" && t.folded === 2 && t.depth === pr.depth + 1, `the old branch stays gray under it: testing +2 (${named(L3)})`);
  // ((P2, item 4) The real-data videos' order (30, real-wide at 16 and 26 s, 36 at 26 s; manim real_view2/3 flatten): a
  // folder's live rows first, then its gray ones by name; video 21 at 29.5 s (designed) drew testing/ above notes.md.)
  assert(n?.live && n.parent === "~/projects" && L3.rows.indexOf(n) < L3.rows.indexOf(t), `notes.md (live) under it before testing (gray) (${named(L3)})`);
  const L3b = lay(pic([], [...rg, touch("~/projects/notes.md", AT + 20_000, "write", "p2")], { at: AT + 21_000 }), { before: L3 });
  assert(L3b.row.get("~/projects/testing")?.gray && L3b.row.get("~/projects/testing").parent === "~/projects", `and stays there in the layouts after (${named(L3b)})`);
  const L4 = lay(pic([], [...rg, touch("~/projects/notes.md", AT + 20_000, "write", "p2")], { at: AT + 31_000 }), { before: L3b });
  const pg = L4.row.get("~/projects");
  assert(pg?.gray && pg.folded === 3 && !L4.row.get("~/projects/testing"), `all dead: ~/projects gray +3, its insides folded in (${named(L4)}; +${pg?.folded})`);
  // (Video 24: the space's .git/ +6 and target/debug/ +2 gray; a gray file shows none; the whole path counts the same.)
  const git = ["index", "HEAD", "config", "refs/heads/main", "packed-refs", "info/exclude"].map((f, i) => touch(`.git/${f}`, AT - 900 + i));
  const tgt = [touch("target/debug/herdr-x", AT - 300, "create", "p2"), touch("target/debug/herdr-x.d", AT - 290, "create", "p2")];
  const own = touch("src/err.rs", AT + 10_000, "write", "p2");
  const S1 = lay(pic([...git, ...tgt, touch("src/lib.rs", AT - 200), touch("Cargo.toml", AT - 250), own]));
  for (const V of [null, { held: new Set(["\u0000none"]) }]) {
    const S2 = lay(pic([...git, ...tgt, touch("src/lib.rs", AT - 200), touch("Cargo.toml", AT - 250), own], [], { at: AT + 11_000 }), { before: S1, visible: V });
    const gr = k => S2.row.get(k);
    assert(gr(".git")?.gray && gr(".git").folded === 6 && gr("target/debug")?.gray && gr("target/debug").folded === 2, `.git +6, target/debug +2 (${V ? "whole path" : "index"}: ${named(S2)}; ${gr(".git")?.folded} ${gr("target/debug")?.folded})`);
    assert(gr("Cargo.toml")?.gray && gr("Cargo.toml").folded === 0 && gr("src")?.live && !gr("src/lib.rs"), `a gray file shows no +N; src's dead file folded away (level 2) (${named(S2)})`);
    // ((P2, item 4) The real-data videos' order: the live rows first (src), then the gray ones by name, folders and files
    // mixed (real-wide 16 s: src/, target/ then .git/, .gitignore, Cargo.lock …); video 24 at 26 s (designed) merged them.)
    assert.deepEqual(S2.rows.filter(r => r.parent === "").map(r => r.key), ["src", ".git", "Cargo.toml", "target/debug"], `the live rows first, then the gray ones by name (real-wide 16 s) (${named(S2)})`);
  }
  // (A gray folder of the tree from / holding the space's folder: its +N leaves out the space's own files (its tree shows them).)
  for (const V of [null, { held: new Set(["\u0000none"]) }]) {
    const H1 = lay(pic([touch("src/a.rs", AT - 100)], [touch("~/notes.md", AT - 100)]));
    const H2 = lay(pic([touch("src/a.rs", AT - 100)], [touch("~/notes.md", AT - 100)], { at: AT + 11_000 }), { before: H1, visible: V });
    assert(H2.row.get("~")?.gray && H2.row.get("~").folded === 1 && H2.row.get("").depth === 0 && H2.row.get("src")?.gray && H2.row.get("src").folded === 1, `~ gray +1 (notes.md, not the space's a.rs), the space alone with src +1 (${V ? "whole path" : "index"}: ${named(H2)}; ${H2.row.get("~")?.folded})`);
  }
  pass("gray rows' +N: the touched files a gray folder folds (~/projects/testing +2, .git +6, target/debug +2; a gray file none; the index and the whole path alike); a chain split by a second thing inside it keeps its old branch gray under the new chain row (~/projects/ with testing/ +2 gray and notes.md), all dead ~/projects gray +3");
}

// ---- 7c. (T2b) the index (no search, held rows or whole space) lays out what the whole path does -----------------------
{
  // (Made-up pictures 0.7 s apart: touches again, deaths, paths leaving, sensitive files, an engine's fold, programs' own
  // files, alerts, a busy folder, numbered temp folders, a second space joining and leaving; the whole path forced by a
  // held set naming nothing. Same rows, lights, +N and rowOf, picture after picture, with several settings.)
  let seed = 11;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const dirs = ["src", "src/a/b", "target/debug/deps", ".git/objects/ab", "~/.cargo/registry/src/c1", "$TMPDIR/rift-where-123456789-1", "$TMPDIR/rift-where-123456790-2",
    "$TMPDIR/rift-where-123456791-3", "/etc", "~/Repos/other/src", "~/notes"];
  const all = [];
  for (const d of dirs) for (let i = 0; i < (d.endsWith("deps") ? 70 : 2 + Math.floor(rnd() * 12)); i++) all.push(`${d}/f${i}.${pick(["rs", "o", "d"])}`);
  const st = new Map(), seqPics = [];
  for (let k = 0; k < 24; k++) {
    const at = AT + k * 700;
    for (let j = 0; j < 1 + Math.floor(rnd() * (k % 6 === 1 ? 90 : 25)); j++) {
      const p = k % 6 === 1 ? `target/debug/deps/f${j % 70}.rs` : pick(all), did = pick(["read", "write", "create"]), t = at - Math.floor(rnd() * 300);
      const x = st.get(p) ?? { path: p };
      Object.assign(x, { did, last: t, who: [[pick(["p1", "p2"]), did, 1, t]] });
      if (rnd() < 0.04) x.sensitive = true;
      if (rnd() < 0.02) x.gone = t;
      st.set(p, x);
    }
    for (const p of [...st.keys()]) if (rnd() < 0.02) st.delete(p);
    if (k % 5 === 2) st.set(".git", { path: ".git", folder: true, folded: true, did: "write", last: at - 100, count: 3 + (k % 4), who: [["p2", "write", 1, at - 100]] });
    const es = [...st.values()].map(e => ({ ...e })), out = es.filter(e => /^(~|\$TMPDIR|\/)/.test(e.path)), files = es.filter(e => !/^(~|\$TMPDIR|\/)/.test(e.path));
    const sp = space(), more = k % 3 === 0 ? { spaces: [sp, { id: "sp-other", name: "other", folder: `${HOME}/Repos/other` }] } : {};
    seqPics.push({ p: pic(files, out, { at, seq: k + 1, alerts: k % 4 === 3 && files.length ? [{ path: files[0].path }] : [], more }), own: k % 4 === 1 ? files.filter((_, i) => i % 7 === 0).map(e => e.path) : null });
  }
  const sig = L => JSON.stringify([L.rows.map(r => [r.key, r.name, r.depth, r.kind, r.live, r.gray, r.busy && [r.busy.count, r.busy.kinds, Math.round(r.busy.meter * 1e3)], Math.round(r.meter * 1e3), r.color, r.did,
    r.folded, [...r.members].sort(), r.sens, r.sensIn, r.ends, r.by, r.chain, r.space, r.open, r.more, r.group]), [...L.rowOf].sort((a, b) => byText(a[0], b[0])), L.spaces.map(x => [x.key, x.joined])]);
  const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  // (A folder's newest path leaving the picture while an older one lives: its life and light are the older one's.)
  const two = [touch("src/a.rs", AT - 5000, "read", "p1"), touch("src/b.rs", AT - 100, "write", "p2")];
  const T1 = lay(pic(two)), T2 = lay(pic([two[0]], [], { at: AT + 100 }), { before: T1 });
  assert(T2.ix && T2.row.get("src").ends === AT + 5000 && T2.row.get("src").by === "p1" && T2.row.get("src").did === "read", `src's newest left: its end and light the older file's (${T2.row.get("src").ends - AT}, ${T2.row.get("src").by})`);
  const T3 = lay(pic(two, [], { at: AT + 200 }), { before: T2, visible: { folded: new Set(["src/b.rs"]) } });
  // ((MD, round 2: "nothing is exempt") A program's own file is a row as any other: the folder's newest stays b.rs.)
  assert(T3.ix && T3.row.get("src").ends === T1.row.get("src").ends && T3.row.get("src").by === "p2", `the newest one a program's own file now: still the folder's newest (${T3.row.get("src").ends - AT}, ${T3.row.get("src").by})`);
  for (const o of [{}, { cap: 5 }, { foldto: "top" }, { foldto: 3, group: false }, { busy: true }]) {
    let bq = null, bw = null, n = 0;
    for (const [k, { p, own }] of seqPics.entries()) for (const dt of [0, 4000, 9500]) {
      // ((MOD-2C4c) A close that holds (MOD-2C4's item 7: a bare false reopens on any touch inside, so src was never closed
      // here): closed against p1's and p2's runs, the ones touching inside it.) ((CLOSE-RUNS) By their run keys.)
      const x = { ...o, now: p.at + dt, open: o.busy && k >= 12 ? { "src": { runs: ["p1", "p2"], at: -Infinity }, "~/notes": true } : {} };
      const V = own ? { folded: new Set(own) } : null;
      const q = lay(p, { ...x, before: bq, visible: V }), w = lay(p, { ...x, before: bw, visible: { ...V, held: new Set(["\u0000none"]) } });
      assert(q.ix && !w.ix, "(the index, then the whole path)");
      assert.equal(sig(q), sig(w), `picture ${k} +${dt} ms with ${JSON.stringify(o)}: the index lays out what the whole path does`);
      bq = q; bw = w; n++;
    }
    assert(n === 72 && bq.how !== "fresh", "(72 layouts, patched)");
  }
  pass("the index (no search, held rows or whole space) lays out what the whole path does: rows, lights, +N, busy rows and rowOf, through touches again, deaths, paths leaving, sensitive files, folds, own files, alerts and a second space, with the cap, every fold setting, groups off, a busy folder opened in place and folders opened and closed by hand");
}

// ---- 8. the monitor: comet.rowlife read, a folder opened by hand asks ls, no in-place opening, the safety limit's steps
{
  const { RIFT, riftSpace } = await import("./harness.mjs");
  const DIR = riftSpace().folder;
  // ((M6b) The safety limit on: the harness turns it off unless a check gives its own.)
  // ((SHOW-M2) Row life is 0.5 s to 10 s: 9.5 s and 6.5 s here (were 30 s and 20 s).)
  const w = await world({ pics: [], shared: { "comet.rowlife": 9.5, "comet.safety": true } });
  const m = w.monitor(), core = w.core;
  const at = () => w.h.clock;
  let seq = 0;
  const P = (files, outside = []) => ({ seq: ++seq, at: at(), space: { id: RIFT, name: "rift", folder: DIR }, procs, alerts: [], files, outside });
  const many = n => Array.from({ length: n }, (_, i) => touch(`target/debug/deps/lib${String(i).padStart(3, "0")}.rlib`, at() - 50 - i, "write", "p2"));
  core.push(P([...many(45), touch("src/lib.rs", at() - 100)]));
  await w.frame(); await w.frame(20);
  const L = m.L;
  assert(L?.mode === "tree" && L.row.get("src/lib.rs"), "the picture laid out as the tree from /");
  assert.equal(L.row.get("").path, "$TMPDIR/comet-scene.km0A2o/rift", "the fake engine's space.tmp: the space's folder at its real place");
  const r = L.row.get("src/lib.rs");
  assert.equal(r.ends, r.last + 9500, "comet.rowlife 9.5 read: the row's end 9.5 s after its last touch");
  // ((T2b) A change of comet.rowlife or comet.foldto lays the map out again at once (no picture or tick needed).)
  const L0 = m.L;
  S.setShared("comet.rowlife", 6.5);
  await w.frame(); await w.frame(20);
  assert(m.L !== L0 && m.L.row.get("src/lib.rs").ends === m.L.row.get("src/lib.rs").last + 6500, "comet.rowlife 6.5: laid out again at once");
  S.setShared("comet.foldto", "top");
  await w.frame(); await w.frame(20);
  assert.equal(m.L.foldto, 0, "comet.foldto the top: laid out again at once");
  S.setShared("comet.foldto", 1); S.setShared("comet.rowlife", 9.5);
  await w.frame(); await w.frame(20);
  assert(m.L.foldto === 1 && m.L.rowlife === 9.5, "(back)");
  assert(L.row.get("target/debug/deps")?.busy, "deps folded busy");
  // ((M6) No in-place opening any more: R2F-b's hover list shows a busy folder's rows, the row stays folded.)
  assert(m.openBusy === undefined && m.closeBusy === undefined && m.busyIn === undefined, "no openBusy/closeBusy on the monitor");
  // (A folder opened by hand: comet-core ls with its real place, its entries listed.)
  core.dirs[`${DIR}/src`] = [{ name: "lib.rs", dir: false }, { name: "main.rs", dir: false }, { name: "bin", dir: true }];
  const src = m.L.row.get("src");
  S.call(w.root, "event", cx => { m.toggleRow(src, cx); assert(m.L.row.get("src").closed && m.L.row.get("src").folded === 1, "a live folder closed by hand: one row, its count"); m.toggleRow(m.L.row.get("src"), cx); });
  await w.frame(); await w.frame(20);
  assert.deepEqual(core.lsCalls, [`${DIR}/src`], "closed, then opened by hand: ls asked once, its real place");
  assert(m.L.row.get("src").manual && m.L.row.get("src/main.rs")?.listed && m.L.row.get("src/bin")?.listed && !m.L.row.get("src/lib.rs").listed, `its listing shown (${named(m.L)})`);
  // (A protected folder's why on the hint line.)
  core.lsWhy[`${DIR}/target/debug/deps`] = "isn't listed: macOS keeps it private";
  S.call(w.root, "event", cx => m.toggleRow(m.L.row.get("target/debug/deps"), cx));
  await w.frame(); await w.frame(20);
  assert(String(m.note?.text ?? "").includes("isn't listed"), `the refusal's words on the hint line (${m.note?.text})`);
  // ((T2b, E8) ls goes with the row's own space (--space): comet-core lists a folder in a protected one (Documents, ...)
  // only for a space whose folder is inside it: the shown space's rows with its id, an added space's with its own.)
  const DOCS = `${core.home}/Documents`, MINE = `${DOCS}/work/rift`, ADDED = `${DOCS}/other`;
  core.spaces.add("sp-added"); core.folders[RIFT] = MINE; core.folders["sp-added"] = ADDED;
  core.dirs[`${MINE}/src`] = [{ name: "lib.rs", dir: false }, { name: "util.rs", dir: false }];
  core.dirs[ADDED] = [{ name: "notes", dir: true }, { name: "todo.md", dir: false }];
  const shownSp = { id: RIFT, name: "rift", folder: MINE }, addedSp = { id: "sp-added", name: "other", folder: ADDED };
  core.push({ ...P([touch("src/lib.rs", at() - 100)]), space: shownSp, spaces: [shownSp, addedSp] });
  await w.frame(); await w.frame(20);
  S.call(w.root, "event", cx => { m.toggleRow(m.L.row.get("src"), cx); m.toggleRow(m.L.row.get("src"), cx); });
  await w.frame(); await w.frame(20);
  assert.deepEqual([core.lsCalls.at(-1), core.lsSpaces.at(-1)], [`${MINE}/src`, RIFT], "a folder of the shown space in Documents: ls with its id");
  assert(m.L.row.get("src/util.rs")?.listed, `listed, not refused (${named(m.L)}; ${m.note?.text})`);
  const other = m.L.rows.find(r => r.space === "sp-added");
  S.call(w.root, "event", cx => m.toggleRow(other, cx));
  await w.frame(); await w.frame(20);
  assert.deepEqual([core.lsCalls.at(-1), core.lsSpaces.at(-1)], [ADDED, "sp-added"], "an added space's folder: ls with that space's id");
  assert(m.L.rows.some(r => r.listed && r.name === "todo.md"), `its listing shown (${named(m.L)})`);
  core.push(P([...many(45), touch("src/lib.rs", at() - 100)]));
  await w.frame(); await w.frame(20);
  // (The safety limit: work over 30 ms three pictures running -> step 1 (the hint line says). ((S2A) Step 1 paces the
  // loop's asks at 0.5 s now (s2a.mjs checks the pace itself): a picture that comes is laid out at once, none waits for a
  // 0.2 s mark.)
  S.call(w.root, "event", cx => { for (let i = 0; i < 3; i++) m.safeTook(45, cx); });
  assert.equal(m.safe.step, 1, "step 1 after three heavy pictures");
  // ((PC-2Ce) Its words on the hint bar's right side (hintNow), not said again as the line's soft note on its left.)
  assert(m.safeWords() === "Safety limit on: updating every 0.5 s" && !String(m.note?.text ?? "").startsWith("Safety limit"), `its words (${m.safeWords()}; the note ${m.note?.text})`);
  assert(m.paceMs() === 500, `step 1: the loop's pace 0.5 s (${m.paceMs()})`);
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true }, cx); });
  core.push(P([...many(45), touch("src/lib.rs", at() - 100), touch("src/new.rs", at())]));
  await w.frame();
  assert(m.L.row.get("src/new.rs") && m.pic.files.some(f => f.path === "src/new.rs"), "step 1: the picture laid out as it comes (nothing held for a mark, nothing lost)");
  S.call(w.root, "event", cx => { for (let i = 0; i < 3; i++) m.safeTook(45, cx); m.relayout(); m.refresh({ map: true }, cx); });
  assert.equal(m.safe.step, 2, "still heavy: step 2");
  assert(String(m.safeWords()).startsWith("Safety limit: each folder's newest rows") && !String(m.note?.text ?? "").startsWith("Safety limit"), "its words");
  assert(m.L.rows.some(r => r.kind === "more"), `each folder's newest rows and +N more (${named(m.L)})`);
  // ((T2b) The hint bar's right side: the step's words in amber while it's on, whatever the line shows.)
  await w.frame();
  const sw = () => w.byId("hint-safety");
  assert(text(sw()) === m.safeWords() && m.safeWords().startsWith("Safety limit: each folder's newest rows") && opv(sw(), "text_color") === w.mod.look.AMBER, `the hint bar's right side: the step's words in amber (${text(sw())})`);
  await w.frame(2100);
  S.call(w.root, "event", cx => { for (let i = 0; i < 3; i++) m.safeTook(2, cx); });
  assert.equal(m.safe.step, 1, "the work fits for 2 s: a step back");
  await w.frame();
  assert.equal(text(sw()), "Safety limit on: updating every 0.5 s", "the hint bar's right side: step 1's words now");
  S.setShared("comet.safety", false);
  S.call(w.root, "event", cx => m.safeTook(90, cx));
  assert(m.safe.step === 0 && m.safeWords() === null && String(m.note?.text).startsWith("Safety limit off"), "comet.safety off: no step, the hint line says it's off");
  await w.frame();
  assert(!sw(), "and nothing on the hint bar's right side");
  if (w.h.errors.length) throw w.h.errors[0];
  pass("the monitor: comet.rowlife read, no in-place opening of a busy folder, a folder opened by hand asks comet-core ls once (its real place, with its own space: a space in a protected folder lists, an added space's rows go with its id) and lists it, a refusal's words on the hint line; the safety limit steps in over 30 ms (step 1: the loop's pace 0.5 s, a picture laid out as it comes; step 2: +N more), the hint line says each, the hint bar's right side shows the step's words in amber while it's on, back once the work fits, off with comet.safety false");
}

console.log(`t2.mjs: ${passed} sections passed`);
