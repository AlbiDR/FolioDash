// The Portfolio page's sections. Phone and desktop call the same functions; only widths and arrangement differ.
import { add, run, ref, frame, text, rect, line, icon, instance, decorate, V, hex, bind } from "../file/lib.mjs";
import { readFileSync } from "node:fs";
import { C, card, shareBar } from "../parts/components.mjs";
import { dotName, dotWidth } from "../parts/chart-parts.mjs";
import { DOT_KINDS } from "../../src/interfaces/web/presentation/charts/plot/chart-marks.ts"; // read only
import * as D from "../system/data.mjs";
import { space } from "../system/tokens.mjs";
import { monotoneSegments } from "../../src/interfaces/web/presentation/charts/estimate/monotone.ts"; // read only
import { areaShade, LAYER_LIGHT } from "../../src/interfaces/web/presentation/charts/plot/area-shade.ts"; // read only
import { readShape } from "../../src/interfaces/web/presentation/charts/motion/line-shape.ts"; // read only
import { MASK, drawReading, underPill, besideReading, checkpoint, reset } from "./states/chart-reading.mjs";

/** The period of a chart: written out where all seven whole names fit, in letters where not. */
export function range(parent, inner) {
  return instance(parent, C.Range, { Words: inner >= 576 ? "Long" : "Short" }, inner >= 576 ? {} : inner < 400 ? { sizingH: "fill" } : { width: 368 });
}
export const fixes = []; // per-instance colors and widths, applied after the instances exist
const fix = (of, find, set) => fixes.push({ of, find, set });

export const sheet = (parent, name, o) => frame(parent, { name, layout: "v", gap: o.gap ?? "space/3", pad: o.pad, ...card, ...o.box });
const title = (parent, s) => text(parent, s, "lead/semibold", "color/text", { name: "Heading" });
const disclosure = (parent, label) => instance(parent, C["Disclosure row"], { Label: label }, { sizingH: "fill" });
const centered = (parent, name) => frame(parent, { name, layout: "h", main: "center" });

export function notice(parent, layout) { return instance(parent, C.Notice, { Layout: layout }, { sizingH: "fill" }); }
export function intro(parent) { text(parent, "Your funds, what they are worth and how they have moved.", "small/regular", "color/muted", { name: "Intro", fill: true }); }
export function tabs(parent, phone, chosen = "Performance") { instance(phone ? parent : centered(parent, "Tabs"), C["Section tabs"], { Chosen: chosen }, phone ? { sizingH: "fill" } : {}); }

// ---------- charts ----------
const day = (s) => Date.parse(s + "T00:00:00Z") / 864e5;
// the first statement, then one point a month, its last day, as the app plots a range of years
const MONTHLY = [{ date: D.model.dates[0], of: (f) => (f.plotted.values[0] == null ? null : { value: f.plotted.values[0], invested: f.plotted.shownNetInvested[0] }) },
  ...D.model.months.map((m) => ({ date: m.date, kind: D.kindOf(m), of: (f) => {
    const point = m.funds.find((x) => x.isin === f.isin)?.point;
    return !point ? null : point.status === "closed" ? { value: 0, invested: 0 } : { value: point.value, invested: point.netInvested };
  } }))];
