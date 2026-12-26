import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../shared/motion/animate";
import { type LeavingRow, mergeLeaving } from "../../shared/motion/leaving-rows";
import { prefersReducedMotion } from "../../shared/motion/reduced-motion";

type Leaving<T> = Parameters<typeof mergeLeaving<T>>[3];

/** The line under a row is part of its height, however little of the row is left, so a closed row gives it back. */
const LINE = 1;

/** A row whose room is open by `part` of its `full` height. */
function openBy(part: number, full: number): Keyframe {
  // style-allow layout-motion: the row's own height is the change, so what is below it moves with it on every frame
  return {
    height: `${String(part * full)}px`,
    marginBottom: `${String((part - 1) * LINE)}px`,
    overflow: "clip",
    opacity: part,
  };
}

/**
 * The rows to draw in `list`, one element for each. One that joins the others opens its room and one that goes closes it,
 * by real layout and on the clock of a notice, so the list and the messages around it move as one. Turned round midway a
 * row goes on from where it is. The first rows come with their list, and the last go with it.
 */
export function useRowRoom<T>(
  list: RefObject<HTMLElement | null>,
  items: readonly T[],
  keyOf: (item: T) => string,
): readonly LeavingRow<T>[] {
  const [motion] = useState(() => createMotion());
  const [, redraw] = useState(0);
  const last = useRef<{ items: readonly T[]; leaving: Leaving<T> }>({ items: [], leaving: new Map() });
  const { rows, ghosts } = mergeLeaving(
    items,
    last.current.items,
    keyOf,
    last.current.leaving,
    items.length > 0 && !prefersReducedMotion(),
  );
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { items, leaving: ghosts };
    if (before.items.length === 0) return;
    const had = new Set(before.items.map(keyOf));
    rows.forEach((row, index) => {
      const key = keyOf(row.item);
      const element = list.current?.children[index];
      if (element === undefined || had.has(key) !== row.leaving) return;
      const drawn = element.getBoundingClientRect().height;
      motion.stop(element);
      const full = element.getBoundingClientRect().height;
      if (full === 0) return;
      const from = row.leaving || before.leaving.has(key) ? Math.min(1, drawn / full) : 0;
      const to = row.leaving ? 0 : 1;
      const timing = timingFrom(getComputedStyle(element), "--time-notice", "--ease-morph");
      const animation = motion.play(element, [openBy(from, full), openBy(to, full)], {
        ...timing,
        duration: timing.duration * Math.abs(to - from),
        fill: row.leaving ? "forwards" : "none",
      });
      if (!row.leaving) return;
      const gone = (): void => {
        last.current.leaving = new Map([...last.current.leaving].filter(([other]) => other !== key));
        redraw((count) => count + 1);
      };
      if (animation === null) gone();
      else animation.finished.then(gone, () => undefined);
    });
  });
  return rows;
}
