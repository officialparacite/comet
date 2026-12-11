// (FTop, the flow redesign's top bar; contract.md "Started early") The tabs, the Whole Mac tab and the kind chips'
// counts, as pure rules: main.js reads Herdr and shared state once and hands them here; draw.js draws what comes back.
//
// Tabs (TB1, decided Dec 10 2026): one per space comet records (shown by a pane, marked, or watched all the time), in
// the full layout and in panes TABS_MIN px or wider (narrower panes keep the @ chip's menu); a click shows that space
// there; a tab's ✕ stops recording it and closes its panes, none for spaces watched all the time; a tab shows the space's
// name and a red dot for unseen alerts. A last tab, Whole Mac (space MAC), shows what comet-core records of the
// terminals dropped on its process Inspector (comet-core track --space mac --terminal T on).

// The Whole Mac space (comet-core's id `mac`, named "Whole Mac", its folder /). Herdr has no such space: nav.js spaceOf
// gives this for it, so a view showing it never reads as a space Herdr lost.
export const MAC = "mac", MAC_NAME = "Whole Mac";
export const MAC_SPACE = Object.freeze({ id: MAC, name: MAC_NAME, machine: null, folder: "/", whole: true });
export const isMac = id => id === MAC;
// The top bar shows tabs in the layout and in panes this wide or wider (design px).
export const TABS_MIN = 720;
export const tabsShow = (form, width) => form !== "pane" || (Number.isFinite(width) && width >= TABS_MIN);

// The tabs, left to right: the spaces comet records in Herdr's order of spaces (a space Herdr no longer lists after them,
// by its name), then Whole Mac. O: { open: shared comet.open ({spaces: [{id, name, unseen, always}]}), spaces: Herdr's
// spaces(), mark: the marked space's id, panes: the ids the panes show, always: ids watched all the time, here: the space
// this copy shows, hereName: its name as its picture has it, unseen: this copy's own picture's unseen count (its space's) }.
// Each { id, name, here, unseen, always, close, mac }: CLOSE whether it gets a ✕ (not for always-watched spaces; Whole
// Mac's only while comet-core records it).
export function tabsOf(O = {}) {
  const open = Array.isArray(O.open?.spaces) ? O.open.spaces.filter(s => s && typeof s.id === "string" && s.id) : [];
  const herdr = Array.isArray(O.spaces) ? O.spaces.filter(s => s && typeof s.id === "string") : [];
  const always = new Set([...(O.always ?? []), ...open.filter(s => s.always === true).map(s => s.id)]);
  const want = new Set([...open.map(s => s.id), ...(O.panes ?? []), ...always]);
  if (typeof O.mark === "string" && O.mark) want.add(O.mark);
  if (typeof O.here === "string" && O.here) want.add(O.here);
  const recorded = new Set(open.map(s => s.id)), unseenOf = new Map(open.map(s => [s.id, Number(s.unseen) || 0]));
  // (The shown space by the name its picture gives it, HERE_NAME, as the @ chip had it.)
  const nameOf = id => String(id === O.here && O.hereName ? O.hereName : herdr.find(s => s.id === id)?.name ?? open.find(s => s.id === id)?.name ?? id);
  const tab = id => {
    const n = id === O.here && Number.isFinite(O.unseen) ? Math.max(O.unseen, unseenOf.get(id) ?? 0) : unseenOf.get(id) ?? 0;
    return { id, name: nameOf(id), here: id === O.here, unseen: n, always: always.has(id), close: !always.has(id), mac: false };
  };
  const out = [];
  for (const s of herdr) if (s.id !== MAC && want.has(s.id)) { out.push(tab(s.id)); want.delete(s.id); }
  want.delete(MAC);
  for (const id of [...want].sort((a, b) => { const x = nameOf(a), y = nameOf(b); return x < y ? -1 : x > y ? 1 : 0; })) out.push(tab(id));
  const mac = tab(MAC);
  out.push({ ...mac, name: MAC_NAME, close: recorded.has(MAC) && !always.has(MAC), mac: true });
  return out;
}

