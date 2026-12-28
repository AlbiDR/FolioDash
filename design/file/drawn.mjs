// Draws only what changed. The drawing is a list of commands: first the shared parts, then one stretch for each page.
// Pages use the shared parts and never each other, so a page whose commands are the same as last time is kept as it was
// drawn. A change to a shared part redraws everything, because it may show anywhere. What is kept is the drawing before
// the finishing (places, live pictures, sections, links), which is done again on every build.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { out } from "../paths.mjs";
import { exec, open, write } from "./lib.mjs";

const KEPT = out("drawn.figcraft"), RECORD = out("drawn.json");
/** The pages that hold what the others use. They come first, and everything up to the end of the last is shared. */
const SHARED = ["Start here", "Foundations", "Icons", "Components"];
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const version = () => execFileSync("figcraft-cli", ["--version"], { encoding: "utf8" }).trim();

/** Cuts the commands into the shared part and one part per page. */
export function parts(commands) {
  const cut = [{ name: "shared", from: 0, list: [] }], seen = new Set(["Start here"]);
  commands.forEach((c, i) => {
    if (c.command === "page.add") {
      const { name } = c.params;
      if (seen.has(name)) throw new Error(`two pages named "${name}"`);
      seen.add(name);
      if (!SHARED.includes(name)) cut.push({ name, from: i, list: [] });
      else if (cut.length > 1) throw new Error(`"${name}" holds shared parts, so it is drawn before the other pages`);
    }
    cut.at(-1).list.push(c);
  });
  return cut;
}

/** The part with its own names counted from its start, so that a longer page before it does not make it look changed. */
function own(list) {
  const names = new Map(list.filter((c) => c.as).map((c, i) => [c.as, "own" + i]));
  return JSON.parse(JSON.stringify(list), (key, value) => ((key === "$ref" || key === "as") && names.has(value) ? names.get(value) : value));
}
/** Names made in the shared part become the ids they got. A page may name nothing else outside itself. */
function resolve(part, ids) {
  const here = new Set(part.list.map((c) => c.as).filter(Boolean));
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    if (typeof v.$ref === "string" && !here.has(v.$ref)) {
      if (!(v.$ref in ids) || v.field) throw new Error(`the page "${part.name}" uses "${v.$ref}", which is neither its own nor a shared part`);
      return ids[v.$ref];
    }
    return Object.fromEntries(Object.entries(v).map(([k, one]) => [k, walk(one)]));
  };
  return part.list.map((c) => ({ ...c, params: walk(c.params) }));
}

/** Draws the commands and gives back the id each named one made. `fresh` keeps nothing from the last build. */
export function draw(commands, { fresh = false } = {}) {
  const [shared, ...pages] = parts(commands);
  const marks = { shared: hash([version(), shared.list]), pages: Object.fromEntries(pages.map((p) => [p.name, hash(own(p.list))])) };
  const last = !fresh && existsSync(KEPT) && existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, "utf8")) : null;
  const kept = last?.marks.shared === marks.shared && last.file === hash(readFileSync(KEPT).toString("base64")) ? last : null;
  const ids = {}, made = {};
  const note = (part, list) => { made[part.name] = list; part.list.filter((c) => c.as).forEach((c, i) => { ids[c.as] = list[i]; }); };
  const run = (part, list) => { const [{ result }] = exec("", [{ command: "command.batch", params: { commands: list } }]); note(part, list.flatMap((c, i) => (c.as ? [result[i].id ?? null] : []))); };
  open(kept ? KEPT : null);
  if (kept) note(shared, kept.made.shared); else run(shared, shared.list);
  const same = new Set(kept ? pages.filter((p) => kept.marks.pages[p.name] === marks.pages[p.name]).map((p) => p.name) : []);
  if (kept) {
    const gone = exec("", [{ command: "page.list" }])[0].result.filter((p) => !SHARED.includes(p.name) && !same.has(p.name));
    if (gone.length) exec("", gone.map((p) => ({ command: "page.delete", params: { id: p.id } })));
  }
  for (const page of pages) if (same.has(page.name)) note(page, kept.made[page.name]); else run(page, resolve(page, ids));
  if (same.size < pages.length || !kept) {
    write(KEPT);
    writeFileSync(RECORD, JSON.stringify({ marks, made, file: hash(readFileSync(KEPT).toString("base64")) }));
  }
  console.log(kept ? `drawn again: ${pages.filter((p) => !same.has(p.name)).map((p) => p.name).join(", ") || "nothing"}` : "drawn again: everything");
  return ids;
}