const d0 = day(MONTHLY[0].date), d1 = day(D.model.dates.at(-1));
const at = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
/** The stretches of a line without a gap; a point is [x, y], or null where the fund was not held. */
const stretches = (points) => points.reduce((all, p) => { if (p) all.at(-1).push(p); else all.push([]); return all; }, [[]]).filter((run) => run.length > 1);
/** A value: the app's own curve through every point, never beyond the two it joins. */
const curve = (points) => stretches(points).map((run) => `M${at(...run[0])}` + monotoneSegments(run.map(([x, y]) => ({ x, y }))).map(({ c1, c2, to }) => ` C${at(c1.x, c1.y)} ${at(c2.x, c2.y)} ${at(to.x, to.y)}`).join("")).join(" ");
/** Money put in: it holds until the next statement. */
const steps = (points) => stretches(points).map((run) => `M${at(...run[0])}` + run.slice(1).map(([x, y], i) => ` L${at(x, run[i][1])} L${at(x, y)}`).join("")).join(" ");
const AXIS = 36, BASE = 22;
// hairline guides, far lighter than the data; the lowest one is the baseline
const guide = (chart, y, width, base) => line(chart, "Grid", `M0 ${y + 0.5} L${width} ${y + 0.5}`, "color/muted", 1, { opacity: base ? 0.4 : 0.13 });
function axes(chart, w, h, lo, hi, ticks, label, years = ["2023", "2024", "2025", "2026"], reading) {
  const right = w - AXIS, bottom = h - BASE;
  const y = (v) => bottom - ((v - lo) / (hi - lo)) * (bottom - 8);
  const x = (s) => EDGE + ((right - EDGE) * (day(s) - d0)) / (d1 - d0);
  for (const t of ticks) {
    const at = Math.round(y(t));
    guide(chart, at, right + 4, t === ticks[0]);
    text(chart, label(t), "caption/regular", "color/muted", { x: right + 6, y: at - 8, w: AXIS - 6, align: "right" });
  }
  const covered = (at) => underPill(reading && { ...reading, x: x(reading.day) }, w, at);
  for (const year of years) if (!covered(x(year + "-01-01"))) text(chart, "Jan " + year.slice(2), "caption/regular", "color/muted", { x: Math.round(x(year + "-01-01")) - 24, y: bottom + 6, w: 48, align: "center" });
  return { x, y, right, bottom };
}
// The live chart's own geometry (live-chart.py), so every ring, checkpoint and step sits where the app draws it.
const LIVE = JSON.parse(readFileSync(new URL("../data/live-chart.json", import.meta.url), "utf8"));
// The app's backdrop: 45 degree lines clipped to the plot, strongest across the middle.
function hatch(chart, left, right, top, bottom) {
  // Faded on all four sides, as in the app: top and bottom by a gradient on the stroke, the sides in steps of opacity.
  const rise = bottom - top, STEPS = 6, step = Math.min(120, (right - left) * 0.2) / STEPS;
  const stops = [[0, "hatch/none"], [0.33, "hatch/strong"], [0.67, "hatch/strong"], [1, "hatch/none"]];
  for (let n = 0; n <= STEPS; n++) {
    const near = n * step, bands = n === STEPS ? [[left + near, right - near]] : [[left + near, left + near + step], [right - near - step, right - near]];
    // Two marks of no length keep the piece as high as the plot, so its gradient runs over the whole of it.
    let d = `M${left} ${top} L${left} ${top} M${left} ${bottom} L${left} ${bottom} `;
    for (let x = left - rise; x < right; x += 12) for (const [start, end] of bands) {
      const from = Math.max(x, start), to = Math.min(x + rise, end);
      if (to > from) d += `M${from.toFixed(1)} ${(bottom - from + x).toFixed(1)} L${to.toFixed(1)} ${(bottom - to + x).toFixed(1)} `;
    }
    const lines = line(chart, "Hatch", d.trim(), "hatch/strong", 1);
    add("node.set", { ids: [ref(lines)], opacity: +Math.min(1, (n + 0.5) / STEPS).toFixed(2), strokes: [{ type: "linearGradient", stops: stops.map(([, v]) => hex(v)), from: [0.5, 0], to: [0.5, 1] }], strokeWeight: 1 });
    stops.forEach(([, v], k) => bind(lines, `strokes/0/stops/${k}/color`, v));
  }
}
/** The color under a value line, with the app's own code: a picture in grays lets the fill through where it is light. */
function shading(chart, pieces, bottom) {
  const areas = pieces.map((value) => {
    const at = value.match(/-?[\d.]+(?= )/g), ends = [at[0], value.trim().split(/[ A-Z]/).at(-2)];
    return `${value.trim()}L${ends[1]},${bottom}L${ends[0]},${bottom}Z`;
  });
  const shade = areaShade(areas, readShape(areas), bottom), w = Math.ceil(shade.end), h = bottom;
  const group = frame(chart, { name: "Area", x: 0, y: 0, w, h, clip: true });
  const picture = frame(group, { name: "Shade", x: 0, y: 0, w, h, clip: true });
  shade.layers.forEach((d, i) => {
    const level = Math.round(LAYER_LIGHT[i] * 255).toString(16).padStart(2, "0");
    add("node.set", { ids: [ref(line(picture, "Layer", d, "color/accent", 0))], stroke: "none", fill: `#${level.repeat(3)}` });
  });
  add("node.set", { ids: [ref(picture)], isMask: true, maskType: "luminance" });
  // The fill is in one piece from end to end, so its sideways fade is one as well; a break in the line stays open in it.
  const fill = line(group, "Fill", shade.fills.join(""), "color/accent", 0);
  // The app's fade in three colors a side: nothing, two thirds of it a little over a third of the way, all of it.
  const near = [[0, "area/end"], [0.36 * shade.side, "area/side"], [shade.side, "area/line"]];
  const stops = [...near, ...near.map(([place, color]) => [1 - place, color]).reverse()];
  add("node.set", { ids: [ref(fill)], stroke: "none", fills: [{ type: "linearGradient", stops: stops.map(([place, color]) => [place, hex(color)]), from: [0, 0.5], to: [1, 0.5] }] });
  stops.forEach(([, color], k) => bind(fill, `fills/0/stops/${k}/color`, color));
}
/** The lines across a chart run this far past both ends of its line, as in the app. */
const EDGE = 4;
/**
 * The last day of every month on a line, where the line passes it, and whether a statement was made on that day. The names
 * under the axis stand on the first of their month, which gives every place its date. None where the line has a gap, or
 * runs along zero because nothing is held.
 */
