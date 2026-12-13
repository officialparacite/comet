// Part MOD-2C4 (Dec 13 2026): the truth check's mod findings (TRUTH-2C, truth2c-report.md §3-§5; truth2c-fix-plan.md),
// each section failing on mod-2c 05a289c (the build TRUTH-2C drew was f238fa4; 05a289c draws the same for these):
//    1. (finding 1, the owner's `ls`) every folder a program listed or read the details of has a row of its own, as a
//       file's: its kind's icon and colour, its meter, its Row life, the chips' counts, both Inspectors, History, hover
//       words; the space's own folder (the entry at "") lights its row by its own touch (V7's footage);
//    2. (finding 1, the lead's case a) the same outside the project: the folders the terminal listed elsewhere, `/` too;
//    3. (finding 1, `find`) a program that touched folders alone: its folder rows, its ripples and its cable; a folded
//       folder stays folded with its count; a folder with no touch (the listing's) is no row, as before;
//    4. (finding 8, `rm -rf src`) a removed folder draws ✕, not ✏ (its own entry's deletion), its files ✕, ✕ counts them;
//    5. (finding 10) one program's touches past the ripple caps light in the order they were touched, none later than the
//       last ripple's light, none lost;
//    6. (finding 5) a process's binary in its hover words ("eza · /opt/homebrew/bin/eza → …"), unchanged without it;
//    7. (TRUTH-2C §5's chips) each chip's count is what that chip alone would show, on truth 09, 08, 07, 05 and 06;
//    8. (findings 12-13) Settings › Watch's closing line says what comet doesn't watch yet;
//    9. (the owner's report, Dec 13 ~22:40; the lead's item 7) a folder closed by hand stays closed against the programs
//       touching inside it then; another program's touch inside it opens it again (the ripple to the file) and the close
//       is forgotten; the same program working on keeps it closed; groups too; the layout and a pane agree.
//   (Part MOD-2C4b, Dec 14: in 1, 2 and 4 a folder row's hover words say what was done to it, when and by whom (round 3's
//   V7; c282a6f said its place alone), and in 1 the chips' lens keeps the folders' rows (its item 4: lens.js, the chips).)
//   node tests/mod/truth2c.mjs        (T2C_ONLY=n: one section; COMET_MOD=<a mod folder>: muts-mod2c4.json's copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, opv, text, loadMod, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const ONLY = process.env.T2C_ONLY ? Number(process.env.T2C_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
const icons = el => walk(el).map(x => (x.ops ?? []).find(o => o[0] === "src")?.[1]).filter(Boolean);
const mod = await loadMod(), main = mod.main, LK = mod.look, FI = mod.files, FL = mod.flow;
const TD = await import(modFile("treedraw")), TB = await import(modFile("tabs")), ST = await import(modFile("settings"));
const H = () => globalThis.__cometHost;
const hintText = w => text(w.byId("hint-text"));

// ---- the world: a space at ~/w/sp, the owner's PC layout in it (the truth's: mklayout.sh) -----------------------------
const HOME = "/Users/o", SPF = `${HOME}/w/sp`, AWAY = `${HOME}/w/elsewhere`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null, tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
let PID = 4190000;
// A process as the engine sends it: its places and its own files list hold files only (a folder's touch is no place:
// core space.rs folder_read), unless O.places says otherwise.
function proc(id, name, places, o = {}) {
  return { id, pid: o.pid ?? ++PID, name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: "t1", tab: 1, agent: null, parent: o.parent ?? null,
    running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: 1, at: places.at(-1)?.[0] ?? null,
    trail: places.map(p => [p[0], p[2]]), files: places.map(p => [p[0], 1, p[2]]), places, skipped: 0, read: places.length, written: 0, read_out: 0, written_out: 0,
    last30: Z30(), outside: false, ...(o.more ?? {}) };
}
// An entry touched by WHO ([[id, kind, count, t, times?], ...]): its own kind and time its newest's; O on top.
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
const folder = (path, who, o = {}) => entry(path, who, { folder: true, ...o });
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: `${HOME}/T`, always: false, open: true },
    procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [], unseen: o.unseen ?? 0, hidden_reads: 0, missed: 0, ...(o.more ?? {}) };
}
const settle = async (w, most = 300) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };
async function treeWorld(o = {}) {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: o.history ?? 300, size: o.size ?? [1800, 1300], shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  return w;
}
// Picture PIC taken and drawn (its ripples run out).
async function show(w, pic, o = {}) {
  const m = w.monitor();
  w.core.push(pic);
  for (let i = 0; i < 60 && m.pic?.seq !== pic.seq; i++) await w.frame(50);
  assert.equal(m.pic?.seq, pic.seq, `(picture ${pic.seq} taken)`);
  await w.frame();
  // (O.before(m): looked at as the picture is drawn, before its ripples and cables run out.)
  if (o.before) await o.before(m);
  await settle(w); await w.frame();
  noErrors(w);
  return m;
}
const row = (m, key) => m.L.row.get(key) ?? null;
const chip = (w, k) => text(w.byId(`top-kind:${k}`));
const drawnIcons = (w, key) => icons(w.byId(`row:${key}`));

// The truth's `ls` (01: Omarchy's `eza -lh --group-directories-first --icons=auto`) in the project's own folder (the
// lead's case b, ENG-2C3's 9926bff): eza lists the folder (its entry at ""), reads the details of its 4 folders and 7
// files (no place for the folders), the shell's details read of its own folder before it.
const FILES7 = ["app.log", "data.csv", "link-to-notes", "notes.txt", "README.md", "run.sh", "untracked.txt"], FOLDERS4 = ["crate", "docs", "empty", "src"];
function lsPicture(seq, T, o = {}) {
  const B = "1@1", E = "1@1/eza", places = FILES7.map((p, i) => [p, "read", T - 300 + i]);
  const procs = [proc(B, "bash", [], { started: T - 60_000 }), proc(E, "eza", places, { parent: B, started: T - 320, argv: ["eza", "-lh", "--group-directories-first", "--icons=auto"], more: o.more })];
  const files = [folder("", [[E, "read", 1, T - 310], [B, "read", 1, T - 330]]), ...FOLDERS4.map((p, i) => folder(p, [[E, "read", 1, T - 290 + i]])), ...FILES7.map((p, i) => entry(p, [[E, "read", 1, T - 300 + i]])),
    // (The listing's own folders below: no touch, never a row.)
    { path: "crate/src", folder: true }, { path: "src/lib", folder: true }];
  return picture(seq, T, procs, files);
}

