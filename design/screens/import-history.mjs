// Import a whole history. Wording is the live screen's; the guide and the JSON section are Add a statement's own.
import { frame, text, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";
import { openHead, guide, history } from "./import.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample import history. Continue with Google to import your own history.";
const BANK = "The Excel file (.xlsx) of your holdings from Fideuram. Read in this browser, never uploaded. Saving stores what you reviewed in your own Google Sheet.";

function notice(p, layout) {
  const note = instance(p, C.Notice, { Layout: layout }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: MESSAGE });
}
function choose(parent, phone) {
  const head = frame(parent, { name: "Steps", layout: phone ? "v" : "h", gap: "space/2", ...(phone ? {} : { main: "spaceBetween", cross: "center" }) });
  text(head, "Choose your history files", "body/semibold", "color/text", { name: "Heading" });
  instance(head, C["Step trail"]);
  const s = sheet(parent, "History files", { pad: phone ? "space/3" : "space/4" });
  const bank = instance(s, C["Import choice"], { Way: "Bank file", Title: "From a bank file", Body: BANK }, full);
  if (!phone) fix(bank, { type: "INSTANCE" }, { sizingH: "fixed", width: 200 });
  openHead(s, "How it works and what you need");
  guide(s, phone);
}

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"] });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body, "Stacked");
  choose(body, true);
  instance(history(body), C["File field"], {}, full);
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"] });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main, "Row");
  choose(main, false);
  instance(history(main, { pad: "space/4" }), C["File field"], {}, { width: 420 });
  return f;
}
