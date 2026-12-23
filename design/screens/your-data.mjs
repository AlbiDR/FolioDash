// Your data, signed out. Wording is the live capture's, word for word.
import { add, ref, frame, text, rect, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample connection. Continue with Google below to use your own data.";
const INTRO = "Manage your connection, saved history and device copy.";
const PLACES = [
  ["Google Sheet", "Your record lives in your Drive. FolioDash can only access the spreadsheet it created."],
  ["This device", "A local copy helps FolioDash open quickly and can be rebuilt from your Google Sheet."],
  ["On a shared device", "Anyone using this unlocked browser can see your data. Use Forget this device when you finish."],
];
const divider = (p) => rect(p, { name: "Divider", fill: "edge/divider", w: 100, h: 1, sizingH: "fill" });

function notice(p) {
  const note = instance(p, C.Notice, { Layout: "Message" }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: MESSAGE });
}
function connection(parent, phone) {
  const s = sheet(parent, "Your connection", { pad: phone ? "space/3" : "space/4" });
  const line = frame(s, { name: "Row", layout: phone ? "v" : "h", gap: "space/3", cross: phone ? "min" : "center" });
  const words = frame(line, { name: "Words", layout: "v", gap: "space/2", sizingH: "fill" });
  text(words, "Your connection", "lead/semibold", "color/text", { name: "Heading" });
  instance(words, C.Status, { Kind: "Not entered", Label: "Not set up yet." });
  text(words, "Connect Google to create a private spreadsheet in your Drive. You control who can share it.", "small/regular", "color/text", { fill: true });
  instance(line, C.Button, { Kind: "Accent", Label: "Continue with Google" }, phone ? { ...full, height: 48 } : { width: 220, height: 48 });
}
function places(parent, phone) {
  const box = frame(parent, { name: "Where your data lives", layout: "v", gap: "space/3" });
  text(box, "Where your data lives", "lead/semibold", "color/text", { name: "Heading" });
  const cols = frame(box, { name: "Places", layout: phone ? "v" : "h", gap: phone ? "space/3" : "space/4", cross: "min" });
  for (const [name, body] of PLACES) {
    const f = frame(cols, { name, layout: "v", gap: "space/1", sizingH: "fill" });
    divider(f);
    const label = frame(f, { name: "Label", layout: "h", pad: ["space/2", "space/0", "space/0", "space/0"] });
    text(label, name, "small/semibold", "color/muted");
    text(f, body, "small/regular", "color/text", { fill: true });
  }
}
const build = (p) => text(p, "FolioDash build: 3bd393c-dirty · built 2026-12-22 15:13 UTC", "caption/regular", "color/muted", { name: "Build", fill: true });
const checkpoints = (p, o) => instance(p, C["Disclosure row"], { Label: "View checkpoints" }, o);

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"] });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body);
  text(body, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });
  connection(body, true);
  places(body, true);
  checkpoints(body, full);
  build(body);
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"] });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main);
  text(main, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });
  connection(main, false);
  places(main, false);
  checkpoints(main, full);
  build(main);
  return f;
}
