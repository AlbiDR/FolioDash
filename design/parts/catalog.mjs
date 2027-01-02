// The Components page: grouped, labeled, and every set drawn as a table (one row per variant, one column per state).
import { text } from "../file/lib.mjs";
import { C } from "./components.mjs";

export const GROUPS = {
  "Actions": ["Button", "Icon button", "Link", "Sort control", "Disclosure row", "Task row", "Attention row"],
  "Choices and fields": ["Segment", "Section tabs", "Range", "Step picker", "Step menu", "Step option", "Theme switch", "Search field", "Expense tabs", "Status tabs", "Day tabs", "Month step", "Gain switch", "Privacy button", "Amount field", "Select field", "Checkbox", "Pick", "Year chip"],
  "Cards": ["Value card", "Stat row", "Fund card", "Notice", "Record card", "Definition", "Total card", "Save panel", "View card", "Day row", "Day tile"],
  "Data": ["Series figure", "Chart dot", "Share bar piece", "Mover row", "Fund legend", "Table row", "Month cell", "Status", "Column head", "Week head", "Activity row", "Entry row", "Import choice", "File field", "Detail row", "Statement row", "Report columns", "Report row", "Largest move", "Cause row", "Step trail", "Fact", "Chart values", "Date pill"],
  "Navigation and frames": ["Top bar", "Popup header", "Tab bar", "Sidebar", "Nav item"],
  "Messages, answers and states": ["Message", "Issue item", "Consent check", "Text field", "Text area", "Date field", "Save progress", "Tooltip", "Status chip", "Status line", "Update chip", "Update button", "Privacy hidden", "Empty note"],
};

export function titles() {
  const listed = Object.values(GROUPS).flat();
  const missing = Object.keys(C).filter((n) => !listed.includes(n));
  if (missing.length) throw new Error("components with no group: " + missing.join(", "));
  return { groups: Object.keys(GROUPS).map((g) => text(null, g, "figure/semibold", "color/text")), names: Object.fromEntries(listed.map((n) => [n, text(null, n, "small/semibold", "color/muted")])) };
}

const PAGE = 1900, GAP = 64, PAD = 24;
export function layoutComponents({ FILE, exec, get, on, id, captions, columns }) {
  const run = (list) => exec(FILE, [on, ...list]);
  const set = (ids, props) => ({ command: "node.set", params: { ids, ...props } });
  // 1. each set as a table
  const all = Object.keys(C), read = () => Object.fromEntries(get(on, all.map((n) => id(C[n]))).map((b, i) => [all[i], b])); // one run for all of them
  const sets = Object.entries(read()).filter(([, b]) => b.type === "COMPONENT_SET");
  const variants = get(on, sets.flatMap(([, b]) => b.children.map((c) => c.id ?? c)));
  const moves = [];
  for (const [name, box] of sets) {
    const kids = variants.splice(0, box.children.length);
    const cols = columns[name];
    const width = Array.from({ length: cols }, (_, c) => Math.max(0, ...kids.filter((_, i) => i % cols === c).map((k) => k.width)));
    const height = Array.from({ length: Math.ceil(kids.length / cols) }, (_, r) => Math.max(...kids.slice(r * cols, (r + 1) * cols).map((k) => k.height)));
    const at = (list, i) => list.slice(0, i).reduce((a, v) => a + v + PAD, PAD);
    moves.push(set([box.id], { width: at(width, cols), height: at(height, height.length) }),
      ...kids.map((k, i) => set([k.id], { x: at(width, i % cols), y: at(height, Math.floor(i / cols)) })),
      ...(name === "Stat row" ? [set([box.id], { fill: { $var: "color/hero" } })] : []));
  }
  run(moves);
  const placed = read();
  // 2. groups down the page, components flowing across
  const places = [];
  let y = 0;
  Object.values(GROUPS).forEach((names, g) => {
    places.push(set([id(captions.groups[g])], { x: 0, y }));
    y += 72;
    let x = 0, tall = 0;
    for (const name of names) {
      const box = placed[name];
      if (x && x + box.width > PAGE) { x = 0; y += tall + GAP; tall = 0; }
      places.push(set([id(captions.names[name])], { x, y }), set([box.id], { x, y: y + 32 }));
      x += Math.max(box.width, 160) + GAP;
      tall = Math.max(tall, box.height + 32);
    }
    y += tall + GAP * 2;
  });
  run(places);
}
