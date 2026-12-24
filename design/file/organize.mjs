// The file's shape: page groups, named sections, the linked Index, the guides, and the index other tools read.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { run as create, frame, text, add, ref } from "./lib.mjs";
import { GROUPS } from "../parts/catalog.mjs";
import { card } from "../parts/kit.mjs";
import { screens } from "./inventory.mjs";
import { components, icons, marks, everyControl } from "../map/mapping.mjs";

const FRAMES = ["Sidebar", "Navbar", "Header"];
export const pageGroups = (boards) => ({ "Read first": ["Start here", "Index", "Guides"], System: ["Foundations", "Icons", "Components", "States"], Frame: FRAMES,
  Screens: screens.map((s) => s.page).filter((p) => !FRAMES.includes(p)), Situations: boards.map((b) => b.name) });
const ABOUT = { "Start here": "What this file is, and every page", Index: "Every component, with its counterpart in the app", Guides: "How to use the file, the design language, the rules",
  Foundations: "Color, type, space, radius and depth", Icons: "Every icon and mark, drawn once", Components: "Every reusable part", States: "The main controls in every state", Sidebar: "Desktop navigation", Navbar: "Phone navigation", Header: "The bar over every screen" };

const sheet = (name, w, x = 0) => frame(null, { name, x, y: 0, w, layout: "v", gap: "space/3", pad: "space/4", ...card });
const uses = []; // [text layer, component]: filled in once the file is built
const links = []; // [text layer, "page:Name" | reference]
const linked = (parent, words, to, o) => { const t = text(parent, words, "small/semibold", "color/accent", { name: "Link: " + words, ...o }); links.push([t, to]); return t; };

export function contents(parent, boards) {
  for (const [group, pages] of Object.entries(pageGroups(boards))) {
    text(parent, group, "lead/semibold", "color/text", { name: "Group: " + group });
    for (const page of pages) {
      const sc = screens.find((s) => s.page === page), row = frame(parent, { name: "Row: " + page, layout: "h", gap: "space/3" });
      linked(row, page, "page:" + page, { w: 200 });
      text(row, ABOUT[page] ?? sc?.drawn ?? "Phone and desktop", "small/regular", "color/muted", { fill: true });
    }
  }
}

const short = (s, n) => (s.length > n ? s.slice(0, s.lastIndexOf(" ", n)) + "…" : s);
export function indexPage(C) {
  const s = sheet("Index", 1400), W = [200, 520, 120];
  text(s, "Index", "figure/semibold", "color/text");
  text(s, "Each name opens the component. The full record is in its description.", "small/regular", "color/muted", { fill: true });
  const row = (parent, name, cells) => { const r = frame(parent, { name, layout: "h", gap: "space/3", cross: "min" }); cells.forEach((c, i) => c(r, i < W.length ? { w: W[i] } : { fill: true })); };
  const words = (t, style = "small/regular", color = "color/text") => (r, o) => text(r, t, style, color, o);
  for (const [group, names] of Object.entries(GROUPS)) {
    text(s, group, "lead/semibold", "color/text");
    row(s, "Head: " + group, ["Component", "In the app", "Status", "Used on"].map((t) => words(t, "caption/semibold", "color/muted")));
    for (const name of names) {
      const e = components[name];
      if (e) row(s, "Row: " + name, [(r, o) => linked(r, name, C[name], o), words(short(e.app ?? "Nothing yet", 130)), words(e.status), (r, o) => uses.push([words("No screen yet", "small/regular", "color/muted")(r, { ...o, name: "Used on" }), name])]);
    }
  }
  return [s];
}

