// The Expenses page in use: a day being typed, corrected or in conflict, and its summaries when they are hidden, estimated
// or stopped. The cards are the page's own (expenses.mjs). Sentences are features/expenses/*.tsx, word for word; figures
// are the demo's, and what is typed on top of them is a mock value.
import { frame, text, instance } from "../../file/lib.mjs";
import { C, floating } from "../../parts/components.mjs";
import { entry, week, averages, record, savePanel, summaryWords, SUMMARY_TITLE, MASK, RECORD } from "../expenses.mjs";
import { message, card, button, hint, fix, full } from "../wrong-kit.mjs";

const LABELS = ["Outbound commute", "Lunch", "Inbound commute", "Dinner", "Other expenses"];
const DAY = 729, SIDE = 400; // the day card and the card beside it, as on the page
const fixed = (c) => (c.phone ? {} : { sizingH: "fixed", w: c.width });
const day = (o) => (p, c) => entry(p, c.width, c.width < 600, fixed(c), o);
const panel = (p, c, o) => savePanel(p, c.width > 600, c.width, o);
const DRAFT = "Your changes are not saved yet.";
const NOT_YET = { count: "0 of 3 daily costs" };

/** Under the panel while a draft is open, as high as the panel's own buttons. */
const discard = (s, inner) => {
  const row = frame(s, { name: "Draft", layout: "h", main: "max" });
  instance(row, C.Button, { Kind: "Secondary", Label: "Discard draft" }, { ...(inner < 600 ? full : { width: 160 }), height: 48 });
};
const facts = (put, values) => values.forEach(([label, value]) => put(C.Fact, { Layout: "Row", Label: label, Value: value }));
const version = (values) => LABELS.map((l, i) => [l, values[i] ?? "Blank"]);

// ---------- one day, from empty to saved ----------
export const TYPED = { tag: ["Needs review", "Unsaved changes"], values: ["2,40", "8,50"], foot: DRAFT, after: discard,
  panel: { amount: "10,90€", count: "2 of 3 daily costs", chip: ["Needs review", "1 daily cost missing"], none: null, save: ["Save incomplete day"] } };

/** The form under the panel that stays in reach: a phone always, any width while a draft is open. */
function pinned(p, c) {
  const wide = c.width > 600, h = wide ? 400 : 560;
  const view = frame(p, { name: "Part of the screen", w: c.width, h, clip: true });
  entry(view, c.width, !wide, { sizingH: "fixed", w: c.width }, { ...TYPED, panel: null });
  const over = frame(view, { name: "Over the form", w: c.width, h, layout: "v", main: "max", gap: "space/2", pad: wide ? ["space/0", "space/0", "space/2", "space/0"] : "space/0" });
  savePanel(frame(over, { name: "Panel place", layout: "v", pad: ["space/0", wide ? "space/4" : "space/3"] }), wide, c.width - (wide ? 48 : 32), TYPED.panel);
  if (!wide) instance(over, C["Tab bar"], { Current: "Expenses" });
}

const PANELS = [
  ["Nothing typed yet", {}],
  ["Nothing typed, on a past day", { none: "No costs this day" }],
  ["All three daily costs", { label: "Day total", amount: "13,30€", count: "3 of 3 daily costs", none: null, save: ["Save day"] }],
  ["One optional cost, and nothing else", { label: "Day total", amount: "12,00€", count: "Work costs recorded; day complete", none: null, save: ["Save day"] }],
  ["No costs today, pressed", { label: "Day total", amount: "0,00€", count: "3 of 3 daily costs", chip: ["Recorded", "Zero-cost day"], none: null, save: ["Save day"] }],
];
const SAVED = { label: "Day total", amount: "13,30€", count: "3 of 3 daily costs", none: null };
const ANSWERS = [
  ["While it saves", { ...SAVED, save: ["Saving…", "Busy"], words: "Saving your entry…" }],
  ["Signed in, saved", { ...SAVED, save: ["Save added expenses", "Disabled"], words: "Saved to your spreadsheet." }],
  ["The sample tracker, saved", { ...SAVED, save: ["Save added expenses", "Disabled"], words: "Saved to this demo preview only. Your spreadsheet was not changed." }],
  ["The sample tracker, a saved day opened again: the line under the panel", { ...SAVED, amount: "11,80€", save: ["Save added expenses", "Disabled"], under: "Demo entry. Changes affect this preview only." }],
  ["After Discard draft", { ...NOT_YET, words: "Draft discarded. Saved entries have not changed." }],
];
const list = (all) => (p, c) => all.forEach(([caption, o]) => { hint(p, caption); panel(p, c, o); if (o.under) hint(p, o.under); });

