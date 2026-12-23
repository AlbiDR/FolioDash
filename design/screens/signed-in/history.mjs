// The JSON history file, signed in (history-view.tsx, history-ready.tsx). Mock file and counts.
import { instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { openHead } from "../import.mjs";
import * as P from "./parts.mjs";

const INTRO = "Saves a whole history file to your connected spreadsheet, one statement at a time, in order. Each statement is checked with the same rules as a single import, and each save is read back. It can be repeated safely: it resumes after what the spreadsheet already holds.";
const state = (inner, disabled) => (body, phone) => {
  openHead(body, "Import an existing FolioDash JSON history file", phone);
  const s = P.sheet(body, "Import history", phone);
  P.h(s, "Import history");
  P.para(s, INTRO);
  const f = P.group(s, "History file (.json)");
  P.para(f, "History file (.json)", "color/text");
  const file = instance(f, C["File field"], {}, phone ? P.full : { width: 420 });
  P.fix(file, { name: "File name" }, { characters: "mock-history.json" });
  inner(s, phone);
};
function ready(s, phone) {
  P.message(s, "result", {
    title: "Ready",
    body: [
      "mock-history.json holds 60 statements, from 15 January 2022 to 15 December 2026. Your spreadsheet already holds 48; 12 new months will be saved.",
      "Each month in this file carries its exact bank statement. Any month your spreadsheet holds without its statement gets it attached, in one step. The figures already saved do not change, and a statement that does not reproduce its month is refused.",
    ],
    actions: [["Save 12 new months and attach bank statements", "Accent", 420]],
  }, phone);
}
function saving(s, phone) {
  P.para(s, "Saving… 5 of 12 saved. Keep this page open.", "color/text");
  P.progress(s, phone ? 324 : 640, 5 / 12);
}
function done(s) {
  P.para(s, "Done: 12 months saved to your spreadsheet and checked. The Overview now shows the history your spreadsheet holds.", "color/text");
}

export const states = [["ready", ready], ["saving", saving], ["done", done]]
  .map(([title, inner]) => ({ page: "Import history", title: "History file, " + title, draw: state(inner) }));