// ---- 1. the owner's `ls` in the project: every folder a row, the project's own row lit by its own touch --------------
if (on(1)) {
  const w = await treeWorld(), m = w.monitor();
  const T = H().clock + 50, LIFE = 10_000;
  await show(w, lsPicture(1, T));
  const E = "1@1/eza", eza = m.pic.procs.find(p => p.id === E), hue = mod.hues.procColor(eza);
  // (a) the rows: each folder's own, at its place, a folder's (its chevron), live, read by eza, in eza's colour.
  for (const f of FOLDERS4) {
    const r = row(m, f);
    assert(r, `${f}/ has a row of its own (05a289c: none; tree.js dropped every folder entry: ${m.L.rows.map(x => x.key)})`);
    assert(r.kind === "dir" && r.live && r.did === "read" && r.by === E && r.color === hue && r.meter > 0.3, `${f}/: a live folder row read by eza, its colour, its meter (${JSON.stringify({ kind: r.kind, live: r.live, did: r.did, by: r.by, meter: r.meter })})`);
    assert(r.parent === "" && r.canOpen !== false && !r.engine, `${f}/ under the project's row, with its chevron (no engine fold)`);
    assert.deepEqual(r.members, [f], `${f}/'s own entry is its row's member (where(${f}) lights it)`);
    const ic = drawnIcons(w, f);
    assert(ic.includes(TD.TREE_ICON.folder) && ic.includes(LK.DID_ICON.read) && ic.includes(LK.ICON.chevron), `${f}/ drawn with its folder icon, its chevron and 👁 (${ic})`);
  }
  for (const f of FILES7) assert(row(m, f)?.live && row(m, f).kind === "file", `${f}'s row as before`);
  for (const f of ["crate/src", "src/lib"]) assert(!row(m, f), `${f}/, a folder of the listing nobody touched, no row`);
  // (b) the project's own row (its entry at ""): lit by eza's listing of it (V7: the lime frame, the eye, the meter).
  const sp = m.L.rows.find(r => r.space != null);
  assert(sp && sp.key === "" && sp.self === true && sp.did === "read" && sp.by === E && sp.meter > 0.3, `the project's row lit by its own touch, eza's (${JSON.stringify(sp && { key: sp.key, self: sp.self, did: sp.did, by: sp.by })})`);
  assert(!TD.plainRow(sp), "drawn lit, not plain (treedraw.js plainRow)");
  assert(drawnIcons(w, "").includes(LK.DID_ICON.read), `its 👁 drawn (${drawnIcons(w, "")})`);
  const meters = walk(w.byId("tree-meters")).map(n => S.idOf(n)).filter(id => typeof id === "string" && id.startsWith("meter:"));
  for (const k of ["", "docs"]) assert(meters.some(id => id.startsWith(`meter:row:${k}~`)), `${k || "the project"}'s meter drawn (${meters.slice(0, 4)})`);
  // (c) the chips: 7 files, 4 folders and the project's own folder read.
  assert.equal(chip(w, "read"), "12", `👁 counts the 7 files, the 4 folders and the project's folder: 12 (05a289c: 7) (${chip(w, "read")})`);
  // (d) the files Inspector: every folder, written with its slash; its head counts the files apart.
  const F = (m.F?.rows ?? []).map(r => r.name);
  for (const f of FOLDERS4) assert(F.includes(`~/w/sp/${f}/`), `the files Inspector lists ${f}/ (05a289c: no folder; ${F})`);
  assert(F.includes("~/w/sp/"), `and the project's folder itself (${F})`);
  assert(/^7 live files/.test(text(w.byId("files-head"))), `its head: 7 live files (${text(w.byId("files-head"))})`);
  await w.hover("files-head");
  assert(/^Files: the 7 files and 5 folders the map shows/.test(hintText(w)), `its words count both (${hintText(w)})`);
  await w.hover("files-head", false);
  // (e) the process Inspector's moment for eza: its folders as well as its files.
  const M = m.momentOf(E), mf = (M?.files ?? []).map(f => f.view);
  for (const f of FOLDERS4) assert(mf.includes(`~/w/sp/${f}/`), `eza's moment lists ${f}/ (${mf})`);
  // (f) the hover words of a folder row: its place, then what was done to it, when and by whom (MOD-2C4b, the lead's item
  // 5: round 3's V7, "~/projects/ · listed 1 s ago by eza (pid 7311): …"; c282a6f: the place alone). Today's engine
  // sends a folder's listing and its details read alike, so the words say either. The project's own row the same: eza,
  // its newest toucher, then the shell that read it before.
  const ago = "(?:just now|\\d+ s ago)";
  const dw = m.rowHint(row(m, "docs")).text;
  assert.match(dw, new RegExp(`^~/w/sp/docs/ \u00b7 listed or its details read ${ago} by eza \\(pid ${eza.pid}\\), in your terminal$`), `docs/'s words: its place, then what eza did to it and when (${dw})`);
  const bash = m.pic.procs.find(p => p.id === "1@1"), pw = m.rowHint(sp).text;
  assert.match(pw, new RegExp(`^~/w/sp/ \u00b7 listed or its details read ${ago} by eza \\(pid ${eza.pid}\\), in your terminal; listed or its details read ${ago} by bash \\(pid ${bash.pid}\\)$`), `the project's row: eza's touch, then bash's (${pw})`);
  assert.equal(m.rowHint(row(m, "notes.txt")).text, "~/w/sp/notes.txt", "a file's row as before: its full name (FIXF-2)");
  // (g) through the chips (item 4: lens.js and the chips' counts keep folder entries): 👁 alone keeps the folders' rows and
  // the project's, as many as its count, the files Inspector listing them; ✏ alone none of them.
  await w.click("top-kind:read"); await w.frame(); await settle(w);
  assert(FOLDERS4.every(f => row(m, f)?.live) && m.L.rows.find(r => r.space != null)?.self === true, `👁 alone: the 4 folders' rows live, the project's lit by its own touch (${m.L.rows.filter(r => r.live).map(r => r.key)})`);
  assert.equal(m.L.rows.filter(r => r.live && r.key !== "/").length, 12, `👁 alone: 12 rows lit, its count (${m.L.rows.filter(r => r.live).map(r => r.key)})`);
  assert(chip(w, "read") === "12" && FOLDERS4.every(f => (m.F?.rows ?? []).some(r => r.name === `~/w/sp/${f}/`)), `👁 12, the files Inspector lists the folders through the lens (${chip(w, "read")}, ${(m.F?.rows ?? []).map(r => r.name)})`);
  await w.click("top-kind:read"); await w.click("top-kind:write"); await w.frame(); await settle(w);
  assert(!FOLDERS4.some(f => row(m, f)?.live) && !(m.F?.rows ?? []).length, `✏ alone: no folder row, nothing listed (${m.L.rows.filter(r => r.live).map(r => r.key)})`);
  await w.click("top-kind:write"); await w.frame(); await settle(w);
  // (h) Row life: past it, every folder row goes as the files' do, the project's row plain again; History keeps them.
  w.core.push({ ...lsPicture(2, T), at: T + LIFE + 200 });
  for (let i = 0; i < 60 && m.pic?.seq !== 2; i++) await w.frame(50);
  H().clock = T + LIFE + 400;
  await w.frame(100); await settle(w); await w.frame();
  for (const f of FOLDERS4) assert(!row(m, f)?.live, `${f}/ past its Row life: no live row`);
  // (Fold back keeps the first level gray: a gray folder's +N counts the touched entries inside it, not its own touch.)
  for (const f of FOLDERS4) assert(row(m, f)?.gray && row(m, f).folded === 0, `${f}/ gray with no +N: nothing touched inside it, its own touch is its parents' (${row(m, f)?.gray}, +${row(m, f)?.folded})`);
  const sp2 = m.L.rows.find(r => r.space != null);
  assert(sp2 && !sp2.self && TD.plainRow(sp2), "the project's row plain again");
  assert.equal(chip(w, "read"), "0", `👁 0 once every row's life is over (${chip(w, "read")})`);
  const hist = (m.F?.hist ?? []).map(h => `${h.view ?? h.path}${h.dir ? "/" : ""}`);
  for (const f of FOLDERS4) assert(hist.some(h => h.endsWith(`${f}/`)), `History keeps ${f}/ (${hist})`);
  pass("1 (the owner's ls in the project): each folder eza read has a row of its own (folder icon, chevron, 👁 in eza's colour, its meter), the listing's untouched folders none; the project's row lit by its own entry, drawn lit with its 👁 and meter; 👁 counts 12; the files Inspector lists the folders with their slash (its head 7 live files, its words 7 files and 5 folders); eza's moment lists them; a folder's words say what was done to it, when and by whom (the project's row eza's then bash's), a file's its name; 👁 alone keeps the 12 rows and lists the folders, ✏ alone none; past Row life they go, the project's row plain again, History keeps them");
}

