import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import "../../shared/tokens.css";
import "../charts/charts.css";
import "../charts/bars.css";
import "../../shared/ui/motion/state-charts.css";
import { ShareBar } from "../charts/share/share-bar";
import { fundClass, fundStyle } from "../fund-color";

let host: HTMLElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});
afterEach(() => {
  render(null, host);
  host.remove();
});

/** A share bar of `held` funds, each with its color from the set for that many. */
function show(held: number): HTMLElement {
  const segments = Array.from({ length: held }, (_, index) => {
    const color = { kind: "held", of: held, slot: index + 1 } as const;
    return { key: String(index), share: 1, class: fundClass(color), style: fundStyle(color) };
  });
  render(<ShareBar segments={segments} arrival="none" />, host);
  const first = host.querySelector<HTMLElement>(".share-bar > span");
  if (first === null) throw new Error("The bar has no segment.");
  return first;
}
const colorOf = (element: Element): string => getComputedStyle(element).backgroundColor;

it("glides from one color to the next when a fund is bought, and arrives at the color of the new set", async () => {
  const segment = show(3);
  const before = colorOf(segment);
  expect(segment.getAnimations()).toHaveLength(0);
  expect(show(4)).toBe(segment);
  const [glide] = segment.getAnimations();
  if (glide === undefined) throw new Error("The color does not glide.");
  glide.pause();
  glide.currentTime = 60;
  const between = colorOf(segment);
  glide.finish();
  await glide.finished;
  const after = colorOf(segment);
  expect(new Set([before, between, after]).size).toBe(3);
  render(null, host);
  expect(colorOf(show(4))).toBe(after);
});
