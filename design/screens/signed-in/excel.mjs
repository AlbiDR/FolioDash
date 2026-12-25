// The Excel history steps (excel-history-view.tsx, excel-dates-step.tsx, excel-confirm-stage.tsx). Mock values.
import { frame, text } from "../../file/lib.mjs";
import * as P from "./parts.mjs";
import { again, head } from "./import.mjs";
import { questions, TOTAL } from "./review.mjs";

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
  P.para(s, "All files were checked locally. Select the statements to include and check every date. They will be reviewed oldest first. This selection step does not save anything.");
  P.hint(s, "Select one statement per valuation date. Each date must be later than your latest saved statement.");
  P.hint(s, "For a workbook with several statements, a full date in each sheet name is proposed (YYYY-MM-DD or DD-MM-YYYY). Otherwise enter it below. The workbook's creation date is never applied to all its sheets.");
  P.actions(s, phone, [["Exclude statements on or before the latest saved date", "Secondary", 420]]);
  const row = frame(s, { name: "Statements", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  for (const [sheetName, , total] of SHEETS) {
    const c = frame(row, { name: sheetName, layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
    text(c, `demo-history.xlsx / ${sheetName}`, "small/semibold", "color/text", { fill: true });
    P.check(c, "Include this statement", true);
    P.dateField(c, "Statement date", sheetName.replaceAll("-", "/"));
    P.para(c, `3 funds. Funds subtotal: ${total}.`, "color/text");
  }
  // the app says nothing extra while the selection is valid
  P.hint(s, "2 of 2 statements selected.");
  P.actions(s, phone, [["Review selected statements in date order", "Accent", 368]]);
}
function review(s, phone) {
  P.para(s, "demo-history.xlsx / 17-12-2026. Statement date: 17 December 2026. 0 reviewed; nothing saved yet.", "color/text");
  questions(s, phone, { mode: "answered", review: true });
  reset(s);
}
function list(s, saved) {
  P.para(s, `2 statements reviewed. ${saved} saved and checked. Each statement is saved separately; if saving stops, earlier confirmed statements remain saved.`, "color/text");
  SHEETS.forEach(([, date, total], i) => {
    P.divider(s);
    P.para(s, `${i + 1}. ${date}: 3 funds, ${total}. ${i < saved ? "Saved to your spreadsheet and checked." : "Not yet confirmed saved."}`, "color/text");
  });
}
function confirm(s, phone) {
  list(s, 0);
  P.para(s, "Confirm to save these statements, including their bank-sheet contents and your reviewed cash decisions, to your connected Google Sheet.");
  P.actions(s, phone, [["Confirm and save 2 statements", "Accent", 280], ["Previous statement (keep answers)", "Secondary", 300]]);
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
  { page: "Import", title: "Excel, check your statements", draw: step("Check your statements", "Money", dates) },
  { page: "Import", title: "Excel, review statement 1 of 2", draw: step("Review statement 1 of 2", "Money", review) },
  { page: "Import", title: "Excel, confirm", draw: step("Review and save your history", "Money", confirm) },
  { page: "Import", title: "Excel, saving", draw: step("Review and save your history", "Saving", saving, SHEETS[0][1]) },
  { page: "Import", title: "Excel, done", draw: step("Your history is ready", "Done", done, SHEETS[1][1]) },
];