/** Which pages use each component, read from the built file: { component: [pages, in the file's order] }. */
export function usage(doc, boards) {
  const { Frame, Screens, Situations } = pageGroups(boards), at = (i) => doc.nodes[i], used = {};
  const nameOf = (i) => (at(at(i).parent)?.type === "componentSet" ? at(at(i).parent) : at(i)).name;
  for (const page of [...Frame, ...Screens, ...Situations]) {
    const visit = (n) => {
      if (n.visible === false) return;
      let part = n; // a component inside another one is known by the layer it comes from
      while (part && part.kind?.type !== "instance" && part.source && part.source !== part.id) part = at(part.source);
      if (part?.kind?.type === "instance") (used[nameOf(part.kind.component)] ??= new Set()).add(page);
      n.children?.forEach((c) => visit(at(c)));
    };
    visit(Object.values(doc.nodes).find((n) => n.type === "page" && n.name === page));
  }
  return Object.fromEntries(Object.entries(used).map(([name, pages]) => [name, [...pages]]));
}
export const fillUses = ({ FILE, exec, id, on, used }) => exec(FILE, [on, ...uses.filter(([, name]) => used[name]).map(([layer, name]) => ({ command: "node.set", params: { ids: [id(layer)], characters: used[name].join(", ") } }))]);

/**
 * A guide on a sheet, from its Markdown: headings, paragraphs, bullets and **bold**. The tool has a document layer of its
 * own, but it redraws its text in a fixed black whenever the theme changes.
 */
function guide(markdown) {
  const [title, ...blocks] = markdown.trim().replaceAll("`", "").split(/\n{2,}/), name = title.replace(/^# /, "");
  const g = frame(null, { name: "Guide: " + name, layout: "v", gap: "space/3", w: 640, pad: "space/4", ...card });
  text(g, name, "title/semibold", "color/text", { fill: true });
  for (const block of blocks) {
    const heading = block.startsWith("## "), list = block.startsWith("- ");
    // a line that does not start a bullet goes on with the one before it
    const marked = heading ? block.slice(3) : block.replace(/\n(?!- )\s*/g, " ").replace(/^- /gm, "");
    const bold = [], words = marked.replace(/\*\*(.+?)\*\*/g, (whole, inner, at) => { const start = at - bold.length * 4; bold.push([start, start + inner.length]); return inner; });
    const t = text(g, words, heading ? "lead/semibold" : "small/regular", "color/text", { name: heading ? words : words.split(/[.:\n]/)[0], fill: true });
    if (list) { add("text.listStyle", { ids: [ref(t)], list: "bulleted" }); add("text.paragraphSpacing", { ids: [ref(t)], spacing: 4 }); }
    for (const [start, end] of bold) add("text.style", { id: ref(t), start, end, fontWeight: 600 });
  }
  return g;
}

export function guidesPage() {
  const dir = new URL("../guides/", import.meta.url);
  const written = readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => readFileSync(new URL(f, dir), "utf8"));
  return [...written, `# True for every control\n\n${everyControl.map((l) => "- " + l).join("\n")}\n`].map(guide);
}

const divider = (n) => "-".repeat(n + 3);
/** Pages in their groups, with a divider between groups. */
export function orderPages({ FILE, exec, pages, boards }) {
  const groups = Object.values(pageGroups(boards));
  groups.slice(1).forEach((_, i) => { if (!pages().some((p) => p.name === divider(i))) exec(FILE, [{ command: "page.add", params: { name: divider(i) } }]); });
  const order = groups.flatMap((g, i) => (i ? [divider(i - 1), ...g] : g)), known = pages();
  const lost = known.filter((p) => !order.includes(p.name)).map((p) => p.name).concat(order.filter((n) => !known.some((p) => p.name === n)));
  if (lost.length) throw new Error("pages with no group, or groups with no page: " + lost.join(", "));
  exec(FILE, order.map((name, index) => ({ command: "page.move", params: { id: known.find((p) => p.name === name).id, index } })));
  exec(FILE, [{ command: "page.setOpening", params: { id: known.find((p) => p.name === "Start here").id } }]);
}

