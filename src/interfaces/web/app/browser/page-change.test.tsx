// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { useRef } from "preact/hooks";
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../styles/page-chrome.css";
import "../styles/phone.css";
import "../../shared/ui/motion/arrival.css";
import "../../shared/ui/motion/layers.css";
import "../../shared/ui/motion/screens.css";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";
import { ShowWhen } from "../../shared/ui/show-when";
import { createPageMotion } from "../../shared/ui/use-page-motion";
import { keepScrollPlace } from "../platform/scroll-place";
import { TitleMorph } from "../toolbar/title-morph";

function Bar(props: { readonly title: StagedWords; readonly back: boolean; readonly fund?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <header class="topbar">
      <ShowWhen value={props.back} class="back-room">
        <a class="icon-button back-button" href="#overview">
          Back
        </a>
      </ShowWhen>
      <div class="topbar-title">
        <h1 ref={heading} class={typeof props.title === "string" && props.title.length > 10 ? "title-long" : ""}>
          {typeof props.title === "string" ? props.title : <LengthStages words={props.title} />}
        </h1>
        <TitleMorph words={props.title} immediate={props.fund === true} heading={heading} />
      </div>
      {/* As wide as the controls of the app's own bar. */}
      <div class="topbar-controls" style="width: 230px" />
    </header>
  );
}

const host = document.createElement("div");
const seen = (selector: string): HTMLElement => {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`Nothing matches ${selector}.`);
  return found;
};
/** Holds every movement `at` milliseconds in, so nothing here depends on the speed of the machine. */
const holdAt = (at: number, within: (animation: Animation) => boolean): Animation[] => {
  const held = document.getAnimations().filter(within);
  for (const animation of held) {
    animation.pause();
    animation.currentTime = at;
  }
  return held;
};
const inBar = (animation: Animation): boolean => {
  const target = (animation.effect as KeyframeEffect).target;
  return target !== null && seen(".topbar").contains(target);
};

beforeAll(async () => {
  await page.viewport(390, 700);
});
beforeEach(() => {
  document.body.append(host);
});
afterEach(() => {
  for (const animation of document.getAnimations()) animation.cancel();
  render(null, host);
  host.remove();
});

it("answers a press on the header, the navigation and the new page while the old page still fades", async () => {
  const draw = (name: string): void => {
    render(
      <div class="shell">
        <nav class="main-nav">
          <a href="#here" style="display: block; height: 48px">
            Navigation
          </a>
        </nav>
        <header class="topbar" style="position: sticky">
          <a href="#here">Header</a>
        </header>
        <main id="main-content" style="--time-layer: 60s">
          <button type="button" style="height: 200px">
            {name}
          </button>
        </main>
      </div>,
      host,
    );
  };
  // The change's deadline by the wall clock follows the page's own time, and pressing three parts may take long.
  draw("Old");
  const motion = createPageMotion({ current: seen("main") });
  motion.change(() => {
    draw("New");
  });
  const picture = (animation: Animation): boolean =>
    (animation.effect as KeyframeEffect).pseudoElement === "::view-transition-old(root)";
  await expect.poll(() => holdAt(60, picture).length).toBeGreaterThan(0);
  const pressed: string[] = [];
  const hear = (event: MouseEvent): void => {
    event.preventDefault();
    pressed.push((event.target as HTMLElement).textContent);
  };
  window.addEventListener("click", hear, true);
  for (const part of [".main-nav a", ".topbar a", "main button"]) await userEvent.click(seen(part));
  window.removeEventListener("click", hear, true);
  expect(pressed).toEqual(["Navigation", "Header", "New"]);
  // Only the page that is left is a picture, and the change ends as before.
  expect(document.getAnimations().some(picture)).toBe(true);
  motion.finish();
  await expect.poll(() => document.documentElement.hasAttribute("data-page-live")).toBe(false);
});

it("moves the title over while the back button fades in, and back while it fades out", async () => {
  render(<Bar title="Portfolio" back={false} />, host);
  const from = seen("h1").getBoundingClientRect().left;
  render(<Bar title="Points" back />, host);
  await expect.poll(() => holdAt(150, inBar).length).toBeGreaterThan(2);
  const middle = seen("h1").getBoundingClientRect().left;
  expect(Number(getComputedStyle(seen(".back-room")).opacity)).toBeLessThan(0.5);
  for (const animation of document.getAnimations().filter(inBar)) animation.finish();
  const to = seen("h1").getBoundingClientRect().left;
  expect(to - from).toBeCloseTo(44, 0); // the button and the 4px of room beside it
  expect(middle).toBeGreaterThan(from + 10);
  expect(middle).toBeLessThan(to - 10);
  await expect.poll(() => seen(".title-morph").hidden).toBe(true);

  render(<Bar title="Portfolio" back={false} />, host);
  await expect.poll(() => holdAt(150, inBar).length).toBeGreaterThan(2);
  expect(seen("h1").getBoundingClientRect().left).toBeGreaterThan(from + 10);
  expect(seen(".back-room").inert).toBe(true);
  for (const animation of document.getAnimations().filter(inBar)) animation.finish();
  await expect.poll(() => host.querySelector(".back-room")).toBeNull();
  expect(seen("h1").getBoundingClientRect().left).toBeCloseTo(from, 0);
});

