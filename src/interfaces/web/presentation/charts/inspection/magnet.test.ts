import { describe, expect, it } from "vitest";
import { followPointer, magnetReach, magnetX, nextSpeed } from "./magnet";

const targets = [100, 200, 300];

describe("pull toward recorded observations", () => {
  it("reaches further the faster the pointer moves", () => {
    expect(magnetReach(0)).toBe(3);
    expect(magnetReach(0.5)).toBeGreaterThan(3);
    expect(magnetReach(0.5)).toBeLessThan(10);
    expect(magnetReach(5)).toBe(10);
    expect(magnetReach(Number.NaN)).toBe(3);
  });

  it("barely moves a slow pointer and leaves it alone beyond the reach", () => {
    expect(magnetX(110, targets, 0)).toEqual({ x: 110, landed: null });
    const near = magnetX(102.5, targets, 0);
    expect(near.landed).toBeNull();
    expect(near.x).toBeGreaterThan(102.2);
    expect(near.x).toBeLessThan(102.5);
    expect(magnetX(101, targets, 0)).toEqual({ x: 100, landed: 0 });
  });

  it("lands a quick pointer that passes close to a statement", () => {
    expect(magnetX(104, targets, 2)).toEqual({ x: 100, landed: 0 });
    expect(magnetX(296, targets, 2)).toEqual({ x: 300, landed: 2 });
  });

  it("pulls less the further the pointer is from the statement", () => {
    const close = magnetX(106, targets, 2);
    const far = magnetX(9 + 100, targets, 2);
    expect(close.landed).toBeNull();
    expect(far.landed).toBeNull();
    expect(106 - close.x).toBeGreaterThan(109 - far.x);
    expect(far.x).toBeLessThan(109);
  });

  it("chooses the nearer neighbour and copes with no observations", () => {
    expect(magnetX(197, targets, 2).landed).toBe(1);
    expect(magnetX(203, targets, 2).landed).toBe(1);
    expect(magnetX(50, [], 2)).toEqual({ x: 50, landed: null });
    expect(magnetX(Number.NaN, targets, 2).landed).toBeNull();
  });

  it("never moves the reading against the pointer", () => {
    expect(followPointer(null, 104, 100)).toBe(100);
    // Landed at 100 while quick; slowing at 105 shrinks the reach, but the reading holds instead of jumping back.
    expect(followPointer({ x: 104, reading: 100 }, 105, 105)).toBe(105);
    expect(followPointer({ x: 104, reading: 100 }, 103, 103)).toBe(100);
    expect(followPointer({ x: 106, reading: 104 }, 107, 102)).toBe(104);
    expect(followPointer({ x: 106, reading: 104 }, 105, 107)).toBe(104);
    expect(followPointer({ x: 106, reading: 104 }, 106, 110)).toBe(104);
  });

  it("smooths speed and resets after a pause", () => {
    expect(nextSpeed(null, 10, 0)).toBe(0);
    const first = nextSpeed({ x: 0, at: 0, speed: 0 }, 10, 10);
    expect(first).toBeCloseTo(0.35);
    expect(nextSpeed({ x: 0, at: 0, speed: 1 }, 10, 500)).toBe(0);
  });
});
