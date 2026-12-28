import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../../../../shared/tokens.css";
import "../../../../app/styles/controls-and-charts.css";
import "../veil.css";
import { AnimatedFigure } from "../../../figures/animated-figure";

const host = document.createElement("div");
host.style.cssText = "font: 32px var(--font-body); padding: 40px; color: #111";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const HIDDEN = "••••€";
const show = (text: string) => {
  render(<AnimatedFigure text={text} class="amount" />, host);
};
const figure = () => host.querySelector(".animated-figure") as HTMLElement;
const drawn = () => [...host.querySelectorAll<HTMLElement>("[data-c]")].map((ink) => ink.dataset["c"] ?? "").join("");
/** The rest of the task the change was made in: what is drawn over an amount is there before a frame is painted. */
const restOfTask = async () => {
  await Promise.resolve();
  await Promise.resolve();
};
const ended = () =>
  vi.waitFor(
    () => {
      expect(figure().childElementCount).toBe(0);
    },
    { timeout: 3000 },
  );

it("says the mask at once, and draws no digit of the amount from that task on", async () => {
  show("1.234,56€");
  expect(figure().childElementCount).toBe(0);
  show(HIDDEN);
  expect(figure().textContent).toBe(HIDDEN);
  expect(figure().getAttribute("aria-label")).toBe("Amount hidden");
  await restOfTask();
  expect(figure().hasAttribute("data-veiled")).toBe(true);
  for (let frame = 0; frame < 30; frame++) {
    expect(drawn()).not.toMatch(/[1-9]/);
    expect(figure().textContent).toBe(HIDDEN);
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  await ended();
  expect(figure().hasAttribute("data-veiled")).toBe(false);
});

it("says the exact amount at once when it is shown, and draws its own digits, unseen by assistive technology", async () => {
  show(HIDDEN);
  show("−1.234,56€");
  expect(figure().textContent).toBe("−1.234,56€");
  await restOfTask();
  expect(drawn()).toContain("1.234,56");
  expect(host.querySelector(".veil")?.getAttribute("aria-hidden")).toBe("true");
  await ended();
  expect(figure().textContent).toBe("−1.234,56€");
});

it("turns round midway without a jump, and its true digits go in the task of the press", async () => {
  const line = () => new DOMMatrixReadOnly(getComputedStyle(host.querySelector(".veil-digit") as Element).transform).d;
  show(HIDDEN);
  show("1.234,56€");
  await restOfTask();
  await new Promise((resolve) => setTimeout(resolve, 380));
  const before = line();
  expect(before).toBeGreaterThan(0);
  show(HIDDEN);
  expect(drawn()).not.toMatch(/[1-9]/);
  await restOfTask();
  expect(line()).toBeLessThanOrEqual(before + 0.05);
  await ended();
  show("1.234,56€");
  show(HIDDEN);
  show("1.234,56€");
  await restOfTask();
  expect(drawn()).toContain("1.234,56");
  await ended();
  expect(figure().textContent).toBe("1.234,56€");
});

it("simply changes a figure that has no mask of its own shape, or that goes away", async () => {
  show("no value");
  show(HIDDEN);
  await restOfTask();
  expect(figure().childElementCount).toBe(0);
  show("12,00€");
  render(null, host);
  await restOfTask();
  expect(host.childElementCount).toBe(0);
});
