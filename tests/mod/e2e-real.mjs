// Part E2E-2C (Dec 13 2026): round 2c's mod against the real round 2c engine, no fakes on the engine side. Every check
// of the merged mod before this used fake engines (fakecore.mjs, the gate's comet-fake-gatev2c.py); here the mod's stub
// world (harness.mjs) runs with its exec of comet-core going to the real binary, which runs `comet-core serve` in a
// folder of the run's own (its state, socket, config and the watcher's pipes under a temp HOME, as core/tests/serve.rs
// sets one up: COMET_WATCHER=eslogger, COMET_RUN, COMET_STATE, COMET_CONFIG, COMET_HC, COMET_HERDR_APP ...), fed by
// e2e-feed.mjs (eslogger played from the Mac's recordings at their own times, moved to now) and a fake hc and herdr-app
// that give the recording's space and terminals with its pids. The stub's clock follows the real one (the pump).
//   COMET_CORE_BIN=<engine's comet-core> node tests/mod/e2e-real.mjs        (E2E_ONLY=scene,cargo,lag,...: some parts)
//   E2E_DIR: where the run's folders go (default: a temp folder); E2E_KEEP=1 keeps them; E2E_SLOW_BATCH_MS: the lag part's
//   slow batch (default 60); E2E_TAIL: the scene tail's steps (rowlife,show,quiet,restart).
// Its parts, each over a whole recording and its quiet tail:
//   scene  the mac scene (tests/fixtures/mac-scene, 22,124 lines over 14.7 s), then in its tail: each chip alone and the
//          per-kind who rows under it, Row life's 20 steps, every Show switch on and off, a view hidden and shown again,
//          serve stopped and started again (a new run);
//   cargo  the cargo test (mac-cargo-test, 14,227 lines over 3.3 s);
//   lag    the cargo test into a serve slowed by COMET_SLOW_BATCH_MS: the badge from the real lag_s, up and back.
// Every answer the mod's loop gets is checked against the contract (changes-protocol.md) by a rebuild of its own (not the
// mod's changes.js nor fakecore.mjs): kinds, v on every entry, procs' order, digests and counts, the lag fields; and at
// every drawn picture what the mod holds and draws against that rebuild (its lists, the chips' counts, the live rows).
process.env.TZ = "UTC";
const REAL = Date.now.bind(Date);
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, realpathSync, mkdtempSync, chmodSync, createWriteStream } from "node:fs";
import { join } from "node:path";
import net from "node:net";
import { gunzipSync } from "node:zlib";
import { world, S, text, loadMod, HERE, REPO, modFile } from "./harness.mjs";

const BIN = process.env.COMET_CORE_BIN;
if (!BIN || !existsSync(BIN)) { console.error("COMET_CORE_BIN must name the engine's comet-core (engine-2c's build)"); process.exit(2); }
const FX = join(REPO, "tests", "fixtures");
const WORK = realpathSync(process.env.E2E_DIR ? (mkdirSync(process.env.E2E_DIR, { recursive: true }), process.env.E2E_DIR) : mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "e2e2c.")));
const ONLY = process.env.E2E_ONLY ? new Set(process.env.E2E_ONLY.split(",")) : null;
const on = p => ONLY === null || ONLY.has(p);
const UID = process.getuid();
const sleepReal = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));
const clone = x => JSON.parse(JSON.stringify(x));
const H = () => globalThis.__cometHost;

// ---------------------------------------------------------------- results
const results = [];
let current = null;
function part(name) { current = { part: name, checks: [], notes: [] }; results.push(current); console.log(`\n== ${name}`); return current; }
function check(name, ok, detail = "") {
  current.checks.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 2000) });
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}${detail ? ` (${String(detail).slice(0, 400)})` : ""}`);
}
const note = s => { current.notes.push(String(s)); console.log(`  note: ${s}`); };
function saveResults() { writeFileSync(join(WORK, "results.json"), JSON.stringify({ bin: BIN, at: new Date().toISOString(), platform: process.platform, results }, null, 1)); }

// ---------------------------------------------------------------- the fake system (core/tests/serve.rs's, with the recording's Herdr)
const RECORDED = { home: "/Users/owner", tmp: "/private/var/folders/00/owner/T", tmp2: "/var/folders/00/owner/T", uid: 503 };
function makeSystem(tag, scene) {
  const root = realpathSync(mkdtempSync(join(WORK, `${tag}.`)));
  const P = { root, run: join(root, "run"), state: join(root, "state"), config: join(root, "config"), herdr: join(root, "herdr"), bin: join(root, "bin"), home: join(root, "home"), tmp: join(root, "T") };
  for (const d of [P.run, join(P.run, "user"), P.config, P.herdr, P.bin, P.home, P.tmp, join(root, "daemons"), join(root, "agents")]) mkdirSync(d, { recursive: true });
  chmodSync(P.run, 0o755); chmodSync(join(P.run, "user"), 0o700);
  for (const f of ["events.pipe", "close.pipe"]) { const r = spawnSync("mkfifo", ["-m", "600", join(P.run, f)]); if (r.status !== 0) throw new Error(`mkfifo: ${r.stderr}`); }
  P.map = [[RECORDED.tmp, P.tmp], [RECORDED.tmp2, P.tmp], [RECORDED.home, P.home]];
  const mapText = s => { let out = s; for (const [a, b] of P.map) out = out.split(a).join(b); return out; };
  const herdr = JSON.parse(mapText(readFileSync(join(FX, `${scene}.herdr.json`), "utf8")));
  const sp = herdr["herdr-app ls"].spaces[0];
  P.space = sp; P.folder = sp.folder;
  // (The project as the recordings began: rift's 22 files at acdc3be, empty but .gitignore, and a checkout's .git.)
  const files = JSON.parse(readFileSync(join(FX, "rift-acdc3be.files.json"), "utf8")).files;
  for (const [f, body] of Object.entries(files)) {
    const p = join(P.folder, f);
    if (f.endsWith("/")) { mkdirSync(p, { recursive: true }); continue; }
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, body ?? "");
  }
  spawnSync("git", ["-c", "init.defaultBranch=main", "init", "-q"], { cwd: P.folder });
  // (The fake hc and herdr-app of serve.rs: what the test wrote in herdr/.)
  const h = P.herdr;
  writeFileSync(join(P.bin, "hc"), `#!/bin/sh
# A fake hc: what the test wrote in ${h}.
follow() { n=1; while kill -0 $PPID 2>/dev/null; do l=$(sed -n "\${n}p" "$1" 2>/dev/null); if [ -n "$l" ]; then printf '%s\\n' "$l"; n=$((n+1)); else sleep 0.05; fi; done; }
case "$*" in
  "events --json --doc herdr-app") echo '{"channel":null,"seq":0,"terminals":[]}'; follow "${h}/doc.jsonl" ;;
  "events --json") cat "${h}/snapshot.json"; follow "${h}/events.jsonl" ;;
  "ls --json") cat "${h}/hc-ls.json" ;;
  *) exit 2 ;;
