// A rough picture of what the mod drew, for a person to look at (not a
// check): the map's elements as SVG (they're all placed absolutely), so a
// layout can be compared with mockup/mockup.png without Herdr. Flex rows
// (badges, the band's title) are drawn at their box's corner, roughly.
//   TZ=UTC node tests/mod/to-svg.mjs [picture name] [width] > map.svg
import { world, picture, opv, text } from "./harness.mjs";
import { big, deep } from "./pictures.mjs";

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const alpha = c => c && c.length === 9 ? [c.slice(0, 7), parseInt(c.slice(7), 16) / 255] : [c, 1];
export function toSvg(root, W, Hh) {
  const out = [];
  const walk = (n, ox, oy, op, pw, ph) => {
    if (!n || typeof n === "string") return;
    const abs = n.ops.some(o => o[0] === "absolute");
    const x = ox + (abs ? (opv(n, "left") ?? 0) : 0), y = oy + (abs ? (opv(n, "top") ?? 0) : 0);
    const full = n.ops.some(o => o[0] === "size_full");
    const size = opv(n, "size"), w = opv(n, "w") ?? size ?? (full ? pw : undefined), h = opv(n, "h") ?? size ?? (full ? ph : undefined);
    const o = op * (opv(n, "opacity") ?? 1);
    const r = n.ops.some(q => q[0] === "rounded_full") ? Math.min(w ?? 0, h ?? 0) / 2 : opv(n, "rounded") ?? 0;
    if (n.kind === "path") {
      const [p, color] = [opv(n, "path"), opv(n, "path") && n.ops.find(q => q[0] === "path")[2]];
      let d = "";
      for (const c of p.calls) d += c[0] === "move_to" ? `M${c[1] + x} ${c[2] + y}` : c[0] === "line_to" ? `L${c[1] + x} ${c[2] + y}` : c[0] === "curve_to" ? `Q${c[3] + x} ${c[4] + y} ${c[1] + x} ${c[2] + y}` : "";
      out.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${p.w}" stroke-dasharray="${(p.dash ?? []).join(" ")}" stroke-linecap="butt" opacity="${o}"/>`);
      return;
    }
    if (typeof w === "number" && typeof h === "number") {
      const [bg, ba] = alpha(opv(n, "bg")), [bc, bca] = alpha(opv(n, "border_color"));
      const bw = opv(n, "border") ?? 0, dash = n.ops.some(q => q[0] === "border_dashed") ? ` stroke-dasharray="7 6"` : "";
      if (bg || (bw && bc)) out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${bg ?? "none"}" fill-opacity="${ba}" stroke="${bw && bc ? bc : "none"}" stroke-opacity="${bca}" stroke-width="${bw}"${dash} opacity="${o}"/>`);
    }
    if (n.kind === "svg") { out.push(`<rect x="${x}" y="${y}" width="${size ?? 12}" height="${size ?? 12}" fill="none" stroke="${opv(n, "text_color") ?? "#888"}" opacity="${o * 0.8}"/>`); return; }
    const s = n.kids.filter(k => typeof k === "string").join("");
    if (s) {
      const fs = opv(n, "text_size") ?? 13, color = opv(n, "text_color") ?? "#c8f7d3";
      const cx = n.ops.some(q => q[0] === "justify_center") && w ? x + w / 2 : x, anchor = cx !== x ? "middle" : "start";
      const cy = h && n.ops.some(q => q[0] === "items_center") ? y + h / 2 + fs * 0.35 : y + fs * 0.95;
      const deco = n.ops.some(q => q[0] === "line_through") ? ` text-decoration="line-through"` : "";
      out.push(`<text x="${cx}" y="${cy}" font-family="JetBrains Mono" font-size="${fs}" fill="${color}" opacity="${o}" text-anchor="${anchor}"${deco} font-weight="${opv(n, "font_weight") ?? 400}">${esc(s)}</text>`);
    }
    for (const k of n.kidsResolved ?? n.kids) walk(k, abs ? x : ox, abs ? y : oy, o, w, h);
  };
  walk(root, 0, 0, 1, W, Hh);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}"><rect width="${W}" height="${Hh}" fill="#0a100d"/>${out.join("\n")}</svg>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const name = process.argv[2] ?? "scene-cat-read", width = Number(process.argv[3] ?? 1800);
  const pic = name === "big" ? big() : name === "deep" ? deep() : picture(name);
  const w = await world({ spaces: [{ id: pic.space.id, name: pic.space.name, folder: pic.space.folder, machine: null, active: true, tabs: [] }], pics: [pic], size: [width, 1100] });
  const t = w.tree(), m = w.byId("map-content", t), L = w.monitor().L;
  process.stdout.write(toSvg(m, L.w, L.h));
}
