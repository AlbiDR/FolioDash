// What appears on a chart while a date is read (presentation/charts/inspection): the values beside the line and the
// date under it. Placed by screens/states/chart-reading.mjs.
import { add, ref, frame, line, text } from "../file/lib.mjs";
import { control } from "../system/states.mjs";
import { set, prop } from "./kit.mjs";

export function readingParts() {
  // the values at the date being read: names on the left, figures on the right. A name without room is shortened, a figure never.
  const ROWS = [["First", "Portfolio value", "95˙281,73€"], ["Second", "Net invested", "83˙498,35€"], ["Third", "Checkpoint value", "82˙220,76€"]];
  const keyLines = [], made = Object.fromEntries(ROWS.flatMap(([n]) => [[n + " label", []], [n + " value", []]]));
  set("Chart values", ["One", "Two", "Three"].map((count, i) => {
    const f = frame(null, { name: "Rows=" + count, w: 200, layout: "v", gap: "space/1", pad: ["space/1", "space/2"], radius: "shape/sm", fill: "color/surface", stroke: "edge/card", depth: "float" });
    for (const [n, label, value] of ROWS.slice(0, i + 1)) {
      const row = frame(f, { name: n, layout: "h", gap: "space/2", cross: "center" });
      keyLines.push(line(row, n + " key", "M0 0 L14 0", "fund/1", 2)); // only where lines are read side by side
      const name = text(row, label, "caption/regular", "color/muted", { name: n + " label", fill: true });
      add("node.set", { ids: [ref(name)], maxLines: 1 });
      made[n + " label"].push(name);
      made[n + " value"].push(text(row, value, "caption/semibold", "color/text", { name: n + " value" }));
    }
    return f;
  }), 3);
  add("node.set", { ids: keyLines.map(ref), visible: false });
  for (const [name, layers] of Object.entries(made)) prop(name, layers);

  // the date being read, on the time axis; the slider's focus shows on it
  const dates = [], kinds = [];
  set("Date pill", ["Rest", "Focus"].map((state) => {
    const f = control(null, "surface", state, { name: "Interaction=" + state, w: 128, layout: "v", gap: "space/0", pad: ["space/1", "space/2"], radius: "shape/sm" });
    dates.push(text(f, "26 Mar 2026", "caption/semibold", "color/text", { name: "Date" }));
    kinds.push(text(f, "March 2026 close", "caption/regular", "color/muted", { name: "Kind" }));
    return f;
  }), 2);
  prop("Date", dates); prop("Kind", kinds);
}
