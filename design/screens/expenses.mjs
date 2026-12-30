// Work expenses. Wording and figures are the live screen's sample tracker, word for word.
import { add, ref, run, V, frame, text, rect, instance } from "../file/lib.mjs";
import { C, shareBar } from "../parts/components.mjs";
import { wholeDay } from "../system/data.mjs";
import { sheet, fixes } from "./sections.mjs";
import { popup } from "./popups.mjs";
import { dateField, track } from "./signed-in/parts.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const kind = (of, Kind, Label = Kind) => fixes.push({ of, find: { name: "Status" }, props: { Kind, Label } });
const full = { sizingH: "fill" };
export const centered = (p, name) => frame(p, { name, layout: "h", main: "center" });
const title = (p, s) => text(p, s, "lead/semibold", "color/text", { name: "Heading" });
const note = (p, s, o = {}) => text(p, s, "caption/regular", "color/muted", { fill: true, ...o });
const whole = (t) => fix(t, undefined, { wrapStyle: "pretty" }); // as the app: no word alone on the last line
const divider = (p) => rect(p, { name: "Divider", fill: "edge/divider", w: 100, h: 1, sizingH: "fill" });
const row = (p, name, o = {}) => frame(p, { name, layout: "h", gap: "space/2", cross: "min", ...o });
const SAYS = { Recorded: "Complete", "Needs review": "Incomplete" }; // what a day's mark says, unless its place says more
const status = (p, kind, label = SAYS[kind] ?? kind) => instance(p, C.Status, { Kind: kind, Label: label });

export const RECORD = [["17 November 2026", "11,80€"], ["16 November 2026", "12,05€"], ["13 November 2026", "0,00€"], ["12 November 2026", "24,55€"],
  ["10 November 2026", "10,90€", true], ["9 November 2026", "13,30€"], ["6 November 2026", "13,55€"], ["4 November 2026", "14,05€"],
  ["3 November 2026", "14,30€"], ["2 November 2026", "14,55€"], ["30 October 2026", "14,80€"], ["29 October 2026", "15,05€"], ["28 October 2026", "15,30€"]];
const WEEK = [["Mon 16", "12,05€", "Recorded"], ["Tue 17", "11,80€", "Recorded"], ["Wed 18", "-", "Not entered"], ["Thu 19", "-", "Future date"], ["Fri 20", "-", "Future date"]];
const CATEGORIES = [["Outbound", "28,80€", "17%", 28.8], ["Lunch", "107,00€", "61%", 107], ["Inbound", "26,40€", "15%", 26.4], ["Dinner", "12,00€", "7%", 12], ["Other", "0,00€", "0%", 0]];
export const INTRO = "Record each day's spending and see how the week and year add up.";

export const MASK = "••••€"; // an amount while amounts are hidden

export function days(parent, list, width, columns) {
  const gap = 8, w = (width - (columns - 1) * gap) / columns;
  const box = frame(parent, { name: "Days", layout: "v", gap: "space/2" });
  for (let i = 0; i < list.length; i += columns) {
    const line = row(box, "Day pair");
    for (const [date, amount, review] of list.slice(i, i + columns)) {
      const d = instance(line, C["Day row"], { Date: date, Amount: amount }, { width: w });
      if (review) {
        kind(d, "Needs review");
        fix(d, { name: "Status" }, { sizingH: "fill" });
        fix(d, { name: "Label", type: "TEXT" }, { characters: "1 daily cost missing", fill: V("color/warning"), sizingH: "fill", textAutoResize: "height" });
      }
    }
  }
}

/**
 * The running total and its save. p: label, amount, count, chip [kind, label], none (the quiet button's words),
 * save [label, state, kind], words. Everything the day form can say about itself is one of these.
 */
export function savePanel(parent, wide, width, p = {}) {
  const { label = "Recorded so far", amount = "-", count = "0 of 3 daily costs", chip, none = "No costs today", noneState = "Rest", save = ["Save incomplete day", "Disabled"], words } = p;
  const i = instance(parent, C["Save panel"], { Layout: wide ? "Desktop" : "Phone", Label: label, Amount: amount, Count: count, Words: words ?? " " }, full);
  if (chip) kind(i, ...chip); else fix(i, { name: "Status" }, { visible: false });
  if (words === undefined) fix(i, { name: "Words", type: "TEXT" }, { visible: false });
  const button = (Kind, Interaction, Label, w) => {
    const b = run("instance.slotInsert", { id: ref(i), slot: "Actions", component: ref(C.Button) });
    add("instance.setProperties", { ids: [ref(b)], properties: { Kind, Interaction, Label } });
    add("node.set", { ids: [ref(b)], width: w, sizingV: "fixed", height: 48 });
  };
  const inner = width - 34, half = (inner - 8) / 2, alone = !none || half < 160 || save[0].length > 19; // the two share the row equally, and on a phone, or under a longer label, each takes a row
  if (none) button("Secondary", noneState, none, wide ? 196 : alone ? inner : half);
  button("Accent", save[1] ?? "Rest", save[0], wide ? (none ? 196 : 232) : alone ? inner : half);
  return i;
}