esac
`);
  writeFileSync(join(P.bin, "herdr-app"), `#!/bin/sh\n[ "$1" = ls ] && exec cat "${h}/ls.json"\nexit 2\n`);
  chmodSync(join(P.bin, "hc"), 0o755); chmodSync(join(P.bin, "herdr-app"), 0o755);
  writeFileSync(join(h, "ls.json"), JSON.stringify(herdr["herdr-app ls"]));
  writeFileSync(join(h, "hc-ls.json"), JSON.stringify(herdr["hc ls --json"]));
  const snap = herdr["hc events --json"], made = REAL() - 60000;
  snap.terminals.forEach((t, i) => { t.created_ms = made + 500 * i; });
  P.terminals = snap.terminals;
  writeFileSync(join(h, "snapshot.json"), `${JSON.stringify(snap)}\n`);
  for (const f of ["events.jsonl", "doc.jsonl"]) writeFileSync(join(h, f), "");
  const settings = existsSync(join(FX, `${scene}.settings.json`)) ? readFileSync(join(FX, `${scene}.settings.json`), "utf8") : null;
  if (settings) writeFileSync(join(P.config, "settings.json"), settings);
  P.env = { PATH: process.env.PATH, LANG: process.env.LANG ?? "C", HOME: P.home, TMPDIR: P.tmp, COMET_WATCHER: "eslogger", COMET_RUN: P.run, COMET_STATE: P.state, COMET_CONFIG: P.config,
    COMET_HC: join(P.bin, "hc"), COMET_HERDR_APP: join(P.bin, "herdr-app"), COMET_LAUNCH_DAEMONS: join(root, "daemons"), COMET_LAUNCH_AGENTS: join(root, "agents"), COMET_BIN: P.bin,
    COMET_ROOT_UID: String(UID), COMET_PROBE_MS: "3000", COMET_RENEW_MS: "300", COMET_FIRSTS_MS: "600000" };
  // (macOS checks a new program the first time it runs, most of a second: run the fakes once, as serve.rs does.)
  for (const [b, a] of [["hc", "ls"], ["herdr-app", "ls"]]) spawnSync(join(P.bin, b), [a], { stdio: "ignore" });
  // (The recording's pids that are real processes here: serve walks the system's process tree for a process first seen
  // with no parent kept, so one of them would give that process a real family.)
  const pids = new Set([...gunzipSync(readFileSync(join(FX, `${scene}.jsonl.gz`))).toString("utf8").matchAll(/"pid":(\d+)/g)].map(x => Number(x[1])));
  P.pidsHere = [...pids].filter(pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } });
  P.pids = pids.size;
  return P;
}
function startServe(P, extra = {}) {
  const log = createWriteStream(join(P.root, `serve-${(P.serves = (P.serves ?? 0) + 1)}.log`));
  const ch = spawn(BIN, ["serve"], { env: { ...P.env, ...extra }, stdio: ["ignore", "ignore", "pipe"] });
  ch.stderr.pipe(log);
  P.serve = ch;
  return ch;
}
async function stopServe(P) {
  const ch = P.serve;
  if (!ch || ch.exitCode !== null) return;
  const done = new Promise(r => ch.once("exit", r));
  ch.kill("SIGTERM");
  await Promise.race([done, sleepReal(5000)]);
  if (ch.exitCode === null && ch.signalCode === null) { ch.kill("SIGKILL"); await done; }
}
// The socket's status (serve.rs status): one JSON line asked, one answered.
function status(P, ms = 3000) {
  return new Promise(resolve => {
    const s = net.createConnection(join(P.state, "sock"));
    let buf = "", done = false;
    const end = v => { if (done) return; done = true; try { s.destroy(); } catch (_) { /* gone */ } resolve(v); };
    s.setTimeout(ms, () => end(null));
    s.on("error", () => end(null));
    s.on("connect", () => s.write(`${JSON.stringify({ op: "status" })}\n`));
    s.on("data", d => { buf += d; const i = buf.indexOf("\n"); if (i >= 0) { try { end(JSON.parse(buf.slice(0, i))); } catch (_) { end(null); } } });
    s.on("end", () => { try { end(JSON.parse(buf)); } catch (_) { end(null); } });
  });
}
async function waitServe(P, ms = 15000) {
  const t = REAL();
  while (REAL() - t < ms) { const st = await status(P, 1000); if (st) return st; await sleepReal(50); }
  return null;
}
function feed(P, scene, o = {}) {
  const cfg = { pipe: join(P.run, "events.pipe"), want: join(P.run, "user", "want"), recording: join(FX, `${scene}.jsonl.gz`), uid: UID, fromUid: RECORDED.uid, map: P.map,
    out: join(P.root, `feed-${scene}.json`), perLine: Boolean(o.perLine) };
  const cf = join(P.root, `feed-${scene}.cfg.json`);
  writeFileSync(cf, JSON.stringify(cfg));
  const ch = spawn(process.execPath, [join(HERE, "e2e-feed.mjs"), cf], { stdio: ["ignore", "ignore", "pipe"] });
  let err = "";
  ch.stderr.on("data", d => { err += d; });
  const F = { ch, out: cfg.out, err: () => err, state: () => { try { return JSON.parse(readFileSync(cfg.out, "utf8")); } catch (_) { return null; } } };
  F.ended = new Promise(r => ch.once("exit", code => { F.code = code; r(code); }));
  return F;
}

// ---------------------------------------------------------------- the real comet-core under the stub's exec
// Every call the mod makes runs the real binary with the system's environment; each next answer is logged with its args.
function realCore(P) {
  const C = {
    P, log: [], calls: 0, errors: [],
    exec(args, _opts, rec) {
      C.calls++;
      const t0 = REAL();
      return new Promise(resolve => {
        const ch = spawn(BIN, args, { env: P.env, stdio: ["ignore", "pipe", "pipe"] });
        const out = [], err = [];
        ch.stdout.on("data", d => out.push(d)); ch.stderr.on("data", d => err.push(d));
        ch.on("error", e => resolve({ code: 127, stdout: "", stderr: String(e) }));
        ch.on("close", code => {
          const stdout = Buffer.concat(out).toString("utf8"), stderr = Buffer.concat(err).toString("utf8");
          if (args[0] === "next" || args[0] === "settings" || args[0] === "open" || args[0] === "seen" || args[0] === "close") {
            let a = null;
            try { a = JSON.parse(stdout.trim().split("\n").find(l => l.startsWith("{")) ?? "null"); } catch (_) { a = null; }
            const e = { t0, t1: REAL(), args: [...args], code, a, bytes: stdout.length, copy: rec?.task ?? rec?.view ?? null, stderr: stderr.slice(-300) };
            C.log.push(e);
            C.onAnswer?.(e);
          }
          resolve({ code, stdout, stderr });
        });
      });
    },
  };
  return C;
}

