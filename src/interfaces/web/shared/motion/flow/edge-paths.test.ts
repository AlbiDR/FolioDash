import { describe, expect, it } from "vitest";
import { type EdgeState, sampleEdges } from "../edge-motion";
import { type Edges, edgePaths } from "./edge-paths";

const TIMES = { front: 190, hold: 120, back: 400 };
const TRACK: Edges = [0, 700];
const still = ([start, end]: Edges): [EdgeState, EdgeState] => [
  [start, 0],
  [end, 0],
];
const run = (from: Edges, goal: Edges): Edges[] =>
  sampleEdges(edgePaths(still(from), goal, TRACK, false, TIMES), goal, 8);

describe("the two edges of a thumb", () => {
  it("lays the thumb over both choices before it closes on the new one", () => {
    const steps = run([0, 100], [300, 400]);
    expect(Math.max(...steps.map(([start, end]) => end - start))).toBeGreaterThan(380);
    expect(steps[0]).toEqual([0, 100]);
    expect(steps.at(-1)).toEqual([300, 400]);
  });

  it("holds the old choice still until it lets go", () => {
    const held = run([0, 100], [300, 400]).filter((_, index) => index * 8 < 110);
    expect(held.every(([start]) => start === 0)).toBe(true);
  });

  it("goes left exactly as it goes right", () => {
    const right = run([0, 100], [600, 700]);
    const left = run([600, 700], [0, 100]);
    expect(left).toHaveLength(right.length);
    left.forEach(([start, end], index) => {
      expect(700 - end).toBeCloseTo(right[index]?.[0] ?? NaN, 6);
      expect(700 - start).toBeCloseTo(right[index]?.[1] ?? NaN, 6);
    });
  });

  it("never leaves the track, and neither edge turns back on the way", () => {
    const steps = run([0, 100], [600, 700]);
    steps.forEach(([start, end], index) => {
      expect(start).toBeGreaterThanOrEqual(0);
      expect(end).toBeLessThanOrEqual(700);
      const before = steps[index - 1];
      if (before === undefined) return;
      // Half a pixel is less than anyone can see and more than the front edge's own settling.
      expect(start).toBeGreaterThan(before[0] - 0.5);
      expect(end).toBeGreaterThan(before[1] - 0.5);
    });
  });

  it("turns from where it is and with the speed it has when it is pressed midway", () => {
    const [first, second] = edgePaths(still([0, 100]), [600, 700], TRACK, false, TIMES);
    const midway: [EdgeState, EdgeState] = [first.at(90), second.at(90)];
    const [start, end] = edgePaths(midway, [0, 100], TRACK, true, TIMES);
    expect(start.at(0)[0]).toBeCloseTo(midway[0][0], 6);
    expect(end.at(0)[0]).toBeCloseTo(midway[1][0], 6);
    expect(end.at(0)[1]).toBeCloseTo(midway[1][1], 6);
    expect(sampleEdges([start, end], [0, 100], 8).at(-1)).toEqual([0, 100]);
  });

  it.each([
    ["onward", [600, 700]],
    ["back", [0, 100]],
  ] as const)("keeps the speed of both edges when a third choice is pressed %s", (_, third) => {
    const paths = edgePaths(still([200, 300]), [400, 500], TRACK, false, TIMES);
    // Early the front edge moves, late the back edge, and between the two both do.
    for (const time of [40, 90, 130, 160, 220, 300]) {
      const midway: [EdgeState, EdgeState] = [paths[0].at(time), paths[1].at(time)];
      edgePaths(midway, third, TRACK, true, TIMES).forEach((path, edge) => {
        const [place, speed] = midway[edge] ?? [NaN, NaN];
        expect(path.at(0)[0]).toBeCloseTo(place, 6);
        // Slower than this an edge counts as standing still.
        expect(Math.abs(path.at(0)[1] - speed)).toBeLessThan(0.02);
      });
    }
  });

  it("keeps a turn with much speed inside the track", () => {
    const long: Edges = [0, 1200];
    const paths = edgePaths(still([0, 240]), [720, 960], long, false, TIMES);
    const midway: [EdgeState, EdgeState] = [paths[0].at(40), paths[1].at(40)];
    const goal: Edges = [960, 1200];
    expect(Math.max(...sampleEdges(edgePaths(midway, goal, long, true, TIMES), goal, 8).flat())).toBe(1200);
  });

  it("takes less time for a short way", () => {
    const time = (goal: Edges): number => edgePaths(still([0, 40]), goal, TRACK, false, TIMES)[0].time;
    expect(time([40, 80])).toBeLessThan(time([300, 340]));
    expect(time([300, 340])).toBeCloseTo(520, 6);
    expect(time([900, 940])).toBeCloseTo(520, 6);
  });
});
