import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { LAYOUT } from "./line-chart-layout";

export const VALUE_LABEL_GAP = 8;
export const VALUE_LABEL_EDGE = 4;

/** Reserve only enough plot width for the visible value labels and their clearance. */
export function useValueAxis(labelKey: object) {
  const group = useRef<SVGGElement>(null);
  const [measurement, setMeasurement] = useState<{
    key: object;
    margin: number;
  } | null>(null);

  useLayoutEffect(() => {
    const node = group.current;
    if (node === null) return;
    const labels = [...node.querySelectorAll<SVGTextElement>("text")];
    const measure = (): void => {
      const width = Math.max(0, ...labels.map((label) => label.getComputedTextLength()));
      if (node.getClientRects().length === 0) return;
      const margin = Math.ceil(width) + VALUE_LABEL_GAP + VALUE_LABEL_EDGE;
      setMeasurement((previous) =>
        previous?.key === labelKey && previous.margin === margin ? previous : { key: labelKey, margin },
      );
    };
    measure();
    // Labels report a new box on every frame they move or the plot resizes, though their glyphs keep their width to a
    // hundredth of a pixel; only a real change of width, such as a new font or text size, is worth reading every
    // label's glyphs again, which costs a layout each time.
    const widths = new Map<Element, number>();
    const observer = new ResizeObserver((entries) => {
      let changed = false;
      for (const entry of entries) {
        const before = widths.get(entry.target);
        widths.set(entry.target, entry.contentRect.width);
        if (before !== undefined && Math.abs(entry.contentRect.width - before) >= 0.5) changed = true;
      }
      if (changed) measure();
    });
    for (const label of labels) observer.observe(label);
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [labelKey]);

  return {
    group,
    margin: measurement?.margin ?? LAYOUT.margin.right,
    ready: measurement?.key === labelKey,
  };
}