// ---------------------------------------------------------------- the contract's rebuild, apart from the mod
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
const digest = (files, outside, procs) => {
  let d = 0;
  for (const e of files) d = (d ^ fnv(`f:${e.path}\u0000${e.v}`)) >>> 0;
  for (const e of outside) d = (d ^ fnv(`o:${e.path}\u0000${e.v}`)) >>> 0;
  for (const e of procs) d = (d ^ fnv(`p:${e.id}\u0000${e.v}`)) >>> 0;
  return d.toString(16).padStart(8, "0");
};
const procCmp = (a, b) => (a.started ?? 0) - (b.started ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const move30 = (l, k) => {
  if (!l || !(k > 0)) return l;
  const mv = a => Array.isArray(a) ? (k >= a.length ? a.map(() => 0) : [...a.slice(k), ...new Array(k).fill(0)]) : a;
  return { ...l, read: mv(l.read), written: mv(l.written) };
};
const isInt = v => Number.isInteger(v) && v >= 0;
// One caller's series: each answer taken in order, the whole picture worked out, every rule of the contract checked.
class Rebuild {
  constructor(name) { this.name = name; this.pics = new Map(); this.bad = []; this.n = { picture: 0, changes: 0, lagOnly: 0, error: 0, whole: 0 }; this.who = { four: 0, five: 0, fiveSame: 0, goneOnly: 0, goneNotWrite: 0 }; this.lag = []; this.sizes = []; }
  fail(why) { if (this.bad.length < 200) this.bad.push(why); }
  // (Each path's last few sets and gones, for reading a mismatch.)
  mark(p, what) { const m = (this.marks ??= new Map()); const l = m.get(p) ?? []; l.push(what); if (l.length > 6) l.shift(); m.set(p, l); }
  key(run, seq) { return `${run}:${seq}`; }
  whoRows(e) {
    for (const w of Array.isArray(e.who) ? e.who : []) {
      if (!Array.isArray(w)) { this.fail(`a who row that isn't a list at ${e.path}`); continue; }
      if (w.length === 4) { this.who.four++; if (!["read", "write", "new"].includes(w[1])) this.fail(`a four-element who row of kind ${w[1]} at ${e.path}`); continue; }
      if (w.length !== 5 || !w[4] || typeof w[4] !== "object") { this.fail(`a who row of ${w.length} elements at ${e.path}: ${JSON.stringify(w)}`); continue; }
      this.who.five++;
      const ks = Object.keys(w[4]);
      if (ks.some(k => !["read", "write", "new", "gone"].includes(k))) this.fail(`a who row's kinds ${ks} at ${e.path}`);
      if (ks.length === 1 && ks[0] === w[1] && w[4][w[1]] === w[3]) { this.who.fiveSame++; this.fail(`a who row's object only repeats its did and last at ${e.path}: ${JSON.stringify(w)}`); }
      if (ks.length === 1 && ks[0] === "gone") { this.who.goneOnly++; if (w[1] !== "write") { this.who.goneNotWrite++; this.fail(`a delete-only who row's did ${w[1]} at ${e.path}`); } }
      const newest = Math.max(...ks.map(k => w[4][k]));
      if (newest !== w[3]) this.fail(`a who row's last ${w[3]} isn't its newest kind's time ${newest} at ${e.path}`);
    }
  }
  take(e) {
    const a = e.a;
    if (!a || a.comet !== 1) { this.n.error++; this.fail(`not one JSON line: ${e.args.join(" ")} (${e.stderr})`); return null; }
    if (a.kind === "error") { this.n.error++; (this.codes ??= {})[a.code] = (this.codes[a.code] ?? 0) + 1; if (a.code !== "io" && !(a.code === "no_engine" && this.stopped)) this.fail(`error ${a.code}: ${a.message} (${e.args.join(" ")})`); return null; }
    const changes = e.args.includes("--changes");
    // (The lag fields: three whole numbers at the end of every live answer, lag_s 0 or behind_ms's whole seconds, at least 2.)
    for (const k of ["behind_ms", "backlog", "lag_s"]) if (!isInt(a[k])) this.fail(`seq ${a.seq}: ${k} is ${JSON.stringify(a[k])}`);
    const keys = Object.keys(a);
    if (keys.slice(-3).join(",") !== "behind_ms,backlog,lag_s") this.fail(`seq ${a.seq}: the lag fields aren't last (${keys.slice(-4).join(",")})`);
    if (a.lag_s !== 0 && !(a.lag_s >= 2 && a.lag_s === Math.floor(a.behind_ms / 1000))) this.fail(`seq ${a.seq}: lag_s ${a.lag_s} with behind_ms ${a.behind_ms}`);
    this.lag.push({ t: e.t1, seq: a.seq, behind: a.behind_ms, backlog: a.backlog, lag: a.lag_s, kind: a.kind, drew: e.args.includes("--lag-drawn") ? Number(e.args[e.args.indexOf("--lag-drawn") + 1]) : null });
    this.sizes.push(e.bytes);
    if (changes) {
      const i = e.args.indexOf("--lag-drawn");
      if (i < 0 || !/^\d+$/.test(e.args[i + 1] ?? "")) this.fail(`a --changes call without a whole --lag-drawn: ${e.args.join(" ")}`);
    }
    let pic;
    if (a.kind === "picture") {
      this.n.picture++;
      pic = { head: a, files: clone(a.files ?? []), outside: clone(a.outside ?? []), procs: clone(a.procs ?? []) };
      if (changes) {
        for (const [L, list] of [["files", pic.files], ["outside", pic.outside], ["procs", pic.procs]]) for (const x of list) if (!isInt(x.v) || x.v < 1 || x.v > a.seq) { this.fail(`whole picture ${a.seq}: ${L} ${x.path ?? x.id} with v ${x.v}`); break; }
      } else {
        this.n.whole++;
        for (const L of ["files", "outside", "procs"]) if (pic[L].some(x => "v" in x)) { this.fail(`a picture asked without --changes has v in ${L}`); break; }
      }
      for (let i = 1; i < pic.procs.length; i++) if (procCmp(pic.procs[i - 1], pic.procs[i]) > 0) { this.fail(`whole picture ${a.seq}: procs out of order at ${pic.procs[i].id}`); break; }
    } else if (a.kind === "changes") {
      this.n.changes++;
      const base = this.pics.get(this.key(a.run, a.after));
      if (!base) { this.fail(`changes ${a.seq} after ${a.after} of run ${a.run}: a picture this caller never had`); return null; }
      const at = Number(a.at), held = Number(base.head.at), k = Math.floor(at / 1000) - Math.floor(held / 1000);
      if (k < 0) this.fail(`changes ${a.seq}: at ${at} before the held ${held}`);
      const lists = {};
      for (const L of ["files", "outside", "procs"]) {
        const ch = a[L], id = L === "procs" ? "id" : "path";
        if (!ch || !Array.isArray(ch.set) || !Array.isArray(ch.gone)) { this.fail(`changes ${a.seq}: ${L} isn't {set, gone}`); return null; }
        const m = new Map(base[L].map(x => [x[id], x]));
        for (const g of ch.gone) { m.delete(g); if (L !== "procs") this.mark(g, `gone@${a.seq}`); }
        for (const x of ch.set) {
          if (L !== "procs") this.mark(x[id], `set@${a.seq}`);
          if (!isInt(x.v)) this.fail(`changes ${a.seq}: ${L} ${x[id]} without a whole v`);
          else if (L !== "procs" && !(x.v > a.after)) this.fail(`changes ${a.seq} after ${a.after}: ${L} ${x[id]} set with v ${x.v}`);
          else if (L === "procs" && !(x.v > a.after) && !((x.places ?? []).length || x.skipped)) this.fail(`changes ${a.seq} after ${a.after}: proc ${x.id} set with v ${x.v} and no places`);
          if (x.v > a.seq) this.fail(`changes ${a.seq}: ${L} ${x[id]} with v ${x.v} past the seq`);
          m.set(x[id], clone(x));
        }
        if (L === "procs") {
          const setIds = new Set(ch.set.map(x => x.id));
          for (const [pid, x] of m) if (!setIds.has(pid)) m.set(pid, { ...x, places: [], skipped: 0, last30: move30(x.last30, k) });
          for (let i = 1; i < ch.set.length; i++) if (procCmp(ch.set[i - 1], ch.set[i]) > 0) { this.fail(`changes ${a.seq}: procs' set out of order at ${ch.set[i].id}`); break; }
          lists.procs = [...m.values()].sort(procCmp);
        } else lists[L] = [...m.values()];
      }
      if (a.files.set.length + a.files.gone.length + a.outside.set.length + a.outside.gone.length + a.procs.set.length + a.procs.gone.length === 0 && a.seq === a.after) this.n.lagOnly++;
      pic = { head: a, ...lists };
      const n = { files_n: pic.files.length, outside_n: pic.outside.length, procs_n: pic.procs.length };
      for (const [f, v] of Object.entries(n)) if (a[f] !== v) this.fail(`changes ${a.seq} after ${a.after}: ${f} ${a[f]}, the rebuild has ${v}`);
      const d = digest(pic.files, pic.outside, pic.procs);
      if (a.digest !== d) this.fail(`changes ${a.seq} after ${a.after}: digest ${a.digest}, the rebuild's ${d}`);
      // (The smaller answer: changes only while set and gone together are fewer than the whole picture's entries.)
      const moved = ["files", "outside", "procs"].reduce((s, L) => s + a[L].set.length + a[L].gone.length, 0);
      if (!(moved < pic.files.length + pic.outside.length + pic.procs.length) && moved > 0) this.fail(`changes ${a.seq}: ${moved} set and gone, not fewer than the picture's ${pic.files.length + pic.outside.length + pic.procs.length}`);
    } else { this.fail(`an answer of kind ${a.kind}`); return null; }
    for (const L of ["files", "outside"]) for (const x of (a.kind === "changes" ? a[L].set : pic[L])) this.whoRows(x);
    // (A seq answered twice: the same picture, the procs' places aside (they're since each call's own --after).)
    const K = this.key(a.run, a.seq), was = this.pics.get(K);
    if (was) {
      const strip = p => JSON.stringify({ f: [...p.files].sort((x, y) => x.path < y.path ? -1 : 1), o: [...p.outside].sort((x, y) => x.path < y.path ? -1 : 1), p: p.procs.map(({ places: _a, skipped: _b, ...r }) => r) });
      if (strip(was) !== strip(pic)) this.fail(`seq ${a.seq} of run ${a.run} rebuilt two ways differs (${was.head.kind} then ${a.kind} after ${a.after ?? "-"})`);
    }
    this.pics.set(K, pic);
    // (Only the newest few hundred kept: a changes answer names a picture this caller had lately.)
    if (this.pics.size > 400) this.pics.delete(this.pics.keys().next().value);
    return pic;
  }
}

// ---------------------------------------------------------------- what the mod holds and draws, against the rebuild
// The chips' counts by the contract's rule ("Per-kind times in a file's who rows"): each touched file once in each kind
// whose own newest time is within Row life (a who row's fifth field, else its did at its last; the entry's deletion its
// own kind), at the layout's clock NOW with LIFE ms.
function kindTimes(e) {
  const t = { read: -Infinity, write: -Infinity, new: -Infinity, gone: -Infinity };
  for (const w of Array.isArray(e.who) ? e.who : []) {
    if (!Array.isArray(w)) continue;
    if (w.length >= 5 && w[4] && typeof w[4] === "object") { for (const [k, v] of Object.entries(w[4])) if (k in t && typeof v === "number") t[k] = Math.max(t[k], v); }
    else if (w[1] in t && typeof w[3] === "number") t[w[1]] = Math.max(t[w[1]], w[3]);
  }
  if ((!Array.isArray(e.who) || !e.who.length) && e.did in t && typeof e.last === "number") t[e.did] = Math.max(t[e.did], e.last);
  if (typeof e.gone === "number") t.gone = Math.max(t.gone, e.gone);
  return t;
}
const counted = e => e && typeof e.path === "string" && !(e.folder && !e.folded) && !(e.folded && !e.did) && (typeof e.last === "number" || typeof e.gone === "number");
function expectCounts(pic, now, life) {
  const n = { read: 0, write: 0, new: 0, gone: 0 }, by = new Map();
  for (const e of [...pic.files, ...pic.outside]) by.set(e.path, e);
  for (const e of by.values()) { if (!counted(e)) continue; const t = kindTimes(e); for (const k of Object.keys(n)) if (t[k] + life > now) n[k]++; }
  return n;
}
function expectLive(pic, now, life, kinds = null) {
  const out = new Set(), by = new Map();
  for (const e of [...pic.files, ...pic.outside]) by.set(e.path, e);
  for (const e of by.values()) { if (!counted(e)) continue; const t = kindTimes(e); if (Object.entries(t).some(([k, v]) => (!kinds || kinds.includes(k)) && v + life > now)) out.add(e.path); }
  return out;
}
// (A count as the strips write it: whole with its separators under 10,000, else compact, chips.js stripNum's rule.)
const stripNumOf = n => n < 10000 ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : (() => { const [d, u] = n < 1e6 ? [1e3, "k"] : [1e6, "M"], x = n / d; return `${x < 10 ? (Math.floor(x * 10) / 10).toString() : Math.floor(x).toString()}${u}`; })();
let SCREEN = null, TABS = null;
const chipText = (w, k, t = w.tree()) => { const n = w.byId(`top-kind:${k}`, t) ?? w.byId(`strip-kind:${k}:n`, t); return n ? text(n) : null; };
const fromChip = s => { if (s === null) return null; const m = /^([\d,.]+)(k|M)?$/.exec(s.trim()); if (!m) return NaN; const v = Number(m[1].replace(/,/g, "")); return m[2] === "k" ? v * 1000 : m[2] === "M" ? v * 1e6 : v; };
const badgeIn = (w, t = w.tree()) => { const b = w.byId("top-behind", t); return b ? Number(text(b).replace(/[^0-9]/g, "")) : 0; };
// The engine's fields of an entry the mod holds against the rebuild's (a late copy, `real` set, by its real time).
// A process's late touches (changes.js lateProc): its trail's times moved to their arrival (later, the same paths), its
// end moved with them (real_ended the engine's).
const lateTrail = (mine, his) => Array.isArray(mine) && Array.isArray(his) && mine.length === his.length && mine.every((x, i) => Array.isArray(x) && x[0] === his[i][0] && x[1] >= his[i][1] && JSON.stringify(x.slice(2)) === JSON.stringify(his[i].slice(2)));
function sameEntry(mine, his, kind) {
  for (const [k, v] of Object.entries(his)) {
    if (kind === "procs" && (k === "places" || k === "skipped")) continue;
    if (kind === "procs" && k === "trail" && lateTrail(mine.trail, v)) { if (JSON.stringify(mine.trail) !== JSON.stringify(v)) LATE.trails++; continue; }
    if (kind === "procs" && k === "ended" && mine.real_ended !== undefined) { if (mine.real_ended !== v) return `real_ended ${mine.real_ended} held, ended ${v} sent`; LATE.ended++; continue; }
    if (mine.real !== undefined && (k === "last" || k === "who" || k === "gone")) continue;
    if (JSON.stringify(mine[k]) !== JSON.stringify(v)) return `${k}: ${JSON.stringify(mine[k])?.slice(0, 160)} held, ${JSON.stringify(v)?.slice(0, 160)} sent`;
  }
  return null;
}
function heldVsRebuild(pic, R) {
  const out = [];
  for (const [L, id] of [["files", "path"], ["outside", "path"], ["procs", "id"]]) {
    const mine = new Map((pic[L] ?? []).map(x => [x[id], x])), his = new Map(R[L].map(x => [x[id], x]));
    for (const [k, x] of his) { const y = mine.get(k); if (!y) { out.push(`${L} ${k}: sent, not held`); continue; } const d = sameEntry(y, x, L); if (d) out.push(`${L} ${k}: ${d}`); }
    for (const k of mine.keys()) if (!his.has(k)) out.push(`${L} ${k}: held, not sent`);
  }
  for (const f of ["seq", "run", "at", "unseen", "missed", "hidden_reads", "files_left", "outside_left"]) if (JSON.stringify(pic[f]) !== JSON.stringify(R.head[f])) out.push(`${f}: ${JSON.stringify(pic[f])} held, ${JSON.stringify(R.head[f])} sent`);
  return out;
}

// ---------------------------------------------------------------- a world on the real engine
async function openWorld(P, o = {}) {
  await loadMod();
  SCREEN ??= await import(modFile("screen"));
  TABS ??= await import(modFile("tabs"));
  const sp = P.space;
  const space = { id: sp.id, index: 1, name: sp.name, named: false, folder: sp.folder, machine: null, branch: "main", active: true, status: "working",
    tabs: sp.tabs.map((t, i) => ({ id: t.id, index: i + 1, name: t.name, active: t.active })) };
  const w = await world({ spaces: [space], start: false, history: o.history ?? null, size: o.size ?? [1800, 1100], ...(o.world ?? {}) });
  const h = w.h;
  h.clock = REAL();
  const C = realCore(P);
  h.core = C; w.core = C;
  const R = new Rebuild("loop");
  // (The monitor's own space's answers in one series; another space's (the background polls: Init, the space mac) each
  // in its own.)
  w.others = {};
  C.onAnswer = e => { if (e.args[0] !== "next") return; const sp = e.args[e.args.indexOf("--space") + 1]; e.pic = (sp === P.space.id ? R : (w.others[sp] ??= new Rebuild(sp))).take(e); };
  w.R = R;
  w.open();
  await w.frame();
  await w.resize(...(o.size ?? [1800, 1100]));
  // (The stub's clock moved with the real one: Herdr's timers and the mod's sleeps come due as they would.)
  w.pump = async (ms, each = null) => {
    const end = REAL() + ms;
    for (;;) {
      const now = REAL();
      if (now > h.clock) await S.advance(now - h.clock);
      // (Herdr draws nothing while the window is hidden: on showing it renders what was told to, MERGE-2M's call.)
      if (h.win?.visible === false) await S.settle(); else { await w.frame(); if (each) await each(); }
      if (REAL() >= end) break;
      await sleepReal(8);
    }
  };
  return w;
}
async function closeWorld(w, tag = current?.part ?? "part") {
  try { await S.closeCopy(w.root); } catch (_) { /* gone */ }
  // (Every call and its answer's shape, for reading a failure afterwards.)
  const lines = w.core.log.map(e => JSON.stringify({ t0: e.t0, t1: e.t1, args: e.args.filter(a => a !== "--space").map(a => a.length > 40 ? `${a.slice(0, 12)}…` : a).join(" "), code: e.code,
    kind: e.a?.kind, err: e.a?.code, seq: e.a?.seq, run: e.a?.run, after: e.a?.after, at: e.a?.at, behind: e.a?.behind_ms, backlog: e.a?.backlog, lag: e.a?.lag_s, bytes: e.bytes,
    set: e.a?.kind === "changes" ? ["files", "outside", "procs"].map(L => `${e.a[L]?.set?.length ?? "?"}/${e.a[L]?.gone?.length ?? "?"}`).join(" ") : undefined }));
  writeFileSync(join(WORK, `${tag}-calls.jsonl`), `${lines.join("\n")}\n`);
}
// The mod's drawn picture checked at this frame: what it holds against the rebuild of its seq, the chips' counts drawn
// against the rule's at the layout's clock, the live rows against the files live by the rule. Lag phases (a late copy
// held) check the held lists only.
function sample(w, S0) {
  const m = w.monitor(), p = m.pic;
  if (!p || p.seq === undefined || p.seq === null) return;
  const R = w.R.pics.get(w.R.key(p.run, p.seq));
  S0.frames++;
  if (!R) { S0.noRebuild++; return; }
  const fresh = S0.lastSeq !== p.seq;
  S0.lastSeq = p.seq;
  if (fresh) {
    S0.seqs++;
    const d = heldVsRebuild(p, R);
    if (d.length) { S0.heldBad++; if (S0.heldWhy.length < 12) S0.heldWhy.push(`seq ${p.seq}: ${d.slice(0, 4).join("; ")}${d.length > 4 ? ` (+${d.length - 4})` : ""}`); }
  }
  const late = [...p.files, ...p.outside].some(e => e && e.real !== undefined);
  if (late) { S0.lateFrames++; return; }
  const L = m.L;
  if (!L || L.mode !== "tree" || !Number.isFinite(L.now)) return;
  const life = L.rowlife * 1000, t = w.tree();
  // (The chips: what the bar draws is m.counts() of the drawn layout; both against the rule.)
  const want = expectCounts(R, L.now, life), drawn = {}, model = m.counts();
  for (const k of ["read", "write", "new", "gone"]) drawn[k] = chipText(w, k, t);
  S0.chipFrames++;
  const off = Object.keys(want).filter(k => drawn[k] !== stripNumOf(want[k]) || model[k] !== want[k]);
  if (off.length) {
    // (At a row life's end within a frame of the layout's clock: the rule taken a frame either side.)
    const near = [-20, 20].some(dt => { const w2 = expectCounts(R, L.now + dt, life); return off.every(k => drawn[k] === stripNumOf(w2[k])); });
    if (!near) {
      S0.chipBad++;
      if (S0.chipWhy.length < 12) {
        // (Which side: the mod's own count of this picture worked out afresh (tabs.js liveKindCounts), and the paths whose
        // kinds the rule and the mod's kept counts (LiveCounts.by) see differently.)
        const fresh = TABS.liveKindCounts(p, L.now, life), by = m.liveCounts?.by, diff = [];
        const KI = { read: 0, write: 1, new: 2, gone: 3 };
        if (by instanceof Map) {
          const mine = new Map([...R.files, ...R.outside].map(e => [e.path, e]));
          for (const k of off) {
            for (const [path, e] of mine) {
              if (!counted(e)) continue;
              const ruleOn = kindTimes(e)[k] + life > L.now, x = by.get(path), modOn = Boolean(x && x.end[KI[k]] > L.now);
              if (ruleOn !== modOn && diff.length < 3) {
                const held = [...p.files, ...p.outside].find(q => q.path === path);
                diff.push(`${k} ${path}: the rule ${ruleOn}, kept ${modOn} (kept ends ${JSON.stringify(x?.end)}; sent ${JSON.stringify(e).slice(0, 300)}; held ${JSON.stringify(held).slice(0, 300)}; marks ${JSON.stringify(w.R.marks?.get(path))})`);
              }
            }
          }
        }
        S0.chipWhy.push(`seq ${p.seq} at L.now ${L.now}: drawn ${JSON.stringify(drawn)}, counts() ${JSON.stringify(model)}, the rule ${JSON.stringify(want)}, the mod's fresh count ${JSON.stringify(fresh)}; ${diff.join(" ; ")}`);
      }
    }
  }
  // (+N: the budget's cut, files_left and outside_left, wherever its badge is drawn (the files strip's, the files
  // Inspector's), and none drawn while the engine left nothing out.)
  const left = (Number(R.head.files_left) || 0) + (Number(R.head.outside_left) || 0);
  S0.leftMax = Math.max(S0.leftMax ?? 0, left);
  for (const id of ["list-left", "files-left"]) {
    const n = w.byId(id, t);
    if (!n) continue;
    S0.plusFrames = (S0.plusFrames ?? 0) + 1;
    const want = left > 0 ? `+${SCREEN.compact(left)}` : null;
    if (text(n) !== want) { S0.plusBad = (S0.plusBad ?? 0) + 1; if ((S0.plusWhy ??= []).length < 6) S0.plusWhy.push(`seq ${p.seq}: ${id} says ${text(n)}, the engine left ${left} out`); }
  }
  // (The live rows: every file live by the rule on a live row of its own or under a row that holds it; no live file row
  // for a file the rule says isn't.)
  const kinds = m.filters?.kinds ?? null, live = expectLive(R, L.now, life, kinds), liveEdge = expectLive(R, L.now - 40, life, kinds), liveEdge2 = expectLive(R, L.now + 40, life, kinds);
  const rowOf = L.rowOf, rows = L.row;
  if (!(rowOf instanceof Map) || !(rows instanceof Map)) return;
  S0.rowFrames++;
  let missing = 0, extra = 0;
  const why = [];
  for (const path of live) {
    if (!liveEdge.has(path) || !liveEdge2.has(path)) continue;
    const k = rowOf.get(path), r = k === undefined ? null : rows.get(k);
    if (!r || !r.live) { missing++; if (why.length < 3) why.push(`${path} live, ${r ? `its row ${k} not live` : "no row"}`); }
  }
  for (const [path, k] of rowOf) {
    const r = rows.get(k);
    if (!r?.live || r.gray || r.held || r.kind !== "file") continue;
    if (!live.has(path) && !liveEdge.has(path) && !liveEdge2.has(path)) { extra++; if (why.length < 6) why.push(`${path}: a live file row (${k}), not live by the rule`); }
  }
  if (missing || extra) { S0.rowBad++; if (S0.rowWhy.length < 12) S0.rowWhy.push(`seq ${p.seq}: ${missing} missing, ${extra} extra: ${why.join("; ")}`); }
  S0.liveMax = Math.max(S0.liveMax, live.size);
}
const LATE = { trails: 0, ended: 0 };
const newSample = () => ({ byKinds: {}, frames: 0, seqs: 0, noRebuild: 0, heldBad: 0, heldWhy: [], chipFrames: 0, chipBad: 0, chipWhy: [], rowFrames: 0, rowBad: 0, rowWhy: [], lateFrames: 0, lastSeq: null, liveMax: 0 });
function report(S0, w, what) {
  const m = w.monitor(), R = w.R;
  check(`${what}: every answer of the mod's loop checks out against the contract (${R.n.picture} whole, ${R.n.changes} changes, ${R.n.lagOnly} for the lag alone, ${R.n.error} errors)`, R.bad.length === 0, R.bad.slice(0, 6).join(" | "));
  check(`${what}: the mod took changes answers (${m.changesN.changes} applied, ${m.changesN.whole} whole) with no misfit`, m.changesN.changes > 0 && (m.changesN.misfit ?? 0) === 0 && !m.changesLog.some(x => x.kind === "misfit" || x.kind === "stopped"), JSON.stringify(m.changesLog.slice(-4)));
  check(`${what}: at each of the ${S0.seqs} pictures drawn the mod holds what the engine sent (files, outside, procs, the head)`, S0.heldBad === 0 && S0.seqs > 0 && S0.noRebuild === 0, `${S0.heldBad} differ, ${S0.noRebuild} frames with no rebuild: ${S0.heldWhy.slice(0, 4).join(" | ")}`);
  check(`${what}: the chips' counts drawn are the rule's at the layout's clock in ${S0.chipFrames} frames`, S0.chipBad === 0 && S0.chipFrames > 0, `${S0.chipBad} frames off: ${S0.chipWhy.slice(0, 3).join(" | ")}`);
  check(`${what}: the live rows are the files the engine's answers make live in ${S0.rowFrames} frames (up to ${S0.liveMax} live)`, S0.rowBad === 0 && S0.rowFrames > 0, S0.rowWhy.slice(0, 4).join(" | "));
  check(`${what}: +N, the budget's cut, drawn as the engine's files_left and outside_left (${S0.plusFrames ?? 0} frames with a badge drawn; the most left out ${S0.leftMax ?? 0})`, !(S0.plusBad > 0), (S0.plusWhy ?? []).join(" | "));
  if (S0.lateFrames) note(`${S0.lateFrames} frames held a late copy (their chips and rows not checked by the rule); late procs held: ${LATE.trails} trails and ${LATE.ended} ends moved to their arrival`);
  for (const [sp, O] of Object.entries(w.others)) check(`${what}: the background polls' answers for ${sp} (${O.n.picture} whole pictures, asked without --changes) check out`, O.bad.length === 0, O.bad.slice(0, 4).join(" | "));
  note(`who rows seen: ${R.who.four} of four elements, ${R.who.five} of five (${R.who.goneOnly} delete-only); answers' sizes: ${Math.max(0, ...R.sizes)} bytes at most`);
  const ks = Object.entries(S0.byKinds).filter(([k]) => k !== "null");
  if (ks.length) check(`${what}: the rows under each chip alone are the files whose own time of that kind is within Row life (${ks.map(([k, v]) => `${k} ${v.frames} frames`).join(", ")})`,
    ks.every(([, v]) => v.frames > 0 && v.bad === 0) && R.who.four > 0 && R.who.five > 0, ks.map(([k, v]) => `${k}: ${v.bad} bad of ${v.frames}`).join(", "));
}

// ================================================================ the parts
async function recordingPart(scene, tag, o = {}) {
  const P = makeSystem(tag, scene);
  startServe(P, o.env ?? {});
  const st = await waitServe(P);
  check(`${tag}: comet-core serve answers on its socket`, Boolean(st), st ? "" : "no status in 15 s");
  if (!st) return null;
  const w = await openWorld(P, o);
  const m = w.monitor();
  const S0 = newSample();
  note(`${P.pidsHere.length} of the recording's ${P.pids} pids are processes here now${P.pidsHere.length ? ` (${P.pidsHere.slice(0, 8).join(", ")}${P.pidsHere.length > 8 ? " ..." : ""})` : ""}: serve may read their real parents for a process first seen without one`);
  // (Its first picture: the space's folder listed.)
  const t0 = REAL();
  await w.pump(20000, async () => { if (m.pic?.seq != null && REAL() - t0 > 1500) throw Object.assign(new Error("ready"), { ready: true }); }).catch(e => { if (!e.ready) throw e; });
  check(`${tag}: the mod drew a first picture from the real engine (seq ${m.pic?.seq}, run ${m.pic?.run})`, m.pic?.seq != null);
  // (Row life's steps: the stepper clicked down to O.life seconds before the feed, so rows live and die by it.)
  if (o.life) { for (let i = 0; i < Math.round((10 - o.life) * 2); i++) { await w.click("rowlife-less"); await w.pump(20); } check(`${tag}: Row life stepped down to ${o.life} s by its stepper (${text(w.byId("rowlife-value"))}, the layout's ${m.L?.rowlife})`, text(w.byId("rowlife-value")) === `${o.life} s` && m.L?.rowlife === o.life); }
  const F = feed(P, scene, o.feed ?? {});
  // (O.chips: each chip alone in turn while the recording plays, every 2.5 s: read, write, new, gone, then none; the
  // live rows' check takes the kinds on (the lens: a file through that kind's own time alone).)
  const STATES = [["read"], ["write"], ["new"], ["gone"], null], cyc = o.chips ? { at: REAL() + 2500, i: 0 } : null;
  const setKinds = async want => {
    const now = m.filters?.kinds ?? [];
    for (const k of now) if (!want?.includes(k)) await w.click(`top-kind:${k}`);
    for (const k of want ?? []) if (!(m.filters?.kinds ?? []).includes(k)) await w.click(`top-kind:${k}`);
  };
  const each = async () => {
    if (cyc && cyc.i < STATES.length && REAL() >= cyc.at) { await setKinds(STATES[cyc.i]); cyc.i++; cyc.at = REAL() + 2500; }
    const label = JSON.stringify(m.filters?.kinds ?? null), b0 = S0.rowBad, f0 = S0.rowFrames;
    sample(w, S0);
    const K = (S0.byKinds[label] ??= { frames: 0, bad: 0 });
    K.frames += S0.rowFrames - f0; K.bad += S0.rowBad - b0;
    if (o.each) await o.each(w, S0);
  };
  let fed = false;
  F.ended.then(() => { fed = true; });
  const tf = REAL();
  while (!fed && REAL() - tf < (o.feedLimit ?? 120000)) await w.pump(500, each);
  const fs = F.state();
  check(`${tag}: the fake watcher played the whole recording (${fs?.written}/${fs?.lines} lines in ${fs?.batches} writes, ${fs?.late ?? "?"} over a second late)`, F.code === 0 && fs?.done && fs.written === fs.lines, F.err().slice(-300));
  await w.pump(o.tail ?? 25000, each);
  return { P, w, m, S0, F };
}

async function main() {
  console.log(`comet-core: ${BIN}\nwork: ${WORK}`);
  if (on("scene")) {
    part("scene");
    const r = await recordingPart("mac-scene", "scene", { tail: 25000, chips: true });
    if (r) {
      const { P, w, m, S0 } = r;
      report(S0, w, "scene");
      await afterScene(P, w, m, S0);
      await closeWorld(w);
      await stopServe(P);
    }
    saveResults();
  }
  if (on("cargo")) {
    part("cargo");
    const r = await recordingPart("mac-cargo-test", "cargo", { tail: 25000, life: 3 });
    if (r) { report(r.S0, r.w, "cargo"); await closeWorld(r.w); await stopServe(r.P); }
    saveResults();
  }
  if (on("lag")) {
    part("lag");
    await lagPart();
    saveResults();
  }
  const failed = results.flatMap(p => p.checks.filter(c => !c.ok).map(c => `${p.part}: ${c.name}`));
  console.log(`\n${results.reduce((n, p) => n + p.checks.length, 0) - failed.length} passed, ${failed.length} failed`);
  for (const f of failed) console.log(`FAILED ${f}`);
  saveResults();
  if (!process.env.E2E_KEEP && !process.env.E2E_DIR) rmSync(WORK, { recursive: true, force: true });
  process.exit(failed.length ? 1 : 0);
}

// ---------------------------------------------------------------- the scene's tail: chips, Row life, Show, hidden, restart
// (E2E_TAIL: the scene tail's steps, default all: rowlife, show, quiet (a view hidden and shown in a quiet stretch),
// restart. Each chip alone is checked while the recording plays, the hidden view while serve lags: the lag part.)
const TAIL = new Set((process.env.E2E_TAIL ?? "rowlife,show,quiet,restart").split(","));
async function afterScene(P, w, m, S0) {
  // (Row life's 20 steps by its stepper, the value drawn after each click.)
  if (TAIL.has("rowlife")) await rowLifeCheck(w, m);
  // (Every Show switch on and off, through the settings window; each answer after it applies.)
  if (TAIL.has("show")) { const S1 = newSample(); await showCheck(P, w, m, S1); report(S1, w, "scene with each Show switch on and off"); }
  // (A view hidden and shown again in a quiet stretch: nothing told while hidden, so Herdr renders nothing on showing.)
  if (TAIL.has("quiet")) await hiddenCheck(w, m, { quiet: true });
  // (serve stopped and started again (a new run): a whole picture, then changes answers again.)
  if (TAIL.has("restart")) await restartCheck(P, w, m);
}
async function rowLifeCheck(w, m) {
  const vals = [];
  const lifeOf = () => text(w.byId("rowlife-value"));
  for (let i = 0; i < 22; i++) { await w.click("rowlife-less"); await w.pump(30); }
  vals.push(lifeOf());
  for (let i = 0; i < 22; i++) { await w.click("rowlife-more"); await w.pump(30); vals.push(lifeOf()); }
  const want = ["0.5 s", ...Array.from({ length: 19 }, (_, i) => `${(i + 2) / 2} s`), "10 s", "10 s", "10 s"];
  check(`Row life's stepper: 0.5 s at the least, then each click a half second more to 10 s, the value drawn after every click (${vals.slice(0, 3).join(", ")} ... ${vals.slice(-3).join(", ")})`, JSON.stringify(vals) === JSON.stringify(want.slice(0, vals.length)), JSON.stringify(vals));
  check("Row life's steps reach the layout (rowlife 10 after the last click)", m.L?.rowlife === 10, String(m.L?.rowlife));
}
async function settingsWin(w) {
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1);
  const win = S.open(w.mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: `ov${w.h.overlays.length}` };
  const W = { win, t: null };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id);
  W.click = async id => { const n = W.sid(id); if (!n) throw new Error(`${id} isn't drawn in the settings window`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); };
  await W.draw(); await W.draw();
  return W;
}
async function showCheck(P, w, m, S1) {
  const W = await settingsWin(w);
  const each = async () => { await W.draw(); sample(w, S1); };
  await W.click("settings-section-show");
  await w.pump(300, each);
  const keys = ["library", "backups", "repeats", "shells", "others", "values"];
  const lines = [];
  for (const k of keys) {
    for (const want of [true, false]) {
      const n0 = w.core.log.length;
      await W.click(`settings-row-show-${k}`);
      let got = null;
      await w.pump(2500, each);
      const said = w.core.log.slice(n0).filter(e => e.args[0] === "settings");
      const asked = said.find(e => e.args.join(" ") === `settings show ${k} ${want ? "on" : "off"}`);
      got = asked?.a?.show?.[k];
      const pics = w.core.log.slice(n0).filter(e => e.args[0] === "next" && e.a?.show);
      const drawnShow = m.pic?.show?.[k];
      lines.push(`${k} ${want ? "on" : "off"}: asked ${Boolean(asked)}, answer ${got}, picture ${drawnShow}, ${pics.length} answers`);
      const lastSet = [...w.core.log].reverse().find(e => e.args[0] === "settings" && e.a?.show_why), why = lastSet?.a?.show_why?.[k] ?? null;
      if (why !== null && !asked) {
        // (A switch that can't act here (Linux's Other accounts' programs): its row says why and a click asks nothing.)
        check(`Show › ${k} ${want ? "on" : "off"}: it can't act here, so the click asks comet-core nothing (${why.slice(0, 80)})`, !said.some(e => e.args[1] === "show" && e.args[2] === k));
        continue;
      }
      check(`Show › ${k} ${want ? "on" : "off"} from the settings window: comet-core says it, the next picture carries it and applies`,
        Boolean(asked) && got === want && (drawnShow === want) && w.R.bad.length === 0 && (m.changesN.misfit ?? 0) === 0,
        `${lines.at(-1)}; ${w.R.bad.slice(-2).join(" | ")}`);
    }
  }
  // (The mod's own two: Busy folders open and Wrappers, shared values.)
  for (const id of ["show-busy", "show-wrappers"]) {
    const k = id === "show-busy" ? "comet.show.busy" : "comet.show.wrappers";
    const before = w.h.shared.get(k) ?? null;
    await W.click(`settings-row-${id}`); await w.pump(1500, each);
    const mid = w.h.shared.get(k) ?? null;
    await W.click(`settings-row-${id}`); await w.pump(1500, each);
    const after = w.h.shared.get(k) ?? null;
    check(`Show › ${id.slice(5)} (the mod's own) on and off from the settings window (${JSON.stringify(before)} → ${JSON.stringify(mid)} → ${JSON.stringify(after)})`, Boolean(mid) && !after, "");
  }
  try { await S.closeCopy(W.win); } catch (_) { /* gone */ }
}
// A view hidden (Herdr's window() visible false: the loop sleeps 2 s between its asks, nothing drawn) and shown again.
// QUIET: in a quiet stretch (nothing told while hidden, so the first frame after showing renders nothing: reported, not
// failed). Else (the lag part, serve behind): the first frame after showing asks at once (--wait 0) and the badge then
// says the engine's seconds within an answer.
async function hiddenCheck(w, m, o = {}) {
  const h = w.h;
  h.win = { ...(h.win ?? {}), visible: false };
  // (The loop takes the window as hidden at its next turn: its waiting call answered first, up to its 20 s.)
  const th = REAL();
  while (!(m.hidSpell && REAL() - th > (o.hide ?? 2500)) && REAL() - th < 25000) await w.pump(100);
  check(`${o.quiet ? "quiet: " : ""}a hidden window: the loop sleeps through it (hidSpell ${m.hidSpell}, ${REAL() - th} ms hidden)`, m.hidSpell === true);
  const n0 = w.core.log.length, lag0 = m.lagS?.();
  h.win = { ...(h.win ?? {}), visible: true };
  const t = REAL();
  (w.hidden ??= []).push({ from: th, to: t });
  let badgeOk = null;
  await w.pump(o.quiet ? 3000 : 2500, async () => { if (badgeOk === null && !o.quiet) { const last = w.R.lag.at(-1); if (last && w.R.lag.length > 0 && w.core.log.slice(n0).some(x => x.args[0] === "next" && x.t1) && badgeIn(w) === last.lag) badgeOk = REAL() - t; } });
  const asked = w.core.log.slice(n0).filter(x => x.args[0] === "next"), zero = asked.find(x => x.args[x.args.indexOf("--wait") + 1] === "0");
  const first = asked[0];
  if (o.quiet) { note(`quiet: shown again with nothing told while hidden, the first ask came ${first ? `${first.t0 - t} ms on (--wait ${first.args[first.args.indexOf("--wait") + 1]})` : "not within 3 s"}: Herdr renders on showing only a view told to redraw (the stub's frames the same)`); return; }
  check(`a view shown again while serve lags asks comet-core at once (--wait 0, ${zero ? zero.t0 - t : "none"} ms after it showed; the badge ${lag0} s while hidden)`, Boolean(zero) && zero.t0 - t < 300, first ? first.args.join(" ") : "no ask");
  check(`then its badge says the engine's seconds within an answer (${badgeOk === null ? "not within 2.5 s" : `${badgeOk} ms on`})`, badgeOk !== null && badgeOk < 1500);
}
async function restartCheck(P, w, m) {
  const run0 = m.pic?.run;
  w.R.stopped = true;
  for (const R of Object.values(w.others)) R.stopped = true;
  const n0 = w.core.log.length;
  await stopServe(P);
  await w.pump(1500);
  startServe(P);
  await waitServe(P);
  await w.pump(1500);
  w.R.stopped = false;
  for (const R of Object.values(w.others)) R.stopped = false;
  let kinds = [];
  await w.pump(12000, async () => { kinds = w.core.log.slice(n0).filter(e => e.args[0] === "next" && e.a && e.a.comet === 1).map(e => `${e.a.kind}${e.a.kind === "error" ? `:${e.a.code}` : ""}@${e.a.run ?? "-"}`); });
  const mine = e => e.args[0] === "next" && e.args[e.args.indexOf("--space") + 1] === P.space.id;
  kinds = w.core.log.slice(n0).filter(e => mine(e) && e.a && e.a.comet === 1).map(e => `${e.a.kind}${e.a.kind === "error" ? `:${e.a.code}` : ""}@${e.a.run ?? "-"}`);
  const firstNew = w.core.log.slice(n0).find(e => mine(e) && e.a && (e.a.kind === "picture" || e.a.kind === "changes") && e.a.run !== run0);
  const after = firstNew ? w.core.log.slice(w.core.log.indexOf(firstNew) + 1).filter(e => mine(e) && e.a?.kind === "changes" && e.a.run === firstNew.a.run) : [];
  check(`serve started again (a new run): its first answer to the mod is a whole picture of the new run, then changes answers again (${kinds.slice(0, 8).join(", ")})`,
    Boolean(firstNew) && firstNew.a.kind === "picture" && firstNew.a.run !== run0 && after.length > 0 && m.pic?.run === firstNew.a.run && w.R.bad.length === 0 && (m.changesN.misfit ?? 0) === 0,
    `run ${run0} -> ${firstNew?.a?.run}; ${after.length} changes after; ${w.R.bad.slice(-2).join(" | ")}`);
}

