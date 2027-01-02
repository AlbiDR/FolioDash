// One fund (Global Equity). Wording and figures are the live capture's; history rows come from the same demo model.
import { readFileSync } from "node:fs";
import { add, ref, V, frame, text, rect, icon, instance } from "../file/lib.mjs";
import { C, well, deepCard, stratum, deepHead, ledger } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import { sheet, fixes, quiet, performanceChart, periodGain, range, KEY_DASHES } from "./sections.mjs";
import { reset } from "./states/chart-reading.mjs";
import { popup, chartDetails } from "./popups.mjs";
import * as W from "./popup-text.mjs";
import { message } from "./wrong-kit.mjs";

const LIVE = JSON.parse(readFileSync(new URL("../data/fund-charts.json", import.meta.url), "utf8"));
const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MESSAGE = "Sample fund. Continue with Google to see your own funds.";
// every statement of the fund, newest first: the page shows the newest twelve of the chosen year
const SHORT = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), GLOBAL = D.model.funds[0];
const STATEMENTS = D.model.dates.map((date, i) => [`${date.slice(8)} ${SHORT[date.slice(5, 7) - 1]} ${date.slice(0, 4)}`, D.eur(GLOBAL.values[i]), D.eur(GLOBAL.netInvested[i])]).reverse();
const YEAR = STATEMENTS[0][0].slice(-4), IN_YEAR = STATEMENTS.filter(([date]) => date.endsWith(YEAR)), HISTORY = IN_YEAR.slice(0, 12);
const HALF = Math.ceil(HISTORY.length / 2), dayMonth = ([date, ...figures]) => [date.slice(0, -5), ...figures];
const OLDER = D.model.dates.at(-2); // the statement before the newest
const NET = "17˙610,00€", FIRST = STATEMENTS.at(-1);

const SHOWN = { date: "15 December 2026", isin: "XSDEMOEQ0008", value: "25˙185,81€", net: NET, gain: ["Total gain", "+7˙575,81€", "+43,02%"], month: [D.eur(GLOBAL.latest.monthlyGain, true), D.pct(GLOBAL.latest.monthlyGainPercent)], share: "21,81%", swatch: "fund/1" };
// what the ISIN's button shows, and the words above How it's measured while the copy waits or when it fails: there they push no figure
const COPY = { rest: ["copy"], copying: ["copy", "Copying ISIN…"], copied: ["check"], failed: ["copy", (isin) => `Could not copy. The ISIN is ${isin}.`] };
/** One fund's deep card. fund.parts: Open gain and Closed gain, when it was sold and bought again. No isin: the fund is known by its name alone. */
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
  rows(more, [["Change", "Month so far", ...fund.month]]);
  const share = frame(more, { name: "Share", layout: "h", main: "spaceBetween", cross: "center", h: wide ? 44 : 40 });
  text(share, "Share of portfolio", "small/regular", "color/hero-muted");
  const worth = frame(share, { name: "Share value", layout: "h", gap: "space/1", sizingH: "hug", cross: "center" });
  // a held fund's dot has a light ring, because several fund colors sink into the blue; a sold fund's gray is tuned to the card and stays quieter without one
  const gray = fund.swatch.startsWith("fund/sold-");
  if (fund.share !== "-") rect(worth, { name: "Swatch", fill: gray ? `${fund.swatch}-deep` : fund.swatch, w: 10, h: 10, radius: "shape/full", ...(gray ? {} : { stroke: "color/on-hero" }) });
  text(worth, fund.share, "small/semibold", "color/on-hero");
  const says = COPY[copy][1];
  if (says) text(frame(more, { name: "Copy answer", layout: "h", pad: ["space/0", "space/0", "space/2", "space/0"] }), typeof says === "string" ? says : says(fund.isin), "small/regular", "color/hero-muted", { name: "Words", fill: true });
  const how = frame(stratum(c, 4, wide), { name: "How it's measured", layout: "h", main: "spaceBetween", cross: "center", h: wide ? 64 : 56 });
  text(how, "How it's measured", "small/semibold", "color/on-hero");
  icon(how, "chevron", "size/icon-small", "color/hero-muted");
  return c;
}

