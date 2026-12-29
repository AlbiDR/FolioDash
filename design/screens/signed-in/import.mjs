// Add a statement with a spreadsheet connected (import-view.tsx, saved-statements.tsx, manual/*). Mock values.
import { frame, text, rect, icon, instance } from "../../file/lib.mjs";
import { deepCard, deepHead, raised, stratum, well } from "../../parts/kit.mjs";
import { fundShares } from "../sections.mjs";
import * as D from "../../system/data.mjs";
import { C } from "../../parts/components.mjs";
import { ways, JSON_ROW } from "../import.mjs";
import * as kit from "../wrong-kit.mjs";
import * as P from "./parts.mjs";
import { questions, figure, found, day, FUNDS, told } from "./review.mjs";

/** What a sheet holds on desktop: 1185 less the page, the sheet around it and its edges. */
const SHEET = 1185 - 2 * 16 - 2 * 24 - 2;
/** The last statement and the question stand level, top and bottom. */
const LEVEL = 464;
const SAVED = ["17", "15", "13", "11", "9", "7", "5", "3"].map((d) => `${d} December 2026`);
/** What stands after the list while a saved statement is being put back. */
const ask = (p, phone, title, body, yes, no, hintText) => P.message(p, "warning", { title, body, hintText, actions: [[yes, "Accent"], [no, "Secondary", , { Interaction: "Focus" }]] }, phone);
/**
 * The saved statements, newest first, six at a time. first: the newest one's date. picking: Edit was pressed and each row
 * can be picked. after(box): what stands under the list once a statement was changed.
 */
