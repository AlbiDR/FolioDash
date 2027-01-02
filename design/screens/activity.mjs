// Activity: money in and out of the funds and work expenses, read only. Wording and figures are the live screen's sample, word for word.
import { frame, text, instance, V } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { wholeDay } from "../system/data.mjs";
import { sheet, fixes } from "./sections.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const INTRO = "Money in and out of your funds, and your work expenses.";
const LABEL_NAMES = ["Outbound commute", "Lunch", "Inbound commute", "Dinner", "Other expenses"];
const d = (date, lunch, total, o = {}) => ({ date, total, detail: "3 amounts of 5 recorded", amounts: ["2,40€", lunch, "2,40€", "-", "-"], result: "Complete", ...o });
export const WEEKS = [
  ["Week of Monday 16 November", "2 days", [d("Tuesday 17 November", "7,00€", "11,80€"), d("Monday 16 November", "7,25€", "12,05€")]],
  ["Week of Monday 9 November", "4 days", [d("Friday 13 November", "0,00€", "0,00€", { amounts: ["0,00€", "0,00€", "0,00€", "-", "-"] }),
    d("Thursday 12 November", "7,75€", "24,55€", { detail: "4 amounts of 5 recorded", amounts: ["2,40€", "7,75€", "2,40€", "12,00€", "-"] }),
    d("Tuesday 10 November", "8,50€", "10,90€", { detail: "Missing inbound commute", amounts: ["2,40€", "8,50€", "-", "-", "-"], result: "Incomplete" }),
    d("Monday 9 November", "8,50€", "13,30€")]],
  ["Week of Monday 2 November", "4 days", [d("Friday 6 November", "8,75€", "13,55€"), d("Wednesday 4 November", "9,25€", "14,05€"), d("Tuesday 3 November", "9,50€", "14,30€"), d("Monday 2 November", "9,75€", "14,55€")]],
  ["Week of Monday 26 October", "3 days", [d("Friday 30 October", "10,00€", "14,80€"), d("Thursday 29 October", "10,25€", "15,05€"), d("Wednesday 28 October", "10,50€", "15,30€")]],
];

function filters(parent, width, phone) {
  const s = sheet(parent, "Find activity", { pad: phone ? "space/3" : "space/4" });
  const inner = width - (phone ? 34 : 50);
  const bar = frame(s, { name: "Controls", layout: phone ? "v" : "h", gap: "space/2-5", cross: "min" });
  const field = (label, w) => {
    const f = frame(bar, { name: label, layout: "v", gap: "space/1", ...(phone ? {} : { sizingH: "fixed", w }) });
    text(f, label, "small/semibold", "color/text");
    return [f, phone ? full : { width: w }];
  };
  const rest = inner - 2 * 220 - 296 - 3 * 12;
  let [f, o] = field("Show", 296);
  instance(f, C["Status tabs"], {}, { ...o, height: 48 });
  [f, o] = field("Search", rest);
  instance(f, C["Search field"], { Placeholder: "Funds, dates or amounts" }, o);
  [f, o] = field("Month", 220);
  instance(f, C["Select field"], { Value: "Any month" }, o);
  [f, o] = field("Sort", 220);
  instance(f, C["Select field"], { Value: "Newest first" }, o);
}

