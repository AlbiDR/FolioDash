// npm run audit:design: is the design whole, and does it still agree with the app? Run it after every build.
// npm run verify:design (--source) stops after 1 to 3, which need neither FigCraft nor a built file, so CI runs them.
//   1. mapping   every variable, component, icon and mark has a true entry in mapping.mjs
//   2. app       what the map says about the app still holds (drift.mjs)
//   3. icons     the drawings the app holds are the ones of the icon set (app-icons.mjs writes them)
//   4. tokens    every size, space, radius, color, depth and gradient in the built file comes from a variable or style
//   5. order     every component is described and linked, icons are instances, names are real, pages are in sections that do not overlap
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { DESIGN } from "./paths.mjs";
import * as T from "./system/tokens.mjs";
import { problems } from "./map/mapping.mjs";
import { drift } from "./drift.mjs";
import { iconProblems } from "./app-icons.mjs";

const say = (what, list) => {
  console.log(what + ":", list.length ? `${list.length} to fix\n  ${list.slice(0, 80).join("\n  ")}${list.length > 80 ? `\n  and ${list.length - 80} more` : ""}` : "ok");
  if (list.length) process.exitCode = 1;
};
say("mapping", await problems());
say("app", drift().bad);
say("icons", await iconProblems());
if (process.argv.includes("--source")) {
  if (process.exitCode) console.log("The app and design/map/ disagree: change the entry in design/map/ to say what is true now, in the same commit.");
  process.exit();
}

const file = process.argv[2] ?? DESIGN, tmp = file + ".check.json";
execFileSync("figcraft-cli", ["convert", file, tmp]);
const doc = JSON.parse(readFileSync(tmp, "utf8"));
rmSync(tmp);
const all = Array.isArray(doc.nodes) ? Object.fromEntries(doc.nodes.map((n) => [n.id, n])) : doc.nodes;
const near = (list, v) => list.some((x) => Math.abs(x - v) < 0.01);
const sizes = Object.values(T.type).map((t) => t[0]), spaces = Object.values(T.space), radii = [0, ...Object.values(T.shape)];
const off = {}, order = [];
let looked = 0;
const count = (what, n, page) => { const k = `${what} · ${page} · ${n.name}`; off[k] = (off[k] ?? 0) + 1; };

// A luminance mask is a stencil: its grays say how much of the layer over it shows, and no one ever sees them as colors.
// Only a pure gray, right inside such a mask, is one; any other color there is still a loose one.
const stencil = (n) => all[n.parent]?.is_mask === true && all[n.parent].mask_type === "luminance";
const gray = ({ color: c }) => c.r === c.g && c.g === c.b;

function look(n, page) {
  if (n.type === "componentSet") return; // its outline is FigCraft's own
  if (n.type === "section") { if (/^section( \d+)?$/i.test(n.name ?? "")) order.push(`${page}: an unnamed section`); return; } // so is a section's
  const bound = n.bound ?? {}, has = (key) => Object.keys(bound).some((b) => b === key || b.startsWith(key + "/"));
  const styles = n.styles ?? {}, styled = (key) => styles[key] ?? n[key + "_style"];
  if (n.type === "text" && n.style && !near(sizes, n.style.font_size)) count("text size " + n.style.font_size, n, page);
  if (n.layout && n.layout.mode && n.layout.mode !== "none") {
    if ((n.children?.length ?? 0) > 1 && typeof n.layout.gap === "number" && !near(spaces, n.layout.gap)) count("gap " + n.layout.gap, n, page);
    for (const p of n.layout.padding ?? []) if (!near(spaces, p)) count("padding " + p, n, page);
  }
  for (const r of new Set(n.corners?.radii ?? [])) if (!near(radii, r)) count("radius " + r, n, page);
  for (const [list, one] of [["fills", "fill"], ["strokes", "stroke"]]) for (const p of n[list] ?? [])
    if (p.visible !== false && p.type === "solid" && !(one === "fill" && stencil(n) && gray(p)) && !has(one) && !has(list) && !styled(one)) count("loose " + one, n, page);
  if (n.effects?.length && !styled("effect")) count("loose effect", n, page);
  if (/^(frame|group|rectangle|vector|ellipse|line|text|section)( \d+)?$/i.test(n.name ?? "")) order.push(`${page}: a layer is called "${n.name}"`);
  if (/^Icon\//.test(n.name ?? "") && n.type === "frame" && !n.instance && !n.main && !n.component) order.push(`${page}: ${n.name} is drawn by hand`);
}
const pages = Object.values(all).filter((n) => n.type === "page");
const visit = (ids, page) => { for (const id of ids) { const n = all[id]; if (!n || /^(Live today|Guide:)/.test(n.name ?? "")) continue; looked++; look(n, page); visit(n.children ?? [], page); } };
for (const p of pages) visit(p.children ?? [], p.name);
if (looked < 5000) order.push(`only ${looked} layers were read: the file format has changed and this check cannot be trusted`);
for (const p of pages) for (const id of p.children ?? []) if (all[id].type !== "section") order.push(`${p.name}: "${all[id].name}" is in no section`);
// a section has a background, so two that overlap hide each other's content
for (const p of pages) {
  const boxes = (p.children ?? []).map((id) => all[id]).filter((n) => n.type === "section").map((n) => ({ name: n.name, x: n.transform[4], y: n.transform[5], w: n.width, h: n.height }));
  boxes.forEach((a, i) => { for (const b of boxes.slice(i + 1)) if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5) order.push(`${p.name}: "${a.name}" and "${b.name}" overlap`); });
}

const ask = file + ".ask.json";
writeFileSync(ask, JSON.stringify([{ command: "component.map" }, { command: "codeConnect.list" }]));
const [map, code] = execFileSync("figcraft-cli", ["run", "--in", file, ask], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l).result);
rmSync(ask);
for (const c of map.components) if (c.missing.includes("description")) order.push(`${c.name}: no description`);
say("tokens", Object.entries(off).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} × ${k}`));
say("order", [...new Set(order)]);
console.log(`read ${looked} layers, ${map.components.length} components, ${code.mapped} linked to code`);