// The tabs that fit ROOM px: each tab's name cut to fit its share (down to MIN_NAME letters), and the tabs past that
// left out (the shown one and Whole Mac kept), their count for a "+N" tab that opens the spaces' list. W(tab, cap):
// that tab's width with its name cut to CAP px; CAPS: the name caps to try, widest first.
// Returns { tabs: [{...tab, cap}], more: N, w }.
export function fitTabs(tabs, room, W, caps, gap, moreW) {
  for (const cap of caps) {
    const w = tabs.reduce((a, t) => a + W(t, cap), 0) + gap * Math.max(0, tabs.length - 1);
    if (w <= room) return { tabs: tabs.map(t => ({ ...t, cap })), more: 0, w };
  }
  // (Too many even at the smallest: the shown tab, Whole Mac and as many others as fit, in order; the rest in "+N".)
  const cap = caps[caps.length - 1], keep = new Set(tabs.filter(t => t.here || t.mac).map(t => t.id));
  let w = moreW + gap + [...keep].reduce((a, id) => a + W(tabs.find(t => t.id === id), cap) + gap, 0);
  for (const t of tabs) { if (keep.has(t.id)) continue; const tw = W(t, cap) + gap; if (w + tw > room) continue; keep.add(t.id); w += tw; }
  const shown = tabs.filter(t => keep.has(t.id)).map(t => ({ ...t, cap })), more = tabs.length - shown.length;
  // (W: the tabs and their gaps; the "+N" with its gap only when some are left out.)
  return { tabs: shown, more, w: w - gap - (more > 0 ? 0 : moreW + gap) };
}

// What a tab's click does here: the layout marks the space (nav.js markSpace), a pane points at it (nav.js point);
// nothing for the tab already shown.
export const tabClick = (form, tab) => !tab || tab.here ? null : form === "pane" ? "point" : "mark";

// comet-core's track command for Whole Mac (contract.md E7): terminal T's process trees recorded (ON) or not; with no T,
// the list as it is. Its answer {kind: "track", space: "mac", terminals: [T...]}: the list, or null. ((FP) A change always
// names both the terminal and on|off (an engine refuses half of one: bad_args): called with anything, a change, or null
// when there's no terminal or no on|off to send (nothing goes, the caller says why); only a call with nothing asks the
// list.)
export const trackArgs = (...a) => !a.length ? ["track", "--space", MAC]
  : ((typeof a[0] === "string" && a[0]) || Number.isFinite(a[0])) && typeof a[1] === "boolean" ? ["track", "--space", MAC, "--terminal", String(a[0]), a[1] ? "on" : "off"] : null;
export function trackList(a) {
  if (!a?.ok || a.answer?.kind !== "track" || a.answer.space !== MAC || !Array.isArray(a.answer.terminals)) return null;
  return a.answer.terminals.filter(t => typeof t === "string" && t);
}
// ((FP) Why Whole Mac records none of the terminals serve kept (a refused track.json, a save that failed): the track
// answer's `why` (status's track_why; an engine before it carries none), else null.)
export const trackWhy = a => a?.ok && a.answer?.kind === "track" && typeof a.answer.why === "string" && a.answer.why.trim() ? a.answer.why.trim() : null;
// ((FP) Whether answer A (of CALL: "track", or "space" for Whole Mac's open and next) says this comet-core has no Whole
// Mac, and why: {old: true} an engine from before Whole Mac (`track` unknown to it: bad_args "no such command"; open or
// next --space mac no_space: it knows no space mac), {old: false} one that has it standing aside (track's no_space: one
// of Herdr's own spaces has the id mac), each with the engine's words; null: it has Whole Mac, or A doesn't say.)
export function noMac(a, call) {
  if (!a || a.ok) return null;
  const words = { message: String(a.message ?? ""), help: String(a.help ?? "") };
  if (call === "track" && a.code === "bad_args" && /^no such command/.test(words.message)) return { old: true, ...words };
  if (call === "track" && a.code === "no_space") return { old: false, ...words };
  if (call === "space" && a.code === "no_space") return { old: true, ...words };
  return null;
}

