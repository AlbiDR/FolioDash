// The list a chosen history stands in, one row per statement by date (excel-dates-step.tsx, steps/statement-day.tsx).
// Mock values.
import { frame, text, instance, icon } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import * as kit from "../wrong-kit.mjs";

const STATE = { ready: ["Recorded", "Ready"], needs: ["Needs review", "Needs you"], out: ["Note", "Left out"] };
/** One statement: its day, its file, where it stands. answer(box) draws what it opens to. */
function row(p, [day, file, state, answer]) {
  const r = frame(p, { name: "Statement · " + day, layout: "v", gap: "space/2-5", pad: ["space/2", "space/3", answer ? "space/3" : "space/2", "space/3"], radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
  const line = frame(r, { name: "Statement line", layout: "h", gap: "space/2", cross: "center" });
  const words = frame(line, { name: "Words", layout: "v", gap: "space/0" });
  text(words, day, "small/semibold", "color/text", { fill: true });
  text(words, file, "caption/regular", "color/muted", { fill: true });
  instance(line, C.Status, { Kind: STATE[state][0], Label: STATE[state][1] });
  icon(line, answer ? "chevron-up" : "chevron-down", "size/icon-small", "color/muted");
  answer?.(r);
}
/** The whole list with its count above and its one button under it. */
export function historyList(c, p, status, rows, ready = false) {
  kit.hint(p, status);
  const list = frame(p, { name: "Your history", layout: "v", gap: "space/2" });
  for (const r of rows) row(list, r);
  kit.button(c, p, "Continue", { kind: "Accent", state: ready ? "Rest" : "Disabled" });
}
/** A file that is itself wrong: what is wrong in it, then the right file or none. */
export const wrongFile = (c, issues) => (p) => {
  kit.message(c, p, "Warning", { title: "This file cannot be used as it is", issues, hintText: "The file was probably changed after the bank made it." });
  kit.answers(c, p, [["Choose the bank's file", { kind: "Accent" }], ["Leave it out"]]);
};
/** A day only the person can say. more: a further answer, such as that both days are right. */
export const askDay = (c, title, body, value, more = []) => (p) => {
  kit.message(c, p, "Warning", { title, body });
  kit.field(p, "Date field", "Filled", "Statement date", value);
  kit.answers(c, p, [["Use this date", { kind: "Accent" }], ...more.map((label) => [label]), ["Leave it out"]]);
};
