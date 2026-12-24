// Activity: recorded expense days, read only. Wording and figures are the live screen's sample, word for word.
import { frame, text, instance, V } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import { sheet, fixes } from "./sections.mjs";

const fix = (of, find, set) => fixes.push({ of, find, set });
const full = { sizingH: "fill" };
const INTRO = "Browse every recorded day, with its totals and what is still missing.";
const CATEGORY_NAMES = ["Outbound commute", "Lunch", "Inbound commute", "Dinner", "Other expenses"];
const d = (date, lunch, total, o = {}) => ({ date, total, detail: "3 amounts of 5 recorded", amounts: ["2,40€", lunch, "2,40€", "-", "-"], result: "Complete", ...o });
export const WEEKS = [
  ["Week of Mon 16 Nov", "2 days", [d("Tue 17 Nov", "7,00€", "11,80€"), d("Mon 16 Nov", "7,25€", "12,05€")]],
  ["Week of Mon 9 Nov", "4 days", [d("Fri 13 Nov", "0,00€", "0,00€", { amounts: ["0,00€", "0,00€", "0,00€", "-", "-"] }),
    d("Thu 12 Nov", "7,75€", "24,55€", { detail: "4 amounts of 5 recorded", amounts: ["2,40€", "7,75€", "2,40€", "12,00€", "-"] }),
    d("Tue 10 Nov", "8,50€", "10,90€", { detail: "Missing inbound commute", amounts: ["2,40€", "8,50€", "-", "-", "-"], result: "Partial" }),
    d("Mon 9 Nov", "8,50€", "13,30€")]],
  ["Week of Mon 2 Nov", "4 days", [d("Fri 6 Nov", "8,75€", "13,55€"), d("Wed 4 Nov", "9,25€", "14,05€"), d("Tue 3 Nov", "9,50€", "14,30€"), d("Mon 2 Nov", "9,75€", "14,55€")]],
  ["Week of Mon 26 Oct", "3 days", [d("Fri 30 Oct", "10,00€", "14,80€"), d("Thu 29 Oct", "10,25€", "15,05€"), d("Wed 28 Oct", "10,50€", "15,30€")]],
];

function filters(parent, width, phone) {
  const s = sheet(parent, "Find recorded days", { pad: phone ? "space/3" : "space/4" });
  const inner = width - (phone ? 34 : 50);
  const bar = frame(s, { name: "Controls", layout: phone ? "v" : "h", gap: "space/2-5", cross: "min" });
  const field = (label, w) => {
    const f = frame(bar, { name: label, layout: "v", gap: "space/1", ...(phone ? {} : { sizingH: "fixed", w }) });
    text(f, label, "small/semibold", "color/text");
    return [f, phone ? full : { width: w }];
  };
  const rest = inner - 2 * 220 - 296 - 3 * 12;
  let [f, o] = field("Search", rest);
  instance(f, C["Search field"], { Placeholder: "Dates, categories or amounts" }, o);
  [f, o] = field("Month", 220);
  instance(f, C["Select field"], { Value: "Any month" }, o);
  [f, o] = field("Sort", 220);
  instance(f, C["Select field"], { Value: "Newest first" }, o);
  [f, o] = field("Status", 296);
  instance(f, C["Status tabs"], {}, { ...o, height: 48 });
}

const MASK = "••••€";
/** The recorded days. `weeks` in the order the sort gives them; `hidden` masks every amount and leaves a dash a dash. */
export function list(parent, width, phone, box, { weeks = WEEKS, hidden = false } = {}) {
  const shown = (amount) => (hidden && amount !== "-" ? MASK : amount);
  const s = sheet(parent, "Recorded days", { pad: phone ? "space/3" : "space/4", gap: "space/0", box });
  const head = frame(s, { name: "Head", layout: "v", gap: "space/1", pad: ["space/0", "space/0", "space/2", "space/0"] });
  text(head, "Recorded days", "lead/semibold", "color/text", { name: "Heading" });
  text(head, "13 days shown", "caption/regular", "color/muted");
  if (!phone) instance(s, C["Column head"], {}, full);
  for (const [week, count, rows] of weeks) {
    instance(s, C["Week head"], { Week: week, Count: count }, full);
    for (const r of rows) {
      const props = { Layout: phone ? "Stacked" : "Wide", Result: r.result, Date: r.date, Detail: r.detail, Total: shown(r.total) };
      if (!phone) CATEGORY_NAMES.forEach((n, i) => (props[n] = shown(r.amounts[i])));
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
  fix(note, { name: "Message", type: "TEXT" }, { characters: "Sample expense history. Continue with Google to see your own recorded days." });
  text(body, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });
  filters(body, 358, true);
  instance(body, C["View card"], {}, full);
  list(body, 358, true);
  const legal = frame(body, { name: "Legal", layout: "h", main: "center" });
  instance(legal, C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = frame(null, { name: "Desktop", x, y: 0, w: 1185, layout: "h", gap: "space/4", pad: "space/3", cross: "min", gradient: ["page/top", "page/bottom"] });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  const note = instance(main, C.Notice, { Layout: "Row" }, full);
  fix(note, { name: "Message", type: "TEXT" }, { characters: "Sample expense history. Continue with Google to see your own recorded days." });
  text(main, INTRO, "small/regular", "color/muted", { name: "Intro", fill: true });
  filters(main, 1153, false);
  const cols = frame(main, { name: "Columns", layout: "h", gap: "space/4", cross: "min" });
  instance(cols, C["View card"], { Layout: "Desktop" }, { width: 360 }); // the deep card sits left, as on every screen
  list(cols, 769, false, { sizingH: "fixed", w: 769 });
  return f;
}
