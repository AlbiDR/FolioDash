// The questions a statement can raise about a fund, and the answers that stop it (features/import/cash-*.tsx,
// excel-dates-step.tsx, steps/same-fund-question.tsx, manual/manual-entry.tsx), word for word. Mock values: the three funds of the signed-in import,
// one new fund, and one the demo portfolio closed before.
import { instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { fundCard, summary, rail } from "../signed-in/review.mjs";
import { askDay, historyList, wrongFile } from "../signed-in/history-list.mjs";
import * as P from "../signed-in/parts.mjs";
import { message, card, words, hint, heading, consent, radio, field, fix, full } from "../wrong-kit.mjs";

const DATE = "17 December 2026";
const HELD = { name: "Global Equity", isin: "XSDEMOEQ0008", value: "29.104,20€", net: "19.250,00€" };
const NEW = { name: "Clean Energy", isin: "XSDEMOCE0004", value: "1.000,00€", net: "0,00€" };
const GONE = { name: "Gold", isin: "XSDEMOGD0001", value: "No value", net: "4.000,00€" };
const ZERO = { name: "Euro Bonds", isin: "XSDEMOBD0006", value: "0,00€", net: "9.000,00€" };
const BACK = { name: "Tech Growth", isin: "XSDEMOTC0007", value: "2.500,00€", net: "−1.077,61€" };

const ADDED = "Include money switched in from another fund.";
const BOUGHT = "Worked out from the average cost. Correct it if you paid a fee, or enter 0 if no money was added.";
const EMPTY = "Left empty counts as 0,00.";
const PAID = "Enter the actual total paid to you when you sold the fund, not just the profit. Enter 0 if nothing was received.";
const SOLD = "Total money received from the sale (EUR)";
const WRONG = {
  sold: "Confirm whether you sold all of this fund. If you still hold it, go back and include its value or choose a complete statement.",
  sale: "Enter the total money received from selling this fund, not just the profit. Use Italian notation, for example 1.000,50. Enter 0 if there was none.",
  opening: "Enter how much you have put in so far. Enter 0 if it was nothing.",
  back: "This fund was closed and now has value again. Confirm that it is held again.",
  money: "Answer the question about money movements above.",
  read: "That amount cannot be read. Use Italian notation, for example 1.000,50.",
};
const fund = (f, state, o) => (p, c) => fundCard(p, f, { state, ...o }, c.phone);
// A wrong amount keeps its hint quiet: the card's one message says what is wrong. "0,00" is never typed here, only shown.
const QUIET = { fill: { $var: "color/muted" } };
function money(p, state, label, value, note) {
  const f = field(p, "Text field", state, label, value, note);
  if (state !== "Invalid") return;
  if (note !== undefined) fix(f, { name: "Note", type: "TEXT" }, QUIET);
  if (value === "0,00") fix(f, { name: "Value", type: "TEXT" }, QUIET);
}
const choice = (question, options, chosen) => (p) => { words(p, question); options.forEach((o, i) => radio(p, o, i === chosen ? "Yes" : "No")); };
const gone = (chosen) => choice("This fund is not included in your update. Did you sell all of it?", ["Yes, fully sold", "No, I did not sell it"], chosen);
const zero = (chosen) => choice("This update lists the fund at zero value. Do you still hold it?", ["Keep it active at zero", "It was fully sold"], chosen);
const both = (...draws) => (p, phone) => draws.forEach((d) => d(p, phone));
const sale = (value, state = "Filled") => (p) => money(p, state, SOLD, value, PAID);
const moved = (state, added, note) => (p, phone) => {
  money(p, state, "Money added to this fund (EUR)", added, note);
  money(p, "Rest", "Money received from this fund (EUR)", "0,00", EMPTY);
  P.button(p, phone, "No money moved for this fund", "Secondary", 260);
};
const held = (on) => (p) => consent(p, "This fund is held again", on);
const RAIL = { head: "Ready to save?", date: DATE, before: "31.172,39€", button: "Confirm and record", foot: "Saves to your connected Google Sheet." };

// a fund typed by name, then found in the bank's file under its ISIN (steps/same-fund-question.tsx)
const WHY = "You typed Global Equity without an ISIN, so FolioDash cannot tell which fund of the bank file it is.";
const typedFacts = (p, found) => {
  P.fact(p, "You typed: Global Equity", "28.952,39€");
  if (found) P.fact(p, "In the file: Global Equity A, XSDEMOEQ0008", "29.104,20€");
};
const MOVED = "Enter what you added to this fund or received from it. If nothing moved here, press \"No money moved for this fund\".";
const step = (c, p) => {
  const s = card(c, p, "Your history");
  heading(s, "Your history");
  return s;
};

export const cashQuestions = [
  [["A new fund, asked", fund(NEW, "New fund", { ask: (p) => { money(p, "Rest", "Money you put in (EUR)", "0,00", ADDED); money(p, "Rest", "Short name (optional)", " "); } })],
   ["A new fund, answered", fund(NEW, "New fund", { ask: (p) => { money(p, "Filled", "Money you put in (EUR)", "1.000,00", ADDED); money(p, "Rest", "Short name (optional)", " "); } })]],
  [["More shares than last time: the money, worked out", fund(HELD, "Still held", { ask: (p, phone) => { P.hint(p, "120 more shares"); moved("Filled", "2.400,00", BOUGHT)(p, phone); } })],
   ["Fewer shares: the money is asked", fund(HELD, "Still held", { ask: (p, phone) => { P.hint(p, "20 fewer shares, worth about 485,00€ at the statement's price"); money(p, "Rest", "Money added to this fund (EUR)", "0,00"); money(p, "Rest", "Money received from this fund (EUR)", "0,00"); P.button(p, phone, "No money moved for this fund", "Secondary", 260); } })]],
  [["A fund the file does not list, asked", fund(GONE, "Not included in this update", { ask: gone() })],
   ["Sold: what was received", fund(GONE, "Not included in this update", { ask: both(gone(0), sale("4.612,75")) })]],
  [["A fund listed at zero value: still held is chosen", fund(ZERO, "Still held", { ask: zero(0) })],
   ["Zero value because it was sold", fund(ZERO, "Still held", { ask: both(zero(1), sale("0,00", "Rest")) })]],
  [["A closed fund with value again, asked", fund(BACK, "Closed before, held again", { ask: held("No") })],
   ["Held again, with the money that went in", fund(BACK, "Closed before, held again", { ask: both(held("Yes"), moved("Filled", "2.500,00")) })]],
  [["Confirm pressed too early: each open question says so", (p, c) => {
    fundCard(p, GONE, { state: "Not included in this update", ask: gone(), wrong: WRONG.sold }, c.phone);
    fundCard(p, BACK, { state: "Closed before, held again", ask: held("No"), wrong: WRONG.back }, c.phone);
    words(p, "Some questions above still need an answer.", "small/regular", "color/loss");
  }], ["The panel beside them, on a phone under them", (p, c) => rail(p, c.phone, { ...RAIL, bar: c.phone ? 324 : 302, share: 0.6, status: "3 of 5 funds answered.", after: "Pending" })]],
  [["Sold, but nothing entered", fund(GONE, "Not included in this update", { ask: both(gone(0), sale("0,00", "Invalid")), wrong: WRONG.sale })],
   ["An amount that cannot be read", fund(HELD, "Still held", { ask: moved("Invalid", "1,000.50"), wrong: WRONG.read })]],
  [["A first statement, with no starting amount entered", fund(HELD, undefined, { before: false, ask: (p) => money(p, "Invalid", "Money you have put in so far (EUR)", "0,00"), wrong: WRONG.opening })]],
  [["The money question left open", (p, c) => {
    const s = card(c, p, "Money in and out");
    words(s, "Did money go in or out?", "small/semibold");
    radio(s, "Yes, money went in or out"); radio(s, "No money moved");
    instance(s, C["Disclosure row"], { Chevron: "Down", Label: "What counts as money in or out" }, full);
    hint(s, "Extra investments, partial sales, distributions, switches.");
    fundCard(s, HELD, { wrong: WRONG.money }, c.phone);
  }], ["A fund closed earlier: nothing to answer", fund({ ...BACK, value: "No value" }, "Closed earlier", {})]],
  [["Every question answered, and it still cannot be recorded", (p, c) => {
    message(c, p, "Error", { title: "This cannot be recorded yet", issues: [["", "Choose a day later than the latest saved statement. For an older one, use Add earlier history."], ["", "The fund name must be plain text, up to 160 characters."]] });
    rail(p, c.phone, { ...RAIL, bar: c.phone ? 324 : 302, share: 1, status: "5 of 5 funds answered.", after: "Pending" });
  }], ["Every question answered: what each fund becomes", (p, c) => {
    const s = card(c, p, "Summary");
    summary(s, c.phone, DATE, [[HELD, "Still held", "0,00€", "0,00€", "19.250,00€"], [NEW, "New fund", "1.000,00€", "0,00€", "1.000,00€"], [ZERO, "Still held", "0,00€", "0,00€", "9.000,00€"],
      [BACK, "Held again", "2.500,00€", "0,00€", "1.422,39€"], [GONE, "Fully sold", "0,00€", "4.612,75€", "−612,75€"]]);
    rail(p, c.phone, { ...RAIL, bar: c.phone ? 324 : 302, share: 1, status: "Every fund is answered. Ready to continue.", after: "30.059,64€" });
  }]],
  [["By hand: a new fund removed", (p, c) => message(c, p, "Info", { body: "Clean Energy was removed from this entry. Nothing has been saved.", actions: [["Undo removal"]] })]],
  [["Typed by name, then in the bank's file: asked before anything about money", (p, c) => {
    const s = card(c, p, "Same fund");
    words(s, "Is this the same fund?", "small/semibold");
    hint(s, WHY);
    typedFacts(s, true);
    radio(s, "Yes, the same fund"); radio(s, "No, they are two funds");
    words(s, "Choose an answer to continue.", "small/regular", "color/loss");
  }], ["The same, when more than one fund of the file could be it", (p, c) => {
    const s = card(c, p, "Same fund");
    words(s, "Which fund in the file is Global Equity?", "small/semibold");
    instance(s, C["Select field"], { Value: "Choose a fund" }, full);
    hint(s, WHY);
    typedFacts(s, false);
  }]],
  [["Money moved, but nothing entered for a fund that is held", fund(HELD, "Still held", { ask: (p, phone) => {
    money(p, "Invalid", "Money added to this fund (EUR)", " ");
    money(p, "Invalid", "Money received from this fund (EUR)", " ");
    P.button(p, phone, "No money moved for this fund", "Secondary", 260);
  }, wrong: MOVED })], ["One statement that belongs elsewhere", (p, c) =>
    message(c, p, "Warning", { title: "This statement cannot be added here", body: "It is older than your latest statement, of 17 December 2026. Use Add earlier history for it.", actions: [["Add earlier history"]] })]],
  [["Several files, one of them wrong: the others go on", (p, c) => historyList(c, step(c, p), "1 of 3 statements ready. 2 need you.", [
    ["15 December 2026", "december.xlsx · 3 funds", "ready"],
    ["15 December 2026", "december (1).xlsx. The same statement as december.xlsx.", "out"],
    ["17 December 2026", "edited.xlsx", "needs", wrongFile(c, [["M5", "The shares and price of Global Equity do not make its value. They make 27.104,20€, but the file says 29.104,20€."]])],
    ["Date to confirm", "saved again.xlsx · 3 funds", "needs"],
    ["notes.xlsx", "This is not an Excel file, or it is damaged.", "out"],
  ])], ["A day only you can say", (p, c) => historyList(c, step(c, p), "1 of 2 statements ready. 1 needs you.", [
    ["15 December 2026", "december.xlsx · 3 funds", "ready"],
    ["Date to confirm", "19 december.xlsx · 3 funds", "needs", askDay(c, "Which day is this statement from?", "Its name points to 19 December 2026, but the file was made on 21 December 2026.", "19/12/2026")],
  ])]],
  [["Two days with the same figures", (p, c) => historyList(c, step(c, p), "1 of 2 statements ready. 1 needs you.", [
    ["15 December 2026", "december.xlsx · 3 funds", "ready"],
    ["17 December 2026", "copy.xlsx · 3 funds", "needs", askDay(c, "Two days with exactly the same figures", "It is identical to december.xlsx, of 15 December 2026. That is right only if nothing changed between the two days.", "17/12/2026", ["Both days are right"])],
  ])]],
];
