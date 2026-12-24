// One fund (Global Equity). Wording and figures are the live capture's; history rows come from the same demo model.
import { readFileSync } from "node:fs";
import { frame, text, rect, icon, instance } from "../file/lib.mjs";
import { C, deepCard, stratum, deepHead, ledger } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import { sheet, fixes, performanceChart, KEY_DASHES } from "./sections.mjs";
import { popup, chartDetails } from "./popups.mjs";
import * as W from "./popup-text.mjs";

const LIVE = JSON.parse(readFileSync(new URL("../data/fund-charts.json", import.meta.url), "utf8"));
const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample fund. Continue with Google to see your own funds.";
// every statement of the fund, newest first: the page shows twelve, the popup goes on from there until the edge cuts it
const SHORT = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), GLOBAL = D.model.funds[0];
const STATEMENTS = D.model.dates.map((date, i) => [`${date.slice(8)} ${SHORT[date.slice(5, 7) - 1]} ${date.slice(0, 4)}`, D.eur(GLOBAL.values[i]), D.eur(GLOBAL.netInvested[i])]).reverse();
const HISTORY = STATEMENTS.slice(0, 12), EARLIER = STATEMENTS.slice(12, 34);
const NET = "19.250,00€";

function value(parent, wide, box) {
  const c = deepCard(parent, "Fund value card", box);
  const { head } = deepHead(stratum(c, 0, wide), wide, "Fund value", "15 Dec 2026", "28.952,39€");
  const isin = frame(head, { name: "ISIN line", layout: "h", gap: "space/1", cross: "center" });
  text(isin, "XSDEMOEQ0008", "caption/regular", "color/hero-muted");
  icon(isin, "copy", "size/icon-small", "color/hero-muted");
  ledger(stratum(c, 1, wide), wide, [["Plain", "Net invested", NET]]);
  ledger(stratum(c, 2, wide), wide, [["Total", "Gain", "+9.702,39€", "+50,40%"]]);
  const more = stratum(c, 3, wide, { pad: "space/1" });
  ledger(more, wide, [["Change", "Month on month", "+520,00€", "+1,83%"]]);
  const share = frame(more, { name: "Share", layout: "h", main: "spaceBetween", cross: "center", h: wide ? 44 : 40 });
  text(share, "Share of portfolio", "small/regular", "color/hero-muted");
  const worth = frame(share, { name: "Share value", layout: "h", gap: "space/1", sizingH: "hug", cross: "center" });
  rect(worth, { name: "Swatch", fill: "fund/1", w: 8, h: 8, radius: "shape/full" });
  text(worth, "34,37%", "small/semibold", "color/on-hero");
  const how = frame(stratum(c, 4, wide), { name: "How it's measured", layout: "h", main: "spaceBetween", cross: "center", h: wide ? 64 : 56 });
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
    if (dashed) { fix(f, { name: "Key line" }, { stroke: { $var: "color/muted" }, dashes: KEY_DASHES }); fix(f, { name: "Amount" }, { fill: { $var: "color/muted" } }); }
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
  for (const [date, v, net] of rows) instance(t, C["Table row"], { Kind: "Row", First: date, Second: v, Third: net }, full);
}
function history(parent, phone) {
  const s = sheet(parent, "Statement history", { pad: phone ? "space/3" : "space/4" });
  const head = frame(s, { name: "Head", layout: "v", gap: "space/1" });
  text(head, "Statement history", "lead/semibold", "color/text", { name: "Heading" });
  text(head, "12 of 248 statements · newest first", "caption/regular", "color/muted");
  const cols = frame(s, { name: "Columns", layout: "h", gap: "space/4", cross: "min" });
  for (const half of phone ? [HISTORY] : [HISTORY.slice(0, 6), HISTORY.slice(6)]) table(cols, half);
  instance(s, C["Detail row"], {}, full);
  instance(s, C["Disclosure row"], { Label: "Compare all statements month by month" }, phone ? { ...full, height: 56 } : full); // two lines on a phone
}
function notice(p, layout) {
  const note = instance(p, C.Notice, { Layout: layout }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: MESSAGE });
}

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"], clip: true });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body, "Stacked");
  value(body, false, full);
  performance(body, "phone", { width: 358, pad: "space/3", height: 200 });
  price(body, "phone", { width: 358, pad: "space/3", height: 200 });
  history(body, true);
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"], clip: true });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main, "Row");
  const hero = frame(main, { name: "Hero", layout: "h", gap: "space/4", cross: "min" });
  value(hero, true, { sizingH: "fixed", w: 360 });
  price(hero, "desktop", { width: 769, pad: "space/4", height: 290, box: { sizingH: "fixed", w: 769 } });
  performance(main, "desktop", { width: 1153, pad: "space/4", height: 310 });
  history(main, false);
  return f;
}

const DATES = [["26 January 2022", "January 2022 close"], ["27 February 2022", "February 2022 close"], ["27 March 2022", "March 2022 close"], ["17 April 2022", "Statement"],
  ["25 May 2022", "May 2022 close"], ["28 June 2022", "June 2022 close"], ["28 July 2022", "July 2022 close"],
  ["26 August 2022", "August 2022 close"], ["19 September 2022", "Statement"], ["28 October 2022", "October 2022 close"]];
const VALUES = [["12.204,08€", "11.000,00€"], ["12.451,37€", "11.000,00€"], ["12.306,07€", "11.000,00€"], ["12.884,20€", "11.500,00€"], ["13.425,27€", "11.500,00€"], ["13.244,91€", "11.500,00€"], ["13.289,31€", "12.000,00€"],
  ["13.202,08€", "12.000,00€"], ["13.054,53€", "12.000,00€"], ["12.456,12€", "12.500,00€"]];
const PRICES = ["11,1871€", "11,4138€", "11,2806€", "11,3591€", "11,8361€", "11,6771€", "11,2863€", "11,2122€", "11,0869€", "10,1658€"];

const para = (p, s) => text(p, s, "small/regular", "color/muted", { fill: true });
// the help and the table's sentence are the ones every line chart has
const details = (intro, columns, legend, values) => (b, phone) => chartDetails(b, phone, { ...W.performance, intro, rows: DATES.map((date, i) => [...date, ...values[i]]) }, columns, legend);

export function popups() {
  const list = [
    ["Fund value: how it's measured", (b) => para(b, "Net invested is cash in minus cash out. Gain % is measured against it."), { tall: false }],
    ["Performance: chart details", details("Fund value against net invested. Each point is the last statement of a month.", ["Fund value", "Net invested"], [["Fund value", "color/accent"], ["Net invested", "color/muted", [5, 3]]], VALUES)],
    ["Price per share: chart details", details("One share's price in euros, from each saved bank statement: its value over the units it lists. It moves only with the market, whatever you paid in or took out. Statements typed by hand list no units, so they leave a gap. Each point is the last statement of a month.", ["Price per share"], [["Price per share", "color/accent"]], PRICES.map((v) => [v]))],
    ["Global Equity: earlier statements", (b) => table(b, EARLIER), { top: { Desktop: "space/2" } }],
  ];
  return list.map(([title, fill, o]) => ({ title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, o) }));
}
