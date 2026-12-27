// Your data, signed out. Wording is the live capture's, word for word.
import { V, add, ref, frame, text, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";
import * as P from "./signed-in/parts.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample connection. Continue with Google below to use your own data.";
const INTRO = "Manage your connection, saved history and device copy.";
const PLACES = [
  ["Google Drive", "Your record lives in your Drive. FolioDash can only access the files it created."],
  ["This device", "A local copy helps FolioDash open quickly and can be rebuilt from your Google Sheet."],
  ["On a shared device", "Anyone using this unlocked browser can see your data. Use Forget this device when you finish."],
];
/** What the screen is for. As in the app, no word stands alone on the last line. */
export const intro = (p) => fix(text(p, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true }), undefined, { wrapStyle: "pretty" });
/** The connection's state: gray words after a filled dot, signed out and signed in alike. */
export function statusLine(p, color, words) {
  P.statusLine(p, color, words);
  fix(p, { name: "Status", type: "TEXT" }, { fill: V("color/muted"), wrapStyle: "balance" });
}

function notice(p) {
  const note = instance(p, C.Notice, { Layout: "Message" }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: MESSAGE });
}
function connection(parent, phone) {
  const s = sheet(parent, "Your connection", { pad: phone ? "space/3" : "space/4" });
  const line = frame(s, { name: "Row", layout: phone ? "v" : "h", gap: "space/3", cross: phone ? "min" : "center" });
  const words = frame(line, { name: "Words", layout: "v", gap: "space/2", sizingH: "fill" });
  text(words, "Your connection", "lead/semibold", "color/text", { name: "Heading" });
  statusLine(words, "color/muted", "Not set up yet.");
  text(words, "Connect Google to create a private spreadsheet in your Drive. You control who can share it.", "small/regular", "color/text", { fill: true });
  instance(line, C.Button, { Kind: "Accent", Label: "Continue with Google" }, phone ? { ...full, height: 48 } : { width: 220, height: 48 });
}
export function places(parent, phone, inFolder = false) {
  const box = frame(parent, { name: "Where your data lives", layout: "v", gap: "space/3" });
  text(box, "Where your data lives", "lead/semibold", "color/text", { name: "Heading" });
  const cols = frame(box, { name: "Places", layout: phone ? "v" : "h", gap: phone ? "space/3" : "space/4", cross: "min" });
  for (const [name, body] of PLACES) {
    const f = frame(cols, { name, layout: "v", gap: "space/1", sizingH: "fill" });
    P.divider(f);
    const label = frame(f, { name: "Label", layout: "h", pad: ["space/2", "space/0", "space/0", "space/0"] });
    text(label, name, "small/semibold", "color/muted");
    text(f, body, "small/regular", "color/text", { fill: true });
    if (inFolder && name === "Google Drive") P.link(f, "Open your FolioDash folder", "Demo", 18);
  }
  return box;
}
export function build(p) {
  const said = "FolioDash build: ", revision = "3bd393c";
  const line = text(p, `${said}${revision} · built 2026-12-22 15:13 UTC`, "caption/regular", "color/muted", { name: "Build", fill: true });
  add("text.style", { id: ref(line), start: said.length, end: said.length + revision.length, textDecoration: "underline" }); // a link to its commit
}
/** Demo mode, off: one choice and one button. While it is on, its way out is in the header of every screen. */
export function demoMode(parent, phone) {
  const box = frame(parent, { name: "Demo mode", layout: "v", gap: "space/3" });
  P.divider(box);
  text(box, "Demo mode", "lead/semibold", "color/text", { name: "Heading" });
  text(box, "Try everything on a made-up Google account. Your own data is put aside, untouched, until you leave.", "small/regular", "color/muted", { fill: true });
  const field = frame(box, { name: "Start with", layout: "v", gap: "space/1", ...(phone ? {} : { w: 448, sizingH: "fixed" }) });
  text(field, "Start with", "small/semibold", "color/text");
  instance(field, C["Select field"], { Value: "Everything in order" }, full);
  P.hint(field, "Connected, up to date, with the sheet in its folder.");
  P.actions(box, phone, [["Start demo mode"]]);
}
export const checkpoints = (p) => instance(p, C["Disclosure row"], { Label: "View checkpoints" }, full);

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"] });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body);
  intro(body);
  connection(body, true);
  places(body, true);
  checkpoints(body);
  demoMode(body, true);
  build(body);
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"] });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main);
  intro(main);
  connection(main, false);
  places(main, false);
  checkpoints(main);
  demoMode(main, false);
  build(main);
  return f;
}
