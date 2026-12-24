// Sign-in, reconnect, the header's status, and hidden amounts.
import { add, ref, V, frame, instance, text } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import * as P from "./signed-in/parts.mjs";
import { message, card, button, link, linkWords, words, hint, heading, field, full, fix } from "./wrong-kit.mjs";

const IMPORT = "Sample import.";
const sample = (c, p, body, o = {}) => message(c, p, o.tone ?? "Info", { body, ...o });
const GOOGLE = ["Continue with Google"];
const notSigned = (c, p, reason) => message(c, p, "Error", { title: "Not signed in", body: reason });

// the card of Your data (signed-in/your-data.mjs), with its facts in two columns because it is half as wide here
function connection(c, p, status, action, o = {}) {
  const s = card(c, p, "Your connection");
  heading(s, "Your connection");
  P.statusLine(s, o.attention ? "color/warning" : "color/muted", status);
  const facts = frame(s, { name: "Sheet facts", layout: "v", gap: "space/0" });
  const pair = () => (c.phone ? facts : frame(facts, { name: "Pair", layout: "h", gap: "space/3", cross: "min" }));
  const top = pair(), sheet = frame(top, { name: "Your Google Sheet", layout: "v", gap: "space/1", pad: ["space/2", "space/0"] });
  words(sheet, "Your Google Sheet", "small/regular", "color/muted");
  link(sheet, "Open in Google Sheets", "Demo", 18);
  P.fact(top, "Statements saved", "12", "Stacked");
  const last = pair();
  P.fact(last, "Last checked against Google", o.checked ?? "5 minutes ago", "Stacked");
  P.fact(last, "Sheet health", "Healthy: every record passed its checks", "Stacked");
  button(c, s, action, { kind: "Accent", state: o.state ?? "Rest" });
  link(s, "Use a different Google account");
}
const DATA = "Your\u00a0data", START = `${IMPORT} Start your own on ${DATA}.`; // a space that never breaks, so the link stays on one line