// ---------------------------------------------------------------- the kind chips' counts
// The kind chips, in the top bar's order (view.js KINDS).
export const COUNT_KINDS = ["read", "write", "new", "gone"];
// The kinds a box shows, any process (view.js kindsAt's rule for every process): what each did there, and deleted when
// it's gone; an older picture's box (no `who`) its own `did`.
function kindsOf(e) {
  const out = new Set(), who = Array.isArray(e.who) ? e.who : null;
  if (who) for (const w of who) if (Array.isArray(w) && COUNT_KINDS.includes(w[1])) out.add(w[1]);
  if (e.did && (!who || !who.length) && COUNT_KINDS.includes(e.did)) out.add(e.did);
  if (e.gone && (e.did || (who && who.length))) out.add("gone");
  return out;
}
// Rows on the map per kind, whether each chip is on or off (the owner sees what showing a kind would add): every box of
// picture PIC still on the map (its ticks left in the visible set V, else touched at all while V is null), but programs'
// own files folded into their comet's +N (V.folded). A box with several kinds counts once in each. {read, write, new, gone}.
export function kindCounts(pic, V) {
  const n = { read: 0, write: 0, new: 0, gone: 0 };
  if (!pic) return n;
  const ticks = V?.ticks instanceof Map ? V.ticks : null, folded = V?.folded instanceof Set ? V.folded : null;
  const boxes = [];
  for (const e of pic.files ?? []) if (e && typeof e.path === "string" && (!e.folder || e.folded)) boxes.push(e);
  for (const e of pic.outside ?? []) if (e && typeof e.path === "string") boxes.push(e);
  for (const e of boxes) {
    if (folded?.has(e.path)) continue;
    if (ticks ? !(ticks.get(e.path) > 0) : !(e.did || e.gone)) continue;
    for (const k of kindsOf(e)) n[k] += 1;
  }
  return n;
}
// ((M2) The tree map's chips count its rows (L.rows, every row, whatever the search or the comet count shows): a row once
// per kind any touch it stands for has (its members' boxes, kindsOf), a gray or dead row (its ticks run out) left out as
// a box is; programs' own files aren't rows (they fold into their comet's +N). {read, write, new, gone}.
// ((SPEED-2b) No longer drawn: the chips count live files (liveKindCounts); kept for the checks that compare them.)
export function rowKindCounts(L, pic) {
  const n = { read: 0, write: 0, new: 0, gone: 0 };
  if (!Array.isArray(L?.rows) || !pic) return n;
  const by = new Map();
  for (const e of [...(pic.files ?? []), ...(pic.outside ?? [])]) if (e && typeof e.path === "string") by.set(e.path, e);
  for (const r of L.rows) {
    if (r.gray || r.dead || !r.members?.length) continue;
    const ks = new Set();
    for (const p of r.members) { const e = by.get(p); if (e) for (const k of kindsOf(e)) ks.add(k); }
    for (const k of ks) n[k] += 1;
  }
  return n;
}

// ---------------------------------------------------------------- (SPEED-2b) the chips count live files
// (Round 2, checklist 108; VR5's item 4: the chips counted tree rows, 32 / 4 / 9 / 3 at t 3.0 of the scene where the
// video counts 921 / 17 / 574 / 175.) Each kind's chip counts the live touched files with that kind, as the videos count
// them: a file is live while its last touch is younger than Row life (the tree's own rule: its row shows); it counts
// once in each kind done to it in its row life, the Row life before its last touch (a touch that long before the last
// is an older life's: the videos' rule; `who` keeps each process's newest touch of a kind); a file read and made counts
// in both. Every touched file of the picture counts, programs' own files too (round 2: nothing is exempt); an engine's
// folded folder only when it was listed itself (its touched files are entries of their own), a folder's own entry never.
const KIND_BIT = { read: 1, write: 2, new: 4 }, GONE_BIT = 8;
// Entry E's kinds in its row life as bits (read 1, write 2, new 4, gone 8), LAST its last touch (lastOf), LIFE ms; 0:
// none (not a file that counts, or no kind).
export function liveMask(e, last, life) {
  if (last === null || (e.folder && !e.folded) || (e.folded && !e.did)) return 0;
  const from = last - life, who = Array.isArray(e.who) ? e.who : null;
  let m = 0;
  if (who !== null && who.length) {
    for (let i = 0; i < who.length; i++) {
      const w = who[i];
      if (!Array.isArray(w)) continue;
      const b = KIND_BIT[w[1]], at = w[3];
      if (b !== undefined && !(typeof at === "number" && at <= from)) m |= b;
    }
  } else if (KIND_BIT[e.did] !== undefined) m |= KIND_BIT[e.did];
  if (e.gone && !(typeof e.gone === "number" && e.gone <= from)) m |= GONE_BIT;
  return m;
}
const lastIn = e => { const L = e.last; return typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null; };
const countsOf = c => ({ read: c[0], write: c[1], new: c[2], gone: c[3] });
const addMask = (c, m, d) => { if (m & 1) c[0] += d; if (m & 2) c[1] += d; if (m & 4) c[2] += d; if (m & 8) c[3] += d; };
/** The chips' counts of picture PIC at NOW (ms) with Row life LIFE (ms), worked out afresh: {read, write, new, gone}. */
export function liveKindCounts(pic, now, life) {
  const c = [0, 0, 0, 0];
  if (!pic) return countsOf(c);
  // (A path twice: its later entry counts, as the paths' index everywhere takes it.)
  const by = new Map();
  for (const l of [pic.files, pic.outside]) if (Array.isArray(l)) for (const e of l) if (e && typeof e.path === "string") by.set(e.path, e);
  for (const e of by.values()) {
    const last = lastIn(e);
    if (last === null || !(now - last < life)) continue;
    addMask(c, liveMask(e, last, life), 1);
  }
  return countsOf(c);
}
/** The same counts kept from picture to picture: from the visible set's change log of each picture (treevis.js logOf:
 * the entries changed, the paths gone; the picture before the one the counts took last, or that one again), each live
 * file's kinds and row life's end by path, the ends in a heap (a file leaves its chips when its row life runs out);
 * afresh (liveKindCounts' pass, keeping what it found) when the log can't say: none, another index, a gap, a path twice,
 * another Row life, the clock going back. */
