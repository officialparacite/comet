// Talking to comet-core (contract.md): run by its full path, since Herdr's
// PATH may not have ~/.local/bin; each answer is one JSON line,
// {"comet":1,"kind":...}, an error one with a code (no_engine, no_space,
// bad_args, io, other_machine, running, ...) and exit code 1.
import { exec, home } from "herdr";
import { shown as said } from "./words.js";
import { pump, PUMP_GC_MS } from "./pump.js";

export const coreBin = () => `${home()}/.local/bin/comet-core`;
// (A clock for timing: Herdr's engine has performance.now, else Date.now.)
const clock = () => typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();

// Herdr's words for a host call that failed, without the call's name Herdr puts first
// ("`herdr.exec`: ", v0.1.21 crates/herdr-shell/src/engine/quickjs/host_modules.rs): what a person reads.
export const hostWords = e => String(e?.message ?? e ?? "").replace(/^\s*`?herdr\.[A-Za-z_]+`?:\s*/, "");

// The answer of `comet-core ARGS`: { ok: true, answer } or { ok: false, code, message, help }.
// When exec itself fails, Herdr says why (v0.1.21 src/mods.rs run_blocking): "<program> took longer than
// N s and was stopped" (code "timeout", with secs), "cannot run <program>: No such file or directory (os
// error 2)" (code "missing": comet-core isn't there), "cannot run <program>: <another reason>" ("unrunnable").
// ((CRASH5) TEST-ONLY: a check's hold of an answer's reading (HOLD(args) a promise that never settles: as Herdr's cut-off
// of that job leaves it, its exec settled and told). Null in the app.)
export const CORE_TEST = { hold: null };
// ((MEM-2C3c) LIVE, when given: whether the view that asked is still open once the exec settles. One that closed meanwhile
// reads nothing (no pump, no parse; code "unread"): its ask was given up as it closed (feed.js feedLeave, polls.js
// pollLeave), so the answer (up to 1.3 MB of his) is no one's, and Herdr cuts a closing copy's script 250 ms after its
// close began (coreEnd below).)
export async function core(args, timeout = 30000, back = null, live = null) {
  let r;
  try {
    // ((CRASH4) BACK told as soon as the exec settles, by a reaction queued before this function goes on: the loop's mark
    // that its wait ended, should Herdr cut off the reading below (an answer of the owner's is up to 1.3 MB to split and
    // parse), which would leave the loop waiting on a promise that never settles.)
    const pr = exec(coreBin(), args, { timeout });
    if (typeof back === "function") pr.then(back, back);
    r = await pr;
    if (CORE_TEST.hold !== null) await CORE_TEST.hold(args);
  } catch (e) {
    const why = hostWords(e), slow = /took longer than ([\d.]+) s(?: on .+?)? and was stopped/.exec(why);
    if (slow) return { ok: false, code: "timeout", message: why, secs: Number(slow[1]) };
    const cant = /^cannot run .*?: (.*)$/s.exec(why);
    if (cant) return { ok: false, code: /\(os error 2\)/.test(cant[1]) ? "missing" : "unrunnable", message: cant[1] };
    return { ok: false, code: "exec", message: why };
  }
  if (typeof live === "function" && !live()) return { ok: false, code: "unread", message: "the view that asked closed before the answer came" };
  // ((R2F-d) How long reading the answer took (ms: its lines split, its JSON parsed), for the safety limit's clock.)
  // ((RENDERCUT-2C) The collection pump first (pump.js): a heap near its threshold collects here, in this turn, rather
  // than in the answer's parse's last allocations or the render after it; its ms left out of the reading's.)
  const gc = pump("answer") >= PUMP_GC_MS;
  const t0 = clock(), w0 = Date.now();
  let a = null;
  for (const line of String(r.stdout ?? "").split("\n")) {
    if (!line.startsWith("{")) continue;
    try { const v = JSON.parse(line); if (v && v.comet === 1) { a = v; break; } } catch (_) { /* the next line */ }
  }
  // ((S2A) And in wall time (Date.now: the main thread's span, what the safety limit and the loop's staging read).)
  const ms = clock() - t0, wall = Date.now() - w0;
  if (!a) return { ok: false, code: "garbled", message: (String(r.stderr ?? "").trim().split("\n").pop() || `comet-core exited ${r.code}`) };
  if (a.kind === "error" || r.code !== 0) return { ok: false, code: String(a.code ?? "error"), message: String(a.message ?? ""), help: String(a.help ?? "") };
  // ((RENDERCUT-2C) gc: the pump before the parse took a collection (the loop applies the answer in the next turn).)
  return { ok: true, answer: a, ms, wall, gc };
}

