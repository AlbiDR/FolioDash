import { describe, expect, it } from "vitest";
import {
  CHECKPOINT_READ_REACH,
  CHECKPOINT_REACH,
  diamond,
  dotSize,
  DOT_KINDS,
  LATEST_RADIUS,
  LATEST_RADIUS_MANY,
} from "./chart-marks";

describe("the marks of a line chart", () => {
  it("draws a dot larger the surer its value is, and never larger than the solid dot at the end of its line", () => {
    for (const width of [290, 700])
      for (const many of [false, true]) {
        const [estimate = 0, market = 0, statement = 0] = DOT_KINDS.map((kind) => {
          const { radius, edge } = dotSize(width, kind, many);
          return radius + edge / 2;
        });
        expect(estimate).toBeGreaterThan(many ? 1.25 / 2 : 2 / 2); // Wider than the line it stands on.
        expect(market).toBeGreaterThan(estimate);
        expect(statement).toBeGreaterThan(market);
        expect(statement).toBeLessThan(many ? LATEST_RADIUS_MANY : LATEST_RADIUS);
      }
  });

  it("draws every dot smaller on a phone and on a chart of many lines", () => {
    for (const kind of DOT_KINDS) {
      expect(dotSize(290, kind).radius).toBeLessThan(dotSize(700, kind).radius);
      expect(dotSize(700, kind, true).radius).toBeLessThan(dotSize(700, kind).radius);
    }
  });

  it("keeps a checkpoint centered on its observation at both sizes", () => {
    const at = { x: 40.25, y: 12.5 };
    for (const reach of [CHECKPOINT_REACH, CHECKPOINT_READ_REACH]) {
      const numbers = [...diamond(at, reach).matchAll(/-?\d+(?:\.\d+)?/gu)].map(([text]) => Number(text));
      const xs = numbers.filter((_, index) => index % 2 === 0);
      const ys = numbers.filter((_, index) => index % 2 === 1);
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBe(at.x);
      expect((Math.min(...ys) + Math.max(...ys)) / 2).toBe(at.y);
      expect(Math.max(...xs) - at.x).toBe(reach);
    }
  });
});
