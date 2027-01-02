// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { createRef, render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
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

it("brings a hidden sidebar over the page from its edge, and sends it back", async () => {
  await page.viewport(1280, 800);
  host.dataset["nav"] = "collapsed";
  render(<AppNav navigation={createRef()} wide sidebarHidden current="activity" />, host);
  await new Promise(requestAnimationFrame);
  const nav = host.querySelector(".main-nav") as HTMLElement;
  const edge = host.querySelector(".nav-edge") as HTMLElement;
  const pointer = (target: HTMLElement, type: string, clientX: number): boolean =>
    target.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", clientX }));
  const over = (): boolean => nav.hasAttribute("data-over") && !nav.inert;
  expect(nav.inert).toBe(true);
  // Passing by opens nothing.
  pointer(edge, "pointerenter", 2);
  pointer(edge, "pointerleave", 60);
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(over()).toBe(false);
  pointer(edge, "pointerenter", 2);
  await vi.waitFor(() => {
    expect(over()).toBe(true);
  });
  await settled();
  expect(nav.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
  const mark = nav.querySelector(".brand-mark")?.getBoundingClientRect();
  expect(mark?.width).toBe(40);
  const keep = nav.querySelector(".sidebar-keep")?.getBoundingClientRect();
  expect(keep?.left).toBeGreaterThan(mark?.right ?? Infinity);
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  await vi.waitFor(() => {
    expect(over()).toBe(false);
  });
  pointer(edge, "pointerenter", 2);
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(over()).toBe(false);
  delete host.dataset["nav"];
});
