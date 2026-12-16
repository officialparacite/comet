// ((CRASH, Dec 12 2026) Each deploy into a running Herdr reloads comet into the window's one QuickJS VM, and Herdr 0.1.21
// keeps the build before's modules there, code and module scope, until the VM goes (QuickJS frees modules only with their
// context): the cloud's soak measured ~30-40 MiB left per comet reload, its caches still full beside the new build's. So
// every module-scope cache is kept here (keep), and the new build's first module to load empties the build before's. On
// globalThis: one VM, one global object for every mod, so a name comet's alone.)
// ((CRASH2, the review's L8) The build before's emptied by this build's first Monitor (main.js takeOver), not as this
// module loads: a reload that fails after its modules load keeps the last good build going, its caches with it.)
const K = "comet.build";
/** This build's module-scope caches (Maps and Sets; (RENDERCUT-2Cc) and module state kept as one: keep). */
export const CACHES = new Set();
const ME = { caches: CACHES, n: 0 };
/** This build takes over from the one before (main.js's first Monitor): the build before's caches emptied. */
export function takeOver() {
  // ((RELOAD-2Cb) Marked: the next build's take-overs find this one on globalThis, so endBefore leaves it to them.)
  LOAD.took = true;
  const before = globalThis[K];
  if (before === ME) return;
  ME.n = (before?.n ?? 0) + 1;
  globalThis[K] = ME;
  if (before?.caches instanceof Set) { for (const m of before.caches) { try { m.clear(); } catch (_) { /* not a cache */ } } before.caches.clear(); }
}
// ((RENDERCUT-2Cc) Or module state kept as one, with its size and clear(): pump.js's timer, main.js's render mark.)
/** Cache M (a Map or a Set), kept for this build only: emptied when the next build takes over. */
export const keep = m => { CACHES.add(m); return m; };
// ((RELOAD-2Cb) Every build this VM loaded, oldest first, each with its caches and its modules' let-go (atEnd: main.js's
// PARTS, histories and late stores, polls.js's polls, changes.js's series tables, feed.js's Feeds), and whether it took
// over. The take-overs let go of the build they find on globalThis, the one that took over last. A build none of whose
// copies drew (a hot reload with comet's layout closed and its docked pane's tab not shown, then another reload before
// the pane showed) never took over, so the take-over after it let go of the build before it and left this one's views in
// its PARTS, a Monitor and all it holds, for the VM's life: endBefore lets go of each such build loaded before this one.)
const LOADS_KEY = "comet.loads";
const LOAD = { me: ME, ends: [], took: false };
{ const L = globalThis[LOADS_KEY]; if (Array.isArray(L)) L.push(LOAD); else globalThis[LOADS_KEY] = [LOAD]; }
/** F lets go of a module's state of this build once a newer build takes over (endBefore). */
export const atEnd = f => { LOAD.ends.push(f); return f; };
/** The last step of this build's take-over (main.js takeOver) ((RELOAD-2Cc) and of each of its copies' init (Comet.init's
 * 0 ms timer: at the reload, drawn or not)): every build loaded before this one dropped from the list, and each that never
 * took over let go, as the take-overs let go of the build before (its caches emptied, its modules' ends run). One that
 * took over is the take-overs' own (the last one found on globalThis, the ones before it by the take-overs after them). */
export function endBefore() {
  const L = globalThis[LOADS_KEY], i = Array.isArray(L) ? L.indexOf(LOAD) : -1;
  if (i <= 0) return;
  for (const b of L.splice(0, i)) {
    if (b.took) continue;
    // ((RELOAD-2Cc, REV-RELOAD-2Cb's issue 4) Its modules' ends newest first, so main.js's (its PARTS, histories and late
    // stores: its body runs after every module it imports) comes before the polls' let-go, as takeOver empties the build
    // before's PARTS first: that let-go wakes each view still in its PARTS (polls.js wakeIn -> main.js feedWake), here a
    // view of a copy Herdr released. Then its caches.)
    for (const f of b.ends.slice().reverse()) { try { f(); } catch (_) { /* that build's own */ } }
    for (const m of b.me.caches) { try { m.clear(); } catch (_) { /* not a cache */ } }
    b.me.caches.clear();
  }
}
/** (For the checks) The build that took over last in this VM: {caches, n} (n 1 for the first). */
export const build = () => globalThis[K];
