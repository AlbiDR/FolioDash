import { describe, expect, it } from "vitest";
import type { EstimatedGapPath } from "./estimated-gap";
import { restOnRecorded } from "./use-filled-line";

const gap: EstimatedGapPath = {
  start: 10,
  middle: 15,
  end: 20,
  startCents: 100,
  middleCents: 150,
  beforeCashCents: 200,
  endCents: 200,
};
const times = [0, 10, 20, 60];

describe("restOnRecorded", () => {
  it("reads a recorded day as it is", () => {
    expect(restOnRecorded([gap], times, 10)).toBe(10);
  });

  it("reads a day inside an estimated gap as it is", () => {
    expect(restOnRecorded([gap], times, 14)).toBe(14);
  });

  it("moves a day with no estimate to the nearest recorded time", () => {
    expect(restOnRecorded([gap], times, 28)).toBe(20);
    expect(restOnRecorded([gap], times, 45)).toBe(60);
    expect(restOnRecorded([gap], times, 3)).toBe(0);
  });

  it("reads every day as it is when the chart offers no estimates", () => {
    expect(restOnRecorded(undefined, times, 28)).toBe(28);
  });
});

describe("a pointer between published prices", () => {
  const DAY = 86_400_000;
  // From Monday 5 to Monday 19 January 2026, with prices on two Fridays and the Wednesday after the first.
  const monday = Date.UTC(2026, 0, 5);
  const day = (offset: number) => ({ time: monday + offset * DAY, cents: 100, priced: 1, held: 1, real: 1 });
  const days = [day(4), day(9), day(11)];
  const path: EstimatedGapPath = { ...gap, start: monday, middle: monday + 7 * DAY, end: monday + 14 * DAY, days };
  const read = (offset: number, paths = [{ ...path, known: days }]): number =>
    (restOnRecorded(paths, [monday, monday + 14 * DAY], monday + offset * DAY) - monday) / DAY;

  it("reads every day as it is, a weekend between two prices too", () => {
    expect([2, 4, 5, 6, 12, 13].map((offset) => read(offset))).toEqual([2, 4, 5, 6, 12, 13]);
  });

  it("rests on the estimate of a month or week that has no point", () => {
    const thinned = [{ ...path, days: [day(11)], known: days, estimates: [monday + 4 * DAY] }];
    expect([1, 3, 6, 9].map((offset) => read(offset, thinned))).toEqual([0, 4, 4, 11]);
  });

  it("rests on the points alone, also where no price is known, once the step leaves days out", () => {
    const thinned = [{ ...path, days: [day(11)], known: days }];
    expect([2, 4, 9, 13].map((offset) => read(offset, thinned))).toEqual([0, 0, 11, 14]);
    const older = { ...gap, start: monday - 30 * DAY, middle: monday - 15 * DAY, end: monday, days: [], known: [] };
    const stops = [monday - 30 * DAY, monday, monday + 14 * DAY];
    expect((restOnRecorded([older, ...thinned], stops, monday - 20 * DAY) - monday) / DAY).toBe(-30);
  });
});
