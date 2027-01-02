import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { holdUnseen } from "../hold-unseen";

const host = document.createElement("div");
let stop: () => void = () => undefined;
let seen: HTMLElement;
let unseen: HTMLElement;
let width = 1000;

const card = (height: number): HTMLElement => {
  const element = document.createElement("div");
  element.style.height = `${String(height)}px`;
  return element;
};
const frames = async (count: number): Promise<void> => {
  for (let frame = 0; frame < count; frame += 1) await new Promise((done) => requestAnimationFrame(done));
};
/** The window, and the page with it, becomes `next` pixels wide. */
const resizeTo = (next: number): void => {
  width = next;
  host.style.width = `${String(next)}px`;
  window.dispatchEvent(new Event("resize"));
};
const wide = (element: HTMLElement): number => element.getBoundingClientRect().width;

beforeEach(() => {
  width = 1000;
  vi.spyOn(window, "innerWidth", "get").mockImplementation(() => width);
  host.style.width = "1000px";
  host.innerHTML = `<main id="main-content"><div class="dash" style="display:grid;grid-template-columns:minmax(0,1fr)"></div></main>`;
  document.body.append(host);
  // The first card alone fills the window and the room under it.
  seen = card(window.innerHeight + 400);
  unseen = card(300);
  host.querySelector(".dash")?.append(seen, unseen);
  stop = holdUnseen();
});
afterEach(() => {
  stop();
  host.remove();
  window.scrollTo(0, 0);
  vi.restoreAllMocks();
});

it("lets a card far below the window wait while the window changes width, and no card in sight", () => {
  resizeTo(900);
  resizeTo(700);
  expect(wide(seen)).toBe(700);
  expect(wide(unseen)).toBe(900);
  expect(unseen.getBoundingClientRect().height).toBe(300);
});

it("gives the card its width once the window has kept its own, and leaves nothing on it", async () => {
  const before = unseen.getAttribute("style");
  resizeTo(900);
  resizeTo(700);
  await vi.waitFor(() => {
    expect(wide(unseen)).toBe(700);
  });
  expect(unseen.getAttribute("style")?.replace(/\s/gu, "")).toBe(before?.replace(/\s/gu, ""));
});

it("gives the card its width as soon as it comes near the window, also while the change goes on", async () => {
  resizeTo(900);
  window.scrollTo(0, 400);
  for (let next = 890; next > 840; next -= 10) {
    resizeTo(next);
    await frames(1);
  }
  expect(wide(unseen)).toBe(850);
});

it("does nothing when only the height of the window changes", () => {
  window.dispatchEvent(new Event("resize"));
  expect(unseen.style.contain).toBe("");
});

it("leaves the part that has the keyboard as it is", () => {
  unseen.tabIndex = -1;
  unseen.focus({ preventScroll: true });
  resizeTo(900);
  resizeTo(700);
  expect(wide(unseen)).toBe(700);
});

it("holds the blocks of a long list in a card that is in sight, and brings them back nearest first, a few a frame", async () => {
  const blocks = [card(50), card(50), card(50)];
  for (const block of blocks) block.className = "drawn-in-sight";
  seen.append(card(window.innerHeight + 300), ...blocks);
  const waits = (): string => blocks.map((block) => (block.hasAttribute("data-waiting") ? "waits" : "back")).join();
  resizeTo(900);
  expect(waits()).toBe("waits,waits,waits");
  const seenStates = new Set<string>();
  await vi.waitFor(async () => {
    await frames(1);
    seenStates.add(waits());
    expect(waits()).toBe("back,back,back");
  });
  expect(["waits,waits,back", "waits,back,waits", "back,waits,back"].some((state) => seenStates.has(state))).toBe(
    false,
  );
});

it("brings cards that stand side by side back together", async () => {
  const page = host.querySelector<HTMLElement>(".dash");
  const beside = card(200);
  const below = [card(50), card(50)];
  page?.append(beside, ...below);
  page?.style.setProperty("grid-template-columns", "repeat(2, minmax(0, 1fr))");
  seen.style.gridColumn = "1 / -1";
  const waits = (element: HTMLElement): boolean => element.hasAttribute("data-waiting");
  resizeTo(900);
  expect([unseen, beside].map(waits)).toEqual([true, true]);
  while (waits(unseen) || waits(beside)) {
    expect(waits(unseen)).toBe(waits(beside));
    await frames(1);
  }
});

it("does not let what had arrived arrive again when it is drawn again", async () => {
  const style = document.createElement("style");
  style.textContent = `@keyframes test-rise { from { opacity: 0; } } .test-bar { animation: test-rise 5s; } [data-waiting] > * { display: none !important; }`;
  const bar = document.createElement("div");
  bar.className = "test-bar";
  unseen.append(bar);
  host.append(style);
  for (const animation of bar.getAnimations()) animation.finish();
  resizeTo(900);
  await vi.waitFor(() => {
    expect(unseen.hasAttribute("data-waiting")).toBe(false);
  });
  await frames(2);
  expect(getComputedStyle(bar).opacity).toBe("1");
});

it("leaves nothing on a part when the window changes again while parts are still coming back", async () => {
  const more = Array.from({ length: 30 }, () => card(50));
  host.querySelector(".dash")?.append(...more);
  const parts = [unseen, ...more];
  const waits = (): number => parts.filter((part) => part.hasAttribute("data-waiting")).length;
  resizeTo(900);
  while (waits() === parts.length) await frames(1);
  expect(waits()).toBeGreaterThan(0);
  resizeTo(800);
  await vi.waitFor(() => {
    expect(waits()).toBe(0);
  });
  expect(parts.map(wide)).toEqual(parts.map(() => 800));
  expect(parts.filter((part) => part.style.contain !== "")).toEqual([]);
});