const SAVES = [["Save incomplete day", "Disabled"], ["Save incomplete day"], ["Save day"], ["Save added expenses"], ["Review correction"], ["Save resolution"], ["Saving…", "Busy"], ["Show amounts to edit"]];

const UNREAD = ["Mon 16", "Tue 17", "Wed 18", "Thu 19", "Fri 20"].map((d) => [d, "-", "Not checked"]);
const note = (body, days = []) => (s, inner) => message({ phone: inner < 600 }, s, "Info", { body, actions: days.map((d) => [d]) });

export const dayEntry = [
  [["A day with typed amounts: the running total, and what is still missing", day(TYPED), DAY],
   ["The same day in the week: the open day is tinted", (p, c) => week(p, c.width, c.phone, fixed(c)), SIDE]],
  [["The panel stays in reach while the form moves under it", pinned, DAY], ["The panel, for every kind of day", list(PANELS), SIDE]],
  [["An amount that cannot be read: only its box grows, and there is no total", day({ ...TYPED, values: ["2,40", { wrong: "8.50" }, "2,40"], panel: { ...TYPED.panel, amount: "-", save: ["Save incomplete day", "Disabled"] } }), DAY],
   ["The save button's words, from nothing typed to hidden amounts", (p, c) => { const s = card(c, p, "Save button"); SAVES.forEach(([label, state]) => button(c, s, label, { kind: "Accent", state })); }, SIDE]],
  [["A saved day, opened again", day({ day: "Tue 17 November 2026", iso: "2026-11-17", tag: ["Recorded"], values: ["2,40", "7,00", "2,40"], foot: "This entry is saved.",
    panel: { label: "Day total", amount: "11,80€", count: "3 of 3 daily costs", none: null, save: ["Save added expenses", "Disabled"] } }), DAY],
   ["What the panel says after a press", list(ANSWERS), SIDE]],
  [["A weekend: the note takes the form's place", day({ day: "Sat 14 November 2026", iso: "2026-11-14", tag: ["Not entered", "Weekend"], form: false, note: note("The tracker covers Monday to Friday.", ["Fri 13 Nov", "Mon 16 Nov"]) }), DAY],
   ["A day still to come", day({ day: "Thu 19 November 2026", iso: "2026-11-19", tag: ["Not entered", "Future date"], form: false, note: note("This day has not happened yet. Browse ahead, and record it when it arrives.") }), SIDE]],
  [["Before the records are read: the day cannot be typed in yet", day({ tag: ["Note", "Not checked"], off: true, panel: { noneState: "Disabled" } }), DAY],
   ["The week before the records are read", (p, c) => week(p, c.width, c.phone, fixed(c), { list: UNREAD, total: "-", attention: null }), SIDE]],
  [["The records could not be checked", (p, c) => message(c, p, "Info", { body: "Your expense records could not be checked against Google. Your backup and device copy were preserved; connect and check again.", actions: [["Check records"]] }), DAY],
   ["An earlier save is still waiting", (p, c) => message(c, p, "Info", { body: "A previous save needs checking. Its outcome will be reconciled before another write.", actions: [["Check records"]] }), SIDE]],
];

// ---------- a saved day changed, and two devices that disagree ----------
const TUESDAY = { day: "Tue 17 November 2026", iso: "2026-11-17", foot: DRAFT };
const THREE = { label: "Day total", count: "3 of 3 daily costs", none: null };
const CONFIRM = "Confirm the amounts below. This saves a new revision and keeps the earlier entry recoverable in history.";
const review = (c, p, title, body, rows, confirm = "Confirm correction") =>
  message(c, p, "Warning", { title, body, fill: (put) => facts(put, rows), actions: [[confirm, { kind: "Accent" }], ["Keep editing"]] });
const under = (draw) => (s, inner) => { discard(s, inner); draw({ phone: inner < 600 }, s); };

