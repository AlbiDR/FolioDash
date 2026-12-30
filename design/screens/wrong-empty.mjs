// Nothing there yet, or not loaded yet. Flat: these only inform.
import { V, frame, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { message, card, button, words, hint, heading, none, full, fix } from "./wrong-kit.mjs";

/** The card as the app titles it, holding one sentence under the drawing of what belongs there. */
function plain(c, p, title, sentence, icon) {
  const s = card(c, p, title);
  heading(s, title);
  none(s, sentence, icon);
}
const chart = (c, p, title, text) => {
  const s = card(c, p, title);
  heading(s, title);
  const box = frame(s, { name: "Plot", h: 160, layout: "v", main: "center", radius: "shape/md", stroke: "edge/card" });
  none(box, text, "Portfolio");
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
    words(s, "No statements have been imported yet.");
    button(c, s, "Add your first statement", { kind: "Accent" });
  }], ["Funds: nothing matches the search", (p, c) => {
    const s = card(c, p, "Holdings");
    heading(s, "Holdings");
    const find = frame(s, { name: "Find", layout: "v", gap: "space/2" }); // as on Portfolio
    words(find, "Find a fund", "small/semibold");
    const line = frame(find, { name: "Search line", layout: "h", gap: "space/3" });
    fix(instance(line, C["Search field"], { Placeholder: "zzz" }, full), { name: "Placeholder" }, { fill: V("color/text") });
    instance(line, C.Link, { Kind: "Action", Label: "Clear search" });
    none(s, "No funds match. Try another name or ISIN.", "Search");
  }]],
  [["Funds: none held", (p, c) => plain(c, p, "Holdings", "No funds are held.", "Portfolio")],
   ["Fund with no statement", (p, c) => plain(c, p, "Statement history", "This fund has no statements yet.", "Statements")]],
  [["Checkpoints: none", (p, c) => plain(c, p, "Your checkpoints", "No checkpoints yet.", "Checkpoints")],
   ["Another workbook: none confirmed", (p, c) => plain(c, p, "Kept from another workbook", "No confirmed checkpoints.", "Checkpoints")]],
  [["Expenses: no day yet", (p, c) => plain(c, p, "Your record", "No recorded days in this view yet. Start with a day above, or choose a past date to backfill.", "Expenses")],
   ["Expenses: nothing to review, or not checked", (p, c) => { // never both: the app says one or the other
    plain(c, p, "Your record", "Nothing needs attention in this view.", "Expenses");
    plain(c, p, "Your record", "Your expense record has not been checked yet.", "Expenses");
  }]],
  [["Activity: no match", (p, c) => plain(c, p, "All activity", "Nothing matches. Clear the search or choose another view or month.", "Activity")],
   ["Your data: nothing to check, nothing to restore", (p, c) => {
    message(c, p, "Success", { title: "Nothing to check yet", body: "No months are saved yet." });
    message(c, p, "Error", { title: "Nothing to restore", body: "This device holds no saved statements." });
  }]],
  [["Chart: nothing to plot", (p, c) => chart(c, p, "Performance", "There is nothing to plot yet.")],
   ["Chart: fund without a value", (p, c) => chart(c, p, "Performance", "This fund has no value to plot yet.")]],
  [["Chart: no unit price", (p, c) => chart(c, p, "Value per share", "No saved statement gives this fund's number of shares yet, so there is no value per share to plot.")],
   ["Chart: no fund to compare", (p, c) => chart(c, p, "Value of each fund", "No fund has a value to plot yet.")]],
  [["A screen loading (after 300 ms)", (p, c) => message(c, p, "Busy", { body: "Loading view…" })],
   ["Checkpoints loading", (p, c) => message(c, p, "Info", { body: "Checking your checkpoints." })]],
  [["Your data: work in progress", (p, c) => {
    for (const s of ["Checking your latest saved history…", "Reading and checking your saved statements…", "Checking and organizing your data…", "Restoring your spreadsheet and checking the result…", "Restoring or checking your previous portfolio history…"]) message(c, p, "Busy", { body: s });
  }], ["Other waits", (p, c) => {
    for (const s of ["Reading and checking your history file…", "Connecting to Google and checking your expense records…", "Checking the original operation…", "Checking your spreadsheet without writing…"]) message(c, p, "Busy", { body: s });
  }]],
];
