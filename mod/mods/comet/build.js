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
/** (For the checks) The build that took over last in this VM: {caches, n} (n 1 for the first). */
export const build = () => globalThis[K];
