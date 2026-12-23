// One fund (Global Equity). Wording and figures are the live capture's; history rows come from the same demo model.
import { readFileSync } from "node:fs";
import { frame, text, rect, icon, instance, barEnds } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import { sheet, fixes, performanceChart } from "./sections.mjs";
import { popup } from "./popups.mjs";

const LIVE = JSON.parse(readFileSync(new URL("../data/fund-charts.json", import.meta.url), "utf8"));
const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample fund. Continue with Google to see your own funds.";
const HISTORY = [["15 Dec 2026", "28.952,39€"], ["13 Dec 2026", "28.869,01€"], ["11 Dec 2026", "28.787,60€"], ["09 Dec 2026", "28.708,85€"], ["07 Dec 2026", "28.633,39€"], ["05 Dec 2026", "28.561,82€"],
  ["03 Dec 2026", "28.494,66€"], ["01 Dec 2026", "28.432,39€"], ["15 Nov 2026", "28.141,97€"], ["13 Nov 2026", "28.134,31€"], ["11 Nov 2026", "28.132,14€"], ["09 Nov 2026", "28.135,09€"]];
const NET = "19.250,00€";

function value(parent, box, o = {}) {
  const c = frame(parent, { name: "Fund value card", layout: "v", gap: "space/0", pad: "space/3", radius: "shape/lg", stroke: "edge/hero", depth: "hero", gradient: ["hero/top", "color/hero"], ...o, ...box });
  const head = frame(c, { name: "Title", layout: "h", gap: "space/1", cross: "baseline" });
  text(head, "Fund value", "body/semibold", "color/on-hero");
  text(head, "· 15 Dec 2026", "caption/regular", "color/hero-muted", { name: "Meta" });
  const isin = frame(c, { name: "ISIN line", layout: "h", gap: "space/1", cross: "center", pad: ["space/1", "space/0", "space/0", "space/0"] });
  text(isin, "XSDEMOEQ0008", "caption/regular", "color/hero-muted");
  icon(isin, "copy", "size/icon-small", "color/hero-muted");
  text(frame(c, { name: "Figure", layout: "h", pad: ["space/2", "space/0"] }), "28.952,39€", "display/semibold", "color/on-hero", { name: "Figure" });
  [["Plain", "Net invested", NET, " "], ["Total", "Gain", "+9.702,39€", "+50,40%"], ["Change", "Month on month", "+520,00€", "+1,83%"]]
    .forEach(([k, l, a, p]) => instance(c, C["Stat row"], { Emphasis: k, Label: l, Amount: a, Percent: p }, full));
  const rule = () => rect(c, { name: "Divider", fill: "edge/hero", w: 100, h: 1, sizingH: "fill" });
  rule();
  const share = frame(c, { name: "Share", layout: "h", main: "spaceBetween", cross: "center", pad: ["space/2-5", "space/0"] });
  text(share, "Share of portfolio", "small/regular", "color/hero-muted");
  const worth = frame(share, { name: "Share value", layout: "h", gap: "space/1", sizingH: "hug", cross: "center" });
  rect(worth, { name: "Swatch", fill: "fund/1", w: 8, h: 8 });
  text(worth, "34,37%", "small/semibold", "color/on-hero");
  rule();
  const how = frame(c, { name: "How it's measured", layout: "h", main: "spaceBetween", cross: "center", pad: ["space/2-5", "space/0", "space/0", "space/0"] });
  text(how, "How it's measured", "small/semibold", "color/on-hero");
  icon(how, "chevron", "size/icon-small", "color/hero-muted");
  return c;
}

