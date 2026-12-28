// The Excel history steps (excel-history-view.tsx, excel-dates-step.tsx, money/, excel-confirm-stage.tsx). Mock values.
import * as P from "./parts.mjs";
import { again, head } from "./import.mjs";
import { historyList } from "./history-list.mjs";
import { money } from "./money.mjs";
import { TOTAL } from "./review.mjs";

const SHEETS = [["17-12-2026", "17 December 2026", TOTAL], ["19-12-2026", "19 December 2026", "44.102,60€"]]; // the sheet's name, its date, its total
const step = (title, trail, inner, newest) => (body, phone) => {
  head(body, trail, newest);
  again(body, phone);
  const s = P.sheet(body, title, phone);
  P.h(s, title);
  inner(s, phone);
};
const reset = (s) => P.link(s, "Return to statement selection (reset answers)");
function dates(s, phone) {
  historyList({ phone }, s, "2 statements ready. Nothing is saved until you confirm at the end.",
    SHEETS.map(([, date]) => [date, "demo-history.xlsx · 3 funds", "ready"]), true);
}
const review = (answered) => (s, phone) => {
  money(s, phone, { answered });
  reset(s);
};
function list(s, saved) {
  P.para(s, `2 statements reviewed. ${saved} saved and checked. Each statement is saved separately; if saving stops, earlier confirmed statements remain saved.`, "color/text");
  const moved = ["Put in until then: 32.250,00€.", "Money added: 200,00€."];
  SHEETS.forEach(([, date, total], i) => {
    P.divider(s);
    P.para(s, `${i + 1}. ${date}: 3 funds, ${total}. ${moved[i]} ${i < saved ? "Saved to your spreadsheet and checked." : "Not yet confirmed saved."}`, "color/text");
  });
}
function confirm(s, phone) {
  list(s, 0);
  P.para(s, "Confirm to save these statements, including their bank-sheet contents and your reviewed cash decisions, to your connected Google Sheet.");
  P.actions(s, phone, [["Confirm and save 2 statements", "Accent", 280], ["Back to the money (keep answers)", "Secondary", 300]]);
  reset(s);
}
function saving(s, phone) {
  list(s, 1);
  P.para(s, "Saving and checking statement 2 of 2. Keep this page open.", "color/text");
  P.progress(s, phone ? 324 : 640, 0.5);
}
function done(s, phone) {
  list(s, 2);
  P.message(s, "success", { body: ["All selected statements are saved to your spreadsheet and checked. Your portfolio is ready to view."] }, phone);
  P.actions(s, phone, [["View your portfolio", "Accent", 220], ["Import more statements", "Secondary", 240]]);
}

export const states = [
  { page: "Import", title: "Excel, your history", draw: step("Your history", "Money", dates) },
  { page: "Import", title: "Excel, the money of every statement", draw: step("Money in and out", "Money", review(false)) },
  { page: "Import", title: "Excel, the money answered", draw: step("Money in and out", "Money", review(true)) },
  { page: "Import", title: "Excel, confirm", draw: step("Review and save your history", "Money", confirm) },
  { page: "Import", title: "Excel, saving", draw: step("Review and save your history", "Saving", saving, SHEETS[0][1]) },
  { page: "Import", title: "Excel, done", draw: step("Your history is ready", "Done", done, SHEETS[1][1]) },
];
