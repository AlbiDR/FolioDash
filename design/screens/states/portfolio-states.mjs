// Portfolio: what its cards show in the months, funds and choices the page itself does not draw.
import { V, frame, text, rect, instance } from "../../file/lib.mjs";
import { C, glass } from "../../parts/components.mjs";
import * as D from "../../system/data.mjs";
import { intro, tabs, demos, fundCard, fundShares, monthlyChange, monthlyReturns, fundValues } from "../sections.mjs";
import { compareAll, keys } from "../popups.mjs";
import * as W from "../popup-text.mjs";
import { portfolioAttention } from "../wrong-connect.mjs";
import { size } from "./fund-states.mjs";
import { card, heading, words, hint, none, fix, full } from "../wrong-kit.mjs";

const COMPARED = ["Global Equity", "Emerging Markets", "Euro Bonds"], COMPARED_SCALE = [2000, 40000, [2000, 10000, 20000, 30000, 40000]]; // the scale is the app's for these three
const fund = (name) => D.model.funds.find((f) => f.name === name);
const inner = (c) => c.width - (c.phone ? 34 : 50); // the sheet's pads and its edge
const worth = (month) => (p, c) => instance(p, C["Value card"], { Layout: c.phone ? "Phone" : "Desktop", Month: month }, full);
/** The value card of someone the app reminds: the latest statement is of 11 November, the date in the notice above it. */
function reminded(p, c) {
  const now = D.at("2026-11-11"), october = D.monthOf("2026-10-01"), gain = now.gain.amount - october.gain, begun = D.at("2026-11-01");
  // the statement of 1 November records money paid in, and none moved after it
  const percent = (1 + (begun.gain.amount - october.gain) / october.value) * (1 + (now.gain.amount - begun.gain.amount) / begun.value) - 1;
  const card = instance(p, C["Value card"], { Layout: c.phone ? "Phone" : "Desktop", Month: "So far", Figure: D.eur(now.value), Meta: `11 Nov 2026 · ${now.funds} funds` }, full);
  // each figure takes the color of its own direction, which can differ from the one the card was drawn with
  const row = (was, [amount, percent]) => [[D.eur(was.amount ?? was.gain, true), D.eur(amount, true)], [D.pct(was.percent), D.pct(percent)]].forEach(([has, characters]) =>
    fix(card, { type: "TEXT", text: has }, { characters, fill: V(amount < 0 ? "color/hero-loss" : "color/hero-gain") }));
  row(D.totalGain, [now.gain.amount, now.gain.percent]);
  row(D.current, [gain, percent]);
  row(D.previous, [october.monthlyGain, october.monthlyGainPercent]);
}
/** The value card on a published price newer than the last statement: the same money put in, at the newest value (made-up prices). */
function priced(p, c) {
  const last = D.at(D.model.dates.at(-1)), up = 5232, gain = last.gain.amount + up, so = D.current.gain + up;
  const card = instance(p, C["Value card"], { Layout: c.phone ? "Phone" : "Desktop", Month: "So far", Figure: D.eur(last.value + up), Meta: `28 December 2026 · Market · ${last.funds} funds` }, full);
  const row = (was, [amount, percent]) => [[D.eur(was.amount ?? was.gain, true), D.eur(amount, true)], [D.pct(was.percent), D.pct(percent)]].forEach(([has, characters]) => fix(card, { type: "TEXT", text: has }, { characters }));
  row(last.gain, [gain, gain / last.invested]);
  row(D.current, [so, so / (last.value - D.current.gain)]); // no money moved since 30 November
}
const month = (period, o) => (p, c) => monthlyChange(p, { ...size(c), period, ...o });
const june = D.model.months.find((m) => m.period === "2026-06-01");

// holdings-sort.ts, in its order; the first is the one in use
const SORTS = ["Default order", "Fund, A to Z", "Value, highest first", "Share, highest first", "Gain %, highest first", "Gain %, lowest first", "Gain, highest first", "Net invested, highest first"];

function holdingsHead(c, s, count, sort) {
  const head = frame(s, { name: "Head", layout: "h", main: "spaceBetween", cross: "min" });
  const names = frame(head, { name: "Names", layout: "v", gap: "space/0", sizingH: "hug" });
  text(frame(names, { name: "Heading line", layout: "h", h: 36, sizingH: "hug" }), "Holdings", "lead/semibold", "color/text", { name: "Heading" });
  text(names, count, "small/regular", "color/muted");
  if (sort) instance(head, C["Sort control"], { Value: sort });
}