/** The row that opens what was saved before, with how many there are. */
function previous(s, open, count = "2") {
  const row = instance(s, C["Disclosure row"], { Chevron: open ? "Up" : "Down", Label: "Previous saved versions", Count: count }, full);
  fix(row, { name: "Label", type: "TEXT" }, { sizingH: "hug" });
  fix(row, { name: "Count", type: "TEXT" }, { visible: true });
}
const closed = (s) => previous(s, false); // a day in conflict has no current entry, so both of its versions count as earlier ones
function versions(s, inner) {
  const c = { phone: inner < 600 };
  const box = frame(s, { name: "Previous saved versions", layout: "v", gap: "space/2" });
  previous(box, true);
  hint(box, "Earlier entries stay in history. Use their amounts as a draft, then review and confirm a new correction.");
  instance(box, C["Disclosure row"], { Chevron: "Up", Label: "Earlier version 2" }, full);
  facts((component, props) => instance(box, component, props, full), version(["2,40€", "7,50€", "2,40€"]));
  button(c, box, "Use these amounts");
  instance(box, C["Disclosure row"], { Chevron: "Down", Label: "Earlier version 1" }, full);
}
const BOTH = [["2,40€", "7,00€", "2,40€"], ["2,40€", "7,00€", "2,40€", "12,00€"]];
function conflict(c, s) {
  message(c, s, "Warning", { title: "17 November 2026 · Conflicting versions", body: "Two devices changed this day. Review a version, then save a correction. No version has silently replaced the other.",
    fill: (put) => {
      put(C["Disclosure row"], { Chevron: "Down", Label: "Version 1" });
      put(C["Disclosure row"], { Chevron: "Up", Label: "Version 2" });
      facts(put, version(BOTH[1]));
    }, actions: [["Review this version"]] });
}
const RESOLVING = "Review these amounts, then save the correction to resolve the conflicting versions. Both earlier versions remain in history.";
const COPIED = "Earlier amounts copied into this draft. Review and confirm the correction to save them as a new version; your current saved entry has not changed.";
const CLASH = [["Mon 16", "12,05€", "Recorded"], ["Tue 17", "-", "Conflicting versions"], ["Wed 18", "-", "Not entered"], ["Thu 19", "-", "Future date"], ["Fri 20", "-", "Future date"]];

export const corrections = [
  [["A saved amount changed: the review before it is saved", day({ ...TUESDAY, tag: ["Needs review", "Unsaved changes"], values: ["2,40", "9,50", "2,40"], panel: { ...THREE, amount: "14,30€", save: ["Review correction"] },
    after: under((c, s) => review(c, s, "Review your correction", CONFIRM, [["Lunch", "7,00€ → 9,50€"]])) }), DAY],
   ["Every field cleared: a day with no onsite work", (p, c) => {
    panel(p, c, { none: "No costs this day", save: ["Review correction"] });
    review(c, p, "Change this day to no onsite work?", "All five fields will be blank. This past weekday will no longer count as a recorded onsite workday. The earlier entry remains in history.",
      [["Outbound commute", "2,40€ → Blank"], ["Lunch", "7,00€ → Blank"], ["Inbound commute", "2,40€ → Blank"]]);
  }, SIDE]],
  [["What was saved before", day({ ...TUESDAY, tag: ["Recorded"], values: ["2,40", "7,00", "2,40"], foot: "This entry is saved.", panel: { ...THREE, amount: "11,80€", save: ["Save added expenses", "Disabled"] }, more: versions }), DAY],
   ["Use these amounts, pressed", (p, c) => {
    panel(p, c, { ...THREE, amount: "12,30€", save: ["Review correction"], words: COPIED });
    discard(p, c.width);
  }, SIDE]],
  [["Two devices changed the same day: each version can be opened", (p, c) => record(p, c.width, c.phone, fixed(c), { list: RECORD.slice(1), total: 12, conflicts: (s) => conflict(c, s) }), 1153]],
  [["The version chosen, ready to settle the day", day({ ...TUESDAY, tag: ["Needs review", "Unsaved changes"], values: ["2,40", "7,00", "2,40", "12,00"], foot: null, panel: { ...THREE, amount: "23,80€", save: ["Save resolution"], words: RESOLVING },
    after: under((c, s) => review(c, s, "Resolve these conflicting versions?", CONFIRM, version(BOTH[1]).map(([l, v]) => [l, `${v} → ${v}`]))), more: closed }), DAY],
   ["The week cannot be added up", (p, c) => week(p, c.width, c.phone, fixed(c), { list: CLASH, open: "Tue 17", total: "-", foot: "Resolve this week’s conflicting versions before its total can be shown. Zero-cost days count.", attention: "Needs attention: 2 days" }), SIDE]],
  [["The day itself, before a version is chosen", day({ ...TUESDAY, tag: ["Needs review", "Conflicting versions"], off: true, foot: "Nothing is saved until you choose Save.", panel: { none: "No costs this day", noneState: "Disabled" }, more: closed }), DAY],
   ["The page says why the year is empty", (p, c) => {
    message(c, p, "Warning", { body: "This year has conflicting day versions. Its summaries remain unavailable until those days are resolved below." });
    total(p, c, "-", "12 · 1 incomplete");
  }, SIDE]],
  [["The averages while a day is unsettled", (p, c) => averages(p, c.width, c.phone, fixed(c), { look: "conflict" }), DAY]],
];

