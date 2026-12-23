// Shared parts for what goes wrong or is empty. Built only from tokens, listed on the Components page by catalog.mjs.
import { add, ref, frame, text, rect, icon, instance, decorate } from "../file/lib.mjs";
import { C, set, single, prop, raised, well } from "./components.mjs";
import { control, STATES } from "../system/states.mjs";

// The app's Notice tones (shared/controls/notice.tsx), plus Unknown: a proposal, so that a save nobody can answer for
// never looks like a save that failed. Color, fill, icon shape and words all differ.
export const TONES = {
  Info: { icon: "info", mark: "color/muted", fill: "color/surface-2", stroke: "edge/notice", dashed: true },
  Busy: { icon: "busy", mark: "color/accent", fill: "color/surface-2", stroke: "edge/notice", dashed: true },
  Success: { icon: "notice-success", mark: "color/gain", fill: "color/surface", stroke: "color/gain" },
  Warning: { icon: "notice-warning", mark: "color/warning", fill: "color/surface", stroke: "color/warning" },
  Error: { icon: "notice-error", mark: "color/loss", fill: "color/surface", stroke: "color/loss", title: "color/loss" },
  Unknown: { icon: "notice-unknown", mark: "color/warning", fill: "warning/fill", stroke: "color/warning", title: "color/warning" },
  Result: { icon: "activity", mark: "color/accent", fill: "color/surface", stroke: "edge/card" },
};

