// ((CRASH, Dec 12 2026) Each deploy into a running Herdr reloads comet into the window's one QuickJS VM, and Herdr 0.1.21
// keeps the build before's modules there, code and module scope, until the VM goes (QuickJS frees modules only with their
// context): the cloud's soak measured ~30-40 MiB left per comet reload, its caches still full beside the new build's. So
// every module-scope cache is kept here (keep), and the new build's first module to load empties the build before's. On
// globalThis: one VM, one global object for every mod, so a name comet's alone.)
const K = "comet.build";
const before = globalThis[K];
/** This build's module-scope caches (Maps and Sets). */
export const CACHES = new Set();
globalThis[K] = { caches: CACHES, n: (before?.n ?? 0) + 1 };
if (before?.caches instanceof Set) { for (const m of before.caches) { try { m.clear(); } catch (_) { /* not a cache */ } } before.caches.clear(); }
/** Cache M (a Map or a Set), kept for this build only: emptied when the next build loads. */
export const keep = m => { CACHES.add(m); return m; };
/** (For the checks) This build in this VM: {caches, n} (n 1 for the first build loaded). */
export const build = () => globalThis[K];
