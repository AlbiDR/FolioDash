// node drift.mjs: is what mapping.mjs says about the app still true? Reads the app repository, changes nothing.
import { variables, components } from "./map/mapping.mjs";
import { exists, tokens, exportsOf, componentOf } from "./app.mjs";

const app = tokens();
const flat = (s) => String(s).replace(/\s+/g, " ").trim().toLowerCase();
const hex2 = (n) => Math.round(n).toString(16).padStart(2, "0");
function resolve(value, seen = 0) { // follows var() to a literal
  return seen > 6 ? value : value.replace(/var\((--[\w-]+)\)/g, (all, n) => (app[n] ? resolve(app[n].value, seen + 1) : all));
}
function color(s) {
  const v = flat(s);
  if (/^#[0-9a-f]{3}$/.test(v)) return "#" + [...v.slice(1)].map((c) => c + c).join("");
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(v)) return v.replace(/ff$/, (m) => (v.length === 9 ? "" : m));
  const m = v.match(/^rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?\)$/);
  if (!m) return null;
  const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4];
  return "#" + [m[1], m[2], m[3]].map((n) => hex2(+n)).join("") + (a === 1 ? "" : hex2(a * 255));
}
function pair(value) { // light-dark(a, b), splitting on the comma outside brackets
  const v = resolve(value), m = v.match(/^light-dark\((.*)\)$/s);
  if (!m) return [color(v), color(v)];
  let depth = 0, at = -1;
  [...m[1]].forEach((c, i) => { if (c === "(") depth++; if (c === ")") depth--; if (c === "," && !depth && at < 0) at = i; });
  return [color(m[1].slice(0, at)), color(m[1].slice(at + 1))];
}
const pixels = (value) => { const m = resolve(value).match(/^([\d.]+)(px|rem)?$/); return m && +m[1] * (m[2] === "rem" ? 16 : 1); };

export function drift() {
  const bad = [], unread = [];
  for (const [group, entries] of Object.entries(variables)) for (const [key, e] of Object.entries(entries)) {
    const css = e.app?.match(/^--[\w-]+/)?.[0];
    if (e.propose && app[e.propose]) bad.push(`${key}: the app now has ${e.propose}, so it is no longer new`);
    if (!css) continue;
    if (!app[css]) { bad.push(`${key}: the app no longer has ${css}`); continue; }
    if (group === "color" && Array.isArray(e.current)) {
      const now = pair(app[css].value);
      if (now.includes(null) || e.current.some((c) => c.includes(","))) unread.push(css);
      else if (now.some((c, i) => c !== color(e.current[i]))) bad.push(`${key}: ${css} is now ${now.join(" / ")}, the map says ${e.current.join(" / ")}`);
    } else if (typeof e.current === "number") {
      const now = pixels(app[css].value);
      if (now === null) unread.push(css); else if (now !== e.current) bad.push(`${key}: ${css} is now ${now}px, the map says ${e.current}px`);
    } else if (group === "depth" && flat(e.current) !== flat(app[css].value)) bad.push(`${key}: ${css} has changed in the app`);
  }
  for (const [name, e] of Object.entries(components)) for (const file of Array.isArray(e.code) ? e.code : []) if (!exists(file)) bad.push(`${name}: ${file} is not in the app any more`);
  return { bad, unread: [...new Set(unread)] };
}
if (process.argv[1]?.endsWith("/drift.mjs")) {
  const { bad, unread } = drift();
  console.log(bad.length ? `${bad.length} differences from the app:\n  ` + bad.join("\n  ") : "the map matches the app");
  if (unread.length) console.log(`not compared, their value is a formula: ${unread.join(", ")}`);
  console.log("components linked to one in the app:", Object.values(components).filter(componentOf).length, "of", Object.keys(components).length);
  if (bad.length) process.exitCode = 1;
}
