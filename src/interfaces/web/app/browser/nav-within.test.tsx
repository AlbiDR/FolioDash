// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { createRef, render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../styles/page-chrome.css";
import "../styles/rows.css";
import { AppNav } from "../app-chrome";
import type { NavEntry } from "../routes";

// Reports lies within Portfolio: a row of its own in the sidebar, and Portfolio's own mark in the phone's bar.
const host = document.createElement("div");
host.className = "shell";
beforeEach(() => {
  localStorage.clear();
  document.body.append(host);
});
afterEach(async () => {
  render(null, host);
  host.remove();
  await page.viewport(414, 896);
});

async function show(current: NavEntry, wide: boolean): Promise<void> {
  await page.viewport(wide ? 1280 : 390, 800);
  render(<AppNav navigation={createRef()} wide={wide} sidebarHidden={false} current={current} />, host);
}
const links = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(".nav-list .nav-link")];
const marked = (): (string | null)[] =>
  links()
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);

it("lists Reports under Portfolio in the sidebar, in a row as wide and as high as the rest", async () => {
  await show("reports", true);
  expect(links().map((link) => link.textContent)).toEqual(expect.arrayContaining(["Portfolio", "Reports"]));
  expect(links()[1]?.textContent).toBe("Reports");
  expect(links()[1]?.getAttribute("href")).toBe("#reports");
  const boxes = links().flatMap((link) => link.parentElement?.getBoundingClientRect() ?? []);
  expect(new Set(boxes.map(({ left, width }) => `${String(left)} ${String(width)}`)).size).toBe(1);
  expect(boxes[1]?.top).toBeGreaterThanOrEqual(boxes[0]?.bottom ?? 0);
  expect(marked()).toEqual(["Reports"]);
  expect(links()[0]?.hasAttribute("data-holds-page")).toBe(true);
});

it("keeps the phone's bar at its own items and marks the one that holds the page", async () => {
  await show("reports", false);
  expect(links().map((link) => link.textContent)).not.toContain("Reports");
  expect(marked()).toEqual(["Portfolio"]);
  await show("activity", false);
  expect(marked()).toEqual(["Activity"]);
});

const fold = (): HTMLButtonElement => host.querySelector(".nav-fold") as HTMLButtonElement;
const settled = async (): Promise<void> => {
  await new Promise(requestAnimationFrame);
  await Promise.allSettled(host.getAnimations({ subtree: true }).map(({ finished }) => finished));
};

it("folds Reports away with the chevron of what unfolds here, and remembers it", async () => {
  await show("activity", true);
  expect(fold().querySelector(".unfold-chevron")).not.toBeNull();
  expect(fold().getAttribute("aria-expanded")).toBe("true");
  const expenses = (): number => links()[2]?.getBoundingClientRect().top ?? 0;
  const listed = expenses();
  fold().click();
  await vi.waitFor(() => {
    expect(fold().getAttribute("aria-expanded")).toBe("false");
  });
  // It sets off from where it stood.
  expect(expenses()).toBeGreaterThan(listed - 48);
  await settled();
  expect(expenses()).toBe(listed - 48);
  expect(host.querySelector<HTMLElement>(".nav-within")?.inert).toBe(true);
  render(null, host);
  await show("activity", true);
  expect(fold().getAttribute("aria-expanded")).toBe("false");
});

it("lists Reports again on the way to it, and marks Portfolio when it is folded there", async () => {
  await show("activity", true);
  fold().click();
  await settled();
  await show("reports", true);
  await vi.waitFor(() => {
    expect(fold().getAttribute("aria-expanded")).toBe("true");
  });
  expect(marked()).toEqual(["Reports"]);
  fold().click();
  await vi.waitFor(() => {
    expect(marked()).toEqual(["Portfolio"]);
  });
  await settled();
  const [pill, row] = [".nav-pill", '[aria-current="page"]'].map((each) =>
    host.querySelector(each)?.getBoundingClientRect(),
  );
  await vi.waitFor(() => {
    expect(
      Math.abs((host.querySelector(".nav-pill")?.getBoundingClientRect().top ?? 0) - (row?.top ?? 0)),
    ).toBeLessThan(1);
  });
  // The thumb is as wide as every other row, and the word and the chevron share the row without lying over each other.
  const [word, chevron] = [links()[0], fold()].map((each) => each?.getBoundingClientRect());
  expect(Math.abs((pill?.right ?? 0) - (chevron?.right ?? 0))).toBeLessThan(1);
  expect(chevron?.left).toBeGreaterThanOrEqual((word?.right ?? Infinity) + 4);
});

