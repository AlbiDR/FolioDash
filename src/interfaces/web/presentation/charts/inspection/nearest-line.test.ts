import { describe, expect, it } from "vitest";
import type { PlottedSeries } from "../line-chart-geometry";
import { nearestLine } from "./nearest-line";

const TIMES = [0, 1, 2, 3];

/** A line through [time, height] pairs, ten units of width a time. */
function line(id: string, at: readonly (readonly [number, number])[], kind: Partial<PlottedSeries> = {}) {
  const points = at.map(([time, y]) => ({ seriesId: id, time, value: y, detail: null, role: null, x: time * 10, y }));
  return { id, muted: false, dashed: false, markers: false, ...kind, points } as unknown as PlottedSeries;
}

describe("the line a pointer reads", () => {
  const level = line("level", [
    [0, 10],
    [1, 10],
    [2, 10],
    [3, 10],
  ]);
  const sold = line("sold", [
    [0, 40],
    [1, 40],
    [2, 100],
  ]);

  it("is the nearest one at that time", () => {
    expect(nearestLine([level, sold], TIMES, 0, { x: 0, y: 12 })).toBe("level");
    expect(nearestLine([level, sold], TIMES, 0, { x: 0, y: 38 })).toBe("sold");
  });

  it("follows the steep fall of a sale, not only its two ends", () => {
    const low = line("low", [
      [0, 75],
      [1, 75],
      [2, 60],
      [3, 60],
    ]);
    // Halfway down the fall, nearer in height to the other line's point than to either end of its own.
    expect(nearestLine([low, sold], TIMES, 2, { x: 17, y: 82 })).toBe("sold");
  });

  it("leaves out a line that has ended, a companion line and checkpoint markers", () => {
    const companion = line("companion", [[3, 90]], { muted: true });
    const checkpoint = line("checkpoint", [[3, 90]], { markers: true });
    expect(nearestLine([level, sold, companion, checkpoint], TIMES, 3, { x: 30, y: 90 })).toBe("level");
    expect(nearestLine([sold], TIMES, 3, { x: 30, y: 90 })).toBeNull();
  });

  it("does not read across a gap, and takes the line drawn on top of two as near", () => {
    const gapped = line("gapped", [
      [0, 50],
      [2, 90],
    ]);
    expect(nearestLine([gapped, level], TIMES, 0, { x: 10, y: 70 })).toBe("gapped");
    expect(nearestLine([line("near", [[0, 48]]), gapped], TIMES, 0, { x: 5, y: 60 })).toBe("gapped");
    expect(nearestLine([level, line("above", [[1, 10]])], TIMES, 1, { x: 10, y: 10 })).toBe("above");
  });

  it("stays on the line it reads while the pointer trembles halfway to another", () => {
    const read = (y: number, held: string) => nearestLine([level, sold], TIMES, 0, { x: 0, y }, held);
    expect([24, 26, 25].map((y) => read(y, "level"))).toEqual(["level", "level", "level"]);
    expect([24, 26, 25].map((y) => read(y, "sold"))).toEqual(["sold", "sold", "sold"]);
    expect([read(28, "level"), read(22, "sold")]).toEqual(["sold", "level"]);
  });

  it("names each of three close lines on the way through, and the one the pointer is on", () => {
    const close = [10, 12, 14].map((y) => line(`at ${String(y)}`, [[0, y]]));
    let held: string | null = null;
    const seen = Array.from({ length: 25 }, (_, step) => {
      held = nearestLine(close, [0], 0, { x: 0, y: 9 + step / 4 }, held);
      return held;
    });
    expect([...new Set(seen)]).toEqual(["at 10", "at 12", "at 14"]);
    expect(nearestLine(close, [0], 0, { x: 0, y: 12 }, "at 10")).toBe("at 12");
  });
});