// The Range track with only the ranges the history can fill. Each keeps the width it has among all nine.
export function shortRange(parent, ranges) {
  const track = frame(parent, { name: "Range", layout: "h", h: 44, sizingH: "hug", gap: "space/0", pad: "space/1", radius: "shape/md", ...well });
  ranges.forEach((label, i) => instance(track, C.Segment, { State: i === ranges.length - 1 ? "Selected" : "Idle", Size: "Small", Label: label }, { width: 40, sizingV: "fill" }));
}
/**
 * A card with one line chart. figures: [series, amount, dashed]. reading: a date being read; pinned shows the reset
 * button. hidden masks the axis (the figures are the caller's). ranges: the ones a short history can fill, when not all nine. says: the sentence under
 * the title. gained: what the period gained, on the Performance chart.
 */
export function chart(parent, name, figures, live, { width, pad, height, box, reading, pinned, hidden, step = true, ranges, says, gained }) {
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
  else range(s, inner);
  if (gained) periodGain(s, gained);
  performanceChart(s, inner, height, live, { reading, hidden });
  instance(s, C["Disclosure row"], { Label: "Chart details" }, full);
}
const performance = (p, layout, o) => chart(p, "Performance", [["Fund value", "25˙185,81€"], ["Net invested", NET, true]], LIVE[layout][0], { gained: SHOWN.gain[1], ...o });
const price = (p, layout, o) => chart(p, "Value per share", [["Value per share", "16,7037€"]], LIVE[layout][1], o);

function table(parent, rows) {
  const t = frame(parent, { name: "Table", layout: "v", gap: "space/0", sizingH: "fill" });
  instance(t, C["Table row"], { Kind: "Head", First: "Statement", Second: "Value", Third: "Net invested" }, full);
  for (const [date, v, net] of rows) instance(t, C["Table row"], { Kind: "Row", First: date, Second: v, Third: net }, full);
}
/**
 * The Statement history: one year at a time. picking: a statement is being chosen to be edited. saved: what stands there after a correction. guide, button: the words that change with it.
 */
export function history(parent, phone, { picking = false, saved = false } = {}) {
  const s = sheet(parent, "Statement history", { pad: phone ? "space/3" : "space/4" });
  const head = frame(s, { name: "Head", layout: phone ? "v" : "h", gap: "space/2", ...(phone ? {} : { main: "spaceBetween", cross: "center" }) });
  const words = frame(head, { name: "Words", layout: "v", gap: "space/1", sizingH: "hug" });
  text(words, "Statement history", "lead/semibold", "color/text", { name: "Heading" });
  text(words, `${HISTORY.length < IN_YEAR.length ? `${HISTORY.length} of ${IN_YEAR.length}` : IN_YEAR.length} statements in ${YEAR}`, "caption/regular", "color/muted");
  const tools = frame(head, { name: "Tools", layout: "h", gap: "space/2", sizingH: "hug" });
  instance(tools, C["Select field"], { Interaction: "Rest", Value: YEAR }, { width: 112 });
  instance(tools, C.Button, { Kind: "Secondary", Interaction: "Rest", Label: picking ? "Cancel" : "Edit statement" }, { width: phone ? 222 : 160, height: 48 });
  if (picking) {
    const guide = frame(s, { name: "Guide", layout: "v", gap: "space/1", pad: ["space/3", "space/3"], radius: "shape/md", sizingH: "fill", fill: "color/surface", stroke: "color/accent" });
    text(guide, "Pick a statement", "small/semibold", "color/text", { fill: true });
    text(guide, "You can fix it, use a new file for it, or delete it.", "caption/regular", "color/muted", { fill: true });
  }
  if (saved) message({ phone }, s, "Success", { title: "Saved", body: `Net invested in this fund is now ${NET}.`, actions: [["Put it back"]] });
  const cols = frame(s, { name: "Columns", layout: "h", gap: "space/4", cross: "min" });
  const halves = phone ? [HISTORY] : [HISTORY.slice(0, HALF), HISTORY.slice(HALF)];
  for (const half of halves) table(cols, half.map(dayMonth));
  if (HISTORY.length < IN_YEAR.length) instance(s, C.Button, { Kind: "Secondary", Interaction: "Rest", Label: `Show all of ${YEAR}` }, { sizingH: "fill", height: 56 });
  instance(s, C["Disclosure row"], { Label: "Month by month" }, full);
  return s;
}

