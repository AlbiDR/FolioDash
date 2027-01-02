// Reports: every month in the card of its year, each the way into its own report. Wording is the app's, figures are the demo model's,
// and the marks and the largest moves are the app's own code (row-marks.ts, largest-moves.ts).
import { frame, text, rect, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import { rowMarks, rankedFigures } from "../../src/interfaces/web/features/overview/model/row-marks.ts"; // read only
import { sheet, fixes } from "./sections.mjs";
import { popup } from "./popups.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const V = (name) => ({ $var: name });
const full = { sizingH: "fill" };
const MONTHS = D.model.months, LAST = MONTHS.length - 1;
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (period) => LONG[+period.slice(5, 7) - 1];
export const INTRO = "Every month of your portfolio, and what changed in it.";

/** The gains a row can show: the name on a narrow page, then where the amount and the percentage are. */
const GAINS = { month: ["Month on month", "monthlyGain", "monthlyGainPercent"], yearToDate: ["Year to date", "yearToDateGain", "yearToDatePercent"], year: ["Year on year", "yearOverYearGain", "yearOverYearPercent"], total: ["Total gain", "gain", "gainPercent"] };
// The best and the lowest month of every year, by percentage, or of all months in a list by size, by what it is ordered by.
// Ranked over the months themselves, so a mark never depends on what is drawn; the newest month is in progress.
const GROUPS = Map.groupBy(MONTHS.keys(), (at) => MONTHS[at].period.slice(0, 4));
const marksOver = (groups, basis) => {
  const figures = rankedFigures(MONTHS.map((m) => m[GAINS.month[basis === "amount" ? 1 : 2]]), basis, true), best = new Set(), worst = new Set();
  for (const of of groups) { const marks = rowMarks(of.map((at) => figures[at])); for (const n of marks.best) best.add(of[n]); for (const n of marks.worst) worst.add(of[n]); }
  return { best, worst };
};
const ALL = [[...MONTHS.keys()]], YEARLY = marksOver([...GROUPS.values()], "percent"), OVERALL = { amount: marksOver(ALL, "amount"), percentage: marksOver(ALL, "percent") };

const LEADS = { short: { amount: "Largest €: ", percentage: "Largest %: ", both: "Largest: " }, long: { amount: "Largest amount: ", percentage: "Largest percentage: ", both: "Largest: " } };
/** The one or two funds that moved most, into the lines `i` holds for them. ordered: what the list is ordered by, whose line comes forward. */
export function largest(i, month, { words = "short", hidden = false, ordered } = {}) {
  const lines = D.leaders(month);
  lines.forEach(({ by, name, cents, ratio }, n) => {
    const of = { name: "Move " + (n + 1) };
    fixes.push({ of: i, find: of, props: { ...(ordered && (by === ordered || by === "both") ? { Ordered: "Yes" } : {}), Words: LEADS[words][by] + name, Amount: hidden ? D.hide(cents) : D.eur(cents, true), Percent: ratio === null ? " " : D.pct(ratio) } });
  });
  return lines.length;
}

const LAYOUT = { narrow: "Narrow", middle: "Middle", fund: "One fund", wide: "Wide" };
/** One month. gain: the one shown where there is room for one. dated: the month names its year, in a list that is not in calendar order. fund: the one fund the list is of. */
export function reportRow(parent, at, { layout = "narrow", gain = "month", hidden = false, dated = false, ordered, fund, state = "Rest", wide = layout === "wide" || layout === "fund" } = {}) {
  const month = MONTHS[at], own = fund && month.funds.find((f) => f.isin === fund.isin);
  const from = own ? { ...own, gain: own.point.gain, gainPercent: own.point.gainPercent } : month;
  const money = (cents) => (hidden ? D.hide(cents) : D.eur(cents, true));
  const props = { Month: monthName(month.period) + (dated ? " " + month.period.slice(0, 4) : ""), Kind: D.kindOf(month), Value: hidden ? D.hide() : D.eur(own ? own.point.value : month.value) };
  const columns = wide ? [["Gain", "month"], ["Total", "total"], ["Year to date", "yearToDate"], ["Year on year", "year"]] : [["Gain", gain]];
  if (!wide) props["Gain name"] = GAINS[gain][0];
  const figures = columns.map(([name, key]) => { const [, amount, percent] = GAINS[key]; return [name, key, from[amount], from[percent]]; });
  for (const [name, , cents, ratio] of figures) { props[name] = cents === null ? " " : money(cents); props[name + " percent"] = cents === null || ratio === null ? "-" : D.pct(ratio); }
  const leads = own ? 0 : D.leaders(month).length;
  const i = instance(parent, C["Report row"], { Layout: LAYOUT[layout], Running: at === LAST ? "Yes" : "No", Interaction: at === LAST ? "Rest" : state, ...props, "Has moves": leads > 0, "Has second move": leads > 1 }, full);
  const marks = !own && (ordered ? OVERALL[ordered] : YEARLY);
  for (const [name, key, cents, ratio] of figures) {
    const best = marks && key === "month" && marks.best.has(at), lowest = marks && key === "month" && marks.worst.has(at);
    if (best) fix(i, { name: name + " pair" }, { fill: V("mark/best") });
    if (lowest) fix(i, { name: name + " pair" }, { stroke: V("mark/worst"), strokeWeight: 1, strokeAlign: "inside" });
    for (const [layer, v] of [[name + " amount", cents], [name + " percent", cents === null ? null : ratio]]) {
      if (best) fix(i, { name: layer, type: "TEXT" }, { fill: V("color/text") }); // gain on that fill is under 4.5:1
      else if (v === null || v < 0) fix(i, { name: layer, type: "TEXT" }, { fill: V(v === null ? "color/muted" : "color/loss") });
    }
  }
  if (dated && !wide) fix(i, { name: "Month", type: "TEXT" }, { width: 120 }); // the year needs room
  if (leads) largest(i, month, { hidden, ordered });
  return i;
}

const padOf = (layout) => (layout === "narrow" ? "space/3" : "space/4"), INSET = { "space/3": "space/2", "space/4": "space/3" };
/** A card of months: its head, the columns on a wide page, and its rows. The tint of a row reaches 8px past the words, so the rows stand 8px further out than the head. */
export function monthsCard(parent, { title, subtitle, result, change, rows, layout = "narrow", hidden = false, box, fund, ...o }) {
  const pad = padOf(layout), s = sheet(parent, title, { pad: [pad, INSET[pad], INSET[pad], INSET[pad]], gap: "space/1", box }), narrow = layout === "narrow";
  const head = frame(s, { name: "Head", layout: "h", main: "spaceBetween", cross: "center", pad: ["space/0", "space/2", change && narrow ? "space/0" : "space/2", "space/2"] });
  const words = frame(head, { name: "Words", layout: "v", gap: "space/1" });
  text(words, title, "lead/semibold", "color/text", { name: "Heading" });
  if (subtitle) text(words, subtitle, "caption/regular", "color/muted");
  // with room the year's own money and the change stand under the gain, on the line of what the year covers
  const figures = result && (narrow ? head : frame(head, { name: "Figures", layout: "v", gap: "space/1", cross: "max", sizingH: "hug" }));
  if (result) {
    const pair = frame(figures, { name: "Result", layout: "h", gap: "space/2", sizingH: "hug" }), tone = result[0] < 0 ? "color/loss" : "color/gain";
    text(pair, hidden ? D.hide(result[0]) : D.eur(result[0], true), "lead/semibold", tone); text(pair, D.pct(result[1]), "lead/semibold", tone);
    frame(pair, { name: "Arrow's room", w: layout === "middle" ? 24 : 16, h: 16 }); // one right edge for every figure of the year
  }
  if (change) {
    const line = frame(narrow ? s : figures, { name: "What the year came to", layout: "h", gap: "space/0", ...(narrow ? { pad: ["space/0", "space/2", "space/2", "space/2"] } : { sizingH: "hug" }) });
    const facts = frame(line, { name: "Totals", layout: narrow ? "v" : "h", gap: narrow ? "space/1" : "space/4", ...(narrow ? {} : { sizingH: "hug" }) });
    frame(line, { name: "Arrow's room", w: layout === "middle" ? 32 : 24, h: 16 });
    for (const [label, cents] of [["Net invested", change.invested], [fund ? "Change in fund value" : "Change in portfolio value", change.value]]) {
      const fact = frame(facts, { name: label, layout: "h", gap: "space/2", ...(layout === "narrow" ? { main: "spaceBetween" } : { sizingH: "hug" }) });
      text(fact, label, "caption/regular", "color/muted"); text(fact, hidden ? D.hide(cents) : D.eur(cents, true), "caption/regular", "color/text", { name: "Amount" });
    }
  }
  const list = frame(s, { name: "Months", layout: "v", gap: "space/0" });
  const rule = () => rect(frame(list, { name: "Rule", layout: "v", pad: ["space/0", "space/2"] }), { name: "Divider", fill: "edge/divider", w: 320, h: 1, sizingH: "fill" });
  if (layout !== "narrow") { instance(list, C["Report columns"], { Layout: LAYOUT[layout] }, full); rule(); }
  rows.forEach((at, n) => { if (n && at !== LAST - 1) rule(); reportRow(list, at, { layout, hidden, fund, ...o }); }); // the line around the running month needs no other under it
  return s;
}
/** A year of the list, its months newest first. `count`: how many of them are drawn. */
export function yearCard(parent, year, { count = 12, fund, ...o } = {}) {
  const own = MONTHS.map((m, i) => i).filter((i) => MONTHS[i].period.startsWith(year) && (!fund || MONTHS[i].funds.find((f) => f.isin === fund.isin)?.status === "active")).reverse();
  const last = MONTHS[own[0]], first = monthName(MONTHS[own.at(-1)].period);
  const mine = fund ? last.funds.find((f) => f.isin === fund.isin) : last;
  return monthsCard(parent, { title: year, change: mine.yearToDateChange, subtitle: own[0] === LAST ? "Year to date" : first === "January" ? "Full year" : `Since ${first}`,
    result: [mine.yearToDateGain, mine.yearToDatePercent], rows: own.slice(0, count), fund, ...o });
}
/** The months by the fund that moved most in them, the largest first. */
export const bySize = (by) => MONTHS.map((m, i) => [i, D.leaders(m).find((l) => l.by === by || l.by === "both")]).filter(([, l]) => l).sort(([a, x], [b, y]) => Math.abs(by === "amount" ? y.cents : y.ratio) - Math.abs(by === "amount" ? x.cents : x.ratio) || b - a).map(([i]) => i);

/** What the list shows and in which order, and on a narrower page which gain. */
export function choices(parent, { narrow, fund = "All funds", sort = "Newest first", words = "Short" }) {
  const top = frame(parent, { name: "Choices", layout: narrow ? "v" : "h", gap: "space/3", cross: narrow ? "min" : "center" });
  text(top, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });
  const fields = narrow ? frame(top, { name: "Fields", layout: "h", gap: "space/3" }) : top;
  for (const [value, w] of [[fund, narrow ? 145 : 192], [sort, narrow ? 197 : 192]]) fix(instance(fields, C["Select field"], { Value: value }, narrow && w === 197 ? full : { width: w }), { name: "Value", type: "TEXT" }, { fontWeight: 600 });
  if (words) instance(narrow ? top : parent, C["Gain switch"], { Words: words }, full);
}
const YEARS = [...new Set(MONTHS.map((m) => m.period.slice(0, 4)))].reverse();
export function aboutReports(parent, pad) {
  const s = sheet(parent, "About these reports", { pad, gap: "space/2-5" });
  text(s, "About these reports", "lead/semibold", "color/text", { name: "Heading" });
  for (const Label of ["Amount and percentage", "How the marks work"]) instance(s, C["Disclosure row"], { Label }, full);
}
export function notice(p, layout, thing) {
  fix(instance(p, C.Notice, { Layout: layout }, full), { name: "Message", type: "TEXT" }, { characters: `Sample ${thing}. Continue with Google to see your own months.` });
}

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"], clip: true });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body, "Stacked", "reports");
  choices(body, { narrow: true });
  for (const year of YEARS) yearCard(body, year);
  aboutReports(body, "space/3");
  instance(frame(body, { name: "Legal", layout: "h", main: "center" }), C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}
