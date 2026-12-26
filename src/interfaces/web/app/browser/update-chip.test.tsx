// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeAll, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { UpdateChip } from "../toolbar/update-chip";
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../styles/typography-and-structure.css";
import "../styles/controls-and-charts.css";
import "../styles/forms-and-buttons.css";
import "../styles/page-chrome.css";
import "../../shared/ui/control-feedback.css";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
// The chip is not shown on a phone.
beforeAll(async () => {
  await page.viewport(1200, 700);
});
afterEach(() => {
  render(null, host);
});

it("leads from the version that just arrived to its commit", () => {
  render(<UpdateChip build="3bd393c - built 2026-12-26 11:00 UTC" />, host);
  const link = host.querySelector("a");
  expect(link?.textContent).toBe("3bd393c");
  expect(link?.href).toBe("https://github.com/AlbiDR/FolioDash/commit/3bd393c");
  expect(link?.target).toBe("_blank");
  expect(link?.rel).toBe("noopener noreferrer");
  expect(host.textContent.trim()).toMatch(/^Updated to\s*3bd393c$/);
});

it("names a build without a commit, and links it nowhere", () => {
  render(<UpdateChip build="pinned-build" />, host);
  expect(host.querySelector("a")).toBeNull();
  expect(host.textContent).toContain("pinned-build");
});

it("answers a press and a pointer on the version alone", async () => {
  render(<UpdateChip build="3bd393c - built 2026-12-26 11:00 UTC" />, host);
  const words = host.querySelector(".update-chip > span");
  const link = host.querySelector("a");
  if (words === null || link === null) throw new Error("The words or the link is missing.");
  expect(host.querySelector("button")).toBeNull();
  const [left, right] = [words.getBoundingClientRect(), link.getBoundingClientRect()];
  const middle = (left.top + left.bottom) / 2;
  expect(document.elementFromPoint(left.right - 1, middle)?.closest("a, button")).toBeNull();
  expect(document.elementFromPoint(right.left + 1, middle)?.closest("a, button")).toBe(link);
  const tint = (): string => getComputedStyle(link).boxShadow;
  await userEvent.hover(link);
  await expect.poll(tint).not.toBe("none");
  // A tint fades out.
  await userEvent.hover(words);
  await expect.poll(tint).toBe("none");
});
