// Market prices, opened (features/account/prices/*). Words are prices-text.ts and key-steps.tsx, word for word. Mock values.
import { add, frame, icon, instance, line, rect, ref, text } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import * as D from "../../system/data.mjs";
import * as P from "./parts.mjs";

/** The made-up line of price-promise.tsx: a statement every sixth day, and what happened between them. */
const DAYS = [30, 34, 25, 12, 28, 45, 40, 38, 48, 33, 44, 29, 34, 38, 52, 41, 26, 55, 62, 66, 57, 72, 90, 76, 84];
function promise(p, w) {
  const f = frame(p, { name: "What it adds", layout: "v", gap: "space/2", pad: "space/4", radius: "shape/md", fill: "well/fill", stroke: "edge/well", depth: "well" });
  const wide = w - 32, k = wide / 480, h = 96 * k, box = frame(f, { name: "Picture", w: wide, h });
  const at = (i) => [(8 + (i * 464) / 24) * k, (88 - (DAYS[i] * 80) / 100) * k];
  const path = (list) => "M" + list.map((i) => at(i).map((n) => n.toFixed(1)).join(",")).join("L"), every = DAYS.map((_, i) => i), known = every.filter((i) => i % 6 === 0);
  const area = line(box, "Area", `${path(every)}L${at(24)[0].toFixed(1)},${h.toFixed(1)}L${at(0)[0].toFixed(1)},${h.toFixed(1)}Z`, "color/accent", 0);
  add("node.set", { ids: [ref(area)], stroke: "none", fill: { $var: "color/accent" }, opacity: 0.1 });
  line(box, "Between two statements", path(known), "color/muted", 1.5 * k, { dashes: [2, 5] });
  line(box, "Every day", path(every), "color/accent", 2.5 * k);
  for (const i of known) { const [x, y] = at(i), r = 4.5 * k; rect(box, { name: "Statement", ellipse: true, x: x - r, y: y - r, w: 2 * r, h: 2 * r, fill: "color/surface", stroke: "color/accent", strokeWidth: 2 * k }); }
  const key = frame(f, { name: "Key", layout: "h", gap: "space/4" });
  const one = (words, mark) => { const g = frame(key, { name: words, layout: "h", gap: "space/2", cross: "center", sizingH: "hug" }); rect(g, { name: "Mark", ...mark }); text(g, words, "caption/regular", "color/muted"); };
  one("Your statements", { ellipse: true, w: 8, h: 8, fill: "color/surface", stroke: "color/accent", strokeWidth: 2 });
  one("Every day between", { w: 16, h: 3, radius: "shape/full", fill: "color/accent" });
}

/** One step: its number, which becomes a tick once it is behind the person. */
function step(p, n, done) {
  const r = frame(p, { name: "Step " + n, layout: "h", gap: "space/3", cross: "min" });
  const coin = frame(r, { name: "Number", w: 28, h: 28, layout: "h", main: "center", cross: "center", radius: "shape/full", ...(done ? { fill: "color/accent" } : { fill: "well/fill", stroke: "edge/well" }) });
  if (done) icon(coin, "check", "size/icon-small", "color/on-accent"); else text(coin, String(n), "small/semibold", "color/text");
  return frame(r, { name: "Body", layout: "v", gap: "space/2" });
}
const two = (p, title, detail, style) => { const g = P.group(p, title); text(g, title, style, "color/text", { fill: true }); P.para(g, detail); return g; };

/** What a person may want to know before deciding (PRICE_FACTS), a hairline above each. */
const FACTS = [
  ["What you get", "Your portfolio at the newest prices, and every trading day on your charts. Days without a published price stay estimated."],
  ["What it costs", "Nothing. A free EODHD key is enough."],
  ["What EODHD sees", "Your key and which funds you hold, never how much."],
  ["Where your key is kept", "In your own Google Drive. Turning prices off removes it."],
];
function facts(p) {
  const list = P.group(p, "Facts", "space/3");
  for (const [about, answer] of FACTS) {
    const f = P.group(list, about, "space/2");
    P.divider(f);
    const g = P.group(f, "Words");
    text(g, about, "small/semibold", "color/muted", { fill: true });
    P.para(g, answer, "color/text");
  }
}

