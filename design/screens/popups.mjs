// Portfolio's popups: a sheet from the bottom on phone, a centered dialog on desktop.
import { add, ref, V, frame, text, rect, instance } from "../file/lib.mjs";
import { C, floating, well } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import * as W from "./popup-text.mjs";
import { fixes } from "./sections.mjs";

const set = (id, o) => add("node.set", { ids: [ref(id)], ...o });
const fix = (of, find, s) => fixes.push({ of, find, set: s });
// the live captures' own sizes, so a proposal and its live view compare height for height
const PHONE = [390, 844], DESKTOP = [1440, 900], DIALOG = 896, TALL = { phone: 776, desktop: 765 }; // a tall one scrolls, and ends at 92% or 85% of the screen

/** top: for a list that would end on a whole row at the edge of that device: it starts a little higher, so the cut shows that it goes on. */
export function popup(parent, device, title, fill, { tall = true, top = {}, heading = title } = {}) {
  const phone = device === "Phone", [w, h] = phone ? PHONE : DESKTOP;
  const screen = frame(parent, { name: `${device} · ${title}`, w, h, layout: "v", fill: "color/background", clip: true }); // flat: a run of color shows bands under the scrim
  const scrim = frame(screen, { name: "Scrim", w, h, layout: "v", main: phone ? "max" : "center", cross: "center", fill: "overlay/scrim" });
  const panel = frame(scrim, { name: "Panel", w: phone ? w : DIALOG, h: tall ? TALL[phone ? "phone" : "desktop"] : undefined, layout: "v", ...floating });
  set(panel, { clip: true, ...(phone ? { cornerRadius: [16, 16, 0, 0] } : {}) });
  instance(panel, C["Popup header"], { Title: heading }, { sizingH: "fill" });
  const body = frame(panel, { name: "Body", layout: "v", gap: "space/2-5", pad: [top[device] ?? "space/3", "space/3", "space/4", "space/3"] });
  fill(body, phone, (phone ? w : DIALOG) - 34); // both 16px pads and the panel's 1px edges
  return screen;
}

const para = (p, s) => text(p, s, "small/regular", "color/muted", { fill: true });
const head = (p, s) => text(p, s, "small/semibold", "color/text", { name: "Subheading" });
const rows = (p, name) => frame(p, { name, layout: "v", gap: "space/0" });
/** The lines of a chart to pick from, in the track of a PickMany: one under the other on a phone, side by side where they fit. */
export const keys = (p, list, inner, picked = []) => {
  const columns = Math.min(list.length, Math.max(1, Math.floor(inner / 172))), width = Math.floor((inner - 10 - (columns - 1) * 4) / columns); // the pads and the edge, and the gaps between
  const k = frame(p, { name: "Lines to pick", layout: columns > 1 ? "h" : "v", wrap: columns > 1, gap: "space/1", pad: "space/1", radius: "shape/md", ...well });
  for (const [label, color, dash] of list) {
    const diamond = color === "color/checkpoint";
    const i = instance(k, C.Pick, { Picked: picked.includes(label) ? "Yes" : "No", Label: label, "Has figure": false }, { width });
    fix(i, { name: "Swatch" }, { visible: false });
    fix(i, { name: diamond ? "Key diamond" : "Key line" }, { visible: true, ...(diamond ? {} : { stroke: V(color), ...(dash ? { dashes: dash } : {}) }) });
  }
};

/** The parts of a long popup: a heading stands close to its own words, and further from the part before it. */
const parts = (body, tight) => frame(body, { name: "Parts", layout: "v", gap: tight ? "space/3" : "space/4" });
const part = (p, name, gap = "space/2-5") => frame(p, { name, layout: "v", gap });
const titled = (p, s, words) => { const t = part(p, "Title", "space/1"); head(t, s); para(t, words); };

