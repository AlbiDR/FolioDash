import { describe, expect, it } from "vitest";
import { RING_MAX_STATEMENTS, isValueLine, nearestTime, seriesClass, statementRings } from "./line-chart-layout";

const line = (times: readonly number[], kind: { dashed?: boolean; muted?: boolean; markers?: boolean } = {}) => ({
  dashed: kind.dashed === true,
  muted: kind.muted === true,
  markers: kind.markers === true,
  points: times.map((time) => ({ time })),
});
const days = (from: number, count: number): number[] => Array.from({ length: count }, (_, index) => from + index);

describe("statement rings", () => {
  it("rings every value line of a history of at most 24 statements", () => {
    expect(statementRings([line(days(0, RING_MAX_STATEMENTS))])).toBe(true);
    expect(statementRings([line(days(0, RING_MAX_STATEMENTS + 1))])).toBe(false);
  });

  it("rings every point of a chart whose reader chooses the granularity, however many", () => {
    expect(statementRings([line(days(0, RING_MAX_STATEMENTS * 20))], "always")).toBe(true);
    expect(statementRings([line(days(0, RING_MAX_STATEMENTS * 20))], "auto")).toBe(false);
  });

  it("counts the chart's whole history, so a short line beside a long one is not ringed alone", () => {
    const long = line(days(0, 20));
    const late = line(days(15, 10));
    expect(statementRings([long, late])).toBe(false);
    expect(statementRings([line(days(0, 12)), line(days(6, 12))])).toBe(true);
  });

  it("leaves net invested, quiet companions and checkpoints out of the count", () => {
    const value = line(days(0, 20));
    expect(
      statementRings([
        value,
        line(days(100, 20), { dashed: true }),
        line(days(200, 20), { muted: true }),
        line(days(300, 20), { markers: true }),
      ]),
    ).toBe(true);
    expect(
      [value, line([], { dashed: true }), line([], { muted: true }), line([], { markers: true })].map(isValueLine),
    ).toEqual([true, false, false, false]);
  });
});

describe("series colour class", () => {
  it("follows the position of an ordinary series and repeats after eight", () => {
    expect(seriesClass(1, { slot: null, fundColor: null, dashed: false })).toBe("series-1");
    expect(seriesClass(4, { slot: null, fundColor: null, dashed: true })).toBe("series-1 dashed");
  });

  it("takes a fund's own colour whatever the series' position", () => {
    expect(seriesClass(0, { slot: 5, fundColor: { kind: "held", of: 24, slot: 12 }, dashed: false })).toBe("fund-held");
    expect(seriesClass(7, { slot: null, fundColor: { kind: "held", of: 24, slot: 12 }, dashed: false })).toBe(
      "fund-held",
    );
  });
});

describe("nearestTime", () => {
  it("picks the time whose point is closest, and nothing when there are no points", () => {
    const points = new Map([
      [10, 100],
      [20, 200],
      [30, 300],
    ]);
    expect(nearestTime(points, 240)).toBe(20);
    expect(nearestTime(points, 260)).toBe(30);
    expect(nearestTime(new Map(), 5)).toBeNull();
  });
});
