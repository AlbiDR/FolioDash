import { useLayoutEffect, useMemo } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";

/** How wide the two lists must have, in rem, to sit side by side. */
const SIDE_BY_SIDE = 47.5;
/** The share of the move at which the second list has cleared the first. */
const CLEARED = 0.45;

/**
 * Two lists side by side where their box has room, one under the other where it has not. A list alone always takes the
 * whole box. This alone decides, by setting
 * `data-split`: a second rule elsewhere could disagree with it and leave one list without its heading.
 *
 * Crossing the width moves the same two tables in two beats, so neither crosses the other: the second clears downward,
 * then both widen, and the way back is that path in reverse. Real widths move, so the columns lay out on every frame.
 */
export function useSplitLists(box: { readonly current: HTMLDivElement | null }, redrawn: string): void {
  const motion = useMemo(() => createMotion(), []);
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    const sideBySide = (): boolean =>
      element.childElementCount > 1 &&
      element.clientWidth >= SIDE_BY_SIDE * parseFloat(getComputedStyle(document.documentElement).fontSize);
    let split = sideBySide();
    element.toggleAttribute("data-split", split);
    // Splitting restyles the rows' corners and edges. They are read first and the rows may move only from here on, so
    // opening the page animates none of them.
    element.getBoundingClientRect();
    element.setAttribute("data-laid-out", "");
    let again = 0;
    const observer = new ResizeObserver(() => {
      if (sideBySide() === split) return;
      split = !split;
      // The move changes this box's own height, which the observer would report within the same frame and give up on.
      observer.disconnect();
      again = requestAnimationFrame(() => {
        observer.observe(element);
      });
      const parts = [...element.querySelectorAll<HTMLElement>(":scope > *")];
      // The rows are what is watched, so a heading that comes or goes is part of the distance they travel.
      // Places are taken from the box itself: a card that shortens near the end of a page scrolls it under the person,
      // and places on the screen would then count that scroll as distance the lists travelled.
      const read = () => {
        const whole = element.getBoundingClientRect();
        return {
          height: whole.height,
          boxes: parts.map((part) => {
            const rows = (part.querySelector("tbody") ?? part).getBoundingClientRect();
            return {
              left: rows.left - whole.left,
              top: rows.top - whole.top,
              width: part.getBoundingClientRect().width,
            };
          }),
        };
      };
      const from = read();
      // A move still running is in what was just read, so the new one starts where the lists are drawn. It is ended before
      // the new places are read, or they would be read under it (R4, turn from where it is).
      for (const part of [element, ...parts]) motion.stop(part);
      element.toggleAttribute("data-split", split);
      const to = read();
      const style = getComputedStyle(element);
      const { duration, easing } = timingFrom(style, "--time-page", "--ease-morph");
      const timing = {
        duration: 1.4 * duration,
        easing: "linear",
        fill: "backwards" as const,
      };
      const beats = (first: Keyframe, middle: Keyframe, last: Keyframe): Keyframe[] => [
        { ...first, easing },
        { ...middle, offset: CLEARED, easing },
        last,
      ];
      const joining = !split;
      parts.forEach((part, index) => {
        const before = from.boxes[index];
        const after = to.boxes[index];
        if (before === undefined || after === undefined) return;
        const dx = before.left - after.left;
        const dy = before.top - after.top;
        // style-allow layout-motion: the lists change width as real layout, so their columns lay out on every frame.
        const at = (x: number, y: number, width: number): Keyframe => ({
          transform: `translate(${String(x)}px, ${String(y)}px)`,
          width: `${String(width)}px`,
        });
        const middle = joining ? at(dx, 0, before.width) : at(0, dy, after.width);
        motion.play(part, beats(at(dx, dy, before.width), middle, at(0, 0, after.width)), timing);
      });
      // style-allow layout-motion: the card grows with the list that drops below it.
      const height = (value: number): Keyframe => ({
        height: `${String(value)}px`,
      });
      motion.play(
        element,
        beats(height(from.height), height(joining ? to.height : from.height), height(to.height)),
        timing,
      );
    });
    observer.observe(element);
    return () => {
      cancelAnimationFrame(again);
      observer.disconnect();
    };
  }, [box, motion, redrawn]);
}
