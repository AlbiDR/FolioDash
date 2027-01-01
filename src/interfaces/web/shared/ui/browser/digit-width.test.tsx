import { afterEach, beforeAll, expect, it } from "vitest";
import "../../tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/forms-and-buttons.css";

// Every number of the app has digits of one width by default (tokens.css), with nothing to choose or remember.
const sheets = import.meta.glob<string>("../../../**/*.css", { query: "?raw", import: "default", eager: true });
const host = document.createElement("div");

beforeAll(async () => {
  await document.fonts.load("400 100px Inter");
});
afterEach(() => {
  host.remove();
});

function widthOf(words: string, figures = ""): number {
  const text = document.createElement("span");
  text.style.cssText = "position: absolute; white-space: pre; font-size: 100px";
  text.style.fontVariantNumeric = figures;
  text.textContent = words;
  host.append(text);
  document.body.append(host);
  return text.getBoundingClientRect().width;
}

it("sets every digit as wide as the next without being asked", () => {
  const zero = widthOf("0000000000");
  for (const digit of "123456789") expect(widthOf(digit.repeat(10)), digit).toBeCloseTo(zero, 1);
  // The proof that the default does it: on its own a 1 is far narrower.
  expect(widthOf("1111111111", "normal")).toBeLessThan(zero * 0.7);
});

it("leaves the hyphen of a name as it was, and keeps the minus sign as wide as the plus", () => {
  // Between capitals and digits Inter draws another, raised hyphen. The digits themselves are set apart from it here.
  const hyphen = (before: string, after: string, figures = ""): number =>
    widthOf(`${before}-${after}`, figures) - widthOf(before, figures) - widthOf(after, figures);
  for (const [before, after] of [
    ["Small", "Cap"],
    ["EUR", "Hedged"],
    ["A", "B"],
  ] as const)
    expect(hyphen(before, after), `${before}-${after}`).toBeCloseTo(hyphen(before, after, "normal"), 1);
  expect(hyphen("1", "3")).toBeLessThan(widthOf("0") * 0.85);
  expect(widthOf("−")).toBeCloseTo(widthOf("+"), 1);
});

it("reaches the text of fields, lists, buttons and charts", () => {
  host.innerHTML = `<div class="field"><input /><select><option>2026</option></select><textarea></textarea></div>
    <button class="primary">Show all 248</button><input /><select></select><button></button><svg><text>20k</text></svg><h2>2027</h2>`;
  document.body.append(host);
  for (const element of host.querySelectorAll("input, select, textarea, button, text, h2"))
    expect(getComputedStyle(element).fontVariantNumeric, element.tagName).toBe("tabular-nums");
  host.replaceChildren();
});

it("is said once: no other stylesheet chooses the width of its digits", () => {
  const naming = Object.entries(sheets).filter(([, css]) => /font-variant-numeric|font-variant:|"[tp]num"/.test(css));
  expect(Object.keys(sheets).length).toBeGreaterThan(40);
  expect(naming.map(([path]) => path)).toEqual(["../../tokens.css"]);
});
