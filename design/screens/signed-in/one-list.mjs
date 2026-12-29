// Older statements, typed months and bank files in one list, and an import left unfinished (features/import/history/).
// Mock values: months around the first saved statement, of 15 December 2021.
import { frame, text } from "../../file/lib.mjs";
import * as P from "./parts.mjs";
import { head, entry } from "./import.mjs";
import { historyList, twoWays, versions } from "./history-list.mjs";
import { savedNext } from "./money.mjs";

/** The list and what it opens to, in the card where one statement is added otherwise. */
const listed = (title, trail, inner) => (body, phone) => {
  head(body, trail, "List");
  const s = P.sheet(body, title, phone);
  P.h(s, title);
  inner(s, phone);
  if (title !== "Type a month" && trail === "Values") P.link(s, "Back to adding one statement");
};
const OCTOBER = ["31 October 2021", "Typed by you · 2 funds", "ready"];
const NOVEMBER = ["November 2021", "Between two statements", "missing"];
function empty(s, phone) {
  P.hint(s, "Start with what you have, in any order. You can use both ways.");
  twoWays({ phone }, s, "Two ways");
}
const mixed = (s, phone) => historyList({ phone }, s, "2 statements are ready, October 2021 to December 2026.",
  [OCTOBER, NOVEMBER, ["17 December 2026", "17 december.xlsx · 3 funds", "ready"]], true);
const twice = (s, phone) => historyList({ phone }, s, "0 of 2 statements ready. 2 need you.", [
  ["31 October 2021", "october.xlsx · 2 funds", "needs", versions({ phone })],
  ["31 October 2021", "Typed by you · 2 funds", "needs"],
]);
// what each fund was worth in the first saved statement, which these amounts are typed beside
const FIRST = [["Global Equity", "19˙640,00€", "18˙420,00"], ["Euro Bonds", "8˙705,00€", "8˙910,00"]];
function typing(s, phone) {
  P.hint(s, "Copy the values from your bank for that day.");
  P.dateField(P.group(s, "Day"), "Statement date", "31/10/2021");
  const row = frame(s, { name: "Funds", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  for (const [name, then, value] of FIRST) {
    const c = frame(row, { name: "Fund · " + name, layout: "v", gap: "space/2-5", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
    text(c, name, "body/semibold", "color/text", { fill: true });
    P.hint(c, `${then} on 15 December 2021`);
    P.field(c, "Worth on 31 October 2021 (EUR)", value);
    P.link(c, "I did not have it");
  }
  P.button(s, phone, "Add another fund");
  P.actions(s, phone, [["Add to your history", "Accent", 200], ["Back to the list"]]);
}
function unfinished(body, phone) {
  P.para(body, "Latest statement: 15 December 2026.");
  entry(body, phone, undefined, (s) => P.message(s, "info", { title: "You have an unfinished import", body: ["2 statements, not saved yet. 2 answers are still missing."], actions: [["Go on", "Accent"], ["Discard it"]] }, phone));
}

export const states = [
  { page: "Import", title: "Your history, nothing in it yet", draw: listed("Add your history", "Values", empty) },
  { page: "Import", title: "Your history, a typed month, a missing one and a file", draw: listed("Your history", "Values", mixed) },
  { page: "Import", title: "Your history, one day typed and in a file", draw: listed("Your history", "Values", twice) },
  { page: "Import", title: "Type a month", draw: listed("Type a month", "Values", typing) },
  { page: "Import", title: "The money after an older statement", draw: listed("Money in and out", "Money", savedNext) },
  { page: "Import", title: "An unfinished import", draw: unfinished },
];
