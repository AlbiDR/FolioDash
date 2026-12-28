// One fund (Global Equity). Wording and figures are the live capture's; history rows come from the same demo model.
import { readFileSync } from "node:fs";
import { add, ref, V, frame, text, rect, icon, instance } from "../file/lib.mjs";
import { C, well, deepCard, stratum, deepHead, ledger } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import { sheet, fixes, quiet, performanceChart, KEY_DASHES } from "./sections.mjs";
import { reset } from "./states/chart-reading.mjs";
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

const SHOWN = { date: "15 Dec 2026", isin: "XSDEMOEQ0008", value: "28.952,39€", net: NET, gain: ["Gain", "+9.702,39€", "+50,40%"], month: ["+520,00€", "+1,83%"], share: "34,37%", swatch: "fund/1" };
// what the ISIN's button shows, and the words above How it's measured while the copy waits or when it fails: there they push no figure
const COPY = { rest: ["copy"], copying: ["copy", "Copying ISIN…"], copied: ["check"], failed: ["copy", (isin) => `Could not copy. The ISIN is ${isin}.`] };
/** One fund's deep card. fund.parts: Open Gain and Closed Gain, when it was sold and bought again. No isin: the fund is known by its name alone. */
export function value(parent, wide, box, fund = SHOWN, copy = "rest") {
  const c = deepCard(parent, "Fund value card", box);
  const { head } = deepHead(stratum(c, 0, wide), wide, "Fund value", fund.date, fund.value);
  if (fund.isin) {
    const [mark] = COPY[copy];
    const isin = frame(head, { name: "ISIN line", layout: "h", gap: "space/1", cross: "center" });
    text(isin, fund.isin, "caption/regular", "color/hero-muted");
    icon(isin, mark, "size/icon-small", copy === "copied" ? "color/hero-gain" : "color/hero-muted");
    if (copy === "copying") add("node.set", { ids: [ref(isin)], opacity: 0.5 }); // disabled while it works
  }
  // a falling figure is red; one that did not move, or cannot be known, is neither
  const rows = (s, list) => ledger(s, wide, list).forEach((row, i) => list[i].slice(2).forEach((figure, n) => {
    const color = figure.startsWith("−") ? "color/hero-loss" : figure.startsWith("+") ? null : "color/on-hero";
    if (color && list[i][0] !== "Plain") fix(row, { name: n ? "Percent" : "Amount" }, { fill: V(color) });
  }));
  rows(stratum(c, 1, wide), [["Plain", fund.invested ?? "Net invested", fund.net]]);
  rows(stratum(c, 2, wide, fund.parts ? { pad: "space/1" } : {}), [["Total", ...fund.gain], ...(fund.parts ?? []).map((part) => ["Part", ...part])]);
  const more = stratum(c, 3, wide, { pad: "space/1" });
  rows(more, [["Change", "Month on month", ...fund.month]]);
  const share = frame(more, { name: "Share", layout: "h", main: "spaceBetween", cross: "center", h: wide ? 44 : 40 });
  text(share, "Share of portfolio", "small/regular", "color/hero-muted");
  const worth = frame(share, { name: "Share value", layout: "h", gap: "space/1", sizingH: "hug", cross: "center" });
  // a held fund's dot has a light ring, because several fund colors sink into the blue; a sold fund's gray is tuned to the card and stays quieter without one
  const gray = fund.swatch.startsWith("fund/sold-");
  rect(worth, { name: "Swatch", fill: gray ? `${fund.swatch}-deep` : fund.swatch, w: 10, h: 10, radius: "shape/full", ...(gray ? {} : { stroke: "color/on-hero" }) });
  text(worth, fund.share, "small/semibold", "color/on-hero");
  const says = COPY[copy][1];
  if (says) text(frame(more, { name: "Copy answer", layout: "h", pad: ["space/0", "space/0", "space/2", "space/0"] }), typeof says === "string" ? says : says(fund.isin), "small/regular", "color/hero-muted", { name: "Words", fill: true });
  const how = frame(stratum(c, 4, wide), { name: "How it's measured", layout: "h", main: "spaceBetween", cross: "center", h: wide ? 64 : 56 });
  text(how, "How it's measured", "small/semibold", "color/on-hero");
  icon(how, "chevron", "size/icon-small", "color/hero-muted");
  return c;
}

// The Range track with only the ranges the history can fill. Each keeps the width it has among all seven.
export function shortRange(parent, ranges) {
  const track = frame(parent, { name: "Range", layout: "h", h: 44, sizingH: "hug", gap: "space/0", pad: "space/1", radius: "shape/md", ...well });
  ranges.forEach((label, i) => instance(track, C.Segment, { State: i === ranges.length - 1 ? "Selected" : "Idle", Size: "Small", Label: label }, { width: 44, sizingV: "fill" }));
}
/**
 * A card with one line chart. figures: [series, amount, dashed]. reading: a date being read; pinned shows the reset
 * button. hidden masks the axis (the figures are the caller's). ranges: the ones a short history can fill, when not all seven. says: the sentence under
 * the title.
 */
