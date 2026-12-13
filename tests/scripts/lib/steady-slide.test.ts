import { describe, expect, it } from "vitest";
import { judgeSteadySlide } from "../../../scripts/lib/steady-slide.ts";

const DURATION = 450;

/** A slide of `change` pixels sampled every `gap` milliseconds on the morph curve's own shape, first sample at 0, until its end. */
function slide(change: number, gap: number): { values: number[]; times: number[] } {
  const times: number[] = [];
  const values: number[] = [];
  for (let time = 0; time <= DURATION; time += gap) {
    times.push(time);
    values.push(1000 - change * (0.5 - 0.5 * Math.cos((Math.PI * time) / DURATION)));
  }
  return { values, times };
}

describe("a slide judged by time, not by frame count", () => {
  it("passes a runner that draws at the usual rate and needs many values", () => {
    const { values, times } = slide(121, 17);
    const judged = judgeSteadySlide("chart", values, times, DURATION);
    expect(judged.problems).toStrictEqual([]);
    expect(judged.needed).toBe(8);
    expect(judged.distinct).toBeGreaterThanOrEqual(8);
  });

  it("passes a slow runner that draws only a few frames, as CI did with 7 widths on frames 70 ms apart", () => {
    const { values, times } = slide(121, 75);
    const judged = judgeSteadySlide("chart", values, times, DURATION);
    expect(judged.distinct).toBe(7);
    expect(judged.needed).toBe(6);
    expect(judged.problems).toStrictEqual([]);
  });

  it("asks for at least three values however slow the frames, because a snap passes through two", () => {
    const judged = judgeSteadySlide("chart", [1000, 940, 879], [0, 600, 1200], DURATION);
    expect(judged.needed).toBe(3);
    expect(judged.problems).toStrictEqual([]);
  });

  it("fails a snap: one jump of the whole change in one frame", () => {
    const judged = judgeSteadySlide("chart", [1000, 879], [0, 17], DURATION);
    expect(judged.problems).toHaveLength(2);
    expect(judged.problems[0]).toContain("passes through 2 values (8 needed)");
    expect(judged.problems[1]).toContain("jumps 121px of 121px in one 17ms frame");
  });

  it("fails a frame that jumps further than its own time explains, among many small steps", () => {
    const { values, times } = slide(121, 17);
    const index = 10;
    const jumped = values.map((value, at) => (at >= index ? value - 60 : value));
    const judged = judgeSteadySlide("chart", jumped, times, DURATION);
    expect(judged.problems.some((problem) => problem.includes("in one 17ms frame"))).toBe(true);
  });

  it("allows a long frame the share of the slide its own time explains", () => {
    // One 120 ms frame moves 57 of 121 px: the morph curve at its steepest covers about 1.6 times a straight slide.
    const judged = judgeSteadySlide(
      "chart",
      [1000, 991, 982, 973, 964, 955, 898, 889, 880, 879],
      [0, 17, 34, 51, 68, 85, 205, 222, 239, 256],
      DURATION,
    );
    expect(judged.problems).toStrictEqual([]);
  });
});
