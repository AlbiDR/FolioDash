// Things that went wrong before or around a save, and questions asked before something is undone.
import { add, ref, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { message, card, button, answers, words, strongWords, hint, heading, consent, radio, field, full } from "./wrong-kit.mjs";

const NOTHING_LOCKED = "Finish the import or return to statement selection before leaving. Your reviewed answers are still here.";
const UPDATE = "A new version of FolioDash is ready.";
const BANNER = (c, p, tail) => message(c, p, "Info", { body: UPDATE + tail, actions: [["Reload to update", { state: "Disabled" }]] });

export const errors = [
  [["A file being read", (p, c) => message(c, p, "Busy", { body: "Reading and checking the file…" })],
   ["The file has problems", (p, c) => message(c, p, "Warning", { body: "The file was checked. It has problems, described below." })]],
  [["The file cannot be read", (p, c) => message(c, p, "Error", { title: "This file cannot be read", body: "The file could not be read.", extra: "Choose the file exactly as the bank exported it." })],
   ["No holdings sheet", (p, c) => message(c, p, "Error", { title: "No holdings sheet found", body: "None of the sheets in this file match the supported Fideuram holdings layout. Choose the file exactly as the bank exported it." })]],
  [["A sheet that cannot be imported, with its cells", (p, c) => message(c, p, "Error", { title: "This sheet cannot be imported", issues: [["M5", "Numbers do not add up: No reading of quantity, price and exchange rate matches the market value."], ["E7", "Duplicate ISIN: This fund appears more than once: the same ISIN, or the same name without an ISIN."]], hintText: "If you changed this file by hand, export it again from the bank and choose the new file." })],
   ["Read in a different form", (p, c) => message(c, p, "Result", { title: "Read in a different form", body: "The file was not in the bank's exact form. Each reading below was checked against the other numbers in the file, and nothing was guessed.", issues: [["L8, L9", "the risk figure cannot be read and is ignored"], ["", "the file has no grand total line"]] })]],
  [["Manual entry: what to correct", (p, c) => message(c, p, "Error", { title: "Check your entries", issues: [["", "Fund 2: enter a valid ISIN, including its check digit, or leave it empty."], ["", "Fund 3: enter a non-negative value in Italian notation, for example 10.000,00. Blank is not zero."]] })],
   ["Manual entry: a price that jumps", (p, c) => message(c, p, "Warning", { title: "Check the number of shares", issues: [["", "Global Equity: one share moves from 16,47€ to 164,65€. Check the number of shares."]] })]],
  [["Fields: wrong date, wrong amount", (p, c) => {
    const s = card(c, p, "Record a checkpoint");
    field(s, "Date field", "Invalid", "Date", "02/01/2027", "Choose 22 December 2026 or earlier.");
    field(s, "Text field", "Invalid", "Total value (EUR)", "12,345.67", "Enter the total value as a positive amount in Italian notation, for example 12.345,67.");
  }], ["Fields: the other states", (p, c) => {
    const s = card(c, p, "Record a checkpoint");
    field(s, "Date field", "Filled", "Date", "18/11/2026");
    field(s, "Text field", "Focus", "Total value (EUR)", "12.345,67");
    field(s, "Text field", "Disabled", "Note (optional)", " ");
  }]],
  [["Client ID that is not one", (p, c) => {
    const s = card(c, p, "Advanced");
    words(s, "Advanced: Google client ID", "small/semibold");
    hint(s, "A hosted FolioDash already has this. It is the OAuth client ID of the Google Cloud project that signs people in. It is public by design and is not a secret.");
    field(s, "Text field", "Invalid", "Google OAuth client ID", "not-a-client-id", "That does not look like a client ID. It ends with .apps.googleusercontent.com.");
    button(c, s, "Save client ID");
  }], ["Spreadsheet checks", (p, c) => {
    message(c, p, "Error", { title: "Something does not match", body: "Replayed 10 of 12 months exactly from attached bank statements. Saved figures differ from the source on March 2026, April 2026." });
    message(c, p, "Error", { title: "Organization not confirmed", body: "Google could not be reached, so nothing was changed." });
    message(c, p, "Error", { title: "Something went wrong", body: "The result could not be confirmed. Check your spreadsheet and connection before trying again." });
  }]],
  [["Leaving a locked review", (p, c) => message(c, p, "Warning", { body: NOTHING_LOCKED })],
   ["Leaving an expense draft", (p, c) => message(c, p, "Warning", { body: "Save or discard your expense draft before leaving. If a save is uncertain, check its outcome first." })]],
  [["Leaving unsaved values", (p, c) => message(c, p, "Warning", { body: "What you entered here is not saved yet. Save it first, or leave without saving and lose it.", actions: [["Leave without saving"]] })],
   ["An update waits for the review", (p, c) => { BANNER(c, p, " Finish the import or return to statement selection before updating."); BANNER(c, p, " Save or discard the expense draft, or check its uncertain save, before updating."); }]],
  [["A screen that did not load", (p, c) => message(c, p, "Error", { title: "This view could not load", body: "Check your connection before reloading. Reloading discards unsaved entries.", actions: [["Reload view", { kind: "Accent" }]] })],
   ["History file problems", (p, c) => {
    message(c, p, "Error", { title: "This cannot be imported", body: "This file is not a FolioDash history file." });
    message(c, p, "Error", { title: "This cannot be imported", body: "The spreadsheet already holds different statements from this file, so nothing was changed." });
  }]],
  [["Expense backup refused", (p, c) => {
    message(c, p, "Info", { body: "Choose an expense backup smaller than 2 MB." });
    message(c, p, "Info", { body: "This backup failed its format, history or checksum checks. Nothing was changed." });
  }], ["Copying checkpoints refused", (p, c) => {
    const s = card(c, p, "Kept from another workbook");
    heading(s, "Kept from another workbook");
    button(c, s, "Copy as text");
    hint(s, "Copying was not allowed. Select the text below instead.");
    field(s, "Text area", "Filled", "The same list as text", "2026-08-18  78136.86  Sample\n2025-07-22  72924.42  Sample"); // as the app copies it
  }]],
];

// a question that takes its button's place
const forget = (c, p) => message(c, p, "Warning", { title: "Forget this device?", body: "This removes the saved copy, Google access and the remembered account from this device and signs you out. Your Google Sheet is not touched, and you can continue with Google again any time.", actions: [["Yes, forget this device", { kind: "Accent" }], ["Keep it", { state: "Focus" }]] });
function consentCard(c, p, { title, subtitle, body, to, sentence, label, on = "No", state = "Rest", hintText }) {
  const s = card(c, p, title);
  heading(s, title);
  if (subtitle) words(s, subtitle, "small/regular", "color/muted");
  const b = words(s, body);
  if (to) add("node.set", { ids: [ref(b)], start: body.indexOf(to), end: body.indexOf(to) + to.length, textDecoration: "underline" }); // a link; a color here would paint the whole sentence
  consent(s, sentence, on, state === "Busy" ? "Disabled" : "Rest");
  if (hintText) hint(s, hintText);
  button(c, s, label, { kind: "Accent", state });
}
const REPLACE = "I understand that this replaces the current portfolio history.";
const PREVIOUS = "Restore the portfolio and bank statements from before the most recent earlier-history insertion. Changes made since then will no longer appear in the current portfolio. Work expenses are not changed.";
const prev = (c, p, on, state) => consentCard(c, p, { title: "Restore the previous history", body: PREVIOUS, sentence: REPLACE, label: state === "Busy" ? "Restoring…" : "Restore previous history", on, state });

export const confirms = [
  [["Forget this device: the button", (p, c) => { const s = card(c, p, "Where your data lives"); button(c, s, "Forget this device"); }],
   ["Forget this device: asked", (p, c) => forget(c, p)]],
  [["Remove a checkpoint: asked", (p, c) => {
    const s = card(c, p, "Your checkpoints");
    words(s, "18 Aug 2026 · 78.136,86€ · Sample", "small/semibold");
    words(s, "Take it off the chart? It stays in the log.");
    answers(c, s, [["Remove", { kind: "Accent" }], ["Keep", { state: "Focus" }]]);
  }], ["Removed, with a way back", (p, c) => message(c, p, "Info", { body: "Checkpoint removed.", actions: [["Undo"]] })]],
  [["Give up an unconfirmed expense save", (p, c) => message(c, p, "Warning", { title: "Discard the earlier save?", body: "Google is checked first, and the save is discarded only if Google does not hold it. Its amounts come back to the form so you can save them again.", actions: [["Discard and keep amounts", { kind: "Accent" }], ["Keep waiting", { state: "Focus" }]] })],
   ["While Google is checked", (p, c) => message(c, p, "Warning", { title: "Discard the earlier save?", body: "Google is checked first, and the save is discarded only if Google does not hold it. Its amounts come back to the form so you can save them again.", actions: [["Checking Google…", { kind: "Accent", state: "Busy" }], ["Keep waiting", { state: "Disabled" }]] })]],
  [["Consent: locked until ticked", (p, c) => prev(c, p, "No", "Disabled")],
   ["Consent: ticked", (p, c) => prev(c, p, "Yes", "Rest")]],
  [["Consent: running", (p, c) => prev(c, p, "Yes", "Busy")],
   ["Restore from this device", (p, c) => consentCard(c, p, { title: "Restore your Google Sheet", subtitle: "Your sheet is empty. This device still has 12 statements.", to: "Checkpoints screen", body: "Restoring writes the copy on this device back into your empty Google Sheet, then reads it back and checks it. The portfolio copy holds figures but not original bank statements, so those statements need to be imported again. This device has no saved expense correction history to restore. Downloaded expense backups are restored separately below. Checkpoints are not restored into a replacement workbook: this device keeps them, read only, on the Checkpoints screen.", sentence: "Yes, restore my Google Sheet from this device", label: "Restore from this device", state: "Disabled" })]],
  [["Restore an expense backup", (p, c) => message(c, p, "Result", { body: "42 recorded days, 47 saved entries and corrections, 0 conflicting days requiring review.", consent: ["Restore this history into my empty expense store"], hintText: "Tick the confirmation above to enable restore once Google is checked.", actions: [["Restore expense history", { kind: "Accent", state: "Disabled" }]] })],
   ["Backup into a store that has history", (p, c) => message(c, p, "Result", { body: "42 recorded days, 47 saved entries and corrections, 0 conflicting days requiring review.", extra: "Your expense store already contains saved history. Restore will refuse to overwrite it. Existing entries can be corrected in Expenses." })]],
  [["Radio choices: the money question", (p, c) => {
    const s = card(c, p, "Money in and out");
    words(s, "Did money go in or out?", "small/semibold");
    radio(s, "Yes, money went in or out", "Yes");
    radio(s, "No money moved");
    instance(s, C["Disclosure row"], { Chevron: "Down", Label: "What counts as money in or out" }, full);
    hint(s, "Extra investments, partial sales, distributions, switches.");
  }], ["The explanation, open", (p, c) => {
    const s = card(c, p, "Money in and out");
    instance(s, C["Disclosure row"], { Chevron: "Up", Label: "What counts as money in or out" }, full);
    hint(s, "Extra investments, partial sales, distributions, switches.");
    hint(s, "Include extra investments, partial sales, cash distributions and switches. New funds and full sales are reviewed separately below. For a switch, record money received from the old fund and money added to the new one.");
    const both = "Money added is contributions and money switched into a fund. Money received is the whole amount paid out by sales, withdrawals, cash distributions and switches out, not just the profit. Enter 0 where there was none.", t = hint(s, both);
    for (const term of ["Money added", "Money received"]) strongWords(t, both, term);
  }]],
  [["No funds held: confirm it", (p, c) => {
    const s = card(c, p, "By hand");
    button(c, s, "Add a new fund");
    consent(s, "I hold no funds on this date. Review closures and full proceeds next.");
    hint(s, "Confirm that no funds are held, or add a fund.");
  }], ["Confirm a correction", (p, c) => {
    const s = card(c, p, "Review correction");
    heading(s, "Review your correction");
    words(s, "Confirm the amounts below. This saves a new revision and keeps the earlier entry recoverable in history.");
    instance(s, C.Fact, { Layout: "Row", Label: "Lunch", Value: "8,00€ → 9,50€" }, full);
    answers(c, s, [["Confirm correction", { kind: "Accent" }], ["Keep editing"]]);
  }]],
  [["Opening another day with a draft", (p, c) => {
    const s = card(c, p, "Unsaved day");
    heading(s, "Your changes are still here");
    words(s, "Save this day or discard its draft before opening 17 November 2026.");
    answers(c, s, [["Keep editing"], ["Save this day", { kind: "Accent" }], ["Discard and open day"]]);
  }], ["Confirm a whole run", (p, c) => {
    const s = card(c, p, "Confirm");
    words(s, "Confirm to save these statements, including their bank-sheet contents and your reviewed cash decisions, to your connected Google Sheet.");
    button(c, s, "Confirm and save 12 statements", { kind: "Accent" });
  }]],
];
