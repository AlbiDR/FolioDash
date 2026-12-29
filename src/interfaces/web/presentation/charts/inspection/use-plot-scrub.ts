import type { TargetedPointerEvent } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

type PlotPointer = TargetedPointerEvent<SVGSVGElement>;

/** The pointer handlers a plot spreads onto its `<svg>`. */
export interface PlotScrubHandlers {
  readonly onPointerMove: (event: PlotPointer) => void;
  readonly onPointerDown: (event: PlotPointer) => void;
  readonly onPointerUp: (event: PlotPointer) => void;
  readonly onPointerCancel: () => void;
  readonly onPointerLeave: (event: PlotPointer) => void;
}

/**
 * How long a touch reading stays after the finger lifts: long enough to read a tapped date and its values, short
 * enough that the popups never stay over the chart once the reader has moved on.
 */
export const TOUCH_LINGER_MS = 1500;

/** A finger, or a pen pressed down: a reading that lasts only while it touches the plot. */
function touching(event: PlotPointer): boolean {
  return event.pointerType === "touch" || (event.pointerType === "pen" && event.buttons !== 0);
}

/**
 * How a plot is read by pointing, shared by every chart read that way so the charts cannot drift apart. A mouse
 * hovers: the reading follows it and ends when it leaves the plot. A finger, or a pen pressed down, reads the same way
 * while it touches the plot; once it lifts the reading stays for a moment, so a tap can be read, and then goes, as it
 * does at once when the page scrolls or the reader taps elsewhere. Nothing a finger read stays on the chart. The date
 * slider selects from the keyboard, and that selection stays until it is cleared.
 */
export function usePlotScrub<T>(options: {
  /** The plot's width in its own viewBox units. */
  readonly width: number;
  /**
   * What a reading at `x`, in viewBox units, lands on; null for nothing. `y` is where the pointer is, in the same
   * units, and `held` is what is being read until now, so that a tremble on a border changes nothing (motion/page/past-border.ts).
   */
  readonly pick: (x: number, timeStamp: number, y: number, held: T | null) => T | null;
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
  /** The plot a finger is reading, while its reading shows; null when no touch reading is shown. */
  const touchPlot = useRef<SVGSVGElement | null>(null);
  const linger = useRef<number | null>(null);
  /** The latest options, for a touch reading that ends after the render that started it. */
  const latest = useRef(options);
  latest.current = options;
  const stopLinger = (): void => {
    if (linger.current !== null) window.clearTimeout(linger.current);
    linger.current = null;
  };
  const endTouch = (): void => {
    stopLinger();
    if (touchPlot.current === null) return;
    touchPlot.current = null;
    latest.current.onLeave?.();
    setHovered(null);
  };
  // While a touch reading shows, scrolling the page or touching anywhere else ends it at once.
  useEffect(() => {
    const away = (event: Event): void => {
      const plot = touchPlot.current;
      if (plot === null) return;
      if (event.type === "pointerdown" && event.target instanceof Node && plot.contains(event.target)) return;
      endTouch();
    };
    document.addEventListener("pointerdown", away, { capture: true, passive: true });
    document.addEventListener("scroll", away, { capture: true, passive: true });
    return () => {
      document.removeEventListener("pointerdown", away, { capture: true });
      document.removeEventListener("scroll", away, { capture: true });
      stopLinger();
    };
  }, []);
  const scrubTo = (event: PlotPointer): void => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    if (event.pointerType !== "mouse" && !touching(event)) return;
    const scale = options.width / box.width;
    const { clientX, clientY, timeStamp } = event;
    const found = options.pick((clientX - box.left) * scale, timeStamp, (clientY - box.top) * scale, hovered);
    if (touching(event)) {
      stopLinger();
      touchPlot.current = event.currentTarget;
    }
    setHovered(found);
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
        scrubTo(event);
      },
      onPointerUp: (event) => {
        if (event.pointerType === "mouse" || touchPlot.current === null) return;
        stopLinger();
        linger.current = window.setTimeout(endTouch, TOUCH_LINGER_MS);
      },
      // The page took the touch over, to scroll: the reading goes with it.
      onPointerCancel: () => {
        if (touchPlot.current !== null) endTouch();
        else setHovered(null);
      },
      onPointerLeave: (event) => {
        // A finger leaves the plot as it lifts; its reading ends after the linger, not here.
        if (event.pointerType !== "mouse" && touchPlot.current !== null) return;
        options.onLeave?.();
        setHovered(null);
      },
    },
  };
}
