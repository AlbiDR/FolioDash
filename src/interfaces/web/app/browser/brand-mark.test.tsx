import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../../shared/ui/motion/arrival.css";
import "../../shared/ui/motion/state-navigation.css";
import "../../shared/ui/motion/state-icons.css";
import { BrandMark } from "../brand-mark";

const host = document.createElement("div");

const styleOf = (selector: string): CSSStyleDeclaration => {
  const element = host.querySelector(selector);
  if (element === null) throw new Error(`No ${selector}`);
  return getComputedStyle(element);
};

beforeEach(async () => {
  await page.viewport(1200, 700);
  document.body.append(host);
  render(
    <nav class="main-nav">
      <p class="brand">
        <BrandMark size={40} />
        FolioDash
      </p>
    </nav>,
    host,
  );
});

afterEach(async () => {
  await userEvent.unhover(document.body);
  render(null, host);
  host.remove();
  await page.viewport(390, 700);
});

// A cleanup of other hover rules once removed this one unnoticed (2026-12-25).
it("tips the mark and moves its amber arc out while the name is pointed at", async () => {
  // At rest once it has arrived.
  await expect.poll(() => styleOf(".brand-mark").rotate).toBe("none");
  await userEvent.hover(page.getByText("FolioDash"));
  await expect.poll(() => styleOf(".brand-mark").rotate).toBe("6deg");
  await expect.poll(() => styleOf(".brand-arc").translate).toBe("28px -28px");
});
