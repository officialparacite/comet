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
// PARTS, histories and late stores, polls.js's polls, changes.js's series tables, feed.js's Feeds). A take-over lets go of
// every build loaded before it (endBefore), not only of the one that took over last, which the take-overs find on
// globalThis: a build none of whose copies drew (a hot reload with comet's layout closed and its docked pane's tab not
// shown, then another reload before the pane showed) never took over, so the take-over after it let go of the build before
// it and left this one's views in its PARTS, a Monitor and all it holds, for the VM's life.)
const LOADS_KEY = "comet.loads";
const LOAD = { me: ME, ends: [] };
{ const L = globalThis[LOADS_KEY]; if (Array.isArray(L)) L.push(LOAD); else globalThis[LOADS_KEY] = [LOAD]; }
/** F lets go of a module's state of this build once a newer build takes over (endBefore). */
export const atEnd = f => { LOAD.ends.push(f); return f; };
/** The last step of this build's take-over (main.js takeOver): every build loaded before this one let go, once each, as
 * the take-overs let go of the build before (its caches emptied, its modules' ends run), and dropped from the list. */
export function endBefore() {
  const L = globalThis[LOADS_KEY], i = Array.isArray(L) ? L.indexOf(LOAD) : -1;
  if (i <= 0) return;
  for (const b of L.splice(0, i)) {
    for (const m of b.me.caches) { try { m.clear(); } catch (_) { /* not a cache */ } }
    b.me.caches.clear();
    for (const f of b.ends) { try { f(); } catch (_) { /* that build's own */ } }
  }
}
/** (For the checks) The build that took over last in this VM: {caches, n} (n 1 for the first). */
export const build = () => globalThis[K];
