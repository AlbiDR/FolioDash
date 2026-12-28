// The Excel history steps (excel-history-view.tsx, excel-dates-step.tsx, money/, excel-confirm-stage.tsx). Mock values.
import * as P from "./parts.mjs";
import { head } from "./import.mjs";
import { historyList } from "./history-list.mjs";
import { money } from "./money.mjs";
import { TOTAL } from "./review.mjs";

const SHEETS = [["17-12-2026", "17 December 2026", TOTAL], ["19-12-2026", "19 December 2026", "41.869,25€"]]; // the sheet's name, its date, its total
const step = (title, trail, inner) => (body, phone) => {
  head(body, trail, "List");
  const s = P.sheet(body, title, phone);
  P.h(s, title);
  inner(s, phone);
};
function dates(s, phone) {
  historyList({ phone }, s, "2 statements are ready, December 2026.",
    SHEETS.map(([, date]) => [date, "demo-history.xlsx · 3 funds", "ready"]), true);
}
const review = (o) => (s, phone) => money(s, phone, o);
function list(s, saved) {
  const moved = ["Put in until then: 31.750,00€", "Money added: 200,00€"], rows = P.group(s, "Statements", "space/0");
  SHEETS.forEach(([, date, total], i) => {
    P.divider(rows);
    P.listRow(rows, date, `3 funds. ${moved[i]}`, total, saved === undefined ? undefined : i < saved ? ["Recorded", "Saved and checked"] : ["Not entered", "Not confirmed yet"]);
  });
}
function confirm(s, phone) {
  P.para(s, "Nothing is saved yet. Each statement is saved on its own, so if saving stops, those already saved stay saved.");
  list(s);
  P.actions(s, phone, [["Yes, save 2 statements", "Accent", 240], ["No, go back"]]);
  P.hint(s, "Saves the values, the lists from your bank and your answers about money to your own Google Sheet.");
}
function saving(s, phone) {
  P.para(s, "1 of 2 statements saved and checked. If saving stops, those stay saved.");
  list(s, 1);
  P.para(s, "Saving and checking statement 2 of 2. Keep this page open.", "color/text");
  P.progress(s, phone ? 324 : 640, 0.5);
}
function done(s, phone) {
  P.message(s, "success", { title: "Your portfolio is up to date", body: ["Both statements are saved to your spreadsheet and checked."] }, phone);
  list(s, 2);
  P.actions(s, phone, [["See my portfolio", "Accent", 220], ["Add more statements", "Secondary", 240]]);
}

export const states = [
  { page: "Import", title: "Excel, your history", draw: step("Your history", "Values", dates) },
  { page: "Import", title: "Excel, the money of every statement", draw: step("Money in and out", "Money", review({})) },
  { page: "Import", title: "Excel, the money, going on too early", draw: step("Money in and out", "Money", review({ refused: true })) },
  { page: "Import", title: "Excel, the money answered", draw: step("Money in and out", "Money", review({ answered: true })) },
  { page: "Import", title: "Excel, confirm", draw: step("Is this right?", "Check", confirm) },
  { page: "Import", title: "Excel, saving", draw: step("Saving your history", "Saving", saving) },
  { page: "Import", title: "Excel, done", draw: step("Your history is saved", "Done", done) },
];
