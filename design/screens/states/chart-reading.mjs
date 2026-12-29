// A date being read on a chart: the line, the dots, the values beside it and the date on the axis. The same on every
// chart (presentation/charts/inspection in the app).
import { add, ref, V, line, rect, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";

export const MASK = "••••"; // what a hidden figure on an axis shows; amounts add their sign and the euro (D.hide)
const RESET = "Reset chart inspection"; // the button's spoken name

// Inter at 12px, a pixel or two over, so nothing is cut that has room.
const wide = (s) => [...s].reduce((a, c) => a + (/[.,:il]/.test(c) ? 3.4 : /[frtj ]/.test(c) ? 4.6 : c === "•" ? 6.4 : /[mwMW%]/.test(c) ? 10.5 : /[A-Z0-9€+−]/.test(c) ? 8 : 6.9), 1);
const ROW = 20, COUNT = ["One", "Two", "Three"], NTH = ["First", "Second", "Third"], PILL = 40, GAP = 8;

/**
 * r: { x, dots: [[y, color]], checkpoint, rows: [[label, value, color of its key, if it has one]], date, kind, focus, drop }. checkpoint: the height of the one being read. x and y are in the chart's own pixels.
 * drop lowers the pill's lower edge under the chart's, into the space before the next row.
 */
export function drawReading(chart, { w, h, bottom, right }, r) {
  let card;
  line(chart, "Reading line", `M${r.x} 8 L${r.x} ${bottom}`, "color/muted", 1);
  for (const [y, color] of r.dots ?? []) {
    rect(chart, { name: "Reading halo", ellipse: true, fill: color, x: r.x - 8, y: y - 8, w: 16, h: 16, opacity: 0.22 });
    rect(chart, { name: "Reading dot", ellipse: true, fill: color, x: r.x - 4.5, y: y - 4.5, w: 9, h: 9, stroke: "color/surface", strokeWidth: 2 });
  }
  if (r.checkpoint !== undefined) checkpoint(chart, r.x, r.checkpoint, true); // last: a checkpoint sits on the value's line, so that line's dot would cover it
  if (r.rows) {
    const { x, width, height } = valuesAt(r, w);
    card = instance(chart, C["Chart values"], { Rows: COUNT[r.rows.length - 1], ...Object.fromEntries(r.rows.flatMap(([a, b], i) => [[NTH[i] + " label", a], [NTH[i] + " value", b]])) }, { x, y: 4, width, sizingV: "fixed", height });
  }
  const width = Math.ceil(Math.max(128, wide(r.kind) + 18));
  instance(chart, C["Date pill"], { Interaction: r.focus ? "Focus" : "Rest", Date: r.date, Kind: r.kind }, { x: pillAt(r, w, width), y: h + (r.drop ?? 8) - PILL, width });
  return card; // the caller shows the keys of its rows
}
/** A checkpoint's diamond. The one being read is a step larger and outlined in the text color. */
export function checkpoint(chart, x, y, read) {
  const r = read ? 7 : 6, mark = line(chart, read ? "Checkpoint being read" : "Checkpoint", `M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z`, read ? "color/text" : "color/surface", 2);
  add("node.set", { ids: [ref(mark)], fill: V("chart/checkpoint") });
}
/** Always beside the line, on the side with more room and never wider than it: a name that has no room is shortened, a figure never. */
function valuesAt(r, w) {
  const after = r.x < w / 2, room = Math.floor(after ? w - r.x - GAP : r.x - GAP);
  const width = Math.min(room, Math.ceil(Math.max(...r.rows.map(([a, b, key]) => wide(a) + wide(b) + (key ? 22 : 0))) + 8 + 18)); // the gap between them, the pads and the edge
  return { x: Math.round(after ? r.x + GAP : r.x - GAP - width), width, height: 4 + ROW * r.rows.length };
}
const pillAt = (r, w, width) => Math.round(Math.max(0, Math.min(r.x - width / 2, w - width)));

/** The axis labels under the date pill step aside while it is there. */
export const underPill = (r, w, x) => {
  if (!r) return false;
  const width = Math.max(128, wide(r.kind) + 18), left = pillAt(r, w, width);
  return x + 22 > left && x - 22 < left + width;
};

/** So does a label of the value axis that the values card or the date pill would cut in half. y is its middle. */
export const besideReading = (r, { w, h, right }, y) => {
  if (!r) return false;
  const width = Math.max(128, wide(r.kind) + 18), card = r.rows && valuesAt(r, w);
  return (pillAt(r, w, width) + width > right && y + 8 > h + (r.drop ?? 8) - PILL) || (!!card && card.x + card.width > right + 6 && y - 8 < 4 + card.height);
};

/** Beside a chart's name while a date is pinned or lines are picked. One size on every chart: as tall as the picker it can stand next to. */
export const reset = (parent) => instance(parent, C["Icon button"], { Icon: "reset" }, { name: RESET, width: 36, height: 36 });
