// Month by month away from the newest statement: one that closes the month before, the marks, a new year, hidden amounts.
// Every figure is the demo model's; the marks are the app's own ranking (features/overview/model/row-marks.ts).
import { text } from "../../file/lib.mjs";
import * as D from "../../system/data.mjs";
import { card, heading, fix, WHOLE } from "../wrong-kit.mjs";
import { funds, picker, statement, table } from "../months.mjs";

const { months, labels, dates } = D.model;
const labelOf = (m) => labels[dates.indexOf(m.date)];
const brief = (date) => `${+date.slice(8)} ${new Date(date + "T00:00:00Z").toLocaleString("en-GB", { month: "short", timeZone: "UTC" }).slice(0, 3)} ${date.slice(0, 4)}`;
/** As the app names a statement in its list, its picker and its card. */
const nameOf = (m) => brief(m.date) + (labelOf(m).kind === "closes-previous-month" ? ` · closes ${labelOf(m).short.slice(0, 3)}` : "");
const M = "••••€";
const money = (v, hidden) => (v === null ? "-" : hidden ? (v > 0 ? "+" : v < 0 ? "\u2212" : "") + M : D.eur(v, true));
const part = (v) => (v === null ? "-" : D.pct(v));

const CHOSEN = 15, LOWEST = 13; // 1 May 2023, which holds the best month, and 28 February 2023, which holds the lowest year on year
const at = months[CHOSEN];
const now = (hidden) => ({ date: nameOf(at), value: hidden ? M : D.eur(at.value), invested: hidden ? M : D.eur(at.value - at.gain),
  gain: [money(at.gain, hidden), part(at.gainPercent)], month: [money(at.monthlyGain, hidden), part(at.monthlyGainPercent)],
  year: [money(at.yearToDateGain, hidden), part(at.yearToDatePercent)], before: [money(at.yearOverYearGain, hidden), part(at.yearOverYearPercent)] });
function chosen(p, c, hidden) {
  const i = statement(p, !c.phone, c.phone ? { sizingH: "fill" } : { sizingH: "fixed", w: 360 }, now(hidden));
  fix(i, { type: "TEXT", text: part(at.yearOverYearPercent) }, { fill: { $var: "color/hero-loss" } }); // more came in than was gained, so the share fell
}

const ROWS = [["Total gain", "gain", "gainPercent"], ["Month on month", "monthlyGain", "monthlyGainPercent"], ["Year to date", "yearToDateGain", "yearToDatePercent"], ["Year on year", "yearOverYearGain", "yearOverYearPercent"]];
/** Seven months with `last` as the chosen one. */
function compared(p, c, last, hidden = false) {
  const seven = months.slice(last - 6, last + 1), s = card(c, p, "Compare all months");
  heading(s, "Compare all months");
  table(s, c.phone ? "Narrow" : "Wide", "Portfolio", [["Portfolio value", seven.map((m) => (hidden ? M : D.eur(m.value))), null],
    ...ROWS.map(([name, amount, percent]) => [name, seven.map((m) => money(m[amount], hidden)), seven.map((m) => part(m[percent]))])],
    { colored: true, heads: seven.map((m) => labelOf(m).short), first: last - 6, hidden });
  text(s, "Sold funds still count in Net invested and Total gain, with what they gained or lost. That is why the funds here do not add up to the Net invested above.", "caption/regular", "color/muted", { fill: true });
  text(s, "A dash means that nothing was held, or that the figure cannot be calculated from the statements recorded. Averages are not shown yet.", "caption/regular", "color/muted", { fill: true });
}
const PICK = { date: nameOf(at), at: `Month ${CHOSEN + 1} of ${months.length}`, steps: ["Rest", "Rest", "Rest"] };
/** The Funds card once Edit is pressed, and after a change is saved. Four funds are enough to show either. */
const edited = (o) => (p, c) => funds(p, c.phone ? { pad: "space/3", inner: 324, columns: 1, count: 4, ...o } : { pad: "space/4", inner: 1103, columns: 3, count: 6, ...o });
const PICKING = ["Editing: pick a fund of the statement shown", edited({ picking: true })], SAVED = ["A change was saved: what stands above the funds", edited({ saved: true })];

export const phone = [
  [["A statement that closes the month before", (p, c) => chosen(p, c, false)], ["The picker carries the same name", (p) => picker(p, false, PICK)]],
  [PICKING, SAVED],
  [["Best month, filled", (p, c) => compared(p, c, CHOSEN)], ["Lowest month, outlined", (p, c) => compared(p, c, LOWEST)]],
  [["Amounts hidden: percentages stay", (p, c) => chosen(p, c, true)], ["Amounts hidden: only the percentage marks stay", (p, c) => compared(p, c, CHOSEN, true)]],
];
export const desktop = [
  [["A statement that closes the month before", (p, c) => chosen(p, c, false)], ["The picker carries the same name", (p) => picker(p, true, PICK, { sizingH: "fixed", w: 360 })]],
  [["Amounts hidden: percentages stay", (p, c) => chosen(p, c, true)]],
  [[...PICKING, WHOLE]],
  [[...SAVED, WHOLE]],
  [["Best month filled, lowest outlined, and a rule where a new year starts", (p, c) => compared(p, c, CHOSEN), WHOLE]],
  [["Amounts hidden: only the percentage marks stay", (p, c) => compared(p, c, CHOSEN, true), WHOLE]],
];