/**
 * The day form. o: day, iso, tag [kind, label], values (five: undefined, a typed amount, "hidden", or { wrong } text),
 * off (fields locked), busy, form (false when the day cannot be recorded), note(s) in place of the form, panel (savePanel's p,
 * or null when it is drawn elsewhere), after(s) between the panel and the last line, foot (the last line, null for none), more(s) under it.
 * level: the card stands beside a taller one and takes its height.
 */
export function entry(parent, width, phone, box, o = {}) {
  const { day: date = "Wed 18 November 2026", iso = "2026-11-18", tag = ["Not entered"], values = [], off, busy, form = true, panel = {}, foot = "Nothing is saved until you choose Save." } = o;
  const s = sheet(parent, "Record a day", { pad: phone ? "space/3" : "space/4", box });
  const inner = width - (phone ? 34 : 50);
  const head = phone ? frame(s, { name: "Head", layout: "v", gap: "space/1" }) : row(s, "Head", { main: "spaceBetween" });
  const day = phone ? row(head, "Day", { main: "spaceBetween" }) : frame(head, { name: "Day", layout: "v", sizingH: "hug", gap: "space/1" });
  text(day, "Record a day", "caption/regular", "color/muted");
  title(phone ? head : day, wholeDay(date)); // on a phone the longest state is too wide to stand beside the date
  status(phone ? day : head, ...tag);
  const nav = row(s, "Day picker"), locked = busy ? { Interaction: "Disabled" } : {};
  const step = ["Previous", "Today", "Next"], bw = phone ? (inner - 16) / 3 : 96;
  step.forEach((l) => instance(nav, C.Button, { Kind: "Secondary", Label: l, ...locked }, { width: bw, height: 48 }));
  fix(dateField(phone ? s : nav, "Jump to date", iso.split("-").reverse().join("/"), undefined, busy ? "Disabled" : "Filled"), { name: "Label", type: "TEXT" }, { visible: false }); // the app speaks this label and does not show it
  o.note?.(s, inner);
  if (!form) return s;
  const amounts = (name, list, from) => {
    const r = row(s, name), tall = 64;
    list.forEach((l, i) => {
      const v = values[from + i], wrong = v?.wrong, w = (inner - (list.length - 1) * 8) / list.length;
      const content = v === undefined ? "Empty" : v === "hidden" ? "Hidden" : "Typed";
      const field = instance(r, C["Amount field"], { Content: content, Interaction: wrong ? "Invalid" : off || busy ? "Disabled" : "Rest", Label: l, ...(content === "Typed" ? { Amount: wrong ?? v } : {}) },
        wrong ? { width: w } : { width: w, sizingV: "fixed", height: tall });
      if (wrong) fix(field, { name: "Resting height" }, { height: tall - 16 });
    });
  };
  text(s, "Daily essentials", "small/semibold", "color/muted");
  amounts("Essentials", phone ? ["Outbound", "Lunch", "Inbound"] : ["Outbound commute", "Lunch", "Inbound commute"], 0); // the longest names that fit (LengthStages)
  const opt = frame(s, { name: "Optional head", layout: phone ? "v" : "h", gap: "space/1", ...(phone ? {} : { main: "spaceBetween" }) });
  text(opt, "Optional work costs", "small/semibold", "color/muted");
  text(opt, "Either one completes a day, including 0", "caption/regular", "color/muted");
  amounts("Optional", ["Dinner", "Other expenses"], 3);
  note(s, "Amounts in euros, like 12,50. Enter 0 when nothing was paid; blanks stay blank.");
  if (panel) savePanel(s, !phone, inner, panel);
  o.after?.(s, inner);
  // as live: beside a taller week, the spare height goes above and below this line
  if (foot) note(o.level && !phone ? frame(s, { name: "Save note", layout: "v", sizingV: "fill", main: "center" }) : s, foot);
  o.more?.(s, inner);
  return s;
}