/**
 * The panel that edits one statement: its date and fund, the question, what the answer changes, what can be done to the
 * whole statement, then save. choose: opened where a statement holds every fund, so the fund is picked, and an edited one
 * is marked. step: the fields have stepped aside for the question before deleting, or for a chosen file. first: the very
 * first statement, which asks what had been put in by then ("put in"), or the fund being taken off it ("off"). older: one
 * between the first and the newest, where money can move and a fund that was there before can neither be sold nor taken off.
 */
export function fixPanel(b, phone, { choose = false, step, first, older = false } = {}) {
  const [, worth] = first ? FIRST : HISTORY[older ? 1 : 0], opening = first === "put in";
  if (!choose) text(b, GLOBAL.name, "body/semibold", "color/text", { fill: true });
  if (step === "ask") {
    // on a fund's page the question says that every fund's figures of that day go
    message({ phone }, b, "Warning", { title: choose ? "Delete 15 December 2026?" : "Delete it for all funds?",
      body: `${choose ? "The whole statement goes, with its 3 funds." : "The statement of 15 December 2026 is deleted for all 3 funds, not only this one."} Your figures go back to the statement before it. You can put it back until your next change.`,
      actions: [[choose ? "Yes, delete it" : "Yes, for all funds", { kind: "Accent" }], ["Keep it", { state: "Focus" }]] });
    return;
  }
  if (step === "file") {
    text(b, `Il Mio Patrimonio.xlsx takes the place of the whole statement${choose ? "" : ", for all funds"}. Nothing changes until you have checked it and saved.`, "small/regular", "color/text", { fill: true });
    const answers = frame(b, { name: "Answers", layout: "h", gap: "space/2", sizingH: "fill" });
    instance(answers, C.Button, { Kind: "Accent", Interaction: "Rest", Label: "Check it" }, { sizingH: "fill", height: 48 });
    instance(answers, C.Button, { Kind: "Secondary", Interaction: "Rest", Label: "Back" }, { sizingH: "fill", height: 48 });
    return;
  }
  // a wide window sets the date beside the fund, and what is typed beside what it changes
  const row = (name) => (phone ? b : frame(b, { name, layout: "h", gap: "space/4", sizingH: "fill", cross: "min" }));
  const column = (of, name) => (phone ? b : frame(of, { name, layout: "v", gap: "space/3", sizingH: "fill" }));
  const top = row("Top");
  const day = instance(column(top, "Date"), C["Date field"], { State: "Filled" }, full);
  for (const [name, words] of [["Label", "Statement date"], ["Value", first ? "15/01/2022" : older ? OLDER.split("-").reverse().join("/") : "15/12/2026"]]) fix(day, { name, type: "TEXT" }, { characters: words });
  fix(day, { name: "Note", type: "TEXT" }, { visible: false }); // the panel says nothing under its date
  if (choose) {
    const fund = column(top, "Fund");
    text(fund, "Fund", "small/semibold", "color/text", { fill: true });
    instance(fund, C["Select field"], { Value: `${GLOBAL.name} · changed` }, full);
  }
  const columns = row("Columns");
  const typedIn = column(columns, "Typed"), shows = column(columns, "Result");
  if (older) para(typedIn, "You already had this fund, so it can't be removed. To add or sell a fund, edit your newest statement.");
  if (first && first !== "off") para(typedIn, "To add or sell a fund, edit your newest statement.");
  const amount = (label, typed) => instance(typedIn, C["Amount field"], { Content: "Typed", Interaction: "Rest", Label: label, Amount: typed }, full);
  const choice = (label) => instance(typedIn, C.Button, { Kind: "Secondary", Interaction: "Rest", Label: label }, { height: 48 });
  if (first === "off") {
    const says = frame(typedIn, { name: "What it does", layout: "v", gap: "space/1", sizingH: "fill" });
    text(says, "Taken off this statement only", "body/semibold", "color/text", { fill: true });
    para(says, `The fund starts on 26 January 2022 instead, and the ${FIRST[2]} you had put in by then counts as put in on that date.`);
    choice("Keep it");
  } else amount("Value on this statement", worth.replace("€", ""));
  if (opening) {
    const field = frame(typedIn, { name: "Put in by then", layout: "v", gap: "space/1", sizingH: "fill" });
    instance(field, C["Amount field"], { Content: "Typed", Interaction: "Rest", Label: "Money you had put in by then", Amount: "9˙000,00" }, full);
    text(field, "Less anything you had taken out.", "caption/regular", "color/muted", { fill: true });
    choice("This fund should not be here");
  }
  if (!first) {
    text(typedIn, "Did you buy or sell this fund?", "small/semibold", "color/text", { fill: true });
    para(typedIn, "Switches and payouts count too. A payout goes under Sold.");
    const track = frame(typedIn, { name: "Way", layout: "h", h: 44, sizingH: "hug", gap: "space/0", pad: "space/1", radius: "shape/md", ...well });
    const answers = ["No", "Bought", "Sold", "Both", ...(older ? [] : ["Sold all"])], wide = phone ? 348 : 300; // on a phone it fills the panel
    answers.forEach((label, i) => instance(track, C.Segment, { State: i === (older ? 0 : 1) ? "Selected" : "Idle", Size: "Small", Label: label }, { width: Math.floor(wide / answers.length), sizingV: "fill" }));
    if (!older) {
      amount("You paid", "1˙250,00");
      para(typedIn, "You already had this fund, so it can't be removed.");
    }
  }
  // on a phone the two figures of the result stand side by side
  const out = deepCard(shows, "Outcome", full);
  const figures = phone ? frame(out, { name: "Figures", layout: "h", gap: "space/0", sizingH: "fill", cross: "min" }) : out;
  const gain = frame(stratum(figures, 0, !phone), { name: "Gain", layout: "v", gap: "space/1" });
  const same = first === "off" || older; // nothing to compare with: the fund goes on as it was
  text(gain, older ? "Total gain now" : "Total gain after saving", "small/regular", "color/hero-muted");
  const [gains, invests] = same ? ["+7˙575,81€", NET] : opening ? ["+9˙575,81€", "15˙610,00€"] : ["+6˙325,81€", "18˙860,00€"];
  text(gain, gains, "lead/semibold", "color/on-hero");
  if (!same) text(gain, "was +7˙575,81€", "caption/regular", "color/hero-muted");
  const invested = frame(stratum(figures, 2, !phone, { pad: "space/3" }), { name: "Net invested", layout: "v", gap: "space/1" });
  text(invested, "Net invested", "small/regular", "color/hero-muted");
  text(invested, invests, "lead/semibold", "color/on-hero");
  if (!same) text(invested, `was ${NET}`, "caption/regular", "color/hero-muted");
  const whole = frame(shows, { name: "Whole statement", layout: "h", gap: "space/2", sizingH: "fill" });
  for (const label of ["Use a new file", "Delete statement"]) instance(whole, C.Button, { Kind: "Secondary", Interaction: "Rest", Label: label }, { sizingH: "fill", height: 48 });
  const actions = frame(b, { name: "Actions", layout: "h", gap: "space/2", sizingH: "fill" });
  instance(actions, C.Button, { Kind: "Accent", Interaction: "Rest", Label: "Save" }, { sizingH: "fill" });
  instance(actions, C.Button, { Kind: "Secondary", Interaction: "Rest", Label: "Cancel" }, { sizingH: "fill", height: 48 });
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

// the first statement, then the last day of each month
const MONTHS_OF = D.model.months.slice(0, 9).map((m) => ({ ...m, ...m.funds.find((f) => f.isin === GLOBAL.isin).point, date: m.date }));
const DATES = [[W.dayName(D.model.dates[0]), "Statement"], ...MONTHS_OF.map((m) => [W.dayName(m.date), D.kindOf(m)])];
const VALUES = [[GLOBAL.values[0], GLOBAL.netInvested[0]], ...MONTHS_OF.map((m) => [m.value, m.netInvested])].map((row) => row.map((v) => D.eur(v)));
// A price per share between two statements lies on the straight line between theirs.
const priceOn = (date) => {
  const day = (d) => Date.parse(d + "T00:00:00Z"), next = D.model.dates.findIndex((d) => d >= date), from = next - 1, { prices } = GLOBAL;
  if (D.model.dates[next] === date) return prices[next];
  return prices[from] + ((prices[next] - prices[from]) * (day(date) - day(D.model.dates[from]))) / (day(D.model.dates[next]) - day(D.model.dates[from]));
};
const PRICES = [D.model.dates[0], ...MONTHS_OF.map((m) => m.date)].map((date) => `${priceOn(date).toLocaleString("de-DE", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}€`);

export const para = (p, s) => text(p, s, "small/regular", "color/muted", { fill: true });
// the help and the table's sentence are the ones every line chart has
const details = (intro, columns, legend, values) => (b, phone, inner) => chartDetails(b, phone, { ...W.performance, intro, rows: DATES.map((date, i) => [...date, ...values[i]]) }, columns, legend, inner);

export function popups() {
  const list = [
    ["Fund value: how it's measured", (b) => para(b, "Net invested is cash in minus cash out. Gain % is measured against it."), { tall: false }],
    ["Performance: chart details", details("Fund value against net invested. Each point is the last day of a month. Where that day has no statement, it is an estimate.", ["Fund value", "Net invested"], [["Fund value", "color/accent"], ["Net invested", "color/muted", [5, 3]]], VALUES)],
    ["Value per share: chart details", details("What one share was worth in euros on each saved statement: the fund's value over its shares. It moves only with the market, whatever you paid in or took out. A statement without a number of shares uses the nearest one that has it, as long as no money moved between them; otherwise it leaves a gap. Each point is the last day of a month. Where that day has no statement, it is an estimate.", ["Value per share"], [["Value per share", "color/accent"]], PRICES.map((v) => [v]))],
    [`Edit ${HISTORY[0][0]}`, fixPanel, { tall: false }],
    [`Edit ${HISTORY[0][0]}, deleting it`, (b, phone) => fixPanel(b, phone, { step: "ask" }), { tall: false, heading: `Edit ${HISTORY[0][0]}` }],
    [`Edit ${HISTORY[1][0]}, an older statement`, (b, phone) => fixPanel(b, phone, { older: true }), { tall: false, heading: `Edit ${HISTORY[1][0]}` }],
    [`Edit ${FIRST[0]}, what had been put in`, (b, phone) => fixPanel(b, phone, { first: "put in" }), { tall: false, heading: `Edit ${FIRST[0]}` }],
    [`Edit ${FIRST[0]}, taking the fund off it`, (b, phone) => fixPanel(b, phone, { first: "off" }), { tall: false, heading: `Edit ${FIRST[0]}` }],
  ];
  return list.map(([title, fill, o]) => ({ title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, o) }));
}