export const portfolioStates = [
  [["The month's last day is known: one row, named after it", worth("Closed")], ["A published price is newer than the last statement: the date says Market", priced]],
  [["The first statement: nothing to compare yet", worth("First")], ["What needs attention stands after the intro, above the value card", (p, c) => {
    intro(p);
    portfolioAttention(c, p);
    reminded(p, c);
  }]],
  [["A fund whose bank name is longer than the name shown", (p, c) => {
    fundCard(p, fund("Global Equity"), { width: c.width, fullName: "Demo Global Equity Fund, Class R Accumulating", Name: "Demo Global Equity" });
    fundCard(p, fund("Emerging Markets"), { width: c.width });
  }], ["Pointing at a fund: its share stands out, the others step back", (p, c) => {
    const s = card(c, p, "Holdings");
    holdingsHead(c, s, "8 held · 2 closed", "Default");
    fundShares(s, inner(c), "Emerging Markets");
    fundCard(s, fund("Emerging Markets"), { width: inner(c), state: "Hover" });
  }]],
  [["An earlier month, chosen by its bar: a fund that fell goes left, in red", month("2025-10-01")], ["A month in which every held fund fell", month("2022-11-01")]],
  [["A fund bought during the month has no percentage, and still opens", month("2022-07-01")], ["A row that opens its fund: pointed at, pressed, and with the keyboard's focus", (p, c) => {
    const s = card(c, p, "By fund"), rows = frame(s, { name: "Rows", layout: "v", gap: "space/4" });
    const row = D.moves(D.model.months.at(-1))[0], side = Math.floor((inner(c) - 4 - 8) / 2);
    for (const state of ["Hover", "Pressed", "Focus"]) {
      const i = instance(rows, C["Mover row"], { Result: "Gain", Opens: "Fund", Interaction: state, Name: row.name, Amount: D.eur(row.gain, true), Percent: D.pct(row.percent) }, full);
      for (const [name, width] of [["Feedback", inner(c) + 16], ["Loss side", side], ["Gain side", side], ["Fill", side]]) fix(i, { name }, { width });
    }
  }]],
  [["The funds do not add up to the month: By fund is left out", month(undefined, { byFund: false })], ["No month to show", (p, c) => {
    const s = card(c, p, "Month on month gain");
    heading(s, "Month on month gain");
    none(s, "No month has a figure to show yet.");
  }]],
  [["Three funds picked and read together: the scale fits them, the other lines go and their names step back", (p, c) => fundValues(p, { ...size(c), columns: c.phone ? 2 : 4, chartHeight: 260, picked: COMPARED, scale: COMPARED_SCALE, read: 30 })], ["Compare funds, with those three picked", (p, c) => {
    const s = card(c, p, "Compare funds");
    heading(s, "Compare funds");
    keys(s, D.model.funds.map((f) => [f.name, D.fundColor(f)]), inner(c), COMPARED);
    hint(s, W.chartLinesNote);
  }]],
  [["The eight orders: the words of the list the system opens", (p, c) => {
    // the list's own spoken name stands over it: nothing of it is drawn by the app, and it is no part of the Holdings card
    const s = card(c, p, "Sort holdings");
    heading(s, "Sort holdings");
    SORTS.forEach((label, i) => {
      if (i) rect(s, { name: "Divider", fill: "edge/divider", w: inner(c), h: 1, sizingH: "fill" });
      words(s, label, i ? "small/regular" : "small/semibold", i ? "color/text" : "color/accent");
    });
  }], ["One fund: nothing to sort or search", (p, c) => {
    const s = card(c, p, "Holdings"), one = { value: 1248774, netInvested: 1100000, gain: 148774, gainPercent: 148774 / 1100000, share: 1 }; // the demo "One fund"
    holdingsHead(c, s, "1 held · 0 closed");
    fundShares(s, inner(c), undefined, [{ ...fund("Global Equity"), latest: one }]);
    fundCard(s, { ...fund("Global Equity"), latest: one }, { width: inner(c), Name: "Demo Global Equity" });
  }]],
  [["Half a year without a return is left out", (p, c) => monthlyReturns(p, { ...size(c), columns: 6, years: [{ year: 2026, percent: june.yearToDatePercent, until: 6 }] })], ["Where Recent fund history and Definitions end", (p, c) => {
    const recent = card(c, p, "Recent fund history");
    heading(recent, "Recent fund history");
    compareAll(recent);
    const terms = card(c, p, "Definitions");
    heading(terms, "Definitions");
    const [term, meaning] = W.exact.at(-1);
    instance(terms, C.Definition, { Term: term, Meaning: meaning }, full);
    hint(terms, W.definitionsNote);
  }]],
  [["Scrolled to Holdings: the tabs stay, and the share bar docks under them", (p, c) => {
    const bar = frame(p, { name: "Section bar", layout: "v", gap: "space/2", pad: "space/2", cross: "center", ...glass });
    tabs(bar, c.phone, "Holdings");
    fundShares(bar, c.phone ? c.width - 18 : 384, undefined, undefined, true);
  }], ["Demo portfolios, closed as the page opens", (p, c) => demos(p, { width: c.width, pad: size(c).pad, open: false })]],
];
