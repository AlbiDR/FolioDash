// Month by month away from the newest month: an earlier one on an estimate, the marks, a new year, hidden amounts.
// Every figure is the demo model's; the marks are the app's own ranking (features/overview/model/row-marks.ts).
import { text } from "../../file/lib.mjs";
import * as D from "../../system/data.mjs";
import { card, heading, fix, WHOLE } from "../wrong-kit.mjs";
import { figuresOf, funds, monthCard, picker, table } from "../months.mjs";
import { dayName } from "../popup-text.mjs";

const { months } = D.model;
const LONG = (m) => dayName(m.date).replace(/^\d+ /, "");
const M = "••••€";
const money = (v, hidden) => (v === null ? "-" : hidden ? (v > 0 ? "+" : v < 0 ? "\u2212" : "") + M : D.eur(v, true));
const part = (v) => (v === null ? "-" : D.pct(v));

const CHOSEN = 15, LOWEST = 13; // April 2023, which holds the best month, and February 2023, which holds the lowest year on year
const at = months[CHOSEN];
const now = (hidden) => figuresOf(at, (v) => money(v, hidden), (v) => (hidden ? M : D.eur(v)));
function chosen(p, c, hidden) {
  const i = monthCard(p, !c.phone, c.phone ? { sizingH: "fill" } : { sizingH: "fixed", w: 360 }, now(hidden));
  fix(i, { type: "TEXT", text: part(at.yearOverYearPercent) }, { fill: { $var: "color/hero-loss" } }); // more came in than was gained, so the share fell
}

const ROWS = [["Total gain", "gain", "gainPercent"], ["Month on month", "monthlyGain", "monthlyGainPercent"], ["Year to date", "yearToDateGain", "yearToDatePercent"], ["Year on year", "yearOverYearGain", "yearOverYearPercent"]];
/** Seven months with `last` as the chosen one. */
function compared(p, c, last, hidden = false) {
  const seven = months.slice(last - 6, last + 1), s = card(c, p, "Compare all months");
  heading(s, "Compare all months");
  table(s, c.phone ? "Narrow" : "Wide", "Portfolio", [["Portfolio value", seven.map((m) => (hidden ? M : D.eur(m.value))), null],
    ...ROWS.map(([name, amount, percent]) => [name, seven.map((m) => money(m[amount], hidden)), seven.map((m) => part(m[percent]))])],
    { colored: true, heads: seven.map((m) => LONG(m)), first: last - 6, hidden });
  text(s, "Sold funds still count in Net invested and Total gain, with what they gained or lost. That is why the funds here do not add up to the Net invested above.", "caption/regular", "color/muted", { fill: true });
  text(s, "A dash means that nothing was held, or that the figure cannot be calculated. Averages are not shown yet.", "caption/regular", "color/muted", { fill: true });
}
const PICK = { date: LONG(at), at: `Month ${CHOSEN + 1} of ${months.length}`, steps: ["Rest", "Rest", "Rest"] };
/** The Holdings card once Edit is pressed, and after a change is saved. Four funds are enough to show either. */
const edited = (o) => (p, c) => funds(p, c.phone ? { pad: "space/3", width: 358, columns: 1, count: 4, ...o } : { pad: "space/4", width: 1153, columns: 3, count: 6, ...o });
const PICKING = ["Editing: pick a fund of the month's own statement", edited({ picking: true })], SAVED = ["A change was saved: what stands above the funds", edited({ saved: true })];

export const phone = [
  [["An earlier month, on its last day", (p, c) => chosen(p, c, false)], ["The picker names the month", (p) => picker(p, false, PICK)]],
  [PICKING, SAVED],
  [["Best month, filled", (p, c) => compared(p, c, CHOSEN)], ["Lowest month, outlined", (p, c) => compared(p, c, LOWEST)]],
  [["Amounts hidden: percentages stay", (p, c) => chosen(p, c, true)], ["Amounts hidden: only the percentage marks stay", (p, c) => compared(p, c, CHOSEN, true)]],
];
export const desktop = [
  [["An earlier month, on its last day", (p, c) => chosen(p, c, false)], ["The picker names the month", (p) => picker(p, true, PICK, { sizingH: "fixed", w: 360 })]],
  [["Amounts hidden: percentages stay", (p, c) => chosen(p, c, true)]],
  [[...PICKING, WHOLE]],
  [[...SAVED, WHOLE]],
  [["Best month filled, lowest outlined, and a rule where a new year starts", (p, c) => compared(p, c, CHOSEN), WHOLE]],
  [["Amounts hidden: only the percentage marks stay", (p, c) => compared(p, c, CHOSEN, true), WHOLE]],
];
