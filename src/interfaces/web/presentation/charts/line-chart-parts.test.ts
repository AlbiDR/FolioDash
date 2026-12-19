import { describe, expect, it } from "vitest";
import type { PlottedPoint, PlottedSeries } from "./line-chart-geometry";
import { missingFigure } from "./line-chart-parts";

const day = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

function line(dashed: boolean, ...days: string[]): PlottedSeries {
  const points: PlottedPoint[] = days.map((iso) => ({
    seriesId: "s",
    time: day(iso),
    value: 1,
    detail: null,
    role: null,
    x: 0,
    y: 0,
  }));
  return {
    id: "s",
    label: "S",
    dashed,
    slot: null,
    fundSlot: null,
    muted: false,
    markers: false,
    paths: [],
    areas: [],
    points,
  };
}

describe("missingFigure", () => {
  it("says money moved by the next statement for a dashed line between two statements", () => {
    expect(missingFigure(line(true, "2026-10-08", "2026-10-15"), day("2026-10-14"))).toBe(
      "Not known, money moved by 15 Oct",
    );
  });

  it("keeps Unavailable where there is no statement on both sides, or the line is not dashed", () => {
    expect(missingFigure(line(true, "2026-10-15"), day("2026-10-14"))).toBe("Unavailable");
    expect(missingFigure(line(true, "2026-10-08"), day("2026-10-14"))).toBe("Unavailable");
    expect(missingFigure(line(false, "2026-10-08", "2026-10-15"), day("2026-10-14"))).toBe("Unavailable");
    expect(missingFigure(line(true, "2026-10-08", "2026-10-15"), undefined)).toBe("Unavailable");
  });
});
