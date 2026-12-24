// Month by month. Wording and figures are the live capture's and the running app's.
import { frame, text, rect, icon, instance } from "../file/lib.mjs";
import { C, deepCard, stratum, deepHead, ledger } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import { rowMarks, rankedFigures, RANKED_ROWS } from "../../src/interfaces/web/features/overview/model/row-marks.ts"; // read only
import { sheet, fixes } from "./sections.mjs";
import { popup } from "./popups.mjs";

const T = D.months;
const fix = (of, find, set) => fixes.push({ of, find, set });
const V = (name) => ({ $var: name });
const full = { sizingH: "fill" };
const MESSAGE = "Sample monthly history. Continue with Google to see your own months.";
const HELP = "Each month is shown by its last statement. The column of the month you choose is tinted in the table below.";

function notice(p, layout) {
  const note = instance(p, C.Notice, { Layout: layout }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: MESSAGE });
}

function picker(parent, wide) {
  const s = sheet(parent, "View one statement", { pad: wide ? "space/4" : "space/3" });
  const host = wide ? frame(s, { name: "Picker", layout: "h", gap: "space/4", cross: "min" }) : s;
  const words = frame(host, { name: "Words", layout: "v", gap: "space/2", ...(wide ? { sizingH: "fixed", w: 360 } : {}) });
  text(words, "View one statement", "lead/semibold", "color/text", { name: "Heading" });
  text(words, HELP, "small/regular", "color/muted", { fill: true });
  if (wide) text(words, "Month 60 of 60", "caption/regular", "color/muted");
  const pick = frame(host, { name: "Choose", layout: "v", gap: "space/2-5", ...(wide ? { sizingH: "fixed", w: 500 } : {}) });
  text(pick, "Statement date", "small/semibold", "color/text");
  instance(pick, C["Statement field"], {}, full);
  const steps = frame(pick, { name: "Steps", layout: "h", gap: "space/2" });
  const width = wide ? (500 - 16) / 3 : (324 - 16) / 3;
  for (const [way, state] of [["Previous", "Rest"], ["Next", "Disabled"], ["Latest", "Disabled"]]) instance(steps, C["Step button"], { Way: way, Interaction: state }, { width });
  if (!wide) text(pick, "Month 60 of 60", "caption/regular", "color/muted");
}

function statement(parent, wide, box) {
  const c = deepCard(parent, "Statement card", box);
  deepHead(stratum(c, 0, wide), wide, "Statement", "15 Dec 2026", "84.236,17€");
  ledger(stratum(c, 1, wide), wide, [["Plain", "Net invested", "64.140,52€"]]);
  ledger(stratum(c, 2, wide), wide, [["Total", "Total gain", "+20.095,65€", "+31,33%"]]);
  ledger(stratum(c, 3, wide, { pad: "space/1" }), wide, [["Change", "Month on month", "+1.786,33€", "+2,17%"],
    ["Change", "Year to date", "+12.764,56€", "+18,21%"], ["Change", "Year on year", "+12.764,56€", "+18,21%"]]);
  const how = frame(stratum(c, 4, wide), { name: "Compared with", layout: "h", main: "spaceBetween", cross: "center", h: wide ? 64 : 56 });
  text(how, "Compared with which statements", "small/semibold", "color/on-hero");
  icon(how, "chevron", "size/icon-small", "color/hero-muted");
}

function funds(parent, { pad, inner, columns, box }) {
  const s = sheet(parent, "Funds", { pad, box });
  const head = frame(s, { name: "Head", layout: "v", gap: "space/1" });
  text(head, "Funds", "lead/semibold", "color/text", { name: "Heading" });
  text(head, "8 held · 2 closed", "small/regular", "color/muted");
  const width = (inner - (columns - 1) * 12) / columns;
  const grid = frame(s, { name: "Fund grid", layout: "v", gap: "space/2-5" });
  for (let r = 0; r < D.model.funds.length; r += columns) {
    const row = frame(grid, { name: "Fund row", layout: "h", gap: "space/2-5", cross: "min" });
    for (const f of D.model.funds.slice(r, r + columns)) {
      const l = f.latest, shut = f.status === "closed";
      const i = instance(row, C["Fund card"], { Result: l.gain >= 0 ? "Gain" : "Loss", Name: f.name, ISIN: (shut ? "Closed · " : "") + f.isin, Value: D.eur(l.value),
        Return: shut ? "-" : D.pct(l.gainPercent), Gain: D.eur(l.gain, true), "Net invested": D.eur(l.netInvested), Share: shut ? "-" : D.pct(l.share, false) }, { width });
      if (shut) { fix(i, { name: "Swatch" }, { visible: false }); fix(i, { name: "Return" }, { fill: V("color/muted") }); }
      else fix(i, { name: "Swatch" }, { fill: V(D.fundColor(f)) });
    }
  }
}