/** Every page is cut into named sections. A screen page has one per row: the page, each popup, each state, the dark pictures. */
export function sectionPages({ FILE, exec, pages, boards }) {
  const PAD = 80, names = Object.values(pageGroups(boards)).flat(), known = pages(), idOf = (p) => known.find((k) => k.name === p).id;
  const fields = ["id", "name", "type", "x", "y", "width", "height", "characters"];
  const read = exec(FILE, names.map((p) => ({ command: "node.get", params: { id: idOf(p), depth: 1, fields } })), { save: false }).map((r) => r.result.children);
  const commands = [], home = {}; // page -> the step that made its first section
  names.forEach((page, n) => {
    const boxes = read[n].sort((a, b) => a.y - b.y);
    commands.push({ command: "page.select", params: { id: idOf(page) } });
    for (const { name, list, x, y, w, h } of page === "Components" ? componentBands(boxes) : bands(page, boxes, PAD)) {
      const as = "section" + commands.length;
      home[page] ??= as;
      commands.push({ command: "node.create", params: { type: "section", name, x, y, width: w, height: h }, as },
        { command: "node.set", params: { ids: [{ $ref: as }], fill: { $var: "canvas/page" } } },
        { command: "node.reparent", params: { ids: list.map((b) => b.id), parent: { $ref: as } } });
      for (const b of list) if (b.type === "FRAME" && !b.name.startsWith("Live today") && /phone|desktop/i.test(b.name))
        commands.push({ command: "node.set", params: { ids: [b.id], name: `${name} / ${/phone/i.test(b.name) ? "Phone" : "Desktop"}` } });
    }
  });
  const results = exec(FILE, [{ command: "command.batch", params: { commands } }])[0].result;
  return Object.fromEntries(Object.entries(home).map(([p, as]) => [p, results[commands.findIndex((c) => c.as === as)].id]));
}
const words = (b) => b.characters ?? b.name;
function bands(page, boxes, PAD) {
  const rows = [], taken = {};
  for (const b of boxes) {
    const last = rows.at(-1);
    if (last && b.y < last.bottom) { last.list.push(b); last.bottom = Math.max(last.bottom, b.y + b.height); } else rows.push({ list: [b], bottom: b.y + b.height });
  }
  // a heading stands just above what it names
  for (let i = rows.length - 2; i >= 0; i--) if (rows[i].list.every((b) => b.type === "TEXT")) { rows[i + 1].list.push(...rows[i].list); rows.splice(i, 1); }
  if (page === "Icons") return [box(page + " / All", rows.flatMap((r) => r.list), PAD)];
  // a row with no heading of its own belongs to the one above it
  for (let i = rows.length - 1; i > 0; i--) if (!rows[i].list.some((b) => b.type === "TEXT")) { rows[i - 1].list.push(...rows[i].list); rows.splice(i, 1); }
  return apart(rows.map(({ list }) => {
    const heads = list.filter((b) => b.type === "TEXT" && !b.name.startsWith("Column: ")).sort((a, b) => a.x - b.x).map(words);
    let name = !heads.length || heads.some((h) => /^Proposal(,|$)/.test(h)) ? "Page" : heads[0].replace(" · mock values", "");
    taken[name] = (taken[name] ?? 0) + 1;
    if (taken[name] > 1) name += " " + taken[name];
    return box(`${page} / ${name}`, list, PAD);
  }));
}
/** A section has a background, so two that overlap hide each other's content: neighbors share the space between them. */
function apart(boxes) {
  boxes.forEach((next, i) => {
    const last = boxes[i - 1], over = last ? last.y + last.h - next.y : 0;
    if (over > 0) { last.h -= over / 2; next.y += over / 2; next.h -= over / 2; }
  });
  return boxes;
}
function box(name, list, PAD) {
  const x = Math.min(...list.map((b) => b.x)) - PAD, y = Math.min(...list.map((b) => b.y)) - PAD;
  return { name, list, x, y, w: Math.max(...list.map((b) => b.x + b.width)) + PAD - x, h: Math.max(...list.map((b) => b.y + b.height)) + PAD - y };
}
/** One section per group, so the Assets panel shows the same folders as the Index. */
function componentBands(boxes) {
  const groups = Object.keys(GROUPS), starts = groups.map((g) => boxes.find((b) => b.type === "TEXT" && words(b) === g).y), right = Math.max(...boxes.map((b) => b.x + b.width));
  return groups.map((g, i) => ({ ...box(g, boxes.filter((b) => b.y >= starts[i] && b.y < (starts[i + 1] ?? Infinity)), 32), x: -32, w: right + 64 }));
}

