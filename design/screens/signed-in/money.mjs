// The money of several files on one page (features/import/money/). Mock values, word for word.
import * as P from "./parts.mjs";
import { fundCard, FUNDS } from "./review.mjs";

const FEE = "Worked out from the average cost. Correct it if you paid a fee, or enter 0 if you paid nothing.";
const NEEDED = "Needed: without it, everything would look like gain. Enter 0 only if you paid nothing.";
const RECEIVED = "The whole amount paid to you. The file does not say it.";
const part = (p, title, lead) => {
  P.divider(p);
  const s = P.group(p, title, "space/3"), words = P.group(s, "Words", "space/1");
  P.h(words, title, "body/semibold");
  if (lead) P.para(words, lead);
  return s;
};
/** One fund with its one amount (money-amount.tsx): what the file says of its shares, the field, then what it leads to. */
function amount(p, name, shares, label, value, help, gain, error) {
  const s = P.group(p, name, "space/2"), words = P.group(s, "Words", "space/0");
  P.h(words, name, "small/semibold");
  P.para(words, shares);
  P.field(s, `${label} (EUR)`, value ?? "0,00", { muted: value === undefined, help, error });
  if (gain) P.gainFact(s, "Your gain so far", gain);
}
/** Two columns where two funds fit, one on a phone. */
const side = (p, phone, draws) => {
  const at = phone ? p : P.columns(p, "Funds");
  draws.forEach((draw) => draw(phone ? at : P.group(at, "Fund")));
};

/** answered: every amount is there and the last question says No. refused: Continue was pressed before that, so what is missing says so. */
export function money(s, phone, { answered = false, refused = false } = {}) {
  P.para(s, "12 statements, nothing saved yet. FolioDash compares the share counts in your files and asks only what they do not say.", "color/text");
  const start = part(s, "What you had put in by 10 January 2025", answered
    ? "Worked out from the shares and the average cost in your file. Correct it if you paid fees."
    : "The average cost is not known for one fund, so FolioDash cannot work this out. Enter everything you paid in, minus anything you took out.");
  side(start, phone, [
    (p) => amount(p, "Global Equity", "1˙200 shares at an average cost of 15,60€", "Money you have put in so far", "18˙720,00", undefined, "+3˙480,00€"),
    (p) => answered
      ? amount(p, "Euro Bonds", "90 shares at an average cost of 98,00€", "Money you have put in so far", "8˙820,00", undefined, "+610,00€")
      : amount(p, "Euro Bonds", "90 shares, no cost in euros in the file", "Money you have put in so far", undefined, NEEDED, undefined, refused && "Enter how much you have put in so far. Enter 0 if it was nothing."),
  ]);
  const changes = part(s, "Two changes found");
  P.para(changes, "Between 10 April and 10 May 2025.");
  side(changes, phone, [(p) => amount(p, "Global Equity", "120 more shares", "You paid", "2˙400,00", FEE), () => {}]);
  P.para(changes, "Between 10 August and 10 September 2025.");
  side(changes, phone, [(p) => amount(p, "Euro Bonds", "20 fewer shares, worth about 2˙092,00€ at the statement's price", "You received", answered ? "2˙085,00" : undefined, RECEIVED, undefined, refused && "Enter the money you received. Enter 0 if it was nothing."), () => {}]);
  const none = part(s, "Two statements without share counts", "FolioDash cannot tell whether you bought or sold here, so it asks.");
  P.h(none, "Did you buy or sell any funds between 10 October and 10 December 2025?", "small/semibold");
  P.para(none, "Switches and payouts count too.");
  P.yesNo(none, phone, answered ? "No" : undefined, refused);
  if (refused) P.wrong(none, "Choose an answer to continue.");
  if (answered) {
    const said = part(s, "What else you bought or sold");
    P.para(said, "You paid is what a purchase cost you, and money switched into a fund. You received is the whole amount paid out by sales, withdrawals, cash distributions and switches out, not just the profit.");
    P.para(said, "Between 10 June and 10 July 2025.");
    side(said, phone, [
      (p) => {
        fundCard(p, FUNDS[0], { amounts: ["", "30,00"] }, phone);
        P.link(p, "Remove this movement");
      },
      () => {},
    ]);
  }
  const rest = part(s, "Everywhere else, nothing seems to have moved", "The share counts are the same in the other 6 statements.");
  P.h(rest, "Did you buy or sell anything else?", "small/semibold");
  P.para(rest, "Switches and payouts count too.");
  P.yesNo(rest, phone, answered ? "No" : undefined, refused);
  if (refused) P.wrong(rest, "Choose an answer to continue.");
  P.divider(s);
  const foot = P.group(s, "Foot", "space/2");
  P.h(foot, answered ? "Everything is answered." : "4 answers are still missing.", "small/semibold");
  P.actions(foot, phone, [["Continue", "Accent", 200], ["Back to the list"]]);
  P.para(foot, "Nothing is saved yet. Your answers are kept if you go back.");
}

/** The saved statement that follows an older one: what is left of its money, now that the older one holds the rest. */
export function savedNext(s, phone) {
  P.para(s, "1 statement, nothing saved yet. FolioDash compares the share counts in your files and asks only what they do not say.", "color/text");
  const start = part(s, "What you had put in by 31 October 2021", "The average cost is not known for these funds, so FolioDash cannot work this out. Enter everything you paid in, minus anything you took out.");
  side(start, phone, [["Global Equity", "18˙000,00", "+420,00€"], ["Euro Bonds", "9˙000,00", "−90,00€"]].map(([name, value, gain]) =>
    (p) => amount(p, name, "No share count for this day", "Money you have put in so far", value, undefined, gain)));
  const next = part(s, "15 December 2021, already saved", "Its values stay as they are. What you paid and received now counts from 31 October 2021, so check what is left of it.");
  side(next, phone, [
    (p) => fundCard(p, { ...FUNDS[0], value: "19˙640,00€", net: "18˙000,00€", gain: "+640,00€" }, { amounts: ["1˙000,00", "0,00"] }, phone),
    (p) => fundCard(p, { ...FUNDS[1], value: "8˙705,00€", net: "9˙000,00€", gain: "−295,00€" }, { amounts: ["0,00", "0,00"] }, phone),
  ]);
  P.divider(s);
  const foot = P.group(s, "Foot", "space/2");
  P.h(foot, "Everything is answered.", "small/semibold");
  P.actions(foot, phone, [["Continue", "Accent", 200], ["Back to the list"]]);
  P.para(foot, "Nothing is saved yet. Your answers are kept if you go back.");
}
