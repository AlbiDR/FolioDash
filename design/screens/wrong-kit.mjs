// What the boards of failures, waits and empty places are made of. Shared parts come from parts-states.mjs and components.mjs.
import { add, ref, run, frame, text, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";

export const fix = (of, find, set) => fixes.push({ of, find, set });
export const full = { sizingH: "fill" };
const WIDE = 240; // a button on desktop keeps its own width

// A part put into a message's slot.
function into(message, component, props, look) {
  const i = run("instance.slotInsert", { id: ref(message), slot: "More", component: ref(component) });
  if (props) add("instance.setProperties", { ids: [ref(i)], properties: props });
  if (look) add("node.set", { ids: [ref(i)], ...look });
  return i;
}

// a label too long for one line wraps and the button grows, never spilling over its edge
const LONG = 28;
const width = (c, label) => (c.phone ? full : { width: label.length > LONG ? 400 : WIDE });
function wrapLong(c, i, label) {
  if (label.length <= LONG || !c.phone) return i;
  add("node.set", { ids: [ref(i)], sizingV: "fixed", height: 64 });
  fix(i, { name: "Label", type: "TEXT" }, { sizingH: "fill", textAutoResize: "height", textAlign: "center" });
  return i;
}
export function button(c, parent, label, { kind = "Secondary", state = "Rest" } = {}) {
  return wrapLong(c, instance(parent, C.Button, { Kind: kind, Interaction: state, Label: label }, width(c, label)), label);
}
export const link = (parent, label, kind = "Action") => instance(parent, C.Link, { Kind: kind, Label: label });
export const words = (parent, s, style = "small/regular", color = "color/text", o = {}) => text(parent, s, style, color, { fill: true, ...o });
export const hint = (parent, s) => words(parent, s, "caption/regular", "color/muted");
export const heading = (parent, s) => words(parent, s, "lead/semibold");

/**
 * The app's Notice: tone, title, words, then what can be done. Title and extra are hidden when there are none.
 * issues: [cells, text] pairs. actions: [label, options]. consent: [sentence, "Yes"|"No", state].
 */
export function message(c, parent, tone, { title, body, extra, issues = [], consent, hintText, actions = [] }) {
  const m = instance(parent, C.Message, { Tone: tone, Title: title ?? " ", Body: body ?? " ", Extra: extra ?? " " }, full);
  for (const [name, value] of [["Title", title], ["Body", body], ["Extra", extra]]) if (value === undefined) fix(m, { name, type: "TEXT" }, { visible: false });
  for (const [cells, t] of issues) {
    const i = into(m, C["Issue item"], { Cells: cells || " ", Text: t }, full);
    if (!cells) fix(i, { name: "Cells" }, { visible: false });
  }
  if (consent) into(m, C["Consent check"], { Sentence: consent[0], Checked: consent[1] ?? "No", Interaction: consent[2] ?? "Rest" }, full);
  if (hintText) {
    const t = into(m, C["Empty note"], { Words: hintText }, full);
    fix(t, { name: "Words" }, { textAlign: "left" });
    add("node.set", { ids: [ref(t)], padding: [0, 0, 0, 0] });
  }
  for (const [label, o = {}] of actions)
    wrapLong(c, into(m, C.Button, { Kind: o.kind ?? "Secondary", Interaction: o.state ?? "Rest", Label: label }, width(c, label)), label);
  return m;
}

export const card = (c, parent, name) => sheet(parent, name, { pad: c.phone ? "space/3" : "space/4", gap: "space/2-5" });
export const consent = (parent, sentence, on = "No", state = "Rest") => instance(parent, C["Consent check"], { Sentence: sentence, Checked: on, Interaction: state }, full);
export const radio = (parent, label, on = "No", state = "Rest") => instance(parent, C["Radio choice"], { Label: label, Chosen: on, Interaction: state }, full);
export const none = (parent, s) => instance(parent, C["Empty note"], { Words: s }, full);
export function field(parent, set, state, label, value, note) {
  const f = instance(parent, C[set], { State: state, Label: label, Value: value, Note: note ?? " " }, full);
  if (note === undefined) fix(f, { name: "Note", type: "TEXT" }, { visible: false });
  return f;
}
export function progress(c, parent, done, total, width) {
  const p = instance(parent, C["Save progress"], {}, full);
  if (done === 0) fix(p, { name: "Fill" }, { visible: false });
  else fix(p, { name: "Fill" }, { width: Math.round((width * done) / total) });
  return p;
}

/**
 * A board: rows of states. Phone stacks them; desktop puts a row's states side by side.
 * A state is [caption, draw(box, context)]. The caption is a note to the reader, not app wording.
 */
export function board(device, x, name, rows) {
  const phone = device === "phone";
  const f = frame(null, { name: phone ? "Phone" : "Desktop", x, y: 0, w: phone ? 390 : 1185, layout: "v", gap: "space/4", pad: "space/3", gradient: ["page/top", "page/bottom"] });
  const state = (parent, [caption, draw, width]) => {
    const box = frame(parent, { name: "State: " + caption, layout: "v", gap: "space/2", ...(width ? { w: width, sizingH: "fixed" } : {}) });
    words(box, caption, "caption/semibold", "color/muted", { name: "Caption" });
    draw(box, { phone, width: phone ? 358 : 564 });
  };
  for (const row of rows) {
    if (phone) row.forEach((s) => state(f, s));
    else {
      const line = frame(f, { name: "Row", layout: "h", gap: "space/4", cross: "min" });
      // a row with one state still keeps the column width, so every desktop state is measured alike
      (row.length === 1 ? [[...row[0], 564]] : row.map((s) => [...s, 564])).forEach((s) => state(line, s));
    }
  }
  return f;
}
