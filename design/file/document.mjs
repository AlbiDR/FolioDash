// Writes what mapping.mjs knows into the components themselves: descriptions, source links, code links, behavior notes,
// and hover and press for the prototype view. Nothing here is typed twice; change mapping.mjs instead.
import { add, ref, commands, drawings } from "./lib.mjs";
import { C } from "../parts/components.mjs";
import { components, icons, marks, everyControl } from "../map/mapping.mjs";
import { LINK, WEB, componentOf, exists, exportsOf } from "../app.mjs";

const NOTES = [["Behavior", "#285BD4"], ["Not drawn yet", "#8A5200"], ["Open question", "#BD2548"]];
const STATUS = { same: "Same as the app today", change: "Changes in the app", new: "New to the app", merge: "Joins several parts of the app", remove: "Leaves the app" };
const list = (title, items) => (items?.length ? `${title}\n${[].concat(items).map((n) => "- " + n).join("\n")}` : "");
const files = (e) => (Array.isArray(e.code) ? e.code.filter(exists) : []);

const record = (e, pages) => [`${STATUS[e.status]}. ${e.change ?? ""}`.trim(), `In the app: ${e.app ?? "nothing yet"}.`, pages?.length ? `Used on: ${pages.join(", ")}.` : "",
  list("Behavior", e.notes), list("Not drawn yet", e.undrawn), e.unknown ? `Open: ${e.unknown}` : ""].filter(Boolean).join("\n\n");
/** The same record once the file is built and it is known which pages use what: { component: [pages] }. */
export const withPages = (used) => Object.entries(C).filter(([name]) => used[name]?.length).map(([name, layer]) => ({ layer, description: record(components[name], used[name]) }));

function describe(id, e) {
  add("node.set", { ids: [ref(id)], description: record(e), ...(files(e).length ? { docsUrl: LINK + files(e)[0] } : {}) });
  for (const file of files(e)) add("devResource.add", { id: ref(id), url: LINK + file, name: file.split("/").at(-1) });
}
function connect(id, name, file, notes) {
  add("codeConnect.set", { id: ref(id), language: "react", importPath: (WEB + file).replace(/\.tsx?$/, ""), name, source: WEB + file, template: `<${name} />`, notes });
}

export function documentParts() {
  for (const [name, color] of NOTES) add("annotation.addCategory", { name, color });
  const note = (id, category, lines) => lines?.length && add("annotation.add", { id: ref(id), category, label: [].concat(lines).join("\n") });
  for (const [name, id] of Object.entries(C)) {
    const e = components[name];
    if (!e) continue; // check.mjs reports it
    describe(id, e);
    const code = componentOf(e);
    if (code) connect(id, code.name, code.file, "Preact. The design's properties are not the component's props: read the source.");
    note(id, "Behavior", e.notes); note(id, "Not drawn yet", e.undrawn); note(id, "Open question", e.unknown);
  }
  for (const [prefix, map] of [["Icon/", icons], ["Mark/", marks]]) for (const [name, [app, status, change]] of Object.entries(map)) {
    const id = drawings[prefix + name], file = app?.match(/[\w/-]+\.(tsx|css)/)?.[0] ?? (app && prefix === "Icon/" ? "shared/ui/icons.tsx" : null);
    if (!id) continue;
    describe(id, { app: file && !app.includes(file) ? `${app}, in ${file}` : app, status, change, code: file ? [file] : [] });
    if (file === "shared/ui/icons.tsx" && exportsOf(file).includes("Icon")) connect(id, "Icon", file, `name="${app.split(",")[0]}"`);
  }
  add("node.set", { ids: [ref(drawings["Brand mark"])], description: "The app's own brand mark, unchanged.", docsUrl: LINK + "app/brand-mark.tsx" });
  interactions();
}

/** Rest answers a pointer, Hover answers a press; the timing is the app's own (the Motion collection). */
function interactions() {
  const named = Object.fromEntries(commands.filter((c) => c.command === "node.create").map((c) => [c.as, c.params.name]));
  for (const { params } of commands.filter((c) => c.command === "component.combineVariants")) {
    const ids = params.ids.map((i) => i.$ref), at = (name) => ids.find((i) => named[i] === name);
    for (const id of ids) for (const [from, to, type, time] of [["Rest", "Hover", "onHover", "time/state"], ["Hover", "Pressed", "onPress", "time/press"]]) {
      if (!named[id].endsWith("Interaction=" + from)) continue;
      const dest = at(named[id].replace("Interaction=" + from, "Interaction=" + to));
      if (!dest) continue;
      add("proto.interaction.add", { id: ref(id), trigger: { type }, action: { type: "changeTo", dest: ref(dest) }, transition: { type: "smartAnimate" }, duration_ms: 180 });
      for (const [field, variable] of [["duration", time], ["easing", "ease/state"]]) add("proto.interaction.bind", { id: ref(id), index: 0, field, variable });
    }
  }
}
export { everyControl };
