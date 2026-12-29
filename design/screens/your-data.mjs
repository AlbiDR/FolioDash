// Your data: three questions, in the order a person asks them (features/account/*). The pieces here draw every state of
// the page, signed out and connected. Wording is the app's, word for word.
import { add, ref, frame, text, icon, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { deepCard, stratum } from "../parts/kit.mjs";
import * as P from "./signed-in/parts.mjs";

const MESSAGE = "Sample connection. Continue with Google below to use your own data.";
const pretty = (node) => { P.fix(node, undefined, { wrapStyle: "pretty" }); return node; }; // no word alone on the last line

/** "Is my data safe?" `mark` is a tone of the notices; the shape says the state as well as the color, and the words in full. */
export function safe(p, phone, { mark = "info", answer, more, button, state = "Rest", hint, counts = ["248", "340"], box }) {
  const card = deepCard(p, "Is my data safe?", box);
  const top = stratum(card, 0, !phone, box ? { sizingV: "fill", main: "min" } : {});
  text(top, "Is my data safe?", "small/regular", "color/hero-muted", { name: "Question", fill: true });
  const line = frame(top, { name: "Answer line", layout: "h", gap: "space/2", cross: "center" });
  icon(line, "notice-" + mark, "size/icon", mark === "success" ? "color/hero-gain" : "color/on-hero");
  text(line, answer, phone ? "lead/semibold" : "title/semibold", "color/on-hero", { name: "Answer", fill: true });
  pretty(text(top, more, "small/regular", "color/hero-muted", { name: "Why", fill: true }));
  if (hint) text(top, hint, "caption/regular", "color/hero-muted", { name: "Hint", fill: true });
  const row = frame(top, { name: "Actions", layout: "h", pad: ["space/2", "space/0", "space/0", "space/0"] });
  instance(row, C.Button, { Kind: "Secondary", Label: button, Interaction: state }, phone ? { ...P.full, height: 48 } : { width: 240, height: 48 });
  if (counts === null) return card;
  ["Statements", "Days of work expenses"].forEach((label, i) => {
    const count = frame(stratum(card, i + 1, !phone), { name: label, layout: "h", h: phone ? 44 : 52, gap: "space/3", cross: "center" });
    text(count, label, "small/regular", "color/hero-muted", { name: "Label", fill: true });
    text(count, counts[i], "small/semibold", "color/on-hero", { name: "Value" });
  });
  return card;
}

/** Opening something is a link; doing something is a button. */
function place(p, name, words, { link, forget, more } = {}) {
  const f = frame(p, { name, layout: "v", gap: "space/1" });
  text(f, name, "small/semibold", "color/text", { name: "Name" });
  pretty(P.para(f, words));
  if (more) pretty(P.para(f, more));
  if (link) P.link(f, link, "Demo", 36);
  if (forget) instance(frame(f, { name: "Actions", layout: "h", pad: ["space/2", "space/0", "space/0", "space/0"] }), C.Button, { Kind: "Secondary", Label: "Forget this device" }, { width: 176, height: 40 });
}
/** "Where is it?" One link: the folder once the sheet is in it, the sheet itself until then. */
export function where(p, phone, { signedIn = true, inFolder = true, box } = {}) {
  const c = P.sheet(p, "Where is it?", phone, { box });
  P.h(c, "Where is it?");
  place(c, "In your Google Drive", signedIn ? "The original. FolioDash sees only its own files." : "Your records will live in your own Drive, in a folder only you control. FolioDash can open nothing else there.",
    { link: signedIn && (inFolder ? "Open your FolioDash folder" : "Open in Google Sheets"), more: signedIn && inFolder && "Your statement archive is complete: 248 statements." });
  P.divider(c);
  place(c, "On this device", signedIn ? "A copy, so the app opens quickly. Anyone who can use this browser can see it." : "Nothing yet. A copy is kept here once you connect, so the app opens quickly.", { forget: signedIn });
  return c;
}

const DEMO = ["Demo mode", "Try everything on a made-up account"];
const TASKS = [
  ["Check my history", "Compare it with your bank statements"],
  ["Organize your data", "Put your folder and your sheet back in order"],
  ["Backups", "Go back to an earlier copy of your sheet"],
  ["Market prices", "Fill the days between your statements"],
  ["View checkpoints", "Totals you saved between statements", "Right"],
  ["Work expenses backup", "Download a copy, or restore one"],
  ["Use a different Google account", "Switch to another one"],
  DEMO,
];
/** One task. Its row reaches 8px past the words on both sides, as the app's does; opened, it holds the whole task. */
function task(p, phone, [Name, Description, way = "Down"], { open, todo } = {}) {
  const row = instance(frame(p, { name: Name, layout: "h", h: 65 }), C["Task row"], { Name, Description, Chevron: open ? "Up" : way }, { absolute: true, x: -8, y: 0, width: phone ? 342 : 560 });
  if (todo) P.fix(row, { name: "Status" }, { visible: true });
  if (open) open(frame(p, { name: Name + ", open", layout: "v", gap: "space/3", pad: ["space/0", "space/0", "space/3", "space/0"] }), phone);
}
/** "What can I do here?" Two columns on a wide screen; signed out, only demo mode is there. */
export function can(p, phone, { signedIn = true, open = {}, todo = [] } = {}) {
  const c = P.sheet(p, "What can I do here?", phone, { gap: "space/2" }), tasks = signedIn ? TASKS : [DEMO];
  P.h(c, "What can I do here?");
  const list = (parent, part) => part.forEach((one, i) => {
    if (i) P.divider(parent);
    task(parent, phone, one, { open: open[one[0]], todo: todo.includes(one[0]) });
  });
  if (phone || !signedIn) list(frame(c, { name: "Tasks", layout: "v", gap: "space/0" }), tasks);
  else {
    const columns = frame(c, { name: "Tasks", layout: "h", gap: "space/5", cross: "min" });
    for (const part of [tasks.slice(0, 5), tasks.slice(5)]) list(frame(columns, { name: "Column", layout: "v", gap: "space/0", sizingH: "fill" }), part);
  }
  return c;
}

/** Demo mode, off: one choice and one button. While it is on, its way out is in the header of every screen. */
export function demoMode(p, phone) {
  P.para(p, "Your own data is put aside, untouched, until you leave.", "color/text");
  const field = frame(p, { name: "Start with", layout: "v", gap: "space/1", ...(phone ? {} : { w: 448, sizingH: "fixed" }) });
  text(field, "Start with", "small/semibold", "color/text");
  instance(field, C["Select field"], { Value: "Everything in order" }, P.full);
  P.hint(field, "Connected, up to date, with the sheet, its archive and its backups in their folder.");
  P.actions(p, phone, [["Start demo mode"]]);
}

export function foot(p, phone, signedIn = true) {
  const f = frame(p, { name: "Foot", layout: phone ? "v" : "h", gap: phone ? "space/0" : "space/4", cross: phone ? "min" : "center" });
  if (signedIn) P.link(f, "How staying connected works", "Legal", 36);
  const said = "FolioDash build: ", revision = "3bd393c";
  const line = text(f, `${said}${revision} · built 2026-12-22 15:13 UTC`, "caption/regular", "color/muted", { name: "Build" });
  add("text.style", { id: ref(line), start: said.length, end: said.length + revision.length, textDecoration: "underline" }); // a link to its commit
}

/** The whole page: the first two answers side by side at one height on a wide screen, what can be done below them. */
export function page(body, phone, { safety, place: at = {}, tasks = {}, signedIn = true }) {
  const second = { signedIn, ...at };
  if (phone) { safe(body, true, safety); where(body, true, second); }
  else {
    const top = frame(body, { name: "Safe and where", layout: "h", gap: "space/3", cross: "min" });
    const first = safe(top, false, { ...safety, box: { sizingH: "fill" } });
    const next = where(top, false, { ...second, box: { sizingH: "fill" } });
    add("node.set", { ids: [ref(first), ref(next)], sizingV: "fill" });
  }
  can(body, phone, { signedIn, ...tasks });
  foot(body, phone, signedIn);
}

function signedOut(body, phone) {
  P.fix(instance(body, C.Notice, { Layout: "Message" }, P.full), { name: "Message", type: "TEXT" }, { characters: MESSAGE });
  page(body, phone, { signedIn: false, tasks: { open: { "Demo mode": demoMode } },
    safety: { answer: "Nothing is saved yet", more: "Connect Google to keep your records in a private spreadsheet in your own Drive.", button: "Continue with Google", counts: null } });
}
export const phone = (x) => P.screen("Phone", x, signedOut);
export const desktop = (x) => P.screen("Desktop", x, signedOut);
