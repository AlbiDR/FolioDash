// Synthetic demo portfolio (the app's demo model) and its formatting. No figure is typed by hand
// except the few that the live page shows and the model does not hold.
import { readFileSync } from "node:fs";
import { fundColors } from "../../src/interfaces/web/features/overview/model/fund-colors.ts";
import { largestMoves } from "../../src/interfaces/web/features/overview/model/reports/largest-moves.ts";
export const model = JSON.parse(readFileSync(new URL("../data/model.json", import.meta.url), "utf8"));
const fmt = (v) => {
  if (!Number.isFinite(v)) throw new Error("A figure is missing from data/model.json.");
  return v.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replaceAll(".", "\u02d9").replace("-", "−");
};
export const eur = (cents, sign = false) => (sign && cents > 0 ? "+" : "") + fmt(cents / 100) + "€";
/** An amount while amounts are hidden: its sign stays. */
export const hide = (cents = 0) => (cents > 0 ? "+" : cents < 0 ? "−" : "") + "••••€";
export const pct = (f, sign = true) => (sign && f > 0 ? "+" : "") + fmt(f * 100) + "%";

export const held = model.funds.filter((f) => f.status !== "closed");
/** The app's own rule. The sample has two sold funds, so each has one end of the grays; a shade between them is mixed by the browser and has no variable. */
export function fundColor(f) {
  const color = fundColors(model.funds).get(f.isin);
  if (color.kind === "held") {
    if (color.of !== 8) throw new Error("The fund variables are the set for eight held funds.");
    return `fund/${color.slot}`;
  }
  if (color.shade !== 0 && color.shade !== 1) throw new Error(`${f.name}: no variable holds a gray between the two ends`);
  return color.shade === 0 ? "fund/sold-strong" : "fund/sold-soft";
}
export const fundsInOrder = ["Global Equity", "Emerging Markets", "Euro Bonds", "Clean Energy", "Global Small Caps", "Short-Term Bonds", "Gold", "AI and Robotics", "Tech Growth", "Listed Property"]
  .map((name) => model.funds.find((f) => f.name === name));
export const latest = model.totals.at(-1);
export const current = model.headline.current;
export const previous = model.headline.previous;
export const totalGain = model.kpis.find((k) => k.label === "Total gain");
/** What a month's value stands on, in the app's words (month-kind.ts). */
export const kindOf = (month) => (month.market === null ? "Statement" : month.market.priced === 0 ? "Estimated" : "Market");
export const monthOf = (period) => model.months.find((m) => m.period === period);
/** The portfolio as it stood on a statement date: its totals, its gain and the funds it held. */
export const at = (date) => {
  const i = model.dates.indexOf(date), { value, invested } = model.totals[i];
  return { value, invested, gain: { amount: value - invested, percent: (value - invested) / invested }, funds: model.funds.filter((f) => f.values[i] > 0).length };
};
/** A month by fund, as the app picks it (month-change.ts): the five biggest moves up or down, then the rest in one row. isin is null for that row; percent is null for it and for a fund not held the whole month. size is the bar's share of its side, never under 6%. */
export const moves = (month) => {
  const name = (isin) => model.funds.find((f) => f.isin === isin).name;
  const all = month.funds.filter((f) => f.monthlyGain !== null).map((f) => ({ isin: f.isin, name: name(f.isin), gain: f.monthlyGain, percent: f.monthlyGainPercent })).sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain));
  const rest = all.slice(5), rows = all.slice(0, 5);
  if (rest.length) rows.push({ isin: null, name: `${rest.length} others`, gain: rest.reduce((a, f) => a + f.gain, 0), percent: null });
  const most = Math.max(...rows.map((r) => Math.abs(r.gain)));
  return rows.map((r) => ({ ...r, size: Math.max(0.06, Math.abs(r.gain) / most) }));
};
/** The fund that moved a month most by its amount and the one that moved most itself, as the app finds them: [what it leads by, name, cents, share]. One line where one fund is both. */
export const leaders = (month) => {
  const { amount, percentage } = largestMoves(month), line = (by, { isin, cents, ratio }) => ({ by, name: model.funds.find((f) => f.isin === isin).name, cents, ratio });
  if (!amount) return [];
  return amount.isin === percentage?.isin ? [line("both", amount)] : [line("amount", amount), ...(percentage ? [line("percentage", percentage)] : [])];
};
/** What the statements of a month say was paid in and taken out: how far each fund's net invested went since the statement before. */
export const moneyOf = (month) => {
  let paid = 0, received = 0;
  model.dates.forEach((date, i) => {
    if (i === 0 || date.slice(0, 7) !== month.period.slice(0, 7)) return;
    for (const { netInvested, values } of model.funds) { if (!values[i] && !values[i - 1]) continue; const moved = (netInvested[i] ?? 0) - (netInvested[i - 1] ?? 0); if (moved > 0) paid += moved; else received -= moved; }
  });
  return { paid, received };
};
/** The funds as they stood at the end of a month, held ones first: the same funds, with that day's figures in `latest`. */
export const fundsAt = (month) => month.funds.flatMap(({ isin, status, point }) => (point ? [{ ...model.funds.find((f) => f.isin === isin), status, latest: { ...point } }] : []));
export const demos = ["Typical, funds added and closed", "One fund", "Twelve funds", "A completely different set", "Three years of history", "A statement every week", "No statements yet"];

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Tue 1 Sep" in full: "Tuesday 1 September". The app writes a day so wherever it fits (Length Stages). */
export const wholeDay = (day) => day.split(" ").map((word) => [...WEEKDAYS, ...MONTH_NAMES].find((name) => word.length === 3 && name.startsWith(word)) ?? word).join(" ");
