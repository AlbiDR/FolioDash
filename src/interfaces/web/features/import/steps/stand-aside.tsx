import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import { useReducedMotion } from "../../../shared/motion/reduced-motion";

/**
 * Lets the last part of a page leave and come back with the room it takes, as Presence does, and keeps it mounted in
 * between: what it holds, such as a file being checked, is not lost. While it is aside it can neither be seen nor used.
 */
export function StandAside(props: { readonly aside: boolean; readonly children: ComponentChildren }): JSX.Element {
  const { aside } = props;
  const reduced = useReducedMotion();
  const element = useRef<HTMLDivElement>(null);
  const [motion] = useState(() => createMotion());
  const [, redraw] = useState(0);
  // Told while rendering, so the first look of the way out is not hidden already.
  const way = useRef({ aside, moving: false, moved: false });
  if (way.current.aside !== aside) way.current = { aside, moving: !reduced, moved: true };
  const { moving, moved } = way.current;
  const arrive = (): void => {
    if (!way.current.moving) return;
    way.current.moving = false;
    redraw((count) => count + 1);
  };
  useLayoutEffect(() => {
    const parent = element.current?.parentElement;
    if (parent === null || parent === undefined) return undefined;
    if (!moving) {
      motion.stop(parent);
      return undefined;
    }
    const style = getComputedStyle(parent);
    const drawn = Number.parseFloat(style.marginBlockEnd);
    motion.stop(parent);
    const rest = Number.parseFloat(style.marginBlockEnd);
    // The gap above it goes and comes with it. No row can be less than nothing high, so the page around gives it back.
    const gap = Number.parseFloat(style.rowGap) || 0;
    const from = drawn === rest && !aside ? -gap : drawn - rest;
    const timing = timingFrom(style, "--time-notice", "--ease-morph");
    motion.play(
      parent,
      // style-allow layout-motion: the gap of a grid is given back by its lower margin, which no transform can take out of its height
      [{ marginBlockEnd: `${String(from)}px` }, { marginBlockEnd: `${String(aside ? -gap : 0)}px` }],
      { ...timing, fill: "forwards", composite: "add" },
    );
    const timeout = setTimeout(arrive, timing.duration + 100);
    return () => {
      clearTimeout(timeout);
    };
  }, [aside, moving, motion]);
  // The page around outlives this part, so the gap it gives back must not outlive it.
  useLayoutEffect(() => {
    const parent = element.current?.parentElement;
    return () => {
      if (parent !== null && parent !== undefined) motion.stop(parent);
    };
  }, [motion]);
  return (
    <div
      ref={element}
      class="presence"
      data-present={!aside}
      data-initial={!moved}
      data-settled={!moving}
      hidden={aside && !moving}
      inert={aside}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && event.propertyName === "grid-template-rows") arrive();
      }}
    >
      <div class="presence-content">{props.children}</div>
    </div>
  );
}
