// npm run build:icons: writes the drawings the app shows into the app, from the icon set (system/icons.mjs).
// The app never imports from design/, so it holds a written copy: the icon parts and one stylesheet of shapes.
// npm run verify:design writes them again in memory and fails when the copy differs, so a drawing changes only here.
// Which drawings the app takes, and at which sizes, is `inApp` and `shapesInApp` in map/icon-entries.mjs.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { format } from "prettier";
import { EYE, ICONS, MARKS, THEME, shown } from "./system/icons.mjs";
import { icons, inApp, shapesInApp } from "./map/icon-entries.mjs";
import { exists, path, read } from "./app.mjs";
import { REPO } from "./paths.mjs";

const DRAWINGS = "shared/ui/drawings/icon-drawings.ts", LARGE = "shared/ui/drawings/large-drawings.ts", SHAPES = "shared/ui/drawings/icon-shapes.css";
const HEAD = "Written by `npm run build:icons` from design/system/icons.mjs. Do not edit: change the drawing there.";
/** Parts the app draws on along their length, by icon and size. Each also gets the line it was drawn with, which uncovers it. */
const DRAWN_ON = { refresh: { 20: ["arc-top", "arc-bottom"] }, reset: { 20: ["arc"] }, check: { 16: ["tick"], 20: ["tick"] }, alert: { 20: ["shield"] }, close: { 20: ["stroke-a", "stroke-b"] } };
/** Lines the solid drawing cuts out of its plate, and which still have to move. The app gets a cover for that hole: laid over
    it whole, the line is gone; it draws back to its right end as the line is written. At rest it is not drawn at all. */
const CUT_OUT = { expenses: { plate: "line-2" } };

const n = (v) => +(+v).toFixed(2);
const round = (d) => d.replace(/-?\d*\.?\d+/g, (v) => String(n(v))); // a hundredth of a pixel, half the size of the file

function drawnPart(name, size, part) {
  const out = { d: round(part.d), pivot: part.pivot.map((v) => `${n(v)}px`).join(" ") };
  if (part.paint === "plate") out.only = "current";
  if (part.only === "rest") out.only = "rest";
  if (part.rule) out.fillRule = "evenodd";
  if (DRAWN_ON[name]?.[size]?.includes(part.id)) out.line = { d: round(part.line.d), width: part.line.width };
  return out;
}

/** What the struck eye is made of besides its drawing: how far its slash runs each way, the two halves of the slash, and how
    wide a band beside each half has to be to cut the whole gap there, the part under the slash included. */
function strike({ slash: [x0, y0, x1, y1], gap }, bar) {
  const middle = `${(x0 + x1) / 2} ${(y0 + y1) / 2}`;
  return { travel: x1 - x0, bar, gap: gap + bar, first: `M${x0} ${y0} L${middle}`, second: `M${middle} L${x1} ${y1}` };
}

/** The cover of the last hole in a plate. */
function cover(plate) {
  const d = plate.d.slice(plate.d.lastIndexOf("M")), [x, y] = [1, 2].map((i) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => +m[i]));
  return { d: round(d), pivot: `${n(Math.max(...x))}px ${n((Math.min(...y) + Math.max(...y)) / 2)}px`, only: "current", cover: true };
}

/** The icons the app takes at these sizes, part by part, as the code of a table. A size is a number there, not a name. */
function table(wanted) {
  const list = {};
  for (const [name, sizes] of Object.entries(inApp).filter(([, sizes]) => wanted(sizes)))
    list[name] = Object.fromEntries(sizes.map((size) => [size, Object.fromEntries(ICONS[name][size].flatMap((p) => {
      const line = CUT_OUT[name]?.[p.id], own = [p.id, drawnPart(name, size, p)];
      return line ? [own, [`${line}-cover`, cover(p)]] : [own];
    }))]));
  return code(list);
}
const code = (value) => JSON.stringify(value).replace(/"(\d+)":/g, "$1:");
const own = (d, name) => `/** ${d} */\nexport const ${name}`;
/** Screens and empty places show these, always large; every other icon is also drawn at the size of a control. */
const large = (sizes) => sizes.every((size) => size === 24);

function largeDrawings() {
  return [`// ${HEAD}`, own("The icons the app only shows large: the screens' own, and those over the sentence of an empty place.", "LARGE_DRAWINGS") + ` = ${table(large)} as const;`].join("\n");
}

