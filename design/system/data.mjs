// Synthetic demo portfolio (the app's demo model) and its formatting. No figure is typed by hand
// except the few that the live page shows and the model does not hold.
import { readFileSync } from "node:fs";
export const model = JSON.parse(readFileSync(new URL("../data/model.json", import.meta.url), "utf8"));
/** The comparison tables of Month by month: the last seven statements. The capture predates the app's true minus sign. */
export const months = JSON.parse(readFileSync(new URL("../data/months.json", import.meta.url), "utf8").replace(/"-(?=\d)/g, '"\u2212'));
const fmt = (v) => v.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace("-", "−");
export const eur = (cents, sign = false) => (sign && cents > 0 ? "+" : "") + fmt(cents / 100) + "€";
export const pct = (f, sign = true) => (sign && f > 0 ? "+" : "") + fmt(f * 100) + "%";

export const held = model.funds.filter((f) => f.status !== "closed");
export const fundColor = (f) => (held.includes(f) ? `fund/${held.indexOf(f) + 1}` : "color/muted");
export const fundsInOrder = ["Global Equity", "Emerging Markets", "Euro Bonds", "Clean Energy", "Global Small Caps", "Short-Term Bonds", "Gold", "AI and Robotics", "Tech Growth", "Listed Property"]
  .map((name) => model.funds.find((f) => f.name === name));
export const latest = model.totals.at(-1);
export const current = model.headline.current;
export const previous = model.headline.previous;
export const totalGain = model.kpis.find((k) => k.label === "Current gain");
export const movers = [...model.funds].sort((a, b) => b.latest.monthlyGain - a.latest.monthlyGain).slice(0, 5);
export const otherMovers = current.gain - movers.reduce((a, f) => a + f.latest.monthlyGain, 0);
export const demos = ["Typical, funds added and closed", "One fund", "Twelve funds", "A completely different set", "Three years of history", "A statement every week", "No statements yet"];
