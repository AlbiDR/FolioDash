// What the Expenses page shows only once something is typed, or once there is more than one year. Listed on the Components page by catalog.mjs.
import { add, ref, frame, text, instance } from "../file/lib.mjs";
import { control } from "../system/states.mjs";
import { C, each, set, prop } from "./kit.mjs";

/** The chosen one of a few, as a day or a year: tinted, an accent edge, flat until it is hovered, and the same ring as its neighbors. */
export function chosenControl(state, o) {
  const f = control(null, "flat", state, { ...o, stroke: "color/accent", ...(state === "Focus" ? { depth: "focus", clip: true } : state === "Hover" ? { depth: "float", clip: true } : {}) });
  add("node.set", { ids: [ref(f)], fill: { $var: "column/chosen" }, strokeWeight: 1 });
  return f;
}

export function expenseStateParts() {
  // The running total and the way to save it, in one piece. Phone: it rests 8px above the bottom bar, over the form.
  const labels = [], amounts = [], counts = [], words = [];
  set("Save panel", ["Phone", "Desktop"].map((layout) => {
    const wide = layout === "Desktop";
    const f = frame(null, { name: "Layout=" + layout, w: wide ? 679 : 326, layout: "v", gap: "space/2", pad: "space/3", radius: "shape/md", gradient: ["sheet/top", "sheet/bottom"], stroke: "edge/raised", depth: "float" });
    const line = wide ? frame(f, { name: "Panel row", layout: "h", gap: "space/3" }) : f;
    const day = frame(line, { name: "Day", layout: "v", gap: "space/1" });
    const row = (name, o = {}) => frame(day, { name, layout: "h", gap: "space/2", ...o });
    const count = (p) => counts.push(text(p, "2 of 3 daily costs", "caption/regular", "color/muted", { name: "Count" }));
    const chip = (p) => instance(p, C.Status, { Kind: "Needs review", Label: "1 daily cost needs review" });
    const head = row("Head", wide ? {} : { main: "spaceBetween" });
    labels.push(text(head, "Recorded so far", "small/semibold", "color/muted", { name: "Label" }));
    if (wide) count(head);
    chip(head);
    const total = row("Total", { main: "spaceBetween", cross: "baseline" });
    amounts.push(text(total, "10,90€", "title/semibold", "color/text", { name: "Amount" }));
    if (!wide) count(total);
    const actions = frame(line, { name: "Actions", layout: "h", gap: "space/2", ...(wide ? { sizingH: "hug" } : { wrap: true }) }); // on a phone a label too long for half the row takes a row of its own
    words.push(text(f, "Saving your entry…", "small/regular", "color/muted", { name: "Words", fill: true }));
    add("component.create", { ids: [ref(f)] });
    add("component.makeSlot", { id: ref(actions) });
    return f;
  }), 1, { made: true });
  prop("Label", labels); prop("Amount", amounts); prop("Count", counts); prop("Words", words);

  // one of the years on record; shown only when there are two or more
  const years = [], totals = [];
  set("Year chip", each(["No", "Yes"]).map(([chosen, state]) => {
    const on = chosen === "Yes";
    const look = { name: `Chosen=${chosen}, Interaction=${state}`, h: 40, sizingH: "hug", layout: "h", gap: "space/2", pad: ["space/0", "space/3"], radius: "shape/md" };
    const f = on ? chosenControl(state, look) : control(null, "raised", state, look);
    years.push(text(f, "2026", "small/semibold", "color/text", { name: "Year" }));
    totals.push(text(f, "174,20€", "small/regular", "color/muted", { name: "Total" }));
    return f;
  }));
  prop("Year", years); prop("Total", totals);
}
