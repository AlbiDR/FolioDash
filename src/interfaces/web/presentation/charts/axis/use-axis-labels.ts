import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { type AxisLabel, positionAxisLabels } from "./axis-labels";

/** Measure real SVG glyphs, including hidden candidates, without changing plotted data. */
export function useAxisLabels(labels: readonly AxisLabel[], left: number, right: number, enabled = true) {
  const group = useRef<SVGGElement>(null);
  const [measurement, setMeasurement] = useState<{ widths: Readonly<Record<string, number>>; gap: number }>({
    widths: {},
    gap: 12,
  });
  // A label's glyphs depend on its text, not on where it sits: positions change with every width, and measuring again
  // for each of them re-read every label on every frame of a resize.
  const signature = JSON.stringify(labels.map((label) => [label.key, label.text]));
  useLayoutEffect(() => {
    const node = group.current;
    if (node === null || !enabled) return;
    // What the last measurement covered: how many labels had glyphs, and at what font size.
    let measured = 0;
    let size = 0;
    const fontSizeOf = (text: SVGTextElement | undefined): number =>
      text === undefined ? 0 : Number.parseFloat(getComputedStyle(text).fontSize);
    const measure = (): void => {
      const widths: Record<string, number> = {};
      const texts = node.querySelectorAll<SVGTextElement>("text[data-axis-key]");
      measured = 0;
      size = fontSizeOf(texts[0]);
      for (const text of texts) {
        const key = text.dataset["axisKey"];
        const width = text.getComputedTextLength();
        // Closed disclosures may not have measurable glyphs yet. Keep safe estimates.
        if (key !== undefined && width > 0) {
          widths[key] = width;
          measured += 1;
        }
      }
      const first = texts[0];
      const measuredGap = first === undefined ? 12 : Number.parseFloat(getComputedStyle(first).fontSize);
      const gap = Number.isFinite(measuredGap) && measuredGap > 0 ? measuredGap : 12;
      setMeasurement((previous) =>
        previous.gap === gap && JSON.stringify(previous.widths) === JSON.stringify(widths) ? previous : { widths, gap },
      );
    };
    measure();
    let frame: number | null = null;
    const schedule = (): void => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = null;
        measure();
      });
    };
    // A resize changes no glyph: measure again only once hidden labels can be measured, such as a disclosure opening,
    // or when the text size changed.
    const observer = new ResizeObserver(() => {
      const texts = node.querySelectorAll<SVGTextElement>("text[data-axis-key]");
      if (texts.length !== measured || fontSizeOf(texts[0]) !== size) schedule();
    });
    if (node.ownerSVGElement !== null) observer.observe(node.ownerSVGElement);
    document.fonts.addEventListener("loadingdone", schedule);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", schedule);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [signature, enabled]);
  return { group, labels: positionAxisLabels(labels, measurement.widths, left, right, measurement.gap) };
}
