import { describe, expect, it } from "vitest";
import { chartArrivalClass, chartArrivalOrder } from "./recipe";

describe("chart arrival recipes", () => {
  it("exposes only the named chart recipe classes", () => {
    expect(chartArrivalClass("bar")).toBe("motion-bar-rise");
    expect(chartArrivalClass("marker")).toBe("motion-marker-arrive");
    expect(chartArrivalClass("segment")).toBe("motion-share-segment");
    expect(chartArrivalClass("rise")).toBe("motion-fund-rise");
  });

  it("normalizes visual ordering without owning timing", () => {
    expect(chartArrivalOrder(3.8)).toEqual({ "--motion-index": 3 });
    expect(chartArrivalOrder(-2)).toEqual({ "--motion-index": 0 });
  });
});