// ---- 2. the lead's case a: the terminal outside its space's project --------------------------------------------------
if (on(2)) {
  const w = await treeWorld(), m = w.monitor();
  const T = H().clock + 50, B = "1@1", E = "1@1/eza";
  const places = FILES7.map((p, i) => [`~/w/elsewhere/${p}`, "read", T - 300 + i]);
  const out = [folder("~/w/elsewhere", [[E, "read", 1, T - 310]]), folder("/", [[E, "read", 1, T - 305]]),
    ...FOLDERS4.map((p, i) => folder(`~/w/elsewhere/${p}`, [[E, "read", 1, T - 290 + i]])), ...FILES7.map((p, i) => entry(`~/w/elsewhere/${p}`, [[E, "read", 1, T - 300 + i]]))];
  await show(w, picture(1, T, [proc(B, "bash", []), proc(E, "eza", places, { parent: B })], [], { outside: out }));
  const at = a => m.L.rows.find(r => r.real === a) ?? null;
  const top = at(AWAY);
  assert(top && top.kind === "dir" && top.live && top.did === "read" && top.by === E, `~/w/elsewhere/ (where eza ran) its row, read by eza (${m.L.rows.map(r => r.real)})`);
  for (const f of FOLDERS4) { const r = at(`${AWAY}/${f}`); assert(r && r.kind === "dir" && r.live && r.did === "read" && r.parent === top.key, `${f}/ under it, read by eza`); }
  const root = m.L.root;
  assert(root?.self === true && root.did === "read" && root.by === E, "`/` lit by its own touch (eza's details read of it)");
  const sp = m.L.rows.find(r => r.space != null);
  assert(sp && !sp.self && TD.plainRow(sp) && !sp.live, "the space's own row (nothing in its project touched) plain, standing alone");
  assert.equal(chip(w, "read"), "13", `👁: 7 files, 4 folders, ~/w/elsewhere and / (${chip(w, "read")})`);
  const F = (m.F?.rows ?? []).map(r => r.name);
  for (const f of FOLDERS4) assert(F.includes(`~/w/elsewhere/${f}/`), `the files Inspector lists ~/w/elsewhere/${f}/ (${F})`);
  // ((MOD-2C4b, item 5) An outside folder's words and `/`'s: what eza did to them.)
  const eza = m.pic.procs.find(p => p.id === E), ago = "(?:just now|\\d+ s ago)";
  for (const [r, name] of [[at(`${AWAY}/docs`), "~/w/elsewhere/docs/"], [root, "/"]]) {
    const said = m.rowHint(r).text;
    assert.match(said, new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")} \u00b7 listed or its details read ${ago} by eza \\(pid ${eza.pid}\\), in your terminal$`), `${name}'s words: what eza did to it (${said})`);
  }
  // (A sensitive place listed (~/.ssh: its entry sensitive, an alert on it): its row red with ⚠, as a sensitive file's.)
  const w2 = await treeWorld(), m2 = w2.monitor(), T2 = H().clock + 50, LS = "1@1/ls";
  const lib = folder("/usr/lib", [[LS, "read", 1, T2 - 90]], { library: true });
  await show(w2, picture(1, T2, [proc(B, "bash", []), proc(LS, "ls", [], { parent: B })], [],
    { outside: [folder("~/.ssh", [[LS, "read", 1, T2 - 100]], { sensitive: true }), lib], alerts: [{ path: "~/.ssh", proc: LS, at: T2 - 100 }], unseen: 1, more: { show: { library: true } } }));
  const ssh = m2.L.rows.find(r => r.real === `${HOME}/.ssh`);
  assert(ssh && ssh.sens && ssh.color === LK.RED && drawnIcons(w2, ssh.key).includes(LK.ICON.alert), `~/.ssh/ listed: its row red with ⚠ (${JSON.stringify(ssh && { sens: ssh.sens, color: ssh.color })})`);
  assert(/\u26a0 a sensitive place$/.test(m2.rowHint(ssh).text), `its words (${m2.rowHint(ssh).text})`);
  assert(/^~\/\.ssh\/ \u00b7 listed or its details read .* by ls \(pid \d+\), in your terminal {2}\u26a0 a sensitive place$/.test(m2.rowHint(ssh).text), `its words say what ls did to it before the ⚠ (${m2.rowHint(ssh).text})`);
  // (A system folder listed with Library reads on: its row half bright, its words say a library read.)
  const ul = m2.L.rows.find(r => r.real === "/usr/lib");
  assert(ul && ul.lib && ul.kind === "dir", `/usr/lib/ listed (Library reads on): a dim folder row (${JSON.stringify(ul && { lib: ul.lib, kind: ul.kind })})`);
  assert(/^\/usr\/lib\/ · read by ls .* · a library read \(Settings › Show\)$/.test(m2.rowHint(ul).text), `its words say it (${m2.rowHint(ul).text})`);
  pass("2 (case a, outside the project): ~/w/elsewhere/ and its four folders have rows read by eza, `/` lit by its own touch, the space's row plain; 👁 13; the files Inspector lists the folders; an outside folder's words and `/`'s say what eza did; ~/.ssh/ listed red with ⚠ (its words ls's touch, then \"a sensitive place\"); /usr/lib/ listed with Library reads on dim, its words a library read");
}

// ---- 3. `find`: folders alone; its ripples and cable; a folded folder stays folded ----------------------------------
if (on(3)) {
  const w = await treeWorld(), m = w.monitor();
  const T = H().clock + 50, B = "1@1", FD = "1@1/find", L2 = "1@1/ls";
  const dirs = ["crate", "crate/src", "docs", "empty", "src", "src/lib"];
  // ((s2b's made-up shape) A plain folder (no touch time) that still carries a who row: no row, no ripple, not find's.)
  const files = [folder(".git", [[FD, "read", 1, T - 200]], { folded: true, why: ["git"], count: 45 }), ...dirs.map((p, i) => folder(p, [[FD, "read", 1, T - 190 + i]])),
    folder("plain", [[FD, "read", 1, T - 180], [L2, "read", 1, T - 170]], { last: undefined, did: undefined })];
  let cables = null, keys = null;
  await show(w, picture(1, T, [proc(B, "bash", []), proc(FD, "find", [], { parent: B, argv: ["find", ".", "-name", "*.md"] }), proc(L2, "ls", [], { parent: B })], files),
    { before: m => { cables = m.L.circles.map(c => c.id); keys = new Set([...m.flow.ripples.map(r => r.key), ...m.flow.lightWaits(m.flow.now).keys()]); } });
  for (const d of dirs) assert(row(m, d)?.live && row(m, d).kind === "dir" && row(m, d).by === FD, `${d}/ a live row read by find (05a289c: only .git's fold)`);
  const git = row(m, ".git");
  assert(git && git.engine && !m.L.rows.some(r => r.key.startsWith(".git/")), `.git/ stays the engine's fold, nothing of it opened (${m.L.rows.map(r => r.key)})`);
  // ((MOD-2C4b, item 5) A folder's words say what find did to it; the engine's fold keeps its place alone (its entry's
  // touches are those inside it: 6c5b6b9 said ".git/ · listed or its details read … by find", target/ "written").)
  assert.match(m.rowHint(row(m, "docs")).text, /^~\/w\/sp\/docs\/ \u00b7 listed or its details read .* by find \(pid \d+\), in your terminal$/, `docs/'s words: find's touch (${m.rowHint(row(m, "docs")).text})`);
  assert.equal(m.rowHint(git).text, "~/w/sp/.git/", `.git/'s words: its place alone (${m.rowHint(git).text})`);
  assert(cables.includes(FD), `find's cable and comet as its touches came (05a289c: none: a process that touched no file gets none; ${cables})`);
  for (const d of dirs) assert(keys.has(d), `${d}/'s ripple or its light with one as the picture came (${[...keys]})`);
  const HV = await import(modFile("halves")), wf = (HV.whoFiles(m.pic, FD) ?? []).map(f => f[0]);
  assert(!row(m, "plain") && !keys.has("plain") && !wf.includes("plain") && dirs.every(d => wf.includes(d)) && !cables.includes(L2),
    `a plain folder with a who row: no row, no ripple, not among find's files (the folders it listed are), no cable for an ls that touched it alone (${!!row(m, "plain")}, ${keys.has("plain")}, ${wf}, ${cables})`);
  // (A busy folder (over 40 live rows) holding folders find listed: its hover list has them, written with their slash.)
  const LI = await import(modFile("list"));
  const w3 = await treeWorld(), m3 = w3.monitor(), T3 = H().clock + 50;
  // (Names without digits: numbered folders would group, "d…" ×45.)
  const many = Array.from({ length: 45 }, (_, i) => folder(`target/x${String.fromCharCode(97 + Math.floor(i / 26))}${String.fromCharCode(97 + i % 26)}`, [[FD, "read", 1, T3 - 100 + i]]));
  await show(w3, picture(1, T3, [proc(B, "bash", []), proc(FD, "find", [], { parent: B })], [folder("target", [[FD, "read", 1, T3 - 101]]), ...many]));
  const tg = row(m3, "target"), pocket = LI.busyEntries(tg, m3.L, m3.pic);
  assert(tg?.busy && tg.busy.count === 46, `target/ folds busy with its 45 folders and its own touch (${JSON.stringify(tg?.busy)})`);
  assert(pocket.length === 45 && pocket.every(x => x.kind === "dir" && x.name.endsWith("/")), `its hover list: the 45 folders, each a folder (${pocket.slice(0, 2).map(x => x.name)})`);
  pass("3 (find): every folder find listed has a live row in its colour, its ripple (or past the caps its light with the one before it), .git/ stays folded with its count, find has its cable and comet; a busy folder of 45 folders folds, its hover list has them");
}

// ---- 4. `rm -rf src`: the folders ✕, not ✏ -----------------------------------------------------------------------------
if (on(4)) {
  for (const shape of ["today", "eng2c4"]) {
    const w = await treeWorld(), m = w.monitor();
    const T = H().clock + 50, B = "1@1", R = "1@1/rm", del = t => [R, "write", 1, t, { gone: t }];
    // (The engine at 6679f58-27528e8: a removed folder's entry keeps rm's details read and its `gone`, no touch of it;
    // ENG-2C4's: its removal a touch, as a file's delete.)
    const fo = (p, t) => shape === "today" ? folder(p, [[R, "read", 1, t - 1]], { gone: t }) : folder(p, [[R, "write", 1, t, { read: t - 1, gone: t }]], { did: "write", last: t, gone: t });
    const files = [fo("src", T - 100), fo("src/lib", T - 101), entry("src/lib/helper.txt", [del(T - 102)], { gone: T - 102, did: "write" }),
      entry("src/main.py", [del(T - 101)], { gone: T - 101, did: "write" }), entry("src/tool.js", [del(T - 101)], { gone: T - 101, did: "write" })];
    const places = [["src/lib/helper.txt", "gone", T - 102], ["src/main.py", "gone", T - 101], ["src/tool.js", "gone", T - 101]];
    await show(w, picture(1, T, [proc(B, "bash", []), proc(R, "rm", places, { parent: B, argv: ["rm", "-rf", "src"] })], files));
    for (const k of ["src", "src/lib"]) {
      const r = row(m, k), ic = drawnIcons(w, k);
      assert(r && typeof r.gone === "number", `${k}/ (${shape}): its row says removed (${JSON.stringify(r && { did: r.did, gone: r.gone })})`);
      assert(ic.includes(LK.ICON.close) && !ic.includes(LK.DID_ICON.write), `${k}/ (${shape}) drawn with ✕, not ✏ (05a289c: ✏, the deleted file below's write) (${ic})`);
      // ((MOD-2C4b, item 5) Its words say rm read and removed it (today's engine sends no remover: the picture taken gives
      // the removal to its last toucher, as its ✕ in rm's colour does).
      const said = m.rowHint(r).text, rmPid = m.pic.procs.find(p => p.id === R).pid, ago = "(?:just now|\\d+ s ago)";
      assert.match(said, new RegExp(`^~/w/sp/${k}/ \u00b7 listed or its details read and removed ${ago} by rm \\(pid ${rmPid}\\), in your terminal$`), `${k}/'s words (${shape}): what rm did (${said})`);
    }
    for (const k of ["src/lib/helper.txt", "src/main.py", "src/tool.js"]) assert(drawnIcons(w, k).includes(LK.ICON.close), `${k} ✕`);
    assert.equal(chip(w, "gone"), "5", `✕ counts the 3 files and the 2 folders (${shape}: ${chip(w, "gone")})`);
    assert.equal(chip(w, "write"), "0", `✏ counts none: rm wrote nothing (${shape}: ${chip(w, "write")})`);
  }
  // ((MOD-2C4b, item 5) words.js folderWords alone: a removal no toucher's kinds hold is said after them; a late touch's
  // words leave the time to the row's real-time words (main.js lateWords).)
  {
    const WD = await import(modFile("words")), T = 1_800_000_000_000, R = "1@1/rm";
    const pic = { procs: [proc("1@1", "bash", []), proc(R, "rm", [], { parent: "1@1", pid: 7311 })] };
    assert.equal(WD.folderWords({ path: "src", folder: true, who: [[R, "read", 1, T - 2000]], gone: T - 1000 }, R, pic, T), "listed or its details read 2 s ago by rm (pid 7311), in your terminal \u00b7 removed 1 s ago", "a removal no row holds, said after");
    assert.equal(WD.folderWords({ path: "src", folder: true, who: [[R, "new", 1, T - 2000]], last: T - 2000 }, R, pic, T, true), "made by rm (pid 7311), in your terminal", "a late touch: no time (the row's real time is said after it)");
  }
  pass("4 (rm -rf src): src/ and src/lib/ drawn ✕ (their own entries' removal), not ✏, their words rm's read and the removal; their files ✕; ✕ counts 5, ✏ 0; with today's engine and ENG-2C4's folder removal as a touch");
}

// ---- 5. touches past the ripple caps light in the order they came ------------------------------------------------------
if (on(5)) {
  const RM = FL.RIPPLE_MS;
  const spec = [["/", "dir"], ["/d/", "dir", "/"]];
  for (let i = 0; i < 12; i++) spec.push([`/d/f${i}`, "file", "/d/"]);
  const rows = spec.map(([key, kind, parent], i) => ({ key, kind, parent: parent ?? null, x: 40, y: 20 + 30 * i, w: 300, h: 26, depth: key === "/" ? 0 : key === "/d/" ? 1 : 2 }));
  const L = { mode: "tree", rows, row: new Map(rows.map(r => [r.key, r])), rowOf: new Map(rows.map(r => [r.key, r.key])), root: rows[0], prism: { x: 0, y: 0, w: 30, h: 400 }, pillar: { x: 400, y: 0, w: 30, h: 400 } };
  const G = { geo: { tier: "wide", prism: { x: 0, y: 0, w: 30, h: 400 }, text: 1 }, rowBox: k => L.row.get(k) ?? null };
  const NOW = 1_796_731_741_000;
  // (eza's order: 7 files at 1 ms apart; the truth's: its last two lit first, the five before them later.)
  const run = (times, n = times.length) => {
    const f = new FL.Flow();
    f.take(L, { at: NOW - 2000, alerts: [], procs: [] }, NOW - 2000, { G });
    const places = times.slice(0, n).map((t, i) => [`/d/f${i}`, "read", NOW - 100 + t]);
    f.take(L, { at: NOW, alerts: [], procs: [{ id: "e", name: "eza", running: true, hue: LK.HUES?.[0]?.[1] ?? "#9fe870", parent: null, count: 1, trail: [], places }] }, NOW, { G });
    const light = i => { const k = `/d/f${i}`, r = f.ripples.find(x => x.key === k); return r ? r.start + RM : f.lightAt(k, NOW) ?? NOW; };
    return { f, lights: places.map((_, i) => light(i)), ripples: f.ripples.length };
  };
  const a = run([0, 1, 2, 3, 4, 5, 6]);
  assert.equal(a.ripples, FL.RIPPLES_PER, `(${FL.RIPPLES_PER} ripples, the caps)`);
  for (let i = 1; i < a.lights.length; i++) assert(a.lights[i] >= a.lights[i - 1], `eza's touch ${i} lights no sooner than touch ${i - 1} (05a289c: ${i >= 5 ? "the last two at once, first" : "?"}; ${a.lights.map(t => t - NOW)})`);
  assert(a.f.lightWaits(NOW).get("/d/f5") === a.lights[5] && a.f.lightWaits(NOW).get("/d/f6") === a.lights[6], "the rows' drawing waits for their light (lightWaits: main.js rowWaits)");
  const last = Math.max(...a.f.ripples.map(r => r.start + RM));
  assert(a.lights.every(t => t <= last && t > NOW - 1), `none later than the last ripple's light, none lost (${a.lights.map(t => t - NOW)})`);
  // (Spread over the replay's second: the order holds whichever touches the caps leave without a ripple.)
  const b = run([0, 40, 80, 120, 160, 600, 610, 620, 630, 640, 650, 900]);
  for (let i = 1; i < b.lights.length; i++) assert(b.lights[i] >= b.lights[i - 1], `spread: touch ${i} no sooner than ${i - 1} (${b.lights.map(t => t - NOW)})`);
  const lastB = Math.max(...b.f.ripples.map(r => r.start + RM));
  assert(b.lights.every(t => t <= lastB), `spread: none later than the last ripple's light (${b.lights.map(t => t - NOW)})`);
  // (The flow keeps moving until the last light comes, then stops: nothing stuck.)
  let t = NOW;
  for (let i = 0; i < 400 && a.f.moving(t); i++) { t += 16; a.f.step(t); }
  assert(!a.f.moving(t) && a.f.lightWaits(t).size === 0, "every light come, nothing left waiting");
  // ((MOD-2C4b, the PC's replay of truth 01: the folders lit at 1.2 s, before eza's cable, the files at 1.9 s) The engine
  // sends a touch in the picture after the one it happened before (eza's at 869-876 ms came in the picture at 1,000, after
  // the one at 900): a folder's touch older than the picture before's `at` still waits for its ripple (or the latest
  // before it), as the files' places do; 313fc8f took only folder touches newer than that `at`, so they lit at once.
  {
    const f = new FL.Flow(), P0 = NOW - 100, T0 = NOW - 131;
    f.take(L, { at: P0, alerts: [], procs: [] }, P0, { G });
    const places = [0, 1, 2].map(i => [`/d/f${i}`, "read", T0 + i]);
    const who = (k, t) => ({ path: k, folder: true, did: "read", last: t, who: [["e", "read", 1, t]] });
    f.take(L, { at: NOW, alerts: [], files: [who("/d/", T0 + 5)], outside: [], procs: [{ id: "e", name: "eza", running: true, hue: LK.HUES?.[0]?.[1] ?? "#9fe870", parent: null, count: 1, trail: [], places }] }, NOW, { G });
    const at = k => { const r = f.ripples.find(x => x.key === k); return r ? r.start + RM : f.lightWaits(NOW).get(k) ?? null; };
    const fo = at("/d/"), files = [0, 1, 2].map(i => at(`/d/f${i}`));
    assert(fo !== null && fo > NOW, `/d/'s touch (5 ms after the files', 31 ms before the picture before) waits for a light (313fc8f: none, lit at once) (${fo === null ? null : fo - NOW})`);
    assert(files.every(x => x !== null && fo >= x), `and lights no sooner than the files touched before it (${files.map(x => x - NOW)}, /d/ ${fo - NOW})`);
    // (A touch the picture before already had is no new touch: no second ripple.)
    const g = new FL.Flow(), D = who("/d/", T0 + 5);
    g.take(L, { at: P0, alerts: [], files: [D], outside: [], procs: [{ id: "e", name: "eza", running: true, parent: null, count: 1, trail: [], places: [] }] }, P0, { G });
    const n0 = g.ripples.filter(r => r.key === "/d/").length, w0 = g.lightWaits(NOW).get("/d/") ?? null;
    g.take(L, { at: NOW, alerts: [], files: [{ ...D }], outside: [], procs: [{ id: "e", name: "eza", running: true, parent: null, count: 1, trail: [], places: [] }] }, NOW, { G });
    assert(g.ripples.filter(r => r.key === "/d/").length === n0 && (g.lightWaits(NOW).get("/d/") ?? null) === w0, `the same touch again in the next picture: no new ripple, its light unmoved (${n0} ripple at first)`);
  }
  pass("5 (ripple order): eza's 7 touches light in the order they came (the 5 rippled, the 2 past the caps with the last of them), none later than the last ripple's light; spread over a second the same; nothing left waiting; a folder's touch that comes a picture late (older than the picture before's at) waits for its light after the files touched before it, and the same touch again starts no ripple");
}

// ---- 6. the binary in a process's hover words (ENG-2C4's exe and its real path) ----------------------------------------
if (on(6)) {
  const w = await treeWorld(), m = w.monitor();
  const T = H().clock + 50;
  const pic = lsPicture(1, T, { more: { exe: "/opt/homebrew/bin/eza", real: "/opt/homebrew/Cellar/eza/0.23.5/bin/eza" } });
  await show(w, pic);
  const E = "1@1/eza", said = id => { const c = m.L.comets.find(x => x.id === id); return mod.words.hintFor({ kind: "circle", pr: c.pr, id: `circle:${id}` }, m.pic, T).text; };
  assert(/^eza · \/opt\/homebrew\/bin\/eza → \/opt\/homebrew\/Cellar\/eza\/0\.23\.5\/bin\/eza · /.test(said(E)), `eza's words name its binary and where its links go (${said(E)})`);
  assert(!/·.*\/opt/.test(said("1@1")), `bash, no binary sent: its words as before (${said("1@1")})`);
  const w2 = await treeWorld(), m2 = w2.monitor();
  await show(w2, lsPicture(1, H().clock + 50, { more: { exe: "/usr/bin/ls", real: "/usr/bin/ls" } }));
  const c2 = m2.L.comets.find(x => x.id === E), t2 = mod.words.hintFor({ kind: "circle", pr: c2.pr, id: `circle:${E}` }, m2.pic, H().clock).text;
  assert(/^eza · \/usr\/bin\/ls · /.test(t2), `a binary that is its own real path once (${t2})`);
  // (The moment column's words (History on, the live comet's row pointed at): its binary after its name too.)
  const M = m.momentOf(E);
  assert.equal(M.bin, "/opt/homebrew/bin/eza \u2192 /opt/homebrew/Cellar/eza/0.23.5/bin/eza", `(its moment carries it: ${M.bin})`);
  const pw = mod.history.procWords(M, T, 10, s => s);
  assert(/^eza · \/opt\/homebrew\/bin\/eza → \/opt\/homebrew\/Cellar\/eza\/0\.23\.5\/bin\/eza, live, read 12 files and folders in its last 10 s/.test(pw), `the moment's words (${pw})`);
  pass("6 (the binary): a process's words start with its name, its binary and where its links lead (eza · /opt/homebrew/bin/eza → …/Cellar/eza/0.23.5/bin/eza); one with no link says the path once; one with none sent reads as before; its moment's words the same, its files and folders counted as such");
}

// ---- 7. the chips per kind on the truth's 09, 08, 07, 05 and 06 --------------------------------------------------------
if (on(7)) {
  const T = 1_800_000_000_000, LIFE = 10_000, B = "1@1";
  const counts = (files, outside = []) => TB.liveKindCounts({ files, outside }, T + 100, LIFE);
  const near = c => ({ read: c.read, write: c.write, new: c.new, gone: c.gone });
  // 09 `touch new.txt README.md`: new.txt made (opened to write, O_CREAT), README.md opened to write: ✏ 2, + 1 (the
  // contract: new.txt was opened for writing and made; TRUTH-2C's expect.py counted each entry once by its did).
  const TU = "1@1/touch";
  assert.deepEqual(near(counts([entry("new.txt", [[TU, "new", 1, T, { new: T, write: T }]]), entry("README.md", [[TU, "write", 1, T]])])), { read: 0, write: 2, new: 1, gone: 0 }, "09 touch: ✏ 2, + 1");
  // 08 `mkdir -p a/b/c` (ENG-2C4: each folder made a "new" touch): + 3.
  const MK = "1@1/mkdir";
  assert.deepEqual(near(counts(["a", "a/b", "a/b/c"].map((p, i) => folder(p, [[MK, "new", 1, T + i]])))), { read: 0, write: 0, new: 3, gone: 0 }, "08 mkdir -p: + 3, the folders made");
  // 07 `rm -rf src` (today's engine): ✕ 5 (3 files, 2 folders), 👁 2 (rm's details reads of the folders), ✏ 0.
  const RM = "1@1/rm", del = t => [RM, "write", 1, t, { gone: t }];
  const c07 = counts([folder("src", [[RM, "read", 1, T - 1]], { gone: T }), folder("src/lib", [[RM, "read", 1, T - 2]], { gone: T - 1 }),
    entry("src/lib/helper.txt", [del(T - 2)], { gone: T - 2, did: "write" }), entry("src/main.py", [del(T - 1)], { gone: T - 1, did: "write" }), entry("src/tool.js", [del(T - 1)], { gone: T - 1, did: "write" })]);
  assert.deepEqual(near(c07), { read: 2, write: 0, new: 0, gone: 5 }, `07 rm -rf: ✕ 5, 👁 2, ✏ 0 (expect.py: ✏ 3 from did "write" alone) (${JSON.stringify(c07)})`);
  // 05 `mv notes.txt notes-moved.txt` (today: the new name new; ENG-2C4: the old name gone too): + 1 (+ ✕ 1 with ENG-2C4).
  const MV = "1@1/mv";
  assert.deepEqual(near(counts([entry("notes-moved.txt", [[MV, "new", 1, T]])])), { read: 0, write: 0, new: 1, gone: 0 }, "05 mv a file (today's engine): + 1");
  assert.deepEqual(near(counts([entry("notes-moved.txt", [[MV, "new", 1, T]]), entry("notes.txt", [[MV, "write", 1, T, { gone: T }]], { gone: T, did: "write" })])), { read: 0, write: 0, new: 1, gone: 1 }, "05 mv a file (ENG-2C4): + 1, ✕ 1");
  // 06 `mv docs docs-moved` (ENG-2C4: both names touched): + 1, ✕ 1.
  assert.deepEqual(near(counts([folder("docs-moved", [[MV, "new", 1, T]]), folder("docs", [[MV, "write", 1, T, { gone: T }]], { gone: T, did: "write" })])), { read: 0, write: 0, new: 1, gone: 1 }, "06 mv a folder (ENG-2C4): + 1, ✕ 1");
  // (Each count is what its chip alone shows: the tree's rows under that kind alone are as many.)
  const w = await treeWorld(), m = w.monitor(), T2 = H().clock + 50;
  const files = [folder("src", [[RM, "read", 1, T2 - 1]], { gone: T2 }), folder("src/lib", [[RM, "read", 1, T2 - 2]], { gone: T2 - 1 }),
    entry("src/lib/helper.txt", [[RM, "write", 1, T2 - 2, { gone: T2 - 2 }]], { gone: T2 - 2, did: "write" }), entry("src/main.py", [[RM, "write", 1, T2 - 1, { gone: T2 - 1 }]], { gone: T2 - 1, did: "write" }),
    entry("src/tool.js", [[RM, "write", 1, T2 - 1, { gone: T2 - 1 }]], { gone: T2 - 1, did: "write" })];
  await show(w, picture(1, T2, [proc(B, "bash", []), proc(RM, "rm", [["src/main.py", "gone", T2 - 1]], { parent: B })], files));
  for (const [k, n] of [["gone", 5], ["read", 2]]) {
    await w.click(`top-kind:${k}`); await w.frame(); await settle(w);
    const lit = m.L.rows.filter(r => r.live && r.space == null && !r.pinned && (r.kind === "file" || r.members?.includes(r.key))).length;
    assert.equal(lit, n, `${k} alone shows ${n} rows: its chip's count (${m.L.rows.filter(r => r.live).map(r => r.key)})`);
    assert.equal(chip(w, k), String(n), `(its chip ${chip(w, k)})`);
    await w.click(`top-kind:${k}`); await w.frame(); await settle(w);
  }
  pass("7 (the chips per kind): 09 touch ✏2 +1 (new.txt opened to write and made: the contract; expect.py's ✏1 is its simplification), 08 mkdir -p +3, 07 rm -rf ✕5 👁2 ✏0 (expect.py's ✏3 took did alone: a delete-only row wrote nothing), 05 +1 (and ✕1 with ENG-2C4), 06 +1 ✕1; each count is what its chip alone shows in the tree");
}

// ---- 8. Settings › Watch: what comet doesn't watch yet ------------------------------------------------------------------
if (on(8)) {
  assert(/^Not watched yet: the shell's PATH search and failed lookups, access checks, link reads, time changes, folder changes \(cd\), pipes, sockets, signals, exit codes, terminal output/.test(ST.NOT_WATCHED), `the line's words (${ST.NOT_WATCHED})`);
  const w = await treeWorld();
  // (The settings window as Herdr opens it (show.mjs settingsWin): a copy of the mod with its props.)
  const props = { role: "settings", at: Date.now(), section: "watch" }, win = S.open(mod.main.default, props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...props, overlay: "ov1" };
  let t = null;
  for (let i = 0; i < 4; i++) { await S.settle(); S.draw(win); t = S.tree(win); await w.frame(); }
  const foot = t.all.find(n => S.idOf(n) === "settings-foot-watch");
  assert(foot, `Watch's closing line drawn (05a289c: none; ${t.all.map(n => S.idOf(n)).filter(x => /^settings-(section|foot)/.test(x ?? ""))})`);
  assert.equal(text(foot), ST.NOT_WATCHED, "its words");
  await S.closeCopy(win);
  pass("8 (Settings › Watch): its closing line, drawn after its rows, names what isn't watched yet: the PATH search and failed lookups, access checks, link reads, time changes, cd, pipes, sockets, signals, exit codes, terminal output, the environment (never kept)");
}

// ---- 9. a folder closed by hand opens again on another program's touch inside it ---------------------------------------
if (on(9)) {
  const TR = await import(modFile("tree")), K = "comet.tree.open.sp", B = "1@1";
  const opened = w => w.h.shared.get(K) ?? {};
  const toggle = async (w, key) => { const m = w.monitor(); S.call(w.root, "event", cx => m.toggleRow(m.L.row.get(key), cx)); await w.frame(); await w.frame(); };
  const isOpen = (m, key) => m.L.row.get(key)?.open === true;
  // (9a, his exact case: `ls` in hello_cargo (starship's git status had stat'ed src/main.rs after the prompt, so src/ is
  // open with main.rs under it), src/ closed by hand, then `ls src`: a new eza run reads src/main.rs.)
  {
    const w = await treeWorld(), m = w.monitor(), T = H().clock + 50, E = "1@1/eza", ST = "1@1/starship";
    const p1 = picture(1, T, [proc(B, "bash", [], { pid: 900 }), proc(E, "eza", [["Cargo.toml", "read", T - 300]], { parent: B, pid: 1001 }), proc(ST, "starship", [["src/main.rs", "read", T - 200]], { parent: B, pid: 2001 })],
      [folder("", [[E, "read", 1, T - 310]]), folder("src", [[E, "read", 1, T - 305]]), entry("Cargo.toml", [[E, "read", 1, T - 300]]), entry("src/main.rs", [[ST, "read", 1, T - 200]])]);
    await show(w, p1);
    assert(isOpen(m, "src") && row(m, "src/main.rs")?.live, "(src/ open, main.rs under it)");
    await toggle(w, "src");
    const rec = TR.closeOf(opened(w).src);
    assert(rec && rec.runs.length === 1 && rec.runs[0][0] === ST && rec.runs[0][1] === 2001 && Number.isFinite(rec.at), `closed by hand: against starship's run, the programs touching inside it (${JSON.stringify(opened(w).src)})`);
    assert(!isOpen(m, "src") && m.L.row.get("src")?.closed && !row(m, "src/main.rs"), "src/ closed: one row");
    // (`ls src`: eza again, another run (pid 1002), reads src/ and src/main.rs.)
    await w.frame(600);
    const T2 = H().clock + 50, E2 = proc(E, "eza", [["src/main.rs", "read", T2 - 100]], { parent: B, pid: 1002, argv: ["eza", "-lh", "src"] });
    let ripple = false, lit = false;
    await show(w, picture(2, T2, [proc(B, "bash", [], { pid: 900 }), E2], [folder("", [[E, "read", 1, T - 310]]), folder("src", [[E, "read", 1, T2 - 110]]), entry("Cargo.toml", [[E, "read", 1, T - 300]]),
      entry("src/main.rs", [[E, "read", 1, T2 - 100], [ST, "read", 1, T - 200]])]), { before: m => { ripple = m.flow.ripples.some(r => r.key === "src/main.rs"); lit = Boolean(m.L.row.get("src/main.rs")?.live); } });
    assert(ripple && lit, `\`ls src\`: src/ opens, main.rs's row lit with its ripple (05a289c: closed for good, the ripple onto the closed row) (${ripple}, ${lit})`);
    assert(isOpen(m, "src") && !("src" in opened(w)), `src/ open, his close forgotten in the shared state (${JSON.stringify(opened(w))})`);
    pass("9a (his case): ls in hello_cargo, src/ closed by hand (against starship's run, touching inside), then `ls src`: the new eza run's touch opens src/ again, main.rs's row lights with its ripple, the close forgotten");
  }
  // (9b, the build case: target/ closed while one build writes; its rustc runs on (new pids, the same cargo): it stays
  // closed; a second build (another cargo pid): it opens.)
  {
    const w = await treeWorld(), m = w.monitor(), C = "1@1/cargo", R = "1@1/cargo/rustc";
    const build = (seq, t, cargoPid, rustcPid, names) => picture(seq, t, [proc(B, "bash", [], { pid: 900 }), proc(C, "cargo", [], { parent: B, pid: cargoPid }),
      proc(R, "rustc", names.map((n, i) => [`target/debug/${n}`, "write", t - 100 + i]), { parent: C, pid: rustcPid })],
      [folder("target", [[C, "read", 1, t - 200]]), ...names.map((n, i) => entry(`target/debug/${n}`, [[R, "write", 1, t - 100 + i]]))]);
    const T = H().clock + 50;
    await show(w, build(1, T, 3001, 3002, ["a.rlib", "b.rlib"]));
    assert(isOpen(m, "target"), "(target/ open with the build's files)");
    await toggle(w, "target");
    const rec = TR.closeOf(opened(w).target);
    assert(rec && rec.runs.some(r => r[0] === C && r[1] === 3001), `closed against the build's run: its cargo (rustc's run is its cargo's) (${JSON.stringify(opened(w).target)})`);
    await w.frame(600);
    const T2 = H().clock + 50;
    await show(w, build(2, T2, 3001, 3003, ["c.rlib"]));
    assert(!isOpen(m, "target") && m.L.row.get("target")?.closed && TR.closeOf(opened(w).target), "the same build writing on (another rustc, the same cargo): target/ stays closed");
    await w.frame(600);
    const T3 = H().clock + 50;
    await show(w, build(3, T3, 3101, 3102, ["d.rlib"]));
    assert(isOpen(m, "target") && !("target" in opened(w)), `a second build (another cargo run): target/ opens, the close forgotten (${JSON.stringify(opened(w))})`);
    pass("9b (a build): target/ closed by hand while a build writes stays closed through that build's rustc runs (the same cargo run), and a second build opens it, its close forgotten");
  }
  // (9c, a folder closed with nothing touching inside it: any touch inside opens it, the same program's too.)
  {
    const w = await treeWorld(), m = w.monitor(), RG = "1@1/rg", T = H().clock + 50;
    const p = (seq, t, list) => picture(seq, t, [proc(B, "bash", [], { pid: 900 }), proc(RG, "rg", list.map(([f, at]) => [f, "read", at]), { parent: B, pid: 4001 })], list.map(([f, at]) => entry(f, [[RG, "read", 1, at]])));
    await show(w, p(1, T, [["docs/guide.md", T - 100]]));
    H().clock = T + 11_000;
    await show(w, { ...p(2, T + 11_000, [["docs/guide.md", T - 100]]) });
    assert(m.L.row.get("docs")?.gray, "(docs/ gray: its rows' life over)");
    await toggle(w, "docs");
    await toggle(w, "docs");
    const rec = TR.closeOf(opened(w).docs);
    assert(rec && rec.runs.length === 0, `closed with nothing touching inside it: against nobody (${JSON.stringify(opened(w).docs)})`);
    await w.frame(600);
    const T3 = H().clock + 50;
    await show(w, p(3, T3, [["docs/guide.md", T - 100], ["docs/notes.md", T3 - 50]]));
    assert(isOpen(m, "docs") && row(m, "docs/notes.md")?.live && !("docs" in opened(w)), "rg's next touch inside (the same run): docs/ opens, the close forgotten");
    pass("9c (closed with nothing inside touching): a close against nobody, and the next touch inside opens it, whoever makes it");
  }
  // (9d, the layout and a docked pane of the space: one close, both closed; another program's touch, both open; the
  // shared state forgets it once.)
  {
    const w = await treeWorld(), m = w.monitor(), RG = "1@1/rg", LS = "1@1/ls", T = H().clock + 50;
    const pane = S.open(w.mod.main.default, { space: "sp", dock: true });
    const p1 = picture(1, T, [proc(B, "bash", [], { pid: 900 }), proc(RG, "rg", [["src/a.rs", "read", T - 100]], { parent: B, pid: 5001 })], [entry("src/a.rs", [[RG, "read", 1, T - 100]])]);
    w.core.push(p1);
    for (let i = 0; i < 60 && (m.pic?.seq !== 1 || pane.monitor.pic?.seq !== 1); i++) await w.frame(50);
    await w.frame(); await settle(w);
    assert(isOpen(m, "src") && isOpen(pane.monitor, "src"), "(both views: src/ open)");
    // (Herdr renders every copy that read a shared value it changed: the pane drawn as it would be.)
    const drawPane = async () => { await S.settle(); S.draw(pane); await w.frame(20); };
    S.draw(pane);
    await toggle(w, "src");
    for (let i = 0; i < 6; i++) await drawPane();
    assert(!isOpen(m, "src") && !isOpen(pane.monitor, "src"), "closed in the layout: closed in the pane too at once, before any picture (one shared state)");
    let writes = 0;
    const set0 = S.setShared;
    await w.frame(600);
    const T2 = H().clock + 50;
    w.core.push(picture(2, T2, [proc(B, "bash", [], { pid: 900 }), proc(LS, "ls", [["src/b.rs", "read", T2 - 50]], { parent: B, pid: 5002 })], [entry("src/a.rs", [[RG, "read", 1, T - 100]]), entry("src/b.rs", [[LS, "read", 1, T2 - 50]])]));
    const before = JSON.stringify(opened(w));
    const writes0 = (w.h.sharedWrites ?? []).length;
    for (let i = 0; i < 60 && (m.pic?.seq !== 2 || pane.monitor.pic?.seq !== 2); i++) { await w.frame(50); S.draw(pane); }
    await w.frame(); await settle(w); await drawPane(); await drawPane();
    writes = (w.h.sharedWrites ?? []).slice(writes0).filter(([k]) => k === K).length;
    void before;
    assert(isOpen(m, "src") && isOpen(pane.monitor, "src"), "ls's touch inside: open in both views");
    assert(!("src" in opened(w)) && writes === 1, `the close forgotten once, by the first view to see it (${writes} writes, ${JSON.stringify(opened(w))})`);
    assert(set0 === S.setShared, "(the stub's own)");
    await S.closeCopy(pane);
    pass("9d (two views): a close in the layout closes the folder in the pane too; another program's touch opens it in both, its close forgotten once");
  }
  // (9e, a group: opened by hand, closed; another program's touch inside one of its folders opens it again.)
  {
    const w = await treeWorld(), m = w.monitor(), RG = "1@1/rg", LS = "1@1/ls", T = H().clock + 50;
    const names = ["run-1", "run-2", "run-3", "run-4"];
    const p1 = picture(1, T, [proc(B, "bash", [], { pid: 900 }), proc(RG, "rg", names.map((n, i) => [`tmp/${n}/x`, "read", T - 100 + i]), { parent: B, pid: 6001 })],
      names.map((n, i) => entry(`tmp/${n}/x`, [[RG, "read", 1, T - 100 + i]])));
    await show(w, p1);
    const g = m.L.rows.find(r => r.group > 0);
    assert(g && g.key.includes("\u2063"), `(the group row ${g?.name} ×${g?.group})`);
    await toggle(w, g.key);
    assert(opened(w)[g.key] === true && isOpen(m, g.key), "(opened by hand)");
    await toggle(w, g.key);
    assert(TR.closeOf(opened(w)[g.key]) && !isOpen(m, g.key), "closed by hand: a close record");
    await w.frame(600);
    const T2 = H().clock + 50;
    let first = null;
    await show(w, picture(2, T2, [proc(B, "bash", [], { pid: 900 }), proc(LS, "ls", [["tmp/run-2/y", "read", T2 - 50]], { parent: B, pid: 6002 })],
      [...names.map((n, i) => entry(`tmp/${n}/x`, [[RG, "read", 1, T - 100 + i]])), entry("tmp/run-2/y", [[LS, "read", 1, T2 - 50]])]),
      { before: m => { first = { open: isOpen(m, g.key), row: Boolean(m.L.row.get("tmp/run-2/y")?.live), ripple: m.flow.ripples.some(r => r.key === "tmp/run-2/y") }; } });
    assert(first.open && first.row && first.ripple, `ls's touch inside run-2/: the group open in the layout the picture came with, the file's row lit with its ripple (${JSON.stringify(first)})`);
    assert(isOpen(m, g.key) && opened(w)[g.key] === true && m.L.rows.some(r => r.key === "tmp/run-2/y" && r.live), `and kept open (${JSON.stringify(opened(w)[g.key])})`);
    // (A group right under `/` ("/\u2063vol#": /vol1, /vol2, /vol3): its insides are /vol1/… and the rest, not the project's.)
    {
      const RG2 = "1@1/rg2", CG = "1@1/cargo", T3 = H().clock;
      const pic = picture(3, T3, [proc(B, "bash", [], { pid: 900 }), proc(RG2, "rg", [], { parent: B, pid: 6003 }), proc(CG, "cargo", [], { parent: B, pid: 6004 })],
        [entry("src/main.rs", [[CG, "read", 1, T3 - 10]]), entry("vol9/x", [[CG, "read", 1, T3 - 10]])], { outside: ["/vol1/a", "/vol2/b", "/vol3/c"].map(p => entry(p, [[RG2, "read", 1, T3 - 20]])) });
      const rec = TR.closeRecord(pic, "/\u2063vol#", T3, 10000);
      assert(rec.runs.length === 1 && rec.runs[0][0] === RG2 && rec.runs[0][1] === 6003, `a group right under /: its close is against rg, whose touches are inside it, not cargo's in the project (${JSON.stringify(rec.runs)})`);
    }
    pass("9e (a group): opened, closed by hand, then another program's touch inside one of its folders opens it again, the file's row lit; a group right under / holds /vol1/… alone");
  }
}

console.log(`truth2c.mjs: ${passed} sections passed`);
