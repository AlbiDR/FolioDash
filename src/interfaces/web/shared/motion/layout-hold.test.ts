import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdLayout, isLayoutHeld, onLayoutHold } from "./layout-hold";

describe("layout hold", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
  });

  it("announces the start and the end once, and extends when held again", () => {
    const seen: boolean[] = [];
    const stop = onLayoutHold((holding) => seen.push(holding));
    holdLayout(100);
    vi.advanceTimersByTime(60);
    holdLayout(100);
    expect(isLayoutHeld()).toBe(true);
    vi.advanceTimersByTime(99);
    expect(isLayoutHeld()).toBe(true);
    vi.advanceTimersByTime(2);
    expect(isLayoutHeld()).toBe(false);
    expect(seen).toEqual([true, false]);
    stop();
  });

  it("never holds for a zero length", () => {
    const seen: boolean[] = [];
    const stop = onLayoutHold((holding) => seen.push(holding));
    holdLayout(0);
    expect(seen).toEqual([]);
    stop();
  });
});
