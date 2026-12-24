// Add a statement with a spreadsheet connected (import-view.tsx, saved-statements.tsx, manual/*). Mock values.
import { add, ref, frame, text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { guide, openHead } from "../import.mjs";
import * as P from "./parts.mjs";
import { questions, figure, found, FUNDS } from "./review.mjs";

function ways(p, phone) {
  const row = frame(p, { name: "Ways in", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  for (const [way, title, words] of [
    ["Bank file", "From a bank file", "The Excel file (.xlsx) of your holdings from Fideuram. Read in this browser, never uploaded. Saving stores what you reviewed in your own Google Sheet."],
    ["By hand", "By hand", "Type each fund's new value. Leave a fund empty when nothing changed."],
  ]) {
    const c = instance(row, C["Import choice"], { Way: way, Title: title, Body: words }, P.full);
    if (!phone) add("node.set", { ids: [ref(c)], sizingV: "fixed", height: 160, mainAlign: "spaceBetween" });
  }
}
function saved(body, phone, newest) {
  const s = P.sheet(body, "Saved statements", phone, { gap: "space/2" });
  P.h(s, "Saved statements");
  P.hint(s, `${newest ? 249 : 248} statements in your spreadsheet, newest first.`);
  const list = P.group(s, "List", "space/0");
  const rows = ["15", "13", "11", "9", "7", "5"].map((d) => [`${d} December 2026`, "8 funds"]);
  if (newest) rows.splice(0, 6, ["17 December 2026", "3 funds"], ...rows.slice(0, 5));
  for (const [d, n] of rows) P.fact(list, d, n);
  P.disclosure(s, "Month by month");
}
const json = (body) => P.disclosure(body, "Import an existing FolioDash JSON history file");
export function start(body, phone) {
  P.para(body, "Latest statement: 15 December 2026.");
  const w = P.sheet(body, "Add a statement", phone);
  ways(w, phone);
  P.disclosure(w, "How it works and what you need");
  instance(w, C["Disclosure row"], { Label: "Add earlier history" }, P.full);
  saved(body, phone);
  json(body);
}
/** The head of a step once something is chosen: the newest statement saved so far, and where the import stands. */
export function head(body, step, newest = "15 December 2026") {
  P.para(body, `Latest statement: ${newest}.`);
  P.trail(body, step);
}
function reviewTop(s, phone) {
  P.h(s, "Read from your file");
  P.para(s, "Check the date, then answer the one question below.");
  P.field(s, "Statement date", "17 December 2026", { help: "17 December 2026, from the file name.", box: phone ? {} : { sizingH: "fixed", w: 320 } });
  figure(s);
  found(s);
}
const review = (mode) => (body, phone) => {
  head(body, "Money");
  const s = P.sheet(body, "Review", phone);
  reviewTop(s, phone);
  questions(s, phone, { mode });
};
function savedNotice(body, phone) {
  P.para(body, "Latest statement: 17 December 2026.");
  P.trail(body, "Done");
  P.message(body, "success", { body: ["Statement for 17 December 2026 saved to your spreadsheet and checked."], actions: [["Add another", "Accent", 180], ["Back to Portfolio", "Secondary", 200]] }, phone);
  const w = P.sheet(body, "Add a statement", phone);
  ways(w, phone);
  P.disclosure(w, "How it works and what you need");
  instance(w, C["Disclosure row"], { Label: "Add earlier history" }, P.full);
  saved(body, phone, true);
}

function manualFund(p, phone, f, value) {
  const c = frame(p, { name: "Fund · " + f.name, layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
  text(c, f.name, "body/semibold", "color/text", { fill: true });
  P.hint(c, f.isin);
  const well = instance(c, C["Search field"], { Placeholder: value ?? f.last }, P.full);
  if (value) P.fix(well, { name: "Placeholder" }, { fill: { $var: "color/text" } });
  P.disclosure(c, "Advanced (optional)");
  const foot = frame(c, { name: "Foot", layout: "h", main: "spaceBetween", cross: "center" });
  P.status(foot, value ? "Recorded" : "Note", value ? "New value" : "Unchanged");
  instance(foot, C.Link, { Kind: "Action", Label: "Sold completely" });
}
function newFund(p) {
  const c = frame(p, { name: "New fund", layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
  text(c, "New fund 4", "body/semibold", "color/text", { fill: true });
  P.field(c, "Fund name", "Clean Energy");
  P.field(c, "ISIN", "XSDEMOCE0004", { help: P.ISIN_HELP });
  P.field(c, "Current value (EUR)", "1.000,00", { help: "Comma for decimals. Enter 0 explicitly for a zero value." });
  P.disclosure(c, "Advanced (optional)");
  P.link(c, "Remove fund");
}
function manual(body, phone) {
  head(body, "Values");
  const s = P.sheet(body, "Manual entry", phone);
  P.link(s, "Use an Excel file instead");
  P.h(s, "Values");
  P.para(s, "Type the new value of each fund. Leave a fund empty when its value is the same as on 15 Dec 2026.");
  P.field(s, "Statement date", "17 December 2026", { help: "The day these values are from. It is today unless you change it.", box: phone ? {} : { sizingH: "fixed", w: 320 } });
  const last = ["28.952,39", "10.257,52", "4.589,69"];
  const grid = frame(s, { name: "Funds", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  FUNDS.forEach((f, i) => manualFund(grid, phone, { ...f, last: last[i] }, i === 0 ? "29.104,20" : undefined));
  newFund(s);
  P.actions(s, phone, [["Add a new fund"]]);
  const total = frame(s, { name: "Total", layout: "h", main: "spaceBetween", cross: "baseline" });
  text(total, "4 funds", "small/regular", "color/muted");
  text(total, "44.951,41€", "body/semibold", "color/text");
  P.hint(s, "2 funds keep the value of the last statement. You will see this again before saving.");
  P.hint(s, "Nothing is saved until you confirm. Switching entry methods keeps this draft; reloading discards it.");
  P.actions(s, phone, [["Continue", "Accent", 180]]);
}
function manualReview(body, phone) {
  head(body, "Money");
  const s = P.sheet(body, "Check before saving", phone);
  P.h(s, "Check before saving");
  P.para(s, "17 December 2026 / 3 funds / 43.951,41€ / 2 funds at the last value", "color/text");
  P.link(s, "Back to values");
  const values = ["29.104,20€", "10.257,52€", "4.589,69€"];
  questions(s, phone, { mode: "quick", funds: FUNDS.map((x, i) => ({ ...x, value: values[i] })) });
}

export const states = [
  { page: "Import", title: "Connected, start", draw: start },
  { page: "Import", title: "Review, routine day", draw: review("quick") },
  { page: "Import", title: "Questions answered", draw: review("answered") },
  { page: "Import", title: "Saved", draw: savedNotice },
  { page: "Import", title: "Manual entry", draw: manual },
  { page: "Import", title: "Manual entry, check before saving", draw: manualReview },
];