function chart(parent, name, figures, live, { width, pad, height, box }) {
  const s = sheet(parent, name, { pad, box });
  const inner = width - (pad === "space/4" ? 50 : 34);
  const head = frame(s, { name: "Head", layout: "h", main: "spaceBetween", cross: "center" });
  text(head, name, "lead/semibold", "color/text", { name: "Heading" });
  instance(head, C["Step picker"], { Open: "No", Interaction: "Rest", Label: "Monthly" });
  const row = frame(s, { name: "Figures", layout: "h", gap: "space/0" });
  for (const [series, amount, dashed] of figures) {
    const f = instance(row, C["Series figure"], { Series: series, Amount: amount });
    if (dashed) { fix(f, { name: "Key line" }, { stroke: { $var: "color/muted" }, dashes: [5, 3] }); fix(f, { name: "Amount" }, { fill: { $var: "color/muted" } }); }
  }
  instance(s, C.Range, {}, inner < 400 ? { sizingH: "fill" } : { width: 320 });
  performanceChart(s, inner, height, live);
  instance(s, C["Disclosure row"], { Label: "Chart details" }, full);
}
const performance = (p, layout, o) => chart(p, "Performance", [["Fund value", "28.952,39€"], ["Net invested", NET, true]], LIVE[layout][0], o);
const price = (p, layout, o) => chart(p, "Price per share", [["Price per share", "16,4652€"]], LIVE[layout][1], o);

function table(parent, rows) {
  const t = frame(parent, { name: "Table", layout: "v", gap: "space/0", sizingH: "fill" });
  instance(t, C["Table row"], { Kind: "Head", First: "Statement", Second: "Value", Third: "Net invested" }, full);
  for (const [date, v, net = NET] of rows) instance(t, C["Table row"], { Kind: "Row", First: date, Second: v, Third: net }, full);
}
function history(parent, phone) {
  const s = sheet(parent, "Statement history", { pad: phone ? "space/3" : "space/4" });
  const head = frame(s, { name: "Head", layout: "v", gap: "space/1" });
  text(head, "Statement history", "lead/semibold", "color/text", { name: "Heading" });
  text(head, "12 of 248 statements · newest first", "caption/regular", "color/muted");
  const cols = frame(s, { name: "Columns", layout: "h", gap: "space/4", cross: "min" });
  for (const half of phone ? [HISTORY] : [HISTORY.slice(0, 6), HISTORY.slice(6)]) table(cols, half);
  instance(s, C["Detail row"], {}, full);
  instance(s, C["Disclosure row"], { Label: "Compare all statements month by month" }, full);
}
function notice(p, layout) {
  const note = instance(p, C.Notice, { Layout: layout }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: MESSAGE });
}

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", fill: "color/background" });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body, "Stacked");
  value(body, full);
  performance(body, "phone", { width: 358, pad: "space/3", height: 200 });
  price(body, "phone", { width: 358, pad: "space/3", height: 200 });
  history(body, true);
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", pad: "space/3", cross: "min", fill: "color/background" });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main, "Row");
  const hero = frame(main, { name: "Hero", layout: "h", gap: "space/4", cross: "min" });
  value(hero, { sizingH: "fixed", w: 360 }, { pad: "space/4" });
  price(hero, "desktop", { width: 769, pad: "space/4", height: 290, box: { sizingH: "fixed", w: 769 } });
  performance(main, "desktop", { width: 1153, pad: "space/4", height: 310 });
  history(main, false);
  return f;
}

const INTRO_HELP = ["Explore dates with the slider. Escape, or the reset icon beside the chart, returns it to its default view.",
  "Select a legend name to highlight its line. Select it again to show all equally. The scale stays the same. Lines between statements are drawn smoothly; only the marked points are recorded values."];
const RECORDED = "Every plotted date in the selected range. An empty cell means no observation for that series on that date.";
const DATES = [["26 January 2022", "January 2022 close"], ["27 February 2022", "February 2022 close"], ["27 March 2022", "March 2022 close"], ["17 April 2022", "Statement"],
  ["25 May 2022", "May 2022 close"], ["28 June 2022", "June 2022 close"], ["28 July 2022", "July 2022 close"]];
