// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { createRef, render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import "../../shared/tokens.css";
import "../styles/shell.css";
import { AppNav } from "../app-chrome";
import type { NavEntry } from "../routes";

// Reports lies within Portfolio: a row of its own in the sidebar, and Portfolio's own mark in the phone's bar.
const host = document.createElement("div");
host.className = "shell";
beforeEach(() => {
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
  const boxes = links().map((link) => link.getBoundingClientRect());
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
