// Reports away from the demo's newest month: the months that say something else, the list in its other orders and widths, and what stands there without one.
// Every figure is the demo model's.
import { instance } from "../../file/lib.mjs";
import * as D from "../../system/data.mjs";
import { card, heading, words, WHOLE, full } from "../wrong-kit.mjs";
import { C } from "../../parts/components.mjs";
import { bySize, choices, monthsCard, yearCard } from "../reports.mjs";
import { funds, steps, valueCard, whatChanged } from "../report.mjs";

const at = (period) => D.model.months.findIndex((m) => m.period.startsWith(period));
const FIRST = 0, LAST = D.model.months.length - 1, BOTH = at("2026-07"), ONE = at("2026-09"), DOWN = at("2026-05");
const value = (month, hidden) => (p, c) => valueCard(p, !c.phone, { at: month, hidden, box: c.phone ? full : { sizingH: "fixed", w: 360 } });
const change = (month, hidden) => (p, c) => whatChanged(p, c.width >= 674, { at: month, hidden }); // in the app the larger words start where the card is 40rem inside its edges
const step = (month) => (p, c) => steps(p, c.phone, month);
const holding = (o) => (p, c) => funds(p, c.phone ? { pad: "space/3", width: 358, columns: 1, count: 2, ...o } : { pad: "space/4", width: 1153, columns: 3, count: 3, ...o });
const list = (title, subtitle, rows, o) => (p, c) => monthsCard(p, { title, subtitle, rows, ...(c.width >= WHOLE ? { layout: "wide" } : {}), ...o });
const ordered = (by) => list("All months", `Largest ${by} first`, bySize(by).slice(0, 4), { dated: true, ordered: by });
const [EQUITY] = D.model.funds;
const oneFund = (p) => { choices(p, { narrow: true, fund: "Global Equity" }); yearCard(p, "2026", { fund: EQUITY, count: 4 }); };
const fundColumns = (p) => { choices(p, { narrow: false, fund: "Global Equity", words: null }); yearCard(p, "2026", { fund: EQUITY, layout: "fund", count: 4 }); };
const HIDDEN = (p, c) => yearCard(p, "2023", { count: 9, hidden: true, ...(c.width >= WHOLE ? { layout: "wide" } : {}) });
const notFound = (p, c) => {
  const s = card(c, p, "No report for this month");
  heading(s, "No report for this month");
  words(s, "Your history has nothing for March 2019.", "small/regular", "color/muted");
  instance(s, C["Disclosure row"], { Label: "See every month" }, full);
};
const middle = (p) => { choices(p, { narrow: false, words: "Long" }); yearCard(p, "2026", { layout: "middle", count: 4 }); };
const rowStates = [["A month under the pointer, pressed, and with the focus of a keyboard", (p) => { for (const state of ["Hover", "Pressed", "Focus"]) monthsCard(p, { title: "2026", rows: [57], state }); }]];

export const phone = [
  [["The month in progress: nothing after it", step(LAST)], ["The month in progress, without money in or out", change(LAST)], ["The month in progress, on its newest statement", value(LAST)]],
  [["The first month: nothing to step back to", step(FIRST)], ["The first month: nothing to compare with", change(FIRST)], ["The first month: no year on year", value(FIRST)]],
  [["A month that is over, with money both ways", change(BOTH)], ["A month with money in", change(ONE)]],
  [["No statement in the month, or sample data: no Edit", holding({ at: ONE, editable: false })], ["Ordered by the amount of the month", holding({ sort: "by amount" })]],
  [["Editing: pick a fund of the month's own statement", holding({ at: LAST, picking: true })], ["A change was saved: what stands above the funds", holding({ at: LAST, saved: true })]],
  [["Ordered by amount: one list, each month with its year", ordered("amount")], ["Ordered by percentage", ordered("percentage")]],
  [["One fund", oneFund]], rowStates,
  [["Amounts hidden: percentages stay", value(BOTH, true)], ["Amounts hidden: what changed", change(BOTH, true)], ["Amounts hidden: only the percentage marks stay", HIDDEN]],
  [["No report for the month of the address", notFound]],
];
export const desktop = [
  [["The month in progress: nothing after it", step(LAST), WHOLE]],
  [["The month in progress, on its newest statement", value(LAST), 360], ["The month in progress, without money in or out", change(LAST), 769]],
  [["The first month: nothing to step back to", step(FIRST), WHOLE]],
  [["The first month: no year on year", value(FIRST), 360], ["The first month: nothing to compare with", change(FIRST), 769]],
  [["A month that is over, with its year on year down", value(DOWN), 360], ["A month that is over, with money both ways", change(BOTH), 769]],
  [["No statement in the month, or sample data: no Edit", holding({ at: ONE, editable: false }), WHOLE]],
  [["Ordered by the amount of the month", holding({ sort: "by amount" }), WHOLE]],
  [["Editing: pick a fund of the month's own statement", holding({ at: LAST, picking: true }), WHOLE]],
  [["A change was saved: what stands above the funds", holding({ at: LAST, saved: true }), WHOLE]],
  [["Ordered by amount: one list, each month with its year", ordered("amount"), WHOLE]],
  [["Ordered by percentage", ordered("percentage"), WHOLE]],
  [["With less room the funds stand beside the month, and one gain is chosen", middle, 820]],
  [["One fund with the same room: all its gains, each in its column", fundColumns, 820]],
  [["One fund, where the page is narrow", oneFund, 390], ...rowStates.map(([says, draw]) => [says, draw, 390])],
  [["Amounts hidden: percentages stay", value(BOTH, true), 360], ["Amounts hidden: what changed", change(BOTH, true), 769]],
  [["Amounts hidden: only the percentage marks stay", HIDDEN, WHOLE]],
  [["No report for the month of the address", notFound]],
];
