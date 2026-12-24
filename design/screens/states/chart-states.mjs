// Reading a date on a chart, and the charts while amounts are hidden.
import * as D from "../../system/data.mjs";
import { value, shortRange } from "../fund.mjs";
import { monthlyChange, fundValues } from "../sections.mjs";
import { DATA, CLEAN, CLEAN_PRICE, line, facts, size } from "./fund-states.mjs";
import { card, heading, words, hint, full } from "../wrong-kit.mjs";

const TOTAL = [["Portfolio value", D.eur(D.latest.value)], ["Net invested", D.eur(D.latest.invested), true]];
const total = (o) => line("Performance", TOTAL, "total", o);
const SAID = DATA.phone.readings;

export const readingStates = [
  [["A month's close, pinned: line, dots, values, date and the reset button", total({ reading: "close" })], ["A statement inside the month", total({ reading: "statement" })]],
  [["A day between two statements", total({ reading: "estimated" })], ["Money moved between the statements: net invested is not known", total({ reading: "unknown" })]],
  [["A checkpoint", total({ reading: "checkpoint" })], ["A price", line("Price per share", CLEAN_PRICE, "cleanPrice", { reading: "priceHeld" })]],
  [["The date slider has the keyboard's focus", total({ reading: "close", focus: true })], ["Heard, not shown: a point that stands for several statements", (p, c) => {
    const s = card(c, p, "Explore dates");
    heading(s, "Explore dates");
    hint(s, "Use the slider to explore dates. Escape returns the chart to its default view.");
    // each is the slider's own spoken value, word for word
    for (const key of ["close", "estimated", "unknown", "checkpoint", "cleanIdle"]) words(s, SAID[key].spoken);
    words(s, "No observation");
  }]],
  [["Ranges a history of five months can fill", (p, c) => shortRange(card(c, p, "Range"), ["1M", "3M", "All"])]],
];

const masked = (figures) => figures.map(([series, , dashed]) => [series, D.hide(), dashed]);
export const hiddenStates = [
  [["Reading a chart", line("Performance", masked(TOTAL), "total", { reading: "close", hidden: true })], ["Reading a chart while a fund was sold", line("Performance", masked(CLEAN), "clean", { reading: "cleanIdle", hidden: true })]],
  [["Monthly change and By fund: percentages and bars stay", (p, c) => monthlyChange(p, { ...size(c), period: "2026-10-01", hidden: true })], ["Fund value card", (p, c) => value(p, !c.phone, full, facts(D.model.funds.find((f) => f.name === "Clean Energy"), "15 Dec 2026", { hidden: true }))]],
  [["Value of each fund", (p, c) => fundValues(p, { ...size(c), columns: c.phone ? 2 : 4, chartHeight: 220, hidden: true })], ["Price per share stays: it says nothing about how much you hold", line("Price per share", CLEAN_PRICE, "cleanPrice", { reading: "priceHeld" })]],
];
