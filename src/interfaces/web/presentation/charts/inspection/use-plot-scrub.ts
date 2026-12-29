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

/** How long a finger rests on the plot, or how far in px it moves sideways, before it reads: a scroll does neither. */
export const TOUCH_HOLD_MS = 150;
const TOUCH_SLOP_PX = 6;

/** A finger that has landed on the plot and has not yet shown whether it reads or scrolls. */
interface Landing {
  readonly plot: SVGSVGElement;
  readonly x: number;
  readonly y: number;
  readonly at: number;
  readonly hold: number;
  /** It moved up or down first, so it scrolls the page and reads nothing until it lifts. */
  readonly scrolls: boolean;
}

/** A finger, or a pen pressed down: a reading that lasts only while it touches the plot. */
function touching(event: PlotPointer): boolean {
  return event.pointerType === "touch" || (event.pointerType === "pen" && event.buttons !== 0);
}

/**
 * How a plot is read by pointing, shared by every chart read that way so the charts cannot drift apart. A mouse
 * hovers: the reading follows it and ends when it leaves the plot. A finger, or a pen pressed down, reads the same way
 * while it touches the plot, once it rests there, moves sideways or taps: one that scrolls the page past the plot reads
 * nothing (UXC-16). Once it lifts the reading stays for a moment, so a tap can be read, and then goes, as it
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
  /** What is selected when the chart is first drawn, such as a choice kept from the last visit. */
  readonly initial?: T | null;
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
  const [selected, setSelected] = useState<T | null>(options.initial ?? null);
  /** The plot a finger is reading, while its reading shows; null when no touch reading is shown. */
  const touchPlot = useRef<SVGSVGElement | null>(null);
  const linger = useRef<number | null>(null);
  /** The latest options, for a touch reading that ends after the render that started it. */
  const latest = useRef(options);
  latest.current = options;
  const shown = useRef(hovered);
  shown.current = hovered;
  const landing = useRef<Landing | null>(null);
  const forgetLanding = (): void => {
    if (landing.current !== null) window.clearTimeout(landing.current.hold);
    landing.current = null;
  };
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
      forgetLanding();
    };
  }, []);
  /** Reads what lies at a point of the window. */
  const readAt = (plot: SVGSVGElement, x: number, y: number, timeStamp: number, finger: boolean): void => {
    const box = plot.getBoundingClientRect();
    if (box.width === 0) return;
    const scale = latest.current.width / box.width;
    const found = latest.current.pick((x - box.left) * scale, timeStamp, (y - box.top) * scale, shown.current);
    if (finger) {
      stopLinger();
      touchPlot.current = plot;
    }
    setHovered(found);
  };
  /** Reads where a finger landed, now that it is known to read. */
  const readLanding = (): void => {
    const landed = landing.current;
    forgetLanding();
    if (landed !== null && !landed.scrolls) readAt(landed.plot, landed.x, landed.y, landed.at, true);
  };
  const scrubTo = (event: PlotPointer): void => {
    if (event.pointerType !== "mouse" && !touching(event)) return;
    const landed = landing.current;
    if (landed !== null) {
      const across = Math.abs(event.clientX - landed.x);
      const down = Math.abs(event.clientY - landed.y);
      if (landed.scrolls || Math.max(across, down) < TOUCH_SLOP_PX) return;
      forgetLanding();
      if (down > across) {
        landing.current = { ...landed, scrolls: true };
        return;
      }
    }
    readAt(event.currentTarget, event.clientX, event.clientY, event.timeStamp, touching(event));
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
        if (event.pointerType !== "touch") {
          scrubTo(event);
          return;
        }
        forgetLanding();
        const { currentTarget: plot, clientX: x, clientY: y, timeStamp: at } = event;
        landing.current = { plot, x, y, at, hold: window.setTimeout(readLanding, TOUCH_HOLD_MS), scrolls: false };
      },
      onPointerUp: (event) => {
        readLanding();
        if (event.pointerType === "mouse" || touchPlot.current === null) return;
        stopLinger();
        linger.current = window.setTimeout(endTouch, TOUCH_LINGER_MS);
      },
      // The page took the touch over, to scroll: the reading goes with it.
      onPointerCancel: () => {
        forgetLanding();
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
