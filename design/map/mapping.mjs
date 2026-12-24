// What each part of the design becomes in the app: one entry for every variable (tokens.mjs) and every component
// (components.mjs). check.mjs fails when an entry is missing, stale or no longer true.
//   node mapping.mjs     prints the counts and the open questions
//
// App paths are relative to src/interfaces/web/ in the app repository, read at commit a5934fda on 2026-12-22.
// status: same | change | new | merge (several app parts become one) | remove. Anything but "same" says what changes.
// A match that the code does not settle has `unknown`: what is open, and what would confirm it.
//
// variables   app: the token in shared/tokens.css, null when there is none; where: the file that holds the value instead
//             propose + why: a new token name, and why no existing one fits; mockupOnly: nothing to implement
//             current, new: [light, dark] for colors, #rrggbbaa with alpha; pixels for sizes; [size, weight] for type
// components  app: the component or class it becomes; code: its files; variants and states: as drawn here
//             undrawn: what the app has and the design does not show. Where the design uses one is read from the built file
//             notes: what a picture cannot show (motion, focus order, reduced motion, hidden amounts, responsive behavior)
import { variables } from "./variables.mjs";
import { components } from "./component-entries.mjs";
import { icons, marks } from "./icon-entries.mjs";

export * from "./variables.mjs";
export * from "./component-entries.mjs";
export * from "./icon-entries.mjs";

const STATUS = ["same", "change", "new", "merge", "remove"];
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Everything that keeps this file from being complete and true, one line each. Reads the sources; changes nothing. */
export async function problems() {
  const T = await import("../system/tokens.mjs"), L = await import("../file/lib.mjs"), M = await import("../parts/components.mjs");
  const bad = [];
  const judge = (name, e) => {
    if (!STATUS.includes(e.status)) bad.push(`${name}: status "${e.status}" is not one of ${STATUS.join(", ")}`);
    else if (e.status !== "same" && !e.change) bad.push(`${name}: status "${e.status}" needs one line in \`change\``);
  };
  for (const [group, tokens] of Object.entries(T)) {
    if (typeof tokens !== "object") continue; // a helper function
    const mapped = variables[group] ?? {};
    for (const [key, value] of Object.entries(tokens)) {
      const e = mapped[key], name = `variable ${group} "${key}"`;
      if (!e) { bad.push(`${name}: no entry in mapping.mjs`); continue; }
      judge(name, e);
      if (!eq(e.new, value)) bad.push(`${name}: tokens.mjs has ${JSON.stringify(value)}, its entry ${JSON.stringify(e.new)}`);
      if (e.status === "same" && !e.mockupOnly && !eq(e.current, e.new)) bad.push(`${name}: marked "same", but current and new differ`);
      if (e.status === "change" && eq(e.current, e.new)) bad.push(`${name}: marked "change", but current and new are equal`);
      if (e.status === "new" && !(e.propose && e.why)) bad.push(`${name}: a new token needs \`propose\` and \`why\``);
    }
  }
  for (const [group, mapped] of Object.entries(variables)) for (const key of Object.keys(mapped))
    if (!(key in (T[group] ?? {}))) bad.push(`variable ${group} "${key}": mapped, but no longer in tokens.mjs`);

  if (!Object.keys(M.C).length) { M.components(); (await import("../parts/parts-states.mjs")).stateParts(); } // fills C with commands in memory; nothing is drawn or written
  const named = Object.fromEntries(L.commands.filter((c) => c.command === "node.create").map((c) => [c.as, c.params.name]));
  const drawn = {}; // set -> { axis: [values] }, from the variants' own names ("Kind=Primary, Interaction=Hover")
  for (const c of L.commands.filter((x) => x.command === "component.combineVariants")) {
    const axes = drawn[c.as] = {};
    for (const { $ref } of c.params.ids) for (const part of named[$ref].split(", ")) { const [axis, value] = part.split("="); const list = axes[axis] ??= []; if (!list.includes(value)) list.push(value); }
  }
  for (const [key, id] of Object.entries(M.C)) {
    const e = components[key], name = `component "${key}"`;
    if (!e) { bad.push(`${name}: no entry in mapping.mjs`); continue; }
    judge(name, e);
    for (const field of ["app", "code", "variants", "states"]) if (e[field] === undefined) bad.push(`${name}: \`${field}\` is missing ("unknown" is allowed)`);
    const { Interaction = [], ...axes } = drawn[id] ?? {};
    if (!eq(e.variants, axes)) bad.push(`${name}: variants are ${JSON.stringify(axes)}, its entry ${JSON.stringify(e.variants)}`);
    if (!eq(e.states, Interaction)) bad.push(`${name}: states are ${JSON.stringify(Interaction)}, its entry ${JSON.stringify(e.states)}`);
  }
  for (const key of Object.keys(components)) if (!(key in M.C)) bad.push(`component "${key}": mapped, but no longer in components.mjs`);
  const I = await import("../system/icons.mjs");
  for (const [kind, map, table, drawings] of [["icon", icons, "ICONS", I.ICONS], ["mark", marks, "MARKS", I.MARKS]]) {
    for (const key of Object.keys(drawings)) map[key] ? judge(`${kind} "${key}"`, { status: map[key][1], change: map[key][2] }) : bad.push(`${kind} "${key}": no entry in mapping.mjs`);
    for (const key of Object.keys(map)) if (!(key in drawings)) bad.push(`${kind} "${key}": mapped, but no longer in ${table}`);
  }
  return bad;
}

if (process.argv[1]?.endsWith("/mapping.mjs")) {
  const all = { variables: Object.values(variables).flatMap(Object.entries), components: Object.entries(components),
    icons: [...Object.entries(icons), ...Object.entries(marks)].map(([name, [, status]]) => [name, { status }]) };
  for (const [kind, list] of Object.entries(all)) console.log(`${kind}: ${list.length}`, Object.fromEntries(STATUS.map((s) => [s, list.filter(([, e]) => e.status === s).length])));
  for (const list of Object.values(all)) for (const [name, e] of list) if (e.unknown) console.log(`? ${name}: ${e.unknown}`);
}