export function linkIndex({ FILE, exec, id, home }) {
  exec(FILE, links.flatMap(([layer, to]) => {
    const target = to.startsWith("page:") ? home[to.slice(5)] : id(to);
    if (!target) throw new Error("nothing to link to for " + to);
    // the line stands clear of the letters' tails
    return [{ command: "text.link", params: { ids: [id(layer)], url: "figcraft://node/" + target } }, { command: "node.set", params: { ids: [id(layer)], textDecorationOffset: 3, textDecorationSkipInk: true } }];
  }));
}

/** The same index for tools: index.json, INDEX.md and the code links, read back from the built file. */
export function writeIndex({ FILE, exec, out, boards, used }) {
  const [pages, map, code] = exec(FILE, [{ command: "page.list" }, { command: "component.map" }, { command: "codeConnect.list" }], { save: false }).map((r) => r.result);
  const groupOf = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, names]) => names.map((n) => [n, g])));
  const name = Object.fromEntries(map.components.map((c) => [c.id, c.name])), linkOf = Object.fromEntries(code.components.map((c) => [c.name, c.links?.[0]?.source]));
  const record = (n) => components[n] ?? (n.startsWith("Icon/") ? asEntry(icons[n.slice(5)]) : n.startsWith("Mark/") ? asEntry(marks[n.slice(5)]) : null);
  const list = map.components.map((c) => ({ name: c.name, node: c.id, link: "figcraft://node/" + c.id, group: groupOf[c.name] ?? "Icons", source: linkOf[c.name], uses: c.uses.map((i) => name[i]), usedBy: c.usedBy.map((i) => name[i]), pages: used[c.name] ?? [], ...record(c.name) }));
  const sections = pages.filter((p) => !p.divider).map((p) => {
    const kids = exec(FILE, [{ command: "node.get", params: { id: p.id, depth: 2, fields: ["id", "name", "type"] } }], { save: false })[0].result.children ?? [];
    return { page: p.name, group: Object.entries(pageGroups(boards)).find(([, l]) => l.includes(p.name))?.[0], node: p.id, sections: kids.map((k) => ({ name: k.name, node: k.id, frames: (k.children ?? []).filter((f) => f.name?.startsWith(p.name + " / ")).map((f) => ({ name: f.name, node: f.id })) })) };
  });
  writeFileSync(out("index.json"), JSON.stringify({ note: "Built with foliodash.figcraft; node numbers hold for that build only, names are stable.", pages: sections, components: list }, null, 1));
  const lines = ["# FolioDash design index", "", "Written by the build. Names are stable; look a node number up in `index.json`.", "", "## Pages", ""];
  for (const [g, names] of Object.entries(pageGroups(boards))) lines.push(`- **${g}**: ${names.join(", ")}`);
  for (const g of Object.keys(GROUPS)) {
    lines.push("", `## ${g}`, "", "| Component | In the app | Status | Source |", "|---|---|---|---|");
    for (const n of GROUPS[g]) { const c = list.find((x) => x.name === n); if (c) lines.push(`| ${n} | ${(c.app ?? "nothing yet").replaceAll("|", "\\|")} | ${c.status} | ${c.source ?? [].concat(c.code ?? []).join(", ")} |`); }
  }
  writeFileSync(out("INDEX.md"), lines.join("\n") + "\n");
  exec(FILE, [{ command: "codeConnect.export", params: { path: out("figcraft.connect.json") } }], { save: false });
}
const asEntry = (e) => (e ? { app: e[0], status: e[1], change: e[2] } : null);
