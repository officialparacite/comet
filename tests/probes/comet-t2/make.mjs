// Part T2's probe pictures: a cargo build's peak as the mac-scene's (about 3,600 live files within the row life:
// ~/.cargo/registry's sources, target/debug/deps, .fingerprint and build, a few of the space's own files), made up
// deterministically in its shape (made-up crate names), and the pictures after it a quarter second apart: each with
// new touches and the oldest dying. Writes pics.js: TEXT (the first picture), STEPS (the changes).
//   node make.mjs OUT_DIR [LIVE]
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2], LIVE = Number(process.argv[3] ?? 3600);
const AT = 1_900_000_000_000, LIFE = 10_000;
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const hex = n => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(rnd() * 16)]).join("");
const crates = Array.from({ length: 70 }, (_, i) => `crate${String.fromCharCode(97 + (i % 26))}${i}-0.${i % 9}.${i % 5}`);
const paths = [];
// (~/.cargo/registry: each crate's sources, a few levels deep.)
for (let i = 0; paths.length < LIVE * 0.45; i++) {
  const c = crates[i % crates.length], sub = ["src", "src/impls", "src/unix", "benches", "src/impls/gen"][i % 5];
  paths.push(`~/.cargo/registry/src/index.example-${hex(4)}/${c}/${sub}/m${i}.rs`.replace(/index\.example-[0-9a-f]{4}/, "index.example-1f2e"));
}
// (target/debug/deps: three files a crate built, then .fingerprint folders, then build scripts' out folders.)
for (let i = 0; paths.length < LIVE * 0.78; i++) { const c = crates[i % crates.length].replace(/[-.]/g, "_"); paths.push(`target/debug/deps/lib${c}-${hex(8)}.${["rlib", "rmeta", "d"][i % 3]}`); }
for (let i = 0; paths.length < LIVE * 0.93; i++) { const c = crates[i % crates.length]; paths.push(`target/debug/.fingerprint/${c}-${hex(6)}/${["lib", "dep-lib", "invoked.timestamp"][i % 3]}-${i}`); }
for (let i = 0; paths.length < LIVE - 12; i++) { const c = crates[i % 20]; paths.push(`target/debug/build/${c}-${hex(6)}/out/gen${i}.rs`); }
for (const p of ["src/main.rs", "src/lib.rs", "src/err.rs", "Cargo.toml", "Cargo.lock", ".git/HEAD", ".git/index", "README.md", "~/.gitconfig", "$TMPDIR/xcrun_db", "docs/protocol.md", "features.md"]) paths.push(p);
const procs = [{ id: "p-kiro", name: "kiro", pid: 1 }, { id: "p-cargo", name: "cargo", pid: 2, parent: "p-kiro" }, { id: "p-rustc", name: "rustc", pid: 3, parent: "p-cargo" }];
const entry = (path, t) => {
  const by = path.startsWith("target/") ? "p-rustc" : path.startsWith("~/.cargo") ? "p-cargo" : "p-kiro", did = path.startsWith("target/") ? "write" : "read";
  return { path, did, last: t, who: [[by, did, 1, t]], score: 1 };
};
const space = { id: "sp-probe", name: "probe", folder: "/private/var/folders/00/owner/T/comet-scene.probe/proj", home: "/Users/owner", tmp: "/private/var/folders/00/owner/T", agents: ["kiro"] };
const split = es => ({ files: es.filter(e => !/^(~|\$TMPDIR|\/)/.test(e.path)), outside: es.filter(e => /^(~|\$TMPDIR|\/)/.test(e.path)) });
// (Each file's last touch spread over the row life before AT.)
const when = new Map(paths.map((p, i) => [p, AT - Math.floor((i / paths.length) * (LIFE - 400))]));
const pic0 = { seq: 1, at: AT, space, procs, alerts: [], ...split(paths.map(p => entry(p, when.get(p)))) };
// (Then 8 pictures a quarter second apart: 24 new files touched in each (new rows), and the oldest passing their life.)
const steps = [];
for (let s = 1; s <= 8; s++) {
  const t = AT + 250 * s;
  for (let j = 0; j < 24; j++) { const c = crates[(s * 7 + j) % crates.length].replace(/[-.]/g, "_"); const p = `target/debug/deps/lib${c}-new${s}x${j}.rlib`; paths.push(p); when.set(p, t - j); }
  steps.push({ at: t, seq: 1 + s, ...split(paths.map(p => entry(p, when.get(p)))) });
}
writeFileSync(join(out, "pics.js"), `export const TEXT = ${JSON.stringify(JSON.stringify(pic0))};\nexport const STEPS = ${JSON.stringify(JSON.stringify(steps))};\n`);
console.log(`made ${paths.length} paths, first picture ${pic0.files.length + pic0.outside.length} entries`);