function saved(body, phone, { first = "15 December 2026", count = 248, picking = false, after } = {}) {
  const s = P.sheet(body, "Saved statements", phone, { gap: "space/2" });
  P.h(s, "Saved statements");
  P.hint(s, `${count} statements in your spreadsheet, newest first.`);
  P.button(s, phone, picking ? "Cancel" : "Edit");
  if (picking) {
    const guide = frame(s, { name: "Guide", layout: "v", gap: "space/1", pad: ["space/3", "space/3"], radius: "shape/md", sizingH: "fill", fill: "color/surface", stroke: "color/accent" });
    P.h(guide, "Pick a statement", "small/semibold");
    P.hint(guide, "You can fix it, use a new file for it, or delete it.");
  }
  const list = P.group(s, "List", "space/0"), at = SAVED.indexOf(first);
  for (const date of SAVED.slice(at, at + 6)) instance(list, C["Statement row"], { Date: date, Funds: "3 funds" }, P.full);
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
  P.message(body, "success", { title: "Your portfolio is up to date", body: ["Statement for 17 December 2026 saved to your spreadsheet and checked."], facts: [["Portfolio value", "42˙229,17€"], ["Net invested", "32˙250,00€"], ["Gain", "9˙979,17€"]], hintText: "Spotted a mistake? Edit this statement", actions: [["See my portfolio", "Accent"], ["Add another date"]] }, phone);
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
/** The other way in, under the values. The first step has the file on top instead, and the check asks one thing. */
const otherWay = (s) => P.link(s, "Use an Excel file instead");
/** The bank's file on offer across the first typed step (FilePicker look="row"). */
function fileRow(p, phone) {
  const row = frame(p, { name: "Excel file", layout: phone ? "v" : "h", gap: "space/2-5", pad: ["space/2-5", "space/2-5", "space/2-5", "space/3"], cross: phone ? "min" : "center", radius: "shape/md", ...raised });
  const offer = frame(row, { name: "Offer", layout: "h", gap: "space/2-5", cross: "center", sizingH: "fill" });
  icon(offer, "download", "size/icon-large", "color/accent", { selected: true });
  const words = P.group(offer, "Words", "space/0");
  text(words, phone ? "Your bank's Excel file" : "Drop your bank's Excel file here", "body/semibold", "color/text", { fill: true });
  P.para(words, "Fills in every value");
  instance(row, C.Button, { Kind: "Secondary", Label: "Choose Excel files" }, phone ? { ...P.full, height: 40 } : { width: 152, height: 40 });
}
// the three funds as they were on 15 December, the largest first; the first is the one picked
const LAST = FUNDS.map((f, i) => ({ ...f, value: BEFORE[i] + "€", share: ["60,59%", "32,41%", "6,99%"][i], of: D.held.find((h) => h.name === f.name) }));
/** The last statement (last-statement-card.tsx): what the question is about, with the picked fund brought forward. */
function lastStatement(p, wide, inner, box) {
  const c = deepCard(p, "Last statement", box);
  deepHead(stratum(c, 0, wide), wide, "Portfolio value", "15 Dec 2026 · 3 funds", "41˙564,95€");
  const facts = frame(stratum(c, 1, wide, { pad: "space/3" }), { name: "Facts", layout: "h", main: "spaceBetween" });
  for (const [label, value, color, end] of [["Net invested", "31˙750,00€", "color/on-hero"], ["Total gain", "+9˙814,95€  +30,91%", "color/hero-gain", true]]) {
    const f = frame(facts, { name: label, layout: "v", gap: "space/0", sizingH: "hug", cross: end ? "max" : "min" });
    text(f, label, "small/regular", "color/hero-muted");
    text(f, value, "body/semibold", color);
  }
  const s = stratum(c, 2, wide, { pad: "space/3", gap: "space/2", ...(wide ? { sizingV: "fill" } : {}) });
  fundShares(s, inner, LAST[0].name, LAST.map((f) => f.of));
  if (!wide) return; // on a phone the picks below list every fund with its value
  const list = P.group(s, "Funds", "space/0");
  LAST.forEach((f, i) => {
    if (i) rect(list, { name: "Divider", fill: "edge/hero", w: 100, h: 1, sizingH: "fill" });
    const row = frame(list, { name: "Fund · " + f.name, layout: "h", h: 36, gap: "space/2-5", cross: "center" });
    rect(row, { name: "Swatch", fill: D.fundColor(f.of), w: 10, h: 10, radius: "shape/xs" });
    const [style, color] = i ? ["small/regular", "color/hero-muted"] : ["small/semibold", "color/on-hero"];
    text(row, f.name, style, color, { fill: true });
    text(row, f.value, style, color);
    text(row, f.share, "small/regular", "color/hero-muted", { w: 56, align: "right" });
  });
}
/** An entry that was left and opened again: every answer is back, and it says so (kept-entry.tsx). */
const manualKept = (body, phone) => manualFunds(body, phone, true);
function manualFunds(body, phone, kept) {
  P.trail(body, "Funds", "Hand");
  const s = P.sheet(body, "Typed by hand", phone);
  if (kept) kit.message({ phone }, s, "Info", { title: "This is what you typed before", body: "It is not saved yet. Go on from here, or start over with nothing filled in.", link: "Start over" });
  fileRow(s, phone);
  const both = phone ? s : frame(s, { name: "Statement and question", layout: "h", gap: "space/4", cross: "min" });
  if (!phone) lastStatement(both, true, SHEET - 380 - 24 - 50, { sizingH: "fill", h: LEVEL });
  const q = frame(both, { name: "Question", layout: "v", gap: "space/3", ...(phone ? {} : { sizingH: "fixed", w: 380, h: LEVEL, main: "spaceBetween", pad: ["space/4", "space/0", "space/0", "space/0"] }) });
  const title = P.group(q, "Title");
  P.h(title, "Did you buy or sell any funds since 15 Dec?");
  P.para(title, "Switches and payouts count too.");
  P.track(q, ["Yes", "No"], 0);
  const which = P.group(q, "Which funds", "space/1");
  const track = frame(which, { name: "Funds", layout: phone ? "v" : "h", wrap: !phone, gap: "space/1", pad: "space/1", radius: "shape/md", ...well });
  LAST.forEach((f, i) => P.fix(instance(track, C.Pick, { Picked: i ? "No" : "Yes", Label: f.name, Figure: f.value, "Has figure": phone }, phone ? P.full : { width: 182 }), { name: "Swatch" }, { fill: { $var: D.fundColor(f.of) } }));
  P.fix(instance(track, C.Pick, { Picked: "No", Label: "+  A fund I did not have before" }, phone ? P.full : { width: 368 }), { name: "Swatch" }, { visible: false });
  P.hint(which, "For a switch, pick the other fund too.");
  const date = frame(q, { name: "Statement date", layout: phone ? "v" : "h", gap: "space/2", ...(phone ? {} : { main: "spaceBetween", cross: "center" }) });
  text(date, "Statement date", "small/semibold", "color/text");
  P.track(date, ["Today", "Yesterday", "Other"], 0, phone ? {} : { sizingH: "fixed", w: 252 });
  instance(q, C.Button, { Kind: "Accent", Label: "Continue" }, { ...P.full, height: 48 });
  if (phone) lastStatement(s, false, 290);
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
function manualCheck(body, phone) {
  checkOf(manualStep(body, phone, "Check", "Is this right?", "Nothing is saved yet."), phone, (words, changed) => {
    told(changed, FUNDS[0].name, "+151,81€", "Bought for 500,00€. Shares 1˙507,796 → 1˙537,5. Average paid 10,91€ a share, worked out", true);
    told(changed, FUNDS[2].name, "+12,41€", "Only the price changed");
    const same = frame(words, { name: "What stays the same", layout: "v", gap: "space/1", pad: "space/3", radius: "shape/md", stroke: "edge/raised", fill: "color/surface-2" });
    text(same, "What stays the same", "body/semibold", "color/text", { fill: true });
    P.hint(same, `Value: ${FUNDS[1].name}. You left it empty.`);
    P.hint(same, "Shares: 2 of 3 funds.");
  });
}
// the same step for a bank file (steps/statement-check.tsx, cash-told.tsx)
function fileCheck(body, phone) {
  head(body, "Check");
  again(body, phone);
  const s = P.sheet(body, "Review", phone);
  P.h(s, "Is this right?");
  P.para(s, "Nothing is saved yet.");
  checkOf(s, phone, (words, changed) => {
    told(changed, FUNDS[0].name, "+151,81€", "You paid 500,00€", true);
    told(changed, FUNDS[1].name, "0,00€", "Same value as last time", false, "color/text");
    told(changed, FUNDS[2].name, "+12,41€", "Only the price changed");
  });
}
/** What a statement comes to, and the two answers to it. `say` lists the funds. */
function checkOf(s, phone, say) {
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
  say(words, changed);
  P.actions(s, phone, [["Yes, save it", "Accent", 200], ["No, go back"]]);
  P.para(s, "Saves to your own Google Sheet.");
}

/* ---------- a saved statement picked, deleted, put back or replaced (saved/*.tsx) ---------- */
const changing = (list) => (body, phone) => {
  P.para(body, `Latest statement: ${list(phone).first ?? "15 December 2026"}.`);
  entry(body, phone, list(phone));
};
const picking = changing(() => ({ picking: true }));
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
  ways(w, phone, "Choose an Excel file", { hand: false });
  P.disclosure(w, "How it works and what you need");
  json(body, phone);
}
function replaceReview(body, phone) {
  P.trail(body, "Money");
  // the new file is chosen: the saved values stay folded away above what was read from it
  P.message(body, "warning", { title: "Replacing the statement of 9 December 2026",
    body: ["Check the new one below. Nothing changes until you save it. The statements after it are recalculated."], actions: [["Keep it as it is"]] }, phone);
  P.disclosure(body, "What is saved now", phone);
  again(body, phone, "Choose an Excel file");
  const s = P.sheet(body, "Review", phone);
  reviewTop(s, phone, ["09/12/2026", "9 December 2026, from the file name."], RIGHT, RIGHT_TOTAL);
  questions(s, phone, { mode: "answered", date: "9 December 2026", since: "7 December 2026", funds: RIGHT });
}

export const states = [
  { page: "Import", title: "Connected, start", draw: start },
  { page: "Import", title: "Review, routine day", draw: review("quick") },
  { page: "Import", title: "Questions answered", draw: review("answered") },
  { page: "Import", title: "Check before saving", draw: fileCheck },
  { page: "Import", title: "Saved", draw: savedNotice },
  { page: "Import", title: "Typed by hand, funds", draw: manualFunds },
  { page: "Import", title: "Typed by hand, opened again", draw: manualKept },
  { page: "Import", title: "Typed by hand, values", draw: manualValues },
  { page: "Import", title: "Typed by hand, what happened", draw: manualCards },
  { page: "Import", title: "Typed by hand, check", draw: manualCheck },
  { page: "Import", title: "Saved statements, picking one", draw: picking },
  { page: "Import", title: "Saved statements, deleted", draw: deleted },
  { page: "Import", title: "Saved statements, put one back", draw: putBack },
  { page: "Import", title: "Replace a statement, start", draw: replaceStart },
  { page: "Import", title: "Replace a statement, review", draw: replaceReview },
];