export class LiveCounts {
  constructor() { this.by = new Map(); this.c = [0, 0, 0, 0]; this.hk = []; this.hv = []; this.ix = null; this.n = null; this.now = -Infinity; this.life = null; this.pic = null; }
  take(pic, now, life, log = null) {
    if (!pic) return countsOf([0, 0, 0, 0]);
    const ok = log !== null && !log.dup && this.ix === log.ix && this.life === life && now >= this.now && (log.n === this.n + 1 || (log.n === this.n && pic === this.pic));
    if (!ok) this.fresh(pic, now, life);
    else {
      if (log.n !== this.n) {
        for (const p of log.gone) this.set(p, 0, -Infinity, now);
        for (const t of log.changed) { const e = t.e, last = lastIn(e); this.set(t.p, last === null ? 0 : liveMask(e, last, life), last === null ? -Infinity : last + life, now); }
      }
      this.expire(now);
    }
    Object.assign(this, { ix: log?.ix ?? null, n: log?.n ?? null, now, life, pic });
    return countsOf(this.c);
  }
  // (Path P's kinds M and row life's end END: its chips follow (counted while END is after NOW).)
  set(p, m, end, now) {
    let x = this.by.get(p);
    if (x === undefined) { if (m === 0) return; this.by.set(p, x = { p, m: 0, end: -Infinity, on: false }); }
    if (x.on) { addMask(this.c, x.m, -1); x.on = false; }
    x.m = m; x.end = end;
    if (m === 0) { this.by.delete(p); return; }
    if (end > now) { addMask(this.c, m, 1); x.on = true; heapPush(this, end, x); }
  }
  expire(now) {
    while (this.hk.length && this.hk[0] <= now) {
      const x = heapPop(this);
      if (x.on && x.end <= now && this.by.get(x.p) === x) { addMask(this.c, x.m, -1); x.on = false; }
    }
  }
  fresh(pic, now, life) {
    this.by = new Map(); this.c = [0, 0, 0, 0]; this.hk = []; this.hv = [];
    const by = new Map();
    for (const l of [pic.files, pic.outside]) if (Array.isArray(l)) for (const e of l) if (e && typeof e.path === "string") by.set(e.path, e);
    for (const e of by.values()) { const last = lastIn(e); if (last !== null) this.set(e.path, liveMask(e, last, life), last + life, now); }
  }
}
// (A heap of [end, record] on O (hk, hv): the earliest first.)
function heapPush(o, k, v) {
  const K = o.hk, V = o.hv;
  let i = K.length;
  K.push(k); V.push(v);
  while (i > 0) { const up = (i - 1) >> 1; if (K[up] <= k) break; K[i] = K[up]; V[i] = V[up]; i = up; }
  K[i] = k; V[i] = v;
}
function heapPop(o) {
  const K = o.hk, V = o.hv, r = V[0], k = K.pop(), v = V.pop(), n = K.length;
  if (n > 0) {
    let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; }
    K[i] = k; V[i] = v;
  }
  return r;
}
