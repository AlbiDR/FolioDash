// One month's report: where the month ended, what changed in it, and its funds on the Portfolio's own Holdings card.
import { fixPanel } from "./fund.mjs";
import { add, ref, frame, text, rect, icon, instance, V } from "../file/lib.mjs";
import { C, deepCard, stratum, deepHead, ledger, well } from "../parts/components.mjs";
import * as D from "../system/data.mjs";
import { sheet, fixes, holdings } from "./sections.mjs";
import { popup } from "./popups.mjs";
import { message } from "./wrong-kit.mjs";
import { dayName } from "./popup-text.mjs";
import { largest, monthName, notice } from "./reports.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const MONTHS = D.model.months, LAST = MONTHS.length - 1;
/** The month the page is drawn with, the one the live capture opens: over, with a month before it and two after. */
const SHOWN = MONTHS.findIndex((m) => m.period.startsWith("2026-10"));
const dated = (m) => `${monthName(m.period)} ${m.period.slice(0, 4)}`, brief = (m) => `${monthName(m.period).slice(0, 3)} ${m.period.slice(0, 4)}`;

/** The months in the section bar: before, read, after. At either end a step says None and stays in its place. */
export function steps(parent, phone, at = SHOWN) {
  const track = frame(phone ? parent : frame(parent, { name: "Months", layout: "h", main: "center" }), { name: "Month steps", layout: "h", h: 40, pad: "space/1", gap: "space/0", radius: "shape/md", ...well, ...(phone ? {} : { w: 384 }) });
  const side = phone ? 106 : 114;
  const step = (Way, month) => instance(track, C["Month step"], { Way, Interaction: month ? "Rest" : "Disabled", Month: month ? brief(month) : "None" }, { width: side });
  step("Earlier", MONTHS[at - 1]);
  instance(track, C.Segment, { State: "Selected", Size: "Tab", Label: dated(MONTHS[at]) }, { sizingH: "fill", sizingV: "fill" });
  step("Later", MONTHS[at + 1]);
}

export function valueCard(parent, wide, { at = SHOWN, hidden = false, box } = {}) {
  const m = MONTHS[at], money = (v) => (v === null ? " " : hidden ? D.hide(v) : D.eur(v, true)), share = (v) => (v === null ? "-" : D.pct(v)), plain = (v) => (hidden ? D.hide() : D.eur(v));
  const c = deepCard(parent, "Month card", box);
  deepHead(stratum(c, 0, wide), wide, "Portfolio value", `${dayName(m.date)} · ${D.kindOf(m)}`, plain(m.value));
  ledger(stratum(c, 1, wide), wide, [["Plain", "Net invested", plain(m.invested)]]);
  const rows = (s, list) => ledger(s, wide, list.map(([kind, label, cents, ratio]) => [kind, label, money(cents), share(ratio)])).forEach((row, i) => {
    list[i].slice(2).forEach((v, n) => {
      if (v === null || v < 0) fix(row, { name: n ? "Percent" : "Amount" }, { fill: V(v === null ? "color/on-hero" : "color/hero-loss") });
    });
    if (wide && list[i][0] === "Change") fix(row, { name: "Amount" }, { width: 88 }); // the name keeps one line, as in the app
  });
  rows(stratum(c, 2, wide), [["Total", "Total gain", m.gain, m.gainPercent]]);
  rows(stratum(c, 3, wide, { pad: "space/1" }), [["Change", "Year to date gain", m.yearToDateGain, m.yearToDatePercent], ["Change", "Year on year gain", m.yearOverYearGain, m.yearOverYearPercent]]);
  const how = frame(stratum(c, 4, wide), { name: "Compared with", layout: "h", main: "spaceBetween", cross: "center", h: wide ? 64 : 56 });
  text(how, "Compared with which days", "small/semibold", "color/on-hero");
  icon(how, "chevron", "size/icon-small", "color/hero-muted");
  return c;
}

