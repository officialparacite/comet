// (S2A) A picture's work stage by stage, timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh
// copies the mod's files beside this one (the mod's main.js as comet.js), a series of real pictures as compact texts
// (scene.js) and runs check once per case. init, for each picture in order: JSON.parse (the answer's reading, its own
// turn in the loop), then PART "stages": comet's Monitor (main.js, as Herdr builds it under check: no loops) taking it as
// takeStaged does, stageBegin, each of stage.js STAGES (stageRun) and stageCommit timed on its own (each its own turn in
// the real app); PART "take": take() as a whole (one turn: the unstaged order). The numbers are thrown (check prints
// them as its error). Herdr's engine stops an init past about 500 ms: run.sh takes a window of the replay.
import { View, div } from "gpui-kit";
import { Monitor } from "./comet.js";
// ((M7) The view's History kept from picture to picture, as with a mark (main.js histView).)
import { History } from "./history.js";
import { STAGES } from "./stage.js";
import { CASE, PART, W, H, COPY, RELAY_FROM } from "./case.js";
import { SCENE } from "./scene.js";

const clock = () => performance.now();
const round = v => Math.round(v * 10) / 10;
export default class Probe extends View {
  init(_p, cx) {
    const out = { case: CASE, part: PART, pictures: (SCENE ?? []).length, rows: [] };
    const m = new Monitor(cx), first = JSON.parse(SCENE[0]), sp = first.space;
    m.space = { id: sp.id, name: sp.name, machine: null, folder: sp.folder, missing: false };
    m.state = "starting"; m.mapW = W; m.winW = W; m.list.w = W; m.list.h = H;
    const kept = new History();
    m.histView = () => kept;
    let n = 0;
    for (const text of SCENE ?? []) {
      const t0 = clock(), pic = JSON.parse(text), parse = clock() - t0;
      m.parseMs = parse;
      // ((S2C) PART "relay": each picture taken (one turn, not timed), then a timer's relayout of it (the fade's, the
      // life's) timed as it runs unstaged (relayout() and its refresh: one turn), and when the mod stages relayouts
      // (relayBegin), its stages each on its own (each its own turn in the real app). From the RELAY_FROM'th picture on
      // (the first, cold one is left out: Herdr stops an init past ~500 ms).)
      if (PART === "relay") {
        m.take(pic, cx);
        if (++n <= RELAY_FROM) { out.rows.push(`${Math.round(text.length / 1024)} KB: taken`); continue; }
        const what = { map: true, insp: true, hint: true };
        let t = clock();
        m.relayout();
        const lay = clock() - t;
        t = clock();
        m.refresh(what, cx);
        const ref = clock() - t, row = [`unstaged ${round(lay + ref)} (relayout ${round(lay)}, refresh ${round(ref)})`];
        if (typeof m.relayBegin === "function") {
          const T = [];
          t = clock();
          const St = m.relayBegin(what);
          T.push(["begin", clock() - t]);
          if (St) {
            for (const name of STAGES) for (;;) { t = clock(); m.stageRun(St, name, cx); T.push([St.repeat ? `${name}(half)` : name, clock() - t]); if (!St.repeat) break; St.repeat = false; }
            t = clock();
            m.relayCommit(St, cx);
            T.push(["commit", clock() - t]);
          }
          row.push(`staged ${T.map(([k, v]) => `${k} ${round(v)}`).join(" | ")} | longest ${round(Math.max(...T.map(x => x[1])))} | sum ${round(T.reduce((a, x) => a + x[1], 0))}`);
        }
        out.rows.push(`${Math.round(text.length / 1024)} KB: ${row.join(" || ")} | rows ${m.L?.rows?.length ?? "-"}`);
        continue;
      }
      if (PART === "take") {
        const t1 = clock();
        m.take(pic, cx);
        out.rows.push(`${Math.round(text.length / 1024)} KB: parse ${round(parse)} | take ${round(clock() - t1)} | rows ${m.L?.rows?.length ?? "-"} | step ${m.safe?.step ?? 0}`);
        continue;
      }
      const T = [], t1 = clock(), St = m.stageBegin(pic, cx);
      T.push(["begin", clock() - t1]);
      // (As takeStaged: its tree from a copy of the drawn layout's rows.)
      if (St) St.copy = COPY !== false;
      if (St) {
        for (const name of STAGES) for (;;) { const t = clock(); m.stageRun(St, name, cx); T.push([St.repeat ? `${name}(half)` : name, clock() - t]); if (!St.repeat) break; St.repeat = false; }
        const t = clock();
        m.stageCommit(St, cx);
        T.push(["commit", clock() - t]);
      }
      const most = Math.max(parse, ...T.map(x => x[1]));
      out.rows.push(`${Math.round(text.length / 1024)} KB: parse ${round(parse)} | ${T.map(([k, v]) => `${k} ${round(v)}`).join(" | ")} | longest ${round(most)} | sum ${round(parse + T.reduce((a, x) => a + x[1], 0))} | rows ${m.L?.rows?.length ?? "-"} | step ${m.safe?.step ?? 0}`);
    }
    throw new Error("PROBE " + JSON.stringify(out));
  }
  render(_cx) { return div(); }
}
