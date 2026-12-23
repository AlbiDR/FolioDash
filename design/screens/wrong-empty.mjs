// Nothing there yet, or not loaded yet. Flat: these only inform.
import { frame, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { message, card, button, link, words, hint, heading, none, field, full } from "./wrong-kit.mjs";

function plain(c, p, title, text, note) {
  const s = card(c, p, title);
  if (title === "Your checkpoints" || title === "Kept from another workbook") heading(s, title);
  none(s, text);
  if (note) link(s, note, "Demo");
}
const chart = (c, p, title, text) => {
  const s = card(c, p, title);
  if (title === "Performance") words(s, title, "body/semibold");
  const box = frame(s, { name: "Plot", h: 160, layout: "v", main: "center", radius: "shape/md", stroke: "edge/card" });
  none(box, text);
};

export const empty = [
  [["Portfolio with no statement", (p, c) => {
    const s = card(c, p, "Your portfolio starts with one statement");
    heading(s, "Your portfolio starts with one statement");
    words(s, "Import your latest bank statement, or bring your existing history. You check the dates, opening amounts and money movements before anything is saved.");
    button(c, s, "Add your first statement", { kind: "Accent" });
    hint(s, "Your figures appear here after your first confirmed import.");
    instance(s, C["Disclosure row"], { Label: "Record a value-only checkpoint instead" }, full);
  }], ["Fund not found", (p, c) => {
    const s = card(c, p, "Fund not found");
    heading(s, "Fund not found");
    words(s, "No fund with that identifier is in your history.");
    instance(s, C["Disclosure row"], { Label: "See the funds you hold" }, full);
  }]],
  [["Month by month with no statement", (p, c) => {
    const s = card(c, p, "Months");
    none(s, "No statements have been imported yet.");
    button(c, s, "Add your first statement", { kind: "Accent" });
  }], ["Funds: nothing matches the search", (p, c) => {
    const s = card(c, p, "Holdings");
    field(s, "Text field", "Filled", "Name or ISIN", "zzz");
    none(s, "No funds match. Try another name or ISIN.");
    link(s, "Clear search");
  }]],
  [["Funds: none held", (p, c) => plain(c, p, "Holdings", "No funds are held.")],
   ["Fund with no statement", (p, c) => plain(c, p, "Statements", "This fund has no statements yet.")]],
  [["Checkpoints: none", (p, c) => plain(c, p, "Your checkpoints", "No checkpoints yet.")],
   ["Another workbook: none confirmed", (p, c) => plain(c, p, "Kept from another workbook", "No confirmed checkpoints.")]],
  [["Expenses: no day yet", (p, c) => plain(c, p, "Record", "No recorded days in this view yet. Start with a day above, or choose a past date to backfill.")],
   ["Expenses: nothing to review, not checked", (p, c) => {
    const s = card(c, p, "Record");
    none(s, "Nothing needs attention in this view.");
    none(s, "Your expense record has not been checked yet.");
  }]],
  [["Activity: no match", (p, c) => plain(c, p, "Activity", "No recorded day matches. Clear the search or choose All.")],
   ["Checked: nothing to check", (p, c) => {
    message(c, p, "Success", { title: "Nothing to check yet", body: "No months are saved yet." });
    message(c, p, "Success", { title: "Nothing to restore", body: "This device holds no saved statements." });
  }]],
  [["Chart: nothing to plot", (p, c) => chart(c, p, "Performance", "There is nothing to plot yet.")],
   ["Chart: fund without a value", (p, c) => chart(c, p, "Performance", "This fund has no value to plot yet.")]],
  [["Chart: no unit price", (p, c) => chart(c, p, "Price per share", "No saved bank statement lists this fund's units yet, so there is no price to plot.")],
   ["Chart: no fund to compare", (p, c) => chart(c, p, "Funds", "No fund has a value to plot yet.")]],
  [["A screen loading (after 300 ms)", (p, c) => message(c, p, "Busy", { body: "Loading view…" })],
   ["Checkpoints loading", (p, c) => message(c, p, "Info", { body: "Checking your checkpoints." })]],
  [["Your data: work in progress", (p, c) => {
    for (const s of ["Checking your latest saved history…", "Reading and checking your saved statements…", "Checking and organizing your spreadsheet…", "Restoring your spreadsheet and checking the result…", "Restoring or checking your previous portfolio history…"]) message(c, p, "Busy", { body: s });
  }], ["Other waits", (p, c) => {
    for (const s of ["Reading and checking your history file…", "Connecting to Google and checking your expense records…", "Checking the original operation…", "Checking your spreadsheet without writing…"]) message(c, p, "Busy", { body: s });
  }]],
];