/** How far the value moved, then the two things that moved it: the person's own money and the funds. */
export function whatChanged(parent, wide, { at = SHOWN, hidden = false, box } = {}) {
  const m = MONTHS[at], before = MONTHS[at - 1], layout = wide ? "Desktop" : "Phone", quiet = wide ? "small/regular" : "caption/regular";
  const signed = (v) => (hidden ? D.hide(v) : D.eur(v, true)), plain = (v) => (hidden ? D.hide() : D.eur(v));
  const s = sheet(parent, "What changed", { pad: wide ? "space/4" : "space/3", box: { main: "spaceBetween", ...box } });
  const top = frame(s, { name: "Answer", layout: "v", gap: "space/1" });
  text(top, "What changed", "lead/semibold", "color/text", { name: "Heading" });
  text(top, before ? "Change in portfolio value" : "No earlier month to compare with", "small/regular", "color/muted");
  text(top, before ? signed(m.value - before.value) : " ", "figure/semibold", "color/text"); // in the first month both keep their room and say nothing
  const date = before && dayName(before.date);
  text(top, before ? `From ${plain(before.value)} on ${wide ? date : date.replace(/ (\w{3})\w* /, " $1 ")}` : " ", quiet, "color/muted", { fill: true });
  const why = frame(s, { name: "Where it came from", layout: "v", gap: "space/0" });
  text(why, "Where it came from", "caption/regular", "color/muted");
  const cause = (detail, props) => instance(why, C["Cause row"], { Layout: layout, Detail: detail, ...props }, full);
  const rule = () => rect(why, { name: "Divider", fill: "edge/divider", w: 320, h: 1, sizingH: "fill" });
  const tone = (row, v) => { if (v < 0) for (const name of ["Cause amount", "Cause percent"]) fix(row, { name, type: "TEXT" }, { fill: V("color/loss") }); };
  const { paid, received } = D.moneyOf(m);
  if (!before) {
    cause("Words", { Title: "Net invested", Words: "Put in by your first statement", Amount: plain(m.invested) });
    rule();
    const gained = cause("Moves", { Title: "Total gain", Amount: signed(m.gain), Percent: D.pct(m.gainPercent) });
    fixes.push({ of: gained, find: { name: "Move 1" }, props: { Words: "Made before your first statement", Amount: " ", Percent: " " } });
    fix(gained, { name: "Move 2" }, { visible: false });
    tone(gained, m.gain);
  } else {
    const parts = [paid && `${wide ? "You paid" : "Paid"} ${plain(paid)}`, received && `${paid ? (wide ? "you received" : "received") : wide ? "You received" : "Received"} ${plain(received)}`].filter(Boolean);
    cause("Words", { Title: "Net invested", Words: parts.join(", ") || "No money in or out", Amount: signed(m.invested - before.invested) });
    rule();
    const gained = cause("Moves", { Title: at === LAST ? "Month so far" : "Month on month", Amount: signed(m.monthlyGain), Percent: D.pct(m.monthlyGainPercent) });
    tone(gained, m.monthlyGain);
    if (largest(gained, m, { words: wide ? "long" : "short", hidden }) < 2) fix(gained, { name: "Move 2" }, { visible: false }); // its line stays free, so nothing under it moves from month to month
  }
  if (paid || received || !before) {
    const row = instance(s, C["Disclosure row"], { Label: "Activity", Count: dated(m) }, full);
    fix(row, { name: "Count" }, { visible: true });
  } else {
    const row = frame(s, { name: "No activity", layout: "h", h: 48, main: "spaceBetween", cross: "center", pad: ["space/0", "space/3"] });
    for (const words of ["Activity", "None"]) text(row, words, "small/regular", "color/muted");
  }
  return s;
}

/**
 * The funds of the month, on the Holdings card. picking: Edit was pressed, so the card names the month's statement and holds every fund of it, and a press on a
 * card picks its fund for the panel. saved: what stands there after a change. count: how many of the funds are drawn. editable: the month has a statement of its own, in a person's own sheet; the sample has no Edit.
 */