it("stands the mark and the name together in the middle of the sidebar", async () => {
  await show("overview", true);
  const box = (selector: string): DOMRect => host.querySelector(selector)?.getBoundingClientRect() ?? new DOMRect();
  const [nav, mark, name] = [box(".main-nav"), box(".brand-mark"), box(".brand-name")];
  expect(name.width).toBeGreaterThan(0);
  expect(Math.abs(mark.left - nav.left - (nav.right - name.right))).toBeLessThanOrEqual(1);
});

describe("a hidden sidebar", () => {
  let nav: HTMLElement;
  let edge: HTMLElement;
  const pointer = (target: EventTarget, type: string, clientX: number, buttons = 0): boolean =>
    target.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", clientX, buttons, bubbles: true }));
  const over = (): boolean => nav.hasAttribute("data-over") && !nav.inert;
  const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
  const comes = (): Promise<void> =>
    vi.waitFor(() => {
      expect(over()).toBe(true);
    });
  const goes = (): Promise<void> =>
    vi.waitFor(() => {
      expect(over()).toBe(false);
    });
  beforeEach(async () => {
    await page.viewport(1280, 800);
    host.dataset["nav"] = "collapsed";
    render(<AppNav navigation={createRef()} wide sidebarHidden current="activity" />, host);
    await new Promise(requestAnimationFrame);
    nav = host.querySelector(".main-nav") as HTMLElement;
    edge = host.querySelector(".nav-edge") as HTMLElement;
    // The edge listens once the first drawing is done.
    await pause(120);
  });
  afterEach(() => {
    delete host.dataset["nav"];
  });

  it("comes over the page when a mouse rests at its edge, and Escape sends it back until the edge is left", async () => {
    expect(nav.inert).toBe(true);
    // Passing by opens nothing.
    pointer(edge, "pointerenter", 2);
    pointer(edge, "pointerleave", 60);
    await pause(200);
    expect(over()).toBe(false);
    pointer(edge, "pointerenter", 2);
    await comes();
    await settled();
    expect(nav.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
    const mark = nav.querySelector(".brand-mark")?.getBoundingClientRect();
    expect(mark?.width).toBe(40);
    const keep = nav.querySelector(".sidebar-keep")?.getBoundingClientRect();
    expect(keep?.left).toBeGreaterThan(mark?.right ?? Infinity);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await goes();
    pointer(edge, "pointerenter", 2);
    await pause(200);
    expect(over()).toBe(false);
  });

  it("opens for a press at the edge and for a mouse that shot past it, not for one that drags", async () => {
    pointer(edge, "pointerenter", 2, 1);
    await pause(200);
    expect(over()).toBe(false);
    pointer(edge, "pointerdown", 2);
    await comes();
    pointer(window, "pointerdown", 600);
    await goes();
    pointer(window, "pointermove", 300);
    pointer(edge, "pointerenter", 2);
    pointer(edge, "pointerleave", -6);
    await comes();
  });

  it("waits for a slip over its side, and is gone soon once the mouse is on the page", async () => {
    pointer(edge, "pointerdown", 2);
    await comes();
    await settled();
    const side = nav.getBoundingClientRect().right;
    pointer(window, "pointermove", side + 12);
    await pause(350);
    expect(over()).toBe(true);
    pointer(window, "pointermove", side - 40);
    await pause(800);
    expect(over()).toBe(true);
    pointer(window, "pointermove", side + 200);
    await pause(350);
    expect(over()).toBe(false);
  });

  it("leaves as one solid piece, and turns back when it is caught on the way", async () => {
    pointer(edge, "pointerdown", 2);
    await comes();
    await settled();
    const side = nav.getBoundingClientRect().right;
    pointer(window, "pointermove", side + 200);
    await goes();
    const [leaving] = nav.getAnimations();
    expect(leaving).toBeDefined();
    leaving?.pause();
    if (leaving !== undefined) leaving.currentTime = Number(leaving.effect?.getComputedTiming().duration) / 2;
    const midway = nav.getBoundingClientRect().right;
    expect(midway).toBeGreaterThan(20);
    expect(midway).toBeLessThan(side - 20);
    expect(getComputedStyle(nav).opacity).toBe("1");
    pointer(window, "pointermove", midway - 10);
    await comes();
    expect(nav.getBoundingClientRect().right).toBeGreaterThanOrEqual(midway - 1);
    await settled();
    expect(nav.getBoundingClientRect().right).toBeCloseTo(side, 0);
  });

  it("stays while the keyboard is in it", async () => {
    pointer(edge, "pointerdown", 2);
    await comes();
    fold().focus();
    expect(fold().matches(":focus-visible")).toBe(true);
    pointer(window, "pointermove", 700);
    await pause(400);
    expect(over()).toBe(true);
    fold().blur();
    await goes();
  });
});
