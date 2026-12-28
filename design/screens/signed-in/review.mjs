// The statement review and its questions (import-review.tsx, import-statement.tsx, cash-*.tsx). Mock values:
// three demo funds, with a statement dated 17 December 2026 that does not exist in the demo model.
import { add, ref, frame, text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { openHead } from "../import.mjs";
import * as P from "./parts.mjs";

export const FUNDS = [
  { name: "Global Equity", isin: "XSDEMOEQ0008", value: "29.104,20€", net: "19.250,00€", gain: "+9.854,20€" },
  { name: "Euro Bonds", isin: "XSDEMOBD0006", value: "10.231,05€", net: "9.000,00€", gain: "+1.231,05€" },
  { name: "Gold", isin: "XSDEMOGD0001", value: "4.612,75€", net: "4.000,00€", gain: "+612,75€" },
];
export const TOTAL = "43.948,00€";

/** The app's date field; on desktop no wider than a date needs. */
export function day(p, phone, label, value, help) {
  const f = P.dateField(p, label, value, help);
  if (!phone) add("node.set", { ids: [ref(f)], sizingH: "fixed", width: 320 });
}
export function figure(p, total = TOTAL) {
  const f = P.group(p, "Portfolio value figure");
  text(f, "Portfolio value", "small/semibold", "color/muted");
  text(f, total, "figure/semibold", "color/text");
  P.hint(f, "3 funds found");
}
export function found(p, funds = FUNDS, total = TOTAL) {
  openHead(p, "Funds found");
  P.hint(p, "3 funds, each with its market value.");
  const t = frame(p, { name: "Funds found", layout: "v", gap: "space/0" });
  instance(t, C["Table row"], { Kind: "Head", First: "Fund", Second: " ", Third: "Market value" }, P.full);
  for (const f of funds) instance(t, C["Table row"], { Kind: "Noted", First: f.name, Note: f.isin, Second: " ", Third: f.value }, P.full);
  P.disclosure(p, "Categories in the file");
  P.hint(p, `Grand total ${total}; why it can differ from the portfolio value.`);
}

/**
 * One fund's card: the names and value on top, then its one question. ask(foot) draws a question of its own, wrong is the card's one message.
 * fresh on a fund: the last statement did not have it. */
export function fundCard(p, f, { state = "Still held", before = true, amounts, asked, opening, ask, wrong } = {}, phone) {
  const c = frame(p, { name: "Fund question · " + f.name, layout: "v", gap: "space/0", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
  const top = frame(c, { name: "Top", layout: "h", gap: "space/2", main: "spaceBetween", pad: "space/2-5", cross: "min", fill: "color/surface-2", radius: "shape/md" });
  const id = P.group(top, "Identity");
  text(id, f.name, "body/semibold", "color/text", { fill: true });
  P.hint(id, f.isin);
  const worth = frame(top, { name: "Worth", layout: "v", sizingH: "hug", gap: "space/1", cross: "max" });
  text(worth, f.value, "body/semibold", "color/text");
  if (state) text(worth, state, "caption/regular", "color/muted");
  if (!before && !amounts && !opening && !ask && !f.fresh) return;
  const foot = frame(c, { name: "Question", layout: "v", gap: "space/2", pad: "space/2-5" });
  if (before) {
    const net = P.fact(foot, "Net invested before", f.net);
    if (!amounts && !f.fresh && !ask) P.fix(net, { name: "Divider" }, { visible: false }); // nothing follows it
  }
  ask?.(foot, phone);
  if (opening) P.field(foot, "Money you have put in so far (EUR)", opening, { help: undefined });
  if (opening && f.gain) P.fact(foot, "Your gain so far", f.gain);
  if (amounts) {
    const pair = frame(foot, { name: "Money movements", layout: phone ? "v" : "h", gap: "space/2", cross: "min" });
    ["Money added to this fund (EUR)", "Money received from this fund (EUR)"].forEach((l, i) =>
      P.field(pair, l, amounts[i] || "0,00", { muted: !amounts[i], help: amounts[i] ? undefined : "Left empty counts as 0,00." }));
    P.button(foot, phone, "No money moved for this fund", "Secondary", 260);
    if (asked) askShares(foot, phone, Boolean(amounts[0]));
  }
  if (f.fresh) {
    P.field(foot, "Money you put in (EUR)", "0,00", { muted: true, help: "Include money switched in from another fund." });
    P.field(foot, "Short name (optional)", " ");
  }
  if (wrong) text(foot, wrong, "small/regular", "color/loss", { name: "Error", fill: true });
}

/** Typed by hand, once money moved for a fund: its count, and after buying its average cost too (cash-fund-question.tsx). */
function askShares(foot, phone, bought) {
  const pair = frame(foot, { name: "Shares after the movement", layout: phone ? "v" : "h", gap: "space/2", cross: "min" });
  const shares = P.field(pair, "Shares held now", " ");
  const line = frame(shares, { name: "Last statement", layout: "h", cross: "center", gap: "space/3" });
  text(line, "Last statement: 245,318", "caption/regular", "color/muted");
  P.link(line, "Use it", "Action", 18); // one hint line high: the press area reaches past it
  P.hint(shares, "Money moved, so this may have changed. Left empty, this date shows no value per share.");
  if (bought) P.field(pair, "Cost per share now (EUR)", " ", { help: "What one share cost you on average, in euros, after what you added." });
}

export function summary(p, phone, date, rows) {
  const s = P.group(p, "What will be recorded", "space/2");
  P.h(s, `What will be recorded for ${date}`, "body/semibold");
  for (const [f, action, inn, out, net] of rows) {
    P.divider(s);
    text(s, f.name, "small/semibold", "color/text", { fill: true });
    const cells = [["After this update", action], ["Money added", inn], ["Money received", out], ["Net invested", net]];
    if (phone) for (let i = 0; i < 4; i += 2) P.facts(s, false, cells.slice(i, i + 2));
    else P.facts(s, false, cells);
  }
  P.hint(s, "Check the money added and received for each fund, including both sides of any switch. Percentages that depend on when cash moved are estimates.");
}

/** What a first statement comes to, as the hand entry shows it (steps/first-result.tsx). */
function firstResult(p, date, funds, opening, invested, gain, worth) {
  const s = P.group(p, "What will be recorded", "space/2");
  P.h(s, `What will be recorded for ${date}`, "body/semibold");
  const facts = P.group(s, "Facts", "space/0");
  P.fact(facts, "You have put in", invested);
  P.fact(facts, "Your gain so far", gain);
  P.fact(facts, "On " + date, worth);
  const t = frame(s, { name: "Each fund", layout: "v", gap: "space/0" });
  instance(t, C["Table row"], { Kind: "Head", First: "Fund", Second: "Put in", Third: "Worth" }, P.full);
  funds.forEach((f, i) => instance(t, C["Table row"], { Kind: "Row", First: f.name, Second: opening[i] + "€", Third: f.value }, P.full));
}

const RAIL = 336; // room for its longest button, "Keep these answers and continue"
export function rail(p, phone, o) {
  const r = P.sheet(p, "Ready rail", true, { box: phone ? {} : { sizingH: "fixed", w: RAIL } });
  P.h(r, o.head, "body/semibold");
  P.hint(r, o.date);
  if (o.share !== undefined) P.progress(r, o.bar ?? (phone ? 290 : RAIL - 34), o.share); // the rail without its padding and edges
  text(r, o.status, "small/semibold", "color/text", { fill: true });
  const facts = P.group(r, "Facts", "space/0");
  if (!o.gain) P.fact(facts, "Net invested before", o.before);
  const after = P.fact(facts, o.gain ? "You have put in" : "Net invested after", o.after ?? "Pending");
  if (o.gain) P.fact(facts, "Your gain so far", o.gain);
  if (!o.after) P.fix(after, { name: "Value" }, { fill: { $var: "color/muted" } });
  if (o.outlook) P.hint(r, o.outlook);
  if (o.button) instance(r, C.Button, { Kind: "Accent", Label: o.button }, { ...P.full, height: 48 });
  P.hint(r, o.foot);
}

/**
 * mode: "quick" (the one-press routine day), "asking" (nothing answered yet), "answered" (money moved), "opening" (first statement).
 * review: true inside a longer import, where nothing is saved yet.
 */
export function questions(parent, phone, o) {
  const { mode, date = "17 December 2026", since = "15 December 2026", review = false, funds = FUNDS } = o;
  const cols = frame(parent, { name: "Questions", layout: phone ? "v" : "h", gap: phone ? "space/3" : "space/4", cross: "min" });
  const main = P.group(cols, "Questions body", "space/3");
  P.divider(main);
  P.h(main, mode === "opening" ? "How much have you put in?" : "Money in and out", "body/semibold");
  P.para(main, mode === "opening"
    ? `For each fund, enter everything you paid in up to ${date}, minus anything you took out. This is not what the fund is worth: the values are already filled in.${o.found ? " Amounts already there are worked out from the shares and the average cost in the file: correct them if you paid fees." : ""}`
    : `Since ${since}, count money paid in or received. Exclude price changes.`);
  if (mode === "quick") {
    text(main, `Did money go in or out since ${since}?`, "small/semibold", "color/text", { fill: true });
    P.actions(main, phone, [["No money moved, save", "Accent", 220], ["Yes, money went in or out", "Secondary", 240]]);
    P.hint(main, "Same funds as your last statement, so there is nothing else to answer.");
  }
  if (mode === "answered" || mode === "asking") {
    text(main, "Did money go in or out?", "small/semibold", "color/text", { fill: true });
    P.radios(main, phone, ["Yes, money went in or out", "No money moved"], mode === "asking" ? -1 : 0);
    if (mode === "answered") P.hint(main, "To fix an amount you entered wrong before, do not add it here. Replace that statement under Saved statements.");
    (mode === "asking" ? P.disclosure : openHead)(main, "What counts as money in or out");
    P.hint(main, "Extra investments, partial sales, distributions, switches.");
  }
  if (mode === "answered") {
    P.hint(main, "Include extra investments, partial sales, cash distributions and switches. New funds and full sales are reviewed separately below. For a switch, record money received from the old fund and money added to the new one.");
    P.hint(main, "Money added is contributions and money switched into a fund. Money received is the whole amount paid out by sales, withdrawals, cash distributions and switches out, not just the profit. Enter 0 where there was none.");
  }
  const opening = o.openings ?? ["19.250,00", "9.000,00", "4.000,00"], amounts = o.amounts ?? [["500,00", ""], ["", "250,00"], ["", ""]];
  funds.forEach((f, i) => fundCard(main, f, mode === "opening" ? { state: null, before: false, opening: opening[i] } : { state: f.fresh ? "New fund" : "Still held", amounts: mode === "answered" ? amounts[i] : undefined, asked: o.shares && i === 0 }, phone));
  const money = amounts.map((pair) => pair.map((x) => `${x || "0,00"}€`));
  const after = o.after ?? ["19.750,00€", "8.750,00€", "4.000,00€"];
  const first = mode === "opening", asking = mode === "asking";
  if (o.shares) { // what stays as the last statement listed it (kept-shares.tsx)
    openHead(main, "Same shares as last time");
    P.hint(main, "2 funds keep the figures of the last statement.");
    P.fact(main, funds[1].name, "88,42 shares at 98,95€");
    P.fact(main, funds[2].name, "61,3 shares at 65,25€");
  }
  if (mode === "answered") summary(main, phone, date, funds.map((f, i) => [f, "Still held", ...money[i], after[i]]));
  if (first) firstResult(main, date, funds, opening, o.total ?? "32.250,00€", o.gain ?? "+11.698,00€", o.worth ?? TOTAL);
  const answered = asking ? 0 : funds.length;
  rail(cols, phone, {
    head: review ? "Ready to continue?" : "Ready to save?", date,
    share: mode === "quick" ? undefined : answered / funds.length,
    status: mode === "quick" ? "Same funds as your last statement. Nothing else to answer." : asking ? `${answered} of ${funds.length} funds answered.` : "Every fund is answered. Ready to continue.",
    gain: first ? o.gain ?? "+11.698,00€" : undefined,
    before: o.total ?? "32.250,00€",
    after: asking ? undefined : first ? o.total ?? "32.250,00€" : mode === "answered" ? o.totalAfter ?? "32.500,00€" : o.total ?? "32.250,00€",
    button: mode === "quick" ? undefined : review ? "Keep these answers and continue" : "Confirm and record",
    outlook: o.outlook,
    foot: review ? "Nothing is saved until you review the complete history and confirm." : "Saves to your connected Google Sheet.",
  });
}