export function funds(parent, { at = SHOWN, pad, width, columns, box, picking = false, saved = false, count, editable = true, sort }) {
  const m = MONTHS[at], order = D.fundsInOrder.map((f) => f.isin), all = D.fundsAt(m).sort((a, b) => order.indexOf(a.isin) - order.indexOf(b.isin));
  const held = all.filter((f) => f.status !== "closed"), closed = all.length - held.length, phone = columns === 1, name = monthName(m.period);
  const moneyIn = (f) => {
    const own = D.model.funds.find((x) => x.isin === f.isin);
    return D.model.dates.reduce((sum, date, i) => (i && date.startsWith(m.period.slice(0, 7)) ? sum + (own.netInvested[i] ?? 0) - (own.netInvested[i - 1] ?? 0) : sum), 0);
  };
  const lines = (f) => { const { monthlyGain: cents, monthlyGainPercent: percent } = m.funds.find((x) => x.isin === f.isin); return { words: at === LAST ? "Month so far" : "Month on month", cents, percent, money: moneyIn(f) }; };
  const shown = sort ? [...held].sort((a, b) => Math.abs(lines(b).cents) - Math.abs(lines(a).cents)) : held, listed = picking ? all : shown;
  holdings(parent, { pad, width, columns, box, picking, held, title: `${phone && editable ? name.slice(0, 3) : name} holdings`, lines, funds: listed.slice(0, count ?? listed.length), sort,
    count: picking ? `Statement of ${+m.date.slice(8)} ${phone ? name.slice(0, 3) : name} ${m.period.slice(0, 4)} · ${held.length} held · ${closed} closed` : `${held.length} held`,
    foot: picking || !closed ? null : [`${closed} closed earlier`, "Down"],
    tools: editable ? (p) => instance(p, C.Button, { Kind: "Secondary", Interaction: "Rest", Label: picking ? "Cancel" : phone ? "Edit" : "Edit statement" }, { width: phone ? 72 : 136, height: 36 }) : undefined,
    notes: (s) => {
      if (picking) {
        const guide = frame(s, { name: "Guide", layout: "v", gap: "space/1", pad: ["space/3", "space/3"], radius: "shape/md", sizingH: "fill", fill: "color/surface", stroke: "color/accent" });
        text(guide, "Pick a fund", "small/semibold", "color/text", { fill: true });
        text(guide, "You can fix it, use a new file for the statement, or delete the statement.", "caption/regular", "color/muted", { fill: true });
      }
      if (saved) message({ phone }, s, "Success", { title: "Saved", body: "15 December 2026 is updated.", actions: [["Put it back"]] });
    } });
}

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"], clip: true });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  notice(body, "Stacked", "report");
  steps(body, true);
  valueCard(body, false, { box: full });
  whatChanged(body, false);
  funds(body, { pad: "space/3", width: 358, columns: 1, editable: false });
  instance(frame(body, { name: "Legal", layout: "h", main: "center" }), C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}
export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"], clip: true });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  notice(main, "Row", "report");
  steps(main, false);
  const hero = frame(main, { name: "Hero", layout: "h", gap: "space/4", cross: "min" }); // the build gives the two one height
  valueCard(hero, true, { box: { sizingH: "fixed", w: 360 } });
  whatChanged(hero, true, { box: { sizingH: "fixed", w: 769 } });
  funds(main, { pad: "space/4", width: 1153, columns: 3, editable: false });
  return f;
}

export function popups() {
  const para = (p, s) => text(p, s, "small/regular", "color/muted", { fill: true });
  const list = [["Compared with which days", (b) => {
    para(b, "Compared with 30 September 2026 (month on month), 31 December 2025 (year to date), 31 October 2025 (year on year).");
    para(b, "The euros say what you gained. The percentage says how your funds did, whatever you paid in or took out, so one can be up while the other is down.");
  }]];
  for (const [what, o] of [["choosing the fund", {}], ["deleting it", { step: "ask" }], ["a new file", { step: "file" }]]) list.push([`Edit 15 December 2026, ${what}`, (b, phone) => fixPanel(b, phone, { choose: true, ...o })]);
  return list.map(([title, fill]) => {
    const o = { tall: false, heading: title.split(",")[0] }; // the panel is titled by its date alone
    return { title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, o) };
  });
}
