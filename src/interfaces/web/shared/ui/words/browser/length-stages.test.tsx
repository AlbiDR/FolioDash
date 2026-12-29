import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import "../../../tokens.css";
import { LengthStages } from "../length-stages";

const WORDS = ["Saved on this device · tap to sync", "Saved · tap to sync", "Tap to sync"] as const;

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.removeAttribute("style");
});

/** Every length that shows any part of itself inside the box: its text and its place. */
function shown(): { readonly words: string; readonly rect: DOMRect }[] {
  const box = host.querySelector(".length-stages")?.getBoundingClientRect() ?? new DOMRect();
  return [...host.querySelectorAll<HTMLElement>(".length-stages-words, .length-stages-last")]
    .map((node) => ({ words: node.dataset["words"] ?? node.textContent, rect: node.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width > 0.5 && rect.top < box.bottom - 0.5 && rect.bottom > box.top + 0.5);
}

/** The width some words take on their own line. */
function widthOf(words: string): number {
  const probe = document.createElement("span");
  probe.style.cssText = "position:absolute;white-space:nowrap";
  probe.textContent = words;
  host.append(probe);
  const { width } = probe.getBoundingClientRect();
  probe.remove();
  return width;
}

it("shows exactly one length at every width, the longest that fits, on one line of one height", () => {
  render(<LengthStages words={WORDS} />, host);
  const widths = WORDS.map(widthOf);
  const height = host.querySelector(".length-stages")?.getBoundingClientRect().height ?? 0;
  expect(height).toBeGreaterThan(0);
  const drawn: string[] = [];
  for (let width = Math.ceil(widths[0] ?? 0) + 12; width > (widths[2] ?? 0) + 1; width -= 0.5) {
    host.style.width = `${String(width)}px`;
    const now = shown();
    expect(now, `at ${String(width)}px`).toHaveLength(1);
    const words = now[0]?.words ?? "";
    // Within half a pixel of the edge the engines may round either way.
    if (widths.every((edge) => Math.abs(edge - width) > 0.5))
      expect(words, `at ${String(width)}px`).toBe(WORDS.find((_, index) => (widths[index] ?? 0) <= width));
    if (drawn.at(-1) !== words) drawn.push(words);
    expect(host.querySelector(".length-stages")?.getBoundingClientRect().height).toBeCloseTo(height, 1);
  }
  expect(drawn).toEqual([...WORDS]);
});

it("asks for the width of the full words, so a box that fits its content shows them whole", () => {
  host.style.cssText = "display:inline-grid";
  render(<LengthStages words={WORDS} />, host);
  expect(shown().map(({ words }) => words)).toEqual([WORDS[0]]);
  expect(host.getBoundingClientRect().width).toBeCloseTo(widthOf(WORDS[0]), 0);
});

it("shortens again when the text grows, with no change of the box", () => {
  render(<LengthStages words={WORDS} />, host);
  host.style.width = `${String(Math.ceil(widthOf(WORDS[0])) + 2)}px`;
  expect(shown().map(({ words }) => words)).toEqual([WORDS[0]]);
  host.style.fontSize = "200%";
  expect(shown().map(({ words }) => words)).not.toContain(WORDS[0]);
  expect(shown()).toHaveLength(1);
});

it("keeps the full words as the text and hides every other length from a screen reader", () => {
  host.style.width = "60px";
  render(<LengthStages words={WORDS} />, host);
  expect(host.textContent).toBe(WORDS[0]);
  for (const node of host.querySelectorAll("[data-words]")) expect(node.closest('[aria-hidden="true"]')).not.toBeNull();
  // Even the shortest words have no room here: they stay inside the box.
  const last = host.querySelector(".length-stages-last")?.getBoundingClientRect() ?? new DOMRect();
  expect(last.right).toBeLessThanOrEqual(host.getBoundingClientRect().right + 0.5);
});

it("draws the shortest words in a box of their own width where the place asks for them", () => {
  host.style.cssText = "display:inline-grid;--length-stage:shortest";
  render(<LengthStages words={WORDS} />, host);
  expect(host.getBoundingClientRect().width).toBeCloseTo(widthOf(WORDS[2]), 0);
  expect(host.textContent).toBe(WORDS[0]);
  const last = host.querySelector(".length-stages-last")?.getBoundingClientRect() ?? new DOMRect();
  expect(last.width).toBeCloseTo(widthOf(WORDS[2]), 0);
});

it("draws a single length as plain words", () => {
  render(<LengthStages words="Statement" />, host);
  expect(host.innerHTML).toBe('<span class="length-stages-last">Statement</span>');
});