/** Off: what it adds, then the two steps. `brief` in the panel over the chart, where the person has already said yes. `typed` is what stands in the field, `wrong` when it is no key, `busy` while it is tried. */
export function adding(p, phone, { typed, wrong, busy, brief, w = phone ? 324 : 514 } = {}) {
  promise(p, w);
  two(p, "See every day in between", "Real published prices, for free. Your statements never change.", "lead/semibold");
  if (!brief) facts(p);
  const steps = P.group(p, "Steps", "space/4"), first = step(steps, 1, typed && !wrong);
  const get = frame(first, { name: "Get your free key", layout: phone ? "v" : "h", gap: "space/3", ...(phone ? {} : { cross: "center" }) });
  two(get, "Get your free key", "EODHD, a price service, gives you one when you sign up.", "body/semibold");
  instance(get, C.Button, { Kind: "Secondary", Interaction: "Rest", Label: "Open EODHD" }, { ...(phone ? P.full : { width: 132 }), height: 44 });
  const note = wrong && "That does not look like a key. Copy it again from your EODHD account.";
  P.field(step(steps, 2), "Paste it here", typed ?? " ", { error: note || undefined });
  instance(p, C.Button, { Kind: "Accent", Interaction: busy ? "Busy" : typed ? "Rest" : "Disabled", Label: busy ? "Checking your key…" : "Turn on market prices" }, { ...(phone ? P.full : { width: 232 }), height: 48 });
  if (brief) P.para(p, "Your key is kept in your own Google Drive. EODHD sees it and which funds you hold, never how much.");
}

/** The last year, fund by fund: a strip is as long as that fund's prices reach, in the fund's own color. */
function reach(p, phone, w, share) {
  const label = Math.max(96, Math.round(w * 0.32)), room = w - label - 12, box = frame(p, { name: "The last year, fund by fund", layout: "v", gap: "space/0" });
  D.held.forEach((fund, i) => {
    const row = frame(box, { name: fund.name, w, h: 24 }), part = share(fund, i);
    text(row, fund.name, "caption/regular", "color/muted", { x: 0, y: 4 });
    rect(row, { name: "The year", x: label + 12, y: 9, w: room, h: 6, radius: "shape/full", fill: "well/fill", stroke: "edge/well" });
    if (part) rect(row, { name: "Days with a price", x: label + 12, y: 9, w: +(room * part).toFixed(1), h: 6, radius: "shape/full", fill: D.fundColor(fund) });
  });
  const time = frame(box, { name: "Time", w, h: 20 });
  text(time, "Dec 2025", "caption/regular", "color/muted", { x: label + 12, y: 2 });
  text(time, "Today", "caption/regular", "color/muted", { x: w - 36, y: 2 });
}

/** On. `out` is a fund that is left out; `filling` is how many funds have arrived; `more` draws what stands above the foot. */
export function working(p, phone, { out, filling, next, more, w = phone ? 324 : 514 } = {}) {
  const top = frame(p, { name: "Headline", layout: phone ? "v" : "h", gap: "space/1", ...(phone ? {} : { main: "spaceBetween", cross: "max" }) });
  const words = frame(top, { name: "Words", layout: "v", gap: "space/0", ...(phone ? {} : { sizingH: "hug" }) }), all = D.held.length;
  text(words, filling === undefined ? "Prices up to" : "Collecting the last year", "small/regular", "color/muted");
  text(words, filling === undefined ? "24 December 2026" : `${filling} of ${all} funds`, "figure/semibold", "color/text");
  if (filling === undefined) text(top, `${out ? all - 1 : all} of ${all} funds`, "small/semibold", "color/text");
  reach(p, phone, w, (fund, i) => (fund.name === out ? 0 : filling === undefined ? 0.99 : i < filling ? 0.99 : 0));
  more?.(p);
  foot(p, next ?? (filling === undefined ? "FolioDash looks for new prices each day you open it, and again later while one is missing." : "You can keep using FolioDash. If you close it, the rest arrives the next time you open it."), filling !== undefined);
}
export function foot(p, next = "FolioDash looks for new prices each day you open it, and again later while one is missing.", waiting = false) {
  const r = frame(p, { name: "Foot", layout: "h", gap: "space/3", cross: "center" });
  P.para(r, next);
  P.link(frame(r, { name: "Turn off", layout: "h", w: 64, ...(waiting ? { opacity: 0.5 } : {}) }), "Turn off", "Action", 44);
}
