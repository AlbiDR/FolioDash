// Things that went wrong before or around a save, and questions asked before something is undone.
import { instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { kept } from "./states/checkpoint-states.mjs";
import { PREVIOUS, TITLE, restore } from "./states/your-data-states.mjs";
import * as P from "./signed-in/parts.mjs";
import { message, card, button, answers, words, strongWords, hint, heading, consent, consentCard, field, full } from "./wrong-kit.mjs";

const NOTHING_LOCKED = "Finish the import or go back to the list before leaving. Your reviewed answers are still here.";
const UPDATE = "A new version of FolioDash is ready.";
const BANNER = (c, p, tail) => message(c, p, "Info", { body: UPDATE + tail, actions: [["Reload to update", { state: "Disabled" }]] });

export const errors = [
  [["A file being read", (p, c) => message(c, p, "Busy", { body: "Reading and checking the file…" })],
   ["The file has problems", (p, c) => message(c, p, "Warning", { body: "The file was checked. It has problems, described below." })]],
  [["The file cannot be read", (p, c) => message(c, p, "Error", { title: "This file cannot be read", body: "The file could not be read.", extra: "Choose the file exactly as the bank exported it." })],
   ["No holdings sheet", (p, c) => message(c, p, "Error", { title: "No holdings sheet found", body: "None of the sheets in this file match the supported Fideuram holdings layout. Choose the file exactly as the bank exported it." })]],
  [["A file that cannot be used, with its cells", (p, c) => message(c, p, "Error", { title: "This file cannot be used as it is", issues: [["M5", "The shares and price of Global Equity do not make its value. They make 27.104,20€, but the file says 29.104,20€."], ["E7", "Gold is in this file twice."]], hintText: "The file was probably changed after the bank made it. Download it again and choose the new file." })],
   ["Read in a different form", (p, c) => message(c, p, "Result", { title: "Read in a different form", body: "The file was not in the bank's exact form. Below is what was different and what was left out. Nothing was guessed.", issues: [["L8, L9", "the risk figure cannot be read and is ignored"], ["", "the file has no grand total line"]] })]],
  [["Typed by hand: no answer yet", (p, c) => {
    const s = card(c, p, "Typed by hand");
    heading(s, "Did you buy or sell any funds?");
    P.boxes(s, [["No, only the prices changed", "You still have the same shares"], ["Yes, in some funds", "Bought, sold, switched or got a payout"]], -1);
    words(s, "Choose yes or no.");
  }], ["Typed by hand: a value is missing", (p, c) => {
    const s = card(c, p, "Typed by hand");
    heading(s, "Global Equity");
    instance(s, C["Amount field"], { Content: "Empty", Interaction: "Invalid", Label: "Worth now", Error: "Enter what this fund is worth." }, full);
  }]],
  [["Fields: a wrong date", (p, c) => {
    const s = card(c, p, "Record a checkpoint");
    field(s, "Date field", "Invalid", "Date", "02/01/2027", "Choose 22 December 2026 or earlier.");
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
   ["An update waits for the review", (p, c) => { BANNER(c, p, " Finish the import or go back to the list before updating."); BANNER(c, p, " Save or discard the expense draft, or check its uncertain save, before updating."); }]],
  [["A screen that did not load", (p, c) => message(c, p, "Error", { title: "This view could not load", body: "Check your connection before reloading. Reloading discards unsaved entries.", actions: [["Reload view", { kind: "Accent" }]] })],
   ["A screen that stopped working", (p, c) => message(c, p, "Error", { title: "This view stopped working", body: "This is a fault in FolioDash, not in your connection. Entries you had not saved here are lost. Reload to continue.", actions: [["Reload view", { kind: "Accent" }]] })],
   ["History file problems", (p, c) => {
    message(c, p, "Error", { title: "This cannot be imported", body: "This file is not a FolioDash history file." });
    message(c, p, "Error", { title: "This cannot be imported", body: "The spreadsheet already holds different statements from this file, so nothing was changed." });
  }]],
  [["Expense backup refused", (p, c) => {
    message(c, p, "Info", { body: "Choose an expense backup smaller than 2 MB." });
    message(c, p, "Info", { body: "This backup failed its format, history or checksum checks. Nothing was changed." });
  }], ["Copying checkpoints refused", (p, c) => kept(c, p, { copied: "Copying was not allowed. Select the text below instead." })]],
];

// a question that takes its button's place
const forget = (c, p) => message(c, p, "Warning", { title: "Forget this device?", body: "This removes the saved copy, any unfinished import or typed statement, Google access and the remembered account from this device and signs you out. Your Google Sheet is not touched, and you can continue with Google again any time.", actions: [["Yes, forget this device", { kind: "Accent" }], ["Keep it", { state: "Focus" }]] });
const REPLACE = "I understand that this replaces the current portfolio history.";
const prev = (c, p, on, state) => consentCard(c, p, { title: TITLE, body: PREVIOUS, sentence: REPLACE, label: state === "Busy" ? "Restoring…" : "Restore previous history", on, state });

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
  [["Delete a statement: running", (p, c) => message(c, p, "Warning", { title: "Delete the statement of 15 December 2026?", body: "Your figures go back to the statement before it. You can put it back afterwards.", actions: [["Deleting…", { kind: "Accent", state: "Busy" }], ["Keep it", { state: "Disabled" }]] })],
   ["Delete the only statement: asked", (p, c) => message(c, p, "Warning", { title: "Delete the statement of 15 December 2026?", body: "Your portfolio will be empty until you add another statement. You can put it back afterwards.", actions: [["Yes, delete it", { kind: "Accent" }], ["Keep it", { state: "Focus" }]] })]],
  [["Put a deleted statement back: asked", (p, c) => message(c, p, "Warning", { title: "Put back the statement of 15 December 2026?", actions: [["Yes, put it back", { kind: "Accent" }], ["Leave it", { state: "Focus" }]] })],
   ["Put a statement back: running", (p, c) => message(c, p, "Warning", { title: "Put back the statement of 15 December 2026?", actions: [["Putting it back…", { kind: "Accent", state: "Busy" }], ["Leave it", { state: "Disabled" }]] })]],
  [["Consent: locked until ticked", (p, c) => prev(c, p, "No", "Disabled")],
   ["Consent: ticked", (p, c) => prev(c, p, "Yes", "Rest")]],
  [["Consent: running", (p, c) => prev(c, p, "Yes", "Busy")],
   ["Restore from this device", (p, c) => restore(c, p, { empty: true, expenses: false })]],
  [["Restore an expense backup", (p, c) => message(c, p, "Result", { body: "42 recorded days, 47 saved entries and corrections, 0 conflicting days requiring review.", consent: ["Restore this history into my empty expense store"], hintText: "Tick the confirmation above to enable restore once Google is checked.", actions: [["Restore expense history", { kind: "Accent", state: "Disabled" }]] })],
   ["Backup into a store that has history", (p, c) => message(c, p, "Result", { body: "42 recorded days, 47 saved entries and corrections, 0 conflicting days requiring review.", extra: "Your expense store already contains saved history. Restore will refuse to overwrite it. Existing entries can be corrected in Expenses." })]],
  [["Radio choices: the money question", (p, c) => {
    const s = card(c, p, "Money in and out");
    words(s, "Did money go in or out?", "small/semibold");
    P.boxes(s, [["Yes, money went in or out"], ["No money moved"]], 0);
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
