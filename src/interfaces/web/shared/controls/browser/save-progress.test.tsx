import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import "../../tokens.css";
import "../../ui/motion/work.css";
import { SaveProgress } from "../save-progress";

const host = document.createElement("div");
host.style.width = "300px";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const bar = (): HTMLElement => host.querySelector("[role='progressbar']") as HTMLElement;
const fill = (): number => Number.parseFloat(getComputedStyle(bar(), "::before").width);
const moving = (): Animation[] => bar().getAnimations({ subtree: true });

it("follows the confirmed count in 420 ms and never runs ahead of it", () => {
  render(<SaveProgress saved={0} total={4} />, host);
  expect(fill()).toBe(0);
  render(<SaveProgress saved={1} total={4} />, host);
  fill();
  const [step] = moving();
  expect(step?.effect?.getComputedTiming().duration).toBe(420);
  let before = 0;
  for (const time of [60, 180, 300, 419]) {
    (step as Animation).currentTime = time;
    expect(fill()).toBeGreaterThan(before);
    expect(fill()).toBeLessThanOrEqual(75);
    before = fill();
  }
  step?.finish();
  expect(fill()).toBe(75);
  expect(bar().getAttribute("aria-valuenow")).toBe("1");
});

it("stands still where a run stopped, and is full only when every statement is confirmed", () => {
  render(<SaveProgress saved={3} total={4} />, host);
  expect(fill()).toBe(225);
  render(<SaveProgress saved={3} total={4} />, host);
  expect(moving()).toHaveLength(0);
  expect(fill()).toBe(225);
});
