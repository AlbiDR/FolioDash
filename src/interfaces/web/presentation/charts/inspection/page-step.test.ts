import { describe, expect, it } from "vitest";
import { pageStep } from "./page-step";

describe("pageStep", () => {
  const times = [1, 5, 9, 20];
  it("picks the observation nearest the target on the chosen side", () => {
    expect(pageStep(times, 5, 1, 10)).toBe(9);
    expect(pageStep(times, 9, -1, 4)).toBe(5);
  });
  it("never returns the current observation and is null at an end", () => {
    expect(pageStep(times, 5, 1, 5)).toBe(9);
    expect(pageStep(times, 20, 1, 30)).toBeNull();
    expect(pageStep(times, 1, -1, 0)).toBeNull();
  });
});
