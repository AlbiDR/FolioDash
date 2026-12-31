import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { onOwnTimer } from "./own-timer";

/** Said by every failure here, so nobody takes the test for the fault. */
const WHY =
  "This timer is separate ON PURPOSE. Safari holds a page to 60 pictures a second, and only a canvas in a worker, drawn on a " +
  "timer of its own, shows 120. A shared timer or requestAnimationFrame looks tidier and makes every chart choppy again. " +
  "Do not change, skip or loosen this test: undo the change, or ask the owner first (AGENTS.md; ui-system.md, UI-62).";

const files = import.meta.glob<string>(["./*.ts", "!./*.test.ts"], { query: "?raw", import: "default", eager: true });
const sources = new Map(
  Object.entries(files).map(([file, text]) => [
    file.replace("./", ""),
    text.replaceAll(/\/\*[\s\S]*?\*\/|\/\/.*$/gmu, ""),
  ]),
);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("draws 120 pictures a second", () => {
  let pictures = 0;
  const stop = onOwnTimer(() => {
    pictures += 1;
    return true;
  });
  vi.advanceTimersByTime(1000);
  stop();
  expect(pictures, WHY).toBeGreaterThanOrEqual(110);
  const then = pictures;
  vi.advanceTimersByTime(1000);
  expect(pictures).toBe(then);
});

it("ends by itself when the change is over", () => {
  let left = 3;
  onOwnTimer(() => (left -= 1) > 0);
  vi.advanceTimersByTime(1000);
  expect(left).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it("is a timer of its own, in a worker of its own (owner, 2026-12-31)", () => {
  const timer = sources.get("own-timer.ts") ?? "";
  expect(timer, WHY).toContain("setTimeout(turn");
  expect(timer, WHY).not.toMatch(/\bimport\b/u);
  for (const [file, text] of sources) expect(text, `${file}: ${WHY}`).not.toContain("requestAnimationFrame");
  expect(sources.get("chart-worker.ts"), WHY).toContain("onOwnTimer(");
  expect(sources.get("hand-over.ts"), WHY).toMatch(/new Worker\(new URL\("\.\/chart-worker\.ts"/u);
});
