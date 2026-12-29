// Month by month. Wording and figures are the live capture's and the running app's.
import { fixPanel } from "./fund.mjs";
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

const LATEST = { date: "15 Dec 2026", at: "Month 60 of 60", steps: ["Rest", "Disabled", "Disabled"] };
export function picker(parent, wide, now = LATEST) {
  const s = sheet(parent, "View one statement", { pad: wide ? "space/4" : "space/3" });
  const host = wide ? frame(s, { name: "Picker", layout: "h", gap: "space/4", cross: "min" }) : s;
  const words = frame(host, { name: "Words", layout: "v", gap: "space/2", ...(wide ? { sizingH: "fixed", w: 360 } : {}) });
  text(words, "View one statement", "lead/semibold", "color/text", { name: "Heading" });
  text(words, HELP, "small/regular", "color/muted", { fill: true });
  if (wide) text(words, now.at, "caption/regular", "color/muted");
  const pick = frame(host, { name: "Choose", layout: "v", gap: "space/2-5", ...(wide ? { sizingH: "fixed", w: 500 } : {}) });
  text(pick, "Statement date", "small/semibold", "color/text");
  instance(pick, C["Statement field"], { Value: now.date }, full);
  const steps = frame(pick, { name: "Steps", layout: "h", gap: "space/2" });
  const width = wide ? (500 - 16) / 3 : (324 - 16) / 3;
  ["Previous", "Next", "Latest"].forEach((way, i) => instance(steps, C["Step button"], { Way: way, Interaction: now.steps[i] }, { width }));
  if (!wide) text(pick, now.at, "caption/regular", "color/muted");
}

const NEWEST = { date: "15 Dec 2026", value: "115˙461,89€", invested: "97˙098,35€", gain: ["+18˙363,54€", "+18,91%"], month: ["+690,60€", "+0,60%"], year: ["+8˙152,08€", "+8,61%"], before: ["+8˙152,08€", "+8,61%"] };
export function statement(parent, wide, box, now = NEWEST) {
  const c = deepCard(parent, "Statement card", box);
  // the card's one control stands at the right of its title, as on every card that shows saved statements
  const top = frame(stratum(c, 0, wide), { name: "Top", layout: "h", main: "spaceBetween", cross: "min", sizingH: "fill" });
  deepHead(frame(top, { name: "Head", layout: "v", gap: "space/2" }), wide, "Statement", now.date, now.value);
  instance(top, C.Button, { Kind: "Secondary", Interaction: "Rest", Label: "Edit" }, { width: 150, height: 44 });
  ledger(stratum(c, 1, wide), wide, [["Plain", "Net invested", now.invested]]);
  ledger(stratum(c, 2, wide), wide, [["Total", "Total gain", ...now.gain]]);
  ledger(stratum(c, 3, wide, { pad: "space/1" }), wide, [["Change", "Month on month", ...now.month], ["Change", "Year to date", ...now.year], ["Change", "Year on year", ...now.before]]);
  const how = frame(stratum(c, 4, wide), { name: "Compared with", layout: "h", main: "spaceBetween", cross: "center", h: wide ? 64 : 56 });
  text(how, "Compared with which statements", "small/semibold", "color/on-hero");
  icon(how, "chevron", "size/icon-small", "color/hero-muted");
  return c;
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
        Return: D.pct(l.gainPercent), Gain: D.eur(l.gain, true), "Net invested": D.eur(shut ? l.totalInvested : l.netInvested), Share: shut ? "-" : D.pct(l.share, false) }, { width });
      if (shut) { fix(i, { name: "Swatch" }, { visible: false }); fix(i, { type: "TEXT", text: "Net invested" }, { characters: "Total invested" }); }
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
/** `heads` and `first` say which seven months stand in the columns; the last of them is the chosen one. */
export function table(parent, layout, label, rows, { colored = false, quietSecond = false, heads = T.heads, first = D.model.months.length - 7, hidden = false } = {}) {
  const from = layout === "Wide" ? 0 : 6;
  const period = (i) => D.model.months[first + i]?.period.slice(0, 4);
  const t = frame(parent, { name: label + " table", layout: "v", gap: "space/0" });
  const make = (kind, name, a, b) => {
    const props = { Layout: layout, Kind: kind, Label: name };
    const funds = label === "Fund";
    if (kind !== "Head") props.M1 = funds ? "Value" : "Currency";
    if (kind === "Pair") props.M2 = funds ? "Net invested" : "Percentage";
    a.slice(from).forEach((v, i) => (props["A" + (from + i + 1)] = v));
    b?.slice(from).forEach((v, i) => (props["B" + (from + i + 1)] = v));
    const r = instance(t, C["Month row"], props);
    for (let i = from; i < 7; i++) if (i > 0 && period(i - 1) !== period(i)) // a new year starts with a rule
      fix(r, { name: "Column " + (i + 1) }, { stroke: V("edge/control"), strokeTopWeight: 0, strokeRightWeight: 0, strokeBottomWeight: 0, strokeLeftWeight: 2, strokeAlign: "inside" });
    for (let i = from; i < 7 && kind !== "Head"; i++) {
      if (colored && kind === "Pair") { fix(r, { name: "A" + (i + 1), type: "TEXT" }, { fill: V(tone(a[i])) }); if (b) fix(r, { name: "B" + (i + 1), type: "TEXT" }, { fill: V(tone(b[i])) }); }
      if (quietSecond) fix(r, { name: "B" + (i + 1), type: "TEXT" }, { fill: V("color/muted") });
      const marked = !funds && kind === "Pair" && marksFor(name);
      if (marked) for (const [key, set] of [...(hidden ? [] : [["A", marked.amount]]), ["B", marked.percent]]) { // hidden amounts keep no mark
        const month = first + i;
        if (set.best.has(month)) { // on the fill the figure takes the text color, as the sample in "How the marks work" does: gain on it is under 4.5:1
          fix(r, { name: "Pill " + key + (i + 1) }, { fill: V("mark/best") });
          fix(r, { name: key + (i + 1), type: "TEXT" }, { fill: V("color/text") });
        }
        if (set.worst.has(month)) fix(r, { name: "Pill " + key + (i + 1) }, { stroke: V("mark/worst"), strokeWeight: 1, strokeAlign: "inside" });
      }
    }
  };
  make("Head", label, heads);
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
  list.push(["Edit 15 December 2026, choosing the fund", (b, phone) => fixPanel(b, phone, { choose: true })]);
  list.push(["Edit 15 December 2026, deleting it", (b, phone) => fixPanel(b, phone, { choose: true, step: "ask" })]);
  list.push(["Edit 15 December 2026, a new file", (b, phone) => fixPanel(b, phone, { choose: true, step: "file" })]);
  return list.map(([title, fill]) => {
    const o = { tall: false, heading: title.split(",")[0] }; // the panel is titled by its date alone
    return { title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, o) };
  });
}
