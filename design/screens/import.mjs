// Add a statement. Wording is the live screen's, word for word.
import { add, ref, frame, text, rect, icon, instance } from "../file/lib.mjs";
import { C, card } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample import. Continue with Google to save the files you review here.";
const INTRO = "Your first statement also sets the starting balances.";
const HISTORY = "Saves a whole history file to your connected spreadsheet, one statement at a time, in order. Each statement is checked with the same rules as a single import, and each save is read back. It can be repeated safely: it resumes after what the spreadsheet already holds.";

// an open section: the live screen shows both unfolded
// the app's own disclosure, drawn open: the same row every other screen uses
export function openHead(p, label, phone = true) {
  const row = instance(p, C["Disclosure row"], { Label: label, Chevron: "Up" }, full);
  if (phone && label.length > 36) { // wraps on a phone, so the row grows with it
    add("node.set", { ids: [ref(row)], sizingV: "fixed", height: 64 });
    fixes.push({ of: row, find: { name: "Label", type: "TEXT" }, set: { sizingH: "fill", textAutoResize: "height" } });
  }
}
export function guide(p, phone) {
  const cols = frame(p, { name: "Guide", layout: phone ? "v" : "h", gap: phone ? "space/3" : "space/4", cross: "min" });
  const part = (head) => {
    const f = frame(cols, { name: head, layout: "v", gap: "space/1", sizingH: "fill" });
    text(f, head, "small/semibold", "color/text", { name: "Subheading" });
    return f;
  };
  const para = (f, s) => text(f, s, "small/regular", "color/muted", { fill: true });
  const steps = part("The steps");
  ["Choose a file or enter the values.", "Check what was read and say whether money went in or out.", "Connect Google, if you have not yet, and save to your own spreadsheet."].forEach((s, i) => {
    const line = frame(steps, { name: "Step", layout: "h", gap: "space/2", cross: "min" });
    text(line, `${i + 1}.`, "small/semibold", "color/muted");
    para(line, s);
  });
  para(steps, "Nothing is saved before you confirm.");
  para(part("The bank file"), "The holdings file exactly as Fideuram exports it (.xlsx, with a sheet named Il Mio Patrimonio). Do not rearrange its columns. You can choose several files at once, or one workbook with a statement on each sheet. Files from other banks, .xls, .csv and PDF are not read: enter those values by hand.");
  para(part("By hand"), "The statement date, then each fund's name and value in euros. Add the ISIN, the fund's 12-character code on your bank statement, if it has one. A fund without one is recognised by its name, so write it the same way each time.");
}
function workspace(parent, phone) {
  const s = sheet(parent, "Add a statement", { pad: phone ? "space/3" : "space/4" });
  const ways = frame(s, { name: "Ways in", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  // each way states its own words: a text property's default is shared by both variants
  const way = (name, body) => instance(ways, C["Import choice"], { Way: name === "By hand" ? name : "Bank file", Title: name, Body: body }, full);
  const bank = way("From a bank file", "The Excel file (.xlsx) of your holdings from Fideuram. Read in this browser, never uploaded. Saving stores what you reviewed in your own Google Sheet.");
  const hand = way("By hand", "Type each fund's new value. Leave a fund empty when nothing changed.");
  if (!phone) for (const c of [bank, hand]) fix(c, { type: "INSTANCE" }, { sizingH: "fixed", width: 200 });
  if (!phone) for (const c of [bank, hand]) add("node.set", { ids: [ref(c)], sizingV: "fixed", height: 160 }), fix(c, { name: "Body" }, { sizingV: "fill" }); // one height, buttons level
  rect(s, { name: "Divider", fill: "edge/card", w: 100, h: 1, sizingH: "fill" });
  openHead(s, "How it works and what you need");
  guide(s, phone);
}
export function history(parent, box = {}) {
  const h = frame(parent, { name: "History file", layout: "v", gap: "space/2", pad: box.pad ?? "space/3", ...card });
  openHead(h, "Import an existing FolioDash JSON history file", !box.pad);
  text(h, "Import history", "body/semibold", "color/text", { name: "Heading" });
  text(h, HISTORY, "small/regular", "color/muted", { fill: true });
  const field = frame(h, { name: "Field", layout: "v", gap: "space/1" });
  text(field, "History file (.json)", "small/semibold", "color/text");
  return field;
}
function notice(p, layout) {
  const note = instance(p, C.Notice, { Layout: layout }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: MESSAGE });
}
const intro = (p) => text(p, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"] });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body, "Stacked");
  intro(body);
  workspace(body, true);
  instance(history(body), C["File field"], {}, full);
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", gap: "space/4", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"] });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main, "Row");
  intro(main);
  workspace(main, false);
  instance(history(main, { pad: "space/4" }), C["File field"], {}, { width: 420 });
  return f;
}
