import { describe, expect, it } from "vitest";
import { LEAST_BAR, ZERO_GAP, barShape } from "./bar-shape";

const points = (path: string): (readonly [number, number])[] => {
  const numbers = [...path.matchAll(/-?\d+(?:\.\d+)?/gu)].map(([text]) => Number(text));
  return numbers.flatMap((value, index) => (index % 2 === 0 ? [[value, numbers[index + 1] ?? Number.NaN]] : []));
};
const range = (values: readonly number[]): readonly [number, number] => [Math.min(...values), Math.max(...values)];

describe("a column of the monthly chart", () => {
  const box = { x: 10, width: 6, zero: 100, size: 40 };

  it("reaches from just off the zero line to exactly its value, up for a gain and down for a loss", () => {
    expect(range(points(barShape({ ...box, up: true })).map(([, y]) => y))).toEqual([60, 100 - ZERO_GAP]);
    expect(range(points(barShape({ ...box, up: false })).map(([, y]) => y))).toEqual([100 + ZERO_GAP, 140]);
  });

  it("is as wide as its place, and touches the value at its middle", () => {
    const drawn = points(barShape({ ...box, up: true }));
    expect(range(drawn.map(([x]) => x))).toEqual([10, 16]);
    expect(drawn).toContainEqual([13, 60]);
  });

  it("ends flat at the zero line, with its corners eased by one pixel", () => {
    const drawn = points(barShape({ ...box, up: true }));
    expect(drawn.slice(0, 3)).toEqual([
      [11, 98],
      [10, 98],
      [10, 97],
    ]);
    expect(drawn.slice(-3)).toEqual([
      [16, 97],
      [16, 98],
      [15, 98],
    ]);
  });

  it("keeps the same clear space to the line at every size and width, and is never thinner than a sliver", () => {
    for (const up of [true, false])
      for (const width of [1, 6, 22])
        for (const size of [0, 0.4, 2, 3.5, 3.6, 5, 40]) {
          const [low, high] = range(points(barShape({ ...box, width, size, up })).map(([, y]) => Math.abs(y - 100)));
          expect(low).toBe(ZERO_GAP);
          expect(high).toBeCloseTo(Math.max(size, ZERO_GAP + LEAST_BAR), 3);
        }
  });

  it("never folds a small or narrow bar over itself", () => {
    for (const width of [1, 6])
      for (const size of [0, 3.6, 5]) {
        const drawn = points(barShape({ ...box, width, size, up: true }));
        const [, , ankle, shoulder] = drawn;
        expect(ankle?.[1]).toBeGreaterThanOrEqual(shoulder?.[1] ?? Number.NaN);
        expect(range(drawn.map(([x]) => x))).toEqual([10, 10 + width]);
      }
  });
});
