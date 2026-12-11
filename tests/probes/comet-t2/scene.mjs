// Part T2b's probe pictures from the engine: a JSON list of real pictures (E8's mac-scene.json: a cargo build's) held
// as compact texts, one per picture, for the probe's scene case to parse and lay out in order. Writes scene.js: SCENE (a
// list of texts; null when the file is absent).
//   node scene.mjs OUT_DIR PICTURES.json
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [out, file] = process.argv.slice(2);
const list = file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
const texts = Array.isArray(list) ? list.map(p => JSON.stringify(p)) : null;
writeFileSync(join(out, "scene.js"), `export const SCENE = ${JSON.stringify(texts)};\n`);
if (texts) console.log(`scene: ${texts.length} pictures, ${texts.map(t => `${Math.round(t.length / 1024)} KB`).join(", ")}`);
