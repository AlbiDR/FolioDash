import { describe, expect, it } from "vitest";
import { readShape } from "./line-shape";

describe("readShape", () => {
  it("reads straight pieces and curves, and gives a vertical step no width", () => {
    expect(readShape(["M0,0L10,5L10,9C13,9 17,3 20,3"])).toHaveLength(2);
    expect(readShape(["M0,0C1,2 2,4 3,6"])[0]).toEqual({ start: 0, end: 3, y: [0, 2, 4, 6] });
    expect(readShape([""])).toEqual([]);
  });
});
