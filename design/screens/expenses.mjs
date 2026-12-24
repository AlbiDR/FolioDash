// Work expenses. Wording and figures are the live screen's sample tracker, word for word.
import { V, frame, text, rect, instance } from "../file/lib.mjs";
import { C, shareBar } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";
import { popup } from "./popups.mjs";
import { dateField } from "./signed-in/parts.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const kind = (of, Kind, Label = Kind) => fixes.push({ of, find: { name: "Status" }, props: { Kind, Label } });
const full = { sizingH: "fill" };
const centered = (p, name) => frame(p, { name, layout: "h", main: "center" });
const title = (p, s) => text(p, s, "lead/semibold", "color/text", { name: "Heading" });
const note = (p, s, o = {}) => text(p, s, "caption/regular", "color/muted", { fill: true, ...o });
const whole = (t) => fix(t, undefined, { wrapStyle: "pretty" }); // as the app: no word alone on the last line
const divider = (p) => rect(p, { name: "Divider", fill: "edge/divider", w: 100, h: 1, sizingH: "fill" });
const row = (p, name, o = {}) => frame(p, { name, layout: "h", gap: "space/2", cross: "min", ...o });
const status = (p, kind, label = kind) => instance(p, C.Status, { Kind: kind, Label: label });

const RECORD = [["17 November 2026", "11,80€"], ["16 November 2026", "12,05€"], ["13 November 2026", "0,00€"], ["12 November 2026", "24,55€"],
  ["10 November 2026", "10,90€", true], ["9 November 2026", "13,30€"], ["6 November 2026", "13,55€"], ["4 November 2026", "14,05€"],
  ["3 November 2026", "14,30€"], ["2 November 2026", "14,55€"], ["30 October 2026", "14,80€"], ["29 October 2026", "15,05€"], ["28 October 2026", "15,30€"]];
const WEEK = [["Mon 16", "12,05€", "Recorded"], ["Tue 17", "11,80€", "Recorded"], ["Wed 18", "-", "Not entered"], ["Thu 19", "-", "Future date"], ["Fri 20", "-", "Future date"]];
const CATEGORIES = [["Outbound", "28,80€", "17%", 28.8], ["Lunch", "107,00€", "61%", 107], ["Inbound", "26,40€", "15%", 26.4], ["Dinner", "12,00€", "7%", 12], ["Other", "0,00€", "0%", 0]];
const INTRO = "Record each day's spending and see how the week and year add up.";

function days(parent, list, width, columns) {
  const gap = 8, w = (width - (columns - 1) * gap) / columns;
  const box = frame(parent, { name: "Days", layout: "v", gap: "space/2" });
  for (let i = 0; i < list.length; i += columns) {
    const line = row(box, "Day pair");
    for (const [date, amount, review] of list.slice(i, i + columns)) {
      const d = instance(line, C["Day row"], { Date: date, Amount: amount }, { width: w });
      if (review) {
        kind(d, "Needs review");
        fix(d, { name: "Status" }, { sizingH: "fill" });
        fix(d, { name: "Label", type: "TEXT" }, { characters: "Needs review · 1 daily cost missing", fill: V("color/warning"), sizingH: "fill", textAutoResize: "height" });
      }
    }
  }
}