export const signIn = [
  [["Sample notice", (p, c) => sample(c, p, IMPORT + " Continue with Google to save the files you review here.", { actions: [GOOGLE] })],
   ["Waiting for Google", (p, c) => sample(c, p, IMPORT + " Complete the Google sign-in to continue.", { tone: "Busy", actions: [["Waiting for Google…", { state: "Busy" }]] })]],
  [["No client ID set up", (p, c) => linkWords(sample(c, p, START), START, DATA)],
   ["Sign-in failed, on the sample notice", (p, c) => fix(sample(c, p, IMPORT + " Continue with Google to save the files you review here.", { extra: "Not signed in. The Google window was blocked. Allow pop-ups for this site and try again. Nothing was created or changed. Your import review is still here.", actions: [GOOGLE] }), { name: "Extra", type: "TEXT" }, { fill: V("color/loss"), fontWeight: 400 })]],
  [["Every way sign-in fails", (p, c) => {
    notSigned(c, p, "The Google window was blocked. Allow pop-ups for this site and try again. Nothing was created or changed.");
    notSigned(c, p, "Google sign-in took too long. Close the old Google window and try again. Your saved copy is still available.");
    notSigned(c, p, "Permission was declined. Nothing was created or changed.");
    notSigned(c, p, "The sign-in window was closed. Nothing was created or changed.");
    notSigned(c, p, "Google sign-in could not start. Check that this site's address is allowed for its client ID. Nothing was created or changed.");
  }], ["Google answered, but not with yes", (p, c) => {
    message(c, p, "Error", { title: "Reconnect with Google", body: "Google no longer accepts this session. Choose Reconnect with Google. FolioDash asks for the account it remembers; if that is not the account that owns your FolioDash sheet, choose Use a different Google account. Your saved copy was not changed.", actions: [["Reconnect with Google"]] });
    message(c, p, "Error", { title: "Could not reach your Google Sheet", body: "The browser could not reach Google. Check your connection and try again. Your saved copy was not changed." });
    message(c, p, "Warning", { title: "This check was superseded", body: "A newer check or connection change replaced this request. Your saved copy was not changed by this request. Check the current connection status." });
  }]],
  [["Connected", (p, c) => {
    message(c, p, "Success", { title: "Your Google Sheet is ready", body: "A private spreadsheet was created in your Google Drive. Import your first bank statement to start your portfolio." });
    message(c, p, "Success", { title: "Updated from your Google Sheet", body: "Loaded 12 statements." });
    message(c, p, "Success", { title: "Already up to date", body: "Your saved copy matches your Google Sheet (12 statements)." });
    message(c, p, "Success", { title: "This device was forgotten", body: "The saved copy on this device was removed. Your Google Sheet is unchanged." });
  }], ["Signed out, no client ID", (p, c) => {
    const s = card(c, p, "Your connection");
    heading(s, "Your connection");
    P.statusLine(s, "color/muted", "Not set up yet.");
    words(s, "Connect Google to create a private spreadsheet in your Drive. You control who can share it.");
    hint(s, "Add a Google client ID under Advanced to connect.");
    button(c, s, "Continue with Google", { kind: "Accent", state: "Disabled" });
  }]],
  [["Saved copy, waiting for a tap", (p, c) => connection(c, p, "Showing your saved copy. Your next tap renews Google access quietly, then checks for changes.", "Sync now")],
   ["Reconnect needed", (p, c) => connection(c, p, "Google access could not be renewed quietly. Reconnect to check your latest history.", "Reconnect with Google", { attention: true })]],
  [["Google unreachable", (p, c) => connection(c, p, "Google could not be reached. Showing your saved copy; automatic checks resume when available.", "Sync now", { attention: true, checked: "2 days ago" })],
   ["Renewing, and syncing", (p, c) => connection(c, p, "Renewing Google access with the account FolioDash remembers…", "Syncing…", { state: "Busy" })]],
  [["Sheet needs attention, or is missing checkpoints", (p, c) => {
    message(c, p, "Error", { title: "Your Google Sheet needs attention", body: "Your Google Sheet's records failed their checks, so they were not used. This device still has your saved copy. Nothing was changed." });
    message(c, p, "Warning", { body: "Your Google Sheet needs attention.", link: "See what to do" });
    message(c, p, "Warning", { body: "Google is missing checkpoints already saved on this device. Your copy was kept. Review the workbook before saving another checkpoint." });
  }], ["Portfolio attention", (p, c) => {
    message(c, p, "Unknown", { body: "A history change needs checking before you save another statement.", link: "Check it" });
    message(c, p, "Warning", { body: "Your latest statement is 41 days old (11 November 2026). Add the next one to keep these figures current.", link: "Add statement" });
  }]],
  [["Sheet health, every answer", (p, c) => {
    const s = card(c, p, "Sheet health");
    words(s, "Sheet health", "small/regular", "color/muted");
    for (const h of ["Not checked in this visit", "Healthy: every record passed its checks", "Cannot be opened", "Holds no statements", "Records failed their checks", "Update FolioDash to open this history", "Not a FolioDash sheet"])
      words(s, h, "small/semibold");
  }], ["Statuses", (p, c) => {
    const s = card(c, p, "Statuses");
    for (const [kind, label] of [["Recorded", "Recorded"], ["Needs review", "Needs review"], ["Not entered", "Not entered"], ["New", "New"], ["Note", "Estimate"]])
      instance(s, C.Status, { Kind: kind, Label: label });
  }]],
];

const CHIPS = [["Saved on this device · tap to sync", "Tap to sync"], ["Reconnect with Google", "Reconnect"], ["Google unavailable · device copy", "Device copy"], ["Sheet needs attention", "Needs attention"]];
const TWO_LINES = 45; // the words of a longer tooltip need a second line on a phone
const UPDATES = [["Rest", "Get the latest version"], ["Ready", "A new version is ready. Press to load it."], ["Checking", "Checking for a newer version…"], ["Current", "This is the latest version"], ["Failed", "The newer version couldn't be downloaded. Try again."], ["Failed", "Can't reach the server"], ["Failed", "Updates aren't available here"], ["Checking", "Loading the latest version…"], ["Rest", "A newer version is ready. It loads when you finish."], ["Rest", "A newer version is still downloading. You can load it when it's ready."], ["Locked", "Finish or cancel the review first"]];

export const header = [
  [["Status chip: only when something is asked of you", (p, c) => {
    const s = card(c, p, "Status chips");
    for (const [long, short] of CHIPS) instance(s, C["Status chip"], { Label: c.phone ? short : long });
  }], ["Healthy, demo and quiet renewal: no chip", (p, c) => {
    instance(p, C["Top bar"], { Place: c.phone ? "Phone" : "Desktop", Back: "No", Title: "Portfolio" }, full);
    hint(p, "The header holds its buttons alone.");
  }]],
  [["Refresh button: each answer and its words", (p, c) => {
    const s = card(c, p, "Refresh button");
    for (const [state, tip] of UPDATES) {
      const row = frame(s, { name: "Answer", layout: "h", gap: "space/2-5" });
      instance(row, C["Update button"], { State: state });
      const t = instance(row, C.Tooltip, { Words: tip });
      if (c.phone && tip.length > TWO_LINES) { add("node.set", { ids: [ref(t)], sizingH: "fill" }); fix(t, { name: "Words", type: "TEXT" }, { textAutoResize: "height", sizingH: "fill" }); }
    }
  }], ["The version that just arrived, and the privacy button", (p, c) => {
    const s = card(c, p, "After an update");
    if (c.phone) {
      hint(s, "On a phone the version chip is left out, and the privacy button is its eye alone.");
      for (const [glyph, says] of [["eye-off", "Amounts hidden"], ["eye", "Amounts shown"]]) {
        const row = frame(s, { name: says, layout: "h", gap: "space/2-5" });
        instance(row, C["Icon button"], { Icon: glyph });
        hint(row, says);
      }
      return;
    }
    instance(s, C["Update chip"], { Revision: "3bd393c" });
    instance(s, C["Privacy hidden"]);
    instance(s, C["Privacy button"]);
  }]],
];

