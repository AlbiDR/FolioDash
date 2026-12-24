// The Portfolio page's sections. Phone and desktop call the same functions; only widths and arrangement differ.
import { add, run, ref, frame, text, rect, line, instance, decorate, V, hex, bind } from "../file/lib.mjs";
import { readFileSync } from "node:fs";
import { C, card, shareBar } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import { space } from "../system/tokens.mjs";
import { monotoneSegments } from "../../src/interfaces/web/presentation/charts/estimate/monotone.ts"; // read only

export const fixes = []; // per-instance colors and widths, applied after the instances exist
const fix = (of, find, set) => fixes.push({ of, find, set });

export const sheet = (parent, name, o) => frame(parent, { name, layout: "v", gap: o.gap ?? "space/3", pad: o.pad, ...card, ...o.box });
const title = (parent, s) => text(parent, s, "lead/semibold", "color/text", { name: "Heading" });
const disclosure = (parent, label) => instance(parent, C["Disclosure row"], { Label: label }, { sizingH: "fill" });
const centered = (parent, name) => frame(parent, { name, layout: "h", main: "center" });

export function notice(parent, layout) { return instance(parent, C.Notice, { Layout: layout }, { sizingH: "fill" }); }
export function intro(parent) { text(parent, "Your funds, what they are worth and how they have moved.", "small/regular", "color/muted", { name: "Intro", fill: true }); }
export function tabs(parent, phone) { instance(phone ? parent : centered(parent, "Tabs"), C["Section tabs"], {}, phone ? { sizingH: "fill" } : {}); }

