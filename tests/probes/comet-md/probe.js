// (MD) What a picture costs in Herdr's own engine (its QuickJS, run by `herdr-app check`) when it comes as changes (E10's
// `next --changes`) or whole: run.sh copies the mod's files beside this one (the mod's main.js as comet.js), a series of
// real pictures as the engine's answer texts (scene.js: WAY "changes": the first whole, each next one the changes against
// the one before, made by the fake engine's E10 rules; WAY "whole": every picture whole, its entries with v) and runs
// check once. init, for each answer in order: JSON.parse (the answer's reading), the Book (changes.js: applied, or a whole
// picture placed in its order), comet's Monitor taking the picture (take(): every stage in one call, each stage's own time
// as a staged turn would spend it: St.times), the safety limit's clock beside. The numbers are thrown (check prints them).
import { View, div } from "gpui-kit";
import { Monitor } from "./comet.js";
import { Book } from "./changes.js";
import { WAY, W, H, FIRST } from "./case.js";
import { SCENE } from "./scene.js";

const clock = () => performance.now();
const round = v => Math.round(v * 10) / 10;
const time = fn => { const t0 = clock(); const v = fn(); return [clock() - t0, v]; };
export default class Probe extends View {
  init(_p, cx) {
    const out = { way: WAY, pictures: (SCENE ?? []).length, rows: this.takes(cx) };
    throw new Error("PROBE " + JSON.stringify(out));
  }
  takes(cx) {
    const m = new Monitor(cx), first = JSON.parse(SCENE[0]), sp = first.space, B = new Book();
    m.space = { id: sp.id, name: sp.name, machine: null, folder: sp.folder, missing: false };
    m.state = "starting"; m.mapW = W; m.winW = W; m.list.w = W; m.list.h = H;
    // (Its History kept as a marked copy keeps it, not made anew for each take.)
    let hv = null;
    const view = m.histView;
    if (typeof view === "function") m.histView = function () { hv ??= view.call(this); return hv; };
    let times = null;
    const took = m.tookStages;
    m.tookStages = function (St, c) { times = St.times; return took.call(this, St, c); };
    const rows = [];
    let i = 0;
    for (const text of SCENE ?? []) {
      const [parse, a] = time(() => JSON.parse(text));
      const kind = a.kind;
      const [book, pic] = time(() => kind === "changes" ? B.apply(a, "[]") : B.whole(a, "[]"));
      if (!pic) { rows.push(`answer ${i}: the Book let go (${B.why})`); break; }
      m.parseMs = parse;
      times = null;
      const [take] = time(() => m.take(pic, cx));
      // (As the loop does before it asks again: the held picture's digest worked out 400 entries a turn.)
      let turns = 0, wmost = 0;
      for (;;) { const [t, done] = time(() => B.warm(400)); if (t > wmost) wmost = t; if (done) break; turns++; }
      const st = (times ?? []).filter(t => t[0] !== "parse").map(t => `${t[0]} ${round(t[1])}`).join(", ");
      const most = Math.max(parse + book, ...(times ?? []).filter(t => t[0] !== "parse").map(t => t[1]));
      if (i >= FIRST) rows.push(`${kind} ${Math.round(text.length / 1024)} KB: parse ${round(parse)} + book ${round(book)} | take ${round(take)} (${st}) | turn most ${round(most)} | warm ${turns} turns, most ${round(wmost)} | rows ${m.L?.rows?.length ?? "-"}`);
      i++;
    }
    return rows;
  }
  render(_cx) { return div(); }
}