/** What a chart's lines are, how to read it, and the values behind it. t is in popup-text.mjs's shape. */
export function chartDetails(body, phone, t, columns, legend, inner) {
  const all = parts(body, phone && legend), tools = part(all, "Chart tools"); // a legend takes room, so on a phone the parts then stand closer
  titled(tools, "Chart tools", t.intro);
  if (legend) keys(tools, legend, inner);
  t.help.forEach((h) => para(tools, h));
  rect(all, { name: "Divider", fill: "edge/divider", w: 328, h: 1, sizingH: "fill" });
  const recorded = part(all, "Recorded values", "space/2");
  titled(recorded, "Recorded values", t.recorded);
  if (phone) {
    for (const [date, note, ...values] of t.rows.slice(0, 5)) {
      const card = instance(recorded, C["Record card"], { Date: date, Note: note, "First label": columns[0], "First value": values[0], "Second label": columns[1] ?? " ", "Second value": values[1] ?? " " }, { sizingH: "fill" });
      if (!columns[1]) fix(card, { name: "Second" }, { visible: false });
      if (values[0] === " ") fix(card, { name: "First value" }, { visible: false }); // an empty cell keeps no line
    }
    return;
  }
  const table = rows(recorded, "Table");
  const make = (kind, first, note, a, b) => {
    const r = instance(table, C["Table row"], { Kind: kind, First: first, Second: a, Third: b, ...(kind === "Noted" ? { Note: note } : {}) }, { sizingH: "fill" });
    if (!columns[1]) { fix(r, { name: "Third" }, { visible: false }); fix(r, { name: "Second" }, { width: 120 }); } // its heading takes one line
  };
  make("Head", "Date", " ", columns[0], columns[1] ?? " ");
  t.rows.forEach(([date, note, a, b]) => make("Noted", date, note, a, b ?? " "));
}

function history(body, phone) {
  const all = parts(body, phone);
  for (const f of D.fundsInOrder.slice(0, 6)) {
    const fund = part(all, f.name, "space/2");
    head(fund, f.name);
    const table = rows(fund, f.name + " history");
    instance(table, C["Table row"], { Kind: "Head", First: "Statement", Second: "Value", Third: "Net invested" }, { sizingH: "fill" });
    for (let i = D.model.dates.length - 3; i < D.model.dates.length; i++)
      instance(table, C["Table row"], { Kind: "Row", First: `${+D.model.dates[i].slice(8)} December ${D.model.dates[i].slice(0, 4)}`, Second: D.eur(f.values[i]), Third: D.eur(f.netInvested[i]) }, { sizingH: "fill" });
  }
  compareAll(body);
}
/** The last row of Recent fund history: it leads to Month by month. */
export const compareAll = (body) => instance(body, C["Disclosure row"], { Label: "Compare all statements" }, { sizingH: "fill" });

const lineOrder = ["Global Equity", "Tech Growth", "Emerging Markets", "Euro Bonds", "Clean Energy", "Global Small Caps", "Listed Property", "Short-Term Bonds", "Gold", "AI and Robotics"];
function chartLines(body, inner) {
  keys(body, lineOrder.map((n) => [n, D.fundColor(D.model.funds.find((f) => f.name === n))]), inner);
  para(body, W.chartLinesNote);
}

function definitions(body, phone, inner) {
  const all = parts(body), plain = part(all, "Definitions"), exact = part(all, "Exact definitions");
  const grid = (on, list) => {
    const columns = phone ? 1 : 3;
    for (let i = 0; i < list.length; i += columns) {
      const row = frame(on, { name: "Definition row", layout: "h", gap: "space/3", cross: "min" });
      for (const [term, meaning] of list.slice(i, i + columns)) instance(row, C.Definition, { Term: term, Meaning: meaning }, { width: (inner - (columns - 1) * 16) / columns });
    }
  };
  grid(plain, W.definitions);
  head(exact, "Exact definitions");
  grid(exact, W.exact);
  para(exact, W.definitionsNote);
}

export function popups() {
  const perf = [["Portfolio value", "color/accent"], ["Net invested", "color/muted", [5, 3]], ["Checkpoint value", "color/checkpoint"]];
  const list = [
    [W.performance.title, (b, p, inner) => chartDetails(b, p, W.performance, ["Portfolio value", "Net invested"], perf, inner)],
    ["Recent fund history", history],
    [W.change.title, (b, p) => chartDetails(b, p, W.change, ["Month on month gain"])],
    ["Compare funds", (b, p, inner) => chartLines(b, inner), { tall: false }],
    [W.returns.title, (b) => para(b, W.returns.body), { tall: false }],
    ["Definitions", definitions],
  ];
  return list.map(([title, fill, o]) => ({ title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, o) }));
}