const paid = (fund, day, amount, state = "You paid") => ({ fund, day, amount, state });
const spent = (days, amount, state = "Complete") => ({ days, amount, state });
export const MONTHS = [
  ["November 2026", [paid("AI and Robotics", "Sun 1 Nov", "2˙180,00€"), spent("10 days", "129,05€", "1 incomplete")]],
  ["October 2026", [spent("3 days", "45,15€")]],
  ["September 2026", [paid("Global Equity", "Tue 1 Sep", "3˙190,00€"), paid("Emerging Markets", "Tue 1 Sep", "3˙440,00€"), paid("Clean Energy", "Tue 1 Sep", "1˙450,00€"),
    paid("AI and Robotics", "Tue 1 Sep", "2˙260,00€")]],
  ["August 2026", [paid("AI and Robotics", "Sat 8 Aug", "700,00€", "You received"), paid("Gold", "Sat 1 Aug", "730,00€", "You received")]],
];
/** Everything, or only the money of the funds, by month. On a phone the statement's line takes its next length. */
export function entries(parent, phone, box, { funds = false, hidden = false } = {}) {
  const s = sheet(parent, funds ? "Portfolio activity" : "All activity", { pad: phone ? "space/3" : "space/4", gap: "space/0", box });
  const head = frame(s, { name: "Head", layout: "v", gap: "space/1" });
  text(head, funds ? "Portfolio activity" : "All activity", "lead/semibold", "color/text", { name: "Heading" });
  text(head, funds ? "88 fund entries" : "88 fund entries, 13 expense days", "caption/regular", "color/muted");
  for (const [month, rows] of MONTHS) {
    const shown = rows.filter((r) => r.fund || !funds);
    if (!shown.length) continue;
    const w = instance(s, C["Week head"], { Week: month }, full);
    fix(w, { name: "Count" }, { visible: false });
    for (const r of shown) {
      const i = instance(s, C["Entry row"], { Kind: r.fund ? "Portfolio" : "Expenses", Name: r.fund ?? "Work expenses", Detail: r.fund ? (phone ? `Statement ${r.day.slice(4)}` : `Statement of ${wholeDay(r.day)}`) : r.days, Amount: hidden ? MASK : r.amount }, full);
      fixes.push({ of: i, find: { name: "Status" }, props: { Kind: r.fund ? "Note" : r.state === "Complete" ? "Recorded" : "Needs review", Label: r.state } });
    }
  }
}

const MASK = "••••€";
/** The recorded days. `weeks` in the order the sort gives them; `hidden` masks every amount and leaves a dash a dash. */
export function list(parent, width, phone, box, { weeks = WEEKS, hidden = false } = {}) {
  const shown = (amount) => (hidden && amount !== "-" ? MASK : amount);
  const s = sheet(parent, "Work expenses", { pad: phone ? "space/3" : "space/4", gap: "space/0", box });
  const head = frame(s, { name: "Head", layout: "v", gap: "space/1", pad: ["space/0", "space/0", "space/2", "space/0"] });
  text(head, "Work expenses", "lead/semibold", "color/text", { name: "Heading" });
  text(head, "13 expense days", "caption/regular", "color/muted");
  instance(s, C["Day tabs"], {}, { height: 40 });
  if (!phone) instance(s, C["Column head"], {}, full);
  for (const [week, count, rows] of weeks) {
    instance(s, C["Week head"], { Week: week, Count: count }, full);
    for (const r of rows) {
      const props = { Layout: phone ? "Stacked" : "Wide", Result: r.result, Date: r.date, Detail: r.detail, Total: shown(r.total) };
      if (!phone) LABEL_NAMES.forEach((n, i) => (props[n] = shown(r.amounts[i])));
      const i = instance(s, C["Activity row"], props, full);
      if (phone) continue;
      // as live: the five columns already say how many amounts there are, so only a missing one keeps its line
      if (r.result === "Complete") fix(i, { name: "Detail" }, { visible: false });
      fixes.push({ of: i, set: { crossAlign: "center" } });
    }
  }
}

export function phone(x) {
  const f = frame(null, { name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0", gradient: ["page/top", "page/bottom"] });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  const note = instance(body, C.Notice, { Layout: "Stacked" }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: "Sample activity. Continue with Google to see your own activity." });
  text(body, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });
  filters(body, 358, true);
  instance(body, C["View card"], {}, full);
  entries(body, true);
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", gap: "space/4", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"] });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  const note = instance(main, C.Notice, { Layout: "Row" }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: "Sample activity. Continue with Google to see your own activity." });
  text(main, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });
  filters(main, 1153, false);
  const cols = frame(main, { name: "Columns", layout: "h", gap: "space/4", cross: "min" });
  instance(cols, C["View card"], { Layout: "Desktop" }, { width: 360 }); // the deep card sits left, as on every screen
  entries(cols, false, { sizingH: "fixed", w: 769 });
  return f;
}
