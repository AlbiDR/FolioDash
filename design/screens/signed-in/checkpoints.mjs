// Checkpoints with a spreadsheet connected (checkpoints-view.tsx). Dates and figures are mock.
import { add, frame, text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import * as P from "./parts.mjs";

const ROWS = [["18 Aug 2026", "78.136,86€"], ["22 Jul 2025", "72.924,42€"], ["1 Aug 2024", "61.658,24€"], ["18 Jun 2023", "55.792,43€"], ["29 Jul 2022", "31.354,37€"]];
function connected(body, phone) {
  const cols = frame(body, { name: "Columns", layout: phone ? "v" : "h", gap: phone ? "space/3" : "space/4", cross: "min" });
  const form = P.sheet(cols, "Record a checkpoint", phone, { box: phone ? {} : { sizingH: "fixed", w: 470 } });
  P.h(form, "Record a checkpoint");
  P.para(form, "The total value of your funds on a day between two statements. It is value only: it includes any money you paid in or took out, and it never changes a statement or a gain.");
  P.field(form, "Date", "22 December 2026");
  P.field(form, "Total value (EUR)", "12.345,67", { muted: true });
  P.field(form, "Note (optional)", " ");
  instance(form, C.Button, { Kind: "Accent", Label: "Save checkpoint" }, { ...P.full, height: 48 });

  const list = P.sheet(cols, "Your checkpoints", phone, { box: phone ? {} : { sizingH: "fixed", w: 659 } });
  P.h(list, "Your checkpoints");
  P.para(list, "Newest first. On the Performance chart a day shows its latest checkpoint; every one is listed here.");
  const t = P.group(list, "Table", "space/0");
  if (!phone) {
    const headRow = frame(t, { name: "Head", layout: "h", gap: "space/2", pad: ["space/2", "space/0"] });
    text(headRow, "Date", "caption/semibold", "color/muted", { w: 120 });
    text(headRow, "Note", "caption/semibold", "color/muted", { fill: true });
    text(headRow, "Value", "caption/semibold", "color/muted", { w: 112, align: "right" });
    text(headRow, " ", "caption/semibold", "color/muted", { w: 72 });
  }
  for (const [date, value] of ROWS) {
    P.divider(t);
    const row = frame(t, { name: "Checkpoint", layout: "h", gap: "space/2", pad: ["space/1", "space/0"], cross: "center" });
    if (phone) {
      const words = P.group(row, "Words");
      text(words, date, "small/semibold", "color/text");
      P.hint(words, "Mock note");
      text(row, value, "small/regular", "color/text");
    } else {
      text(row, date, "small/semibold", "color/text", { w: 120 });
      text(row, "Mock note", "small/regular", "color/text", { fill: true });
      text(row, value, "small/regular", "color/text", { w: 112, align: "right" });
    }
    instance(row, C.Link, { Kind: "Action", Label: "Remove" }, { sizingH: "fixed", width: 72 });
  }
  P.disclosure(list, "About checkpoints");
}
export const states = [{ page: "Checkpoints", title: "Connected", draw: connected }];
