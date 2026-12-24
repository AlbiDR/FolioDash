// The JSON history file, signed in (history-view.tsx, history-ready.tsx). Mock file and counts.
import { history } from "../import.mjs";
import * as P from "./parts.mjs";

const state = (inner) => (body, phone) => inner(history(body, phone, "mock-history.json", inner === saving), phone);
function ready(s, phone) {
  P.message(s, "result", {
    title: "Ready",
    body: [
      "mock-history.json holds 60 statements, from 15 January 2022 to 15 December 2026. Your spreadsheet already holds 48; 12 new months will be saved.",
      "Each month in this file carries its exact bank statement. Any month your spreadsheet holds without its statement gets it attached, in one step. The figures already saved do not change, and a statement that does not reproduce its month is refused.",
    ],
    actions: [["Save 12 new months and attach bank statements", "Accent"]],
  }, phone);
}
function saving(s, phone) {
  P.para(s, "Saving… 5 of 12 saved. Keep this page open.", "color/text");
  P.progress(s, phone ? 324 : 640, 5 / 12);
}
function done(s) {
  P.para(s, "Done: 12 months saved to your spreadsheet and checked. The Overview now shows the history your spreadsheet holds.", "color/text");
}

export const states = [["ready", ready], ["saving", saving, true], ["done", done]]
  .map(([title, inner, locked]) => ({ page: "Import history", title: "History file, " + title, draw: state(inner, locked) }));
