import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../shared/motion/animate";
import { readSidebarPagesShut, writeSidebarPagesShut } from "../../shared/ui/storage/sidebar-choice";
import { browserPrivacyStorage } from "../app-model";

/** Where the rows, the thumb and the pages within were drawn before they fold or unfold. */
interface Drawn {
  readonly rows: ReadonlyMap<Element, number>;
  readonly opacity: string;
  readonly transform: string;
}

/** How far the pages within are lifted while they are shut: they come out from under the entry that holds them. */
const LIFTED = "translateY(-0.625rem)";

const top = (element: Element): number => element.getBoundingClientRect().top;

function drawnIn(nav: HTMLElement | null): Drawn | null {
  const within = nav?.querySelector(".nav-within");
  if (!nav || !within) return null;
  const { opacity, transform } = getComputedStyle(within);
  return {
    rows: new Map([...nav.querySelectorAll(".nav-list > li")].map((row) => [row, top(row)])),
    opacity,
    transform,
  };
}

/**
 * Whether the pages within an entry are listed in the sidebar. They are at first; a press folds them away and that is
 * remembered, and coming to one of them lists them again. Nothing but a press folds them. The rows below slide to their
 * places from where they are drawn, so a second press midway turns them round; the page lays out once.
 *
 * `inside`: the page shown, where it is one of those within.
 */
export function useSidebarPages(
  navigation: RefObject<HTMLElement | null>,
  inside: string | null,
): {
  readonly open: boolean;
  readonly toggle: () => void;
  /** Whether this commit folds or unfolds them: the thumb then stands at its row and rides along with it. */
  readonly turning: () => boolean;
  /** Starts the slide, once the thumb has its place. */
  readonly slide: (ridesAlong: boolean) => void;
} {
  const [open, setOpen] = useState(() => inside !== null || !readSidebarPagesShut(browserPrivacyStorage));
  const [seen, setSeen] = useState(inside);
  if (seen !== inside) {
    setSeen(inside);
    if (inside !== null) setOpen(true);
  }
  useEffect(() => {
    writeSidebarPagesShut(browserPrivacyStorage, !open);
  }, [open]);

  const [motion] = useState(createMotion);
  const last = useRef(open);
  // Read while rendering: the sidebar is still drawn as it was.
  const drawn = last.current === open ? null : drawnIn(navigation.current);
  // The rows are measured at rest, by the thumb too, so what still runs ends here.
  useLayoutEffect(() => {
    if (last.current === open) return;
    for (const part of navigation.current?.querySelectorAll(".nav-list > li, .nav-within") ?? []) motion.stop(part);
  }, [open]);

  return {
    open,
    toggle: () => {
      setOpen((now) => !now);
    },
    turning: () => last.current !== open,
    slide(ridesAlong) {
      if (last.current === open) return;
      last.current = open;
      const nav = navigation.current;
      const within = nav?.querySelector(".nav-within");
      if (!nav || !within || drawn === null) return;
      /** Safari draws one more frame past the end, so the last keyframe is held until the motion has ended. */
      const play = (part: Element, from: Keyframe, to: Keyframe, time: string): void => {
        const timing = { ...timingFrom(getComputedStyle(nav), time, "--ease-settle"), fill: "both" } as const;
        motion.play(part, [from, to], timing)?.finished.then(
          () => {
            motion.stop(part);
          },
          () => undefined,
        );
      };
      const ways = [...drawn.rows]
        .filter(([row]) => ridesAlong || !row.matches(".nav-pill"))
        .map(([row, was]) => [row, was - top(row)] as const);
      for (const [row, way] of ways)
        if (Math.abs(way) > 0.5)
          play(row, { transform: `translateY(${String(way)}px)` }, { transform: "none" }, "--time-layer");
      play(
        within,
        { opacity: drawn.opacity, transform: drawn.transform, visibility: "visible" },
        { opacity: open ? 1 : 0, transform: open ? "none" : LIFTED, visibility: "visible" },
        open ? "--time-layer" : "--time-state",
      );
    },
  };
}