// ---------------------------------------------------------------- the lag: a slow engine, the badge from lag_s
async function lagPart() {
  const slow = process.env.E2E_SLOW_BATCH_MS ?? "60";
  const xs = [];
  let hid = false;
  // (The lines as the recording has them, a write each 2 ms that has lines due (~430 writes): each batch serve reads then
  // costs COMET_SLOW_BATCH_MS more. A write a line (perLine) made one-line batches on the Mac's 16 KiB pipe, ~16 lines a
  // second: 191 s behind and still going at the feed's limit.)
  const r = await recordingPart("mac-cargo-test", "lag", { env: { COMET_SLOW_BATCH_MS: slow }, feed: { perLine: process.env.E2E_PER_LINE === "1" }, tail: 15000, feedLimit: 180000,
    each: async (w, S0) => {
      const R = w.R, last = R.lag.at(-1);
      xs.push({ t: REAL(), b: badgeIn(w), s: last?.lag ?? 0, behind: last?.behind ?? 0, mlag: w.monitor().lagS?.() });
      // (Once the badge shows 3 s or more: the window hidden for 2.5 s while the lag goes on, then shown.)
      if (!hid && badgeIn(w) >= 3) { hid = true; await hiddenCheck(w, w.monitor(), { hide: 2500 }); }
    } });
  if (!r) return;
  const { w, m, S0 } = r;
  report(S0, w, `lag (COMET_SLOW_BATCH_MS ${slow})`);
  const R = w.R;
  const said = R.lag.map(x => x.lag), most = Math.max(0, ...said);
  const runs = arr => arr.filter((x, i) => i === 0 || x !== arr[i - 1]);
  const badges = runs(xs.map(x => x.b));
  note(`lag_s said: ${runs(said).join(" ")}`);
  note(`badge drawn: ${badges.join(" ")}`);
  check(`serve fell behind and caught up (lag_s up to ${most}, then 0)`, most >= 3 && said.at(-1) === 0, runs(said).join(" "));
  // (The badge shows only what the engine said: each value drawn is one an answer said in the second before; it never
  // says 1; it's gone at the end.)
  // (Not while the window was hidden, nor in the second after: nothing is drawn then.)
  const hiddenAt = t => (w.hidden ?? []).some(x => t >= x.from - 200 && t <= x.to + 1500);
  let bad = [];
  for (const [i, x] of xs.entries()) if (x.b) { const back = R.lag.filter(y => y.t <= x.t && y.t >= x.t - 1500).map(y => y.lag); if (!back.includes(x.b)) bad.push(`${x.b} at ${i}`); }
  check(`the badge draws only the lag_s comet-core said (${badges.join(" ")})`, bad.length === 0 && !xs.some(x => x.b === 1), bad.slice(0, 6).join(", "));
  const up = runs(R.lag.filter(x => x.lag > 0 && !hiddenAt(x.t)).map(x => x.lag));
  check(`the badge appeared at 2 s or more and counted each second the engine said, then cleared`, badges.includes(2) && badges.at(-1) === 0 && up.every(v => badges.includes(v)) , `said ${up.join(" ")}; drawn ${badges.join(" ")}`);
  // (Every --changes ask said the badge the view drew last.)
  const calls = R.lag.filter(x => x.drew !== null);
  check(`every --changes ask sent --lag-drawn (${calls.length} asks)`, calls.length > 0 && R.lag.every(x => x.drew !== null || x.kind === "picture"), "");
  // (Within a second of each change of lag_s the badge says it.)
  let slowShown = [];
  for (let i = 1; i < R.lag.length; i++) if (R.lag[i].lag !== R.lag[i - 1].lag && !hiddenAt(R.lag[i].t)) { const v = R.lag[i].lag, t = R.lag[i].t; const j = xs.findIndex(x => x.t >= t && x.b === v); if (j < 0 || xs[j].t - t > 1000) slowShown.push(`${v}: ${j < 0 ? "never" : `${xs[j].t - t} ms`}`); }
  check(`each lag_s comet-core said was drawn within a second`, slowShown.length === 0, slowShown.slice(0, 8).join(", "));
  await closeWorld(w);
  await stopServe(r.P);
}

main().catch(e => { console.error(e); try { check("the run itself", false, e.stack); saveResults(); } catch (_) { /* none */ } process.exit(1); });
