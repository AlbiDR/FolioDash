import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../shared/motion/animate";
import { watchSheet } from "./sheet-intent";

/** How far behind the sheet its content sets off, in pixels: it catches up as the sheet lands. */
const LAG = 16;
/** A way turned round takes its part of the time, and never less than this part, so a short one is still seen. */
const SHORTEST = 0.45;

/** It leaves in this part of the time it took to come, as `--time-exit` has it, which a script cannot read. */
const LEAVING = 0.65;

const placeOf = (transform: string): number => (transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m41);

/**
 * The hidden sidebar as a sheet over the page, which does not move. When it comes and goes is sheet-intent.ts; this is how:
 * it travels as one solid piece from behind the window's edge, on the curve of everything that travels, and its content
 * lands a moment after it. Turned round on the way it goes on from where it is drawn.
 */
export function useSidebarSheet(
  navigation: RefObject<HTMLElement | null>,
  edge: RefObject<HTMLElement | null>,
  hidden: boolean,
): boolean {
  const [out, setOut] = useState(false);
  const [motion] = useState(createMotion);
  const over = hidden && out;
  const last = useRef(over);
  const nav = navigation.current;
  // Read while rendering: the sidebar is still drawn where it was.
  const style = last.current === over || nav === null ? null : getComputedStyle(nav);
  const drawn = style && { transform: style.transform, opacity: style.opacity };

  useLayoutEffect(() => {
    last.current = over;
    if (nav === null || drawn === null) return;
    motion.stop(nav);
    for (const part of nav.children) motion.stop(part);
    // Kept open or shown by the toggle, it goes on as the page's own (sidebar-slide.ts).
    if (!hidden) return;
    const rest = getComputedStyle(nav);
    const { transform, opacity } = rest;
    const from = placeOf(drawn.transform);
    const way = Math.abs(placeOf(transform) - from) / (nav.offsetLeft + nav.offsetWidth);
    const whole = timingFrom(rest, "--time-layer", over ? "--ease-body" : "--ease-morph");
    // Solid on the way: it fades only behind the edge, where its shadow would still show.
    const solid = over ? { opacity: 1, offset: 0.15 } : { opacity: drawn.opacity, offset: 0.75 };
    motion
      .play(nav, [drawn, solid, { transform, opacity }], {
        ...whole,
        duration: whole.duration * (over ? 1 : LEAVING) * Math.min(1, Math.max(SHORTEST, way)),
        fill: "both",
      })
      ?.finished.then(
        () => {
          motion.stop(nav);
        },
        () => undefined,
      );
    if (!over || way < 0.9) return;
    const behind = timingFrom(rest, "--time-page", "--ease-body");
    for (const part of nav.children)
      motion.play(part, [{ transform: `translateX(${String(-LAG)}px)` }, { transform: "none" }], behind);
  }, [over]);

  useEffect(() => {
    const sheet = navigation.current;
    const strip = edge.current;
    if (!hidden || sheet === null || strip === null) return;
    const stop = watchSheet(sheet, strip, setOut);
    return () => {
      stop();
      setOut(false);
    };
  }, [hidden]);

  return over;
}
