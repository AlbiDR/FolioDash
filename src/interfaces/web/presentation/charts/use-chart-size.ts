import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { isLayoutHeld, onLayoutHold } from "../../shared/motion/layout-hold";
import { FILL_MAX_HEIGHT, FILL_MAX_RATIO, LAYOUT } from "./line-chart-layout";

/**
 * The plot's measured width, and the height it may fill when its card is stretched beside taller neighbours. A width
 * below `minWidth` is drawn at `minWidth` and scaled down by the browser.
 */
export function useChartSize(
  container: RefObject<HTMLElement | null>,
  plot: RefObject<SVGSVGElement | null>,
  fillHeight: boolean,
  minWidth = 200,
): { readonly width: number; readonly filledHeight: number | null } {
  const [width, setWidth] = useState<number>(LAYOUT.width);
  const [filledHeight, setFilledHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const node = container.current;
    if (node === null) return;
    let frame: number | null = null;
    const contentWidthOf = (): number => {
      const style = getComputedStyle(node);
      return (
        node.getBoundingClientRect().width -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight)
      );
    };
    const contentWidth = contentWidthOf();
    let measuredWidth: number = contentWidth > 0 ? Math.max(minWidth, Math.round(contentWidth)) : LAYOUT.width;
    let fillFrame: number | null = null;
    /** Spare height the stretched card has beyond the other content, which the plot may take. */
    const spare = (): number | null => {
      const svg = plot.current;
      const last = node.lastElementChild;
      if (svg === null || last === null) return null;
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      const inner = node.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const other =
        last.getBoundingClientRect().bottom -
        box.top -
        parseFloat(style.paddingTop) -
        svg.getBoundingClientRect().height;
      return Math.max(
        LAYOUT.height,
        Math.min(FILL_MAX_HEIGHT, Math.round(measuredWidth * FILL_MAX_RATIO), Math.floor(inner - other)),
      );
    };
    const fill = (): void => {
      if (!fillHeight) return;
      const target = spare();
      if (target === null) return;
      setFilledHeight((current) =>
        (current !== null && Math.abs(current - target) <= 2) || (current === null && target === LAYOUT.height)
          ? current
          : target,
      );
    };
    // While the page glides to a new width (the sidebar), the drawing is held at its width and height and stretched by
    // the browser to the card, then redrawn once at the final width. Redrawing on every frame made the chart twitch.
    let held = false;
    let holdFrame: number | null = null;
    const hold = (): void => {
      held = true;
      const svg = plot.current;
      if (svg === null) return;
      svg.style.height = `${String(svg.getBoundingClientRect().height)}px`;
      svg.setAttribute("preserveAspectRatio", "none");
    };
    const release = (): void => {
      held = false;
      const width = contentWidthOf();
      const nextWidth = width > 0 ? Math.max(minWidth, Math.round(width)) : measuredWidth;
      if (nextWidth !== measuredWidth) {
        measuredWidth = nextWidth;
        setWidth(nextWidth);
      }
      // Keep the held frame until the redraw at the final width has been painted, then let the plot take its spare height.
      holdFrame = requestAnimationFrame(() => {
        holdFrame = requestAnimationFrame(() => {
          holdFrame = null;
          const svg = plot.current;
          svg?.style.removeProperty("height");
          svg?.removeAttribute("preserveAspectRatio");
          fill();
        });
      });
    };
    const stopListening = onLayoutHold((holding) => {
      if (holdFrame !== null) cancelAnimationFrame(holdFrame);
      holdFrame = null;
      if (holding) hold();
      else release();
    });
    if (isLayoutHeld()) hold();
    const observer = new ResizeObserver(([entry]) => {
      if (held || entry === undefined || entry.contentRect.width <= 0) return;
      const nextWidth = Math.max(minWidth, Math.round(entry.contentRect.width));
      if (nextWidth === measuredWidth) {
        // A height-only change, such as a neighbour reflowing, may leave spare room to use or give back.
        if (fillHeight) {
          if (fillFrame !== null) cancelAnimationFrame(fillFrame);
          fillFrame = requestAnimationFrame(() => {
            fillFrame = null;
            fill();
          });
        }
        return;
      }
      measuredWidth = nextWidth;
      if (frame !== null) cancelAnimationFrame(frame);
      // Do not change the observed card's layout inside its resize delivery.
      frame = requestAnimationFrame(() => {
        frame = null;
        setWidth(nextWidth);
        if (!fillHeight) return;
        // A new width reflows the neighbours: measure again from the standard height so the plot can shrink as well as grow.
        setFilledHeight(null);
        if (fillFrame !== null) cancelAnimationFrame(fillFrame);
        fillFrame = requestAnimationFrame(() => {
          fillFrame = requestAnimationFrame(() => {
            fillFrame = null;
            fill();
          });
        });
      });
    });
    observer.observe(node);
    // Resolve the chart's initial width and fill together before the browser paints.
    setWidth(measuredWidth);
    fill();
    return () => {
      stopListening();
      observer.disconnect();
      if (holdFrame !== null) cancelAnimationFrame(holdFrame);
      if (frame !== null) cancelAnimationFrame(frame);
      if (fillFrame !== null) cancelAnimationFrame(fillFrame);
    };
  }, [fillHeight, minWidth]);
  return { width, filledHeight };
}
