// Reports: the months above a report, a month of the list, the fund that moved most, and the two things that moved the value.
import { add, ref, frame, text, icon, instance } from "../file/lib.mjs";
import { control } from "../system/states.mjs";
import { C, each, single, set, prop, optional, centered, well } from "./kit.mjs";

const LIVE = ["Rest", "Hover", "Pressed", "Focus"]; // a row is a link, and a link is never disabled
/** The three widths a month is drawn at, each as wide as the row with the 8px its tint reaches past the words. */
export const ROW = { Narrow: 340, Middle: 786, "One fund": 786, Wide: 1119 };
/** Room on either side of every figure for the mark of the pair, so a marked pair stands where an unmarked one does. */
const pill = (parent, name, chars, style, color) => {
  const p = frame(parent, { name: "Pill " + name, layout: "h", sizingH: "hug", pad: ["space/0", "space/1"], radius: "shape/sm" });
  return text(p, chars, style, color, { name });
};

export function reportParts() {
  // the months beside the one read, in the section bar's track
  const ways = [];
  set("Month step", each(["Earlier", "Later"]).map(([way, state]) => {
    const f = control(null, "flat", state, { name: `Way=${way}, Interaction=${state}`, w: 113, h: 32, layout: "h", main: "spaceBetween", cross: "center", gap: "space/1", pad: ["space/0", "space/1"], radius: "shape/sm" });
    if (way === "Earlier") icon(f, "chevron-left", "size/icon-small", "color/muted");
    ways.push(text(f, state === "Disabled" ? "None" : way === "Earlier" ? "Nov 2026" : "Jan 2027", "small/regular", "color/muted", { name: "Month", align: "center", fill: true }));
    if (way === "Later") icon(f, "chevron", "size/icon-small", "color/muted");
    return f;
  }));
  prop("Month", ways);

  // the gain a narrow list shows, in its two lengths
  const GAINS = { Short: ["MoM", "YtD", "YoY", "Gain"], Long: ["Month on month", "Year to date", "Year on year", "Total gain"] };
  set("Gain switch", Object.entries(GAINS).map(([words, list]) => {
    const t = frame(null, { name: "Words=" + words, w: words === "Long" ? 786 : 358, h: 40, layout: "h", pad: "space/1", radius: "shape/md", ...well });
    list.forEach((label, i) => instance(t, C.Segment, { State: i === 0 ? "Selected" : "Idle", Size: "Tab", Label: label }, { sizingH: "fill", sizingV: "fill" }));
    return t;
  }), 1);

  // a fund that moved most: informs, so it is quiet, and its sign says gain or loss
  const mw = [], ma = [], mp = [];
  // Ordered: the list is in the order of this line, so it comes forward
  set("Largest move", [["Caption", "caption/regular", "Largest €: Emerging Markets", 324], ["Small", "small/regular", "Largest amount: Emerging Markets", 720]].flatMap(([size, style, words, w]) => ["No", "Yes"].map((ordered) => {
    const color = ordered === "Yes" ? "color/text" : "color/muted";
    const f = frame(null, { name: `Size=${size}, Ordered=${ordered}`, w, layout: "h", gap: "space/1", cross: "baseline" });
    mw.push(text(f, words, style, color, { name: "Words", fill: true }));
    ma.push(text(f, "+197,60€", style, color, { name: "Amount" }));
    mp.push(text(f, "+0,52%", style, color, { name: "Percent" }));
    return f;
  })), 2);
  prop("Words", mw); prop("Amount", ma); prop("Percent", mp);

  // one month of the list, and the way into its report. Running: the month is not over, and a thin line says so
  const L = {}, put = (name, id) => (L[name] ??= []).push(id), seconds = [], both = [];
  const words = (parent, layout) => {
    put("Month", text(parent, "December", "small/semibold", "color/text", { name: "Month", ...(layout === "Wide" ? {} : { w: 80 }) }));
    put("Kind", text(parent, "Statement", "caption/regular", "color/muted", { name: "Kind", ...(layout === "Wide" ? {} : { w: 80 }) }));
  };
  const gain = (parent, style = "small/semibold", name = "Gain") => {
    const pair = frame(parent, { name: name + " pair", layout: "h", sizingH: "hug", gap: "space/0", radius: "shape/sm" });
    put(name, pill(pair, name + " amount", "+641,60€", style, "color/gain")); put(name + " percent", pill(pair, name + " percent", "+0,56%", style, "color/gain"));
  };
  const moves = (parent, o) => {
    const m = frame(parent, { name: "Largest moves", layout: "v", gap: "space/1", ...o });
    instance(m, C["Largest move"], { Size: "Caption" }, { name: "Move 1", sizingH: "fill" });
    seconds.push(instance(m, C["Largest move"], { Size: "Caption", Words: "Largest %: AI and Robotics" }, { name: "Move 2", sizingH: "fill" }));
    both.push(m);
  };
  const value = (parent, style) => put("Value", text(frame(parent, { name: "Value line", layout: "h", sizingH: "hug", pad: ["space/0", "space/1"] }), "115˙461,89€", style, "color/text", { name: "Value" }));
  const row = (layout, running, state) => {
    const f = control(null, "flat", state, { name: `Layout=${layout}, Running=${running}, Interaction=${state}`, w: ROW[layout], layout: "h", gap: layout === "Narrow" ? "space/1" : layout === "Middle" ? "space/2-5" : "space/2", pad: ["space/2-5", "space/2"], cross: layout === "Narrow" ? "center" : "min", radius: "shape/md" });
    if (running === "Yes") add("node.set", { ids: [ref(f)], stroke: { $var: "color/muted" }, strokeWeight: 1.5, strokeAlign: "inside" });
    const arrow = (p) => { const box = frame(p, { name: "Opens", w: 16, h: 40, ...centered }); icon(box, "chevron", "size/icon-small", "color/muted"); };
    const column = (name, w, o = {}) => frame(f, { name, layout: "v", sizingH: "fixed", w, gap: "space/1", ...o });
    const named = (p, s) => put("Gain name", text(p, s, "caption/regular", "color/muted", { name: "Which figure" }));
    if (layout === "Narrow") {
      const body = frame(f, { name: "All but the arrow", layout: "v", gap: "space/1" }), top = frame(body, { name: "Month", layout: "h", gap: "space/1", cross: "center" }), left = frame(top, { name: "Words", layout: "v", gap: "space/1" });
      words(frame(left, { name: "Month and kind", layout: "h", gap: "space/2", cross: "baseline", h: 20 }), layout);
      named(left, "Month on month");
      const right = frame(top, { name: "Figures", layout: "v", sizingH: "hug", gap: "space/1", cross: "max" });
      value(right, "body/semibold"); gain(right);
      moves(body, { pad: ["space/0", "space/1", "space/0", "space/0"] }); // its figures end where the month's do
      arrow(f);
      return f;
    }
    if (layout === "Middle") {
      const left = column("Words", 200);
      words(frame(left, { name: "Month and kind", layout: "h", gap: "space/2", cross: "baseline", h: 20 }), layout);
      named(left, "Month on month");
      moves(f, { sizingH: "fixed", w: 342 });
      const right = column("Figures", 176, { cross: "max" });
      value(right, "body/semibold"); gain(right);
      arrow(f);
      return f;
    }
    const fund = layout === "One fund", w = fund ? 150 : 152; // one fund has no largest moves: its four gains fit from the width of Middle up
    words(column("Words", fund ? 108 : 112), layout);
    const worth = column("Value and total gain", fund ? w : 136, { cross: "max" });
    value(worth, "small/semibold"); gain(worth, "caption/regular", "Total");
    gain(column("Month on month gain", w, { cross: "max" }));
    if (!fund) moves(f, { sizingH: "fixed", w: 335, pad: ["space/0", "space/0", "space/0", "space/3"] });
    gain(column("Year to date gain", w, { cross: "max" }), "small/regular", "Year to date");
    gain(column("Year on year gain", w, { cross: "max" }), "small/regular", "Year on year");
    arrow(f);
    return f;
  };
  set("Report row", Object.keys(ROW).flatMap((layout) => [...LIVE.map((state) => row(layout, "No", state)), row(layout, "Yes", "Rest")]), 5);
  for (const [name, layers] of Object.entries(L)) prop(name, layers);
  optional("Has moves", both, true); optional("Has second move", seconds, true);

  // the heads of the columns wherever there are any, which stay in view while their months scroll past
  const HEADS = {
    Middle: [["Month", 200], ["Largest moves", 342], ["Value and month on month", 176]],
    "One fund": [["Month", 108], ["Value and total gain", 150], ["Month on month gain", 150], ["Year to date gain", 150], ["Year on year gain", 150]],
    Wide: [["Month", 112], ["Value and total gain", 136], ["Month on month gain", 152], ["Largest moves", 335], ["Year to date gain", 152], ["Year on year gain", 152]],
  };
  set("Report columns", Object.entries(HEADS).map(([layout, list]) => {
    const heads = frame(null, { name: "Layout=" + layout, w: ROW[layout], layout: "h", gap: layout === "Middle" ? "space/2-5" : "space/2", pad: ["space/2", "space/2"], cross: "center" });
    for (const [label, w] of list) {
      const left = label === "Month" || label === "Largest moves";
      text(frame(heads, { name: label, layout: "h", sizingH: "fixed", w, pad: ["space/0", left ? "space/0" : "space/1", "space/0", w === 335 ? "space/3" : "space/0"] }), label, "caption/semibold", "color/muted", { name: "Label", align: left ? "left" : "right", fill: true });
    }
    frame(heads, { name: "Arrow's room", w: 16, h: 16 });
    return heads;
  }), 1);

  // what moved the value: the person's own money, then the funds. Both always take the room of two lines under them in the second row
  const ct = [], cd = [], ca = [], cp = [];
  set("Cause row", ["Phone", "Desktop"].flatMap((layout) => ["Words", "Moves"].map((detail) => {
    const wide = layout === "Desktop", funds = detail === "Moves", figure = wide ? "title/semibold" : "body/semibold";
    const f = frame(null, { name: `Layout=${layout}, Detail=${detail}`, w: wide ? 719 : 324, layout: "v", gap: "space/1", pad: [wide ? "space/3" : "space/2-5", "space/0"] });
    const top = frame(f, { name: "Cause", layout: "h", gap: "space/2", cross: "baseline" });
    ct.push(text(top, funds ? "Month so far" : "Net invested", wide ? "body/semibold" : "small/semibold", "color/text", { name: "Title", fill: true }));
    const color = funds ? "color/gain" : "color/text";
    ca.push(text(top, funds ? "+641,60€" : "0,00€", figure, color, { name: "Cause amount" }));
    if (funds) cp.push(text(top, "+0,56%", figure, color, { name: "Cause percent" }));
    if (!funds) { cd.push(text(f, "No money in or out", wide ? "small/regular" : "caption/regular", "color/muted", { name: "Detail", fill: true })); return f; }
    const size = wide ? "Small" : "Caption", list = frame(f, { name: "Largest moves", layout: "v", gap: "space/1", h: wide ? 40 : 36 });
    instance(list, C["Largest move"], { Size: size }, { name: "Move 1", sizingH: "fill" });
    instance(list, C["Largest move"], { Size: size }, { name: "Move 2", sizingH: "fill" });
    return f;
  })), 1);
  prop("Title", ct); prop("Words", cd); prop("Amount", ca); prop("Percent", cp);
}
