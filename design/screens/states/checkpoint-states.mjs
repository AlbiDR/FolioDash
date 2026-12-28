// Checkpoints: waiting, answered and refused saves, and what is kept from another workbook. Words are
// features/checkpoints/*, app/session/checkpoint-session.ts and presentation/save-text.ts, word for word.
import { frame, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { form as recordForm } from "../checkpoints.mjs";
import { message, card, button, words, hint, heading, field, none, fix, full, WHOLE } from "../wrong-kit.mjs";

const WAITING = "A save was sent but its outcome was never confirmed. Nothing else can be saved until it is checked. Checking only reads; it never sends the save again.";
/** The page's own form (checkpoints.mjs), with what stands above its fields or under its button. Anything above switches it off. */
const form = (c, p, { waiting, top, outcome, problem, ...o } = {}) => recordForm(p, c.phone, { signedIn: true, day: "18/11/2026", box: {}, off: Boolean(waiting || top), ...o,
  above: (s) => {
    if (top) message(c, s, "Warning", { body: top });
    if (waiting) message(c, s, "Unknown", { body: WAITING, extra: waiting, actions: [["Check outcome", { kind: "Accent" }]] });
  },
  below: (s) => {
    if (outcome) words(s, outcome, "small/regular", "color/muted");
    if (problem) message(c, s, "Warning", { body: problem });
  } });

const KEPT = "These checkpoints belong to a workbook that is not the one connected now. They are kept on this device, read only. They are not restored into a new workbook.";
const UNSENT = " A save from that workbook was never confirmed; it is listed below and included in the copy.";
const M = "••••€";
const ROWS = [["18 Aug 2026", "100.460,04€"], ["22 Jul 2025", "82.905,93€"]];
/** The copy is what the app writes: the date, the amount with a point, the note, with tabs between them. */
const copy = (hidden, unconfirmed) => [["2026-08-18", "100460.04"], ["2025-07-22", "82905.93"], ...(unconfirmed ? [["UNCONFIRMED  2026-11-18", "117000.00"]] : [])].map(([d, a]) => `${d}  ${hidden ? "hidden" : a}  Sample`).join("\n");
export function kept(c, p, { hidden = false, unconfirmed = false, unreadable = false, empty = false, copied } = {}) {
  const s = card(c, p, "Kept from another workbook");
  heading(s, "Kept from another workbook");
  words(s, KEPT + (unconfirmed ? UNSENT : "") + (unreadable ? " This device's record of an unsent save for it could not be read; it was left untouched." : "") + (hidden ? " Amounts are hidden, so the text below and the copy leave them out." : ""), "small/regular", "color/muted");
  const table = frame(s, { name: "Kept checkpoints", layout: "v", gap: "space/0" });
  const made = [];
  if (unconfirmed) {
    const row = instance(table, C["Table row"], { Kind: "Unconfirmed", First: "Unconfirmed", Second: `Save of 18 November 2026, ${hidden ? M : "117.000,00€"}, note "Sample"` }, full);
    if (!c.phone) fix(row, { name: "First column" }, { width: 120 });
  }
  if (empty) none(table, "No confirmed checkpoints.");
  else {
    if (!c.phone) made.push(instance(table, C["Table row"], { Kind: "Head", First: "Date", Second: "Note", Third: "Value" }, full));
    for (const [date, value] of ROWS) made.push(instance(table, C["Table row"], c.phone ? { Kind: "Noted", First: date, Note: "Sample", Second: " ", Third: hidden ? M : value } : { Kind: "Row", First: date, Second: "Sample", Third: hidden ? M : value }, full));
    if (!c.phone) for (const row of made) { fix(row, { name: "First column" }, { sizingH: "fixed", width: 120 }); fix(row, { name: "Second" }, { textAlign: "left", sizingH: "fill", fill: { $var: "color/muted" } }); }
  }
  button(c, s, "Copy as text", { state: empty ? "Disabled" : "Rest" });
  if (copied) hint(s, copied);
  field(s, "Text area", "Filled", "The same list as text", empty ? " " : copy(hidden, unconfirmed));
}

const checked = [
  [["The earlier save is confirmed", (p, c) => form(c, p, { outcome: "The earlier save is confirmed." })],
   ["The earlier save was never sent", (p, c) => form(c, p, { outcome: "The earlier save was never sent. It is cleared." })]],
  [["A removal is waiting: the form is off until it is checked", (p, c) => form(c, p, { waiting: "Removal of the checkpoint of 22 July 2025, 82.905,93€" })],
   ["What else can be waiting", (p, c) => {
    message(c, p, "Unknown", { body: WAITING, extra: 'Save of 18 November 2026, 117.000,00€, note "Sample"', actions: [["Check outcome", { kind: "Accent" }]] });
    message(c, p, "Unknown", { body: WAITING, extra: "Removal of a checkpoint", actions: [["Check outcome", { kind: "Accent" }]] });
  }]],
  [["The note breaks its rule", (p, c) => form(c, p, { value: "117.000,00", note: "=Sample", problem: "Keep the note under 120 characters and do not start it with = + - or @." })],
   ["The value cannot be read", (p, c) => form(c, p, { value: "117,000.00", invalid: true, problem: "Enter the total value as a positive amount in Italian notation, for example 12.345,67." })]],
  [["The other refusals, in the same place", (p, c) => {
    for (const body of ["Choose a date.", "A checkpoint can be recorded only when its day has come."]) message(c, p, "Warning", { body });
  }], ["The other answers, one quiet line under the form", (p, c) => {
    const s = card(c, p, "Answers");
    for (const line of ["Checkpoint saved.", "Checkpoint restored.", "Nothing to change.", "That checkpoint was already removed."]) words(s, line, "small/regular", "color/muted");
  }]],
  [["Google could not be checked: the form is off until it is", (p, c) => form(c, p, { top: "Your checkpoints could not be checked against Google. Your device copy was kept." })]],
];
const other = [
  [["Kept from another workbook, with an unconfirmed save", (p, c) => kept(c, p, { unconfirmed: true }), WHOLE]],
  [["The same, with amounts hidden", (p, c) => kept(c, p, { unconfirmed: true, hidden: true, copied: "Copied." }), WHOLE]],
  [["Its own record cannot be read, and nothing was confirmed", (p, c) => kept(c, p, { unreadable: true, empty: true }), WHOLE]],
];
const copying = [[["Copying is not available", (p, c) => {
  const s = card(c, p, "Copying");
  button(c, s, "Copy as text");
  hint(s, "Copying is not available here. Select the text below instead.");
}]]];
const narrow = (rows) => rows.map((row) => row.map(([caption, draw]) => [caption, draw]));
export const phone = [...checked, ...narrow(other), ...copying];
export const desktop = [...checked, ...other, ...copying];
