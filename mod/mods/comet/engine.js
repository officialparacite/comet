// Talking to comet-core (contract.md): run by its full path, since Herdr's
// PATH may not have ~/.local/bin; each answer is one JSON line,
// {"comet":1,"kind":...}, an error one with a code (no_engine, no_space,
// bad_args, ...) and exit code 1.
import { exec, home } from "herdr";

export const coreBin = () => `${home()}/.local/bin/comet-core`;

// The answer of `comet-core ARGS`: { ok: true, answer } or { ok: false, code, message, help }.
// "missing": comet-core isn't there (exec couldn't start it).
export async function core(args, timeout = 30000) {
  let r;
  try {
    r = await exec(coreBin(), args, { timeout });
  } catch (e) {
    const why = String(e?.message ?? e);
    return /timed out|timeout/i.test(why) ? { ok: false, code: "timeout", message: why } : { ok: false, code: "missing", message: why };
  }
  let a = null;
  for (const line of String(r.stdout ?? "").split("\n")) {
    if (!line.startsWith("{")) continue;
    try { const v = JSON.parse(line); if (v && v.comet === 1) { a = v; break; } } catch (_) { /* the next line */ }
  }
  if (!a) return { ok: false, code: "garbled", message: (String(r.stderr ?? "").trim().split("\n").pop() || `comet-core exited ${r.code}`) };
  if (a.kind === "error" || r.code !== 0) return { ok: false, code: String(a.code ?? "error"), message: String(a.message ?? ""), help: String(a.help ?? "") };
  return { ok: true, answer: a };
}

// What the map and the hint line say when there's no picture, by code.
export function trouble(code, a = {}, platform = "macos") {
  const at = "~/.local/bin/comet-core";
  if (code === "missing") return { line: "comet-core isn't installed", sub: `It should be at ${at}.`,
    hint: `comet-core isn't installed · build it in comet's folder (cargo build --release in core/), then link core/target/release/comet-core to ${at}` };
  if (code === "no_engine") return { line: "comet's engine isn't running", sub: "Start it with: comet-core serve",
    hint: platform === "macos"
      ? "The engine isn't running · start it with comet-core serve (its launch agent, comet.engine, runs it at login) · comet-core doctor says what's missing"
      : "The engine isn't running · start it with comet-core serve (its user service: systemctl --user start comet) · comet-core doctor says what's missing" };
  if (code === "no_space") return { line: "comet doesn't know this space yet", sub: "It asks again in a moment.",
    hint: "comet-core doesn't know this space yet (it reads Herdr's spaces itself) · comet-core doctor says what's missing" };
  if (code === "remote") return { line: `comet watches this machine only`, sub: `${a.name ?? "This space"} is on ${a.machine}: its files aren't seen from here.`,
    hint: `${a.name ?? "This space"} is on ${a.machine} · comet's watcher sees this machine's files only; comet on that machine could watch it later` };
  if (code === "none") return { line: "No space to watch", sub: "", hint: "No space is shown · open a space, then the monitor" };
  if (code === "starting") return { line: "Asking comet-core\u2026", sub: "", hint: "Asking comet-core for the space's picture" };
  if (code === "undrawable") return { line: "comet couldn't draw comet-core's picture", sub: a.message ?? "",
    hint: `comet couldn't draw comet-core's picture (${a.message ?? ""}) · it draws the next one that comes` };
  return { line: "comet-core couldn't answer", sub: a.message || code, hint: `comet-core: ${a.message || code}${a.help ? ` · ${a.help}` : ""}` };
}