// the app's own ranking, over all 60 months, so a mark never depends on which columns are in view
const RANK = { "Growth from previous month": "monthlyGain", "Growth from previous year": "yearOverYearGain" };
function marksFor(name) {
  const key = RANK[name];
  if (!key) return null;
  const percent = RANKED_ROWS.find((r) => r.amount === key).percent;
  const of = (field, basis) => rowMarks(rankedFigures(D.model.months.map((x) => x[field]), basis, true)); // the newest month is in progress
  return { amount: of(key, "amount"), percent: of(percent, "percent") };
}
const tone = (s) => (s.startsWith("+") ? "color/gain" : s.startsWith("\u2212") ? "color/loss" : "color/text");
function table(parent, layout, label, rows, { colored = false, quietSecond = false } = {}) {
  const from = layout === "Wide" ? 0 : 6;
  const t = frame(parent, { name: label + " table", layout: "v", gap: "space/0" });
  const make = (kind, name, a, b) => {
    const props = { Layout: layout, Kind: kind, Label: name };
    const funds = label === "Fund";
    if (kind !== "Head") props.M1 = funds ? "Value" : "Currency";
    if (kind === "Pair") props.M2 = funds ? "Net invested" : "Percentage";
    a.slice(from).forEach((v, i) => (props["A" + (from + i + 1)] = v));
    b?.slice(from).forEach((v, i) => (props["B" + (from + i + 1)] = v));
    const r = instance(t, C["Month row"], props);
    for (let i = from; i < 7 && kind !== "Head"; i++) {
      if (colored && kind === "Pair") { fix(r, { name: "A" + (i + 1), type: "TEXT" }, { fill: V(tone(a[i])) }); if (b) fix(r, { name: "B" + (i + 1), type: "TEXT" }, { fill: V(tone(b[i])) }); }
      if (quietSecond) fix(r, { name: "B" + (i + 1), type: "TEXT" }, { fill: V("color/muted") });
      const marked = !funds && kind === "Pair" && marksFor(name);
      if (marked) for (const [key, set] of [["A", marked.amount], ["B", marked.percent]]) {
        const month = D.model.months.length - 7 + i;
        if (set.best.has(month)) fix(r, { name: "Pill " + key + (i + 1) }, { fill: V("mark/best") });
        if (set.worst.has(month)) fix(r, { name: "Pill " + key + (i + 1) }, { stroke: V("mark/worst"), strokeWeight: 1, strokeAlign: "inside" });
      }
    }
  };
  make("Head", label, T.heads);
  for (const [name, a, b] of rows) make(b ? "Pair" : "Value", name, a, b);
}

function compare(parent, layout) {
  const wide = layout === "Wide";
  const s = sheet(parent, "Compare all months", { pad: wide ? "space/4" : "space/3" });
  const head = frame(s, { name: "Head", layout: "v", gap: "space/1" });
  text(head, "Compare all months", "lead/semibold", "color/text", { name: "Heading" });
  text(head, "Scroll inside either table: they move together and open on the newest statement. The statement chosen in the picker is tinted.", "small/regular", "color/muted", { fill: true });
  table(s, layout, "Portfolio", T.portfolio, { colored: true });
  table(s, layout, "Fund", T.funds, { quietSecond: true });
  text(s, "A dash means the figure cannot be calculated from the statements recorded. Average growth is not shown yet.", "caption/regular", "color/muted", { fill: true });
  instance(s, C["Disclosure row"], { Label: "How the marks work" }, full);
}

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"], clip: true });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body, "Stacked");
  picker(body, false);
  statement(body, false, full);
  funds(body, { pad: "space/3", inner: 324, columns: 1 });
  compare(body, "Narrow");
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"], clip: true });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main, "Row");
  picker(main, true);
  const hero = frame(main, { name: "Statement and funds", layout: "h", gap: "space/4", cross: "min" });
  statement(hero, true, { sizingH: "fixed", w: 360 });
  funds(hero, { pad: "space/4", inner: 719, columns: 2, box: { sizingH: "fixed", w: 769 } });
  compare(main, "Wide");
  return f;
}

export function popups() {
  const para = (p, s) => text(p, s, "small/regular", "color/muted", { fill: true });
  // the first line names the two marks and wears them, so it is set word by word and ends where its screen makes it end
  const marks = (b, phone) => {
    const words = frame(b, { name: "Words", layout: "v", gap: "space/0" }), first = frame(words, { name: "First line", layout: "h", gap: "space/1" });
    const mark = (s, look) => text(frame(first, { name: "Pill " + s, layout: "h", sizingH: "hug", pad: ["space/0", "space/1"], radius: "shape/sm", ...look }), s, "small/regular", "color/text");
    const [middle, rest] = phone ? ["the lowest,", "for growth from the previous month and the previous year. Amounts and "] : ["the lowest, for growth from the previous month and the previous year. Amounts and", ""];
    mark("Filled", { fill: "mark/best" });
    text(first, "marks the best month,", "small/regular", "color/muted");
    mark("outlined", { stroke: "mark/worst" });
    text(first, middle, "small/regular", "color/muted");
    para(words, rest + "percentages are ranked separately; the month in progress is not ranked. Amount marks appear only while amounts are shown.");
  };
  const list = [
    ["Compared with which statements", (b) => para(b, "Compared with the statements dated 1 December 2026 (month on month), 1 January 2026 (year to date), 1 January 2026 (year on year).")],
    ["How the marks work", marks],
  ];
  return list.map(([title, fill]) => ({ title, phone: popup(null, "Phone", title, fill, { tall: false }), desktop: popup(null, "Desktop", title, fill, { tall: false }) }));
}
