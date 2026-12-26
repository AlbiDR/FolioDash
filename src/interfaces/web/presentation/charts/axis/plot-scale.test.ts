import { describe, expect, it } from "vitest";
import { linearScale, shortPeriodTicks } from "./plot-scale";

const DAY = 86_400_000;
const at = (iso: string): number => Date.parse(iso);
const ticks = (from: string, to: string, count: number): string[] =>
  shortPeriodTicks(at(from), at(to), count).map((time) => new Date(time).toISOString().slice(0, 16));

describe("a linear scale", () => {
  it("puts both ends of the domain exactly on the ends of the range", () => {
    const scale = linearScale([-4500, 4000], [272, 12]);
    expect(scale(-4500)).toBe(272);
    expect(scale(4000)).toBe(12);
  });

  it("keeps proportion inside the domain and beyond it", () => {
    const scale = linearScale([0, 10], [0, 200]);
    expect(scale(2.5)).toBe(50);
    expect(scale(-1)).toBe(-20);
    expect(scale(11)).toBeCloseTo(220, 9);
  });
});

describe("the ticks of a short period", () => {
  it("names hours when the period is one or two days", () => {
    expect(ticks("2026-01-01T00:00Z", "2026-01-02T00:00Z", 2)).toEqual([
      "2026-01-01T00:00",
      "2026-01-01T12:00",
      "2026-01-02T00:00",
    ]);
  });

  it.each([
    [20, 1],
    [8, 3],
    [4, 6],
  ])("for one day in about %i parts takes a step of %i hours", (count, hours) => {
    const found = shortPeriodTicks(at("2026-01-01"), at("2026-01-02"), count);
    expect(found).toHaveLength(24 / hours + 1);
    expect((found[1] ?? 0) - (found[0] ?? 0)).toBe((hours * DAY) / 24);
  });

  it("counts every second day from 1970, so the days named do not depend on where the period starts", () => {
    const days = ["2026-03-04", "2026-03-06", "2026-03-08", "2026-03-10", "2026-03-12", "2026-03-14"];
    expect(ticks("2026-03-03", "2026-03-15", 6)).toEqual(days.map((day) => `${day}T00:00`));
  });

  it("names every day, both ends included", () => {
    expect(ticks("2026-03-10", "2026-03-13", 3)).toEqual([
      "2026-03-10T00:00",
      "2026-03-11T00:00",
      "2026-03-12T00:00",
      "2026-03-13T00:00",
    ]);
  });

  it("names Sundays when a step is about a week", () => {
    const found = shortPeriodTicks(at("2026-01-02"), at("2026-01-30"), 4);
    expect(found.map((time) => new Date(time).getUTCDay())).toEqual([0, 0, 0, 0]);
    expect((found[1] ?? 0) - (found[0] ?? 0)).toBe(7 * DAY);
  });

  it("names the one month start when a step is about a month", () => {
    expect(ticks("2026-01-02", "2026-02-27", 2)).toEqual(["2026-02-01T00:00"]);
    expect(ticks("2026-02-01", "2026-02-28", 1)).toEqual(["2026-02-01T00:00"]);
    expect(ticks("2026-02-02", "2026-02-27", 1)).toEqual([]);
  });
});
