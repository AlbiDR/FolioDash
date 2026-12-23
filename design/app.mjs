// Read-only facts from the app, so the design file quotes the app and never a copy of it.
import { readFileSync, existsSync } from "node:fs";
import { REPO } from "./paths.mjs";

export const WEB = "src/interfaces/web/";
export const LINK = "https://github.com/AlbiDR/FolioDash/blob/beta/" + WEB;
export const path = (file) => `${REPO}${WEB}${file}`;
export const exists = (file) => existsSync(path(file));
export const read = (file) => readFileSync(path(file), "utf8");

export const exportsOf = (file) => (exists(file) && /\.tsx?$/.test(file)
  ? [...read(file).matchAll(/export (?:async )?(?:function|const|class) (\w+)/g)].map((m) => m[1]) : []);

/** The exported component a mapping entry names, and its file; null when the app has only a class for it. */
export function componentOf(entry) {
  if (!Array.isArray(entry.code)) return null;
  const words = entry.app?.match(/\b[A-Z]\w+/g) ?? [];
  for (const word of words) for (const file of entry.code) if (file.endsWith(".tsx") && exportsOf(file).includes(word)) return { name: word, file };
  return null;
}

/** Every custom property in :root, first definition wins: { "--name": { value, note } } */
export function tokens() {
  const css = read("shared/tokens.css"), out = {};
  for (const [, name, value, note] of css.matchAll(/^\s*(--[\w-]+):\s*([^;]+);(?:[ \t]*\/\*([^\n]*?)\*\/)?/gm)) out[name] ??= { value: value.replace(/\s+/g, " ").trim(), note: note?.trim() };
  return out;
}

/** The app's motion values, for the Motion collection: [name, "time"|"ease", value, note, css name] */
export function motion() {
  const list = [];
  for (const [name, { value, note }] of Object.entries(tokens())) {
    const time = /^--time-/.test(name) && value.match(/^(\d+)ms$/), curve = /^--ease-/.test(name) && value.match(/^cubic-bezier\(([^)]+)\)$/);
    if (time) list.push(["time/" + name.slice(7), "time", +time[1], note, name]);
    if (curve) list.push(["ease/" + name.slice(7), "ease", curve[1].split(",").map(Number), note, name]);
  }
  return list;
}