// ---------- charts ----------
const day = (s) => Date.parse(s + "T00:00:00Z") / 864e5;
// one point a month, its last statement, as the app plots a range of years
const MONTHLY = D.model.dates.flatMap((date, i, all) => (all[i + 1]?.slice(0, 7) === date.slice(0, 7) ? [] : [i]));
const d0 = day(D.model.dates[MONTHLY[0]]), d1 = day(D.model.dates.at(-1));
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
function axes(chart, w, h, lo, hi, ticks, label) {
  const right = w - AXIS, bottom = h - BASE;
  const y = (v) => bottom - ((v - lo) / (hi - lo)) * (bottom - 8);
  const x = (s) => (right * (day(s) - d0)) / (d1 - d0);
  for (const t of ticks) {
    const at = Math.round(y(t));
    guide(chart, at, right + 4, t === ticks[0]);
    text(chart, label(t), "caption/regular", "color/muted", { x: right + 6, y: at - 8, w: AXIS - 6, align: "right" });
  }
  for (const year of ["2023", "2024", "2025", "2026"]) text(chart, "Jan " + year.slice(2), "caption/regular", "color/muted", { x: Math.round(x(year + "-01-01")) - 24, y: bottom + 6, w: 48, align: "center" });
  return { x, y, right, bottom };
}
// The live chart's own geometry (live-chart.py), so every ring, checkpoint and step sits where the app draws it.
const LIVE = JSON.parse(readFileSync(new URL("../data/live-chart.json", import.meta.url), "utf8"));
// The app's backdrop: 45 degree lines clipped to the plot, strongest across the middle.
function hatch(chart, left, right, top, bottom) {
  const rise = bottom - top;
  let d = "";
  for (let x = left - rise; x < right; x += 12) {
    const from = Math.max(0, (left - x) / rise), to = Math.min(1, (right - x) / rise);
    if (to > from) d += `M${(x + from * rise).toFixed(1)} ${(bottom - from * rise).toFixed(1)} L${(x + to * rise).toFixed(1)} ${(bottom - to * rise).toFixed(1)} `;
  }
  const lines = line(chart, "Hatch", d.trim(), "hatch/strong", 1);
  const stops = [[0, "hatch/none"], [0.33, "hatch/strong"], [0.67, "hatch/strong"], [1, "hatch/none"]];
  add("node.set", { ids: [ref(lines)], strokes: [{ type: "linearGradient", stops: stops.map(([, v]) => hex(v)), from: [0.5, 0], to: [0.5, 1] }], strokeWeight: 1 });
  stops.forEach(([, v], i) => bind(lines, `strokes/0/stops/${i}/color`, v));
}
export function performanceChart(parent, w, h, live) {
  const chart = frame(parent, { name: "Performance chart", w, h });
  const right = w - AXIS, bottom = h - BASE, baseline = live.ticks[0][0];
  const X = (v) => (v * right) / live.right;
  const Y = (v) => 8 + ((v - 12) * (bottom - 8)) / (baseline - 12);
  // Rescales every x,y pair of a path without touching its commands.
  const fit = (d) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${X(+x).toFixed(1)} ${Y(+y).toFixed(1)}`);
  hatch(chart, X(live.left), right, 8, bottom);
  for (const [at, label] of live.ticks) {
    const y = Math.round(Y(at));
    guide(chart, y, right + 4, at === baseline);
    text(chart, label, "caption/regular", "color/muted", { x: right + 6, y: y - 8, w: AXIS - 6, align: "right" });
  }
  for (const [at, label] of live.xlabels) text(chart, label, "caption/regular", "color/muted", { x: Math.round(X(at)) - 24, y: bottom + 6, w: 48, align: "center" });
  const value = fit(live.value);
  const area = line(chart, "Area", `${value} L${X(live.rings.at(-1)[0]).toFixed(1)} ${bottom} L${X(live.left).toFixed(1)} ${bottom} Z`, "color/accent", 0);
  add("node.set", { ids: [ref(area)], stroke: "none" });
  decorate(area, { gradient: ["area/top", "area/bottom"] });
  if (live.invested) line(chart, "Net invested", fit(live.invested), "color/muted", 1.5, { dashes: [5, 3] });
  line(chart, "Portfolio value", value, "color/accent", 2);
  const dot = (name, x, y, r, fill, stroke, weight) => rect(chart, { name, ellipse: true, fill, x: X(x) - r, y: Y(y) - r, w: 2 * r, h: 2 * r, stroke, strokeWidth: weight });
  const small = w < 400 ? 0.7 : 0.85; // the marks stay in proportion to the plot
  live.rings.forEach(([x, y, r], i) => {
    if (i === live.rings.length - 1) dot("Latest statement", x, y, 4.5, "color/accent", "color/surface", 2);
    else dot(r === 4 ? "Month close" : "Statement", x, y, r * small, "color/surface", "color/accent", r === 4 ? 1.75 : 1.25);
  });
  if (live.invested) dot("Latest net invested", ...live.investedEnd, 4.5, "color/muted", "color/surface", 2);
  for (const [x, y] of live.diamonds) {
    const cx = X(x), cy = Y(y), mark = line(chart, "Checkpoint", `M${cx} ${cy - 6} L${cx + 6} ${cy} L${cx} ${cy + 6} L${cx - 6} ${cy} Z`, "color/surface", 2);
    decorate(mark, {});
    add("node.set", { ids: [ref(mark)], fill: V("chart/checkpoint") });
  }
}
function fundChart(parent, w, h) {
  const chart = frame(parent, { name: "Fund chart", w, h });
  hatch(chart, 0, w - AXIS, 8, h - BASE);
  const { x, y } = axes(chart, w, h, 0, 31000, [0, 5000, 10000, 15000, 20000, 25000, 30000], (v) => (v ? v / 1000 + "k" : "0"));
  // while a fund is sold both its lines run along zero, until it is bought again (the app's `plotted`); no line goes under it
  const points = (values) => MONTHLY.map((i) => (values[i] == null ? null : [x(D.model.dates[i]), y(Math.max(0, values[i]) / 100)]));
  const shut = (f) => f.status === "closed", funds = D.model.funds; // as in the app, what was put in lies under what it is worth
  for (const f of funds) line(chart, f.name + " net invested", steps(points(f.plotted.netInvested)), D.fundColor(f), 1, { dashes: [1, 3], opacity: shut(f) ? 0.5 : 1 });
  for (const f of funds) line(chart, f.name, curve(points(f.plotted.values)), D.fundColor(f), 1.25, { opacity: shut(f) ? 0.6 : 1 });
  for (const f of D.held) rect(chart, { name: f.name + " latest", ellipse: true, fill: D.fundColor(f), x: x(D.model.dates.at(-1)) - 3.5, y: y(f.latest.value / 100) - 3.5, w: 7, h: 7, stroke: "color/surface", strokeWidth: 1.5 });
}
// A column of the change chart: flat on the zero line so both signs share one crisp origin, squircled at the value end.
// The tip is exactly the value; only the corners are eased, over half the width, or half the height on a tiny bar.
// K is the handle length of a superellipse-like corner (a circle would be 0.552).
const K = 0.72;
function column(chart, name, x, zero, width, size, up, color, opacity) {
  const a = width / 2, b = Math.min(a, size / 2), tip = zero + (up ? -size : size), s = up ? 1 : -1, n = (v) => +v.toFixed(3);
  const shoulder = tip + s * b, bend = shoulder - s * b * K;
  const d = `M${n(x)} ${n(zero)} L${n(x)} ${n(shoulder)} C${n(x)} ${n(bend)} ${n(x + a - a * K)} ${n(tip)} ${n(x + a)} ${n(tip)} `
    + `C${n(x + a + a * K)} ${n(tip)} ${n(x + width)} ${n(bend)} ${n(x + width)} ${n(shoulder)} L${n(x + width)} ${n(zero)} Z`;
  run("node.create", { type: "vector", parent: ref(chart), name, x: 0, y: 0, path: d, props: { fill: V(color), stroke: "none", opacity } });
}
function changeChart(parent, w, h) {
  const chart = frame(parent, { name: "Monthly change chart", w, h });
  const right = w - AXIS, top = 400000, low = -450000, unit = (h - BASE - 8) / (top - low), zero = 8 + top * unit;
  // The month still running stands apart: the same clear space on both sides of its dashed line, wider than the space
  // between past months. The past months give up the room, so the chart keeps its width.
  const last = D.model.months.length - 1, FILL = 0.65, air = space["space/1"], apart = 2 * air + 1;
  const step = (right - 2 - apart) / (last - 1 + 2 * FILL), width = step * FILL;
  const now = (last - 1) * step + width + apart; // the current month's left edge
  for (const [v, label] of [[top, "+4k"], [0, "0"], [low, "−4,5k"]]) {
    guide(chart, Math.round(zero - v * unit), right, v === 0);
    text(chart, label, "caption/regular", "color/muted", { x: right + 2, y: zero - v * unit - 8, w: AXIS - 2, align: "right" });
  }
  D.model.months.forEach((m, i) => {
    if (m.monthlyGain == null) return;
    const size = Math.max(Math.abs(m.monthlyGain) * unit, 1), up = m.monthlyGain >= 0;
    column(chart, m.period.slice(0, 7), i === last ? now : i * step, zero, width, size, up, up ? "color/gain" : "color/loss", i === last ? 1 : 0.7);
  });
  // the app's dashed line before the current month
  const divider = (now - air - 0.5).toFixed(2);
  line(chart, "Current month", `M${divider} 8 L${divider} ${h - BASE}`, "color/muted", 1, { dashes: [3, 3] });
  for (const [year, label] of [["2022", "Jan 22"], ["2024", "Jan 24"], ["2026", "Jan 26"]]) { // every year would touch; every other keeps the steps even
    const i = D.model.months.findIndex((m) => m.period.startsWith(year));
    text(chart, label, "caption/regular", "color/muted", { x: Math.max(i * step - 24, 0), y: h - BASE + 6, w: 48, align: "center" });
  }
}

// ---------- sections ----------
export const KEY_DASHES = [3, 5]; // the key's round ends lengthen every dash, so with the chart line's own 5 and 3 it looked solid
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
  instance(s, C.Range, {}, inner < 400 ? { sizingH: "fill" } : { width: 320 });
  performanceChart(s, inner, chartHeight, LIVE[pad === "space/3" ? "phone" : "desktop"][0]);
  disclosure(s, "Chart details");
  if (menu) { // open: 6px under its 36px button, right edges aligned, over the card
    const m = instance(s, C["Step menu"], { Value: "Monthly" }), edge = (width - inner) / 2;
    add("node.set", { ids: [ref(m)], absolute: true, x: width - edge - 168, y: edge + 36 + 6 });
  }
  return s;
}

export function holdings(parent, { width, pad, columns }) {
  const s = sheet(parent, "Holdings", { pad });
  const inner = width - (pad === "space/4" ? 50 : 34); // the sheet’s 1px edge takes room too
  const head = frame(s, { name: "Head", layout: "h", main: "spaceBetween", cross: "min" });
  const count = frame(head, { name: "Names", layout: "v", gap: "space/0", sizingH: "hug" });
  title(frame(count, { name: "Heading line", layout: "h", h: 36, sizingH: "hug" }), "Holdings"); // as tall as the button it shares a line with
  text(count, `${D.held.length} held · ${D.model.funds.length - D.held.length} closed`, "small/regular", "color/muted");
  instance(head, C["Sort control"], { Value: "Default" });
  shareBar(s, "Share bar", D.held.map((f) => [f.name, D.fundColor(f), f.latest.value]), inner);
  const find = frame(s, { name: "Find", layout: "v", gap: "space/2" });
  text(find, "Find a fund", "small/semibold", "color/text");
  const line_ = frame(find, { name: "Search line", layout: "h", gap: "space/3" });
  instance(line_, C["Search field"], { Placeholder: "Name or ISIN" }, { sizingH: "fill" });
  instance(line_, C.Link, { Kind: "Action", Interaction: "Disabled", Label: "Clear search" }); // nothing to clear yet
  const gap = space["space/2-5"], width1 = (inner - (columns - 1) * gap) / columns;
  const grid = frame(s, { name: "Fund grid", layout: "v", gap: "space/2-5" });
  for (let r = 0; r < D.fundsInOrder.length; r += columns) {
    const row = frame(grid, { name: "Fund row", layout: "h", gap: "space/2-5", cross: "min" });
    for (const f of D.fundsInOrder.slice(r, r + columns)) {
      const l = f.latest, shut = f.status === "closed";
      const i = instance(row, C["Fund card"], { Result: l.gain >= 0 ? "Gain" : "Loss", Name: f.name, ISIN: (shut ? "Closed · " : "") + f.isin, Value: D.eur(l.value),
        Return: shut ? "-" : D.pct(l.gainPercent), Gain: D.eur(l.gain, true), "Net invested": D.eur(l.netInvested), Share: shut ? "-" : D.pct(l.share, false) }, { width: width1 });
      if (shut) { fix(i, { name: "Swatch" }, { visible: false }); fix(i, { name: "Return" }, { fill: V("color/muted") }); }
      else fix(i, { name: "Swatch" }, { fill: V(D.fundColor(f)) });
    }
  }
  disclosure(s, "Recent fund history");
}

export function monthlyChange(parent, { width, pad, box }) {
  const s = sheet(parent, "Monthly change in gain", { pad, box });
  const inner = width - (pad === "space/4" ? 50 : 34); // the sheet’s 1px edge takes room too
  title(s, "Monthly change in gain");
  const head = frame(s, { name: "Headline", layout: "v", gap: "space/1" });
  text(head, "Month so far", "small/regular", "color/muted");
  const fig = frame(head, { name: "Figures", layout: "h", gap: "space/2", cross: "baseline" });
  text(fig, D.eur(D.current.gain, true), "figure/semibold", "color/gain");
  text(fig, D.pct(D.current.percent), "body/semibold", "color/gain");
  text(s, "By fund", "caption/regular", "color/muted");
  const rows = [...D.movers.map((f) => [f.name, f.latest.monthlyGain, D.pct(f.latest.monthlyGainPercent)]), ["5 others", D.otherMovers, " "]];
  const biggest = D.movers[0].latest.monthlyGain, side = Math.floor((inner - 4 - 8) / 2);
  for (const [name, gain, p] of rows) {
    const rest = p === " ", i = instance(s, C["Mover row"], { Name: name, Amount: D.eur(gain, true), Percent: p }, { sizingH: "fill" });
    fix(i, { name: "Loss side" }, { width: side });
    fix(i, { name: "Gain side" }, { width: side });
    fix(i, { name: "Fill" }, { width: Math.round((side * gain) / biggest) });
    if (rest) for (const name of ["Percent", "Icon/chevron"]) fix(i, { name }, { visible: false }); // a sum opens nothing, and its amount stands at the edge
  }
  changeChart(s, inner, 150);
  disclosure(s, "Chart details");
}

export function fundValues(parent, { width, pad, columns, chartHeight, box }) {
  const s = sheet(parent, "Value of each fund", { pad, box });
  const inner = width - (pad === "space/4" ? 50 : 34); // the sheet’s 1px edge takes room too
  title(s, "Value of each fund");
  for (let r = 0; r < D.held.length; r += columns) {
    const row = frame(s, { name: "Legend row", layout: "h", gap: "space/2", cross: "min" });
    for (const f of D.held.slice(r, r + columns)) {
      const i = instance(row, C["Fund legend"], { Name: f.name, Invested: D.eur(f.latest.netInvested), Value: D.eur(f.latest.value) }, { width: (inner - (columns - 1) * 8) / columns });
      for (const key of ["Invested key", "Value key"]) fix(i, { name: key }, { stroke: V(D.fundColor(f)) });
    }
  }
  fundChart(s, inner, chartHeight);
  disclosure(s, "Chart lines");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const tone = (p) => (p == null ? "empty" : `${p < 0 ? "loss" : "gain"}-${Math.abs(p) >= 0.03 ? 4 : Math.abs(p) >= 0.015 ? 3 : Math.abs(p) >= 0.005 ? 2 : 1}`);
export function monthlyReturns(parent, { width, pad, columns }) {
  const s = sheet(parent, "Monthly returns", { pad });
  const inner = width - (pad === "space/4" ? 50 : 34); // the sheet’s 1px edge takes room too
  title(s, "Monthly returns");
  const cell = (inner - (columns - 1) * 4) / columns;
  const years = [...D.model.yearTotals].reverse();
  years.forEach((year, index) => {
    const block = frame(s, { name: String(year.year), layout: "v", gap: "space/2" });
    const head = frame(block, { name: "Year", layout: "h", main: "spaceBetween" });
    text(head, index === 0 ? "Year to date" : String(year.year), "small/semibold", "color/text");
    text(head, D.pct(year.percent), "small/semibold", year.percent < 0 ? "color/loss" : "color/gain");
    const returnOf = (i) => D.model.months.find((x) => x.period.startsWith(`${year.year}-${String(i + 1).padStart(2, "0")}`))?.monthlyGainPercent ?? null;
    for (let r = 0; r < 12; r += columns) {
      const shown = Array.from({ length: columns }, (_, k) => r + k), halfOf = (i) => shown.filter((o) => (o < 6) === (i < 6));
      const cells = shown.filter((i) => halfOf(i).some((o) => returnOf(o) !== null)); // half a year without a return is left out
      if (!cells.length) continue;
      const running = index === 0 && cells.includes(11), tall = running && cell < 60; // "Dec so far" takes two lines in a narrow cell
      const row = frame(block, { name: "Months", layout: "h", gap: "space/1", cross: "min" });
      cells.forEach((month) => {
        const p = returnOf(month), now = index === 0 && month === 11;
        const i = instance(row, C["Month cell"], { Tone: tone(p), Month: now ? MONTHS[month] + " so far" : MONTHS[month], Change: p == null ? "-" : D.pct(p) }, { width: cell, sizingV: "fixed", height: tall ? 56 : 44 });
        if (tall) { add("node.set", { ids: [ref(i)], mainAlign: "center", gap: space["space/1"] }); bind(i, "gap", "space/1"); } // the short names keep their distance to the figure
        // the month still in progress: a dashed edge, the file's "not closed" line; the tone keeps its strength
        if (now) fix(i, null, { stroke: V("color/text"), strokeWeight: 1.5, strokeAlign: "center", dashes: [4, 3] });
      });
    }
  });
  // Four losses, a clear gap at zero, four gains. A label stands under the edge between two steps, 0 under the gap.
  const ZERO = 24, piece = (inner - ZERO - 6 * 4) / 8, key = frame(s, { name: "Scale", sizingH: "fill", w: inner, h: 28 });
  const left = (i) => i * (piece + 4) + (i > 3 ? ZERO - 4 : 0);
  ["loss-4", "loss-3", "loss-2", "loss-1", "gain-1", "gain-2", "gain-3", "gain-4"].forEach((t, i) => rect(key, { name: t, fill: "heat/" + t, x: +left(i).toFixed(2), y: 0, w: +piece.toFixed(2), h: 8, radius: "shape/sm" }));
  const labels = [["−3%", left(1) - 2], ["−1,5%", left(2) - 2], ["−0,5%", left(3) - 2], ["0", left(4) - ZERO / 2], ["+0,5%", left(5) - 2], ["+1,5%", left(6) - 2], ["+3%", left(7) - 2]];
  for (const [label, x] of labels) if (inner >= 400 || !label.includes("1,5")) text(key, label, "caption/regular", "color/muted", { x: Math.round(x) - 24, y: 12, w: 48, align: "center" }); // a phone has room for every other one
  disclosure(s, "How it’s measured");
}

export function about(parent, { pad }) {
  const s = sheet(parent, "About this data", { pad, gap: "space/2-5" });
  title(s, "About this data");
  text(s, "248 statements over 60 months since 15 Jan 2022 · 10 funds ever held", "small/regular", "color/muted", { fill: true });
  for (const l of ["Month by month", "Checkpoints", "Definitions"]) disclosure(s, l);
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