export function stateParts() {
  const titles = [], bodies = [], extras = [];
  set("Message", Object.entries(TONES).map(([tone, t]) => {
    const f = frame(null, { name: "Tone=" + tone, w: 328, layout: "h", gap: "space/2-5", cross: "min", pad: "space/3", radius: "shape/lg", fill: t.fill, stroke: t.stroke });
    if (t.dashed) add("node.set", { ids: [ref(f)], dashes: [6, 4] });
    icon(f, t.icon, "size/icon", t.mark);
    const words = frame(f, { name: "Words", layout: "v", gap: "space/2", sizingH: "fill" });
    titles.push(text(words, "Title", "body/semibold", t.title ?? "color/text", { name: "Title", fill: true }));
    bodies.push(text(words, "What happened.", "small/regular", "color/text", { name: "Body", fill: true }));
    extras.push(text(words, "What to do.", "small/semibold", "color/text", { name: "Extra", fill: true }));
    const more = frame(words, { name: "More", layout: "v", gap: "space/2", sizingH: "fill" });
    add("component.create", { ids: [ref(f)] });
    add("component.makeSlot", { id: ref(more) });
    return f;
  }), 1, { made: true });
  prop("Title", titles); prop("Body", bodies); prop("Extra", extras);

  const issues = { c: [], t: [] };
  const issue = frame(null, { name: "Issue item", w: 280, layout: "h", gap: "space/2", cross: "min" });
  issues.c.push(text(issue, "M5", "caption/semibold", "color/muted", { name: "Cells", w: 40 }));
  issues.t.push(text(issue, "No reading of quantity, price and exchange rate matches the market value.", "small/regular", "color/text", { name: "Words", fill: true }));
  single("Issue item", issue); prop("Cells", issues.c); prop("Text", issues.t);

  const tick = (on, list) => list.map((state) => {
    const f = control(null, "flat", state, { name: `Checked=${on}, Interaction=${state}`, w: 296, layout: "h", gap: "space/2-5", cross: "min", pad: ["space/2", "space/2"], radius: "shape/sm" });
    const box = frame(f, { name: "Box", w: 20, h: 20, layout: "h", main: "center", radius: "shape/sm", ...(on === "Yes" ? { fill: "color/accent" } : well) });
    if (on === "Yes") icon(box, "check", "size/icon-small", "color/on-accent");
    consent.push(text(f, "I understand that this replaces the current portfolio history.", "small/regular", "color/text", { name: "Sentence", fill: true }));
    return f;
  });
  const consent = [];
  const CHECK = ["Rest", "Focus", "Disabled"];
  set("Consent check", ["No", "Yes"].flatMap((on) => tick(on, CHECK)), 3);
  prop("Sentence", consent);

  const radios = [];
  const RADIO = ["Rest", "Hover", "Focus", "Disabled"];
  set("Radio choice", ["No", "Yes"].flatMap((on) => RADIO.map((state) => {
    const f = control(null, "flat", state, { name: `Chosen=${on}, Interaction=${state}`, w: 296, layout: "h", gap: "space/2-5", pad: ["space/2", "space/2"], radius: "shape/sm" });
    const ring = frame(f, { name: "Ring", w: 20, h: 20, layout: "h", main: "center", radius: "shape/full", ...well, ...(on === "Yes" ? { stroke: "color/accent" } : {}) });
    if (on === "Yes") rect(ring, { name: "Dot", ellipse: true, w: 8, h: 8, fill: "color/accent" });
    radios.push(text(f, "Yes, money went in or out", "small/regular", "color/text", { name: "Label", fill: true }));
    return f;
  })), 4);
  prop("Label", radios);

  const fieldSet = (name, variants, height, extraIcon) => {
    const labels = [], values = [], notes = [];
    set(name, variants.map((state) => {
      const f = frame(null, { name: "State=" + state, w: 296, layout: "v", gap: "space/1" });
      labels.push(text(f, "Label", "small/semibold", "color/text", { name: "Label" }));
      const look = state === "Masked" ? "Rest" : state === "Filled" ? "Rest" : state;
      const box = control(f, "well", look, { name: "Box", sizingH: "fill", h: height, layout: "h", cross: height > 48 ? "min" : "center", gap: "space/2", pad: height > 48 ? "space/3" : ["space/0", "space/3"], radius: "shape/md" });
      values.push(text(box, "Value", "small/regular", state === "Rest" || state === "Disabled" ? "color/muted" : "color/text", { name: "Value", fill: true }));
      if (extraIcon) icon(box, extraIcon, "size/icon-small", "color/muted");
      notes.push(text(f, state === "Invalid" ? "What is wrong." : "A hint.", "caption/regular", state === "Invalid" ? "color/loss" : "color/muted", { name: "Note", fill: true }));
      return f;
    }), variants.length);
    prop("Label", labels); prop("Value", values); prop("Note", notes);
  };
  fieldSet("Text field", ["Rest", "Filled", "Focus", "Invalid", "Disabled", "Masked"], 48);
  fieldSet("Text area", ["Filled", "Focus", "Disabled"], 96);
  fieldSet("Date field", ["Filled", "Focus", "Invalid", "Disabled"], 48, "calendar");

  const bar = frame(null, { name: "Save progress", w: 296, h: 8, layout: "h", radius: "shape/full", fill: "well/fill", stroke: "edge/well" });
  add("node.set", { ids: [ref(bar)], strokesIncluded: false });
  rect(bar, { name: "Fill", fill: "color/accent", w: 96, h: 8, radius: "shape/full" });
  single("Save progress", bar);

  const tip = frame(null, { name: "Tooltip", layout: "h", sizingH: "hug", pad: ["space/1", "space/2"], radius: "shape/sm", fill: "color/hero", stroke: "edge/hero", depth: "lift" });
  const tw = text(tip, "Get the latest version", "caption/regular", "color/on-hero", { name: "Words" });
  single("Tooltip", tip); prop("Words", [tw]);

  const chips = [];
  set("Status chip", STATES.filter((s) => s !== "Disabled").map((state) => {
    const f = control(null, "surface", state, { name: "Interaction=" + state, h: 36, sizingH: "hug", layout: "h", gap: "space/2", pad: ["space/0", "space/2-5"], radius: "shape/md" });
    rect(f, { name: "Dot", ellipse: true, w: 8, h: 8, fill: "color/warning" });
    chips.push(text(f, "Reconnect with Google", "small/regular", "color/muted", { name: "Label" }));
    return f;
  }), 4);
  prop("Label", chips);

  const up = frame(null, { name: "Update chip", layout: "h", sizingH: "hug", h: 36, gap: "space/1", pad: ["space/0", "space/2-5"], radius: "shape/md", stroke: "edge/raised", fill: "color/surface" });
  text(up, "Updated to", "small/regular", "color/muted");
  const rev = text(up, "3bd393c", "small/semibold", "color/text", { name: "Revision" });
  single("Update chip", up); prop("Revision", [rev]);

  set("Update button", [["Rest", "refresh"], ["Ready", "refresh"], ["Checking", "refresh"], ["Current", "check"], ["Failed", "alert"], ["Locked", "refresh"]].map(([state, glyph]) => {
    const ready = state === "Ready"; // a waiting version asks to be pressed: accent fill and a soft glow
    const f = control(null, ready ? "primary" : "raised", state === "Locked" ? "Disabled" : state === "Checking" ? "Busy" : "Rest", { name: "State=" + state, w: 40, h: 40, layout: "h", main: "center", gap: "space/0", radius: "shape/md" });
    if (ready) decorate(f, { depth: "halo" });
    icon(f, glyph, "size/icon", ready ? "color/on-accent" : "color/text");
    return f;
  }), 6);

  set("Privacy hidden", STATES.map((state) => {
    const f = control(null, "raised", state, { name: "Interaction=" + state, w: 176, h: 40, layout: "h", main: "center", gap: "space/2", radius: "shape/md" });
    icon(f, "eye-off", "size/icon", "color/text");
    text(f, "Amounts hidden", "small/semibold", "color/text", { name: "Label" });
    return f;
  }));

  const none = frame(null, { name: "Empty note", w: 328, layout: "v", pad: ["space/4", "space/3"], cross: "center" });
  const nw = text(none, "No checkpoints yet.", "small/regular", "color/muted", { name: "Words", align: "center", fill: true });
  single("Empty note", none); prop("Words", [nw]);
}
export { raised, instance };
