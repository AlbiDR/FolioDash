import { describe, expect, it } from "vitest";
import { demoPortfolio } from "../../../app/demo/demo-portfolio";
import { shareSegments } from "./share-segments";

describe("shareSegments", () => {
  it("lists only funds still held, in the default order, and the shares add up to one", () => {
    const segments = shareSegments(demoPortfolio("typical").funds);
    expect(segments).toHaveLength(11);
    expect(segments.map((segment) => segment.name)).not.toContain("Demo Tech Growth");
    expect(segments.reduce((sum, segment) => sum + segment.share, 0)).toBeCloseTo(1, 10);
  });

  it("gives each fund the colour slot Holdings' order gives it", () => {
    const segments = shareSegments(demoPortfolio("typical").funds);
    expect(new Set(segments.map((segment) => segment.slot)).size).toBe(segments.length);
    expect(segments[0]?.slot).toBe(1);
  });

  it("is empty when nothing is held", () => {
    expect(shareSegments(demoPortfolio("empty").funds)).toEqual([]);
  });
});