function drawings() {
  const { c, disc, moon, bite: [x, y, r] } = THEME[20];
  return [
    `// ${HEAD}`,
    "// A part keeps its name in every size and in both drawings of an icon, so motion finds it by name.",
    own("The icons the app shows in its controls, by size, part by part. A size is drawn on its own grid of that many units.", "DRAWINGS") + ` = ${table((sizes) => !large(sizes))} as const;`,
    own("The disc and the bite that turn the 20px sun into the moon: the middle, the two radii, and the bite's circle.", "ECLIPSE") + ` = ${code({ middle: c, disc, moon, bite: { x, y, r } })} as const;`,
    own("The slash of the 20px struck eye: how far it runs each way, its width, the width of a gap with the slash's half over it, and its two halves.", "STRIKE") + ` = ${code(strike(EYE[20], ICONS["eye-off"][20].find((p) => p.id === "slash").line.width))} as const;`,
    own("The mark of a checkpoint, 8 by 8.", "CHECKPOINT_MARK") + ` = ${JSON.stringify(round(MARKS.checkpoint.d))};`,
  ].join("\n");
}

/** One shape as a mask image: only its outline counts, its color comes from the element it is cut out of. */
function image(size, parts) {
  const body = parts.map((p) => `<path d='${round(p.d)}'${p.hollow ? ` fill='none' stroke='black' stroke-width='${p.hollow}'` : ""}${p.rule ? " fill-rule='evenodd'" : ""}${p.opacity ? ` opacity='${p.opacity}'` : ""}/>`).join("");
  return `url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${size} ${size}'>${body}</svg>`.replace(/</g, "%3C").replace(/>/g, "%3E")}")`;
}

function shapes() {
  const list = [];
  for (const [name, sizes] of Object.entries(shapesInApp.icons)) for (const size of sizes) list.push([`${name}-${size}`, image(size, ICONS[name][size].filter((p) => shown(p, false)))]);
  for (const name of shapesInApp.marks) list.push([`mark-${name}`, image(8, [MARKS[name]])]);
  // The sidebar's icon has one set of parts in the app, so its closed drawing is a pose of the open one.
  const [open, closed] = ["sidebar", "sidebar-closed"].map((name) => {
    const [column, chevron] = ["column", "chevron"].map((id) => ICONS[name][20].find((p) => p.id === id));
    const across = (d) => [...d.matchAll(/(-?[\d.]+) -?[\d.]+(?= [A-Z]|$)/g)].map((m) => +m[1]); // where each stretch of an outline or line ends
    const [left, right, tip, back] = [Math.min(...across(column.d)), Math.max(...across(column.d)), ...[Math.min, Math.max].map((f) => f(...across(chevron.line.d)))];
    return { width: right - left, tip, back, pivot: chevron.pivot[0] };
  });
  return [
    `/* ${HEAD}`,
    " * Shapes for masks, where a stylesheet draws the icon: the notices, the status marks and the disclosure arrow. */",
    ":root {",
    ...list.map(([name, value]) => `  --shape-${name}: ${value};`),
    "  /* The sidebar's closed drawing as a pose of its open one: how narrow its column is, and how far its turned chevron moves. */",
    `  --sidebar-closed-column: ${+(closed.width / open.width).toFixed(4)};`,
    `  --sidebar-closed-chevron: ${n(closed.back - (2 * open.pivot - open.tip))}px;`,
    "}",
  ].join("\n");
}

/** The files as they should be, by their path in the app. */
export async function appFiles() {
  const style = JSON.parse(readFileSync(`${REPO}config/prettier.json`, "utf8"));
  return {
    [DRAWINGS]: await format(drawings(), { ...style, parser: "typescript" }),
    [LARGE]: await format(largeDrawings(), { ...style, parser: "typescript" }),
    [SHAPES]: await format(shapes(), { ...style, parser: "css" }),
  };
}

/** What keeps the app's drawings from being the design's, one line each. */
export async function iconProblems() {
  const bad = [];
  for (const [name, sizes] of [...Object.entries(inApp), ...Object.entries(shapesInApp.icons)]) {
    for (const size of sizes) if (!ICONS[name]?.[size]) bad.push(`icon "${name}": the app takes it at ${size}, and it has no such drawing`);
    if (!icons[name]?.[0]) bad.push(`icon "${name}": in the app, but its entry names no place there`);
  }
  for (const name of shapesInApp.marks) if (!MARKS[name]) bad.push(`mark "${name}": the app takes it, and it is not drawn`);
  if (bad.length) return bad;
  for (const [file, text] of Object.entries(await appFiles()))
    if (!exists(file) || read(file) !== text) bad.push(`${file} is not what the icon set draws: run npm run build:icons`);
  return bad;
}

if (process.argv[1]?.endsWith("/app-icons.mjs"))
  for (const [file, text] of Object.entries(await appFiles())) {
    mkdirSync(dirname(path(file)), { recursive: true });
    writeFileSync(path(file), text);
    console.log(`${file}: ${text.split("\n").length - 1} lines`);
  }