it("draws a long title on its two lines all the way, in both directions", async () => {
  render(<Bar title="Portfolio" back={false} />, host);
  render(<Bar title="A fund with long words" back />, host);
  for (const [long, next] of [
    [".title-swap-new", "Portfolio"],
    [".title-swap-old", null],
  ] as const) {
    await expect.poll(() => host.querySelector(long)).not.toBeNull();
    const line = Number.parseFloat(getComputedStyle(seen("h1")).lineHeight);
    for (const at of [1, 150, 299]) {
      await expect.poll(() => holdAt(at, inBar).length).toBeGreaterThan(0);
      expect(seen(long).getBoundingClientRect().height).toBeCloseTo(2 * line, 0);
    }
    for (const animation of document.getAnimations().filter(inBar)) animation.finish();
    await expect.poll(() => seen(".title-morph").hidden).toBe(true);
    if (next !== null) render(<Bar title={next} back={false} />, host);
  }
});

it("morphs to and from the stage of a title that stands there at rest", async () => {
  const months: StagedWords = ["September 2026", "Sep 2026"];
  const settled = async (): Promise<void> => {
    for (const animation of document.getAnimations().filter(inBar)) animation.finish();
    await expect.poll(() => seen(".title-morph").hidden).toBe(true);
  };
  render(<Bar title="Portfolio" back={false} />, host);
  const height = seen("h1").getBoundingClientRect().height;
  render(<Bar title={months} back />, host);
  expect(seen(".title-morph").textContent).toBe("PortfolioSep 2026");
  await settled();
  // The heading itself keeps the full words, on one line as high as any other title's.
  expect(seen("h1").textContent).toBe("September 2026");
  expect(seen("h1").getBoundingClientRect().height).toBeCloseTo(height, 1);
  render(<Bar title="Portfolio" back={false} />, host);
  expect(seen(".title-morph").textContent).toBe("Sep 2026Portfolio");
  await settled();
});

it("gives a fund's name its lines at rest from the first frame, and lets its width go at the end", async () => {
  const lines = (): number =>
    Math.round(seen("h1").getBoundingClientRect().height / Number.parseFloat(getComputedStyle(seen("h1")).lineHeight));
  render(<Bar title="Portfolio" back={false} />, host);
  render(<Bar title="Emerging Markets" back fund />, host);
  const drawn: number[] = [];
  for (const at of [1, 100, 150, 200, 299]) {
    await expect.poll(() => holdAt(at, inBar).length).toBeGreaterThan(0);
    drawn.push(lines());
  }
  expect(drawn).toEqual([2, 2, 2, 2, 2]);
  for (const animation of document.getAnimations().filter(inBar)) animation.finish();
  await expect.poll(() => seen(".title-morph").hidden).toBe(true);
  expect(seen("h1").style.width).toBe("");
  expect(lines()).toBe(2);
});

it("opens the room of the privacy link with the sidebar and never in one frame", async () => {
  await page.viewport(1200, 700);
  const draw = (nav: string): void => {
    render(
      <div class="shell" data-nav={nav}>
        <nav class="main-nav" />
        <div class="content">
          <div class="content-inner">
            <main id="main-content">
              <p>Page</p>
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
  };
  draw("collapsed");
  const height = (): number => seen(".shell-footer").getBoundingClientRect().height;
  const ofEnd = (animation: Animation): boolean =>
    (animation.effect as KeyframeEffect).target?.matches(".shell-footer, .content-inner") === true;
  const whole = height();
  expect(whole).toBeGreaterThan(48);
  draw("open");
  await expect.poll(() => holdAt(225, ofEnd).length).toBeGreaterThan(2);
  expect(height()).toBeGreaterThan(whole * 0.2);
  expect(height()).toBeLessThan(whole * 0.8);
  for (const animation of document.getAnimations().filter(ofEnd)) animation.finish();
  expect(height()).toBe(0);
  expect(getComputedStyle(seen(".shell-footer")).visibility).toBe("hidden");
  await page.viewport(390, 700);
});

it("hides the privacy link in the frame a page's code starts to load, and never cuts a page that is too wide", async () => {
  await page.viewport(390, 700);
  const draw = (loading: boolean): void => {
    render(
      <div class="shell">
        <main id="main-content">{loading ? <p class="notice">Loading</p> : <p style="width: 600px">Page</p>}</main>
        <footer class="shell-footer">
          <div>Privacy policy</div>
        </footer>
      </div>,
      host,
    );
  };
  draw(false);
  expect(getComputedStyle(seen(".shell-footer")).visibility).toBe("visible");
  expect(getComputedStyle(seen(".shell")).overflowX).toBe("visible");
  draw(true);
  expect(getComputedStyle(seen(".shell-footer")).visibility).toBe("hidden");
});

it("keeps the browser from moving the page on the way back, and leaves it a reload", async () => {
  const stop = keepScrollPlace();
  expect(window.history.scrollRestoration).toBe("auto");
  render(<button type="button">Act</button>, host);
  await userEvent.click(seen("button"));
  expect(window.history.scrollRestoration).toBe("manual");
  window.dispatchEvent(new Event("pagehide"));
  expect(window.history.scrollRestoration).toBe("auto");
  await userEvent.click(seen("button"));
  stop();
  expect(window.history.scrollRestoration).toBe("auto");
});