const M = "••••€";
const UP = "+" + M, DOWN = "−" + M;
function table(parent, ...rows) { // the first row names the columns
  const t = frame(parent, { name: "Table", layout: "v", gap: "space/0" });
  rows.forEach(([First, Second, Third], i) => instance(t, C["Table row"], { Kind: i ? "Row" : "Head", First, Second, Third }, full));
}
function masked(node, pairs) { for (const [has, to] of pairs) fix(node, { type: "TEXT", text: has }, { characters: to }); }

export const hidden = [
  [["Portfolio value", (p) => {
    const v = instance(p, C["Value card"], { Figure: M }, full);
    masked(v, [["64.140", M], ["+20.095", UP], ["+1.786", UP], ["+193", UP]]);
    fix(v, { type: "TEXT", text: "+" }, { textAlign: "right" });
  }], ["Fund cards", (p) => {
    instance(p, C["Fund card"], { Result: "Gain", Name: "Global Equity", ISIN: "XSDEMOEQ0008", Value: M, Return: "+50,40%", Gain: UP, "Net invested": M, Share: "34,37%" }, full);
    const second = instance(p, C["Fund card"], { Result: "Loss", Name: "Emerging Markets", ISIN: "XSDEMOEM0002", Value: M, Return: "−13,66%", Gain: DOWN, "Net invested": M, Share: "8,00%" }, full);
    fix(second, { name: "Swatch" }, { fill: V("fund/2") });
  }]],
  [["Table and record", (p, c) => {
    const s = card(c, p, "Recorded values");
    table(s, ["Statement", "Value", "Net invested"], ["15 Dec 2026", M, M], ["15 Nov 2026", M, M]);
    instance(s, C["Record card"], { Date: "26 January 2022", Note: "January 2022 close", "First label": "Portfolio value", "First value": M, "Second label": "Net invested", "Second value": M }, full);
  }], ["Fields hide what you type: press to show", (p, c) => {
    field(card(c, p, "Record a checkpoint"), "Text field", "Masked", "Total value (EUR)", "••••");
    field(card(c, p, "Money in and out"), "Text field", "Masked", "Total money received from the sale (EUR)", "••••", "Enter the actual total paid to you when you sold the fund, not just the profit. Enter 0 if nothing was received.");
  }]],
  [["Copied text leaves amounts out", (p, c) => {
    const s = card(c, p, "Kept from another workbook");
    heading(s, "Kept from another workbook");
    words(s, "These checkpoints belong to a workbook that is not the one connected now. They are kept on this device, read only. They are not restored into a new workbook. Amounts are hidden, so the text below and the copy leave them out.", "small/regular", "color/muted");
    const list = frame(s, { name: "Checkpoints", layout: "v", gap: "space/0" });
    for (const date of ["18 Aug 2026", "22 Jul 2025"]) { // the note goes under the date in a card this narrow
      const row = frame(list, { name: "Checkpoint", layout: "h", gap: "space/3", pad: ["space/2", "space/0"], cross: "center" });
      const name = frame(row, { name: "Words", layout: "v", gap: "space/0" });
      words(name, date, "small/semibold");
      words(name, "Sample", "small/regular", "color/muted");
      text(row, M, "small/regular", "color/text", { name: "Value" });
      P.divider(list);
    }
    button(c, s, "Copy as text");
    field(s, "Text area", "Filled", "The same list as text", "2026-08-18  hidden  Sample\n2025-07-22  hidden  Sample"); // as the app copies it
  }], ["A save waiting, amounts hidden", (p, c) => message(c, p, "Unknown", { body: "A save was sent but its outcome was never confirmed. Nothing else can be saved until it is checked. Checking only reads; it never sends the save again.", extra: "Save of 18 November 2026, " + M, actions: [["Check outcome", { kind: "Accent" }]] })]],
];
