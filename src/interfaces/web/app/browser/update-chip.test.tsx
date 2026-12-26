// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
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

it("leads from the version that just arrived to its commit, and the words dismiss it", () => {
  const dismissed = vi.fn();
  render(<UpdateChip build="3bd393c - built 2026-12-26 11:00 UTC" onDismiss={dismissed} />, host);
  const link = host.querySelector("a");
  expect(link?.textContent).toBe("3bd393c");
  expect(link?.href).toBe("https://github.com/AlbiDR/FolioDash/commit/3bd393c");
  expect(link?.target).toBe("_blank");
  expect(link?.rel).toBe("noopener noreferrer");
  expect(host.textContent.trim()).toMatch(/^Updated to\s*3bd393c$/);
  link?.addEventListener("click", (event) => {
    event.preventDefault();
  });
  link?.click();
  expect(dismissed).not.toHaveBeenCalled();
  host.querySelector("button")?.click();
  expect(dismissed).toHaveBeenCalledOnce();
});

it("names a build without a commit, and links it nowhere", () => {
  render(<UpdateChip build="pinned-build" onDismiss={vi.fn()} />, host);
  expect(host.querySelector("a")).toBeNull();
  expect(host.textContent).toContain("pinned-build");
});

it("keeps the words and the version apart: neither answers a press or a pointer meant for the other", async () => {
  render(<UpdateChip build="3bd393c - built 2026-12-26 11:00 UTC" onDismiss={vi.fn()} />, host);
  const words = host.querySelector("button");
  const link = host.querySelector("a");
  if (words === null || link === null) throw new Error("The words or the link is missing.");
  const [left, right] = [words.getBoundingClientRect(), link.getBoundingClientRect()];
  expect(right.left - left.right).toBeCloseTo(4, 0);
  const middle = (left.top + left.bottom) / 2;
  expect(host.contains(document.elementFromPoint((left.right + right.left) / 2, middle))).toBe(true);
  expect(document.elementFromPoint((left.right + right.left) / 2, middle)?.closest("a, button")).toBeNull();
  expect(document.elementFromPoint(left.right - 1, middle)?.closest("a, button")).toBe(words);
  expect(document.elementFromPoint(right.left + 1, middle)?.closest("a, button")).toBe(link);
  const tint = (element: Element): string => getComputedStyle(element).boxShadow;
  // A tint fades out, also the one a pointer left behind by an earlier test had drawn.
  await userEvent.hover(link);
  await expect.poll(() => tint(words)).toBe("none");
  await expect.poll(() => tint(link)).not.toBe("none");
  await userEvent.hover(words);
  await expect.poll(() => tint(link)).toBe("none");
  await expect.poll(() => tint(words)).not.toBe("none");
});
