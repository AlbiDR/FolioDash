// The pages that are not screens: how to use the file, and the foundations. Built from the same tokens.
import { add, ref, frame, text, rect, instance } from "./lib.mjs";
import { C } from "../parts/components.mjs";
import { STATES } from "../system/states.mjs";
import { demoChoice } from "../screens/sections.mjs";
import * as T from "../system/tokens.mjs";
import { everywhere } from "./inventory.mjs";
import { contents } from "./organize.mjs";

const sheet = (name, w) => frame(null, { name, w, layout: "v", gap: "space/3", pad: "space/4", fill: "color/surface", stroke: "edge/card", radius: "shape/lg", depth: "card" });
const heading = (p, s) => text(p, s, "lead/semibold", "color/text");
const line_ = (p, s, style = "small/regular", color = "color/muted") => text(p, s, style, color, { fill: true });

export function start(boards) {
  const s = sheet("Start here", 720);
  text(s, "FolioDash · Tonal Stratamorphism", "figure/semibold", "color/text");
  heading(s, "Using this file");
  for (const l of [
    "Click a page name below to go there. The Index page lists every component the same way.",
    "The sidebar, the phone bottom bar and the header each have their own page. The screens and their live pictures leave all three out.",
    "Light and Dark: click empty canvas, then Design → Variable modes → Theme. Each screen exists once.",
    "Phone and Desktop are separate frames because their layouts differ. Both use the same components.",
    "Each proposal has the live app to its left, row by row. Live pictures do not follow the Theme switch: the dark ones are at the bottom of the page.",
    "The file is built from source. The next build replaces edits made here and keeps a copy in the edited folder.",
  ]) line_(s, l, "body/regular", "color/text");
  contents(s, boards);
  heading(s, "Not drawn yet, on any screen");
  for (const l of everywhere) line_(s, l);
}

export function checklist(sc) {
  const s = sheet("Still to draw", 360);
  heading(s, "Still to draw");
  if (!sc.designed) line_(s, "The screen itself, phone and desktop", "small/semibold", "color/text");
  if (sc.popups.length) line_(s, "Popups", "small/semibold", "color/text");
  sc.popups.forEach((p) => line_(s, p));
  if (sc.other?.length) line_(s, "Other", "small/semibold", "color/text");
  sc.other?.forEach((p) => line_(s, p));
  if (!sc.designed && !sc.popups.length && !sc.other?.length) line_(s, "No popups found in the code for this screen.");
  if (sc.designed && !sc.popups.length && !sc.other?.length) line_(s, "Nothing left to draw on this page.");
  return s;
}

export function foundationsPage() {
  const colors = sheet("Color", 960);
  heading(colors, "Color");
  const names = Object.keys(T.color);
  for (let i = 0; i < names.length; i += 6) {
    const row = frame(colors, { name: "Swatches", layout: "h", gap: "space/3", cross: "min" });
    for (const n of names.slice(i, i + 6)) {
      const c = frame(row, { name: n, w: 136, sizingH: "fixed", layout: "v", gap: "space/1" });
      rect(c, { fill: n, w: 136, h: 48, radius: "shape/sm", stroke: "edge/card" });
      text(c, n, "caption/regular", "color/muted");
    }
  }
  const type = sheet("Type", 640);
  heading(type, "Type · Inter");
  for (const [n, [size, weight]] of Object.entries(T.type)) {
    const row = frame(type, { name: n, layout: "h", gap: "space/3" });
    text(row, `${n} · ${size} / ${weight}`, "caption/regular", "color/muted", { w: 200 });
    text(row, "84.236,17€", n, "color/text");
  }
  const sizes = sheet("Space, radius and depth", 640);
  heading(sizes, "Space");
  for (const [n, v] of Object.entries(T.space)) {
    if (!v) continue;
    const row = frame(sizes, { name: n, layout: "h", gap: "space/3" });
    text(row, `${n} · ${v}`, "caption/regular", "color/muted", { w: 200 });
    rect(row, { fill: "color/accent", w: v, h: 12 });
  }
  heading(sizes, "Radius and depth");
  const row = frame(sizes, { name: "Depth", layout: "h", gap: "space/3", cross: "min" });
  for (const [label, o] of [["Sheet", { fill: "color/surface", stroke: "edge/card", depth: "card", radius: "shape/lg" }],
    ["Raised: tap", { gradient: ["control/top", "control/bottom"], stroke: "edge/control", strokeWidth: 1, depth: "control", radius: "shape/md" }],
    ["Inset: holds", { fill: "well/fill", stroke: "edge/well", strokeWidth: 1, depth: "well", radius: "shape/md" }],
    ["Core", { gradient: ["hero/top", "color/hero"], depth: "hero", stroke: "edge/hero", radius: "shape/lg" }]]) {
    const c = frame(row, { name: label, w: 128, sizingH: "fixed", layout: "v", gap: "space/2" });
    frame(c, { name: "Sample", w: 128, h: 64, layout: "h", ...o });
    text(c, label, "caption/regular", "color/muted");
  }
  return [colors, type, sizes];
}