function monthEnds(live) {
  const first = (label) => { const [month, year] = label.split(" "); return Date.UTC(2000 + +year, MONTHS.indexOf(month), 1) / 864e5; };
  const [[x0, name0], [x1, name1]] = [live.xlabels[0], live.xlabels.at(-1)], from = first(name0), perDay = (x1 - x0) / (first(name1) - from);
  const zero = live.ticks.find(([, label]) => label === "0")?.[0], days = new Set(D.model.dates.map(day)), found = [];
  for (const piece of [].concat(live.value)) {
    const line = [...piece.matchAll(/(-?[\d.]+),(-?[\d.]+)(?=[A-Z]|$)/g)].map(([, x, y]) => [+x, +y]), [left] = line[0], [right] = line.at(-1);
    const start = new Date((from + (left - x0) / perDay) * 864e5);
    for (let month = start.getUTCMonth() + 1; ; month++) {
      const end = Date.UTC(start.getUTCFullYear(), month, 0) / 864e5, x = x0 + (end - from) * perDay;
      if (x >= right - 0.5) break;
      const at = line.findIndex(([place]) => place >= x);
      if (at < 1) continue;
      const [[xa, ya], [xb, yb]] = [line[at - 1], line[at]], y = xa === xb ? yb : ya + ((yb - ya) * (x - xa)) / (xb - xa);
      if (zero === undefined || Math.abs(y - zero) > 0.1) found.push([x, y, days.has(end) ? "statement" : "estimate"]);
    }
  }
  return found;
}
/** hidden masks the axis; reading is a date being read, in the live chart's own units (data/chart-readings.json). */
export function performanceChart(parent, w, h, live, { reading, hidden = false } = {}) {
  const chart = frame(parent, { name: "Performance chart", w, h });
  const right = w - AXIS, bottom = h - BASE, baseline = live.ticks[0][0];
  const X = (v) => EDGE + ((v - live.left) * (right - EDGE)) / (live.right - live.left);
  const Y = (v) => 8 + ((v - 12) * (bottom - 8)) / (baseline - 12);
  // Rescales every x,y pair of a path without touching its commands.
  const fit = (d) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${X(+x).toFixed(1)} ${Y(+y).toFixed(1)}`);
  hatch(chart, 0, right + EDGE, 8, bottom);
  const read = reading && { ...reading, x: +X(reading.x).toFixed(1), dots: reading.dots.map(([y, color]) => [+Y(y).toFixed(1), color]) };
  const isRead = ([x]) => reading && Math.abs(x - reading.x) < 0.5, marked = live.diamonds.find(isRead);
  if (marked) read.checkpoint = +Y(marked[1]).toFixed(1);
  for (const [at, label] of live.ticks) {
    const y = Math.round(Y(at));
    guide(chart, y, right + 4, at === baseline);
    if (!besideReading(read, { w, h, right }, y)) text(chart, hidden ? MASK : label, "caption/regular", "color/muted", { x: right + 6, y: y - 8, w: AXIS - 6, align: "right" });
  }
  for (const [at, label] of live.xlabels) if (!underPill(read, w, X(at))) text(chart, label, "caption/regular", "color/muted", { x: Math.round(X(at)) - 24, y: bottom + 6, w: 48, align: "center" });
  const pieces = [].concat(live.value).map(fit); // one line, or several when the figure is missing in between
  shading(chart, pieces, bottom);
  if (live.invested) line(chart, "Net invested", fit(live.invested), "color/muted", 1.5, { dashes: [5, 3] });
  for (const value of pieces) line(chart, live.name ?? "Portfolio value", value, "color/accent", 2);
  const dot = (name, x, y, r, fill, stroke, weight) => rect(chart, { name, ellipse: true, fill, x: X(x) - r, y: Y(y) - r, w: 2 * r, h: 2 * r, stroke, strokeWidth: weight });
  const mark = (kind, x, y) => {
    const size = dotWidth(right, kind);
    instance(chart, C["Chart dot"], { Value: dotName(kind) }, { x: X(x) - size / 2, y: Y(y) - size / 2, width: size, height: size });
  };
  // By Month a point is the last day of each month and nothing else. A drawing by hand names its own points.
  const points = live.points ?? monthEnds(live);
  for (const kind of DOT_KINDS) for (const [x, y, its] of points) if (its === kind) mark(kind, x, y);
  dot("Latest value", ...live.rings.at(-1).slice(0, 2), 4.5, "color/accent", "color/surface", 2);
  if (live.invested) dot("First net invested", ...live.invested.match(/-?[\d.]+/g).slice(0, 2).map(Number), 4.5, "color/muted", "color/surface", 2);
  if (live.invested) dot("Latest net invested", ...live.investedEnd, 4.5, "color/muted", "color/surface", 2);
  dot("First value", ...live.rings[0].slice(0, 2), 4.5, "color/accent", "color/surface", 2); // a line begins with the solid dot it ends with, over that of net invested
  for (const [x, y] of live.diamonds) if (!isRead([x])) checkpoint(chart, X(x), Y(y));
  if (read) drawReading(chart, { w, h, bottom, right }, read);
}
const WHOLE = [0, 40000, [0, 10000, 20000, 30000, 40000]]; // the axis of all the funds: its ends and its steps
/** picked: the names of the funds compared, which the axis fits. read: the month they are read at, as its place in MONTHLY from the end. */
function fundChart(parent, w, h, { picked = [], scale = WHOLE, read, hidden } = {}) {
  const chart = frame(parent, { name: "Fund chart", w, h });
  const at = MONTHLY.at(-1 - (read ?? 0)), [year, month, date] = at.date.split("-");
  const reading = read === undefined ? undefined : { day: at.date, date: `${+date} ${MONTHS[month - 1]} ${year}`, kind: at.kind };
  hatch(chart, 0, w - AXIS + EDGE, 8, h - BASE);
  const [low, high, ticks] = scale; // with funds picked, the axis fits them, so the state that picks them gives the app's own
  const { x, y } = axes(chart, w, h, low, high, ticks, (v) => (hidden ? MASK : v ? v / 1000 + "k" : "0"), undefined, reading);
  // while a fund is sold both its lines run along zero, until it is bought again (the app's `plotted`); no line goes under it
  const points = (f, what) => MONTHLY.map((m) => { const point = m.of(f); return point && [x(m.date), y(Math.max(0, point[what]) / 100)]; });
  // as in the app, what was put in lies under what it is worth, and while funds are picked the others are not drawn
  const drawn = (f) => picked.length === 0 || picked.includes(f.name), funds = D.model.funds.filter(drawn);
  for (const f of funds) line(chart, f.name + " net invested", steps(points(f, "invested")), D.fundColor(f), 1, { dashes: [1, 3] });
  for (const f of funds) line(chart, f.name, curve(points(f, "value")), D.fundColor(f), picked.length ? 2.5 : 1.25);
  const end = (f, name, at, top) => rect(chart, { name: f.name + name, ellipse: true, fill: D.fundColor(f), x: at - 3.5, y: top - 3.5, w: 7, h: 7, stroke: "color/surface", strokeWidth: 1.5 });
  for (const f of funds) end(f, " first", ...points(f, "value").find((point) => point !== null));
  for (const f of D.held.filter(drawn)) end(f, " latest", x(D.model.dates.at(-1)), y(f.latest.value / 100));
  if (!reading) return;
  const shown = picked.length ? funds : [];
  const rows = shown.map((f) => [f.name, hidden ? D.hide() : D.eur(at.of(f).value), D.fundColor(f)]);
  const values = drawReading(chart, { w, h, bottom: h - BASE, right: w - AXIS }, { ...reading, x: +x(reading.day).toFixed(1), dots: shown.map((f) => [+y(at.of(f).value / 100).toFixed(1), D.fundColor(f)]), rows });
  ["First", "Second", "Third"].slice(0, rows.length).forEach((nth, at) => fix(values, { name: nth + " key" }, { visible: true, stroke: V(rows[at][2]) }));
}
// A column of the change chart, as the app draws it (plot/bar-shape.ts): GAP clear of the zero line on both sides, flat there
// with corners eased by FOOT, squircled at the value end.
// The tip is exactly the value; only the corners are eased, over half the width, or half the height on a tiny bar.
// K is the handle length of a superellipse-like corner (a circle would be 0.552).
const K = 0.72, GAP = 2, FOOT = 1, LEAST = 1.5;
function column(chart, name, x, zero, width, value, up, color, opacity) {
  const size = Math.max(value, GAP + LEAST), a = width / 2, b = Math.min(a, (size - GAP) / 2), c = Math.min(FOOT, b), tip = zero + (up ? -size : size), s = up ? 1 : -1, n = (v) => +v.toFixed(3);
  const foot = zero - s * GAP, ankle = foot - s * c, shoulder = tip + s * b, bend = shoulder - s * b * K;
  const d = `M${n(x + c)} ${n(foot)} Q${n(x)} ${n(foot)} ${n(x)} ${n(ankle)} L${n(x)} ${n(shoulder)} C${n(x)} ${n(bend)} ${n(x + a - a * K)} ${n(tip)} ${n(x + a)} ${n(tip)} `
    + `C${n(x + a + a * K)} ${n(tip)} ${n(x + width)} ${n(bend)} ${n(x + width)} ${n(shoulder)} L${n(x + width)} ${n(ankle)} Q${n(x + width)} ${n(foot)} ${n(x + width - c)} ${n(foot)} Z`;
  run("node.create", { type: "vector", parent: ref(chart), name, x: 0, y: 0, path: d, props: { fill: V(color), stroke: "none", opacity } });
}
/** chosen: the month tapped on, by its period; it keeps its strength, the others step back, and the reading names it. */
function changeChart(parent, w, h, { chosen, reading, hidden } = {}) {
  const chart = frame(parent, { name: "Monthly change chart", w, h });
  const right = w - AXIS, top = 300000, low = -250000, unit = (h - BASE - 8) / (top - low), zero = 8 + top * unit;
  // The month still running stands apart: the same clear space on both sides of its dashed line, wider than the space
  // between past months. The past months give up the room, so the chart keeps its width.
  const last = D.model.months.length - 1, FILL = 0.65, air = space["space/1"], apart = 2 * air + 1;
  const step = (right - 2 - apart) / (last - 1 + 2 * FILL), width = step * FILL;
  const now = (last - 1) * step + width + apart; // the current month's left edge
  const read = reading && { ...reading, x: +(D.model.months.findIndex((m) => m.period === chosen) * step + width / 2).toFixed(1) };
  for (const [v, label] of [[top, "+3k"], [0, "0"], [low, "−2,5k"]]) {
    guide(chart, Math.round(zero - v * unit), right, v === 0);
    if (!besideReading(read, { w, h, right }, zero - v * unit)) text(chart, hidden ? MASK : label, "caption/regular", "color/muted", { x: right + 2, y: zero - v * unit - 8, w: AXIS - 2, align: "right" });
  }
  D.model.months.forEach((m, i) => {
    if (m.monthlyGain == null) return;
    const size = Math.abs(m.monthlyGain) * unit, up = m.monthlyGain >= 0;
    column(chart, m.period.slice(0, 7), i === last ? now : i * step, zero, width, size, up, up ? "color/gain" : "color/loss", chosen ? (m.period === chosen ? 1 : 0.45) : i === last ? 1 : 0.7);
  });
  // the app's dashed line before the current month
  const divider = (now - air - 0.5).toFixed(2);
  line(chart, "Current month", `M${divider} 8 L${divider} ${h - BASE}`, "color/muted", 1, { dashes: [3, 3] });
  for (const [year, label] of [["2022", "Jan 22"], ["2024", "Jan 24"], ["2026", "Jan 26"]]) { // every year would touch; every other keeps the steps even
    const i = D.model.months.findIndex((m) => m.period.startsWith(year));
    if (!underPill(read, w, Math.max(i * step, 24))) text(chart, label, "caption/regular", "color/muted", { x: Math.max(i * step - 24, 0), y: h - BASE + 6, w: 48, align: "center" });
  }
  if (read) drawReading(chart, { w, h, bottom: h - BASE, right }, read);
}

// ---------- sections ----------
export const KEY_DASHES = [3, 5]; // the key's round ends lengthen every dash, so with the chart line's own 5 and 3 it looked solid
/** What the period gained, under the range. The drawings show All, whose gain is the total gain. */
export function periodGain(parent, amount) {
  const row = frame(parent, { name: "Period gain", layout: "h", main: "spaceBetween", cross: "center", sizingH: "fill" });
  text(row, "Total gain", "small/regular", "color/muted");
  text(row, amount, "small/semibold", amount.startsWith("+") ? "color/gain" : "color/loss", { name: "Amount" });
}
export function performance(parent, { width, pad, chartHeight, box, menu = false }) {
  const s = sheet(parent, "Performance", { pad, box });
  const inner = width - (pad === "space/4" ? 50 : 34); // the sheet’s 1px edge takes room too
  const head = frame(s, { name: "Head", layout: "h", main: "spaceBetween", cross: "center" });
  title(head, "Performance");
  instance(head, C["Step picker"], { Open: menu ? "Yes" : "No", Interaction: "Rest", Label: "Monthly" });
  const figures = frame(s, { name: "Figures", layout: "h", gap: "space/0" });
  instance(figures, C["Series figure"], { Series: "Portfolio value", Amount: D.eur(D.latest.value) });
  const net = instance(figures, C["Series figure"], { Series: "Net invested", Amount: D.eur(D.latest.invested) });
  fix(net, { name: "Key line" }, { stroke: V("color/muted"), dashes: KEY_DASHES });
  fix(net, { name: "Amount" }, { fill: V("color/muted") });
  range(s, inner);
  periodGain(s, D.eur(D.latest.value - D.latest.invested, true));
  performanceChart(s, inner, chartHeight, LIVE[pad === "space/3" ? "phone" : "desktop"][0]);
  disclosure(s, "Chart details");
  if (menu) { // open: 6px under its 36px button, right edges aligned, over the card
    const m = instance(s, C["Step menu"], { Value: "Monthly" }), edge = (width - inner) / 2;
    add("node.set", { ids: [ref(m)], absolute: true, x: width - edge - 168, y: edge + 36 + 6 });
  }
  return s;
}

/** The held funds by their share, or the funds given. pointed: the fund under the pointer, whose piece stands out while the others step back. */
export const fundShares = (parent, inner, pointed, funds = D.held, pinned = false) => shareBar(parent, "Share bar", funds.map((f) => [f.name, D.fundColor(f), f.latest.value]), inner, pointed, pinned);

/** One fund's card, from the demo's own figures. fullName: the bank's name, when it differs from the one shown. lines: the page's own, which open it: what changed, its amount and percentage, and the money that moved. */
export function fundCard(parent, f, { width, fullName, state = "Rest", hidden = false, lines, ...props }) {
  const l = f.latest, shut = f.status === "closed", money = (cents, sign) => (hidden ? D.hide(sign ? cents : 0) : D.eur(cents, sign));
  const i = instance(parent, C["Fund card"], { Result: l.gain >= 0 ? "Gain" : "Loss", Form: lines ? "Open" : "Closed up", Interaction: state, Name: f.name, ISIN: (shut ? "Closed · " : "") + f.isin, Value: money(l.value),
    Return: D.pct(l.gainPercent), Gain: money(l.gain, true), "Net invested": money(shut ? l.totalInvested : l.netInvested), Share: shut ? "-" : D.pct(l.share, false), ...(fullName ? { "Has full name": true, "Full name": fullName } : {}), ...props }, { width });
  if (shut) { fix(i, { name: "Swatch" }, { visible: false }); fix(i, { type: "TEXT", text: "Net invested" }, { characters: "Total invested" }); }
  else fix(i, { name: "Swatch" }, { fill: V(D.fundColor(f)) });
  if (lines) {
    const tone = V(lines.cents === null ? "color/muted" : lines.cents < 0 ? "color/loss" : "color/gain");
    add("instance.setProperties", { ids: [ref(i)], properties: { "Change name": lines.words, Change: lines.cents === null ? "-" : money(lines.cents, true), "Change percent": lines.percent === null ? "-" : D.pct(lines.percent),
      "Money name": lines.money < 0 ? "You received" : "You paid", Money: money(Math.abs(lines.money)) } });
    if (D.pct(l.gainPercent).length > 7) for (const name of ["Change percent", "Return", "No percentage"]) fix(i, { name, type: "TEXT" }, { width: 72 }); // a longer percentage widens its column in this card
    for (const name of ["Change value", "Change percent"]) fix(i, { name, type: "TEXT" }, { fill: tone });
    if (lines.money !== 0) fix(i, { name: "Money value", type: "TEXT" }, { fill: V("color/text") }); // nothing moved is said quietly
  }
  if (l.share === 1) fix(i, { name: "Share", type: "FRAME" }, { width: 80 }); // 100,00% is the one share with three digits before the comma
  if (hidden) {
    quiet(i, "Value"); // every layer with Value in its name
    fix(i, { name: "Share value", type: "TEXT" }, { fill: V("color/text") }); // a share is no amount, so it stays as it is
  }
  return i;
}

/**
 * The one Holdings card, on Portfolio and in a month. title and count: what it says of the funds. tools: what stands before Sort. notes: what a tool says, above
 * the search. lines(fund): the page's own lines, which open its cards. foot: the row that ends it. held: the funds the share bar sums. sort: the order, when not the default one. picking: a press picks a fund and leads nowhere else.
 */
export function holdings(parent, { width, pad, columns, box, title: words = "Holdings", count = `${D.held.length} held · ${D.model.funds.length - D.held.length} closed`, funds = D.fundsInOrder, tools, notes, lines, picking = false, foot = ["Reports"], held = D.held, sort: sorted }) {
  const s = sheet(parent, "Holdings", { pad, box });
  const inner = width - (pad === "space/4" ? 50 : 34); // the sheet’s 1px edge takes room too
  const head = frame(s, { name: "Head", layout: "v", gap: "space/0" }); // the count has a row of its own, so a long one never pushes the tools
  const top = frame(head, { name: "Heading and tools", layout: "h", main: "spaceBetween", cross: "min" });
  title(frame(top, { name: "Heading line", layout: "h", h: 36, sizingH: "hug" }), words); // as tall as the button it shares a line with
  text(head, count, "small/regular", "color/muted", { fill: true });
  const controls = frame(top, { name: "Tools", layout: "h", gap: "space/2", sizingH: "hug" });
  tools?.(controls);
  const sort = instance(controls, C["Sort control"], { Value: sorted ? (columns === 1 ? "€" : sorted) : "Default" });
  if (columns === 1 && !sorted) fix(sort, { name: "Value", type: "TEXT" }, { visible: false }); // its short length says nothing before an order is chosen
  notes?.(s);
  const find = frame(s, { name: "Find", layout: "v", gap: "space/2" });
  text(find, "Find a fund", "small/semibold", "color/text");
  const line_ = frame(find, { name: "Search line", layout: "h", gap: "space/3" });
  instance(line_, C["Search field"], { Placeholder: "Name or ISIN" }, { sizingH: "fill" });
  instance(line_, C.Link, { Kind: "Action", Interaction: "Disabled", Label: "Clear search" }); // nothing to clear yet
  fundShares(s, inner, undefined, held); // right above the funds it sums up
  const gap = space["space/2-5"], width1 = (inner - (columns - 1) * gap) / columns;
  const grid = frame(s, { name: "Fund grid", layout: "v", gap: "space/2-5" });
  for (let r = 0; r < funds.length; r += columns) {
    const row = frame(grid, { name: "Fund row", layout: "h", gap: "space/2-5", cross: "min" });
    for (const f of funds.slice(r, r + columns)) {
      const i = fundCard(row, f, { width: width1, lines: lines?.(f) });
      if (picking) fix(i, { name: "Icon/chevron" }, { opacity: 0 }); // it leads to the fund's page, where no press goes meanwhile
    }
  }
  if (foot) instance(s, C["Disclosure row"], { Label: foot[0], ...(foot[1] ? { Chevron: foot[1] } : {}) }, { sizingH: "fill" });
  return s;
}

/** The masked figures of an instance go quiet, as everywhere off the deep card. */
export const quiet = (of, ...names) => names.forEach((name) => fix(of, { name, type: "TEXT" }, { fill: V("color/muted") }));
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** period: a month chosen by tapping its bar ("2025-10-01"), the latest when left out. byFund false: its rows do not add up, so none show. */
export function monthlyChange(parent, { width, pad, box, period, byFund = true, hidden = false }) {
  const s = sheet(parent, "Month on month gain", { pad, box });
  const inner = width - (pad === "space/4" ? 50 : 34); // the sheet’s 1px edge takes room too
  title(s, "Month on month gain");
  const month = period ? D.model.months.find((m) => m.period === period) : D.model.months.at(-1);
  const named = `${LONG[+month.period.slice(5, 7) - 1]} ${month.period.slice(0, 4)}`;
  const tone = month.monthlyGain < 0 ? "color/loss" : "color/gain";
  const amount = (cents) => (hidden ? D.hide(cents) : D.eur(cents, true));
  const top = frame(s, { name: "Headline", layout: "h", gap: "space/2", main: "spaceBetween", cross: "min" });
  const head = frame(top, { name: "Month", layout: "v", gap: "space/1" });
  const report = frame(head, { name: "Opens its report", layout: "h", gap: "space/1", sizingH: "hug", cross: "center" }); // the month's name leads to its report
  text(report, period ? named : "Month so far", "small/regular", "color/muted");
  icon(report, "chevron", "size/icon-small", "color/muted");
  const fig = frame(head, { name: "Figures", layout: "h", gap: "space/2", cross: "baseline" });
  text(fig, amount(month.monthlyGain), "figure/semibold", hidden ? "color/muted" : tone);
  text(fig, D.pct(month.monthlyGainPercent), "body/semibold", tone);
  if (period) reset(top);
  if (byFund) {
    text(s, "By fund", "caption/regular", "color/muted");
    const side = Math.floor((inner - 4 - 8) / 2);
    for (const { isin, name, gain, percent, size } of D.moves(month)) {
      const i = instance(s, C["Mover row"], { Result: gain < 0 ? "Loss" : "Gain", Opens: isin === null ? "Report" : "Fund", Name: name, Amount: amount(gain), ...(isin === null ? {} : { Percent: percent === null ? " " : D.pct(percent) }) }, { sizingH: "fill" });
      fix(i, { name: "Loss side" }, { width: side });
      fix(i, { name: "Gain side" }, { width: side });
      fix(i, { name: "Fill" }, { width: Math.round(side * size) });
      if (hidden) quiet(i, "Amount");
    }
  }
  const [y, m, d] = month.date.split("-");
  changeChart(s, inner, 150, { hidden, ...(period ? { chosen: period, reading: { date: `${d} ${LONG[m - 1].slice(0, 3)} ${y}`, kind: D.kindOf(month), rows: [["Gain", amount(month.monthlyGain)]] } } : {}) });
  disclosure(s, "Chart details");
}

export function fundValues(parent, { width, pad, columns, chartHeight, box, picked = [], scale, read, hidden = false }) {
  const s = sheet(parent, "Value of each fund", { pad, box });
  const inner = width - (pad === "space/4" ? 50 : 34); // the sheet’s 1px edge takes room too
  if (picked.length) { const head = frame(s, { name: "Head", layout: "h", main: "spaceBetween" }); title(head, "Value of each fund"); reset(head); }
  else title(s, "Value of each fund");
  const column = (inner - (columns - 1) * 16) / columns, narrow = column < 122; // too narrow for the longest names
  for (let r = 0; r < D.held.length; r += columns) {
    const row = frame(s, { name: "Legend row", layout: "h", gap: "space/3", cross: "min" });
    for (const f of D.held.slice(r, r + columns)) {
      const i = instance(row, C["Fund legend"], { Name: f.name, Invested: hidden ? D.hide() : D.eur(f.latest.netInvested), Value: hidden ? D.hide() : D.eur(f.latest.value) }, { ...(picked.length && !picked.includes(f.name) ? { opacity: 0.4 } : {}), width: column });
      if (narrow) fix(i, { name: "Name", type: "TEXT" }, { textAutoResize: "none", height: 36 }); // a long name takes two lines, and the figures beside it stay in line
      if (hidden) quiet(i, "Value");
      for (const key of ["Invested key", "Value key"]) fix(i, { name: key }, { stroke: V(D.fundColor(f)) });
    }
  }
  fundChart(s, inner, chartHeight, { picked, scale, read, hidden });
  disclosure(s, "Compare funds");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const tone = (p) => (p == null ? "empty" : `${p < 0 ? "loss" : "gain"}-${Math.abs(p) >= 0.03 ? 4 : Math.abs(p) >= 0.015 ? 3 : Math.abs(p) >= 0.005 ? 2 : 1}`);
/** years: which year blocks to draw, all by default. */
export function monthlyReturns(parent, { width, pad, columns, years: only }) {
  const s = sheet(parent, "Monthly returns", { pad });
  const inner = width - (pad === "space/4" ? 50 : 34); // the sheet’s 1px edge takes room too
  title(s, "Monthly returns");
  const cell = (inner - (columns - 1) * 4) / columns;
  const all = [...D.model.yearTotals].reverse(), years = only ?? all;
  years.forEach((year) => {
    const index = all.findIndex((y) => y.year === year.year);
    const block = frame(s, { name: String(year.year), layout: "v", gap: "space/2" });
    const head = frame(block, { name: "Year", layout: "h", main: "spaceBetween" });
    text(head, index === 0 ? "Year to date" : String(year.year), "small/semibold", "color/text");
    text(head, D.pct(year.percent), "small/semibold", year.percent < 0 ? "color/loss" : "color/gain");
    const returnOf = (i) => D.model.months.find((x) => x.period.startsWith(`${year.year}-${String(i + 1).padStart(2, "0")}`))?.monthlyGainPercent ?? null;
    for (let r = 0; r < 12; r += columns) {
      const shown = Array.from({ length: columns }, (_, k) => r + k).filter((i) => i < (year.until ?? 12)), halfOf = (i) => shown.filter((o) => (o < 6) === (i < 6));
      const cells = shown.filter((i) => halfOf(i).some((o) => returnOf(o) !== null)); // half a year without a return is left out
      if (!cells.length) continue;
      const row = frame(block, { name: "Months", layout: "h", gap: "space/1", cross: "min" });
      cells.forEach((month) => {
        const p = returnOf(month), now = index === 0 && month === 11; // the month in progress is named like the others: only a thin line marks it
        instance(row, C["Month cell"], { Tone: tone(p) + (now ? "-open" : ""), Month: inner < 640 ? MONTHS[month] : LONG[month], Change: p == null ? "-" : D.pct(p) }, { width: cell, sizingV: "fixed", height: 44 });
      });
    }
  });
  // Four losses, zero, four gains: nine equal pills. Zero is an empty pill with an edge that shows at this size. A label stands under the
  // edge between two steps, and 0 under the middle of its own pill.
  const piece = (inner - 8 * 4) / 9, key = frame(s, { name: "Scale", sizingH: "fill", w: inner, h: 28 }), left = (i) => i * (piece + 4);
  ["loss-4", "loss-3", "loss-2", "loss-1", "zero", "gain-1", "gain-2", "gain-3", "gain-4"].forEach((t, i) => rect(key, { name: t, ...(t === "zero" ? { fill: "color/surface-2", stroke: "edge/control" } : { fill: "heat/" + t }), x: +left(i).toFixed(2), y: 0, w: +piece.toFixed(2), h: 8, radius: "shape/sm" }));
  const labels = [["−3%", left(1) - 2], ["−1,5%", left(2) - 2], ["−0,5%", left(3) - 2], ["0", left(4) + piece / 2], ["+0,5%", left(6) - 2], ["+1,5%", left(7) - 2], ["+3%", left(8) - 2]];
  for (const [label, x] of labels) if (inner >= 400 || !label.includes("1,5")) text(key, label, "caption/regular", "color/muted", { x: Math.round(x) - 24, y: 12, w: 48, align: "center" }); // a phone has room for every other one
  disclosure(s, "How it’s measured");
}

export function about(parent, { pad }) {
  const s = sheet(parent, "About this data", { pad, gap: "space/2-5" });
  title(s, "About this data");
  text(s, "248 statements over 60 months since 15 January 2022 · 10 funds ever held", "small/regular", "color/muted", { fill: true });
  for (const l of ["Activity", "Reports", "Checkpoints", "Definitions"]) disclosure(s, l);
}

// One choice among the demos: the segment's own states, at touch size, with a label that may take two lines.
export function demoChoice(parent, label, { chosen, state = "Rest", ...box }) {
  const i = instance(parent, C.Segment, { State: chosen ? "Selected" : "Idle", Size: "Tab", Interaction: state, Label: label }, { height: 44, padding: [0, 4, 0, 4], ...box });
  fix(i, { name: "Label" }, { textAutoResize: "height", sizingH: "fill", textAlign: "center", wrapStyle: "balance" });
  return i;
}

// A wide screen holds the seven in one line, each as wide as its words plus an equal share of what is left.
const DEMO_WIDTHS = [242, 84, 111, 192, 168, 182, 142];  // 1121: the 1153 column less the well's padding and six gaps

/** The demo picker: a disclosure that stays where it is, and under it one well with the chosen demo raised. */
export function demos(parent, { width, pad, open = true, chosen = 0 }) {
  const s = frame(parent, { name: "Demo portfolios", layout: "v", sizingH: "fixed", w: width, gap: "space/2" });
  const row = instance(s, C["Disclosure row"], { Label: "Explore demo portfolios", Chevron: open ? "Up" : "Down" }, { sizingH: "fill" });
  if (pad !== "space/3") { // the words start where the card headings above start
    add("node.set", { ids: [ref(row)], padding: [0, space[pad], 0, space[pad]] });
    bind(row, "paddingLeft", pad); bind(row, "paddingRight", pad);
  }
  if (!open) return s;
  text(frame(s, { name: "Label", layout: "h", pad: ["space/1", pad, "space/0", pad] }), "Demo portfolios:", "caption/semibold", "color/muted");
  const wide = width > 600;
  const well = frame(s, { name: "Choices", layout: wide ? "h" : "v", gap: "space/1", pad: "space/1", radius: "shape/md", fill: "well/fill", stroke: "edge/well", depth: "well" });
  // phone: the default takes a line of its own, the other six pair up, order unchanged
  const lines = wide ? [D.demos] : [D.demos.slice(0, 1), D.demos.slice(1, 3), D.demos.slice(3, 5), D.demos.slice(5, 7)];
  let n = 0;
  for (const line of lines) {
    const into = wide ? well : frame(well, { name: "Top line", layout: "h", gap: "space/1" });
    for (const label of line) {
      demoChoice(into, label, { chosen: n === chosen, ...(wide ? { sizingH: "fixed", width: DEMO_WIDTHS[n] } : { sizingH: "fill" }) });
      n++;
    }
  }
  return s;
}

