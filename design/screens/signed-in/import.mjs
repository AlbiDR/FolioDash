// Add a statement with a spreadsheet connected (import-view.tsx, saved-statements.tsx, manual/*). Mock values.
import { add, run, ref, frame, text, instance, decorate, drawings } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { ways, JSON_ROW } from "../import.mjs";
import * as P from "./parts.mjs";
import { questions, figure, found, day, FUNDS } from "./review.mjs";

/** An icon button for an icon its set has no variant for. */
function iconButton(p, icon, name) {
  const b = instance(p, C["Icon button"], { Icon: "close" }, { name });
  const inside = { $ref: run("node.find", { root: ref(b), type: "INSTANCE" }), field: "ids/0" };
  add("instance.swap", { ids: [inside], component: ref(drawings["Icon/" + icon]) });
  add("node.set", { ids: [inside], name: "Icon/" + icon });
}
/** A quiet link at the right end of a line: its words end on the edge, as P.link's start on it. */
function linkAtEnd(p, label) {
  decorate(instance(p, C.Link, { Kind: "Action", Label: label }), { pad: ["space/0", "space/0", "space/0", "space/2"] });
}
/** One saved statement, with its two changes (statement-row.tsx). */
function statementRow(p, date) {
  P.divider(p);
  const r = frame(p, { name: "Statement · " + date, layout: "h", gap: "space/2", pad: ["space/1", "space/0"] });
  const what = P.group(r, "Statement");
  text(what, date, "small/semibold", "color/text", { name: "Date" });
  text(what, "3 funds", "caption/regular", "color/muted", { name: "Funds" });
  instance(r, C.Link, { Kind: "Action", Label: "Replace" });
  iconButton(r, "trash", "Delete the statement of " + date);
}
function saved(body, phone, newest) {
  const s = P.sheet(body, "Saved statements", phone, { gap: "space/2" }), count = newest ? 249 : 248;
  P.h(s, "Saved statements");
  P.hint(s, `${count} statements in your spreadsheet, newest first.`);
  const list = P.group(s, "List", "space/0");
  for (const d of [...(newest ? [17] : []), 15, 13, 11, 9, 7, 5].slice(0, 6)) statementRow(list, `${d} December 2026`);
  P.link(s, `Show all ${count}`);
  instance(s, C["Disclosure row"], { Label: "Month by month" }, P.full);
}
const json = (body, phone) => P.disclosure(body, JSON_ROW, phone);
/** What stays on the page before and after a statement is saved: the ways in, the saved statements, the JSON file. */
function entry(body, phone, newest) {
  const w = P.sheet(body, "Add a statement", phone);
  ways(w, phone);
  P.disclosure(w, "How it works and what you need");
  instance(w, C["Disclosure row"], { Label: "Add earlier history" }, P.full);
  saved(body, phone, newest);
  json(body, phone);
}
export function start(body, phone) {
  P.para(body, "Latest statement: 15 December 2026.");
  entry(body, phone);
}
/** The head of a step once something is chosen: the newest statement saved so far, and where the import stands. */
export function head(body, step, newest = "15 December 2026") {
  P.para(body, `Latest statement: ${newest}.`);
  P.trail(body, step);
}
function reviewTop(s, phone) {
  P.h(s, "Read from your file");
  P.para(s, "Check the date, then answer the one question below.");
  day(s, phone, "Statement date", "17/12/2026", "17 December 2026, from the file name.");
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
  P.message(body, "success", { body: ["Statement for 17 December 2026 saved to your spreadsheet and checked."], actions: [["Add another", "Accent"], ["Back to Portfolio"]] }, phone);
  entry(body, phone, true);
}

function manualFund(p, phone, f, value) {
  const c = frame(p, { name: "Fund · " + f.name, layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
  text(c, f.name, "body/semibold", "color/text", { fill: true });
  P.hint(c, f.isin);
  const well = instance(c, C["Search field"], { Placeholder: value ?? f.last }, P.full);
  if (value) P.fix(well, { name: "Placeholder" }, { fill: { $var: "color/text" } });
  P.disclosure(c, "Advanced (optional)");
  const foot = frame(c, { name: "Foot", layout: "h", main: "spaceBetween", cross: "center" });
  P.status(foot, value ? "New" : "Not entered", value ? "New value" : "Unchanged"); // the app's tones: new, open
  linkAtEnd(foot, "Sold completely");
}
// typed by hand: two funds keep the last value, and the fourth is new
const ADDED = { name: "Clean Energy", isin: "XSDEMOCE0004", value: "1.000,00€", net: "0,00€", fresh: true }, TYPED = "44.951,41€";
function newFund(p, phone) {
  const c = frame(p, { name: "New fund", ...(phone ? {} : { w: 358 }), layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
  text(c, "New fund 4", "body/semibold", "color/text", { fill: true });
  P.field(c, "Fund name", ADDED.name);
  P.field(c, "ISIN", ADDED.isin, { help: P.ISIN_HELP });
  P.field(c, "Current value (EUR)", "1.000,00", { help: "Comma for decimals. Enter 0 explicitly for a zero value." });
  P.disclosure(c, "Advanced (optional)");
  linkAtEnd(frame(c, { name: "Foot", layout: "h", main: "max" }), "Remove fund");
}
function manual(body, phone) {
  head(body, "Values");
  const s = P.sheet(body, "Manual entry", phone);
  P.link(s, "Use an Excel file instead");
  P.h(s, "Values");
  P.para(s, "Type the new value of each fund. Leave a fund empty when its value is the same as on 15 Dec 2026.");
  day(s, phone, "Statement date", "17/12/2026", "The day these values are from. It is today unless you change it.");
  const last = ["28.952,39", "10.257,52", "4.589,69"];
  const grid = frame(s, { name: "Funds", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  FUNDS.forEach((f, i) => manualFund(grid, phone, { ...f, last: last[i] }, i === 0 ? "29.104,20" : undefined));
  newFund(s, phone); // on desktop the next cell of the same three columns
  P.actions(s, phone, [["Add a new fund"]]);
  const total = frame(s, { name: "Total", layout: "h", main: "spaceBetween", cross: "baseline", pad: "space/3", radius: "shape/md", stroke: "color/accent", fill: "color/surface-2" }); // ringed once every value is in
  text(total, "4 funds", "small/regular", "color/muted");
  text(total, TYPED, "body/semibold", "color/text");
  P.hint(s, "2 funds keep the value of the last statement. You will see this again before saving.");
  P.hint(s, "Nothing is saved until you confirm. Switching entry methods keeps this draft; reloading discards it.");
  P.actions(s, phone, [["Continue", "Accent", 180]]);
}
function manualReview(body, phone) {
  head(body, "Money");
  const s = P.sheet(body, "Check before saving", phone);
  P.h(s, "Check before saving");
  P.para(s, `17 December 2026 / 4 funds / ${TYPED} / 2 funds at the last value`, "color/text");
  P.link(s, "Back to values");
  const values = ["29.104,20€", "10.257,52€", "4.589,69€"];
  // a new fund ends the one-press day, so the app asks the whole question
  questions(s, phone, { mode: "asking", funds: [...FUNDS.map((x, i) => ({ ...x, value: values[i] })), ADDED] });
}

export const states = [
  { page: "Import", title: "Connected, start", draw: start },
  { page: "Import", title: "Review, routine day", draw: review("quick") },
  { page: "Import", title: "Questions answered", draw: review("answered") },
  { page: "Import", title: "Saved", draw: savedNotice },
  { page: "Import", title: "Manual entry", draw: manual },
  { page: "Import", title: "Manual entry, check before saving", draw: manualReview },
];
