// Add a statement with a spreadsheet connected (import-view.tsx, saved-statements.tsx, manual/*). Mock values.
import { frame, text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { ways, JSON_ROW } from "../import.mjs";
import * as kit from "../wrong-kit.mjs";
import * as P from "./parts.mjs";
import { questions, figure, found, day, FUNDS } from "./review.mjs";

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
  P.button(s, phone, "Fix a mistake");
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
/** The head of a step once something is chosen: where the import stands. What is saved so far is said before that. */
export const head = P.trail;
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
  P.trail(body, "Done", "Hand");
  P.message(body, "success", { title: "Your portfolio is up to date", body: ["Statement for 17 December 2026 saved to your spreadsheet and checked."], facts: [["Portfolio value", "42˙229,17€"], ["Net invested", "32˙250,00€"], ["Gain", "9˙979,17€"]], hintText: "Spotted a mistake? Change this statement", actions: [["See my portfolio", "Accent"], ["Add another date"]] }, phone);
  entry(body, phone, { first: "17 December 2026", count: 249 });
}

/* ---------- typed by hand (manual/*.tsx): 500,00€ went into the first fund, and only the prices of the others changed ---------- */
const TODAY = "17/12/2026", BEFORE = ["25˙185,81", "13˙472,32", "2˙906,82"], NOW = ["25˙837,62", "13˙472,32", "2˙919,23"];
const COUNTS = ["1˙507,796", "344,221", "60,012"];
function manualStep(body, phone, step, title, words, above) {
  head(body, step, "Hand");
  const s = P.sheet(body, "Typed by hand", phone);
  above?.(s);
  P.h(s, title);
  P.para(s, words);
  return s;
}
/** The other way in, under the steps that are filled in. The check has none: it asks one thing. */
const otherWay = (s) => P.link(s, "Use an Excel file instead");
/** An entry that was left and opened again: every answer is back, and it says so (kept-entry.tsx). */
const manualKept = (body, phone) => manualFunds(body, phone, true);
function manualFunds(body, phone, kept) {
  const s = manualStep(body, phone, "Funds", "Did you buy or sell any funds?", "Since your last statement, on 15 December 2026. A switch or a payout counts too.", (s) => {
    if (kept) kit.message({ phone }, s, "Info", { title: "This is what you typed before", body: "It is not saved yet. Go on from here, or start over with nothing filled in.", link: "Start over" });
  });
  P.yesNo(s, phone, "Yes");
  const which = P.group(s, "Which funds", "space/2");
  FUNDS.forEach((f, i) => P.check(which, f.name, i === 0));
  P.check(which, "A fund I did not have before", false);
  P.hint(which, "For a switch, tick both funds.");
  P.hint(which, "To fix a figure you entered wrong before, do not add it here. Press the pencil beside that statement under Saved statements.");
  day(s, phone, "Statement date", TODAY, "The day your values are from. It is today unless you change it.");
  P.actions(s, phone, [["Continue", "Accent", 200]]);
  otherWay(s);
}
/** The last lines of a fund: what it gained, or what is still missing, and under it the price of a share. */
function outcome(p, words, amount, price) {
  const foot = frame(p, { name: "Foot", layout: "v", gap: "space/1" });
  const line = frame(foot, { name: "Outcome", layout: "h", main: "spaceBetween", cross: "baseline" });
  text(line, words, "small/regular", "color/muted");
  if (amount) text(line, amount, "small/semibold", "color/gain");
  if (price) P.hint(foot, price);
}
function fundFoot(c, ...said) {
  P.divider(c);
  outcome(c, ...said);
}
const HAPPENED = ["Bought", "Sold", "Sold all", "Other"];
function fundCard(p, f, i, asks) {
  const c = frame(p, { name: "Fund · " + f.name, layout: "v", gap: "space/2-5", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
  text(c, f.name, "body/semibold", "color/text", { fill: true });
  P.hint(c, `${BEFORE[i]}€ on 15 Dec`);
  asks(c);
}
/** A fund nothing happened in is one line of the list: its value, and never its shares. */
function valueRow(list, f, i, typed) {
  if (i > 1) P.divider(list);
  const row = frame(list, { name: "Row · " + f.name, layout: "v", gap: "space/2", pad: ["space/2-5", "space/0"] });
  const line = frame(row, { name: "Fund and value", layout: "h", gap: "space/3", cross: "center" });
  const words = P.group(line, "Words", "space/0");
  text(words, f.name, "small/semibold", "color/text", { fill: true });
  P.hint(words, `${COUNTS[i]} shares`);
  const well = instance(line, C["Search field"], { Placeholder: typed ? NOW[i] : BEFORE[i] }, { width: 144 });
  P.fix(well, { name: "Placeholder" }, { sizingH: "fill", textAlign: "right", ...(typed && { fill: { $var: "color/text" } }) });
  if (!typed) return;
  outcome(row, "Gain since 15 Dec", "+12,41€", "48,64€ a share, was 48,44€");
}
function manualValues(body, phone) {
  const s = manualStep(body, phone, "Values", "What is each fund worth now?", "Copy the values from your bank for 17 December 2026.");
  const told = P.group(s, "Bought or sold", "space/2-5");
  text(told, "You bought or sold", "body/semibold", "color/text", { fill: true });
  fundCard(told, FUNDS[0], 0, (c) => {
    P.track(c, HAPPENED, 0);
    P.field(c, "You paid (EUR)", "500,00", { help: "With fees, if there were any." });
    P.field(c, "Worth now (EUR)", NOW[0]);
    P.field(c, "Shares you have now", "1˙537,5", { help: "You had 1˙507,796." });
    P.hint(c, "Average paid is now 10,91€ a share, worked out for you.");
    P.link(c, "Correct it");
    fundFoot(c, "Gain since 15 Dec", "+151,81€", "16,80€ a share, was 16,70€");
  });
  const rest = P.group(s, "Nothing bought or sold", "space/2-5");
  text(rest, "Nothing bought or sold", "body/semibold", "color/text", { fill: true });
  P.hint(rest, "The shares are the same, so only the value is asked. Leave a box empty if the value did not change.");
  const list = frame(rest, { name: "Values", layout: "v", gap: "space/0", pad: ["space/0", "space/2-5"], radius: "shape/md", stroke: "edge/raised", fill: "color/surface" });
  FUNDS.slice(1).forEach((f, i) => valueRow(list, f, i + 1, i === 1));
  const total = frame(s, { name: "Total", layout: "h", main: "spaceBetween", cross: "baseline", pad: "space/2-5", radius: "shape/md", stroke: "color/accent", fill: "color/surface-2" }); // ringed once every value is in
  const words = frame(total, { name: "Words", layout: "v", gap: "space/0", sizingH: "hug" });
  text(words, "Your portfolio", "small/semibold", "color/text");
  text(words, "41˙564,95€ on 15 Dec", "caption/regular", "color/muted");
  text(total, "42˙229,17€", "body/semibold", "color/text");
  P.actions(s, phone, [["Check before saving", "Accent", 200], ["Back"]]);
  P.hint(s, "Nothing is saved yet. What you typed is kept if you leave this page.");
  otherWay(s);
}
/** The card before anything is said, with the rare answers open, and with a count that goes against what was said. */
function manualCards(body, phone) {
  const s = manualStep(body, phone, "Values", "What is each fund worth now?", "Copy the values from your bank for 17 December 2026.");
  const told = P.group(s, "Bought or sold", "space/2-5");
  text(told, "You bought or sold", "body/semibold", "color/text", { fill: true });
  fundCard(told, FUNDS[0], 0, (c) => { P.track(c, HAPPENED, -1); fundFoot(c, "Waiting for your answer"); });
  fundCard(told, FUNDS[1], 1, (c) => {
    P.track(c, HAPPENED, 3);
    P.track(c, ["Got cash", "Got shares", "Both"], -1);
    P.hint(c, "A payout, a split, or buying and selling in one go.");
    fundFoot(c, "Waiting for your answer");
  });
  fundCard(told, FUNDS[2], 2, (c) => {
    P.track(c, HAPPENED, 1);
    P.field(c, "You received (EUR)", "300,00", { help: "The whole amount, not only the profit." });
    P.field(c, "Worth now (EUR)", "2˙619,23");
    P.field(c, "Shares you have now", "61");
    text(c, "You sold, so this is usually less than 60,012. Check it.", "small/regular", "color/warning", { fill: true });
    fundFoot(c, "Gain since 15 Dec", "+12,41€");
  });
}
function told(p, name, amount, words, first) {
  if (!first) P.divider(p);
  const box = frame(p, { name: "Told · " + name, layout: "v", gap: "space/1", pad: ["space/2", "space/0"] });
  const line = frame(box, { name: "Name and outcome", layout: "h", main: "spaceBetween", cross: "baseline" });
  text(line, name, "small/semibold", "color/text");
  text(line, amount, "small/semibold", "color/gain");
  P.para(box, words);
}
function manualCheck(body, phone) {
  const s = manualStep(body, phone, "Check", "Is this right?", "Nothing is saved yet.");
  const both = phone ? P.group(s, "Result", "space/4") : P.columns(s, "Result");
  const result = P.group(both, "Result", "space/2");
  P.fact(result, "On 15 December 2026", "41˙564,95€");
  P.fact(result, "You paid in", "+500,00€");
  P.gainFact(result, "Your funds gained", "+164,22€");
  const now = frame(result, { name: "Now", layout: "h", main: "spaceBetween", cross: "baseline", pad: ["space/2", "space/0"] });
  text(now, "On 17 December 2026", "small/semibold", "color/text");
  text(now, "42˙229,17€", "lead/semibold", "color/text");
  P.para(result, "Money you pay in or take out is not a gain or a loss.");
  const words = P.group(both, "Told", "space/3");
  const changed = P.group(words, "What changed", "space/0");
  text(changed, "What changed", "body/semibold", "color/text", { fill: true });
  told(changed, FUNDS[0].name, "+151,81€", "Bought for 500,00€. Shares 1˙507,796 → 1˙537,5. Average paid 10,91€ a share, worked out", true);
  told(changed, FUNDS[2].name, "+12,41€", "Only the price changed");
  const same = frame(words, { name: "What stays the same", layout: "v", gap: "space/1", pad: "space/3", radius: "shape/md", stroke: "edge/raised", fill: "color/surface-2" });
  text(same, "What stays the same", "body/semibold", "color/text", { fill: true });
  P.hint(same, `Value: ${FUNDS[1].name}. You left it empty.`);
  P.hint(same, "Shares: 2 of 3 funds.");
  P.actions(s, phone, [["Yes, save it", "Accent", 200], ["No, go back"]]);
  P.para(s, "Saves to your own Google Sheet.");
}

/* ---------- a saved statement deleted, put back or replaced (saved/*.tsx) ---------- */
const changing = (list) => (body, phone) => {
  P.para(body, `Latest statement: ${list(phone).first ?? "15 December 2026"}.`);
  entry(body, phone, list(phone));
};
const deleteNewest = changing(() => ({ asking: ["15 December 2026", "Your figures go back to the statement before it. You can put it back afterwards."] }));
const deleteOlder = changing(() => ({ asking: ["9 December 2026", "3 later statements are recalculated. Money recorded in this one is counted in the next, and you can put it back afterwards.", "Net invested on 15 December 2026 stays 31˙750,00€."] }));
const deleted = changing((phone) => ({ first: "13 December 2026", count: 247, after: takenBack(phone, "The statement of 15 December 2026 was deleted.") }));
const putBack = changing((phone) => ({ after: takenBack(phone, "The statement of 9 December 2026 was replaced.",
  ["Put back the statement of 9 December 2026?", ["It takes the place of the statement saved instead of it."], "Yes, put it back", "Leave it"]) }));

// the statement of 9 December was saved with a wrong value for Gold; the bank's file has the right one
const RIGHT = ["25˙126,68€", "13˙489,05€", "2˙931,10€"].map((value, i) => ({ ...FUNDS[i], value })), RIGHT_TOTAL = "41˙546,83€";
const replacing = (body, phone) => P.message(body, "warning", { title: "Replacing the statement of 9 December 2026",
  body: ["Add the right one below. Nothing changes until you save it. The statements after it are recalculated. Saved now:"],
  facts: RIGHT.map((f) => [f.name, f.name === "Gold" ? "2˙751,10€" : f.value]), actions: [["Keep it as it is"]] }, phone);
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
  questions(s, phone, { mode: "answered", date: "9 December 2026", since: "7 December 2026", funds: RIGHT, outlook: "Net invested on 15 December 2026 changes from 31˙750,00€ to 32˙000,00€." });
}

export const states = [
  { page: "Import", title: "Connected, start", draw: start },
  { page: "Import", title: "Review, routine day", draw: review("quick") },
  { page: "Import", title: "Questions answered", draw: review("answered") },
  { page: "Import", title: "Saved", draw: savedNotice },
  { page: "Import", title: "Typed by hand, funds", draw: manualFunds },
  { page: "Import", title: "Typed by hand, opened again", draw: manualKept },
  { page: "Import", title: "Typed by hand, values", draw: manualValues },
  { page: "Import", title: "Typed by hand, what happened", draw: manualCards },
  { page: "Import", title: "Typed by hand, check", draw: manualCheck },
  { page: "Import", title: "Saved statements, delete the newest", draw: deleteNewest },
  { page: "Import", title: "Saved statements, delete an older one", draw: deleteOlder },
  { page: "Import", title: "Saved statements, deleted", draw: deleted },
  { page: "Import", title: "Saved statements, put one back", draw: putBack },
  { page: "Import", title: "Replace a statement, start", draw: replaceStart },
  { page: "Import", title: "Replace a statement, review", draw: replaceReview },
];
