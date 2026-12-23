// What every component is registered and dressed with: the list of made parts, and the shared looks.
import { add, ref, run, frame, text, V } from "../file/lib.mjs";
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
export const ledger = (s, wide, rows) => rows.forEach(([kind, label, amount, percent = " "]) => {
  const i = run("instance.create", { component: ref(C["Stat row"]), parent: ref(s) });
  add("instance.setProperties", { ids: [ref(i)], properties: { Emphasis: kind, Label: label, Amount: amount, Percent: percent } });
  add("node.set", { ids: [ref(i)], sizingH: "fill", height: { Plain: wide ? 52 : 44, Total: wide ? 64 : 56, Change: wide ? 44 : 40 }[kind] });
});
export const centered = { layout: "h", main: "center" };

export const ITEMS = [["Portfolio", "portfolio"], ["Expenses", "expenses"], ["Activity", "activity"], ["Import", "download"], ["Your data", "link"]];
