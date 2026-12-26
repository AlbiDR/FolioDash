// What every component is registered and dressed with: the list of made parts, and the shared looks.
import { add, ref, run, frame, text, instance, V } from "../file/lib.mjs";
import { control, STATES } from "../system/states.mjs";

export const C = {};
const made = [];
export const columns = {}; // variants per row, for the build to lay each set out as a table
export const each = (list, states = STATES) => list.flatMap((item) => states.map((state) => [item, state]));
export const single = (name, id) => { add("component.create", { ids: [ref(id)] }); made.push(id); C[name] = id; return id; };
export const set = (name, ids, gridColumns = STATES.length, { made: already = false } = {}) => {
  if (!already) ids.forEach((id) => add("component.create", { ids: [ref(id)] }));
  const s = run("component.combineVariants", { ids: ids.map(ref) });
  add("node.set", { ids: [ref(s)], name,  });
  columns[name] = gridColumns;
  made.push(s); C[name] = s; return s;
};
export const placed = () => made;
export const prop = (name, layers, type = "text") => {
  add("component.addProperty", { id: ref(layers[0]), name, type });
  layers.slice(1).forEach((l) => add("component.bindProperty", { layer: ref(l), property: name, field: "characters" }));
};
export const raised = { gradient: ["control/top", "control/bottom"], stroke: "edge/control", strokeWidth: 1, depth: "control" };
export const well = { fill: "well/fill", stroke: "edge/well", strokeWidth: 1, depth: "well" };
/** The box of a tick or a choice: outlined like a field, because it is one. */
export const box = { fill: "field/fill", stroke: "edge/field", strokeWidth: 1, depth: "field" };
export const card = { gradient: ["sheet/top", "sheet/bottom"], stroke: "edge/card", depth: "card", radius: "shape/lg" };
/** Menus and popups: a sheet above the sheets. */
export const floating = { ...card, depth: "float" };
/** The floating bars (header, sidebar, dock): the app's frosted glass, keeping the card edge as their contour. */
export const glass = { fill: "glass/fill", stroke: "edge/card", depth: "bar", radius: "shape/lg", blur: 28 };

/** The one deep card of a screen. It is built of strata: `stratum(card, 0)` holds the name and the figure, 1 to 4 lie under it. */
export const deepCard = (parent, name, o = {}) => frame(parent, { name, layout: "v", gap: "space/0", radius: "shape/lg", stroke: "edge/hero", depth: "hero", gradient: ["hero/top", "color/hero"], clip: true, ...o });
export function stratum(card, n, wide, { pad = "space/0", ...o } = {}) {
  const side = wide ? "space/4" : "space/3";
  const s = frame(card, { name: "Stratum " + n, layout: "v", gap: n ? "space/0" : "space/2", pad: n ? [pad, side] : [side, side, "space/3", side], ...(n ? { fill: "band/" + n } : { main: "spaceBetween" }), ...o });
  if (n) add("node.set", { ids: [ref(s)], stroke: V("band/lit"), strokeTopWeight: 1, strokeRightWeight: 0, strokeBottomWeight: 0, strokeLeftWeight: 0 });
  return s;
}
/** Name, a quiet line under it, then the figure. Returns the three texts, and the block that holds the first two. */
export function deepHead(s, wide, name, meta, figure) {
  const head = frame(s, { name: "Title", layout: "v", gap: wide ? "space/0" : "space/1" });
  // on desktop the name shares a line with the heading of the sheet beside it, whose button is 36 tall
  const title = text(wide ? frame(head, { name: "Heading line", layout: "h", h: 36 }) : head, name, "lead/semibold", "color/on-hero", { name: "Name" });
  const line = text(head, meta, "small/regular", "color/hero-muted", { name: "Meta" });
  return { head, title, line, figure: text(s, figure, wide ? "display-wide/semibold" : "display/semibold", "color/on-hero", { name: "Figure" }) };
}
/** Rows of figures in a stratum. */
export const ledger = (s, wide, rows) => rows.map(([kind, label, amount, percent = " "]) => {
  const i = run("instance.create", { component: ref(C["Stat row"]), parent: ref(s) });
  add("instance.setProperties", { ids: [ref(i)], properties: { Emphasis: kind, Label: label, Amount: amount, Percent: percent } });
  add("node.set", { ids: [ref(i)], sizingH: "fill", height: { Plain: wide ? 52 : 44, Total: wide ? 64 : 56, Change: wide ? 44 : 40, Part: 32, Note: wide ? 44 : 40 }[kind] });
  return i;
});
const BAR = { height: 10, gap: 2, pointed: 15 };
/** One piece of the share bar. In a card every corner is small. Pinned under the tabs, the two lower ends follow the corners of
 * their surface: its 16px less the 8px between them. */
export function barPieces() {
  const PLACES = [["Any", 0, 0], ["Pinned first", 1, 0], ["Pinned last", 0, 1]], corner = (end) => (end ? "shape/sm" : "shape/xs");
  set("Share bar piece", PLACES.flatMap(([place, l, r]) => ["Rest", "Pointed", "Dimmed"].map((state) => {
    const f = frame(null, { name: `Place=${place}, State=${state}`, w: 96, h: state === "Pointed" ? BAR.pointed : BAR.height, fill: "fund/1", radius: [corner(0), corner(0), corner(r), corner(l)] });
    if (state === "Dimmed") add("node.set", { ids: [ref(f)], opacity: 0.35 });
    return f;
  })), 3);
}
/** The one share bar: [name, color, share] for each piece; pointed: the name of the one under the pointer. It is always full, so it stands on the sheet with no trough. */
export function shareBar(parent, name, pieces, width, pointed, pinned) {
  const bar = frame(parent, { name, w: width, h: BAR.height }), last = pieces.length - 1;
  const whole = pieces.reduce((a, [, , share]) => a + share, 0), room = width - BAR.gap * last;
  let x = 0;
  pieces.forEach(([label, color, share], i) => {
    const w = (room * share) / whole;
    instance(bar, C["Share bar piece"], { Place: pinned && i === 0 ? "Pinned first" : pinned && i === last ? "Pinned last" : "Any", State: !pointed ? "Rest" : pointed === label ? "Pointed" : "Dimmed" }, { name: label, x: +x.toFixed(2), y: pointed === label ? (BAR.height - BAR.pointed) / 2 : 0, width: +w.toFixed(2), fill: V(color) });
    x += w + BAR.gap;
  });
  return bar;
}
export const centered = { layout: "h", main: "center" };

export const ITEMS = [["Portfolio", "portfolio"], ["Expenses", "expenses"], ["Activity", "activity"], ["Import", "download"], ["Your data", "link"]];
/** A layer that is there only when asked for: a yes or no property of the part, off unless `on`. */
export const optional = (name, layers, on = false) => {
  add("component.addProperty", { id: ref(layers[0]), name, type: "boolean", default: on });
  layers.slice(1).forEach((l) => add("component.bindProperty", { layer: ref(l), property: name, field: "visible" }));
};
