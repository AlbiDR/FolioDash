// The questions a statement can raise about a fund, and the answers that stop it (features/import/cash-*.tsx,
// excel-dates-step.tsx, manual/manual-entry.tsx), word for word. Mock values: the three funds of the signed-in import,
// one new fund, and one the demo portfolio closed before.
import { frame, text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { fundCard, summary, rail } from "../signed-in/review.mjs";
import * as P from "../signed-in/parts.mjs";
import { message, card, button, words, hint, heading, consent, radio, field, fix, full } from "../wrong-kit.mjs";

const DATE = "17 December 2026";
const HELD = { name: "Global Equity", isin: "XSDEMOEQ0008", value: "29.104,20€", net: "19.250,00€" };
const NEW = { name: "Clean Energy", isin: "XSDEMOCE0004", value: "1.000,00€", net: "0,00€" };
const GONE = { name: "Gold", isin: "XSDEMOGD0001", value: "No value", net: "4.000,00€" };
const ZERO = { name: "Euro Bonds", isin: "XSDEMOBD0006", value: "0,00€", net: "9.000,00€" };
const BACK = { name: "Tech Growth", isin: "XSDEMOTC0007", value: "2.500,00€", net: "−1.077,61€" };

const ADDED = "Total invested in this new fund during the period, including money switched in from another fund. Enter 0 if none.";
const EMPTY = "Left empty counts as 0,00.";
const PAID = "Enter the actual total paid to you when you sold the fund, not just the profit. Enter 0 if nothing was received.";
const SOLD = "Total money received from the sale (EUR)";
const WRONG = {
  sold: "Confirm whether you sold all of this fund. If you still hold it, go back and include its value or choose a complete statement.",
  sale: "Enter the total money received from selling this fund, not just the profit. Use Italian notation, for example 1.000,50. Enter 0 if there was none.",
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

const UNREADABLE = "No reading of quantity, price and exchange rate matches the market value.";
const step = (c, p) => {
  const s = card(c, p, "Check your statements");
  heading(s, "Check your statements");
  return s;
};
const BEGIN = "Review selected statements in date order";
const begin = (c, s) => button(c, s, BEGIN, { kind: "Accent", state: "Disabled" });
function sheetOf(p, name, date, inner) {
  const f = frame(p, { name, layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
  text(f, "demo-history.xlsx / " + name, "small/semibold", "color/text", { fill: true });
  consent(f, "Include this statement", "Yes");
  field(f, "Date field", "Filled", "Statement date", date);
  inner(f);
}

export const cashQuestions = [
  [["A new fund, asked", fund(NEW, "New fund", { ask: (p) => { money(p, "Rest", "Money added to this fund (EUR)", "0,00", `${ADDED} ${EMPTY}`); money(p, "Rest", "Short name (optional)", " "); } })],
   ["A new fund, answered", fund(NEW, "New fund", { ask: (p) => { money(p, "Filled", "Money added to this fund (EUR)", "1.000,00", ADDED); money(p, "Rest", "Short name (optional)", " "); } })]],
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
  [["The money question left open", (p, c) => {
    const s = card(c, p, "Money in and out");
    words(s, "Did money go in or out?", "small/semibold");
    radio(s, "Yes, money went in or out"); radio(s, "No money moved");
    instance(s, C["Disclosure row"], { Chevron: "Down", Label: "What counts as money in or out" }, full);
    hint(s, "Extra investments, partial sales, distributions, switches.");
    fundCard(s, HELD, { wrong: WRONG.money }, c.phone);
  }], ["A fund closed earlier: nothing to answer", fund({ ...BACK, value: "No value" }, "Closed earlier", {})]],
  [["Every question answered, and it still cannot be recorded", (p, c) => {
    message(c, p, "Error", { title: "This cannot be recorded yet", issues: [["", "A new statement must have a valuation date later than the latest saved statement."], ["", "The fund name must be plain text, up to 160 characters."]] });
    rail(p, c.phone, { ...RAIL, bar: c.phone ? 324 : 302, share: 1, status: "5 of 5 funds answered.", after: "Pending" });
  }], ["Every question answered: what each fund becomes", (p, c) => {
    const s = card(c, p, "Summary");
    summary(s, c.phone, DATE, [[HELD, "Still held", "0,00€", "0,00€", "19.250,00€"], [NEW, "New fund", "1.000,00€", "0,00€", "1.000,00€"], [ZERO, "Still held", "0,00€", "0,00€", "9.000,00€"],
      [BACK, "Held again", "2.500,00€", "0,00€", "1.422,39€"], [GONE, "Fully sold", "0,00€", "4.612,75€", "−612,75€"]]);
    rail(p, c.phone, { ...RAIL, bar: c.phone ? 324 : 302, share: 1, status: "Every fund is answered. Ready to continue.", after: "30.059,64€" });
  }]],
  [["By hand: a fund marked as sold can come back", (p, c) => message(c, p, "Info", { body: "Gold marked as no longer held in this draft. You will review the sale and proceeds before saving. Saved history is unchanged.", actions: [["Undo removal"]] })],
   ["By hand: a new fund removed", (p, c) => message(c, p, "Info", { body: "Clean Energy removed from this draft. Nothing has been saved.", actions: [["Undo removal"]] })]],
  [["Several files, and one cannot be used", (p, c) => {
    const s = step(c, p);
    message(c, s, "Error", { title: "Choose the files again to resolve these problems", issues: [["", "demo.xlsx: no supported Fideuram holdings sheet was found."]] });
    message(c, s, "Warning", { title: "Sheets not included", body: "Check that none of these sheets contain statements you need.", issues: [["", "demo-history.xlsx / Notes: no supported holdings layout; this sheet is not included."]] });
    sheetOf(s, "17-12-2026", "17/12/2026", (f) => words(f, "3 funds. Funds subtotal: 43.948,00€."));
    hint(s, "1 of 1 statements selected.");
    begin(c, s);
  }], ["One sheet cannot be read", (p, c) => {
    const s = step(c, p);
    sheetOf(s, "17-12-2026", "17/12/2026", (f) => message(c, f, "Error", { issues: [["M5", UNREADABLE]], hintText: "Choose a fresh bank export, or exclude this statement." }));
    message(c, s, "Error", { issues: [["", "demo-history.xlsx / 17-12-2026: fix the reported sheet problems or exclude this statement."]] });
    hint(s, "1 of 1 statements selected.");
    begin(c, s);
  }]],
];
