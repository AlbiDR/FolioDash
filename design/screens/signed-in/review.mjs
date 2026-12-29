// The statement review and its questions (import-review.tsx, import-statement.tsx, cash-*.tsx). Mock values:
// three demo funds, with a statement dated 17 December 2026 that does not exist in the demo model.
import { add, ref, frame, text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { openHead } from "../import.mjs";
import * as P from "./parts.mjs";

export const FUNDS = [
  { name: "Global Equity", isin: "XSDEMOEQ0008", value: "25˙337,62€", net: "17˙610,00€", gain: "+7˙727,62€" },
  { name: "Euro Bonds", isin: "XSDEMOBD0006", value: "13˙447,15€", net: "12˙210,00€", gain: "+1˙237,15€" },
  { name: "Gold", isin: "XSDEMOGD0001", value: "2˙929,88€", net: "1˙930,00€", gain: "+999,88€" },
];
export const TOTAL = "41˙714,65€";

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
export function fundCard(p, f, { state = "Still held", before = true, amounts, opening, ask, wrong } = {}, phone) {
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
  if (opening && f.gain) P.gainFact(foot, "Your gain so far", f.gain);
  if (amounts) {
    const pair = frame(foot, { name: "Money movements", layout: phone ? "v" : "h", gap: "space/2", cross: "min" });
    ["You paid (EUR)", "You received (EUR)"].forEach((l, i) =>
      P.field(pair, l, amounts[i] || "0,00", { muted: !amounts[i], help: amounts[i] ? undefined : "Left empty counts as 0,00." }));
    P.button(foot, phone, "I did not buy or sell this fund", "Secondary", 260);
  }
  if (f.fresh) {
    P.field(foot, "You paid (EUR)", "0,00", { muted: true, help: "Include money switched in from another fund." });
    P.field(foot, "Short name (optional)", " ");
  }
  if (wrong) text(foot, wrong, "small/regular", "color/loss", { name: "Error", fill: true });
}

/** One fund in the step before the save: what it gained or lost, and what was said of it (steps/told-list.tsx). */
export function told(p, name, amount, words, first, tone = "color/gain") {
  if (!first) P.divider(p);
  const box = frame(p, { name: "Told · " + name, layout: "v", gap: "space/1", pad: ["space/2", "space/0"] });
  const line = frame(box, { name: "Name and outcome", layout: "h", main: "spaceBetween", cross: "baseline" });
  text(line, name, "small/semibold", "color/text");
  text(line, amount, "small/semibold", tone);
  P.para(box, words);
}

const RAIL = 336;
export function rail(p, phone, o) {
  const r = P.sheet(p, "Ready rail", true, { box: phone ? {} : { sizingH: "fixed", w: RAIL } });
  P.h(r, o.head, "body/semibold");
  P.hint(r, o.date);
  if (o.share !== undefined) P.progress(r, o.bar ?? (phone ? 290 : RAIL - 34), o.share); // the rail without its padding and edges
  text(r, o.status, "small/semibold", "color/text", { fill: true });
  const facts = P.group(r, "Facts", "space/0");
  if (!o.gain) P.fact(facts, "Net invested before", o.before);
  const after = P.fact(facts, o.gain ? "You have put in" : "Net invested after", o.after ?? "Pending");
  if (o.gain) P.gainFact(facts, "Your gain so far", o.gain);
  if (!o.after) P.fix(after, { name: "Value" }, { fill: { $var: "color/muted" } });
  if (o.button) instance(r, C.Button, { Kind: "Accent", Label: o.button }, { ...P.full, height: 48 });
  P.hint(r, o.foot);
}

/**
 * mode: "quick" (the routine day, answered with one press), "asking" (nothing answered yet), "answered" (money moved), "opening" (first statement).
 */
export function questions(parent, phone, o) {
  const { mode, date = "17 December 2026", since = "15 December 2026", funds = FUNDS } = o;
  const cols = frame(parent, { name: "Questions", layout: phone ? "v" : "h", gap: phone ? "space/3" : "space/4", cross: "min" });
  const main = P.group(cols, "Questions body", "space/3");
  P.divider(main);
  P.h(main, mode === "opening" ? "How much have you put in?" : "Bought and sold", "body/semibold");
  P.para(main, mode === "opening"
    ? o.found
      ? `Worked out up to ${date}, from the shares and the average cost in the file. Correct an amount if you paid fees.`
      : `For each fund, enter everything you paid in up to ${date}, minus anything you took out. What it is worth is already filled in.`
    : "Switches and payouts count too. Price changes do not.");
  if (mode === "quick") {
    text(main, `Did you buy or sell any funds since ${since}?`, "small/semibold", "color/text", { fill: true });
    P.actions(main, phone, [["No", "Accent", 120], ["Yes, I bought or sold", "Secondary", 240]]);
    P.hint(main, "Same funds as your last statement, so there is nothing else to answer.");
  }
  if (mode === "answered" || mode === "asking") {
    text(main, `Did you buy or sell any funds since ${since}?`, "small/semibold", "color/text", { fill: true });
    P.yesNo(main, phone, mode === "asking" ? undefined : "Yes");
    if (mode === "answered") P.hint(main, "To fix a figure you entered wrong before, do not add it here. Press \"Edit\" under Saved statements.");
    (mode === "asking" ? P.disclosure : openHead)(main, "What counts as buying or selling");
    P.hint(main, "Extra investments, partial sales, distributions, switches.");
  }
  if (mode === "answered") {
    P.hint(main, "Include extra investments, partial sales, cash distributions and switches. New funds and full sales are reviewed separately below. For a switch, enter what you received from the old fund and what you paid into the new one.");
    P.hint(main, "You paid is what a purchase cost you, and money switched into a fund. You received is the whole amount paid out by sales, withdrawals, cash distributions and switches out, not just the profit. Enter 0 where there was none.");
  }
  const opening = o.openings ?? ["17˙610,00", "12˙210,00", "1˙930,00"], amounts = o.amounts ?? [["500,00", ""], ["", "250,00"], ["", ""]];
  funds.forEach((f, i) => fundCard(main, f, mode === "opening" ? { state: null, before: false, opening: opening[i] } : { state: f.fresh ? "New fund" : "Still held", amounts: mode === "answered" ? amounts[i] : undefined, asked: o.shares && i === 0 }, phone));
  const first = mode === "opening", asking = mode === "asking";
  if (o.shares) { // what stays as the last statement listed it (kept-shares.tsx)
    openHead(main, "Same shares as last time");
    P.hint(main, "2 funds keep the figures of the last statement.");
    P.fact(main, funds[1].name, "344,221 shares at 39,14€");
    P.fact(main, funds[2].name, "60,012 shares at 48,44€");
  }
  const answered = asking ? 0 : funds.length;
  rail(cols, phone, {
    head: "Ready to continue?", date,
    share: mode === "quick" ? undefined : answered / funds.length,
    status: mode === "quick" ? "Same funds as your last statement. Nothing else to answer." : asking ? `${answered} of ${funds.length} funds answered.` : "Every fund is answered.",
    gain: first ? o.gain ?? "+9˙964,65€" : undefined,
    before: o.total ?? "31˙750,00€",
    after: asking ? undefined : first ? o.total ?? "31˙750,00€" : mode === "answered" ? o.totalAfter ?? "32˙000,00€" : o.total ?? "31˙750,00€",
    button: mode === "quick" ? undefined : "Continue",
    foot: "Nothing is saved yet. You see what it comes to first.",
  });
}