export function chart(parent, name, figures, live, { width, pad, height, box, reading, pinned, hidden, step = true, ranges, says }) {
  const s = sheet(parent, name, { pad, box });
  const inner = width - (pad === "space/4" ? 50 : 34);
  const head = frame(s, { name: "Head", layout: "h", main: "spaceBetween", cross: "center" });
  text(head, name, "lead/semibold", "color/text", { name: "Heading" });
  const tools = pinned ? frame(head, { name: "Tools", layout: "h", gap: "space/2", sizingH: "hug" }) : head;
  if (pinned) reset(tools);
  if (step) instance(tools, C["Step picker"], { Open: "No", Interaction: "Rest", Label: "Monthly" });
  if (says) text(s, says, "small/regular", "color/muted", { name: "Subtitle", fill: true });
  const row = frame(s, { name: "Figures", layout: "h", gap: "space/0" });
  for (const [series, amount, dashed] of figures) {
    const f = instance(row, C["Series figure"], { Series: series, Amount: amount });
    if (dashed) { fix(f, { name: "Key line" }, { stroke: { $var: "color/muted" }, dashes: KEY_DASHES }); fix(f, { name: "Amount" }, { fill: { $var: "color/muted" } }); }
    else if (amount.includes("•")) quiet(f, "Amount");
  }
  if (ranges) shortRange(s, ranges);
  else instance(s, C.Range, {}, inner < 400 ? { sizingH: "fill" } : { width: 320 });
  performanceChart(s, inner, height, live, { reading, hidden });
  instance(s, C["Disclosure row"], { Label: "Chart details" }, full);
}
const performance = (p, layout, o) => chart(p, "Performance", [["Fund value", "28.952,39€"], ["Net invested", NET, true]], LIVE[layout][0], o);
const price = (p, layout, o) => chart(p, "Value per share", [["Value per share", "16,4652€"]], LIVE[layout][1], o);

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
  performance(hero, "desktop", { width: 769, pad: "space/4", height: 290, box: { sizingH: "fixed", w: 769 } });
  price(main, "desktop", { width: 1153, pad: "space/4", height: 310 });
  history(main, false);
  return f;
}

const DATES = [["26 January 2022", "January 2022 close"], ["27 February 2022", "February 2022 close"], ["27 March 2022", "March 2022 close"], ["17 April 2022", "Statement"],
  ["25 May 2022", "May 2022 close"], ["28 June 2022", "June 2022 close"], ["28 July 2022", "July 2022 close"],
  ["26 August 2022", "August 2022 close"], ["19 September 2022", "Statement"], ["28 October 2022", "October 2022 close"]];
const VALUES = [["12.204,08€", "11.000,00€"], ["12.451,37€", "11.000,00€"], ["12.306,07€", "11.000,00€"], ["12.884,20€", "11.500,00€"], ["13.425,27€", "11.500,00€"], ["13.244,91€", "11.500,00€"], ["13.289,31€", "12.000,00€"],
  ["13.202,08€", "12.000,00€"], ["13.054,53€", "12.000,00€"], ["12.456,12€", "12.500,00€"]];
const PRICES = ["11,1871€", "11,4138€", "11,2806€", "11,3591€", "11,8361€", "11,6771€", "11,2863€", "11,2122€", "11,0869€", "10,1658€"];

export const para = (p, s) => text(p, s, "small/regular", "color/muted", { fill: true });
// the help and the table's sentence are the ones every line chart has
const details = (intro, columns, legend, values) => (b, phone) => chartDetails(b, phone, { ...W.performance, intro, rows: DATES.map((date, i) => [...date, ...values[i]]) }, columns, legend);

export function popups() {
  const list = [
    ["Fund value: how it's measured", (b) => para(b, "Net invested is cash in minus cash out. Gain % is measured against it."), { tall: false }],
    ["Performance: chart details", details("Fund value against net invested. Each point is the last statement of a month.", ["Fund value", "Net invested"], [["Fund value", "color/accent"], ["Net invested", "color/muted", [5, 3]]], VALUES)],
    ["Value per share: chart details", details("What one share was worth in euros on each saved statement: the fund's value over its shares. It moves only with the market, whatever you paid in or took out. A statement without a number of shares uses the nearest one that has it, as long as no money moved between them; otherwise it leaves a gap. Each point is the last statement of a month.", ["Value per share"], [["Value per share", "color/accent"]], PRICES.map((v) => [v]))],
    ["Global Equity: earlier statements", (b) => table(b, EARLIER), { top: { Desktop: "space/2" } }],
  ];
  return list.map(([title, fill, o]) => ({ title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, o) }));
}