const VALUES = [["12.204,08€", "11.000,00€"], ["12.451,37€", "11.000,00€"], ["12.306,07€", "11.000,00€"], ["12.884,20€", "11.500,00€"], ["13.425,27€", "11.500,00€"], ["13.244,91€", "11.500,00€"], ["13.289,31€", "12.000,00€"]];
const PRICES = ["11,1871€", "11,4138€", "11,2806€", "11,3591€", "11,8361€", "11,6771€", "11,2863€"];
const EARLIER = ["28.142,71€|07 Nov 2026", "28.154,50€|05 Nov 2026", "28.169,93€|03 Nov 2026", "28.188,39€|01 Nov 2026", "28.368,54€|15 Oct 2026",
  "27.626,61€|13 Oct 2026|18.500,00€", "27.637,40€|11 Oct 2026|18.500,00€", "27.644,04€|09 Oct 2026|18.500,00€", "27.646,07€|07 Oct 2026|18.500,00€", "27.643,08€|05 Oct 2026|18.500,00€",
  "27.634,73€|03 Oct 2026|18.500,00€", "27.620,73€|01 Oct 2026|18.500,00€", "27.283,80€|15 Sep 2026|18.500,00€"].map((r) => { const [v, date, net] = r.split("|"); return [date, v, net]; });

const para = (p, s) => text(p, s, "small/regular", "color/muted", { fill: true });
const head = (p, s) => text(p, s, "small/semibold", "color/text", { name: "Subheading" });
function details(body, phone, intro, legend, columns, values) {
  head(body, "Chart tools");
  para(body, intro);
  const keys = frame(body, { name: "Line keys", layout: "h", gap: "space/2", cross: "min" });
  for (const [label, dashed] of legend) {
    const k = instance(keys, C["Line key"], { Mark: "Line", Label: label });
    fix(k, { name: "Key line" }, { stroke: { $var: dashed ? "color/muted" : "color/accent" }, ...(dashed ? { dashes: [5, 3] } : {}) });
  }
  INTRO_HELP.forEach((h) => para(body, h));
  head(body, "Recorded values");
  para(body, RECORDED);
  if (phone) {
    DATES.slice(0, 3).forEach(([date, note], i) => {
      const card = instance(body, C["Record card"], { Date: date, Note: note, "First label": columns[0], "First value": values[i][0], "Second label": columns[1] ?? " ", "Second value": values[i][1] ?? " " }, full);
      if (!columns[1]) fix(card, { name: "Second" }, { visible: false });
    });
    return;
  }
  const t = frame(body, { name: "Table", layout: "v", gap: "space/0" });
  const make = (kind, first, note, a, b) => {
    const r = instance(t, C["Table row"], { Kind: kind, First: first, Second: a, Third: b, ...(kind === "Noted" ? { Note: note } : {}) }, full);
    if (!columns[1]) fix(r, { name: "Third" }, { visible: false });
  };
  make("Head", "Date", " ", columns[0], columns[1] ?? " ");
  DATES.forEach(([date, note], i) => make("Noted", date, note, values[i][0], values[i][1] ?? " "));
}

export function popups() {
  const list = [
    ["Fund value: how it's measured", (b) => para(b, "Net invested is cash in minus cash out. Gain % is measured against it."), { tall: false }],
    ["Performance: chart details", (b, p) => details(b, p, "Fund value against net invested. Each point is the last statement of a month.", [["Fund value"], ["Net invested", true]], ["Fund value", "Net invested"], VALUES)],
    ["Price per share: chart details", (b, p) => details(b, p, "One share's price in euros, from each saved bank statement: its value over the units it lists. It moves only with the market, whatever you paid in or took out. Statements typed by hand list no units, so they leave a gap. Each point is the last statement of a month.", [["Price per share"]], ["Price per share"], PRICES.map((v) => [v]))],
    ["Global Equity: earlier statements", (b) => table(b, EARLIER), { tall: false }],
  ];
  return list.map(([title, fill, o]) => ({ title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, o) }));
}
