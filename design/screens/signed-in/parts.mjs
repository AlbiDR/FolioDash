// Shared pieces of the signed-in screens. All figures and dates on them are mock values from the synthetic demo.
import { add, ref, frame, text, rect, instance, mark } from "../../file/lib.mjs";
import { well } from "../../parts/kit.mjs";
import { C, card } from "../../parts/components.mjs";
import * as D from "../../system/data.mjs";
import * as kit from "../wrong-kit.mjs";
import { fixes } from "../sections.mjs";

export const full = { sizingH: "fill" };
export const fix = (of, find, set) => fixes.push({ of, find, set });
export const eur = D.eur;

export function screen(device, x, body) {
  const phone = device === "Phone";
  const f = frame(null, { name: device, x, y: 0, w: phone ? 390 : 1185, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"] });
  const page = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  body(page, phone);
  if (phone) instance(frame(page, { name: "Legal", layout: "h", main: "center" }), C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export const sheet = (p, name, phone, o = {}) => frame(p, { name, layout: "v", gap: o.gap ?? "space/3", pad: phone ? "space/3" : "space/4", ...card, ...o.box });
export const group = (p, name, gap = "space/1") => frame(p, { name, layout: "v", gap });
export const h = (p, s, style = "lead/semibold") => text(p, s, style, "color/text", { name: "Heading", fill: true });
export const para = (p, s, color = "color/muted") => text(p, s, "small/regular", color, { fill: true });
export const hint = (p, s) => text(p, s, "caption/regular", "color/muted", { fill: true });
export const divider = (p) => rect(p, { name: "Divider", fill: "edge/divider", w: 100, h: 1, sizingH: "fill" });

/** Two cards beside each other on desktop. */
export const columns = (p, name) => frame(p, { name, layout: "h", gap: "space/4", cross: "min" });

/** Buttons in a row on desktop, stacked full width on a phone. */
export function actions(p, phone, list) {
  const row = frame(p, { name: "Actions", layout: phone ? "v" : "h", gap: "space/2", cross: phone ? "min" : "center" });
  for (const [label, kind = "Secondary", width = 200, more = {}] of list) button(row, phone, label, kind, width, more);
  return row;
}
/** A button whose long label wraps on a phone, as the app's buttons do. */
export function button(p, phone, label, kind = "Secondary", width = 200, more = {}) {
  const long = phone && label.length > 35;
  const b = instance(p, C.Button, { Kind: kind, Label: label, ...more }, phone ? { ...full, height: long ? 64 : 48 } : { width, height: 48 });
  if (long) fix(b, { name: "Label" }, { textAutoResize: "height", sizingH: "fill", textAlign: "center" });
  return b;
}
/** A quiet link whose words line up with the text around it: its 44px press area hangs outside the line, 8px each side. */
export function link(p, label, kind = "Action", h = 44) {
  return instance(frame(p, { name: "Link", layout: "h", h }), C.Link, { Kind: kind, Label: label }, { absolute: true, x: -8, y: (h - 44) / 2 });
}
export function disclosure(p, label, phone = false) {
  const wraps = phone && label.length > 36, row = instance(p, C["Disclosure row"], { Label: label, Chevron: "Down" }, wraps ? { ...full, height: 64 } : full);
  if (wraps) fix(row, { name: "Label" }, { textAutoResize: "height" });
  return row;
}
export const status = (p, kind, label) => instance(p, C.Status, { Kind: kind, Label: label });
/** A status sentence that wraps: the Status component hugs one line. */
export function statusLine(p, color, words) {
  const row = frame(p, { name: "Status line", layout: "h", gap: "space/2", cross: "min" });
  const dot = frame(row, { name: "Dot box", w: 8, h: 18, layout: "h", cross: "center" });
  mark(dot, { "color/gain": "status-done", "color/warning": "status-review" }[color] ?? "status-idle");
  text(row, words, "small/regular", "color/muted", { name: "Status", fill: true });
}
export const fact = (p, label, value, layout = "Row", o = full) => instance(p, C.Fact, { Layout: layout, Label: label, Value: value }, o);
/** A gain or a loss is told by its color as well as its sign, wherever it stands. */
export function gainFact(p, label, value) {
  fix(fact(p, label, value), { name: "Value" }, { fill: { $var: value.startsWith("+") ? "color/gain" : "color/loss" } });
}
/** Facts side by side on desktop (label over value), ruled rows on a phone. */
export function facts(p, phone, list) {
  const box = frame(p, { name: "Facts", layout: phone ? "v" : "h", gap: phone ? "space/0" : "space/3", cross: "min" });
  for (const [label, value] of list) fact(box, label, value, phone ? "Row" : "Stacked");
  return box;
}

/** The app's words under every ISIN field. */
export const ISIN_HELP = "Optional: the fund's 12-character code, if it has one";
/** A labeled field with a value in it, on the library's well. */
export function field(p, label, value, { muted = false, help, error, box = {} } = {}) {
  const f = frame(p, { name: label, layout: "v", gap: "space/1", ...box });
  text(f, label, "small/semibold", error ? "color/loss" : "color/text", { name: "Label", fill: true });
  const well = instance(f, C["Search field"], { Placeholder: value }, error ? { ...full, stroke: { $var: "color/loss" } } : full);
  if (!muted) fix(well, { name: "Placeholder" }, { fill: { $var: "color/text" } });
  if (error) wrong(f, error);
  else if (help) hint(f, help);
  return f;
}
/** Words in the color of a loss under what they are about: what is missing or cannot be read. */
export const wrong = (p, s) => text(p, s, "small/regular", "color/loss", { name: "Error", fill: true });
/** The app's one date field, on every screen that asks for a day. */
export const dateField = (p, label, value, help, state = "Filled") => kit.field(p, "Date field", state, label, value, help);
export const check = (p, label, on) => kit.consent(p, label, on ? "Yes" : "No");
export function trail(p, step, way = "File") { return instance(p, C["Step trail"], { Way: way, Step: step }); }

/** One row of a list that is only read (ListRow): a name over a quiet line, with a figure and a state at the right. */
export function listRow(p, title, detail, figure, state) {
  const row = frame(p, { name: "Row · " + title, layout: "h", gap: "space/3", cross: "min", pad: ["space/2-5", "space/0"] });
  const words = group(row, "Words");
  text(words, title, "small/semibold", "color/text", { fill: true });
  hint(words, detail);
  const end = frame(row, { name: "Figure and state", layout: "v", gap: "space/1", sizingH: "hug", cross: "max" });
  text(end, figure, "body/semibold", "color/text");
  if (state) status(end, ...state);
}

/* ---------- the shared parts from the states work (parts-states.mjs) ---------- */
export function message(p, tone, { title, body = [], facts, consent, hintText, actions: list = [] } = {}, phone) {
  return kit.message({ phone }, p, tone[0].toUpperCase() + tone.slice(1), { title, body: body.length ? body.join("\n\n") : undefined, facts, consent, hintText,
    actions: list.map(([label, kind = "Secondary", , more = {}]) => [label, { kind, state: more.Interaction ?? "Rest" }]) });
}
/** What a card's track chooses between (RangeSelector); chosen is -1 before any. */
export function track(p, labels, chosen, box) {
  const t = frame(p, { name: "Track", layout: "h", h: 44, gap: "space/0", pad: "space/1", radius: "shape/md", ...well, ...box });
  labels.forEach((label, i) => instance(t, C.Segment, { State: i === chosen ? "Selected" : "Idle", Size: "Small", Label: label }, { sizingH: "fill", sizingV: "fill" }));
  return t;
}
/** The answer to a question of yes or no (YesOrNo): the same track, two buttons wide, and as wide as the sheet on a phone. */
export function yesNo(p, phone, answer, wrong) {
  const t = track(p, ["Yes", "No"], ["Yes", "No"].indexOf(answer), wrong && { stroke: "color/loss" });
  if (!phone) add("node.set", { ids: [ref(t)], sizingH: "fixed", width: 320 });
  return t;
}
export function progress(p, width, share) {
  const bar = instance(p, C["Save progress"], {}, { width });
  fix(bar, { name: "Fill" }, share > 0 ? { width: Math.round(width * share) } : { visible: false });
}
