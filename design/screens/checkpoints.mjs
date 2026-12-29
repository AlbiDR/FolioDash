// Checkpoints. Wording and figures are the live capture's.
import { V, frame, text, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";
import { popup } from "./popups.mjs";
import * as kit from "./wrong-kit.mjs";
import * as P from "./signed-in/parts.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample checkpoint log. Continue with Google to record your own checkpoints.";
const FORM = "The total value of your funds on a day between two statements. It is value only: it includes any money you paid in or took out, and it never changes a statement or a gain.";
const TODAY = "18/11/2026"; // the sample's day
const LIST = "Newest first. On the Performance chart a day shows its latest checkpoint; every one is listed here.";
const ROWS = [["18 August 2026", "99˙064,71€"], ["22 July 2025", "82˙220,76€"], ["1 August 2024", "79˙162,73€"], ["18 June 2023", "68˙386,43€"], ["29 July 2022", "41˙055,67€"]];

function notice(p, layout) {
  const note = instance(p, C.Notice, { Layout: layout }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: MESSAGE });
}
function head(parent, title, words) {
  const h = frame(parent, { name: "Head", layout: "v", gap: "space/1" });
  text(h, title, "lead/semibold", "color/text", { name: "Heading" });
  fix(text(h, words, "small/regular", "color/muted", { fill: true }), undefined, { wrapStyle: "pretty" }); // as the app: no word alone on the last line
}
/** An amount field's label: the name, then the currency in regular gray. */
function euros(parent, label, state, value) {
  const f = frame(parent, { name: label, layout: "v", gap: "space/1" });
  const line = frame(f, { name: "Label line", layout: "h", gap: "space/1" });
  text(line, label, "small/semibold", "color/text", { name: "Label" });
  text(line, "(EUR)", "small/regular", "color/muted", { name: "Currency" });
  const box = kit.field(f, "Text field", state, label, value);
  fix(box, { name: "Label", type: "TEXT" }, { visible: false }); // said on the line above
}
/**
 * The one form and the one list. In the sample everything is switched off, as in the app. off: the fields and the button are locked.
 * above(s), below(s): what stands between the words and the fields, and under the button.
 */
export function form(parent, phone, { signedIn = false, day, off = !signedIn, value, invalid, note = " ", above, below, box = phone ? {} : { sizingH: "fixed", w: 470 } }) {
  const s = sheet(parent, "Record a checkpoint", { pad: phone ? "space/3" : "space/4", box });
  head(s, "Record a checkpoint", FORM);
  above?.(s);
  const pair = frame(s, { name: "Date and value", layout: "h", gap: "space/2", cross: "min" });
  const date = P.dateField(pair, "Date", day, undefined, off ? "Disabled" : "Filled");
  if (off) fix(date, { name: "Icon/calendar" }, { visible: false }); // nothing to open
  euros(pair, "Total value", off ? "Disabled" : invalid ? "Invalid" : value ? "Filled" : "Rest", value ?? "12˙345,67");
  kit.field(s, "Text field", off ? "Disabled" : note === " " ? "Rest" : "Filled", "Note (optional)", note);
  instance(s, C.Button, { Kind: "Accent", Interaction: off ? "Disabled" : "Rest", Label: "Save checkpoint" }, { ...full, height: 48 });
  below?.(s);
}
const REMOVE = 56; // the word's own width: its press area hangs 8 outside on each side
export function list(parent, phone, { signedIn = false } = {}) {
  const s = sheet(parent, "Your checkpoints", { pad: phone ? "space/3" : "space/4", box: phone ? {} : { sizingH: "fixed", w: 659 } });
  head(s, "Your checkpoints", LIST);
  const t = frame(s, { name: "Table", layout: "v", gap: "space/0" });
  const line = (name, props) => {
    const r = frame(t, { name, layout: "h", gap: "space/3" });
    const cells = instance(r, C["Table row"], props, full);
    fix(cells, { name: "Divider" }, { visible: false }); // the rule below runs under Remove too
    if (phone) fix(cells, { name: "Second" }, { visible: false }); // the note stands under the date
    else { // as live: the date column is narrow and the note starts right after it
      fix(cells, { name: "First column" }, { sizingH: "fixed", width: 120 });
      fix(cells, { name: "Second" }, { textAlign: "left", sizingH: "fill", fill: V("color/muted") });
    }
    const end = frame(r, { name: "Action", w: REMOVE, h: name === "Head" ? 32 : 44 });
    P.divider(t);
    return end;
  };
  if (!phone) line("Head", { Kind: "Head", First: "Date", Second: "Note", Third: "Value" });
  for (const [date, value] of ROWS)
    instance(line("Checkpoint", phone ? { Kind: "Noted", First: date, Note: "Sample", Second: " ", Third: value } : { Kind: "Row", First: date, Second: "Sample", Third: value }),
      C.Link, { Kind: "Action", Interaction: signedIn ? "Rest" : "Disabled", Label: "Remove" }, { x: -8, y: 0 });
  instance(s, C["Disclosure row"], { Label: "About checkpoints" }, full);
}

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"] });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body, "Stacked");
  form(body, true, { day: TODAY });
  list(body, true);
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}
export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"] });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main, "Row");
  const cols = frame(main, { name: "Columns", layout: "h", gap: "space/4", cross: "min" });
  form(cols, false, { day: TODAY });
  list(cols, false);
  return f;
}
export function popups() {
  const fill = (b) => text(b, "If a workbook is ever recreated from this device, checkpoints are not restored into it. This list stays on this device until you choose Forget this device.", "small/regular", "color/muted", { fill: true });
  return [{ title: "About checkpoints", phone: popup(null, "Phone", "About checkpoints", fill, { tall: false }), desktop: popup(null, "Desktop", "About checkpoints", fill, { tall: false }) }];
}
