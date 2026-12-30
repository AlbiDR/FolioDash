// Activity: the funds alone, the expenses by day in each order, amounts hidden, and a total that is not known. Words are features/activity/activity-view.tsx.
import { frame, instance } from "../../file/lib.mjs";
import { C, floating } from "../../parts/components.mjs";
import { card, words, fix, full } from "../wrong-kit.mjs";
import { WEEKS, entries, list } from "../activity.mjs";

const cents = (r) => Number(r.total.replace(/[^\d]/g, ""));
const oldest = [...WEEKS].reverse().map(([w, n, rows]) => [w, n, [...rows].reverse()]);
// the app sorts the days, then groups them by week in the order the weeks first appear
const largest = WEEKS.map(([w, n, rows]) => [w, n, [...rows].sort((a, b) => cents(b) - cents(a))]).sort((a, b) => cents(b[2][0]) - cents(a[2][0]));

const M = "••••€";
const days = (weeks, hidden) => (p, c) => list(p, c.phone ? 358 : 769, c.phone, full, { weeks, hidden });

const labeled = (s, label, draw) => { const f = frame(s, { name: label, layout: "v", gap: "space/1" }); words(f, label, "small/semibold"); draw(f); };
const choose = (s, label, Value) => labeled(s, label, (f) => instance(f, C["Select field"], { Value }, full));
/** The list is the system's own; this only says what stands in it. */
function open(s, name, options, chosen, off) {
  const menu = frame(s, { name, layout: "v", gap: "space/0", pad: "space/1", ...floating });
  for (const Label of options) instance(menu, C["Step option"], { Chosen: Label === chosen ? "Yes" : "No", Interaction: Label === off ? "Disabled" : "Rest", Label }, full);
}
const SORTS = ["Newest first", "Oldest first", "Largest first"];
const controls = [
  [["Sort, and the month: what the system's lists hold. Largest first is there for Portfolio and for Expenses, not for All", (p, c) => {
    const s = card(c, p, "Find activity");
    choose(s, "Sort", "Oldest first");
    open(s, "Sort choices", SORTS, "Oldest first");
    choose(s, "Month", "November 2026");
    open(s, "Month choices", ["Any month", "November 2026", "October 2026"], "November 2026");
  }], ["Amounts hidden: no order by amount. Read out, not drawn: Largest first needs amounts shown.", (p, c) => {
    const s = card(c, p, "Find activity");
    labeled(s, "Search", (f) => instance(f, C["Search field"], { Placeholder: "Funds or dates" }, full));
    choose(s, "Sort", "Newest first");
    open(s, "Sort choices", SORTS, "Newest first", "Largest first");
  }]],
];
const view = (c, p, View = "Expenses") => instance(p, C["View card"], { Layout: c.phone ? "Phone" : "Desktop", View }, c.phone ? full : { width: 360 });
const totals = [
  [["Portfolio chosen: the funds alone", (p, c) => view(c, p, "Portfolio")], ["Expenses chosen: by category", (p, c) => view(c, p)]],
  [["The total is not fully known: a sum too large to add exactly", (p, c) => view(c, p, "Not fully known")], ["Amounts hidden: the counts stay", (p, c) => {
    const v = view(c, p);
    for (const has of ["174,20", "28,80", "107,00", "26,40", "12,00", "0,00€"]) fix(v, { type: "TEXT", text: has }, { characters: M });
  }]],
];
const funds = (o) => (p, c) => entries(p, c.phone, full, o);
const LISTS = [["Portfolio chosen", funds({ funds: true })], ["All, with amounts hidden", funds({ hidden: true })], ["Expenses chosen, newest first", days(WEEKS)], ["Oldest first", days(oldest)], ["Largest first", days(largest)], ["Amounts hidden: a dash stays a dash", days(WEEKS, true)]];

export const phone = [...controls, ...totals, ...LISTS.map((s) => [s])];
export const desktop = [...controls, ...totals, ...LISTS.map(([caption, draw]) => [[caption, draw, 769]])];