// ((MEM-2C3c) A closing view's last call to comet-core (main.js close(): seen, or close --space for a pane gone): sent,
// never read, and waited on at most END_WAIT_MS (CX's sleep). Herdr gives a closing copy 250 ms from its close's start
// (v0.1.21 src/window.rs remove_copy) and then cuts whatever of its script still runs (sandbox.rs deadline: its
// application's close_deadline; logged with a task's words, "error in a promise continuation: interrupted"). Read through
// core(), that answer's reading ran 252-304 ms after the close began at every comet -> RAM switch traced on the Cloud
// Desktop (m2c3b-t1..t4: the fake answered 78-114 ms in, the main thread busy with the switch's frame), and once Herdr cut
// it (m2c3b-t4 at 454.7 s, engine.js core). Herdr's exec runs the program to its end whatever becomes of the copy
// (src/mods.rs run_blocking: no cancel), so the engine gets the call; once close() settles Herdr lets the copy go and drops
// its later completions (scheduler.rs readiness), so none of its script runs past those 250 ms. At quit Herdr pumps a
// close's host calls and sleeps itself (scheduler.rs SYNCHRONOUS_CLOSE): the call is made there too, and waited on as long.
export const END_WAIT_MS = 100;
export function coreEnd(args, cx, wait = END_WAIT_MS) {
  let done;
  try { done = exec(coreBin(), args, { timeout: 240 }).then(() => undefined, () => undefined); } catch (_) { return Promise.resolve(); }
  let nap = null;
  try { if (typeof cx?.sleep === "function") nap = cx.sleep(wait); } catch (_) { nap = null; }
  return nap ? Promise.race([done, nap]).then(() => undefined) : done;
}

