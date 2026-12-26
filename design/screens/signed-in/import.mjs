// Add a statement with a spreadsheet connected (import-view.tsx, saved-statements.tsx, manual/*). Mock values.
import { frame, text, instance, decorate } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { ways, JSON_ROW } from "../import.mjs";
import * as P from "./parts.mjs";
import { questions, figure, found, day, FUNDS } from "./review.mjs";

/** A quiet link at the right end of a line: its words end on the edge, as P.link's start on it. */
function linkAtEnd(p, label) {
  decorate(instance(p, C.Link, { Kind: "Action", Label: label }), { pad: ["space/0", "space/0", "space/0", "space/2"] });
}
const SAVED = ["17", "15", "13", "11", "9", "7", "5", "3"].map((d) => `${d} December 2026`);
/** What replaces a row, or stands after the list, while a saved statement is being deleted or put back. */
const ask = (p, phone, title, body, yes, no, hintText) => P.message(p, "warning", { title, body, hintText, actions: [[yes, "Accent"], [no, "Secondary", , { Interaction: "Focus" }]] }, phone);
/**
 * The saved statements, newest first, six at a time. first: the newest one's date. asking: [date, words, outlook] of the
 * one whose delete button was pressed. after(box): what stands under the list once a statement was changed.
 */
function saved(body, phone, { first = "15 December 2026", count = 248, asking, after } = {}) {
  const s = P.sheet(body, "Saved statements", phone, { gap: "space/2" });
  P.h(s, "Saved statements");
  P.hint(s, `${count} statements in your spreadsheet, newest first.`);
  const list = P.group(s, "List", "space/0"), at = SAVED.indexOf(first);
  for (const date of SAVED.slice(at, at + 6)) {
    if (date !== asking?.[0]) { instance(list, C["Statement row"], { Date: date, Funds: "3 funds" }, P.full); continue; }
    P.divider(list);
    ask(frame(list, { name: "Question", layout: "v", gap: "space/0", pad: ["space/2", "space/0"] }), phone, `Delete the statement of ${date}?`, [asking[1]], "Yes, delete it", "Keep it", asking[2]);
  }
  after?.(s);
  P.link(s, `Show all ${count}`);
  instance(s, C["Disclosure row"], { Label: "Month by month" }, P.full);
}
/** The line that says what was changed, with its way back, or the question that takes the button's place. */
const takenBack = (phone, words, asked) => (s) => {
  const row = frame(s, { name: "Taken back", layout: phone || asked ? "v" : "h", gap: "space/2", cross: phone || asked ? "min" : "center" });
  P.para(row, words, "color/text");
  if (asked) ask(row, phone, ...asked); // under the line it answers, as wide as the list
  else P.button(row, phone, "Put it back");
};
const json = (body, phone) => P.disclosure(body, JSON_ROW, phone);
/** What stays on the page before and after a statement is saved: the ways in, the saved statements, the JSON file. */
function entry(body, phone, list) {
  const w = P.sheet(body, "Add a statement", phone);
  ways(w, phone);
  P.disclosure(w, "How it works and what you need");
  instance(w, C["Disclosure row"], { Label: "Add earlier history" }, P.full);
  saved(body, phone, list);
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
/** A file with something to review stands alone: one button back to another file, and nothing else beside the review. */
export const again = (body, phone, label = "Choose Excel files") => P.button(body, phone, label);
function reviewTop(s, phone, date = ["17/12/2026", "17 December 2026, from the file name."], funds, total) {
  P.h(s, "Read from your file");
  P.para(s, "Check the date, then answer the one question below.");
  day(s, phone, "Statement date", ...date);
  figure(s, total);
  found(s, funds, total);
}
const review = (mode) => (body, phone) => {
  head(body, "Money");
  again(body, phone);
  const s = P.sheet(body, "Review", phone);
  reviewTop(s, phone);
  questions(s, phone, { mode });
};
function savedNotice(body, phone) {
  P.para(body, "Latest statement: 17 December 2026.");
  P.trail(body, "Done");
  P.message(body, "success", { body: ["Statement for 17 December 2026 saved to your spreadsheet and checked."], actions: [["Add another", "Accent"], ["Back to Portfolio"]] }, phone);
  entry(body, phone, { first: "17 December 2026", count: 249 });
}

function manualFund(p, phone, f, value) {
  const c = frame(p, { name: "Fund · " + f.name, layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md",
    // a fund that keeps its last value stays a dashed, quieter box until something is typed
    ...(value ? { stroke: "edge/card", fill: "color/surface" } : { stroke: "edge/field", fill: "color/surface-2" }) });
  if (!value) P.fix(c, undefined, { dashes: [4, 4] });
  text(c, f.name, "body/semibold", "color/text", { fill: true });
  P.hint(c, f.isin);
  const well = instance(c, C["Search field"], { Placeholder: value ?? f.last }, P.full);
  if (value) P.fix(well, { name: "Placeholder" }, { fill: { $var: "color/text" } });
  instance(c, C["Disclosure row"], { Label: "Advanced (optional)", Chevron: value ? "Up" : "Down" }, P.full);
  if (value) { // opened: the last statement's figures in gray, which stay when left empty
    P.hint(c, "Leave these empty while they are the same as on the last statement. If money went in or out, you are asked for them next.");
    P.field(c, "Shares held", "245,318", { muted: true, help: "The number of shares, for example 12,5" });
    P.field(c, "Cost per share (EUR)", "45,67", { muted: true, help: "What one share cost you on average, in euros, for example 45,67" });
  }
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
// money moved in one fund: only that one is asked for its shares, and the others keep theirs
function manualMoved(body, phone) {
  head(body, "Money");
  const s = P.sheet(body, "Check before saving", phone);
  P.h(s, "Check before saving");
  P.para(s, "17 December 2026 / 3 funds / 43.951,41€ / 2 funds at the last value", "color/text");
  P.link(s, "Back to values");
  const values = ["29.104,20€", "10.257,52€", "4.589,69€"];
  questions(s, phone, { mode: "answered", shares: true, amounts: [["500,00", ""], ["", ""], ["", ""]], after: ["19.750,00€", "9.000,00€", "4.000,00€"], totalAfter: "32.750,00€", funds: FUNDS.map((x, i) => ({ ...x, value: values[i] })) });
}

/* ---------- a saved statement deleted, put back or replaced (saved/*.tsx) ---------- */
const changing = (list) => (body, phone) => {
  P.para(body, `Latest statement: ${list(phone).first ?? "15 December 2026"}.`);
  entry(body, phone, list(phone));
};
const deleteNewest = changing(() => ({ asking: ["15 December 2026", "Your figures go back to the statement before it. You can put it back afterwards."] }));
const deleteOlder = changing(() => ({ asking: ["9 December 2026", "3 later statements are recalculated. Money recorded in this one is counted in the next, and you can put it back afterwards.", "Net invested on 15 December 2026 stays 32.250,00€."] }));
const deleted = changing((phone) => ({ first: "13 December 2026", count: 247, after: takenBack(phone, "The statement of 15 December 2026 was deleted.") }));
const putBack = changing((phone) => ({ after: takenBack(phone, "The statement of 9 December 2026 was replaced.",
  ["Put back the statement of 9 December 2026?", ["It takes the place of the statement saved instead of it."], "Yes, put it back", "Leave it"]) }));

// the statement of 9 December was saved with a wrong value for Gold; the bank's file has the right one
const RIGHT = ["28.708,85€", "10.230,31€", "4.530,03€"].map((value, i) => ({ ...FUNDS[i], value })), RIGHT_TOTAL = "43.469,19€";
const replacing = (body, phone) => P.message(body, "warning", { title: "Replacing the statement of 9 December 2026",
  body: ["Add the right one below. Nothing changes until you save it. The statements after it are recalculated. Saved now:"],
  facts: RIGHT.map((f) => [f.name, f.name === "Gold" ? "4.350,03€" : f.value]), actions: [["Keep it as it is"]] }, phone);
function replaceStart(body, phone) {
  replacing(body, phone);
  const w = P.sheet(body, "Add a statement", phone);
  ways(w, phone, "Choose an Excel file");
  P.disclosure(w, "How it works and what you need");
  json(body, phone);
}
function replaceReview(body, phone) {
  P.trail(body, "Money");
  replacing(body, phone);
  again(body, phone, "Choose an Excel file");
  const s = P.sheet(body, "Review", phone);
  reviewTop(s, phone, ["09/12/2026", "9 December 2026, from the file name."], RIGHT, RIGHT_TOTAL);
  questions(s, phone, { mode: "answered", date: "9 December 2026", since: "7 December 2026", funds: RIGHT, outlook: "Net invested on 15 December 2026 changes from 32.250,00€ to 32.500,00€." });
}

export const states = [
  { page: "Import", title: "Connected, start", draw: start },
  { page: "Import", title: "Review, routine day", draw: review("quick") },
  { page: "Import", title: "Questions answered", draw: review("answered") },
  { page: "Import", title: "Saved", draw: savedNotice },
  { page: "Import", title: "Manual entry", draw: manual },
  { page: "Import", title: "Manual entry, check before saving", draw: manualReview },
  { page: "Import", title: "Manual entry, money moved", draw: manualMoved },
  { page: "Import", title: "Saved statements, delete the newest", draw: deleteNewest },
  { page: "Import", title: "Saved statements, delete an older one", draw: deleteOlder },
  { page: "Import", title: "Saved statements, deleted", draw: deleted },
  { page: "Import", title: "Saved statements, put one back", draw: putBack },
  { page: "Import", title: "Replace a statement, start", draw: replaceStart },
  { page: "Import", title: "Replace a statement, review", draw: replaceReview },
];
