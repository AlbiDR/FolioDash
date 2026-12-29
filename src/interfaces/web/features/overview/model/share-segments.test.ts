import { describe, expect, it } from "vitest";
import { demoPortfolio } from "../../../app/demo/demo-portfolio";
import { shareSegments } from "./share-segments";

describe("shareSegments", () => {
  it("lists only funds still held, in the default order, and the shares add up to one", () => {
    const segments = shareSegments(demoPortfolio("typical").funds);
    expect(segments).toHaveLength(8);
    expect(segments.map((segment) => segment.name)).not.toContain("Tech Growth");
    expect(segments.reduce((sum, segment) => sum + segment.share, 0)).toBeCloseTo(1, 10);
  });

  it("gives each held fund a color of its own, and never a gray", () => {
    const segments = shareSegments(demoPortfolio("typical").funds);
    expect(new Set(segments.map(({ color }) => JSON.stringify(color))).size).toBe(segments.length);
    expect(segments.every(({ color }) => color?.kind === "held")).toBe(true);
    expect(segments[0]?.color).toEqual({ kind: "held", of: 8, slot: 1 });
  });

  it("is empty when nothing is held", () => {
    expect(shareSegments(demoPortfolio("empty").funds)).toEqual([]);
  });

  it("gives a sold fund no share, and the held ones shares that add up to the whole", () => {
    const { funds } = demoPortfolio("typical");
    const sold = funds.filter((fund) => fund.status === "closed");
    expect(sold.length).toBeGreaterThan(0);
    expect(sold.map((fund) => fund.latest?.share)).toEqual(sold.map(() => null));
    expect(funds.reduce((sum, fund) => sum + (fund.latest?.share ?? 0), 0)).toBeCloseTo(1, 9);
  });
});