export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"], clip: true });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main, "Row", "reports");
  choices(main, { narrow: false, words: null });
  for (const year of YEARS) yearCard(main, year, { layout: "wide" });
  aboutReports(main, "space/4");
  return f;
}

export function popups() {
  const para = (p, s) => text(p, s, "small/regular", "color/muted", { fill: true });
  // the first line names the two marks and wears them, so it is set word by word and ends where its screen makes it end
  const marks = (b, phone) => {
    const words = frame(b, { name: "Words", layout: "v", gap: "space/0" }), first = frame(words, { name: "First line", layout: "h", gap: "space/1" });
    const mark = (s, look) => text(frame(first, { name: "Pill " + s, layout: "h", sizingH: "hug", pad: ["space/0", "space/1"], radius: "shape/sm", ...look }), s, "small/regular", "color/text");
    const [middle, rest] = phone ? ["", "the lowest, by the percentage of Month on month gain. Sorted by amount or by percentage, they mark the best and the lowest of all months by that."] : ["the lowest, by the percentage of", "Month on month gain. Sorted by amount or by percentage, they mark the best and the lowest of all months by that."];
    mark("Filled", { fill: "mark/best" });
    text(first, "marks the best month of each year and", "small/regular", "color/muted");
    mark("outlined", { stroke: "mark/worst" });
    if (middle) text(first, middle, "small/regular", "color/muted");
    if (rest) para(words, rest);
    para(b, "The month in progress is not ranked.");
  };
  const moves = (b) => {
    para(b, "Largest amount is the fund with the largest gain or loss in euros that month.");
    para(b, "Largest percentage is the fund whose own gain or loss was the largest percentage, however much you hold of it.");
    para(b, "Where one fund is both, it says only Largest.");
  };
  return [["Amount and percentage", moves], ["How the marks work", marks]].map(([title, fill]) => ({ title, phone: popup(null, "Phone", title, fill, { tall: false }), desktop: popup(null, "Desktop", title, fill, { tall: false }) }));
}
