/** The steepest the morph curve (cubic-bezier(0.37, 0, 0.63, 1)) runs, as a multiple of a straight slide, with slack. */
export const STEEPEST = 2;

/** What a slide's samples show: how many distinct values it passed, how many it had to, and every way it fell short. */
export interface SlideJudgement {
  readonly distinct: number;
  readonly needed: number;
  readonly problems: readonly string[];
}

/**
 * A slide moves continuously: it passes through many values and never jumps further in a frame than the time that frame
 * took allows. The reading is by time, not by frame count, because a slide is a function of the page's time, so a runner
 * that draws a frame in a tenth of a second moves a third of the way in it without anything having snapped. A snap is
 * still caught: a jump the elapsed time cannot explain, at any frame rate.
 *
 * `values` and `times` are one sample per drawn frame, the first taken before the slide moves, so the first jump is
 * judged too. `duration` is the slide's own time in the same unit as `times`. The distinct values a slide can pass
 * through are limited by how often the page drew, so the number needed follows the slowest frame seen, between 3 (a
 * snap passes through two) and 8 (a runner that draws at its usual rate passes through many more).
 */
export function judgeSteadySlide(
  label: string,
  values: readonly number[],
  times: readonly number[],
  duration: number,
): SlideJudgement {
  const gaps = times.slice(1).map((time, index) => time - (times[index] ?? time));
  const distinct = new Set(values.map((value) => Math.round(value))).size;
  const needed = Math.min(8, Math.max(3, Math.floor(duration / Math.max(...gaps, 1))));
  const problems: string[] = [];
  if (distinct < needed) {
    problems.push(
      `${label} passes through ${String(distinct)} values (${String(needed)} needed), so it moves continuously`,
    );
  }
  const total = Math.abs((values.at(-1) ?? 0) - (values[0] ?? 0));
  values.slice(1).forEach((value, index) => {
    const jump = Math.abs(value - (values[index] ?? 0));
    const allowed = total * Math.min(1, (STEEPEST * (gaps[index] ?? 0)) / duration) + 1;
    if (jump > allowed) {
      problems.push(
        `${label} jumps ${String(Math.round(jump))}px of ${String(Math.round(total))}px in one ${String(Math.round(gaps[index] ?? 0))}ms frame`,
      );
    }
  });
  return { distinct, needed, problems };
}
