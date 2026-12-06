import { describe, expect, it } from "vitest";
import { nearestPoint, trailGeometry } from "./trail-geometry";

const DAY = 86_400_000;

describe("change trail geometry", () => {
  it("keeps time proportional and zero inside the range", () => {
    const geometry = trailGeometry([
      { time: 0, value: 0 },
      { time: DAY, value: -100 },
      { time: 4 * DAY, value: 300 },
    ]);
    expect(geometry?.points.map((point) => point.x)).toEqual([0, 25, 100]);
    // 300 at the top, -100 at the bottom: zero sits three quarters of the way down.
    expect(geometry?.points.map((point) => point.y)).toEqual([75, 100, 0]);
    expect(geometry?.zeroY).toBe(75);
    expect(geometry?.line).toBe("M0,75L25,100L100,0");
    expect(geometry?.area).toBe("M0,75L25,100L100,0L100,75L0,75Z");
  });

  it("places a target before the opening statement on the same time scale", () => {
    const geometry = trailGeometry(
      [
        { time: 2 * DAY, value: 0 },
        { time: 10 * DAY, value: 50 },
      ],
      0,
    );
    expect(geometry?.targetX).toBe(0);
    expect(geometry?.points[0]?.x).toBe(20);
    expect(
      trailGeometry(
        [
          { time: 0, value: 0 },
          { time: DAY, value: 5 },
        ],
        0,
      )?.targetX,
    ).toBeNull();
  });

  it("draws nothing without a span and keeps a flat change on the zero line", () => {
    expect(trailGeometry([{ time: 0, value: 0 }])).toBeNull();
    expect(trailGeometry([])).toBeNull();
    const flat = trailGeometry([
      { time: 0, value: 0 },
      { time: DAY, value: 0 },
    ]);
    expect(flat?.points.map((point) => point.y)).toEqual([50, 50]);
  });

  it("lays out inside a frame in the plot's own units", () => {
    const geometry = trailGeometry(
      [
        { time: 0, value: 0 },
        { time: DAY, value: -100 },
        { time: 4 * DAY, value: 300 },
      ],
      null,
      { left: 6, right: 206, top: 6, bottom: 46 },
    );
    expect(geometry?.points.map((point) => point.x)).toEqual([6, 56, 206]);
    expect(geometry?.points.map((point) => point.y)).toEqual([36, 46, 6]);
    expect(geometry?.zeroY).toBe(36);
  });

  it("lands a pointer on the nearest recorded statement", () => {
    const points = [
      { x: 0, y: 0, value: 0 },
      { x: 40, y: 0, value: 0 },
      { x: 100, y: 0, value: 0 },
    ];
    expect(nearestPoint(points, 15)).toBe(0);
    expect(nearestPoint(points, 25)).toBe(1);
    expect(nearestPoint(points, 80)).toBe(2);
  });
});
