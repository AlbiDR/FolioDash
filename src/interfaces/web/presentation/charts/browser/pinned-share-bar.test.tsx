import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import "../../../shared/tokens.css";
import "../../../app/styles/content-and-notices.css";
import "../bars.css";
import "../share/pinned-share.css";
import "../../../shared/ui/motion/state-charts.css";
import { PinnedShareBar } from "../share/pinned-share-bar";

const host = document.createElement("div");
const SEGMENTS = [
  { key: "a", share: 3, class: "" },
  { key: "b", share: 1, class: "" },
  { key: "none", share: 0, class: "" },
];
/** A screen with section tabs, and a card whose list is as long as asked for. */
function show(list: number): void {
  render(
    <section style="--section-nav-top: 20px; padding-bottom: 2000px">
      <nav class="page-nav" style="height: 48px" />
      <div style="margin-top: 300px">
        <PinnedShareBar segments={SEGMENTS} arrival="none" />
        <div class="list" style={`height: ${String(list)}px`} />
      </div>
    </section>,
    host,
  );
}
const find = (selector: string): HTMLElement => {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`Nothing matches ${selector}.`);
  return found;
};
const bar = (): HTMLElement => find(".pinned-share");
const top = (): number => Math.round(bar().getBoundingClientRect().top);
const line = (): number => Math.round(parseFloat(getComputedStyle(bar()).top));
const frame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
async function scrollTo(y: number): Promise<void> {
  window.scrollTo({ top: y, behavior: "instant" });
  await frame();
}

beforeEach(async () => {
  await page.viewport(1000, 700);
  document.body.append(host);
});
afterEach(() => {
  render(null, host);
  host.remove();
});

it("stays pinned under the tabs through a long list, and is gone by its end", async () => {
  show(900);
  await expect.poll(() => bar().hasAttribute("data-pins")).toBe(true);
  const start = top() + window.scrollY;
  await scrollTo(start - line() + 400);
  expect(top()).toBe(line());
  expect(find(".page-nav").dataset["share"]).toBe("docked");
  await scrollTo(start - line() + 905);
  expect(getComputedStyle(bar()).opacity).toBe("0");
  expect(find(".page-nav").dataset["share"]).toBeUndefined();
});

it("stays in its place over a list that is over as soon as the bar would be pinned", async () => {
  show(148);
  await frame();
  await frame();
  expect(bar().hasAttribute("data-pins")).toBe(false);
  const start = top() + window.scrollY;
  await scrollTo(start - line() + 60);
  expect(top()).toBe(line() - 60);
  expect(getComputedStyle(bar()).opacity).toBe("1");
  expect(find(".page-nav").dataset["share"]).toBeUndefined();
});

it("starts and stops by itself when the list grows and shrinks", async () => {
  show(148);
  await frame();
  show(900);
  await expect.poll(() => bar().hasAttribute("data-pins")).toBe(true);
  show(148);
  await expect.poll(() => bar().hasAttribute("data-pins")).toBe(false);
});

it("rounds the last piece that has a share, not an empty one after it", async () => {
  show(900);
  await expect.poll(() => bar().hasAttribute("data-pins")).toBe(true);
  await scrollTo(top() + window.scrollY - line() + 300);
  const [first, last] = [...find(".share-bar").children].map((piece) => getComputedStyle(piece));
  expect(last?.borderEndEndRadius).toBe(first?.borderEndStartRadius);
  expect(last?.borderEndEndRadius).not.toBe(first?.borderEndEndRadius);
});
