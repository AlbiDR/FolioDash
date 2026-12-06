import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { onLayoutHold } from "../../shared/motion/layout-hold";
import { FILL_MAX_HEIGHT, FILL_MAX_RATIO, LAYOUT } from "./line-chart-layout";

/** The chart's grid cell and the cells beside it in the same rows, if it sits in a grid. */
function rowOf(node: HTMLElement): { readonly cell: Element; readonly neighbours: readonly Element[] } | null {
  let cell: HTMLElement = node;
  while (cell.parentElement !== null && !getComputedStyle(cell.parentElement).display.endsWith("grid")) {
    cell = cell.parentElement;
  }
  const grid = cell.parentElement;
  if (grid === null) return null;
  const box = cell.getBoundingClientRect();
  const neighbours = [...grid.children].filter((other) => {
    if (other === cell) return false;
    const top = other.getBoundingClientRect().top;
    return top >= box.top - 1 && top < box.bottom - 1;
  });
  return { cell, neighbours };
}

/**
 * How far the lowest neighbour in the chart's rows reaches below the chart's cell. Negative when the plot holds the row
 * open past every neighbour, which is height to give back; positive when the cell is not stretched and ends above them,
 * which is height the plot may take, up to its cap. Then a card the plot cannot fill ends at its content.
 */
function slack(row: ReturnType<typeof rowOf>): number {
  if (row === null || row.neighbours.length === 0) return 0;
  const bottom = Math.max(...row.neighbours.map((other) => other.getBoundingClientRect().bottom));
  return bottom - row.cell.getBoundingClientRect().bottom;
}

/**
 * The plot's measured width, and the height it may fill when its card is stretched beside taller neighbours. A width
 * below `minWidth` is drawn at `minWidth` and scaled down by the browser. `floor` is the least height the fill returns;
 * a chart whose own height follows its width passes 0 and keeps the larger of the two.
 */
export function useChartSize(
  container: RefObject<HTMLElement | null>,
  plot: RefObject<SVGSVGElement | null>,
  fillHeight: boolean,
  minWidth = 200,
  floor: number = LAYOUT.height,
): { readonly width: number; readonly filledHeight: number | null } {
  const [width, setWidth] = useState<number>(LAYOUT.width);
  const [filledHeight, setFilledHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const node = container.current;
    if (node === null) return;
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
    const row = fillHeight ? rowOf(node) : null;
    /** Spare height the card has beyond the other content, which the plot may take. A plot that already holds its row
     * open past every neighbour gives that height back, and a card that ends above its neighbours may grow to them, so
     * the row ends with its neighbours, not with the plot, unless the plot's cap stops it first. */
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
        floor,
        Math.min(FILL_MAX_HEIGHT, Math.round(measuredWidth * FILL_MAX_RATIO), Math.floor(inner - other + slack(row))),
      );
    };
    const fill = (): void => {
      if (!fillHeight) return;
      const target = spare();
      if (target === null) return;
      setFilledHeight((current) =>
        (current !== null && Math.abs(current - target) <= 2) || (current === null && target === floor)
          ? current
          : target,
      );
    };
    // While the page glides to a new width (the sidebar, a breakpoint) or the window is resized, the chart is redrawn at
    // its true width on every frame the width changes, the way Bklit's chart-parent-size does: the drawing follows the
    // card continuously and is never stretched. When a glide announced by layout-hold.ts ends, the final width and
    // height are measured once more in case the last frame of the glide reported nothing.
    /** Takes the spare height again, first giving the box back its natural height if a redraw held it. */
    const refill = (): void => {
      fillFrame = null;
      plot.current?.style.removeProperty("height");
      fill();
    };
    let settleFrame: number | null = null;
    const stopListening = onLayoutHold((holding) => {
      if (holding) return;
      if (settleFrame !== null) cancelAnimationFrame(settleFrame);
      settleFrame = requestAnimationFrame(() => {
        settleFrame = null;
        const width = contentWidthOf();
        const nextWidth = width > 0 ? Math.max(minWidth, Math.round(width)) : measuredWidth;
        if (nextWidth !== measuredWidth) {
          measuredWidth = nextWidth;
          setWidth(nextWidth);
        }
        fill();
      });
    });
    const observer = new ResizeObserver((entries) => {
      // A neighbour settling, such as a chart beside this one finishing its first layout, changes the row's height.
      if (fillHeight && entries.some((other) => other.target !== node)) {
        if (fillFrame !== null) cancelAnimationFrame(fillFrame);
        fillFrame = requestAnimationFrame(refill);
      }
      const entry = entries.find((candidate) => candidate.target === node);
      if (entry === undefined || entry.contentRect.width <= 0) return;
      const nextWidth = Math.max(minWidth, Math.round(entry.contentRect.width));
      if (nextWidth === measuredWidth) {
        // A height-only change, such as a neighbour reflowing, may leave spare room to use or give back.
        if (fillHeight) {
          if (fillFrame !== null) cancelAnimationFrame(fillFrame);
          fillFrame = requestAnimationFrame(refill);
        }
        return;
      }
      measuredWidth = nextWidth;
      // Until the redraw at the new width lands, the box keeps the height its drawing is computed for: the old
      // drawing's proportions would otherwise change the card's height for that one frame. A plot narrower than
      // `minWidth` is scaled down by the browser and keeps its natural height.
      const svg = plot.current;
      if (svg !== null && entry.contentRect.width >= minWidth) {
        svg.style.height = `${String(svg.viewBox.baseVal.height)}px`;
      }
      // Redraw now, before this frame is painted: the render runs in the microtask after this delivery, so the drawing
      // is never a frame behind its box. The held height keeps the card's size unchanged by the redraw.
      setWidth(nextWidth);
      // A new width reflows the neighbours: take the spare height again from the new layout on the next frame, since
      // the observed card must not change size inside its own resize delivery. The measurement leaves the plot's own
      // height out, so it shrinks as well as grows without first dropping back to the standard height, which made the
      // plot bounce on every step of a resize.
      if (fillFrame !== null) cancelAnimationFrame(fillFrame);
      fillFrame = requestAnimationFrame(refill);
    });
    observer.observe(node);
    for (const other of row?.neighbours ?? []) observer.observe(other);
    // Resolve the chart's initial width and fill together before the browser paints.
    setWidth(measuredWidth);
    fill();
    return () => {
      stopListening();
      observer.disconnect();
      if (settleFrame !== null) cancelAnimationFrame(settleFrame);
      if (fillFrame !== null) cancelAnimationFrame(fillFrame);
      plot.current?.style.removeProperty("height");
    };
  }, [fillHeight, minWidth, floor]);
  return { width, filledHeight };
}