// ---------- the year ----------
/** The Total card with its two figures replaced. */
function total(p, c, amount, days) {
  const t = instance(p, C["Total card"], { Layout: c.phone ? "Phone" : "Desktop" }, full);
  for (const was of ["174,20€", "3˙551,78€"]) fix(t, { type: "TEXT", text: was }, { characters: amount });
  if (days) fix(t, { type: "TEXT", text: "13 · 1 incomplete" }, { characters: days });
}
/** The year's heading and, beside it, the years on record, newest first. */
export function yearHead(p, phone, chosen, years, hover) {
  const box = frame(p, { name: "Year heading", layout: phone ? "v" : "h", gap: phone ? "space/2" : "space/3" });
  text(box, "Year " + chosen, "lead/semibold", "color/text", { name: "Heading" });
  if (years.length < 2) return; // the app shows the years only when there is a choice
  const strip = frame(box, { name: "Years", layout: "h", gap: "space/2", sizingH: "hug" });
  for (const [year, amount] of years) instance(strip, C["Year chip"], { Chosen: year === chosen ? "Yes" : "No", Interaction: year === hover ? "Hover" : "Rest", Year: year, Total: amount });
}
const TYPICAL = [["Daily average", "13,61€", "12 complete days, zero-cost days included"], ["Weekly average", "68,04€", "Typical five-day week, estimated from your daily average"], ["Monthly average", "295,98€", "Typical month, estimated from the year's weekdays"]];
const YEARS = [["2026", "174,20€"], ["2025", "319,20€"]]; // 2025 is a mock value: 24 days of 13,30€
const HIDDEN = ["hidden", "hidden", "hidden", "hidden", "hidden"];
const covered = (rows) => rows.map(([d, amount, st]) => [d, amount === "-" ? "-" : MASK, st]);

export const summaries = [
  [["Two years on record: the strip chooses the year below", (p, c) => { yearHead(p, c.phone, "2026", YEARS); yearHead(p, c.phone, "2025", YEARS, "2026"); }, DAY],
   ["The same strip, with amounts hidden", (p, c) => yearHead(p, true, "2026", YEARS.map(([y]) => [y, MASK])), SIDE]],
  [["Typical periods: an estimate, and it says so", (p, c) => averages(p, c.width, c.phone, fixed(c), { tag: "Typical periods · estimate", list: TYPICAL }), DAY],
   ["Where that is chosen: the popup, with its second view", (p) => {
    const panel = frame(p, { name: "Panel", layout: "v", ...floating });
    instance(panel, C["Popup header"], { Title: SUMMARY_TITLE }, full);
    summaryWords(frame(panel, { name: "Body", layout: "v", gap: "space/2-5", pad: ["space/3", "space/3", "space/4", "space/3"] }), true);
  }, SIDE]],
  [["Amounts hidden: the fields show nothing, and Save becomes the way to see them", day({ ...TUESDAY, tag: ["Recorded"], values: HIDDEN, foot: "This entry is saved.", panel: { ...THREE, amount: MASK, save: ["Show amounts to edit"] } }), DAY],
   ["The week, hidden", (p, c) => {
    week(p, c.width, c.phone, fixed(c), { list: covered([["Mon 16", "12,05€", "Recorded"], ["Tue 17", "11,80€", "Recorded"], ["Wed 18", "-", "Not entered"], ["Thu 19", "-", "Future date"], ["Fri 20", "-", "Future date"]]), open: "Tue 17", total: MASK });
  }, SIDE]],
  [["The averages, hidden: one plain bar and no shares, which would give the amounts away", (p, c) => averages(p, c.width, c.phone, fixed(c), { look: "hidden" }), DAY],
   ["The year's total, hidden", (p, c) => { yearHead(p, true, "2026", []); total(p, c, MASK); }, SIDE]],
  [["Your record, hidden: the days and what they miss stay readable", (p, c) => record(p, c.width, c.phone, fixed(c), { list: RECORD.map(([date, , missing]) => [date, MASK, missing]) }), 1153]],
  [["Nothing typed, and hidden", (p, c) => panel(p, c, { noneState: "Disabled", save: ["Show amounts to edit"] }), DAY],
   ["A correction asked while hidden: the amounts come first", (p, c) => review(c, p, "Review your correction", CONFIRM, [["Lunch", `${MASK} → ${MASK}`]], "Show amounts"), SIDE]],
];
