// Words of Portfolio's popups, copied from the app. The rows are the demo's own first months, each on its last day.
import { eur, kindOf, model } from "../system/data.mjs";

const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "31 January 2022", as a values table writes a day. */
export const dayName = (date) => `${+date.slice(8)} ${NAMES[date.slice(5, 7) - 1]} ${date.slice(0, 4)}`;
const first = { value: model.totals[0].value, invested: model.totals[0].invested };
export const performance = {
  title: "Performance: chart details",
  intro: "Portfolio value against net invested. Each point is the last day of a month. Where that day has no statement, it is an estimate.",
  help: ["Explore dates with the slider. Escape, or the reset icon beside the chart, returns it to its default view.",
    "Pick one or more lines to make them stand out. The scale stays the same. Lines between points are drawn smoothly, and a point that is an estimate says so."],
  recorded: "Every plotted date in the selected range. An empty cell means no observation for that series on that date.",
  rows: [[dayName(model.dates[0]), "Statement", eur(first.value), eur(first.invested)],
    ...model.months.slice(0, 9).map((month) => [dayName(month.date), kindOf(month), eur(month.value), eur(month.invested)])],
};
export const change = {
  title: "Month on month gain: chart details",
  intro: "Tap a bar to see that month, by fund. Each month runs from the last day of the month before to its own last day. The value on that day is your statement's, otherwise the market's, otherwise an estimate. The first month has no bar.",
  help: ["Explore months with the slider. Escape, or the reset icon beside the chart, returns it to its default view."],
  recorded: "Every plotted month in the selected range. An empty cell means the value is unavailable.",
  rows: model.months.slice(0, 11).map((month) => [dayName(month.date), kindOf(month), month.monthlyGain === null ? " " : eur(month.monthlyGain, true)]),
};
export const chartLinesNote = "Dotted line: net invested. A gap in a line means the fund was not held that month. With funds picked, the scale fits those funds and may not start at zero.";
export const returns = { title: "Returns: how they’re measured", body: "Each month is measured from the last day of the month before to its own last day: at your statement of that day, otherwise at the market’s prices, otherwise at an estimate. Money paid in or taken out counts at the statement that records it, so when it moved during a month, its percentage is an estimate." };
export const definitions = [
  ["Portfolio value", "What your funds are worth on the date shown: at the newest published prices, or on your latest bank statement. Cash in the account is not included."],
  ["Net invested", "Money you paid in, minus money you took out."],
  ["Total gain", "Portfolio value minus net invested. It includes profit already made on funds you sold."],
  ["Month on month gain", "How much the gain changed since the last day of the month before."],
  ["Year to date gain", "How much the gain changed since 31 December."],
  ["Year on year gain", "How much the gain changed since the last day of the same month last year."],
  ["Percentages", "Gain is divided by net invested, or by everything you paid in for a fund you have sold. Period percentages are time-weighted: money you add or take out counts at the statement that records it, so they show how your funds did, whatever your timing. None is a yearly rate."],
];
export const exact = [
  ["Portfolio value", "The bank's funds-only total, or your shares at the newest published prices when those are newer. Account cash is not included."],
  ["Net invested", "Cash paid in minus full proceeds received, including funds you have sold."],
  ["Total gain", "Value minus net invested. Includes results already realised from sold funds. The percentage is on net invested; it is not annualised."],
  ["Year to date gain", "Change in gain since 31 December, or this year's first January statement when nothing is known before it. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it."],
  ["Year on year gain", "Change in gain since the last day of the same month last year. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it."],
];
// about-data-card.tsx, under the exact definitions
export const definitionsNote = "Every month is measured to its exact last day: by a statement of that day, otherwise by the published prices of that day, otherwise by an estimate between the values around it. A dash means the figure cannot be calculated.";
