import { describe, expect, it } from "vitest";
import { barShape } from "./bar-shape";

const points = (path: string): (readonly [number, number])[] => {
  const numbers = [...path.matchAll(/-?\d+(?:\.\d+)?/gu)].map(([text]) => Number(text));
  return numbers.flatMap((value, index) => (index % 2 === 0 ? [[value, numbers[index + 1] ?? Number.NaN]] : []));
};
const range = (values: readonly number[]): readonly [number, number] => [Math.min(...values), Math.max(...values)];

describe("a column of the monthly chart", () => {
  const box = { x: 10, width: 6, zero: 100, size: 40 };

  it("reaches from the zero line to exactly its value, up for a gain and down for a loss", () => {
    expect(range(points(barShape({ ...box, up: true })).map(([, y]) => y))).toEqual([60, 100]);
    expect(range(points(barShape({ ...box, up: false })).map(([, y]) => y))).toEqual([100, 140]);
  });

  it("is as wide as its place, and touches the value at its middle", () => {
    const drawn = points(barShape({ ...box, up: true }));
    expect(range(drawn.map(([x]) => x))).toEqual([10, 16]);
    expect(drawn).toContainEqual([13, 60]);
  });

  it("keeps square corners on the zero line", () => {
    const drawn = points(barShape({ ...box, up: true }));
    expect(drawn[0]).toEqual([10, 100]);
    expect(drawn.at(-1)).toEqual([16, 100]);
  });

  it("never rounds a small bar past its own zero line", () => {
    const drawn = points(barShape({ ...box, size: 1.5, up: true }));
    expect(range(drawn.map(([, y]) => y))).toEqual([98.5, 100]);
    expect(drawn[1]).toEqual([10, 99.25]);
  });
});
