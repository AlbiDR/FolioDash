// The questions a statement can raise about a fund, and the answers that stop it (features/import/cash-*.tsx,
// excel-dates-step.tsx, steps/same-fund-question.tsx, manual/manual-entry.tsx), word for word. Mock values: the three funds of the signed-in import,
// one new fund, and one the demo portfolio closed before.
import { instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { fundCard, summary, rail } from "../signed-in/review.mjs";
import { askDay, historyList, wrongFile } from "../signed-in/history-list.mjs";
import * as P from "../signed-in/parts.mjs";
import { message, card, words, hint, heading, field, fix, full } from "../wrong-kit.mjs";

const DATE = "17 December 2026";
const HELD = { name: "Global Equity", isin: "XSDEMOEQ0008", value: "25˙337,62€", net: "17˙610,00€" };
const NEW = { name: "Clean Energy", isin: "XSDEMOCE0004", value: "1˙000,00€", net: "0,00€" };
const GONE = { name: "Gold", isin: "XSDEMOGD0001", value: "No value", net: "1˙930,00€" };
const ZERO = { name: "Euro Bonds", isin: "XSDEMOBD0006", value: "0,00€", net: "12˙210,00€" };
const BACK = { name: "Tech Growth", isin: "XSDEMOTC0007", value: "2˙500,00€", net: "−1˙100,43€" };

const ADDED = "Include money switched in from another fund.";
const BOUGHT = "Worked out from the average cost. Correct it if you paid a fee, or enter 0 if no money was added.";
const EMPTY = "Left empty counts as 0,00.";
const PAID = "Enter the actual total paid to you when you sold the fund, not just the profit. Enter 0 if nothing was received.";
const SOLD = "Total money received from the sale (EUR)";
const WRONG = {
  sold: "Confirm whether you sold all of this fund. If you still hold it, go back and include its value or choose a complete statement.",
  sale: "Enter the total money received from selling this fund, not just the profit. Use Italian notation, for example 1˙000,50. Enter 0 if there was none.",
  opening: "Enter how much you have put in so far. Enter 0 if it was nothing.",
  back: "Say whether you hold this fund again.",
  money: "Answer the question about money movements above.",
  read: "That amount cannot be read. Use Italian notation, for example 1˙000,50.",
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
const choice = (question, answer) => (p, phone) => { words(p, question); P.yesNo(p, phone, answer); };
const gone = (answer) => choice("This fund is not included in your update. Did you sell all of it?", answer);
const zero = (answer) => choice("This update lists the fund at zero value. Do you still hold it?", answer);
const both = (...draws) => (p, phone) => draws.forEach((d) => d(p, phone));
const sale = (value, state = "Filled") => (p) => money(p, state, SOLD, value, PAID);
const moved = (state, added, note) => (p, phone) => {
  money(p, state, "Money added to this fund (EUR)", added, note);
  money(p, "Rest", "Money received from this fund (EUR)", "0,00", EMPTY);
  P.button(p, phone, "No money moved for this fund", "Secondary", 260);
};
const held = (answer) => choice("This fund was closed, and your update gives it a value. Do you hold it again?", answer);
const RAIL = { head: "Ready to save?", date: DATE, before: "30˙649,57€", button: "Yes, save it", foot: "Saves to your own Google Sheet." };

// a fund typed by name, then found in the bank's file under its ISIN (steps/same-fund-question.tsx)
const WHY = "You typed Global Equity without an ISIN, so FolioDash cannot tell which fund of the bank file it is.";
const typedFacts = (p, found) => {
  P.fact(p, "You typed: Global Equity", "25˙185,81€");
  if (found) P.fact(p, "In the file: Global Equity A, XSDEMOEQ0008", "25˙337,62€");
};
const MOVED = "Enter what you added to this fund or received from it. If nothing moved here, press \"No money moved for this fund\".";
const step = (c, p) => {
  const s = card(c, p, "Your history");
  heading(s, "Your history");
  return s;
};

const leftOut = (answer, then) => (p, c) => {
  const s = card(c, p, "Money that is not counted");
  heading(s, "Some money in this file is not counted");
  words(s, "FolioDash does not know what to do with this part of the bank file, so your portfolio value does not include it.");
  P.fact(s, "Insurance", "1˙250,00€");
  words(s, "Leave it out of your portfolio?", "small/semibold");
  hint(s, "Choose No if this money is part of your investments.");
  P.yesNo(s, c.phone, answer);
  if (then) words(s, then);
};

export const cashQuestions = [
  [["A new fund, asked", fund(NEW, "New fund", { ask: (p) => { money(p, "Rest", "Money you put in (EUR)", "0,00", ADDED); money(p, "Rest", "Short name (optional)", " "); } })],
   ["A new fund, answered", fund(NEW, "New fund", { ask: (p) => { money(p, "Filled", "Money you put in (EUR)", "1˙000,00", ADDED); money(p, "Rest", "Short name (optional)", " "); } })]],
  [["More shares than last time: the money, worked out", fund(HELD, "Still held", { ask: (p, phone) => { P.hint(p, "120 more shares"); moved("Filled", "2˙400,00", BOUGHT)(p, phone); } })],
   ["Fewer shares: the money is asked", fund(HELD, "Still held", { ask: (p, phone) => { P.hint(p, "20 fewer shares, worth about 485,00€ at the statement's price"); money(p, "Rest", "Money added to this fund (EUR)", "0,00"); money(p, "Rest", "Money received from this fund (EUR)", "0,00"); P.button(p, phone, "No money moved for this fund", "Secondary", 260); } })]],
  [["A fund the file does not list, asked", fund(GONE, "Not included in this update", { ask: gone() })],
   ["Sold: what was received", fund(GONE, "Not included in this update", { ask: both(gone("Yes"), sale("2˙929,88")) })]],
  [["A fund listed at zero value: still held is chosen", fund(ZERO, "Still held", { ask: zero("Yes") })],
   ["Zero value because it was sold", fund(ZERO, "Still held", { ask: both(zero("No"), sale("0,00", "Rest")) })]],
  [["A closed fund with value again, asked", fund(BACK, "Closed before, held again", { ask: held() })],
   ["Held again, with the money that went in", fund(BACK, "Closed before, held again", { ask: both(held("Yes"), moved("Filled", "2˙500,00")) })]],
  [["Not held again: the update cannot be saved", fund(BACK, "Closed before, held again", { ask: (p, phone) => { held("No")(p, phone); hint(p, "Then this update cannot be saved. Check the file, or choose another one."); } })],
   ["Where other money moved, after Yes", (p, c) => {
     const s = card(c, p, "Nothing seems to have moved");
     words(s, "Did any money go in or out?", "small/semibold");
     hint(s, "Payouts count too.");
     P.yesNo(s, c.phone, "Yes");
     hint(s, "Say when and in which fund. Then enter the amounts.");
     hint(s, "To fix a figure you entered wrong before, do not add it here. Press \"Edit\" under Saved statements.");
     for (const [label, Value] of [["When", "Choose the dates"], ["Fund", "Choose a fund"]]) { words(s, label, "small/semibold"); instance(s, C["Select field"], { Value }, full); }
     P.button(s, c.phone, "Add the amounts", "Secondary", 200);
   }]],
  // In the app these stand inside the warning itself (steps/left-out-question.tsx).
  [["Bank money without a rule: asked", leftOut()], ["Left out: what follows", leftOut("Yes", "You can go on. Your portfolio value will not include this money.")]],
  [["Not left out: what to do instead", leftOut("No", "Then do not save this file. Enter the values by hand and add this money as a fund.")]],
  [["Confirm pressed too early: each open question says so", (p, c) => {
    fundCard(p, GONE, { state: "Not included in this update", ask: gone(), wrong: WRONG.sold }, c.phone);
    fundCard(p, BACK, { state: "Closed before, held again", ask: held(), wrong: WRONG.back }, c.phone);
    words(p, "Some questions above still need an answer.", "small/regular", "color/loss");
  }], ["The panel beside them, on a phone under them", (p, c) => rail(p, c.phone, { ...RAIL, bar: c.phone ? 324 : 302, share: 0.6, status: "3 of 5 funds answered.", after: "Pending" })]],
  [["Sold, but nothing entered", fund(GONE, "Not included in this update", { ask: both(gone("Yes"), sale("0,00", "Invalid")), wrong: WRONG.sale })],
   ["An amount that cannot be read", fund(HELD, "Still held", { ask: moved("Invalid", "1,000.50"), wrong: WRONG.read })]],
  [["A first statement, with no starting amount entered", fund(HELD, undefined, { before: false, ask: (p) => money(p, "Invalid", "Money you have put in so far (EUR)", "0,00"), wrong: WRONG.opening })]],
  [["The money question left open", (p, c) => {
    const s = card(c, p, "Money in and out");
    words(s, "Did any money go in or out?", "small/semibold");
    P.yesNo(s, c.phone);
    instance(s, C["Disclosure row"], { Chevron: "Down", Label: "What counts as money in or out" }, full);
    hint(s, "Extra investments, partial sales, distributions, switches.");
    fundCard(s, HELD, { wrong: WRONG.money }, c.phone);
  }], ["A fund closed earlier: nothing to answer", fund({ ...BACK, value: "No value" }, "Closed earlier", {})]],
  [["Every question answered, and it still cannot be recorded", (p, c) => {
    message(c, p, "Error", { title: "This cannot be recorded yet", issues: [["", "Choose a day later than the latest saved statement."], ["", "The fund name must be plain text, up to 160 characters."]] });
    rail(p, c.phone, { ...RAIL, bar: c.phone ? 324 : 302, share: 1, status: "5 of 5 funds answered.", after: "Pending" });
  }], ["Every question answered: what each fund becomes", (p, c) => {
    const s = card(c, p, "Summary");
    summary(s, c.phone, DATE, [[HELD, "Still held", "0,00€", "0,00€", "17˙610,00€"], [NEW, "New fund", "1˙000,00€", "0,00€", "1˙000,00€"], [ZERO, "Still held", "0,00€", "0,00€", "12˙210,00€"],
      [BACK, "Held again", "2˙500,00€", "0,00€", "1˙399,57€"], [GONE, "Fully sold", "0,00€", "2˙929,88€", "−999,88€"]]);
    rail(p, c.phone, { ...RAIL, bar: c.phone ? 324 : 302, share: 1, status: "Every fund is answered.", after: "31˙219,69€" });
  }]],
  [["By hand: a new fund removed", (p, c) => message(c, p, "Info", { body: "Clean Energy was removed from this entry. Nothing has been saved.", actions: [["Undo removal"]] })]],
  [["Typed by name, then in the bank's file: asked before anything about money", (p, c) => {
    const s = card(c, p, "Same fund");
    words(s, "Is this the same fund?", "small/semibold");
    hint(s, WHY);
    typedFacts(s, true);
    P.yesNo(s, c.phone);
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
  }, wrong: MOVED })], ["One statement from before the latest one", (p, c) =>
    message(c, p, "Info", { title: "This day is before your last statement", body: "It goes into your history at its own place, and FolioDash asks about its money there.", actions: [["Add it to your history"]] })]],
  [["Several files, one of them wrong: the others go on", (p, c) => historyList(c, step(c, p), "1 of 3 statements ready. 2 need you.", [
    ["15 December 2026", "december.xlsx · 3 funds", "ready"],
    ["15 December 2026", "december (1).xlsx. The same statement as december.xlsx.", "out"],
    ["17 December 2026", "edited.xlsx", "needs", wrongFile(c, [["M5", "The shares and price of Global Equity do not make its value. They make 23˙337,62€, but the file says 25˙337,62€."]])],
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
