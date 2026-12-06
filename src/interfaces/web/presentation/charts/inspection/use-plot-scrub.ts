import type { TargetedPointerEvent } from "preact";
import { useRef, useState } from "preact/hooks";

type PlotPointer = TargetedPointerEvent<SVGSVGElement>;

/** The pointer handlers a plot spreads onto its `<svg>`. */
export interface PlotScrubHandlers {
  readonly onPointerMove: (event: PlotPointer) => void;
  readonly onPointerDown: (event: PlotPointer) => void;
  readonly onPointerUp: () => void;
  readonly onPointerCancel: () => void;
  readonly onPointerLeave: () => void;
}

/**
 * How a plot is read by pointing, shared by every chart read that way so the charts cannot drift apart. A mouse
 * hovers: the reading follows it and ends when it leaves the plot. A touch, or a pen pressed down, selects what it
 * scrubs to, and the selection stays after the finger lifts; the date slider selects the same way from the keyboard.
 * A cancelled touch, such as one the page takes over to scroll, puts back the selection it started from.
 */
export function usePlotScrub<T>(options: {
  /** The plot's width in its own viewBox units. */
  readonly width: number;
  /** What a reading at `x`, in viewBox units, lands on; null for nothing. */
  readonly pick: (x: number, timeStamp: number) => T | null;
  /** Called when the pointer leaves the plot, before the hover ends. */
  readonly onLeave?: () => void;
}): {
  readonly hovered: T | null;
  readonly selected: T | null;
  readonly setHovered: (value: T | null | ((current: T | null) => T | null)) => void;
  readonly setSelected: (value: T | null | ((current: T | null) => T | null)) => void;
  readonly handlers: PlotScrubHandlers;
} {
  const [hovered, setHovered] = useState<T | null>(null);
  const [selected, setSelected] = useState<T | null>(null);
  const touchStart = useRef<{ readonly previous: T | null } | null>(null);
  const scrubTo = (event: PlotPointer): void => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const found = options.pick(((event.clientX - box.left) * options.width) / box.width, event.timeStamp);
    if (event.pointerType === "touch" || (event.pointerType === "pen" && event.buttons !== 0)) setSelected(found);
    else setHovered(found);
  };
  return {
    hovered,
    selected,
    setHovered,
    setSelected,
    handlers: {
      onPointerMove: scrubTo,
      onPointerDown: (event) => {
        if (event.button !== 0) return;
        if (event.pointerType === "touch" || event.pointerType === "pen") touchStart.current = { previous: selected };
        scrubTo(event);
      },
      onPointerUp: () => {
        touchStart.current = null;
      },
      onPointerCancel: () => {
        if (touchStart.current !== null) setSelected(touchStart.current.previous);
        touchStart.current = null;
        setHovered(null);
      },
      onPointerLeave: () => {
        options.onLeave?.();
        setHovered(null);
      },
    },
  };
}