// What the map and the hint line say when there's no picture, by code.
// ((ALERT-2Cc, HANDTEST-2C's finding) TREE: tree mode's bar, which has no chip at its top left: what marks another space
// there is "…" › Marked space (topbar.js treeTopBar, main.js moreItems).)
export function trouble(code, a = {}, platform = "macos", tree = false) {
  const at = "~/.local/bin/comet-core";
  const help = a.help && !/ask again/i.test(a.help) ? ` · ${said(a.help)}` : "";
  if (code === "missing") return { line: "comet-core isn't installed", sub: `It should be at ${at}.`,
    hint: platform === "macos"
      ? "comet-core isn't installed · in comet's folder: (cd core && cargo build --release), then watch/mac/install-engine.sh"
      : `comet-core isn't installed · build it in comet's folder (cargo build --release in core/), then link core/target/release/comet-core to ${at}` };
  if (code === "unrunnable") return { line: "comet-core can't be run", sub: said(a.message),
    hint: `${at} is there but can't be run (${said(a.message)}) · install it again${platform === "macos" ? ": watch/mac/install-engine.sh" : ""}` };
  if (code === "timeout") {
    const s = Number.isFinite(a.secs) ? `${a.secs} s` : "its time";
    return { line: "comet-core is slow to answer", sub: `It took longer than ${s} and was stopped: asked again in a moment.`,
      hint: `comet-core took longer than ${s} to answer and was stopped · asked again in a moment · comet-core doctor says how the engine is doing` };
  }
  if (code === "no_engine") return { line: "comet's engine isn't running", sub: "Start it with: comet-core serve",
    hint: platform === "macos"
      ? "The engine isn't running · start it with comet-core serve (its launch agent, comet.engine, runs it at login) · comet-core doctor says what's missing"
      : "The engine isn't running · start it with comet-core serve (its user service: systemctl --user start comet) · comet-core doctor says what's missing" };
  // Still listing the space's folder, or Herdr's spaces not read yet: nothing wrong, it takes a moment.
  if (code === "io") return { line: "comet-core is getting this space ready", sub: a.message ? `${said(a.message)}.` : "",
    hint: `${a.message ? said(a.message) : "comet-core isn't ready yet"} · the map shows as soon as it's done · asked again in a moment${help}` };
  if (code === "no_space") return { line: "comet-core doesn't know this space", sub: "It reads Herdr's spaces itself: a space made just now shows up in a moment.",
    hint: "comet-core doesn't find this space among Herdr's spaces (a space made just now shows up in a moment) · asked again in 3 s · comet-core doctor says what's missing" };
  if (code === "running") return { line: "Another comet-core serve is running", sub: a.message ? `${said(a.message)}.` : "",
    hint: `Two comet-core serves: ${a.message ? said(a.message) : "another one already reads the watcher's pipes"} · one serve at a time: stop the other one · comet-core doctor says which runs` };
  if (code === "remote") {
    const where = a.machine ? `on ${a.machine}` : "on another machine";
    return { line: `comet watches this machine only`, sub: `${a.name ?? "This space"} is ${where}: its files aren't seen from here.`,
      hint: `${a.name ?? "This space"} is ${where} · comet's watcher sees this machine's files only; comet on that machine could watch it later` };
  }
  if (code === "none") return { line: "No space to watch", sub: "", hint: "No space is shown · open a space, then the monitor" };
  // ((DOCK-2C2, the review's finding 5) The layout's: the marked space isn't Herdr's any more. A pane's says it on the hint
  // line alone (main.js paneGone).)
  if (code === "gone") { const mark = tree ? "… › Marked space" : "the chip at the top left";
    return { line: "This space isn't there any more", sub: `Herdr closed it: ${mark} marks another.`, hint: `The marked space isn't one of Herdr's spaces any more · ${mark} marks another` }; }
  if (code === "closed") return { line: "This monitor is closed", sub: "Close this pane with Herdr's own pane close.",
    hint: "The monitor was closed (its ✕) and this pane wasn't put here by comet, so it can't close itself · close it with Herdr's own pane close" };
  // (A pane comet docked, its space's only pane now: closing it would close the space, so comet leaves it.) ((DOCK-2C) Only
  // its own ✕ closes a docked pane: CATALYST's comet icon and the layout's Q leave panes showing nothing, never closed.)
  if (code === "lone") return { line: "This monitor is closed", sub: "This pane is its space's only pane: close it with Herdr's own pane close.",
    hint: "The monitor was closed (its ✕) · this pane stays because it's its space's only pane, and closing it would close the space · close it with Herdr's own pane close" };
  if (code === "starting") return { line: "Asking comet-core\u2026", sub: "", hint: "Asking comet-core for the space's picture" };
  if (code === "undrawable") return { line: "comet couldn't draw comet-core's picture", sub: a.message ?? "",
    hint: `comet couldn't draw comet-core's picture (${a.message ?? ""}) · it draws the next one that comes` };
  // ((FP) Whole Mac shown with a comet-core that has none (main.js macLost: A is noMac's {old, message, help}): an engine
  // from before Whole Mac (the one installed may predate it: the newer one is installed by hand), or one standing aside
  // for one of Herdr's own spaces with the id mac. Asked nothing more until the process Inspector's cue is clicked.)
  if (code === "nomac") {
    if (a.old === false) return { line: "No Init here", sub: "One of Herdr's own spaces has the id mac: Init stands aside for it.",
      hint: `comet-core has no Init here: ${said(a.message) || "one of Herdr's own spaces has the id mac"}${a.help ? ` · ${said(a.help)}` : ""} · the struck circle in the process Inspector asks again` };
    return { line: "Init needs a newer comet-core", sub: "The comet-core running doesn't have Init yet.",
      hint: `Init needs a newer comet-core: the one running doesn't have it yet · install the new one (${platform === "macos"
        ? "in comet's folder: (cd core && cargo build --release), then watch/mac/install-engine.sh"
        : `in comet's folder: cargo build --release in core/, then link core/target/release/comet-core to ${at}`}), then click the arrow in the process Inspector` };
  }
  return { line: "comet-core couldn't answer", sub: said(a.message) || code, hint: `comet-core: ${said(a.message) || code}${a.help ? ` · ${said(a.help)}` : ""}` };
}
