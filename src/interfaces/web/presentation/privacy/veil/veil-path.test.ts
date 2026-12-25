import { describe, expect, it } from "vitest";
import { passing, pastFrom, veilEasing, veilPath } from "./veil-path";

const every = (time: number) => Array.from({ length: time + 1 }, (_, at) => at);

describe("the way between a figure and its mask", () => {
  it("reaches its goal in its time and never passes it, in either direction", () => {
    const hide = veilPath([0, 0], 1, 680);
    const show = veilPath([1, 0], 0, 520);
    expect(hide.at(680)[0]).toBeCloseTo(1, 2);
    expect(show.at(520)[0]).toBeCloseTo(0, 2);
    expect(Math.max(...every(680).map((at) => hide.at(at)[0]))).toBeLessThan(1.001);
    expect(Math.min(...every(520).map((at) => show.at(at)[0]))).toBeGreaterThan(-0.001);
  });
  it("turns round from the part and the speed it has", () => {
    const [part, speed] = veilPath([1, 0], 0, 520).at(200);
    const back = veilPath([part, speed], 1, 680);
    expect(back.at(0)[0]).toBeCloseTo(part, 6);
    expect(back.at(0)[1]).toBeCloseTo(speed, 6);
  });
  it("stands still for as long as it waits", () => {
    const path = veilPath([1, 0], 0, 520, 60);
    expect(path.time).toBe(580);
    expect(path.at(59)).toEqual([1, 0]);
    expect(path.at(200)[0]).toBeLessThan(1);
  });
  it("knows when it is past a part for good, and can end its easing there", () => {
    const path = veilPath([0, 0.002], 1, 680);
    const flat = pastFrom(path, 0.62);
    expect(flat).toBeLessThan(200);
    expect(path.at(flat)[0]).toBeGreaterThanOrEqual(0.62);
    expect(path.at(flat - 12)[0]).toBeLessThan(0.62);
    const last = Number(veilEasing(path, 1, flat).slice("linear(".length, -1).split(",").at(-1));
    expect(last).toBeCloseTo(path.at(flat)[0], 3);
  });
  it("finds where it passes a part, and ends its easing exactly at the goal", () => {
    const path = veilPath([0, 0], 1, 680);
    expect(passing(path, 0.5)[0]).toBeCloseTo(0.5, 3);
    expect(veilEasing(path, 1)).toMatch(/^linear\(0,.*,1\)$/);
    expect(veilEasing(veilPath([1, 0], 0, 520), 0)).toMatch(/^linear\(1,.*,0\)$/);
  });
});
