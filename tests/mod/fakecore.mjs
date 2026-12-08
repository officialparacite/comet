// A fake comet-core for the stub's exec: it answers the commands of
// contract.md, in its JSON, and refuses anything else the way the real one
// does (an error line with code bad_args, exit code 1), so a call the mod
// makes that the engine wouldn't take fails here too.
//   next --space ID [--after SEQ] [--wait SECONDS]   a picture newer than SEQ (waits for one)
//   seen --space ID                                  the owner looked
//   always [ID on|off]                               the spaces watched all the time
//   settings | settings trail N | settings kind KIND on|off
//   doctor | version
// MODE: "ok"; "no_engine" (serve isn't running: next and seen fail with
// no_engine, the rest work: they edit files); "missing" (no comet-core:
// exec can't start it); "garbled" (it prints no JSON).
export const KINDS = [
  { kind: "close", name: "exact changes", on: false, installed: true, rate: null, cost: "about 14% of one core" },
  { kind: "write", name: "every write", on: false, installed: false, rate: null, cost: "about 10% of one core" },
  { kind: "readdir", name: "folder listings", on: false, installed: false, rate: null, cost: "a little" },
  { kind: "stat", name: "file details", on: false, installed: false, rate: null, cost: "a great many events" },
];

export function fakeCore(host, { spaces = [], always = [] } = {}) {
  const line = o => JSON.stringify({ comet: 1, ...o }) + "\n";
  const err = (code, message, help = "") => ({ code: 1, stdout: line({ kind: "error", code, message, help }), stderr: "" });
  const ok = o => ({ code: 0, stdout: line(o), stderr: "" });
  // A program's answer comes after the call, as a real process's would (a macrotask, not at once).
  const later = v => new Promise(r => setImmediate(() => r(v)));
  const core = {
    mode: "ok", spaces: new Set(spaces), pictures: [], waiting: [], always: new Set(always),
    settings: { trail: 8, kinds: KINDS.map(k => ({ ...k })) }, calls: [], refused: [], seen: [],
    // A picture the engine has now (in seq order): next calls waiting for a newer one get it.
    push(pic) {
      core.pictures.push(pic);
      for (const w of core.waiting.splice(0)) if (!w.drop) w.answer();
    },
    // The 20 s wait ran out: every waiting next gets the current picture.
    timeout() { for (const w of core.waiting.splice(0)) if (!w.drop) w.answer(true); },
    newest() { return core.pictures[core.pictures.length - 1] ?? null; },
    exec(args, _opts, rec) {
      core.calls.push(args);
      if (core.mode === "missing") return later().then(() => { throw new Error("No such file or directory (os error 2)"); });
      if (core.mode === "garbled") return later({ code: 0, stdout: "not json\n", stderr: "" });
      const [cmd, ...rest] = args;
      const refuse = why => { core.refused.push(args); return later(err("bad_args", why, "comet-core --help lists them")); };
      const opts = (allowed, list) => {
        const o = {};
        for (let i = 0; i < list.length; i++) {
          const k = list[i];
          if (!allowed.includes(k)) return null;
          if (i + 1 >= list.length) return null;
          o[k.slice(2)] = list[++i];
        }
        return o;
      };
      if (cmd === "next") {
        const o = opts(["--space", "--after", "--wait"], rest);
        if (!o || !o.space) return refuse("next needs --space ID");
        if (o.after !== undefined && !/^\d+$/.test(o.after)) return refuse("--after wants a number");
        if (o.wait !== undefined && !/^\d+$/.test(o.wait)) return refuse("--wait wants seconds");
        if (core.mode === "no_engine") return later(err("no_engine", "comet-core serve isn't running", "start it: comet-core serve"));
        if (!core.spaces.has(o.space)) return later(err("no_space", `no space ${o.space}`));
        const after = o.after === undefined ? -1 : Number(o.after);
        const newer = () => core.pictures.find(p => p.seq > after);
        const answer = p => ok({ kind: "picture", ...JSON.parse(JSON.stringify(p)) });
        const now = newer();
        if (now) return later(answer(now));
        return new Promise(resolve => {
          const w = { view: rec?.view, drop: false, answer: late => {
            const p = newer() ?? (late ? core.newest() : null);
            if (p) resolve(answer(p)); else core.waiting.push(w);
          } };
          core.waiting.push(w);
        });
      }
      if (cmd === "seen") {
        const o = opts(["--space"], rest);
        if (!o || !o.space) return refuse("seen needs --space ID");
        if (core.mode === "no_engine") return later(err("no_engine", "comet-core serve isn't running"));
        core.seen.push(o.space);
        return later(ok({ kind: "seen", space: o.space }));
      }
      if (cmd === "always") {
        if (rest.length === 0) return later(ok({ kind: "always", spaces: [...core.always] }));
        if (rest.length !== 2 || !["on", "off"].includes(rest[1])) return refuse("always ID on|off");
        if (rest[1] === "on") core.always.add(rest[0]); else core.always.delete(rest[0]);
        return later(ok({ kind: "always", spaces: [...core.always] }));
      }
      if (cmd === "settings") {
        const s = core.settings, answer = () => later(ok({ kind: "settings", trail: s.trail, kinds: s.kinds.map(k => ({ ...k })) }));
        if (rest.length === 0) return answer();
        if (rest[0] === "trail" && rest.length === 2) {
          if (!/^\d+$/.test(rest[1]) || Number(rest[1]) < 2 || Number(rest[1]) > 50) return refuse("the trail is 2 to 50 files");
          s.trail = Number(rest[1]);
          return answer();
        }
        if (rest[0] === "kind" && rest.length === 3 && ["on", "off"].includes(rest[2])) {
          const k = s.kinds.find(x => x.kind === rest[1]);
          if (!k) return refuse(`no kind ${rest[1]}`);
          if (rest[2] === "on" && !k.installed) return later(err("not_installed", `${k.name}'s watcher isn't installed`));
          k.on = rest[2] === "on";
          return answer();
        }
        return refuse("settings [trail N | kind KIND on|off]");
      }
      if (cmd === "doctor" && rest.length === 0) return later(ok({ kind: "doctor", checks: [] }));
      if (cmd === "version" && rest.length === 0) return later(ok({ kind: "version", version: "0.1.0" }));
      return refuse(`no such command: ${cmd}`);
    },
  };
  host.core = core;
  return core;
}
