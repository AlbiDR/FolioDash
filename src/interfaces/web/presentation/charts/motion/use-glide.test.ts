import { describe, expect, it } from "vitest";
import { CONTINUOUS_MS, continuous, glideOffset, remainingOffset, samePosition } from "./use-glide";

describe("glideOffset", () => {
  it("draws the element where it was while it is laid out where it is now", () => {
    expect(glideOffset({ x: 100, y: 40 }, { x: 160, y: 30 })).toEqual({ x: -60, y: 10 });
  });

  it("starts from where a glide still running has got to", () => {
    // Laid out at 100, drawn 20 units to the right of it; now laid out at 160.
    expect(glideOffset({ x: 100, y: 0 }, { x: 160, y: 0 }, { x: 20, y: 0 })).toEqual({ x: -40, y: 0 });
  });

  it("reports nothing to draw when the element has not moved", () => {
    expect(glideOffset({ x: 12, y: 7 }, { x: 12, y: 7 })).toBeNull();
    expect(glideOffset({ x: 12, y: 7 }, { x: 12.004, y: 7 })).toBeNull();
  });

  it("reports nothing when a carried glide lands the element exactly on its new place", () => {
    expect(glideOffset({ x: 100, y: 0 }, { x: 160, y: 0 }, { x: 60, y: 0 })).toBeNull();
  });
});

describe("samePosition", () => {
  it("treats sub-pixel differences as the same place and real moves as different", () => {
    expect(samePosition({ x: 1, y: 2 }, { x: 1.001, y: 2 })).toBe(true);
    expect(samePosition({ x: 1, y: 2 }, { x: 1.5, y: 2 })).toBe(false);
  });
});

describe("continuous", () => {
  it("draws moves that arrive within a few frames in place, and glides a separate move", () => {
    expect(continuous(Number.NEGATIVE_INFINITY, 0)).toBe(false);
    expect(continuous(1000, 1016)).toBe(true);
    expect(continuous(1000, 1000 + CONTINUOUS_MS)).toBe(false);
    expect(continuous(1000, 1400)).toBe(false);
  });
});

describe("remainingOffset", () => {
  it("leaves the share of the starting offset the eased progress has not covered", () => {
    expect(remainingOffset({ x: -60, y: 10 }, 0)).toEqual({ x: -60, y: 10 });
    expect(remainingOffset({ x: -60, y: 10 }, 0.75)).toEqual({ x: -15, y: 2.5 });
    expect(remainingOffset({ x: -60, y: 10 }, 1)).toEqual({ x: -0, y: 0 });
  });

  it("carries nothing when the glide has no progress to read", () => {
    expect(remainingOffset({ x: -60, y: 10 }, null)).toEqual({ x: 0, y: 0 });
    expect(remainingOffset({ x: -60, y: 10 }, undefined)).toEqual({ x: 0, y: 0 });
  });
});
