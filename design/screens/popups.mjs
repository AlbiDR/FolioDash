// Portfolio's popups: a sheet from the bottom on phone, a centered dialog on desktop.
import { add, ref, V, frame, text, line, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import * as W from "./popup-text.mjs";
import { fixes } from "./sections.mjs";

const set = (id, o) => add("node.set", { ids: [ref(id)], ...o });
const fix = (of, find, s) => fixes.push({ of, find, set: s });
// the live captures' own sizes, so a proposal and its live view compare height for height
const PHONE = 390, DESKTOP = 1425, DIALOG = 896;

export function popup(parent, device, title, fill, { tall = true } = {}) {
  const phone = device === "Phone";
  const screen = frame(parent, { name: `${device} · ${title}`, w: phone ? PHONE : DESKTOP, h: phone ? 844 : 900, layout: "v", fill: "color/background" });
  const scrim = frame(screen, { name: "Scrim", w: phone ? PHONE : DESKTOP, h: phone ? 844 : 900, layout: "v", main: phone ? "max" : "center", cross: "center", fill: "overlay/scrim" });
  const panel = frame(scrim, { name: "Panel", w: phone ? PHONE : DIALOG, h: tall ? (phone ? 796 : 672) : undefined, layout: "v", fill: "color/surface", stroke: "edge/card", depth: "hero", radius: "shape/lg" });
  set(panel, { clip: true, ...(phone ? { cornerRadius: [16, 16, 0, 0] } : {}) });
  instance(panel, C["Popup header"], { Title: title }, { sizingH: "fill" });
  const body = frame(panel, { name: "Body", layout: "v", gap: "space/2-5", pad: ["space/3", "space/3", "space/4", "space/3"] });
  fill(body, phone, (phone ? PHONE : DIALOG) - 34); // both 16px pads and the panel's 1px edges
  return screen;
}

const para = (p, s) => text(p, s, "small/regular", "color/muted", { fill: true });
const head = (p, s) => text(p, s, "small/semibold", "color/text", { name: "Subheading" });
const rows = (p, name) => frame(p, { name, layout: "v", gap: "space/0" });
const keys = (p, list) => {
  const k = frame(p, { name: "Line keys", layout: "h", gap: "space/2", wrap: true, cross: "min" });
  for (const [label, color, dash] of list) {
    const diamond = color === "color/checkpoint";
    const i = instance(k, C["Line key"], { Mark: diamond ? "Diamond" : "Line", Label: label });
    if (!diamond) fix(i, { name: "Key line" }, { stroke: V(color), ...(dash ? { dashes: dash } : {}) });
  }
};

function chartDetails(body, phone, t, columns, legend) {
  head(body, "Chart tools");
  para(body, t.intro);
  if (legend) keys(body, legend);
  t.help.forEach((h) => para(body, h));
  head(body, "Recorded values");
  para(body, t.recorded);
  if (phone) {
    for (const [date, note, ...values] of t.rows.slice(0, 4)) {
      const card = instance(body, C["Record card"], { Date: date, Note: note, "First label": columns[0], "First value": values[0], "Second label": columns[1] ?? " ", "Second value": values[1] ?? " " }, { sizingH: "fill" });
      if (!columns[1]) fix(card, { name: "Second" }, { visible: false });
    }
    return;
  }
  const table = rows(body, "Table");
  const make = (kind, first, note, a, b) => {
    const r = instance(table, C["Table row"], { Kind: kind, First: first, Second: a, Third: b, ...(kind === "Noted" ? { Note: note } : {}) }, { sizingH: "fill" });
    if (!columns[1]) fix(r, { name: "Third" }, { visible: false });
  };
  make("Head", "Date", " ", columns[0], columns[1] ?? " ");
  t.rows.forEach(([date, note, a, b]) => make("Noted", date, note, a, b ?? " "));
}

function history(body) {
  for (const f of D.fundsInOrder.slice(0, 4)) {
    head(body, f.name);
    const table = rows(body, f.name + " history");
    instance(table, C["Table row"], { Kind: "Head", First: "Statement", Second: "Value", Third: "Net invested" }, { sizingH: "fill" });
    for (let i = D.model.dates.length - 3; i < D.model.dates.length; i++)
      instance(table, C["Table row"], { Kind: "Row", First: `${+D.model.dates[i].slice(8)} December ${D.model.dates[i].slice(0, 4)}`, Second: D.eur(f.values[i]), Third: D.eur(f.netInvested[i]) }, { sizingH: "fill" });
  }
}

const lineOrder = ["Global Equity", "Tech Growth", "Emerging Markets", "Euro Bonds", "Clean Energy", "Global Small Caps", "Listed Property", "Short-Term Bonds", "Gold", "AI and Robotics"];
function chartLines(body) {
  keys(body, lineOrder.map((n) => [n, D.fundColor(D.model.funds.find((f) => f.name === n))]));
  para(body, W.chartLinesNote);
}

function definitions(body, phone, inner) {
  const grid = (list) => {
    const columns = phone ? 1 : 3;
    for (let i = 0; i < list.length; i += columns) {
      const row = frame(body, { name: "Definition row", layout: "h", gap: "space/3", cross: "min" });
      for (const [term, meaning] of list.slice(i, i + columns)) instance(row, C.Definition, { Term: term, Meaning: meaning }, { width: (inner - (columns - 1) * 16) / columns });
    }
  };
  grid(W.definitions);
  head(body, "Exact definitions");
  grid(W.exact);
}

export function popups() {
  const perf = [["Portfolio value", "color/accent"], ["Net invested", "color/muted", [5, 3]], ["Checkpoint value", "color/checkpoint"]];
  const list = [
    [W.performance.title, (b, p) => chartDetails(b, p, W.performance, ["Portfolio value", "Net invested"], perf)],
    ["Recent fund history", (b) => history(b)],
    [W.change.title, (b, p) => chartDetails(b, p, W.change, ["Change in gain"])],
    ["Chart lines", (b) => chartLines(b), { tall: false }],
    [W.returns.title, (b) => para(b, W.returns.body), { tall: false }],
    ["Definitions", definitions],
  ];
  return list.map(([title, fill, o]) => ({ title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, o) }));
}
