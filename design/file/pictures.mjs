// A picture of each page, taken again only when what the page shows has changed. What a page shows is its own layers,
// with the shared parts, the variables and the styles behind them; numbers that differ from build to build do not count.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { out } from "../paths.mjs";
import { version } from "./drawn.mjs";

const RECORD = out("pictures.json"), AT_ONCE = 6;

/** What each page shows, as one hash per page name. file: the built file as JSON. */
export function looks(file) {
  const { nodes, pages } = file, place = {}, pageOf = {};
  const walk = (id, page, at) => { place[id] = at; pageOf[id] = page; (nodes[id].children ?? []).forEach((c, i) => walk(c, page, `${at}/${i}`)); };
  for (const p of pages) walk(p, nodes[p].name, nodes[p].name);
  // Every whole number that is a layer's id could be a reference, so it is read as that layer's place. A size that happens
  // to equal an id becomes a place too, and still changes the hash when it changes.
  const put = (v, key) => {
    if (Array.isArray(v)) return v.map((x) => put(x, key));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([k]) => k !== "guid" && k !== "id").map(([k, x]) => [/^\d+$/.test(k) && k in place ? place[k] : k, put(x, k)]));
    if (typeof v === "string") return v.replace(/figcraft:\/\/node\/(\d+)/g, (all, id) => place[id] ?? all);
    return ["source", "parent", "children"].includes(key) && v in place ? place[v] : v;
  };
  const per = {};
  for (const id of Object.keys(nodes)) if (id in pageOf) (per[pageOf[id]] ??= []).push([place[id], put(nodes[id])]);
  const sum = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
  const own = Object.fromEntries(Object.entries(per).map(([name, list]) => [name, sum(list.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))]));
  const { variables, styles, vectors, fonts } = file;
  const shared = sum([version(), own.Icons, own.Components, put(variables), put(styles), fonts]);
  // Vectors are kept in one list for the file, by number: a page that draws its own is compared with all of them.
  return { own, shared, vectors: sum(vectors ?? []) };
}

/** Takes the pictures that are missing or out of date. wanted: [page name, picture name] */
export async function takePictures({ from, wanted, seen, fresh = false }) {
  const last = !fresh && existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, "utf8")) : {};
  const now = Object.fromEntries(wanted.map(([page, name]) => [name, `${seen.shared} ${seen.vectors} ${seen.own[page]}`]));
  const due = wanted.filter(([, name]) => last[name] !== now[name] || !existsSync(out(name + ".png")));
  rmSync(RECORD, { force: true }); // a build that stops halfway trusts no picture
  const queue = [...due];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next; (next = queue.shift());) await promisify(execFile)("figcraft-cli", ["render", from, "--page", next[0], "--out", out(next[1] + ".png")]);
  }));
  writeFileSync(RECORD, JSON.stringify(now));
  console.log(`pictures taken again: ${due.length === wanted.length ? "all" : due.map(([page]) => page).join(", ") || "none"}`);
}
