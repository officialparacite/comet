
// ---- (R2F-d's probe, appended to a copy of view.js by run.sh: never shipped) The visible set of merge-r2 (efa21cc),
// statement for statement, with a clock between its parts, to say where its time goes in Herdr's engine. PARTS: name ->
// ms, added to. Health.take timed as one part, and its touchesOf (each box's `who` as a Map) apart.
const __now = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
export function touchesAll(boxes) { let n = 0; for (const e of boxes) { const b = touchesOf(e); if (b) n += b.size; } return n; }
export function boxesAll(pic) { return boxesOf(pic); }
export function visibleSetTimed(pic, o = {}, PARTS = {}) {
  let t = __now();
  const mark = k => { const t1 = __now(); PARTS[k] = (PARTS[k] ?? 0) + (t1 - t); t = t1; };
  const now = o.now ?? pic.at ?? 0, procs = (pic.procs ?? []).filter(p => p && typeof p.id === "string");
  const byId = new Map(procs.map(p => [p.id, p]));
  const ids = o.ids instanceof Set ? o.ids : null, { re } = ids ? { re: null } : pattern(o.find), searched = re !== null || ids !== null;
  const track = typeof o.track === "string" && o.track ? o.track : null;
  mark("procs+pattern");
  const searchedProcs = ids ? procs.filter(pr => ids.has(pr.id)) : procs.filter(pr => matches(re, pr));
  const found = searched ? new Set(searchedProcs.map(p => p.id)) : null;
  let shownProcs = track === null ? searchedProcs : searchedProcs.filter(pr => pr.terminal === track);
  const matched = searched ? shownProcs.length : null;
  const kinds = Array.isArray(o.kinds) && o.kinds.length && KINDS.some(k => !o.kinds.includes(k)) ? new Set(o.kinds.filter(k => KINDS.includes(k))) : null;
  const count = Number.isInteger(o.count) && o.count >= 1 ? o.count : null;
  const T = ticksOf(o.ticks);
  mark("search");
  const whole = Boolean(o.whole), boxes = boxesOf(pic);
  mark("boxesOf");
  const alerts = pic.alerts ?? [], unseen = unseenAlerts(pic);
  const alertProcs = new Set(alerts.map(a => a?.proc).filter(Boolean)), alertPaths = new Set(unseen.map(a => a?.path).filter(Boolean));
  const allAlertPaths = new Set(alerts.map(a => a?.path).filter(Boolean));
  mark("alerts");
  const { own, folded } = ownFiles(pic, procs, byId, o.own !== false, allAlertPaths);
  mark("ownFiles");
  const H = o.health instanceof Health ? o.health : new Health();
  H.take(pic, boxes, now, T);
  mark("Health.take");
  if (kinds) shownProcs = shownProcs.filter(pr => boxes.some(e => [...kindsAt(e, pr.id)].some(k => kinds.has(k))));
  if (count !== null) shownProcs = ranked(shownProcs, o.rank === "recent" ? "recent" : "busiest").slice(0, count);
  mark("kinds+count");
  const P = new Set(shownProcs.map(p => p.id));
  if (o.pick && byId.has(o.pick)) P.add(o.pick);
  for (const id of alertProcs) if (byId.has(id)) P.add(id);
  const dim = new Set();
  for (const id of P) for (let up = byId.get(id)?.parent, k = 0; up && k < 64; up = byId.get(up)?.parent, k++) if (!P.has(up) && byId.has(up)) dim.add(up);
  const narrowed = searched || count !== null || kinds !== null || track !== null;
  mark("P+dim");
  let lit = null;
  if (narrowed) {
    lit = new Set();
    for (const e of boxes) {
      if (folded.has(e.path)) continue;
      const ok = k => !kinds || kinds.has(k);
      const who = Array.isArray(e.who) ? e.who : null;
      const did = who ? [...P].some(id => [...kindsAt(e, id)].some(ok)) : (!searched && count === null && track === null && [...kindsAt(e, null)].some(ok));
      if (did || allAlertPaths.has(e.path)) lit.add(e.path);
    }
  }
  mark("lit");
  const ticks = new Map(), next = new Map();
  let drawn = null, decaying = false;
  for (const e of boxes) {
    const held = alertPaths.has(e.path), h = H.level(e.path, now, T.tick_s, held);
    if (h > 0) { ticks.set(e.path, h); if (!held && T.tick_s !== null) { decaying = true; next.set(e.path, H.exact(e.path, now + GLIDE_MS, T.tick_s)); } }
    else if (held) ticks.set(e.path, T.start);
  }
  mark("ticks+next");
  const on = new Set();
  for (const id of [...P, ...dim]) { const at = byId.get(id)?.at; if (typeof at === "string") on.add(at); }
  const held = new Set(), names = whole ? null : pointedAt(pic, o.point), before = H.kept ?? null;
  if (!whole) {
    drawn = new Set();
    for (const e of boxes) {
      if (folded.has(e.path)) continue;
      if (alertPaths.has(e.path)) { drawn.add(e.path); continue; }
      if (!e.did && !e.gone) continue;
      if (lit && !lit.has(e.path)) continue;
      if (ticks.has(e.path)) drawn.add(e.path);
      else if (names && before?.has(e.path) && !on.has(e.path) && names(e.path)) { drawn.add(e.path); held.add(e.path); }
    }
  } else if (folded.size) {
    drawn = new Set(boxes.map(e => e.path).filter(p => !folded.has(p)));
  }
  if (drawn) for (const at of on) drawn.add(at);
  H.kept = whole ? null : drawn;
  mark("drawn+held");
  return { procs: P, dim, boxes: drawn, lit, ticks, next, most: mostOf(T), decaying, own, packed: !whole && o.places === "packed", matches: matched, found, folded, held, gray: whole };
}
