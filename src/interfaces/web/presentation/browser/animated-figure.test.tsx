import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../../shared/tokens.css";
import { AnimatedFigure } from "../figures/animated-figure";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const show = (text: string) => {
  render(<AnimatedFigure text={text} />, host);
};
const node = () => host.querySelector(".animated-figure") as HTMLElement;
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

it("is one span holding its exact text from the first frame, and never counts", async () => {
  show("1˙234,00€");
  for (let frame = 0; frame < 10; frame++) {
    expect(node().childElementCount).toBe(0);
    expect(node().textContent).toBe("1˙234,00€");
    expect(node().getAnimations()).toHaveLength(0);
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
});

it("cues a figure that changes while it is shown, with its exact text there at once", async () => {
  show("100,00€");
  show("250,00€");
  expect(node().textContent).toBe("250,00€");
  await vi.waitFor(() => {
    expect(node().getAnimations()).toHaveLength(1);
  });
});

it("never cues a privacy change, in either direction, and never for an unchanged figure", async () => {
  for (const text of ["100,00€", "••••€", "100,00€", "100,00€"]) {
    show(text);
    await settle();
    expect(node().getAnimations()).toHaveLength(0);
  }
});

it("says what a figure without a value misses", () => {
  render(<AnimatedFigure text="-" missing="Not available" />, host);
  expect(node().getAttribute("role")).toBe("img");
  expect(node().getAttribute("aria-label")).toBe("Not available");
});