/** o: list, open (the day in the editor), total, foot, attention (null for none). */
export function week(parent, width, phone, box, o = {}) {
  const { list: shown = WEEK, open = "Wed 18", total: sum = "23,85€", foot = "Known amounts only. Zero-cost days count.", attention = "Needs attention: 1 day" } = o;
  const TONE = { Recorded: "Recorded", "Needs review": "Needs review", "Conflicting versions": "Needs review", "Not checked": "Not checked" };
  const s = sheet(parent, "Your week", { pad: phone ? "space/3" : "space/4", box });
  const inner = width - (phone ? 34 : 50);
  const head = row(s, "Head");
  const words = frame(head, { name: "Words", layout: "v", gap: "space/1" });
  title(words, "Your week");
  fix(note(words, "16 November 2026 to 20 November 2026"), undefined, { wrapStyle: "balance" }); // breaks between the dates, not inside one
  instance(head, C["Icon button"], { Icon: "chevron-left" });
  instance(head, C["Icon button"], { Icon: "chevron" });
  if (phone) {
    const strip = row(s, "Days", { gap: "space/1" });
    for (const [d, amount, st] of shown) {
      const [weekday, number] = d.split(" ");
      instance(strip, C["Day tile"], { Open: d === open ? "Yes" : "No", Status: TONE[st] ?? "Not entered", Weekday: weekday, Day: number, Amount: amount }, { width: (inner - 16) / 5 });
    }
  } else {
    const list = frame(s, { name: "Days", layout: "v", gap: "space/2" });
    for (const [d, amount, st] of shown) {
      const r = instance(list, C["Day row"], { Open: d === open ? "Yes" : "No", Date: `${wholeDay(d)} November`, Amount: amount }, full);
      if (st !== "Recorded") kind(r, st === "Not checked" ? "Note" : TONE[st] ?? "Not entered", st);
    }
  }
  divider(s);
  const total = row(s, "Week total", { main: "spaceBetween", cross: "baseline" });
  text(total, "Week total", "small/semibold", "color/muted");
  text(total, sum, "title/semibold", "color/text");
  note(s, foot);
  if (attention) instance(s, C["Attention row"], { Label: attention }, full);
  return s;
}

const AVERAGES = [["Daily average", "13,61€", "12 complete days, zero-cost days included"], ["Weekly average", "56,45€", "1 completed eligible week"], ["Monthly average", "-", "No eligible completed month yet"]];
/** o: tag, list, look: "hidden" (masked, one plain bar, no shares) or "conflict" (nothing can be added up). */
export function averages(parent, width, phone, box, o = {}) {
  const { tag = "Completed periods", list = AVERAGES, look } = o, shut = look === "hidden" ? MASK : look === "conflict" ? "-" : null;
  const s = sheet(parent, "Your averages", { pad: phone ? "space/3" : "space/4", box });
  const inner = width - (phone ? 34 : 50);
  const head = row(s, "Head", { main: "spaceBetween", cross: "center" });
  title(head, "Your averages");
  status(head, "Note", tag);
  note(s, "Saved entries only, for 2026. Your draft is not included.");
  const block = frame(s, { name: "Averages", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  for (const [label, value, why] of list) {
    const a = frame(block, { name: label, layout: "v", gap: "space/1", ...(phone ? {} : { sizingH: "fixed", w: (inner - 32) / 3 }) });
    const top = frame(a, { name: "Figure", layout: phone ? "h" : "v", gap: "space/1", ...(phone ? { main: "spaceBetween", cross: "baseline" } : {}) });
    text(top, label, "small/semibold", "color/muted");
    text(top, value === "-" ? "-" : shut ?? value, "title/semibold", "color/text");
    whole(note(a, look === "conflict" ? "Resolve conflicting days to calculate this summary" : why));
  }
  divider(s);
  const ch = row(s, "Categories head", { main: "spaceBetween", cross: "baseline" });
  text(ch, "Categories", "small/semibold", "color/text");
  text(ch, shut ?? "174,20€", "caption/regular", "color/muted");
  if (look === "hidden") add("node.set", { ids: [ref(shareBar(s, "Category bar", [["Hidden", "color/muted", 1]], inner))], opacity: 0.5 }); // one plain piece, so no share shows; paler than the grays of Dinner and Other
  else if (!look) shareBar(s, "Category bar", CATEGORIES.filter((c) => c[3]).map(([name, , , v]) => [name, "category/" + name.toLowerCase(), v]), inner);
  const keys = frame(s, { name: "Category key", layout: phone ? "v" : "h", gap: "space/2", cross: "min" });
  for (const [name, amount, share] of CATEGORIES) {
    const k = frame(keys, { name, layout: phone ? "h" : "v", gap: "space/2", ...(phone ? {} : { sizingH: "fixed", w: (inner - 32) / 5 }) });
    const who = row(k, "Name", phone ? { sizingH: "fixed", w: 128, cross: "center" } : { cross: "center" });
    rect(who, { name: "Dot", ellipse: true, w: 8, h: 8, fill: "category/" + name.toLowerCase() });
    text(who, phone && name.endsWith("bound") ? `${name} commute` : name, "caption/regular", "color/muted"); // five side by side have room for the short names
    text(k, shut ?? amount, "small/semibold", "color/text", phone ? { fill: true, align: "right" } : {});
    if (!shut) text(k, share, "caption/regular", "color/muted", phone ? { w: 48, align: "right" } : {});
  }
  instance(s, C["Disclosure row"], { Label: "How these summaries work" }, full);
}

/** o: conflicts(s) above the days, list, total (how many days the view has). */
export function record(parent, width, phone, box, o = {}) {
  const s = sheet(parent, "Your record", { pad: phone ? "space/3" : "space/4", box });
  const inner = width - (phone ? 34 : 50);
  title(s, "Your record");
  const tools = frame(s, { name: "Filters", layout: phone ? "v" : "h", gap: phone ? "space/2" : "space/4", ...(phone ? {} : { cross: "max" }) });
  const month = frame(tools, { name: "Month", layout: "v", sizingH: "hug", gap: "space/1" });
  text(month, "Month", "small/semibold", "color/text");
  instance(month, C["Select field"], { Value: "All months in 2026" }, { width: phone ? inner : 280 });
  const which = phone ? tools : frame(tools, { name: "Days shown", layout: "h", w: 264, h: 48, cross: "center" }); // on the middle of the 48px select
  track(which, ["All days", "Needs attention"], 0);
  o.conflicts?.(s, inner);
  days(s, (o.list ?? RECORD).slice(0, 6), inner, phone ? 1 : 2);
  instance(s, C["Disclosure row"], { Label: "View all days" }, full);
  note(s, `Showing 6 of ${o.total ?? 13} recorded days in this view.`);
}

function top(parent, layout) {
  instance(parent, C.Notice, { Layout: layout }, full);
}
function noticeWords(of) { fix(of, { name: "Message", type: "TEXT" }, { characters: "Sample expense tracker. Continue with Google to start your own." }); }

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"] });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  noticeWords(instance(body, C.Notice, { Layout: "Stacked" }, full));
  text(body, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });
  entry(body, 358, true);
  week(body, 358, true);
  instance(body, C["Expense tabs"], {}, full);
  title(body, "Year 2026");
  instance(body, C["Total card"], {}, full);
  averages(body, 358, true);
  record(body, 358, true);
  instance(centered(body, "Legal"), C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", gap: "space/4", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"] });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  noticeWords(instance(main, C.Notice, { Layout: "Row" }, full));
  text(main, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });
  const day = frame(main, { name: "Hero", layout: "h", gap: "space/4", cross: "min" });
  entry(day, 729, false, { sizingH: "fixed", w: 729 }, { level: true });
  week(day, 400, false, { sizingH: "fixed", w: 400 });
  instance(centered(main, "Tabs"), C["Expense tabs"]);
  title(main, "Year 2026");
  const year = frame(main, { name: "Trends", layout: "h", gap: "space/4", cross: "min" });
  instance(year, C["Total card"], { Layout: "Desktop" }, { width: 360 });
  averages(year, 769, false, { sizingH: "fixed", w: 769 });
  record(main, 1153, false);
  return f;
}