function entry(parent, width, phone, box) {
  const s = sheet(parent, "Record a day", { pad: phone ? "space/3" : "space/4", box });
  const inner = width - (phone ? 34 : 50);
  const head = row(s, "Head", { main: "spaceBetween" });
  const day = frame(head, { name: "Day", layout: "v", sizingH: "hug", gap: "space/1" });
  text(day, "Record a day", "caption/regular", "color/muted");
  title(day, "Wed 18 November 2026");
  status(head, "Not entered");
  const nav = row(s, "Day picker");
  const step = ["Previous", "Today", "Next"], bw = phone ? (inner - 16) / 3 : 96;
  step.forEach((l) => instance(nav, C.Button, { Kind: "Secondary", Label: l }, { width: bw, height: 48 }));
  fix(dateField(phone ? s : nav, "Jump to date", "18/11/2026"), { name: "Label", type: "TEXT" }, { visible: false }); // the app speaks this label and does not show it
  const amounts = (name, list) => {
    const r = row(s, name);
    list.forEach((l) => instance(r, C["Amount field"], { Label: l }, { width: (inner - (list.length - 1) * 8) / list.length, sizingV: "fixed", height: phone && list.length === 3 ? 76 : 64 }));
  };
  text(s, "Daily essentials", "small/semibold", "color/muted");
  amounts("Essentials", ["Outbound commute", "Lunch", "Inbound commute"]);
  const opt = frame(s, { name: "Optional head", layout: phone ? "v" : "h", gap: "space/1", ...(phone ? {} : { main: "spaceBetween" }) });
  text(opt, "Optional work costs", "small/semibold", "color/muted");
  text(opt, "Either one completes a day, including 0", "caption/regular", "color/muted");
  amounts("Optional", ["Dinner", "Other expenses"]);
  note(s, "Amounts in euros, like 12,50. Enter 0 when nothing was paid; blanks stay blank.");
  divider(s);
  const act = frame(s, { name: "Actions", layout: phone ? "v" : "h", gap: "space/2" });
  const total = frame(act, { name: "Day total", layout: "v", gap: "space/1" });
  text(total, "Recorded so far", "small/semibold", "color/muted");
  const sum = row(total, "Sum", { cross: "baseline", ...(phone ? { main: "spaceBetween" } : {}) });
  text(sum, "-", "title/semibold", "color/text");
  text(sum, "0 of 3 daily costs", "caption/regular", "color/muted");
  instance(act, C.Button, { Kind: "Secondary", Label: "No costs today" }, phone ? { ...full, height: 48 } : { width: 180, height: 48 });
  instance(act, C.Button, { Kind: "Accent", Interaction: "Disabled", Label: "Save partial day" }, phone ? full : { width: 220 });
  // as live: beside a taller week, the spare height goes above and below this line
  note(phone ? s : frame(s, { name: "Save note", layout: "v", sizingV: "fill", main: "center" }), "Nothing is saved until you choose Save.");
}

function week(parent, width, phone, box) {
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
    for (const [d, amount, st] of WEEK) {
      const [weekday, number] = d.split(" ");
      const t = instance(strip, C["Day tile"], { Weekday: weekday, Day: number, Amount: amount }, { width: (inner - 16) / 5 });
      if (st !== "Recorded") fix(t, { name: "Dot" }, { fill: V("color/surface"), stroke: V("color/muted"), strokeWeight: 1.5 });
    }
  } else {
    const list = frame(s, { name: "Days", layout: "v", gap: "space/2" });
    for (const [d, amount, st] of WEEK) {
      const r = instance(list, C["Day row"], { Date: d, Amount: amount }, full);
      if (st !== "Recorded") kind(r, "Not entered", st);
    }
  }
  divider(s);
  const total = row(s, "Week total", { main: "spaceBetween", cross: "baseline" });
  text(total, "Week total", "small/semibold", "color/muted");
  text(total, "23,85€", "title/semibold", "color/text");
  note(s, "Known amounts only. Zero-cost days count.");
  instance(s, C["Attention row"], {}, full);
}

