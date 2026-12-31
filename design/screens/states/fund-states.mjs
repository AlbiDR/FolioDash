// One fund: sold, bought again, its ISIN, and what its charts show while nothing is held. The fund card, the charts and
// the figures are the Fund page's own; Clean Energy and Tech Growth are the demo funds with such a history.
import { readFileSync } from "node:fs";
import * as D from "../../system/data.mjs";
import { value, chart, para, history } from "../fund.mjs";
import { sheet } from "../sections.mjs";
import { words, full } from "../wrong-kit.mjs";

// Geometry and words of the running app: lines, marks, and what each reading says at a date.
export const DATA = JSON.parse(readFileSync(new URL("../../data/chart-readings.json", import.meta.url), "utf8"));
export const on = (c) => DATA[c.phone ? "phone" : "desktop"];
/** A reading's rows, with amounts masked when `hidden`. */
export const read = (c, name, o = {}) => { const r = on(c).readings[name]; return { ...r, ...o, rows: r.rows.map(([a, b]) => [a, o.hidden && b.endsWith("€") ? D.hide() : b]) }; };
export const size = (c) => ({ width: c.width, pad: c.phone ? "space/3" : "space/4", height: c.phone ? 200 : 300 });

const named = (name) => D.model.funds.find((f) => f.name === name);
/** A fund's own card, from the demo. hidden masks the amounts and leaves the percentages. */
export function facts(f, date, { hidden = false, isin = f.isin } = {}) {
  const l = f.latest, closed = f.status === "closed", split = !closed && l.closedGain !== 0;
  const amount = (cents, sign) => (hidden ? D.hide(sign ? cents : 0) : D.eur(cents, sign)), part = (r) => (r == null ? "-" : D.pct(r));
  return { date, isin, value: amount(l.value), ...(closed ? { invested: "Total invested" } : {}), net: amount(closed ? l.totalInvested : l.netInvested), gain: [closed ? "Total gain · closed" : "Total gain", amount(l.gain, true), part(l.gainPercent)],
    ...(split ? { parts: [["Open gain", amount(l.openGain, true)], ["Closed gain", amount(l.closedGain, true)]] } : {}),
    month: [amount(l.monthlyGain, true), part(l.monthlyGainPercent)], share: l.share === null ? "-" : D.pct(l.share, false), swatch: D.fundColor(f) };
}
const deep = (name, date, o, copy) => (p, c) => value(p, !c.phone, full, facts(named(name), date, o), copy);
const DEC = "15 December 2026";

export const CLEAN = [["Fund value", "7˙145,33€"], ["Net invested", "6˙531,64€", true]], CLEAN_PRICE = [["Value per share", "38,2549€"]];
const TECH = [["Fund value", "0,00€"], ["Net invested", "0,00€", true]], TECH_PRICE = [["Value per share", "12,7898€"]];
// A split, drawn by hand: the demo funds have none. The line stops and starts again, because the prices are of different shares.
const SPLIT = {
  value: ["M8,38C40,36 70,30 100,29", "M146,118C176,116 200,110 228,108C246,107 262,104 276,102"],
  rings: [[8, 38, 4], [54, 33, 4], [100, 29, 4], [146, 118, 4], [192, 112, 4], [228, 108, 4], [276, 102, 4.5]], points: [[54, 33, "statement"], [100, 29, "statement"], [192, 112, "statement"], [228, 108, "statement"]], diamonds: [],
  ticks: [[172, "0"], [118.67, "5"], [65.33, "10"], [12, "15"]], left: 8, right: 276, xlabels: [[54, "Aug 26"], [146, "Oct 26"], [228, "Nov 26"]],
};
const split = (hidden, says) => (p, c) => chart(p, "Value per share", [["Value per share", "6,56€"]], SPLIT, { ...size(c), says: says ?? `Your shares changed with no money moved on 31 October 2026${hidden ? "" : " (100 → 200)"}, so the line starts again there.` });
/** One of the charts at rest, or being read at a date (its name in chart-readings.json). */
export const line = (name, figures, key, { reading, hidden, focus } = {}) => (p, c) => chart(p, name, figures, on(c).charts[key], { ...size(c), hidden, ...(reading ? { reading: read(c, reading, { hidden, focus }), pinned: true } : {}) });

export const fundStates = [
  [["Fixing a mistake: pick the statement", (p, c) => history(p, c.phone, { picking: true })]],
  [["A statement was fixed: what stands above the list", (p, c) => history(p, c.phone, { saved: true })]],
  [["Sold and bought again: Gain in its two parts", deep("Clean Energy", DEC)], ["Its How it's measured", (p, c) => {
    const s = sheet(p, "Fund value: how it's measured", { pad: size(c).pad, gap: "space/2-5" });
    words(s, "Fund value: how it's measured", "lead/semibold");
    para(s, "Net invested is cash in minus cash out. Gain % is measured against it.");
    para(s, "Closed gain is the result your last full sale fixed. Open gain is what the fund has earned since you bought it again. Together they make Total gain.");
  }]],
  [["Sold: the gain is closed, over all the money paid in", deep("Tech Growth", "25 May 2022")], ["Known by its name alone: no ISIN line", deep("Gold", DEC, { isin: null })]],
  [["A published price is newer than the last statement: the date says Market", deep("Global Equity", "28 December 2026 · Market")]],
  [["ISIN copied", deep("Clean Energy", DEC, {}, "copied")], ["ISIN being copied", deep("Clean Energy", DEC, {}, "copying")]],
  [["ISIN not copied", deep("Clean Energy", DEC, {}, "failed")]],
  [["Sold in May 2024, bought again in June 2025: both lines at zero", line("Performance", CLEAN, "clean")], ["Reading a date while it was sold", line("Performance", CLEAN, "clean", { reading: "cleanIdle" })]],
  [["Value per share: a gap while it was sold", line("Value per share", CLEAN_PRICE, "cleanPrice")], ["Reading a date in the gap", line("Value per share", CLEAN_PRICE, "cleanPrice", { reading: "priceIdle" })]],
  [["Value per share: the shares doubled, and no money moved", split()], ["The same with amounts hidden", split(true)]],
  [["Value per share: the shares changed more than twice", split(false, "Your shares changed 40 times with no money moved, so the line starts again each time.")]],
  [["A fund that is sold: the charts end at the sale", line("Performance", TECH, "tech")], ["Its value per share", line("Value per share", TECH_PRICE, "techPrice")]],
];
