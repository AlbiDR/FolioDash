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
export function entry(body, phone, list, above) {
  const w = P.sheet(body, "Add a statement", phone);
  above?.(w);
  ways(w, phone);
  P.disclosure(w, "How it works and what you need");
  instance(w, C["Disclosure row"], { Label: "Add several or older statements", Chevron: "Right" }, P.full);
  saved(body, phone, list);
  json(body, phone);
}
export function start(body, phone) {
  P.para(body, "Latest statement: 15 December 2026.");
  entry(body, phone);
}
/** The head of a step once something is chosen: the newest statement saved so far, and where the import stands. */
export function head(body, step, newest = "15 December 2026", way) {
  P.para(body, `Latest statement: ${newest}.`);
  P.trail(body, step, way);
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
  P.trail(body, "Done", "Hand");
  P.message(body, "success", { title: "Your portfolio is up to date", body: ["Statement for 17 December 2026 saved to your spreadsheet and checked."], facts: [["Portfolio value", "41.951,41€"], ["Net invested", "31.250,00€"], ["Gain", "10.701,41€"]], hintText: "Spotted a mistake? Change this statement", actions: [["See my portfolio", "Accent"], ["Add another date"]] }, phone);
  entry(body, phone, { first: "17 December 2026", count: 249 });
}

