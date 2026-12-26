import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { MASK } from "../privacy/privacy-choice";
import { LAYOUT } from "./line-chart-layout";

/** The clear space between the plot and the longest value label, which ends at the drawing's own edge. */
const VALUE_LABEL_GAP = 12;
/** The least clear space between the plot and the dots of hidden labels, which are wider than a short label. */
const MASK_GAP = 6;

/** The room of the widest label or of the mask, added up from characters measured in the axis itself, one by one. */
function roomFor(node: SVGGElement, labels: readonly string[], gap: number): number {
  const probes = new Map<string, SVGTextElement>();
  for (const words of [MASK, ...new Set(labels.join(""))]) {
    const probe = document.createElementNS("http://www.w3.org/2000/svg", "text");
    probe.setAttribute("class", "chart-tick chart-value-label");
    probe.textContent = words;
    probes.set(words, probe);
  }
  node.append(...probes.values());
  const widths = new Map([...probes].map(([words, probe]) => [words, probe.getComputedTextLength()]));
  for (const probe of probes.values()) probe.remove();
  const wide = (label: string): number =>
    Array.from(label).reduce((sum, character) => sum + (widths.get(character) ?? 0), 0);
  const mask = Math.ceil(widths.get(MASK) ?? 0) + Math.min(gap, MASK_GAP);
  return Math.max(mask, Math.ceil(Math.max(0, ...labels.map(wide))) + gap);
}

/**
 * Reserves only enough plot width for the value labels and their clearance, `gap` in the drawing's units. The room is the
 * same while amounts are hidden, so hiding and showing them moves no line and no bar. Characters are measured alone, so no
 * figure stands in the page for it. The chart writes the labels it draws, as they read while amounts are shown, to
 * `labels` in every render.
 */
export function useValueAxis(labelKey: object, gap = VALUE_LABEL_GAP) {
  const group = useRef<SVGGElement>(null);
  const words = useRef<readonly string[]>([]);
  const [measurement, setMeasurement] = useState<{
    key: object;
    margin: number;
  } | null>(null);

  useLayoutEffect(() => {
    const node = group.current;
    if (node === null) return;
    const labels = [...node.querySelectorAll<SVGTextElement>("text")];
    const measure = (): void => {
      if (node.getClientRects().length === 0) return;
      const margin = roomFor(node, words.current, gap);
      setMeasurement((previous) =>
        previous?.key === labelKey && previous.margin === margin ? previous : { key: labelKey, margin },
      );
    };
    measure();
    // Labels report a new box on every frame they move or the plot resizes, though their glyphs keep their width to a
    // hundredth of a pixel; only a real change of width, such as a new font or text size, is worth reading every
    // label's glyphs again, which costs a layout each time. A label that says other words, as when amounts are hidden, is
    // no reason either: its room is already there.
    const seen = new Map<Element, { readonly width: number; readonly words: string | null }>();
    const observer = new ResizeObserver((entries) => {
      let changed = false;
      for (const entry of entries) {
        const before = seen.get(entry.target);
        const now = { width: entry.contentRect.width, words: entry.target.textContent };
        seen.set(entry.target, now);
        if (before?.words === now.words && Math.abs(now.width - before.width) >= 0.5) changed = true;
      }
      if (changed) measure();
    });
    for (const label of labels) observer.observe(label);
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [labelKey, gap]);

  return {
    group,
    labels: words,
    margin: measurement?.margin ?? LAYOUT.margin.right,
    ready: measurement?.key === labelKey,
  };
}
