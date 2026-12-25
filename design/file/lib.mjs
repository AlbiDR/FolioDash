// Turns token-named descriptions into figcraft-cli commands. The only file that knows the tool.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import * as T from "../system/tokens.mjs";
import { ICONS, MARKS, STROKE, PLATE_OPACITY, sizeKey, shown } from "../system/icons.mjs";
import { BRAND } from "../system/brand.mjs";
import { variables as MAP } from "../map/mapping.mjs";
import { motion } from "../app.mjs";

export const commands = [];
let seq = 0;
export const ref = (n) => (typeof n === "number" ? n : { $ref: n });
export const V = (name) => ({ $var: name });
export const add = (command, params, as) => commands.push(as ? { command, params, as } : { command, params });
export const run = (command, params) => { const as = "r" + ++seq; add(command, params, as); return as; };
export const bind = (id, field, variable) => add("variable.bind", { ids: [ref(id)], field, variable });
const need = (table, key, what) => { if (!(key in table)) throw new Error(`unknown ${what} "${key}"`); return table[key]; };
export const hex = (name) => need(T.color, name, "color")[0];

// ---- what a token says about itself: read by people in the panels and by tools through the file ----
const STATUS = { same: "Already in the app.", change: "In the app, with another value today.", new: "Not in the app yet.", merge: "Joins several app values.", remove: "To be removed from the app." };
function about(group, key) {
  const e = MAP[group]?.[key];
  if (!e) return {}; // check.mjs reports it
  if (e.mockupOnly) return { description: e.note, scopes: [] };
  const own = !/Not a token of its own/.test(e.note ?? ""), css = e.app ?? e.propose;
  return {
    description: [STATUS[e.status], e.change, e.app ? "" : e.propose ? `Proposed name: ${e.propose}.` : `Lives in ${e.where}.`, e.note, e.unknown && `Open: ${e.unknown}`].filter(Boolean).join(" "),
    ...(own && css?.startsWith("--") && !css.includes(" ") ? { codeSyntax: { WEB: `var(${css})` } } : {}),
  };
}
const SCOPE = { space: ["GAP"], shape: ["CORNER_RADIUS"], size: ["WIDTH_HEIGHT"], stroke: ["STROKE_FLOAT"] };
const colorScope = (n) => (/^edge\//.test(n) ? ["STROKE_COLOR"] : /^(shadow|light)\//.test(n) ? ["EFFECT_COLOR"] : undefined);
const note = (name, more) => add("variable.update", { variable: name, ...more });

/** Every top-to-bottom fill is a style, named after its top color: "control/hover-top" gives "surface/control-hover". */
const BOTTOM = { "primary/top": "primary/bottom", "hero/top": "color/hero" };
const surface = (top) => "surface/" + top.replace(/[-/]top$/, "").replace("/", "-");
// more than two stops, so a long run of color stays even: [variable, place], and the direction when it is not straight down
const RUN = {
  "hero/top": { stops: ["hero/top", 1, 2, 3, 4, 5, 6, 7, "color/hero"].map((v, i) => [typeof v === "number" ? "hero/step-" + v : v, i / 8]), from: [0.42, 0], to: [0.58, 1] },
  "area/top": { stops: [["area/top", 0], ["area/mid-1", 0.35], ["area/mid-2", 0.7], ["area/bottom", 1]] },
};
const effects = (key) => T.depth[key].map(([kind, x, y, radius, c, spread]) => ({ type: kind === "drop" ? "dropShadow" : "innerShadow", offset: [x, y], radius, ...(spread ? { spread } : {}), color: hex(c) }));
const GLASS = 28; // the one blur, for the floating bars

export function foundations() {
  add("variable.createCollection", { name: "Theme", modes: ["Light", "Dark"] });
  for (const [name, [light, dark]] of Object.entries(T.color)) {
    add("variable.create", { collection: "Theme", name, type: "color", values: { Light: light, Dark: dark } });
    const scopes = colorScope(name);
    note(name, { ...(scopes ? { scopes } : {}), ...about("color", name) });
  }
  // for a layer that only one theme shows, such as the sun and the moon of the Theme switch
  for (const [name, light] of [["shown/light", true], ["shown/dark", false]]) {
    add("variable.create", { collection: "Theme", name, type: "boolean", values: { Light: light, Dark: !light } });
    note(name, { description: "Shows a layer in one theme only. Nothing to build: the app draws the icon of the current theme." });
  }
  add("variable.createCollection", { name: "Size", modes: ["Value"] });
  for (const group of ["space", "shape", "size", "stroke"]) for (const [key, value] of Object.entries(T[group])) {
    const name = group === "stroke" ? "stroke/" + key : key;
    add("variable.create", { collection: "Size", name, type: "number", value });
    note(name, { scopes: SCOPE[group], ...about(group, key) });
  }
  add("variable.createCollection", { name: "Motion", modes: ["Value"] }); // read from the app, so it cannot differ from it
  for (const [name, kind, value, says, css] of motion()) {
    const [x1, y1, x2, y2] = kind === "ease" ? value : [];
    add("variable.create", { collection: "Motion", name, type: kind === "ease" ? "easing" : "number", value: kind === "ease" ? { customBezier: { x1, y1, x2, y2 } } : value });
    note(name, { description: `The app's own value. ${says ?? ""}`.trim(), codeSyntax: { WEB: `var(${css})` } });
  }
  for (const [name, [fontSize, weight]] of Object.entries(T.type)) {
    const t = run("node.create", { type: "text", text: name, props: { fontFamily: "Inter", fontWeight: weight, fontSize, ...(fontSize >= 40 ? { lineHeight: "115%", letterSpacing: "-2%" } : { lineHeight: "130%" }), features: { tnum: true } } });
    add("style.create", { type: "text", name, from: ref(t), description: `${MAP.type?.[name]?.app ?? ""}. ${about("type", name).description ?? ""}`.trim() });
    add("edit.delete", { ids: [ref(t)] });
  }
  for (const [key, layers] of Object.entries(T.depth)) {
    add("style.create", { type: "effect", name: "depth/" + key, value: effects(key), description: about("depth", key).description });
    layers.forEach((l, i) => add("style.bind", { style: "depth/" + key, field: `effects/${i}/color`, variable: l[4] }));
  }
  for (const [key, name, bars] of [["bar", "glass", "The header and sidebar"], ["float", "glass-float", "The phone's bottom bar"]]) {
    add("style.create", { type: "effect", name: "depth/" + name, value: [...effects(key), { type: "backgroundBlur", radius: GLASS }], description: `${bars}: depth/${key} over a 28px blur (--glass-blur). Used with glass/fill.` });
    T.depth[key].forEach((l, i) => add("style.bind", { style: "depth/" + name, field: `effects/${i}/color`, variable: l[4] }));
  }
  for (const top of Object.keys(T.color).filter((n) => /[-/]top$/.test(n))) {
    const last = BOTTOM[top] ?? top.replace(/top$/, "bottom"), { stops = [[top, 0], [last, 1]], from = [0.5, 0], to = [0.5, 1] } = RUN[top] ?? {};
    add("style.create", { type: "paint", name: surface(top), value: [{ type: "linearGradient", stops: stops.map(([v, at]) => [at, hex(v)]), from, to }], description: `Top to bottom: ${top} to ${last}.` });
    stops.forEach(([v], i) => add("style.bind", { style: surface(top), field: `fills/0/stops/${i}/color`, variable: v }));
  }
}

/**
 * Common options: name x y w h | layout "v"|"h" | gap pad (space names) | main cross | grow growH ("fill"|"hug"|"fixed")
 * | fill stroke (color names) strokeWidth | radius (a shape name, or four) | depth (token name) | gradient [top, bottom] | clip
 */
export function frame(parent, o = {}) {
  const props = { clip: o.clip ?? false, fill: o.fill ? V(o.fill) : "none" };
  if (o.fill) need(T.color, o.fill, "color");
  if (o.layout) {
    props.layout = o.layout === "v" ? "vertical" : "horizontal";
    props.sizingH = o.sizingH ?? (o.w === undefined ? "fill" : "fixed");
    props.sizingV = o.sizingV ?? (o.h === undefined ? "hug" : "fixed");
    if (o.main) props.mainAlign = o.main;
    props.crossAlign = o.cross ?? (o.layout === "h" ? "center" : "min");
    if (o.wrap) { props.wrap = true; props.crossGap = 8; } // space/2; this field takes no variable
  } else if (o.sizingH) props.sizingH = o.sizingH;
  const params = { type: "frame", props };
  for (const [k, p] of [["name", "name"], ["x", "x"], ["y", "y"], ["w", "width"], ["h", "height"]]) if (o[k] !== undefined) params[p] = o[k];
  if (parent) params.parent = ref(parent);
  const id = run("node.create", params);
  decorate(id, o);
  return id;
}

export function decorate(id, o) {
  if (o.gap) { add("node.set", { ids: [ref(id)], gap: need(T.space, o.gap, "space") }); bind(id, "gap", o.gap); }
  if (o.pad) {
    const [t, r = t, b = t, l = r] = [].concat(o.pad);
    add("node.set", { ids: [ref(id)], padding: [t, r, b, l].map((s) => need(T.space, s, "space")) });
    ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"].forEach((f, i) => bind(id, f, [t, r, b, l][i]));
  }
  if (Array.isArray(o.radius)) { // one per corner, clockwise from the top left
    add("node.set", { ids: [ref(id)], cornerRadius: o.radius.map((r) => need(T.shape, r, "shape")) });
    ["topLeftRadius", "topRightRadius", "bottomRightRadius", "bottomLeftRadius"].forEach((f, i) => bind(id, f, o.radius[i]));
  } else if (o.radius) { add("node.set", { ids: [ref(id)], cornerRadius: need(T.shape, o.radius, "shape") }); bind(id, "cornerRadius", o.radius); }
  if (o.stroke) { need(T.color, o.stroke, "color"); add("node.set", { ids: [ref(id)], stroke: V(o.stroke), strokeWeight: o.strokeWidth ?? T.stroke.hairline, strokeAlign: "inside" });
    const own = Object.keys(T.stroke).find((k) => T.stroke[k] === (o.strokeWidth ?? T.stroke.hairline));
    if (own) bind(id, "strokeWeight", "stroke/" + own);
  }
  if (o.gradient) {
    const [top, bottom] = o.gradient;
    if (bottom !== (BOTTOM[top] ?? top.replace(/top$/, "bottom"))) throw new Error(`no surface style from ${top} to ${bottom}`);
    add("style.apply", { ids: [ref(id)], style: surface(top), target: "fill" });
  }
  if (o.depth) {
    need(T.depth, o.depth, "depth");
    const frosted = { bar: "glass", float: "glass-float" }[o.depth];
    if (o.blur && (o.blur !== GLASS || !frosted)) throw new Error(`no glass style for a ${o.blur}px blur on depth/${o.depth}`);
    add("style.apply", { ids: [ref(id)], style: "depth/" + (o.blur ? frosted : o.depth) });
  }
}

export function text(parent, chars, style, color, o = {}) {
  need(T.type, style, "text style"); need(T.color, color, "color");
  const params = { type: "text", text: chars, props: { fill: V(color) } };
  if (parent) params.parent = ref(parent);
  if (!chars.trim()) params.name = "Empty label"; // holds the line's height
  for (const [k, p] of [["name", "name"], ["x", "x"], ["y", "y"], ["w", "width"]]) if (o[k] !== undefined) params[p] = o[k];
  const id = run("node.create", params);
  add("style.apply", { ids: [ref(id)], style });
  const set = {};
  if (o.align) set.textAlign = o.align;
  if (o.w !== undefined || o.fill) set.textAutoResize = "height";
  if (o.fill) set.sizingH = "fill";
  if (o.underline) set.textDecoration = "underline";
  // figures are tabular, so columns line up; in names and dates that would set a hyphen as wide as a digit
  set.features = { tnum: !/[a-z]|\d-\d/i.test(chars) };
  if (Object.keys(set).length) add("node.set", { ids: [ref(id)], ...set });
  return id;
}

export function rect(parent, o) {
  const props = { fill: V(o.fill) };
  need(T.color, o.fill, "color");
  if (o.opacity !== undefined) props.opacity = o.opacity;
  if (o.sizingH) props.sizingH = o.sizingH;
  const params = { type: o.ellipse ? "ellipse" : "rectangle", parent: ref(parent), width: o.w, height: o.h, name: "Shape", props };
  for (const k of ["name", "x", "y"]) if (o[k] !== undefined) params[k] = o[k];
  const id = run("node.create", params);
  decorate(id, o);
  return id;
}

export function line(parent, name, d, color, weight, o = {}) {
  need(T.color, color, "color");
  return run("node.create", { type: "vector", parent: ref(parent), name, x: 0, y: 0, path: d, props: { fill: "none", stroke: V(color), strokeWeight: weight, strokeCap: "round", strokeJoin: "round", ...o } });
}

// the names the screens already use, pointed at the set's own
const ALIAS = { panel: "sidebar", download: "import", link: "connection", "chevron-left": "back", info: "notice-info" };
function paint(parent, part, key, color) {
  const at = { type: "vector", parent: ref(parent), name: part.id, x: 0, y: 0, path: part.d };
  need(T.color, color, "color");
  const id = run("node.create", { ...at, props: { fill: V(color), stroke: "none", ...(part.paint === "plate" ? { opacity: PLATE_OPACITY.Light } : part.opacity ? { opacity: part.opacity } : {}) } });
  if (part.rule) add("vector.fillRule", { ids: [ref(id)], rule: part.rule });
  return id;
}
// ---- one master per icon, mark and brand mark; everything else places an instance ----
const MASTER = {}; // "icon/check/20/No" | "mark/status-done" | "brand" -> its component
export const drawings = {}; // name -> set or component, for the pages and the index

/** Draws every master on the current page. Each part is its own layer, so it can move on its own later. */
export function drawMasters() {
  const COLS = 5, CELL = [368, 128];
  let n = 0;
  const cell = (name) => { const at = [(n % COLS) * CELL[0], Math.floor(n / COLS) * CELL[1]]; n++; text(null, name, "caption/regular", "color/muted", { x: at[0], y: at[1], name }); return [at[0], at[1] + 24]; };
  for (const [name, art] of Object.entries(ICONS)) {
    const plated = Object.values(art).some((parts) => parts.some((p) => p.paint === "plate")), ids = [], [x, y] = cell("Icon/" + name);
    let dx = 16;
    const sizes = Object.keys(art).map(Number).sort((a, b) => b - a);
    for (const size of sizes) for (const chosen of plated ? ["No", "Yes"] : ["No"]) {
      const box = frame(null, { name: `Size=${size}` + (plated ? `, Chosen=${chosen}` : ""), w: size, h: size, x: x + dx, y: y + 16 + (sizes[0] - size) / 2 });
      dx += size + 16;
      for (const part of art[size]) if (shown(part, chosen === "Yes")) paint(box, part, size, "color/text");
      add("component.create", { ids: [ref(box)] });
      MASTER[`icon/${name}/${size}/${chosen}`] = box; ids.push(box);
    }
    const s = drawings["Icon/" + name] = run("component.combineVariants", { ids: ids.map(ref) });
    add("node.set", { ids: [ref(s)], name: "Icon/" + name, x, y });
  }
  n = Math.ceil(n / COLS) * COLS;
  for (const [name, m] of Object.entries(MARKS)) {
    const [x, y] = cell("Mark/" + name), box = frame(null, { name: "Mark/" + name, w: 8, h: 8, x, y });
    if (m.hollow) line(box, "Ring", m.d, m.color, m.hollow);
    else run("node.create", { type: "vector", parent: ref(box), name: "Shape", x: 0, y: 0, path: m.d, props: { fill: V(m.color), stroke: "none" } });
    add("component.create", { ids: [ref(box)] });
    MASTER["mark/" + name] = drawings["Mark/" + name] = box;
  }
  const [x, y] = cell("Brand mark");
  const brand = brandArt(null, 36);
  add("node.set", { ids: [ref(brand)], x, y });
  add("component.create", { ids: [ref(brand)] });
  MASTER.brand = drawings["Brand mark"] = brand;
}
function place(parent, key, name) {
  if (!MASTER.brand) drawMasters(); // when only the parts are built in memory (mapping.mjs)
  const i = run("instance.create", { component: ref(need(MASTER, key, "master")), ...(parent ? { parent: ref(parent) } : {}) });
  add("node.set", { ids: [ref(i)], name });
  return i;
}

/** An icon in its own color. `selected` gives the solid drawing: where you are, or the main action. */
export function icon(parent, name, sizeName, color, { selected = false } = {}) {
  const own = ALIAS[name] ?? name, size = sizeKey(need(T.size, sizeName, "size"));
  if (!need(ICONS, own, "icon")[size]) throw new Error(`Icon/${own} has no ${size}px drawing`);
  need(T.color, color, "color");
  const parts = need(ICONS, own, "icon")[size].filter((p) => shown(p, selected));
  const i = place(parent, `icon/${own}/${size}/${selected && parts.some((p) => p.paint === "plate") ? "Yes" : "No"}`, "Icon/" + name);
  if (color === "color/text") return i;
  const layers = run("node.find", { root: ref(i), type: "VECTOR" });
  const tint = (at, paint) => add("node.set", { ids: at, [paint === "stroke" ? "stroke" : "fill"]: V(color) });
  if (parts.every((p) => p.paint === "stroke")) tint({ $ref: layers, field: "ids" }, "stroke");
  else parts.forEach((p, k) => tint([{ $ref: layers, field: "ids/" + k }], p.paint));
  return i;
}

/** Another icon in a control that has one, such as an Icon button: the button and its states stay the library's. */
export function swapIcon(parent, from, to, sizeName) {
  const own = ALIAS[to] ?? to, size = sizeKey(need(T.size, sizeName, "size"));
  need(ICONS, own, "icon");
  const found = { $ref: run("node.find", { root: ref(parent), name: "Icon/" + from, type: "INSTANCE" }), field: "ids" };
  add("instance.swap", { ids: found, component: ref(need(MASTER, `icon/${own}/${size}/No`, "master")) });
  add("node.set", { ids: found, name: "Icon/" + to });
}

/** An 8px status mark: the shape says the kind as well as the color does. */
export const mark = (parent, name) => place(parent, "mark/" + name, "Mark/" + name.replace("status-", "")); // no "status" in the name: screens find the Status instance by it

export const brandMark = (parent) => place(parent, "brand", "Brand mark");

/** The app's icon at the given size: the letters of brand-mark.tsx on the full icon's tile. */
function brandArt(parent, size) {
  const box = frame(parent, { name: "Brand mark", w: size, h: size });
  const k = size / 512;
  const place = (d, f, dx = 0, dy = 0) => d.replace(/([A-Z])([^A-Z]*)/g, (_, c, body) => {
    const v = (body.match(/-?\d*\.?\d+/g) || []).map(Number);
    const out = v.map((x, i) => {
      if (c === "A" && [2, 3, 4].includes(i % 7)) return x;
      if (c === "A" && i % 7 < 2) return +(x * f * k).toFixed(3);
      const j = c === "A" ? (i % 7) - 5 : i % 2;
      return +((x * f + (j ? dy : dx)) * k).toFixed(3);
    });
    return c + out.join(" ") + " ";
  }).trim();
  const layer = (name, d, fill, more = {}) => {
    const id = run("node.create", { type: "vector", parent: ref(box), name, x: 0, y: 0, path: d, props: { stroke: "none", fill: V(fill[0][1]), ...more } });
    if (fill.length > 1) {
      const [from, to] = [fill.from ?? [0.5, 0], fill.to ?? [0.5, 1]];
      add("node.set", { ids: [ref(id)], fills: [{ type: "linearGradient", stops: fill.map(([p, c]) => [p, hex(c)]), from, to }] });
      fill.forEach(([, c], i) => bind(id, `fills/0/stops/${i}/color`, c));
    }
    return id;
  };
  const grad = (stops, from, to) => Object.assign(stops, { from, to });
  layer("Tile", place(BRAND.tile, 1), grad([[0, "brand/tile-1"], [0.5, "brand/tile-2"], [1, "brand/tile-3"]], [0.15, 0], [0.55, 1]));
  const art = (name, d, stops, { from = [0.5, 0], to = [0.5, 1], round } = {}) => {
    const id = run("node.create", { type: "vector", parent: ref(box), name, x: 0, y: 0, path: place(d, 1), props: { stroke: "none", fill: stops[0][1] } });
    add("node.set", { ids: [ref(id)], fills: [{ type: round ? "radialGradient" : "linearGradient", stops, from, to, ...(round ? { width: [from[0], from[1] + to[0] - from[0]] } : {}) }] });
  };
  art("Gaps", BRAND.tile, [[0, BRAND.gaps], [1, BRAND.gaps]]);
  BRAND.panels.forEach(([d, a, b], i) => art("Panel " + (i + 1), d, [[0, a], [1, b]]));
  art("Light", BRAND.tile, BRAND.light, { from: [0.22, 0.04], to: [1.07, 0.04], round: true });
  art("Shade", BRAND.tile, BRAND.shade, { from: [0.5, 0.42], to: [1.28, 0.42], round: true });
  art("Sheen", BRAND.sheen[0], [[0, BRAND.sheen[1]], [1, BRAND.sheen[2]]]);
  const at = (d, lift = 0) => place(d, 0.82, 59.2, 54.608 + lift * 0.82);
  for (const [n, d] of [["F shadow", BRAND.f], ["D shadow", BRAND.d]]) layer(n, at(d, 10), [[0, "brand/shadow"]], { opacity: 0.4 });
  const letter = [[0, "brand/letter-1"], [0.6, "brand/letter-2"], [1, "brand/letter-3"]];
  layer("F", at(BRAND.f), grad([...letter], [0.5, 0], [0.5, 1]));
  layer("D", at(BRAND.d), grad([...letter], [0.5, -0.28], [0.5, 1]));
  layer("Arc", at(BRAND.arc), [[0, "brand/arc-1"], [0.5, "brand/arc-2"], [1, "brand/arc-3"]]);
  return box;
}

export function instance(parent, set, props = {}, o = {}) {
  const i = run("instance.create", { component: ref(set), ...(parent === null ? {} : { parent: ref(parent) }) });
  if (Object.keys(props).length) add("instance.setProperties", { ids: [ref(i)], properties: props });
  if (Object.keys(o).length) add("node.set", { ids: [ref(i)], ...o });
  return i;
}

const waiting = [];
/** A change whose answer nobody needs: it travels with the next exec, because every run reads and writes the whole file. */
export const later = (...list) => waiting.push(...list);
/** Puts a photograph of the app on a page at its own size, locked and named; gives back its height. */
export function picture(on, path, name, x, y, { width, height }) {
  const it = { $ref: "picture" };
  later(on, { command: "command.batch", params: { commands: [{ command: "image.place", params: { path, name, x, y, width, height }, as: "picture" },
    { command: "node.set", params: { ids: [it], locked: true } }] } });
  return height;
}
export function exec(file, asked, { fresh = false, save = true } = {}) {
  const before = waiting.splice(0), list = [...before, ...asked];
  save ||= before.length > 0;
  const script = file + ".commands.json";
  writeFileSync(script, JSON.stringify(list));
  const args = ["run", ...(fresh ? [] : ["--in", file]), script, ...(save ? ["--out", file, ...(fresh ? [] : ["--in-place"])] : [])];
  try {
    return execFileSync("figcraft-cli", args, { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l)).slice(before.length);
  } catch (e) {
    throw new Error(String(e.stderr).slice(0, 900));
  }
}