/* ---------- typed by hand (manual/*.tsx): 2.000,00€ came out of the first fund, which lost nothing by it ---------- */
const TODAY = "17/12/2026", BEFORE = ["28.952,39", "10.257,52", "4.589,69"], NOW = ["27.104,20", "10.257,52", "4.589,69"];
function manualStep(body, phone, step, title, words) {
  head(body, step, undefined, "Hand");
  const s = P.sheet(body, "Typed by hand", phone);
  P.link(s, "Use an Excel file instead");
  P.h(s, title);
  P.para(s, words);
  return s;
}
function manualMoney(body, phone) {
  const s = manualStep(body, phone, "Money", "Did you add or take out money?", "Since your last statement, on 15 December 2026.");
  day(s, phone, "Statement date", TODAY, "The day your values are from. It is today unless you change it.");
  P.radios(s, phone, ["No, only the values changed", "Yes, I added or took out money"], 1);
  const which = P.group(s, "Which funds", "space/2");
  text(which, "In which funds?", "small/semibold", "color/text", { fill: true });
  P.para(which, "Count what you invested, sold or switched, and any cash a fund paid you. For a switch, tick both funds.");
  P.hint(which, "To fix an amount you entered wrong before, do not add it here. Replace that statement under Saved statements.");
  FUNDS.forEach((f, i) => P.check(which, f.name, i === 0));
  P.check(which, "A fund I did not have before", false);
  P.actions(s, phone, [["Continue", "Accent", 200]]);
}
/** The last line of a card: what the figures in it mean, over a hairline. */
function cardFoot(c, words, amount, action) {
  P.divider(c);
  const foot = frame(c, { name: "Foot", layout: "h", main: "spaceBetween", cross: "center" });
  text(foot, words, "small/regular", "color/muted");
  if (amount) text(foot, amount, "small/semibold", "color/gain");
  if (action) linkAtEnd(foot, action);
}
function manualFund(p, f, i) {
  const moved = i === 0; // a fund that keeps its last value stays a quieter box until something is typed
  const c = frame(p, { name: "Fund · " + f.name, layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: moved ? "color/surface" : "color/surface-2" });
  text(c, f.name, "body/semibold", "color/text", { fill: true });
  P.hint(c, `${BEFORE[i]}€ on 15 Dec`);
  if (moved) {
    const money = frame(c, { name: "Money", layout: "h", gap: "space/2", cross: "min" });
    P.field(money, "Added (EUR)", " ");
    P.field(money, "Taken out (EUR)", "2.000,00");
    P.hint(c, "Taken out is everything you received, not just the profit.");
    P.link(c, "I sold all of it");
  }
  P.field(c, "Worth now (EUR)", NOW[i], { muted: !moved });
  if (moved) {
    P.field(c, "Shares (optional)", " ", { help: "How many you have after this. Left empty, this date shows no value per share." });
    const offer = frame(c, { name: "Last count", layout: "h", gap: "space/3", cross: "center" });
    text(offer, "Last statement: 245,318", "caption/regular", "color/muted");
    P.link(offer, "Use it");
  }
  cardFoot(c, moved ? "Gain since 15 Dec" : "No change since 15 Dec", moved ? "+151,81€" : undefined, moved ? undefined : "Shares");
}
function manualValues(body, phone) {
  const s = manualStep(body, phone, "Values", "What is each fund worth now?", "Copy the values from your bank for 17 December 2026. Leave a fund empty if its value is the same.");
  const grid = frame(s, { name: "Funds", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  FUNDS.forEach((f, i) => manualFund(grid, f, i));
  const total = frame(s, { name: "Total", layout: "h", main: "spaceBetween", cross: "baseline", pad: "space/3", radius: "shape/md", stroke: "color/accent", fill: "color/surface-2" }); // ringed once every value is in
  const words = frame(total, { name: "Words", layout: "v", gap: "space/0", sizingH: "hug" });
  text(words, "Your portfolio", "small/semibold", "color/text");
  text(words, "43.799,60€ on 15 Dec", "caption/regular", "color/muted");
  text(total, "41.951,41€", "body/semibold", "color/text");
  P.actions(s, phone, [["Check before saving", "Accent", 200], ["Back"]]);
  P.hint(s, "Nothing is saved yet. Reloading the page discards what you typed.");
}
function manualCheck(body, phone) {
  const s = manualStep(body, phone, "Check", "Is this right?", "Nothing is saved yet.");
  const both = phone ? P.group(s, "Result", "space/4") : P.columns(s, "Result");
  const result = P.group(both, "What changed", "space/2");
  P.fact(result, "On 15 December 2026", "43.799,60€");
  P.fact(result, "You took out", "−2.000,00€");
  P.fact(result, "Your funds gained", "+151,81€");
  const now = frame(result, { name: "Now", layout: "h", main: "spaceBetween", cross: "baseline", pad: ["space/2", "space/0"] });
  text(now, "On 17 December 2026", "small/semibold", "color/text");
  text(now, "41.951,41€", "lead/semibold", "color/text");
  P.para(result, "Your gain goes from 10.549,60€ to 10.701,41€. Money you take out is not a loss.");
  const table = P.group(both, "Each fund", "space/0");
  instance(table, C["Table row"], { Kind: "Head", First: "Fund", Second: "15 Dec", Third: "17 Dec" }, P.full);
  const notes = ["Took out 2.000,00€, gained 151,81€", "No change", "No change"];
  FUNDS.forEach((f, i) => instance(table, C["Table row"], { Kind: "Noted", First: f.name, Note: notes[i], Second: `${BEFORE[i]}€`, Third: `${NOW[i]}€` }, P.full));
  instance(s, C["Disclosure row"], { Label: "Same shares as last time" }, P.full);
  P.actions(s, phone, [["Yes, save it", "Accent", 200], ["No, go back"]]);
  P.para(s, "Saves to your own Google Sheet.");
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
  { page: "Import", title: "Typed by hand, money", draw: manualMoney },
  { page: "Import", title: "Typed by hand, values", draw: manualValues },
  { page: "Import", title: "Typed by hand, check", draw: manualCheck },
  { page: "Import", title: "Saved statements, delete the newest", draw: deleteNewest },
  { page: "Import", title: "Saved statements, delete an older one", draw: deleteOlder },
  { page: "Import", title: "Saved statements, deleted", draw: deleted },
  { page: "Import", title: "Saved statements, put one back", draw: putBack },
  { page: "Import", title: "Replace a statement, start", draw: replaceStart },
  { page: "Import", title: "Replace a statement, review", draw: replaceReview },
];
