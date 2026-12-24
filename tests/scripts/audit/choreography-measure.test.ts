import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { MEASURE, type Measured } from "../../../scripts/audit/choreography-measure.ts";
import { choreographyProblems } from "../../../scripts/audit/choreography-policy.ts";

// The page's side of the audit, run against a stand-in for the page. Only what MEASURE reads is modeled: Chrome reports a
// scroll-driven animation's end as a CSSNumericValue, an object that becomes NaN as a number and prints "100%".
const percent = { toString: () => "100%" };
class DocumentTimeline {
  readonly currentTime = 0;
}
class ViewTimeline {
  readonly currentTime = percent;
}
class CSSTransition {
  readonly transitionProperty = "color";
}
class CSSAnimation {
  readonly playState = "running";
  readonly effect: unknown;
  constructor(
    readonly animationName: string,
    readonly timeline: unknown,
    endTime: unknown,
    visible = true,
  ) {
    this.effect = {
      target: { tagName: "DIV", getAttribute: () => animationName, checkVisibility: () => visible },
      pseudoElement: null,
      getComputedTiming: () => ({ endTime }),
    };
  }
}
const timed = (name: string, end: unknown, visible = true) =>
  new CSSAnimation(name, new DocumentTimeline(), end, visible);
const scrolled = (name: string) => new CSSAnimation(name, new ViewTimeline(), percent);

/** What the audit receives: Chrome's protocol sends a value as JSON, which has no NaN and writes null instead. */
const measure = (...animations: readonly CSSAnimation[]): Measured =>
  JSON.parse(
    JSON.stringify(
      runInNewContext(MEASURE, {
        document: { getAnimations: () => animations, querySelectorAll: () => [] },
        CSSAnimation,
        CSSTransition,
        DocumentTimeline,
      }),
    ),
  ) as Measured;

describe("the time an arrival takes", () => {
  it("is the end of the last time-driven animation, wherever a scroll-driven one stands among them", () => {
    const [early, late, share] = [timed("rise", 400), timed("chart-rise", 793), scrolled("holdings-share-dock")];
    expect(measure(share, early, late).settle).toBe(793);
    expect(measure(early, share, late).settle).toBe(793);
    expect(measure(early, late, share).settle).toBe(793);
  });
  it("still counts the scroll-driven animation as motion on the page", () => {
    const { kinds, elements, loops, names } = measure(timed("rise", 400), scrolled("holdings-share-dock"));
    expect({ kinds, elements, loops, names }).toEqual({
      kinds: 2,
      elements: 2,
      loops: 0,
      names: ["holdings-share-dock", "rise"],
    });
  });
  it("counts an endless animation as a loop, and leaves out what nobody can see", () => {
    const { kinds, settle, loops } = measure(timed("rise", 400), timed("spin", Infinity), timed("closed", 5000, false));
    expect({ kinds, settle, loops }).toEqual({ kinds: 2, settle: 400, loops: 1 });
  });
  it("fails a slow arrival on a page that also has a scroll-driven animation", () => {
    const measured = { "overview:enter": measure(timed("rise", 5000), scrolled("holdings-share-dock")) };
    const ceilings = { "overview:enter": { kinds: 2, elements: 2, settle: 793, loops: 0 } };
    expect(choreographyProblems(measured, ceilings)).toEqual(["choreography-settle overview:enter: 5000 > 793"]);
  });
  it.each([undefined, null, Number.NaN, percent])("fails when a time-driven animation ends at %s", (end) => {
    const measured = { "overview:enter": measure(timed("odd", end), timed("rise", 400)) };
    const ceilings = { "overview:enter": { kinds: 2, elements: 2, settle: 793, loops: 0 } };
    expect(choreographyProblems(measured, ceilings)).toEqual([
      "choreography-unreadable overview:enter: settle is null",
    ]);
  });
});
