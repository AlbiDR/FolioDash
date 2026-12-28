// Shared pieces of the signed-in screens. All figures and dates on them are mock values from the synthetic demo.
import { frame, text, rect, instance, mark } from "../../file/lib.mjs";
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
/** Facts side by side on desktop (label over value), ruled rows on a phone. */
export function facts(p, phone, list) {
  const box = frame(p, { name: "Facts", layout: phone ? "v" : "h", gap: phone ? "space/0" : "space/3", cross: "min" });
  for (const [label, value] of list) fact(box, label, value, phone ? "Row" : "Stacked");
  return box;
}

/** The app's words under every ISIN field. */
export const ISIN_HELP = "Optional: the fund's 12-character code, if it has one";
/** A labeled field with a value in it, on the library's well. */
export function field(p, label, value, { muted = false, help, box = {} } = {}) {
  const f = frame(p, { name: label, layout: "v", gap: "space/1", ...box });
  text(f, label, "small/semibold", "color/text", { name: "Label", fill: true });
  const well = instance(f, C["Search field"], { Placeholder: value }, full);
  if (!muted) fix(well, { name: "Placeholder" }, { fill: { $var: "color/text" } });
  if (help) hint(f, help);
  return f;
}
/** The app's one date field, on every screen that asks for a day. */
export const dateField = (p, label, value, help, state = "Filled") => kit.field(p, "Date field", state, label, value, help);
export const check = (p, label, on) => kit.consent(p, label, on ? "Yes" : "No");
export function trail(p, step, way = "File") { return instance(p, C["Step trail"], { Way: way, Step: step }); }

/* ---------- the shared parts from the states work (parts-states.mjs) ---------- */
export function message(p, tone, { title, body = [], facts, consent, hintText, actions: list = [] } = {}, phone) {
  return kit.message({ phone }, p, tone[0].toUpperCase() + tone.slice(1), { title, body: body.length ? body.join("\n\n") : undefined, facts, consent, hintText,
    actions: list.map(([label, kind = "Secondary", , more = {}]) => [label, { kind, state: more.Interaction ?? "Rest" }]) });
}
export function radios(p, phone, choices, chosen) {
  const row = frame(p, { name: "Choices", layout: phone ? "v" : "h", gap: phone ? "space/1" : "space/3", cross: "min" });
  choices.forEach((label, i) => instance(row, C["Radio choice"], { Label: label, Chosen: i === chosen ? "Yes" : "No", Interaction: "Rest" }, phone ? full : { width: 296 }));
}
/**
 * The answers to a question a step hangs on, one box each (AnswerBoxes): the chosen one has the accent edge. A choice is
 * [words, what they mean]. within(box): what the last answer goes on to ask, inside its box.
 */
export function boxes(p, choices, chosen, within) {
  const list = frame(p, { name: "Answers", layout: "v", gap: "space/2" });
  choices.forEach(([label, detail], i) => {
    const on = i === chosen;
    const box = frame(list, { name: "Answer · " + label, layout: "v", gap: "space/2", pad: ["space/2", "space/3"], radius: "shape/md", stroke: on ? "color/accent" : "edge/raised", fill: "color/surface-2" });
    const answer = group(box, "Words", "space/0");
    const radio = instance(answer, C["Radio choice"], { Label: label, Chosen: on ? "Yes" : "No", Interaction: "Rest" }, full);
    fix(radio, { name: "Label" }, { textStyle: "body/semibold" });
    if (detail) hint(frame(answer, { name: "Detail", layout: "h", pad: ["space/0", "space/0", "space/1", "space/5"] }), detail);
    if (on) within?.(box);
  });
}
/** What a card's track chooses between (RangeSelector); chosen is -1 before any. */
export function track(p, labels, chosen) {
  const t = frame(p, { name: "Track", layout: "h", h: 44, gap: "space/0", pad: "space/1", radius: "shape/md", ...well });
  labels.forEach((label, i) => instance(t, C.Segment, { State: i === chosen ? "Selected" : "Idle", Size: "Small", Label: label }, { sizingH: "fill", sizingV: "fill" }));
}
export function progress(p, width, share) {
  const bar = instance(p, C["Save progress"], {}, { width });
  fix(bar, { name: "Fill" }, share > 0 ? { width: Math.round(width * share) } : { visible: false });
}
