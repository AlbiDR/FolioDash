// What every component is registered and dressed with: the list of made parts, and the shared looks.
import { add, ref, run, text } from "../file/lib.mjs";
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
export const card = { fill: "color/surface", stroke: "edge/card", depth: "card", radius: "shape/lg" };
// the floating bars (header, sidebar, dock): the app's frosted glass, keeping the card edge as their contour
export const glass = { ...card, fill: "glass/fill", blur: 28 };
export const centered = { layout: "h", main: "center" };

export const ITEMS = [["Portfolio", "portfolio"], ["Expenses", "expenses"], ["Activity", "activity"], ["Import", "download"], ["Your data", "link"]];
