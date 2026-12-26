// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page, server } from "vitest/browser";
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../../shared/ui/motion/layers.css";
import { watchArrangement } from "../../shared/motion/layout-glide";
import { columnWidth, isSliding, slideSidebar } from "../../shared/motion/sidebar-slide";

const host = document.createElement("div");
let stop = (): void => {};

const seen = (selector: string): HTMLElement => {
  const element = host.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`No ${selector}`);
  return element;
};
const frame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));

beforeEach(async () => {
  await page.viewport(1200, 700);
  document.body.append(host);
  // The cards stand in two columns beside the sidebar and in three without it, and the band above them grows with the
  // page, so what is above the reader changes height on every frame and once by a whole row.
  render(
    <div class="shell" data-nav="open">
      <nav class="main-nav" />
      <div class="content">
        <div class="content-inner">
          <main id="main-content">
            <div class="dash">
              <div style="aspect-ratio: 4" />
              <section style="display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px">
                {[1, 2, 3, 4, 5, 6].map((card) => (
                  <article key={card} style="height: 200px" />
                ))}
              </section>
              <article class="reading" style="height: 300px" />
              <article style="height: 1400px" />
            </div>
          </main>
          <footer class="shell-footer">
            <div>
              <a class="privacy-link" href="#privacy">
                Privacy policy
              </a>
            </div>
          </footer>
        </div>
      </div>
    </div>,
    host,
  );
});

afterEach(async () => {
  stop();
  stop = () => {};
  window.scrollTo(0, 0);
  render(null, host);
  host.remove();
  await page.viewport(390, 700);
});

/** Presses the sidebar and says where `selector` stood before, on each frame of the slide, and after it. */
async function slide(nav: string, selector: string): Promise<readonly number[]> {
  const shell = seen(".shell");
  const top = (): number => seen(selector).getBoundingClientRect().top;
  const tops = [top()];
  const from = columnWidth(shell) ?? 0;
  shell.dataset["nav"] = nav;
  slideSidebar(shell, from);
  expect(isSliding()).toBe(true);
  while (isSliding()) {
    await frame();
    tops.push(top());
  }
  await frame();
  await frame();
  return [...tops, top()];
}

// Only Chromium holds a place through a whole slide; WebKit and Firefox do not hold it on this page.
it.skipIf(server.browser !== "chromium").each([
  { what: "by itself", carried: false },
  { what: "with the cards that change column watched", carried: true },
])("holds what is read in its place while the sidebar slides, $what", async ({ carried }) => {
  if (carried) stop = watchArrangement();
  window.scrollTo({ top: seen(".reading").offsetTop - 200, behavior: "instant" });
  for (let turn = 0; turn < 3; turn += 1) await frame();
  const columns = (): number => getComputedStyle(seen("section")).gridTemplateColumns.split(" ").length;
  expect(columns()).toBe(2);
  for (const [nav, count] of [
    ["collapsed", 3],
    ["open", 2],
  ] as const) {
    const tops = await slide(nav, ".reading");
    expect(columns()).toBe(count);
    const start = tops[0] ?? 0;
    expect(Math.abs((tops.at(-1) ?? 0) - start)).toBeLessThanOrEqual(2);
    // A frame read before the browser has put the place right may show part of a row, and never a whole one.
    expect(Math.max(...tops.map((top) => Math.abs(top - start)))).toBeLessThan(200);
  }
});

it.each([
  { where: "at the top of the page", scroll: 0, carried: true },
  { where: "further down", scroll: 120, carried: false },
])("carries a card to its new column only where nothing else holds the page: $where", async ({ scroll, carried }) => {
  stop = watchArrangement();
  window.scrollTo({ top: scroll, behavior: "instant" });
  for (let turn = 0; turn < 3; turn += 1) await frame();
  const animate = vi.spyOn(Element.prototype, "animate");
  const shell = seen(".shell");
  const from = columnWidth(shell) ?? 0;
  shell.dataset["nav"] = "collapsed";
  slideSidebar(shell, from);
  // The slide is held at places of its way, so a machine that draws few frames still crosses the change inside it, in
  // steps small enough that the page as a whole only glides.
  const [column] = shell.getAnimations();
  if (column === undefined) throw new Error("No slide");
  column.pause();
  for (let step = 1; step < 20; step += 1) {
    column.currentTime = (step / 20) * Number(column.effect?.getComputedTiming().duration);
    for (let turn = 0; turn < 2; turn += 1) await frame();
  }
  column.finish();
  const slid = animate.mock.contexts.filter((element) => (element as Element).matches("article"));
  animate.mockRestore();
  expect(slid.length > 0).toBe(carried);
});
