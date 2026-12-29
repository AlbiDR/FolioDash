// Add a statement. Wording is the live screen's, word for word.
import { add, ref, frame, text, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";
import { message } from "./wrong-kit.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample import. Continue with Google to save the files you review here.";
const INTRO = "For your first statement, have ready how much you have put into each fund.";
const CONNECT = "Statements are saved in a Google Sheet of your own. Until you connect it, nothing you add here is saved.";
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
  ["Choose a file or enter the values, and say whether you bought or sold any funds.", "Check the result.", "Connect Google, if you have not yet, and save to your own spreadsheet."].forEach((s, i) => {
    const line = frame(steps, { name: "Step", layout: "h", gap: "space/2", cross: "min" });
    text(line, `${i + 1}.`, "small/semibold", "color/muted");
    para(line, s);
  });
  para(steps, "Nothing is saved before you confirm.");
  para(part("The bank file"), "The holdings file exactly as Fideuram exports it (.xlsx, with a sheet named Il Mio Patrimonio). Do not rearrange its columns. You can choose several files at once, or one workbook with a statement on each sheet. Files from other banks, .xls, .csv and PDF are not read: enter those values by hand.");
  para(part("By hand"), "First whether you bought or sold any funds, then what each fund is worth. For a new fund add the ISIN, the fund's 12-character code on your bank statement, if it has one. A fund without one is recognised by its name, so write it the same way each time.");
}
const TYPED = "I want to type it myself";
/** The two ways to add a statement, signed out and signed in. */
export function ways(parent, phone, choose = "Choose Excel files", { hand: typed = true } = {}) {
  const row = frame(parent, { name: "Ways in", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  // each way states its own words: a text property's default is shared by both variants
  const way = (name, body) => instance(row, C["Import choice"], { Way: name === TYPED ? "By hand" : "Bank file", Title: name, Body: body }, full);
  const bank = way("I have my bank's Excel file", "The quickest way: the .xlsx file of your holdings from Fideuram fills in every value and share count. It is read in this browser and never uploaded. Only what you confirm is saved, to your own Google Sheet.");
  const hand = typed && way(TYPED, "Good after adding or taking out money. You need each fund's value from your bank.");
  if (choose !== "Choose Excel files") fix(bank, { name: "Label", type: "TEXT" }, { characters: choose }); // a replacement is one file
  if (!phone) for (const c of [bank, hand].filter(Boolean)) fix(c, { type: "INSTANCE" }, { sizingH: "fixed", width: 200 });
  if (!phone) for (const c of [bank, hand].filter(Boolean)) add("node.set", { ids: [ref(c)], sizingV: "fixed", height: 160 }), fix(c, { name: "Body" }, { sizingV: "fill" }); // one height, buttons level
}
function workspace(parent, phone) {
  const s = sheet(parent, "Add a statement", { pad: phone ? "space/3" : "space/4" });
  message({ phone }, s, "Info", { title: "Connect your Google Sheet first", body: CONNECT, link: "Connect it in Your data" });
  ways(s, phone);
  openHead(s, "How it works and what you need");
  guide(s, phone);
}
/** The app's file box. A chosen file is named in the text color; while a save runs, the button and the name are dimmed. */
export function fileField(parent, phone, chosen, busy = false) {
  const f = instance(parent, C["File field"], { Chosen: chosen ? "Yes" : "No", Interaction: busy ? "Disabled" : "Rest" }, phone ? full : { width: 420 });
  if (chosen) fix(f, { name: "File name" }, { characters: chosen });
}
export const JSON_ROW = "Import a FolioDash history file";
/** The JSON history section, open: the same card signed out and signed in. Gives back the card, for what follows the file. above(card): a notice over the file field. */
export function history(parent, phone, chosen, busy, above) {
  const h = sheet(parent, "History file", { pad: phone ? "space/3" : "space/4" });
  openHead(h, JSON_ROW, phone);
  const about = frame(h, { name: "About", layout: "v", gap: "space/2" });
  text(about, "Import history", "body/semibold", "color/text", { name: "Heading" });
  text(about, HISTORY, "small/regular", "color/muted", { fill: true });
  above?.(h);
  const field = frame(h, { name: "Field", layout: "v", gap: "space/1" });
  text(field, "History file (.json)", "small/semibold", "color/text");
  fileField(field, phone, chosen, busy);
  return h;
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
  history(body, true);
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
  history(main, false);
  return f;
}
