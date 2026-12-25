import type { JSX, RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { useGlide } from "../../../presentation/charts/motion/use-glide";

/** Where the chosen statement's column lies in a table's region, in the region's own pixels. */
interface ColumnBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

function measureColumn(region: HTMLElement): ColumnBox | null {
  const heading = region.querySelector<HTMLElement>("thead th.matrix-selected");
  const table = region.querySelector<HTMLElement>("table");
  if (heading === null || table === null) return null;
  const at = region.getBoundingClientRect();
  const column = heading.getBoundingClientRect();
  const whole = table.getBoundingClientRect();
  // While the card arrives it is drawn a little smaller than it is laid out. That scale is taken out, or a table this wide
  // leaves its tint a whole month away from the column. Safari measures in the middle of the arrival.
  const scale = at.width / Number.parseFloat(getComputedStyle(region).width) || 1;
  // The region scrolls, so positions are taken against its content: its scroll offset is added back.
  return {
    left: (column.left - at.left) / scale + region.scrollLeft,
    top: (whole.top - at.top) / scale + region.scrollTop,
    width: column.width / scale,
    height: whole.height / scale,
  };
}

/**
 * The tint behind the chosen statement's column, as one element that glides to the next column when the choice changes
 * (portfolio-mobile-redesign.md, Motion: the selection glide). It sits behind the table's own cells, which are
 * transparent, so the figures never move. A table that is resized or redrawn places it at once; only a new choice
 * glides, and reduced motion draws it at its new place.
 */
export function ColumnSelection(props: {
  readonly region: RefObject<HTMLElement | null>;
  /** Changes whenever another statement is chosen or the table's columns change. */
  readonly choice: string;
}): JSX.Element | null {
  const [box, setBox] = useState<ColumnBox | null>(null);
  const tint = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const region = props.region.current;
    if (region === null) return undefined;
    const place = (): void => {
      const next = measureColumn(region);
      setBox((current) =>
        next !== null &&
        current !== null &&
        current.left === next.left &&
        current.top === next.top &&
        current.width === next.width &&
        current.height === next.height
          ? current
          : next,
      );
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(region);
    const table = region.querySelector("table");
    if (table !== null) observer.observe(table);
    return () => {
      observer.disconnect();
    };
  }, [props.region, props.choice]);
  // A step to another month is quiet: the tint has settled by the time the figures have changed.
  useGlide(
    tint,
    (node) => (node instanceof HTMLElement ? { x: node.offsetLeft, y: node.offsetTop } : null),
    undefined,
    "--duration-feedback",
  );
  if (box === null) return null;
  return (
    <span
      ref={tint}
      class="matrix-selection"
      aria-hidden="true"
      style={{
        left: `${String(box.left)}px`,
        top: `${String(box.top)}px`,
        width: `${String(box.width)}px`,
        height: `${String(box.height)}px`,
      }}
    />
  );
}
