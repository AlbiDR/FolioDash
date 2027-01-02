// The pages that are not screens: how to use the file, and the foundations. Built from the same tokens.
import { add, ref, frame, text, rect, instance } from "./lib.mjs";
import { C, card, raised, well, box, deepCard, stratum } from "../parts/components.mjs";
import { STATES } from "../system/states.mjs";
import { demoChoice } from "../screens/sections.mjs";
import * as T from "../system/tokens.mjs";
import { everywhere } from "./inventory.mjs";
import { contents } from "./organize.mjs";

const sheet = (name, w) => frame(null, { name, w, layout: "v", gap: "space/3", pad: "space/4", ...card });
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
    "Each proposal has the live app to its left, row by row. Live pictures are photographs and do not follow the Theme switch: the dark ones are at the bottom of the page, or at the far right on Sidebar and Navbar.",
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
    text(row, "115˙461,89€", n, "color/text");
  }
  const sizes = sheet("Space, radius and depth", 640);
  heading(sizes, "Space");
  for (const [n, v] of Object.entries(T.space)) {
    if (!v) continue;
    const row = frame(sizes, { name: n, layout: "h", gap: "space/3" });
    text(row, `${n} · ${v}`, "caption/regular", "color/muted", { w: 200 });
    rect(row, { fill: "color/accent", w: v, h: 12 });
  }
  heading(sizes, "Radius");
  const corners = frame(sizes, { name: "Radius", layout: "h", gap: "space/2-5", cross: "min" });
  for (const [n, v] of Object.entries(T.shape)) {
    const c = frame(corners, { name: n, w: 88, sizingH: "fixed", layout: "v", gap: "space/2" });
    rect(c, { name: "Sample", fill: "well/fill", stroke: "edge/field", w: 88, h: 48, radius: n });
    text(c, v > 99 ? n + " · full" : `${n} · ${v}`, "caption/regular", "color/muted");
  }
  const rules = sheet("Tonal Stratamorphism", 960);
  heading(rules, "Six heights, one light");
  line_(rules, "Each layer up is one step lighter, in light and in dark. The light comes from above: raised tops catch it, sunken tops hold the shade. One deep card per screen runs from ink to blue.");
  const heights = frame(rules, { name: "Heights", layout: "h", main: "spaceBetween", cross: "min", pad: "space/4", radius: "shape/lg", gradient: ["page/top", "page/bottom"], stroke: "edge/divider" });
  const row = { gradient: ["control/top", "control/bottom"], stroke: "edge/raised", depth: "row", radius: "shape/md" };
  for (const [label, use, o] of [["Sunken", "Holds a value or a choice", { ...well, radius: "shape/md" }], ["Page", "The ground", { gradient: ["page/top", "page/bottom"], stroke: "edge/divider", radius: "shape/md" }],
    ["Sheet", "Groups what belongs together", card], ["Row", "Opens something", row], ["Button", "Does something", { ...raised, radius: "shape/md" }], ["Deep", "The one thing to read first", null]]) {
    const c = frame(heights, { name: label, w: 128, sizingH: "fixed", layout: "v", gap: "space/2" });
    if (o) frame(c, { name: "Sample", w: 128, h: 80, layout: "h", ...o });
    else { const d = deepCard(c, "Sample", { w: 128, h: 80 }); for (let i = 0; i < 5; i++) frame(stratum(d, i, false, i ? {} : { pad: "space/0" }), { name: "Room", layout: "h", h: i ? 11 : 1 }); }
    text(c, label, "small/semibold", "color/text");
    text(c, use, "caption/regular", "color/muted", { fill: true });
  }
  return [rules, colors, type, sizes];
}

/** Every control in every state, from the same components the screens use. */
export function statesPage() {
  const s = sheet("Control states", 1500);
  heading(s, "Control states");
  line_(s, "Hover and press tint as the app does. Press also sinks the control; the 3% shrink is motion and is not drawn. Focus is a 2px ring just outside the edge, or in its place where there is none. Disabled is half strength; a blue button turns gray instead. Busy keeps its words readable.");
  const columns = [...STATES, "Busy / Invalid"];
  const row = (name, cells, w = 216) => {
    const r = frame(s, { name: name.trim() || "Head", layout: "h", gap: "space/3" });
    text(r, name, "small/semibold", "color/text", { w: 140 });
    cells.forEach((c) => c(frame(r, { name: "Cell", w, sizingH: "fixed", layout: "h" })));
  };
  const head = (w = 216, list = columns) => row(" ", list.map((c) => (cell) => text(cell, c, "caption/semibold", "color/muted")), w);
  const states = (name, set, props, busy, o) => row(name, [...STATES.map((i) => (cell) => instance(cell, C[set], { ...props, Interaction: i }, o)),
    ...(busy ? [(cell) => instance(cell, C[set], { ...props, Interaction: "Busy", Label: busy })] : [])]);
  head();
  states("Primary button", "Button", { Kind: "Primary", Label: "Add statement" }, "Saving…");
  states("Secondary button", "Button", { Kind: "Secondary", Label: "Continue with Google" }, "Waiting for Google…");
  states("Icon button", "Icon button", { Icon: "refresh" });
  states("Segment", "Segment", { State: "Idle", Size: "Tab", Label: "Holdings" });
  states("Segment, chosen", "Segment", { State: "Selected", Size: "Tab", Label: "Performance" }, null, { width: 112 });
  states("Sort control", "Sort control", { Value: "Default" });
  states("Pick", "Pick", { Picked: "No", Label: "Global Equity" });
  states("Sidebar item", "Nav item", { Item: "Expenses", Place: "Sidebar", Current: "No", Label: "Expenses" });
  states("Sidebar, current", "Nav item", { Item: "Portfolio", Place: "Sidebar", Current: "Yes", Label: "Portfolio" });
  states("Tab item", "Nav item", { Item: "Expenses", Place: "Tab", Current: "No", Label: "Expenses" });
  states("Link", "Link", { Kind: "Demo", Label: "One fund" });
  states("Link, action", "Link", { Kind: "Action", Label: "Clear search" });
  row("Search field", ["Rest", "Hover", null, "Focus", "Disabled", "Invalid"].map((i) => (cell) =>
    (i ? instance(cell, C["Search field"], { Interaction: i, Placeholder: "Name or ISIN" }, { width: 200 }) : text(cell, "-", "small/regular", "color/muted"))));
  states("Disclosure row", "Disclosure row", { Label: "Chart details" }, null, { width: 200 });
  for (const [name, way] of [["Demos, closed", "Down"], ["Demos, open", "Up"]])
    states(name, "Disclosure row", { Chevron: way, Label: "Explore demo portfolios" }, null, { width: 216 });
  for (const [name, chosen] of [["Demo choice", false], ["Demo, chosen", true]])
    row(name, STATES.map((state) => (cell) => demoChoice(cell, "A completely different set", { chosen, state, width: 144 })));
  const fund = { Name: "Global Equity", ISIN: "XSDEMOEQ0008", Value: "25˙185,81€", Return: "+43,02%", Gain: "+7˙575,81€", "Net invested": "17˙610,00€", Share: "21,81%" };
  head(324, STATES);
  for (const [name, Form] of [["Fund card", "Closed up"], ["Fund card, open", "Open"]])
    row(name, STATES.map((i) => (cell) => instance(cell, C["Fund card"], { Result: "Gain", Form, Interaction: i, ...fund })), 324);
  add("node.set", { ids: [ref(s)], width: 1900 });
  return [s];
}