/** Every control in every state, from the same components the screens use. */
export function statesPage() {
  const s = sheet("Control states", 1500);
  heading(s, "Control states");
  line_(s, "Hover and press tint as the app does. Press also sinks the control; the 3% shrink is motion and is not drawn. Focus is a 2px ring. Disabled is half strength. Busy keeps its words readable.");
  const columns = [...STATES, "Busy / Invalid"];
  const row = (name, cells, w = 200) => {
    const r = frame(s, { name: name.trim() || "Head", layout: "h", gap: "space/3" });
    text(r, name, "small/semibold", "color/text", { w: 140 });
    cells.forEach((c) => c(frame(r, { name: "Cell", w, sizingH: "fixed", layout: "h" })));
  };
  const head = (w, list = columns) => row(" ", list.map((c) => (cell) => text(cell, c, "caption/semibold", "color/muted")), w);
  const states = (name, set, props, busy, o) => row(name, [...STATES.map((i) => (cell) => instance(cell, C[set], { ...props, Interaction: i }, o)),
    ...(busy ? [(cell) => instance(cell, C[set], { ...props, Interaction: "Busy", Label: busy })] : [])]);
  head(200);
  states("Primary button", "Button", { Kind: "Primary", Label: "Add statement" }, "Saving…");
  states("Secondary button", "Button", { Kind: "Secondary", Label: "Continue with Google" }, "Waiting for Google…");
  states("Icon button", "Icon button", { Icon: "refresh" });
  states("Segment", "Segment", { State: "Idle", Size: "Tab", Label: "Holdings" });
  states("Segment, chosen", "Segment", { State: "Selected", Size: "Tab", Label: "Performance" });
  states("Sort control", "Sort control", { Value: "Default" });
  states("Legend name", "Line key", { Mark: "Line", Label: "Global Equity" });
  states("Sidebar item", "Nav item", { Item: "Expenses", Place: "Sidebar", Current: "No", Label: "Expenses" });
  states("Sidebar, current", "Nav item", { Item: "Portfolio", Place: "Sidebar", Current: "Yes", Label: "Portfolio" });
  states("Tab item", "Nav item", { Item: "Expenses", Place: "Tab", Current: "No", Label: "Expenses" });
  states("Link", "Link", { Kind: "Demo", Label: "One fund" });
  states("Quiet action", "Link", { Kind: "Action", Label: "Clear search" });
  row("Search field", ["Rest", "Hover", null, "Focus", "Disabled", "Invalid"].map((i) => (cell) =>
    (i ? instance(cell, C["Search field"], { Interaction: i, Placeholder: "Name or ISIN" }, { width: 200 }) : text(cell, "-", "small/regular", "color/muted"))));
  states("Disclosure row", "Disclosure row", { Label: "Chart details" }, null, { width: 200 });
  for (const [name, way] of [["Demos, closed", "Down"], ["Demos, open", "Up"]])
    states(name, "Disclosure row", { Chevron: way, Label: "Explore demo portfolios" }, null, { width: 200 });
  for (const [name, chosen] of [["Demo choice", false], ["Demo, chosen", true]])
    row(name, STATES.map((state) => (cell) => demoChoice(cell, "A completely different set", { chosen, state, width: 144 })));
  const card = { Name: "Global Equity", ISIN: "XSDEMOEQ0008", Value: "28.952,39€", Return: "+50,40%", Gain: "+9.702,39€", "Net invested": "19.250,00€", Share: "34,37%" };
  head(296, STATES);
  row("Fund card", STATES.map((i) => (cell) => instance(cell, C["Fund card"], { Result: "Gain", Interaction: i, ...card })), 296);
  add("node.set", { ids: [ref(s)], width: 1900 });
  return [s];
}
