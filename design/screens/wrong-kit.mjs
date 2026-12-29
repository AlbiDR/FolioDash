// What the boards of failures, waits and empty places are made of. Shared parts come from parts-states.mjs and components.mjs.
import { add, ref, run, V, frame, text, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";

export const fix = (of, find, set) => fixes.push({ of, find, set });
export const full = { sizingH: "fill" };
const WIDE = 240; // a button on desktop keeps its own width

// A part put into a message's slot.
export function into(message, component, props, look) {
  const i = run("instance.slotInsert", { id: ref(message), slot: "More", component: ref(component) });
  if (props) add("instance.setProperties", { ids: [ref(i)], properties: props });
  if (look) add("node.set", { ids: [ref(i)], ...look });
  return i;
}

// a label too long for one line wraps and the button grows, never spilling over its edge
const LONG = (c) => (c.width < 358 ? 29 : 35), WIDEST = 28; // in a card on a phone there is less room
const size = (c, label) => ({ ...(c.phone ? full : label.length > WIDEST ? { sizingH: "hug" } : { width: WIDE }), height: 48 }); // one height, so buttons that stand together match
function wrapLong(c, i, label) {
  if (label.length <= LONG(c) || !c.phone) return i;
  add("node.set", { ids: [ref(i)], sizingV: "fixed", height: 64 });
  fix(i, { name: "Label", type: "TEXT" }, { sizingH: "fill", textAutoResize: "height", textAlign: "center" });
  return i;
}
export function button(c, parent, label, { kind = "Secondary", state = "Rest" } = {}) {
  return wrapLong(c, instance(parent, C.Button, { Kind: kind, Interaction: state, Label: label }, size(c, label)), label);
}
/** Answers that belong together: under each other on a phone; side by side on desktop, two in a row, as the app wraps them. */
export function answers(c, parent, list) {
  const row = () => (c.phone ? parent : frame(parent, { name: "Actions", layout: "h", gap: "space/2" }));
  let place;
  list.forEach(([label, o], i) => { if (i % 2 === 0) place = row(); button(c, place, label, o); });
}
/** A link whose words line up with the text around it: its 44px press area hangs outside the line, 8px each side. */
const hanging = (h) => ({ absolute: true, x: -8, y: (h - 44) / 2 });
export const link = (parent, label, kind = "Action", h = 44) => instance(frame(parent, { name: "Link", layout: "h", h }), C.Link, { Kind: kind, Label: label }, hanging(h));
export const words = (parent, s, style = "small/regular", color = "color/text", o = {}) => text(parent, s, style, color, { fill: true, ...o });
export const hint = (parent, s) => words(parent, s, "caption/regular", "color/muted");
export const heading = (parent, s) => words(parent, s, "lead/semibold");

/** A link inside a message, as the app draws it: the color of the text, heavier and underlined. */
const inText = { fill: V("color/text"), fontWeight: 600, textDecoration: "underline" };
const part = (sentence, s) => ({ start: sentence.indexOf(s), end: sentence.indexOf(s) + s.length });
/** The same for words in the middle of a message's sentence. */
export const linkWords = (m, sentence, s) => fix(m, { name: "Body", type: "TEXT" }, { ...part(sentence, s), fontWeight: 600, textDecoration: "underline" });
/** The words a sentence sets apart, where the app has them in bold. Only for text outside a component: a copy loses it when its first word is bold. */
export const strongWords = (t, sentence, s) => add("node.set", { ids: [ref(t)], ...part(sentence, s), fontWeight: 600 });

/**
 * The app's Notice: tone, title, words, then what can be done. Title and extra are hidden when there are none.
 * issues: [cells, text] pairs. facts: [label, value] pairs. actions: [label, options]. consent: [sentence, "Yes"|"No", state].
 * link: where the sentence sends the person, on a line of its own instead of buttons.
 */
export function message(c, parent, tone, { title, body, extra, issues = [], facts = [], consent, hintText, link: to, actions = [], fill }) {
  const m = instance(parent, C.Message, { Tone: tone, Title: title ?? " ", Body: body ?? " ", Extra: extra ?? " " }, full);
  for (const [name, value] of [["Title", title], ["Body", body], ["Extra", extra]]) if (value === undefined) fix(m, { name, type: "TEXT" }, { visible: false });
  for (const [cells, t] of issues) {
    const i = into(m, C["Issue item"], { Cells: cells || " ", Text: t }, full);
    if (!cells) fix(i, { name: "Cells" }, { visible: false });
  }
  for (const [Label, Value] of facts) into(m, C.Fact, { Layout: "Row", Label, Value }, full);
  fill?.((component, props, look = full) => into(m, component, props, look)); // rows of figures or disclosures, above the answers
  if (consent) into(m, C["Consent check"], { Sentence: consent[0], Checked: consent[1] ?? "No", Interaction: consent[2] ?? "Rest" }, full);
  if (hintText) {
    const t = into(m, C["Empty note"], { Icon: "None", Words: hintText }, full);
    fix(t, { name: "Words" }, { textAlign: "left" });
    add("node.set", { ids: [ref(t)], padding: [0, 0, 0, 0] });
  }
  if (!c.phone && actions.length > 1 && !(c.width < 560)) { // side by side where two fit, as in the app: the part itself stacks what is put in it
    const row = frame(parent, { name: "Actions", layout: "h", gap: "space/2" });
    for (const [label, o = {}] of actions) button(c, row, label, o);
    add("node.reparent", { ids: [ref(row)], parent: { $ref: run("node.find", { root: ref(m), name: "More" }), field: "ids/0" } });
  } else for (const [label, o = {}] of actions)
    wrapLong(c, into(m, C.Button, { Kind: o.kind ?? "Secondary", Interaction: o.state ?? "Rest", Label: label }, size(c, label)), label);
  if (to) {
    fix(into(m, C.Link, { Kind: "Action", Label: to }, hanging(18)), { name: "Label", type: "TEXT" }, inText);
    fix(m, { name: "More" }, { sizingV: "fixed", height: 18 }); // one line of text
  }
  if (!issues.length && !facts.length && !consent && !hintText && !to && !actions.length) fix(m, { name: "More" }, { visible: false }); // no place is kept for what is not there
  return m;
}

export const card = (c, parent, name) => sheet(parent, name, { pad: c.phone ? "space/3" : "space/4", gap: "space/2-5" });
export const consent = (parent, sentence, on = "No", state = "Rest") => instance(parent, C["Consent check"], { Sentence: sentence, Checked: on, Interaction: state }, full);
/** A card whose button asks before it acts, as the app's ConsentAction. ask: { question, detail, yes, keep, busy }. to: the words of the body that are a link. */
export function consentCard(c, p, { title, subtitle, body, to, label, ask, kind = "Accent", state = "Rest" }) {
  const s = card(c, p, title);
  heading(s, title);
  if (subtitle) words(s, subtitle, "small/regular", "color/muted");
  const b = words(s, body);
  if (to) add("node.set", { ids: [ref(b)], start: body.indexOf(to), end: body.indexOf(to) + to.length, textDecoration: "underline" }); // a link; a color here would paint the whole sentence
  if (state === "Rest") button(c, s, label, { kind });
  else message(c, s, "Warning", { title: ask.question, body: ask.detail, actions: asked(ask, state === "Busy") });
}
/** The two answers of a question that took its button's place: the safe one has the focus, and while it works neither answers. */
export const asked = ({ yes, keep, busy }, working = false) => [[working ? busy : yes, { kind: "Accent", state: working ? "Busy" : "Rest" }], [keep, { state: working ? "Disabled" : "Focus" }]];
export const none = (parent, s, icon = "None") => instance(parent, C["Empty note"], { Icon: icon, Words: s }, full);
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
 * A state is [caption, draw(box, context), width]. The caption is a note to the reader, not app wording; the width is for
 * desktop only, for a card that has its own there.
 */
export function board(device, x, name, rows) {
  const phone = device === "phone";
  const f = frame(null, { name: phone ? "Phone" : "Desktop", x, y: 0, w: phone ? 390 : 1185, layout: "v", gap: "space/4", pad: "space/3", gradient: ["page/top", "page/bottom"] });
  const state = (parent, [caption, draw, width]) => {
    const box = frame(parent, { name: "State: " + caption, layout: "v", gap: "space/2", ...(phone ? {} : { w: width, sizingH: "fixed" }) });
    words(box, caption, "caption/semibold", "color/muted", { name: "Caption" });
    draw(box, { phone, width: phone ? 358 : width });
  };
  for (const row of rows) {
    if (phone) row.forEach((s) => state(f, s));
    else {
      const line = frame(f, { name: "Row", layout: "h", gap: "space/4", cross: "min" });
      // a row with one state still keeps the column width, so every desktop state is measured alike
      row.forEach(([caption, draw, own = 564]) => state(line, [caption, draw, own]));
    }
  }
  return f;
}

/** A page whose desktop has other rows than its phone. On desktop a row of one state may ask for `WHOLE`, the page's full width. */
export const WHOLE = 1153;
export const pageOf = (name, phone, desktop) => ({ name, draw: () => [board("phone", 0, name, phone), board("desktop", 470, name, desktop)] });
