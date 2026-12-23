// Checkpoints. Wording and figures are the live capture's.
import { frame, text, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";
import { popup } from "./popups.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample checkpoint log. Continue with Google to record your own checkpoints.";
const FORM = "The total value of your funds on a day between two statements. It is value only: it includes any money you paid in or took out, and it never changes a statement or a gain.";
const LIST = "Newest first. On the Performance chart a day shows its latest checkpoint; every one is listed here.";
const ROWS = [["18 Aug 2026", "78.136,86€"], ["22 Jul 2025", "72.924,42€"], ["1 Aug 2024", "61.658,24€"], ["18 Jun 2023", "55.792,43€"], ["29 Jul 2022", "31.354,37€"]];

function notice(p, layout) {
  const note = instance(p, C.Notice, { Layout: layout }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: MESSAGE });
}
function head(parent, title, words) {
  const h = frame(parent, { name: "Head", layout: "v", gap: "space/1" });
  text(h, title, "lead/semibold", "color/text", { name: "Heading" });
  text(h, words, "small/regular", "color/muted", { fill: true });
}
function field(parent, label, value, box) {
  const f = frame(parent, { name: label, layout: "v", gap: "space/2", ...box });
  text(f, label, "small/semibold", "color/text", { name: "Label" });
  const well = instance(f, C["Search field"], { Placeholder: value }, full);
  return well;
}
function form(parent, phone, box) {
  const s = sheet(parent, "Record a checkpoint", { pad: phone ? "space/3" : "space/4", box });
  head(s, "Record a checkpoint", FORM);
  const inner = phone ? 324 : 420;
  const pair = frame(s, { name: "Date and value", layout: "h", gap: "space/2", cross: "min" });
  const half = { sizingH: "fixed", w: (inner - 8) / 2 };
  fix(field(pair, "Date", "2026-11-18", half), { name: "Placeholder" }, { fill: { $var: "color/text" } });
  field(pair, "Total value (EUR)", "12.345,67", half);
  field(s, "Note (optional)", " ", full);
  instance(s, C.Button, { Kind: "Accent", Interaction: "Disabled", Label: "Save checkpoint" }, full);
}
function list(parent, phone, box) {
  const s = sheet(parent, "Your checkpoints", { pad: phone ? "space/3" : "space/4", box });
  head(s, "Your checkpoints", LIST);
  const t = frame(s, { name: "Table", layout: "v", gap: "space/0" });
  const made = [];
  const make = (props) => made.push(instance(t, C["Table row"], props, full));
  if (!phone) make({ Kind: "Head", First: "Date", Second: "Note", Third: "Value" });
  for (const [date, value] of ROWS) make(phone ? { Kind: "Noted", First: date, Note: "Sample", Second: " ", Third: value } : { Kind: "Row", First: date, Second: "Sample", Third: value });
  // as live: the date column is narrow and the note starts right after it
  if (!phone) for (const row of made) { fix(row, { name: "First column" }, { sizingH: "fixed", width: 120 }); fix(row, { name: "Second" }, { textAlign: "left", sizingH: "fill" }); }
  instance(s, C["Disclosure row"], { Label: "About checkpoints" }, full);
}

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"] });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body, "Stacked");
  form(body, true);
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
  form(cols, false, { sizingH: "fixed", w: 470 });
  list(cols, false, { sizingH: "fixed", w: 659 });
  return f;
}
export function popups() {
  const fill = (b) => text(b, "If a workbook is ever recreated from this device, checkpoints are not restored into it. This list stays on this device until you choose Forget this device.", "small/regular", "color/muted", { fill: true });
  return [{ title: "About checkpoints", phone: popup(null, "Phone", "About checkpoints", fill, { tall: false }), desktop: popup(null, "Desktop", "About checkpoints", fill, { tall: false }) }];
}