const SUMMARY = ["Daily averages use complete days: either dinner or other expenses is entered, or both commutes and lunch are recorded. Explicit zeroes count. Optional costs can complete a day on their own; other blanks stay blank. All entered costs are included. A blank past weekday inside your tracked history means no onsite work. Incomplete routine entries without optional costs stay visible for review and do not count in averages.",
  "Weekly and monthly averages use completed periods with recorded days, wholly inside the year's tracked history. Periods containing an incomplete entry are excluded.",
  "The yearly total includes every known amount; the projection uses complete days only. Future entries are excluded. All figures use exact cents and rounded displayed averages.",
  "Tracked history begins 28 October 2026. Earlier dates have no coverage."];

const TYPICAL = "Typical weeks use five times your daily average. Typical months use the year's weekday count divided by twelve. These are estimates, not averages of actual completed periods.";
export const SUMMARY_TITLE = "How the expense summaries work";
/** The whole panel: the choice, then what it means. Only its second paragraph depends on the choice. */
export function summaryWords(body, typical) {
  const view = frame(body, { name: "View", layout: "v", sizingH: typical ? "fill" : "hug", gap: "space/1" });
  text(view, "Weekly and monthly view", "small/semibold", "color/text");
  instance(view, C["Select field"], { Value: typical ? "Estimated typical periods" : "Actual completed periods" }, typical ? full : {});
  SUMMARY.forEach((p, i) => whole(text(body, typical && i === 1 ? TYPICAL : p, "small/regular", "color/muted", { fill: true })));
}

export function popups() {
  const list = [
    ["Your record: 2026", (body, phone, inner) => days(body, RECORD, inner, phone ? 1 : 2), { top: { Phone: "space/2" } }],
    [SUMMARY_TITLE, (body) => summaryWords(body), { tall: false }],
  ];
  return list.map(([title, fill, o]) => ({ title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, title.startsWith("Your record") ? { tall: false } : o) }));
}