function averages(parent, width, phone, box) {
  const s = sheet(parent, "Your averages", { pad: phone ? "space/3" : "space/4", box });
  const inner = width - (phone ? 34 : 50);
  const head = row(s, "Head", { main: "spaceBetween", cross: "center" });
  title(head, "Your averages");
  status(head, "Note", "Completed periods");
  note(s, "Saved entries only, for 2026. Your draft is not included.");
  const list = [["Average daily", "13,61€", "12 recorded days, zero-cost days included"], ["Average weekly", "56,45€", "1 completed eligible week"], ["Average monthly", "-", "No eligible completed month yet"]];
  const block = frame(s, { name: "Averages", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  for (const [label, value, why] of list) {
    const a = frame(block, { name: label, layout: "v", gap: "space/1", ...(phone ? {} : { sizingH: "fixed", w: (inner - 32) / 3 }) });
    const top = frame(a, { name: "Figure", layout: phone ? "h" : "v", gap: "space/1", ...(phone ? { main: "spaceBetween", cross: "baseline" } : {}) });
    text(top, label, "small/semibold", "color/muted");
    text(top, value, "title/semibold", "color/text");
    whole(note(a, why));
  }
  divider(s);
  const ch = row(s, "Categories head", { main: "spaceBetween", cross: "baseline" });
  text(ch, "Categories", "small/semibold", "color/text");
  text(ch, "174,20€", "caption/regular", "color/muted");
  shareBar(s, "Category bar", CATEGORIES.filter((c) => c[3]).map(([name, , , v]) => [name, "category/" + name.toLowerCase(), v]), inner);
  const keys = frame(s, { name: "Category key", layout: phone ? "v" : "h", gap: "space/2", cross: "min" });
  for (const [name, amount, share] of CATEGORIES) {
    const k = frame(keys, { name, layout: phone ? "h" : "v", gap: "space/2", ...(phone ? {} : { sizingH: "fixed", w: (inner - 32) / 5 }) });
    const who = row(k, "Name", phone ? { sizingH: "fixed", w: 96, cross: "center" } : { cross: "center" });
    rect(who, { name: "Dot", ellipse: true, w: 8, h: 8, fill: "category/" + name.toLowerCase() });
    text(who, name, "caption/regular", "color/muted");
    text(k, amount, "small/semibold", "color/text", phone ? { fill: true, align: "right" } : {});
    text(k, share, "caption/regular", "color/muted", phone ? { w: 48, align: "right" } : {});
  }
  instance(s, C["Disclosure row"], { Label: "How these summaries work" }, full);
}

function record(parent, width, phone, box) {
  const s = sheet(parent, "Your record", { pad: phone ? "space/3" : "space/4", box });
  const inner = width - (phone ? 34 : 50);
  title(s, "Your record");
  const tools = frame(s, { name: "Filters", layout: phone ? "v" : "h", gap: "space/2", ...(phone ? {} : { cross: "max" }) });
  const month = frame(tools, { name: "Month", layout: "v", sizingH: "hug", gap: "space/1" });
  text(month, "Month", "small/semibold", "color/text");
  instance(month, C["Select field"], { Value: "All months in 2026" }, { width: phone ? inner : 280 });
  instance(tools, C.Checkbox, {}, phone ? {} : { height: 48 }); // centered on the 48px select
  days(s, RECORD.slice(0, 6), inner, phone ? 1 : 2);
  instance(s, C["Disclosure row"], { Label: "View all days" }, full);
  note(s, "Showing 6 of 13 recorded days in this view.");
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
  entry(day, 729, false, { sizingH: "fixed", w: 729 });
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

export function popups() {
  const list = [
    ["Your record: 2026", (body, phone, inner) => days(body, RECORD, inner, phone ? 1 : 2), { top: { Phone: "space/2" } }],
    ["How the expense summaries work", (body) => {
      const view = frame(body, { name: "View", layout: "v", sizingH: "hug", gap: "space/1" });
      text(view, "Weekly and monthly view", "small/semibold", "color/text");
      instance(view, C["Select field"], {  Value: "Actual completed periods" });
      SUMMARY.forEach((p) => whole(text(body, p, "small/regular", "color/muted", { fill: true })));
    }, { tall: false }],
  ];
  return list.map(([title, fill, o]) => ({ title, phone: popup(null, "Phone", title, fill, o), desktop: popup(null, "Desktop", title, fill, title.startsWith("Your record") ? { tall: false } : o) }));
}
